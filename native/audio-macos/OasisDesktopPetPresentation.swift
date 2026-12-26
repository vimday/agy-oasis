import AppKit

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

/// A sleeping companion owns the first touch. A single wake sequence owns the
/// silhouette until the last frame. Repeated touches never rewind it.
struct PetPresentation {
    var clock = PetSceneClock()
    var character = ""
    var wake: PetWalkClip?
    var wakeStart = 0.0
    var wakeEnd = 0.0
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

    mutating func startWake(_ now: Double, reduced: Bool) {
        guard !waking(now) else { return }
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
        let due = presentation.waking(now) ? presentation.wakeEnd : presentation.clock.deadline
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
