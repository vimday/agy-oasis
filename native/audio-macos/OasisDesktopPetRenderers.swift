import AppKit
import CoreGraphics
import Foundation
import ImageIO

// OasisDesktopPetRenderers.swift
// Lazy raster asset cache (`assets/pet/{rocky,joi}.png` + `~/.gemini/oasis/pet-art/` overrides)
// and 2x Retina CoreGraphics renderers for:
// - `pup`: Authentic Korean Moonlab 线条小狗 duo — BOTH 小白 (Maltese) & 小金毛 (Golden Retriever)
// - `rocky`: Realistic Project Hail Mary blind volcanic-basalt Eridian + grounded mood props
// Joi hologram renderer, QuipBook, and shared glyphs live in OasisDesktopPetJoi.swift.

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

    // MARK: 3a. Authentic Korean 线条小狗 Duo — 小白 (Maltese) & 小金毛 (Golden Retriever)

    private static func drawPup(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke
        let ink = rgba(27, 24, 23)
        let wFill = isDark ? rgba(250, 248, 244) : rgba(255, 255, 255)
        let wShade = isDark ? rgba(234, 227, 214) : rgba(242, 236, 226)
        let gFill = isDark ? rgba(237, 185, 109) : rgba(242, 188, 107)
        let gEar = isDark ? rgba(215, 149, 66) : rgba(220, 153, 64)
        let gBelly = rgba(248, 221, 167)
        let halo = isDark ? rgba(250, 248, 244, 0.36) : rgba(27, 24, 23, 0.10)
        let blush = rgba(248, 155, 139, 0.65)

        // Sleep: 小白 marshmallow loaf curled fast asleep atop warm sleeping 小金毛!
        if mood == "sleep" && !isPoke {
            drawGroundShadow(in: ctx, cx: 32, cy: 58.2, rx: 23.0, ry: 2.4, alpha: isDark ? 0.36 : 0.16)
            let gBody = CGPath(roundedRect: CGRect(x: 10.5, y: 40.5, width: 42.0, height: 16.5), cornerWidth: 8.2, cornerHeight: 8.2, transform: nil)
            let gHead = CGPath(ellipseIn: CGRect(x: 39.5, y: 39.0, width: 19.0, height: 17.0), transform: nil)
            let wBody = CGPath(roundedRect: CGRect(x: 13.5, y: 31.5, width: 25.5, height: 12.0), cornerWidth: 6.0, cornerHeight: 6.0, transform: nil)
            let wHead = CGPath(ellipseIn: CGRect(x: 12.5, y: 30.0, width: 15.5, height: 13.5), transform: nil)
            for p in [gBody, gHead, wBody, wHead] {
                ctx.addPath(p); ctx.setStrokeColor(halo); ctx.setLineWidth(4.4); ctx.strokePath()
            }
            // Golden Retriever bottom loaf
            ctx.addPath(gBody); ctx.setFillColor(gFill); ctx.fillPath()
            ctx.addPath(gBody); ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()
            ctx.addPath(gHead); ctx.setFillColor(gFill); ctx.fillPath()
            ctx.addPath(gHead); ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()
            drawDuoEar(in: ctx, x: 47.0, y: 41.5, side: 1, angle: 0.18, w: 4.5, h: 9.0, fill: gEar, ink: ink, halo: nil)
            ctx.setFillColor(blush)
            ctx.fillEllipse(in: CGRect(x: 41.8, y: 49.5, width: 3.4, height: 2.0))
            ctx.fillEllipse(in: CGRect(x: 50.8, y: 49.5, width: 3.4, height: 2.0))
            ctx.setStrokeColor(ink); ctx.setLineWidth(1.4)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 43.0, y: 47.8)); ctx.addQuadCurve(to: CGPoint(x: 46.2, y: 47.8), control: CGPoint(x: 44.6, y: 49.6))
            ctx.move(to: CGPoint(x: 49.2, y: 47.8)); ctx.addQuadCurve(to: CGPoint(x: 52.4, y: 47.8), control: CGPoint(x: 50.8, y: 49.6))
            ctx.strokePath()
            ctx.setFillColor(ink); ctx.fillEllipse(in: CGRect(x: 46.6, y: 49.2, width: 2.4, height: 1.9))

            // Maltese top marshmallow loaf
            ctx.addPath(wBody); ctx.setFillColor(wFill); ctx.fillPath()
            ctx.addPath(wBody); ctx.setStrokeColor(ink); ctx.setLineWidth(1.9); ctx.strokePath()
            ctx.addPath(wHead); ctx.setFillColor(wFill); ctx.fillPath()
            ctx.addPath(wHead); ctx.setStrokeColor(ink); ctx.setLineWidth(1.9); ctx.strokePath()
            drawDuoEar(in: ctx, x: 22.8, y: 32.8, side: 1, angle: 0.2, w: 3.6, h: 6.8, fill: wShade, ink: ink, halo: nil)
            ctx.setFillColor(blush)
            ctx.fillEllipse(in: CGRect(x: 14.8, y: 38.0, width: 2.8, height: 1.7))
            ctx.fillEllipse(in: CGRect(x: 21.8, y: 38.0, width: 2.8, height: 1.7))
            ctx.setStrokeColor(ink); ctx.setLineWidth(1.3)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 15.8, y: 36.8)); ctx.addQuadCurve(to: CGPoint(x: 18.6, y: 36.8), control: CGPoint(x: 17.2, y: 38.4))
            ctx.move(to: CGPoint(x: 21.0, y: 36.8)); ctx.addQuadCurve(to: CGPoint(x: 23.8, y: 36.8), control: CGPoint(x: 22.4, y: 38.4))
            ctx.strokePath()
            ctx.setFillColor(ink); ctx.fillEllipse(in: CGRect(x: 18.8, y: 38.0, width: 2.1, height: 1.6))

            drawVectorZ(in: ctx, x: 41.0, y: 27.5, size: 5.0, color: isDark ? rgba(203, 213, 225, 0.88) : rgba(87, 83, 78, 0.85), width: 1.5)
            drawVectorZ(in: ctx, x: 47.2, y: 20.5, size: 4.0, color: isDark ? rgba(203, 213, 225, 0.56) : rgba(87, 83, 78, 0.55), width: 1.3)
            return
        }

        let hopY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 8.5 : 5.8))
            : (happy ? -CGFloat(abs(sin(t * 7.5)) * 4.8) : (mood == "working" ? CGFloat(sin(t * 10.0) * 0.8) : CGFloat(sin(t * 2.4) * 0.5))))
        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 32.0) * 1.8) : 0
        let wagFreq = happy ? 15.0 : (mood == "working" ? 9.0 : (mood == "error" ? 0.0 : 4.0))
        let wag = snap.isAnimating ? CGFloat(sin(t * wagFreq) * (happy ? 4.2 : 2.0)) : 0

        drawGroundShadow(in: ctx, cx: 32 + shakeX, cy: 58.2, rx: happy ? 19.5 : 22.0, ry: 2.3, alpha: isDark ? 0.36 : 0.16)

        ctx.saveGState()
        ctx.translateBy(x: shakeX, y: hopY)

        // --- 1. GOLDEN RETRIEVER (小金毛, right-back) ---
        let gTailTip = CGPoint(x: 59.5 + wag * 0.35, y: 38.0 - wag * 0.5)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 50.5, y: 47.0)); ctx.addQuadCurve(to: gTailTip, control: CGPoint(x: 57.5, y: 44.5))
        ctx.setStrokeColor(halo); ctx.setLineWidth(4.8); ctx.strokePath()
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 50.5, y: 47.0)); ctx.addQuadCurve(to: gTailTip, control: CGPoint(x: 57.5, y: 44.5))
        ctx.setStrokeColor(ink); ctx.setLineWidth(2.2); ctx.strokePath()

        let gBody = CGPath(roundedRect: CGRect(x: 32.5, y: 34.0, width: 19.5, height: 21.5), cornerWidth: 8.5, cornerHeight: 8.0, transform: nil)
        ctx.addPath(gBody); ctx.setStrokeColor(halo); ctx.setLineWidth(4.4); ctx.strokePath()
        ctx.addPath(gBody); ctx.setFillColor(gFill); ctx.fillPath()
        ctx.addPath(gBody); ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()
        ctx.setFillColor(gBelly)
        ctx.fillEllipse(in: CGRect(x: 37.2, y: 42.0, width: 10.2, height: 10.5))

        // Golden paws / mood prop (coffee mug when working, comforting paw on error)
        if mood == "working" {
            let mug = CGPath(roundedRect: CGRect(x: 49.5, y: 41.0, width: 6.5, height: 8.5), cornerWidth: 1.8, cornerHeight: 1.8, transform: nil)
            ctx.addPath(mug); ctx.setFillColor(rgba(250, 248, 244)); ctx.fillPath()
            ctx.addPath(mug); ctx.setStrokeColor(ink); ctx.setLineWidth(1.4); ctx.strokePath()
            ctx.setStrokeColor(rgba(168, 162, 158)); ctx.setLineWidth(1.1)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 56.0, y: 43.0)); ctx.addCurve(to: CGPoint(x: 56.0, y: 47.2), control1: CGPoint(x: 58.6, y: 43.0), control2: CGPoint(x: 58.6, y: 47.2))
            ctx.move(to: CGPoint(x: 51.5, y: 38.8)); ctx.addLine(to: CGPoint(x: 51.8, y: 36.2))
            ctx.move(to: CGPoint(x: 54.0, y: 38.8)); ctx.addLine(to: CGPoint(x: 54.3, y: 36.2))
            ctx.strokePath()
        } else if mood == "error" && !isPoke {
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 35.0, y: 38.5)); ctx.addQuadCurve(to: CGPoint(x: 27.0, y: 40.5), control: CGPoint(x: 30.5, y: 37.0))
            ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()
        } else {
            for px in [36.0, 45.0] as [CGFloat] {
                let p = CGPath(roundedRect: CGRect(x: px, y: 52.0, width: 4.4, height: 5.5), cornerWidth: 2.0, cornerHeight: 2.0, transform: nil)
                ctx.addPath(p); ctx.setFillColor(gFill); ctx.fillPath()
                ctx.addPath(p); ctx.setStrokeColor(ink); ctx.setLineWidth(1.7); ctx.strokePath()
            }
        }

        // Golden Retriever head
        let gTilt: CGFloat = happy ? -0.12 : (mood == "reading" ? -0.17 : (mood == "error" ? -0.15 : 0))
        ctx.saveGState()
        ctx.translateBy(x: 42.5, y: 24.0)
        ctx.rotate(by: gTilt)
        drawDuoEar(in: ctx, x: -10.2, y: -4.8, side: -1, angle: 0.08, w: 5.2, h: 10.6, fill: gEar, ink: ink, halo: halo)
        drawDuoEar(in: ctx, x: 10.2, y: -4.8, side: 1, angle: -0.08, w: 5.2, h: 10.6, fill: gEar, ink: ink, halo: halo)
        let gHead = CGPath(ellipseIn: CGRect(x: -11.5, y: -10.5, width: 23.0, height: 21.0), transform: nil)
        ctx.addPath(gHead); ctx.setStrokeColor(halo); ctx.setLineWidth(4.4); ctx.strokePath()
        ctx.addPath(gHead); ctx.setFillColor(gFill); ctx.fillPath()
        ctx.addPath(gHead); ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()
        ctx.setFillColor(rgba(248, 155, 139, 0.45))
        ctx.fillEllipse(in: CGRect(x: -8.6, y: 2.4, width: 3.6, height: 2.1))
        ctx.fillEllipse(in: CGRect(x: 5.0, y: 2.4, width: 3.6, height: 2.1))
        drawDuoEyes(in: ctx, leftX: -4.0, rightX: 4.0, y: 0.4, happy: happy, dizzy: false, blinking: snap.blinking, ink: ink)
        if mood == "error" && !isPoke {
            ctx.setStrokeColor(ink); ctx.setLineWidth(1.2)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: -5.5, y: -1.8)); ctx.addLine(to: CGPoint(x: -2.5, y: -2.8))
            ctx.move(to: CGPoint(x: 5.5, y: -1.8)); ctx.addLine(to: CGPoint(x: 2.5, y: -2.8))
            ctx.strokePath()
        }
        ctx.setFillColor(ink); ctx.fillEllipse(in: CGRect(x: -1.3, y: 2.2, width: 2.6, height: 2.0))
        ctx.setStrokeColor(ink); ctx.setLineWidth(1.35)
        ctx.beginPath()
        if mood == "error" && !isPoke {
            ctx.move(to: CGPoint(x: -2.0, y: 5.8)); ctx.addQuadCurve(to: CGPoint(x: 2.0, y: 5.8), control: CGPoint(x: 0.0, y: 4.5))
        } else {
            ctx.move(to: CGPoint(x: -2.4, y: 5.0)); ctx.addQuadCurve(to: CGPoint(x: 0.0, y: 5.2), control: CGPoint(x: -1.2, y: 6.5))
            ctx.addQuadCurve(to: CGPoint(x: 2.4, y: 5.0), control: CGPoint(x: 1.2, y: 6.5))
        }
        ctx.strokePath()
        ctx.restoreGState()

        // --- 2. MALTESE (小白, front-left) ---
        ctx.saveGState()
        if happy { ctx.translateBy(x: 3.0, y: -1.0) }

        let wTailEnd = mood == "error" && !isPoke ? CGPoint(x: 9.0, y: 54.0) : CGPoint(x: 6.5 - wag * 0.4, y: 42.5 - wag * 0.3)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 14.0, y: 49.0)); ctx.addQuadCurve(to: wTailEnd, control: CGPoint(x: 8.0, y: 48.0))
        ctx.setStrokeColor(halo); ctx.setLineWidth(4.5); ctx.strokePath()
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 14.0, y: 49.0)); ctx.addQuadCurve(to: wTailEnd, control: CGPoint(x: 8.0, y: 48.0))
        ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()

        let wBody = CGPath(roundedRect: CGRect(x: 13.5, y: 40.5, width: 16.5, height: 16.0), cornerWidth: 7.5, cornerHeight: 7.0, transform: nil)
        ctx.addPath(wBody); ctx.setStrokeColor(halo); ctx.setLineWidth(4.4); ctx.strokePath()
        ctx.addPath(wBody); ctx.setFillColor(wFill); ctx.fillPath()
        ctx.addPath(wBody); ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()

        // Maltese paws (typing alternates on working)
        let tapL: CGFloat = (mood == "working" && snap.isAnimating) ? CGFloat(max(0, sin(t * 15.0)) * 2.8) : 0
        let tapR: CGFloat = (mood == "working" && snap.isAnimating) ? CGFloat(max(0, sin(t * 15.0 + .pi)) * 2.8) : 0
        for (px, lift) in [(16.2, tapL), (24.0, tapR)] as [(CGFloat, CGFloat)] {
            let p = CGPath(roundedRect: CGRect(x: px, y: 52.2 - lift, width: 4.0, height: 5.0), cornerWidth: 1.9, cornerHeight: 1.9, transform: nil)
            ctx.addPath(p); ctx.setFillColor(wFill); ctx.fillPath()
            ctx.addPath(p); ctx.setStrokeColor(ink); ctx.setLineWidth(1.7); ctx.strokePath()
        }

        // Maltese head
        let wTilt: CGFloat = happy ? 0.12 : (mood == "reading" ? 0.17 : (mood == "working" ? -0.07 : 0))
        ctx.saveGState()
        ctx.translateBy(x: 22.0, y: 31.5)
        ctx.rotate(by: wTilt)
        let leftEarAngle: CGFloat = (mood == "waiting") ? 1.05 : (happy ? 0.35 : 0.05)
        drawDuoEar(in: ctx, x: -9.5, y: -4.2, side: -1, angle: leftEarAngle, w: 4.4, h: 9.2, fill: wShade, ink: ink, halo: halo)
        drawDuoEar(in: ctx, x: 9.5, y: -4.2, side: 1, angle: happy ? -0.35 : -0.05, w: 4.4, h: 9.2, fill: wShade, ink: ink, halo: halo)
        let wHead = CGPath(ellipseIn: CGRect(x: -10.5, y: -9.2, width: 21.0, height: 18.8), transform: nil)
        ctx.addPath(wHead); ctx.setStrokeColor(halo); ctx.setLineWidth(4.4); ctx.strokePath()
        ctx.addPath(wHead); ctx.setFillColor(wFill); ctx.fillPath()
        ctx.addPath(wHead); ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()
        ctx.setFillColor(blush)
        ctx.fillEllipse(in: CGRect(x: -8.0, y: 2.0, width: 3.4, height: 2.0))
        ctx.fillEllipse(in: CGRect(x: 4.6, y: 2.0, width: 3.4, height: 2.0))
        drawDuoEyes(in: ctx, leftX: -3.6, rightX: 3.6, y: 0.0, happy: happy, dizzy: mood == "error" && !isPoke, blinking: snap.blinking, ink: ink)
        if mood == "working" {
            ctx.setStrokeColor(ink); ctx.setLineWidth(1.2)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: -5.4, y: -2.6)); ctx.addLine(to: CGPoint(x: -2.4, y: -1.6))
            ctx.move(to: CGPoint(x: 5.4, y: -2.6)); ctx.addLine(to: CGPoint(x: 2.4, y: -1.6))
            ctx.strokePath()
        }
        ctx.setFillColor(ink); ctx.fillEllipse(in: CGRect(x: -1.2, y: 1.8, width: 2.4, height: 1.9))
        ctx.setStrokeColor(ink); ctx.setLineWidth(1.3)
        ctx.beginPath()
        if mood == "error" && !isPoke {
            ctx.move(to: CGPoint(x: -2.2, y: 5.2)); ctx.addQuadCurve(to: CGPoint(x: 2.2, y: 5.2), control: CGPoint(x: 0.0, y: 3.8))
        } else if mood == "waiting" {
            ctx.addEllipse(in: CGRect(x: -1.1, y: 4.2, width: 2.2, height: 2.2))
        } else {
            ctx.move(to: CGPoint(x: -2.2, y: 4.4)); ctx.addQuadCurve(to: CGPoint(x: 0.0, y: 4.6), control: CGPoint(x: -1.1, y: 5.8))
            ctx.addQuadCurve(to: CGPoint(x: 2.2, y: 4.4), control: CGPoint(x: 1.1, y: 5.8))
        }
        ctx.strokePath()
        ctx.restoreGState()
        ctx.restoreGState()

        // --- 3. Duo Mood Props ---
        if mood == "working" {
            let kb = CGPath(roundedRect: CGRect(x: 7.0, y: 54.0, width: 26.0, height: 3.4), cornerWidth: 1.4, cornerHeight: 1.4, transform: nil)
            ctx.addPath(kb); ctx.setFillColor(isDark ? rgba(51, 65, 85) : rgba(226, 232, 240)); ctx.fillPath()
            ctx.addPath(kb); ctx.setStrokeColor(ink); ctx.setLineWidth(1.3); ctx.strokePath()
            drawSparkle(in: ctx, cx: 8.5, cy: 22.0, r: 2.8, color: rgba(245, 158, 11))
        } else if mood == "reading" {
            let scanY = snap.isAnimating ? CGFloat(sin(t * 4.0) * 1.8) : 0
            ctx.setFillColor(rgba(56, 189, 248, 0.22))
            ctx.fillEllipse(in: CGRect(x: 4.2, y: 37.2 + scanY, width: 9.6, height: 9.6))
            ctx.setStrokeColor(isDark ? rgba(203, 213, 225) : rgba(51, 65, 85)); ctx.setLineWidth(1.6)
            ctx.strokeEllipse(in: CGRect(x: 4.2, y: 37.2 + scanY, width: 9.6, height: 9.6))
            ctx.beginPath(); ctx.move(to: CGPoint(x: 12.5, y: 45.5 + scanY)); ctx.addLine(to: CGPoint(x: 16.0, y: 49.0 + scanY))
            ctx.setLineWidth(2.0); ctx.strokePath()
        } else if mood == "waiting" {
            drawVectorQuestion(in: ctx, cx: 29.0, cy: 13.0 + (snap.isAnimating ? CGFloat(sin(t * 4.5) * 1.4) : 0), color: rgba(245, 158, 11))
        } else if happy {
            let fy = snap.isAnimating ? CGFloat(sin(t * 6.0) * 1.5) : 0
            drawVectorHeart(in: ctx, cx: 29.0, cy: 12.5 + fy, size: 4.2, color: rgba(244, 93, 107))
            drawVectorHeart(in: ctx, cx: 17.0, cy: 16.5 - fy * 0.6, size: 2.8, color: rgba(251, 113, 133))
            drawSparkle(in: ctx, cx: 55.0, cy: 14.0, r: 2.6, color: rgba(245, 158, 11))
        } else if mood == "error" {
            drawVectorExclamation(in: ctx, cx: 27.5, cy: 14.5, color: rgba(225, 29, 72))
        }

        ctx.restoreGState()
    }

    private static func drawDuoEar(
        in ctx: CGContext, x: CGFloat, y: CGFloat, side: CGFloat, angle: CGFloat,
        w: CGFloat, h: CGFloat, fill: CGColor, ink: CGColor, halo: CGColor?
    ) {
        ctx.saveGState()
        ctx.translateBy(x: x, y: y)
        ctx.rotate(by: angle)
        let ear = CGMutablePath()
        ear.move(to: .zero)
        ear.addCurve(to: CGPoint(x: side * w * 0.72, y: h), control1: CGPoint(x: side * w * 1.15, y: h * 0.16), control2: CGPoint(x: side * w * 1.35, y: h * 0.72))
        ear.addCurve(to: CGPoint(x: -side * 0.6, y: h * 0.3), control1: CGPoint(x: side * w * 0.12, y: h * 1.12), control2: CGPoint(x: -side * 1.0, y: h * 0.7))
        ear.closeSubpath()
        if let halo { ctx.addPath(ear); ctx.setStrokeColor(halo); ctx.setLineWidth(3.8); ctx.strokePath() }
        ctx.addPath(ear); ctx.setFillColor(fill); ctx.fillPath()
        ctx.addPath(ear); ctx.setStrokeColor(ink); ctx.setLineWidth(1.85); ctx.strokePath()
        ctx.restoreGState()
    }

    private static func drawDuoEyes(
        in ctx: CGContext, leftX: CGFloat, rightX: CGFloat, y: CGFloat,
        happy: Bool, dizzy: Bool, blinking: Bool, ink: CGColor
    ) {
        for ex in [leftX, rightX] {
            if happy {
                ctx.setStrokeColor(ink); ctx.setLineWidth(1.55)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: ex - 1.8, y: y + 0.5)); ctx.addQuadCurve(to: CGPoint(x: ex + 1.8, y: y + 0.5), control: CGPoint(x: ex, y: y - 2.4))
                ctx.strokePath()
            } else if dizzy {
                ctx.setStrokeColor(ink); ctx.setLineWidth(1.35)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: ex - 1.4, y: y - 1.4)); ctx.addLine(to: CGPoint(x: ex + 1.4, y: y + 1.4))
                ctx.move(to: CGPoint(x: ex + 1.4, y: y - 1.4)); ctx.addLine(to: CGPoint(x: ex - 1.4, y: y + 1.4))
                ctx.strokePath()
            } else if blinking {
                ctx.setStrokeColor(ink); ctx.setLineWidth(1.4)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: ex - 1.6, y: y)); ctx.addQuadCurve(to: CGPoint(x: ex + 1.6, y: y), control: CGPoint(x: ex, y: y + 1.2))
                ctx.strokePath()
            } else {
                ctx.setFillColor(ink); ctx.fillEllipse(in: CGRect(x: ex - 1.55, y: y - 1.55, width: 3.1, height: 3.1))
                ctx.setFillColor(rgba(255, 255, 255, 0.92)); ctx.fillEllipse(in: CGRect(x: ex - 0.85, y: y - 1.15, width: 1.0, height: 1.0))
            }
        }
    }

    // MARK: 3b. Authentic Project Hail Mary Rocky (Realistic Blind Volcanic-Basalt Eridian)

    private static func drawRocky(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke

        drawGroundShadow(in: ctx, cx: 32, cy: 58.2, rx: mood == "sleep" ? 20.0 : (mood == "error" ? 24.0 : 22.0), ry: 2.3, alpha: isDark ? 0.40 : 0.16)

        // Subtle warm mineral separation rim on dark backgrounds so volcanic basalt pops cleanly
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

        // Physically grounded Project Hail Mary mood props (ZERO sci-fi eyes/LEDs!)
        if mood == "sleep" && !isPoke {
            drawVectorZ(in: ctx, x: 42.0, y: 27.5, size: 5.2, color: isDark ? rgba(226, 232, 240, 0.90) : rgba(68, 64, 60, 0.85), width: 1.6)
            drawVectorZ(in: ctx, x: 48.2, y: 20.0, size: 4.0, color: isDark ? rgba(226, 232, 240, 0.56) : rgba(68, 64, 60, 0.55), width: 1.35)
        } else if mood == "working" {
            let xeno = CGPath(roundedRect: CGRect(x: 20.5, y: 44.0, width: 12.5, height: 5.0), cornerWidth: 1.4, cornerHeight: 1.4, transform: nil)
            ctx.addPath(xeno); ctx.setFillColor(rgba(181, 157, 114, 0.92)); ctx.fillPath()
            ctx.addPath(xeno); ctx.setStrokeColor(rgba(20, 18, 16)); ctx.setLineWidth(1.2); ctx.strokePath()
            ctx.saveGState()
            ctx.translateBy(x: 38.0, y: 45.0)
            ctx.rotate(by: -0.35 + (snap.isAnimating ? CGFloat(sin(t * 16.0) * 0.22) : 0))
            ctx.setStrokeColor(rgba(226, 232, 240)); ctx.setLineWidth(1.9)
            ctx.beginPath(); ctx.move(to: CGPoint(x: -4.0, y: 0)); ctx.addLine(to: CGPoint(x: 6.5, y: 0)); ctx.strokePath()
            ctx.strokeEllipse(in: CGRect(x: 5.5, y: -2.2, width: 4.0, height: 4.4))
            ctx.restoreGState()
        } else if mood == "reading" {
            for i in 0..<2 {
                let frac = snap.isAnimating ? (t * 0.85 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1.0) : Double(i) * 0.45
                let r = CGFloat(8.0 + frac * 9.5)
                ctx.beginPath()
                ctx.addArc(center: CGPoint(x: 45.0, y: 22.0), radius: r, startAngle: -0.95, endAngle: 0.25, clockwise: false)
                ctx.setStrokeColor(rgba(56, 189, 248, CGFloat(1.0 - frac * 0.72) * 0.92))
                ctx.setLineWidth(1.5); ctx.strokePath()
            }
        } else if mood == "waiting" {
            for i in 0..<2 {
                let frac = snap.isAnimating ? (t * 0.95 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1.0) : Double(i) * 0.45
                let r = CGFloat(5.5 + frac * 7.5)
                ctx.beginPath()
                ctx.addArc(center: CGPoint(x: 48.0, y: 21.0), radius: r, startAngle: -1.1, endAngle: 0.1, clockwise: false)
                ctx.setStrokeColor(rgba(245, 158, 11, CGFloat(1.0 - frac * 0.72) * 0.90))
                ctx.setLineWidth(1.4); ctx.strokePath()
            }
        } else if happy {
            let fy = snap.isAnimating ? CGFloat(abs(sin(t * 7.0)) * 2.5) : 0
            drawVectorNote(in: ctx, x: 50.0, y: 12.5 - fy, color: rgba(52, 211, 153))
            drawVectorNote(in: ctx, x: 13.5, y: 14.5 - fy * 0.6, color: rgba(245, 158, 11))
        } else if mood == "error" {
            ctx.setStrokeColor(rgba(224, 90, 71, 0.94)); ctx.setLineWidth(1.75)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 49.5, y: 14.0)); ctx.addLine(to: CGPoint(x: 53.5, y: 18.0))
            ctx.move(to: CGPoint(x: 53.5, y: 14.0)); ctx.addLine(to: CGPoint(x: 49.5, y: 18.0))
            ctx.move(to: CGPoint(x: 10.5, y: 16.5)); ctx.addLine(to: CGPoint(x: 13.5, y: 13.5))
            ctx.strokePath()
        }
    }

    private static func drawRockyBasaltFallback(in ctx: CGContext, isDark: Bool) {
        let out = rgba(22, 20, 18)
        let stone = isDark ? rgba(98, 91, 82) : rgba(74, 67, 60)
        let top = isDark ? rgba(118, 110, 99) : rgba(92, 85, 76)
        let cloth = rgba(185, 152, 110, 0.9)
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
        ctx.addPath(sash); ctx.setFillColor(cloth); ctx.fillPath()
        ctx.addPath(sash); ctx.setStrokeColor(out); ctx.setLineWidth(1.1); ctx.strokePath()
    }
}
