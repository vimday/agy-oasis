import AppKit
import AVFoundation

/// A private transparent portrait has its own clock. No frame extraction,
/// display link, or polling is needed while AVFoundation loops the idle take.
final class PetPortraitPlayback {
    private let files: (idle: URL, talk: URL)
    private weak var canvas: PetCanvasView?
    private var loading: Task<Void, Never>?
    private var container: CALayer?
    private var looper: AVPlayerLooper?
    private var idle: AVPlayerLayer?
    private var talk: AVPlayerLayer?
    private var observations: [NSKeyValueObservation] = []
    private var endObserver: NSObjectProtocol?
    private var failureObserver: NSObjectProtocol?
    private var closeWork: DispatchWorkItem?
    private var rewinding = false
    private var visible = false
    private var frame = CGRect.zero
    private var volume: Float = 0
    private var hoverNx: CGFloat = 0
    private var hoverNy: CGFloat = 0
    private var hoverWeight: CGFloat = 0
    private var directHover = false
    private var pressActive = false
    private var cuddleActive = false
    private(set) var available = true
    private(set) var speaking = false
    var holdingReply: Bool { speaking || rewinding }
    var isDisplayed: Bool { available && (container?.opacity ?? 0) > 0.001 }

    init(_ files: (idle: URL, talk: URL), on canvas: PetCanvasView) {
        self.files = files
        self.canvas = canvas
    }

    static func load(_ url: URL) async throws -> AVURLAsset {
        let asset = try PetLocalClipChoice.asset(url)
        guard try await asset.load(.isPlayable), let track = try await asset.loadTracks(withMediaType: .video).first else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let duration = try await asset.load(.duration).seconds
        let (size, transform, traits, fps) = try await track.load(.naturalSize, .preferredTransform, .mediaCharacteristics, .nominalFrameRate)
        let dim = CGRect(origin: .zero, size: size).applying(transform).size
        let w = abs(dim.width), h = abs(dim.height), aspect = h > 0 ? w / h : 0
        guard duration >= 0.5, duration <= 16, traits.contains(.containsAlphaChannel),
              fps.isFinite, fps >= 1, fps <= 120,
              w >= 320, w <= 1280, h >= 320, h <= 720, aspect >= 0.8, aspect <= 2.0 else {
            throw CocoaError(.fileReadCorruptFile)
        }
        return asset
    }

    func update(rect: CGRect, state: DesktopPetState, visible: Bool) {
        guard available else { return }
        let next = rect.insetBy(dx: rect.width / 64, dy: rect.height / 64)
        if frame != next {
            frame = next
            resize()
        }
        let gain = Float(state.zenMode || state.mirrored ? 0 : state.clipVolume)
        if volume != gain {
            volume = gain
            setVolume()
        }
        guard self.visible != visible else { return }
        self.visible = visible
        if !visible {
            resetInteractiveTransform(animated: false)
            returnToIdle()
            idle?.player?.pause()
        } else if let idle {
            idle.player?.play()
        } else if loading == nil {
            let files = self.files
            loading = Task { @MainActor [weak self] in
                do {
                    let idle = try await Self.load(files.idle)
                    let talk = try await Self.load(files.talk)
                    guard !Task.isCancelled else { return }
                    self?.install(idle: idle, talk: talk)
                } catch {
                    if !Task.isCancelled { self?.failed() }
                }
            }
        }
    }

    private func install(idle idleAsset: AVURLAsset, talk talkAsset: AVURLAsset) {
        loading = nil
        guard let root = canvas?.layer else { close(); return }
        let group = CALayer()
        group.opacity = 0
        group.zPosition = 1.5
        container = group
        let loop = AVQueuePlayer()
        let single = AVPlayer(playerItem: AVPlayerItem(asset: talkAsset))
        let resting = AVPlayerLayer(player: loop)
        let reply = AVPlayerLayer(player: single)
        for layer in [resting, reply] {
            layer.isOpaque = false
            layer.backgroundColor = CGColor.clear
            layer.videoGravity = .resizeAspect
            layer.player?.allowsExternalPlayback = false
            layer.player?.isMuted = true
            layer.player?.volume = 0
            group.addSublayer(layer)
        }
        reply.opacity = 0
        idle = resting
        talk = reply
        resize()
        root.addSublayer(group)
        looper = AVPlayerLooper(player: loop, templateItem: AVPlayerItem(asset: idleAsset))
        setVolume()
        for layer in [resting, reply] {
            observations.append(layer.observe(\.isReadyForDisplay, options: [.initial, .new]) { [weak self] layer, _ in
                if layer.isReadyForDisplay { DispatchQueue.main.async { self?.showReadyLayer() } }
            })
            if let item = layer.player?.currentItem {
                observations.append(item.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
                    if item.status == .failed { DispatchQueue.main.async { self?.failed() } }
                })
            }
        }
        if let looper {
            observations.append(looper.observe(\.status, options: [.initial, .new]) { [weak self] loop, _ in
                if loop.status == .failed { DispatchQueue.main.async { self?.failed() } }
            })
        }
        endObserver = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime,
                                                            object: single.currentItem, queue: .main) { [weak self] _ in
            self?.returnToIdle()
        }
        failureObserver = NotificationCenter.default.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime,
                                                                object: single.currentItem, queue: .main) { [weak self] _ in
            self?.failed()
        }
        if visible { loop.play() }
    }

    private func setVolume() {
        talk?.player?.volume = volume
        talk?.player?.isMuted = volume == 0
    }

    private func resize() {
        guard let container else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        container.bounds = CGRect(origin: .zero, size: frame.size)
        container.position = CGPoint(x: frame.midX, y: frame.midY)
        idle?.frame = container.bounds
        talk?.frame = container.bounds
        CATransaction.commit()
    }

    func speak() -> Bool {
        guard available, visible else { return false }
        if speaking { return true }
        speaking = true
        showReadyLayer()
        return true
    }

    func shiftFrame(by delta: CGPoint) {
        guard delta != .zero, let container else { return }
        frame.origin.x += delta.x
        frame.origin.y += delta.y
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        container.position = CGPoint(x: frame.midX, y: frame.midY)
        CATransaction.commit()
    }

    // MARK: - Interactive Cinema 2.5D Parallax, Tactile Press/Cuddle & BR2049 Phase Glitch

    private func computeInteractiveTransform() -> CATransform3D {
        guard available, visible, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else {
            return CATransform3DIdentity
        }
        let w = max(0, min(1, hoverWeight))
        let active = w > 0.005 || directHover || cuddleActive || pressActive
        guard active else { return CATransform3DIdentity }
        let nx = max(-1, min(1, hoverNx))
        let ny = max(-1, min(1, hoverNy))
        var t = CATransform3DIdentity
        t.m34 = -1.0 / 640.0
        let yaw = nx * 0.112 * w
        let pitch = -ny * 0.070 * w + (cuddleActive ? 0.032 : 0)
        let tx = nx * 2.6 * w
        let ty = -ny * 1.6 * w + (cuddleActive ? 1.8 : 0)
        let scale: CGFloat = 1.0 + (directHover ? 0.024 : 0.010 * w) + (cuddleActive ? 0.030 : 0) - (pressActive ? 0.014 : 0)
        t = CATransform3DTranslate(t, tx, ty, 0)
        t = CATransform3DRotate(t, yaw, 0, 1, 0)
        t = CATransform3DRotate(t, pitch, 1, 0, 0)
        t = CATransform3DScale(t, scale, scale, 1)
        return t
    }

    private func applyInteractiveTransform(spring: Bool, duration: CFTimeInterval = 0.14) {
        guard let container else { return }
        let target = computeInteractiveTransform()
        let current = container.presentation()?.transform ?? container.transform
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        container.removeAnimation(forKey: "holoTransform")
        container.transform = target
        CATransaction.commit()
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        if spring {
            let anim = CASpringAnimation(keyPath: "transform")
            anim.fromValue = NSValue(caTransform3D: current)
            anim.toValue = NSValue(caTransform3D: target)
            anim.mass = 1.0
            anim.stiffness = 190
            anim.damping = 21
            anim.duration = min(0.42, anim.settlingDuration)
            container.add(anim, forKey: "holoTransform")
        } else if duration > 0.01 {
            let anim = CABasicAnimation(keyPath: "transform")
            anim.fromValue = NSValue(caTransform3D: current)
            anim.toValue = NSValue(caTransform3D: target)
            anim.duration = duration
            anim.timingFunction = CAMediaTimingFunction(name: .easeOut)
            container.add(anim, forKey: "holoTransform")
        }
    }

    func resetInteractiveTransform(animated: Bool) {
        let hadState = hoverWeight > 0.005 || directHover || cuddleActive || pressActive
        hoverNx = 0; hoverNy = 0; hoverWeight = 0; directHover = false; cuddleActive = false; pressActive = false
        guard let container else { return }
        guard hadState || !CATransform3DEqualToTransform(container.transform, CATransform3DIdentity) else { return }
        if animated && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            applyInteractiveTransform(spring: true)
        } else {
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            container.removeAnimation(forKey: "holoTransform")
            container.removeAnimation(forKey: "holoSubPulse")
            container.removeAnimation(forKey: "holoFlicker")
            container.transform = CATransform3DIdentity
            container.sublayerTransform = CATransform3DIdentity
            CATransaction.commit()
        }
    }

    func setHover(nx: Double, ny: Double, weight: Double, directHover: Bool) {
        guard available, visible else { return }
        let clampedW = CGFloat(weight.isFinite ? max(0, min(1, weight)) : 0)
        let clampedX = CGFloat(nx.isFinite ? max(-1, min(1, nx)) : 0)
        let clampedY = CGFloat(ny.isFinite ? max(-1, min(1, ny)) : 0)
        if clampedW <= 0.005 && !directHover && !cuddleActive && !pressActive {
            resetInteractiveTransform(animated: true)
            return
        }
        let changed = abs(clampedX - hoverNx) > 0.008 || abs(clampedY - hoverNy) > 0.008
            || abs(clampedW - hoverWeight) > 0.008 || directHover != self.directHover
        guard changed else { return }
        let hoveredChanged = directHover != self.directHover
        hoverNx = clampedX; hoverNy = clampedY; hoverWeight = clampedW; self.directHover = directHover
        applyInteractiveTransform(spring: hoveredChanged, duration: 0.08)
    }

    func setPress(_ active: Bool) {
        guard pressActive != active else { return }
        pressActive = active
        applyInteractiveTransform(spring: !active, duration: 0.06)
    }

    func setCuddle(_ active: Bool) {
        guard cuddleActive != active else { return }
        cuddleActive = active
        applyInteractiveTransform(spring: true)
    }

    func pulseTap(u: Double, v: Double, fingertip: Bool) {
        guard available, visible, let container, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        let dx: CGFloat = CGFloat(max(-1, min(1, (u - 0.5) * 2.0))) * (fingertip ? 3.2 : 1.8)
        let dy: CGFloat = CGFloat(max(-1, min(1, (0.5 - v) * 2.0))) * (fingertip ? 2.4 : 1.4)
        let peakScale: CGFloat = fingertip ? 1.044 : 1.028
        var peak = CATransform3DIdentity
        peak.m34 = -1.0 / 640.0
        peak = CATransform3DTranslate(peak, dx, dy, 0)
        peak = CATransform3DScale(peak, peakScale, peakScale, 1)
        let settle = CATransform3DMakeScale(0.993, 0.993, 1)
        let anim = CAKeyframeAnimation(keyPath: "sublayerTransform")
        anim.values = [
            NSValue(caTransform3D: CATransform3DIdentity),
            NSValue(caTransform3D: peak),
            NSValue(caTransform3D: settle),
            NSValue(caTransform3D: CATransform3DIdentity),
        ]
        anim.keyTimes = [0, 0.34, 0.72, 1.0]
        anim.duration = fingertip ? 0.30 : 0.24
        anim.timingFunction = CAMediaTimingFunction(name: .easeOut)
        container.removeAnimation(forKey: "holoSubPulse")
        container.add(anim, forKey: "holoSubPulse")
    }

    func triggerPhaseGlitch(up: Bool, strength: CGFloat = 1.0) {
        guard available, visible, let container, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        let s = max(0.5, min(1.5, strength))
        let dir: CGFloat = up ? 1.0 : -1.0
        let t1 = CATransform3DMakeTranslation(dir * 5.2 * s, 0.8 * s, 0)
        let t2 = CATransform3DMakeTranslation(-dir * 3.6 * s, -0.6 * s, 0)
        let t3 = CATransform3DMakeTranslation(dir * 1.8 * s, 0.3 * s, 0)
        let shift = CAKeyframeAnimation(keyPath: "sublayerTransform")
        shift.values = [
            NSValue(caTransform3D: CATransform3DIdentity),
            NSValue(caTransform3D: t1),
            NSValue(caTransform3D: t2),
            NSValue(caTransform3D: t3),
            NSValue(caTransform3D: CATransform3DIdentity),
        ]
        shift.keyTimes = [0, 0.22, 0.48, 0.76, 1.0]
        shift.duration = 0.17
        container.removeAnimation(forKey: "holoSubPulse")
        container.add(shift, forKey: "holoSubPulse")

        let flicker = CAKeyframeAnimation(keyPath: "opacity")
        flicker.values = [Float(1.0), Float(0.72), Float(0.96), Float(0.79), Float(1.0)]
        flicker.keyTimes = [0, 0.20, 0.46, 0.74, 1.0]
        flicker.duration = 0.17
        container.removeAnimation(forKey: "holoFlicker")
        container.add(flicker, forKey: "holoFlicker")
    }

    func triggerFlourish() {
        guard available, visible, let container, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        func tilt(_ yaw: CGFloat, _ y: CGFloat, _ sc: CGFloat) -> NSValue {
            var t = CATransform3DIdentity
            t.m34 = -1.0 / 620.0
            t = CATransform3DTranslate(t, 0, y, 0)
            t = CATransform3DRotate(t, yaw, 0, 1, 0)
            t = CATransform3DScale(t, sc, sc, 1)
            return NSValue(caTransform3D: t)
        }
        let wave = CAKeyframeAnimation(keyPath: "sublayerTransform")
        wave.values = [
            NSValue(caTransform3D: CATransform3DIdentity),
            tilt(0.095, 3.8, 1.036),
            tilt(-0.080, 2.2, 1.024),
            tilt(0.032, 0.8, 1.008),
            NSValue(caTransform3D: CATransform3DIdentity),
        ]
        wave.keyTimes = [0, 0.28, 0.58, 0.82, 1.0]
        wave.duration = 0.46
        wave.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        container.removeAnimation(forKey: "holoSubPulse")
        container.add(wave, forKey: "holoSubPulse")
    }

    private func showReadyLayer() {
        guard available, visible, let container, let idle, let talk, idle.isReadyForDisplay else { return }
        if container.opacity == 0 { canvas?.setProjection(container, visible: true, animated: true) }
        // Don't start the soundtrack during an initial asynchronous decode.
        let readyToSpeak = speaking && !rewinding
        if readyToSpeak && talk.player?.timeControlStatus == .paused { talk.player?.play() }
        let talking = readyToSpeak && talk.isReadyForDisplay
        guard talking != (talk.opacity == 1) else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        PetCanvasView.fadeProjection(idle, visible: !talking, animated: true)
        PetCanvasView.fadeProjection(talk, visible: talking, animated: true)
        CATransaction.commit()
        if talking {
            // Park the idle take on its matching contact while hidden.
            DispatchQueue.main.asyncAfter(deadline: .now() + PetCanvasView.projectionFade) { [weak self] in
                guard let self, self.available, self.speaking, !self.rewinding else { return }
                self.idle?.player?.pause()
                self.idle?.player?.seek(to: .zero, toleranceBefore: .zero, toleranceAfter: .zero)
            }
        }
    }

    func returnToIdle() {
        guard speaking else { return }
        speaking = false
        guard !rewinding, let player = talk?.player else { return }
        rewinding = true
        player.pause()
        if available && visible { idle?.player?.play() }
        showReadyLayer()
        // Keep the last speaking frame through the fade, then prime replay.
        DispatchQueue.main.asyncAfter(deadline: .now() + PetCanvasView.projectionFade) { [weak self] in
            guard let self, self.available else { return }
            self.talk?.player?.seek(to: .zero, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
                DispatchQueue.main.async {
                    guard let self, self.available else { return }
                    self.rewinding = false
                    self.showReadyLayer()
                    // The display clock may be completely stopped. A deferred
                    // outfit change resumes only after the last word and fade.
                    if let owner = self.canvas?.controller, owner.presentation.autoPortrait.showing {
                        owner.renderCurrentFrame()
                        owner.reconcileTimers()
                    }
                }
            }
        }
    }

    private func failed() {
        guard available else { return }
        close()
        // A file may have been replaced since the initial metadata check.
        if let owner = canvas?.controller, owner.presentation.autoPortrait.showing {
            owner.renderCurrentFrame()
            owner.reconcileTimers()
        }
    }

    func close(animated: Bool = false) {
        closeWork?.cancel()
        closeWork = nil
        resetInteractiveTransform(animated: false)
        available = false
        visible = false
        speaking = false
        loading?.cancel()
        loading = nil
        observations.removeAll()
        if let endObserver { NotificationCenter.default.removeObserver(endObserver) }
        endObserver = nil
        if let failureObserver { NotificationCenter.default.removeObserver(failureObserver) }
        failureObserver = nil
        looper?.disableLooping()
        looper = nil
        let idleLayer = idle, talkLayer = talk, group = container
        idleLayer?.player?.pause()
        talkLayer?.player?.pause()
        rewinding = false
        let teardown = {
            (idleLayer?.player as? AVQueuePlayer)?.removeAllItems()
            talkLayer?.player?.replaceCurrentItem(with: nil)
            idleLayer?.player = nil
            talkLayer?.player = nil
            group?.removeFromSuperlayer()
        }
        if let group {
            canvas?.setProjection(group, visible: false, animated: animated)
            if animated {
                // Retain the paused frame until it has dissolved into the
                // ordinary portrait, but allow immediate teardown if interrupted.
                let work = DispatchWorkItem { [weak self] in
                    self?.closeWork = nil
                    teardown()
                    self?.idle = nil
                    self?.talk = nil
                    self?.container = nil
                }
                closeWork = work
                DispatchQueue.main.asyncAfter(deadline: .now() + PetCanvasView.projectionFade, execute: work)
                return
            }
            teardown()
        }
        idle = nil
        talk = nil
        container = nil
    }
}
