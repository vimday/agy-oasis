import AppKit
import AVKit

enum PetLocalClipProbe {
    static func storage() {
        let fm = FileManager.default
        let home = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try! fm.createDirectory(at: home, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: home) }
        let choice = PetLocalClipChoice(home: home)
        let media = home.appendingPathComponent("自己的 影片.MOV")
        let link = home.appendingPathComponent("alias.mov")
        let payload = Data([0, 1, 2])
        try! payload.write(to: media)
        try! fm.createSymbolicLink(at: link, withDestinationURL: media)
        precondition(choice.selected == nil)
        precondition(!PetLocalClipChoice.accepts(URL(string: "https://example.invalid/stream.mp4")!))
        precondition(!PetLocalClipChoice.accepts(link))
        precondition(!PetLocalClipChoice.accepts(home.appendingPathComponent("missing.mp4")))
        precondition(PetLocalClipChoice.accepts(media))
        try! choice.remember(media)
        let saved = home.appendingPathComponent("pet-local/joi.path")
        let attrs = try! fm.attributesOfItem(atPath: saved.path)
        precondition(attrs[.posixPermissions] as? Int == 0o600)
        precondition(PetLocalClipChoice(home: home).selected?.path == media.path)
        let portrait = saved.deletingLastPathComponent().appendingPathComponent("joi-projection.mp4")
        try! payload.write(to: portrait)
        precondition(choice.projection?.path == portrait.path && choice.menuVideo?.path == media.path)
        try! "https://example.invalid/stream.mp4".write(to: saved, atomically: true, encoding: .utf8)
        precondition(choice.selected == nil && choice.menuVideo?.path == portrait.path)
        try! choice.forget()
        precondition(!fm.fileExists(atPath: saved.path) && (try? Data(contentsOf: media)) == payload)
        let idle = saved.deletingLastPathComponent().appendingPathComponent("joi-idle.mov")
        let talk = saved.deletingLastPathComponent().appendingPathComponent("joi-talk.mov")
        try! payload.write(to: idle)
        precondition(choice.portrait == nil && choice.menuVideo == portrait)
        try! fm.createSymbolicLink(at: talk, withDestinationURL: media)
        precondition(choice.portrait == nil)
        try! fm.removeItem(at: talk)
        try! payload.write(to: talk)
        precondition(choice.portrait?.idle == idle && choice.menuVideo == talk)
        let sig1 = choice.portraitSignature
        precondition(sig1 != nil)
        try! Data([0, 1, 2, 3, 4]).write(to: talk)
        let sig2 = choice.portraitSignature
        precondition(sig2 != nil && sig2 != sig1, "portraitSignature must update when local clips change on disk")
    }

    private static func waitFor(line: UInt = #line, _ condition: () -> Bool) {
        let end = Date().addingTimeInterval(15)
        while !condition() && Date() < end { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
        let panel = OasisDesktopPetPanel.shared
        let clip = panel.localClip
        precondition(condition(), "Timed out waiting for player at line \(line)"
            + " auto=\(panel.presentation.autoPortrait.showing) occluded=\(clip.occluded)"
            + " running=\(panel.displayDriver.isRunning) attached=\(panel.displayDriver.isAttached)"
            + " metal=\(panel.canvas?.isMetalHologramReady == true)"
            + " idleFrames=\(clip.portraitIdleFrameCount) talkFrames=\(clip.portraitTalkFrameCount)")
    }

    static func projection(_ controller: OasisDesktopPetPanel, click: (CGPoint) -> Void) {
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        var state = controller.state
        state.character = "joi"
        state.style = "hologram"
        state.clipVolume = 0
        controller.applyOnMain(state)
        RunLoop.main.run(until: Date().addingTimeInterval(0.5))
        controller.renderCurrentFrame()
        precondition(controller.bodyPoseForTouch == "hologram" && controller.hasJoiClip && !controller.hasCustomJoiClip)
        precondition(!controller.isPlayingJoiClip)
        let rect = PetLayoutMetrics.forSize(state.size, character: "joi").characterRect
        func movie() -> AVPlayerLayer? {
            controller.canvas?.layer?.sublayers?.first { $0 is AVPlayerLayer } as? AVPlayerLayer
        }
        click(CGPoint(x: rect.midX, y: rect.midY))
        waitFor { movie()?.isReadyForDisplay == true && movie()?.opacity == 1 }
        let first = movie()!
        let player = first.player!
        precondition(player.isMuted && player.volume == 0 && !player.allowsExternalPlayback)
        precondition(first.frame == rect.insetBy(dx: rect.width / 64, dy: rect.height / 64))
        precondition((first.mask as? CAGradientLayer)?.type == .radial)
        precondition(controller.playJoiProjection() && movie() === first)
        waitFor { !controller.isPlayingJoiClip && movie() == nil }
        precondition(player.currentItem == nil && first.superlayer == nil)
        // The next user gesture can start a fresh clip. A drag cancels it.
        click(CGPoint(x: rect.midX, y: rect.midY))
        waitFor { movie()?.isReadyForDisplay == true }
        controller.handleDragStarted(pointer: .zero)
        precondition(!controller.isPlayingJoiClip && movie() == nil)
        controller.handleDragCancelled()
        precondition(controller.playJoiProjection())
        state.style = "coat"
        controller.applyOnMain(state)
        precondition(!controller.isPlayingJoiClip && !controller.playJoiProjection())
    }

    private static func renderGate(_ canvas: PetCanvasView, _ state: DesktopPetState) {
        let silent = PetLocalClipChoice().portrait!.idle
        var playback: PetPortraitPlayback? = PetPortraitPlayback((silent, silent), on: canvas)
        let released = { [weak playback] in playback == nil }
        var live = state
        live.clipVolume = 0.6
        playback!.update(rect: .zero, state: live, visible: true)
        precondition(playback!.speak() && playback!.speak())
        waitFor { playback!.talkPlayer?.status == .readyToPlay }
        let talk = playback!.talkPlayer!
        RunLoop.main.run(until: Date().addingTimeInterval(0.16))
        precondition(talk.rate == 0 && talk.isMuted && talk.volume == 0, "Install must not start the talk clock")
        func nextFrame() -> (() -> Void) {
            var signal: (() -> Void)?
            waitFor {
                signal = playback!.sampleFrame(at: CFAbsoluteTimeGetCurrent(), isDark: true, mood: "idle", speechAmp: 0)?.onTalkFrameRendered
                return signal != nil
            }
            return signal!
        }
        let stale = nextFrame()
        RunLoop.main.run(until: Date().addingTimeInterval(0.16))
        precondition(talk.rate == 0 && talk.isMuted && talk.volume == 0, "Sampling alone is not a Metal render")
        playback!.returnToIdle()
        for _ in 0..<160 { _ = playback!.sampleFrame(at: CFAbsoluteTimeGetCurrent(), isDark: true, mood: "idle", speechAmp: 0) }
        precondition(playback!.speak())
        stale()
        precondition(talk.rate == 0 && talk.isMuted, "A cancelled frame cannot start a replacement request")
        nextFrame()()
        waitFor { talk.currentTime().seconds >= 0.2 && !talk.isMuted && talk.volume > 0.5 }
        playback!.returnToIdle()
        precondition(playback!.speak())
        precondition(talk.rate == 0 && talk.isMuted && talk.volume == 0, "Replay must stop a fading player before seek")
        let replay = nextFrame()
        precondition(talk.rate == 0 && talk.currentTime().seconds < 0.04, "Replay must wait at frame zero")
        replay()
        waitFor { talk.rate == 1 }
        playback = nil
        precondition(released() && talk.currentItem == nil, "Releasing playback must detach the player and callbacks")
    }

    static func transparent(_ controller: OasisDesktopPetPanel, invalid: Bool, click: (CGPoint) -> Void) {
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        // An alpha-zero window may stop receiving NSView display-link ticks
        // even while the link reports running. Keep the panel invisible and
        // use the driver's headless clock. Each apply can reattach the link.
        func applyToHiddenPanel(_ state: DesktopPetState) {
            controller.applyOnMain(state)
            controller.displayDriver.detach()
            controller.reconcileTimers()
        }
        var state = controller.state
        state.character = "joi"
        state.style = "hologram"
        state.clipVolume = 0
        applyToHiddenPanel(state)
        // The in-process probe window stays fully transparent. Drive the same
        // occlusion transition as the window observer without exposing UI.
        controller.localClip.occluded = false
        controller.renderCurrentFrame()
        controller.reconcileTimers()
        let canvas = controller.canvas!
        func legacyLayers() -> [AVPlayerLayer] {
            canvas.layer?.sublayers?.flatMap {
                ($0 as? AVPlayerLayer).map { [$0] } ?? ($0.sublayers?.compactMap { $0 as? AVPlayerLayer } ?? [])
            } ?? []
        }
        // Before the first main-loop turn the still can already receive taps,
        // but AVFoundation has not installed either player.
        precondition(controller.localClip.portraitTalkPlayer == nil)
        precondition(controller.playJoiProjection() && controller.isPlayingJoiClip)
        if invalid {
            waitFor { !controller.localClip.hasMovingPortrait }
            precondition(!controller.localClip.holdingReply && !controller.playJoiProjection() && legacyLayers().isEmpty)
            return
        }
        controller.stopJoiClip()
        precondition(!controller.localClip.holdingReply && !controller.isPlayingJoiClip)
        precondition(controller.playJoiProjection() && controller.playJoiProjection())
        waitFor { controller.localClip.portraitTalkPlayer?.rate == 1 && controller.localClip.portraitTalkFrameCount >= 2 }
        controller.stopJoiClip()
        waitFor { !controller.localClip.holdingReply }
        renderGate(canvas, state)
        waitFor {
            controller.localClip.isPortraitDisplayed
                && controller.localClip.portraitIdlePlayer?.rate == 1
                && controller.localClip.portraitIdleFrameCount >= 4
        }
        // Zero-copy Metal hologram renders directly on metalLayer (zero AVPlayerLayer sublayers!).
        precondition(legacyLayers().isEmpty, "Transparent Hologram Joi must render in Metal without AVPlayerLayer sublayers")
        precondition(controller.localClip.portraitIdleFrameCount >= 4, "Hologram idle video must advance live frames via CACurrentMediaTime")
        let idle = controller.localClip.portraitIdlePlayer!
        let talk = controller.localClip.portraitTalkPlayer!
        precondition(idle.isMuted && idle.volume == 0 && !idle.allowsExternalPlayback)
        precondition(!controller.isPlayingJoiClip && !controller.canWalkCurrentLook)

        // Pinned Hologram stays in Hologram during error mood (no jarring eviction to error.webp).
        state.mood = "error"
        applyToHiddenPanel(state)
        controller.localClip.occluded = false
        controller.renderCurrentFrame()
        precondition(controller.bodyPoseForTouch == "hologram" && controller.localClip.hasMovingPortrait)
        state.mood = "idle"
        applyToHiddenPanel(state)
        controller.localClip.occluded = false
        controller.renderCurrentFrame()

        // Occlusion pauses playback cleanly and reveal resumes seamlessly across loop replicas.
        controller.localClip.occluded = true
        controller.renderCurrentFrame()
        controller.reconcileTimers()
        precondition(idle.rate == 0)
        controller.localClip.occluded = false
        controller.renderCurrentFrame()
        controller.reconcileTimers()
        let initial = idle.currentItem
        waitFor { idle.currentItem !== initial && idle.rate == 1 }

        let rect = PetLayoutMetrics.forSize(state.size, character: "joi").characterRect
        let point = [0.50, 0.38, 0.30, 0.22, 0.55, 0.62].map {
            CGPoint(x: rect.minX + rect.width * $0, y: rect.midY)
        }.first { p in if case .character = canvas.hitTarget(at: p) { return true }; return false }!
        click(point)
        waitFor { controller.isPlayingJoiClip && talk.rate == 1 }
        precondition(talk.isMuted && talk.volume == 0 && !talk.allowsExternalPlayback)
        waitFor { talk.currentTime().seconds > 0.22 && controller.localClip.portraitTalkFrameCount >= 4 }
        precondition(controller.localClip.portraitTalkFrameCount >= 4, "Hologram talk video must advance live lip-sync frames")
        let before = talk.currentTime().seconds
        click(point)
        precondition(controller.isPlayingJoiClip && talk.currentTime().seconds >= before - 0.03)

        // Verify 2.5D cursor parallax, Emanator phase glitch, and cuddle warmth reset cleanly.
        controller.localClip.updatePortraitParallax(nx: 0.65, ny: -0.35, weight: 0.9, directHover: true)
        controller.localClip.triggerPortraitGlitch(up: true)
        controller.localClip.setPortraitCuddle(true)
        controller.localClip.setPortraitCuddle(false)
        controller.localClip.updatePortraitParallax(nx: 0, ny: 0, weight: 0, directHover: false)
        waitFor { controller.localClip.isPortraitInteractiveResting }
        waitFor { !controller.isPlayingJoiClip && idle.rate == 1 }

        // Tap in the middle of returnToIdle/rewind: must not stick at end or drop first word.
        click(point)
        waitFor { controller.isPlayingJoiClip && talk.rate == 1 && talk.currentTime().seconds < 0.45 }
        controller.handleDragStarted(pointer: .zero)
        precondition(!controller.isPlayingJoiClip && !controller.physicsState.isWalking && !controller.physicsState.isLifted)
        precondition(controller.bodyPoseForTouch == "hologram")
        controller.handleDragCancelled()
        precondition(controller.isJoiPortrait && controller.state.style == "hologram")

        // Smooth sleep dissolve then clean shutdown (0% CPU/GPU).
        controller.isAutoSleeping = true
        controller.presentation.clock = PetSceneClock()
        controller.renderCurrentFrame()
        controller.reconcileTimers()
        waitFor { !controller.localClip.hasMovingPortrait && controller.localClip.portraitIdlePlayer == nil }
        controller.isAutoSleeping = false
        controller.presentation.clock = PetSceneClock()
        controller.renderCurrentFrame()
        controller.reconcileTimers()
        waitFor { controller.localClip.isPortraitDisplayed && controller.localClip.portraitIdlePlayer?.rate == 1 }

        // Trigger talk -> switch character immediately mid-returnToIdle to verify base layers stay visible!
        click(point)
        waitFor { controller.isPlayingJoiClip && controller.localClip.portraitTalkPlayer?.rate == 1 }
        controller.stopJoiClip()
        state.character = "pup"
        state.style = "auto"
        applyToHiddenPanel(state)
        precondition(!controller.isPlayingJoiClip && !controller.localClip.hasMovingPortrait && controller.localClip.portraitIdlePlayer == nil)
        RunLoop.main.run(until: Date().addingTimeInterval(0.32))
        let baseLayers = (canvas.layer?.sublayers ?? []).filter { $0.zPosition == 1 }
        precondition(!baseLayers.isEmpty && baseLayers.allSatisfy { $0.opacity == 1 }, "Switch race left base companion layers invisible")

        state.character = "joi"
        state.style = "coat"
        applyToHiddenPanel(state)
        precondition(!controller.localClip.hasMovingPortrait)

        // Automatic portrait visit uses the local pair without writing a preference.
        state.style = "auto"
        state.mood = "waiting"
        applyToHiddenPanel(state)
        controller.localClip.occluded = false
        controller.renderCurrentFrame()
        waitFor { controller.presentation.autoPortrait.deadline != nil }
        precondition(controller.bodyPoseForTouch != "hologram" && !controller.localClip.hasMovingPortrait)
        func eligible(_ mood: String, elapsed: Double) {
            state.mood = mood
            applyToHiddenPanel(state)
            controller.localClip.occluded = false
            // Reordering an alpha-zero panel during apply can reset the clock
            // as occluded. Count visible time only after simulating its reveal.
            controller.presentation.autoPortrait = PetAutoPortraitClock()
            controller.presentation.autoPortrait.update(mood, at: CFAbsoluteTimeGetCurrent() - elapsed,
                enabled: true, ready: false, occupied: false, speaking: false)
            controller.renderCurrentFrame()
            controller.reconcileTimers()
        }
        eligible("waiting", elapsed: 2.6)
        waitFor { controller.localClip.isPortraitDisplayed && controller.localClip.portraitIdlePlayer?.rate == 1 }
        precondition(controller.state.style == "auto" && controller.bodyPoseForTouch == "hologram")
        precondition(controller.localClip.portraitIdlePlayer!.isMuted && controller.localClip.portraitTalkPlayer?.rate == 0 && !controller.isPlayingJoiClip)
        RunLoop.main.run(until: Date().addingTimeInterval(0.35))
        controller.renderCurrentFrame()
        click(point)
        waitFor { controller.isPlayingJoiClip && controller.localClip.portraitTalkPlayer?.rate == 1 }
        controller.presentation.autoPortrait.update("working", at: CFAbsoluteTimeGetCurrent() - 1,
            enabled: true, ready: true, occupied: false, speaking: true)
        state.mood = "working"
        applyToHiddenPanel(state)
        precondition(controller.isPlayingJoiClip && controller.bodyPoseForTouch == "hologram")
        waitFor { !controller.localClip.hasMovingPortrait && controller.canWalkCurrentLook && controller.bodyPoseForTouch != "hologram" }
        // An idle visit becoming due during a gesture waits for its last frame.
        controller.presentation.clock = PetSceneClock()
        let greet = PetWalkClip.greeting("joi", pose: "coat")!
        controller.presentation.greeting = (greet, "coat", CFAbsoluteTimeGetCurrent() - 2)
        eligible("idle", elapsed: 45.1)
        precondition(controller.presentation.greeting != nil && !controller.presentation.autoPortrait.showing)
        waitFor { !controller.presentation.greetingActive(CFAbsoluteTimeGetCurrent()) }
        controller.renderCurrentFrame()
        waitFor { controller.localClip.isPortraitDisplayed && controller.localClip.portraitIdlePlayer?.rate == 1 }
        precondition(!controller.isPlayingJoiClip && controller.presentation.autoPortrait.showing)
        controller.handleQuickPlay("dance")
        precondition(controller.state.style == "auto" && controller.presentationStyle == "coat")
        precondition(!controller.presentation.autoPortrait.showing && !controller.localClip.hasMovingPortrait)
        waitFor { !controller.physicsState.isDancingNow(now: CFAbsoluteTimeGetCurrent()) }
        controller.renderCurrentFrame()
        precondition(controller.presentationStyle == "auto" && !controller.isJoiPortrait)
        eligible("idle", elapsed: 45.1)
        waitFor { controller.localClip.isPortraitDisplayed }
        state.zenMode = true
        applyToHiddenPanel(state)
        waitFor { !controller.localClip.hasMovingPortrait }
        precondition(!controller.presentation.autoPortrait.showing && controller.canWalkCurrentLook)

        // Quick Play borrows a standing outfit without rewriting a pinned Hologram.
        state.zenMode = false
        state.style = "hologram"
        state.mood = "idle"
        applyToHiddenPanel(state)
        controller.localClip.occluded = false
        controller.renderCurrentFrame()
        waitFor { controller.localClip.isPortraitDisplayed }
        precondition(controller.canOfferWalkMenu && !controller.canWalkCurrentLook)
        controller.handleQuickPlay("hologram_morph")
        precondition(controller.state.style == "hologram" && controller.presentationStyle != "hologram")
        precondition(!controller.isJoiPortrait && !controller.localClip.hasMovingPortrait)
        controller.presentation.standingLook?.until = 0
        controller.renderCurrentFrame()
        precondition(controller.isJoiPortrait && controller.presentation.standingLook == nil)
        waitFor { controller.localClip.isPortraitDisplayed }
        controller.handleQuickPlay("hologram_morph")
        state.style = "rain"
        applyToHiddenPanel(state)
        precondition(controller.presentation.standingLook == nil && controller.presentationStyle == "rain",
                     "An explicit outfit selection must supersede Quick Play")

        // Sleep art is never a gait source. Menu and drag must check the
        // awake outfit, then leave the actual wake animation uninterrupted.
        controller.burstUntil = 0
        controller.isAutoSleeping = true
        controller.presentation.clock = PetSceneClock()
        controller.renderCurrentFrame()
        precondition(controller.bodyPoseForTouch == "blink_rain" && controller.walkStartPose == "rain")
        precondition(controller.canOfferWalkMenu)
        controller.handleQuickPlay("stroll")
        precondition(controller.presentation.deferredPlay?.action == "stroll" && !controller.physicsState.isWalking)
        // The transparent probe window is occluded. Render the first frame
        // after waking explicitly, just as revealing the panel does.
        waitFor { !controller.presentation.waking(CFAbsoluteTimeGetCurrent()) }
        controller.renderCurrentFrame()
        waitFor { controller.physicsState.isWalking }
        precondition(controller.state.style == "rain" && controller.presentation.standingLook == nil)
        controller.handleQuickPlay("stroll")
        waitFor { !controller.physicsState.isWalking && controller.physicsState.gait.amount == 0 }
        controller.renderCurrentFrame()
        precondition(controller.bodyPoseForTouch == "rain")

        state.style = "hologram"
        applyToHiddenPanel(state)
        controller.localClip.occluded = false
        controller.renderCurrentFrame()
        waitFor { controller.localClip.isPortraitDisplayed }
        controller.handleQuickPlay("stroll")
        precondition(controller.state.style == "hologram" && controller.presentationStyle == "coat")
        precondition(!controller.localClip.hasMovingPortrait && controller.physicsState.isWalking)
        applyToHiddenPanel(state)
        precondition(!controller.isJoiPortrait && controller.physicsState.isWalking,
                     "An ordinary state refresh cannot take over a running walk")
        controller.handleQuickPlay("stroll")
        waitFor { !controller.physicsState.isWalking && controller.presentation.standingLook == nil }
        precondition(controller.state.style == "hologram" && controller.isJoiPortrait)
        waitFor { controller.localClip.isPortraitDisplayed }
        controller.handleQuickPlay("stroll")
        precondition(controller.physicsState.isWalking && controller.physicsState.gait.clip != nil)
        state.style = "noir"
        applyToHiddenPanel(state)
        precondition(!controller.physicsState.isWalking && controller.physicsState.gait.clip == nil)
        precondition(controller.presentation.standingLook == nil && controller.bodyPoseForTouch == "noir",
                     "A new user-selected outfit must release the previous walk immediately")

        // Waiting auto-portrait is bounded (24s) so Joi never gets trapped indefinitely.
        var clock = PetAutoPortraitClock()
        clock.update("waiting", at: 100, enabled: true, ready: true, occupied: false, speaking: false)
        clock.update("waiting", at: 102.6, enabled: true, ready: true, occupied: false, speaking: false)
        precondition(clock.showing && clock.deadline == 126.6)
        clock.update("waiting", at: 127.0, enabled: true, ready: true, occupied: true, speaking: false)
        precondition(clock.showing && clock.deadline != nil, "Occupied exit must schedule a recheck deadline")
        clock.update("waiting", at: 127.4, enabled: true, ready: true, occupied: false, speaking: false)
        precondition(!clock.showing, "Auto waiting visit must automatically exit after 24s")
        PetPresentationProbe.verifyInterruptedChase(controller)
    }

    static func playback(_ controller: OasisDesktopPetPanel) {
        let root = URL(fileURLWithPath: ProcessInfo.processInfo.environment["AGY_OASIS_HOME"]!)
        let movie = root.appendingPathComponent("silent test.mp4")
        let asset = try! PetLocalClipChoice.asset(movie)
        precondition(asset.referenceRestrictions == .forbidAll)
        func actor(_ name: String, volume: Double = 0.5) {
            var state = controller.state
            state.character = name
            state.clipVolume = volume
            state.style = "auto"
            controller.applyOnMain(state)
        }
        func player(_ muted: Bool) -> (NSWindow, AVPlayer) {
            if muted { controller.playJoiClipMuted() } else { controller.playJoiClip() }
            var window: NSWindow?
            var active: AVPlayer?
            waitFor {
                window = NSApp.windows.first { $0.isVisible && $0.contentView is AVPlayerView }
                window?.alphaValue = 0
                active = (window?.contentView as? AVPlayerView)?.player
                return active?.currentItem?.status == .readyToPlay && active?.rate == 1
            }
            let silent = muted || controller.state.clipVolume == 0
            precondition(controller.isPlayingJoiClip && active?.isMuted == silent && active?.allowsExternalPlayback == false)
            precondition(active?.volume == (silent ? 0 : Float(controller.state.clipVolume)))
            return (window!, active!)
        }

        actor("joi", volume: 0)
        controller.localClip.prepare(.remember(movie), owner: controller)
        waitFor { controller.hasJoiClip }
        precondition(!controller.isPlayingJoiClip && !NSApp.windows.contains { $0.contentView is AVPlayerView })
        let (silentWindow, zeroVolume) = player(false)
        silentWindow.close()
        precondition(zeroVolume.currentItem == nil)
        actor("joi")
        let (window, muted) = player(true)
        window.close()
        precondition(!controller.isPlayingJoiClip && muted.currentItem == nil)
        let (_, original) = player(false)
        actor("pup")
        precondition(!controller.isPlayingJoiClip && original.currentItem == nil)
        controller.playJoiClip()
        precondition(!controller.isPlayingJoiClip)
        actor("joi")
        controller.playJoiClipMuted()
        controller.stopJoiClip()
        precondition(!controller.isPlayingJoiClip)
        let (_, last) = player(true)
        controller.hideAndRelease()
        precondition(!controller.isPlayingJoiClip && last.currentItem == nil)
        controller.forgetJoiClip()
        precondition(!controller.hasJoiClip && FileManager.default.fileExists(atPath: movie.path))
    }
}
