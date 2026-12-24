import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetLayout.swift
// Multi-display layout, screen sleep/wake/space observers, clamping, edge snapping, and host activation
// extracted from OasisDesktopPet.swift to preserve <= 1200 LOC Swift modularity.

extension OasisDesktopPetPanel {
    func installDisplaySleepObserversIfNeeded() {
        guard screenSleepObserver == nil else { return }
        let nc = NSWorkspace.shared.notificationCenter
        screenSleepObserver = nc.addObserver(
            forName: NSWorkspace.screensDidSleepNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self else { return }
            self.screenAsleep = true
            self.hideAndRelease()
        }
        let wakeRestore: (Notification) -> Void = { [weak self] _ in
            guard let self else { return }
            self.screenAsleep = false
            if self.state.visible { self.applyOnMain(self.state) }
        }
        screenWakeObserver = nc.addObserver(forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main, using: wakeRestore)
        systemWakeObserver = nc.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main, using: wakeRestore)
        sessionActiveObserver = nc.addObserver(forName: NSWorkspace.sessionDidBecomeActiveNotification, object: nil, queue: .main, using: wakeRestore)
        spaceChangeObserver = nc.addObserver(
            forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self, self.state.effectiveVisible, !self.screenAsleep, !self.isDraggingPanel else { return }
            if let panel = self.panel {
                if !panel.isVisible || (self.state.alwaysOnTop && !panel.isOnActiveSpace) {
                    panel.orderFrontRegardless()
                }
            } else {
                self.applyOnMain(self.state)
            }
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

    func resolveOrigin(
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

    func activateHostApplication() {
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
}
