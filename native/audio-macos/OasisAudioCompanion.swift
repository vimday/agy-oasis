import AppKit
import AudioToolbox
import AVFoundation
import CoreGraphics
import Darwin
import Foundation

// OasisAudioCompanion.swift (v1.0.0)
// Optional ultra-lean macOS helper for agy-oasis:
// - Native CoreAudio Acoustic Grand Piano (`gs_instruments.dls` Program 0 + `.mediumRoom` reverb),
//   per-pitch generation counters, AirPods hot-swap recovery, strict `engine.pause()` after
//   `maxEndMs + 3200ms` silence (0.0% idle CPU).
// - Argv-safe native macOS notifications & CoreGraphics screen-mirror detection for Auto-Zen.
// - Lazy-allocated floating micro-pill / notch-adjacent `NSPanel` (pure CPU `CGBitmapContext`)
//   releasing its backing surface (0 fps, 0% CPU) whenever hidden.
// - Line-delimited JSON over stdin/stdout and optional AF_UNIX SOCK_STREAM (`--socket`).

private let companionVersion = "3.0.7"

// MARK: - 1. Native CoreAudio Grand Piano Sampler

final class NativePianoSampler: @unchecked Sendable {
    static let shared = NativePianoSampler()
    private static let soundBankPaths = [
        "/System/Library/Components/CoreAudio.component/Contents/Resources/gs_instruments.dls",
        "/Library/Audio/Sounds/Banks/gs_instruments.dls",
    ]
    private let audioQueue = DispatchQueue(label: "io.agy.oasis.piano-audio", qos: .userInteractive)
    private var outputVolume: Float = 0.92
    private var engine: AVAudioEngine?
    private var sampler: AVAudioUnitSampler?
    private var reverb: AVAudioUnitReverb?
    private var configObserver: NSObjectProtocol?
    private var isSoundBankLoaded = false
    private var needsEngineRestart = false
    private var activeNotes: Set<UInt8> = []
    private var noteGeneration: [UInt8: UInt64] = [:]
    private var pendingStrikeItems: [UUID: DispatchWorkItem] = [:]
    private var idleSleepItem: DispatchWorkItem?
    private var idlePauseDeadline: CFAbsoluteTime = 0
    private var deepIdleStopItem: DispatchWorkItem?
    private var lastDirectStrikeAt: CFAbsoluteTime = 0
    private var lastChordStrikeAt: CFAbsoluteTime = 0
    private let soundBankProbeLock = NSLock()
    private var soundBankProbeResult: Bool?

    private init() {}

    static func resolveSystemSoundBankURL() -> URL? {
        soundBankPaths.first { FileManager.default.fileExists(atPath: $0) }.map(URL.init(fileURLWithPath:))
    }

    func canLoadSystemGrandPianoSoundBank() -> Bool {
        // Thread-safe cached existence probe: avoids constructing AVAudioUnitSampler off the audio queue.
        soundBankProbeLock.lock()
        if let cached = soundBankProbeResult { soundBankProbeLock.unlock(); return cached }
        soundBankProbeLock.unlock()
        let available = Self.resolveSystemSoundBankURL() != nil
        soundBankProbeLock.lock()
        soundBankProbeResult = available
        soundBankProbeLock.unlock()
        return available
    }

    func playNotes(_ notes: [[Int]], volume: Float? = nil) {
        guard !notes.isEmpty else { return }
        audioQueue.async { [weak self] in self?.playNotesLocked(notes, volume: volume) }
    }

    var audioEngineInitialized: Bool { audioQueue.sync { engine != nil } }

    func stopImmediate() { audioQueue.sync { stopImmediateLocked() } }

    private func loadBank(into smp: AVAudioUnitSampler) -> Bool {
        guard let url = Self.resolveSystemSoundBankURL() else { return false }
        return (try? smp.loadSoundBankInstrument(
            at: url, program: 0,
            bankMSB: UInt8(kAUSampler_DefaultMelodicBankMSB),
            bankLSB: UInt8(kAUSampler_DefaultBankLSB)
        )) != nil
    }

    private func tearDownEngineLocked() {
        if let obs = configObserver {
            NotificationCenter.default.removeObserver(obs)
            configObserver = nil
        }
        for note in activeNotes {
            noteGeneration[note] = (noteGeneration[note] ?? 0) &+ 1
        }
        activeNotes.removeAll()
        if let eng = engine { eng.stop() }
        engine = nil
        sampler = nil
        reverb = nil
        isSoundBankLoaded = false
        needsEngineRestart = false
        idlePauseDeadline = 0
    }

    private func buildEngineLocked() -> AVAudioUnitSampler? {
        // AVAudioUnitSampler.init raises an Objective-C exception if the
        // system sampler is unavailable, even when the DLS file exists.
        var component = AudioComponentDescription(
            componentType: kAudioUnitType_MusicDevice, componentSubType: kAudioUnitSubType_Sampler,
            componentManufacturer: kAudioUnitManufacturer_Apple, componentFlags: 0, componentFlagsMask: 0
        )
        guard canLoadSystemGrandPianoSoundBank(), AudioComponentFindNext(nil, &component) != nil else { return nil }
        let eng = AVAudioEngine()
        let smp = AVAudioUnitSampler()
        let rev = AVAudioUnitReverb()
        rev.loadFactoryPreset(.mediumRoom)
        rev.wetDryMix = 13.5
        eng.attach(smp)
        eng.attach(rev)
        eng.connect(smp, to: rev, format: nil)
        eng.connect(rev, to: eng.mainMixerNode, format: nil)
        guard loadBank(into: smp) else { return nil }
        configObserver = NotificationCenter.default.addObserver(
            forName: .AVAudioEngineConfigurationChange, object: eng, queue: nil
        ) { [weak self, weak eng] _ in
            self?.audioQueue.async { [weak self, weak eng] in
                guard let self, let eng, self.engine === eng else { return }
                self.needsEngineRestart = true
            }
        }
        engine = eng; sampler = smp; reverb = rev; isSoundBankLoaded = true; needsEngineRestart = false
        return smp
    }

    private func ensureEngineRunningLocked() -> AVAudioUnitSampler? {
        if engine == nil {
            guard buildEngineLocked() != nil else { return nil }
        }
        guard let eng = engine, let smp = sampler, isSoundBankLoaded else { return nil }
        eng.mainMixerNode.outputVolume = outputVolume
        if needsEngineRestart || !eng.isRunning {
            let needRebuild = needsEngineRestart || (try? eng.start()) == nil
            if needRebuild {
                // Rebuild graph on route/format change or failed start so connections bind the new output sample rate.
                tearDownEngineLocked()
                guard let rebuilt = buildEngineLocked(), let freshEng = engine else { return nil }
                freshEng.mainMixerNode.outputVolume = outputVolume
                guard (try? freshEng.start()) != nil else { tearDownEngineLocked(); return nil }
                return rebuilt
            }
            needsEngineRestart = false
        }
        return smp
    }

    private func playNotesLocked(_ notes: [[Int]], volume: Float?) {
        // Keep the last explicit volume for commands that omit it. A silent
        // chord cancels pending strikes without opening an audio device.
        if let volume { outputVolume = max(0, min(1, volume)) }
        guard outputVolume > 0 else {
            if engine != nil { stopImmediateLocked() }
            return
        }
        guard let smp = ensureEngineRunningLocked() else { return }
        let now = CFAbsoluteTimeGetCurrent()
        var rapidScale = 1.0
        if notes.count == 1 {
            let dt = now - lastDirectStrikeAt
            lastDirectStrikeAt = now
            if dt > 0 && dt < 0.072 { rapidScale = 0.68 + 0.32 * (dt / 0.072) }
        } else if notes.count >= 2 {
            let dt = now - lastChordStrikeAt
            lastChordStrikeAt = now
            if dt > 0 && dt < 0.060 { rapidScale = 0.85 }
        }
        pendingStrikeItems = pendingStrikeItems.filter { !$0.value.isCancelled }
        var maxEndMs = 0

        for entry in notes.prefix(16) where entry.count >= 2 {
            let midi = UInt8(max(21, min(108, entry[0])))
            let vel = UInt8(max(1, min(127, (Double(entry[1]) * rapidScale).rounded())))
            let delayMs = entry.count >= 3 ? max(0, min(2000, entry[2])) : 0
            let durMs = entry.count >= 4 ? max(60, min(4000, entry[3])) : 760
            maxEndMs = max(maxEndMs, delayMs + durMs)

            if delayMs == 0 {
                strikeNoteLocked(sampler: smp, midi: midi, velocity: vel, durationMs: durMs)
            } else {
                let strikeId = UUID()
                let work = DispatchWorkItem { [weak self] in
                    guard let self else { return }
                    self.pendingStrikeItems.removeValue(forKey: strikeId)
                    guard let live = self.ensureEngineRunningLocked() else { return }
                    self.strikeNoteLocked(sampler: live, midi: midi, velocity: vel, durationMs: durMs)
                }
                pendingStrikeItems[strikeId] = work
                audioQueue.asyncAfter(deadline: .now() + .milliseconds(delayMs), execute: work)
            }
        }
        scheduleIdlePauseLocked(afterMs: maxEndMs + 3200)
    }

    private func strikeNoteLocked(sampler: AVAudioUnitSampler, midi: UInt8, velocity: UInt8, durationMs: Int) {
        let gen = (noteGeneration[midi] ?? 0) &+ 1
        noteGeneration[midi] = gen
        if activeNotes.contains(midi) { sampler.stopNote(midi, onChannel: 0) }
        activeNotes.insert(midi)
        sampler.startNote(midi, withVelocity: velocity, onChannel: 0)
        audioQueue.asyncAfter(deadline: .now() + .milliseconds(durationMs)) { [weak self] in
            guard let self, self.noteGeneration[midi] == gen else { return }
            self.activeNotes.remove(midi)
            self.sampler?.stopNote(midi, onChannel: 0)
        }
    }

    private func scheduleDeepIdleStopLocked() {
        deepIdleStopItem?.cancel()
        let stopWork = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.deepIdleStopItem = nil
            guard self.activeNotes.isEmpty, self.pendingStrikeItems.isEmpty, let eng = self.engine, !eng.isRunning else { return }
            self.tearDownEngineLocked()
        }
        deepIdleStopItem = stopWork
        audioQueue.asyncAfter(deadline: .now() + .seconds(45), execute: stopWork)
    }

    private func scheduleIdlePauseLocked(afterMs: Int) {
        deepIdleStopItem?.cancel(); deepIdleStopItem = nil
        let delayMs = max(3200, afterMs)
        let target = CFAbsoluteTimeGetCurrent() + Double(delayMs) / 1000.0
        if idleSleepItem != nil && target <= idlePauseDeadline { return }
        idleSleepItem?.cancel()
        idlePauseDeadline = target
        let sleepWork = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.idleSleepItem = nil
            self.idlePauseDeadline = 0
            if let smp = self.sampler {
                for note in self.activeNotes { smp.stopNote(note, onChannel: 0) }
            }
            self.activeNotes.removeAll()
            if let eng = self.engine, eng.isRunning { eng.pause() }
            self.scheduleDeepIdleStopLocked()
        }
        idleSleepItem = sleepWork
        audioQueue.asyncAfter(deadline: .now() + .milliseconds(delayMs), execute: sleepWork)
    }

    private func stopImmediateLocked() {
        idleSleepItem?.cancel(); idleSleepItem = nil; idlePauseDeadline = 0
        deepIdleStopItem?.cancel(); deepIdleStopItem = nil
        pendingStrikeItems.values.forEach { $0.cancel() }
        pendingStrikeItems.removeAll()
        if let smp = sampler {
            for note in activeNotes {
                noteGeneration[note] = (noteGeneration[note] ?? 0) &+ 1
                smp.stopNote(note, onChannel: 0)
            }
            smp.sendController(64, withValue: 0, onChannel: 0)
            smp.sendController(123, withValue: 0, onChannel: 0)
        }
        activeNotes.removeAll()
        if let eng = engine, eng.isRunning { eng.pause() }
        if engine != nil { scheduleDeepIdleStopLocked() }
    }
}

// MARK: - 2. Screen Mirroring Detection & Safe Native Notifications

private func queryScreenMirrorDict() -> [String: Any] {
    var displays = [CGDirectDisplayID](repeating: 0, count: 16)
    var count: UInt32 = 0
    var mirrored = false
    var external = 0
    var active = 1
    if CGGetActiveDisplayList(UInt32(displays.count), &displays, &count) == .success, count > 0 {
        active = Int(count)
        for i in 0..<active {
            if CGDisplayIsInMirrorSet(displays[i]) != 0 { mirrored = true }
            if CGDisplayIsBuiltin(displays[i]) == 0 { external += 1 }
        }
    } else {
        mirrored = CGDisplayIsInMirrorSet(CGMainDisplayID()) != 0
    }
    return [
        "mirrored": mirrored,
        "externalDisplayCount": external,
        "activeDisplayCount": active,
        "autoZenRecommended": mirrored,
    ]
}

func isAnyDisplayMirrored() -> Bool {
    var displays = [CGDirectDisplayID](repeating: 0, count: 16)
    var count: UInt32 = 0
    if CGGetActiveDisplayList(UInt32(displays.count), &displays, &count) == .success, count > 0 {
        for i in 0..<Int(count) {
            if CGDisplayIsInMirrorSet(displays[i]) != 0 { return true }
        }
        return false
    }
    return CGDisplayIsInMirrorSet(CGMainDisplayID()) != 0
}

private let notifyQueue = DispatchQueue(label: "io.agy.oasis.notify", qos: .utility)
private let notifyStateLock = NSLock()
private var pendingNotifyCount = 0

private func dispatchNativeNotification(title: String, body: String, sound: String?) {
    notifyStateLock.lock()
    if pendingNotifyCount >= 4 {
        notifyStateLock.unlock()
        return
    }
    pendingNotifyCount += 1
    notifyStateLock.unlock()

    let cleanTitle = String(title.prefix(120))
    let cleanBody = String(body.prefix(320))
    let trimmed = sound?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    let lower = trimmed.lowercased()
    let resolvedSound: String? = (trimmed.isEmpty || lower == "none" || lower == "silent" || lower == "false")
        ? nil : (lower == "default" || lower == "true" ? "Glass" : String(trimmed.prefix(48)))

    notifyQueue.async {
        defer {
            notifyStateLock.lock()
            pendingNotifyCount = max(0, pendingNotifyCount - 1)
            notifyStateLock.unlock()
        }
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        if let snd = resolvedSound {
            proc.arguments = [
                "-e", "on run argv",
                "-e", "display notification (item 2 of argv) with title (item 1 of argv) sound name (item 3 of argv)",
                "-e", "end run", "--", cleanTitle, cleanBody, snd,
            ]
        } else {
            proc.arguments = [
                "-e", "on run argv",
                "-e", "display notification (item 2 of argv) with title (item 1 of argv)",
                "-e", "end run", "--", cleanTitle, cleanBody,
            ]
        }
        proc.standardOutput = FileHandle.nullDevice
        proc.standardError = FileHandle.nullDevice
        let done = DispatchSemaphore(value: 0)
        proc.terminationHandler = { _ in done.signal() }
        if (try? proc.run()) != nil {
            if done.wait(timeout: .now() + .seconds(2)) == .timedOut, proc.isRunning {
                proc.terminate()
                if done.wait(timeout: .now() + .milliseconds(250)) == .timedOut, proc.isRunning {
                    let pid = proc.processIdentifier
                    if pid > 0 { kill(pid, SIGKILL) }
                    _ = done.wait(timeout: .now() + .milliseconds(250))
                }
            }
        }
    }
}

// MARK: - 3. Lazy-Allocated Zero-Idle Floating Micro-Pill Relay Panel

fileprivate struct RelayState: Equatable {
    var visible = false
    var mood = "idle"
    var label = "Oasis"
    var ctxPct: Int? = nil
    var anchor = "notch"
}

private final class RelayPillCanvas: NSView {
    var state = RelayState()
    private var bitmapCtx: CGContext?
    private var bitmapPxW = 0
    private var bitmapPxH = 0

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        layer?.backgroundColor = CGColor.clear
    }

    required init?(coder: NSCoder) { super.init(coder: coder); wantsLayer = true }
    override var isOpaque: Bool { false }
    override func viewDidChangeBackingProperties() { super.viewDidChangeBackingProperties(); if state.visible { commitFrame() } }
    override func viewDidChangeEffectiveAppearance() { super.viewDidChangeEffectiveAppearance(); if state.visible { commitFrame() } }

    func releaseSurface() { bitmapCtx = nil; bitmapPxW = 0; bitmapPxH = 0; layer?.contents = nil }

    private func moodColor(_ mood: String) -> NSColor {
        switch mood.lowercased() {
        case "working", "thinking": return NSColor(srgbRed: 0.54, green: 0.49, blue: 0.96, alpha: 1)
        case "awaiting", "waiting": return NSColor(srgbRed: 0.95, green: 0.72, blue: 0.28, alpha: 1)
        case "happy", "done":       return NSColor(srgbRed: 0.30, green: 0.78, blue: 0.56, alpha: 1)
        case "error", "alert":      return NSColor(srgbRed: 0.94, green: 0.37, blue: 0.37, alpha: 1)
        case "sleep", "zen":        return NSColor(srgbRed: 0.58, green: 0.64, blue: 0.72, alpha: 0.85)
        default:                    return NSColor(srgbRed: 0.42, green: 0.76, blue: 0.66, alpha: 1)
        }
    }

    func commitFrame() {
        guard bounds.width >= 4, bounds.height >= 4 else { return }
        autoreleasepool {
            let scale = min(3.0, max(1.0, window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 2.0))
            let pxW = max(2, Int(ceil(bounds.width * scale)))
            let pxH = max(2, Int(ceil(bounds.height * scale)))
            if bitmapCtx == nil || bitmapPxW != pxW || bitmapPxH != pxH {
                let bi = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
                bitmapCtx = CGContext(
                    data: nil, width: pxW, height: pxH, bitsPerComponent: 8,
                    bytesPerRow: pxW * 4, space: petRgbSpace, bitmapInfo: bi.rawValue
                )
                bitmapPxW = pxW; bitmapPxH = pxH
            }
            guard let ctx = bitmapCtx else { return }
            ctx.clear(CGRect(x: 0, y: 0, width: CGFloat(pxW), height: CGFloat(pxH)))
            ctx.saveGState(); ctx.scaleBy(x: scale, y: scale)

            let pillRect = bounds.insetBy(dx: 1.5, dy: 1.5)
            let isDark = effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            let bg = isDark ? NSColor(srgbRed: 0.09, green: 0.09, blue: 0.11, alpha: 0.92)
                            : NSColor(srgbRed: 0.97, green: 0.97, blue: 0.96, alpha: 0.95)
            let border = isDark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.14) : NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.12)
            let fg = isDark ? NSColor(srgbRed: 0.94, green: 0.94, blue: 0.92, alpha: 1)
                            : NSColor(srgbRed: 0.12, green: 0.12, blue: 0.13, alpha: 1)
            let dot = moodColor(state.mood)

            NSGraphicsContext.saveGraphicsState()
            NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)

            let path = NSBezierPath(roundedRect: pillRect, xRadius: pillRect.height / 2, yRadius: pillRect.height / 2)
            bg.setFill(); path.fill()
            border.setStroke(); path.lineWidth = 1.0; path.stroke()

            let cy = pillRect.midY
            dot.withAlphaComponent(0.24).setFill()
            NSBezierPath(ovalIn: CGRect(x: 11, y: cy - 6.5, width: 13, height: 13)).fill()
            dot.setFill()
            NSBezierPath(ovalIn: CGRect(x: 14, y: cy - 3.5, width: 7, height: 7)).fill()

            var rightReserve: CGFloat = 12
            if let pctRaw = state.ctxPct {
                let pctStr = NSAttributedString(string: "\(max(0, min(100, pctRaw)))%", attributes: [
                    .font: NSFont.monospacedDigitSystemFont(ofSize: 10, weight: .semibold),
                    .foregroundColor: fg.withAlphaComponent(0.78),
                ])
                let sz = pctStr.size()
                let bw = ceil(sz.width) + 12
                let rect = CGRect(x: pillRect.maxX - bw - 6, y: cy - 8.5, width: bw, height: 17)
                dot.withAlphaComponent(0.16).setFill()
                NSBezierPath(roundedRect: rect, xRadius: 8.5, yRadius: 8.5).fill()
                pctStr.draw(in: CGRect(x: rect.minX + 6, y: rect.minY + (rect.height - sz.height) / 2, width: sz.width + 1, height: sz.height))
                rightReserve = bw + 14
            }

            let label = state.label.isEmpty ? "Oasis" : String(state.label.prefix(28))
            let labelStr = NSAttributedString(string: label, attributes: [
                .font: NSFont.systemFont(ofSize: 11, weight: .medium),
                .foregroundColor: fg,
            ])
            let lsz = labelStr.size()
            let maxW = max(20, pillRect.maxX - rightReserve - 29)
            labelStr.draw(in: CGRect(x: 29, y: cy - lsz.height / 2, width: min(maxW, ceil(lsz.width) + 1), height: lsz.height))

            NSGraphicsContext.restoreGraphicsState()
            ctx.restoreGState()
            layer?.contentsScale = scale
            layer?.contents = ctx.makeImage()
        }
    }
}

final class OasisRelayPanel {
    static let shared = OasisRelayPanel()
    private var panel: NSPanel?
    private var canvas: RelayPillCanvas?
    private var currentState = RelayState()
    private var displayAsleep = false
    private var screenLocked = false
    private var sessionResigned = false
    private var screenAsleep: Bool { displayAsleep || screenLocked || sessionResigned }
    private var screenObserver: NSObjectProtocol?
    private var sleepObserver: NSObjectProtocol?
    private var wakeObserver: NSObjectProtocol?
    private var sysWakeObserver: NSObjectProtocol?
    private var resignObserver: NSObjectProtocol?
    private var activeObserver: NSObjectProtocol?
    private var lockObserver: NSObjectProtocol?
    private var unlockObserver: NSObjectProtocol?
    private init() {}

    private func reconcileSessionAvailability() {
        if displayAsleep && CGDisplayIsAsleep(CGMainDisplayID()) == 0 { displayAsleep = false }
        if (screenLocked || sessionResigned), let sess = CGSessionCopyCurrentDictionary() as? [String: Any] {
            if screenLocked && (sess["CGSSessionScreenIsLocked"] as? Bool) != true { screenLocked = false }
            if sessionResigned && (sess[kCGSessionOnConsoleKey as String] as? Bool) == true { sessionResigned = false }
        }
    }

    fileprivate func apply(_ next: RelayState) {
        if next.visible { ensureObservers() }
        reconcileSessionAvailability()
        if !next.visible || screenAsleep || isAnyDisplayMirrored() { currentState = next; hideAndRelease(); return }
        let needsLayout = panel == nil || panel?.isVisible != true
            || currentState.anchor != next.anchor || currentState.label != next.label || currentState.ctxPct != next.ctxPct
        currentState = next
        ensurePanelCreated()
        guard let panel, let canvas else { return }
        if needsLayout { relayout(panel: panel, canvas: canvas, state: next) }
        canvas.state = next
        canvas.commitFrame()
        if !panel.isVisible { panel.orderFrontRegardless() }
    }

    private func relayout(panel: NSPanel, canvas: RelayPillCanvas, state: RelayState) {
        let pillLabel = state.label.isEmpty ? "Oasis" : String(state.label.prefix(28))
        let labelWidth = ceil(NSAttributedString(string: pillLabel, attributes: [
            .font: NSFont.systemFont(ofSize: 11, weight: .medium),
        ]).size().width)
        let w = min(320, max(108, 44 + labelWidth + (state.ctxPct != nil ? 46 : 0)))
        let sz = NSSize(width: w, height: 28)
        panel.setFrame(NSRect(origin: computeOrigin(size: sz, anchor: state.anchor), size: sz), display: false)
        canvas.frame = NSRect(origin: .zero, size: sz)
    }

    func hideAndRelease() {
        if let panel, panel.isVisible { panel.orderOut(nil) }
        canvas?.releaseSurface()
    }

    private func restoreVisibleIfNeeded() {
        reconcileSessionAvailability()
        guard currentState.visible, !screenAsleep else { return }
        if isAnyDisplayMirrored() { hideAndRelease(); return }
        ensurePanelCreated()
        guard let panel, let canvas else { return }
        relayout(panel: panel, canvas: canvas, state: currentState)
        canvas.state = currentState
        canvas.commitFrame()
        if !panel.isVisible { panel.orderFrontRegardless() }
    }

    private func ensureObservers() {
        guard screenObserver == nil else { return }
        let ws = NSWorkspace.shared.notificationCenter
        screenObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.restoreVisibleIfNeeded() }
        sleepObserver = ws.addObserver(
            forName: NSWorkspace.screensDidSleepNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.displayAsleep = true; self?.hideAndRelease() }
        wakeObserver = ws.addObserver(
            forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.displayAsleep = false; self?.restoreVisibleIfNeeded() }
        sysWakeObserver = ws.addObserver(
            forName: NSWorkspace.didWakeNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.displayAsleep = false; self?.restoreVisibleIfNeeded() }
        resignObserver = ws.addObserver(
            forName: NSWorkspace.sessionDidResignActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.sessionResigned = true; self?.hideAndRelease() }
        activeObserver = ws.addObserver(
            forName: NSWorkspace.sessionDidBecomeActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.sessionResigned = false; self?.restoreVisibleIfNeeded() }
        let dnc = DistributedNotificationCenter.default()
        lockObserver = dnc.addObserver(
            forName: Notification.Name("com.apple.screenIsLocked"), object: nil, queue: .main
        ) { [weak self] _ in self?.screenLocked = true; self?.hideAndRelease() }
        unlockObserver = dnc.addObserver(
            forName: Notification.Name("com.apple.screenIsUnlocked"), object: nil, queue: .main
        ) { [weak self] _ in self?.screenLocked = false; self?.restoreVisibleIfNeeded() }
    }

    private func ensurePanelCreated() {
        guard panel == nil else { return }
        let p = NSPanel(
            contentRect: NSRect(x: 0, y: 0, width: 170, height: 28),
            styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true
        )
        p.isOpaque = false; p.backgroundColor = .clear; p.hasShadow = false
        p.level = .statusBar; p.hidesOnDeactivate = false; p.ignoresMouseEvents = true
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        let v = RelayPillCanvas(frame: NSRect(x: 0, y: 0, width: 170, height: 28))
        p.contentView = v
        panel = p; canvas = v
        ensureObservers()
    }

    private func computeOrigin(size: NSSize, anchor: String) -> CGPoint {
        guard let screen = NSScreen.main ?? NSScreen.screens.first else { return CGPoint(x: 100, y: 100) }
        let vf = screen.visibleFrame
        switch anchor.lowercased() {
        case "topright":    return CGPoint(x: floor(vf.maxX - size.width - 14), y: floor(vf.maxY - size.height - 10))
        case "bottomright": return CGPoint(x: floor(vf.maxX - size.width - 14), y: floor(vf.minY + 14))
        default:
            if screen.safeAreaInsets.top > 0, let aux = screen.auxiliaryTopRightArea, aux.width >= size.width + 16 {
                let x = max(aux.minX + 6, min(aux.maxX - size.width - 8, aux.minX + 10))
                return CGPoint(x: floor(x), y: floor(aux.midY - size.height / 2))
            }
            return CGPoint(x: floor(vf.midX - size.width / 2), y: floor(vf.maxY - size.height - 8))
        }
    }
}

// MARK: - 4. Line-Delimited JSON Protocol + Stdin & UDS Transport

private let stdoutLock = NSLock()

private func encodeJSONLine(_ obj: [String: Any]) -> Data {
    if var data = try? JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys]) {
        data.append(0x0A); return data
    }
    return Data("{\"ok\":false,\"error\":\"encode_failed\"}\n".utf8)
}

private func writeAll(fd: Int32, data: Data) {
    data.withUnsafeBytes { raw in
        guard let base = raw.baseAddress else { return }
        var sent = 0
        while sent < data.count {
            let n = Darwin.write(fd, base.advanced(by: sent), data.count - sent)
            if n < 0 {
                if errno == EINTR { continue }
                if errno == EAGAIN || errno == EWOULDBLOCK {
                    var pfd = pollfd(fd: fd, events: Int16(POLLOUT), revents: 0)
                    if Darwin.poll(&pfd, 1, 200) > 0 && (pfd.revents & Int16(POLLOUT)) != 0 {
                        continue
                    }
                }
                break
            }
            if n == 0 { break }
            sent += n
        }
    }
}

func writeStdoutLine(_ obj: [String: Any]) {
    let data = encodeJSONLine(obj)
    stdoutLock.lock(); writeAll(fd: STDOUT_FILENO, data: data); stdoutLock.unlock()
}

private func readLines(fd: Int32, onLine: (Data) -> Void) {
    var accum = Data()
    var discardingOversized = false
    var chunk = [UInt8](repeating: 0, count: 4096)
    while true {
        let n = Darwin.read(fd, &chunk, chunk.count)
        if n < 0 {
            if errno == EINTR { continue }
            break
        }
        if n == 0 { break }
        let slice = Data(chunk[0..<n])
        if discardingOversized {
            if let nl = slice.firstIndex(of: 0x0A) {
                discardingOversized = false
                let tailStart = slice.index(after: nl)
                if tailStart < slice.endIndex { accum.append(slice[tailStart...]) }
            } else {
                continue
            }
        } else {
            accum.append(slice)
        }
        while let nl = accum.firstIndex(of: 0x0A) {
            let line = Data(accum[..<nl])
            accum.removeSubrange(...nl)
            if !line.isEmpty { onLine(line) }
        }
        if accum.count > 65536 {
            accum.removeAll(keepingCapacity: false)
            discardingOversized = true
        }
    }
}

private let shutdownLock = NSLock()
private var isShuttingDown = false

private func shutdownCompanion(udsServer: UnixCommandServer?) {
    shutdownLock.lock()
    if isShuttingDown {
        shutdownLock.unlock()
        return
    }
    isShuttingDown = true
    shutdownLock.unlock()

    NativePianoSampler.shared.stopImmediate()
    udsServer?.stop()
    if Thread.isMainThread {
        OasisRelayPanel.shared.hideAndRelease()
        OasisDesktopPetPanel.shared.hideAndRelease()
    } else {
        let done = DispatchSemaphore(value: 0)
        DispatchQueue.main.async {
            OasisRelayPanel.shared.hideAndRelease()
            OasisDesktopPetPanel.shared.hideAndRelease()
            done.signal()
        }
        _ = done.wait(timeout: .now() + .milliseconds(350))
    }
    exit(0)
}

private func handleCommandLine(_ line: Data, udsServer: UnixCommandServer?) -> [String: Any] {
    guard let obj = (try? JSONSerialization.jsonObject(with: line)) as? [String: Any] else {
        return ["ok": false, "error": "invalid_json_or_missing_cmd"]
    }
    guard let cmd = obj["cmd"] as? String else {
        var err: [String: Any] = ["ok": false, "error": "invalid_json_or_missing_cmd"]
        if let reqId = obj["id"] { err["id"] = reqId }
        return err
    }
    var reply: [String: Any] = ["ok": true, "cmd": cmd]
    if let reqId = obj["id"] { reply["id"] = reqId }

    switch cmd {
    case "ping":
        reply["version"] = companionVersion
    case "probe":
        reply["version"] = companionVersion
        reply["soundBankAvailable"] = NativePianoSampler.shared.canLoadSystemGrandPianoSoundBank()
        reply["audioEngineInitialized"] = NativePianoSampler.shared.audioEngineInitialized
        reply.merge(queryScreenMirrorDict()) { _, new in new }
    case "pianoNotes":
        var parsed: [[Int]] = []
        if let rows = obj["notes"] as? [[Any]] {
            for row in rows {
                let fields = row.prefix(4)
                let ints = fields.compactMap { DesktopPetState.parseFiniteDouble($0).flatMap { Int(exactly: $0.rounded()) } }
                if ints.count >= 2 && ints.count == fields.count { parsed.append(ints) }
                if parsed.count == 16 { break }
            }
        }
        NativePianoSampler.shared.playNotes(parsed, volume: DesktopPetState.parseFiniteDouble(obj["volume"]).map { Float($0) })
        // The wire protocol counts accepted notes, including silent chords.
        reply["scheduled"] = parsed.count
    case "stopAudio":
        NativePianoSampler.shared.stopImmediate()
    case "notify":
        dispatchNativeNotification(
            title: (obj["title"] as? String) ?? "Oasis",
            body: (obj["body"] as? String) ?? "",
            sound: obj["sound"] as? String
        )
    case "screenMirrorStatus":
        reply.merge(queryScreenMirrorDict()) { _, new in new }
    case "relay":
        let relayCtxPct: Int? = {
            if let n = obj["ctxPct"] as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID() {
                let d = n.doubleValue
                if d.isFinite { return Int(max(0.0, min(100.0, d)).rounded()) }
            }
            return nil
        }()
        let next = RelayState(
            visible: (obj["visible"] as? Bool) ?? false,
            mood: (obj["mood"] as? String) ?? "idle",
            label: (obj["label"] as? String) ?? "Oasis",
            ctxPct: relayCtxPct,
            anchor: (obj["anchor"] as? String) ?? "notch"
        )
        DispatchQueue.main.async { OasisRelayPanel.shared.apply(next) }
        reply["visible"] = next.visible
    case "pet.update":
        reply["visible"] = OasisDesktopPetPanel.shared.handleUpdateCommand(obj)
    case "pet.event":
        reply["handled"] = OasisDesktopPetPanel.shared.handleEventCommand(obj)
    case "pet.hide":
        OasisDesktopPetPanel.shared.handleHideCommand()
        reply["visible"] = false
    case "quit":
        DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + .milliseconds(20)) {
            shutdownCompanion(udsServer: udsServer)
        }
    default:
        reply["ok"] = false; reply["error"] = "unknown_cmd"
    }
    return reply
}

final class UnixCommandServer: @unchecked Sendable {
    private let path: String
    private var listenFD: Int32 = -1
    private var acceptSource: DispatchSourceRead?
    private let queue = DispatchQueue(label: "io.agy.oasis.audio-uds", qos: .userInitiated)
    private let clientSlots = DispatchSemaphore(value: 16)

    init(path: String) { self.path = path }

    func start() -> Bool {
        var addr = sockaddr_un()
        let pathBytes = Array(path.utf8)
        guard !pathBytes.isEmpty, pathBytes.count < MemoryLayout.size(ofValue: addr.sun_path) else { return false }
        let parent = (path as NSString).deletingLastPathComponent
        if !parent.isEmpty {
            try? FileManager.default.createDirectory(
                atPath: parent,
                withIntermediateDirectories: true,
                attributes: [.posixPermissions: 0o700]
            )
        }
        _ = Darwin.unlink(path)

        let fd = Darwin.socket(AF_UNIX, SOCK_STREAM, 0)
        guard fd >= 0 else { return false }
        addr.sun_family = sa_family_t(AF_UNIX)
        addr.sun_len = UInt8(MemoryLayout<sockaddr_un>.size)
        withUnsafeMutableBytes(of: &addr.sun_path) { buf in
            for i in 0..<pathBytes.count { buf[i] = pathBytes[i] }
            buf[pathBytes.count] = 0
        }
        let prevMask = Darwin.umask(0o077)
        let bound = withUnsafePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                Darwin.bind(fd, $0, socklen_t(MemoryLayout<sockaddr_un>.size)) == 0
            }
        }
        _ = Darwin.umask(prevMask)
        guard bound, Darwin.listen(fd, 8) == 0 else { Darwin.close(fd); return false }
        _ = Darwin.chmod(path, 0o600)
        let flags = Darwin.fcntl(fd, F_GETFL, 0)
        if flags >= 0 { _ = Darwin.fcntl(fd, F_SETFL, flags | O_NONBLOCK) }
        listenFD = fd
        let src = DispatchSource.makeReadSource(fileDescriptor: fd, queue: queue)
        src.setEventHandler { [weak self] in self?.acceptPending() }
        src.setCancelHandler { [fd] in Darwin.close(fd) }
        acceptSource = src
        src.resume()
        return true
    }

    func stop() {
        queue.sync {
            acceptSource?.cancel()
            acceptSource = nil
            listenFD = -1
        }
        _ = Darwin.unlink(path)
    }

    private func acceptPending() {
        while true {
            let cfd = Darwin.accept(listenFD, nil, nil)
            if cfd < 0 { break }
            guard clientSlots.wait(timeout: .now()) == .success else {
                Darwin.close(cfd)
                continue
            }
            let cf = Darwin.fcntl(cfd, F_GETFL, 0)
            if cf >= 0 { _ = Darwin.fcntl(cfd, F_SETFL, cf & ~O_NONBLOCK) }
            var noSigPipe: Int32 = 1
            _ = Darwin.setsockopt(cfd, SOL_SOCKET, SO_NOSIGPIPE, &noSigPipe, socklen_t(MemoryLayout<Int32>.size))
            var rcvTimeout = timeval(tv_sec: 10, tv_usec: 0)
            _ = Darwin.setsockopt(cfd, SOL_SOCKET, SO_RCVTIMEO, &rcvTimeout, socklen_t(MemoryLayout<timeval>.size))
            var sndTimeout = timeval(tv_sec: 5, tv_usec: 0)
            _ = Darwin.setsockopt(cfd, SOL_SOCKET, SO_SNDTIMEO, &sndTimeout, socklen_t(MemoryLayout<timeval>.size))
            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                defer {
                    Darwin.close(cfd)
                    self?.clientSlots.signal()
                }
                guard let self else { return }
                readLines(fd: cfd) { line in
                    writeAll(fd: cfd, data: encodeJSONLine(handleCommandLine(line, udsServer: self)))
                }
            }
        }
    }
}

// MARK: - 5. Entrypoint

private func parseSocketArg() -> String? {
    let args = CommandLine.arguments
    for i in 0..<args.count where args[i] == "--socket" && i + 1 < args.count { return args[i + 1] }
    if let env = ProcessInfo.processInfo.environment["AGY_OASIS_AUDIO_SOCK"], !env.isEmpty { return env }
    return nil
}

@main
enum OasisAudioCompanionMain {
    private static var udsServer: UnixCommandServer?
    private static var sigIntSource: DispatchSourceSignal?
    private static var sigTermSource: DispatchSourceSignal?

    static func main() {
        signal(SIGPIPE, SIG_IGN)

        if CommandLine.arguments.contains("--probe") {
            var out: [String: Any] = [
                "ok": true, "version": companionVersion,
                "soundBankAvailable": NativePianoSampler.shared.canLoadSystemGrandPianoSoundBank(),
                "hitMaskSelfTest": PetAlphaHitMaskCache.runSelfTest(),
            ]
            out.merge(queryScreenMirrorDict()) { _, new in new }
            writeStdoutLine(out)
            exit(0)
        }

        if let sockPath = parseSocketArg() {
            let srv = UnixCommandServer(path: sockPath)
            if srv.start() { udsServer = srv }
        }
        let activeUds = udsServer

        signal(SIGINT, SIG_IGN); signal(SIGTERM, SIG_IGN)
        let intSrc = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
        intSrc.setEventHandler { shutdownCompanion(udsServer: activeUds) }; intSrc.resume()
        sigIntSource = intSrc

        let termSrc = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
        termSrc.setEventHandler { shutdownCompanion(udsServer: activeUds) }; termSrc.resume()
        sigTermSource = termSrc

        if !CommandLine.arguments.contains("--no-stdin") {
            DispatchQueue.global(qos: .userInitiated).async {
                readLines(fd: STDIN_FILENO) { line in
                    writeStdoutLine(handleCommandLine(line, udsServer: activeUds))
                }
                shutdownCompanion(udsServer: activeUds)
            }
        }

        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.run()
    }
}
