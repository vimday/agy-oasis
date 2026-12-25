import AppKit
import CoreGraphics
import Foundation
import QuartzCore
import simd

// OasisDesktopPetCanvas.swift
// Non-activating floating NSPanel + 4-Layer GPU-composited PetCanvasView:
//   backFXLayer -> CAMetalLayer (16x20 soft-body mesh, async compiled) / fallbackSpriteLayer -> frontFXLayer -> PetPillLayer.

final class PetPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

private final class PetHoverZoneView: NSView {
    weak var delegateView: PetCanvasView?
    private var trackingArea: NSTrackingArea?

    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingArea { removeTrackingArea(existing) }
        let area = NSTrackingArea(
            rect: .zero,
            options: [.mouseEnteredAndExited, .mouseMoved, .activeAlways, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingArea = area
    }

    override func mouseEntered(with event: NSEvent) { delegateView?.setHovered(true) }
    override func mouseMoved(with event: NSEvent) { delegateView?.updateHoverPoint(event.locationInWindow) }
    override func mouseExited(with event: NSEvent) { delegateView?.setHovered(false) }
}

final class PetCanvasView: NSView {
    weak var controller: OasisDesktopPetPanel?

    private let backFXLayer = CALayer()
    private let frontFXLayer = CALayer()
    private let fallbackSpriteLayer = CALayer()
    private let pillLayer = PetPillLayer()
    private var metalRenderer: PetMetalRenderer?
    private var metalInitAttempted = false

    private var backCtx: CGContext?
    private var frontCtx: CGContext?
    private var fallbackCtx: CGContext?
    private var cachedBackKey = ""
    private var bitmapPxW = 0
    private var bitmapPxH = 0
    private var metrics = PetLayoutMetrics.forSize("md")
    private let hoverZone = PetHoverZoneView(frame: .zero)

    private(set) var isDragging = false
    private var didDrag = false
    private var dragStartScreen = CGPoint.zero
    private var panelStartOrigin = CGPoint.zero

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        setupLayers()
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
        setupLayers()
    }

    private func setupLayers() {
        wantsLayer = true
        guard let root = layer else { return }
        root.backgroundColor = CGColor.clear

        backFXLayer.zPosition = 0
        fallbackSpriteLayer.zPosition = 1
        frontFXLayer.zPosition = 2
        pillLayer.zPosition = 3

        for l in [backFXLayer, fallbackSpriteLayer, frontFXLayer] {
            l.backgroundColor = CGColor.clear
            l.isOpaque = false
            root.addSublayer(l)
        }
        root.addSublayer(pillLayer)

        hoverZone.delegateView = self
        addSubview(hoverZone)
    }

    private func ensureMetalRendererIfAvailable() -> PetMetalRenderer? {
        if !metalInitAttempted {
            metalInitAttempted = true
            if let mr = PetMetalRenderer(onReady: { [weak self] in
                self?.controller?.renderCurrentFrame()
            }) {
                mr.metalLayer.zPosition = 1
                layer?.insertSublayer(mr.metalLayer, above: backFXLayer)
                metalRenderer = mr
            }
        }
        return metalRenderer
    }

    override var isOpaque: Bool { false }

    override func layout() {
        super.layout()
        let scale = min(3.0, max(1.0, window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 2.0))
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        backFXLayer.frame = bounds
        fallbackSpriteLayer.frame = bounds
        frontFXLayer.frame = bounds
        CATransaction.commit()
        metalRenderer?.updateGeometry(bounds: bounds, scale: scale)
    }

    override func viewDidChangeBackingProperties() {
        super.viewDidChangeBackingProperties()
        controller?.handleBackingOrAppearanceChanged()
    }

    override func viewDidChangeEffectiveAppearance() {
        super.viewDidChangeEffectiveAppearance()
        controller?.handleBackingOrAppearanceChanged()
    }

    func updateMetrics(_ next: PetLayoutMetrics) {
        metrics = next
        syncHoverZoneFrame()
    }

    private func syncHoverZoneFrame() {
        let target = pillLayer.hitRect.map { metrics.characterHitRect.union($0.insetBy(dx: -2, dy: -2)) } ?? metrics.characterHitRect
        if hoverZone.frame != target {
            hoverZone.frame = target
        }
    }

    func releaseSurface() {
        isDragging = false; didDrag = false
        backCtx = nil; frontCtx = nil; fallbackCtx = nil
        cachedBackKey = ""
        bitmapPxW = 0; bitmapPxH = 0
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        backFXLayer.contents = nil
        frontFXLayer.contents = nil
        fallbackSpriteLayer.contents = nil
        CATransaction.commit()
        pillLayer.resetImmediately()
        metalRenderer?.releaseAll()
        hoverZone.frame = metrics.characterHitRect
    }

    func setHovered(_ hovered: Bool) { controller?.handleHoverChanged(hovered) }

    func updateHoverPoint(_ windowPoint: NSPoint) {
        let local = convert(windowPoint, from: nil)
        let r = metrics.characterRect
        guard r.width > 0, r.height > 0 else { return }
        let nx = max(-1.0, min(1.0, Double((local.x - r.midX) / (r.width * 0.5))))
        let ny = max(-1.0, min(1.0, Double((r.midY - local.y) / (r.height * 0.5))))
        controller?.handleHoverMoved(nx: nx, ny: ny)
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        let local = convert(point, from: superview)
        if metrics.characterHitRect.contains(local) { return self }
        if let pillRect = pillLayer.hitRect, pillRect.contains(local) { return self }
        return nil
    }

    override func mouseDown(with event: NSEvent) {
        if event.modifierFlags.contains(.control) {
            super.mouseDown(with: event)
            return
        }
        guard let win = window else { return }
        isDragging = true
        didDrag = false
        dragStartScreen = NSEvent.mouseLocation
        panelStartOrigin = win.frame.origin
    }

    override func mouseDragged(with event: NSEvent) {
        guard isDragging, let win = window else { return }
        let cur = NSEvent.mouseLocation
        let dx = cur.x - dragStartScreen.x
        let dy = cur.y - dragStartScreen.y
        if !didDrag && hypot(dx, dy) >= 4.0 {
            didDrag = true
            controller?.handleDragStarted(pointer: cur)
        }
        guard didDrag else { return }
        let rawOrigin = CGPoint(x: panelStartOrigin.x + dx, y: panelStartOrigin.y + dy)
        let bounded = OasisDesktopPetPanel.boundDuringDrag(origin: rawOrigin, size: win.frame.size, pointer: cur)
        win.setFrameOrigin(bounded)
        controller?.handleDragMoved(pointer: cur)
    }

    func cancelActiveDrag() {
        isDragging = false
        didDrag = false
    }

    override func cancelOperation(_ sender: Any?) {
        if isDragging {
            cancelActiveDrag()
            controller?.handleDragCancelled()
        }
    }

    override func mouseUp(with event: NSEvent) {
        guard isDragging else { return }
        isDragging = false
        if didDrag {
            didDrag = false
            if let win = window {
                let releasePointer = NSEvent.mouseLocation
                let handled = controller?.handleDragFinished(origin: win.frame.origin, size: win.frame.size, pointer: releasePointer) ?? false
                if !handled {
                    let snapped = OasisDesktopPetPanel.clampAndSnap(origin: win.frame.origin, size: win.frame.size, pointer: releasePointer, snapEdges: true)
                    win.setFrameOrigin(snapped)
                    controller?.persistDragOrigin(snapped)
                }
            }
            return
        }
        if event.clickCount >= 3 {
            controller?.cancelSingleClickWorkItem()
            controller?.cancelDoubleClickWorkItem()
            controller?.handleQuickPlay("signature_trick")
        } else if event.clickCount == 2 {
            controller?.cancelSingleClickWorkItem()
            controller?.scheduleDoubleClick()
        } else if event.clickCount == 1 {
            if controller?.tryCatchRockyBumpNow() == true { return }
            let local = convert(event.locationInWindow, from: nil)
            let r = metrics.characterRect
            let zone: String
            if r.height > 0 && local.y >= r.minY + r.height * 0.59 {
                zone = "head"
            } else if r.height > 0 && local.y <= r.minY + r.height * 0.44 {
                zone = "belly"
            } else {
                zone = "body"
            }
            controller?.scheduleSingleClick(zone: zone)
        }
    }

    override func scrollWheel(with event: NSEvent) {
        guard event.momentumPhase == [] else { return }
        let dy = Double(event.scrollingDeltaY)
        guard abs(dy) >= 2.0 else { return }
        controller?.handleScrollWheel(deltaY: dy)
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        controller?.buildContextMenu()
    }

    private func makeBitmapContext(pxW: Int, pxH: Int) -> CGContext? {
        let bi = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
        return CGContext(
            data: nil, width: pxW, height: pxH, bitsPerComponent: 8,
            bytesPerRow: pxW * 4, space: petRgbSpace, bitmapInfo: bi.rawValue
        )
    }

    private func ensureBitmaps(pxW: Int, pxH: Int) {
        if bitmapPxW != pxW || bitmapPxH != pxH {
            backCtx = nil; frontCtx = nil; fallbackCtx = nil
            cachedBackKey = ""
            bitmapPxW = pxW; bitmapPxH = pxH
        }
    }

    func commitFrame(_ snap: PetRenderSnapshot) {
        guard bounds.width >= 8, bounds.height >= 8 else { return }
        autoreleasepool {
            let scale = min(3.0, max(1.0, window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 2.0))
            let pxW = max(2, Int(ceil(bounds.width * scale)))
            let pxH = max(2, Int(ceil(bounds.height * scale)))
            ensureBitmaps(pxW: pxW, pxH: pxH)

            let isDark = snap.state.isDark
                ?? (effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua)

            let usedMetal = renderMetalSpriteIfPossible(snap: snap, scale: scale, isDark: isDark)
            if usedMetal {
                if fallbackSpriteLayer.contents != nil {
                    CATransaction.begin()
                    CATransaction.setDisableActions(true)
                    fallbackSpriteLayer.contents = nil
                    CATransaction.commit()
                }
                let dynamicBack = snap.physicsPose.warmth > 0.04
                    || (snap.surpriseHaloProgress > 0.001 && snap.surpriseHaloProgress < 0.999)
                    || snap.trick.kind != .none
                let needsBack = snap.state.character == "joi" || dynamicBack
                if needsBack {
                    let staticKey = dynamicBack ? "" : "\(snap.state.character)|\(snap.poseKey)|\(snap.effectiveMood)|\(isDark)|\(pxW)x\(pxH)"
                    if dynamicBack || staticKey != cachedBackKey {
                        if backCtx == nil { backCtx = makeBitmapContext(pxW: pxW, pxH: pxH) }
                        if let ctx = backCtx {
                            ctx.clear(CGRect(x: 0, y: 0, width: CGFloat(pxW), height: CGFloat(pxH)))
                            ctx.saveGState()
                            ctx.scaleBy(x: scale, y: scale)
                            PetVectorRenderer.drawMetalBackFX(in: ctx, rect: metrics.characterRect, snap: snap, isDark: isDark)
                            ctx.restoreGState()
                            CATransaction.begin()
                            CATransaction.setDisableActions(true)
                            backFXLayer.frame = bounds
                            backFXLayer.contentsScale = scale
                            backFXLayer.contents = ctx.makeImage()
                            CATransaction.commit()
                            cachedBackKey = staticKey
                        }
                    }
                } else if backFXLayer.contents != nil {
                    cachedBackKey = ""
                    CATransaction.begin()
                    CATransaction.setDisableActions(true)
                    backFXLayer.contents = nil
                    CATransaction.commit()
                }

                let needsFront = !snap.fxParticles.isEmpty
                    || snap.trick.kind != .none
                    || (snap.speech.active && snap.speech.amplitude > 0.03)
                    || snap.physicsPose.dizzyIntensity > 0.04
                    || (snap.effectiveMood == "error" && snap.isAnimating)
                    || (snap.physicsPose.treatVisible && snap.physicsPose.treatAlpha > 0.02)
                    || (snap.lifePose.gesture != .none && snap.lifePose.gestureProgress > 0.01 && snap.lifePose.gestureProgress < 0.99)
                if needsFront {
                    if frontCtx == nil { frontCtx = makeBitmapContext(pxW: pxW, pxH: pxH) }
                    if let ctx = frontCtx {
                        ctx.clear(CGRect(x: 0, y: 0, width: CGFloat(pxW), height: CGFloat(pxH)))
                        ctx.saveGState()
                        ctx.scaleBy(x: scale, y: scale)
                        PetVectorRenderer.drawMetalFrontFX(in: ctx, rect: metrics.characterRect, snap: snap, isDark: isDark)
                        ctx.restoreGState()
                        CATransaction.begin()
                        CATransaction.setDisableActions(true)
                        frontFXLayer.frame = bounds
                        frontFXLayer.contentsScale = scale
                        frontFXLayer.contents = ctx.makeImage()
                        CATransaction.commit()
                    }
                } else if frontFXLayer.contents != nil {
                    CATransaction.begin()
                    CATransaction.setDisableActions(true)
                    frontFXLayer.contents = nil
                    CATransaction.commit()
                }
            } else {
                if fallbackCtx == nil { fallbackCtx = makeBitmapContext(pxW: pxW, pxH: pxH) }
                if let ctx = fallbackCtx {
                    ctx.clear(CGRect(x: 0, y: 0, width: CGFloat(pxW), height: CGFloat(pxH)))
                    ctx.saveGState()
                    ctx.scaleBy(x: scale, y: scale)
                    PetVectorRenderer.drawCharacter(in: ctx, rect: metrics.characterRect, snap: snap, isDark: isDark)
                    ctx.restoreGState()
                    CATransaction.begin()
                    CATransaction.setDisableActions(true)
                    fallbackSpriteLayer.frame = bounds
                    fallbackSpriteLayer.contentsScale = scale
                    fallbackSpriteLayer.contents = ctx.makeImage()
                    backFXLayer.contents = nil
                    frontFXLayer.contents = nil
                    CATransaction.commit()
                }
            }

            let pillSpec = resolvePillContent(snap: snap, isDark: isDark)
            pillLayer.sync(pill: pillSpec, snap: snap, metrics: metrics, viewBounds: bounds, scale: scale, isDark: isDark)
            syncHoverZoneFrame()
        }
    }

    private func renderMetalSpriteIfPossible(snap: PetRenderSnapshot, scale: CGFloat, isDark: Bool) -> Bool {
        guard let mr = ensureMetalRendererIfAvailable(), mr.isReady else { return false }
        let ch = snap.state.character
        let activePose = snap.poseKey.isEmpty ? DesktopPetState.defaultPose(for: ch) : snap.poseKey
        guard let baseImg = PetArtCache.image(for: ch, pose: activePose) else { return false }

        mr.updateGeometry(bounds: bounds, scale: scale)

        let primaryImg: CGImage
        let primaryKey: String
        var secondaryImg: CGImage? = nil
        var secondaryKey: String? = nil
        var blendT: Float = 0.0
        var wipeMode: Float = 0.0

        let isMorphing = snap.morphProgress < 0.999
        if isMorphing, let prevPose = snap.previousPoseKey, !prevPose.isEmpty, prevPose != activePose,
           let prevImg = PetArtCache.image(for: ch, pose: prevPose) {
            primaryImg = prevImg
            primaryKey = "\(ch)/\(prevPose)"
            secondaryImg = baseImg
            secondaryKey = "\(ch)/\(activePose)"
            blendT = Float(snap.morphProgress)
            wipeMode = ch == "joi" ? 1.0 : 0.0
        } else {
            primaryImg = baseImg
            primaryKey = "\(ch)/\(activePose)"
            if snap.lifePose.talkBlend > 0.005, activePose == DesktopPetState.defaultPose(for: ch),
               let talkImg = PetArtCache.image(for: ch, pose: "talk") {
                secondaryImg = talkImg
                secondaryKey = "\(ch)/talk"
                blendT = snap.lifePose.talkBlend
                wipeMode = 0.0
            }
        }

        let fx = PetFXRenderer.motionOffset(snap: snap)
        let lp = snap.lifePose
        let phys = snap.physicsPose
        let spm = PetSpeechFX.motionOffset(character: ch, speech: snap.speech)

        func safe(_ v: CGFloat, _ lo: CGFloat, _ hi: CGFloat, fallback: CGFloat = 0) -> Float {
            guard v.isFinite else { return Float(fallback) }
            return Float(max(lo, min(hi, v)))
        }
        let pokeHop: CGFloat = snap.pokeProgress > 0.001
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 6.5 : 4.2))
            : 0
        let totalDx = fx.dx + phys.dx + lp.dx + spm.dx
        let totalDy = fx.dy + phys.dy + lp.dy + spm.dy + pokeHop
        let totalAngle = fx.angle + phys.angle + lp.angle + spm.angle
        let sx = safe(fx.scale * phys.scaleX * lp.scaleX * spm.scaleX, 0.68, 1.20, fallback: 1.0)
        let sy = safe(fx.scale * phys.scaleY * lp.scaleY * spm.scaleY, 0.84, 1.18, fallback: 1.0)

        let tintRGB: SIMD3<Float> = {
            switch ch {
            case "joi":   return SIMD3<Float>(0.22, 0.74, 0.97)
            case "whale": return SIMD3<Float>(0.30, 0.42, 1.00)
            case "rocky": return SIMD3<Float>(0.98, 0.72, 0.20)
            case "tars":  return SIMD3<Float>(0.38, 0.80, 0.98)
            default:      return SIMD3<Float>(1.00, 0.86, 0.68)
            }
        }()
        let glitchAmt: Float = (ch == "joi" && activePose == "error" && snap.isAnimating && snap.phase.truncatingRemainder(dividingBy: 1.25) < 0.14) ? 0.85 : 0.0
        let shimmerPos = Float((snap.phase * 0.24).truncatingRemainder(dividingBy: 1.8) - 0.4)
        let shimmerAlpha: Float = (ch == "joi" && snap.effectiveMood != "sleep" && snap.isAnimating) ? (isDark ? 0.24 : 0.16) : 0.0
        let ventPulse: Float = (ch == "rocky" || ch == "tars") && snap.isAnimating
            ? Float(0.5 + 0.5 * sin(snap.phase * 2.2)) * lp.breathEnv
            : 0.0
        let baseAlpha: Float = (ch == "joi" && snap.effectiveMood == "sleep") ? (isDark ? 0.70 : 0.62) : 1.0

        let spriteRect: CGRect
        if ch == "joi" {
            let r = metrics.characterRect
            spriteRect = CGRect(x: r.minX + r.width * 0.015, y: r.minY + r.height * 0.085, width: r.width * 0.97, height: r.height * 0.905)
        } else {
            spriteRect = metrics.characterRect
        }

        let params = PetMetalDrawParams(
            character: ch,
            primaryImage: primaryImg,
            primaryKey: primaryKey,
            secondaryImage: secondaryImg,
            secondaryKey: secondaryKey,
            blendT: blendT.isFinite ? max(0, min(1, blendT)) : 0,
            wipeMode: wipeMode,
            glitchAmt: glitchAmt,
            timeSec: snap.phase.isFinite ? Float(snap.phase) : 0,
            dxNorm: safe(totalDx / 64.0, -0.45, 0.45),
            dyNorm: safe(totalDy / 64.0, -0.45, 0.45),
            angleRad: safe(totalAngle, -0.65, 0.65),
            uniformScale: 1.0,
            scaleX: sx,
            scaleY: sy,
            breathPhase: lp.breathPhase.isFinite ? lp.breathPhase : 0,
            breathEnv: lp.breathEnv.isFinite ? max(0, min(1, lp.breathEnv)) : 0,
            swayX: lp.swayX.isFinite ? max(-0.12, min(0.12, lp.swayX)) : 0,
            lagX: lp.lagX.isFinite ? max(-0.12, min(0.12, lp.lagX)) : 0,
            gazeX: lp.gazeX.isFinite ? max(-1, min(1, lp.gazeX)) : 0,
            gazeY: lp.gazeY.isFinite ? max(-1, min(1, lp.gazeY)) : 0,
            tintRGB: tintRGB,
            baseAlpha: baseAlpha,
            shimmerPos: shimmerPos.isFinite ? shimmerPos : 0,
            shimmerAlpha: shimmerAlpha,
            ventPulse: ventPulse.isFinite ? ventPulse : 0,
            shadowScale: safe(min(phys.shadowScale, lp.shadowScale), 0.55, 1.35, fallback: 1.0),
            shadowAlpha: safe((isDark ? 0.32 : 0.15) * phys.shadowAlphaScale, 0.0, 0.55, fallback: 0.2),
            showShadow: ch != "joi",
            isDark: isDark
        )
        return mr.render(params: params, viewBounds: bounds, spriteRect: spriteRect)
    }

    private func resolvePillContent(snap: PetRenderSnapshot, isDark: Bool) -> PetPillContent? {
        if let quip = snap.activeQuip, !quip.isEmpty, snap.state.showSpeechBubble {
            return PetPillContent(kind: .speech, text: quip, marketText: nil, leadDir: "flat")
        }
        if snap.isHovered {
            var parts: [String] = []
            if (snap.effectiveMood == "working" || snap.effectiveMood == "reading"),
               let tool = snap.state.toolName, !tool.isEmpty {
                parts.append(tool)
            } else if snap.effectiveMood != snap.state.mood {
                parts.append(PetQuipBook.moodLabel(snap.effectiveMood, isChinese: snap.state.isChinese))
            } else if let label = snap.state.statusLabel, !label.isEmpty {
                parts.append(label)
            } else {
                parts.append(PetQuipBook.moodLabel(snap.effectiveMood, isChinese: snap.state.isChinese))
            }
            if let tps = snap.state.tps, tps > 0.5 { parts.append("\(Int(tps.rounded())) t/s") }
            if let pct = snap.state.ctxPct { parts.append("\(pct)%") }
            if snap.state.character == "tars" { parts.append("H:\(snap.trick.humorPct)%") }
            if snap.state.bondLevel > 1 { parts.append("♥ Lv.\(snap.state.bondLevel)") }
            return PetPillContent(kind: .telemetry, text: parts.joined(separator: " · "), marketText: nil, leadDir: "flat")
        }
        if snap.state.showMarketTicker && !snap.state.marketItems.isEmpty {
            let fg = isDark
                ? NSColor(srgbRed: 0.95, green: 0.95, blue: 0.93, alpha: 1.0)
                : NSColor(srgbRed: 0.11, green: 0.11, blue: 0.13, alpha: 1.0)
            let font = NSFont.monospacedDigitSystemFont(ofSize: metrics.pillFontSize, weight: .medium)
            let maxTextW = max(40.0, max(64.0, bounds.width - 8.0) - 32.0)
            if let built = PetMarketPillLayout.buildMarketAttributedString(
                items: snap.state.marketItems,
                priceOnly: snap.state.marketPriceOnly,
                size: snap.state.size,
                isChinese: snap.state.isChinese,
                isDark: isDark,
                font: font,
                fg: fg,
                maxTextW: maxTextW
            ) {
                return PetPillContent(kind: .market, text: built.attr.string, marketText: built.attr, leadDir: built.leadDir)
            }
        }
        return nil
    }
}
