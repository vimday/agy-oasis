import AppKit
import CoreGraphics
import Foundation
import QuartzCore

// OasisDesktopPet.swift
// Native macOS Floating Desktop Pet singleton controller (`OasisDesktopPetPanel`) for agy-oasis.
// - Strictly lazy-allocated (never constructs NSPanel/Metal/timers while hidden or on --probe).
// - Per-field local override guards, passive-event sleep protection, Shy Edge Peek-a-Boo,
//   and 60-120fps ProMotion DisplayTickDriver that pauses to 0.0% idle CPU/GPU once settled.

// MARK: - 5. OasisDesktopPetPanel Singleton Controller (Zero-Idle, Lazy-Allocated)

final class OasisDesktopPetPanel: NSObject, NSMenuDelegate {
    static let shared = OasisDesktopPetPanel()

    deinit {
        if let obs = occlusionObserver {
            NotificationCenter.default.removeObserver(obs)
            occlusionObserver = nil
        }
    }

    func menuDidClose(_ menu: NSMenu) {
        refreshMousePassthroughNow()
    }

    private let stateLock = NSLock()
    private var sharedVisibleFlag = false
    private var latestParsedState = DesktopPetState()
    private var needsDrain = false
    private var localOverrideDeadlines: [String: CFAbsoluteTime] = [:]
    private var localOverrideState = DesktopPetState()

    var panel: PetPanel?
    var canvas: PetCanvasView?
    var state = DesktopPetState()

    lazy var displayDriver = DisplayTickDriver { [weak self] dt in
        self?.onAnimationTick(dt: dt)
    }

    var idleBeatWorkItem: DispatchWorkItem?
    var pendingGreeting = true
    var occlusionObserver: NSObjectProtocol?
    var touch = PetTouchState()
    var autoRoamWorkItem: DispatchWorkItem?
    var autoRoamNextFireAt: CFAbsoluteTime = 0
    var sleepWorkItem: DispatchWorkItem?
    var bubbleWorkItem: DispatchWorkItem?
    private var singleClickWorkItem: DispatchWorkItem?
    private var doubleClickWorkItem: DispatchWorkItem?
    var pokeFallbackWorkItem: DispatchWorkItem?
    var longPressWorkItem: DispatchWorkItem?
    var longPressActive = false
    var lastHoverGreetAt: CFAbsoluteTime = 0
    var tarsSlabImpulseL: Float = 0
    var tarsSlabImpulseR: Float = 0
    var tarsOledPing: Float = 0
    var tarsScrollTilt: Float = 0
    var tarsSaluteStartedAt: CFAbsoluteTime = 0
    var tarsWindmillStartedAt: CFAbsoluteTime = 0
    var tarsSaluteProgress: Float = 0
    var tarsWindmillProgress: Float = 0
    var lastTarsReaction: PetTarsReactionState = .neutral
    var lastWhaleTailBoost: Float = 0
    var hasActiveTarsReaction: Bool {
        abs(tarsSlabImpulseL) > 0.008 || abs(tarsSlabImpulseR) > 0.008 || tarsOledPing > 0.008 || abs(tarsScrollTilt) > 0.008 || tarsSaluteProgress > 0.004 || tarsWindmillProgress > 0.004
    }
    var hasPendingSingleClick: Bool { singleClickWorkItem != nil }
    var fxState = PetFXState()
    var physicsState = PetPhysicsState()
    var trickState = PetTrickState()
    var actionMachine = PetActionMachine()
    let speechEngine = PetSpeechEngine()
    let lifeState = PetLifeState()
    let skeletonRig = PetSkeletonRigState()
    let tarsSlabRig = PetTarsSlabSpringState()
    let choreographer = PetRigChoreographer()
    let passthrough = PetMousePassthroughController()
    var forceIgnoreMouseEvents = false
    var hoverPillGraceUntil: CFAbsoluteTime = 0
    var edgePeekLeaveGraceUntil: CFAbsoluteTime = 0
    private var lastFrameDt: Float = 0.016
    private(set) var lastLifePose: PetLifePose = .neutral
    private var lastSkeletonUniforms: PetSkeletonUniforms = .neutral
    var headPatSquintUntil: CFAbsoluteTime = 0
    var morphOverrideStyle: String? = nil
    var lastScrollAt: CFAbsoluteTime = 0
    var morphShowItems: [DispatchWorkItem] = []
    var idleAwakeSince: CFAbsoluteTime = 0
    var screenSleepObserver: NSObjectProtocol?
    var motionPreferenceObserver: NSObjectProtocol?
    var screenWakeObserver: NSObjectProtocol?
    var systemWakeObserver: NSObjectProtocol?
    var sessionActiveObserver: NSObjectProtocol?
    var spaceChangeObserver: NSObjectProtocol?
    var workspaceActivateObserver: NSObjectProtocol?
    var screenParamObserver: NSObjectProtocol?
    var appResignObserver: NSObjectProtocol?

    // Shy Edge Peek-a-Boo 2.0, Window-Edge Perching, Smart Presence & Satellites
    var isEdgeTucked = false
    var edgeTuckReason: PetEdgeTuckReason = .none
    var edgeTuckSide: Int = 1 // -1 left edge, 1 right edge
    var edgeTuckBaseOrigin: CGPoint = .zero
    var edgePeekSpring = Spring1D.perceptual(duration: 0.40, bounce: 0.12, initial: 1.0)
    var edgeAutoStepOutUntil: CFAbsoluteTime = 0
    var edgeStepOutWorkItem: DispatchWorkItem?
    var smartPresenceSavedOrigin: CGPoint? = nil
    var perchedWindowId: CGWindowID? = nil
    var hoveredSatellite: DesktopPetSatellite? = nil
    private var workSessionStartedAt: CFAbsoluteTime = 0
    private var lastWorkDurationSec: Double = 0
    private var lastWorkEndedAt: CFAbsoluteTime = 0
    private var hasAppliedInitialState = false

    var screenAsleep = false
    var isAutoSleeping = false
    var presentation = PetPresentation()
    let localClip = PetLocalClip()
    var isHovered = false
    var isProximityTracked = false
    var proximityWeight: Double = 0
    var lastProximityMoveAt: CFAbsoluteTime = 0
    var isDraggingPanel = false
    private var phase: Double = 0.0
    var burstUntil: CFAbsoluteTime = 0
    var bubbleUntil: CFAbsoluteTime = 0
    var pokeStartedAt: CFAbsoluteTime = 0
    var pokeDuration: CFAbsoluteTime = 0
    var lastPokeAt: CFAbsoluteTime = 0
    var pokeStreak = 0
    var comboActive = false
    var activeQuip: String? = nil
    var activeBubbleConversationId: String? = nil
    var burstMoodOverride: String? = nil
    var quipCounter = 0
    private var lastRenderedChar = ""
    private var lastRenderedPoseKey = ""
    private var morphFromChar: String? = nil
    private var morphFromPoseKey: String? = nil
    private var morphStartedAt: CFAbsoluteTime = 0
    private var morphDuration: CFAbsoluteTime = 0
    var morphUntil: CFAbsoluteTime = 0
    var morphShowEpoch: Int = 0

    private override init() { super.init() }

    // MARK: Thread-Safe Command Ingress (Per-Field Local Override Protection)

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
        let ov = localOverrideState
        func guarded(_ key: String) -> Bool { (localOverrideDeadlines[key] ?? 0) > now }
        if guarded("visible") { next.visible = ov.visible }
        if guarded("character") { next.character = ov.character }
        if guarded("style") { next.style = ov.style }
        if guarded("size") { next.size = ov.size }
        if guarded("anchor") { next.anchor = ov.anchor }
        if guarded("x") { next.x = ov.x }
        if guarded("y") { next.y = ov.y }
        if guarded("alwaysOnTop") { next.alwaysOnTop = ov.alwaysOnTop }
        if guarded("showSpeechBubble") { next.showSpeechBubble = ov.showSpeechBubble }
        if guarded("showMarketTicker") { next.showMarketTicker = ov.showMarketTicker }
        if guarded("marketPriceOnly") { next.marketPriceOnly = ov.marketPriceOnly }
        if guarded("autonomousRoam") { next.autonomousRoam = ov.autonomousRoam }
        if guarded("smartPresence") { next.smartPresence = ov.smartPresence }
        if guarded("temperament") { next.temperament = ov.temperament }
        localOverrideDeadlines = localOverrideDeadlines.filter { $0.value > now }

        latestParsedState = next
        needsDrain = true
        let effective = next.effectiveVisible
        sharedVisibleFlag = effective
        stateLock.unlock()

        DispatchQueue.main.async { [weak self] in
            self?.drainLatestStateOnMain()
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
        localOverrideDeadlines.removeAll()
        needsDrain = true
        sharedVisibleFlag = false
        stateLock.unlock()

        DispatchQueue.main.async { [weak self] in
            self?.drainLatestStateOnMain()
        }
    }

    @discardableResult
    func drainLatestStateOnMainIfNeeded() -> Bool {
        stateLock.lock()
        guard needsDrain else { stateLock.unlock(); return false }
        needsDrain = false
        let next = latestParsedState
        stateLock.unlock()
        if next.visible {
            installDisplaySleepObserversIfNeeded()
            if screenAsleep && CGDisplayIsAsleep(CGMainDisplayID()) == 0 { screenAsleep = false }
        }
        if !next.effectiveVisible {
            state = next
            hideAndRelease()
        } else {
            applyOnMain(next)
        }
        return true
    }

    private func drainLatestStateOnMain() {
        _ = drainLatestStateOnMainIfNeeded()
    }

    @discardableResult
    func syncLockedState(
        _ mutate: (inout DesktopPetState) -> Void,
        fields: Set<String> = [],
        guardLocal: Bool = true
    ) -> DesktopPetState {
        stateLock.lock()
        mutate(&latestParsedState)
        if guardLocal {
            let until = CFAbsoluteTimeGetCurrent() + 0.65
            localOverrideState = latestParsedState
            let targetFields = fields.isEmpty
                ? ["visible", "character", "style", "size", "anchor", "x", "y", "alwaysOnTop", "showSpeechBubble", "showMarketTicker", "marketPriceOnly", "autonomousRoam", "smartPresence", "temperament"]
                : fields
            for f in targetFields { localOverrideDeadlines[f] = until }
        } else {
            for f in fields { localOverrideDeadlines.removeValue(forKey: f) }
        }
        let snapshot = latestParsedState
        sharedVisibleFlag = snapshot.effectiveVisible
        stateLock.unlock()
        return snapshot
    }

    // MARK: Main-Thread Lifecycle & Zero-Idle DisplayLink Management

    func hideAndRelease() {
        localClip.shutdown()
        displayDriver.detach()
        touch = PetTouchState()
        // The panel is reused on wake. Its weak observer must survive orderOut.
        cancelIdleBeatWorkItem()
        cancelAutoRoamWorkItem(resetDeadline: true)
        cancelSleepWorkItem()
        cancelBubbleWorkItem()
        cancelSingleClickWorkItem()
        cancelDoubleClickWorkItem()
        cancelPokeFallbackWorkItem()
        cancelLongPressWorkItem()
        cancelMorphShowItems()
        speechEngine.clear()
        lifeState.reset()
        skeletonRig.reset()
        tarsSlabRig.reset()
        choreographer.reset()
        actionMachine.reset()
        lastLifePose = .neutral
        lastSkeletonUniforms = .neutral
        tarsSlabImpulseL = 0; tarsSlabImpulseR = 0; tarsOledPing = 0; tarsScrollTilt = 0
        tarsSaluteStartedAt = 0; tarsWindmillStartedAt = 0; tarsSaluteProgress = 0; tarsWindmillProgress = 0
        lastTarsReaction = .neutral
        lastWhaleTailBoost = 0
        headPatSquintUntil = 0
        hoverPillGraceUntil = 0
        edgePeekLeaveGraceUntil = 0
        fxState.reset()
        physicsState.reset()
        trickState.clearActive()
        clearEdgeTuck()
        clearWindowPerch()
        smartPresenceSavedOrigin = nil
        hoveredSatellite = nil
        passthrough.stop()
        forceIgnoreMouseEvents = false
        panel?.ignoresMouseEvents = true
        isHovered = false
        isProximityTracked = false
        proximityWeight = 0
        lastProximityMoveAt = 0
        isDraggingPanel = false
        isAutoSleeping = false
        burstUntil = 0
        bubbleUntil = 0
        pokeDuration = 0
        comboActive = false
        activeQuip = nil
        activeBubbleConversationId = nil
        burstMoodOverride = nil
        presentation.reset()
        lastRenderedChar = ""
        lastRenderedPoseKey = ""
        morphFromChar = nil
        morphFromPoseKey = nil
        morphUntil = 0
        if let panel, panel.isVisible {
            panel.orderOut(nil)
        }
        canvas?.releaseSurface()
        PetAlphaHitMaskCache.releaseAll()
        PetArtCache.releaseAll()
        PetWalkClip.releaseAll()
        PetAtlasCache.releaseAll()
    }

    func applyOnMain(_ next: DesktopPetState) {
        let prev = state
        var resolved = next
        if resolved.autoHideOnMirror && isAnyDisplayMirrored() {
            resolved.mirrored = true
        }
        state = resolved
        if !resolved.showSpeechBubble {
            activeQuip = nil
            activeBubbleConversationId = nil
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

        if wasHidden {
            displayDriver.attach(to: canvas)
            displayDriver.updateDisplay(for: panel.screen)
        }

        panel.level = resolved.alwaysOnTop ? .floating : .normal
        let metrics = PetLayoutMetrics.forSize(resolved.size, character: resolved.character)
        let frameSizeChanged = panel.frame.size != metrics.panelSize

        let oldPanelOrigin = panel.frame.origin
        if !isDraggingPanel && (wasHidden || sizeChanged || frameSizeChanged || anchorChanged) {
            if anchorChanged || sizeChanged || frameSizeChanged {
                clearEdgeTuck()
                clearWindowPerch()
            }
            physicsState.cancelLocomotion()
            forceIgnoreMouseEvents = false
            let oldSize = wasHidden ? nil : panel.frame.size
            let curOrigin = wasHidden ? nil : panel.frame.origin
            let origin = resolveOrigin(for: resolved, size: metrics.panelSize, metrics: metrics, currentOrigin: curOrigin, previousSize: oldSize, preferredScreen: panel.screen)
            panel.setFrame(NSRect(origin: origin, size: metrics.panelSize), display: false)
            canvas.frame = NSRect(origin: .zero, size: metrics.panelSize)
            canvas.updateMetrics(metrics)
            if resolved.anchor == "custom" && (sizeChanged || frameSizeChanged) {
                let rx = Double(origin.x.rounded()), ry = Double(origin.y.rounded())
                if resolved.x != rx || resolved.y != ry {
                    state.x = rx; state.y = ry
                    syncLockedState({ $0.x = rx; $0.y = ry }, fields: ["x", "y"])
                    emitPetAction(["action": "moved", "x": rx, "y": ry, "anchor": "custom"])
                }
            }
        }

        if let hp = resolved.humorPct { trickState.setTarsHumor(hp) }
        if prev.locale.lowercased() != resolved.locale.lowercased() {
            // Immediately clear stale-language speech bubble so companion matches Antigravity language on the same frame
            activeQuip = nil
            activeBubbleConversationId = nil
            bubbleUntil = 0
            cancelBubbleWorkItem()
            speechEngine.clear()
        }
        if prev.character != resolved.character || prev.style != resolved.style {
            let shift = CGPoint(x: oldPanelOrigin.x - panel.frame.origin.x, y: oldPanelOrigin.y - panel.frame.origin.y)
            if localClip.dismissAnimated(originShift: shift) {
                lastRenderedChar = resolved.character
                lastRenderedPoseKey = ""
                morphFromChar = nil; morphFromPoseKey = nil; morphUntil = 0
            }
            if isJoiPortrait || physicsState.isWalking { physicsState.cancelLocomotion() }
        }
        if (resolved.mood == "sleep" || resolved.zenMode) && physicsState.isWalking {
            physicsState.cancelLocomotion()
        }
        if prev.character != resolved.character {
            touch = PetTouchState()
            canvas.cancelActiveDrag()
            isDraggingPanel = false
            pokeStreak = 0
            cancelSingleClickWorkItem()
            cancelDoubleClickWorkItem()
            cancelPokeFallbackWorkItem()
            cancelIdleBeatWorkItem()
            isAutoSleeping = false
            burstUntil = 0
            pokeDuration = 0
            burstMoodOverride = nil
            activeQuip = nil
            activeBubbleConversationId = nil
            bubbleUntil = 0
            cancelBubbleWorkItem()
            fxState.reset()
            physicsState.reset()
            trickState.clearActive()
            speechEngine.clear()
            lifeState.reset()
            skeletonRig.reset()
            tarsSlabRig.reset()
            choreographer.reset()
            actionMachine.reset()
            lastLifePose = .neutral
            lastSkeletonUniforms = .neutral
            cancelLongPressWorkItem()
            tarsSlabImpulseL = 0; tarsSlabImpulseR = 0; tarsOledPing = 0; tarsScrollTilt = 0
            tarsSaluteStartedAt = 0; tarsWindmillStartedAt = 0; tarsSaluteProgress = 0; tarsWindmillProgress = 0
            lastTarsReaction = .neutral
            lastWhaleTailBoost = 0
            headPatSquintUntil = 0
            hoverPillGraceUntil = 0
            edgePeekLeaveGraceUntil = 0
            forceIgnoreMouseEvents = false
            cancelMorphShowItems()
        } else if prev.style != resolved.style {
            touch = PetTouchState()
            cancelLongPressWorkItem()
            cancelSingleClickWorkItem()
            if !isDraggingPanel { canvas.cancelActiveDrag() }
            cancelMorphShowItems()
        }
        if !resolved.smartPresence && edgeTuckReason == .smartPresence {
            let rawRestore = smartPresenceSavedOrigin ?? edgeTuckBaseOrigin
            smartPresenceSavedOrigin = nil
            clearEdgeTuck()
            let clamped = Self.clampAndSnap(origin: rawRestore, size: panel.frame.size, metrics: metrics)
            panel.setFrameOrigin(clamped)
        }
        if !resolved.satellites.contains(where: { $0.id == hoveredSatellite?.id }) {
            hoveredSatellite = nil
        }
        if wasHidden || moodChanged || prev.character != resolved.character {
            idleAwakeSince = CFAbsoluteTimeGetCurrent()
        }
        if wasHidden || prev.character != resolved.character {
            pendingGreeting = true
        }
        if resolved.mood != "idle" { cancelSleepWorkItem() }

        if hasAppliedInitialState && resolved.bondLevel > prev.bondLevel {
            PetHaptics.perform(.levelChange)
        }
        hasAppliedInitialState = true

        let now = CFAbsoluteTimeGetCurrent()
        let wasWorking = prev.mood == "working" || prev.mood == "reading"
        let isWorking = resolved.mood == "working" || resolved.mood == "reading"
        if isWorking && !wasWorking {
            if workSessionStartedAt == 0 { workSessionStartedAt = now }
        } else if !isWorking && wasWorking && workSessionStartedAt > 0 {
            lastWorkDurationSec = now - workSessionStartedAt
            lastWorkEndedAt = now
            workSessionStartedAt = 0
        }

        if moodChanged {
            if resolved.mood == "happy" || resolved.mood == "error" {
                burstUntil = max(burstUntil, now + 2.5)
                burstMoodOverride = nil
            }
            if isEdgeTucked {
                if resolved.mood == "waiting" || resolved.mood == "error" {
                    triggerEdgeAutoStepOut(now: now, durationSec: 8.0)
                } else if resolved.mood == "happy" {
                    let activeW = workSessionStartedAt > 0 ? (now - workSessionStartedAt) : 0
                    let recentW = (now - lastWorkEndedAt) <= 3.0 ? lastWorkDurationSec : 0
                    if max(activeW, recentW) >= 20.0 {
                        triggerEdgeAutoStepOut(now: now, durationSec: 8.0)
                    }
                }
            }
        }

        if !panel.isVisible || (resolved.alwaysOnTop && !panel.isOnActiveSpace) {
            panel.orderFrontRegardless()
            localClip.occluded = !panel.occlusionState.contains(.visible)
        }
        renderCurrentFrame()
        passthrough.start { [weak self] screenPt in
            self?.syncCursorPassthrough(screenPoint: screenPt)
        }
        refreshMousePassthroughNow()
        reconcileTimers()
    }

    private func applyEventOnMain(_ ev: DesktopPetEvent) {
        guard state.effectiveVisible, !screenAsleep, let panel else { return }
        // Passive ambient spontaneous banter from daemon NEVER wakes a sleeping, occluded, or away pet (P0-1)!
        if ev.passive {
            if isAutoSleeping || presentation.clock.visible == "sleep" || presentation.waking(CFAbsoluteTimeGetCurrent())
                || !panel.occlusionState.contains(.visible) || Self.safeSecondsSinceLastInput() > 120.0 {
                return
            }
        }
        let now = CFAbsoluteTimeGetCurrent()
        let durSec = Double(ev.durationMs) / 1000.0
        if !ev.passive && ["poke", "chat", "stroll", "chase", "trick", "spin", "treat", "dance"].contains(ev.kind) {
            if wakeOnContact(now), presentation.waking(now) {
                if ev.kind == "poke" { return }
                let mapped: String = switch ev.kind {
                case "trick": "signature_trick"
                case "spin": "spin_flourish"
                case "treat": "toss_treat"
                default: ev.kind
                }
                presentation.deferredPlay = (mapped, ev.quip, ev.kind == "chat" ? max(3.6, durSec) : durSec)
                return
            }
        }
        cancelPokeFallbackWorkItem()
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        quipCounter += 1

        // Only spawn sparkle bursts for active celebratory/interactive events (never passive chatter spam)
        if !ev.passive && ev.kind != "speech" && ev.kind != "tool" {
            fxState.spawnEventBurst(character: state.character, kind: ev.kind, now: now)
        }

        let resolvedQuip = ev.quip ?? PetQuipBook.defaultEventQuip(
            character: state.character,
            kind: ev.kind,
            label: ev.label,
            isChinese: state.isChinese,
            counter: quipCounter
        )
        if state.showSpeechBubble, let resolvedQuip, !resolvedQuip.isEmpty {
            activeQuip = resolvedQuip
            activeBubbleConversationId = ev.conversationId
            bubbleUntil = max(bubbleUntil, now + durSec)
            speechEngine.begin(text: resolvedQuip, character: state.character, bubbleDurationSec: durSec, now: now)
        }

        if let hp = ev.humorPct { trickState.setTarsHumor(hp) }
        if let cameo = ev.cameo, !cameo.isEmpty {
            fxState.setCameo(pose: cameo, now: now, duration: max(2.2, min(3.2, durSec)))
        }
        if ev.urgent || ev.kind == "waiting" || ev.kind == "error" || (ev.kind == "done" && (ev.taskDurationSec ?? 0) >= 20) {
            triggerEdgeAutoStepOut(now: now, durationSec: 8.0)
        }
        if ev.kind == "done" && isEdgeTucked {
            let activeW = workSessionStartedAt > 0 ? (now - workSessionStartedAt) : 0
            let recentW = (now - lastWorkEndedAt) <= 3.0 ? lastWorkDurationSec : 0
            if max(activeW, recentW) >= 20.0 {
                triggerEdgeAutoStepOut(now: now, durationSec: 8.0)
            }
        }
        if ev.challenge == "fistBump" && state.character == "rocky" {
            trickState.startRockyBumpOffer(now: now, durationSec: max(5.0, durSec))
            fxState.setCameo(pose: "waiting", now: now, duration: max(4.8, durSec - 0.2))
        }
        if ev.hop || ev.cadence > 0 || ev.kind == "cadence" {
            physicsState.triggerCadenceImpulse(cadence: max(1, ev.cadence), hop: ev.hop, character: state.character, now: now)
            if ev.kind == "cadence" {
                renderCurrentFrame()
                reconcileTimers()
                return
            }
        }
        switch ev.kind {
        case "speech":
            break
        case "chat":
            triggerChatQuip(customQuip: ev.quip, durationSec: max(3.6, durSec)); return
        case "stroll":
            handleQuickPlay("stroll", customQuip: ev.quip, durationSec: durSec); return
        case "chase":
            handleQuickPlay("chase", customQuip: ev.quip, durationSec: durSec); return
        case "trick":
            handleQuickPlay("signature_trick", customQuip: ev.quip, durationSec: durSec); return
        case "spin":
            handleQuickPlay("spin_flourish", customQuip: ev.quip, durationSec: durSec); return
        case "treat":
            handleQuickPlay("toss_treat", customQuip: ev.quip, durationSec: durSec); return
        case "dance":
            handleQuickPlay("dance", customQuip: ev.quip, durationSec: durSec); return
        case "poke":
            pokeStartedAt = now
            pokeDuration = min(0.65, durSec)
            comboActive = false
            choreographer.triggerReaction(.poke, now: now, duration: min(1.8, durSec))
        case "done":
            pokeStartedAt = now
            pokeDuration = 0.55
            comboActive = false
            burstMoodOverride = "happy"
            burstUntil = max(burstUntil, now + durSec)
            choreographer.triggerReaction(.celebrate, now: now, duration: min(2.8, durSec))
        case "error":
            comboActive = false
            burstMoodOverride = "error"
            burstUntil = max(burstUntil, now + durSec)
            choreographer.triggerReaction(.startle, now: now, duration: 1.8)
        case "waiting":
            comboActive = false
            burstMoodOverride = "waiting"
            burstUntil = max(burstUntil, now + durSec)
        case "tool":
            physicsState.triggerBongoImpulse(now: now)
            if state.mood == "idle" || state.mood == "sleep" {
                burstMoodOverride = "working"
                burstUntil = max(burstUntil, now + durSec)
            }
        default:
            physicsState.triggerBongoImpulse(now: now)
            if now >= burstUntil {
                burstMoodOverride = nil
                pokeDuration = 0
                comboActive = false
                burstUntil = 0
            }
        }

        renderCurrentFrame()
        reconcileTimers()
    }

    func onAnimationTick(dt: Double) {
        guard state.effectiveVisible, !screenAsleep, panel?.isVisible == true else {
            stopFrameTimer()
            return
        }
        let now = CFAbsoluteTimeGetCurrent()
        lastFrameDt = Float(max(0.001, min(0.05, dt)))
        phase += dt

        // Verify proximity/hover hasn't stranded if panel moved under cursor
        if (isHovered || isProximityTracked), let panel, !isDraggingPanel {
            let mouse = NSEvent.mouseLocation
            if !panel.frame.insetBy(dx: -6, dy: -6).contains(mouse) {
                isHovered = false
                isProximityTracked = false
                proximityWeight = 0
                fxState.clearHover()
                physicsState.clearHover()
            }
        }

        let curMood = effectiveMoodNow(now)
        let isAtlasActive = actionMachine.lastSlice != nil || physicsState.walkFrame != nil || presentation.wake != nil || presentation.greeting != nil
        let allowCuriosity = !isAtlasActive && curMood == "waiting"
            && !physicsState.isDragging && !physicsState.isFlinging && !physicsState.isWalking
            && !trickState.isActive(now: now)
        fxState.tick(dt: dt, now: now, character: state.character, mood: curMood, allowCuriosity: allowCuriosity)
        let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
        let physStep = physicsState.tick(dt: dt, now: now, character: state.character, charSize: metrics.charSize, pose: lastRenderedPoseKey)
        applyPhysicsStep(physStep, now: now)
        applyEdgePeekStep(dt: dt)
        _ = trickState.tick(now: now)

        let speechNow = speechEngine.sample(now: now)
        let activeStyle = morphOverrideStyle ?? state.style
        let basePose = bodyPose(mood: curMood, now: now)
        // Slot 4 decouples lip-sync from pose morphs so speaking never cuts out during transitions!
        let wantTalk = PetSpeechEngine.shouldShowTalkSprite(character: state.character, basePose: basePose, speech: speechNow)
        let physPoseNow = physicsState.pose(now: now, phase: phase, character: state.character)
        let headPatSquint: Double = (now < headPatSquintUntil) ? 0.85 : 0.0
        let effWarmth = max(physPoseNow.warmth, max(headPatSquint, Double(physPoseNow.squeezeHold) * 0.92))
        // Single-Owner Motion Arbitration: suppress Life gestures during locomotion/dance/trick/atlas,
        // while keeping eyes blinking & articulated limbs dangling smoothly during drag!
        let lifeSuppressed = isAtlasActive || physicsState.isDragging || physicsState.isFlinging
            || physicsState.isWalking || physicsState.isDancingNow(now: now) || trickState.isActive(now: now)

        lastLifePose = lifeState.tick(
            dt: dt, now: now, character: state.character, mood: curMood,
            isHovered: isHovered, isProximityTracked: isProximityTracked,
            hoverX: fxState.hoverX, hoverY: fxState.hoverY,
            wantBreath: wantCalmBreathNow(now), suppressed: lifeSuppressed,
            externalImpulseX: Float(physPoseNow.angle * 0.25),
            wantTalkSprite: wantTalk,
            warmth: effWarmth,
            temperament: state.temperament,
            allowBlinkWhileSuppressed: physicsState.isDragging || physicsState.isWalking
        )
        let activePokeProg: Float = (pokeDuration > 0 && now >= pokeStartedAt && now < pokeStartedAt + pokeDuration)
            ? Float((now - pokeStartedAt) / pokeDuration)
            : 0.0
        let defPose = DesktopPetState.defaultPose(for: state.character)
        let blinkPose = (basePose == defPose || basePose == "talk" || basePose == "blink") ? "blink" : "blink_\(basePose)"
        let talkPose = (basePose == defPose || basePose == "talk" || basePose == "blink") ? "talk" : "talk_\(basePose)"
        let hasBlinkSprite = (state.character == "pup" || state.character == "golden" || state.character == "whale" || state.character == "joi")
            && PetArtCache.image(for: state.character, pose: blinkPose, allowFallback: false) != nil
        let hasTalkSprite = (state.character != "tars")
            && PetArtCache.image(for: state.character, pose: talkPose, allowFallback: false) != nil
        let edgeShyDir: Float = (isEdgeTucked && edgePeekSpring.value < 0.72) ? (Float(-edgeTuckSide) * Float(1.0 - edgePeekSpring.value)) : 0.0
        let input = PetChoreographyInput(
            now: now,
            phase: phase,
            character: state.character,
            poseKey: basePose,
            mood: curMood,
            temperament: state.temperament,
            isHovered: isHovered,
            isProximityTracked: isProximityTracked,
            isDragging: physicsState.isLifted,
            isWalking: physicsState.isWalking,
            isDancing: physicsState.isDancingNow(now: now),
            danceProgress: physicsState.danceProgress(now: now),
            isAtlas: isAtlasActive,
            reduceMotion: NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
            gazeX: lastLifePose.gazeX,
            gazeY: lastLifePose.gazeY,
            torsoGazeX: lastLifePose.torsoGazeX,
            dragAngle: Float(physPoseNow.angle),
            warmth: Float(effWarmth),
            squeezeHold: Float(physPoseNow.squeezeHold),
            dizzyIntensity: Float(physPoseNow.dizzyIntensity),
            breathEnv: max(lastLifePose.breathEnv, choreographer.isReactionActive(now: now) ? 1.0 : 0.0),
            speechActive: speechNow.active,
            speechAmp: Float(speechNow.amplitude),
            speechPhase: Float(phase * 3.8 + Double(max(0, speechNow.beatIndex)) * 0.7),
            pokeProgress: activePokeProg,
            flowEnergy: physPoseNow.flowEnergy,
            flowBeatSign: physPoseNow.flowBeatSign,
            whaleTailBoost: lastWhaleTailBoost,
            hasTalkSprite: hasTalkSprite,
            hasBlinkSprite: hasBlinkSprite,
            edgeShyDir: edgeShyDir
        )
        var choreoTargets = choreographer.computeTargets(input: input)
        touch.step(dt: lastFrameDt, input: input, targets: &choreoTargets)
        lastSkeletonUniforms = skeletonRig.step(
            dt: dt,
            character: state.character,
            poseKey: basePose,
            targets: choreoTargets,
            isDragging: physicsState.isLifted,
            panelAccelX: physPoseNow.dragAccelX
        )
        stepMicroReactions(dt: dt, now: now, physPose: physPoseNow)
        _ = actionMachine.advance(
            dt: dt,
            character: state.character,
            style: activeStyle,
            effectiveMood: curMood,
            isDragging: physicsState.isLifted,
            isWalking: physicsState.isWalking,
            walkDeltaX: physicsState.lastMoveDeltaX,
            walkDirX: physicsState.walkDirectionX,
            isDancing: physicsState.isDancingNow(now: now),
            isPoke: pokeDuration > 0 && now < pokeStartedAt + pokeDuration,
            isSleeping: effectiveMoodNow(now) == "sleep",
            hasCameo: fxState.activeCameoPose(now: now) != nil,
            reduceMotion: NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        )

        if burstUntil > 0 && now >= burstUntil {
            burstUntil = 0; pokeDuration = 0; comboActive = false; burstMoodOverride = nil
        }
        if bubbleUntil > 0 && now >= bubbleUntil {
            bubbleUntil = 0; activeQuip = nil; activeBubbleConversationId = nil
        }
        if morphUntil > 0 && now >= morphUntil {
            morphUntil = 0; morphFromChar = nil; morphFromPoseKey = nil
        }

        renderCurrentFrame()
        let desired = computeDesiredDisplayState(now)
        if !desired.active || !displayDriver.matches(highRate: desired.highRate) {
            reconcileTimers()
        }
    }

    // Art and joint coordinates must always select the same pose. Leave the desk
    // behind when walking, including during a working session.
    var bodyPoseForTouch: String { lastRenderedPoseKey }

    private func trackPoseTransition(mood: String, now: CFAbsoluteTime) -> String {
        let nextPose = bodyPose(mood: mood, now: now)
        let reduce = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        if lastRenderedChar != state.character {
            if !lastRenderedChar.isEmpty && !lastRenderedPoseKey.isEmpty && !nextPose.isEmpty && !reduce {
                morphFromChar = lastRenderedChar
                morphFromPoseKey = lastRenderedPoseKey
                morphStartedAt = now
                morphDuration = 0.38
                morphUntil = now + morphDuration
            } else {
                morphFromChar = nil
                morphFromPoseKey = nil
                morphUntil = 0
            }
            lastRenderedChar = state.character
            lastRenderedPoseKey = nextPose
            return nextPose
        }
        if lastRenderedPoseKey != nextPose {
            if !lastRenderedPoseKey.isEmpty && !nextPose.isEmpty && !reduce {
                morphFromChar = state.character
                morphFromPoseKey = lastRenderedPoseKey
                morphStartedAt = now
                let resting = lastRenderedPoseKey == "sleep" || nextPose == "sleep" || presentation.waking(now)
                morphDuration = resting ? 0.88 : (state.character == "joi" ? 0.40 : 0.36)
                morphUntil = now + morphDuration
            } else {
                morphFromChar = nil
                morphFromPoseKey = nil
                morphUntil = 0
            }
            lastRenderedPoseKey = nextPose
        }
        return nextPose
    }

    func renderCurrentFrame() {
        guard state.effectiveVisible, !screenAsleep, let panel, panel.isVisible, let canvas else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        let mood = displayMood(now, reduced: reduced)
        let animating = displayDriver.isRunning && !reduced
        let poseKey = trackPoseTransition(mood: mood, now: now)
        let pokeProgress: Double
        if !reduced && pokeDuration > 0 && now >= pokeStartedAt && now < pokeStartedAt + pokeDuration {
            pokeProgress = (now - pokeStartedAt) / pokeDuration
        } else {
            pokeProgress = 0
        }
        let morphProgress: Double
        if !reduced && morphDuration > 0 && now < morphUntil {
            morphProgress = max(0.0, min(1.0, (now - morphStartedAt) / morphDuration))
        } else {
            morphProgress = 1.0
        }
        let activeStyle = morphOverrideStyle ?? state.style
        let communitySlice: PetAtlasFrameSlice? = animating
            ? actionMachine.lastSlice
            : actionMachine.advance(
                dt: 0.0,
                character: state.character,
                style: activeStyle,
                effectiveMood: mood,
                isDragging: physicsState.isLifted,
                isWalking: physicsState.isWalking,
                walkDeltaX: 0.0,
                walkDirX: physicsState.walkDirectionX,
                isDancing: physicsState.isDancingNow(now: now),
                isPoke: pokeProgress > 0,
                isSleeping: effectiveMoodNow(now) == "sleep",
                hasCameo: fxState.activeCameoPose(now: now) != nil,
                reduceMotion: NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
            )
        let greeting = presentation.greetingFrame(now, pose: poseKey, allowed: !reduced && mood == "idle"
            && !isDraggingPanel && !physicsState.isWalking && !longPressActive && !touch.isHighFive(now)
            && !physicsState.isDancingNow(now: now) && communitySlice == nil)
        let atlasSlice = communitySlice ?? (reduced ? nil : presentation.wakeFrame(now) ?? physicsState.walkFrame ?? greeting)
        let physNow = reduced ? PetPhysicsPose.neutral : physicsState.pose(now: now, phase: phase, character: state.character)
        let snap = PetRenderSnapshot(
            state: state,
            effectiveMood: mood,
            poseKey: poseKey,
            previousCharacter: morphProgress < 0.999 ? morphFromChar : nil,
            previousPoseKey: morphProgress < 0.999 ? morphFromPoseKey : nil,
            morphProgress: morphProgress,
            phase: reduced ? 0 : phase,
            isAnimating: animating,
            pokeProgress: pokeProgress,
            comboBoost: comboActive && pokeProgress > 0,
            isHovered: isHovered,
            proximityWeight: proximityWeight,
            edgePeekTiltRad: currentEdgePeekTiltRad,
            activeQuip: now < bubbleUntil ? activeQuip : nil,
            hoverX: fxState.hoverX,
            hoverY: fxState.hoverY,
            curiosityKind: fxState.curiosityKind,
            curiosityProgress: reduced ? 0 : fxState.curiosityProgress(now: now),
            surpriseHaloProgress: reduced ? 0 : fxState.surpriseHaloProgress(now: now),
            fxParticles: reduced ? [] : fxState.particles,
            physicsPose: physNow,
            trick: reduced ? .idle : trickState.snapshot(now: now),
            speech: reduced ? .idle : speechEngine.sample(now: now),
            lifePose: reduced ? .neutral : lastLifePose,
            skeleton: reduced ? .neutral : lastSkeletonUniforms,
            tarsReaction: reduced ? .neutral : lastTarsReaction,
            tarsSlabRig: !reduced && state.character == "tars" ? tarsSlabRig : nil,
            frameDt: lastFrameDt,
            flowEnergy: physNow.flowEnergy,
            flowBeatSign: physNow.flowBeatSign,
            walkStridePhase: reduced ? 0 : physicsState.walkStridePhase,
            walkAmount: reduced ? 0 : physicsState.gait.amount,
            walkDirection: physicsState.gait.direction,
            tarsSaluteProgress: reduced ? 0 : tarsSaluteProgress,
            tarsWindmillProgress: reduced ? 0 : tarsWindmillProgress,
            whaleTailBoost: reduced ? 0 : lastWhaleTailBoost,
            atlasSlice: atlasSlice,
            hoveredSatellite: hoveredSatellite,
            isWalking: !reduced && (physicsState.isWalking || physicsState.gait.amount > 0)
        )
        canvas.commitFrame(snap)
        if panel.isVisible {
            let mouse = NSEvent.mouseLocation
            if panel.frame.contains(mouse) || !panel.ignoresMouseEvents {
                refreshMousePassthroughNow()
            }
        }
    }

    func handleBackingOrAppearanceChanged() {
        guard state.effectiveVisible, panel?.isVisible == true else { return }
        displayDriver.updateDisplay(for: panel?.screen)
        renderCurrentFrame()
    }

    // MARK: Lazy Panel Creation

    private func ensurePanelCreated() {
        guard panel == nil else { return }
        let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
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
        p.acceptsMouseMovedEvents = true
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
        if let obs = occlusionObserver {
            NotificationCenter.default.removeObserver(obs)
            occlusionObserver = nil
        }
        occlusionObserver = NotificationCenter.default.addObserver(
            forName: NSWindow.didChangeOcclusionStateNotification, object: p, queue: .main
        ) { [weak self] _ in
            guard let self, self.state.effectiveVisible, !self.screenAsleep, self.panel?.isVisible == true else { return }
            let occluded = self.panel?.occlusionState.contains(.visible) != true
            self.localClip.occluded = occluded
            if occluded && self.physicsState.continuousWalk {
                self.physicsState.cancelLocomotion()
            }
            if self.state.character == "joi" { self.renderCurrentFrame() }
            self.reconcileTimers()
        }
        installDisplaySleepObserversIfNeeded()
    }

    // MARK: Mouse Interactions, Proximity Gaze & Reverse Action Events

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
