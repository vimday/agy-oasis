import AppKit

/// Immutable for the duration of one rendered frame, shared by the canvas and Metal.
struct PetPhysicsPose {
    var dx: CGFloat = 0
    var dy: CGFloat = 0
    var liftY: CGFloat = 0
    var angle: CGFloat = 0
    var scaleX: CGFloat = 1.0
    var scaleY: CGFloat = 1.0
    var isDragging = false
    var isAirborne = false
    var isRubbing = false
    var isSpinning = false
    var warmth: CGFloat = 0
    var squeezeHold: CGFloat = 0
    var dizzyIntensity: CGFloat = 0
    var treatVisible = false
    var treatAlpha: CGFloat = 1.0
    var treatX: CGFloat = 32
    var treatY: CGFloat = 16
    var shadowScale: CGFloat = 1.0
    var shadowAlphaScale: CGFloat = 1.0
    var approach: Float = 0
    var dragAccelX: Float = 0
    var flowEnergy: Float = 0
    var flowBeatSign: Float = 1.0

    static let neutral = PetPhysicsPose()
}

/// Filter only the on-screen character. The session, badges and activity menu
/// continue to report the most recent state, even inside a short tool burst.
struct PetSceneClock {
    private(set) var visible = ""
    private(set) var candidate: String?
    private(set) var deadline: Double?
    private(set) var sleepAfter = 0.0
    private var shownAt = 0.0
    private var settledAt = 0.0
    private var busySince: Double?

    private func busy(_ mood: String) -> Bool { mood == "working" || mood == "reading" }
    private func urgent(_ mood: String) -> Bool { mood == "waiting" || mood == "error" }

    mutating func awaken(at now: Double, duration: Double) {
        visible = "idle"
        candidate = nil
        busySince = nil
        shownAt = now + duration
        sleepAfter = shownAt + 15
        deadline = nil
    }

    mutating func noteAwake(at now: Double) {
        candidate = nil
        busySince = nil
        shownAt = now
        sleepAfter = now + 15
        deadline = nil
    }

    mutating func update(_ request: String, at now: Double, greetingUntil: Double? = nil) {
        if visible.isEmpty {
            visible = request
            shownAt = now
            return
        }
        guard request != visible else {
            candidate = nil
            deadline = nil
            busySince = nil
            return
        }
        if candidate != request {
            candidate = request
            if busy(request) && !busy(visible) {
                // Repeated working ↔ reading updates still mean work started.
                if busySince == nil { busySince = now }
            } else { busySince = nil }
            if urgent(request) {
                settledAt = urgent(visible) ? shownAt + 0.48 : now
            } else {
                let settled = request == "sleep" ? max(sleepAfter, now + 3) : (busySince ?? now) + 0.65
                settledAt = max(settled, shownAt + 1.8)
            }
        }
        // A tap can defer the portrait without resetting its dwell time.
        // Cancelling the greeting releases a settled change immediately.
        let due = urgent(request) ? settledAt : max(settledAt, greetingUntil ?? settledAt)
        deadline = due
        if now >= due {
            shownAt = now
            visible = request
            candidate = nil
            deadline = nil
            busySince = nil
        }
    }
}

/// Only real session state can request the portrait. Both idle (12s) and
/// waiting (24s) visits are bounded and appear once per unbroken spell so
/// Auto never traps Joi in Hologram indefinitely.
struct PetAutoPortraitClock {
    private var source = ""
    private var since = 0.0
    private var seenMood = ""
    private var visitEnd: Double?
    private var departure: Double?
    private(set) var showing = false
    private(set) var deadline: Double?

    mutating func dismiss(mood: String) {
        showing = false
        visitEnd = nil
        departure = nil
        deadline = nil
        source = mood
        seenMood = mood
    }

    mutating func update(_ mood: String, at now: Double, enabled: Bool, ready: Bool,
                         occupied: Bool, speaking: Bool) {
        guard enabled, mood != "sleep", mood != "error" else {
            self = PetAutoPortraitClock()
            return
        }
        deadline = nil
        if mood != source {
            source = mood
            since = now
        }
        // A brief detour through another status neither renews a visit nor
        // rearms a dismissed one. Check elapsed time before changing moods
        // in case the panel was quiet and the departure timer ran late.
        if let away = departure, now >= away, !showing || (!occupied && !speaking) {
            showing = false
            visitEnd = nil
            seenMood = ""
            departure = nil
        }
        if showing && seenMood == "idle" && mood == "waiting", let end = visitEnd, now < end {
            seenMood = mood
            visitEnd = now + 24
        }
        if mood == seenMood {
            departure = nil
        } else if !seenMood.isEmpty && departure == nil {
            departure = now + 0.75
        }
        guard ready else {
            showing = false
            visitEnd = nil
            return
        }
        if showing {
            let end = min(visitEnd ?? now, departure ?? .infinity)
            if now < end { deadline = end; return }
            // Never drop the recheck timer when occupied/speaking delays exit.
            guard !occupied, !speaking else { deadline = now + 0.35; return }
            showing = false
            visitEnd = nil
        }
        guard (mood == "waiting" || mood == "idle"), seenMood != mood else { return }
        let due = since + (mood == "waiting" ? 2.5 : 45)
        guard now >= due else { deadline = due; return }
        // Finishing the current gesture will render again. Do not poll while
        // the user is holding the panel or a walk still owns the silhouette.
        guard !occupied else { return }
        showing = true
        seenMood = mood
        departure = nil
        visitEnd = now + (mood == "waiting" ? 24 : 12)
        deadline = visitEnd
    }
}

/// A sleeping companion owns the first touch. A single wake sequence owns the
/// silhouette until the last frame. Repeated touches never rewind it.
struct PetPresentation {
    var clock = PetSceneClock()
    var autoPortrait = PetAutoPortraitClock()
    var standingLook: (style: String, until: Double)?
    var character = ""
    var wake: PetWalkClip?
    var wakeStart = 0.0
    var wakeEnd = 0.0
    var greeting: (clip: PetWalkClip, pose: String, start: Double)?
    var deferredPlay: (action: String, line: String?, duration: Double?)?
    var work: DispatchWorkItem?
    var nextCheck: Double?

    mutating func reset() {
        work?.cancel()
        self = PetPresentation()
    }

    func waking(_ now: Double) -> Bool { wakeEnd > now }

    func wakeFrame(_ now: Double) -> PetAtlasFrameSlice? {
        guard let wake, waking(now) else { return nil }
        return wake.slice(progress: (now - wakeStart) / wake.duration, flip: false)
    }

    var greetingEnd: Double? { greeting.map { $0.start + $0.clip.duration } }

    func greetingActive(_ now: Double) -> Bool { greetingEnd.map { now < $0 } ?? false }

    mutating func greetingFrame(_ now: Double, pose: String, allowed: Bool) -> PetAtlasFrameSlice? {
        guard let active = greeting else { return nil }
        guard allowed, active.pose == pose, greetingActive(now) else {
            greeting = nil
            return nil
        }
        return active.clip.slice(progress: (now - active.start) / active.clip.duration, flip: false)
    }

    mutating func startWake(_ now: Double, reduced: Bool) {
        guard !waking(now) else { return }
        greeting = nil
        wake = reduced ? nil : PetWalkClip.waking(character)
        let duration = reduced ? 0 : wake?.duration ?? 0.92
        wakeStart = now
        wakeEnd = now + duration
        clock.awaken(at: now, duration: duration)
    }

    // While the panel is at rest use one deadline, never a polling display link.
    mutating func schedule(_ date: Double?, now: Double, panel: OasisDesktopPetPanel) {
        guard nextCheck != date else { return }
        nextCheck = date
        work?.cancel()
        work = nil
        guard let date else { return }
        let item = DispatchWorkItem { [weak panel] in
            guard let panel, panel.presentation.nextCheck == date else { return }
            panel.presentation.nextCheck = nil
            panel.presentation.work = nil
            guard panel.state.effectiveVisible, !panel.screenAsleep,
                  panel.panel?.occlusionState.contains(.visible) == true else {
                panel.reconcileTimers()
                return
            }
            panel.renderCurrentFrame()
            panel.reconcileTimers()
        }
        work = item
        DispatchQueue.main.asyncAfter(deadline: .now() + max(0.01, date - now), execute: item)
    }
}

extension OasisDesktopPetPanel {
    // Keep anatomical zone reactions (head, plushie, carapace, ear, tail) and combo taps on direct bone feedback.
    func beginGreeting(_ zone: PetHitZone, streak: Int, now: Double) -> Bool {
        let pose = bodyPoseForTouch
        guard zone == .body, streak == 1, !presentation.greetingActive(now),
              effectiveMoodNow(now) == "idle", !presentation.waking(now), now >= morphUntil,
              !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
              !physicsState.isWalking, !isDraggingPanel, !trickState.isActive(now: now),
              actionMachine.lastSlice == nil,
              let clip = PetWalkClip.greeting(state.character, pose: pose) else { return false }
        presentation.greeting = (clip, pose, now)
        return true
    }

    var presentationStyle: String { morphOverrideStyle ?? presentation.standingLook?.style ?? state.style }

    func bodyPose(mood: String, now: CFAbsoluteTime) -> String {
        let activeStyle = presentationStyle
        if activeStyle == "auto", presentation.autoPortrait.showing,
           (mood != "sleep" || localClip.isPortraitSleepFading) { return "hologram" }
        if state.character == "joi", activeStyle == "hologram",
           (mood != "sleep" || localClip.isPortraitSleepFading),
           PetArtCache.image(for: "joi", pose: "hologram", allowFallback: false) != nil { return "hologram" }
        if presentation.waking(now) {
            return presentation.wake != nil ? DesktopPetState.defaultPose(for: state.character)
                : DesktopPetState.resolvePoseKey(character: state.character, mood: "idle", style: activeStyle, altFrame: false)
        }
        if mood == "sleep", state.character == "joi" {
            let base = DesktopPetState.resolvePoseKey(character: "joi", mood: "idle", style: activeStyle, altFrame: false)
            if base != "coat", PetArtCache.isBundled("joi", pose: base), PetArtCache.isBundled("joi", pose: "blink_\(base)") {
                return "blink_\(base)"
            }
            if (base == "coat" || base == "hologram"), PetArtCache.isBundled("joi", pose: "blink"),
               (base == "hologram" || PetArtCache.isBundled("joi", pose: "coat")) {
                return "blink"
            }
            return base
        }
        // The captured recording owns the silhouette until the final
        // contact. Never re-read a different sheet on a mood change.
        if physicsState.isWalking, state.character == "joi", let clip = physicsState.gait.clip {
            return clip.walkingPose
        }
        if (physicsState.isWalking || physicsState.gait.amount > 0),
           state.character == "whale" || state.character == "tars" || DesktopPetState.isAiPersona(state.character) {
            let pose = DesktopPetState.resolvePoseKey(character: state.character,
                mood: "idle", style: activeStyle, altFrame: false)
            if PetWalkProfile(character: state.character, pose: pose) != nil
                || (state.character == "tars" && pose == "endurance") { return pose }
            return DesktopPetState.defaultPose(for: state.character)
        }
        let pinned = (state.character == "joi" && activeStyle != "auto") || activeStyle == "chibi"
        if !pinned, mood != "sleep", mood != "error", let cameo = fxState.activeCameoPose(now: now) { return cameo }
        let performing = physicsState.isDancingNow(now: now)
            || physicsState.isCatchingTreat(now: now)
        if performing && activeStyle == "auto" && mood != "sleep" && mood != "error"
            && !PetAtlasCache.isCustomCharacter(state.character) {
            return DesktopPetState.defaultPose(for: state.character)
        }
        // Typing uses one fixed desk and two moving wrists. Keep replacement
        // paintings on their authored frame instead of imposing the desk rig.
        let id = state.character
        let typing = mood == "working" && (id == "pup" || id == "golden")
            && PetArtCache.isBundled(id, pose: "working") && PetArtCache.isBundled(id, pose: "working_b")
        return DesktopPetState.resolvePoseKey(character: id, mood: mood, style: activeStyle, altFrame: typing)
    }

    func requestedMood(_ now: Double) -> String {
        if now < burstUntil, let override = burstMoodOverride { return override }
        if state.mood == "idle" && isAutoSleeping { return "sleep" }
        return state.mood
    }

    func effectiveMoodNow(_ now: Double) -> String {
        let displayed = presentation.clock.visible
        return displayed.isEmpty || presentation.character != state.character ? requestedMood(now) : displayed
    }

    // Called once for every presentation, including when a settled panel has
    // no animation ticks and receives a single status update.
    func displayMood(_ now: Double, reduced: Bool) -> String {
        if presentation.character != state.character {
            presentation.reset()
            presentation.character = state.character
        }
        let before = presentation.clock.visible
        let target = requestedMood(now)
        let awake = presentation.wakeEnd > 0
        if reduced || !presentation.waking(now) {
            presentation.wake = nil
            presentation.wakeEnd = 0
            presentation.clock.update(target, at: now, greetingUntil: reduced ? nil : presentation.greetingEnd)
            let after = presentation.clock.visible
            if before == "sleep" && after != "sleep" {
                startAwakening(now, reduced: reduced, keepVisible: reduced)
            } else if before != after && !before.isEmpty {
                choreographer.triggerMoodTransition(from: before, to: after, temperament: state.temperament, now: now)
            }
            if awake, let play = presentation.deferredPlay {
                presentation.deferredPlay = nil
                DispatchQueue.main.async { [weak self, id = state.character] in
                    guard let self, self.state.character == id, self.state.effectiveVisible else { return }
                    if play.action == "chat" {
                        self.triggerChatQuip(customQuip: play.line, durationSec: play.duration ?? 3.6)
                    } else {
                        self.handleQuickPlay(play.action, customQuip: play.line, durationSec: play.duration)
                    }
                }
            }
        }
        var due = presentation.waking(now) ? presentation.wakeEnd : presentation.clock.deadline
        if burstUntil > now, burstMoodOverride != nil {
            due = min(due ?? burstUntil, burstUntil)
        }
        if state.character == "joi" {
            let performing = physicsState.isWalking || physicsState.gait.amount > 0 || isDraggingPanel
                || physicsState.isDancingNow(now: now) || physicsState.isCatchingTreat(now: now)
                || trickState.isActive(now: now) || morphOverrideStyle != nil
            if let look = presentation.standingLook {
                if now < look.until {
                    due = min(due ?? look.until, look.until)
                } else if !performing {
                    presentation.standingLook = nil
                }
            }
            let sustainedOccluded = localClip.occluded && (occludedSince == 0 || (now - occludedSince) >= 2.0)
            let enabled = state.style == "auto" && !reduced && !state.zenMode && !isAutoSleeping
                && !sustainedOccluded && !presentation.waking(now)
                && presentation.clock.visible != "sleep"
            let occupied = performing || presentation.standingLook != nil
                || physicsState.isFlinging || longPressActive || touch.isHighFive(now)
                || canvas?.hasActivePointerCapture == true || hasPendingSingleClick
                || presentation.greetingActive(now) || presentation.clock.visible == "error"
            let ready = enabled && localClip.canOfferPortrait(self)
            presentation.autoPortrait.update(state.mood, at: now, enabled: enabled,
                ready: ready, occupied: occupied, speaking: localClip.holdingReply)
            if let visit = presentation.autoPortrait.deadline {
                due = min(due ?? visit, visit)
            }
        }
        presentation.schedule(due, now: now, panel: self)
        return presentation.clock.visible
    }

    private func startAwakening(_ now: Double, reduced: Bool, keepVisible: Bool = false) {
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        cancelIdleBeatWorkItem()
        cancelSingleClickWorkItem()
        cancelDoubleClickWorkItem()
        cancelLongPressWorkItem()
        cancelAutoRoamWorkItem(resetDeadline: true)
        pendingGreeting = false
        touch = PetTouchState()
        choreographer.reset()
        if keepVisible {
            presentation.wake = nil
            presentation.wakeEnd = 0
            presentation.clock.noteAwake(at: now)
        } else {
            presentation.startWake(now, reduced: reduced)
        }
    }

    @discardableResult
    func wakeOnContact(_ now: Double) -> Bool {
        if presentation.waking(now) { return true }
        guard effectiveMoodNow(now) == "sleep" else { return false }
        presentation.character = state.character
        startAwakening(now, reduced: NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
        renderCurrentFrame()
        reconcileTimers()
        return true
    }
}
