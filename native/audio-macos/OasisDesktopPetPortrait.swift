import AppKit
import AVFoundation
import CoreVideo
import QuartzCore

/// Zero-copy Metal frame feeder for Blade Runner 2049 transparent Hologram Joi clips.
/// Replaces dual `AVPlayerLayer` stacking with `AVPlayerItemVideoOutput` -> `CVMetalTextureCache`:
///   * Zero Z-fighting or layer clipping (`metalLayer` at zPosition = 1 renders all volumetric optics)
///   * Dynamically re-attaches video output across every `AVPlayerLooper` replica item
///   * Retains last valid CVPixelBuffer across loop seams & seeks (zero blank flash)
///   * Frame-gated audio start + 35ms click-free volume ramp + playback-stall watchdog
final class PetPortraitPlayback {
    private let files: (idle: URL, talk: URL)
    private weak var canvas: PetCanvasView?
    private var loading: Task<Void, Never>?
    private var looper: AVPlayerLooper?
    private(set) var idlePlayer: AVQueuePlayer?
    private(set) var talkPlayer: AVPlayer?
    private var idleOutput: AVPlayerItemVideoOutput?
    private var talkOutput: AVPlayerItemVideoOutput?
    private var idleItemStatusObs: NSKeyValueObservation?
    private var observations: [NSKeyValueObservation] = []
    private var notifObservers: [NSObjectProtocol] = []
    private var audioRampTimer: DispatchSourceTimer?

    private var lastIdleBuffer: CVPixelBuffer?
    private var lastTalkBuffer: CVPixelBuffer?
    private(set) var idleFrameCount: Int = 0
    private(set) var talkFrameCount: Int = 0
    private var idleIsPremul = true
    private var talkIsPremul = true
    private var replyGeneration: UInt = 0
    private var pendingSpeak = false
    private var rewinding = false
    private var sleepFading = false
    private var playbackSuspended = false
    private var visible = false
    private var volume: Float = 0
    private var appliedAudioVolume: Float = 0
    private var lastRenderAt: CFTimeInterval = 0
    private var animTime: Float = 0
    private var idleParked = false

    // Analytical closed-form springs & volumetric VFX channels
    private var revealAlpha: Float = 0
    private var revealTarget: Float = 1
    private var crossfadeT: Float = 0
    private var focusSweep: Float = 0
    private var hoverNxSpring = Spring1D.perceptual(duration: 0.24, bounce: 0.0, initial: 0)
    private var hoverNySpring = Spring1D.perceptual(duration: 0.24, bounce: 0.0, initial: 0)
    private var hoverWSpring = Spring1D.perceptual(duration: 0.28, bounce: 0.0, initial: 0)
    private var scaleSpring = Spring1D.perceptual(duration: 0.26, bounce: 0.14, initial: 1.0)
    private var cuddleSpring = Spring1D.perceptual(duration: 0.34, bounce: 0.0, initial: 0)
    private var pressSpring = Spring1D.perceptual(duration: 0.14, bounce: 0.0, initial: 0)
    private var directHover = false
    private var pressActive = false
    private var cuddleActive = false
    private var glitchStrength: Float = 0
    private var glitchDir: Float = 1
    private var tapU: Float = 0.5
    private var tapV: Float = 0.5
    private var tapProgress: Float = 0
    private var tapStrength: Float = 0
    private var flourishProgress: Float = 0

    private(set) var available = true
    private var speaking = false
    var replyRequested: Bool { pendingSpeak || speaking }
    var holdingReply: Bool { replyRequested || rewinding || crossfadeT > 0.02 }
    var isReady: Bool { available && lastIdleBuffer != nil }
    var isDisplayed: Bool { available && lastIdleBuffer != nil && revealAlpha > 0.01 }
    var isSleepFading: Bool { sleepFading }
    var isSleepFadeDone: Bool { sleepFading && revealAlpha <= 0.01 }

    var isInteractiveResting: Bool {
        hoverWSpring.target <= 0.005 && !directHover && !cuddleActive && !pressActive
            && abs(hoverNxSpring.value) < 0.005 && abs(hoverNySpring.value) < 0.005
    }

    /// High-rate (60-120Hz) only during active cursor tilt, crossfade, reveal, ripple, glitch, or flourish;
    /// calm 30Hz (exact match to 30fps HEVC video) while quietly idling or speaking.
    var needsHighRate: Bool {
        guard available && visible && lastIdleBuffer != nil else { return false }
        if revealAlpha < 0.99 && revealTarget > 0.5 { return true }
        if sleepFading && revealAlpha > 0.01 { return true }
        if crossfadeT > 0.005 && crossfadeT < 0.995 { return true }
        if focusSweep > 0.005 || glitchStrength > 0.01 || tapProgress > 0.005 || flourishProgress > 0.005 { return true }
        if directHover || pressActive || cuddleActive { return true }
        return !hoverNxSpring.isSettled || !hoverNySpring.isSettled || !hoverWSpring.isSettled
            || !scaleSpring.isSettled || !cuddleSpring.isSettled || !pressSpring.isSettled
    }

    init(_ files: (idle: URL, talk: URL), on canvas: PetCanvasView, initialReveal: Float = 0) {
        self.files = files
        self.canvas = canvas
        self.revealAlpha = max(0, min(1, initialReveal))
    }

    deinit { close() }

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

    private static func makeVideoOutput() -> AVPlayerItemVideoOutput {
        AVPlayerItemVideoOutput(pixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
            kCVPixelBufferMetalCompatibilityKey as String: true,
        ])
    }

    func update(rect: CGRect, state: DesktopPetState, visible: Bool) {
        _ = rect
        guard available else { return }
        let gain = Float(state.zenMode || state.mirrored ? 0 : state.clipVolume)
        if abs(volume - gain) > 0.001 {
            volume = gain
            if speaking {
                rampTalkAudio(to: gain, durationMs: 35)
            } else if gain == 0 {
                muteAndRewind()
            }
        }

        if visible && sleepFading {
            sleepFading = false
            revealTarget = 1.0
        }

        if self.visible != visible {
            self.visible = visible
            if !visible {
                resetInteractiveTransform(animated: false)
                returnToIdle(immediate: true)
                idlePlayer?.pause()
            } else if let idlePlayer {
                if !speaking && !sleepFading && !playbackSuspended { idlePlayer.play() }
                canvas?.controller?.reconcileTimers()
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
        } else if visible, !speaking, !sleepFading, !playbackSuspended, let idlePlayer, idlePlayer.timeControlStatus == .paused {
            // Recover automatically if macOS Space-switch or AVFoundation silently paused playback.
            idleParked = false
            idlePlayer.play()
            canvas?.controller?.reconcileTimers()
        }
    }

    func beginSleepFade() {
        guard available, !sleepFading else { return }
        sleepFading = true
        revealTarget = 0.0
        resetInteractiveTransform(animated: false)
        returnToIdle(immediate: false)
        canvas?.controller?.reconcileTimers()
    }

    func setPlaybackSuspended(_ suspended: Bool) {
        playbackSuspended = suspended
        guard available, let idlePlayer else { return }
        if suspended {
            if speaking || pendingSpeak || audioRampTimer != nil { returnToIdle(immediate: true) }
            if idlePlayer.timeControlStatus != .paused { idlePlayer.pause() }
        } else if visible && !speaking && !sleepFading && idlePlayer.timeControlStatus == .paused {
            idleParked = false
            idlePlayer.play()
        }
    }

    private func attachIdleOutput(to item: AVPlayerItem?) {
        idleItemStatusObs = nil
        guard let item else { idleOutput = nil; return }
        if let existing = item.outputs.compactMap({ $0 as? AVPlayerItemVideoOutput }).first {
            idleOutput = existing
        } else {
            let out = Self.makeVideoOutput()
            item.add(out)
            idleOutput = out
        }
        idleItemStatusObs = item.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
            if item.status == .failed { DispatchQueue.main.async { self?.failed() } }
        }
    }

    private func install(idle idleAsset: AVURLAsset, talk talkAsset: AVURLAsset) {
        loading = nil
        guard available, canvas != nil else { close(); return }

        let loop = AVQueuePlayer()
        loop.allowsExternalPlayback = false
        loop.automaticallyWaitsToMinimizeStalling = false
        loop.isMuted = true
        loop.volume = 0

        let talkItem = AVPlayerItem(asset: talkAsset)
        let tOut = Self.makeVideoOutput()
        talkItem.add(tOut)
        let single = AVPlayer(playerItem: talkItem)
        single.allowsExternalPlayback = false
        single.automaticallyWaitsToMinimizeStalling = false
        single.isMuted = true
        single.volume = 0

        idlePlayer = loop
        talkPlayer = single
        talkOutput = tOut
        looper = AVPlayerLooper(player: loop, templateItem: AVPlayerItem(asset: idleAsset))

        observations.append(loop.observe(\.currentItem, options: [.initial, .new]) { [weak self] player, _ in
            let item = player.currentItem
            if Thread.isMainThread {
                guard let self, self.available, self.idlePlayer === player else { return }
                self.attachIdleOutput(to: item)
            } else {
                DispatchQueue.main.async { [weak self] in
                    guard let self, self.available, self.idlePlayer === player else { return }
                    self.attachIdleOutput(to: item)
                }
            }
        })
        observations.append(talkItem.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
            if item.status == .failed { DispatchQueue.main.async { self?.failed() } }
        })
        if let looper {
            observations.append(looper.observe(\.status, options: [.initial, .new]) { [weak self] lp, _ in
                if lp.status == .failed { DispatchQueue.main.async { self?.failed() } }
            })
        }

        let nc = NotificationCenter.default
        notifObservers.append(nc.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: talkItem, queue: .main) { [weak self] _ in
            self?.returnToIdle(immediate: false)
        })
        notifObservers.append(nc.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: talkItem, queue: .main) { [weak self] _ in
            self?.failed()
        })
        notifObservers.append(nc.addObserver(forName: .AVPlayerItemPlaybackStalled, object: nil, queue: .main) { [weak self] note in
            guard let self, self.available, self.visible, !self.sleepFading, !self.playbackSuspended else { return }
            guard let stalledItem = note.object as? AVPlayerItem else { return }
            if stalledItem === self.idlePlayer?.currentItem, !self.speaking {
                self.idlePlayer?.play()
            } else if stalledItem === self.talkPlayer?.currentItem, self.speaking, !self.rewinding {
                self.talkPlayer?.play()
            }
        })

        if visible && !sleepFading && !playbackSuspended { loop.play() }
        canvas?.controller?.renderCurrentFrame()
        canvas?.controller?.reconcileTimers()
    }

    private func cancelAudioRamp() {
        audioRampTimer?.cancel()
        audioRampTimer = nil
    }

    private func muteAndRewind() {
        let wasActive = speaking || audioRampTimer != nil
        cancelAudioRamp()
        appliedAudioVolume = 0
        talkPlayer?.volume = 0
        talkPlayer?.isMuted = true
        if wasActive { rewindTalkItem(delay: 0) }
    }

    private func rampTalkAudio(to target: Float, durationMs: Int, onDone: (() -> Void)? = nil) {
        cancelAudioRamp()
        guard let talkPlayer else { onDone?(); return }
        let clamped = max(0, min(1, target))
        if durationMs <= 4 || abs(clamped - appliedAudioVolume) < 0.005 {
            appliedAudioVolume = clamped
            talkPlayer.volume = clamped
            talkPlayer.isMuted = clamped <= 0.001
            onDone?()
            return
        }
        if clamped > 0.001 { talkPlayer.isMuted = false }
        let start = appliedAudioVolume
        let steps = max(3, min(10, durationMs / 6))
        let stepNs = max(4_000_000, (durationMs * 1_000_000) / steps)
        var tick = 0
        let t = DispatchSource.makeTimerSource(queue: .main)
        t.schedule(deadline: .now(), repeating: .nanoseconds(stepNs))
        t.setEventHandler { [weak self, weak talkPlayer] in
            guard let self, let talkPlayer else { t.cancel(); onDone?(); return }
            tick += 1
            let frac = min(1.0, Float(tick) / Float(steps))
            let val = start + (clamped - start) * frac
            self.appliedAudioVolume = val
            talkPlayer.volume = val
            if tick >= steps {
                talkPlayer.isMuted = clamped <= 0.001
                self.cancelAudioRamp()
                onDone?()
            }
        }
        audioRampTimer = t
        t.resume()
    }

    private func startTalkPlayback(_ generation: UInt) {
        guard generation == replyGeneration, pendingSpeak, !rewinding,
              available, visible, !sleepFading, !playbackSuspended, let talkPlayer else { return }
        pendingSpeak = false
        speaking = true
        focusSweep = 0.001
        talkPlayer.play()
        if volume > 0.001 { rampTalkAudio(to: volume, durationMs: 15) }
        canvas?.controller?.reconcileTimers()
    }

    func speak() -> Bool {
        guard available, visible, !sleepFading else { return false }
        if replyRequested { return true }
        // Freeze the media clock at zero until Metal has drawn the first
        // composite. A replay during the audio fade must pause before seeking.
        pendingSpeak = true
        replyGeneration &+= 1
        if audioRampTimer != nil { muteAndRewind() }
        let generation = replyGeneration
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            guard let self, self.replyGeneration == generation, self.pendingSpeak else { return }
            // A missing drawable or failed decoder must never release stale audio.
            self.pendingSpeak = false
            self.canvas?.controller?.reconcileTimers()
        }
        canvas?.controller?.reconcileTimers()
        return true
    }

    func returnToIdle(immediate: Bool = false) {
        pendingSpeak = false
        guard speaking || (immediate && audioRampTimer != nil) else { return }
        if immediate { muteAndRewind() }
        speaking = false
        if available && visible && !sleepFading && !playbackSuspended {
            idleParked = false
            idlePlayer?.play()
        }
        if immediate {
            crossfadeT = 0
            return
        }
        focusSweep = 0.001
        rampTalkAudio(to: 0, durationMs: 35) { [weak self] in
            guard let self, self.available, !self.speaking else { return }
            self.rewindTalkItem()
        }
        canvas?.controller?.reconcileTimers()
    }

    private func rewindTalkItem(delay: Double? = nil) {
        guard !rewinding, let player = talkPlayer else { return }
        player.pause()
        rewinding = true
        let delay = delay ?? (visible ? 0.24 : 0.01)
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self, weak player] in
            guard let self, let player, self.available, self.talkPlayer === player else { return }
            player.seek(to: .zero, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self, weak player] finished in
                DispatchQueue.main.async {
                    guard let self, let player, self.available, self.talkPlayer === player else { return }
                    self.rewinding = false
                    self.lastTalkBuffer = nil
                    guard finished else {
                        if player.currentItem?.status == .failed { self.failed() }
                        return
                    }
                    if let owner = self.canvas?.controller, owner.presentation.autoPortrait.showing {
                        owner.renderCurrentFrame()
                        owner.reconcileTimers()
                    }
                }
            }
        }
    }

    private func pollVideoBuffers(hostTime: CFTimeInterval) {
        if let player = idlePlayer {
            // Ensure current replica item always carries our video output synchronously across loop seams.
            if let cur = player.currentItem, idleOutput == nil || !cur.outputs.contains(where: { $0 === idleOutput }) {
                attachIdleOutput(to: cur)
            }
            if let out = idleOutput {
                let t = out.itemTime(forHostTime: hostTime)
                var copied: CVPixelBuffer? = nil
                if t.isValid && !t.isIndefinite && out.hasNewPixelBuffer(forItemTime: t) {
                    copied = out.copyPixelBuffer(forItemTime: t, itemTimeForDisplay: nil)
                }
                if copied == nil && (lastIdleBuffer == nil || player.rate > 0) {
                    let ct = player.currentTime()
                    if ct.isValid && !ct.isIndefinite && out.hasNewPixelBuffer(forItemTime: ct) {
                        copied = out.copyPixelBuffer(forItemTime: ct, itemTimeForDisplay: nil)
                    }
                }
                if let pb = copied {
                    lastIdleBuffer = pb
                    idleIsPremul = PetHologramMetalPass.isPremultipliedAlpha(pb)
                    idleFrameCount &+= 1
                }
            }
        }
        if replyRequested, !rewinding, let out = talkOutput, let player = talkPlayer {
            let t = pendingSpeak ? CMTime.zero : out.itemTime(forHostTime: hostTime)
            var copied: CVPixelBuffer? = nil
            if t.isValid && !t.isIndefinite && out.hasNewPixelBuffer(forItemTime: t) {
                copied = out.copyPixelBuffer(forItemTime: t, itemTimeForDisplay: nil)
            }
            if copied == nil && speaking {
                let ct = player.currentTime()
                if ct.isValid && !ct.isIndefinite && out.hasNewPixelBuffer(forItemTime: ct) {
                    copied = out.copyPixelBuffer(forItemTime: ct, itemTimeForDisplay: nil)
                }
            }
            if let pb = copied {
                lastTalkBuffer = pb
                talkIsPremul = PetHologramMetalPass.isPremultipliedAlpha(pb)
                talkFrameCount &+= 1
            }
        }
    }

    func sampleFrame(at _: CFAbsoluteTime, isDark: Bool, mood: String, speechAmp: Float) -> PetHologramFrame? {
        guard available else { return nil }
        let hostNow = CACurrentMediaTime()
        let dt: Float = lastRenderAt > 0 ? Float(max(0.001, min(0.05, hostNow - lastRenderAt))) : 0.016
        lastRenderAt = hostNow
        animTime += dt

        pollVideoBuffers(hostTime: hostNow)
        guard let idleBuf = lastIdleBuffer else { return nil }

        let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        // Smooth appear / sleep dissolve
        let revealRate: Float = sleepFading ? (1.0 / 0.38) : (1.0 / 0.28)
        if reduced {
            revealAlpha = revealTarget
        } else if revealAlpha < revealTarget {
            revealAlpha = min(revealTarget, revealAlpha + dt * revealRate)
        } else if revealAlpha > revealTarget {
            revealAlpha = max(revealTarget, revealAlpha - dt * revealRate)
        }

        // Crisp premultiplied GPU crossfade: fast 110ms entry locks first lip syllable to audio,
        // gentle 180ms return back into calm idle loop.
        let talkReady = replyRequested && !rewinding && lastTalkBuffer != nil
        let targetCross: Float = talkReady ? 1.0 : 0.0
        let crossRate: Float = talkReady ? (1.0 / 0.11) : (1.0 / 0.18)
        if crossfadeT < targetCross {
            crossfadeT = min(targetCross, crossfadeT + dt * crossRate)
        } else if crossfadeT > targetCross {
            crossfadeT = max(targetCross, crossfadeT - dt * crossRate)
        }
        // A cancelled first draw can be requested again without a seek. The
        // paused output does not signal the same timestamp as a new frame.
        if crossfadeT >= 0.995 && speaking && !idleParked {
            idleParked = true
            idlePlayer?.pause()
            // Avoid synchronous seek hitch during active talk playback; reset gently once talk ends.
        } else if crossfadeT < 0.995 && idleParked && visible && !sleepFading && !playbackSuspended {
            idleParked = false
            idlePlayer?.seek(to: .zero, toleranceBefore: .zero, toleranceAfter: .zero)
            idlePlayer?.play()
        }

        // Optical refocus sweep (180ms), glitch decay, tap ripple & flourish
        if focusSweep > 0 {
            focusSweep += dt / 0.22
            if focusSweep >= 1.0 { focusSweep = 0 }
        }
        if glitchStrength > 0 {
            glitchStrength *= exp(-dt * 9.5)
            if glitchStrength < 0.006 { glitchStrength = 0 }
        }
        if tapProgress > 0 {
            tapProgress += dt / 0.42
            if tapProgress >= 1.0 { tapProgress = 0; tapStrength = 0 }
        }
        if flourishProgress > 0 {
            flourishProgress += dt / 0.52
            if flourishProgress >= 1.0 { flourishProgress = 0 }
        }

        // Step analytical springs (strictly finite)
        hoverNxSpring.step(dt: dt)
        hoverNySpring.step(dt: dt)
        hoverWSpring.step(dt: dt)
        scaleSpring.step(dt: dt)
        cuddleSpring.step(dt: dt)
        pressSpring.step(dt: dt)

        let w = reduced ? Float(0) : max(0, min(1, hoverWSpring.value))
        let nx = reduced ? Float(0) : max(-1, min(1, hoverNxSpring.value))
        let ny = reduced ? Float(0) : max(-1, min(1, hoverNySpring.value))
        let cuddle = reduced ? Float(0) : max(0, min(1, cuddleSpring.value))
        let press = reduced ? Float(0) : max(0, min(1, pressSpring.value))
        let flourishYaw: Float = flourishProgress > 0 ? (sin(flourishProgress * .pi * 2.0) * sin(flourishProgress * .pi) * 0.14) : 0
        let flourishLift: Float = flourishProgress > 0 ? (-sin(flourishProgress * .pi) * 0.022) : 0
        let flourishScale: Float = flourishProgress > 0 ? (sin(flourishProgress * .pi) * 0.032) : 0

        let yawRad = nx * 0.145 * w + flourishYaw
        let pitchRad = -ny * 0.088 * w + cuddle * 0.035
        let dxNorm = nx * 0.016 * w
        let dyNorm = -ny * 0.010 * w - cuddle * 0.012 + flourishLift
        let effScale = (reduced ? Float(1.0) : scaleSpring.value) + flourishScale + cuddle * 0.024 - press * 0.018
        let moodCode: Float = {
            switch mood {
            case "working", "reading": return 1.0
            case "waiting":            return 2.0
            case "error":              return 3.0
            case "happy":              return 4.0
            default:                   return 0.0
            }
        }()

        let generation = replyGeneration
        let onTalk: (() -> Void)? = pendingSpeak && talkReady && isDisplayed
            ? { [weak self] in self?.startTalkPlayback(generation) } : nil
        return PetHologramFrame(
            idleBuffer: idleBuf,
            talkBuffer: crossfadeT > 0 ? lastTalkBuffer : nil,
            isPremulIdle: idleIsPremul,
            isPremulTalk: talkIsPremul,
            crossfadeT: crossfadeT,
            focusSweep: focusSweep,
            revealAlpha: revealAlpha,
            sleepDim: mood == "sleep" ? 0.88 : 1.0,
            yawRad: yawRad.isFinite ? yawRad : 0,
            pitchRad: pitchRad.isFinite ? pitchRad : 0,
            dxNorm: dxNorm.isFinite ? dxNorm : 0,
            dyNorm: dyNorm.isFinite ? dyNorm : 0,
            scale: effScale.isFinite ? max(0.85, min(1.15, effScale)) : 1.0,
            pressDip: press * 0.012,
            glitchStrength: glitchStrength,
            glitchDir: glitchDir,
            tapU: tapU,
            tapV: tapV,
            tapProgress: tapProgress,
            tapStrength: tapStrength,
            cuddleWarmth: cuddle,
            hoverWeight: w,
            speechAmp: max(0, min(1, speechAmp)),
            timeSec: animTime,
            moodCode: moodCode,
            isDark: isDark,
            onTalkFrameRendered: onTalk
        )
    }

    // MARK: - Interactive Cinema 2.5D Parallax, Tactile Press/Cuddle, Ripple & BR2049 Phase Glitch

    func resetInteractiveTransform(animated: Bool) {
        directHover = false
        cuddleActive = false
        pressActive = false
        hoverNxSpring.target = 0
        hoverNySpring.target = 0
        hoverWSpring.target = 0
        scaleSpring.target = 1.0
        cuddleSpring.target = 0
        pressSpring.target = 0
        if !animated || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            hoverNxSpring.snap(to: 0)
            hoverNySpring.snap(to: 0)
            hoverWSpring.snap(to: 0)
            scaleSpring.snap(to: 1.0)
            cuddleSpring.snap(to: 0)
            pressSpring.snap(to: 0)
        }
    }

    func setHover(nx: Double, ny: Double, weight: Double, directHover: Bool) {
        guard available, visible else { return }
        let cw = Float(weight.isFinite ? max(0, min(1, weight)) : 0)
        let cx = Float(nx.isFinite ? max(-1, min(1, nx)) : 0)
        let cy = Float(ny.isFinite ? max(-1, min(1, ny)) : 0)
        if cw <= 0.005 && !directHover && !cuddleActive && !pressActive {
            resetInteractiveTransform(animated: true)
            return
        }
        self.directHover = directHover
        hoverNxSpring.target = cx
        hoverNySpring.target = cy
        hoverWSpring.target = cw
        scaleSpring.target = 1.0 + (directHover ? 0.022 : 0.008 * cw)
    }

    func setPress(_ active: Bool) {
        guard pressActive != active else { return }
        pressActive = active
        pressSpring.target = active ? 1.0 : 0.0
    }

    func setCuddle(_ active: Bool) {
        guard cuddleActive != active else { return }
        cuddleActive = active
        cuddleSpring.target = active ? 1.0 : 0.0
    }

    func pulseTap(u: Double, v: Double, fingertip: Bool) {
        guard available, visible, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        tapU = Float(max(0.05, min(0.95, u.isFinite ? u : 0.5)))
        tapV = Float(max(0.05, min(0.95, v.isFinite ? v : 0.5)))
        tapProgress = 0.001
        tapStrength = fingertip ? 1.20 : 0.80
        scaleSpring.impulse(fingertip ? 0.42 : 0.24)
        canvas?.controller?.reconcileTimers()
    }

    func triggerPhaseGlitch(up: Bool, strength: CGFloat = 1.0) {
        guard available, visible, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        glitchStrength = max(glitchStrength, Float(max(0.55, min(1.45, strength))))
        glitchDir = up ? 1.0 : -1.0
        canvas?.controller?.reconcileTimers()
    }

    func triggerFlourish() {
        guard available, visible, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        flourishProgress = 0.001
        focusSweep = 0.001
        glitchStrength = max(glitchStrength, 0.42)
        glitchDir = 1.0
        canvas?.controller?.reconcileTimers()
    }

    private func failed() {
        guard available else { return }
        close()
        if let owner = canvas?.controller, owner.presentation.autoPortrait.showing {
            owner.renderCurrentFrame()
            owner.reconcileTimers()
        }
    }

    func close(animated: Bool = false) {
        guard available else { return }
        _ = animated
        cancelAudioRamp()
        resetInteractiveTransform(animated: false)
        available = false
        visible = false
        speaking = false
        pendingSpeak = false
        rewinding = false
        sleepFading = false
        playbackSuspended = false
        loading?.cancel()
        loading = nil
        idleItemStatusObs = nil
        observations.removeAll()
        for obs in notifObservers { NotificationCenter.default.removeObserver(obs) }
        notifObservers.removeAll()
        looper?.disableLooping()
        looper = nil
        idlePlayer?.pause()
        idlePlayer?.removeAllItems()
        idlePlayer = nil
        talkPlayer?.pause()
        talkPlayer?.replaceCurrentItem(with: nil)
        talkPlayer = nil
        idleOutput = nil
        talkOutput = nil
        lastIdleBuffer = nil
        lastTalkBuffer = nil
    }
}
