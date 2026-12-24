import AppKit
import CoreGraphics
import Foundation
import ImageIO

// OasisDesktopPetRenderers.swift
// Lazy raster asset cache (`assets/pet/{pup,rocky,joi}.png` + `~/.gemini/oasis/pet-art/` overrides)
// and 2x Retina CoreGraphics renderers for:
// - `pup`: Authentic Korean Moonlab 线条小狗 duo (小白 & 小金毛) desktop buddy sprite + mood FX
// - `rocky`: Authentic 2026 Project Hail Mary blind volcanic-basalt Eridian in olive tunic + mood FX
// Joi neon-pink hologram renderer, QuipBook, and shared glyphs live in OasisDesktopPetJoi.swift.

enum PetArtCache {
    private static var images: [String: CGImage] = [:]
    private static var checked: Set<String> = []
    private static let maxBytes: UInt64 = 256 * 1024

    static func releaseAll() {
        images.removeAll(keepingCapacity: false)
        checked.removeAll(keepingCapacity: false)
    }

    static func image(for id: String) -> CGImage? {
        if let cached = images[id] { return cached }
        if checked.contains(id) { return nil }
        checked.insert(id)
        for url in candidateURLs(for: id) {
            if let img = loadSafePng(at: url) {
                images[id] = img
                return img
            }
        }
        return nil
    }

    private static func candidateURLs(for id: String) -> [URL] {
        var urls: [URL] = []
        let env = ProcessInfo.processInfo.environment
        let oasisHome = (env["AGY_OASIS_HOME"]?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap { $0.isEmpty ? nil : $0 }
            ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent(".gemini/oasis").path
        urls.append(URL(fileURLWithPath: oasisHome).appendingPathComponent("pet-art/\(id).png"))

        let exe = URL(fileURLWithPath: CommandLine.arguments.first ?? "").resolvingSymlinksInPath()
        let binDir = exe.deletingLastPathComponent()
        urls.append(binDir.appendingPathComponent("../assets/pet/\(id).png").standardizedFileURL)
        urls.append(binDir.appendingPathComponent("../../../plugin/assets/pet/\(id).png").standardizedFileURL)
        return urls
    }

    private static func loadSafePng(at url: URL) -> CGImage? {
        let fm = FileManager.default
        guard let attrs = try? fm.attributesOfItem(atPath: url.path),
              let ftype = attrs[.type] as? FileAttributeType, ftype == .typeRegular,
              let size = attrs[.size] as? NSNumber, size.uint64Value > 8, size.uint64Value <= maxBytes,
              let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return CGImageSourceCreateImageAtIndex(src, 0, nil)
    }
}

enum PetVectorRenderer {

    static func drawCharacter(in ctx: CGContext, rect: CGRect, snap: PetRenderSnapshot, isDark: Bool) {
        ctx.saveGState()
        // Flipped 64x64 normalized grid: (0,0) top-left, (64,64) bottom-right, y=58 baseline.
        ctx.translateBy(x: rect.minX, y: rect.minY + rect.height)
        ctx.scaleBy(x: rect.width / 64.0, y: -rect.height / 64.0)
        ctx.setLineCap(.round)
        ctx.setLineJoin(.round)

        switch snap.state.character {
        case "rocky": drawRocky(in: ctx, snap: snap, isDark: isDark)
        case "joi":   drawJoi(in: ctx, snap: snap, isDark: isDark)
        default:      drawPup(in: ctx, snap: snap, isDark: isDark)
        }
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

    // MARK: 3a. Authentic Korean Moonlab 线条小狗 Duo — 小白 & 小金毛 Desktop Pet

    private static func drawPup(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke

        drawGroundShadow(in: ctx, cx: 32, cy: 58.2, rx: mood == "sleep" ? 21.0 : 23.0, ry: 2.3, alpha: isDark ? 0.36 : 0.16)

        if isDark {
            if let glow = CGGradient(
                colorsSpace: petRgbSpace,
                colors: [rgba(253, 232, 208, 0.22), rgba(253, 232, 208, 0.05), rgba(253, 232, 208, 0.0)] as CFArray,
                locations: [0.0, 0.65, 1.0]
            ) {
                ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 32, y: 35), startRadius: 2, endCenter: CGPoint(x: 32, y: 35), endRadius: 26, options: [])
            }
        }

        let hopY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 8.5 : 5.8))
            : (happy ? -2.8 - CGFloat(abs(sin(t * 7.5)) * 3.8) : (mood == "working" ? CGFloat(sin(t * 11.0) * 0.9) : CGFloat(sin(t * 2.4) * 0.5))))
        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 32.0) * 1.8) : 0
        let sleepY: CGFloat = (mood == "sleep" && !isPoke) ? 5.5 : 0
        let tilt: CGFloat = (mood == "reading") ? 0.075 : (mood == "working" ? -0.04 : (mood == "error" && !isPoke ? -0.07 : (happy ? CGFloat(sin(t * 7.5) * 0.06) : 0)))

        ctx.saveGState()
        ctx.translateBy(x: 32.0 + shakeX, y: 34.0 + hopY + sleepY)
        ctx.rotate(by: tilt)
        if mood == "sleep" && !isPoke { ctx.scaleBy(x: 0.95, y: 0.92) }
        ctx.translateBy(x: -32.0, y: -34.0)

        if let sprite = PetArtCache.image(for: "pup") {
            drawUprightImage(in: ctx, image: sprite, rect: CGRect(x: 3.0, y: 5.0, width: 58.0, height: 54.0), alpha: (mood == "sleep" && !isPoke) ? 0.82 : 1.0)
        } else {
            drawPupFallback(in: ctx, isDark: isDark)
        }
        ctx.restoreGState()

        // Expressive desktop-pet mood FX around the 小白 & 小金毛 duo
        if mood == "sleep" && !isPoke {
            drawVectorZ(in: ctx, x: 44.0, y: 24.0, size: 5.0, color: isDark ? rgba(226, 232, 240, 0.90) : rgba(68, 64, 60, 0.86), width: 1.55)
            drawVectorZ(in: ctx, x: 50.0, y: 17.0, size: 4.0, color: isDark ? rgba(226, 232, 240, 0.58) : rgba(68, 64, 60, 0.54), width: 1.35)
        } else if mood == "working" {
            let bob = snap.isAnimating ? CGFloat(sin(t * 8.0) * 1.3) : 0
            drawSparkle(in: ctx, cx: 8.5, cy: 20.5 + bob, r: 3.0, color: rgba(245, 158, 11))
            drawSparkle(in: ctx, cx: 55.5, cy: 17.0 - bob, r: 2.3, color: rgba(244, 114, 182))
            drawVectorNote(in: ctx, x: 13.5, y: 13.5 + bob * 0.6, color: rgba(56, 189, 248))
        } else if mood == "reading" {
            let scanY = snap.isAnimating ? CGFloat(sin(t * 4.0) * 1.6) : 0
            ctx.setFillColor(rgba(56, 189, 248, 0.22))
            ctx.fillEllipse(in: CGRect(x: 5.8, y: 12.8 + scanY, width: 10.4, height: 10.4))
            ctx.setStrokeColor(isDark ? rgba(226, 232, 240) : rgba(51, 65, 85)); ctx.setLineWidth(1.65)
            ctx.strokeEllipse(in: CGRect(x: 5.8, y: 12.8 + scanY, width: 10.4, height: 10.4))
            ctx.beginPath(); ctx.move(to: CGPoint(x: 14.8, y: 21.8 + scanY)); ctx.addLine(to: CGPoint(x: 18.8, y: 25.8 + scanY))
            ctx.setLineWidth(2.1); ctx.strokePath()
        } else if mood == "waiting" {
            drawVectorQuestion(in: ctx, cx: 52.5, cy: 13.5 + (snap.isAnimating ? CGFloat(sin(t * 4.5) * 1.4) : 0), color: rgba(245, 158, 11))
        } else if happy {
            let fy = snap.isAnimating ? CGFloat(sin(t * 6.0) * 1.6) : 0
            drawVectorHeart(in: ctx, cx: 12.0, cy: 16.0 + fy, size: 3.8, color: rgba(244, 93, 107))
            drawVectorHeart(in: ctx, cx: 53.0, cy: 14.0 - fy * 0.7, size: 3.3, color: rgba(251, 113, 133))
            drawSparkle(in: ctx, cx: 32.0, cy: 9.0 - fy * 0.5, r: 2.8, color: rgba(245, 158, 11))
        } else if mood == "error" {
            drawVectorExclamation(in: ctx, cx: 52.0, cy: 14.0, color: rgba(225, 29, 72))
        }
    }

    private static func drawPupFallback(in ctx: CGContext, isDark: Bool) {
        let ink = rgba(27, 24, 23)
        let wFill = isDark ? rgba(250, 248, 244) : rgba(255, 255, 255)
        let gFill = rgba(244, 190, 110)
        let gHead = CGPath(ellipseIn: CGRect(x: 31.0, y: 14.0, width: 22.0, height: 20.5), transform: nil)
        let gBody = CGPath(roundedRect: CGRect(x: 32.5, y: 34.0, width: 19.0, height: 21.0), cornerWidth: 8.0, cornerHeight: 8.0, transform: nil)
        let wHead = CGPath(ellipseIn: CGRect(x: 11.5, y: 22.5, width: 20.5, height: 18.5), transform: nil)
        let wBody = CGPath(roundedRect: CGRect(x: 13.5, y: 40.5, width: 16.5, height: 15.5), cornerWidth: 7.0, cornerHeight: 7.0, transform: nil)
        for (p, fill) in [(gBody, gFill), (gHead, gFill), (wBody, wFill), (wHead, wFill)] {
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

        drawGroundShadow(in: ctx, cx: 32, cy: 58.2, rx: mood == "sleep" ? 20.0 : (mood == "error" ? 24.0 : 22.0), ry: 2.3, alpha: isDark ? 0.40 : 0.16)

        if isDark {
            if let glow = CGGradient(
                colorsSpace: petRgbSpace,
                colors: [rgba(218, 200, 174, 0.28), rgba(168, 155, 135, 0.08), rgba(168, 155, 135, 0.0)] as CFArray,
                locations: [0.0, 0.62, 1.0]
            ) {
                ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 32, y: 34), startRadius: 2, endCenter: CGPoint(x: 32, y: 34), endRadius: 26, options: [])
            }
        }

        let bobY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 7.5 : 5.2))
            : (happy ? -2.8 - CGFloat(abs(sin(t * 7.2)) * 3.0) : (mood == "working" ? CGFloat(sin(t * 13.0) * 0.9) : CGFloat(sin(t * 2.2) * 0.5))))
        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 34.0) * 1.9) : 0
        let sleepY: CGFloat = (mood == "sleep" && !isPoke) ? 7.0 : 0
        let tilt: CGFloat = (mood == "reading") ? 0.13 : (mood == "working" ? -0.06 : (mood == "error" && !isPoke ? -0.07 : (happy ? CGFloat(sin(t * 7.0) * 0.07) : 0)))

        ctx.saveGState()
        ctx.translateBy(x: 32.0 + shakeX, y: 33.0 + bobY + sleepY)
        ctx.rotate(by: tilt)
        if mood == "sleep" && !isPoke { ctx.scaleBy(x: 0.94, y: 0.90) }
        ctx.translateBy(x: -32.0, y: -33.0)

        if let sprite = PetArtCache.image(for: "rocky") {
            drawUprightImage(in: ctx, image: sprite, rect: CGRect(x: 4.0, y: 4.0, width: 56.0, height: 56.0), alpha: (mood == "sleep" && !isPoke) ? 0.78 : 1.0)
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
