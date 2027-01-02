import AppKit
import AVFoundation
import AVKit
import UniformTypeIdentifiers

// Keep this reference out of shared settings, snapshots, pet-art and IPC.
// The movie stays at the path selected by the user. Forget only this record.
struct PetLocalClipChoice {
    private let directory: URL
    private let allowBundled: Bool
    private var record: URL { directory.appendingPathComponent("joi.path") }
    private let files = FileManager.default

    init(home: URL? = nil) {
        let root = ProcessInfo.processInfo.environment["AGY_OASIS_HOME"]?.trimmingCharacters(in: .whitespacesAndNewlines)
        let path = root.flatMap { $0.isEmpty ? nil : $0 } ?? NSHomeDirectory() + "/.gemini/oasis"
        directory = (home ?? URL(fileURLWithPath: path)).appendingPathComponent("pet-local")
        allowBundled = (home == nil) && ProcessInfo.processInfo.environment["AGY_OASIS_DISABLE_BUNDLED_CLIPS"] != "1"
    }

    private func type(_ url: URL) -> FileAttributeType? {
        (try? files.attributesOfItem(atPath: url.path)[.type]) as? FileAttributeType
    }

    private func file(_ name: String) -> URL? {
        let url = directory.appendingPathComponent(name, isDirectory: false)
        guard type(directory) == .typeDirectory, type(url) == .typeRegular, Self.accepts(url) else { return nil }
        return url
    }

    private func hasLocalEntry(_ name: String) -> Bool {
        type(directory.appendingPathComponent(name, isDirectory: false)) != nil
    }

    private var bundledPortrait: (idle: URL, talk: URL)? {
        guard allowBundled else { return nil }
        let binDir = URL(fileURLWithPath: CommandLine.arguments[0]).resolvingSymlinksInPath().deletingLastPathComponent()
        let roots = [
            binDir.appendingPathComponent("../assets/pet/joi").standardizedFileURL,
            binDir.appendingPathComponent("../../../plugin/assets/pet/joi").standardizedFileURL,
        ]
        for dir in roots {
            let idle = dir.appendingPathComponent("joi-idle.mov", isDirectory: false)
            let talk = dir.appendingPathComponent("joi-talk.mov", isDirectory: false)
            if type(dir) == .typeDirectory, type(idle) == .typeRegular, type(talk) == .typeRegular,
               Self.accepts(idle), Self.accepts(talk) {
                return (idle, talk)
            }
        }
        return nil
    }

    var projection: URL? { file("joi-projection.mp4") }

    var portrait: (idle: URL, talk: URL)? {
        if let idle = file("joi-idle.mov"), let talk = file("joi-talk.mov") {
            return (idle, talk)
        }
        // Respect explicit local overrides (even partial/invalid) or standalone local projection clips.
        if hasLocalEntry("joi-idle.mov") || hasLocalEntry("joi-talk.mov") || hasLocalEntry("joi-projection.mp4") {
            return nil
        }
        return bundledPortrait
    }

    var portraitSignature: String? {
        guard let files = portrait else { return nil }
        func stamp(_ url: URL) -> String {
            guard let attrs = try? filesManager.attributesOfItem(atPath: url.path),
                  let mtime = attrs[.modificationDate] as? Date,
                  let size = attrs[.size] as? NSNumber else { return "0:0" }
            return "\(Int64((mtime.timeIntervalSince1970 * 1000).rounded())):\(size.uint64Value)"
        }
        let artUrl = directory.deletingLastPathComponent().appendingPathComponent("pet-art/joi/hologram.webp")
        let artStamp = type(artUrl) == .typeRegular ? stamp(artUrl) : "none"
        return "\(stamp(files.idle))|\(stamp(files.talk))|\(artStamp)"
    }
    private var filesManager: FileManager { files }

    var menuVideo: URL? { selected ?? portrait?.talk ?? projection }

    var selected: URL? {
        guard type(directory) == .typeDirectory, type(record) == .typeRegular,
              let size = try? files.attributesOfItem(atPath: record.path)[.size] as? NSNumber,
              size.intValue <= 4096, let path = try? String(contentsOf: record, encoding: .utf8),
              path.hasPrefix("/"), !path.hasPrefix("//"), !path.utf8.contains(0) else { return nil }
        return URL(fileURLWithPath: path, isDirectory: false)
    }

    static let maxClipBytes = 64 * 1024 * 1024

    func remember(_ url: URL) throws {
        guard Self.accepts(url) else { throw CocoaError(.fileReadUnsupportedScheme) }
        try files.createDirectory(at: directory, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        try? files.setAttributes([.posixPermissions: 0o700], ofItemAtPath: directory.path)
        guard type(directory) == .typeDirectory else { throw CocoaError(.fileWriteNoPermission) }
        try Data(url.path.utf8).write(to: record, options: .atomic)
        try files.setAttributes([.posixPermissions: 0o600], ofItemAtPath: record.path)
    }

    func forget() throws {
        guard type(directory) == .typeDirectory, type(record) == .typeRegular else { return }
        try files.removeItem(at: record)
    }

    static func accepts(_ url: URL) -> Bool {
        guard url.isFileURL, url.host?.isEmpty != false, ["mov", "mp4", "m4v"].contains(url.pathExtension.lowercased()),
              let info = try? url.resourceValues(forKeys: [.isRegularFileKey, .isAliasFileKey, .volumeIsLocalKey,
                  .isSymbolicLinkKey, .isReadableKey, .fileSizeKey, .isUbiquitousItemKey, .ubiquitousItemDownloadingStatusKey]),
              info.isRegularFile == true, info.isReadable == true, info.volumeIsLocal == true,
              info.isAliasFile != true, info.isSymbolicLink != true,
              let size = info.fileSize, size > 0, size <= maxClipBytes else { return false }
        return info.isUbiquitousItem != true || info.ubiquitousItemDownloadingStatus == .current
            || info.ubiquitousItemDownloadingStatus == .downloaded
    }

    static func asset(_ url: URL) throws -> AVURLAsset {
        guard accepts(url) else { throw CocoaError(.fileReadNoSuchFile) }
        return AVURLAsset(url: url, options: [
            AVURLAssetReferenceRestrictionsKey: AVAssetReferenceRestrictions.forbidAll.rawValue,
            AVURLAssetShouldSupportAliasDataReferencesKey: false
        ])
    }
}

// A selected movie only plays on an explicit menu command. A pair of
// transparent portrait clips is optional and never uses the menu path.
final class PetLocalClip {
    enum Request: Equatable {
        case remember(URL), window(muted: Bool), project
    }

    let choice = PetLocalClipChoice()
    private var checkedPortrait = false
    private var portraitSignature: String?
    private var pendingPortraitSig: String?
    private var pendingPortraitSince: CFAbsoluteTime = 0
    private var lastPortraitStatAt: CFAbsoluteTime = 0
    private var checkedAutomatic = false
    private var automaticReady = false
    private var validation: Task<Void, Never>?
    var occluded = false
    private var portrait: PetPortraitPlayback?
    var hasMovingPortrait: Bool { portrait?.available == true }
    var isPortraitDisplayed: Bool { portrait?.isDisplayed == true }
    var isPortraitLoadingOrActive: Bool { portrait?.available == true && !occluded }
    var hologramNeedsHighRate: Bool { portrait?.needsHighRate == true }
    var portraitIdlePlayer: AVQueuePlayer? { portrait?.idlePlayer }
    var portraitTalkPlayer: AVPlayer? { portrait?.talkPlayer }
    var portraitIdleFrameCount: Int { portrait?.idleFrameCount ?? 0 }
    private var portraitPlaybackSuspended = false
    func setPortraitPlaybackSuspended(_ suspended: Bool) { portraitPlaybackSuspended = suspended; portrait?.setPlaybackSuspended(suspended) }
    var portraitTalkFrameCount: Int { portrait?.talkFrameCount ?? 0 }
    var isPortraitInteractiveResting: Bool { portrait?.isInteractiveResting ?? true }
    var holdingReply: Bool { portrait?.holdingReply == true }
    private var picker: NSOpenPanel?
    private var pending: Task<Void, Never>?
    private var window: NSPanel?
    private weak var canvas: PetCanvasView?
    private var player: AVPlayer?
    private var appliedClipVolume: Float?
    private var projection: AVPlayerLayer?
    private var ready: NSKeyValueObservation?
    private var status: NSKeyValueObservation?
    private var observers: [NSObjectProtocol] = []
    private var request: Request?
    var playing: Bool {
        switch request {
        case .project, .window: return true
        default: return portrait?.replyRequested == true
        }
    }

    var isPortraitSleepFading: Bool { portrait?.isSleepFading == true && portrait?.isSleepFadeDone == false }

    func sampleHologramFrame(at now: CFAbsoluteTime, isDark: Bool, mood: String, speechAmp: Float) -> PetHologramFrame? {
        guard let portrait, portrait.available, !occluded else { return nil }
        let frame = portrait.sampleFrame(at: now, isDark: isDark, mood: mood, speechAmp: speechAmp)
        if portrait.isSleepFadeDone {
            shutdown()
            return nil
        }
        return frame
    }

    func updatePortraitParallax(nx: Double, ny: Double, weight: Double, directHover: Bool) {
        portrait?.setHover(nx: nx, ny: ny, weight: weight, directHover: directHover)
    }

    func setPortraitPress(_ active: Bool) { portrait?.setPress(active) }
    func setPortraitCuddle(_ active: Bool) { portrait?.setCuddle(active) }
    func pulsePortraitTap(u: Double, v: Double, fingertip: Bool) { portrait?.pulseTap(u: u, v: v, fingertip: fingertip) }
    func triggerPortraitGlitch(up: Bool, strength: CGFloat = 1.0) { portrait?.triggerPhaseGlitch(up: up, strength: strength) }
    func triggerPortraitFlourish() { portrait?.triggerFlourish() }

    func stop() {
        portrait?.setPress(false)
        portrait?.setCuddle(false)
        portrait?.returnToIdle()
        pending?.cancel()
        pending = nil
        picker?.cancel(nil)
        picker = nil
        let previous = window
        releasePlayer()
        previous?.close()
    }

    func shutdown() {
        validation?.cancel()
        validation = nil
        checkedAutomatic = false
        automaticReady = false
        pendingPortraitSig = nil
        pendingPortraitSince = 0
        portrait?.close(animated: false)
        portrait = nil
        checkedPortrait = false
        stop()
    }

    /// Cleanly dismiss an active Metal hologram when switching outfit or character.
    @discardableResult
    func dismissAnimated(originShift: CGPoint = .zero) -> Bool {
        _ = originShift
        validation?.cancel()
        validation = nil
        checkedAutomatic = false
        automaticReady = false
        pendingPortraitSig = nil
        pendingPortraitSince = 0
        let wasDisplayed = portrait?.isDisplayed == true
        portrait?.close(animated: false)
        portrait = nil
        checkedPortrait = false
        stop()
        return wasDisplayed
    }

    // Check both alpha tracks without starting either player. Invalid, missing
    // or legacy material must never independently trigger an automatic visit.
    func canOfferPortrait(_ owner: OasisDesktopPetPanel) -> Bool {
        if checkedPortrait && !hasMovingPortrait { automaticReady = false }
        guard !checkedAutomatic else { return automaticReady }
        checkedAutomatic = true
        guard let files = choice.portrait,
              PetArtCache.image(for: "joi", pose: "hologram", allowFallback: false) != nil else { return false }
        validation = Task { @MainActor [weak self, weak owner] in
            guard (try? await PetPortraitPlayback.load(files.idle)) != nil, !Task.isCancelled,
                  (try? await PetPortraitPlayback.load(files.talk)) != nil, !Task.isCancelled,
                  let self, let owner else { return }
            self.validation = nil
            self.automaticReady = true
            owner.renderCurrentFrame()
            owner.reconcileTimers()
        }
        return false
    }

    private func releasePlayer() {
        request = nil
        ready = nil
        status = nil
        for observer in observers { NotificationCenter.default.removeObserver(observer) }
        observers.removeAll()
        player?.pause()
        player?.replaceCurrentItem(with: nil)
        player = nil
        appliedClipVolume = nil
        if let layer = projection {
            canvas?.setProjection(layer, visible: false, animated: false)
            layer.player = nil
            layer.removeFromSuperlayer()
        }
        projection = nil
        canvas = nil
        (window?.contentView as? AVPlayerView)?.player = nil
        window = nil
    }

    func choose(_ owner: OasisDesktopPetPanel) {
        guard owner.canPresentJoiClip else { return }
        stop()
        let dialog = NSOpenPanel()
        dialog.title = owner.clipText("Choose a local Joi video", "选择 Joi 本地视频", "選擇 Joi 本機影片")
        dialog.message = owner.clipText("Oasis remembers the path on this Mac. Use the menu to play the video.",
            "Oasis 仅在本机记住文件位置。选择后，右键打开菜单播放。", "Oasis 僅在本機記住檔案位置。選擇後，按右鍵打開選單播放。")
        dialog.allowedContentTypes = ["mov", "mp4", "m4v"].compactMap { UTType(filenameExtension: $0) }
        dialog.canChooseDirectories = false
        dialog.allowsMultipleSelection = false
        dialog.resolvesAliases = false
        picker = dialog
        dialog.begin { [weak owner, weak self, weak dialog] response in
            guard let self, let dialog, self.picker === dialog else { return }
            self.picker = nil
            guard response == .OK, let url = dialog.url, let owner else { return }
            self.prepare(.remember(url), owner: owner)
        }
    }

    @discardableResult
    func prepare(_ action: Request, owner: OasisDesktopPetPanel) -> Bool {
        guard owner.canPresentJoiClip else { return false }
        let url: URL?
        switch action {
        case .project:
            guard owner.canProjectJoi else { return false }
            if let portrait {
                if request != nil { stop() }
                return portrait.speak()
            }
            guard owner.state.style == "hologram" else { return false }
            if request == .project { return true }
            url = choice.projection
        case .remember(let selected): url = selected
        case .window: url = choice.menuVideo
        }
        guard let url, let asset = try? PetLocalClipChoice.asset(url) else {
            if action != .project { owner.reportClipError() }
            return false
        }
        stop()
        request = action
        pending = Task { @MainActor [weak self, weak owner] in
            do {
                guard try await asset.load(.isPlayable),
                      let track = try await asset.loadTracks(withMediaType: .video).first else {
                    throw CocoaError(.fileReadCorruptFile)
                }
                let (size, transform) = try await track.load(.naturalSize, .preferredTransform)
                let rect = CGRect(origin: .zero, size: size).applying(transform)
                guard rect.width.isFinite, rect.height.isFinite, rect.width > 0, rect.height > 0 else {
                    throw CocoaError(.fileReadCorruptFile)
                }
                let duration = action == .project ? try await asset.load(.duration).seconds : 0
                guard !Task.isCancelled, let self else { return }
                self.pending = nil
                guard let owner, owner.canPresentJoiClip else { self.stop(); return }
                switch action {
                case .remember:
                    try self.choice.remember(url)
                    self.request = nil
                case .window(let muted):
                    self.present(asset, size: rect.size, muted: muted, owner: owner)
                case .project:
                    guard owner.canProjectJoi, rect.size == CGSize(width: 1080, height: 1080),
                          duration > 0, duration <= 6 else { self.stop(); return }
                    self.project(asset, owner: owner)
                }
            } catch {
                guard !Task.isCancelled else { return }
                self?.stop()
                if action != .project { owner?.reportClipError() }
            }
        }
        return true
    }

    private func present(_ asset: AVURLAsset, size: CGSize, muted: Bool, owner: OasisDesktopPetPanel) {
        guard let pet = owner.panel, let screen = pet.screen ?? NSScreen.main else { stop(); return }
        let space = screen.visibleFrame.insetBy(dx: 12, dy: 12)
        let aspect = size.width / max(1, size.height)
        guard space.width > 80, space.height > 120, (0.25...4.0).contains(aspect) else { stop(); owner.reportClipError(); return }
        let scale = min(420 / size.width, 460 / size.height, space.width / size.width, (space.height - 40) / size.height)
        let frame = CGRect(x: 0, y: 0, width: size.width * scale, height: size.height * scale)
        guard scale.isFinite, scale > 0, frame.width >= 64, frame.height >= 64 else { stop(); owner.reportClipError(); return }
        let panel = NSPanel(contentRect: frame, styleMask: [.titled, .closable, .resizable, .nonactivatingPanel],
                            backing: .buffered, defer: false)
        panel.title = owner.clipText("Joi · Local video", "Joi · 本地视频", "Joi · 本機影片")
        panel.isReleasedWhenClosed = false
        panel.hidesOnDeactivate = false
        panel.level = .floating
        panel.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
        panel.contentAspectRatio = frame.size
        let x = pet.frame.maxX + 12 + panel.frame.width <= space.maxX
            ? pet.frame.maxX + 12 : pet.frame.minX - 12 - panel.frame.width
        panel.setFrameOrigin(CGPoint(x: min(space.maxX - panel.frame.width, max(space.minX, x)),
                                     y: min(space.maxY - panel.frame.height, max(space.minY, pet.frame.minY))))
        let player = makePlayer(asset, owner: owner)
        updateVolume(owner.state, muted: muted)
        let view = AVPlayerView(frame: frame)
        view.controlsStyle = .inline
        view.showsSharingServiceButton = false
        view.allowsPictureInPicturePlayback = false
        view.updatesNowPlayingInfoCenter = false
        view.player = player
        panel.contentView = view
        window = panel
        observers.append(NotificationCenter.default.addObserver(forName: NSWindow.willCloseNotification, object: panel, queue: .main) {
            [weak self] _ in self?.releasePlayer()
        })
        panel.orderFrontRegardless()
        player.play()
    }

    private func project(_ asset: AVURLAsset, owner: OasisDesktopPetPanel) {
        guard let canvas = owner.canvas, let root = canvas.layer else { stop(); return }
        self.canvas = canvas
        let player = makePlayer(asset, owner: owner)
        updateVolume(owner.state)
        let layer = AVPlayerLayer(player: player)
        layer.zPosition = 1.5
        layer.opacity = 0
        layer.videoGravity = .resizeAspect
        // Same smooth radial falloff as the standing portrait. The gradient
        // starts 40% of a side from the centre and ends at the inscribed circle.
        let mask = CAGradientLayer()
        mask.type = .radial
        mask.startPoint = CGPoint(x: 0.5, y: 0.5)
        mask.endPoint = CGPoint(x: 1, y: 1)
        mask.colors = [1.0, 1, 0.844, 0.5, 0.156, 0].map { CGColor(gray: 1, alpha: $0) }
        mask.locations = [0, 0.8, 0.85, 0.9, 0.95, 1]
        layer.mask = mask
        projection = layer
        resize(to: PetLayoutMetrics.forSize(owner.state.size, character: "joi").characterRect)
        root.addSublayer(layer)
        ready = layer.observe(\.isReadyForDisplay, options: [.initial, .new]) { [weak self] layer, _ in
            guard layer.isReadyForDisplay else { return }
            DispatchQueue.main.async {
                guard let self, self.projection === layer else { return }
                self.ready = nil
                self.canvas?.setProjection(layer, visible: true, animated: true)
            }
        }
        player.play()
    }

    private func resize(to rect: CGRect) {
        guard let layer = projection else { return }
        let frame = rect.insetBy(dx: rect.width / 64, dy: rect.height / 64)
        guard layer.frame != frame else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        layer.frame = frame
        layer.mask?.frame = layer.bounds
        CATransaction.commit()
    }

    private func updateVolume(_ state: DesktopPetState, muted: Bool = false) {
        guard let player else { return }
        let volume = Float(muted || state.zenMode || state.mirrored ? 0 : state.clipVolume)
        // Keep explicit silence enforced. Leave the player's own controls alone
        // during normal playback until the companion volume actually changes.
        guard volume == 0 || appliedClipVolume != volume else { return }
        appliedClipVolume = volume
        if player.isMuted != (volume == 0) { player.isMuted = volume == 0 }
        if player.volume != volume { player.volume = volume }
    }

    func sync(_ snap: PetRenderSnapshot, on canvas: PetCanvasView, rect: CGRect) {
        if case .window(let explicitMuted) = request {
            updateVolume(snap.state, muted: explicitMuted)
        }
        let reduce = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        guard snap.effectiveMood != "sleep" else {
            if let portrait, !reduce, !occluded, portrait.isDisplayed, !portrait.isSleepFadeDone {
                portrait.beginSleepFade()
                if request == .project { stop() }
                return
            }
            if checkedPortrait || portrait != nil || request == .project {
                if checkedPortrait || portrait != nil {
                    portrait?.close(animated: false)
                    portrait = nil
                    checkedPortrait = false
                    pendingPortraitSig = nil
                    pendingPortraitSince = 0
                }
                if request == .project { stop() }
            }
            return
        }
        guard snap.state.character == "joi", snap.poseKey == "hologram", canvas.controller?.isJoiPortrait == true,
              !snap.isWalking, !reduce else {
            if checkedPortrait {
                portrait?.close(animated: false)
                portrait = nil
                checkedPortrait = false
                pendingPortraitSig = nil
                pendingPortraitSince = 0
            }
            if request == .project { stop() }
            return
        }
        // Resolve the pair once per appearance, and hot-reload safely (2-stat atomic debounce, deferred while speaking).
        let now = CFAbsoluteTimeGetCurrent()
        if checkedPortrait, !holdingReply, (now - lastPortraitStatAt) >= 2.5 {
            lastPortraitStatAt = now
            let sig = choice.portraitSignature
            if sig != portraitSignature {
                if pendingPortraitSig == sig && (now - pendingPortraitSince) >= 0.8 {
                    pendingPortraitSig = nil
                    pendingPortraitSince = 0
                    portrait?.close(animated: false)
                    portrait = nil
                    checkedPortrait = false
                    checkedAutomatic = false
                    automaticReady = false
                } else if pendingPortraitSig != sig {
                    pendingPortraitSig = sig
                    pendingPortraitSince = now
                }
            } else {
                pendingPortraitSig = nil
                pendingPortraitSince = 0
            }
        }
        if !checkedPortrait {
            checkedPortrait = true
            lastPortraitStatAt = now
            portraitSignature = choice.portraitSignature
            pendingPortraitSig = nil
            pendingPortraitSince = 0
            if let files = choice.portrait {
                let p = PetPortraitPlayback(files, on: canvas, initialReveal: snap.state.style == "hologram" ? 1.0 : 0.0)
                p.setPlaybackSuspended(portraitPlaybackSuspended)
                portrait = p
            }
        }
        if let portrait {
            portrait.update(rect: rect, state: snap.state, visible: !occluded)
        } else if request == .project {
            if occluded { stop(); return }
            resize(to: rect)
            updateVolume(snap.state)
        }
    }

    private func makePlayer(_ asset: AVURLAsset, owner: OasisDesktopPetPanel) -> AVPlayer {
        let item = AVPlayerItem(asset: asset)
        let player = AVPlayer(playerItem: item)
        self.player = player
        appliedClipVolume = nil
        player.allowsExternalPlayback = false
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) {
            [weak self, weak player] _ in
            guard let self, let player, self.player === player else { return }
            guard let layer = self.projection else { self.stop(); return }
            self.canvas?.setProjection(layer, visible: false, animated: true)
            DispatchQueue.main.asyncAfter(deadline: .now() + PetCanvasView.projectionFade) { [weak self] in
                if self?.projection === layer { self?.stop() }
            }
        })
        let failed = { [weak self, weak owner, weak player] in
            DispatchQueue.main.async {
                guard let self, let player, self.player === player else { return }
                let report = self.request != .project
                self.stop()
                if report { owner?.reportClipError() }
            }
        }
        observers.append(center.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: item, queue: .main) { _ in failed() })
        status = item.observe(\.status, options: [.initial, .new]) { item, _ in
            if item.status == .failed { failed() }
        }
        return player
    }
}

extension OasisDesktopPetPanel {
    var isJoiPortrait: Bool {
        guard state.character == "joi" else { return false }
        if presentationStyle == "auto" { return presentation.autoPortrait.showing }
        return presentationStyle == "hologram" && PetArtCache.image(for: "joi", pose: "hologram", allowFallback: false) != nil
    }

    // A sleep sprite is a closed-eye overlay. Quick Play tests eligibility
    // before waking, so use the same outfit that will be visible after wake.
    var walkStartPose: String {
        let pose = bodyPoseForTouch.isEmpty ? DesktopPetState.defaultPose(for: state.character) : bodyPoseForTouch
        if state.character == "joi", pose == "blink" || pose.hasPrefix("blink_") {
            return DesktopPetState.resolvePoseKey(character: "joi", mood: "idle", style: presentationStyle, altFrame: false)
        }
        return pose
    }

    var canWalkCurrentLook: Bool {
        !isJoiPortrait && PetGaitClock.canWalk(state.character, pose: walkStartPose)
    }

    var canOfferWalkMenu: Bool {
        canWalkCurrentLook || (state.character == "joi" && isJoiPortrait && PetGaitClock.available("joi"))
    }

    fileprivate var canPresentJoiClip: Bool {
        state.character == "joi" && state.effectiveVisible && !screenAsleep && panel?.isVisible == true
    }

    func clipText(_ en: String, _ cn: String, _ tw: String) -> String {
        state.isTraditionalChinese ? tw : state.isChinese ? cn : en
    }

    fileprivate func reportClipError() {
        guard canPresentJoiClip else { return }
        let msg = clipText("Joi video unavailable — pick a readable MP4/MOV/M4V.",
            "Joi 本地视频不可用，请重新选择可读取的 MP4/MOV/M4V。",
            "Joi 本機影片無法使用，請重新選擇可讀取的 MP4/MOV/M4V。")
        showInteractiveQuip(msg, duration: 4.2, mood: "error")
        renderCurrentFrame()
        reconcileTimers()
    }

    var canProjectJoi: Bool {
        isJoiPortrait && bodyPoseForTouch == "hologram" && !isDraggingPanel && !physicsState.isWalking
            && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    }

    var hasCustomJoiClip: Bool { localClip.choice.selected != nil }
    var hasJoiClip: Bool { localClip.choice.menuVideo != nil }
    var isPlayingJoiClip: Bool { localClip.playing }
    func chooseJoiClip() { localClip.choose(self) }
    func playJoiClip() { localClip.prepare(.window(muted: false), owner: self) }
    func playJoiClipMuted() { localClip.prepare(.window(muted: true), owner: self) }
    @discardableResult
    func playJoiProjection() -> Bool { localClip.prepare(.project, owner: self) }
    func stopJoiClip() { localClip.stop() }
    func forgetJoiClip() {
        stopJoiClip()
        do { try localClip.choice.forget() } catch { reportClipError() }
    }
}
