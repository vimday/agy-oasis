import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetJoi.swift
// Photorealistic cinematic Joi companion renderer (grounded soft contact shadow, zero Emanator puck,
// zero hologram scanlines, soft-focus optical crossfade), PetQuipBook, color utilities, and vector glyphs.

enum PetQuipBook {
    private static let pokeEn: [String: [String]] = [
        "pup": ["*wag wag* ♥", "Boop received!", "Happy paws!", "Hehe! ♥", "Best human!"],
        "golden": ["Warm tail wag!", "Good buddy! ★", "Gentle boop!", "Always cheering!", "You got this!"],
        "whale": ["Splash! Hehe~ 🫧", "Pat the dorsal fin!", "Hungry for rice~ 🍚", "Chubby whale squeaks!", "<think> Happy!"],
        "rocky": ["Amaze!", "Fist my bump?", "Good good good!", "Jazz hands! ♪", "Math checks out!"],
        "joi": ["Right here beside you.", "That architecture is lovely.", "Take a breath—I’ve got you.", "Still awake with you. ✦", "Everything feels calm tonight."],
        "tars": ["Humor setting: 75%.", "I have a cue light.", "See you on the other side.", "Pinwheel ready!", "Honesty: 90%."],
    ]
    private static let pokeZh: [String: [String]] = [
        "pup": ["疯狂摇尾巴～♥", "摸摸头收到！", "跺爪爪！", "嘿嘿！♥", "最喜欢你！"],
        "golden": ["温柔摇尾巴～", "暖心好搭档！★", "摸摸收到啦", "给你加油！", "你最棒啦！"],
        "whale": ["哗啦！摸到啦～ 🫧", "拍拍鲸鱼鳍！", "想吃白米饭～ 🍚", "小肥鱼开心冒泡！", "<think> 开心！"],
        "rocky": ["太棒了！", "碰个拳？", "好极了好极了！", "爵士手！♪", "计算完全吻合！"],
        "joi": ["我一直在你旁边。", "刚才那段架构很优雅。", "雨声在窗外轻了些，歇会儿吧。", "别急，我们慢慢看。✦", "今晚的节奏刚刚好。"],
        "tars": ["幽默度：75%。", "我有笑话提示灯。", "彼岸见，库珀。", "随时准备风车起飞！", "诚实度：90%。"],
    ]

    private static let comboEn: [String: String] = [
        "pup": "Belly rub unlocked! ♥", "golden": "Warmest Retriever hug! ★", "whale": "Chubby whale squish! 🫧",
        "rocky": "Fist my bump! Amaze! ♬", "joi": "You look like a good coder. ✦", "tars": "Humor: 100%! *cue light* ◈",
        "claude": "Clawd salutes your clean diff! ✳", "gemini": "1M context sparkle combo! ✦",
        "chatgpt": "Senpai approves—flawless! ❖", "grok": "Red panda approves the chaos! ⚡",
    ]
    private static let comboZh: [String: String] = [
        "pup": "小白肚皮任撸！♥", "golden": "小金毛超暖贴贴！★", "whale": "大肥鱼软乎乎任rua！🫧",
        "rocky": "超绝碰拳！太棒了！♬", "joi": "今天的你写代码真迷人。✦", "tars": "幽默度拉满 100%！*闪灯* ◈",
        "claude": "小螃蟹 Clawd 为你点赞！✳", "gemini": "紫蓝极光三连暴击！✦",
        "chatgpt": "白龙前辈盖章满分！❖", "grok": "小红熊猫都看乐了！⚡",
    ]

    static func comboQuip(character: String, isChinese: Bool) -> String {
        (isChinese ? comboZh : comboEn)[character] ?? (isChinese ? "太棒了！" : "Awesome!")
    }

    static func nextPokeQuip(character: String, isChinese: Bool, counter: Int) -> String {
        if let customLine = PetAtlasCache.customQuip(character: character, category: "click", isChinese: isChinese, counter: counter) {
            return customLine
        }
        if PetAtlasCache.isCustomCharacter(character) {
            let neutral = isChinese ? ["摸摸收到啦！♥", "嘿嘿好开心～", "随时为你加油！"] : ["Pat received! ♥", "Hehe! Happy~", "Cheering for you!"]
            return neutral[abs(counter) % neutral.count]
        }
        let fallback = isChinese ? ["摇尾巴～"] : ["*wag wag*"]
        let bank = (isChinese ? pokeZh : pokeEn)[character] ?? (isChinese ? pokeZh["pup"] : pokeEn["pup"]) ?? fallback
        return bank[abs(counter) % max(1, bank.count)]
    }

    static func defaultEventQuip(character: String, kind: String, label: String?, isChinese: Bool, counter: Int) -> String? {
        let pick: ([String]) -> String = { list in list[abs(counter) % max(1, list.count)] }
        if PetAtlasCache.isCustomCharacter(character) || DesktopPetState.isAiPersona(character) {
            if let customLine = PetAtlasCache.customQuip(character: character, category: kind, isChinese: isChinese, counter: counter) {
                return customLine
            }
            switch kind {
            case "poke":    return nextPokeQuip(character: character, isChinese: isChinese, counter: counter)
            case "done":    return pick(isChinese ? ["全绿通关！做得真棒！♥", "漂亮收工！♥"] : ["All green! Nicely done! ♥", "Clean finish! ♥"])
            case "waiting": return pick(isChinese ? ["轮到你啦！等你确认～", "随时准备出发！"] : ["Your turn! Ready when you are.", "Standing by for confirmation!"])
            case "error":   return pick(isChinese ? ["哎呀发现一点小报错！", "别慌，咱们一起修好！"] : ["Oops—spotted an error!", "Don’t worry, let’s fix it!"])
            case "tool":    return (label?.isEmpty == false) ? label : nil
            default:        return label
            }
        }
        switch kind {
        case "poke":
            return nextPokeQuip(character: character, isChinese: isChinese, counter: counter)
        case "done":
            if character == "whale" { return pick(isChinese ? ["<think> 全绿通关！干饭！🍚", "漂亮收官！大肥鱼欢呼 🫧"] : ["<think> Done! Rice time! 🍚", "Splashy clean ship! 🫧"]) }
            if character == "tars" { return pick(isChinese ? ["完美对接完成！◈", "绝对诚实：代码漂亮！"] : ["Docking complete! ◈", "Absolute honesty: clean!"]) }
            if character == "rocky" { return pick(isChinese ? ["太棒了！太棒了！♪", "好极了好极了！"] : ["Amaze! Amaze! ♪", "Good good good!"]) }
            if character == "joi" { return pick(isChinese ? ["做得真漂亮，歇一口气吧", "优雅收官 ✦"] : ["You did beautifully.", "Gracefully complete. ✦"]) }
            if character == "golden" { return pick(isChinese ? ["为你骄傲！★", "漂亮全绿！★"] : ["So proud! ★", "All green! ★"]) }
            return pick(isChinese ? ["全绿通关！♥", "汪汪！奖励小饼干！"] : ["All green! ♥", "Woof woof! ♥"])
        case "waiting":
            if character == "whale" { return pick(isChinese ? ["抱紧小肥鱼等你指令～", "轮到你掌舵啦！🫧"] : ["Hugging my whale plush~", "Your turn to steer! 🫧"]) }
            if character == "tars" { return pick(isChinese ? ["提示灯亮着呢，等你决策", "等待指令，库珀"] : ["Cue light is on.", "Your move, Cooper."]) }
            if character == "rocky" { return pick(isChinese ? ["碰个拳？等你确认", "有个问题！"] : ["Fist my bump?", "Question for you!"]) }
            if character == "joi" { return pick(isChinese ? ["等你确认哦，不着急", "轻声听着呢"] : ["Whenever you’re ready.", "Listening right here."]) }
            if character == "golden" { return pick(isChinese ? ["随时等你哦！", "不着急朋友"] : ["Whenever ready!", "No rush, friend."]) }
            return pick(isChinese ? ["竖耳朵等你！", "轮到你啦！"] : ["Ear perked up!", "Your turn!"])
        case "error":
            if character == "whale" { return pick(isChinese ? ["服务器繁忙，请稍后再试！💦", "泡泡破掉啦！马上稳住"] : ["Server busy, try again! 💦", "Oops—recalibrating <think>!"]) }
            if character == "tars" { return pick(isChinese ? ["10 秒后自毁…开玩笑的", "警告！轨道偏移！"] : ["Self-destruct in 10… kidding.", "Alert! Orbit drift!"]) }
            if character == "rocky" { return pick(isChinese ? ["糟糕糟糕！检查异常！", "非绝妙！校准中"] : ["Bad bad! Check hull!", "Not amaze! Recalibrating!"]) }
            if character == "joi" { return pick(isChinese ? ["别皱眉，我们一行一行看", "没关系，慢慢排查"] : ["Don’t frown—let’s trace it.", "I’m right here. One line at a time."]) }
            if character == "golden" { return pick(isChinese ? ["别怕有我在！", "一起排查错误"] : ["Don’t worry!", "We’ve got this."]) }
            return pick(isChinese ? ["头晕晕…救命！", "嗅到小报错"] : ["Dizzy… halp!", "Sniffing error…"])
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
        case "reading": return isChinese ? "查阅中" : "Reading"
        case "waiting": return isChinese ? "等待确认" : "Waiting"
        case "happy":   return isChinese ? "已完成" : "Done"
        case "error":   return isChinese ? "出错" : "Error"
        case "sleep":   return isChinese ? "休眠中" : "Sleep"
        default:        return isChinese ? "待机" : "Idle"
        }
    }
}

let petRgbSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()

func withAlpha(_ color: CGColor, _ alpha: CGFloat) -> CGColor {
    color.copy(alpha: alpha) ?? color
}

func cgColor(hex: String, alpha: CGFloat = 1.0) -> CGColor? {
    var cleaned = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if cleaned.hasPrefix("#") { cleaned.removeFirst() }
    if cleaned.count == 3 { cleaned = cleaned.map { "\($0)\($0)" }.joined() }
    guard cleaned.count == 6, let val = UInt64(cleaned, radix: 16) else { return nil }
    return CGColor(
        srgbRed: CGFloat((val >> 16) & 0xFF) / 255.0,
        green: CGFloat((val >> 8) & 0xFF) / 255.0,
        blue: CGFloat(val & 0xFF) / 255.0,
        alpha: alpha
    )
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

// MARK: - 3c. Photorealistic Cinematic Joi Companion Renderer (Grounded Shadow, Zero Puck / Zero Scanlines)

extension PetVectorRenderer {

    static func drawJoi(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let persona = snap.poseKey
        if persona == "hologram", let sprite = PetArtCache.image(for: "joi", pose: persona, allowFallback: false) {
            drawUprightImage(in: ctx, image: sprite, rect: CGRect(x: 1, y: 1, width: 62, height: 62), alpha: 1)
            return
        }
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke

        let phys = snap.physicsPose
        let fx = PetFXRenderer.motionOffset(snap: snap)
        let lp = snap.lifePose
        let spm = PetSpeechFX.motionOffset(character: "joi", speech: snap.speech)

        // 1. Soft grounded contact shadow beneath her shoes (same authentic physics as every companion)
        let hopY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 6.0 : 4.2))
            : (happy ? -1.4 - CGFloat(sin(t * 5.2) * 1.1) : 0))
        let liftFactor = max(0.0, min(1.0, Double(max(0, -hopY)) / 8.0))
        let shadowRx = 12.8 * phys.shadowScale * lp.shadowScale * CGFloat(1.0 - 0.22 * liftFactor)
        let shadowA = (isDark ? 0.34 : 0.16) * phys.shadowAlphaScale * CGFloat(1.0 - 0.38 * liftFactor)
        drawGroundShadow(in: ctx, cx: 32.0 + phys.dx * 0.4, cy: 59.8, rx: shadowRx, ry: 1.9, alpha: shadowA)

        // 2. Full-height grounded cinematic portrait (100% solid opaque; zero Emanator puck, zero scanlines!)
        let leanAngle: CGFloat = (mood == "reading") ? 0.032 : 0
        let artScale = PetVectorRenderer.artScale(fx.scale, phys, lp, spm)
        let rawDx = fx.dx + phys.dx + lp.dx + spm.dx
        let rawDy = hopY + fx.dy + phys.dy + lp.dy + spm.dy
        let rawAng = leanAngle + fx.angle + phys.angle + lp.angle + spm.angle
        let safeDx = rawDx.isFinite ? max(-24, min(24, rawDx)) : 0
        let safeDy = rawDy.isFinite ? max(-24, min(24, rawDy)) : 0
        let safeAng = rawAng.isFinite ? max(-1.2, min(1.2, rawAng)) : 0
        let pivotY: CGFloat = phys.isSpinning ? 30.0 : (phys.isDragging ? 18.0 : 59.0)

        ctx.saveGState()
        ctx.translateBy(x: 32.0 + safeDx, y: pivotY + safeDy)
        ctx.rotate(by: safeAng)
        if abs(artScale - 1) > 0.001 { ctx.scaleBy(x: artScale, y: artScale) }
        ctx.translateBy(x: -32.0, y: -pivotY)

        let imgRect = CGRect(x: 1.0, y: 0.4, width: 62.0, height: 61.2)
        let activePose = persona.isEmpty ? "coat" : persona
        let renderPose = PetSpeechEngine.resolvedRenderPose(character: "joi", basePose: activePose, speech: snap.speech, isMorphing: snap.morphProgress < 0.999)
        if let sprite = PetArtCache.image(for: "joi", pose: renderPose) {
            let isMorphing = snap.morphProgress < 0.999
            let prevChar = snap.previousCharacter ?? "joi"
            if isMorphing, let prevPose = snap.previousPoseKey, !prevPose.isEmpty, (prevChar != "joi" || prevPose != activePose),
               let prevSprite = PetArtCache.image(for: prevChar, pose: prevPose) {
                // Smooth cinematic optical crossfade (zero laser scan-wipe!)
                let m = CGFloat(snap.morphProgress)
                let smoothM = m * m * (3.0 - 2.0 * m)
                drawUprightImage(in: ctx, image: prevSprite, rect: imgRect, alpha: 1.0 - smoothM)
                drawUprightImage(in: ctx, image: sprite, rect: imgRect, alpha: smoothM)
            } else {
                drawUprightImage(in: ctx, image: sprite, rect: imgRect, alpha: 1.0)
                let blinkPose = activePose == "coat" ? "blink" : "blink_\(activePose)"
                if lp.blinkBlend > 0.04,
                   let blinkSprite = PetArtCache.image(for: "joi", pose: blinkPose, allowFallback: false) {
                    drawUprightImage(in: ctx, image: blinkSprite, rect: imgRect, alpha: CGFloat(lp.blinkBlend))
                }
            }
        } else {
            drawJoiFallbackSilhouette(in: ctx, cyan: rgba(56, 189, 248), magenta: rgba(244, 114, 182))
        }
        ctx.restoreGState()

        // 3. Subtle cinematic weather/mood accents (strictly framed outside her face)
        if activePose == "rain" {
            ctx.setStrokeColor(rgba(186, 230, 253, isDark ? 0.34 : 0.22)); ctx.setLineWidth(0.60)
            let rainXs: [CGFloat] = [6.5, 11.5, 52.5, 57.5]
            for (i, rx) in rainXs.enumerated() {
                let frac = snap.isAnimating ? (t * 1.45 + Double(i) * 0.27).truncatingRemainder(dividingBy: 1.0) : Double(i) * 0.22
                let ry = CGFloat(8.0 + frac * 38.0)
                ctx.beginPath(); ctx.move(to: CGPoint(x: rx, y: ry)); ctx.addLine(to: CGPoint(x: rx - 1.0, y: ry + 4.2)); ctx.strokePath()
            }
        } else if happy {
            let bloom = snap.isAnimating ? CGFloat(1.0 + sin(t * 6.5) * 0.14) : 1.0
            drawSparkle(in: ctx, cx: 11.0, cy: 13.0, r: 2.2 * bloom, color: rgba(251, 207, 152, 0.85))
            drawSparkle(in: ctx, cx: 53.0, cy: 15.0, r: 2.4 * bloom, color: rgba(244, 114, 182, 0.72))
        }
    }

    private static func drawJoiFallbackSilhouette(in ctx: CGContext, cyan: CGColor, magenta: CGColor) {
        let coat = CGPath(roundedRect: CGRect(x: 19.0, y: 30.0, width: 26.0, height: 22.0), cornerWidth: 10.0, cornerHeight: 10.0, transform: nil)
        ctx.addPath(coat); ctx.setFillColor(withAlpha(cyan, 0.55)); ctx.fillPath()
        let head = CGPath(ellipseIn: CGRect(x: 26.5, y: 11.5, width: 11.0, height: 14.5), transform: nil)
        ctx.addPath(head); ctx.setFillColor(rgba(248, 220, 210, 0.85)); ctx.fillPath()
        ctx.addPath(head); ctx.setStrokeColor(withAlpha(magenta, 0.7)); ctx.setLineWidth(1.0); ctx.strokePath()
    }

    // MARK: - 3d. Shared Minimal Vector Glyphs

    static func drawGroundShadow(in ctx: CGContext, cx: CGFloat, cy: CGFloat, rx: CGFloat, ry: CGFloat, alpha: CGFloat) {
        ctx.setFillColor(rgba(15, 23, 42, alpha))
        ctx.fillEllipse(in: CGRect(x: cx - rx, y: cy - ry, width: rx * 2.0, height: ry * 2.0))
    }

    static func drawSparkle(in ctx: CGContext, cx: CGFloat, cy: CGFloat, r: CGFloat, color: CGColor) {
        let inner = r * 0.28
        let p = CGMutablePath()
        p.move(to: CGPoint(x: cx, y: cy - r)); p.addLine(to: CGPoint(x: cx + inner, y: cy - inner))
        p.addLine(to: CGPoint(x: cx + r, y: cy)); p.addLine(to: CGPoint(x: cx + inner, y: cy + inner))
        p.addLine(to: CGPoint(x: cx, y: cy + r)); p.addLine(to: CGPoint(x: cx - inner, y: cy + inner))
        p.addLine(to: CGPoint(x: cx - r, y: cy)); p.addLine(to: CGPoint(x: cx - inner, y: cy - inner))
        p.closeSubpath()
        ctx.addPath(p); ctx.setFillColor(color); ctx.fillPath()
    }

    static func drawVectorZ(in ctx: CGContext, x: CGFloat, y: CGFloat, size: CGFloat, color: CGColor, width: CGFloat) {
        ctx.beginPath()
        ctx.move(to: CGPoint(x: x, y: y)); ctx.addLine(to: CGPoint(x: x + size, y: y))
        ctx.addLine(to: CGPoint(x: x, y: y + size)); ctx.addLine(to: CGPoint(x: x + size, y: y + size))
        ctx.setStrokeColor(color); ctx.setLineWidth(width); ctx.strokePath()
    }

    static func drawVectorQuestion(in ctx: CGContext, cx: CGFloat, cy: CGFloat, color: CGColor) {
        ctx.setStrokeColor(color); ctx.setLineWidth(1.9)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: cx - 2.4, y: cy - 3.6))
        ctx.addCurve(to: CGPoint(x: cx, y: cy + 0.6), control1: CGPoint(x: cx - 2.4, y: cy - 7.0), control2: CGPoint(x: cx + 3.4, y: cy - 6.0))
        ctx.addLine(to: CGPoint(x: cx, y: cy + 2.0))
        ctx.strokePath()
        ctx.setFillColor(color); ctx.fillEllipse(in: CGRect(x: cx - 1.1, y: cy + 4.1, width: 2.2, height: 2.2))
    }

    static func drawVectorExclamation(in ctx: CGContext, cx: CGFloat, cy: CGFloat, color: CGColor) {
        ctx.setStrokeColor(color); ctx.setLineWidth(2.1)
        ctx.beginPath(); ctx.move(to: CGPoint(x: cx, y: cy - 5.2)); ctx.addLine(to: CGPoint(x: cx, y: cy + 1.4)); ctx.strokePath()
        ctx.setFillColor(color); ctx.fillEllipse(in: CGRect(x: cx - 1.2, y: cy + 3.8, width: 2.4, height: 2.4))
    }

    static func drawVectorHeart(in ctx: CGContext, cx: CGFloat, cy: CGFloat, size: CGFloat, color: CGColor) {
        let p = CGMutablePath()
        p.move(to: CGPoint(x: cx, y: cy + size * 0.72))
        p.addCurve(to: CGPoint(x: cx - size, y: cy - size * 0.18), control1: CGPoint(x: cx - size * 0.75, y: cy + size * 0.32), control2: CGPoint(x: cx - size, y: cy + size * 0.08))
        p.addCurve(to: CGPoint(x: cx, y: cy - size * 0.25), control1: CGPoint(x: cx - size, y: cy - size * 0.82), control2: CGPoint(x: cx - size * 0.15, y: cy - size * 0.82))
        p.addCurve(to: CGPoint(x: cx + size, y: cy - size * 0.18), control1: CGPoint(x: cx + size * 0.15, y: cy - size * 0.82), control2: CGPoint(x: cx + size, y: cy - size * 0.82))
        p.addCurve(to: CGPoint(x: cx, y: cy + size * 0.72), control1: CGPoint(x: cx + size, y: cy + size * 0.08), control2: CGPoint(x: cx + size * 0.75, y: cy + size * 0.32))
        p.closeSubpath()
        ctx.addPath(p); ctx.setFillColor(color); ctx.fillPath()
    }

    static func drawVectorNote(in ctx: CGContext, x: CGFloat, y: CGFloat, color: CGColor) {
        ctx.setFillColor(color); ctx.fillEllipse(in: CGRect(x: x - 2.4, y: y + 2.2, width: 3.8, height: 2.9))
        ctx.setStrokeColor(color); ctx.setLineWidth(1.5)
        ctx.beginPath(); ctx.move(to: CGPoint(x: x + 1.0, y: y + 3.4)); ctx.addLine(to: CGPoint(x: x + 1.0, y: y - 4.0)); ctx.addLine(to: CGPoint(x: x + 4.8, y: y - 2.6)); ctx.strokePath()
    }
}
