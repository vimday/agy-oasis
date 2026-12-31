import AppKit
import CoreGraphics
import Foundation
import ImageIO

// OasisDesktopPetRenderers.swift
// Lazy multi-pose raster asset cache (`assets/pet/{pup,golden,rocky,joi}/*.{webp,png}` + `~/.gemini/oasis/pet-art/` overrides)
// with mtime invalidation, LRU cap (<=10), WebP+PNG dimension guards, and 3x Retina CoreGraphics renderers for:
// - `pup` / `golden`: 100% official Moonlab 线条小狗 (小白 & 小金毛) 6-pose animations + 2-frame typing loop
// - `rocky`: Realistic Project Hail Mary blind volcanic-basalt Eridian 6-pose set + mood FX
// Joi 5-persona Blade Runner 2049 hologram renderer + scan-wipe morph live in OasisDesktopPetJoi.swift.

enum PetArtCache {
    private struct Entry {
        let image: CGImage
        let path: String
        let mtime: TimeInterval
        let size: UInt64
        let isUserOverride: Bool
        var lastStatAt: CFAbsoluteTime
        var lastUsedAt: CFAbsoluteTime
    }

    private static var entries: [String: Entry] = [:]
    private static var missRetryAfter: [String: CFAbsoluteTime] = [:]
    private static let maxBytes: UInt64 = 1024 * 1024
    private static let maxPixelDim = 1280
    private static let maxEntries = 36
    private static let userStatIntervalSec: CFAbsoluteTime = 4.0
    private static let bundledRecheckSec: CFAbsoluteTime = 30.0
    private static let missBackoffSec: CFAbsoluteTime = 3.0
    private static var cachedUserRoot: URL?
    private static let cachedBundledRoots: [URL] = {
        let exe = URL(fileURLWithPath: CommandLine.arguments.first ?? "").resolvingSymlinksInPath()
        let binDir = exe.deletingLastPathComponent()
        return [
            binDir.appendingPathComponent("../assets/pet").standardizedFileURL,
            binDir.appendingPathComponent("../../../plugin/assets/pet").standardizedFileURL,
        ]
    }()

    private static func resolveUserRoot() -> URL {
        if let hit = cachedUserRoot { return hit }
        let rawHome = getenv("AGY_OASIS_HOME").map { String(cString: $0).trimmingCharacters(in: .whitespacesAndNewlines) }
        let oasisHome = (rawHome?.isEmpty == false ? rawHome : nil)
            ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent(".gemini/oasis").path
        let url = URL(fileURLWithPath: oasisHome).appendingPathComponent("pet-art").standardizedFileURL
        cachedUserRoot = url
        return url
    }

    static func releaseAll() {
        entries.removeAll(keepingCapacity: false)
        missRetryAfter.removeAll(keepingCapacity: false)
        cachedUserRoot = nil
    }

    static func image(for id: String) -> CGImage? {
        image(for: id, pose: DesktopPetState.defaultPose(for: id))
    }

    // The joint coordinates and expression overlays only match the shipped art.
    static func isBundled(_ id: String, pose: String) -> Bool {
        guard image(for: id, pose: pose) != nil, let path = entries["\(id)/\(pose)"]?.path else { return false }
        return path.hasSuffix("/assets/pet/\(id)/\(pose).webp")
    }

    static func usesBuiltInDog(_ id: String) -> Bool {
        (id == "pup" || id == "golden") && isBundled(id, pose: "idle")
    }

    static func image(for character: String, pose: String, allowFallback: Bool = true) -> CGImage? {
        guard !pose.isEmpty else { return nil }
        let key = allowFallback ? "\(character)/\(pose)" : "\(character)/\(pose)#exact"
        let now = CFAbsoluteTimeGetCurrent()
        if var existing = entries[key] {
            existing.lastUsedAt = now
            let recheckInterval = existing.isUserOverride ? userStatIntervalSec : bundledRecheckSec
            if now - existing.lastStatAt < recheckInterval {
                entries[key] = existing
                return existing.image
            }
            let userRoot = resolveUserRoot()
            if !existing.isUserOverride && !FileManager.default.fileExists(atPath: userRoot.path) {
                existing.lastStatAt = now
                entries[key] = existing
                return existing.image
            }
            if let resolved = resolveExistingCandidate(for: character, pose: pose, allowFallback: allowFallback),
               resolved.url.path == existing.path,
               resolved.mtime == existing.mtime,
               resolved.size == existing.size {
                existing.lastStatAt = now
                entries[key] = existing
                return existing.image
            }
            entries.removeValue(forKey: key)
        }
        if let retryAt = missRetryAfter[key], now < retryAt { return nil }
        let userRoot = resolveUserRoot()
        for url in candidateURLs(for: character, pose: pose, allowFallback: allowFallback) {
            if let meta = statRegularImage(at: url), let img = loadSafeImage(at: url) {
                if entries.count >= maxEntries, let victim = entries.min(by: { $0.value.lastUsedAt < $1.value.lastUsedAt })?.key {
                    entries.removeValue(forKey: victim)
                }
                let isOverride = url.path.hasPrefix(userRoot.path + "/")
                entries[key] = Entry(image: img, path: url.path, mtime: meta.mtime, size: meta.size, isUserOverride: isOverride, lastStatAt: now, lastUsedAt: now)
                missRetryAfter.removeValue(forKey: key)
                return img
            }
        }
        missRetryAfter[key] = now + missBackoffSec
        return nil
    }

    private static func resolveExistingCandidate(for character: String, pose: String, allowFallback: Bool) -> (url: URL, mtime: TimeInterval, size: UInt64)? {
        for url in candidateURLs(for: character, pose: pose, allowFallback: allowFallback) {
            if let meta = statRegularImage(at: url) { return (url, meta.mtime, meta.size) }
        }
        return nil
    }

    private static func appendFormats(_ baseDir: URL, stem: String, to urls: inout [URL]) {
        urls.append(baseDir.appendingPathComponent("\(stem).webp").standardizedFileURL)
        urls.append(baseDir.appendingPathComponent("\(stem).png").standardizedFileURL)
    }

    private static func candidateURLs(for character: String, pose: String, allowFallback: Bool) -> [URL] {
        var urls: [URL] = []
        let defPose = DesktopPetState.defaultPose(for: character)
        let userRoot = resolveUserRoot()
        let hasUserDir = FileManager.default.fileExists(atPath: userRoot.path)
        if hasUserDir {
            appendFormats(userRoot.appendingPathComponent(character), stem: pose, to: &urls)
            if allowFallback { appendFormats(userRoot, stem: character, to: &urls) }
        }
        for root in cachedBundledRoots {
            appendFormats(root.appendingPathComponent(character), stem: pose, to: &urls)
        }
        if allowFallback {
            if hasUserDir && pose != defPose { appendFormats(userRoot.appendingPathComponent(character), stem: defPose, to: &urls) }
            for root in cachedBundledRoots {
                if pose != defPose { appendFormats(root.appendingPathComponent(character), stem: defPose, to: &urls) }
                appendFormats(root, stem: character, to: &urls)
            }
        }
        return urls
    }

    private static func statRegularImage(at url: URL) -> (mtime: TimeInterval, size: UInt64)? {
        let fm = FileManager.default
        guard let attrs = try? fm.attributesOfItem(atPath: url.path),
              let ftype = attrs[.type] as? FileAttributeType, ftype == .typeRegular,
              let size = attrs[.size] as? NSNumber, size.uint64Value > 8, size.uint64Value <= maxBytes else { return nil }
        let mtime = (attrs[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
        return (mtime, size.uint64Value)
    }

    private static func loadSafeImage(at url: URL) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
              let uti = CGImageSourceGetType(src) as String?,
              uti == "org.webmproject.webp" || uti == "public.png",
              let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
              let w = props[kCGImagePropertyPixelWidth] as? Int,
              let h = props[kCGImagePropertyPixelHeight] as? Int,
              w > 0, h > 0, w <= maxPixelDim, h <= maxPixelDim else { return nil }
        return CGImageSourceCreateImageAtIndex(src, 0, nil)
    }
}

enum PetVectorRenderer {
    // Keep both the portrait and every recorded stride on the same square plane.
    static let aiPortraitRect = CGRect(x: 2, y: 1.5, width: 60, height: 60)

    // Compose speech, breath and impact without changing the aspect ratio.
    // Contact and weight shifts belong to the rig.
    static func artScale(_ scale: CGFloat, _ phys: PetPhysicsPose, _ life: PetLifePose, _ speech: PetSpeechMotion) -> CGFloat {
        let x = scale * phys.scaleX * life.scaleX * speech.scaleX
        let y = scale * phys.scaleY * life.scaleY * speech.scaleY
        guard x.isFinite, y.isFinite, x > 0, y > 0 else { return 1 }
        return min(1.045, max(0.955, sqrt(x * y)))
    }


    static func drawCharacter(in ctx: CGContext, rect: CGRect, snap: PetRenderSnapshot, isDark: Bool) {
        ctx.saveGState()
        // Flipped 64x64 normalized grid: (0,0) top-left, (64,64) bottom-right, y=58 baseline.
        ctx.translateBy(x: rect.minX, y: rect.minY + rect.height)
        ctx.scaleBy(x: rect.width / 64.0, y: -rect.height / 64.0)
        ctx.setLineCap(.round)
        ctx.setLineJoin(.round)

        PetFXRenderer.drawBack(in: ctx, snap: snap, isDark: isDark)
        PetTrickRenderer.drawBack(in: ctx, snap: snap, isDark: isDark)
        if let slice = snap.atlasSlice, let cropped = slice.image.cropping(to: slice.pixelCropRect) {
            drawGroundShadow(in: ctx, cx: 32, cy: 58.2, rx: 19.0 * snap.physicsPose.shadowScale, ry: 2.3, alpha: (isDark ? 0.34 : 0.16) * snap.physicsPose.shadowAlphaScale)
            ctx.saveGState()
            if slice.flipX {
                ctx.translateBy(x: 64.0, y: 0.0)
                ctx.scaleBy(x: -1.0, y: 1.0)
            }
            let cell: CGRect
            switch slice.isRecorded ? snap.state.character : "" {
            case let id where DesktopPetState.isAiPersona(id): cell = aiPortraitRect
            case "pup", "golden", "rocky", "whale", "tars": cell = CGRect(x: 3, y: 3, width: 58, height: 58)
            case "joi": cell = CGRect(x: 1, y: 1, width: 62, height: 62)
            default: cell = CGRect(x: 4, y: 4, width: 56, height: 54)
            }
            let fit = PetClipFit.framing(slice)
            let mid = CGFloat(1 - fit.scale) * 0.5
            let rect = CGRect(x: cell.minX + cell.width * (mid + CGFloat(fit.x * slice.flipScale)),
                              y: cell.minY + cell.height * (mid + CGFloat(fit.y)),
                              width: cell.width * CGFloat(fit.scale), height: cell.height * CGFloat(fit.scale))
            drawUprightImage(in: ctx, image: cropped, rect: rect)
            ctx.restoreGState()
        } else {
            switch snap.state.character {
            case "whale":  drawWhale(in: ctx, snap: snap, isDark: isDark)
            case "rocky":  drawRocky(in: ctx, snap: snap, isDark: isDark)
            case "joi":    drawJoi(in: ctx, snap: snap, isDark: isDark)
            case "tars":   drawTars(in: ctx, snap: snap, isDark: isDark)
            case "golden": drawPup(in: ctx, snap: snap, isDark: isDark, isGolden: true)
            case "claude", "gemini", "chatgpt", "grok": drawAiPersona(in: ctx, snap: snap, isDark: isDark)
            default:       drawPup(in: ctx, snap: snap, isDark: isDark, isGolden: false)
            }
        }
        PetTrickRenderer.drawFront(in: ctx, snap: snap, isDark: isDark)
        PetLifeRenderer.drawFrontOverlay(in: ctx, snap: snap, isDark: isDark)
        PetSpeechFX.drawFront(in: ctx, snap: snap, isDark: isDark)
        PetFXRenderer.drawFront(in: ctx, snap: snap, isDark: isDark)
        ctx.restoreGState()
    }

    private static func drawAiPersona(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let ch = snap.state.character
        let phys = snap.physicsPose
        let shadowA = (isDark ? 0.34 : 0.14) * phys.shadowAlphaScale
        drawGroundShadow(in: ctx, cx: 32 + phys.dx * 0.4, cy: 58.2, rx: 17.0 * phys.shadowScale, ry: 2.2, alpha: shadowA)
        let fx = PetFXRenderer.motionOffset(snap: snap), lp = snap.lifePose
        let spm = PetSpeechFX.motionOffset(character: ch, speech: snap.speech)
        let morphPop: CGFloat = (snap.morphProgress < 0.999 ? CGFloat(1.0 + 0.05 * sin(snap.morphProgress * .pi)) : 1.0) * fx.scale
        let artScale = PetVectorRenderer.artScale(morphPop, phys, lp, spm)
        let pivotY: CGFloat = phys.isSpinning ? 32.0 : (phys.isDragging ? 18.0 : 54.0)
        ctx.saveGState()
        ctx.translateBy(x: 32.0 + fx.dx + phys.dx + lp.dx + spm.dx, y: pivotY + fx.dy + phys.dy + lp.dy + spm.dy)
        ctx.rotate(by: fx.angle + phys.angle + lp.angle + spm.angle)
        if abs(artScale - 1) > 0.001 { ctx.scaleBy(x: artScale, y: artScale) }
        ctx.translateBy(x: -32.0, y: -pivotY)
        let drawRect = aiPortraitRect
        let baseAlpha: CGFloat = (snap.effectiveMood == "sleep" && snap.pokeProgress <= 0.001) ? 0.92 : 1.0
        let mp = max(0.0, min(1.0, snap.morphProgress))
        if mp < 0.999, let prevChar = snap.previousCharacter,
           let prevImg = PetArtCache.image(for: prevChar, pose: snap.previousPoseKey ?? DesktopPetState.defaultPose(for: prevChar)) {
            drawUprightImage(in: ctx, image: prevImg, rect: drawRect, alpha: CGFloat(1.0 - mp) * baseAlpha)
        }
        if let sprite = PetArtCache.image(for: ch, pose: snap.poseKey) {
            drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: CGFloat(mp) * baseAlpha)
        } else {
            ctx.setFillColor(isDark ? rgba(148, 163, 184, 0.24) : rgba(100, 116, 139, 0.22))
            ctx.fillEllipse(in: CGRect(x: 16.0, y: 14.0, width: 32.0, height: 36.0))
        }
        ctx.restoreGState()
    }

    /// Back vector layer for Metal-composited mode (warm petting aura + back trick rings).
    static func drawMetalBackFX(in ctx: CGContext, rect: CGRect, snap: PetRenderSnapshot, isDark: Bool) {
        ctx.saveGState()
        ctx.translateBy(x: rect.minX, y: rect.minY + rect.height)
        ctx.scaleBy(x: rect.width / 64.0, y: -rect.height / 64.0)
        ctx.setLineCap(.round)
        ctx.setLineJoin(.round)

        if snap.physicsPose.warmth > 0.04 {
            let wa = snap.physicsPose.warmth * (isDark ? 0.32 : 0.22)
            let warmCol = snap.state.character == "joi" ? rgba(251, 207, 152, wa)
                : (snap.state.character == "whale" ? rgba(56, 189, 248, wa) : rgba(251, 191, 36, wa))
            if let g = CGGradient(colorsSpace: petRgbSpace, colors: [warmCol, withAlpha(warmCol, 0.0)] as CFArray, locations: [0.0, 1.0]) {
                ctx.drawRadialGradient(g, startCenter: CGPoint(x: 32, y: 30), startRadius: 2, endCenter: CGPoint(x: 32, y: 30), endRadius: 26, options: [])
            }
        }
        PetFXRenderer.drawBack(in: ctx, snap: snap, isDark: isDark)
        PetTrickRenderer.drawBack(in: ctx, snap: snap, isDark: isDark)
        ctx.restoreGState()
    }

    /// Front vector layer for Metal-composited mode (tricks, speech EQ, dizzy, particles, idle gesture accents).
    static func drawMetalFrontFX(in ctx: CGContext, rect: CGRect, snap: PetRenderSnapshot, isDark: Bool) {
        ctx.saveGState()
        ctx.translateBy(x: rect.minX, y: rect.minY + rect.height)
        ctx.scaleBy(x: rect.width / 64.0, y: -rect.height / 64.0)
        ctx.setLineCap(.round)
        ctx.setLineJoin(.round)
        PetTrickRenderer.drawFront(in: ctx, snap: snap, isDark: isDark)
        PetLifeRenderer.drawFrontOverlay(in: ctx, snap: snap, isDark: isDark)
        PetSpeechFX.drawFront(in: ctx, snap: snap, isDark: isDark)
        PetFXRenderer.drawFront(in: ctx, snap: snap, isDark: isDark)
        ctx.restoreGState()
    }

    /// Draws an upright CGImage inside our Y-flipped 64x64 coordinate grid.
    static func drawUprightImage(in ctx: CGContext, image: CGImage, rect: CGRect, alpha: CGFloat = 1.0) {
        ctx.saveGState()
        ctx.setAlpha(alpha)
        ctx.translateBy(x: rect.minX, y: rect.maxY)
        ctx.scaleBy(x: 1.0, y: -1.0)
        ctx.interpolationQuality = .high
        ctx.draw(image, in: CGRect(origin: .zero, size: rect.size))
        ctx.restoreGState()
    }

    // MARK: 3a. Authentic Korean Moonlab 线条小狗 — Independent 小白 (`pup`) & 小金毛 (`golden`)

    private static func drawPup(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool, isGolden: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke

        let phys = snap.physicsPose
        let hopY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 8.5 : 5.8))
            : (happy ? -2.2 - CGFloat(abs(sin(t * 7.0)) * 3.0) : (mood == "working" ? CGFloat(sin(t * 9.0) * 0.65) : CGFloat(sin(t * 2.4) * 0.5))))
        let liftFactor = max(0.0, min(1.0, Double(max(0, -hopY)) / 8.0))
        let shadowRx = (mood == "sleep" ? 19.0 : 21.0) * phys.shadowScale * CGFloat(1.0 - 0.25 * liftFactor)
        let shadowA = (isDark ? 0.36 : 0.16) * phys.shadowAlphaScale * CGFloat(1.0 - 0.40 * liftFactor)
        drawGroundShadow(in: ctx, cx: 32 + phys.dx * 0.4, cy: 58.2, rx: shadowRx, ry: 2.3, alpha: shadowA)

        if isDark {
            let glowCol = isGolden ? rgba(253, 228, 184, 0.24) : rgba(250, 248, 244, 0.22)
            if let glow = CGGradient(
                colorsSpace: petRgbSpace,
                colors: [glowCol, withAlpha(glowCol, 0.06), withAlpha(glowCol, 0.0)] as CFArray,
                locations: [0.0, 0.65, 1.0]
            ) {
                ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 32, y: 34), startRadius: 2, endCenter: CGPoint(x: 32, y: 34), endRadius: 25, options: [])
            }
        }

        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 30.0) * 1.5) : 0
        let tilt: CGFloat = (happy ? CGFloat(sin(t * 7.0) * 0.045) : 0)
        let fx = PetFXRenderer.motionOffset(snap: snap)
        let lp = snap.lifePose
        let spm = PetSpeechFX.motionOffset(character: isGolden ? "golden" : "pup", speech: snap.speech)
        let morphPop: CGFloat = (snap.morphProgress < 0.999 ? CGFloat(1.0 + 0.055 * sin(snap.morphProgress * .pi)) : 1.0) * fx.scale
        let artScale = PetVectorRenderer.artScale(morphPop, phys, lp, spm)
        let pivotY: CGFloat = phys.isSpinning ? 32.0 : (phys.isDragging ? 18.0 : 54.0)

        ctx.saveGState()
        ctx.translateBy(x: 32.0 + shakeX + fx.dx + phys.dx + lp.dx + spm.dx, y: pivotY + hopY + fx.dy + phys.dy + lp.dy + spm.dy)
        ctx.rotate(by: tilt + fx.angle + phys.angle + lp.angle + spm.angle)
        if abs(artScale - 1) > 0.001 { ctx.scaleBy(x: artScale, y: artScale) }
        ctx.translateBy(x: -32.0, y: -pivotY)

        let spriteId = isGolden ? "golden" : "pup"
        let drawRect = CGRect(x: 3.0, y: 3.0, width: 58.0, height: 58.0)
        let baseAlpha: CGFloat = (mood == "sleep" && !isPoke) ? 0.92 : 1.0
        let renderPose = PetSpeechEngine.resolvedRenderPose(character: spriteId, basePose: snap.poseKey, speech: snap.speech, isMorphing: snap.morphProgress < 0.999)
        if let sprite = PetArtCache.image(for: spriteId, pose: renderPose) {
            let prevChar = snap.previousCharacter ?? spriteId
            if snap.morphProgress < 0.999, let prevKey = snap.previousPoseKey, (prevChar != spriteId || prevKey != snap.poseKey),
               let prevSprite = PetArtCache.image(for: prevChar, pose: prevKey) {
                drawUprightImage(in: ctx, image: prevSprite, rect: drawRect, alpha: baseAlpha * CGFloat(1.0 - snap.morphProgress))
                drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: baseAlpha * CGFloat(snap.morphProgress))
            } else {
                drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: baseAlpha)
            }
        } else {
            drawPupFallback(in: ctx, isDark: isDark, isGolden: isGolden)
        }
        ctx.restoreGState()

        if mood == "sleep" && !isPoke {
            drawVectorZ(in: ctx, x: 44.0, y: 24.0, size: 5.0, color: isDark ? rgba(226, 232, 240, 0.90) : rgba(68, 64, 60, 0.86), width: 1.55)
            drawVectorZ(in: ctx, x: 50.0, y: 17.0, size: 4.0, color: isDark ? rgba(226, 232, 240, 0.58) : rgba(68, 64, 60, 0.54), width: 1.35)
        } else if mood == "working" {
            let bob = snap.isAnimating ? CGFloat(sin(t * 8.0) * 1.3) : 0
            drawSparkle(in: ctx, cx: 9.0, cy: 19.0 + bob, r: 3.0, color: rgba(245, 158, 11))
            drawSparkle(in: ctx, cx: 55.0, cy: 16.0 - bob, r: 2.3, color: isGolden ? rgba(245, 158, 11) : rgba(244, 114, 182))
            drawVectorNote(in: ctx, x: 13.5, y: 12.5 + bob * 0.6, color: rgba(56, 189, 248))
        } else if mood == "reading" {
            let scanY = snap.isAnimating ? CGFloat(sin(t * 4.0) * 1.6) : 0
            ctx.setFillColor(rgba(56, 189, 248, 0.22))
            ctx.fillEllipse(in: CGRect(x: 4.8, y: 9.4 + scanY, width: 9.4, height: 9.4))
            ctx.setStrokeColor(isDark ? rgba(226, 232, 240) : rgba(51, 65, 85)); ctx.setLineWidth(1.6)
            ctx.strokeEllipse(in: CGRect(x: 4.8, y: 9.4 + scanY, width: 9.4, height: 9.4))
            ctx.beginPath(); ctx.move(to: CGPoint(x: 13.0, y: 17.5 + scanY)); ctx.addLine(to: CGPoint(x: 16.5, y: 21.0 + scanY))
            ctx.setLineWidth(2.0); ctx.strokePath()
        } else if mood == "waiting" {
            drawVectorQuestion(in: ctx, cx: 52.5, cy: 13.5 + (snap.isAnimating ? CGFloat(sin(t * 4.5) * 1.4) : 0), color: rgba(245, 158, 11))
        } else if happy {
            let fy = snap.isAnimating ? CGFloat(sin(t * 6.0) * 1.6) : 0
            drawVectorHeart(in: ctx, cx: 12.0, cy: 14.0 + fy, size: 3.8, color: isGolden ? rgba(245, 158, 11) : rgba(244, 93, 107))
            drawVectorHeart(in: ctx, cx: 52.5, cy: 13.0 - fy * 0.7, size: 3.3, color: rgba(251, 113, 133))
            drawSparkle(in: ctx, cx: 32.0, cy: 7.5 - fy * 0.5, r: 2.8, color: rgba(245, 158, 11))
        } else if mood == "error" {
            drawVectorExclamation(in: ctx, cx: 52.0, cy: 14.0, color: rgba(225, 29, 72))
        }
    }

    private static func drawPupFallback(in ctx: CGContext, isDark: Bool, isGolden: Bool) {
        let ink = rgba(17, 17, 17)
        let fill = isGolden ? rgba(236, 181, 99) : (isDark ? rgba(250, 248, 244) : rgba(255, 255, 255))
        let head = CGPath(ellipseIn: CGRect(x: 19.0, y: 14.0, width: 26.0, height: 22.5), transform: nil)
        let body = CGPath(roundedRect: CGRect(x: 23.0, y: 36.5, width: 18.0, height: 18.5), cornerWidth: 7.5, cornerHeight: 7.5, transform: nil)
        for p in [body, head] {
            ctx.addPath(p); ctx.setFillColor(fill); ctx.fillPath()
            ctx.addPath(p); ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()
        }
    }

    // MARK: 3b. Authentic 2026 Project Hail Mary Rocky (Blind Volcanic-Basalt Eridian in Olive Tunic)

    private static func drawRocky(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke

        let phys = snap.physicsPose
        let bobY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 7.5 : 5.2))
            : (happy ? -2.2 - CGFloat(abs(sin(t * 7.0)) * 2.6) : (mood == "working" ? CGFloat(sin(t * 12.0) * 0.75) : CGFloat(sin(t * 2.2) * 0.5))))
        let liftFactor = max(0.0, min(1.0, Double(max(0, -bobY)) / 8.0))
        let baseRx: CGFloat = mood == "sleep" ? 20.0 : (mood == "error" ? 24.0 : 22.0)
        drawGroundShadow(in: ctx, cx: 32 + phys.dx * 0.4, cy: 58.2, rx: baseRx * phys.shadowScale * CGFloat(1.0 - 0.25 * liftFactor), ry: 2.3, alpha: (isDark ? 0.40 : 0.16) * phys.shadowAlphaScale * CGFloat(1.0 - 0.40 * liftFactor))

        if isDark {
            if let glow = CGGradient(
                colorsSpace: petRgbSpace,
                colors: [rgba(218, 200, 174, 0.28), rgba(168, 155, 135, 0.08), rgba(168, 155, 135, 0.0)] as CFArray,
                locations: [0.0, 0.62, 1.0]
            ) {
                ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 32, y: 34), startRadius: 2, endCenter: CGPoint(x: 32, y: 34), endRadius: 26, options: [])
            }
        }

        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 32.0) * 1.6) : 0
        let tilt: CGFloat = (happy ? CGFloat(sin(t * 6.8) * 0.05) : 0)
        let fx = PetFXRenderer.motionOffset(snap: snap)
        let lp = snap.lifePose
        let spm = PetSpeechFX.motionOffset(character: "rocky", speech: snap.speech)
        let morphPop: CGFloat = (snap.morphProgress < 0.999 ? CGFloat(1.0 + 0.05 * sin(snap.morphProgress * .pi)) : 1.0) * fx.scale
        let artScale = PetVectorRenderer.artScale(morphPop, phys, lp, spm)
        let pivotY: CGFloat = phys.isSpinning ? 32.0 : (phys.isDragging ? 18.0 : 54.0)

        ctx.saveGState()
        ctx.translateBy(x: 32.0 + shakeX + fx.dx + phys.dx + lp.dx + spm.dx, y: pivotY + bobY + fx.dy + phys.dy + lp.dy + spm.dy)
        ctx.rotate(by: tilt + fx.angle + phys.angle + lp.angle + spm.angle)
        if abs(artScale - 1) > 0.001 { ctx.scaleBy(x: artScale, y: artScale) }
        ctx.translateBy(x: -32.0, y: -pivotY)

        let drawRect = CGRect(x: 3.0, y: 3.0, width: 58.0, height: 58.0)
        let baseAlpha: CGFloat = (mood == "sleep" && !isPoke) ? 0.90 : 1.0
        let renderPose = PetSpeechEngine.resolvedRenderPose(character: "rocky", basePose: snap.poseKey, speech: snap.speech, isMorphing: snap.morphProgress < 0.999)
        if let sprite = PetArtCache.image(for: "rocky", pose: renderPose) {
            let prevChar = snap.previousCharacter ?? "rocky"
            if snap.morphProgress < 0.999, let prevKey = snap.previousPoseKey, (prevChar != "rocky" || prevKey != snap.poseKey),
               let prevSprite = PetArtCache.image(for: prevChar, pose: prevKey) {
                drawUprightImage(in: ctx, image: prevSprite, rect: drawRect, alpha: baseAlpha * CGFloat(1.0 - snap.morphProgress))
                drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: baseAlpha * CGFloat(snap.morphProgress))
            } else {
                drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: baseAlpha)
            }
        } else {
            drawRockyBasaltFallback(in: ctx, isDark: isDark)
        }
        ctx.restoreGState()

        // Physically grounded Project Hail Mary mood FX (rocky.png already holds his real wrench + Xenonite!)
        if mood == "sleep" && !isPoke {
            drawVectorZ(in: ctx, x: 44.0, y: 23.0, size: 5.2, color: isDark ? rgba(226, 232, 240, 0.90) : rgba(68, 64, 60, 0.85), width: 1.6)
            drawVectorZ(in: ctx, x: 50.2, y: 16.0, size: 4.0, color: isDark ? rgba(226, 232, 240, 0.56) : rgba(68, 64, 60, 0.55), width: 1.35)
        } else if mood == "working" {
            let sa = snap.isAnimating ? CGFloat(0.5 + 0.5 * abs(sin(t * 16.0))) : 0.9
            drawSparkle(in: ctx, cx: 12.0, cy: 23.0, r: 2.8, color: rgba(245, 158, 11, sa))
            drawSparkle(in: ctx, cx: 16.0, cy: 17.0, r: 2.0, color: rgba(253, 230, 138, sa))
            ctx.beginPath()
            ctx.addArc(center: CGPoint(x: 49.0, y: 20.0), radius: 6.5, startAngle: -1.0, endAngle: 0.1, clockwise: false)
            ctx.setStrokeColor(rgba(52, 211, 153, 0.88)); ctx.setLineWidth(1.4); ctx.strokePath()
        } else if mood == "reading" {
            for i in 0..<2 {
                let frac = snap.isAnimating ? (t * 0.85 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1.0) : Double(i) * 0.45
                let r = CGFloat(8.0 + frac * 9.5)
                ctx.beginPath()
                ctx.addArc(center: CGPoint(x: 45.0, y: 21.0), radius: r, startAngle: -0.95, endAngle: 0.25, clockwise: false)
                ctx.setStrokeColor(rgba(56, 189, 248, CGFloat(1.0 - frac * 0.72) * 0.92))
                ctx.setLineWidth(1.5); ctx.strokePath()
            }
        } else if mood == "waiting" {
            for i in 0..<2 {
                let frac = snap.isAnimating ? (t * 0.95 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1.0) : Double(i) * 0.45
                let r = CGFloat(5.5 + frac * 8.0)
                ctx.beginPath()
                ctx.addArc(center: CGPoint(x: 47.0, y: 19.0), radius: r, startAngle: -1.1, endAngle: 0.1, clockwise: false)
                ctx.setStrokeColor(rgba(245, 158, 11, CGFloat(1.0 - frac * 0.72) * 0.92))
                ctx.setLineWidth(1.45); ctx.strokePath()
            }
        } else if happy {
            let fy = snap.isAnimating ? CGFloat(abs(sin(t * 7.0)) * 2.5) : 0
            drawVectorNote(in: ctx, x: 50.0, y: 12.0 - fy, color: rgba(52, 211, 153))
            drawVectorNote(in: ctx, x: 13.5, y: 14.0 - fy * 0.6, color: rgba(245, 158, 11))
        } else if mood == "error" {
            ctx.setStrokeColor(rgba(224, 90, 71, 0.94)); ctx.setLineWidth(1.75)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 49.5, y: 13.5)); ctx.addLine(to: CGPoint(x: 53.5, y: 17.5))
            ctx.move(to: CGPoint(x: 53.5, y: 13.5)); ctx.addLine(to: CGPoint(x: 49.5, y: 17.5))
            ctx.move(to: CGPoint(x: 10.5, y: 16.0)); ctx.addLine(to: CGPoint(x: 13.5, y: 13.0))
            ctx.strokePath()
        }
    }

    private static func drawRockyBasaltFallback(in ctx: CGContext, isDark: Bool) {
        let out = rgba(22, 20, 18)
        let stone = isDark ? rgba(98, 91, 82) : rgba(74, 67, 60)
        let top = isDark ? rgba(118, 110, 99) : rgba(92, 85, 76)
        let tunic = rgba(125, 155, 118, 0.94)
        let legs: [(CGPoint, CGPoint, CGPoint)] = [
            (CGPoint(x: 19, y: 32), CGPoint(x: 10, y: 40), CGPoint(x: 11, y: 55.5)),
            (CGPoint(x: 23, y: 36), CGPoint(x: 16, y: 46), CGPoint(x: 19, y: 56.5)),
            (CGPoint(x: 32, y: 37), CGPoint(x: 32, y: 48), CGPoint(x: 32, y: 56.5)),
            (CGPoint(x: 41, y: 36), CGPoint(x: 48, y: 46), CGPoint(x: 45, y: 56.5)),
            (CGPoint(x: 45, y: 32), CGPoint(x: 54, y: 40), CGPoint(x: 53, y: 55.5)),
        ]
        for (h, k, f) in legs {
            ctx.beginPath(); ctx.move(to: h); ctx.addLine(to: k); ctx.addLine(to: f)
            ctx.setStrokeColor(out); ctx.setLineWidth(5.4); ctx.strokePath()
            ctx.beginPath(); ctx.move(to: h); ctx.addLine(to: k); ctx.addLine(to: f)
            ctx.setStrokeColor(stone); ctx.setLineWidth(3.0); ctx.strokePath()
        }
        let hull = CGMutablePath()
        hull.addLines(between: [CGPoint(x: 31.5, y: 14), CGPoint(x: 46.5, y: 20), CGPoint(x: 48.5, y: 31), CGPoint(x: 41, y: 39), CGPoint(x: 23, y: 39), CGPoint(x: 15.5, y: 31), CGPoint(x: 17.5, y: 20)])
        hull.closeSubpath()
        ctx.addPath(hull); ctx.setFillColor(top); ctx.fillPath()
        ctx.addPath(hull); ctx.setStrokeColor(out); ctx.setLineWidth(1.8); ctx.strokePath()
        let sash = CGMutablePath()
        sash.addLines(between: [CGPoint(x: 35.5, y: 17), CGPoint(x: 43, y: 21), CGPoint(x: 41.5, y: 31.5), CGPoint(x: 35, y: 38), CGPoint(x: 31.5, y: 38), CGPoint(x: 34.5, y: 29)])
        sash.closeSubpath()
        ctx.addPath(sash); ctx.setFillColor(tunic); ctx.fillPath()
        ctx.addPath(sash); ctx.setStrokeColor(out); ctx.setLineWidth(1.1); ctx.strokePath()
    }
}
