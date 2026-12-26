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
        container.frame = frame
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
        container.frame = frame
        CATransaction.commit()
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
