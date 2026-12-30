import CoreGraphics
import Foundation
import ImageIO

/// A row-major action clip. Rendering and hit testing share one decoded
/// image and the same whole-frame selection, including the final pose.
struct PetWalkClip {
    private struct Layout {
        let columns: Int
        let rows: Int
        let fps: Double

        init?(_ character: String, action: String, width: Int, height: Int) {
            if action.hasPrefix("greet") {
                guard width == 2304, height == 2048 else { return nil }
                columns = 9; rows = 8; fps = 24
                return
            }
            if action == "wake" {
                guard character == "pup" || character == "golden", width == 1920, height == 1920 else { return nil }
                columns = 6; rows = 6; fps = 15
                return
            }
            // Exact frame sizes distinguish the longer takes from imported strips.
            switch (character, width, height) {
            case (_, 3168, 2816) where DesktopPetState.isAiPersona(character):
                columns = 9; rows = 8; fps = 24; return
            case ("pup", 2880, 2560), ("golden", 2880, 2560), ("whale", 2880, 2560),
                 ("rocky", 2880, 2560), ("joi", 2880, 2560): columns = 9; rows = 8; fps = 24; return
            case ("joi", 3168, 2816): columns = 9; rows = 8; fps = 24; return
            case ("pup", 2560, 1920): columns = 8; rows = 6; fps = 24; return
            case ("joi", 3640, 2520): columns = 13; rows = 9; fps = 24; return
            case ("joi", 3200, 2560): columns = 10; rows = 8; fps = 24; return
            default: break
            }
            switch character {
            case "pup": columns = 4; rows = 3; fps = 12
            case "golden", "whale": columns = 9; rows = 8; fps = 24
            case "joi", "rocky": columns = 6; rows = 6; fps = 24
            default: return nil
            }
        }
    }

    private let action: String
    let bundled: Bool
    private let layout: Layout
    private let image: CGImage
    private let key: String
    private var decodedBytes: Int { image.bytesPerRow * image.height }
    var frameCount: Int { layout.columns * layout.rows }
    var fps: Double { layout.fps }
    var duration: Double { Double(frameCount) / fps }

    func slice(progress: Double, flip: Bool) -> PetAtlasFrameSlice {
        let t = progress.isNaN ? 0 : min(1, max(0, progress))
        let frame = min(frameCount - 1, Int(t * Double(frameCount) + 1e-7))
        let col = frame % layout.columns, row = frame / layout.columns
        let side = image.width / layout.columns
        let width = 1 / Float(layout.columns), height = 1 / Float(layout.rows)
        let uv = SIMD4(Float(col) * width, Float(row) * height, width, height)
        return PetAtlasFrameSlice(
            bundleKey: key, image: image, frameRect: uv, nextFrameRect: uv, frameBlend: 0,
            flipX: flip, flipScale: flip ? -1 : 1, isCrisp: true, physicsMode: 4,
            stateKey: action, fps: fps, isMultiFrame: true,
            pixelCropRect: CGRect(x: col * side, y: row * side, width: side, height: side)
        )
    }

    private static var store = Store()

    private static let joiVariants: Set<String> = ["rain", "noir", "sync", "billboard", "cyber"]
    var clipKey: String { key }

    static func load(_ character: String, pose: String = "") -> PetWalkClip? {
        let now = ProcessInfo.processInfo.systemUptime
        if character == "whale" && !pose.isEmpty && pose != "idle" {
            if pose == "chibi",
               let chibi = store.load("whale", now: now, action: "walk_chibi"),
               !chibi.bundled || PetArtCache.isBundled("whale", pose: "chibi") { return chibi }
            return store.load("whale", now: now)
        }
        if character == "joi" && !pose.isEmpty && pose != "coat" {
            if joiVariants.contains(pose),
               let variant = store.load("joi", now: now, action: "walk_\(pose)"),
               !variant.bundled || PetArtCache.isBundled("joi", pose: pose) {
                return variant
            }
            return nil
        }
        return store.load(character, now: now)
    }

    // Only the walking actor changes. The stored outfit, greeting and other
    // interactions still belong to the selected portrait.
    static func forMotion(_ character: String, pose: String) -> PetWalkClip? {
        if let own = load(character, pose: pose) { return own }
        guard character == "joi", ["rain", "noir", "sync", "error"].contains(pose),
              PetArtCache.isBundled("joi", pose: pose), PetArtCache.isBundled("joi", pose: "coat"),
              let coat = load("joi"), coat.bundled else { return nil }
        return coat
    }

    var walkingPose: String {
        action.hasPrefix("walk_") ? String(action.dropFirst(5)) : "coat"
    }

    static func waking(_ character: String) -> PetWalkClip? {
        guard PetArtCache.usesBuiltInDog(character), PetArtCache.isBundled(character, pose: "sleep") else { return nil }
        return store.load(character, now: ProcessInfo.processInfo.systemUptime, action: "wake")
    }

    static func greeting(_ character: String, pose: String) -> PetWalkClip? {
        let base = DesktopPetState.defaultPose(for: character)
        let chibi = character == "whale" && pose == "chibi"
        let joiVar = character == "joi" && joiVariants.contains(pose)
        guard (pose == base || chibi || joiVar), PetArtCache.isBundled(character, pose: pose),
              PetArtCache.isBundled(character, pose: base) else { return nil }
        let action = chibi ? "greet_chibi" : joiVar ? "greet_\(pose)" : "greet"
        return store.load(character, now: ProcessInfo.processInfo.systemUptime, action: action)
    }

    static func releaseAll() { store = Store() }

    // Only known layouts can enter this cache. Cache misses as well as
    // hits, including rejected files, until the file signature changes.
    struct Store {
        private struct Source: Equatable {
            let url: URL
            let modified: Date
            let size: Int
        }

        private struct Entry {
            let sources: [Source]
            let clip: PetWalkClip?
            var checkAfter: TimeInterval
            var lastUsed: TimeInterval
        }

        private let userRoot: URL
        private let bundledRoots: [URL]
        private var entries: [String: Entry] = [:]
        private static let maxFileBytes = 16 * 1024 * 1024
        private static let maxDecodedBytes = 72 * 1024 * 1024

        init(userRoot: URL, bundledRoots: [URL]) {
            self.userRoot = userRoot
            self.bundledRoots = bundledRoots
        }

        init() {
            let home = ProcessInfo.processInfo.environment["AGY_OASIS_HOME"]?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let base = home.isEmpty ? NSHomeDirectory() + "/.gemini/oasis" : home
            let exe = URL(fileURLWithPath: CommandLine.arguments[0]).resolvingSymlinksInPath()
            let bin = exe.deletingLastPathComponent()
            self.init(userRoot: URL(fileURLWithPath: base).appendingPathComponent("pet-art"),
                      bundledRoots: [bin.appendingPathComponent("../assets/pet").standardizedFileURL,
                                     bin.appendingPathComponent("../../../plugin/assets/pet").standardizedFileURL])
        }

        mutating func load(_ character: String, now: TimeInterval, action: String = "walk") -> PetWalkClip? {
            switch action {
            case "walk" where ["pup", "golden", "whale", "joi", "rocky"].contains(character) || DesktopPetState.isAiPersona(character),
                 "walk_chibi" where character == "whale",
                 "wake" where ["pup", "golden"].contains(character),
                 "greet" where ["pup", "golden", "whale", "rocky", "joi", "tars"].contains(character) || DesktopPetState.isAiPersona(character),
                 "greet_chibi" where character == "whale": break
            case _ where character == "joi" && action.hasPrefix("walk_") && PetWalkClip.joiVariants.contains(String(action.dropFirst(5))): break
            case _ where character == "joi" && action.hasPrefix("greet_") && PetWalkClip.joiVariants.contains(String(action.dropFirst(6))): break
            default: return nil
            }
            let cacheKey = action + "/" + character
            if var hit = entries[cacheKey], now < hit.checkAfter {
                hit.lastUsed = now
                entries[cacheKey] = hit
                return hit.clip
            }
            let files = sources(for: character, action: action)
            if var hit = entries[cacheKey], hit.sources == files {
                hit.checkAfter = now + 2
                hit.lastUsed = now
                entries[cacheKey] = hit
                return hit.clip
            }
            entries.removeValue(forKey: cacheKey)
            var clip: PetWalkClip?
            for file in files {
                if let (layout, image) = Self.decode(file, character: character, action: action) {
                    let bundled = file.url.deletingLastPathComponent().standardizedFileURL.path !=
                        userRoot.appendingPathComponent(character).standardizedFileURL.path
                    clip = PetWalkClip(action: action, bundled: bundled, layout: layout, image: image, key: cacheKey + "/clip")
                    break
                }
            }
            if let clip {
                // Keep walk + greet sheets resident together (up to 72 MiB) and
                // evict oldest decoded sheets via LRU instead of flushing all.
                var used = entries.values.reduce(0) { $0 + ($1.clip?.decodedBytes ?? 0) }
                while used + clip.decodedBytes > Self.maxDecodedBytes,
                      let victim = entries.filter({ $0.value.clip != nil }).min(by: { $0.value.lastUsed < $1.value.lastUsed })?.key {
                    used -= entries[victim]?.clip?.decodedBytes ?? 0
                    entries.removeValue(forKey: victim)
                }
            }
            entries[cacheKey] = Entry(sources: files, clip: clip, checkAfter: now + 2, lastUsed: now)
            return clip
        }

        private func sources(for character: String, action: String) -> [Source] {
            let fm = FileManager.default
            func paths(_ stem: URL) -> [URL] { ["webp", "png"].map { stem.appendingPathExtension($0) } }
            let user = userRoot.appendingPathComponent(character)
            let candidates: [URL]
            func replaced(_ pose: String) -> Bool {
                paths(user.appendingPathComponent(pose)).contains { fm.fileExists(atPath: $0.path) }
            }
            let base = DesktopPetState.defaultPose(for: character)
            // Match the daemon: a user walk belongs only to its exact outfit.
            // Never put a bundled recording over a replacement portrait.
            let walking = action.hasPrefix("walk")
            if walking && replaced(action) {
                candidates = paths(user.appendingPathComponent(action))
            } else {
                guard !fm.fileExists(atPath: user.appendingPathComponent("oasis-pet.json").path),
                      !paths(user).contains(where: { fm.fileExists(atPath: $0.path) }), !replaced(base) else { return [] }
                if let split = action.firstIndex(of: "_"), replaced(String(action[action.index(after: split)...])) { return [] }
                if action == "wake" && replaced("sleep") { return [] }
                candidates = bundledRoots.flatMap { root in
                    let stem = root.appendingPathComponent(character + "/" + action)
                    return walking ? paths(stem) : [stem.appendingPathExtension("webp")]
                }
            }
            return candidates.compactMap { url in
                guard let attrs = try? fm.attributesOfItem(atPath: url.path),
                      attrs[.type] as? FileAttributeType == .typeRegular,
                      let size = attrs[.size] as? Int, size > 8, size <= Self.maxFileBytes,
                      let modified = attrs[.modificationDate] as? Date else { return nil }
                return Source(url: url, modified: modified, size: size)
            }
        }

        private static func decode(_ file: Source, character: String, action: String) -> (Layout, CGImage)? {
            guard let source = CGImageSourceCreateWithURL(file.url as CFURL, nil),
                  let type = CGImageSourceGetType(source) as String?,
                  type == "public.png" || type == "org.webmproject.webp",
                  CGImageSourceGetCount(source) == 1,
                  let info = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
                  let w = info[kCGImagePropertyPixelWidth] as? Int,
                  let h = info[kCGImagePropertyPixelHeight] as? Int,
                  (16...4096).contains(w), (16...4096).contains(h),
                  w * h * 4 <= maxDecodedBytes, (info[kCGImagePropertyDepth] as? Int ?? 8) <= 8,
                  let layout = Layout(character, action: action, width: w, height: h),
                  w % layout.columns == 0, h % layout.rows == 0,
                  w / layout.columns == h / layout.rows, (16...512).contains(w / layout.columns),
                  let image = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary),
                  CGImageSourceGetStatusAtIndex(source, 0) == .statusComplete,
                  image.width == w, image.height == h, image.bytesPerRow * h <= maxDecodedBytes,
                  validCells(image, layout: layout) else { return nil }
            return (layout, image)
        }

        // An alpha channel alone says nothing about blank frames or opaque
        // video backgrounds. Check a small thumbnail of every cell at decode.
        private static func validCells(_ image: CGImage, layout: Layout) -> Bool {
            let side = 24
            let w = side * layout.columns, h = side * layout.rows
            let format = CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
            guard let context = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8,
                                          bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: format),
                  let data = context.data?.assumingMemoryBound(to: UInt8.self) else { return false }
            context.interpolationQuality = .high
            context.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
            for row in 0..<layout.rows {
                for col in 0..<layout.columns {
                    var visible = 0, clear = 0
                    for y in 0..<side {
                        let offset = (row * side + y) * w + col * side
                        for x in 0..<side {
                            let alpha = data[(offset + x) * 4 + 3]
                            if alpha > 127 { visible += 1 }
                            if alpha < 16 { clear += 1 }
                        }
                    }
                    guard visible >= 4, clear >= side * side / 10 else { return false }
                }
            }
            return true
        }
    }
}

// Walkers need space inside a cell for the widest stride. Register the foot
// plane once for the whole take. Never refit an individual frame to its bounds.
struct PetClipFit {
    let scale: Float
    let x: Float
    let y: Float
    static let identity = PetClipFit(scale: 1, x: 0, y: 0)

    static func framing(_ slice: PetAtlasFrameSlice?) -> Self {
        // Greetings keep a 1/16 guard on each side for waving paws and ears.
        if slice?.isGreeting == true { return Self(scale: 1.125, x: 0, y: 0) }
        guard let slice, slice.bundleKey.hasPrefix("walk") else { return .identity }
        let sign = slice.flipScale
        if slice.image.width == 3168 && slice.image.height == 2816 && slice.pixelCropRect.width == 352 {
            return Self(scale: 1.125, x: 0, y: 0)
        }
        if slice.image.width == 3640 && slice.image.height == 2520 && slice.pixelCropRect.width == 280 {
            return Self(scale: 1.065, x: sign * -1 / 320, y: -3 / 320)
        }
        guard slice.pixelCropRect.width == 320 else { return .identity }
        switch (slice.image.width, slice.image.height) {
        case (2560, 1920): return Self(scale: 1.02, x: 0, y: -3 / 320)
        case (2880, 2560): return Self(scale: 1.125, x: 0, y: 0)
        case (3200, 2560): return Self(scale: 1.065, x: sign * -1 / 320, y: -3 / 320)
        default: return .identity
        }
    }
    // Metal pivots near the feet. The Core Graphics fallback uses the centre.
    var groundedY: Float { y + 0.45 * (scale - 1) }
}

extension PetAtlasFrameSlice {
    var isGreeting: Bool { bundleKey.hasPrefix("greet") }
    var isRecorded: Bool { isGreeting || bundleKey.hasPrefix("walk") || bundleKey.hasPrefix("wake/") }
}

extension PetWalkClip {
    var stride: Double? { action == "walk" && key.contains("/rocky/") && frameCount == 72 ? 0.84 : nil }
}
