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

    mutating func update(_ request: String, at now: Double) {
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
                deadline = urgent(visible) ? shownAt + 0.48 : now
            } else {
                let settled = request == "sleep" ? max(sleepAfter, now + 3) : (busySince ?? now) + 0.65
                deadline = max(settled, shownAt + 1.8)
            }
        }
        if let due = deadline, now >= due {
            shownAt = now
            visible = request
            candidate = nil
            deadline = nil
            busySince = nil
        }
    }
}

/// Only real session state can request the portrait. A temporary smile,
/// delayed outfit change, or refreshed waiting message never starts a new timer.
struct PetAutoPortraitClock {
    private var source = ""
    private var since = 0.0
    private var idleSeen = false
    private var idleEnd: Double?
    private var departure: Double?
    private(set) var showing = false
    private(set) var deadline: Double?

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
            idleSeen = false
        }
        guard ready else {
            showing = false
            idleEnd = nil
            departure = nil
            return
        }
        if showing {
            if mood == "waiting" {
                // An idle visit can flow directly into a longer wait.
                idleEnd = nil
                departure = nil
                return
            }
            if mood == "idle", let idleEnd {
                idleSeen = true
                departure = nil
                if now < idleEnd { deadline = idleEnd; return }
            } else {
                // Ignore brief status flicker, including a stream of alternating
                // work/read updates. Never keep moving the departure deadline.
                if departure == nil { departure = now + 0.75 }
                if let departure, now < departure { deadline = departure; return }
            }
            guard !occupied, !speaking else { return }
            showing = false
            idleEnd = nil
            departure = nil
        }
        guard mood == "waiting" || (mood == "idle" && !idleSeen) else { return }
        let due = since + (mood == "waiting" ? 2.5 : 45)
        guard now >= due else { deadline = due; return }
        // Finishing the current gesture will render again. Do not poll while
        // the user is holding the panel or a walk still owns the silhouette.
        guard !occupied else { return }
        showing = true
        if mood == "idle" {
            idleSeen = true
            idleEnd = now + 12
            deadline = idleEnd
        }
    }
}

/// A sleeping companion owns the first touch. A single wake sequence owns the
/// silhouette until the last frame. Repeated touches never rewind it.
struct PetPresentation {
    var clock = PetSceneClock()
    var autoPortrait = PetAutoPortraitClock()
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

    func greetingActive(_ now: Double) -> Bool {
        guard let greeting else { return false }
        return now < greeting.start + greeting.clip.duration
    }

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
    // Keep hand, ear and tail controls on the direct manipulation path.
    func beginGreeting(_ zone: PetHitZone, now: Double) -> Bool {
        let pose = bodyPoseForTouch
        guard zone == .body || zone == .head || zone == .carapace || zone == .plushie,
              effectiveMoodNow(now) == "idle", !presentation.waking(now), now >= morphUntil,
              !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
              !physicsState.isWalking, !isDraggingPanel, !trickState.isActive(now: now),
              actionMachine.lastSlice == nil,
              let clip = PetWalkClip.greeting(state.character, pose: pose) else { return false }
        if !presentation.greetingActive(now) {
            presentation.greeting = (clip, pose, now)
        }
        return true
    }

    func bodyPose(mood: String, now: CFAbsoluteTime) -> String {
        let activeStyle = morphOverrideStyle ?? state.style
        if activeStyle == "auto", presentation.autoPortrait.showing { return "hologram" }
        if state.character == "joi", activeStyle == "hologram",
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
            if base == "coat", PetArtCache.isBundled("joi", pose: "coat"), PetArtCache.isBundled("joi", pose: "blink") {
                return "blink"
            }
            return base
        }
        // A frame sequence owns the entire silhouette. Keep resolving the
        // current outfit underneath it so a stop returns directly to that pose.
        if (physicsState.isWalking || physicsState.gait.amount > 0),
           state.character == "whale" || state.character == "tars" || state.character == "joi" {
            if state.character == "joi", !bodyPoseForTouch.isEmpty,
               PetGaitClock.canWalk("joi", pose: bodyPoseForTouch) {
                return bodyPoseForTouch
            }
            let pose = DesktopPetState.resolvePoseKey(character: state.character,
                mood: state.character == "joi" ? mood : "idle", style: activeStyle, altFrame: false)
            if PetWalkProfile(character: state.character, pose: pose) != nil
                || (state.character == "tars" && pose == "endurance")
                || (state.character == "joi" && PetWalkClip.load("joi", pose: pose) != nil) { return pose }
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
            presentation.clock.update(target, at: now)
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
        if state.character == "joi" {
            let sustainedOccluded = localClip.occluded && (occludedSince == 0 || (now - occludedSince) >= 2.0)
            let enabled = state.style == "auto" && !reduced && !state.zenMode && !isAutoSleeping
                && !sustainedOccluded && !presentation.waking(now) && morphOverrideStyle == nil
                && presentation.clock.visible != "sleep"
            let occupied = isDraggingPanel || physicsState.isWalking || physicsState.gait.amount > 0
                || physicsState.isFlinging || longPressActive || touch.isHighFive(now)
                || canvas?.hasActivePointerCapture == true || hasPendingSingleClick
                || trickState.isActive(now: now) || presentation.greetingActive(now) || presentation.clock.visible == "error"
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
