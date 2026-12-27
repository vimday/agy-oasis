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
        precondition(condition(), "Timed out waiting for player at line \(line)")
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

    static func transparent(_ controller: OasisDesktopPetPanel, invalid: Bool, click: (CGPoint) -> Void) {
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        var state = controller.state
        state.character = "joi"
        state.style = "hologram"
        state.clipVolume = 0
        controller.applyOnMain(state)
        // The in-process probe window stays fully transparent. Drive the same
        // occlusion transition as the window observer without exposing UI.
        controller.localClip.occluded = false
        controller.renderCurrentFrame()
        let canvas = controller.canvas!
        func layers() -> [AVPlayerLayer] {
            canvas.layer?.sublayers?.flatMap { $0.sublayers?.compactMap { $0 as? AVPlayerLayer } ?? [] } ?? []
        }
        if invalid {
            waitFor { !controller.localClip.hasMovingPortrait }
            precondition(!controller.playJoiProjection() && layers().isEmpty)
            return
        }
        waitFor { layers().first?.isReadyForDisplay == true && layers().first?.player?.rate == 1 }
        let pair = layers()
        let idle = pair[0], talk = pair[1]
        let rect = PetLayoutMetrics.forSize(state.size, character: "joi").characterRect
        precondition(idle.superlayer?.frame == rect.insetBy(dx: rect.width / 64, dy: rect.height / 64))
        precondition(idle.frame == talk.frame && idle.mask == nil && talk.mask == nil && idle.superlayer?.mask == nil)
        precondition(idle.player!.isMuted && idle.player!.volume == 0 && idle.player is AVQueuePlayer)
        precondition(idle.opacity == 1 && talk.opacity == 0 && !controller.isPlayingJoiClip)
        precondition(!controller.canWalkCurrentLook)
        controller.localClip.occluded = true
        controller.renderCurrentFrame()
        precondition(idle.player?.rate == 0)
        controller.localClip.occluded = false
        controller.renderCurrentFrame()
        let initial = idle.player?.currentItem
        waitFor { idle.player?.currentItem !== initial && idle.player?.rate == 1 }
        let point = [0.50, 0.38, 0.30, 0.22, 0.55, 0.62].map {
            CGPoint(x: rect.minX + rect.width * $0, y: rect.midY)
        }.first { p in if case .character = canvas.hitTarget(at: p) { return true }; return false }!
        click(point)
        waitFor { talk.isReadyForDisplay && talk.opacity == 1 && talk.player?.rate == 1 }
        precondition(talk.player!.isMuted && talk.player!.volume == 0 && !talk.player!.allowsExternalPlayback)
        waitFor { talk.player!.currentTime().seconds > 0.22 }
        let before = talk.player!.currentTime().seconds
        click(point)
        precondition(controller.isPlayingJoiClip && talk.player!.currentTime().seconds >= before - 0.03)
        // Verify 2.5D cursor parallax, Emanator phase glitch, and cuddle warmth reset cleanly without breaking frame or mask invariants.
        controller.localClip.updatePortraitParallax(nx: 0.65, ny: -0.35, weight: 0.9, directHover: true)
        controller.localClip.triggerPortraitGlitch(up: true)
        controller.localClip.setPortraitCuddle(true)
        controller.localClip.setPortraitCuddle(false)
        controller.localClip.updatePortraitParallax(nx: 0, ny: 0, weight: 0, directHover: false)
        precondition(idle.mask == nil && talk.mask == nil && idle.superlayer?.mask == nil)
        precondition(CATransform3DEqualToTransform(idle.superlayer!.transform, CATransform3DIdentity))
        precondition(idle.superlayer?.frame == rect.insetBy(dx: rect.width / 64, dy: rect.height / 64))
        waitFor { !controller.isPlayingJoiClip && idle.opacity == 1 && idle.player?.rate == 1 }
        // Tap in the middle of the return fade. Replay must not become
        // stuck at the end of the old player item or drop the first word.
        click(point)
        waitFor { talk.opacity == 1 && talk.player?.rate == 1 && talk.player!.currentTime().seconds < 0.45 }
        controller.handleDragStarted(pointer: .zero)
        precondition(!controller.isPlayingJoiClip && !controller.physicsState.isWalking && !controller.physicsState.isLifted)
        precondition(idle.opacity == 1 && controller.bodyPoseForTouch == "hologram")
        controller.handleDragCancelled()
        controller.isAutoSleeping = true
        controller.presentation.clock = PetSceneClock()
        controller.renderCurrentFrame()
        precondition(layers().isEmpty && talk.player == nil && idle.player == nil)
        controller.isAutoSleeping = false
        controller.presentation.clock = PetSceneClock()
        controller.renderCurrentFrame()
        waitFor { layers().first?.player?.rate == 1 }
        let resumed = layers()[0]
        // Trigger talk -> switch character immediately mid-returnToIdle to verify no stale callback hides Metal/fallback layers!
        click(point)
        waitFor { layers().last?.opacity == 1 && layers().last?.player?.rate == 1 }
        controller.stopJoiClip() // begins returnToIdle() async seek/fade
        state.character = "pup"
        state.style = "auto"
        controller.applyOnMain(state)
        precondition(!controller.isPlayingJoiClip && !controller.localClip.hasMovingPortrait && resumed.player?.rate == 0)
        waitFor { layers().isEmpty && resumed.player == nil }
        RunLoop.main.run(until: Date().addingTimeInterval(0.38))
        let baseLayers = (canvas.layer?.sublayers ?? []).filter { $0.zPosition == 1 }
        precondition(!baseLayers.isEmpty && baseLayers.allSatisfy { $0.opacity == 1 }, "Dissolve race left base companion layers invisible")
        state.character = "joi"
        state.style = "coat"
        controller.applyOnMain(state)
        precondition(layers().isEmpty)
        // The automatic visit uses the actual local pair, without writing a
        // preference. Simulate the parked window's deadline deterministically.
        state.style = "auto"
        state.mood = "waiting"
        controller.applyOnMain(state)
        waitFor { controller.presentation.autoPortrait.deadline != nil }
        precondition(controller.bodyPoseForTouch != "hologram" && layers().isEmpty)
        func eligible(_ mood: String, elapsed: Double) {
            controller.presentation.autoPortrait = PetAutoPortraitClock()
            controller.presentation.autoPortrait.update(mood, at: CFAbsoluteTimeGetCurrent() - elapsed,
                enabled: true, ready: false, occupied: false, speaking: false)
            state.mood = mood
            controller.applyOnMain(state)
        }
        eligible("waiting", elapsed: 2.6)
        waitFor { layers().first?.isReadyForDisplay == true && layers().first?.player?.rate == 1 }
        precondition(controller.state.style == "auto" && controller.bodyPoseForTouch == "hologram")
        precondition(layers()[0].player!.isMuted && layers()[1].player?.rate == 0 && !controller.isPlayingJoiClip)
        RunLoop.main.run(until: Date().addingTimeInterval(0.45))
        controller.renderCurrentFrame()
        click(point)
        waitFor { layers().last?.opacity == 1 && layers().last?.player?.rate == 1 }
        controller.presentation.autoPortrait.update("working", at: CFAbsoluteTimeGetCurrent() - 1,
            enabled: true, ready: true, occupied: false, speaking: true)
        state.mood = "working"
        controller.applyOnMain(state)
        precondition(controller.isPlayingJoiClip && controller.bodyPoseForTouch == "hologram")
        waitFor { layers().isEmpty && controller.canWalkCurrentLook && controller.bodyPoseForTouch != "hologram" }
        eligible("idle", elapsed: 46)
        waitFor { layers().first?.player?.rate == 1 }
        precondition(!controller.isPlayingJoiClip && controller.presentation.autoPortrait.showing)
        state.zenMode = true
        controller.applyOnMain(state)
        waitFor { layers().isEmpty }
        precondition(!controller.presentation.autoPortrait.showing && controller.canWalkCurrentLook)
    }

    static func playback(_ controller: OasisDesktopPetPanel) {
        let root = URL(fileURLWithPath: ProcessInfo.processInfo.environment["AGY_OASIS_HOME"]!)
        let movie = root.appendingPathComponent("silent test.mp4")
        let asset = try! PetLocalClipChoice.asset(movie)
        precondition(asset.referenceRestrictions == .forbidAll)
        func actor(_ name: String) {
            var state = controller.state
            state.character = name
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
            precondition(controller.isPlayingJoiClip && active?.isMuted == muted && active?.allowsExternalPlayback == false)
            return (window!, active!)
        }

        actor("joi")
        controller.localClip.prepare(.remember(movie), owner: controller)
        waitFor { controller.hasJoiClip }
        precondition(!controller.isPlayingJoiClip && !NSApp.windows.contains { $0.contentView is AVPlayerView })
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
