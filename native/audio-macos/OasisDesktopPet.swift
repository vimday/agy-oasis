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
        removeDisplaySleepObservers()
        if let obs = occlusionObserver {
            NotificationCenter.default.removeObserver(obs)
            occlusionObserver = nil
        }
    }

    func menuDidClose(_ menu: NSMenu) {
        refreshMousePassthroughNow()
    }

    let stateLock = NSLock()
    var sharedVisibleFlag = false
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
    var singleClickWorkItem: DispatchWorkItem?
    var doubleClickWorkItem: DispatchWorkItem?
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
    var sessionResignObserver: NSObjectProtocol?
    var screenLockObserver: NSObjectProtocol?
    var screenUnlockObserver: NSObjectProtocol?
    var spaceChangeObserver: NSObjectProtocol?
    var workspaceActivateObserver: NSObjectProtocol?
    var screenParamObserver: NSObjectProtocol?
    var appResignObserver: NSObjectProtocol?
    var powerStateObserver: NSObjectProtocol?
    var thermalStateObserver: NSObjectProtocol?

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

    var displayAsleep = false
    var screenLocked = false
    var sessionResigned = false
    var screenAsleep: Bool { displayAsleep || screenLocked || sessionResigned }
    var isAutoSleeping = false
    var occludedSince: CFAbsoluteTime = 0
    var spaceRecheckWorkItem: DispatchWorkItem?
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
            if displayAsleep && CGDisplayIsAsleep(CGMainDisplayID()) == 0 { displayAsleep = false }
            if (screenLocked || sessionResigned), let sess = CGSessionCopyCurrentDictionary() as? [String: Any] {
                if screenLocked && (sess["CGSSessionScreenIsLocked"] as? Bool) != true { screenLocked = false }
                if sessionResigned && (sess[kCGSessionOnConsoleKey as String] as? Bool) == true { sessionResigned = false }
            }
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
        spaceRecheckWorkItem?.cancel()
        spaceRecheckWorkItem = nil
        occludedSince = 0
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
        // Detach workspace/display observers when explicitly hidden (`pet off`), while preserving
        // wake/unmirror observers whenever the pet is only paused for display sleep or mirroring.
        if !state.visible && !screenAsleep {
            removeDisplaySleepObservers()
        }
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

        if wasHidden || !displayDriver.isAttached {
            displayDriver.attach(to: canvas)
            displayDriver.updateDisplay(for: panel.screen)
        }

        panel.level = resolved.alwaysOnTop ? .floating : .normal
        let metrics = PetLayoutMetrics.forSize(resolved.size, character: resolved.character)
        let frameSizeChanged = panel.frame.size != metrics.panelSize

        let oldPanelOrigin = panel.frame.origin
        let holoStyleFlipped = resolved.character == "joi" && (prev.style == "hologram") != (resolved.style == "hologram")
        if prev.character != resolved.character && isDraggingPanel {
            canvas.cancelActiveDrag()
            isDraggingPanel = false
        }
        if !isDraggingPanel && (wasHidden || sizeChanged || frameSizeChanged || anchorChanged || (holoStyleFlipped && resolved.anchor != "custom")) {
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
            presentation.standingLook = nil
            presentation.deferredPlay = nil
            let shift = CGPoint(x: oldPanelOrigin.x - panel.frame.origin.x, y: oldPanelOrigin.y - panel.frame.origin.y)
            if prev.style == "hologram" || presentation.autoPortrait.showing {
                presentation.autoPortrait.dismiss(mood: resolved.mood)
            }
            if localClip.dismissAnimated(originShift: shift) {
                lastRenderedChar = resolved.character
                lastRenderedPoseKey = ""
                morphFromChar = nil; morphFromPoseKey = nil; morphUntil = 0
            }
            physicsState.cancelLocomotion(resetGait: true)
        }
        if resolved.mood == "sleep" || resolved.zenMode {
            presentation.deferredPlay = nil
            if physicsState.isWalking { physicsState.cancelLocomotion() }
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
        }
        syncOcclusionState(for: panel, forceRenderIfVisible: true)
    }

    func syncOcclusionState(for panel: PetPanel, forceRenderIfVisible: Bool = false) {
        let wasOccluded = localClip.occluded
        let occluded = !panel.occlusionState.contains(.visible)
        localClip.occluded = occluded
        occludedSince = occluded ? (occludedSince > 0 ? occludedSince : CFAbsoluteTimeGetCurrent()) : 0
        if occluded {
            if physicsState.continuousWalk { physicsState.cancelLocomotion() }
            passthrough.stop()
            if !isDraggingPanel {
                isHovered = false
                hoveredSatellite = nil
                panel.ignoresMouseEvents = true
            }
        } else {
            passthrough.start { [weak self] screenPt in
                self?.syncCursorPassthrough(screenPoint: screenPt)
            }
            refreshMousePassthroughNow()
            if wasOccluded || forceRenderIfVisible {
                renderCurrentFrame()
            }
        }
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
        if let cameo = ev.cameo, !cameo.isEmpty,
           PetArtCache.image(for: state.character, pose: cameo, allowFallback: false) != nil {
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
            if localClip.hasMovingPortrait { localClip.pulsePortraitTap(u: 0.76, v: 0.60, fingertip: true) }
        case "error":
            comboActive = false
            burstMoodOverride = "error"
            burstUntil = max(burstUntil, now + durSec)
            choreographer.triggerReaction(.startle, now: now, duration: 1.8)
            if localClip.hasMovingPortrait { localClip.triggerPortraitGlitch(up: false, strength: 1.15) }
        case "waiting":
            comboActive = false
            burstMoodOverride = "waiting"
            burstUntil = max(burstUntil, now + durSec)
            if localClip.hasMovingPortrait { localClip.pulsePortraitTap(u: 0.74, v: 0.58, fingertip: false) }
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
                localClip.updatePortraitParallax(nx: 0, ny: 0, weight: 0, directHover: false)
            }
        }

        let curMood = effectiveMoodNow(now)
        let isAtlasActive = actionMachine.lastSlice != nil || physicsState.walkFrame != nil || presentation.wake != nil || presentation.greeting != nil
        let allowCuriosity = !isAtlasActive && curMood == "waiting"
            && !physicsState.isDragging && !physicsState.isFlinging && !physicsState.isWalking
            && !trickState.isActive(now: now)
        fxState.tick(dt: dt, now: now, character: state.character, mood: curMood, allowCuriosity: allowCuriosity)
        let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
        let physStep = physicsState.tick(dt: dt, now: now, character: state.character, charSize: metrics.charSize, pose: lastRenderedPoseKey, metrics: metrics)
        applyPhysicsStep(physStep, now: now)
        applyEdgePeekStep(dt: dt)
        _ = trickState.tick(now: now)

        let speechNow = speechEngine.sample(now: now)
        let activeStyle = presentationStyle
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
        let hasBlinkSprite = (state.character == "pup" || state.character == "golden" || state.character == "whale" || state.character == "joi" || DesktopPetState.isAiPersona(state.character))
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
            edgeShyDir: edgeShyDir,
            walkPhase: physicsState.walkStridePhase,
            walkAmount: physicsState.gait.amount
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
            reduceMotion: NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
            proximity: atlasProximity(now)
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

    func resetRenderedMorphState() {
        lastRenderedPoseKey = ""
        morphFromChar = nil
        morphFromPoseKey = nil
        morphUntil = 0
    }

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
                // A quick release can reverse the outfit change before the
                // first foot leaves the ground. Keep the current mix.
                let joi = state.character == "joi"
                let reversing = joi && morphFromChar == state.character && morphFromPoseKey == nextPose
                    && morphDuration > 0 && now < morphUntil
                let fraction = reversing ? min(1, (morphUntil - now) / morphDuration) : 0
                morphFromChar = state.character
                morphFromPoseKey = lastRenderedPoseKey
                let resting = lastRenderedPoseKey == "sleep" || nextPose == "sleep" || presentation.waking(now)
                let enteringWalk = joi && physicsState.walkFrame != nil
                morphDuration = enteringWalk ? 0.16 : resting ? 0.88 : (joi ? 0.40 : 0.36)
                morphStartedAt = now - fraction * morphDuration
                morphUntil = morphStartedAt + morphDuration
            } else {
                morphFromChar = nil
                morphFromPoseKey = nil
                morphUntil = 0
            }
            lastRenderedPoseKey = nextPose
        }
        return nextPose
    }

    func atlasProximity(_ now: CFAbsoluteTime) -> SIMD2<Double>? {
        guard isProximityTracked || isHovered, state.character.hasPrefix("custom:"),
              state.mood == "idle", !state.zenMode, !screenAsleep, lastProximityMoveAt >= presentation.wakeStart,
              !isAutoSleeping, !presentation.waking(now), !presentation.greetingActive(now),
              !isDraggingPanel, !physicsState.isDragging, !physicsState.isFlinging,
              !physicsState.isCatchingTreat(now: now),
              !longPressActive, !touch.isHighFive(now), !trickState.isActive(now: now),
              !speechEngine.isActive(now: now), now >= burstUntil else { return nil }
        return SIMD2(fxState.hoverX, fxState.hoverY)
    }

    func renderCurrentFrame() {
        guard state.effectiveVisible, !screenAsleep, let panel, panel.isVisible, let canvas else { return }
        // A cancelled chase never emits chaseEnded. Style, sleep, Zen and
        // accessibility changes must still return the panel to hit testing.
        if forceIgnoreMouseEvents && !physicsState.isChasing { setPanelIgnoresMouseEvents(false) }
        let now = CFAbsoluteTimeGetCurrent()
        if burstUntil > 0 && now >= burstUntil {
            burstUntil = 0; pokeDuration = 0; comboActive = false; burstMoodOverride = nil
        }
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
        let activeStyle = presentationStyle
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
                reduceMotion: reduced,
                proximity: atlasProximity(now)
            )
        let greeting = presentation.greetingFrame(now, pose: poseKey, allowed: !reduced && mood == "idle"
            && !isDraggingPanel && !physicsState.isWalking && !longPressActive && !touch.isHighFive(now)
            && !physicsState.isDancingNow(now: now) && communitySlice == nil)
        // Atlas cells bypass the normal portrait blend in both renderers.
        // Dissolve into the matching standing portrait during the first four
        // neutral frames, then join the recording on its running clock.
        let changingLook = state.character == "joi" && morphProgress < 1 && morphFromPoseKey != poseKey
        let walkFrame = changingLook ? nil : physicsState.walkFrame
        let atlasSlice = communitySlice ?? (reduced ? nil : presentation.wakeFrame(now) ?? walkFrame ?? greeting)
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
            guard let self, self.state.effectiveVisible, !self.screenAsleep, let panel = self.panel, panel.isVisible else { return }
            self.syncOcclusionState(for: panel)
        }
        installDisplaySleepObserversIfNeeded()
    }
}
