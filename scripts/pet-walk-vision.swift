// Offline person and foreground segmentation for import-pet-walk.mjs.
import Accelerate
import CoreGraphics
import CoreVideo
import Foundation
import Vision

struct SegmentationError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

@available(macOS 12.0, *)
func makeSegmenter(foreground: Bool) throws -> (CGImage) throws -> CVPixelBuffer {
    if foreground {
        #if compiler(>=5.9)
        guard #available(macOS 14.0, *) else {
            throw SegmentationError(message: "--foreground requires macOS 14 or newer.")
        }
        let request = VNGenerateForegroundInstanceMaskRequest()
        return { frame in
            let handler = VNImageRequestHandler(cgImage: frame, orientation: .up)
            try handler.perform([request])
            guard let observation = request.results?.first, !observation.allInstances.isEmpty else {
                throw SegmentationError(message: "No foreground subject found.")
            }
            return try observation.generateScaledMaskForImage(forInstances: observation.allInstances,
                                                               from: handler)
        }
        #else
        throw SegmentationError(message: "--foreground requires the macOS 14 SDK or newer.")
        #endif
    }

    let request = VNGeneratePersonSegmentationRequest()
    request.qualityLevel = .accurate
    request.outputPixelFormat = kCVPixelFormatType_OneComponent8
    let handler = VNSequenceRequestHandler()
    return { frame in
        try handler.perform([request], on: frame, orientation: .up)
        guard let mask = request.results?.first?.pixelBuffer else {
            throw SegmentationError(message: "No person found.")
        }
        return mask
    }
}

@available(macOS 12.0, *)
func segment(_ input: URL, _ width: Int, _ height: Int, _ output: URL, foreground: Bool) throws {
    let reader = try FileHandle(forReadingFrom: input)
    defer { try? reader.close() }
    try Data().write(to: output, options: .withoutOverwriting)
    let writer = try FileHandle(forWritingTo: output)
    defer { try? writer.close() }

    let predict = try makeSegmenter(foreground: foreground)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bitmapInfo = CGBitmapInfo(rawValue: CGBitmapInfo.byteOrder32Big.rawValue |
        CGImageAlphaInfo.noneSkipLast.rawValue)
    let count = width * height

    for _ in 0..<36 {
        try autoreleasepool {
            guard let rgba = try reader.read(upToCount: count * 4), rgba.count == count * 4,
                  let provider = CGDataProvider(data: rgba as CFData),
                  let frame = CGImage(width: width, height: height, bitsPerComponent: 8,
                      bitsPerPixel: 32, bytesPerRow: width * 4, space: colorSpace,
                      bitmapInfo: bitmapInfo, provider: provider, decode: nil,
                      shouldInterpolate: true, intent: .defaultIntent) else {
                throw SegmentationError(message: "Incomplete input for Vision.")
            }

            let mask = try predict(frame)
            guard CVPixelBufferLockBaseAddress(mask, .readOnly) == kCVReturnSuccess else {
                throw SegmentationError(message: "Could not read the Vision mask.")
            }
            defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
            var src = vImage_Buffer(data: CVPixelBufferGetBaseAddress(mask),
                height: vImagePixelCount(CVPixelBufferGetHeight(mask)),
                width: vImagePixelCount(CVPixelBufferGetWidth(mask)),
                rowBytes: CVPixelBufferGetBytesPerRow(mask))
            var matte = Data(count: count)
            let status = matte.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) -> vImage_Error in
                var dst = vImage_Buffer(data: bytes.baseAddress, height: vImagePixelCount(height),
                    width: vImagePixelCount(width), rowBytes: width)
                switch CVPixelBufferGetPixelFormatType(mask) {
                case kCVPixelFormatType_OneComponent8:
                    return vImageScale_Planar8(&src, &dst, nil, vImage_Flags(kvImageHighQualityResampling))
                case kCVPixelFormatType_OneComponent32Float where src.width == dst.width && src.height == dst.height:
                    return vImageConvert_PlanarFtoPlanar8(&src, &dst, 1, 0, vImage_Flags(kvImageNoFlags))
                default:
                    return kvImageInvalidParameter
                }
            }
            guard status == kvImageNoError else {
                throw SegmentationError(message: "Unable to resize the Vision mask.")
            }
            try writer.write(contentsOf: matte)
        }
    }
}

do {
    let args = CommandLine.arguments
    guard #available(macOS 12.0, *), args.count == 6, ["person", "foreground"].contains(args[5]),
          let width = Int(args[2]), let height = Int(args[3]),
          (1...1024).contains(width), (1...1024).contains(height) else {
        throw SegmentationError(message: "Use import-pet-walk.mjs on macOS 12 or newer.")
    }
    try segment(URL(fileURLWithPath: args[1]), width, height, URL(fileURLWithPath: args[4]),
                foreground: args[5] == "foreground")
} catch {
    FileHandle.standardError.write(Data((error.localizedDescription + "\n").utf8))
    exit(1)
}
