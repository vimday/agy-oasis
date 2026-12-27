import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetPointer.swift
// Mouse, pill, satellite, proximity gaze, click scheduling, and reverse pet.action emission
// extracted from OasisDesktopPet.swift to keep the core controller compact and maintainable.

extension OasisDesktopPetPanel {
    func handleCharacterMouseDown(u: Double = 0.5, v: Double = 0.5) {
        handleAnatomicalMouseDown(u: u, v: v)
    }

    func handlePillClick() {
        cancelSingleClickWorkItem()
        cancelDoubleClickWorkItem()
        guard state.effectiveVisible else { return }
        // On-demand Codex-style Activity Menu when clicking the hover telemetry pill with multiple active/waiting tasks
        if activeQuip == nil, let canvas, let pr = canvas.pillHitRect,
           let menu = buildActivityMenu(), menu.items.count > 1 {
            PetHaptics.perform(.alignment)
            menu.popUp(positioning: nil, at: NSPoint(x: pr.minX, y: pr.minY), in: canvas)
            return
        }
        edgeAutoStepOutUntil = 0
        cancelEdgeStepOutWorkItem()
        if isEdgeTucked && !isHovered { edgePeekSpring.target = 0.0 }
        PetHaptics.perform(.alignment)
        activateHostApplication()
        var payload: [String: Any] = ["action": "focusHost"]
        let targetCid = (activeQuip != nil ? activeBubbleConversationId : nil) ?? state.conversationId
        if let cid = targetCid, !cid.isEmpty { payload["conversationId"] = cid }
        emitPetAction(payload)
        reconcileTimers()
    }

    func handleSatelliteHovered(_ sat: DesktopPetSatellite?) {
        if hoveredSatellite?.id == sat?.id { return }
        hoveredSatellite = sat
        renderCurrentFrame()
    }

    func handleSatelliteClick(_ sat: DesktopPetSatellite) {
        cancelSingleClickWorkItem()
        cancelDoubleClickWorkItem()
        guard state.effectiveVisible else { return }
        PetHaptics.perform(.alignment)
        activateHostApplication()
        var payload: [String: Any] = ["action": "focusHost"]
        if let cid = sat.conversationId, !cid.isEmpty { payload["conversationId"] = cid }
        emitPetAction(payload)
    }

    func handleProximityExited() {
        guard isHovered || isProximityTracked || hoveredSatellite != nil else { return }
        hoveredSatellite = nil
        isHovered = false
        isProximityTracked = false
        proximityWeight = 0
        fxState.clearHover()
        physicsState.clearHover()
        localClip.updatePortraitParallax(nx: 0, ny: 0, weight: 0, directHover: false)
        if isEdgeTucked { edgePeekSpring.target = 0.0 }
        renderCurrentFrame()
        reconcileTimers()
    }

    func handleProximityMoved(nx: Double, ny: Double, weight: Double, directHover: Bool) {
        guard state.effectiveVisible, panel?.isVisible == true else { return }
        // Outer pass-by NEVER wakes an auto-sleeping or Zen-sleeping pet (strict 0.0% sleep CPU guarantee!)
        let now = CFAbsoluteTimeGetCurrent()
        // Crossing the pillow is not a request to get up.
        if isAutoSleeping || effectiveMoodNow(now) == "sleep" || presentation.waking(now) { return }
        // P0: Prevent 125Hz Metal redraw storm when cursor sweeps empty transparent panel margin (weight == 0)
        if !directHover && weight <= 0.01 && !isHovered && !isProximityTracked { return }
        let prevHovered = isHovered
        isHovered = directHover
        isProximityTracked = weight > 0.01 || directHover
        proximityWeight = weight
        lastProximityMoveAt = now
        fxState.hoverX = nx
        fxState.hoverY = ny
        if localClip.hasMovingPortrait {
            localClip.updatePortraitParallax(nx: nx, ny: ny, weight: weight, directHover: directHover)
        }
        if directHover {
            if !prevHovered {
                idleAwakeSince = now
                cancelSleepWorkItem()
                edgePeekLeaveGraceUntil = 0
                if isEdgeTucked { edgePeekSpring.target = 1.0 }
                if (now - lastHoverGreetAt) >= 10.0
                    && state.temperament != "quiet"
                    && effectiveMoodNow(now) != "sleep"
                    && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
                    && !choreographer.isReactionActive(now: now) {
                    lastHoverGreetAt = now
                    choreographer.triggerReaction(.hoverGreet, now: now, duration: 0.95)
                    if state.character == "tars" { tarsOledPing = max(tarsOledPing, 0.55) }
                }
            }
            handleHoverRub(nx: nx, ny: ny)
        } else {
            if prevHovered {
                physicsState.clearHover()
                if isEdgeTucked { edgePeekLeaveGraceUntil = now + 0.22 }
            }
            if isEdgeTucked {
                let curMood = effectiveMoodNow(now)
                let wantShyHalf = weight > 0.45 && curMood != "sleep" && !isAutoSleeping
                let urgentStepOut = curMood == "waiting" || curMood == "error" || now < edgeAutoStepOutUntil
                let wantFull = urgentStepOut || speechEngine.isActive(now: now) || activeQuip != nil || now < edgePeekLeaveGraceUntil
                edgePeekSpring.target = wantFull ? 1.0 : (wantShyHalf ? 0.42 : 0.0)
            }
        }
        if !displayDriver.isRunning || directHover != prevHovered {
            renderCurrentFrame()
            reconcileTimers()
        }
    }

    func cancelSingleClickWorkItem() {
        singleClickWorkItem?.cancel()
        singleClickWorkItem = nil
    }

    func cancelDoubleClickWorkItem() {
        doubleClickWorkItem?.cancel()
        doubleClickWorkItem = nil
    }

    func cancelPokeFallbackWorkItem() {
        pokeFallbackWorkItem?.cancel()
        pokeFallbackWorkItem = nil
    }

    func scheduleSingleClick(u: Double = 0.5, v: Double = 0.5, paw: Float = 0) {
        cancelSingleClickWorkItem()
        let delay = min(0.24, max(0.14, NSEvent.doubleClickInterval * 0.55))
        let work = DispatchWorkItem { [weak self] in
            self?.singleClickWorkItem = nil
            self?.handleAnatomicalSingleClick(u: u, v: v, paw: paw)
        }
        singleClickWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    func scheduleDoubleClick() {
        cancelDoubleClickWorkItem()
        let delay = min(0.24, max(0.14, NSEvent.doubleClickInterval * 0.55))
        let work = DispatchWorkItem { [weak self] in
            self?.doubleClickWorkItem = nil
            self?.handleDoubleClick()
        }
        doubleClickWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    func tryCatchRockyBumpNow() -> Bool {
        let now = CFAbsoluteTimeGetCurrent()
        guard state.effectiveVisible, state.character == "rocky", trickState.isRockyChallengeActive(now: now) else { return false }
        cancelSingleClickWorkItem()
        cancelDoubleClickWorkItem()
        PetHaptics.perform(.generic)
        let quip = trickState.catchRockyBump(now: now, zh: state.isChinese)
        fxState.setCameo(pose: "xenonite", now: now, duration: 1.5)
        fxState.spawnImpactBurst(character: "rocky", originX: 32.0, originY: 26.0, count: 6, prism: true, now: now)
        isAutoSleeping = false; idleAwakeSince = now; cancelSleepWorkItem()
        if state.showSpeechBubble { speakQuip(quip, durationSec: 2.8, now: now) }
        burstMoodOverride = "happy"; burstUntil = max(burstUntil, now + 2.8)
        emitPetAction(["action": "poke", "combo": true, "streak": 6, "chimeOnly": true, "motif": "bump"])
        renderCurrentFrame()
        reconcileTimers()
        return true
    }

    func handleScrollWheel(deltaY: Double) {
        handleDirectionalScrollWheel(deltaY: deltaY)
    }

    func setPanelOriginForPhysics(_ origin: CGPoint) {
        panel?.setFrameOrigin(origin)
    }

    func currentPanelOriginForPhysics() -> CGPoint? {
        guard let panel else { return nil }
        let m = PetLayoutMetrics.forSize(state.size, character: state.character)
        return OasisDesktopPetPanel.clampAndSnap(origin: panel.frame.origin, size: panel.frame.size, metrics: m, snapEdges: false)
    }

    func currentPanelSizeForPhysics() -> NSSize? {
        panel?.frame.size
    }

    func handleSingleClick(zone: String = "body") {
        let v = zone == "head" ? 0.20 : (zone == "belly" ? 0.72 : 0.48)
        handleAnatomicalSingleClick(u: 0.5, v: v)
    }

    func handleDoubleClick() {
        cancelSingleClickWorkItem()
        cancelDoubleClickWorkItem()
        guard state.effectiveVisible else { return }
        activateHostApplication()
        var payload: [String: Any] = ["action": "focusHost"]
        if let cid = state.conversationId, !cid.isEmpty { payload["conversationId"] = cid }
        emitPetAction(payload)
    }

    func emitPetAction(_ fields: [String: Any]) {
        stateLock.lock()
        let allowEmit = sharedVisibleFlag || (fields["action"] as? String == "hide")
        stateLock.unlock()
        guard allowEmit else { return }
        var payload: [String: Any] = ["event": "pet.action"]
        for (k, v) in fields { payload[k] = v }
        writeStdoutLine(payload)
    }
}
