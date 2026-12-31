import AppKit
import CoreGraphics
import Foundation
import ImageIO
import simd

// OasisDesktopPetAtlas.swift
// GPU Sprite-Sheet Atlas Manifest Parser, Separate 4096px/12MiB Atlas Cache, Custom Companion Discovery,
// and Unified 8-State Action Machine (idle, walk, working, waiting, happy, error, sleep, drag)
// with pixel-exact stride-locked walking (`floor(traveledPx / stridePx)`) and crisp/crossfade blending.

struct PetAtlasStateAnim {
    let row: Int
    let frames: Int
    let startCol: Int
    let fps: Double
    let mode: String       // "loop" | "pingpong" | "oneshot"
    let stridePx: Double
    let flipX: Bool?
}

struct PetAtlasManifest {
    let id: String
    let name: String
    let zhName: String?
    let atlasFile: String
    let cols: Int
    let rows: Int
    let frameWidth: Int
    let frameHeight: Int
    let facing: String     // "left" | "right"
    let defaultStridePx: Double
    let blendMode: String  // "crisp" | "crossfade"
    let physics: String    // "chibi" | "anime" | "realistic" | "rigid"
    let states: [String: PetAtlasStateAnim]
    let quipsEn: [String: [String]]
    let quipsZh: [String: [String]]

    func quip(for category: String, isChinese: Bool, counter: Int) -> String? {
        let key = category.lowercased()
        let fallbackKey: String = (key == "dance" || key == "done" || key == "bondup") ? "happy"
            : (key == "poke" || key == "headpat" || key == "bellytickle" || key == "rub") ? "click"
            : (key == "pickup" || key == "drag") ? "drag"
            : key
        if isChinese {
            let list = quipsZh[key] ?? quipsZh[fallbackKey]
            if let list, !list.isEmpty { return list[abs(counter) % list.count] }
        }
        let list = quipsEn[key] ?? quipsEn[fallbackKey]
        if let list, !list.isEmpty { return list[abs(counter) % list.count] }
        return nil
    }

    static func parse(_ raw: [String: Any], expectedSlug: String) -> PetAtlasManifest? {
        guard let atlas = raw["atlas"] as? String, !atlas.isEmpty,
              !atlas.contains("/"), !atlas.contains("\\"), !atlas.contains(".."),
              let cols = intField(raw["cols"]), cols >= 1, cols <= 32,
              let rows = intField(raw["rows"]), rows >= 1, rows <= 32,
              let fw = intField(raw["frameWidth"]), fw >= 8, fw <= 2048,
              let fh = intField(raw["frameHeight"]), fh >= 8, fh <= 2048,
              let rawStates = raw["states"] as? [String: Any], !rawStates.isEmpty else {
            return nil
        }
        let topStride = max(6.0, min(256.0, doubleField(raw["stridePx"]) ?? 18.0))
        let facing = ((raw["facing"] as? String)?.lowercased() == "left") ? "left" : "right"
        var states: [String: PetAtlasStateAnim] = [:]
        for (key, val) in rawStates {
            guard let dict = val as? [String: Any],
                  let row = intField(dict["row"]), row >= 0, row < rows,
                  let frames = intField(dict["frames"]), frames >= 1, frames <= cols else { continue }
            let startCol = max(0, min(cols - 1, intField(dict["startCol"]) ?? 0))
            let clampedFrames = max(1, min(frames, cols - startCol))
            let fps = max(1.0, min(30.0, doubleField(dict["fps"]) ?? 10.0))
            let rawMode = (dict["mode"] as? String)?.lowercased()
            let loopBool = (dict["loop"] as? Bool) ?? true
            let mode: String
            if rawMode == "pingpong" || rawMode == "oneshot" || rawMode == "loop" {
                mode = rawMode!
            } else {
                mode = loopBool ? "loop" : "oneshot"
            }
            let stridePx = max(6.0, min(256.0, doubleField(dict["stridePx"]) ?? topStride))
            let stateFlip = dict["flipX"] as? Bool
            states[key.lowercased()] = PetAtlasStateAnim(
                row: row, frames: clampedFrames, startCol: startCol, fps: fps, mode: mode, stridePx: stridePx, flipX: stateFlip
            )
        }
        guard !states.isEmpty else { return nil }
        var qEn: [String: [String]] = [:]
        var qZh: [String: [String]] = [:]
        if let rawQuips = raw["quips"] as? [String: Any] {
            for (k, v) in rawQuips {
                if k == "zh", let zhDict = v as? [String: Any] {
                    for (zk, zv) in zhDict {
                        if let arr = zv as? [String] {
                            let clean = arr.compactMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 64) }
                            if !clean.isEmpty { qZh[zk.lowercased()] = clean }
                        }
                    }
                } else if let arr = v as? [String] {
                    let clean = arr.compactMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 64) }
                    if !clean.isEmpty { qEn[k.lowercased()] = clean }
                }
            }
        }
        let id = ((raw["id"] as? String)?.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)).flatMap { $0.isEmpty ? nil : $0 } ?? expectedSlug
        let name = (raw["name"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 48) } ?? id
        let zhName = (raw["zhName"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 48) }
        let blendMode = ((raw["blendMode"] as? String)?.lowercased() == "crossfade") ? "crossfade" : "crisp"
        let rawPhys = (raw["physics"] as? String)?.lowercased() ?? "chibi"
        let physics = ["chibi", "anime", "realistic", "rigid"].contains(rawPhys) ? rawPhys : "chibi"
        return PetAtlasManifest(
            id: id, name: name, zhName: zhName, atlasFile: atlas,
            cols: cols, rows: rows, frameWidth: fw, frameHeight: fh,
            facing: facing, defaultStridePx: topStride,
            blendMode: blendMode, physics: physics, states: states,
            quipsEn: qEn, quipsZh: qZh
        )
    }

    private static func intField(_ raw: Any?) -> Int? {
        guard let d = DesktopPetState.parseFiniteDouble(raw) else { return nil }
        return Int(exactly: d.rounded())
    }

    private static func doubleField(_ raw: Any?) -> Double? {
        DesktopPetState.parseFiniteDouble(raw)
    }
}

struct PetAtlasBundle {
    let manifest: PetAtlasManifest
    let image: CGImage
    let key: String
    let hasLookDirections: Bool
    let hasReview: Bool

    init(manifest: PetAtlasManifest, image: CGImage, key: String) {
        self.manifest = manifest
        self.image = image
        self.key = key
        hasReview = manifest.states["review"].map { Self.visibleCells([$0], in: manifest, image: image) } ?? false
        if manifest.cols == 8, manifest.rows == 11, manifest.states["idle"] != nil,
           let first = manifest.states["look1"], first.row == 9,
           let second = manifest.states["look2"], second.row == 10,
           [first, second].allSatisfy({ $0.startCol == 0 && $0.frames == 8 && $0.flipX != true }) {
            hasLookDirections = Self.visibleCells([first, second], in: manifest, image: image)
        } else {
            hasLookDirections = false
        }
    }

    // A row's declared length can hide an empty cell in the middle. Check
    // coverage once on load, never crop or read back pixels during tracking.
    private static func visibleCells(_ strips: [PetAtlasStateAnim], in m: PetAtlasManifest, image: CGImage) -> Bool {
        guard image.width == m.frameWidth * m.cols, image.height == m.frameHeight * m.rows else { return false }
        let side = 16
        guard let ctx = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8,
                                  bytesPerRow: side * 4, space: CGColorSpaceCreateDeviceRGB(),
                                  bitmapInfo: CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue),
              let pixels = ctx.data?.assumingMemoryBound(to: UInt8.self) else { return false }
        ctx.setBlendMode(.copy)
        for strip in strips {
            for column in strip.startCol..<(strip.startCol + strip.frames) {
                let rect = CGRect(x: column * m.frameWidth, y: strip.row * m.frameHeight,
                                  width: m.frameWidth, height: m.frameHeight)
                guard let cell = image.cropping(to: rect) else { return false }
                ctx.draw(cell, in: CGRect(x: 0, y: 0, width: side, height: side))
                guard (0..<(side * side)).contains(where: { pixels[$0 * 4 + 3] >= 64 }) else { return false }
            }
        }
        return true
    }
}

struct PetAtlasFrameSlice {
    let bundleKey: String
    let image: CGImage
    let frameRect: SIMD4<Float>       // (u0, v0, uW, vH) in top-left normalized atlas UV
    let nextFrameRect: SIMD4<Float>   // (u0, v0, uW, vH)
    let frameBlend: Float             // 0.0 for crisp, [0,1] for crossfade or state transition blend
    let flipX: Bool
    let flipScale: Float              // +1 original, -1 reflected at full width
    let isCrisp: Bool
    let physicsMode: Int              // 0=pup, 1=golden, 2=whale, 3=joi, 4=rocky/rigid, 5=tars
    let stateKey: String
    let fps: Double
    let isMultiFrame: Bool
    let pixelCropRect: CGRect         // CGImage pixel rect for non-Metal fallback
}

struct PetCustomCompanionInfo {
    let characterId: String
    let slug: String
    let name: String
    let zhName: String?
}

enum PetAtlasCache {
    private struct CacheEntry {
        let bundle: PetAtlasBundle
        let manifestPath: String
        let manifestMtime: TimeInterval
        let imagePath: String
        let imageMtime: TimeInterval
        let imageSize: UInt64
        var lastStatAt: CFAbsoluteTime
        var lastUsedAt: CFAbsoluteTime
    }

    private static var entries: [String: CacheEntry] = [:]
    private static var missRetryAfter: [String: CFAbsoluteTime] = [:]
    private static let maxManifestBytes: UInt64 = 256 * 1024
    private static let maxImageBytes: UInt64 = 12 * 1024 * 1024
    private static let maxPixelDim = 4096
    private static let maxCachedSheets = 4
    private static let statIntervalSec: CFAbsoluteTime = 2.0
    private static let missBackoffSec: CFAbsoluteTime = 3.0
    private struct CompanionQuipEntry {
        let path: String
        let mtime: TimeInterval
        let size: UInt64
        var lastStatAt: CFAbsoluteTime
        let en: [String: [String]]
        let zh: [String: [String]]
    }
    private static var companionQuips: [String: CompanionQuipEntry] = [:]
    private static var companionQuipMissUntil: [String: CFAbsoluteTime] = [:]
    private static let builtinSet: Set<String> = ["pup", "golden", "whale", "rocky", "joi", "tars", "claude", "gemini", "chatgpt", "grok"]

    static func releaseAll() {
        entries.removeAll(keepingCapacity: false)
        missRetryAfter.removeAll(keepingCapacity: false)
        companionQuips.removeAll(keepingCapacity: false)
        companionQuipMissUntil.removeAll(keepingCapacity: false)
    }

    static func isValidSlug(_ slug: String) -> Bool {
        guard !slug.isEmpty, slug.count <= 48 else { return false }
        let bytes = Array(slug.utf8)
        guard let first = bytes.first,
              (first >= 97 && first <= 122) || (first >= 48 && first <= 57) else { return false }
        for b in bytes {
            let ok = (b >= 97 && b <= 122) || (b >= 48 && b <= 57) || b == 45 || b == 95
            if !ok { return false }
        }
        return true
    }

    static func slug(for character: String) -> String? {
        let lower = character.lowercased()
        let raw = lower.hasPrefix("custom:") ? String(lower.dropFirst(7)) : lower
        return isValidSlug(raw) ? raw : nil
    }

    static func isCustomCharacter(_ character: String) -> Bool {
        let lower = character.lowercased()
        guard lower.hasPrefix("custom:") else { return false }
        let s = String(lower.dropFirst(7))
        return isValidSlug(s) && !builtinSet.contains(s)
    }

    private static func userPetArtRoot() -> URL {
        let env = ProcessInfo.processInfo.environment
        let oasisHome = (env["AGY_OASIS_HOME"]?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap { $0.isEmpty ? nil : $0 }
            ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent(".gemini/oasis").path
        return URL(fileURLWithPath: oasisHome).appendingPathComponent("pet-art")
    }

    private static func bundledPetArtRoots() -> [URL] {
        let exe = URL(fileURLWithPath: CommandLine.arguments.first ?? "").resolvingSymlinksInPath()
        let binDir = exe.deletingLastPathComponent()
        return [
            binDir.appendingPathComponent("../assets/pet").standardizedFileURL,
            binDir.appendingPathComponent("../../../plugin/assets/pet").standardizedFileURL,
        ]
    }

    private static func candidateDirs(for character: String) -> [URL] {
        guard let s = slug(for: character) else { return [] }
        var dirs = [userPetArtRoot().appendingPathComponent(s).standardizedFileURL]
        if !character.lowercased().hasPrefix("custom:") {
            for root in bundledPetArtRoots() {
                dirs.append(root.appendingPathComponent(s).standardizedFileURL)
            }
        }
        return dirs
    }

    static func bundle(for character: String) -> PetAtlasBundle? {
        guard let s = slug(for: character) else { return nil }
        let key = character.lowercased()
        let now = CFAbsoluteTimeGetCurrent()
        if var hit = entries[key] {
            hit.lastUsedAt = now
            if now - hit.lastStatAt < statIntervalSec {
                entries[key] = hit
                return hit.bundle
            }
            if let mMeta = statRegularFile(atPath: hit.manifestPath, maxBytes: maxManifestBytes),
               let iMeta = statRegularFile(atPath: hit.imagePath, maxBytes: maxImageBytes),
               mMeta.mtime == hit.manifestMtime, iMeta.mtime == hit.imageMtime, iMeta.size == hit.imageSize {
                hit.lastStatAt = now
                entries[key] = hit
                return hit.bundle
            }
            entries.removeValue(forKey: key)
        }
        if let retryAt = missRetryAfter[key], now < retryAt { return nil }

        for dir in candidateDirs(for: character) {
            let manifestURL = dir.appendingPathComponent("oasis-pet.json").standardizedFileURL
            guard let mMeta = statRegularFile(atPath: manifestURL.path, maxBytes: maxManifestBytes),
                  let data = try? Data(contentsOf: manifestURL),
                  let raw = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let manifest = PetAtlasManifest.parse(raw, expectedSlug: s) else { continue }
            let imgURL = dir.appendingPathComponent(manifest.atlasFile).standardizedFileURL
            guard imgURL.deletingLastPathComponent().path == dir.path,
                  let iMeta = statRegularFile(atPath: imgURL.path, maxBytes: maxImageBytes),
                  let cgImg = loadAtlasCGImage(at: imgURL, minCols: manifest.cols, minRows: manifest.rows) else { continue }
            let cacheKey = "atlas:\(key):\(Int64((iMeta.mtime * 1000.0).rounded())):\(iMeta.size)"
            let bundle = PetAtlasBundle(manifest: manifest, image: cgImg, key: cacheKey)
            if entries.count >= maxCachedSheets,
               let victim = entries.min(by: { $0.value.lastUsedAt < $1.value.lastUsedAt })?.key {
                entries.removeValue(forKey: victim)
            }
            entries[key] = CacheEntry(
                bundle: bundle, manifestPath: manifestURL.path, manifestMtime: mMeta.mtime,
                imagePath: imgURL.path, imageMtime: iMeta.mtime, imageSize: iMeta.size,
                lastStatAt: now, lastUsedAt: now
            )
            missRetryAfter.removeValue(forKey: key)
            return bundle
        }
        missRetryAfter[key] = now + missBackoffSec
        return nil
    }

    static func listCustomCompanions() -> [PetCustomCompanionInfo] {
        let root = userPetArtRoot()
        guard let names = try? FileManager.default.contentsOfDirectory(atPath: root.path) else { return [] }
        var out: [PetCustomCompanionInfo] = []
        for name in names.sorted() {
            guard isValidSlug(name), !builtinSet.contains(name) else { continue }
            let dir = root.appendingPathComponent(name).standardizedFileURL
            let manifestURL = dir.appendingPathComponent("oasis-pet.json").standardizedFileURL
            guard statRegularFile(atPath: manifestURL.path, maxBytes: maxManifestBytes) != nil,
                  let data = try? Data(contentsOf: manifestURL),
                  let raw = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let manifest = PetAtlasManifest.parse(raw, expectedSlug: name) else { continue }
            let imgURL = dir.appendingPathComponent(manifest.atlasFile).standardizedFileURL
            guard statRegularFile(atPath: imgURL.path, maxBytes: maxImageBytes) != nil else { continue }
            out.append(PetCustomCompanionInfo(
                characterId: "custom:\(name)", slug: name, name: manifest.name, zhName: manifest.zhName
            ))
            if out.count >= 24 { break }
        }
        return out
    }

    private static func statRegularFile(atPath path: String, maxBytes: UInt64) -> (mtime: TimeInterval, size: UInt64)? {
        guard let attrs = try? FileManager.default.attributesOfItem(atPath: path),
              let ftype = attrs[.type] as? FileAttributeType, ftype == .typeRegular,
              let size = attrs[.size] as? NSNumber, size.uint64Value > 8, size.uint64Value <= maxBytes else {
            return nil
        }
        let mtime = (attrs[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
        return (mtime, size.uint64Value)
    }

    private static func loadBundledCompanionQuips(for character: String) -> (en: [String: [String]], zh: [String: [String]])? {
        let key = character.lowercased()
        let now = CFAbsoluteTimeGetCurrent()
        if var hit = companionQuips[key] {
            if now - hit.lastStatAt < statIntervalSec { return (hit.en, hit.zh) }
            if let meta = statRegularFile(atPath: hit.path, maxBytes: maxManifestBytes),
               meta.mtime == hit.mtime, meta.size == hit.size {
                hit.lastStatAt = now
                companionQuips[key] = hit
                return (hit.en, hit.zh)
            }
            companionQuips.removeValue(forKey: key)
        }
        if let retryAt = companionQuipMissUntil[key], now < retryAt { return nil }
        for dir in candidateDirs(for: key) {
            let url = dir.appendingPathComponent("companion.json").standardizedFileURL
            guard let meta = statRegularFile(atPath: url.path, maxBytes: maxManifestBytes),
                  let data = try? Data(contentsOf: url),
                  let raw = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let qObj = raw["quips"] as? [String: Any] else { continue }
            var qEn: [String: [String]] = [:]
            var qZh: [String: [String]] = [:]
            for (k, v) in qObj {
                if k == "zh", let zhDict = v as? [String: Any] {
                    for (zk, zv) in zhDict {
                        if let arr = zv as? [String] {
                            let clean = arr.compactMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 64) }
                            if !clean.isEmpty { qZh[zk.lowercased()] = clean }
                        }
                    }
                } else if let arr = v as? [String] {
                    let clean = arr.compactMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 64) }
                    if !clean.isEmpty { qEn[k.lowercased()] = clean }
                }
            }
            companionQuips[key] = CompanionQuipEntry(path: url.path, mtime: meta.mtime, size: meta.size, lastStatAt: now, en: qEn, zh: qZh)
            companionQuipMissUntil.removeValue(forKey: key)
            return (qEn, qZh)
        }
        companionQuipMissUntil[key] = now + missBackoffSec
        return nil
    }

    static func customQuip(character: String, category: String, isChinese: Bool, counter: Int) -> String? {
        if isCustomCharacter(character) {
            guard let bundle = bundle(for: character) else { return nil }
            return bundle.manifest.quip(for: category, isChinese: isChinese, counter: counter)
        }
        guard DesktopPetState.isAiPersona(character), let q = loadBundledCompanionQuips(for: character) else { return nil }
        let raw = category.lowercased()
        let mapped = raw == "done" || raw == "dance" || raw == "trick" ? "happy" : raw == "poke" ? "click" : raw == "reading" ? "working" : raw
        let order = [raw, mapped, mapped == "drag" || raw == "squeeze" ? "click" : "idle", "idle"]
        let primary = isChinese ? q.zh : q.en
        let fallback = isChinese ? q.en : q.zh
        for key in order {
            if let list = primary[key], !list.isEmpty { return list[abs(counter) % list.count] }
        }
        for key in order {
            if let list = fallback[key], !list.isEmpty { return list[abs(counter) % list.count] }
        }
        return nil
    }

    private static func loadAtlasCGImage(at url: URL, minCols: Int = 1, minRows: Int = 1) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
              let uti = CGImageSourceGetType(src) as String?,
              uti == "org.webmproject.webp" || uti == "public.png",
              let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
              let w = props[kCGImagePropertyPixelWidth] as? Int,
              let h = props[kCGImagePropertyPixelHeight] as? Int,
              w >= max(16, minCols), h >= max(16, minRows), w <= maxPixelDim, h <= maxPixelDim else { return nil }
        return CGImageSourceCreateImageAtIndex(src, 0, nil)
    }
}

struct PetActionMachine {
    private var lastCharacter = ""
    private var activeStateKey = "idle"
    private var animCursor: Double = 0.0
    private var walkDistPx: Double = 0.0
    private var facingLeft = false
    private var lookSector: Int?
    private var transitionFromRect: SIMD4<Float>? = nil
    private var transitionElapsed: Double = 0.0
    private let transitionDuration: Double = 0.16
    private(set) var lastSlice: PetAtlasFrameSlice? = nil

    mutating func reset() {
        lastCharacter = ""
        activeStateKey = "idle"
        animCursor = 0.0
        walkDistPx = 0.0
        facingLeft = false
        lookSector = nil
        transitionFromRect = nil
        transitionElapsed = 0.0
        lastSlice = nil
    }

    var isMultiFrameActive: Bool {
        guard let s = lastSlice else { return false }
        return s.isMultiFrame && s.stateKey != "sleep"
    }

    private static func resolveState(_ wanted: String, in states: [String: PetAtlasStateAnim]) -> (String, PetAtlasStateAnim)? {
        let chains: [String: [String]] = [
            "drag": ["drag", "error", "idle"],
            "walk": ["walk", "happy", "idle"],
            "error": ["error", "idle"],
            "waiting": ["waiting", "idle"],
            "working": ["working", "idle"],
            "reading": ["working", "idle"],
            "happy": ["happy", "excited", "idle"],
            "sleep": ["sleep", "idle"],
            "idle": ["idle"],
        ]
        for key in (chains[wanted] ?? [wanted, "idle"]) {
            if let hit = states[key] { return (key, hit) }
        }
        // Direction samples are never playable animation strips.
        if let first = states.first(where: { $0.key != "look1" && $0.key != "look2" && $0.key != "review" }) {
            return (first.key, first.value)
        }
        return nil
    }

    private mutating func lookFrame(_ point: SIMD2<Double>?, in bundle: PetAtlasBundle) -> PetAtlasStateAnim? {
        // Inputs already include proximity falloff. Keep a neutral centre
        // and a smaller release radius so tiny movements don't flicker.
        guard let point, bundle.hasLookDirections, point.x.isFinite, point.y.isFinite,
              hypot(point.x, point.y) >= (lookSector == nil ? 0.18 : 0.11) else {
            lookSector = nil
            return nil
        }
        // The view supplies x right, y down. Codex starts at twelve o'clock
        // and advances clockwise, wrapping from look2[7] to look1[0].
        let angle = atan2(point.x, -point.y) * 8 / Double.pi
        let sector: Int
        if let previous = lookSector, abs((angle - Double(previous)).remainder(dividingBy: 16)) < 0.68 {
            sector = previous
        } else {
            sector = (Int(angle.rounded()) + 16) % 16
        }
        lookSector = sector
        return PetAtlasStateAnim(row: 9 + sector / 8, frames: 1, startCol: sector % 8,
                                 fps: 1, mode: "oneshot", stridePx: 0, flipX: false)
    }

    private static func physicsMode(character: String, manifestPhysics: String) -> Int {
        switch character {
        case "pup":    return 0
        case "golden": return 1
        case "whale":  return 2
        case "joi":    return 3
        case "rocky":  return 4
        case "tars":   return 5
        case "claude", "gemini", "chatgpt", "grok": return 6
        default:
            switch manifestPhysics {
            case "anime":     return 2
            case "realistic": return 3
            case "rigid":     return 4
            default:          return 0
            }
        }
    }

    private static func sequenceIndex(_ step: Int, frames: Int, mode: String) -> Int {
        guard frames > 1 else { return 0 }
        switch mode {
        case "oneshot":
            return max(0, min(frames - 1, step))
        case "pingpong":
            let span = frames - 1
            let cycle = ((step % (span * 2)) + (span * 2)) % (span * 2)
            return cycle <= span ? cycle : (span * 2 - cycle)
        default:
            return ((step % frames) + frames) % frames
        }
    }

    mutating func advance(
        dt: Double,
        character: String,
        style: String,
        effectiveMood: String,
        isDragging: Bool,
        isWalking: Bool,
        walkDeltaX: Double,
        walkDirX: Double,
        isDancing: Bool,
        isPoke: Bool,
        isSleeping: Bool,
        hasCameo: Bool,
        reduceMotion: Bool,
        proximity: SIMD2<Double>? = nil
    ) -> PetAtlasFrameSlice? {
        let isCustom = PetAtlasCache.isCustomCharacter(character)
        // Non-default outfit skins or friend cameos on built-in characters render via single-pose art cache.
        if !isCustom && (style != "auto" || hasCameo) {
            lastSlice = nil
            return nil
        }
        guard let bundle = PetAtlasCache.bundle(for: character) else {
            lastSlice = nil
            return nil
        }

        let wanted: String
        if isDragging {
            wanted = "drag"
        } else if isWalking {
            wanted = "walk"
        } else if effectiveMood == "error" {
            wanted = "error"
        } else if effectiveMood == "waiting" {
            wanted = "waiting"
        } else if effectiveMood == "working" || effectiveMood == "reading" {
            wanted = effectiveMood
        } else if effectiveMood == "happy" || isDancing || isPoke {
            wanted = "happy"
        } else if isSleeping || effectiveMood == "sleep" {
            wanted = "sleep"
        } else {
            wanted = "idle"
        }

        return frame(in: bundle, character: character, wanted: wanted, dt: dt,
                     walkDeltaX: walkDeltaX, walkDirX: walkDirX, reduceMotion: reduceMotion,
                     proximity: effectiveMood == "idle" && !hasCameo ? proximity : nil)
    }

    mutating func frame(in bundle: PetAtlasBundle, character: String, wanted: String, dt: Double,
                        walkDeltaX: Double, walkDirX: Double, reduceMotion: Bool,
                        proximity: SIMD2<Double>? = nil) -> PetAtlasFrameSlice? {
        if lastCharacter != character || lastSlice?.bundleKey != bundle.key {
            reset()
            lastCharacter = character
        }
        let previousFacing = facingLeft
        if wanted == "walk" && abs(walkDirX) > 0.01 { facingLeft = walkDirX < 0 }
        // Codex imports expose walk + walkLeft. The manifest parser folds
        // state names to lowercase. Keep a single distance cursor across rows.
        let states = bundle.manifest.states
        let directional = wanted == "walk" ? states[facingLeft ? "walkleft" : "walkright"] : nil
        let canLook = wanted == "idle" && !reduceMotion && proximity != nil && PetAtlasCache.isCustomCharacter(character)
        let gaze = lookFrame(canLook ? proximity : nil, in: bundle)
        let selection: (String, PetAtlasStateAnim)?
        if let gaze {
            selection = ("look", gaze)
        } else if let directional {
            selection = ("walk", directional)
        } else if wanted == "reading", bundle.hasReview, PetAtlasCache.isCustomCharacter(character),
                  let review = states["review"] {
            selection = ("review", review)
        } else {
            selection = Self.resolveState(wanted, in: states)
        }
        guard let (resolvedKey, anim) = selection else {
            lastSlice = nil
            return nil
        }
        let turning = resolvedKey == "walk" && activeStateKey == "walk" && facingLeft != previousFacing
        if activeStateKey != resolvedKey {
            // A stopped display link can deliver only a single dt=0 frame.
            // Never leave the last gaze visible over sleep or a higher-priority action.
            let leaveLook = activeStateKey == "look" && (wanted != "idle" || dt <= 0)
            transitionFromRect = leaveLook || (resolvedKey == "look" && dt <= 0) ? nil : lastSlice?.frameRect
            transitionElapsed = 0.0
            activeStateKey = resolvedKey
            animCursor = 0.0
            if resolvedKey != "walk" { walkDistPx = 0.0 }
        }

        let safeDt = max(0.0, min(0.05, dt))
        let pos: Double
        if reduceMotion {
            pos = 0.0
        } else if resolvedKey == "walk" {
            let moved = abs(walkDeltaX)
            if moved > 0.01 {
                walkDistPx += moved
            } else if wanted == "walk" {
                walkDistPx += safeDt * anim.stridePx * anim.fps
            }
            pos = walkDistPx / max(4.0, anim.stridePx)
        } else {
            if resolvedKey == "drag" || resolvedKey == "sleep" { facingLeft = false }
            animCursor += safeDt * anim.fps
            if !animCursor.isFinite || animCursor > 1_000_000 { animCursor = 0 }
            pos = animCursor
        }

        let step0 = Int(floor(pos))
        let frac = Float(max(0.0, min(1.0, pos - floor(pos))))
        let f0 = Self.sequenceIndex(step0, frames: anim.frames, mode: anim.mode)
        let f1 = Self.sequenceIndex(step0 + 1, frames: anim.frames, mode: anim.mode)
        let col0 = min(bundle.manifest.cols - 1, anim.startCol + f0)
        let col1 = min(bundle.manifest.cols - 1, anim.startCol + f1)

        let uW = Float(1.0 / Double(bundle.manifest.cols))
        let vH = Float(1.0 / Double(bundle.manifest.rows))
        let r0 = SIMD4<Float>(Float(col0) * uW, Float(anim.row) * vH, uW, vH)
        let r1 = SIMD4<Float>(Float(col1) * uW, Float(anim.row) * vH, uW, vH)
        let isCrisp = bundle.manifest.blendMode != "crossfade"
        let smoothFrac = frac * frac * (3.0 - 2.0 * frac)
        let blend: Float = (isCrisp || anim.frames <= 1 || col0 == col1) ? 0.0 : smoothFrac

        let imgW = CGFloat(bundle.image.width)
        let imgH = CGFloat(bundle.image.height)
        let cellW = imgW / CGFloat(bundle.manifest.cols)
        let cellH = imgH / CGFloat(bundle.manifest.rows)
        let cropRect = CGRect(x: CGFloat(col0) * cellW, y: CGFloat(anim.row) * cellH, width: cellW, height: cellH)

        let shouldFlipX: Bool
        if let explicitFlip = anim.flipX {
            shouldFlipX = explicitFlip
        } else if resolvedKey == "walk" && directional == nil {
            let nativeFacesLeft = (bundle.manifest.facing == "left")
            shouldFlipX = (facingLeft != nativeFacesLeft)
        } else {
            shouldFlipX = false
        }
        // Both texture samples share one orientation in Metal. A turn must
        // discard any previous-row transition or the old frame flips too.
        if turning || reduceMotion || lastSlice?.flipX != shouldFlipX {
            transitionFromRect = nil
        }

        // Apply 160ms inter-state crossfade blend when transitioning between rows
        var outR0 = r0
        var outR1 = r1
        var outBlend = blend
        if let fromRect = transitionFromRect, !reduceMotion {
            transitionElapsed += safeDt
            if transitionElapsed < transitionDuration {
                let tt = Float(max(0.0, min(1.0, transitionElapsed / transitionDuration)))
                outR0 = fromRect
                outR1 = r0
                outBlend = tt * tt * (3.0 - 2.0 * tt)
            } else {
                transitionFromRect = nil
            }
        }

        let slice = PetAtlasFrameSlice(
            bundleKey: bundle.key,
            image: bundle.image,
            frameRect: outR0,
            nextFrameRect: outR1,
            frameBlend: outBlend,
            flipX: shouldFlipX,
            flipScale: shouldFlipX ? -1 : 1,
            isCrisp: isCrisp,
            physicsMode: Self.physicsMode(character: character, manifestPhysics: bundle.manifest.physics),
            stateKey: resolvedKey,
            fps: anim.fps,
            isMultiFrame: anim.frames > 1 && !reduceMotion,
            pixelCropRect: cropRect
        )
        lastSlice = slice
        return slice
    }
}
