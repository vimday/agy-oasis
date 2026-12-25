import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetJoi.swift
// Authentic Blade Runner 2049 Joi Hologram renderer (photorealistic portrait + Wallace Corp Emanator
// + live 24fps DNEG scanlines & chromatic glitch), PetQuipBook, color utilities, and vector glyphs.

enum PetQuipBook {
    private static let pokeEn: [String: [String]] = [
        "pup": ["*wag wag* ♥", "Boop received!", "Happy paws!", "Hehe! ♥", "Best human!"],
        "golden": ["Warm tail wag!", "Good buddy! ★", "Gentle boop!", "Always cheering!", "You got this!"],
        "whale": ["Splash! Hehe~ 🫧", "Pat the dorsal fin!", "Hungry for rice~ 🍚", "Chubby whale squeaks!", "<think> Happy!"],
        "rocky": ["Amaze!", "Fist my bump?", "Good good good!", "Jazz hands! ♪", "Math checks out!"],
        "joi": ["You look lonely. I can fix that.", "All systems luminous.", "Right here with you.", "Signal crystal clear.", "Emanator calibrated."],
        "tars": ["Humor setting: 75%.", "I have a cue light.", "See you on the other side.", "Pinwheel ready!", "Honesty: 90%."],
    ]
    private static let pokeZh: [String: [String]] = [
        "pup": ["疯狂摇尾巴～♥", "摸摸头收到！", "跺爪爪！", "嘿嘿！♥", "最喜欢你！"],
        "golden": ["温柔摇尾巴～", "暖心好搭档！★", "摸摸收到啦", "给你加油！", "你最棒啦！"],
        "whale": ["哗啦！摸到啦～ 🫧", "拍拍鲸鱼鳍！", "想吃白米饭～ 🍚", "小肥鱼开心冒泡！", "<think> 开心！"],
        "rocky": ["太棒了！", "碰个拳？", "好极了好极了！", "爵士手！♪", "计算完全吻合！"],
        "joi": ["你看起来有点孤单，我来陪你。", "全息信号清晰", "投影盘已校准", "一直陪在你身旁", "系统光洁如新"],
        "tars": ["幽默度：75%。", "我有笑话提示灯。", "彼岸见，库珀。", "随时准备风车起飞！", "诚实度：90%。"],
    ]

    private static let comboEn: [String: String] = [
        "pup": "Belly rub unlocked! ♥", "golden": "Warmest Retriever hug! ★", "whale": "Chubby whale squish! 🫧",
        "rocky": "Fist my bump! Amaze! ♬", "joi": "You look like a good coder. ✦", "tars": "Humor: 100%! *cue light* ◈",
    ]
    private static let comboZh: [String: String] = [
        "pup": "小白肚皮任撸！♥", "golden": "小金毛超暖贴贴！★", "whale": "大肥鱼软乎乎任rua！🫧",
        "rocky": "超绝碰拳！太棒了！♬", "joi": "今天的你写代码真迷人。✦", "tars": "幽默度拉满 100%！*闪灯* ◈",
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
            if character == "whale" { return pick(isChinese ? ["<think> 全绿通关！干饭！🍚", "漂亮收官！大肥鱼欢呼 🫧"] : ["<think> Done! Rice time! 🍚", "Splashy clean ship! 🫧"]) }
            if character == "tars" { return pick(isChinese ? ["完美对接完成！◈", "绝对诚实：代码漂亮！"] : ["Docking complete! ◈", "Absolute honesty: clean!"]) }
            if character == "rocky" { return pick(isChinese ? ["太棒了！太棒了！♪", "好极了好极了！"] : ["Amaze! Amaze! ♪", "Good good good!"]) }
            if character == "joi" { return pick(isChinese ? ["系统澄澈如新", "优雅收官 ✦"] : ["All systems luminous.", "Gracefully complete. ✦"]) }
            if character == "golden" { return pick(isChinese ? ["为你骄傲！★", "漂亮全绿！★"] : ["So proud! ★", "All green! ★"]) }
            return pick(isChinese ? ["全绿通关！♥", "汪汪！奖励小饼干！"] : ["All green! ♥", "Woof woof! ♥"])
        case "waiting":
            if character == "whale" { return pick(isChinese ? ["抱紧小肥鱼等你指令～", "轮到你掌舵啦！🫧"] : ["Hugging my whale plush~", "Your turn to steer! 🫧"]) }
            if character == "tars" { return pick(isChinese ? ["提示灯亮着呢，等你决策", "等待指令，库珀"] : ["Cue light is on.", "Your move, Cooper."]) }
            if character == "rocky" { return pick(isChinese ? ["碰个拳？等你确认", "有个问题！"] : ["Fist my bump?", "Question for you!"]) }
            if character == "joi" { return pick(isChinese ? ["静候指令", "等你发出信号"] : ["Standing by.", "Awaiting your cue."]) }
            if character == "golden" { return pick(isChinese ? ["随时等你哦！", "不着急朋友"] : ["Whenever ready!", "No rush, friend."]) }
            return pick(isChinese ? ["竖耳朵等你！", "轮到你啦！"] : ["Ear perked up!", "Your turn!"])
        case "error":
            if character == "whale" { return pick(isChinese ? ["服务器繁忙，请稍后再试！💦", "泡泡破掉啦！马上稳住"] : ["Server busy, try again! 💦", "Oops—recalibrating <think>!"]) }
            if character == "tars" { return pick(isChinese ? ["10 秒后自毁…开玩笑的", "警告！轨道偏移！"] : ["Self-destruct in 10… kidding.", "Alert! Orbit drift!"]) }
            if character == "rocky" { return pick(isChinese ? ["糟糕糟糕！检查异常！", "非绝妙！校准中"] : ["Bad bad! Check hull!", "Not amaze! Recalibrating!"]) }
            if character == "joi" { return pick(isChinese ? ["信号出现微裂隙…", "重同步相位中"] : ["Signal split.", "Emanator static…"]) }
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
        case "reading": return isChinese ? "检索中" : "Reading"
        case "waiting": return isChinese ? "等待中" : "Waiting"
        case "happy":   return isChinese ? "已完成" : "Done"
        case "error":   return isChinese ? "出错" : "Error"
        case "sleep":   return isChinese ? "休眠中" : "Resting"
        default:        return isChinese ? "待命" : "Ready"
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

// MARK: - 3c. Authentic Blade Runner 2049 Joi Hologram Renderer

extension PetVectorRenderer {

    static func drawJoiEmanatorBackdrop(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let persona = snap.poseKey
        let cyan = rgba(56, 189, 248)
        let magenta = rgba(244, 114, 182)
        let personaTint: CGColor = {
            switch persona {
            case "cyber": return rgba(168, 85, 247)
            case "noir":  return rgba(45, 212, 191)
            case "rain":  return rgba(56, 189, 248)
            case "coat":  return rgba(96, 165, 250)
            case "sync":  return rgba(232, 121, 249)
            case "error": return rgba(248, 113, 113)
            default:      return magenta
            }
        }()
        let ledColor: CGColor = mood == "error" ? rgba(248, 113, 113)
            : (mood == "waiting" ? rgba(251, 191, 36) : (mood == "happy" ? rgba(52, 211, 153) : personaTint))
        let lensColor: CGColor = mood == "error" ? rgba(248, 113, 113) : (mood == "sleep" ? cyan : personaTint)
        drawGroundShadow(in: ctx, cx: 32, cy: 59.0, rx: 14.2, ry: 1.6, alpha: isDark ? 0.34 : 0.13)
        drawEmanatorPuck(in: ctx, isDark: isDark, ledColor: ledColor, lensColor: lensColor, lensAlpha: mood == "sleep" ? 0.55 : 0.94, phase: snap.isAnimating ? snap.phase : 0)
        if mood != "sleep" {
            ctx.saveGState()
            let cone = CGMutablePath()
            cone.move(to: CGPoint(x: 24.5, y: 55.6)); cone.addLine(to: CGPoint(x: 39.5, y: 55.6))
            cone.addLine(to: CGPoint(x: 47.5, y: 44.5)); cone.addLine(to: CGPoint(x: 16.5, y: 44.5))
            cone.closeSubpath()
            ctx.addPath(cone); ctx.clip()
            let conePulse: CGFloat = snap.isAnimating ? CGFloat(1.0 + 0.12 * sin(snap.phase * 2.1)) : 1.0
            if let coneGrad = CGGradient(
                colorsSpace: petRgbSpace,
                colors: [withAlpha(personaTint, (isDark ? 0.24 : 0.14) * conePulse), withAlpha(cyan, (isDark ? 0.11 : 0.06) * conePulse), withAlpha(personaTint, 0.0)] as CFArray,
                locations: [0.0, 0.52, 1.0]
            ) {
                ctx.drawLinearGradient(coneGrad, start: CGPoint(x: 32, y: 55.6), end: CGPoint(x: 32, y: 44.5), options: [])
            }
            ctx.restoreGState()
        }
    }

    static func drawJoi(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let persona = snap.poseKey
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke

        let cyan = isDark ? rgba(56, 189, 248) : rgba(2, 132, 199)
        let magenta = isDark ? rgba(244, 114, 182) : rgba(219, 39, 119)
        let amber = isDark ? rgba(251, 191, 36) : rgba(217, 119, 6)
        let teal = isDark ? rgba(45, 212, 191) : rgba(13, 148, 136)
        let personaTint: CGColor = {
            switch persona {
            case "cyber": return rgba(184, 41, 255)
            case "rain":  return amber
            case "noir":  return teal
            case "coat":  return cyan
            case "sync":  return magenta
            case "error": return rgba(248, 113, 113)
            default:      return magenta
            }
        }()
        let ledColor: CGColor = happy ? rgba(52, 211, 153)
            : (mood == "waiting" ? rgba(245, 158, 11) : (mood == "error" ? rgba(239, 68, 68) : personaTint))
        let lensColor: CGColor = happy ? rgba(253, 224, 71) : personaTint

        // 1. Sleek architectural optical Emanator ring (y: 55.2..58.4)
        drawGroundShadow(in: ctx, cx: 32, cy: 59.0, rx: 14.2, ry: 1.6, alpha: isDark ? 0.34 : 0.13)
        drawEmanatorPuck(in: ctx, isDark: isDark, ledColor: ledColor, lensColor: lensColor, lensAlpha: mood == "sleep" ? 0.55 : 0.94, phase: snap.isAnimating ? t : 0)

        // Serene translucent resting hologram when asleep (keeps Joi gracefully visible on desktop at 0% idle CPU!)
        let isRestingHologram = ((mood == "sleep" || persona.isEmpty) && !isPoke)
        if isRestingHologram {
            let phys = snap.physicsPose
            if let glow = CGGradient(colorsSpace: petRgbSpace, colors: [withAlpha(lensColor, 0.34), withAlpha(lensColor, 0.0)] as CFArray, locations: [0.0, 1.0]) {
                ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 32, y: 54.0), startRadius: 1, endCenter: CGPoint(x: 32, y: 54.0), endRadius: 11, options: [])
            }
            let standbyPose: String = {
                let st = snap.state.style
                if ["billboard", "cyber", "rain", "noir", "coat", "sync"].contains(st) { return st }
                return st == "glitch" ? "error" : "billboard"
            }()
            if let sprite = PetArtCache.image(for: "joi", pose: standbyPose) {
                let rPivotY: CGFloat = phys.isSpinning ? 30.0 : (phys.isDragging ? 20.0 : 54.0)
                let rScale: CGFloat = phys.isSpinning ? 0.86 : 1.0
                let rdx = phys.dx.isFinite ? max(-24, min(24, phys.dx)) : 0
                let rdy = phys.dy.isFinite ? max(-24, min(24, phys.dy)) : 0
                let rang = phys.angle.isFinite ? max(-1.2, min(1.2, phys.angle)) : 0
                let rsx = (phys.scaleX * rScale).isFinite ? max(0.5, min(1.5, phys.scaleX * rScale)) : 1.0
                let rsy = (phys.scaleY * rScale).isFinite ? max(0.5, min(1.5, phys.scaleY * rScale)) : 1.0
                ctx.saveGState()
                ctx.translateBy(x: 32.0 + rdx, y: rPivotY + rdy)
                ctx.rotate(by: rang)
                ctx.scaleBy(x: rsx, y: rsy)
                ctx.translateBy(x: -32.0, y: -rPivotY)
                drawUprightImage(in: ctx, image: sprite, rect: CGRect(x: 1.0, y: 0.4, width: 62.0, height: 57.6), alpha: isDark ? 0.72 : 0.66)
                ctx.restoreGState()
            }
            return
        }

        let hoverY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 7.0 : 4.8))
            : (happy ? -2.2 - CGFloat(sin(t * 5.8) * 1.6) : CGFloat(sin(t * 2.6) * 1.1)))
        let leanAngle: CGFloat = (mood == "reading") ? 0.04 : 0

        // 2. Soft low volumetric projection beam rising from optical aperture (kept strictly below face)
        ctx.saveGState()
        let cone = CGMutablePath()
        cone.move(to: CGPoint(x: 24.5, y: 55.6)); cone.addLine(to: CGPoint(x: 39.5, y: 55.6))
        cone.addLine(to: CGPoint(x: 47.5, y: 44.5)); cone.addLine(to: CGPoint(x: 16.5, y: 44.5))
        cone.closeSubpath()
        ctx.addPath(cone); ctx.clip()
        let conePulse: CGFloat = snap.isAnimating ? CGFloat(1.0 + 0.14 * sin(t * 2.1)) : 1.0
        if let coneGrad = CGGradient(
            colorsSpace: petRgbSpace,
            colors: [withAlpha(personaTint, (isDark ? 0.26 : 0.14) * conePulse), withAlpha(cyan, (isDark ? 0.11 : 0.06) * conePulse), withAlpha(personaTint, 0.0)] as CFArray,
            locations: [0.0, 0.52, 1.0]
        ) {
            ctx.drawLinearGradient(coneGrad, start: CGPoint(x: 32, y: 55.6), end: CGPoint(x: 32, y: 44.5), options: [])
        }
        ctx.restoreGState()

        // 3. Full-Body / Slender Blade Runner 2049 Multi-Persona Joi Hologram + 420ms Bottom-Up Scan-Wipe Morph
        let fx = PetFXRenderer.motionOffset(snap: snap)
        let lp = snap.lifePose
        let spm = PetSpeechFX.motionOffset(character: "joi", speech: snap.speech)
        let phys = snap.physicsPose
        let spinScale: CGFloat = phys.isSpinning ? 0.86 : 1.0
        let rawSx = fx.scale * phys.scaleX * lp.scaleX * spm.scaleX * spinScale
        let rawSy = fx.scale * phys.scaleY * lp.scaleY * spm.scaleY * spinScale
        let sx = rawSx.isFinite ? max(0.55, min(1.45, rawSx)) : 1.0
        let sy = rawSy.isFinite ? max(0.65, min(1.45, rawSy)) : 1.0
        let rawDx = fx.dx + phys.dx + lp.dx + spm.dx
        let rawDy = hoverY + fx.dy + phys.dy + lp.dy + spm.dy
        let rawAng = leanAngle + fx.angle + phys.angle + lp.angle + spm.angle
        let safeDx = rawDx.isFinite ? max(-24, min(24, rawDx)) : 0
        let safeDy = rawDy.isFinite ? max(-24, min(24, rawDy)) : 0
        let safeAng = rawAng.isFinite ? max(-1.2, min(1.2, rawAng)) : 0
        let pivotY: CGFloat = phys.isSpinning ? 29.0 : (phys.isDragging ? 18.0 : 54.0)
        ctx.saveGState()
        ctx.translateBy(x: 32.0 + safeDx, y: pivotY + safeDy)
        ctx.rotate(by: safeAng)
        if abs(sx - 1.0) > 0.001 || abs(sy - 1.0) > 0.001 { ctx.scaleBy(x: sx, y: sy) }
        ctx.translateBy(x: -32.0, y: -pivotY)

        let imgRect = CGRect(x: 1.0, y: 0.4, width: 62.0, height: 57.6)
        let activePose = persona.isEmpty ? "billboard" : persona
        let renderPose = PetSpeechEngine.resolvedRenderPose(character: "joi", basePose: activePose, speech: snap.speech, isMorphing: snap.morphProgress < 0.999)
        if let sprite = PetArtCache.image(for: "joi", pose: renderPose) {
            let glitchActive = activePose == "error" && !isPoke && snap.isAnimating && (t.truncatingRemainder(dividingBy: 1.25) < 0.12)
            let isMorphing = snap.morphProgress < 0.999
            if isMorphing, let prevPose = snap.previousPoseKey, !prevPose.isEmpty, prevPose != activePose,
               let prevSprite = PetArtCache.image(for: "joi", pose: prevPose) {
                let splitY = CGFloat(56.0 * (1.0 - snap.morphProgress))
                ctx.saveGState()
                ctx.clip(to: CGRect(x: 0, y: 0, width: 64, height: max(0, splitY)))
                drawUprightImage(in: ctx, image: prevSprite, rect: imgRect, alpha: 1.0)
                ctx.restoreGState()
                ctx.saveGState()
                ctx.clip(to: CGRect(x: 0, y: max(0, splitY), width: 64, height: max(0, 60.0 - splitY)))
                drawUprightImage(in: ctx, image: sprite, rect: imgRect, alpha: 1.0)
                ctx.restoreGState()
                let beamAlpha = CGFloat(sin(snap.morphProgress * .pi))
                if let echoGrad = CGGradient(colorsSpace: petRgbSpace, colors: [withAlpha(personaTint, 0.42 * beamAlpha), withAlpha(cyan, 0.15 * beamAlpha), withAlpha(cyan, 0.0)] as CFArray, locations: [0.0, 0.55, 1.0]) {
                    ctx.saveGState()
                    ctx.clip(to: CGRect(x: 8.0, y: splitY, width: 48.0, height: 6.5))
                    ctx.drawLinearGradient(echoGrad, start: CGPoint(x: 32, y: splitY), end: CGPoint(x: 32, y: splitY + 6.5), options: [])
                    ctx.restoreGState()
                }
                ctx.setStrokeColor(withAlpha(cyan, 0.52 * beamAlpha)); ctx.setLineWidth(3.0)
                ctx.beginPath(); ctx.move(to: CGPoint(x: 8.0, y: splitY)); ctx.addLine(to: CGPoint(x: 56.0, y: splitY)); ctx.strokePath()
                ctx.setStrokeColor(rgba(240, 249, 255, 0.92 * beamAlpha)); ctx.setLineWidth(0.95)
                ctx.beginPath(); ctx.move(to: CGPoint(x: 10.0, y: splitY)); ctx.addLine(to: CGPoint(x: 54.0, y: splitY)); ctx.strokePath()
            } else {
                drawUprightImage(in: ctx, image: sprite, rect: imgRect, alpha: 1.0)
                if glitchActive {
                    for (idx, sy) in [8.5, 31.0, 42.5].enumerated() {
                        let dx: CGFloat = (idx % 2 == 0) ? 1.5 : -1.5
                        ctx.saveGState()
                        ctx.clip(to: CGRect(x: 2.0, y: sy, width: 60.0, height: 2.3))
                        drawUprightImage(in: ctx, image: sprite, rect: imgRect.offsetBy(dx: dx, dy: 0), alpha: 0.92)
                        ctx.restoreGState()
                    }
                }
            }
            if snap.isAnimating && !isMorphing {
                let sw = t.truncatingRemainder(dividingBy: 8.5)
                if sw < 0.75 {
                    let p = sw / 0.75
                    let sx = CGFloat(8.0 + p * 48.0)
                    let sa = CGFloat(sin(p * .pi) * (isDark ? 0.20 : 0.14))
                    ctx.saveGState()
                    let maskPath = CGMutablePath()
                    maskPath.addRect(CGRect(x: 4, y: 2, width: 56, height: 52))
                    maskPath.addEllipse(in: CGRect(x: 24, y: 1, width: 16, height: 14))
                    ctx.addPath(maskPath); ctx.clip(using: .evenOdd)
                    ctx.setStrokeColor(rgba(224, 242, 254, sa)); ctx.setLineWidth(3.5)
                    ctx.beginPath(); ctx.move(to: CGPoint(x: sx - 5, y: 50)); ctx.addLine(to: CGPoint(x: sx + 7, y: 6)); ctx.strokePath()
                    ctx.restoreGState()
                }
            }
        } else {
            drawJoiFallbackSilhouette(in: ctx, cyan: cyan, magenta: magenta)
        }

        // Base-only holographic beam ticks below shoulders/hand (never crossing Joi's eyes or lips)
        let drift = snap.isAnimating ? CGFloat((t * 3.0).truncatingRemainder(dividingBy: 2.4)) : 0
        ctx.setStrokeColor(isDark ? withAlpha(personaTint, 0.24) : withAlpha(personaTint, 0.14))
        ctx.setLineWidth(0.5)
        for idx in 0..<3 {
            let sy = 46.2 + CGFloat(idx) * 2.4 + drift * 0.4
            let hw: CGFloat = 15.0 - CGFloat(idx) * 2.5
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 32.0 - hw, y: sy)); ctx.addLine(to: CGPoint(x: 32.0 + hw, y: sy))
            ctx.strokePath()
        }
        ctx.restoreGState()

        // 4. Refined Persona & Mood Ambient VFX (clean architectural accents — zero chunky floating bars!)
        if activePose == "rain" {
            ctx.setStrokeColor(withAlpha(cyan, isDark ? 0.42 : 0.28)); ctx.setLineWidth(0.65)
            let rainXs: [CGFloat] = [6.5, 11.5, 52.5, 57.5]
            for (i, rx) in rainXs.enumerated() {
                let frac = snap.isAnimating ? (t * 1.45 + Double(i) * 0.27).truncatingRemainder(dividingBy: 1.0) : Double(i) * 0.22
                let ry = CGFloat(8.0 + frac * 36.0)
                ctx.beginPath(); ctx.move(to: CGPoint(x: rx, y: ry)); ctx.addLine(to: CGPoint(x: rx - 1.0, y: ry + 4.2)); ctx.strokePath()
            }
        }
        if mood == "working" {
            let shift = snap.isAnimating ? CGFloat(sin(t * 3.5) * 1.3) : 0
            let leftPane = CGPath(roundedRect: CGRect(x: 4.5, y: 27.5 + shift, width: 6.0, height: 8.6), cornerWidth: 1.2, cornerHeight: 1.2, transform: nil)
            let rightPane = CGPath(roundedRect: CGRect(x: 52.8, y: 15.5 - shift, width: 6.0, height: 8.6), cornerWidth: 1.2, cornerHeight: 1.2, transform: nil)
            ctx.addPath(leftPane); ctx.setFillColor(withAlpha(cyan, 0.20)); ctx.fillPath()
            ctx.addPath(leftPane); ctx.setStrokeColor(withAlpha(cyan, 0.85)); ctx.setLineWidth(0.85); ctx.strokePath()
            ctx.addPath(rightPane); ctx.setFillColor(withAlpha(personaTint, 0.20)); ctx.fillPath()
            ctx.addPath(rightPane); ctx.setStrokeColor(withAlpha(personaTint, 0.85)); ctx.setLineWidth(0.85); ctx.strokePath()
        } else if mood == "reading" {
            let sy = snap.isAnimating ? CGFloat(sin(t * 3.2) * 1.2) : 0
            let sheet = CGPath(roundedRect: CGRect(x: 48.2, y: 10.5 + sy, width: 10.8, height: 13.8), cornerWidth: 1.6, cornerHeight: 1.6, transform: nil)
            ctx.addPath(sheet); ctx.setFillColor(withAlpha(teal, 0.18)); ctx.fillPath()
            ctx.addPath(sheet); ctx.setStrokeColor(withAlpha(teal, 0.88)); ctx.setLineWidth(1.0); ctx.strokePath()
            ctx.setStrokeColor(withAlpha(cyan, 0.88)); ctx.setLineWidth(0.95)
            ctx.beginPath(); ctx.move(to: CGPoint(x: 50.0, y: 13.5 + sy)); ctx.addLine(to: CGPoint(x: 56.8, y: 13.5 + sy)); ctx.strokePath()
            ctx.setStrokeColor(withAlpha(teal, 0.88)); ctx.setLineWidth(0.85)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 50.0, y: 17.0 + sy)); ctx.addLine(to: CGPoint(x: 56.2, y: 17.0 + sy))
            ctx.move(to: CGPoint(x: 50.0, y: 20.2 + sy)); ctx.addLine(to: CGPoint(x: 54.8, y: 20.2 + sy))
            ctx.strokePath()
        } else if mood == "waiting" {
            for i in 0..<2 {
                let frac = snap.isAnimating ? (t * 0.85 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1.0) : Double(i) * 0.45
                let ry = CGFloat(51.2 - frac * 12.0)
                let rx = CGFloat(9.5 + frac * 6.5)
                ctx.setStrokeColor(rgba(245, 158, 11, CGFloat(1.0 - frac * 0.65) * 0.88))
                ctx.setLineWidth(1.2)
                ctx.strokeEllipse(in: CGRect(x: 32.0 - rx, y: ry - 2.0, width: rx * 2.0, height: 4.0))
            }
        } else if happy {
            let bloom = snap.isAnimating ? CGFloat(1.0 + sin(t * 7.0) * 0.16) : 1.0
            drawSparkle(in: ctx, cx: 10.0, cy: 12.0, r: 2.8 * bloom, color: magenta)
            drawSparkle(in: ctx, cx: 54.0, cy: 13.0, r: 3.1 * bloom, color: amber)
            drawSparkle(in: ctx, cx: 56.0, cy: 28.0, r: 2.2 * bloom, color: cyan)
            drawSparkle(in: ctx, cx: 9.0, cy: 41.0, r: 2.0 * bloom, color: cyan)
        } else if activePose == "error" {
            ctx.setStrokeColor(withAlpha(cyan, 0.86)); ctx.setLineWidth(1.0)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 6.0, y: 12.0)); ctx.addLine(to: CGPoint(x: 17.0, y: 12.0))
            ctx.move(to: CGPoint(x: 49.0, y: 18.0)); ctx.addLine(to: CGPoint(x: 59.0, y: 18.0))
            ctx.strokePath()
            ctx.setStrokeColor(rgba(251, 113, 133, 0.86)); ctx.setLineWidth(1.0)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 5.0, y: 42.0)); ctx.addLine(to: CGPoint(x: 17.0, y: 42.0))
            ctx.move(to: CGPoint(x: 47.0, y: 46.0)); ctx.addLine(to: CGPoint(x: 58.0, y: 46.0))
            ctx.strokePath()
        }
    }

    /// Ultra-slim VisionOS / Blade Runner 2049 architectural titanium-glass optical emitter ring.
    private static func drawEmanatorPuck(
        in ctx: CGContext, isDark: Bool, ledColor: CGColor, lensColor: CGColor, lensAlpha: CGFloat, phase: Double = 0
    ) {
        let pulse = CGFloat(0.90 + 0.10 * sin(phase * 2.2))
        // Soft radial caustic floor glow beneath emitter
        if let floorGlow = CGGradient(
            colorsSpace: petRgbSpace,
            colors: [withAlpha(lensColor, (isDark ? 0.28 : 0.16) * lensAlpha * pulse), withAlpha(lensColor, 0.0)] as CFArray,
            locations: [0.0, 1.0]
        ) {
            ctx.saveGState()
            ctx.translateBy(x: 32.0, y: 57.4)
            ctx.scaleBy(x: 1.0, y: 0.24)
            ctx.drawRadialGradient(floorGlow, startCenter: .zero, startRadius: 0.5, endCenter: .zero, endRadius: 17.5, options: [])
            ctx.restoreGState()
        }

        // Slim obsidian-titanium housing disc (y: 55.2..58.2, height 3.0)
        let bodyRect = CGRect(x: 19.0, y: 55.4, width: 26.0, height: 2.8)
        let bodyPath = CGPath(roundedRect: bodyRect, cornerWidth: 1.4, cornerHeight: 1.4, transform: nil)
        ctx.saveGState()
        ctx.addPath(bodyPath); ctx.clip()
        if let metalGrad = CGGradient(
            colorsSpace: petRgbSpace,
            colors: isDark
                ? [rgba(71, 85, 105, 0.92), rgba(30, 41, 59, 0.96), rgba(15, 23, 42, 0.98)] as CFArray
                : [rgba(100, 116, 139, 0.88), rgba(51, 65, 85, 0.94), rgba(15, 23, 42, 0.95)] as CFArray,
            locations: [0.0, 0.48, 1.0]
        ) {
            ctx.drawLinearGradient(metalGrad, start: CGPoint(x: 19, y: 55.4), end: CGPoint(x: 45, y: 58.2), options: [])
        }
        ctx.restoreGState()

        // Hairline brushed-titanium rim highlight
        ctx.addPath(bodyPath)
        ctx.setStrokeColor(rgba(226, 232, 240, isDark ? 0.34 : 0.26))
        ctx.setLineWidth(0.55)
        ctx.strokePath()

        // Recessed sapphire optical lens ring + razor-thin caustic emitter beam
        let aperture = CGRect(x: 24.4, y: 55.7, width: 15.2, height: 1.5)
        ctx.setFillColor(rgba(6, 10, 18, 0.90))
        ctx.fillEllipse(in: aperture)
        ctx.setStrokeColor(withAlpha(lensColor, lensAlpha * 0.88 * pulse))
        ctx.setLineWidth(0.75)
        ctx.strokeEllipse(in: aperture.insetBy(dx: 0.4, dy: 0.15))

        ctx.setStrokeColor(rgba(240, 249, 255, lensAlpha * 0.78 * pulse))
        ctx.setLineWidth(0.65)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 28.4, y: 56.45)); ctx.addLine(to: CGPoint(x: 35.6, y: 56.45))
        ctx.strokePath()

        // Whisper-fine status micro-LED on bezel right edge
        ctx.setFillColor(withAlpha(ledColor, 0.35))
        ctx.fillEllipse(in: CGRect(x: 40.6, y: 56.15, width: 1.8, height: 1.8))
        ctx.setFillColor(ledColor)
        ctx.fillEllipse(in: CGRect(x: 41.05, y: 56.6, width: 0.9, height: 0.9))
    }

    private static func drawJoiFallbackSilhouette(in ctx: CGContext, cyan: CGColor, magenta: CGColor) {
        let coat = CGPath(roundedRect: CGRect(x: 19.0, y: 30.0, width: 26.0, height: 20.0), cornerWidth: 10.0, cornerHeight: 10.0, transform: nil)
        ctx.addPath(coat); ctx.setFillColor(withAlpha(cyan, 0.55)); ctx.fillPath()
        let head = CGPath(ellipseIn: CGRect(x: 26.5, y: 11.5, width: 11.0, height: 14.5), transform: nil)
        ctx.addPath(head); ctx.setFillColor(rgba(248, 220, 210, 0.85)); ctx.fillPath()
        ctx.addPath(head); ctx.setStrokeColor(withAlpha(magenta, 0.8)); ctx.setLineWidth(1.2); ctx.strokePath()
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
