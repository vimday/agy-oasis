import AppKit
import CoreGraphics
import Foundation

// MARK: - 2. Quips & Color Utilities

enum PetQuipBook {
    private static let pokeEn: [String: [String]] = [
        "pup": ["*wag wag*", "Ready when you are!", "Sniffing for bugs…", "Good build!", "Pet received!"],
        "rocky": ["Amaze!", "Knuckle bump?", "Good good good!", "Jazz hands!", "Math checks out!"],
        "joi": ["All systems luminous.", "Right here with you.", "Signal crystal clear.", "A good day to build.", "Hologram calibrated."],
    ]
    private static let pokeZh: [String: [String]] = [
        "pup": ["摇尾巴～", "随时待命！", "正在嗅探 bug…", "构建漂亮！", "摸摸头收到！"],
        "rocky": ["太棒了！", "碰个拳？", "好极了好极了！", "爵士手！", "计算完全吻合！"],
        "joi": ["全息信号清晰。", "一直陪在你身旁。", "光束已校准。", "今天适合写代码。", "系统光洁如新。"],
    ]

    private static let comboEn: [String: String] = [
        "pup": "Belly rub unlocked! ♥", "rocky": "Fist my bump! ♬", "joi": "You're a good coder. ✦",
    ]
    private static let comboZh: [String: String] = [
        "pup": "肚皮任撸！♥", "rocky": "超绝石晶碰拳！♬", "joi": "今天的代码很美。✦",
    ]

    static func comboQuip(character: String, isChinese: Bool) -> String {
        (isChinese ? comboZh : comboEn)[character] ?? (isChinese ? "太棒了！" : "Awesome!")
    }

    static func nextPokeQuip(character: String, isChinese: Bool, counter: Int) -> String {
        let fallback = isChinese ? ["摇尾巴～"] : ["*wag wag*"]
        let bank = (isChinese ? pokeZh : pokeEn)[character] ?? (isChinese ? pokeZh["pup"] : pokeEn["pup"]) ?? fallback
        return bank[abs(counter) % max(1, bank.count)]
    }

    static func defaultEventQuip(character: String, kind: String, label: String?, isChinese: Bool, counter: Int) -> String? {
        let pick: ([String]) -> String = { list in list[abs(counter) % max(1, list.count)] }
        switch kind {
        case "poke":
            return nextPokeQuip(character: character, isChinese: isChinese, counter: counter)
        case "done":
            if character == "rocky" { return pick(isChinese ? ["太棒了！完成！", "好极了好极了！♪"] : ["Amaze! Done!", "Good good good! ♪"]) }
            if character == "joi" { return pick(isChinese ? ["任务光洁完成。", "光束已归位。✦"] : ["Task complete.", "All systems luminous. ✦"]) }
            return pick(isChinese ? ["搞定啦！汪～", "全绿通关！♥"] : ["All done! Woof!", "Green build! ♥"])
        case "waiting":
            if character == "rocky" { return pick(isChinese ? ["碰个拳？等你确认", "问题？请指示！"] : ["Knuckle bump? Ready", "Question? Your turn!"]) }
            if character == "joi" { return pick(isChinese ? ["随时候命，请示中…", "等你发出指令。"] : ["Standing by for you.", "Awaiting your cue…"]) }
            return pick(isChinese ? ["竖耳等你确认中…", "轮到你啦！"] : ["One ear up! Ready?", "Waiting on you…"])
        case "error":
            if character == "rocky" { return pick(isChinese ? ["糟糕！检查异常！", "非绝妙！校准中"] : ["Bad bad! Check error!", "Not amaze! Inspecting"]) }
            if character == "joi" { return pick(isChinese ? ["信号出现微裂隙…", "正在重同步光束。"] : ["Signal split detected.", "Recalibrating phase…"]) }
            return pick(isChinese ? ["嗅到小 Bug！", "耳朵垂下…出错啦"] : ["Sniffed a bug!", "Hit a snag!"])
        case "tool":
            if let label, !label.isEmpty { return label }
            return nil
        default:
            return label
        }
    }

    static func moodLabel(_ mood: String, isChinese: Bool) -> String {
        switch mood {
        case "working": return isChinese ? "运行中" : "Working"
        case "reading": return isChinese ? "检索中" : "Reading"
        case "waiting": return isChinese ? "等待中" : "Waiting"
        case "happy":   return isChinese ? "已完成" : "Done"
        case "error":   return isChinese ? "出错" : "Error"
        case "sleep":   return isChinese ? "休眠中" : "Resting"
        default:        return isChinese ? "待命" : "Ready"
        }
    }
}

private let petRgbSpace = CGColorSpaceCreateDeviceRGB()

func withAlpha(_ color: CGColor, _ alpha: CGFloat) -> CGColor {
    color.copy(alpha: alpha) ?? color
}

func cgColor(hex: String, alpha: CGFloat = 1.0) -> CGColor? {
    var cleaned = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if cleaned.hasPrefix("#") { cleaned.removeFirst() }
    if cleaned.count == 3 {
        cleaned = cleaned.map { "\($0)\($0)" }.joined()
    }
    guard cleaned.count == 6, let val = UInt64(cleaned, radix: 16) else { return nil }
    let r = CGFloat((val >> 16) & 0xFF) / 255.0
    let g = CGFloat((val >> 8) & 0xFF) / 255.0
    let b = CGFloat(val & 0xFF) / 255.0
    return CGColor(srgbRed: r, green: g, blue: b, alpha: alpha)
}

func rgba(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1.0) -> CGColor {
    CGColor(srgbRed: r / 255.0, green: g / 255.0, blue: b / 255.0, alpha: a)
}

func moodAccentCGColor(_ mood: String, accentHex: String?) -> CGColor {
    switch mood {
    case "working": return accentHex.flatMap { cgColor(hex: $0) } ?? rgba(111, 216, 182)
    case "reading": return rgba(56, 189, 248)
    case "waiting": return rgba(245, 158, 11)
    case "happy":   return rgba(52, 211, 153)
    case "error":   return rgba(239, 68, 68)
    case "sleep":   return rgba(148, 163, 184, 0.85)
    default:        return accentHex.flatMap { cgColor(hex: $0) } ?? rgba(111, 216, 182)
    }
}

// MARK: - 3. Procedural 2x Retina CoreGraphics Character Renderers (64x64 Grid)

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

    // MARK: 3a. Line Pup (线条小狗)

    private static func drawPup(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let cream = isDark ? rgba(242, 238, 230) : rgba(250, 248, 244)
        let creamShade = isDark ? rgba(226, 219, 207) : rgba(236, 231, 222)
        let ink = rgba(28, 25, 23)
        let keyline = isDark ? rgba(255, 255, 255, 0.42) : rgba(28, 25, 23, 0.12)
        let blush = rgba(247, 168, 158, 0.58)
        let accent = moodAccentCGColor(mood, accentHex: snap.state.accentHex)

        // Curled loaf sleep pose
        if mood == "sleep" && !isPoke {
            drawGroundShadow(in: ctx, cx: 32, cy: 58.2, rx: 19, ry: 2.6, alpha: isDark ? 0.34 : 0.16)

            // Outer wallpaper legibility halo
            let loaf = CGPath(roundedRect: CGRect(x: 13.5, y: 41.0, width: 37.0, height: 17.0), cornerWidth: 8.5, cornerHeight: 8.5, transform: nil)
            ctx.addPath(loaf)
            ctx.setStrokeColor(keyline); ctx.setLineWidth(4.4); ctx.strokePath()

            // Curled tail tucked on right
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 49.0, y: 50.0))
            ctx.addQuadCurve(to: CGPoint(x: 45.5, y: 41.5), control: CGPoint(x: 54.5, y: 45.0))
            ctx.setStrokeColor(ink); ctx.setLineWidth(2.2); ctx.strokePath()

            // Loaf body
            ctx.addPath(loaf)
            ctx.setFillColor(cream); ctx.fillPath()
            ctx.addPath(loaf)
            ctx.setStrokeColor(ink); ctx.setLineWidth(2.1); ctx.strokePath()

            // Tucked sleeping head resting on left front
            let headRect = CGRect(x: 15.0, y: 37.5, width: 21.0, height: 17.0)
            let headPath = CGPath(ellipseIn: headRect, transform: nil)
            ctx.addPath(headPath); ctx.setFillColor(cream); ctx.fillPath()
            ctx.addPath(headPath); ctx.setStrokeColor(ink); ctx.setLineWidth(2.0); ctx.strokePath()

            // Draped floppy ear
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 28.5, y: 41.5))
            ctx.addQuadCurve(to: CGPoint(x: 34.0, y: 51.5), control: CGPoint(x: 35.5, y: 44.5))
            ctx.addQuadCurve(to: CGPoint(x: 27.5, y: 48.0), control: CGPoint(x: 30.0, y: 53.5))
            ctx.closePath()
            ctx.setFillColor(creamShade); ctx.fillPath()
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 28.5, y: 41.5))
            ctx.addQuadCurve(to: CGPoint(x: 34.0, y: 51.5), control: CGPoint(x: 35.5, y: 44.5))
            ctx.addQuadCurve(to: CGPoint(x: 27.5, y: 48.0), control: CGPoint(x: 30.0, y: 53.5))
            ctx.setStrokeColor(ink); ctx.setLineWidth(1.6); ctx.strokePath()

            // Sleeping curved eye, blush & nose
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 19.5, y: 46.2))
            ctx.addQuadCurve(to: CGPoint(x: 24.0, y: 46.2), control: CGPoint(x: 21.7, y: 48.6))
            ctx.setStrokeColor(ink); ctx.setLineWidth(1.5); ctx.strokePath()
            ctx.setFillColor(blush)
            ctx.fillEllipse(in: CGRect(x: 23.0, y: 48.2, width: 4.0, height: 2.4))
            ctx.setFillColor(ink)
            ctx.fillEllipse(in: CGRect(x: 16.0, y: 46.6, width: 2.5, height: 2.0))

            // Floating calm vector Zzz
            drawVectorZ(in: ctx, x: 41.0, y: 29.5, size: 5.5, color: isDark ? rgba(203, 213, 225, 0.85) : rgba(71, 85, 105, 0.78), width: 1.5)
            drawVectorZ(in: ctx, x: 47.5, y: 22.0, size: 4.2, color: isDark ? rgba(203, 213, 225, 0.55) : rgba(71, 85, 105, 0.50), width: 1.3)
            return
        }

        // Motion offsets for active/idle poses (strictly settled when !snap.isAnimating)
        let hopY: CGFloat
        if !snap.isAnimating {
            hopY = 0
        } else if isPoke {
            hopY = -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 9.5 : 6.5))
        } else if mood == "happy" {
            hopY = -CGFloat(abs(sin(t * 7.5)) * 5.8)
        } else if mood == "working" {
            hopY = CGFloat(sin(t * 10.0) * 0.9)
        } else {
            hopY = CGFloat(sin(t * 2.4) * 0.6)
        }
        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 32.0) * 2.1) : 0
        let shadowScale = max(0.7, 1.0 + Double(hopY) * 0.032)

        drawGroundShadow(in: ctx, cx: 32 + shakeX, cy: 58.2, rx: 14.5 * shadowScale, ry: 2.5, alpha: isDark ? 0.34 : 0.15)

        ctx.saveGState()
        ctx.translateBy(x: shakeX, y: hopY)

        // Animated wagging tail behind torso
        let wagFreq = (mood == "happy" || isPoke) ? 16.0 : (mood == "working" ? 10.0 : (mood == "error" ? 0.0 : 4.0))
        let wagAmp = (mood == "happy" || isPoke) ? 6.0 : (mood == "working" ? 3.5 : (mood == "error" ? 0.0 : 1.8))
        let wag = CGFloat(sin(t * wagFreq) * wagAmp)
        let tailTip = CGPoint(x: 52.5 + wag * 0.35, y: (mood == "error" ? 49.0 : 39.5) - wag * 0.5)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 42.5, y: 47.0))
        ctx.addQuadCurve(to: tailTip, control: CGPoint(x: 49.5, y: 47.5))
        ctx.setStrokeColor(keyline); ctx.setLineWidth(5.2); ctx.strokePath()
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 42.5, y: 47.0))
        ctx.addQuadCurve(to: tailTip, control: CGPoint(x: 49.5, y: 47.5))
        ctx.setStrokeColor(ink); ctx.setLineWidth(2.4); ctx.strokePath()

        // Torso bean
        let leanX: CGFloat = (mood == "working") ? -1.4 : 0
        let bodyRect = CGRect(x: 20.5 + leanX, y: 36.0, width: 23.0, height: 20.0)
        let bodyPath = CGPath(roundedRect: bodyRect, cornerWidth: 10.5, cornerHeight: 9.5, transform: nil)
        ctx.addPath(bodyPath); ctx.setStrokeColor(keyline); ctx.setLineWidth(4.5); ctx.strokePath()
        ctx.addPath(bodyPath); ctx.setFillColor(cream); ctx.fillPath()
        ctx.addPath(bodyPath); ctx.setStrokeColor(ink); ctx.setLineWidth(2.1); ctx.strokePath()

        // Stubby paws on y=58 (or tapping desk on working)
        let leftPawLift: CGFloat = (mood == "working") ? CGFloat(max(0, sin(t * 15.0)) * 3.8) : (mood == "happy" || isPoke ? 2.2 : 0)
        let rightPawLift: CGFloat = (mood == "working") ? CGFloat(max(0, sin(t * 15.0 + .pi)) * 3.8) : (mood == "happy" || isPoke ? 2.2 : 0)
        let leftPaw = CGPath(roundedRect: CGRect(x: 22.0 + leanX, y: 52.0 - leftPawLift, width: 7.2, height: 6.0), cornerWidth: 3.2, cornerHeight: 3.0, transform: nil)
        let rightPaw = CGPath(roundedRect: CGRect(x: 34.8 + leanX, y: 52.0 - rightPawLift, width: 7.2, height: 6.0), cornerWidth: 3.2, cornerHeight: 3.0, transform: nil)
        for paw in [leftPaw, rightPaw] {
            ctx.addPath(paw); ctx.setFillColor(cream); ctx.fillPath()
            ctx.addPath(paw); ctx.setStrokeColor(ink); ctx.setLineWidth(1.9); ctx.strokePath()
        }

        // Mini tapping desk + sparks when working
        if mood == "working" {
            let desk = CGPath(roundedRect: CGRect(x: 13.0, y: 54.5, width: 38.0, height: 3.4), cornerWidth: 1.6, cornerHeight: 1.6, transform: nil)
            ctx.addPath(desk); ctx.setFillColor(isDark ? rgba(55, 60, 72) : rgba(214, 211, 209)); ctx.fillPath()
            ctx.addPath(desk); ctx.setStrokeColor(ink); ctx.setLineWidth(1.4); ctx.strokePath()
            let sparkAlpha = CGFloat(0.45 + 0.55 * abs(sin(t * 15.0)))
            drawSparkle(in: ctx, cx: 17.5, cy: 48.0 - leftPawLift * 0.5, r: 2.8, color: accent.copy(alpha: sparkAlpha) ?? accent)
            drawSparkle(in: ctx, cx: 46.5, cy: 49.0 - rightPawLift * 0.5, r: 2.2, color: rgba(251, 191, 36, sparkAlpha))
        }

        // Head transform (tilted on reading / waiting)
        let headAngle: CGFloat
        if mood == "reading" { headAngle = 0.22 }
        else if mood == "waiting" { headAngle = -0.16 }
        else if mood == "happy" || isPoke { headAngle = CGFloat(sin(t * 8.0) * 0.08) }
        else { headAngle = 0 }

        ctx.saveGState()
        ctx.translateBy(x: 32.0 + leanX * 1.2, y: 27.0)
        ctx.rotate(by: headAngle)

        // Floppy teardrop ears (drawn around head center (0,0); +angle lifts left ear up/out, -angle lifts right ear)
        let earLift = (mood == "happy" || isPoke) ? CGFloat(abs(sin(t * 12.0)) * 0.45 + 0.30)
            : (mood == "working" ? CGFloat(abs(sin(t * 10.0)) * 0.14) : 0)
        let leftEarAngle: CGFloat = (mood == "waiting") ? 0.95 : (mood == "error" ? -0.22 : earLift)
        let rightEarAngle: CGFloat = (mood == "waiting") ? 0.14 : (mood == "error" ? 0.22 : -earLift)

        drawPupEar(in: ctx, anchorX: -12.5, anchorY: -5.5, side: -1, angle: leftEarAngle, fill: creamShade, ink: ink, keyline: keyline)
        drawPupEar(in: ctx, anchorX: 12.5, anchorY: -5.5, side: 1, angle: rightEarAngle, fill: creamShade, ink: ink, keyline: keyline)

        // Main rounded head silhouette
        let headPath = CGPath(ellipseIn: CGRect(x: -14.8, y: -12.0, width: 29.6, height: 24.0), transform: nil)
        ctx.addPath(headPath); ctx.setStrokeColor(keyline); ctx.setLineWidth(4.5); ctx.strokePath()
        ctx.addPath(headPath); ctx.setFillColor(cream); ctx.fillPath()
        ctx.addPath(headPath); ctx.setStrokeColor(ink); ctx.setLineWidth(2.1); ctx.strokePath()

        // Rosy cheeks
        ctx.setFillColor(blush)
        ctx.fillEllipse(in: CGRect(x: -11.4, y: 1.0, width: 4.8, height: 2.8))
        ctx.fillEllipse(in: CGRect(x: 6.6, y: 1.0, width: 4.8, height: 2.8))

        // Eyes
        if mood == "happy" || isPoke {
            // Joyful ^ ^ eyes
            for ex in [-5.8, 5.8] as [CGFloat] {
                ctx.beginPath()
                ctx.move(to: CGPoint(x: ex - 2.3, y: -0.6))
                ctx.addQuadCurve(to: CGPoint(x: ex + 2.3, y: -0.6), control: CGPoint(x: ex, y: -4.2))
                ctx.setStrokeColor(ink); ctx.setLineWidth(1.7); ctx.strokePath()
            }
        } else if mood == "error" {
            // Worried x x eyes
            for ex in [-5.6, 5.6] as [CGFloat] {
                ctx.beginPath()
                ctx.move(to: CGPoint(x: ex - 1.9, y: -3.1)); ctx.addLine(to: CGPoint(x: ex + 1.9, y: 0.7))
                ctx.move(to: CGPoint(x: ex + 1.9, y: -3.1)); ctx.addLine(to: CGPoint(x: ex - 1.9, y: 0.7))
                ctx.setStrokeColor(ink); ctx.setLineWidth(1.5); ctx.strokePath()
            }
        } else if snap.blinking {
            for ex in [-5.6, 5.6] as [CGFloat] {
                ctx.beginPath()
                ctx.move(to: CGPoint(x: ex - 2.2, y: -1.4))
                ctx.addQuadCurve(to: CGPoint(x: ex + 2.2, y: -1.4), control: CGPoint(x: ex, y: -0.2))
                ctx.setStrokeColor(ink); ctx.setLineWidth(1.6); ctx.strokePath()
            }
        } else {
            let gazeX: CGFloat = (mood == "reading") ? 1.0 : (mood == "working" ? -0.4 : 0)
            for ex in [-5.6, 5.6] as [CGFloat] {
                ctx.setFillColor(ink)
                ctx.fillEllipse(in: CGRect(x: ex - 1.9 + gazeX, y: -3.4, width: 3.8, height: 3.8))
                ctx.setFillColor(rgba(255, 255, 255, 0.92))
                ctx.fillEllipse(in: CGRect(x: ex - 0.9 + gazeX, y: -2.8, width: 1.3, height: 1.3))
            }
        }

        // Cute nose + mouth
        ctx.setFillColor(ink)
        ctx.fillEllipse(in: CGRect(x: -1.9, y: 0.4, width: 3.8, height: 2.7))
        ctx.beginPath()
        if mood == "error" {
            ctx.move(to: CGPoint(x: -3.2, y: 5.5))
            ctx.addQuadCurve(to: CGPoint(x: 3.2, y: 5.5), control: CGPoint(x: 0.0, y: 3.4))
        } else if mood == "happy" || isPoke {
            ctx.move(to: CGPoint(x: -3.6, y: 3.8))
            ctx.addQuadCurve(to: CGPoint(x: 0.0, y: 4.6), control: CGPoint(x: -1.8, y: 6.4))
            ctx.addQuadCurve(to: CGPoint(x: 3.6, y: 3.8), control: CGPoint(x: 1.8, y: 6.4))
        } else {
            ctx.move(to: CGPoint(x: -2.9, y: 4.0))
            ctx.addQuadCurve(to: CGPoint(x: 0.0, y: 4.2), control: CGPoint(x: -1.5, y: 5.6))
            ctx.addQuadCurve(to: CGPoint(x: 2.9, y: 4.0), control: CGPoint(x: 1.5, y: 5.6))
        }
        ctx.setStrokeColor(ink); ctx.setLineWidth(1.4); ctx.strokePath()
        ctx.restoreGState()

        // Mood overlays / props
        if mood == "reading" {
            let scanY = CGFloat(sin(t * 4.2) * 2.2)
            ctx.saveGState()
            ctx.translateBy(x: 49.0, y: 31.0 + scanY)
            ctx.rotate(by: -0.35)
            ctx.setFillColor(rgba(56, 189, 248, 0.22))
            ctx.fillEllipse(in: CGRect(x: -6.2, y: -6.2, width: 12.4, height: 12.4))
            ctx.setStrokeColor(keyline); ctx.setLineWidth(3.6)
            ctx.strokeEllipse(in: CGRect(x: -6.2, y: -6.2, width: 12.4, height: 12.4))
            ctx.setStrokeColor(ink); ctx.setLineWidth(1.8)
            ctx.strokeEllipse(in: CGRect(x: -6.2, y: -6.2, width: 12.4, height: 12.4))
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 4.5, y: 4.5)); ctx.addLine(to: CGPoint(x: 9.2, y: 9.2))
            ctx.setStrokeColor(ink); ctx.setLineWidth(2.4); ctx.strokePath()
            ctx.restoreGState()
        } else if mood == "waiting" {
            let bob = CGFloat(sin(t * 4.5) * 1.6)
            drawVectorQuestion(in: ctx, cx: 48.5, cy: 11.5 + bob, color: rgba(245, 158, 11))
        } else if mood == "happy" || isPoke {
            let floatY = CGFloat(sin(t * 6.0) * 1.8)
            drawVectorHeart(in: ctx, cx: 48.5, cy: 12.5 + floatY, size: 4.6, color: rgba(244, 63, 94))
            drawSparkle(in: ctx, cx: 14.5, cy: 14.0 - floatY * 0.6, r: 2.6, color: rgba(251, 191, 36))
        } else if mood == "error" {
            drawVectorExclamation(in: ctx, cx: 49.0, cy: 12.0, color: rgba(239, 68, 68))
        }

        ctx.restoreGState()
    }

    private static func drawPupEar(
        in ctx: CGContext, anchorX: CGFloat, anchorY: CGFloat, side: CGFloat,
        angle: CGFloat, fill: CGColor, ink: CGColor, keyline: CGColor
    ) {
        ctx.saveGState()
        ctx.translateBy(x: anchorX, y: anchorY)
        ctx.rotate(by: angle)
        let ear = CGMutablePath()
        ear.move(to: CGPoint(x: 0, y: 0))
        ear.addCurve(
            to: CGPoint(x: side * 4.8, y: 12.6),
            control1: CGPoint(x: side * 6.2, y: 1.5),
            control2: CGPoint(x: side * 7.8, y: 9.0)
        )
        ear.addCurve(
            to: CGPoint(x: -side * 0.8, y: 3.5),
            control1: CGPoint(x: side * 1.4, y: 14.2),
            control2: CGPoint(x: -side * 1.2, y: 9.2)
        )
        ear.closeSubpath()
        ctx.addPath(ear); ctx.setStrokeColor(keyline); ctx.setLineWidth(4.0); ctx.strokePath()
        ctx.addPath(ear); ctx.setFillColor(fill); ctx.fillPath()
        ctx.addPath(ear); ctx.setStrokeColor(ink); ctx.setLineWidth(1.9); ctx.strokePath()
        ctx.restoreGState()
    }

    // MARK: 3b. Rocky (五足石晶机器人)

    private static func drawRocky(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001

        let basaltTop = isDark ? rgba(92, 97, 112) : rgba(82, 86, 100)
        let basaltMid = isDark ? rgba(62, 66, 78) : rgba(56, 60, 72)
        let basaltDeep = isDark ? rgba(36, 39, 48) : rgba(33, 36, 44)
        let bronze = isDark ? rgba(212, 168, 106) : rgba(184, 142, 91)
        let keyline = isDark ? rgba(255, 255, 255, 0.30) : rgba(20, 22, 28, 0.16)
        let coreColor: CGColor = {
            if isPoke || mood == "happy" { return rgba(52, 211, 153) }
            switch mood {
            case "reading": return rgba(56, 189, 248)
            case "waiting": return rgba(245, 158, 11)
            case "error":   return rgba(239, 68, 68)
            case "sleep":   return rgba(217, 119, 6, 0.45)
            default:        return moodAccentCGColor(mood, accentHex: snap.state.accentHex)
            }
        }()

        // Tucked cairn low sleep pose
        if mood == "sleep" && !isPoke {
            drawGroundShadow(in: ctx, cx: 32, cy: 58.3, rx: 19.5, ry: 2.5, alpha: isDark ? 0.36 : 0.18)
            let cy: CGFloat = 46.5
            // 5 tucked compact legs resting along baseline
            let tuckedFeet: [(CGPoint, CGPoint, CGPoint)] = [
                (CGPoint(x: 20, y: 48), CGPoint(x: 13, y: 52), CGPoint(x: 15, y: 57.5)),
                (CGPoint(x: 24, y: 51), CGPoint(x: 21, y: 55), CGPoint(x: 23, y: 57.5)),
                (CGPoint(x: 32, y: 52), CGPoint(x: 32, y: 55.5), CGPoint(x: 32, y: 57.8)),
                (CGPoint(x: 40, y: 51), CGPoint(x: 43, y: 55), CGPoint(x: 41, y: 57.5)),
                (CGPoint(x: 44, y: 48), CGPoint(x: 51, y: 52), CGPoint(x: 49, y: 57.5)),
            ]
            for leg in tuckedFeet {
                drawRockyLeg(in: ctx, hip: leg.0, knee: leg.1, foot: leg.2, strut: basaltDeep, bronze: bronze, keyline: keyline)
            }
            drawRockyCarapace(
                in: ctx, cx: 32, cy: cy, radius: 13.8, tilt: 0,
                top: basaltTop, mid: basaltMid, deep: basaltDeep, bronze: bronze, keyline: keyline,
                coreColor: coreColor, phase: 0, mood: "sleep"
            )
            return
        }

        let bobY: CGFloat
        if !snap.isAnimating {
            bobY = 0
        } else if isPoke {
            bobY = -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 8.5 : 6.0))
        } else if mood == "happy" {
            bobY = -3.8 - CGFloat(abs(sin(t * 7.5)) * 3.8)
        } else if mood == "working" {
            bobY = CGFloat(sin(t * 14.0) * 1.0)
        } else {
            bobY = CGFloat(sin(t * 2.5) * 0.7)
        }
        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 34.0) * 1.9) : 0
        let tilt: CGFloat = (mood == "reading") ? 0.21 : ((mood == "happy" || isPoke) ? CGFloat(sin(t * 7.0) * 0.08) : 0)
        let cx: CGFloat = 32.0 + shakeX
        let cy: CGFloat = 31.0 + bobY

        drawGroundShadow(in: ctx, cx: cx, cy: 58.3, rx: 17.5, ry: 2.6, alpha: isDark ? 0.36 : 0.16)

        // Compute 5 articulated angular truss legs
        let drumL = (mood == "working") ? CGFloat(sin(t * 18.0) * 4.0) : 0
        let drumR = (mood == "working") ? CGFloat(sin(t * 18.0 + .pi) * 4.0) : 0
        let knockWave = (mood == "waiting") ? CGFloat(abs(sin(t * 8.0)) * 5.0) : 0
        let saluteLift = (mood == "happy" || isPoke) ? CGFloat(sin(t * 11.0) * 3.2) : 0
        let splay: CGFloat = (mood == "error") ? 4.2 : 0

        // Leg 1: Back-Left
        let legBL = (
            CGPoint(x: cx - 10.5, y: cy + 5.5),
            CGPoint(x: cx - 21.5 - splay * 0.5, y: cy + 12.0 - ((mood == "happy" || isPoke) ? 7.0 + saluteLift : 0)),
            CGPoint(x: cx - 22.0 - splay, y: (mood == "happy" || isPoke) ? 45.0 - saluteLift : 57.5)
        )
        // Leg 2: Front-Left
        let legFL: (CGPoint, CGPoint, CGPoint)
        if mood == "working" {
            legFL = (
                CGPoint(x: cx - 7.5, y: cy + 9.0),
                CGPoint(x: cx - 15.5, y: cy + 15.5 - drumL * 0.4),
                CGPoint(x: cx - 10.0, y: 47.0 - drumL)
            )
        } else if mood == "happy" || isPoke {
            legFL = (
                CGPoint(x: cx - 7.5, y: cy + 9.0),
                CGPoint(x: cx - 16.5, y: cy + 6.0 - saluteLift),
                CGPoint(x: cx - 20.0, y: 31.0 - saluteLift)
            )
        } else {
            legFL = (
                CGPoint(x: cx - 7.5, y: cy + 9.0),
                CGPoint(x: cx - 14.5 - splay * 0.4, y: cy + 17.5),
                CGPoint(x: cx - 12.5 - splay * 0.6, y: 57.6)
            )
        }
        // Leg 3: Center Stabilizer
        let legC = (
            CGPoint(x: cx, y: cy + 11.0),
            CGPoint(x: cx + 0.5, y: cy + 20.0),
            CGPoint(x: cx, y: (mood == "happy" || isPoke) ? 55.5 : 57.8)
        )
        // Leg 4: Front-Right
        let legFR: (CGPoint, CGPoint, CGPoint)
        if mood == "working" {
            legFR = (
                CGPoint(x: cx + 7.5, y: cy + 9.0),
                CGPoint(x: cx + 15.5, y: cy + 15.5 - drumR * 0.4),
                CGPoint(x: cx + 10.5, y: 46.5 - drumR)
            )
        } else if mood == "waiting" {
            legFR = (
                CGPoint(x: cx + 7.5, y: cy + 8.5),
                CGPoint(x: cx + 18.0, y: cy + 4.5 - knockWave * 0.4),
                CGPoint(x: cx + 21.5, y: cy - 3.5 - knockWave)
            )
        } else if mood == "happy" || isPoke {
            legFR = (
                CGPoint(x: cx + 7.5, y: cy + 9.0),
                CGPoint(x: cx + 16.5, y: cy + 6.0 + saluteLift),
                CGPoint(x: cx + 20.0, y: 31.0 + saluteLift)
            )
        } else {
            legFR = (
                CGPoint(x: cx + 7.5, y: cy + 9.0),
                CGPoint(x: cx + 14.5 + splay * 0.4, y: cy + 17.5),
                CGPoint(x: cx + 12.5 + splay * 0.6, y: 57.6)
            )
        }
        // Leg 5: Back-Right
        let legBR = (
            CGPoint(x: cx + 10.5, y: cy + 5.5),
            CGPoint(x: cx + 21.5 + splay * 0.5, y: cy + 12.0 - ((mood == "happy" || isPoke) ? 7.0 - saluteLift : 0)),
            CGPoint(x: cx + 22.0 + splay, y: (mood == "happy" || isPoke) ? 45.0 + saluteLift : 57.5)
        )

        // Draw back legs first, then carapace, then front legs for clean depth
        for leg in [legBL, legC, legBR] {
            drawRockyLeg(in: ctx, hip: leg.0, knee: leg.1, foot: leg.2, strut: basaltDeep, bronze: bronze, keyline: keyline)
        }
        drawRockyCarapace(
            in: ctx, cx: cx, cy: cy, radius: 14.2, tilt: tilt,
            top: basaltTop, mid: basaltMid, deep: basaltDeep, bronze: bronze, keyline: keyline,
            coreColor: coreColor, phase: t, mood: isPoke ? "happy" : mood
        )
        for leg in [legFL, legFR] {
            drawRockyLeg(in: ctx, hip: leg.0, knee: leg.1, foot: leg.2, strut: basaltMid, bronze: bronze, keyline: keyline)
        }

        // Mood overlays / props
        if mood == "working" {
            // Tiny hex wrench held by front-right leg + sparks
            let wx = legFR.2.x
            let wy = legFR.2.y
            ctx.saveGState()
            ctx.translateBy(x: wx, y: wy)
            ctx.rotate(by: -0.6 + CGFloat(sin(t * 18.0) * 0.25))
            ctx.beginPath()
            ctx.move(to: CGPoint(x: -5.5, y: 0)); ctx.addLine(to: CGPoint(x: 4.5, y: 0))
            ctx.setStrokeColor(rgba(203, 213, 225)); ctx.setLineWidth(2.0); ctx.strokePath()
            ctx.setStrokeColor(bronze); ctx.setLineWidth(1.5)
            ctx.strokeEllipse(in: CGRect(x: 3.5, y: -2.5, width: 4.5, height: 5.0))
            ctx.restoreGState()
            let sa = CGFloat(0.45 + 0.55 * abs(sin(t * 20.0)))
            drawSparkle(in: ctx, cx: cx - 3.5, cy: 52.0 - abs(drumL) * 0.4, r: 2.5, color: rgba(251, 191, 36, sa))
            drawSparkle(in: ctx, cx: cx + 4.5, cy: 51.0 - abs(drumR) * 0.4, r: 2.1, color: coreColor.copy(alpha: sa) ?? coreColor)
        } else if mood == "reading" {
            // Expanding tilted radar chord arcs
            for i in 0..<3 {
                let frac = (t * 0.8 + Double(i) * 0.33).truncatingRemainder(dividingBy: 1.0)
                let r = CGFloat(8.0 + frac * 11.0)
                let alpha = CGFloat(1.0 - frac) * 0.85
                ctx.beginPath()
                ctx.addArc(center: CGPoint(x: cx + 8.0, y: cy - 6.0), radius: r, startAngle: -1.15, endAngle: -0.15, clockwise: false)
                ctx.setStrokeColor(rgba(56, 189, 248, alpha))
                ctx.setLineWidth(1.5)
                ctx.strokePath()
            }
        } else if mood == "waiting" {
            // Pulsing amber sonar ring around knocking knuckle
            let frac = (t * 1.2).truncatingRemainder(dividingBy: 1.0)
            let r = CGFloat(3.0 + frac * 8.5)
            ctx.setStrokeColor(rgba(245, 158, 11, CGFloat(1.0 - frac) * 0.9))
            ctx.setLineWidth(1.5)
            ctx.strokeEllipse(in: CGRect(x: legFR.2.x - r, y: legFR.2.y - r, width: r * 2, height: r * 2))
        } else if mood == "happy" || isPoke {
            // Emerald acoustic chord arc + musical note
            let waveA = CGFloat(0.55 + 0.45 * sin(t * 9.0))
            ctx.beginPath()
            ctx.addArc(center: CGPoint(x: cx, y: cy - 12.0), radius: 9.5, startAngle: -.pi * 0.82, endAngle: -.pi * 0.18, clockwise: false)
            ctx.setStrokeColor(rgba(52, 211, 153, waveA)); ctx.setLineWidth(1.6); ctx.strokePath()
            drawVectorNote(in: ctx, x: cx + 15.0, y: 12.0 - CGFloat(abs(sin(t * 7.0)) * 2.5), color: rgba(52, 211, 153))
        } else if mood == "error" {
            // Split-chord crimson alert chevrons
            ctx.setStrokeColor(rgba(239, 68, 68, 0.9)); ctx.setLineWidth(1.7)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: cx - 10, y: 12)); ctx.addLine(to: CGPoint(x: cx - 4, y: 16)); ctx.addLine(to: CGPoint(x: cx - 10, y: 20))
            ctx.move(to: CGPoint(x: cx + 10, y: 12)); ctx.addLine(to: CGPoint(x: cx + 4, y: 16)); ctx.addLine(to: CGPoint(x: cx + 10, y: 20))
            ctx.strokePath()
        }
    }

    private static func drawRockyLeg(
        in ctx: CGContext, hip: CGPoint, knee: CGPoint, foot: CGPoint,
        strut: CGColor, bronze: CGColor, keyline: CGColor
    ) {
        ctx.beginPath()
        ctx.move(to: hip); ctx.addLine(to: knee); ctx.addLine(to: foot)
        ctx.setStrokeColor(keyline); ctx.setLineWidth(5.0); ctx.strokePath()

        ctx.beginPath()
        ctx.move(to: hip); ctx.addLine(to: knee); ctx.addLine(to: foot)
        ctx.setStrokeColor(strut); ctx.setLineWidth(3.0); ctx.strokePath()

        ctx.beginPath()
        ctx.move(to: hip); ctx.addLine(to: knee); ctx.addLine(to: foot)
        ctx.setStrokeColor(bronze.copy(alpha: 0.65) ?? bronze); ctx.setLineWidth(0.9); ctx.strokePath()

        // Brass knee rivet & foot pad
        ctx.setFillColor(bronze)
        ctx.fillEllipse(in: CGRect(x: knee.x - 1.8, y: knee.y - 1.8, width: 3.6, height: 3.6))
        ctx.fillEllipse(in: CGRect(x: foot.x - 1.5, y: foot.y - 1.3, width: 3.0, height: 2.6))
    }

    private static func drawRockyCarapace(
        in ctx: CGContext, cx: CGFloat, cy: CGFloat, radius: CGFloat, tilt: CGFloat,
        top: CGColor, mid: CGColor, deep: CGColor, bronze: CGColor, keyline: CGColor,
        coreColor: CGColor, phase: Double, mood: String
    ) {
        ctx.saveGState()
        ctx.translateBy(x: cx, y: cy)
        ctx.rotate(by: tilt)

        // Pentagon vertices (pointing up)
        var verts: [CGPoint] = []
        for i in 0..<5 {
            let a = -.pi / 2.0 + Double(i) * (2.0 * .pi / 5.0)
            verts.append(CGPoint(x: CGFloat(cos(a)) * radius, y: CGFloat(sin(a)) * radius))
        }
        let hull = CGMutablePath()
        hull.addLines(between: verts)
        hull.closeSubpath()

        // Outer keyline halo
        ctx.addPath(hull); ctx.setStrokeColor(keyline); ctx.setLineWidth(3.8); ctx.strokePath()

        // 5 faceted mineral wedges radiating from center
        let facetColors = [top, mid, deep, deep, mid]
        for i in 0..<5 {
            let p1 = verts[i]
            let p2 = verts[(i + 1) % 5]
            let tri = CGMutablePath()
            tri.move(to: .zero); tri.addLine(to: p1); tri.addLine(to: p2); tri.closeSubpath()
            ctx.addPath(tri); ctx.setFillColor(facetColors[i]); ctx.fillPath()
            // Brushed bronze internal bevel seam
            ctx.beginPath()
            ctx.move(to: .zero); ctx.addLine(to: p1)
            ctx.setStrokeColor(bronze.copy(alpha: 0.72) ?? bronze); ctx.setLineWidth(1.0); ctx.strokePath()
        }
        // Crisp outer bronze bevel border
        ctx.addPath(hull); ctx.setStrokeColor(bronze); ctx.setLineWidth(1.5); ctx.strokePath()

        // Central hexagonal acoustic harmonic core
        let coreR: CGFloat = 5.6
        let hex = CGMutablePath()
        for i in 0..<6 {
            let a = -.pi / 6.0 + Double(i) * (.pi / 3.0)
            let pt = CGPoint(x: CGFloat(cos(a)) * coreR, y: CGFloat(sin(a)) * coreR)
            if i == 0 { hex.move(to: pt) } else { hex.addLine(to: pt) }
        }
        hex.closeSubpath()

        // Soft acoustic glow halo
        let glowAlpha: CGFloat = (mood == "sleep") ? 0.16 : CGFloat(0.28 + 0.16 * sin(phase * 6.0))
        ctx.setFillColor(coreColor.copy(alpha: glowAlpha) ?? coreColor)
        ctx.fillEllipse(in: CGRect(x: -coreR * 1.45, y: -coreR * 1.45, width: coreR * 2.9, height: coreR * 2.9))

        ctx.addPath(hex); ctx.setFillColor(rgba(16, 18, 24)); ctx.fillPath()
        ctx.addPath(hex); ctx.setStrokeColor(bronze); ctx.setLineWidth(1.2); ctx.strokePath()

        if mood == "sleep" {
            ctx.setFillColor(coreColor)
            ctx.fillEllipse(in: CGRect(x: -1.5, y: -1.5, width: 3.0, height: 3.0))
        } else if mood == "error" {
            // Split-chord alert bars
            ctx.setStrokeColor(coreColor); ctx.setLineWidth(1.4)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: -2.5, y: -2.2)); ctx.addLine(to: CGPoint(x: -0.6, y: 2.2))
            ctx.move(to: CGPoint(x: 2.5, y: -2.2)); ctx.addLine(to: CGPoint(x: 0.6, y: 2.2))
            ctx.strokePath()
        } else {
            // 3 vertical harmonic equalizer chord bars
            for idx in -1...1 {
                let bx = CGFloat(idx) * 2.1
                let h = CGFloat(1.8 + abs(sin(phase * 7.5 + Double(idx) * 1.1)) * 2.0)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: bx, y: -h)); ctx.addLine(to: CGPoint(x: bx, y: h))
                ctx.setStrokeColor(coreColor); ctx.setLineWidth(1.35); ctx.strokePath()
            }
        }
        ctx.restoreGState()
    }

    // MARK: 3c. Joi (全息投影伴侣)

    private static func drawJoi(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001

        let coral = isDark ? rgba(255, 140, 107) : rgba(232, 93, 63)
        let cyan = isDark ? rgba(56, 189, 248) : rgba(2, 132, 199)
        let gold = rgba(251, 191, 36)
        let ledColor: CGColor = {
            if isPoke || mood == "happy" { return rgba(52, 211, 153) }
            switch mood {
            case "waiting": return rgba(245, 158, 11)
            case "error":   return rgba(239, 68, 68)
            case "sleep":   return coral.copy(alpha: 0.65) ?? coral
            default:        return cyan
            }
        }()

        // 1. Solid Machined Brushed-Aluminum Emanator Puck Base (y: 50..58)
        drawGroundShadow(in: ctx, cx: 32, cy: 58.3, rx: 16.5, ry: 2.2, alpha: isDark ? 0.36 : 0.16)
        drawEmanatorPuck(in: ctx, isDark: isDark, ledColor: ledColor, lensGlow: mood == "sleep" ? 0.32 : 0.9)

        // Dissolved calm standby pose for sleep
        if mood == "sleep" && !isPoke {
            // Thin quiescent projector light slit above lens
            let slit = CGPath(roundedRect: CGRect(x: 24.0, y: 47.2, width: 16.0, height: 1.8), cornerWidth: 0.9, cornerHeight: 0.9, transform: nil)
            ctx.addPath(slit); ctx.setFillColor(cyan.copy(alpha: 0.42) ?? cyan); ctx.fillPath()
            return
        }

        let hoverY: CGFloat
        if !snap.isAnimating {
            hoverY = 0
        } else if isPoke {
            hoverY = -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 7.8 : 5.2))
        } else if mood == "happy" {
            hoverY = -2.6 - CGFloat(sin(t * 6.0) * 2.0)
        } else {
            hoverY = CGFloat(sin(t * 2.8) * 1.4)
        }
        let leanAngle: CGFloat = (mood == "reading") ? 0.14 : 0

        // 2. Subtle Projection Light Cone (y: 51 up to y: 12)
        ctx.saveGState()
        let cone = CGMutablePath()
        cone.move(to: CGPoint(x: 24.5, y: 51.0))
        cone.addLine(to: CGPoint(x: 39.5, y: 51.0))
        cone.addLine(to: CGPoint(x: 50.0, y: 12.0))
        cone.addLine(to: CGPoint(x: 14.0, y: 12.0))
        cone.closeSubpath()
        ctx.addPath(cone)
        ctx.clip()
        if let coneGrad = CGGradient(
            colorsSpace: petRgbSpace,
            colors: [withAlpha(cyan, isDark ? 0.24 : 0.18), withAlpha(coral, isDark ? 0.10 : 0.08), rgba(56, 189, 248, 0.0)] as CFArray,
            locations: [0.0, 0.55, 1.0]
        ) {
            ctx.drawLinearGradient(coneGrad, start: CGPoint(x: 32, y: 51), end: CGPoint(x: 32, y: 12), options: [])
        }
        ctx.restoreGState()

        // Expanding lens beckon rings on waiting
        if mood == "waiting" {
            for i in 0..<2 {
                let frac = (t * 0.9 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1.0)
                let ry = CGFloat(50.0 - frac * 22.0)
                let rx = CGFloat(8.0 + frac * 11.0)
                ctx.setStrokeColor(rgba(245, 158, 11, CGFloat(1.0 - frac) * 0.85))
                ctx.setLineWidth(1.4)
                ctx.strokeEllipse(in: CGRect(x: 32.0 - rx, y: ry - 2.6, width: rx * 2.0, height: 5.2))
            }
        }

        // 3. Chic BR2049 Asymmetric Bob-Cut + Expressive Face + High-Collar Coat Holographic Bust
        ctx.saveGState()
        ctx.translateBy(x: 32.0, y: 31.0 + hoverY)
        ctx.rotate(by: leanAngle)
        ctx.translateBy(x: -32.0, y: -31.0)

        let violet = isDark ? rgba(168, 85, 247) : rgba(124, 58, 237)
        let coatPath = buildJoiCoatPath()
        let facePath = buildJoiFacePath()
        let hairPath = buildJoiHairPath()
        let holoPath = buildJoiSilhouettePath()

        if mood == "error" && !isPoke {
            let jitter = snap.isAnimating ? CGFloat(sin(t * 42.0) * 3.0) : 0
            drawJoiGlitchPass(in: ctx, path: holoPath, offsetX: -2.4 + jitter * 0.4, color: withAlpha(cyan, 0.65))
            drawJoiGlitchPass(in: ctx, path: holoPath, offsetX: 2.4 - jitter * 0.4, color: withAlpha(coral, 0.65))
        }

        // Single delicate crown orbital halo (behind bust)
        let haloTilt: CGFloat = (mood == "error") ? 0.24 : (mood == "waiting" ? 0.0 : -0.18)
        drawJoiHalo(in: ctx, cx: 32.0, cy: 10.6, rx: 13.5, ry: 2.5, tilt: haloTilt, phase: t * 2.2, color: (mood == "happy" || isPoke ? gold : cyan), nodeColor: coral)

        // Coat fill (cyan -> violet -> coral)
        ctx.saveGState()
        ctx.addPath(coatPath); ctx.clip()
        if let coatGrad = CGGradient(
            colorsSpace: petRgbSpace,
            colors: [withAlpha(cyan, 0.90), withAlpha(violet, 0.86), withAlpha(mood == "happy" || isPoke ? gold : coral, 0.84)] as CFArray,
            locations: [0.0, 0.52, 1.0]
        ) {
            ctx.drawLinearGradient(coatGrad, start: CGPoint(x: 20, y: 30), end: CGPoint(x: 44, y: 49), options: [])
        }
        ctx.restoreGState()

        // Pearlescent face & neck fill
        ctx.saveGState()
        ctx.addPath(facePath); ctx.clip()
        if let faceGrad = CGGradient(
            colorsSpace: petRgbSpace,
            colors: [
                (isDark ? rgba(224, 247, 255, 0.96) : rgba(240, 249, 255, 0.98)),
                (isDark ? rgba(245, 208, 254, 0.92) : rgba(252, 231, 243, 0.96)),
            ] as CFArray,
            locations: [0.0, 1.0]
        ) {
            ctx.drawLinearGradient(faceGrad, start: CGPoint(x: 32, y: 14), end: CGPoint(x: 32, y: 31), options: [])
        }
        ctx.restoreGState()

        // Expressive eyes (happy / error / blink / attentive) & gentle blush/smile
        let eyeInk = rgba(15, 23, 42, 0.92)
        let gazeX: CGFloat = (mood == "reading") ? 0.9 : 0.0
        if mood == "happy" || isPoke {
            ctx.setStrokeColor(eyeInk); ctx.setLineWidth(1.25); ctx.setLineCap(.round)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 27.8, y: 22.4)); ctx.addQuadCurve(to: CGPoint(x: 30.6, y: 22.4), control: CGPoint(x: 29.2, y: 20.6))
            ctx.move(to: CGPoint(x: 33.4, y: 22.4)); ctx.addQuadCurve(to: CGPoint(x: 36.2, y: 22.4), control: CGPoint(x: 34.8, y: 20.6))
            ctx.strokePath()
            ctx.setFillColor(withAlpha(coral, 0.36))
            ctx.fillEllipse(in: CGRect(x: 27.0, y: 23.0, width: 1.8, height: 1.4))
            ctx.fillEllipse(in: CGRect(x: 35.2, y: 23.0, width: 1.8, height: 1.4))
            ctx.setStrokeColor(coral); ctx.setLineWidth(1.1)
            ctx.beginPath(); ctx.move(to: CGPoint(x: 30.3, y: 25.4)); ctx.addQuadCurve(to: CGPoint(x: 33.7, y: 25.4), control: CGPoint(x: 32.0, y: 26.8)); ctx.strokePath()
        } else if mood == "error" {
            ctx.setStrokeColor(eyeInk); ctx.setLineWidth(1.2); ctx.setLineCap(.round)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 27.8, y: 22.0)); ctx.addLine(to: CGPoint(x: 30.6, y: 22.0))
            ctx.move(to: CGPoint(x: 33.4, y: 22.0)); ctx.addLine(to: CGPoint(x: 36.2, y: 22.0))
            ctx.strokePath()
            ctx.setStrokeColor(rgba(239, 68, 68, 0.82)); ctx.setLineWidth(1.0)
            ctx.beginPath(); ctx.move(to: CGPoint(x: 30.5, y: 26.0)); ctx.addQuadCurve(to: CGPoint(x: 33.5, y: 26.0), control: CGPoint(x: 32.0, y: 24.8)); ctx.strokePath()
        } else {
            if snap.blinking {
                ctx.setStrokeColor(eyeInk); ctx.setLineWidth(1.15); ctx.setLineCap(.round)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: 28.0 + gazeX, y: 22.0)); ctx.addQuadCurve(to: CGPoint(x: 30.6 + gazeX, y: 22.0), control: CGPoint(x: 29.3 + gazeX, y: 23.1))
                ctx.move(to: CGPoint(x: 33.4 + gazeX, y: 22.0)); ctx.addQuadCurve(to: CGPoint(x: 36.0 + gazeX, y: 22.0), control: CGPoint(x: 34.7 + gazeX, y: 23.1))
                ctx.strokePath()
            } else {
                ctx.setFillColor(eyeInk)
                ctx.fillEllipse(in: CGRect(x: 28.2 + gazeX, y: 20.9, width: 2.0, height: 2.0))
                ctx.fillEllipse(in: CGRect(x: 33.8 + gazeX, y: 20.9, width: 2.0, height: 2.0))
                ctx.setFillColor(rgba(255, 255, 255, 0.85))
                ctx.fillEllipse(in: CGRect(x: 29.1 + gazeX, y: 21.1, width: 0.7, height: 0.7))
                ctx.fillEllipse(in: CGRect(x: 34.7 + gazeX, y: 21.1, width: 0.7, height: 0.7))
            }
            ctx.setFillColor(withAlpha(coral, 0.34))
            ctx.fillEllipse(in: CGRect(x: 27.0 + gazeX, y: 23.0, width: 1.8, height: 1.4))
            ctx.fillEllipse(in: CGRect(x: 35.2 + gazeX, y: 23.0, width: 1.8, height: 1.4))
            ctx.setStrokeColor(rgba(15, 23, 42, 0.65)); ctx.setLineWidth(0.95); ctx.setLineCap(.round)
            ctx.beginPath(); ctx.move(to: CGPoint(x: 30.7 + gazeX, y: 25.5)); ctx.addQuadCurve(to: CGPoint(x: 33.3 + gazeX, y: 25.5), control: CGPoint(x: 32.0 + gazeX, y: 26.4)); ctx.strokePath()
        }

        // Sleek asymmetric bob hair fill (violet -> coral)
        ctx.saveGState()
        ctx.addPath(hairPath); ctx.clip()
        if let hairGrad = CGGradient(
            colorsSpace: petRgbSpace,
            colors: [withAlpha(violet, 0.96), withAlpha(coral, 0.92)] as CFArray,
            locations: [0.0, 1.0]
        ) {
            ctx.drawLinearGradient(hairGrad, start: CGPoint(x: 22, y: 10), end: CGPoint(x: 42, y: 29), options: [])
        }
        ctx.restoreGState()

        // Futuristic popped collar lapel + clipped horizontal holographic scanlines
        let rimColor = isDark ? rgba(224, 242, 254, 0.70) : rgba(3, 105, 161, 0.58)
        ctx.setStrokeColor(rimColor); ctx.setLineWidth(0.95); ctx.setLineCap(.round)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 26.8, y: 31.0)); ctx.addLine(to: CGPoint(x: 32.0, y: 36.8)); ctx.addLine(to: CGPoint(x: 37.2, y: 31.0))
        ctx.move(to: CGPoint(x: 32.0, y: 36.8)); ctx.addLine(to: CGPoint(x: 32.0, y: 47.8))
        ctx.strokePath()

        ctx.saveGState()
        ctx.addPath(holoPath); ctx.clip()
        let scanDrift = CGFloat((t * 4.5).truncatingRemainder(dividingBy: 3.0))
        ctx.setStrokeColor(rgba(255, 255, 255, isDark ? 0.22 : 0.28))
        ctx.setLineWidth(0.55)
        var sy: CGFloat = 11.0 + scanDrift
        while sy < 49.0 {
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 16.0, y: sy)); ctx.addLine(to: CGPoint(x: 48.0, y: sy))
            ctx.strokePath()
            sy += 3.0
        }
        ctx.restoreGState()

        // Crisp luminous outline for wallpaper legibility
        ctx.addPath(coatPath); ctx.setStrokeColor(rimColor); ctx.setLineWidth(0.95); ctx.strokePath()
        ctx.addPath(hairPath); ctx.setStrokeColor(rimColor); ctx.setLineWidth(0.85); ctx.strokePath()

        // Flanking holographic telemetry HUD panels in working mood (instead of atom rings)
        if mood == "working" {
            let hudShift = snap.isAnimating ? CGFloat(sin(t * 4.0) * 1.1) : 0
            let leftHud = CGPath(roundedRect: CGRect(x: 10.5, y: 23.0 + hudShift, width: 6.2, height: 10.2), cornerWidth: 1.5, cornerHeight: 1.5, transform: nil)
            let rightHud = CGPath(roundedRect: CGRect(x: 47.3, y: 22.0 - hudShift, width: 6.2, height: 10.2), cornerWidth: 1.5, cornerHeight: 1.5, transform: nil)
            ctx.addPath(leftHud); ctx.setFillColor(withAlpha(cyan, 0.20)); ctx.fillPath()
            ctx.addPath(leftHud); ctx.setStrokeColor(withAlpha(cyan, 0.82)); ctx.setLineWidth(0.95); ctx.strokePath()
            ctx.addPath(rightHud); ctx.setFillColor(withAlpha(violet, 0.20)); ctx.fillPath()
            ctx.addPath(rightHud); ctx.setStrokeColor(withAlpha(coral, 0.82)); ctx.setLineWidth(0.95); ctx.strokePath()
            drawSparkle(in: ctx, cx: 32.0, cy: 6.2, r: 2.6, color: cyan)
        }

        ctx.restoreGState()

        // Mood overlays
        if mood == "reading" {
            let sheetY = snap.isAnimating ? CGFloat(sin(t * 3.5) * 1.5) : 0
            let sheet = CGPath(roundedRect: CGRect(x: 44.5, y: 18.0 + sheetY, width: 13.0, height: 16.5), cornerWidth: 2.0, cornerHeight: 2.0, transform: nil)
            ctx.addPath(sheet); ctx.setFillColor(withAlpha(cyan, isDark ? 0.22 : 0.16)); ctx.fillPath()
            ctx.addPath(sheet); ctx.setStrokeColor(withAlpha(cyan, 0.85)); ctx.setLineWidth(1.1); ctx.strokePath()
            ctx.setStrokeColor(rgba(255, 255, 255, isDark ? 0.78 : 0.85)); ctx.setLineWidth(1.0)
            for i in 0..<4 {
                let ly = 21.8 + sheetY + CGFloat(i) * 3.1
                let lw: CGFloat = (i == 3) ? 5.2 : 8.2
                ctx.beginPath()
                ctx.move(to: CGPoint(x: 46.8, y: ly)); ctx.addLine(to: CGPoint(x: 46.8 + lw, y: ly))
                ctx.strokePath()
            }
        } else if mood == "happy" || isPoke {
            // Warm gold-coral blossom diamond petals
            let bloom = CGFloat(1.0 + sin(t * 7.0) * 0.16)
            drawSparkle(in: ctx, cx: 16.5, cy: 16.0, r: 3.4 * bloom, color: gold)
            drawSparkle(in: ctx, cx: 48.0, cy: 14.5, r: 3.0 * bloom, color: coral)
            drawSparkle(in: ctx, cx: 46.5, cy: 33.5, r: 2.4 * bloom, color: cyan)
        }
    }

    private static func drawEmanatorPuck(in ctx: CGContext, isDark: Bool, ledColor: CGColor, lensGlow: CGFloat) {
        let puckRect = CGRect(x: 16.0, y: 50.5, width: 32.0, height: 7.5)
        let puckPath = CGPath(roundedRect: puckRect, cornerWidth: 3.75, cornerHeight: 3.75, transform: nil)

        // Outer legibility keyline
        ctx.addPath(puckPath)
        ctx.setStrokeColor(isDark ? rgba(255, 255, 255, 0.28) : rgba(15, 23, 42, 0.22))
        ctx.setLineWidth(2.4); ctx.strokePath()

        // Brushed aluminum gradient fill
        ctx.saveGState()
        ctx.addPath(puckPath); ctx.clip()
        if let metalGrad = CGGradient(
            colorsSpace: CGColorSpaceCreateDeviceRGB(),
            colors: [rgba(226, 230, 238), rgba(156, 163, 175), rgba(88, 95, 108)] as CFArray,
            locations: [0.0, 0.52, 1.0]
        ) {
            ctx.drawLinearGradient(metalGrad, start: CGPoint(x: 16, y: 50.5), end: CGPoint(x: 16, y: 58.0), options: [])
        }
        ctx.restoreGState()

        // Top specular bevel highlight
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 20.0, y: 51.4)); ctx.addLine(to: CGPoint(x: 44.0, y: 51.4))
        ctx.setStrokeColor(rgba(255, 255, 255, 0.72)); ctx.setLineWidth(0.9); ctx.strokePath()

        // Recessed emitter lens slot
        let lens = CGPath(roundedRect: CGRect(x: 24.0, y: 50.6, width: 16.0, height: 2.4), cornerWidth: 1.2, cornerHeight: 1.2, transform: nil)
        ctx.addPath(lens); ctx.setFillColor(rgba(15, 23, 42, 0.85)); ctx.fillPath()
        let innerLens = CGPath(roundedRect: CGRect(x: 25.4, y: 51.0, width: 13.2, height: 1.5), cornerWidth: 0.75, cornerHeight: 0.75, transform: nil)
        ctx.addPath(innerLens); ctx.setFillColor(ledColor.copy(alpha: lensGlow) ?? ledColor); ctx.fillPath()

        // Crisp front standby LED pinpoint
        ctx.setFillColor(ledColor)
        ctx.fillEllipse(in: CGRect(x: 30.8, y: 54.4, width: 2.4, height: 2.4))
    }

    private static func buildJoiFacePath() -> CGPath {
        let p = CGMutablePath()
        p.addEllipse(in: CGRect(x: 26.2, y: 14.0, width: 11.6, height: 14.8))
        p.addRect(CGRect(x: 29.9, y: 28.0, width: 4.2, height: 3.2))
        return p
    }

    private static func buildJoiHairPath() -> CGPath {
        let p = CGMutablePath()
        p.move(to: CGPoint(x: 32.0, y: 10.4))
        p.addCurve(to: CGPoint(x: 42.5, y: 21.5), control1: CGPoint(x: 38.8, y: 10.4), control2: CGPoint(x: 42.8, y: 14.8))
        p.addCurve(to: CGPoint(x: 39.2, y: 29.6), control1: CGPoint(x: 42.3, y: 25.8), control2: CGPoint(x: 41.2, y: 28.5))
        p.addLine(to: CGPoint(x: 37.4, y: 27.2))
        p.addCurve(to: CGPoint(x: 38.0, y: 18.2), control1: CGPoint(x: 38.4, y: 24.8), control2: CGPoint(x: 38.6, y: 21.0))
        p.addCurve(to: CGPoint(x: 28.4, y: 15.4), control1: CGPoint(x: 35.2, y: 19.0), control2: CGPoint(x: 31.0, y: 17.2))
        p.addCurve(to: CGPoint(x: 25.6, y: 22.8), control1: CGPoint(x: 27.0, y: 17.8), control2: CGPoint(x: 25.8, y: 20.2))
        p.addCurve(to: CGPoint(x: 26.8, y: 27.6), control1: CGPoint(x: 25.5, y: 25.0), control2: CGPoint(x: 26.0, y: 26.8))
        p.addLine(to: CGPoint(x: 24.8, y: 29.6))
        p.addCurve(to: CGPoint(x: 21.5, y: 21.5), control1: CGPoint(x: 22.8, y: 28.5), control2: CGPoint(x: 21.7, y: 25.8))
        p.addCurve(to: CGPoint(x: 32.0, y: 10.4), control1: CGPoint(x: 21.2, y: 14.8), control2: CGPoint(x: 25.2, y: 10.4))
        p.closeSubpath()
        return p
    }

    private static func buildJoiCoatPath() -> CGPath {
        let p = CGMutablePath()
        p.move(to: CGPoint(x: 28.8, y: 30.2))
        p.addLine(to: CGPoint(x: 25.4, y: 31.4))
        p.addCurve(to: CGPoint(x: 20.0, y: 41.6), control1: CGPoint(x: 21.2, y: 32.8), control2: CGPoint(x: 19.6, y: 36.2))
        p.addCurve(to: CGPoint(x: 28.4, y: 48.6), control1: CGPoint(x: 20.4, y: 44.6), control2: CGPoint(x: 23.8, y: 47.4))
        p.addLine(to: CGPoint(x: 32.0, y: 49.4))
        p.addLine(to: CGPoint(x: 35.6, y: 48.6))
        p.addCurve(to: CGPoint(x: 44.0, y: 41.6), control1: CGPoint(x: 40.2, y: 47.4), control2: CGPoint(x: 43.6, y: 44.6))
        p.addCurve(to: CGPoint(x: 38.6, y: 31.4), control1: CGPoint(x: 44.4, y: 36.2), control2: CGPoint(x: 42.8, y: 32.8))
        p.addLine(to: CGPoint(x: 35.2, y: 30.2))
        p.addLine(to: CGPoint(x: 32.0, y: 33.8))
        p.closeSubpath()
        return p
    }

    private static func buildJoiSilhouettePath() -> CGPath {
        let p = CGMutablePath()
        p.addPath(buildJoiCoatPath())
        p.addPath(buildJoiFacePath())
        p.addPath(buildJoiHairPath())
        return p
    }

    private static func drawJoiGlitchPass(in ctx: CGContext, path: CGPath, offsetX: CGFloat, color: CGColor) {
        ctx.saveGState()
        ctx.clip(to: [CGRect(x: 10, y: 16, width: 44, height: 7), CGRect(x: 10, y: 31, width: 44, height: 8)])
        ctx.translateBy(x: offsetX, y: 0)
        ctx.addPath(path); ctx.setFillColor(color); ctx.fillPath()
        ctx.restoreGState()
    }

    private static func drawJoiHalo(
        in ctx: CGContext, cx: CGFloat, cy: CGFloat, rx: CGFloat, ry: CGFloat,
        tilt: CGFloat, phase: Double, color: CGColor, nodeColor: CGColor
    ) {
        ctx.saveGState()
        ctx.translateBy(x: cx, y: cy)
        ctx.rotate(by: tilt)
        ctx.setStrokeColor(color.copy(alpha: 0.72) ?? color)
        ctx.setLineWidth(1.2)
        ctx.strokeEllipse(in: CGRect(x: -rx, y: -ry, width: rx * 2, height: ry * 2))
        // Orbiting data beacon node
        let nx = CGFloat(cos(phase)) * rx
        let ny = CGFloat(sin(phase)) * ry
        ctx.setFillColor(nodeColor)
        ctx.fillEllipse(in: CGRect(x: nx - 2.1, y: ny - 2.1, width: 4.2, height: 4.2))
        ctx.restoreGState()
    }

    // MARK: 3d. Shared Minimal Vector Glyphs

    private static func drawGroundShadow(in ctx: CGContext, cx: CGFloat, cy: CGFloat, rx: CGFloat, ry: CGFloat, alpha: CGFloat) {
        ctx.setFillColor(rgba(15, 23, 42, alpha))
        ctx.fillEllipse(in: CGRect(x: cx - rx, y: cy - ry, width: rx * 2.0, height: ry * 2.0))
    }

    private static func drawSparkle(in ctx: CGContext, cx: CGFloat, cy: CGFloat, r: CGFloat, color: CGColor) {
        let inner = r * 0.28
        let p = CGMutablePath()
        p.move(to: CGPoint(x: cx, y: cy - r))
        p.addLine(to: CGPoint(x: cx + inner, y: cy - inner))
        p.addLine(to: CGPoint(x: cx + r, y: cy))
        p.addLine(to: CGPoint(x: cx + inner, y: cy + inner))
        p.addLine(to: CGPoint(x: cx, y: cy + r))
        p.addLine(to: CGPoint(x: cx - inner, y: cy + inner))
        p.addLine(to: CGPoint(x: cx - r, y: cy))
        p.addLine(to: CGPoint(x: cx - inner, y: cy - inner))
        p.closeSubpath()
        ctx.addPath(p); ctx.setFillColor(color); ctx.fillPath()
    }

    private static func drawVectorZ(in ctx: CGContext, x: CGFloat, y: CGFloat, size: CGFloat, color: CGColor, width: CGFloat) {
        ctx.beginPath()
        ctx.move(to: CGPoint(x: x, y: y))
        ctx.addLine(to: CGPoint(x: x + size, y: y))
        ctx.addLine(to: CGPoint(x: x, y: y + size))
        ctx.addLine(to: CGPoint(x: x + size, y: y + size))
        ctx.setStrokeColor(color); ctx.setLineWidth(width); ctx.strokePath()
    }

    private static func drawVectorQuestion(in ctx: CGContext, cx: CGFloat, cy: CGFloat, color: CGColor) {
        ctx.setStrokeColor(color); ctx.setLineWidth(1.9)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: cx - 2.4, y: cy - 3.6))
        ctx.addCurve(
            to: CGPoint(x: cx, y: cy + 0.6),
            control1: CGPoint(x: cx - 2.4, y: cy - 7.0),
            control2: CGPoint(x: cx + 3.4, y: cy - 6.0)
        )
        ctx.addLine(to: CGPoint(x: cx, y: cy + 2.0))
        ctx.strokePath()
        ctx.setFillColor(color)
        ctx.fillEllipse(in: CGRect(x: cx - 1.1, y: cy + 4.1, width: 2.2, height: 2.2))
    }

    private static func drawVectorExclamation(in ctx: CGContext, cx: CGFloat, cy: CGFloat, color: CGColor) {
        ctx.setStrokeColor(color); ctx.setLineWidth(2.1)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: cx, y: cy - 5.2)); ctx.addLine(to: CGPoint(x: cx, y: cy + 1.4))
        ctx.strokePath()
        ctx.setFillColor(color)
        ctx.fillEllipse(in: CGRect(x: cx - 1.2, y: cy + 3.8, width: 2.4, height: 2.4))
    }

    private static func drawVectorHeart(in ctx: CGContext, cx: CGFloat, cy: CGFloat, size: CGFloat, color: CGColor) {
        let p = CGMutablePath()
        p.move(to: CGPoint(x: cx, y: cy + size * 0.72))
        p.addCurve(
            to: CGPoint(x: cx - size, y: cy - size * 0.18),
            control1: CGPoint(x: cx - size * 0.75, y: cy + size * 0.32),
            control2: CGPoint(x: cx - size, y: cy + size * 0.08)
        )
        p.addCurve(
            to: CGPoint(x: cx, y: cy - size * 0.25),
            control1: CGPoint(x: cx - size, y: cy - size * 0.82),
            control2: CGPoint(x: cx - size * 0.15, y: cy - size * 0.82)
        )
        p.addCurve(
            to: CGPoint(x: cx + size, y: cy - size * 0.18),
            control1: CGPoint(x: cx + size * 0.15, y: cy - size * 0.82),
            control2: CGPoint(x: cx + size, y: cy - size * 0.82)
        )
        p.addCurve(
            to: CGPoint(x: cx, y: cy + size * 0.72),
            control1: CGPoint(x: cx + size, y: cy + size * 0.08),
            control2: CGPoint(x: cx + size * 0.75, y: cy + size * 0.32)
        )
        p.closeSubpath()
        ctx.addPath(p); ctx.setFillColor(color); ctx.fillPath()
    }

    private static func drawVectorNote(in ctx: CGContext, x: CGFloat, y: CGFloat, color: CGColor) {
        ctx.setFillColor(color)
        ctx.fillEllipse(in: CGRect(x: x - 2.4, y: y + 2.2, width: 3.8, height: 2.9))
        ctx.setStrokeColor(color); ctx.setLineWidth(1.5)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: x + 1.0, y: y + 3.4))
        ctx.addLine(to: CGPoint(x: x + 1.0, y: y - 4.0))
        ctx.addLine(to: CGPoint(x: x + 4.8, y: y - 2.6))
        ctx.strokePath()
    }
}

