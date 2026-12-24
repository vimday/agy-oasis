import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPet.swift
// Native macOS Floating Desktop Robot (NSPanel) for agy-oasis.
// - Strictly lazy-allocated (never constructs NSPanel/CGBitmapContext/timers while hidden or on --probe).
// - Non-activating borderless floating panel with click-through transparent wings.
// - 2x Retina CoreGraphics procedural vector rendering on a shared 64x64 normalized grid
//   for `pup` (Line Pup), `rocky` (Pentagonal Mineral Robot), and `joi` (Emanator Hologram).
// - Event-driven 24fps DispatchSourceTimer active ONLY during motion/bursts; 0.0% idle CPU.

// MARK: - 1. State & Protocol Models

struct DesktopPetState: Equatable {
    var visible = false
    var mirrored = false
    var autoHideOnMirror = true
    var character = "pup"        // "pup" | "rocky" | "joi"
    var size = "md"              // "sm" | "md" | "lg"
    var alwaysOnTop = true
    var showSpeechBubble = true
    var anchor = "bottomRight"   // "bottomRight" | "bottomLeft" | "topRight" | "custom"
    var x: Double? = nil
    var y: Double? = nil
    var mood = "idle"            // "idle" | "working" | "reading" | "waiting" | "happy" | "error" | "sleep"
    var statusLabel: String? = nil
    var toolName: String? = nil
    var tps: Double? = nil
    var ctxPct: Int? = nil
    var locale = "en"
    var isDark: Bool? = nil
    var accentHex: String? = nil

    var effectiveVisible: Bool {
        visible && !(mirrored && autoHideOnMirror)
    }

    var isChinese: Bool {
        locale.lowercased().hasPrefix("zh")
    }

    static func parse(_ obj: [String: Any], fallback: DesktopPetState = DesktopPetState()) -> DesktopPetState {
        var s = fallback
        if let v = obj["visible"] as? Bool { s.visible = v }
        if let m = obj["mirrored"] as? Bool { s.mirrored = m }
        if let a = obj["autoHideOnMirror"] as? Bool { s.autoHideOnMirror = a }
        if let ch = (obj["character"] as? String)?.lowercased(), ["pup", "rocky", "joi"].contains(ch) {
            s.character = ch
        }
        if let sz = (obj["size"] as? String)?.lowercased(), ["sm", "md", "lg"].contains(sz) {
            s.size = sz
        }
        if let top = obj["alwaysOnTop"] as? Bool { s.alwaysOnTop = top }
        if let sb = obj["showSpeechBubble"] as? Bool { s.showSpeechBubble = sb }
        if let anc = obj["anchor"] as? String {
            switch anc {
            case "bottomRight", "bottomLeft", "topRight", "custom": s.anchor = anc
            default: break
            }
        }
        if obj["x"] is NSNull {
            s.x = nil
        } else if let xVal = parseFiniteDouble(obj["x"]) {
            s.x = xVal
        }
        if obj["y"] is NSNull {
            s.y = nil
        } else if let yVal = parseFiniteDouble(obj["y"]) {
            s.y = yVal
        }
        if let rawMood = (obj["mood"] as? String)?.lowercased() {
            s.mood = normalizeMood(rawMood)
        }
        if obj["statusLabel"] is NSNull {
            s.statusLabel = nil
        } else if let lbl = obj["statusLabel"] as? String {
            s.statusLabel = lbl.isEmpty ? nil : String(lbl.prefix(40))
        }
        if obj["toolName"] is NSNull {
            s.toolName = nil
        } else if let tool = obj["toolName"] as? String {
            s.toolName = tool.isEmpty ? nil : String(tool.prefix(32))
        }
        if obj["tps"] is NSNull {
            s.tps = nil
        } else if let t = parseFiniteDouble(obj["tps"]) {
            s.tps = max(0, min(9999, t))
        }
        if obj["ctxPct"] is NSNull {
            s.ctxPct = nil
        } else if let pct = parseFiniteDouble(obj["ctxPct"]) {
            s.ctxPct = max(0, min(100, Int(pct.rounded())))
        }
        if let loc = obj["locale"] as? String, !loc.isEmpty {
            s.locale = String(loc.prefix(16))
        }
        if obj["isDark"] is NSNull {
            s.isDark = nil
        } else if let dark = obj["isDark"] as? Bool {
            s.isDark = dark
        }
        if obj["accentHex"] is NSNull {
            s.accentHex = nil
        } else if let hex = obj["accentHex"] as? String, !hex.isEmpty {
            s.accentHex = String(hex.prefix(16))
        }
        return s
    }

    static func normalizeMood(_ raw: String) -> String {
        switch raw {
        case "working", "thinking", "solving", "composing": return "working"
        case "reading", "searching": return "reading"
        case "waiting", "awaiting", "breathing": return "waiting"
        case "happy", "complete", "done": return "happy"
        case "error", "alert": return "error"
        case "sleep", "sleeping", "zen": return "sleep"
        default: return "idle"
        }
    }

    private static func parseFiniteDouble(_ raw: Any?) -> Double? {
        if let d = raw as? Double, d.isFinite { return d }
        if let i = raw as? Int { return Double(i) }
        if let n = raw as? NSNumber {
            let d = n.doubleValue
            if d.isFinite { return d }
        }
        return nil
    }
}

struct DesktopPetEvent {
    let kind: String      // "poke" | "tool" | "done" | "waiting" | "error" | "speech"
    let label: String?
    let quip: String?
    let durationMs: Int

    static func parse(_ obj: [String: Any]) -> DesktopPetEvent {
        let kind = (obj["kind"] as? String)?.lowercased() ?? "poke"
        let label = (obj["label"] as? String).flatMap { $0.isEmpty ? nil : String($0.prefix(40)) }
        let quip = (obj["quip"] as? String).flatMap { $0.isEmpty ? nil : String($0.prefix(64)) }
        let rawDur: Int
        if let i = obj["durationMs"] as? Int {
            rawDur = i
        } else if let d = obj["durationMs"] as? Double, d.isFinite {
            rawDur = Int(d.rounded())
        } else {
            rawDur = 2500
        }
        return DesktopPetEvent(kind: kind, label: label, quip: quip, durationMs: max(600, min(6000, rawDur)))
    }
}

struct PetLayoutMetrics {
    let panelSize: NSSize
    let charSize: CGFloat
    let pillFontSize: CGFloat

    static func forSize(_ size: String) -> PetLayoutMetrics {
        switch size {
        case "sm": return PetLayoutMetrics(panelSize: NSSize(width: 136, height: 104), charSize: 58, pillFontSize: 9.5)
        case "lg": return PetLayoutMetrics(panelSize: NSSize(width: 208, height: 162), charSize: 92, pillFontSize: 11.0)
        default:   return PetLayoutMetrics(panelSize: NSSize(width: 168, height: 132), charSize: 74, pillFontSize: 10.5)
        }
    }

    var characterRect: CGRect {
        CGRect(
            x: floor((panelSize.width - charSize) / 2.0),
            y: 6.0,
            width: charSize,
            height: charSize
        )
    }

    var characterHitRect: CGRect {
        characterRect.insetBy(dx: -4.0, dy: -4.0)
    }
}

struct PetRenderSnapshot {
    let state: DesktopPetState
    let effectiveMood: String
    let phase: Double
    let blinking: Bool
    let pokeProgress: Double  // 0...1 while poke hop is active, 0 otherwise
    let isHovered: Bool
    let activeQuip: String?
}


// MARK: - 4. Non-Activating Panel & Interactive Click-Through Canvas View

private final class PetPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

/// Transparent hover tracking zone pinned strictly to the character body rect.
/// `hitTest` returns `nil` so clicks/drags pass through to `PetCanvasView`, while
/// its `NSTrackingArea` keeps hover strictly scoped away from transparent wings.
private final class PetHoverZoneView: NSView {
    weak var delegateView: PetCanvasView?
    private var trackingArea: NSTrackingArea?

    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingArea { removeTrackingArea(existing) }
        let area = NSTrackingArea(
            rect: .zero,
            options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingArea = area
    }

    override func mouseEntered(with event: NSEvent) {
        delegateView?.setHovered(true)
    }

    override func mouseExited(with event: NSEvent) {
        delegateView?.setHovered(false)
    }
}

private final class PetCanvasView: NSView {
    weak var controller: OasisDesktopPetPanel?

    private var bitmapCtx: CGContext?
    private var bitmapPxW = 0
    private var bitmapPxH = 0
    private var metrics = PetLayoutMetrics.forSize("md")
    private var visiblePillRect: CGRect? = nil
    private let hoverZone = PetHoverZoneView(frame: .zero)

    private var isDragging = false
    private var didDrag = false
    private var dragStartScreen = CGPoint.zero
    private var panelStartOrigin = CGPoint.zero

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        layer?.backgroundColor = CGColor.clear
        hoverZone.delegateView = self
        addSubview(hoverZone)
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
        wantsLayer = true
        hoverZone.delegateView = self
        addSubview(hoverZone)
    }

    override var isOpaque: Bool { false }

    func updateMetrics(_ next: PetLayoutMetrics) {
        metrics = next
        hoverZone.frame = next.characterHitRect
    }

    func releaseSurface() {
        bitmapCtx = nil
        bitmapPxW = 0
        bitmapPxH = 0
        visiblePillRect = nil
        layer?.contents = nil
    }

    func setHovered(_ hovered: Bool) {
        controller?.handleHoverChanged(hovered)
    }

    /// Click-through transparent wings: only character body and visible micro-pill accept pointer hits.
    override func hitTest(_ point: NSPoint) -> NSView? {
        let local = convert(point, from: superview)
        if metrics.characterHitRect.contains(local) { return self }
        if let pillRect = visiblePillRect, pillRect.contains(local) { return self }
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
        }
        guard didDrag else { return }
        let rawOrigin = CGPoint(x: panelStartOrigin.x + dx, y: panelStartOrigin.y + dy)
        let snapped = OasisDesktopPetPanel.clampAndSnap(origin: rawOrigin, size: win.frame.size)
        win.setFrameOrigin(snapped)
    }

    override func mouseUp(with event: NSEvent) {
        guard isDragging else { return }
        isDragging = false
        if didDrag {
            didDrag = false
            if let origin = window?.frame.origin {
                controller?.handleDragFinished(origin: origin)
            }
            return
        }
        if event.clickCount >= 2 {
            controller?.handleDoubleClick()
        } else {
            controller?.handleSingleClick()
        }
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        controller?.buildContextMenu()
    }

    func commitFrame(_ snap: PetRenderSnapshot) {
        guard bounds.width >= 8, bounds.height >= 8 else { return }
        autoreleasepool {
            let scale = min(2.0, max(1.0, window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 2.0))
            let pxW = max(2, Int(ceil(bounds.width * scale)))
            let pxH = max(2, Int(ceil(bounds.height * scale)))
            if bitmapCtx == nil || bitmapPxW != pxW || bitmapPxH != pxH {
                let bi = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)
                bitmapCtx = CGContext(
                    data: nil, width: pxW, height: pxH, bitsPerComponent: 8,
                    bytesPerRow: pxW * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: bi.rawValue
                )
                bitmapPxW = pxW
                bitmapPxH = pxH
            }
            guard let ctx = bitmapCtx else { return }
            ctx.clear(CGRect(x: 0, y: 0, width: CGFloat(pxW), height: CGFloat(pxH)))
            ctx.saveGState()
            ctx.scaleBy(x: scale, y: scale)

            let isDark = snap.state.isDark
                ?? (effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua)

            // 1. Character artwork inside characterRect on 64x64 grid
            PetVectorRenderer.drawCharacter(in: ctx, rect: metrics.characterRect, snap: snap, isDark: isDark)

            // 2. Floating micro-pill (speech/quip burst OR live hover telemetry)
            let pillSpec = resolvePillContent(snap: snap)
            if let pill = pillSpec {
                visiblePillRect = drawMicroPill(in: ctx, text: pill.text, isSpeech: pill.isSpeech, snap: snap, isDark: isDark)
            } else {
                visiblePillRect = nil
            }

            ctx.restoreGState()
            layer?.contentsScale = scale
            layer?.contents = ctx.makeImage()
        }
    }

    private func resolvePillContent(snap: PetRenderSnapshot) -> (text: String, isSpeech: Bool)? {
        if let quip = snap.activeQuip, !quip.isEmpty, snap.state.showSpeechBubble {
            return (quip, true)
        }
        guard snap.isHovered else { return nil }
        var parts: [String] = []
        if let label = snap.state.statusLabel, !label.isEmpty {
            parts.append(label)
        } else if let tool = snap.state.toolName, !tool.isEmpty,
                  (snap.effectiveMood == "working" || snap.effectiveMood == "reading") {
            parts.append(tool)
        } else {
            parts.append(PetQuipBook.moodLabel(snap.effectiveMood, isChinese: snap.state.isChinese))
        }
        if let tps = snap.state.tps, tps > 0.5 {
            parts.append("\(Int(tps.rounded())) t/s")
        }
        if let pct = snap.state.ctxPct {
            parts.append("\(pct)%")
        }
        return (parts.joined(separator: " · "), false)
    }

    private func drawMicroPill(
        in ctx: CGContext, text: String, isSpeech: Bool, snap: PetRenderSnapshot, isDark: Bool
    ) -> CGRect {
        let fg = isDark
            ? NSColor(calibratedRed: 0.95, green: 0.95, blue: 0.93, alpha: 1.0)
            : NSColor(calibratedRed: 0.11, green: 0.11, blue: 0.13, alpha: 1.0)
        let bg = isDark
            ? NSColor(calibratedRed: 0.09, green: 0.09, blue: 0.11, alpha: 0.93)
            : NSColor(calibratedRed: 0.98, green: 0.98, blue: 0.97, alpha: 0.96)
        let border = isDark
            ? NSColor(calibratedWhite: 1.0, alpha: 0.16)
            : NSColor(calibratedWhite: 0.0, alpha: 0.13)

        let pStyle = NSMutableParagraphStyle()
        pStyle.lineBreakMode = .byTruncatingTail
        pStyle.alignment = .left

        let font = NSFont.monospacedDigitSystemFont(ofSize: metrics.pillFontSize, weight: .medium)
        let attrs: [NSAttributedString.Key: Any] = [
            .font: font,
            .foregroundColor: fg,
            .paragraphStyle: pStyle,
        ]
        let attrText = NSAttributedString(string: text, attributes: attrs)
        let measured = attrText.size()

        let dotAreaW: CGFloat = 14.0
        let padH: CGFloat = 9.0
        let maxW = max(64.0, bounds.width - 8.0)
        let pillW = min(maxW, max(54.0, ceil(measured.width) + dotAreaW + padH * 2.0))
        let pillH = max(21.0, ceil(measured.height) + 8.0)
        let pillX = floor((bounds.width - pillW) / 2.0)
        let pillY = min(bounds.height - pillH - 3.0, metrics.characterRect.maxY + 7.0)
        let pillRect = CGRect(x: pillX, y: pillY, width: pillW, height: pillH)

        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)

        // Subtle wallpaper separation halo
        let outerHalo = NSBezierPath(roundedRect: pillRect.insetBy(dx: -1.0, dy: -1.0), xRadius: (pillH + 2) / 2, yRadius: (pillH + 2) / 2)
        (isDark ? NSColor(calibratedWhite: 0.0, alpha: 0.32) : NSColor(calibratedWhite: 1.0, alpha: 0.45)).setFill()
        outerHalo.fill()

        let pillPath = NSBezierPath(roundedRect: pillRect, xRadius: pillH / 2.0, yRadius: pillH / 2.0)
        bg.setFill()
        pillPath.fill()
        border.setStroke()
        pillPath.lineWidth = 1.0
        pillPath.stroke()

        // Speech pointer tail when showing a quip burst
        if isSpeech {
            let tail = NSBezierPath()
            let midX = pillRect.midX
            tail.move(to: NSPoint(x: midX - 4.0, y: pillRect.minY + 0.5))
            tail.line(to: NSPoint(x: midX, y: pillRect.minY - 3.5))
            tail.line(to: NSPoint(x: midX + 4.0, y: pillRect.minY + 0.5))
            tail.close()
            bg.setFill()
            tail.fill()
        }

        // Mood/character indicator dot
        let dotCG = moodAccentCGColor(snap.effectiveMood, accentHex: snap.state.accentHex)
        let dotColor = NSColor(cgColor: dotCG) ?? NSColor.systemTeal
        let dotY = pillRect.midY
        dotColor.withAlphaComponent(0.26).setFill()
        NSBezierPath(ovalIn: CGRect(x: pillRect.minX + 6.5, y: dotY - 4.5, width: 9.0, height: 9.0)).fill()
        dotColor.setFill()
        NSBezierPath(ovalIn: CGRect(x: pillRect.minX + 8.5, y: dotY - 2.5, width: 5.0, height: 5.0)).fill()

        // Crisp CJK/Latin measured text (unflipped graphics context)
        let textX = pillRect.minX + padH + dotAreaW - 2.0
        let textW = max(12.0, pillRect.maxX - textX - padH + 2.0)
        let textRect = CGRect(x: textX, y: pillRect.midY - measured.height / 2.0, width: textW, height: measured.height)
        attrText.draw(in: textRect)

        NSGraphicsContext.restoreGraphicsState()
        return pillRect
    }
}

// MARK: - 5. OasisDesktopPetPanel Singleton Controller (Zero-Idle, Lazy-Allocated)

final class OasisDesktopPetPanel: NSObject {
    static let shared = OasisDesktopPetPanel()

    private let stateLock = NSLock()
    private var sharedVisibleFlag = false
    private var latestParsedState = DesktopPetState()

    private var panel: PetPanel?
    private var canvas: PetCanvasView?
    private var state = DesktopPetState()

    private var frameTimer: DispatchSourceTimer?
    private var sleepWorkItem: DispatchWorkItem?
    private var screenSleepObserver: NSObjectProtocol?
    private var screenWakeObserver: NSObjectProtocol?

    private var screenAsleep = false
    private var isAutoSleeping = false
    private var isHovered = false
    private var phase: Double = 0.0
    private var lastTickAt: CFAbsoluteTime = 0
    private var burstUntil: CFAbsoluteTime = 0
    private var pokeStartedAt: CFAbsoluteTime = 0
    private var pokeDuration: CFAbsoluteTime = 0
    private var activeQuip: String? = nil
    private var burstMoodOverride: String? = nil
    private var quipCounter = 0

    private override init() { super.init() }

    // MARK: Thread-Safe Command Ingress

    func handleUpdateCommand(_ obj: [String: Any]) -> Bool {
        stateLock.lock()
        let next = DesktopPetState.parse(obj, fallback: latestParsedState)
        latestParsedState = next
        let effective = next.effectiveVisible
        sharedVisibleFlag = effective
        stateLock.unlock()

        if !effective {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.state = next
                self.hideAndRelease()
            }
            return false
        }

        DispatchQueue.main.async { [weak self] in
            self?.applyOnMain(next)
        }
        return true
    }

    func handleEventCommand(_ obj: [String: Any]) -> Bool {
        stateLock.lock()
        let visibleNow = sharedVisibleFlag
        stateLock.unlock()
        guard visibleNow else { return false }

        let ev = DesktopPetEvent.parse(obj)
        DispatchQueue.main.async { [weak self] in
            self?.applyEventOnMain(ev)
        }
        return true
    }

    func handleHideCommand() {
        stateLock.lock()
        latestParsedState.visible = false
        sharedVisibleFlag = false
        stateLock.unlock()

        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.state.visible = false
            self.hideAndRelease()
        }
    }

    private func syncLockedState(_ mutate: (inout DesktopPetState) -> Void) {
        stateLock.lock()
        mutate(&latestParsedState)
        sharedVisibleFlag = latestParsedState.effectiveVisible
        stateLock.unlock()
    }

    // MARK: Main-Thread Lifecycle & Zero-Idle Timer Management

    func hideAndRelease() {
        stopFrameTimer()
        cancelSleepWorkItem()
        isHovered = false
        isAutoSleeping = false
        burstUntil = 0
        pokeDuration = 0
        activeQuip = nil
        burstMoodOverride = nil
        if let panel, panel.isVisible {
            panel.orderOut(nil)
        }
        canvas?.releaseSurface()
    }

    private func applyOnMain(_ next: DesktopPetState) {
        let prev = state
        state = next

        if !next.effectiveVisible || screenAsleep {
            hideAndRelease()
            return
        }

        let wasHidden = (panel == nil || panel?.isVisible != true)
        let sizeChanged = prev.size != next.size
        let anchorChanged = prev.anchor != next.anchor || prev.x != next.x || prev.y != next.y
        let moodChanged = prev.mood != next.mood

        ensurePanelCreated()
        guard let panel, let canvas else { return }

        panel.level = next.alwaysOnTop ? .floating : .normal
        let metrics = PetLayoutMetrics.forSize(next.size)

        if wasHidden || sizeChanged || anchorChanged {
            let origin = resolveOrigin(for: next, size: metrics.panelSize, currentOrigin: wasHidden ? nil : panel.frame.origin)
            panel.setFrame(NSRect(origin: origin, size: metrics.panelSize), display: false)
            canvas.frame = NSRect(origin: .zero, size: metrics.panelSize)
            canvas.updateMetrics(metrics)
        }

        if next.mood != "idle" {
            isAutoSleeping = false
            cancelSleepWorkItem()
        }

        if moodChanged {
            if next.mood == "happy" || next.mood == "error" {
                burstUntil = max(burstUntil, CFAbsoluteTimeGetCurrent() + 2.5)
                burstMoodOverride = nil
            } else if next.mood == "idle" {
                isAutoSleeping = false
            }
        }

        renderCurrentFrame()
        if !panel.isVisible {
            panel.orderFrontRegardless()
        }
        reconcileTimers()
    }

    private func applyEventOnMain(_ ev: DesktopPetEvent) {
        guard state.effectiveVisible, !screenAsleep, panel != nil else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let durSec = Double(ev.durationMs) / 1000.0
        isAutoSleeping = false
        cancelSleepWorkItem()
        quipCounter += 1

        let resolvedQuip = ev.quip ?? PetQuipBook.defaultEventQuip(
            character: state.character,
            kind: ev.kind,
            label: ev.label,
            isChinese: state.isChinese,
            counter: quipCounter
        )
        if state.showSpeechBubble, let resolvedQuip, !resolvedQuip.isEmpty {
            activeQuip = resolvedQuip
        }

        switch ev.kind {
        case "poke":
            pokeStartedAt = now
            pokeDuration = min(0.65, durSec)
            burstMoodOverride = "happy"
        case "done":
            pokeStartedAt = now
            pokeDuration = 0.55
            burstMoodOverride = "happy"
        case "error":
            burstMoodOverride = "error"
        case "waiting":
            burstMoodOverride = "waiting"
        case "tool":
            if state.mood == "idle" || state.mood == "sleep" {
                burstMoodOverride = "working"
            }
        default:
            break
        }

        burstUntil = max(burstUntil, now + durSec)
        renderCurrentFrame()
        reconcileTimers()
    }

    private func effectiveMoodNow(_ now: CFAbsoluteTime) -> String {
        if now < burstUntil, let override = burstMoodOverride {
            return override
        }
        if state.mood == "idle" && isAutoSleeping {
            return "sleep"
        }
        return state.mood
    }

    private func shouldRunAnimationTimer(_ now: CFAbsoluteTime) -> Bool {
        guard state.effectiveVisible, !screenAsleep, panel?.isVisible == true else { return false }
        if now < burstUntil { return true }
        let mood = effectiveMoodNow(now)
        return mood == "working" || mood == "reading" || mood == "waiting"
    }

    private func reconcileTimers() {
        let now = CFAbsoluteTimeGetCurrent()
        if shouldRunAnimationTimer(now) {
            cancelSleepWorkItem()
            startFrameTimerIfNeeded()
        } else {
            stopFrameTimer()
            if state.effectiveVisible && !screenAsleep && panel?.isVisible == true
                && state.mood == "idle" && !isAutoSleeping && !isHovered {
                scheduleSleepWorkItem()
            } else {
                cancelSleepWorkItem()
            }
        }
    }

    private func startFrameTimerIfNeeded() {
        guard frameTimer == nil else { return }
        lastTickAt = CFAbsoluteTimeGetCurrent()
        let timer = DispatchSource.makeTimerSource(queue: .main)
        // 24fps (41.67ms) with 8ms coalescing leeway for Apple Silicon power efficiency.
        timer.schedule(deadline: .now() + .microseconds(41_667), repeating: .microseconds(41_667), leeway: .milliseconds(8))
        timer.setEventHandler { [weak self] in self?.onAnimationTick() }
        frameTimer = timer
        timer.resume()
    }

    private func stopFrameTimer() {
        frameTimer?.cancel()
        frameTimer = nil
    }

    private func scheduleSleepWorkItem() {
        guard sleepWorkItem == nil else { return }
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.sleepWorkItem = nil
            guard self.state.effectiveVisible, !self.screenAsleep,
                  self.panel?.isVisible == true, self.state.mood == "idle",
                  !self.isHovered, CFAbsoluteTimeGetCurrent() >= self.burstUntil else { return }
            self.isAutoSleeping = true
            self.renderCurrentFrame()
            self.stopFrameTimer()
        }
        sleepWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(15), execute: work)
    }

    private func cancelSleepWorkItem() {
        sleepWorkItem?.cancel()
        sleepWorkItem = nil
    }

    private func onAnimationTick() {
        guard state.effectiveVisible, !screenAsleep, panel?.isVisible == true else {
            stopFrameTimer()
            return
        }
        let now = CFAbsoluteTimeGetCurrent()
        let dt = min(0.1, max(0.008, now - lastTickAt))
        lastTickAt = now
        phase += dt

        if burstUntil > 0 && now >= burstUntil {
            burstUntil = 0
            pokeDuration = 0
            activeQuip = nil
            burstMoodOverride = nil
            renderCurrentFrame()
            reconcileTimers()
            return
        }

        renderCurrentFrame()
    }

    private func renderCurrentFrame() {
        guard let canvas else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let mood = effectiveMoodNow(now)
        let blinkCycle = phase.truncatingRemainder(dividingBy: 4.2)
        let blinking = blinkCycle > 4.02
        let pokeProgress: Double
        if pokeDuration > 0 && now >= pokeStartedAt && now < pokeStartedAt + pokeDuration {
            pokeProgress = (now - pokeStartedAt) / pokeDuration
        } else {
            pokeProgress = 0
        }
        let snap = PetRenderSnapshot(
            state: state,
            effectiveMood: mood,
            phase: phase,
            blinking: blinking,
            pokeProgress: pokeProgress,
            isHovered: isHovered,
            activeQuip: now < burstUntil ? activeQuip : nil
        )
        canvas.commitFrame(snap)
    }

    // MARK: Lazy Panel Creation & Display Notifications

    private func ensurePanelCreated() {
        guard panel == nil else { return }
        let metrics = PetLayoutMetrics.forSize(state.size)
        let p = PetPanel(
            contentRect: NSRect(origin: .zero, size: metrics.panelSize),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: true
        )
        p.isOpaque = false
        p.backgroundColor = .clear
        p.hasShadow = false
        p.level = state.alwaysOnTop ? .floating : .normal
        p.hidesOnDeactivate = false
        p.ignoresMouseEvents = false
        p.isMovable = false
        p.isMovableByWindowBackground = false
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]

        let view = PetCanvasView(frame: NSRect(origin: .zero, size: metrics.panelSize))
        view.controller = self
        view.updateMetrics(metrics)
        p.contentView = view

        panel = p
        canvas = view
        installDisplaySleepObserversIfNeeded()
    }

    private func installDisplaySleepObserversIfNeeded() {
        guard screenSleepObserver == nil else { return }
        let nc = NSWorkspace.shared.notificationCenter
        screenSleepObserver = nc.addObserver(
            forName: NSWorkspace.screensDidSleepNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self else { return }
            self.screenAsleep = true
            self.hideAndRelease()
        }
        screenWakeObserver = nc.addObserver(
            forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self else { return }
            self.screenAsleep = false
            if self.state.effectiveVisible {
                self.applyOnMain(self.state)
            }
        }
    }

    // MARK: Multi-Display Positioning & Clamping

    private func resolveOrigin(for st: DesktopPetState, size: NSSize, currentOrigin: CGPoint?) -> CGPoint {
        if st.anchor == "custom", let x = st.x, let y = st.y {
            return Self.clampAndSnap(origin: CGPoint(x: x, y: y), size: size, snapEdges: false)
        }
        if st.anchor == "custom", let currentOrigin {
            return Self.clampAndSnap(origin: currentOrigin, size: size, snapEdges: false)
        }
        guard let screen = NSScreen.main ?? NSScreen.screens.first else {
            return CGPoint(x: 120, y: 80)
        }
        let vf = screen.visibleFrame
        switch st.anchor {
        case "bottomLeft":
            return CGPoint(x: floor(vf.minX + 12), y: floor(vf.minY + 14))
        case "topRight":
            return CGPoint(x: floor(vf.maxX - size.width - 12), y: floor(vf.maxY - size.height - 12))
        default: // bottomRight
            return CGPoint(x: floor(vf.maxX - size.width - 12), y: floor(vf.minY + 14))
        }
    }

    static func clampAndSnap(origin: CGPoint, size: NSSize, snapEdges: Bool = true) -> CGPoint {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return origin }
        let center = CGPoint(x: origin.x + size.width / 2.0, y: origin.y + size.height / 2.0)

        let targetScreen = screens.first { $0.frame.contains(center) } ?? screens.min { a, b in
            distanceSquared(from: center, to: a.visibleFrame) < distanceSquared(from: center, to: b.visibleFrame)
        } ?? screens[0]

        let vf = targetScreen.visibleFrame
        let minX = vf.minX
        let maxX = max(vf.minX, vf.maxX - size.width)
        let minY = vf.minY
        let maxY = max(vf.minY, vf.maxY - size.height)

        var x = min(maxX, max(minX, origin.x))
        var y = min(maxY, max(minY, origin.y))

        if snapEdges {
            let snap: CGFloat = 12.0
            if abs(x - minX) <= snap { x = minX }
            else if abs(x - maxX) <= snap { x = maxX }
            if abs(y - minY) <= snap { y = minY }
            else if abs(y - maxY) <= snap { y = maxY }
        }
        return CGPoint(x: floor(x), y: floor(y))
    }

    private static func distanceSquared(from p: CGPoint, to r: CGRect) -> CGFloat {
        let dx = max(r.minX - p.x, 0, p.x - r.maxX)
        let dy = max(r.minY - p.y, 0, p.y - r.maxY)
        return dx * dx + dy * dy
    }

    // MARK: Mouse Interactions & Reverse Action Events

    func handleHoverChanged(_ hovered: Bool) {
        guard state.effectiveVisible, panel?.isVisible == true else { return }
        guard isHovered != hovered else { return }
        isHovered = hovered
        if hovered {
            isAutoSleeping = false
            cancelSleepWorkItem()
        }
        renderCurrentFrame()
        reconcileTimers()
    }

    func handleDragFinished(origin: CGPoint) {
        guard state.effectiveVisible else { return }
        let rx = Double(origin.x.rounded())
        let ry = Double(origin.y.rounded())
        state.anchor = "custom"
        state.x = rx
        state.y = ry
        syncLockedState { $0.anchor = "custom"; $0.x = rx; $0.y = ry }
        emitPetAction(["action": "moved", "x": rx, "y": ry, "anchor": "custom"])
    }

    func handleSingleClick() {
        guard state.effectiveVisible else { return }
        let now = CFAbsoluteTimeGetCurrent()
        isAutoSleeping = false
        cancelSleepWorkItem()
        quipCounter += 1
        pokeStartedAt = now
        pokeDuration = 0.60
        burstMoodOverride = "happy"
        burstUntil = now + 2.5
        if state.showSpeechBubble {
            activeQuip = PetQuipBook.nextPokeQuip(character: state.character, isChinese: state.isChinese, counter: quipCounter)
        }
        renderCurrentFrame()
        reconcileTimers()
        emitPetAction(["action": "poke"])
    }

    func handleDoubleClick() {
        guard state.effectiveVisible else { return }
        activateHostApplication()
        emitPetAction(["action": "focusHost"])
    }

    private func activateHostApplication() {
        let apps = NSWorkspace.shared.runningApplications
        let target = apps.first { app in
            guard app.activationPolicy == .regular else { return false }
            let bid = app.bundleIdentifier?.lowercased() ?? ""
            let name = app.localizedName?.lowercased() ?? ""
            return bid.contains("antigravity") || name.contains("antigravity")
        }
        guard let app = target else { return }
        if #available(macOS 14.0, *) {
            app.activate()
        } else {
            app.activate(options: [.activateIgnoringOtherApps])
        }
    }

    private func emitPetAction(_ fields: [String: Any]) {
        stateLock.lock()
        let allowEmit = sharedVisibleFlag || (fields["action"] as? String == "hide")
        stateLock.unlock()
        guard allowEmit else { return }
        var payload: [String: Any] = ["event": "pet.action"]
        for (k, v) in fields { payload[k] = v }
        writeStdoutLine(payload)
    }

    // MARK: Right-Click Native NSMenu

    func buildContextMenu() -> NSMenu {
        let zh = state.isChinese
        let menu = NSMenu(title: "Oasis Desktop Pet")

        let chars: [(id: String, title: String)] = [
            ("pup", zh ? "线条小狗 · Line Pup" : "Line Pup"),
            ("rocky", zh ? "Rocky · 五足石晶机器人" : "Rocky"),
            ("joi", zh ? "Joi · 全息投影伴侣" : "Joi"),
        ]
        for item in chars {
            let mi = NSMenuItem(title: item.title, action: #selector(menuSelectCharacter(_:)), keyEquivalent: "")
            mi.target = self
            mi.representedObject = item.id
            mi.state = (state.character == item.id) ? .on : .off
            menu.addItem(mi)
        }

        menu.addItem(.separator())

        let sizes: [(id: String, title: String)] = [
            ("sm", zh ? "尺寸: S (小)" : "Size: S"),
            ("md", zh ? "尺寸: M (中)" : "Size: M"),
            ("lg", zh ? "尺寸: L (大)" : "Size: L"),
        ]
        for sz in sizes {
            let mi = NSMenuItem(title: sz.title, action: #selector(menuSelectSize(_:)), keyEquivalent: "")
            mi.target = self
            mi.representedObject = sz.id
            mi.state = (state.size == sz.id) ? .on : .off
            menu.addItem(mi)
        }

        menu.addItem(.separator())

        let topItem = NSMenuItem(
            title: zh ? "始终置顶" : "Always on Top",
            action: #selector(menuToggleAlwaysOnTop(_:)),
            keyEquivalent: ""
        )
        topItem.target = self
        topItem.state = state.alwaysOnTop ? .on : .off
        menu.addItem(topItem)

        let focusItem = NSMenuItem(
            title: zh ? "聚焦 Antigravity" : "Focus Antigravity",
            action: #selector(menuFocusHost(_:)),
            keyEquivalent: ""
        )
        focusItem.target = self
        menu.addItem(focusItem)

        menu.addItem(.separator())

        let hideItem = NSMenuItem(
            title: zh ? "隐藏桌面伙伴" : "Hide Desktop Pet",
            action: #selector(menuHidePet(_:)),
            keyEquivalent: ""
        )
        hideItem.target = self
        menu.addItem(hideItem)

        return menu
    }

    @objc private func menuSelectCharacter(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String, ["pup", "rocky", "joi"].contains(id) else { return }
        var next = state
        next.character = id
        syncLockedState { $0.character = id }
        applyOnMain(next)
        emitPetAction(["action": "setCharacter", "character": id])
    }

    @objc private func menuSelectSize(_ sender: NSMenuItem) {
        guard let sz = sender.representedObject as? String, ["sm", "md", "lg"].contains(sz) else { return }
        var next = state
        next.size = sz
        syncLockedState { $0.size = sz }
        applyOnMain(next)
        emitPetAction(["action": "setSize", "size": sz])
    }

    @objc private func menuToggleAlwaysOnTop(_ sender: NSMenuItem) {
        var next = state
        next.alwaysOnTop = !state.alwaysOnTop
        let top = next.alwaysOnTop
        syncLockedState { $0.alwaysOnTop = top }
        applyOnMain(next)
        emitPetAction(["action": "setAlwaysOnTop", "alwaysOnTop": top])
    }

    @objc private func menuFocusHost(_ sender: NSMenuItem) {
        activateHostApplication()
        emitPetAction(["action": "focusHost"])
    }

    @objc private func menuHidePet(_ sender: NSMenuItem) {
        syncLockedState { $0.visible = false }
        state.visible = false
        hideAndRelease()
        emitPetAction(["action": "hide"])
    }
}
