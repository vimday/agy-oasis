import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetRoam.swift
// Spatial autonomy, Window-Edge Perching (zero Screen Recording permission),
// Shy Edge Peek-a-Boo 2.0, and Smart Presence (auto-tuck when Antigravity is focused).

enum PetEdgeTuckReason: Equatable {
    case none
    case manual
    case smartPresence
}

struct PetWindowPerchTarget {
    let windowId: CGWindowID
    let origin: CGPoint
    let minX: CGFloat
    let maxX: CGFloat
    let topY: CGFloat
}

enum PetWindowPerchScanner {
    private static let excludedOwners: Set<String> = [
        "Window Server", "Dock", "Control Center", "ControlCenter",
        "Notification Center", "NotificationCenter", "SystemUIServer", "OasisAudioCompanion",
    ]

    private struct WindowTopRect {
        let windowId: CGWindowID
        let appKitRect: CGRect
        let ownerPid: Int32
    }

    /// Scans visible layer-0 desktop windows without reading `kCGWindowName` (ZERO Screen Recording prompt!).
    private static func visibleNormalWindows() -> [WindowTopRect] {
        guard let rawList = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else {
            return []
        }
        let mainHeight = CGDisplayBounds(CGMainDisplayID()).height
        guard mainHeight > 0 else { return [] }
        let selfPid = ProcessInfo.processInfo.processIdentifier

        var out: [WindowTopRect] = []
        out.reserveCapacity(min(rawList.count, 32))
        for info in rawList {
            guard let layer = info[kCGWindowLayer as String] as? Int, layer == 0 else { continue }
            if let alpha = info[kCGWindowAlpha as String] as? Double, alpha <= 0.1 { continue }
            let pid = (info[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value ?? 0
            if pid == selfPid { continue }
            if let owner = info[kCGWindowOwnerName as String] as? String, excludedOwners.contains(owner) { continue }
            guard let wid = (info[kCGWindowNumber as String] as? NSNumber)?.uint32Value,
                  let bDict = info[kCGWindowBounds as String] as? NSDictionary,
                  let cgRect = CGRect(dictionaryRepresentation: bDict),
                  cgRect.width >= 320, cgRect.height >= 180 else { continue }
            // Convert CG top-left origin into AppKit bottom-left coordinates using primary display height.
            let appKitY = mainHeight - (cgRect.origin.y + cgRect.height)
            let appKitRect = CGRect(x: cgRect.origin.x, y: appKitY, width: cgRect.width, height: cgRect.height)
            out.append(WindowTopRect(windowId: wid, appKitRect: appKitRect, ownerPid: pid))
        }
        return out
    }

    private static func isTopBandOccluded(band: CGRect, by frontWindows: [WindowTopRect]) -> Bool {
        for front in frontWindows {
            if front.appKitRect.intersects(band) {
                let inter = front.appKitRect.intersection(band)
                if inter.width >= band.width * 0.45 && inter.height >= band.height * 0.45 {
                    return true
                }
            }
        }
        return false
    }

    static func findPerchTarget(
        panelOrigin: CGPoint,
        size: NSSize,
        metrics: PetLayoutMetrics,
        pointer: CGPoint
    ) -> PetWindowPerchTarget? {
        guard let screen = OasisDesktopPetPanel.nearestScreen(for: pointer) else { return nil }
        let vf = screen.visibleFrame
        let windows = visibleNormalWindows()
        let footY = panelOrigin.y + metrics.bottomMargin
        let midX = panelOrigin.x + size.width * 0.5
        let snapDistY: CGFloat = 34.0

        var frontOccluders: [WindowTopRect] = []
        for win in windows {
            defer { frontOccluders.append(win) }
            let r = win.appKitRect
            let topY = r.maxY
            // Window top bar must leave full vertical clearance above it so the companion never sinks into the titlebar
            let minHeadClearance = max(metrics.charSize + 18.0, size.height - metrics.bottomMargin - 6.0)
            guard topY <= vf.maxY - minHeadClearance, topY >= vf.minY + 40 else { continue }
            guard midX >= r.minX + 20, midX <= r.maxX - 20 else { continue }
            guard abs(footY - topY) <= snapDistY else { continue }

            let probeBand = CGRect(x: midX - metrics.charSize * 0.35, y: topY - 12, width: metrics.charSize * 0.70, height: 18)
            if isTopBandOccluded(band: probeBand, by: frontOccluders) { continue }

            let railMinX = max(vf.minX - metrics.visualInsetX, r.minX - metrics.visualInsetX + 12)
            let railMaxX = min(vf.maxX - size.width + metrics.visualInsetX, r.maxX - size.width + metrics.visualInsetX - 12)
            guard railMaxX >= railMinX else { continue }

            let clampedX = floor(max(railMinX, min(railMaxX, panelOrigin.x)))
            let perchedY = floor(max(vf.minY - metrics.visualInsetBottom, min(vf.maxY - size.height, topY - metrics.bottomMargin + 3.0)))
            return PetWindowPerchTarget(
                windowId: win.windowId,
                origin: CGPoint(x: clampedX, y: perchedY),
                minX: railMinX,
                maxX: railMaxX,
                topY: topY
            )
        }
        return nil
    }

    static func refreshRail(
        windowId: CGWindowID,
        size: NSSize,
        metrics: PetLayoutMetrics,
        screen: NSScreen?
    ) -> (originY: CGFloat, minX: CGFloat, maxX: CGFloat)? {
        let windows = visibleNormalWindows()
        var frontOccluders: [WindowTopRect] = []
        for win in windows {
            if win.windowId == windowId {
                let r = win.appKitRect
                let topY = r.maxY
                let vf = OasisDesktopPetPanel.nearestScreen(for: CGPoint(x: r.midX, y: topY))?.visibleFrame ?? screen?.visibleFrame ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
                let minHeadClearance = max(metrics.charSize + 18.0, size.height - metrics.bottomMargin - 6.0)
                guard topY <= vf.maxY - minHeadClearance, topY >= vf.minY + 40 else { return nil }
                let band = CGRect(x: r.minX + 24, y: topY - 12, width: max(40, r.width - 48), height: 16)
                if isTopBandOccluded(band: band, by: frontOccluders) { return nil }
                let railMinX = max(vf.minX - metrics.visualInsetX, r.minX - metrics.visualInsetX + 12)
                let railMaxX = min(vf.maxX - size.width + metrics.visualInsetX, r.maxX - size.width + metrics.visualInsetX - 12)
                guard railMaxX > railMinX + 40 else { return nil }
                let y = floor(max(vf.minY - metrics.visualInsetBottom, min(vf.maxY - size.height, topY - metrics.bottomMargin + 3.0)))
                return (y, railMinX, railMaxX)
            }
            frontOccluders.append(win)
        }
        return nil
    }
}

// MARK: - Shy Edge Peek-a-Boo 2.0, Window Perching, Autonomous Roam & Smart Presence

extension OasisDesktopPetPanel {
    var currentEdgePeekTiltRad: CGFloat {
        guard isEdgeTucked, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return 0 }
        return CGFloat(-edgeTuckSide) * (9.0 * .pi / 180.0) * CGFloat(1.0 - edgePeekSpring.value)
    }

    func isEdgePeekSliding() -> Bool {
        isEdgeTucked && !edgePeekSpring.isSettled
    }

    func cancelEdgeStepOutWorkItem() {
        edgeStepOutWorkItem?.cancel()
        edgeStepOutWorkItem = nil
    }

    func triggerEdgeAutoStepOut(now: CFAbsoluteTime, durationSec: Double = 8.0) {
        guard isEdgeTucked else { return }
        edgeAutoStepOutUntil = max(edgeAutoStepOutUntil, now + durationSec)
        edgePeekSpring.target = 1.0
        scheduleEdgeStepOutRetuck(at: edgeAutoStepOutUntil)
    }

    private func scheduleEdgeStepOutRetuck(at deadline: CFAbsoluteTime) {
        cancelEdgeStepOutWorkItem()
        let delay = max(0.2, deadline - CFAbsoluteTimeGetCurrent())
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.edgeStepOutWorkItem = nil
            if self.isEdgeTucked {
                let now = CFAbsoluteTimeGetCurrent()
                let curMood = self.effectiveMoodNow(now)
                let stillUrgent = curMood == "waiting" || curMood == "error" || now < self.edgeAutoStepOutUntil
                self.edgePeekSpring.target = (self.isHovered || stillUrgent || self.speechEngine.isActive(now: now) || self.activeQuip != nil) ? 1.0 : 0.0
                self.reconcileTimers()
            }
        }
        edgeStepOutWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    func clearEdgeTuck() {
        isEdgeTucked = false
        edgeTuckReason = .none
        edgeAutoStepOutUntil = 0
        cancelEdgeStepOutWorkItem()
        edgePeekSpring.snap(to: 1.0)
    }

    func clearWindowPerch() {
        perchedWindowId = nil
    }

    func toggleEdgePeekMode() {
        guard let panel, state.effectiveVisible else { return }
        if isEdgeTucked {
            let fullOrigin = edgeTuckBaseOrigin
            clearEdgeTuck()
            panel.setFrameOrigin(fullOrigin)
            persistDragOrigin(fullOrigin)
            PetHaptics.perform(.alignment)
            if state.showSpeechBubble {
                speakQuip(state.isChinese ? "我出来啦～继续一起写代码！" : "Stepping back out! Ready!", durationSec: 2.2, now: CFAbsoluteTimeGetCurrent())
            }
            renderCurrentFrame()
            reconcileTimers()
            return
        }
        clearWindowPerch()
        let center = CGPoint(x: panel.frame.midX, y: panel.frame.midY)
        let vf = Self.nearestScreen(for: center)?.visibleFrame ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
        let distLeft = abs(panel.frame.minX - vf.minX)
        let distRight = abs(vf.maxX - panel.frame.maxX)
        let side = (distLeft < distRight) ? -1 : 1
        PetHaptics.perform(.alignment)
        activateEdgeTuck(side: side, y: panel.frame.minY, vf: vf, size: panel.frame.size, reason: .manual, silent: false)
    }

    func activateEdgeTuck(
        side: Int,
        y: CGFloat,
        vf: CGRect,
        size: NSSize,
        reason: PetEdgeTuckReason = .manual,
        silent: Bool = false
    ) {
        let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
        let minY = vf.minY - metrics.visualInsetBottom + 10
        let maxY = max(minY, vf.maxY - size.height - 10)
        let clampedY = max(minY, min(maxY, y))
        let baseX = side < 0 ? (vf.minX - metrics.visualInsetX) : (vf.maxX - size.width + metrics.visualInsetX)
        edgeTuckSide = side
        edgeTuckBaseOrigin = CGPoint(x: floor(baseX), y: floor(clampedY))
        isEdgeTucked = true
        edgeTuckReason = reason
        edgePeekSpring.snap(to: 1.0)
        edgePeekSpring.target = isHovered ? 1.0 : 0.0
        panel?.setFrameOrigin(edgeTuckBaseOrigin)
        if !silent && state.showSpeechBubble {
            speakQuip(state.isChinese ? "躲在屏幕边偷偷看你 👀" : "Peeking from the edge~ 👀", durationSec: 2.2, now: CFAbsoluteTimeGetCurrent())
        }
        renderCurrentFrame()
        reconcileTimers()
    }

    func applyEdgePeekStep(dt: Double) {
        guard isEdgeTucked, let panel, !isDraggingPanel else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let curMood = effectiveMoodNow(now)
        let urgentStepOut = curMood == "waiting" || curMood == "error" || now < edgeAutoStepOutUntil
        let wantFull = isHovered || urgentStepOut || speechEngine.isActive(now: now) || activeQuip != nil || now < edgePeekLeaveGraceUntil
        let wantShyHalf = !wantFull && isProximityTracked && proximityWeight > 0.45 && curMood != "sleep" && !isAutoSleeping
        edgePeekSpring.target = wantFull ? 1.0 : (wantShyHalf ? 0.42 : 0.0)
        guard !edgePeekSpring.isSettled else { return }
        edgePeekSpring.step(dt: Float(dt))
        let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
        let visW = canvas?.visibleCharacterWidth ?? metrics.charSize
        let tuckShift = max(metrics.charSize * 0.38, min(metrics.charSize * 0.56, visW * 0.62)) * CGFloat(1.0 - edgePeekSpring.value)
        let x = edgeTuckBaseOrigin.x + CGFloat(edgeTuckSide) * tuckShift
        panel.setFrameOrigin(CGPoint(x: round(x * 2.0) * 0.5, y: edgeTuckBaseOrigin.y))
    }

    /// Tries to snap the dragged panel onto a visible desktop window's top bar before falling back to screen edge snap.
    func trySnapToWindowPerch(origin: CGPoint, size: NSSize, pointer: CGPoint) -> Bool {
        guard let panel else { return false }
        let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
        guard let target = PetWindowPerchScanner.findPerchTarget(
            panelOrigin: origin, size: size, metrics: metrics, pointer: pointer
        ) else {
            clearWindowPerch()
            return false
        }
        clearEdgeTuck()
        perchedWindowId = target.windowId
        panel.setFrameOrigin(target.origin)
        persistDragOrigin(target.origin)
        PetHaptics.perform(.alignment)
        if state.showSpeechBubble {
            let line = state.isChinese ? "稳稳停在窗口顶上啦 ✦" : "Perched on the window edge ✦"
            speakQuip(line, durationSec: 2.0, now: CFAbsoluteTimeGetCurrent())
        }
        renderCurrentFrame()
        reconcileTimers()
        return true
    }

    // MARK: Autonomous Low-Frequency Roam (35-65s, 80-220pt, 0% CPU between walks)

    func cancelAutoRoamWorkItem(resetDeadline: Bool = false) {
        autoRoamWorkItem?.cancel()
        autoRoamWorkItem = nil
        if resetDeadline { autoRoamNextFireAt = 0 }
    }

    func scheduleAutoRoamWorkItem() {
        guard autoRoamWorkItem == nil else { return }
        guard state.effectiveVisible, !screenAsleep,
              panel?.isVisible == true, panel?.occlusionState.contains(.visible) == true,
              state.autonomousRoam, !state.zenMode, canWalkCurrentLook,
              state.mood == "idle", !isAutoSleeping, !isEdgeTucked, !isHovered, !isDraggingPanel else {
            return
        }
        let now = CFAbsoluteTimeGetCurrent()
        // Preserve pending deadline across transient 2s IdleBeat micro-gestures so IdleBeat never starves Roam!
        if autoRoamNextFireAt <= now + 1.0 {
            autoRoamNextFireAt = now + Double.random(in: 35.0...65.0)
        }
        let delay = max(2.0, autoRoamNextFireAt - now)
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.autoRoamWorkItem = nil
            self.fireAutoRoam()
        }
        autoRoamWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    private func fireAutoRoam() {
        let now = CFAbsoluteTimeGetCurrent()
        autoRoamNextFireAt = now + Double.random(in: 35.0...65.0)
        guard state.effectiveVisible, !screenAsleep, let panel, panel.isVisible,
              state.autonomousRoam, !state.zenMode, canWalkCurrentLook,
              state.mood == "idle", !isAutoSleeping, !isEdgeTucked, !isHovered, !isDraggingPanel,
              !physicsState.isActive(now: now), !trickState.isActive(now: now),
              !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        guard panel.occlusionState.contains(.visible) else { return }
        if presentation.greetingActive(now) || presentation.waking(now)
            || ProcessInfo.processInfo.isLowPowerModeEnabled
            || Self.safeSecondsSinceLastInput() > 120.0 {
            scheduleAutoRoamWorkItem()
            return
        }

        let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
        let cur = panel.frame.origin
        let size = panel.frame.size
        if PetGaitClock.facesViewer(state.character) {
            physicsState.triggerStroll(character: state.character, origin: cur, size: size, now: now, pose: bodyPoseForTouch)
            reconcileTimers()
            return
        }
        var railMinX: CGFloat
        var railMaxX: CGFloat
        var walkY = cur.y

        if let wid = perchedWindowId,
           let rail = PetWindowPerchScanner.refreshRail(windowId: wid, size: size, metrics: metrics, screen: panel.screen) {
            railMinX = rail.minX
            railMaxX = rail.maxX
            walkY = rail.originY
        } else {
            clearWindowPerch()
            let vf = panel.screen?.visibleFrame ?? Self.nearestScreen(for: CGPoint(x: cur.x + size.width * 0.5, y: cur.y))?.visibleFrame ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
            railMinX = vf.minX - metrics.visualInsetX + 18
            railMaxX = max(railMinX, vf.maxX - size.width + metrics.visualInsetX - 18)
        }

        guard railMaxX - railMinX >= 90 else {
            scheduleAutoRoamWorkItem()
            return
        }
        let dist = CGFloat.random(in: 80.0...220.0)
        let roomLeft = cur.x - railMinX
        let roomRight = railMaxX - cur.x
        let dir: CGFloat
        if roomLeft < 85 && roomRight >= 85 { dir = 1 }
        else if roomRight < 85 && roomLeft >= 85 { dir = -1 }
        else { dir = Bool.random() ? 1 : -1 }

        let targetX = floor(max(railMinX, min(railMaxX, cur.x + dir * dist)))
        let actualDist = abs(targetX - cur.x)
        guard actualDist >= 48 else {
            scheduleAutoRoamWorkItem()
            return
        }
        let duration = PetGaitClock.duration(distance: actualDist, width: metrics.charSize, character: state.character)
        let startOrigin = CGPoint(x: cur.x, y: walkY)
        if abs(walkY - cur.y) > 0.5 { panel.setFrameOrigin(startOrigin) }
        physicsState.triggerRoamWalk(character: state.character, origin: startOrigin, size: size, targetX: targetX, duration: duration, now: now, pose: bodyPoseForTouch)
        renderCurrentFrame()
        reconcileTimers()
    }

    // MARK: Smart Presence (Focus-Aware Edge Tucking)

    func handleWorkspaceAppActivated(_ app: NSRunningApplication?) {
        guard state.effectiveVisible, state.smartPresence, !screenAsleep, let panel, panel.isVisible, !isDraggingPanel else { return }
        guard let app else { return }
        let bid = app.bundleIdentifier?.lowercased() ?? ""
        let name = app.localizedName?.lowercased() ?? ""
        let isSelf = app.processIdentifier == ProcessInfo.processInfo.processIdentifier
        if isSelf { return }

        let isAntigravity = bid.contains("antigravity") || name.contains("antigravity")
        if isAntigravity {
            // Tuck gently into edge peek while coding inside Antigravity (cancel locomotion so springs never fight!)
            if !isEdgeTucked {
                physicsState.cancelLocomotion()
                forceIgnoreMouseEvents = false
                refreshMousePassthroughNow()
                let center = CGPoint(x: panel.frame.midX, y: panel.frame.midY)
                let vf = Self.nearestScreen(for: center)?.visibleFrame ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
                let side = abs(panel.frame.minX - vf.minX) < abs(vf.maxX - panel.frame.maxX) ? -1 : 1
                smartPresenceSavedOrigin = panel.frame.origin
                activateEdgeTuck(side: side, y: panel.frame.minY, vf: vf, size: panel.frame.size, reason: .smartPresence, silent: true)
            }
        } else if isEdgeTucked && edgeTuckReason == .smartPresence {
            // User switched to browser / chat / docs -> slide smoothly back into full view (clamped to live displays!)
            let rawRestore = smartPresenceSavedOrigin ?? edgeTuckBaseOrigin
            smartPresenceSavedOrigin = nil
            clearEdgeTuck()
            let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
            let clamped = Self.clampAndSnap(origin: rawRestore, size: panel.frame.size, metrics: metrics)
            panel.setFrameOrigin(clamped)
            renderCurrentFrame()
            reconcileTimers()
        }
    }
}
