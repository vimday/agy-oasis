// Encode straight RGBA frames at 30 fps as a local HEVC-with-alpha pet clip (640×640 default, or --size WxH up to 1280×720).
// macOS 13+, Xcode Command Line Tools. The optional AAC track must match the video within a frame.
// swift -target "$(uname -m)-apple-macosx13.0" scripts/encode-pet-clip.swift [--size WxH] frames.rgba output.mov [voice.m4a]
import AVFoundation
import Accelerate
import VideoToolbox

private let fps: CMTimeScale = 30
private struct Failure: LocalizedError {
    let errorDescription: String?
    init(_ description: String) { errorDescription = description }
}

private func pixelBuffer(_ frame: Data, width: Int, height: Int, in pool: CVPixelBufferPool) throws -> CVPixelBuffer {
    var created: CVPixelBuffer?
    guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &created) == kCVReturnSuccess,
          let buffer = created, CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess
    else { throw Failure("Could not allocate a BGRA frame.") }
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    CVBufferSetAttachment(buffer, kCVImageBufferAlphaChannelModeKey,
                          kCVImageBufferAlphaChannelMode_StraightAlpha, .shouldPropagate)
    let status = frame.withUnsafeBytes { bytes -> vImage_Error in
        var rgba = vImage_Buffer(data: UnsafeMutableRawPointer(mutating: bytes.baseAddress),
                                 height: vImagePixelCount(height), width: vImagePixelCount(width), rowBytes: width * 4)
        var bgra = vImage_Buffer(data: CVPixelBufferGetBaseAddress(buffer),
                                 height: vImagePixelCount(height), width: vImagePixelCount(width), rowBytes: CVPixelBufferGetBytesPerRow(buffer))
        return vImagePermuteChannels_ARGB8888(&rgba, &bgra, [2, 1, 0, 3], vImage_Flags(kvImageNoFlags))
    }
    guard status == kvImageNoError else { throw Failure("Frame conversion failed.") }
    return buffer
}

// Pass AAC packets and their presentation times through unmodified.
private struct Voice {
    let reader: AVAssetReader
    let source: AVAssetReaderTrackOutput
    let input: AVAssetWriterInput

    init(_ url: URL, duration: CMTime, writer: AVAssetWriter) async throws {
        let asset = AVURLAsset(url: url, options: [
            AVURLAssetReferenceRestrictionsKey: AVAssetReferenceRestrictions.forbidAll.rawValue,
            AVURLAssetShouldSupportAliasDataReferencesKey: false
        ])
        guard let track = try await asset.loadTracks(withMediaType: .audio).first,
              let format = try await track.load(.formatDescriptions).first,
              CMFormatDescriptionGetMediaSubType(format) == kAudioFormatMPEG4AAC
        else { throw Failure("Expected an AAC track in the voice file.") }
        let range = try await track.load(.timeRange)
        guard abs(range.start.seconds) < 1.0 / Double(fps),
              abs(range.duration.seconds - duration.seconds) <= 1.0 / Double(fps)
        else { throw Failure("Pad or trim the audio to \(duration.seconds) s before encoding.") }
        reader = try AVAssetReader(asset: asset)
        source = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
        input = AVAssetWriterInput(mediaType: .audio, outputSettings: nil, sourceFormatHint: format)
        guard reader.canAdd(source), writer.canAdd(input) else { throw Failure("Cannot pass through AAC.") }
        reader.add(source)
        writer.add(input)
        guard reader.startReading() else { throw reader.error ?? Failure("Cannot read AAC.") }
    }
}

private func requireRegularFile(_ url: URL, label: String) throws {
    guard let attrs = try? FileManager.default.attributesOfItem(atPath: url.path),
          attrs[.type] as? FileAttributeType == .typeRegular else {
        throw Failure("\(label) must be a readable regular file (symlinks are not allowed).")
    }
}

private func encode(_ rgba: URL, width: Int, height: Int, bitRate: Int?, alphaQuality: Double, to output: URL, voiceURL: URL?) async throws {
    try requireRegularFile(rgba, label: "Input RGBA file")
    if let voiceURL { try requireRegularFile(voiceURL, label: "Voice audio file") }
    let frameBytes = width * height * 4
    let file = try FileHandle(forReadingFrom: rgba)
    defer { try? file.close() }
    let bytes = try file.seekToEnd()
    try file.seek(toOffset: 0)
    let frames = Int64(bytes / UInt64(frameBytes))
    guard (15...450).contains(frames), bytes % UInt64(frameBytes) == 0 else {
        throw Failure("Input must contain 15–450 complete \(width)×\(height) RGBA frames (0.5–15 s at 30 fps).")
    }
    let duration = CMTime(value: frames, timescale: fps)
    let writer = try AVAssetWriter(outputURL: output, fileType: .mov)
    let settings: [String: Any] = [
        AVVideoCodecKey: AVVideoCodecType.hevcWithAlpha, AVVideoWidthKey: width, AVVideoHeightKey: height,
        AVVideoCompressionPropertiesKey: [
            AVVideoAverageBitRateKey: bitRate ?? (width > 720 ? 6_500_000 : 5_500_000), AVVideoExpectedSourceFrameRateKey: fps,
            AVVideoMaxKeyFrameIntervalKey: fps, AVVideoAllowFrameReorderingKey: false,
            kVTCompressionPropertyKey_TargetQualityForAlpha as String: alphaQuality,
            kVTCompressionPropertyKey_AlphaChannelMode as String: kVTAlphaChannelMode_StraightAlpha
        ] as [String: Any],
        AVVideoColorPropertiesKey: [
            AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
            AVVideoTransferFunctionKey: kCVImageBufferTransferFunction_sRGB,
            AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2
        ]
    ]
    guard writer.canApply(outputSettings: settings, forMediaType: .video) else {
        throw Failure("HEVC with alpha is unavailable.")
    }
    let video = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
        kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferIOSurfacePropertiesKey as String: [:]
    ])
    guard writer.canAdd(video) else { throw Failure("Cannot add video track.") }
    writer.add(video)
    var voice: Voice?
    if let voiceURL { voice = try await Voice(voiceURL, duration: duration, writer: writer) }
    guard writer.startWriting() else { throw writer.error ?? Failure("Cannot start writing.") }
    writer.startSession(atSourceTime: .zero)
    guard let pool = adaptor.pixelBufferPool else { throw Failure("No video buffer pool.") }
    // Feed both tracks so neither blocks while the writer interleaves them.
    var index: Int64 = 0
    var deadline = Date().addingTimeInterval(15)
    while index < frames || voice != nil {
        guard writer.status == .writing else { throw writer.error ?? Failure("Encoding stopped.") }
        var advanced = false
        if let audio = voice, audio.input.isReadyForMoreMediaData {
            if let sample = audio.source.copyNextSampleBuffer() {
                guard audio.input.append(sample) else { throw writer.error ?? Failure("Cannot append AAC.") }
            } else {
                guard audio.reader.status == .completed else { throw audio.reader.error ?? Failure("AAC read failed.") }
                audio.input.markAsFinished()
                voice = nil
            }
            advanced = true
        }
        if index < frames && video.isReadyForMoreMediaData {
            try autoreleasepool {
                guard let frame = try file.read(upToCount: frameBytes), frame.count == frameBytes else {
                    throw Failure("Truncated RGBA stream.")
                }
                let time = CMTime(value: index, timescale: fps)
                guard adaptor.append(try pixelBuffer(frame, width: width, height: height, in: pool), withPresentationTime: time) else {
                    throw writer.error ?? Failure("Cannot encode frame \(index).")
                }
            }
            index += 1
            if index == frames { video.markAsFinished() }
            advanced = true
        }
        if advanced { deadline = Date().addingTimeInterval(15) }
        else if Date() > deadline { throw Failure("Encoder stalled.") }
        else { try await Task.sleep(nanoseconds: 2_000_000) }
    }
    writer.endSession(atSourceTime: duration)
    await writer.finishWriting()
    guard writer.status == .completed else { throw writer.error ?? Failure("Failed to finish.") }
    let result = AVURLAsset(url: output)
    guard let track = try await result.loadTracks(withMediaType: .video).first,
          try await track.load(.mediaCharacteristics).contains(.containsAlphaChannel),
          abs(try await track.load(.timeRange).duration.seconds - duration.seconds) < 0.001
    else { throw Failure("Missing alpha channel or incorrect video duration.") }
    if voiceURL != nil {
        guard let audio = try await result.loadTracks(withMediaType: .audio).first,
              abs(try await audio.load(.timeRange).duration.seconds - duration.seconds) <= 1.0 / Double(fps)
        else { throw Failure("Missing audio or mismatched audio duration.") }
    }
}

do {
    var width = 640, height = 640
    var bitRate: Int? = nil
    var alphaQuality: Double = 1.0
    var pos: [String] = []
    var i = 1
    let argv = CommandLine.arguments
    while i < argv.count {
        if argv[i] == "--size" {
            guard i + 1 < argv.count else { throw Failure("--size requires a WxH value.") }
            let parts = argv[i + 1].lowercased().split(separator: "x").compactMap { Int($0) }
            let aspect = parts.count == 2 && parts[1] > 0 ? Double(parts[0]) / Double(parts[1]) : 0
            guard parts.count == 2, (320...1280).contains(parts[0]), (320...720).contains(parts[1]),
                  parts[0] % 2 == 0, parts[1] % 2 == 0, (0.8...2.0).contains(aspect) else {
                throw Failure("--size must be even WxH in 320..1280 × 320..720 with aspect 0.8..2.0.")
            }
            width = parts[0]; height = parts[1]; i += 2; continue
        }
        if argv[i] == "--bitrate" {
            guard i + 1 < argv.count, let br = Int(argv[i + 1]), (600_000...16_000_000).contains(br) else {
                throw Failure("--bitrate requires bps in 600000..16000000.")
            }
            bitRate = br; i += 2; continue
        }
        if argv[i] == "--alpha-quality" {
            guard i + 1 < argv.count, let aq = Double(argv[i + 1]), (0.5...1.0).contains(aq) else {
                throw Failure("--alpha-quality requires a value in 0.5..1.0.")
            }
            alphaQuality = aq; i += 2; continue
        }
        pos.append(argv[i]); i += 1
    }
    guard (2...3).contains(pos.count), pos[1].lowercased().hasSuffix(".mov") else {
        throw Failure("Usage: swift scripts/encode-pet-clip.swift [--size WxH] [--bitrate BPS] [--alpha-quality 0.5..1.0] frames.rgba output.mov [voice.m4a]")
    }
    let destination = URL(fileURLWithPath: pos[1])
    guard (try? FileManager.default.attributesOfItem(atPath: destination.path)) == nil else {
        throw Failure("Output already exists. Choose a new .mov file.")
    }
    let temp = destination.deletingLastPathComponent().appendingPathComponent(".\(UUID().uuidString).mov")
    defer { try? FileManager.default.removeItem(at: temp) }
    try await encode(URL(fileURLWithPath: pos[0]), width: width, height: height, bitRate: bitRate, alphaQuality: alphaQuality, to: temp,
                     voiceURL: pos.count == 3 ? URL(fileURLWithPath: pos[2]) : nil)
    try FileManager.default.moveItem(at: temp, to: destination)
    print("Verified \(destination.lastPathComponent) · \(width)×\(height) HEVC with alpha\(pos.count == 3 ? " + AAC" : "")")
} catch {
    let details = [error.localizedDescription, (error as NSError).localizedFailureReason].compactMap { $0 }
    FileHandle.standardError.write(Data((details.joined(separator: " ") + "\n").utf8))
    exit(1)
}
