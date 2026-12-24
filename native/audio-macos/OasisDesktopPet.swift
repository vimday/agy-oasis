import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPet.swift
// Native macOS Floating Desktop Pet (NSPanel) for agy-oasis.
// - Strictly lazy-allocated (never constructs NSPanel/CGBitmapContext/timers while hidden or on --probe).
// - Non-activating borderless floating panel with click-through transparent wings.
// - 3x Retina sRGB/BGRA CoreGraphics rendering on a shared 64x64 normalized grid for
//   `pup` (小白), `golden` (小金毛), `rocky` (Project Hail Mary Eridian), and `joi` (BR2049 Hologram).
// - Event-driven 24fps DispatchSourceTimer active ONLY during motion/bursts; 0.0% idle CPU.

// Models live in OasisDesktopPetModel.swift; renderers live in OasisDesktopPetRenderers.swift.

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

    private(set) var isDragging = false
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
        if let pill = visiblePillRect {
            hoverZone.frame = metrics.characterHitRect.union(pill.insetBy(dx: -2, dy: -2))
        } else {
            hoverZone.frame = metrics.characterHitRect
        }
    }

    func releaseSurface() {
        isDragging = false
        didDrag = false
        bitmapCtx = nil
        bitmapPxW = 0
        bitmapPxH = 0
        visiblePillRect = nil
        hoverZone.frame = metrics.characterHitRect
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
            controller?.handleDragStarted()
        }
        guard didDrag else { return }
        let rawOrigin = CGPoint(x: panelStartOrigin.x + dx, y: panelStartOrigin.y + dy)
        let bounded = OasisDesktopPetPanel.boundDuringDrag(origin: rawOrigin, size: win.frame.size, pointer: cur)
        win.setFrameOrigin(bounded)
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
                let snapped = OasisDesktopPetPanel.clampAndSnap(origin: win.frame.origin, size: win.frame.size, pointer: NSEvent.mouseLocation, snapEdges: true)
                win.setFrameOrigin(snapped)
                controller?.handleDragFinished(origin: snapped)
            }
            return
        }
        if event.clickCount >= 2 {
            controller?.handleDoubleClick()
        } else if event.clickCount == 1 {
            controller?.scheduleSingleClick()
        }
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        controller?.buildContextMenu()
    }

    func commitFrame(_ snap: PetRenderSnapshot) {
        guard bounds.width >= 8, bounds.height >= 8 else { return }
        autoreleasepool {
            let scale = min(3.0, max(1.0, window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 2.0))
            let pxW = max(2, Int(ceil(bounds.width * scale)))
            let pxH = max(2, Int(ceil(bounds.height * scale)))
            if bitmapCtx == nil || bitmapPxW != pxW || bitmapPxH != pxH {
                let bi = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
                bitmapCtx = CGContext(
                    data: nil, width: pxW, height: pxH, bitsPerComponent: 8,
                    bytesPerRow: pxW * 4, space: petRgbSpace, bitmapInfo: bi.rawValue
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
            syncHoverZoneFrame()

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
            ? NSColor(srgbRed: 0.95, green: 0.95, blue: 0.93, alpha: 1.0)
            : NSColor(srgbRed: 0.11, green: 0.11, blue: 0.13, alpha: 1.0)
        let bg = isDark
            ? NSColor(srgbRed: 0.09, green: 0.09, blue: 0.11, alpha: 0.93)
            : NSColor(srgbRed: 0.98, green: 0.98, blue: 0.97, alpha: 0.96)
        let border = isDark
            ? NSColor(srgbRed: 1.0, green: 1.0, blue: 1.0, alpha: 0.16)
            : NSColor(srgbRed: 0.0, green: 0.0, blue: 0.0, alpha: 0.13)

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

        let singleLineH = ceil(font.ascender - font.descender + font.leading)
        let dotAreaW: CGFloat = 14.0
        let padH: CGFloat = 9.0
        let maxW = max(64.0, bounds.width - 8.0)
        let pillW = min(maxW, max(54.0, ceil(measured.width) + dotAreaW + padH * 2.0))
        let pillH = max(21.0, singleLineH + 8.0)
        let pillX = floor((bounds.width - pillW) / 2.0)
        let pillY = min(bounds.height - pillH - 3.0, metrics.characterRect.maxY + 7.0)
        let pillRect = CGRect(x: pillX, y: pillY, width: pillW, height: pillH)

        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)

        // Subtle wallpaper separation halo
        let outerHalo = NSBezierPath(roundedRect: pillRect.insetBy(dx: -1.0, dy: -1.0), xRadius: (pillH + 2) / 2, yRadius: (pillH + 2) / 2)
        (isDark ? NSColor(srgbRed: 0.0, green: 0.0, blue: 0.0, alpha: 0.32) : NSColor(srgbRed: 1.0, green: 1.0, blue: 1.0, alpha: 0.45)).setFill()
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
    private var stateRevision: UInt64 = 0
    private var localOverrideUntil: CFAbsoluteTime = 0
    private var localOverrideState: DesktopPetState? = nil

    private var panel: PetPanel?
    private var canvas: PetCanvasView?
    private var state = DesktopPetState()

    private var frameTimer: DispatchSourceTimer?
    private var sleepWorkItem: DispatchWorkItem?
    private var bubbleWorkItem: DispatchWorkItem?
    private var singleClickWorkItem: DispatchWorkItem?
    private var screenSleepObserver: NSObjectProtocol?
    private var screenWakeObserver: NSObjectProtocol?
    private var screenParamObserver: NSObjectProtocol?
    private var appResignObserver: NSObjectProtocol?

    private var screenAsleep = false
    private var isAutoSleeping = false
    private var isHovered = false
    private var isDraggingPanel = false
    private var phase: Double = 0.0
    private var lastTickAt: CFAbsoluteTime = 0
    private var burstUntil: CFAbsoluteTime = 0
    private var bubbleUntil: CFAbsoluteTime = 0
    private var pokeStartedAt: CFAbsoluteTime = 0
    private var pokeDuration: CFAbsoluteTime = 0
    private var lastPokeAt: CFAbsoluteTime = 0
    private var pokeStreak = 0
    private var comboActive = false
    private var activeQuip: String? = nil
    private var burstMoodOverride: String? = nil
    private var quipCounter = 0

    private override init() { super.init() }

    // MARK: Thread-Safe Command Ingress

    func handleUpdateCommand(_ obj: [String: Any]) -> Bool {
        let now = CFAbsoluteTimeGetCurrent()
        let liveMirrored = isAnyDisplayMirrored()
        stateLock.lock()
        var next = DesktopPetState.parse(obj, fallback: latestParsedState)
        if obj["mirrored"] == nil {
            next.mirrored = liveMirrored
        } else if next.autoHideOnMirror && liveMirrored {
            next.mirrored = true
        }
        // An explicit show command from Studio/CLI always supersedes any stale local hide guard.
        if (obj["visible"] as? Bool) == true && localOverrideState?.visible == false {
            localOverrideState = nil
            localOverrideUntil = 0
        }
        if now < localOverrideUntil, let ov = localOverrideState {
            next.visible = ov.visible
            next.character = ov.character
            next.size = ov.size
            next.anchor = ov.anchor
            next.x = ov.x
            next.y = ov.y
            next.alwaysOnTop = ov.alwaysOnTop
            next.showSpeechBubble = ov.showSpeechBubble
        }
        latestParsedState = next
        stateRevision &+= 1
        let rev = stateRevision
        let effective = next.effectiveVisible
        sharedVisibleFlag = effective
        stateLock.unlock()

        DispatchQueue.main.async { [weak self] in
            self?.drainLatestStateOnMain(expectedRev: rev)
        }
        return effective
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
        localOverrideState = nil
        localOverrideUntil = 0
        stateRevision &+= 1
        let rev = stateRevision
        sharedVisibleFlag = false
        stateLock.unlock()

        DispatchQueue.main.async { [weak self] in
            self?.drainLatestStateOnMain(expectedRev: rev)
        }
    }

    private func drainLatestStateOnMain(expectedRev: UInt64) {
        stateLock.lock()
        let currentRev = stateRevision
        let next = latestParsedState
        stateLock.unlock()
        guard currentRev == expectedRev else { return }
        if next.visible { installDisplaySleepObserversIfNeeded() }
        if !next.effectiveVisible {
            state = next
            hideAndRelease()
        } else {
            applyOnMain(next)
        }
    }

    @discardableResult
    private func syncLockedState(_ mutate: (inout DesktopPetState) -> Void, guardLocal: Bool = true) -> DesktopPetState {
        stateLock.lock()
        mutate(&latestParsedState)
        if guardLocal {
            localOverrideState = latestParsedState
            localOverrideUntil = CFAbsoluteTimeGetCurrent() + 0.65
        } else {
            localOverrideState = nil
            localOverrideUntil = 0
        }
        stateRevision &+= 1
        let snapshot = latestParsedState
        sharedVisibleFlag = snapshot.effectiveVisible
        stateLock.unlock()
        return snapshot
    }

    // MARK: Main-Thread Lifecycle & Zero-Idle Timer Management

    func hideAndRelease() {
        stopFrameTimer()
        cancelSleepWorkItem()
        cancelBubbleWorkItem()
        cancelSingleClickWorkItem()
        isHovered = false
        isDraggingPanel = false
        isAutoSleeping = false
        burstUntil = 0
        bubbleUntil = 0
        pokeDuration = 0
        comboActive = false
        activeQuip = nil
        burstMoodOverride = nil
        if let panel, panel.isVisible {
            panel.orderOut(nil)
        }
        canvas?.releaseSurface()
        PetArtCache.releaseAll()
    }

    private func applyOnMain(_ next: DesktopPetState) {
        let prev = state
        var resolved = next
        if resolved.autoHideOnMirror && isAnyDisplayMirrored() {
            resolved.mirrored = true
        }
        state = resolved
        if !resolved.showSpeechBubble {
            activeQuip = nil
            bubbleUntil = 0
            cancelBubbleWorkItem()
        }

        if !resolved.effectiveVisible || screenAsleep {
            hideAndRelease()
            return
        }

        let wasHidden = (panel == nil || panel?.isVisible != true)
        let sizeChanged = prev.size != resolved.size
        let anchorChanged = prev.anchor != resolved.anchor || prev.x != resolved.x || prev.y != resolved.y
        let moodChanged = prev.mood != resolved.mood

        ensurePanelCreated()
        guard let panel, let canvas else { return }

        panel.level = resolved.alwaysOnTop ? .floating : .normal
        let metrics = PetLayoutMetrics.forSize(resolved.size)

        if !isDraggingPanel && (wasHidden || sizeChanged || anchorChanged) {
            let oldSize = wasHidden ? nil : panel.frame.size
            let curOrigin = wasHidden ? nil : panel.frame.origin
            let origin = resolveOrigin(for: resolved, size: metrics.panelSize, currentOrigin: curOrigin, previousSize: oldSize, preferredScreen: panel.screen)
            panel.setFrame(NSRect(origin: origin, size: metrics.panelSize), display: false)
            canvas.frame = NSRect(origin: .zero, size: metrics.panelSize)
            canvas.updateMetrics(metrics)
            if resolved.anchor == "custom" && sizeChanged {
                let rx = Double(origin.x.rounded()), ry = Double(origin.y.rounded())
                if resolved.x != rx || resolved.y != ry {
                    state.x = rx; state.y = ry
                    syncLockedState({ $0.x = rx; $0.y = ry }, guardLocal: false)
                }
            }
        }

        if resolved.mood != "idle" {
            isAutoSleeping = false
            cancelSleepWorkItem()
        }

        if moodChanged {
            if resolved.mood == "happy" || resolved.mood == "error" {
                burstUntil = max(burstUntil, CFAbsoluteTimeGetCurrent() + 2.5)
                burstMoodOverride = nil
            } else if resolved.mood == "idle" {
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
            bubbleUntil = max(bubbleUntil, now + durSec)
        }

        switch ev.kind {
        case "poke":
            pokeStartedAt = now
            pokeDuration = min(0.65, durSec)
            comboActive = false
            burstMoodOverride = "happy"
            burstUntil = max(burstUntil, now + durSec)
        case "done":
            pokeStartedAt = now
            pokeDuration = 0.55
            comboActive = false
            burstMoodOverride = "happy"
            burstUntil = max(burstUntil, now + durSec)
        case "error":
            comboActive = false
            burstMoodOverride = "error"
            burstUntil = max(burstUntil, now + durSec)
        case "waiting":
            comboActive = false
            burstMoodOverride = "waiting"
            burstUntil = max(burstUntil, now + durSec)
        case "tool":
            if state.mood == "idle" || state.mood == "sleep" {
                burstMoodOverride = "working"
                burstUntil = max(burstUntil, now + durSec)
            }
        default:
            // Speech-only event: clear any prior mood override and use zero-CPU one-shot bubble expiry.
            burstMoodOverride = nil
            pokeDuration = 0
            comboActive = false
            burstUntil = 0
        }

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
            cancelBubbleWorkItem()
            startFrameTimerIfNeeded()
        } else {
            stopFrameTimer()
            if activeQuip != nil && bubbleUntil > now {
                scheduleBubbleWorkItem(until: bubbleUntil)
            } else {
                cancelBubbleWorkItem()
            }
            if state.effectiveVisible && !screenAsleep && panel?.isVisible == true
                && state.mood == "idle" && !isAutoSleeping && !isHovered && activeQuip == nil {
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

    private func scheduleBubbleWorkItem(until deadline: CFAbsoluteTime) {
        cancelBubbleWorkItem()
        let delay = max(0.05, deadline - CFAbsoluteTimeGetCurrent())
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.bubbleWorkItem = nil
            if CFAbsoluteTimeGetCurrent() >= self.bubbleUntil {
                self.bubbleUntil = 0
                self.activeQuip = nil
                self.renderCurrentFrame()
                self.reconcileTimers()
            }
        }
        bubbleWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    private func cancelBubbleWorkItem() {
        bubbleWorkItem?.cancel()
        bubbleWorkItem = nil
    }

    private func scheduleSleepWorkItem() {
        guard sleepWorkItem == nil else { return }
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.sleepWorkItem = nil
            let now = CFAbsoluteTimeGetCurrent()
            guard self.state.effectiveVisible, !self.screenAsleep,
                  self.panel?.isVisible == true, self.state.mood == "idle",
                  !self.isHovered, now >= self.burstUntil, now >= self.bubbleUntil else { return }
            self.isAutoSleeping = true
            self.stopFrameTimer()
            self.renderCurrentFrame()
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

        var settled = false
        if burstUntil > 0 && now >= burstUntil {
            burstUntil = 0
            pokeDuration = 0
            comboActive = false
            burstMoodOverride = nil
            settled = true
        }
        if bubbleUntil > 0 && now >= bubbleUntil {
            bubbleUntil = 0
            activeQuip = nil
            settled = true
        }
        if settled {
            reconcileTimers()
            renderCurrentFrame()
            return
        }

        renderCurrentFrame()
    }

    private func renderCurrentFrame() {
        guard let canvas else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let mood = effectiveMoodNow(now)
        let animating = (frameTimer != nil)
        let pokeProgress: Double
        if animating && pokeDuration > 0 && now >= pokeStartedAt && now < pokeStartedAt + pokeDuration {
            pokeProgress = (now - pokeStartedAt) / pokeDuration
        } else {
            pokeProgress = 0
        }
        let snap = PetRenderSnapshot(
            state: state,
            effectiveMood: mood,
            phase: animating ? phase : 0.0,
            isAnimating: animating,
            pokeProgress: pokeProgress,
            comboBoost: comboActive && pokeProgress > 0,
            isHovered: isHovered,
            activeQuip: now < bubbleUntil ? activeQuip : nil
        )
        canvas.commitFrame(snap)
    }

    func handleBackingOrAppearanceChanged() {
        guard state.effectiveVisible, panel?.isVisible == true else { return }
        renderCurrentFrame()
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
            if self.state.visible { self.applyOnMain(self.state) }
        }
        screenParamObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self else { return }
            let mirrored = isAnyDisplayMirrored()
            var next = self.state
            next.mirrored = mirrored
            self.syncLockedState({ $0.mirrored = mirrored }, guardLocal: false)
            if !next.effectiveVisible {
                self.state = next
                self.hideAndRelease()
            } else if let panel = self.panel, panel.isVisible, !self.isDraggingPanel {
                let metrics = PetLayoutMetrics.forSize(next.size)
                let clamped = self.resolveOrigin(for: next, size: metrics.panelSize, currentOrigin: panel.frame.origin, previousSize: panel.frame.size, preferredScreen: panel.screen)
                panel.setFrameOrigin(clamped)
                if next.anchor == "custom" {
                    let rx = Double(clamped.x.rounded()), ry = Double(clamped.y.rounded())
                    next.x = rx; next.y = ry
                    self.syncLockedState({ $0.x = rx; $0.y = ry }, guardLocal: false)
                }
                self.state = next
                self.renderCurrentFrame()
            } else if next.effectiveVisible && !self.screenAsleep {
                self.applyOnMain(next)
            }
        }
        appResignObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didResignActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self, self.isDraggingPanel else { return }
            self.canvas?.cancelActiveDrag()
            self.handleDragCancelled()
        }
    }

    // MARK: Multi-Display Positioning & Clamping

    private func resolveOrigin(
        for st: DesktopPetState, size: NSSize, currentOrigin: CGPoint?, previousSize: NSSize? = nil, preferredScreen: NSScreen? = nil
    ) -> CGPoint {
        if st.anchor == "custom" {
            let explicitCoords = (st.x != nil && st.y != nil) ? CGPoint(x: st.x!, y: st.y!) : nil
            let base: CGPoint?
            if let cur = currentOrigin, let prevSz = previousSize, prevSz != size,
               explicitCoords == nil || (abs(explicitCoords!.x - cur.x) < 1 && abs(explicitCoords!.y - cur.y) < 1) {
                base = CGPoint(x: cur.x + (prevSz.width - size.width) / 2.0, y: cur.y)
            } else if let explicitCoords {
                base = explicitCoords
            } else {
                base = currentOrigin
            }
            if let base {
                return Self.clampAndSnap(origin: base, size: size, pointer: nil, snapEdges: false)
            }
        }
        guard let screen = preferredScreen ?? NSScreen.screens.first ?? NSScreen.main else {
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

    static func boundDuringDrag(origin: CGPoint, size: NSSize, pointer: CGPoint) -> CGPoint {
        clampAndSnap(origin: origin, size: size, pointer: pointer, snapEdges: false)
    }

    static func clampAndSnap(origin: CGPoint, size: NSSize, pointer: CGPoint? = nil, snapEdges: Bool = true) -> CGPoint {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return CGPoint(x: 120, y: 80) }
        let probe = pointer ?? CGPoint(x: origin.x + size.width / 2.0, y: origin.y + size.height / 2.0)

        let targetScreen = screens.first { $0.frame.contains(probe) } ?? screens.min { a, b in
            distanceSquared(from: probe, to: a.visibleFrame) < distanceSquared(from: probe, to: b.visibleFrame)
        } ?? screens[0]

        let vf = targetScreen.visibleFrame
        let minX = vf.minX, maxX = max(vf.minX, vf.maxX - size.width)
        let minY = vf.minY, maxY = max(vf.minY, vf.maxY - size.height)

        var x = min(maxX, max(minX, origin.x))
        var y = min(maxY, max(minY, origin.y))

        if snapEdges {
            let snap: CGFloat = 12.0
            let hasLeftNeighbor = screens.contains { $0 != targetScreen && abs($0.frame.maxX - targetScreen.frame.minX) < 8 }
            let hasRightNeighbor = screens.contains { $0 != targetScreen && abs($0.frame.minX - targetScreen.frame.maxX) < 8 }
            if !hasLeftNeighbor && abs(x - minX) <= snap { x = minX }
            else if !hasRightNeighbor && abs(x - maxX) <= snap { x = maxX }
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

    func handleDragStarted() {
        cancelSingleClickWorkItem()
        isDraggingPanel = true
    }

    func handleDragCancelled() {
        isDraggingPanel = false
    }

    private func cancelSingleClickWorkItem() {
        singleClickWorkItem?.cancel()
        singleClickWorkItem = nil
    }

    func scheduleSingleClick() {
        cancelSingleClickWorkItem()
        let delay = min(0.24, max(0.14, NSEvent.doubleClickInterval * 0.55))
        let work = DispatchWorkItem { [weak self] in
            self?.singleClickWorkItem = nil
            self?.handleSingleClick()
        }
        singleClickWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    func handleDragFinished(origin: CGPoint) {
        isDraggingPanel = false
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
        pokeStreak = (now - lastPokeAt <= 2.2) ? (pokeStreak + 1) : 1
        lastPokeAt = now
        let isCombo = pokeStreak >= 3 && pokeStreak % 3 == 0
        quipCounter += 1
        pokeStartedAt = now
        pokeDuration = isCombo ? 0.78 : 0.60
        comboActive = isCombo
        burstMoodOverride = "happy"
        burstUntil = now + (isCombo ? 3.0 : 2.5)
        bubbleUntil = burstUntil
        if state.showSpeechBubble {
            activeQuip = isCombo
                ? PetQuipBook.comboQuip(character: state.character, isChinese: state.isChinese)
                : PetQuipBook.nextPokeQuip(character: state.character, isChinese: state.isChinese, counter: quipCounter)
        }
        renderCurrentFrame()
        reconcileTimers()
        emitPetAction(["action": "poke", "combo": isCombo])
    }

    func handleDoubleClick() {
        cancelSingleClickWorkItem()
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
        if let bundleURL = app.bundleURL {
            let cfg = NSWorkspace.OpenConfiguration()
            cfg.activates = true
            NSWorkspace.shared.openApplication(at: bundleURL, configuration: cfg) { _, err in
                if err != nil {
                    DispatchQueue.main.async { _ = app.activate(options: [.activateAllWindows, .activateIgnoringOtherApps]) }
                }
            }
        } else {
            _ = app.activate(options: [.activateAllWindows, .activateIgnoringOtherApps])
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
            ("pup", zh ? "线条小狗 · 小白" : "Maltese (Line Pup)"),
            ("golden", zh ? "线条小狗 · 小金毛" : "Golden (Line Pup)"),
            ("rocky", zh ? "石头 · Rocky" : "Rocky · Eridian"),
            ("joi", zh ? "Joi · 全息伴侣" : "Joi · Hologram"),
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

        let snapItem = NSMenuItem(title: zh ? "吸附到角落" : "Snap to Corner", action: nil, keyEquivalent: "")
        let snapSub = NSMenu(title: "Corner")
        for (id, title) in [("bottomRight", zh ? "右下角" : "Bottom Right"), ("bottomLeft", zh ? "左下角" : "Bottom Left"), ("topRight", zh ? "右上角" : "Top Right")] {
            let mi = NSMenuItem(title: title, action: #selector(menuSelectAnchor(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = id; mi.state = (state.anchor == id) ? .on : .off
            snapSub.addItem(mi)
        }
        snapItem.submenu = snapSub
        menu.addItem(snapItem)

        let bubbleItem = NSMenuItem(title: zh ? "状态气泡" : "Speech Bubbles", action: #selector(menuToggleSpeechBubble(_:)), keyEquivalent: "")
        bubbleItem.target = self; bubbleItem.state = state.showSpeechBubble ? .on : .off
        menu.addItem(bubbleItem)

        let topItem = NSMenuItem(title: zh ? "始终置顶" : "Always on Top", action: #selector(menuToggleAlwaysOnTop(_:)), keyEquivalent: "")
        topItem.target = self; topItem.state = state.alwaysOnTop ? .on : .off
        menu.addItem(topItem)

        let focusItem = NSMenuItem(title: zh ? "聚焦 Antigravity" : "Focus Antigravity", action: #selector(menuFocusHost(_:)), keyEquivalent: "")
        focusItem.target = self
        menu.addItem(focusItem)

        menu.addItem(.separator())

        let hideItem = NSMenuItem(title: zh ? "隐藏桌面伙伴" : "Hide Desktop Pet", action: #selector(menuHidePet(_:)), keyEquivalent: "")
        hideItem.target = self
        menu.addItem(hideItem)

        return menu
    }

    @objc private func menuSelectAnchor(_ sender: NSMenuItem) {
        guard let anc = sender.representedObject as? String, ["bottomRight", "bottomLeft", "topRight"].contains(anc) else { return }
        let next = syncLockedState { $0.anchor = anc; $0.x = nil; $0.y = nil }
        applyOnMain(next)
        emitPetAction(["action": "setAnchor", "anchor": anc])
    }

    @objc private func menuToggleSpeechBubble(_ sender: NSMenuItem) {
        let show = !state.showSpeechBubble
        if !show { activeQuip = nil; bubbleUntil = 0; cancelBubbleWorkItem() }
        let next = syncLockedState { $0.showSpeechBubble = show }
        applyOnMain(next)
        emitPetAction(["action": "setShowSpeechBubble", "showSpeechBubble": show])
    }

    @objc private func menuSelectCharacter(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String, ["pup", "golden", "rocky", "joi"].contains(id) else { return }
        activeQuip = nil; bubbleUntil = 0; cancelBubbleWorkItem()
        let next = syncLockedState { $0.character = id }
        applyOnMain(next)
        emitPetAction(["action": "setCharacter", "character": id])
    }

    @objc private func menuSelectSize(_ sender: NSMenuItem) {
        guard let sz = sender.representedObject as? String, ["sm", "md", "lg"].contains(sz) else { return }
        let next = syncLockedState { $0.size = sz }
        applyOnMain(next)
        emitPetAction(["action": "setSize", "size": sz])
    }

    @objc private func menuToggleAlwaysOnTop(_ sender: NSMenuItem) {
        let top = !state.alwaysOnTop
        let next = syncLockedState { $0.alwaysOnTop = top }
        applyOnMain(next)
        emitPetAction(["action": "setAlwaysOnTop", "alwaysOnTop": top])
    }

    @objc private func menuFocusHost(_ sender: NSMenuItem) {
        activateHostApplication()
        emitPetAction(["action": "focusHost"])
    }

    @objc private func menuHidePet(_ sender: NSMenuItem) {
        _ = syncLockedState({ $0.visible = false }, guardLocal: false)
        state.visible = false
        hideAndRelease()
        emitPetAction(["action": "hide"])
    }
}
