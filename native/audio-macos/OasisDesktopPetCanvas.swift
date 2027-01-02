import AppKit
import CoreGraphics
import Foundation
import QuartzCore
import simd

// OasisDesktopPetCanvas.swift
// 4-Layer GPU-composited PetCanvasView (rendering, layer setup, hit-testing entry):
//   backFXLayer -> CAMetalLayer (16x20 soft-body mesh, async compiled) / fallbackSpriteLayer -> frontFXLayer -> PetPillLayer.

final class PetCanvasView: NSView {
    weak var controller: OasisDesktopPetPanel?

    private let backFXLayer = CALayer()
    private let frontFXLayer = CALayer()
    private let fallbackSpriteLayer = CALayer()
    let satelliteLayer = PetSatelliteLayer()
    let pillLayer = PetPillLayer()
    private var metalRenderer: PetMetalRenderer?
    private var metalInitAttempted = false

    private var backCtx: CGContext?
    private var frontCtx: CGContext?
    private var fallbackCtx: CGContext?
    private var cachedBackKey = ""
    private var busyPresenceAlpha: Float = 1.0
    private var bitmapPxW = 0
    private var bitmapPxH = 0
    var metrics = PetLayoutMetrics.forSize("md")
    let hoverZone = PetHoverZoneView(frame: .zero)
    var liveHitGeometry = PetLiveHitGeometry.empty
    var liveSpriteRect: CGRect = .zero
    var pressedPart: (u: Double, v: Double, paw: Float)?
    var guidingWalk = false

    var isDragging = false
    var didDrag = false
    var mouseDownOnPill = false
    var mouseDownPillRect: CGRect? = nil
    var mouseDownSatellite: DesktopPetSatellite? = nil
    var captureRecovery: DispatchWorkItem?
    var dragStartScreen = CGPoint.zero
    var panelStartOrigin = CGPoint.zero

    var hasActivePointerCapture: Bool {
        isDragging || mouseDownOnPill || mouseDownSatellite != nil
    }
    var isMetalHologramReady: Bool { metalRenderer?.isHologramReady == true }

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
        satelliteLayer.zPosition = 2.5
        pillLayer.zPosition = 3

        for l in [backFXLayer, fallbackSpriteLayer, frontFXLayer] {
            l.backgroundColor = CGColor.clear
            l.isOpaque = false
            root.addSublayer(l)
        }
        root.addSublayer(satelliteLayer)
        root.addSublayer(pillLayer)

        hoverZone.delegateView = self
        addSubview(hoverZone)
    }

    private func ensureMetalRendererIfAvailable() -> PetMetalRenderer? {
        if !metalInitAttempted {
            metalInitAttempted = true
            if let mr = PetMetalRenderer(onReady: { [weak self] in
                guard let self, let controller = self.controller, controller.canvas === self else { return }
                controller.renderCurrentFrame()
                // AVFoundation can finish before the hologram pipeline. A
                // single draw may still have no buffer, so arm its frame clock.
                if self.isMetalHologramReady && controller.localClip.isPortraitLoadingOrActive {
                    controller.reconcileTimers()
                }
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
        satelliteLayer.frame = bounds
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

    func setHoverZoneEnabled(_ enabled: Bool) {
        if hoverZone.trackingEnabled == enabled && hoverZone.isHidden == !enabled { return }
        hoverZone.trackingEnabled = enabled
        hoverZone.isHidden = !enabled
        if enabled { syncHoverZoneFrame() }
    }

    private func syncHoverZoneFrame() {
        guard hoverZone.trackingEnabled else { return }
        let target = metrics.proximityRect
        if hoverZone.frame != target {
            hoverZone.frame = target
        }
    }

    func releaseSurface() {
        cancelActiveDrag()
        liveHitGeometry = .empty
        liveSpriteRect = .zero
        backCtx = nil; frontCtx = nil; fallbackCtx = nil
        cachedBackKey = ""
        busyPresenceAlpha = 1.0
        bitmapPxW = 0; bitmapPxH = 0
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        backFXLayer.contents = nil
        frontFXLayer.contents = nil
        fallbackSpriteLayer.contents = nil
        fallbackSpriteLayer.opacity = 1
        metalRenderer?.metalLayer.opacity = 1
        CATransaction.commit()
        satelliteLayer.resetImmediately()
        pillLayer.resetImmediately()
        metalRenderer?.releaseAll()
        if hoverZone.trackingEnabled { hoverZone.frame = metrics.proximityRect }
    }

    func clearProximity() { controller?.handleProximityExited() }

    var currentSpriteRect: CGRect {
        liveSpriteRect.width > 4 && liveSpriteRect.height > 4 ? liveSpriteRect : metrics.characterRect
    }

    /// Single source of truth for pixel-exact visible hit-testing (satellites, visible rounded pill, opaque character silhouette).
    func hitTarget(at local: CGPoint) -> PetHitTarget {
        if let sat = satelliteLayer.hitTestSatellite(at: local) {
            return .satellite(sat)
        }
        if let pillRect = pillLayer.hitRect,
           PetAlphaHitMaskCache.roundedRectContains(pillRect, point: local, cornerRadius: min(12.5, pillRect.height * 0.5)) {
            return .pill(pillRect)
        }
        if let uv = liveHitGeometry.hitCharacterUV(localPoint: local, spriteRect: currentSpriteRect) {
            return .character(u: uv.u, v: uv.v)
        }
        return .none
    }

    var petVisibleRect: CGRect {
        liveHitGeometry.visibleCharacterRect(spriteRect: currentSpriteRect)
    }

    var visibleCharacterWidth: CGFloat {
        let r = petVisibleRect
        return r.width > 12 ? r.width : metrics.charSize
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        let local = convert(point, from: superview)
        return hitTarget(at: local).isInteractive ? self : nil
    }

    override func mouseMoved(with event: NSEvent) {
        controller?.syncCursorPassthrough(screenPoint: NSEvent.mouseLocation)
    }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool {
        guard let event else { return false }
        return hitTarget(at: convert(event.locationInWindow, from: nil)).isInteractive
    }

    override func mouseDown(with event: NSEvent) {
        let local = convert(event.locationInWindow, from: nil)
        let target = hitTarget(at: local)
        guard target.isInteractive else { return }
        if event.modifierFlags.contains(.control) {
            super.mouseDown(with: event)
            return
        }
        guard let win = window else { return }
        if hasActivePointerCapture { cancelOperation(nil) }
        switch target {
        case .satellite(let sat):
            mouseDownSatellite = sat
            mouseDownOnPill = false; mouseDownPillRect = nil
            isDragging = false; didDrag = false
            return
        case .pill(let pillRect):
            mouseDownSatellite = nil
            mouseDownOnPill = true
            mouseDownPillRect = pillRect
            isDragging = false; didDrag = false
            return
        case .character(let u, let v):
            mouseDownSatellite = nil
            mouseDownOnPill = false; mouseDownPillRect = nil
            isDragging = true
            didDrag = false
            dragStartScreen = win.convertPoint(toScreen: event.locationInWindow)
            panelStartOrigin = win.frame.origin
            if controller?.wakeOnContact(CFAbsoluteTimeGetCurrent()) == true {
                pressedPart = nil
                guidingWalk = false
                return
            }
            if event.modifierFlags.contains(.option), !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
               let controller, controller.canWalkCurrentLook {
                // A rejected guide must not take ownership of a running stroll.
                guidingWalk = controller.beginWalkGuide()
                isDragging = guidingWalk
                return
            }
            let id = liveHitGeometry.character
            let key = liveHitGeometry.primaryKey
            var paw: Float = 0
            if !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
                if key == "\(id)/idle" && PetArtCache.usesBuiltInDog(id) {
                    paw = PetTouchState.pawSide(character: id, u: u, v: v)
                } else if id == "whale", key == "whale/chibi", PetArtCache.isBundled(id, pose: "chibi") {
                    paw = PetTouchState.chibiHand(u: u, v: v)
                } else if id == "joi", let pose = controller?.bodyPoseForTouch,
                          key == "joi/\(pose)", PetArtCache.isBundled(id, pose: pose) {
                    paw = PetTouchState.joiHand(pose: pose, u: u, v: v)
                }
            }
            pressedPart = (u, v, paw)
            controller?.touch.highFive(side: paw, now: CFAbsoluteTimeGetCurrent())
            controller?.handleCharacterMouseDown(u: u, v: v)
        case .none:
            return
        }
    }

    override func mouseDragged(with event: NSEvent) { handleMouseDragged(with: event) }

    var pillHitRect: CGRect? { pillLayer.hitRect }

    override func cancelOperation(_ sender: Any?) { handleCancelOperation() }

    override func mouseUp(with event: NSEvent) { handleMouseUp(with: event) }

    override func scrollWheel(with event: NSEvent) {
        let local = convert(event.locationInWindow, from: nil)
        guard hitTarget(at: local).isInteractive else { return }
        guard event.momentumPhase == [] else { return }
        let dy = Double(event.scrollingDeltaY)
        guard abs(dy) >= 2.0 else { return }
        controller?.handleScrollWheel(deltaY: dy)
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        let local = convert(event.locationInWindow, from: nil)
        guard hitTarget(at: local).isInteractive else { return nil }
        return controller?.buildContextMenu()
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

    // Fade the two sprite backends together. The player layer sits between
    // them and the foreground effects, leaving pill and hit testing intact.
    func setProjection(_ movie: CALayer, visible: Bool, animated: Bool) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for layer in [movie, fallbackSpriteLayer, metalRenderer?.metalLayer].compactMap({ $0 }) {
            Self.fadeProjection(layer, visible: (layer === movie) == visible, animated: animated)
        }
        CATransaction.commit()
    }

    static let projectionFade = 0.30

    static func fadeProjection(_ layer: CALayer, visible: Bool, animated: Bool) {
        let old = layer.presentation()?.opacity ?? layer.opacity
        layer.removeAnimation(forKey: "projection")
        layer.opacity = visible ? 1 : 0
        guard animated else { return }
        let fade = CABasicAnimation(keyPath: "opacity")
        fade.fromValue = old
        fade.toValue = layer.opacity
        // In an opaque region the desktop contribution is (1-A) × (1-B).
        // Mirroring these curves keeps it below 1/255 over the whole fade.
        fade.timingFunction = visible
            ? CAMediaTimingFunction(controlPoints: 0.2, 1, 0.5, 1)
            : CAMediaTimingFunction(controlPoints: 0.5, 0, 0.8, 0)
        fade.duration = projectionFade
        layer.add(fade, forKey: "projection")
    }

    func commitFrame(_ snap: PetRenderSnapshot) {
        let spriteRect = resolveSpriteRect(for: snap)
        liveSpriteRect = spriteRect
        controller?.localClip.sync(snap, on: self, rect: spriteRect)
        guard bounds.width >= 8, bounds.height >= 8 else { return }
        autoreleasepool {
            let scale = min(3.0, max(1.0, window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 2.0))
            let pxW = max(2, Int(ceil(bounds.width * scale)))
            let pxH = max(2, Int(ceil(bounds.height * scale)))
            ensureBitmaps(pxW: pxW, pxH: pxH)

            let isDark = snap.state.isDark
                ?? (effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua)

            let metalOutcome = renderMetalSpriteIfPossible(snap: snap, spriteRect: spriteRect, scale: scale, isDark: isDark)
            metalRenderer?.metalLayer.isHidden = (metalOutcome == .unavailable)
            if metalOutcome == .rendered {
                fallbackCtx = nil
                if fallbackSpriteLayer.contents != nil {
                    CATransaction.begin()
                    CATransaction.setDisableActions(true)
                    fallbackSpriteLayer.contents = nil
                    CATransaction.commit()
                }
                let dynamicBack = snap.physicsPose.warmth > 0.04
                    || (snap.surpriseHaloProgress > 0.001 && snap.surpriseHaloProgress < 0.999)
                    || snap.trick.kind != .none
                if dynamicBack {
                    if backCtx == nil { backCtx = makeBitmapContext(pxW: pxW, pxH: pxH) }
                    if let ctx = backCtx {
                        ctx.clear(CGRect(x: 0, y: 0, width: CGFloat(pxW), height: CGFloat(pxH)))
                        ctx.saveGState()
                        ctx.scaleBy(x: scale, y: scale)
                        PetVectorRenderer.drawMetalBackFX(in: ctx, rect: spriteRect, snap: snap, isDark: isDark)
                        ctx.restoreGState()
                        CATransaction.begin()
                        CATransaction.setDisableActions(true)
                        backFXLayer.frame = bounds
                        backFXLayer.contentsScale = scale
                        backFXLayer.contents = ctx.makeImage()
                        CATransaction.commit()
                    }
                } else {
                    backCtx = nil
                    if backFXLayer.contents != nil {
                        cachedBackKey = ""
                        CATransaction.begin()
                        CATransaction.setDisableActions(true)
                        backFXLayer.contents = nil
                        CATransaction.commit()
                    }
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
                        PetVectorRenderer.drawMetalFrontFX(in: ctx, rect: spriteRect, snap: snap, isDark: isDark)
                        ctx.restoreGState()
                        CATransaction.begin()
                        CATransaction.setDisableActions(true)
                        frontFXLayer.frame = bounds
                        frontFXLayer.contentsScale = scale
                        frontFXLayer.contents = ctx.makeImage()
                        CATransaction.commit()
                    }
                } else {
                    frontCtx = nil
                    if frontFXLayer.contents != nil {
                        CATransaction.begin()
                        CATransaction.setDisableActions(true)
                        frontFXLayer.contents = nil
                        CATransaction.commit()
                    }
                }
            } else if metalOutcome == .unavailable {
                let ch = snap.state.character
                let activePose = snap.poseKey.isEmpty ? DesktopPetState.defaultPose(for: ch) : snap.poseKey
                let slice = snap.atlasSlice
                let fit = PetClipFit.framing(slice)
                let stillSize: Float = ch == "joi" && activePose == "hologram" ? 62 : 64
                let aiRect = DesktopPetState.isAiPersona(ch) && (slice == nil || slice?.isRecorded == true)
                    ? PetVectorRenderer.aiPortraitRect : nil
                let cellSize = aiRect.map { Float($0.width) } ?? (slice?.isRecorded == true ? (ch == "joi" ? 62 : 58) : stillSize)
                let clipSize = cellSize * fit.scale
                let fallbackImg = slice?.image ?? PetArtCache.image(for: ch, pose: activePose)
                let fallbackKey = slice?.bundleKey ?? "\(ch)/\(activePose)"
                liveHitGeometry = PetLiveHitGeometry(
                    character: ch,
                    primaryKey: fallbackKey,
                    primaryImage: fallbackImg,
                    tailKey: nil,
                    tailImage: nil,
                    tailAngleRad: 0,
                    tailTipBend: 0,
                    atlasRect: slice?.frameRect ?? SIMD4<Float>(0, 0, 1, 1),
                    dxNorm: fit.x * cellSize / 64,
                    dyNorm: (fit.y * cellSize + Float((aiRect?.midY ?? 32) - 32)) / 64,
                    angleRad: 0,
                    scaleX: 1,
                    scaleY: 1,
                    depthScale: clipSize / 64,
                    pivotV: clipSize == 64 ? 0.94 : 0.5,
                    flipScale: slice?.flipScale ?? 1.0,
                    tarsExtraWidth: 0
                )
                if fallbackCtx == nil { fallbackCtx = makeBitmapContext(pxW: pxW, pxH: pxH) }
                busyPresenceAlpha = 1.0
                if let ctx = fallbackCtx {
                    ctx.clear(CGRect(x: 0, y: 0, width: CGFloat(pxW), height: CGFloat(pxH)))
                    ctx.saveGState()
                    ctx.scaleBy(x: scale, y: scale)
                    PetVectorRenderer.drawCharacter(in: ctx, rect: spriteRect, snap: snap, isDark: isDark)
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

            let satVisible = window?.occlusionState.contains(.visible) ?? true
            let allowSatPulse = satVisible && snap.effectiveMood != "sleep" && !ProcessInfo.processInfo.isLowPowerModeEnabled
                && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
            let nearRightEdge = (controller?.isEdgeTucked == true && (controller?.edgeTuckSide ?? 0) > 0)
                || (window?.screen.map { (window?.frame.maxX ?? 0) >= $0.visibleFrame.maxX - 36 } ?? false)
            satelliteLayer.sync(
                satellites: snap.state.satellites,
                metrics: metrics,
                viewBounds: bounds,
                isDark: isDark,
                hoveredId: snap.hoveredSatellite?.id,
                allowPulse: allowSatPulse,
                mirrorLeft: nearRightEdge,
                accentHex: snap.state.accentHex,
                scale: window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 2.0
            )
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            backFXLayer.opacity = busyPresenceAlpha
            frontFXLayer.opacity = busyPresenceAlpha
            satelliteLayer.opacity = busyPresenceAlpha
            CATransaction.commit()
            let pillSpec = resolvePillContent(snap: snap, isDark: isDark)
            let isHoloAnchor = snap.state.character == "joi" && snap.poseKey == "hologram"
            let pillAnchorTopY: CGFloat = {
                if isHoloAnchor {
                    let visTop = petVisibleRect.maxY
                    if visTop.isFinite && visTop > spriteRect.minY + 24 {
                        return min(spriteRect.maxY, visTop + 6.0)
                    }
                }
                let ch = snap.state.character
                let vMin: CGFloat = ch == "rocky" ? 0.192
                    : (ch == "joi" ? 0.025 : (ch == "whale" || ch == "tars" ? 0.027
                    : (DesktopPetState.isAiPersona(ch) ? 0.033 : 0.037)))
                // Greet/walk sheets frame 1.125x around v=0.95 (projecting tall ears/horns ~0.06h above spriteRect.maxY).
                let clipLift: CGFloat = snap.atlasSlice != nil && ch != "rocky" ? spriteRect.height * 0.055 : 0.0
                let hopLift: CGFloat = max(0.0, -snap.physicsPose.dy) * (spriteRect.height / 64.0)
                    + (snap.pokeProgress > 0.001 && snap.pokeProgress < 0.999 ? sin(CGFloat(snap.pokeProgress) * .pi) * spriteRect.height * 0.07 : 0.0)
                let baseTop = spriteRect.minY + (1.0 - vMin) * spriteRect.height + clipLift + hopLift
                return ch == "rocky" ? baseTop + 4.0 : max(spriteRect.maxY + 4.0, baseTop + 6.0)
            }()
            pillLayer.sync(pill: pillSpec, snap: snap, metrics: metrics, viewBounds: bounds, scale: scale, isDark: isDark, spriteTopY: pillAnchorTopY)
            syncHoverZoneFrame()
        }
    }

    private func renderMetalSpriteIfPossible(snap: PetRenderSnapshot, spriteRect: CGRect, scale: CGFloat, isDark: Bool) -> PetMetalDrawOutcome {
        guard let mr = ensureMetalRendererIfAvailable(), mr.isReady else { return .unavailable }
        let ch = snap.state.character
        let activePose = snap.poseKey.isEmpty ? DesktopPetState.defaultPose(for: ch) : snap.poseKey
        let slice = snap.atlasSlice

        // Zero-copy Metal 3.0 Volumetric Hologram path for Blade Runner 2049 Joi clips.
        if slice == nil && ch == "joi" && activePose == "hologram",
           mr.isHologramReady,
           let holoFrame = controller?.localClip.sampleHologramFrame(
               at: CFAbsoluteTimeGetCurrent(),
               isDark: isDark,
               mood: snap.effectiveMood,
               speechAmp: snap.speech.active ? Float(snap.speech.amplitude) : 0.0
           ) {
            busyPresenceAlpha = 1.0
            mr.updateGeometry(bounds: bounds, scale: scale)
            let holoOutcome = mr.renderHologram(frame: holoFrame, viewBounds: bounds, spriteRect: spriteRect)
            if holoOutcome == .rendered {
                let maskImg = PetArtCache.image(for: "joi", pose: "hologram", allowFallback: false)
                liveHitGeometry = PetLiveHitGeometry(
                    character: "joi",
                    primaryKey: "joi/hologram",
                    primaryImage: maskImg,
                    tailKey: nil,
                    tailImage: nil,
                    tailAngleRad: 0,
                    tailTipBend: 0,
                    atlasRect: SIMD4<Float>(0, 0, 1, 1),
                    dxNorm: holoFrame.dxNorm,
                    dyNorm: holoFrame.dyNorm + holoFrame.pressDip,
                    angleRad: 0,
                    scaleX: holoFrame.scale,
                    scaleY: holoFrame.scale,
                    depthScale: 1.0,
                    pivotV: 0.50,
                    flipScale: 1.0,
                    tarsExtraWidth: 0
                )
                return .rendered
            }
            if holoOutcome == .drawableTimeout {
                return .drawableTimeout
            }
        }

        let primaryImg: CGImage
        let primaryKey: String
        var secondaryImg: CGImage? = nil
        var secondaryKey: String? = nil
        var blendT: Float = 0.0
        var blinkImg: CGImage? = nil
        var blinkKey: String? = nil
        var blinkBlend: Float = 0.0
        var talkImg: CGImage? = nil
        var talkKey: String? = nil
        var talkBlend: Float = 0.0
        var rigImg: CGImage? = nil
        var rigKey: String? = nil
        var rigWeight: Float = 0.0
        var tailImg: CGImage? = nil
        var tailKey: String? = nil
        let defPose = DesktopPetState.defaultPose(for: ch)
        let isMorphing = snap.morphProgress < 0.999
        let prevChar = snap.previousCharacter ?? ch
        let isCrossCharMorph = isMorphing && prevChar != ch
        let bundled = slice == nil && PetArtCache.isBundled(ch, pose: activePose)
        let isHeroPose = bundled && (activePose == defPose || activePose == "talk" || activePose == "blink")
        let typing = bundled && activePose == "working_b" && (ch == "pup" || ch == "golden")
        let prevIsHero = !isCrossCharMorph && (snap.previousPoseKey == defPose || snap.previousPoseKey == "talk" || snap.previousPoseKey == "blink")

        if let slice {
            primaryImg = slice.image
            primaryKey = slice.bundleKey
        } else {
            // Whale 2-layer split (`body_main.webp` + fluid `tail_back.webp`) on default idle hero pose
            let useWhaleSplit = (bundled && ch == "whale" && activePose == "idle" && !isMorphing)
            let resolvedBaseImg: CGImage?
            let resolvedBaseKey: String
            if useWhaleSplit,
               let bodyMain = PetArtCache.image(for: "whale", pose: "body_main", allowFallback: false),
               let tailBack = PetArtCache.image(for: "whale", pose: "tail_back", allowFallback: false) {
                resolvedBaseImg = bodyMain
                resolvedBaseKey = "whale/body_main"
                tailImg = tailBack
                tailKey = "whale/tail_back"
            } else {
                resolvedBaseImg = PetArtCache.image(for: ch, pose: activePose)
                resolvedBaseKey = "\(ch)/\(activePose)"
            }
            guard let baseImg = resolvedBaseImg else { return .unavailable }

            if isMorphing, let prevPose = snap.previousPoseKey, !prevPose.isEmpty, (isCrossCharMorph || prevPose != activePose),
               let prevImg = PetArtCache.image(for: prevChar, pose: prevPose) {
                primaryImg = prevImg
                primaryKey = "\(prevChar)/\(prevPose)"
                secondaryImg = baseImg
                secondaryKey = resolvedBaseKey
                blendT = Float(snap.morphProgress)
            } else {
                primaryImg = baseImg
                primaryKey = resolvedBaseKey
            }

            // P2 Slot 4: Independent lip-sync (`texTalk`) — supports default hero poses + per-outfit talk_<pose>!
            let talkPoseName = isHeroPose ? "talk" : "talk_\(activePose)"
            if bundled && !isMorphing && snap.lifePose.talkBlend > 0.005,
               let ti = PetArtCache.image(for: ch, pose: talkPoseName, allowFallback: false) {
                talkImg = ti
                talkKey = "\(ch)/\(talkPoseName)"
                talkBlend = snap.lifePose.talkBlend
            }
            // P2 Slot 3: Natural eye blink & head-pet warm squint (`texBlink`) — supports per-outfit blink_<pose>!
            let blinkPoseName = isHeroPose ? "blink" : "blink_\(activePose)"
            if bundled && !isMorphing && snap.lifePose.blinkBlend > 0.004
                && (ch == "pup" || ch == "golden" || ch == "whale" || ch == "joi" || DesktopPetState.isAiPersona(ch)),
               let bi = PetArtCache.image(for: ch, pose: blinkPoseName, allowFallback: false) {
                blinkImg = bi
                blinkKey = "\(ch)/\(blinkPoseName)"
                blinkBlend = snap.lifePose.blinkBlend
            }
            // P1: Linear RGBA8 Rig & 2.5D Depth Map (`rig.png` or calibrated `rig_<pose>.png`)
            // Keep rig disabled during cross-character morphs so incoming rig weights never warp the outgoing sprite.
            let curRigPose = isHeroPose ? "rig" : "rig_\(activePose)"
            let prevPoseVal = snap.previousPoseKey ?? ""
            let prevRigPose = prevIsHero ? "rig" : (prevPoseVal.isEmpty ? "" : "rig_\(prevPoseVal)")
            let curRig = (bundled && !isCrossCharMorph) ? PetArtCache.image(for: ch, pose: curRigPose, allowFallback: false) : nil
            let prevRig = (isMorphing && !isCrossCharMorph && !prevRigPose.isEmpty)
                ? PetArtCache.image(for: ch, pose: prevRigPose, allowFallback: false) : nil
            if let ri = curRig ?? prevRig {
                rigImg = ri
                rigKey = "\(ch)/\(curRig != nil ? curRigPose : prevRigPose)"
                if !isMorphing || (curRig != nil && prevRig != nil) {
                    rigWeight = 1.0
                } else if curRig != nil {
                    rigWeight = Float(snap.morphProgress)
                } else {
                    rigWeight = Float(1.0 - snap.morphProgress)
                }
            }
        }

        mr.updateGeometry(bounds: bounds, scale: scale)

        let fx = PetFXRenderer.motionOffset(snap: snap)
        // The monitor, furniture and thought bubble are part of this painting.
        // Only the face and wrist joints move, even while a quip is playing.
        let fixedDesk = typing && !snap.physicsPose.isDragging
        let recordedWalk = slice?.isRecorded == true
        let portrait = slice == nil && ch == "joi" && activePose == "hologram"
        let fit = portrait ? PetClipFit(scale: 62 / 64, x: 0, y: 0) : PetClipFit.framing(slice)
        let lp: PetLifePose = fixedDesk || recordedWalk || (!bundled && slice == nil) ? .neutral : snap.lifePose
        let phys = snap.physicsPose
        let spm = PetSpeechFX.motionOffset(character: ch, speech: snap.speech)

        func safe(_ v: CGFloat, _ lo: CGFloat, _ hi: CGFloat, fallback: CGFloat = 0) -> Float {
            guard v.isFinite else { return Float(fallback) }
            return Float(max(lo, min(hi, v)))
        }
        let pokeHop: CGFloat = {
            let p = snap.pokeProgress
            guard p > 0.001 && p < 0.999 else { return 0 }
            let charAmp: Double = ch == "tars" ? 0.0 : (ch == "joi" ? 0.52 : (ch == "rocky" ? 0.62 : (DesktopPetState.isAiPersona(ch) ? 0.78 : 1.0)))
            guard charAmp > 0.01 else { return 0 }
            let curve: Double = p < 0.28
                ? sin((p / 0.28) * .pi * 0.5)
                : pow(max(0.0, cos(((p - 0.28) / 0.72) * .pi * 0.5)), 1.4)
            return -CGFloat(curve * (snap.comboBoost ? 5.0 : 3.2) * charAmp)
        }()
        let totalDx = fx.dx + phys.dx + lp.dx + spm.dx
        let totalDy = fx.dy + phys.dy + lp.dy + spm.dy + pokeHop
        let totalAngle = fx.angle + phys.angle + lp.angle + spm.angle
        let artScale = PetVectorRenderer.artScale(fx.scale, phys, lp, spm)

        let tintRGB: SIMD3<Float> = {
            switch ch {
            case "joi":     return SIMD3<Float>(0.98, 0.82, 0.64)
            case "whale":   return SIMD3<Float>(0.30, 0.48, 1.00)
            case "rocky":   return SIMD3<Float>(0.98, 0.72, 0.20)
            case "tars":    return SIMD3<Float>(0.38, 0.80, 0.98)
            case "claude":  return SIMD3<Float>(0.85, 0.47, 0.34)
            case "gemini":  return SIMD3<Float>(0.42, 0.49, 1.00)
            case "chatgpt": return SIMD3<Float>(0.06, 0.64, 0.50)
            case "grok":    return SIMD3<Float>(0.88, 0.91, 0.95)
            default:        return SIMD3<Float>(1.00, 0.86, 0.68)
            }
        }()
        // Environment-harmonized presence: gently recede opacity during sustained busy work
        // when the user is not engaging, then glide briskly back to 1.0 on hover/idle/waiting/interaction.
        let isBusyMood = snap.effectiveMood == "working" || snap.effectiveMood == "reading"
        let isEngaged = snap.isHovered || snap.proximityWeight > 0.12 || snap.physicsPose.isDragging
            || snap.pokeProgress > 0.001 || snap.speech.active || snap.trick.kind != .none
            || snap.activeQuip != nil || snap.isWalking || snap.effectiveMood == "waiting" || snap.effectiveMood == "error"
        let targetPresenceAlpha: Float = {
            guard isBusyMood && !isEngaged else { return 1.0 }
            if snap.state.zenMode || snap.state.temperament == "quiet" { return 0.80 }
            if snap.state.temperament == "playful" { return 0.93 }
            return 0.88
        }()
        let dtClamped = max(0.0, min(0.12, snap.frameDt.isFinite ? snap.frameDt : (1.0 / 60.0)))
        let presenceRate: Float = targetPresenceAlpha > busyPresenceAlpha ? 10.0 : 3.2
        let blendStep = 1.0 - exp(-presenceRate * dtClamped)
        busyPresenceAlpha = max(0.76, min(1.0, busyPresenceAlpha + (targetPresenceAlpha - busyPresenceAlpha) * blendStep))
        if abs(targetPresenceAlpha - busyPresenceAlpha) < 0.004 { busyPresenceAlpha = targetPresenceAlpha }

        let themeAccentRGB: SIMD3<Float>? = {
            guard let hex = snap.state.accentHex, let c = cgColor(hex: hex), let comps = c.components, comps.count >= 3 else { return nil }
            return SIMD3<Float>(Float(comps[0]), Float(comps[1]), Float(comps[2]))
        }()
        let themeSurfaceRGB: SIMD3<Float>? = {
            guard let hex = snap.state.surfaceHex, let c = cgColor(hex: hex), let comps = c.components, comps.count >= 3 else { return nil }
            return SIMD3<Float>(Float(comps[0]), Float(comps[1]), Float(comps[2]))
        }()
        // Chromatic ground contact shadow tinted subtly to active theme surface & accent
        let shadowRGB: SIMD3<Float> = {
            let base = isDark ? SIMD3<Float>(0.020, 0.026, 0.048) : SIMD3<Float>(0.078, 0.092, 0.135)
            guard let surf = themeSurfaceRGB else { return base }
            if isDark {
                return SIMD3<Float>(
                    max(0.012, min(0.095, base.x * 0.65 + surf.x * 0.24)),
                    max(0.014, min(0.095, base.y * 0.65 + surf.y * 0.24)),
                    max(0.020, min(0.120, base.z * 0.65 + surf.z * 0.26))
                )
            }
            let acc = themeAccentRGB ?? SIMD3<Float>(0.24, 0.34, 0.56)
            return SIMD3<Float>(
                max(0.055, min(0.220, base.x * 0.58 + surf.x * 0.10 + acc.x * 0.06)),
                max(0.060, min(0.220, base.y * 0.58 + surf.y * 0.10 + acc.y * 0.06)),
                max(0.075, min(0.250, base.z * 0.58 + surf.z * 0.10 + acc.z * 0.06))
            )
        }()
        // Ambient Rim Light: Joi gets subtle cinema mood color temperature harmonized with theme accent; others blend studio/theme accent
        let joiMoodRim: (rgb: SIMD3<Float>, darkInt: Float, lightInt: Float)? = {
            guard ch == "joi" else { return nil }
            switch snap.effectiveMood {
            case "working", "reading": return (SIMD3<Float>(0.56, 0.84, 0.98), 0.104, 0.076)
            case "happy":              return (SIMD3<Float>(1.00, 0.82, 0.54), 0.106, 0.078)
            case "waiting":            return (SIMD3<Float>(1.00, 0.88, 0.52), 0.100, 0.075)
            case "error":              return (SIMD3<Float>(0.98, 0.54, 0.58), 0.108, 0.080)
            default:                   return nil
            }
        }()
        let rimRGB: SIMD3<Float> = {
            if let jr = joiMoodRim {
                if let acc = themeAccentRGB { return jr.rgb * 0.78 + acc * 0.22 }
                return jr.rgb
            }
            if let acc = themeAccentRGB {
                if !isDark {
                    if ch == "pup" || ch == "golden" { return SIMD3<Float>(acc.x * 0.45 + 0.34, acc.y * 0.45 + 0.40, acc.z * 0.45 + 0.48) }
                    return SIMD3<Float>(acc.x * 0.30 + 0.70, acc.y * 0.30 + 0.672, acc.z * 0.30 + 0.623)
                }
                return SIMD3<Float>(acc.x * 0.70 + 0.30, acc.y * 0.70 + 0.30, acc.z * 0.70 + 0.30)
            }
            if !isDark { return (ch == "pup" || ch == "golden") ? SIMD3<Float>(0.56, 0.65, 0.78) : SIMD3<Float>(1.00, 0.96, 0.89) }
            return tintRGB * 0.70 + SIMD3<Float>(0.30, 0.30, 0.30)
        }()
        let flowEnergy: Float = (snap.effectiveMood == "working" || snap.effectiveMood == "reading")
            ? Float(min(1.0, max(0.0, ((snap.state.tps ?? 30.0) - 10.0) / 140.0)))
            : 0.0
        let rimPresenceScale: Float = (0.78 + 0.22 * busyPresenceAlpha) * (1.0 + 0.16 * flowEnergy)
        let rimIntensity: Float = {
            let base: Float
            if let jr = joiMoodRim { base = isDark ? jr.darkInt : jr.lightInt }
            else if isDark { base = (ch == "joi" || ch == "rocky" || ch == "tars") ? 0.088 : 0.074 }
            else { base = (ch == "joi" || ch == "rocky" || ch == "tars") ? 0.068 : 0.055 }
            return base * rimPresenceScale
        }()

        let rockyWorking = (ch == "rocky") && (snap.effectiveMood == "working" || snap.effectiveMood == "reading" || snap.effectiveMood == "waiting")
        let ventPulse: Float = (ch == "rocky") && (snap.isAnimating || snap.speech.active || rockyWorking)
            ? Float(0.45 + 0.55 * sin(snap.phase * (rockyWorking ? 3.1 : 2.4))) * max(lp.breathEnv, snap.speech.active ? 0.92 : (rockyWorking ? 0.72 : 0.0))
            : 0.0
        // Solid 100% opaque resting sleep (gentle -8% evening lamp dim, zero ghost transparency!)
        let sleepDim: Float = (snap.effectiveMood == "sleep") ? 0.92 : 1.0

        // TARS 3D Articulated 4-Slab + Live Local-Space OLED (fall back to sprite shader during cross-skin/cross-char morphs for silky GPU crossfade!)
        let tarsFront = ch == "tars" && bundled && (activePose == "idle" || activePose == "endurance" || activePose == "talk")
        let prevSameTarsPose = !isCrossCharMorph && snap.previousPoseKey == activePose
        let tarsArticulated = tarsFront && (!isMorphing || prevSameTarsPose)
        let oledState: Float = !tarsFront ? 0.0 : (snap.effectiveMood == "error" ? 2.0 : 1.0)
        let oledHumorNorm: Float = {
            if snap.effectiveMood == "working" || snap.effectiveMood == "reading" {
                let speedFrac = Float(min(1.0, max(0.25, (snap.state.tps ?? 45.0) / 120.0)))
                return speedFrac
            }
            return Float(max(0, min(100, snap.trick.humorPct))) / 100.0
        }()
        let oledCuePulse: Float = !tarsFront ? 0.0 : (
            snap.effectiveMood == "error" || snap.effectiveMood == "waiting" || snap.speech.active || snap.trick.kind == .tarsHumorDial
                ? Float(0.65 + 0.35 * sin(snap.phase * 5.2))
                : Float(0.18 + 0.14 * sin(snap.phase * 1.4))
        )

        // Whale 2-layer tail wave: restrained +-4.8 deg calm idle, +-8.2 deg head-pat/happy/poke, silky double-harmonic bend + tailTug/scrollDown boost
        let whaleBoost = snap.whaleTailBoost.isFinite ? snap.whaleTailBoost : 0
        let tailAmp: Float = (snap.effectiveMood == "happy" || snap.pokeProgress > 0.001 || snap.physicsPose.warmth > 0.25 || abs(whaleBoost) > 0.02) ? 1.65 : 1.10
        let tailDrive = max(lp.breathEnv, Float(snap.physicsPose.warmth), snap.pokeProgress > 0.001 ? 1.0 : 0.0, min(1.0, abs(whaleBoost) * 1.4))
        let tailAngleRad: Float = tailImg != nil
            ? (sin(lp.breathPhase * 1.15) * 0.078 * tailAmp * tailDrive
                + sin(lp.breathPhase * 2.30 - 0.5) * 0.018 * tailAmp * tailDrive
                + lp.lagX * 0.52
                + whaleBoost * 0.14)
            : 0.0
        let tailTipBend: Float = tailImg != nil
            ? (cos(lp.breathPhase * 1.15) * 0.048 * tailAmp * tailDrive + whaleBoost * 0.08)
            : 0.0
        let tailHeaveY: Float = tailImg != nil
            ? (sin(lp.breathPhase * 2.30) * 0.0085 * tailAmp * tailDrive)
            : 0.0

        let walkAmount = bundled ? snap.walkAmount * (isMorphing ? blendT * blendT : 1) : 0
        let depth = (bundled || recordedWalk) && !fixedDesk ? phys.approach : 0
        let free: Float = recordedWalk || portrait ? 0 : 1 - walkAmount
        let morphScale: Float = isCrossCharMorph ? (1.0 - 0.026 * sin(blendT * .pi)) : 1.0
        let params = PetMetalDrawParams(
            character: ch,
            primaryImage: primaryImg,
            primaryKey: primaryKey,
            secondaryImage: secondaryImg,
            secondaryKey: secondaryKey,
            blinkImage: blinkImg,
            blinkKey: blinkKey,
            talkImage: talkImg,
            talkKey: talkKey,
            rigImage: rigImg,
            rigKey: rigKey,
            tailImage: tailImg,
            tailKey: tailKey,
            tailAngleRad: tailAngleRad.isFinite ? tailAngleRad : 0,
            tailTipBend: tailTipBend.isFinite ? tailTipBend : 0,
            tailHeaveY: tailHeaveY.isFinite ? tailHeaveY : 0,
            blendT: blendT.isFinite ? max(0, min(1, blendT)) : 0,
            blinkBlend: blinkBlend.isFinite ? max(0, min(1, blinkBlend)) : 0,
            talkBlend: talkBlend.isFinite ? max(0, min(1, talkBlend)) : 0,
            sleepDim: sleepDim,
            timeSec: snap.phase.isFinite ? Float(snap.phase) : 0,
            dxNorm: fixedDesk ? 0 : free * safe(totalDx / 64.0, -0.45, 0.45) + fit.x,
            dyNorm: fixedDesk ? 0 : free * safe(totalDy / 64.0, -0.45, 0.45) + PetGaitClock.planeDrop * depth + fit.groundedY,
            angleRad: fixedDesk ? 0 : free * safe(totalAngle, -0.65, 0.65),
            uniformScale: fit.scale * (1 + depth * PetGaitClock.scaleChange) * morphScale,
            scaleX: fixedDesk ? 1 : 1 + free * (Float(artScale) - 1),
            scaleY: fixedDesk ? 1 : 1 + free * (Float(artScale) - 1),
            breathPhase: lp.breathPhase.isFinite ? lp.breathPhase : 0,
            breathEnv: lp.breathEnv.isFinite ? max(0, min(1, lp.breathEnv)) : 0,
            swayX: lp.swayX.isFinite ? max(-0.10, min(0.10, lp.swayX)) : 0,
            lagX: lp.lagX.isFinite ? max(-0.10, min(0.10, lp.lagX)) : 0,
            gazeX: lp.gazeX.isFinite ? max(-1, min(1, lp.gazeX)) : 0,
            gazeY: lp.gazeY.isFinite ? max(-1, min(1, lp.gazeY)) : 0,
            tintRGB: tintRGB,
            baseAlpha: busyPresenceAlpha,
            ventPulse: ventPulse.isFinite ? ventPulse : 0,
            rimRGB: rimRGB,
            rimIntensity: rimIntensity,
            slabStepPhase: snap.isWalking ? snap.walkStridePhase : (lp.breathPhase.isFinite ? lp.breathPhase * 0.9 : 0),
            walkAmount: walkAmount,
            walkDirection: snap.walkDirection,
            oledState: oledState,
            oledHumorNorm: oledHumorNorm,
            oledCuePulse: oledCuePulse,
            shadowScale: safe(min(phys.shadowScale, lp.shadowScale), 0.55, 1.35, fallback: 1.0),
            shadowAlpha: safe((isDark ? 0.32 : 0.15) * phys.shadowAlphaScale * CGFloat(busyPresenceAlpha), 0.0, 0.55, fallback: 0.2),
            shadowRGB: shadowRGB,
            showShadow: !portrait,
            isDark: isDark,
            atlasRect: slice?.frameRect ?? SIMD4<Float>(0, 0, 1, 1),
            nextAtlasRect: slice?.nextFrameRect ?? SIMD4<Float>(0, 0, 1, 1),
            atlasFrameBlend: slice?.frameBlend ?? 0.0,
            flipScale: slice?.flipScale ?? 1.0,
            isAtlas: slice != nil,
            physicsModeOverride: slice?.physicsMode,
            tarsArticulated: tarsArticulated,
            isWalking: snap.isWalking,
            isHappyBurst: !snap.isWalking && (snap.effectiveMood == "happy" || snap.pokeProgress > 0.001),
            isWorkingMood: snap.effectiveMood == "working" || snap.effectiveMood == "reading" || snap.effectiveMood == "waiting",
            isDragging: snap.physicsPose.isDragging,
            effectiveMood: snap.effectiveMood,
            poseKey: activePose,
            skeleton: bundled ? snap.skeleton : .neutral,
            tarsReaction: snap.tarsReaction,
            tarsSlabRig: snap.tarsSlabRig,
            frameDt: snap.frameDt,
            flowEnergy: snap.flowEnergy,
            flowBeatSign: snap.flowBeatSign,
            tarsSaluteProgress: snap.tarsSaluteProgress,
            tarsWindmillProgress: snap.tarsWindmillProgress,
            rigWeight: rigWeight,
            projectsLight: ch == "joi" && (controller?.presentationStyle ?? snap.state.style) == "hologram" && !portrait && (bundled || recordedWalk)
        )
        let outcome = mr.render(params: params, viewBounds: bounds, spriteRect: spriteRect)
        let rendered = outcome == .rendered
        let dynPivotV: Float = max(0.24, min(0.95, params.skeleton.header.w.isFinite ? params.skeleton.header.w : 0.95))
        if outcome != .drawableTimeout {
            liveHitGeometry = PetLiveHitGeometry(
                character: ch,
                primaryKey: primaryKey,
                primaryImage: primaryImg,
                tailKey: tailKey,
                tailImage: tailImg,
                tailAngleRad: tailAngleRad.isFinite ? tailAngleRad : 0,
                tailTipBend: tailTipBend.isFinite ? tailTipBend : 0,
                atlasRect: params.atlasRect,
                dxNorm: params.dxNorm,
                dyNorm: params.dyNorm,
                angleRad: params.angleRad,
                scaleX: params.scaleX,
                scaleY: params.scaleY,
                depthScale: params.uniformScale,
                pivotV: tarsArticulated ? 0.94 : (slice != nil ? 0.95 : dynPivotV),
                flipScale: params.flipScale,
                tarsExtraWidth: tarsArticulated ? (snap.tarsSlabRig?.lastMaxExtraWidth ?? 0) : 0,
                skeleton: rendered && !tarsArticulated ? params.skeleton : .neutral,
                walk: rendered ? params.walk : nil,
                sleeves: rendered ? params.sleeves : .empty
            )
        }
        return outcome
    }
}
