import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetLayout.swift
// Multi-display layout, Force Touch haptics, screen sleep/wake/space observers, visual-bounds clamping,
// edge snapping, and host activation.

enum PetHaptics {
    private static var lastFiredAt: CFAbsoluteTime = 0

    static func perform(_ pattern: NSHapticFeedbackManager.FeedbackPattern, minInterval: CFAbsoluteTime = 0.035) {
        guard Thread.isMainThread else { return }
        let st = OasisDesktopPetPanel.shared.state
        guard !st.zenMode, !st.mirrored else { return }
        let now = CFAbsoluteTimeGetCurrent()
        guard (now - lastFiredAt) >= minInterval else { return }
        lastFiredAt = now
        NSHapticFeedbackManager.defaultPerformer.perform(pattern, performanceTime: .now)
    }
}

extension OasisDesktopPetPanel {
    func installDisplaySleepObserversIfNeeded() {
        guard screenSleepObserver == nil else { return }
        let nc = NSWorkspace.shared.notificationCenter
        motionPreferenceObserver = nc.addObserver(
            forName: NSWorkspace.accessibilityDisplayOptionsDidChangeNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self, self.state.effectiveVisible else { return }
            if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
                self.physicsState.cancelLocomotion()
            }
            self.renderCurrentFrame()
            self.reconcileTimers()
        }
        func markUnavailable(_ mutate: @escaping (OasisDesktopPetPanel) -> Void) -> (Notification) -> Void {
            return { [weak self] _ in
                guard let self else { return }
                mutate(self)
                self.hideAndRelease()
            }
        }
        screenSleepObserver = nc.addObserver(forName: NSWorkspace.screensDidSleepNotification, object: nil, queue: .main, using: markUnavailable { $0.displayAsleep = true })
        sessionResignObserver = nc.addObserver(forName: NSWorkspace.sessionDidResignActiveNotification, object: nil, queue: .main, using: markUnavailable { $0.sessionResigned = true })
        func restoreAvailable(_ mutate: @escaping (OasisDesktopPetPanel) -> Void) -> (Notification) -> Void {
            return { [weak self] _ in
                guard let self else { return }
                mutate(self)
                guard !self.screenAsleep else { return }
                if !self.drainLatestStateOnMainIfNeeded() && self.state.visible {
                    self.applyOnMain(self.state)
                }
                if self.state.visible {
                    self.scheduleSpaceOcclusionRecheck()
                } else {
                    self.removeDisplaySleepObservers()
                }
            }
        }
        screenWakeObserver = nc.addObserver(forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main, using: restoreAvailable { $0.displayAsleep = false })
        systemWakeObserver = nc.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main, using: restoreAvailable { $0.displayAsleep = false })
        sessionActiveObserver = nc.addObserver(forName: NSWorkspace.sessionDidBecomeActiveNotification, object: nil, queue: .main, using: restoreAvailable { $0.sessionResigned = false })
        let dnc = DistributedNotificationCenter.default()
        screenLockObserver = dnc.addObserver(forName: Notification.Name("com.apple.screenIsLocked"), object: nil, queue: .main, using: markUnavailable { $0.screenLocked = true })
        screenUnlockObserver = dnc.addObserver(forName: Notification.Name("com.apple.screenIsUnlocked"), object: nil, queue: .main, using: restoreAvailable { $0.screenLocked = false })
        spaceChangeObserver = nc.addObserver(
            forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self, self.state.effectiveVisible, !self.screenAsleep, !self.isDraggingPanel else { return }
            if let panel = self.panel {
                if !panel.isVisible || (self.state.alwaysOnTop && !panel.isOnActiveSpace) {
                    panel.orderFrontRegardless()
                }
                self.syncOcclusionState(for: panel, forceRenderIfVisible: self.state.character == "joi")
                self.scheduleSpaceOcclusionRecheck()
            } else {
                self.applyOnMain(self.state)
            }
        }
        workspaceActivateObserver = nc.addObserver(
            forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main
        ) { [weak self] note in
            let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
            self?.handleWorkspaceAppActivated(app)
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
                self.physicsState.cancelLocomotion()
                self.clearEdgeTuck()
                self.clearWindowPerch()
                let metrics = PetLayoutMetrics.forSize(next.size, character: next.character)
                let clamped = self.resolveOrigin(for: next, size: metrics.panelSize, metrics: metrics, currentOrigin: panel.frame.origin, previousSize: panel.frame.size, preferredScreen: panel.screen)
                panel.setFrameOrigin(clamped)
                if next.anchor == "custom" {
                    let rx = Double(clamped.x.rounded()), ry = Double(clamped.y.rounded())
                    if next.x != rx || next.y != ry {
                        next.x = rx; next.y = ry
                        self.syncLockedState({ $0.x = rx; $0.y = ry }, fields: ["x", "y"])
                        self.emitPetAction(["action": "moved", "x": rx, "y": ry, "anchor": "custom"])
                    }
                }
                self.state = next
                self.displayDriver.updateDisplay(for: panel.screen)
                self.renderCurrentFrame()
                self.reconcileTimers()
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
        let reconcilePowerThermal: (Notification) -> Void = { [weak self] _ in
            guard let self, self.state.effectiveVisible, !self.screenAsleep else { return }
            self.reconcileTimers()
        }
        powerStateObserver = NotificationCenter.default.addObserver(
            forName: Notification.Name.NSProcessInfoPowerStateDidChange, object: nil, queue: .main, using: reconcilePowerThermal
        )
        thermalStateObserver = NotificationCenter.default.addObserver(
            forName: ProcessInfo.thermalStateDidChangeNotification, object: nil, queue: .main, using: reconcilePowerThermal
        )
    }

    func removeDisplaySleepObservers() {
        let ws = NSWorkspace.shared.notificationCenter
        for obs in [motionPreferenceObserver, screenSleepObserver, screenWakeObserver, systemWakeObserver,
                    sessionActiveObserver, sessionResignObserver, spaceChangeObserver, workspaceActivateObserver] {
            if let obs { ws.removeObserver(obs) }
        }
        motionPreferenceObserver = nil
        screenSleepObserver = nil
        screenWakeObserver = nil
        systemWakeObserver = nil
        sessionActiveObserver = nil
        sessionResignObserver = nil
        spaceChangeObserver = nil
        workspaceActivateObserver = nil
        let dnc = DistributedNotificationCenter.default()
        if let obs = screenLockObserver { dnc.removeObserver(obs); screenLockObserver = nil }
        if let obs = screenUnlockObserver { dnc.removeObserver(obs); screenUnlockObserver = nil }
        if let obs = screenParamObserver { NotificationCenter.default.removeObserver(obs); screenParamObserver = nil }
        if let obs = appResignObserver { NotificationCenter.default.removeObserver(obs); appResignObserver = nil }
        if let obs = powerStateObserver { NotificationCenter.default.removeObserver(obs); powerStateObserver = nil }
        if let obs = thermalStateObserver { NotificationCenter.default.removeObserver(obs); thermalStateObserver = nil }
    }

    func scheduleSpaceOcclusionRecheck() {
        spaceRecheckWorkItem?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self, self.state.effectiveVisible, !self.screenAsleep, let panel = self.panel, panel.isVisible else { return }
            self.spaceRecheckWorkItem = nil
            self.syncOcclusionState(for: panel, forceRenderIfVisible: self.state.character == "joi")
        }
        spaceRecheckWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(150), execute: work)
    }

    func resolveOrigin(
        for st: DesktopPetState, size: NSSize, metrics: PetLayoutMetrics? = nil, currentOrigin: CGPoint?, previousSize: NSSize? = nil, preferredScreen: NSScreen? = nil
    ) -> CGPoint {
        let m = metrics ?? PetLayoutMetrics.forSize(st.size, character: st.character)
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
                return Self.clampAndSnap(origin: base, size: size, metrics: m, pointer: nil, snapEdges: false)
            }
        }
        guard let screen = preferredScreen ?? NSScreen.screens.first ?? NSScreen.main else {
            return CGPoint(x: 120, y: 80)
        }
        let vf = screen.visibleFrame
        let isWidescreenHologram: Bool = {
            guard st.character == "joi", (st.style == "hologram" || isJoiPortrait),
                  let img = PetArtCache.image(for: "joi", pose: "hologram", allowFallback: false),
                  img.height > 0 else { return false }
            return CGFloat(img.width) / CGFloat(img.height) > 1.15
        }()
        let ix = isWidescreenHologram ? 6.0 : m.visualInsetX
        let ib = m.visualInsetBottom
        switch st.anchor {
        case "bottomLeft":
            return CGPoint(x: floor(vf.minX - ix + 12), y: floor(vf.minY - ib + 10))
        case "topRight":
            return CGPoint(x: floor(vf.maxX - size.width + ix - 12), y: floor(vf.maxY - size.height - 10))
        default: // bottomRight
            return CGPoint(x: floor(vf.maxX - size.width + ix - 12), y: floor(vf.minY - ib + 10))
        }
    }

    static func boundDuringDrag(origin: CGPoint, size: NSSize, metrics: PetLayoutMetrics? = nil, pointer: CGPoint) -> CGPoint {
        clampAndSnap(origin: origin, size: size, metrics: metrics, pointer: pointer, snapEdges: false)
    }

    static func nearestScreen(for probe: CGPoint) -> NSScreen? {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return nil }
        return screens.first { $0.frame.contains(probe) } ?? screens.min { a, b in
            distanceSquared(from: probe, to: a.visibleFrame) < distanceSquared(from: probe, to: b.visibleFrame)
        } ?? screens[0]
    }

    static func clampAndSnap(
        origin: CGPoint, size: NSSize, metrics: PetLayoutMetrics? = nil, pointer: CGPoint? = nil, snapEdges: Bool = true
    ) -> CGPoint {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return CGPoint(x: 120, y: 80) }
        let probe = pointer ?? CGPoint(x: origin.x + size.width / 2.0, y: origin.y + size.height / 2.0)
        guard let targetScreen = nearestScreen(for: probe) else { return CGPoint(x: 120, y: 80) }

        let vf = targetScreen.visibleFrame
        let ix = metrics?.visualInsetX ?? 0
        let ib = metrics?.visualInsetBottom ?? 0
        let minX = vf.minX - ix
        let maxX = max(minX, vf.maxX - size.width + ix)
        let minY = vf.minY - ib
        let maxY = max(minY, vf.maxY - size.height)

        var x = min(maxX, max(minX, origin.x))
        var y = min(maxY, max(minY, origin.y))

        if snapEdges {
            let snap: CGFloat = 14.0
            let hasLeftNeighbor = screens.contains { $0 != targetScreen && abs($0.frame.maxX - targetScreen.frame.minX) < 8 }
            let hasRightNeighbor = screens.contains { $0 != targetScreen && abs($0.frame.minX - targetScreen.frame.maxX) < 8 }
            let hasBottomNeighbor = screens.contains { $0 != targetScreen && abs($0.frame.maxY - targetScreen.frame.minY) < 8 }
            let hasTopNeighbor = screens.contains { $0 != targetScreen && abs($0.frame.minY - targetScreen.frame.maxY) < 8 }
            if !hasLeftNeighbor && abs(x - minX) <= snap { x = minX }
            else if !hasRightNeighbor && abs(x - maxX) <= snap { x = maxX }
            if !hasBottomNeighbor && abs(y - minY) <= snap { y = minY }
            else if !hasTopNeighbor && abs(y - maxY) <= snap { y = maxY }
        }
        return CGPoint(x: floor(x), y: floor(y))
    }

    private static func distanceSquared(from p: CGPoint, to r: CGRect) -> CGFloat {
        let dx = max(r.minX - p.x, 0, p.x - r.maxX)
        let dy = max(r.minY - p.y, 0, p.y - r.maxY)
        return dx * dx + dy * dy
    }

    func activateHostApplication() {
        let apps = NSWorkspace.shared.runningApplications
        let target = apps.first { app in
            guard app.activationPolicy == .regular else { return false }
            let bid = app.bundleIdentifier?.lowercased() ?? ""
            let name = app.localizedName?.lowercased() ?? ""
            return bid.contains("antigravity") || name.contains("antigravity")
        }
        guard let app = target else { return }
        let activateFallback: () -> Void = {
            if #available(macOS 14.0, *) {
                _ = app.activate()
            } else {
                _ = app.activate(options: [.activateAllWindows, .activateIgnoringOtherApps])
            }
        }
        if let bundleURL = app.bundleURL {
            let cfg = NSWorkspace.OpenConfiguration()
            cfg.activates = true
            NSWorkspace.shared.openApplication(at: bundleURL, configuration: cfg) { _, err in
                if err != nil { DispatchQueue.main.async { activateFallback() } }
            }
        } else {
            activateFallback()
        }
    }
}

// MARK: - Ambient Market Ticker Pill Layout & Styling (Unified Glass Aesthetic, 0.0% Idle CPU)

enum PetPillKind {
    case speech
    case telemetry
    case market
}

struct PetPillContent {
    let kind: PetPillKind
    let text: String
    let marketText: NSAttributedString?
    let leadDir: String
}

enum PetMarketPillLayout {
    static func trendNSColor(dir: String, isChinese: Bool, isDark: Bool, alpha: CGFloat = 1.0) -> NSColor {
        let green = isDark
            ? NSColor(srgbRed: 0.29, green: 0.87, blue: 0.50, alpha: alpha)
            : NSColor(srgbRed: 0.086, green: 0.639, blue: 0.29, alpha: alpha)
        let red = isDark
            ? NSColor(srgbRed: 0.973, green: 0.443, blue: 0.443, alpha: alpha)
            : NSColor(srgbRed: 0.863, green: 0.149, blue: 0.149, alpha: alpha)
        let flat = isDark
            ? NSColor(srgbRed: 0.58, green: 0.639, blue: 0.722, alpha: alpha)
            : NSColor(srgbRed: 0.392, green: 0.455, blue: 0.545, alpha: alpha)
        if dir == "up" { return isChinese ? red : green }
        if dir == "down" { return isChinese ? green : red }
        return flat
    }

    static func buildMarketAttributedString(
        items: [DesktopPetMarketItem],
        priceOnly: Bool,
        size: String,
        isChinese: Bool,
        isDark: Bool,
        font: NSFont,
        fg: NSColor,
        maxTextW: CGFloat
    ) -> (attr: NSAttributedString, leadDir: String)? {
        guard !items.isEmpty else { return nil }
        let leadDir = items[0].dir
        let mutedFg = fg.withAlphaComponent(isDark ? 0.62 : 0.60)
        let sepFg = fg.withAlphaComponent(isDark ? 0.40 : 0.38)
        let pStyle = NSMutableParagraphStyle()
        pStyle.lineBreakMode = .byTruncatingTail
        pStyle.alignment = .left

        let makePriceOnly = { (count: Int) -> NSAttributedString in
            let out = NSMutableAttributedString()
            for (idx, item) in items.prefix(count).enumerated() {
                if idx > 0 {
                    out.append(NSAttributedString(string: " · ", attributes: [.font: font, .foregroundColor: sepFg, .paragraphStyle: pStyle]))
                }
                out.append(NSAttributedString(string: item.barePrice, attributes: [.font: font, .foregroundColor: fg, .paragraphStyle: pStyle]))
            }
            return out
        }

        if priceOnly {
            let maxCount = min(items.count, size == "sm" ? 2 : 3)
            for count in stride(from: maxCount, through: 1, by: -1) {
                let candidate = makePriceOnly(count)
                if ceil(candidate.size().width) <= maxTextW || count == 1 {
                    return (candidate, leadDir)
                }
            }
            return (makePriceOnly(1), leadDir)
        }

        let makeStandard = { (count: Int, showDelta: Bool) -> NSAttributedString in
            let out = NSMutableAttributedString()
            for (idx, item) in items.prefix(count).enumerated() {
                if idx > 0 {
                    out.append(NSAttributedString(string: " · ", attributes: [.font: font, .foregroundColor: sepFg, .paragraphStyle: pStyle]))
                }
                if !item.label.isEmpty {
                    out.append(NSAttributedString(string: item.label + " ", attributes: [.font: font, .foregroundColor: mutedFg, .paragraphStyle: pStyle]))
                }
                out.append(NSAttributedString(string: item.price, attributes: [.font: font, .foregroundColor: fg, .paragraphStyle: pStyle]))
                if showDelta && !item.delta.isEmpty {
                    let dc = trendNSColor(dir: item.dir, isChinese: isChinese, isDark: isDark, alpha: 0.94)
                    out.append(NSAttributedString(string: " " + item.delta, attributes: [.font: font, .foregroundColor: dc, .paragraphStyle: pStyle]))
                }
            }
            return out
        }

        var plans: [(Int, Bool)] = []
        let wide = size == "lg" || size == "xl"
        if size == "xl" && items.count >= 3 { plans.append((3, true)) }
        if wide && items.count >= 3 { plans.append((3, false)) }
        if wide && items.count >= 2 { plans.append((2, true)) }
        if items.count >= 2 { plans.append((2, false)) }
        plans.append((1, true))
        plans.append((1, false))

        for (count, showDelta) in plans {
            let candidate = makeStandard(count, showDelta)
            if ceil(candidate.size().width) <= maxTextW {
                return (candidate, leadDir)
            }
        }
        return (makeStandard(1, false), leadDir)
    }
}
