import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetTricks.swift
// 6 Character-Signature Interactive Toys + Celebration Dance quips + Micro-VFX Renderers for macOS OasisDesktopPet.
// Strictly bounded duration state machines (<= 3.5s) -> 0.0% idle CPU after settle.

enum PetTrickKind: UInt8 {
    case none
    case tarsHumorDial
    case rockyFistBumpChallenge
    case rockyFistBumpSuccess
    case whaleBubbleFeast
    case joiRainRunway
    case pupBiscuitFetch
    case goldenTennisCatch
    case aiClaudeAudit
    case aiGeminiPrism
    case aiChatgptPlan
    case aiGrokRoast
}

struct PetTrickSnapshot {
    let kind: PetTrickKind
    let progress: Double
    let humorPct: Int
    let fetchDir: CGFloat
    let rockyChallengeActive: Bool

    static let idle = PetTrickSnapshot(kind: .none, progress: 0, humorPct: 75, fetchDir: 1.0, rockyChallengeActive: false)
}

enum PetTrickQuips {
    static func signatureMenuTitle(character: String, zh: Bool) -> String {
        if PetAtlasCache.isCustomCharacter(character) { return zh ? "招牌欢庆互动 ✦" : "Signature Happy Play ✦" }
        switch character {
        case "tars":   return zh ? "调整 TARS 幽默度 (0–100%) ◈" : "Dial TARS Humor (0–100%) ◈"
        case "rocky":  return zh ? "碰个拳挑战！Fist My Bump 👊" : "Fist My Bump! Challenge 👊"
        case "whale":  return zh ? "泡泡喷泉 & 热腾腾白米饭 🫧🍚" : "Bubble Fountain & Rice 🫧🍚"
        case "joi":    return zh ? "雨夜同行 · 电影氛围光 ✦" : "Ambient Rain & Coat Walk ✦"
        case "claude":  return zh ? "精准审阅 Diff · 琥珀书房 ✳" : "Surgical Diff Audit ✳"
        case "gemini":  return zh ? "双子星棱镜 · 多模态星光 ✦" : "Twin-Star Prism Beam ✦"
        case "chatgpt": return zh ? "翡翠白龙 · 三步路线图 ❖" : "Three-Step Dragon Roadmap ❖"
        case "grok":    return zh ? "极速模式 · 零滤镜吐槽 ⚡" : "Zero-Filter Roast Mode ⚡"
        case "golden": return zh ? "接网球 & 双狗贴贴 🎾" : "Tennis Catch & Besties Duo 🎾"
        default:       return zh ? "接骨头冲刺巡游 🦴" : "Biscuit Fetch Zoomie 🦴"
        }
    }

    static func tarsHumor(_ pct: Int, zh: Bool) -> String {
        switch pct {
        case 0:   return zh ? "幽默度 0%：诚实度 90%，绝对冷静。" : "Humor 0%: Honesty 90%. All telemetry."
        case 60:  return zh ? "幽默度 60%：笃笃，库珀。冷笑话待机。" : "Humor 60%: Knock, knock, Cooper."
        case 75:  return zh ? "幽默度 75%：我有笑话提示灯 ◈" : "Humor 75%: I have a cue light ◈"
        case 90:  return zh ? "幽默度 90%：67 RPM 对接？必须的 ◈" : "Humor 90%: 67 RPM? Necessary ◈"
        default:  return zh ? "幽默度 100%！米勒星风车滚翻全开！◈" : "Humor 100%! Miller’s Planet pinwheel! ◈"
        }
    }

    static func dance(_ char: String, zh: Bool, counter: Int = 0) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "dance", isChinese: zh, counter: counter) { return q }
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "欢庆胜利四拍舞！♪" : "Victory celebration dance! ♪" }
        switch char {
        case "whale":  return zh ? "深海泡泡四拍华尔兹！🫧♪" : "Deep-ocean bubble waltz! 🫧♪"
        case "tars":   return zh ? "永恒号四拍风车机械舞！◈♪" : "Endurance 4-beat pinwheel boogie! ◈♪"
        case "joi":    return zh ? "雨夜微光四拍华尔兹 ✦♪" : "Midnight rain waltz ✦♪"
        case "rocky":  return zh ? "五足厄里迪亚爵士舞！♬♪" : "5-leg Eridian jazz dance! ♬♪"
        case "golden": return zh ? "小金毛暖心四拍欢庆舞！★♪" : "Golden happy bounce shuffle! ★♪"
        default:       return zh ? "小白四拍胜利踢踏舞！♥♪" : "Tippy-tappy Maltese shuffle! ♥♪"
        }
    }

    static func headPat(_ char: String, zh: Bool, counter: Int = 0) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "click", isChinese: zh, counter: counter) { return q }
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "摸摸头好舒服～♥" : "Soft head pat~ ♥" }
        switch char {
        case "whale":  return zh ? "蓝鲸呆毛开心翘起～🫧" : "Whale ahoge bouncing~ 🫧"
        case "tars":   return zh ? "顶部钛壳轻拍，指标正常 ◈" : "Top chassis brushed. Nominal ◈"
        case "joi":    return zh ? "发梢漾起温柔微光 ✦" : "Soft shimmer on my hair ✦"
        case "rocky":  return zh ? "笃笃轻敲火山岩背甲！♪" : "Tap tap carapace! Warm! ♪"
        case "golden": return zh ? "摸摸头垂耳融化啦～★" : "Soft head pat~ floppy ears ★"
        default:       return zh ? "摸摸头耳朵融化啦～♥" : "Right behind the ears~ ♥"
        }
    }

    static func bellyTickle(_ char: String, zh: Bool, counter: Int = 0) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "click", isChinese: zh, counter: counter) { return q }
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "嘿嘿有点痒呀！♥" : "Hehe! That tickles! ♥" }
        switch char {
        case "whale":  return zh ? "刚干完白米饭别戳肚皮啦 🍚" : "No poking after rice! 🫧"
        case "tars":   return zh ? "下段液压怕痒？否定……好吧一点点 ◈" : "Actuator ticklish? …Slightly ◈"
        case "joi":    return zh ? "别闹啦，衣领都要被你揉皱了 ✦" : "Careful—you’ll ruffle my coat ✦"
        case "rocky":  return zh ? "挠五条腿底盘？！发出高频颤音 ♬" : "Tickle five legs?! Harmonic wobble ♬"
        case "golden": return zh ? "小金毛露肚皮开心打滚！★" : "Golden belly flop! Tickles! ★"
        default:       return zh ? "嘿嘿肚皮好痒，小腿狂蹬！♥" : "Hehe! Ticklish paws kicking! ♥"
        }
    }

    static func scroll(_ char: String, zh: Bool, humorPct: Int, counter: Int = 0) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "scroll", isChinese: zh, counter: counter) { return q }
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "咻——轻盈蹦跶一下！✦" : "Boing! Happy little hop! ✦" }
        switch char {
        case "tars":   return tarsHumor(humorPct, zh: zh)
        case "whale":  return zh ? "咕噜咕噜～掀起小浪花！🫧" : "Splash! Rolling tidal bubbles! 🫧"
        case "rocky":  return zh ? "声呐滑音共鸣！太棒了！♬" : "Acoustic glissando! Amaze! ♬"
        case "joi":    return zh ? "微风轻轻拂过发梢… ✦" : "Soft breeze through my hair… ✦"
        case "golden": return zh ? "摇摇尾巴蹦跶一下！★" : "Bouncy golden tail wag! ★"
        default:       return zh ? "咻——小白弹跳小碎步！♥" : "Boing! Happy cloud hop! ♥"
        }
    }
}

struct PetTrickLaunch {
    let quip: String
    let triggerSpin: Bool
    let triggerTreat: Bool
    let cameoPose: String?
    let cameoDuration: Double
    let runJoiRunway: Bool
    let humorPct: Int?
}

struct PetTrickState {
    private static let tarsSteps = [0, 60, 75, 90, 100]

    private(set) var activeKind: PetTrickKind = .none
    private(set) var startedAt: CFAbsoluteTime = 0
    private(set) var duration: CFAbsoluteTime = 0
    private(set) var tarsHumorPct: Int = 75
    private(set) var pupTrickCount: Int = 0
    private(set) var whaleTrickCount: Int = 0
    private(set) var aiTrickCount: Int = 0
    private(set) var fetchDir: CGFloat = 1.0

    mutating func clearActive() {
        activeKind = .none
        startedAt = 0
        duration = 0
    }

    func isActive(now: CFAbsoluteTime) -> Bool {
        activeKind != .none && duration > 0 && now < startedAt + duration
    }

    func isRockyChallengeActive(now: CFAbsoluteTime) -> Bool {
        activeKind == .rockyFistBumpChallenge && duration > 0 && now < startedAt + duration
    }

    @discardableResult
    mutating func tick(now: CFAbsoluteTime) -> Bool {
        if activeKind != .none && now >= startedAt + duration {
            activeKind = .none
            duration = 0
            return true
        }
        return false
    }

    mutating func setTarsHumor(_ pct: Int) {
        let clamped = max(0, min(100, pct))
        var nearest = Self.tarsSteps[0]
        var best = abs(clamped - nearest)
        for s in Self.tarsSteps {
            let d = abs(clamped - s)
            if d < best { best = d; nearest = s }
        }
        tarsHumorPct = nearest
    }

    mutating func stepTarsHumor(delta: Int = 1, now: CFAbsoluteTime) -> Int {
        let idx = Self.tarsSteps.firstIndex(of: tarsHumorPct) ?? 2
        let count = Self.tarsSteps.count
        let nextIdx = (idx + (delta >= 0 ? 1 : (count - 1))) % count
        tarsHumorPct = Self.tarsSteps[nextIdx]
        activeKind = .tarsHumorDial
        startedAt = now
        duration = 2.2
        return tarsHumorPct
    }

    mutating func startSignatureTrick(character: String, now: CFAbsoluteTime, zh: Bool) -> PetTrickLaunch {
        switch character {
        case "tars":
            let pct = stepTarsHumor(delta: 1, now: now)
            return PetTrickLaunch(
                quip: PetTrickQuips.tarsHumor(pct, zh: zh),
                triggerSpin: pct == 100,
                triggerTreat: false,
                cameoPose: pct == 100 ? "endurance" : nil,
                cameoDuration: 1.5,
                runJoiRunway: false,
                humorPct: pct
            )
        case "rocky":
            activeKind = .rockyFistBumpChallenge
            startedAt = now
            duration = 3.5
            return PetTrickLaunch(
                quip: zh ? "碰个拳！快点我！👊" : "Fist my bump! Tap me! 👊",
                triggerSpin: false,
                triggerTreat: false,
                cameoPose: "waiting",
                cameoDuration: 3.4,
                runJoiRunway: false,
                humorPct: nil
            )
        case "whale":
            whaleTrickCount += 1
            activeKind = .whaleBubbleFeast
            startedAt = now
            duration = 2.6
            let cameo = (whaleTrickCount % 2 == 0) ? "r1" : "plush"
            return PetTrickLaunch(
                quip: zh ? "泡泡喷泉！开吃热腾腾白米饭！🫧🍚" : "Bubble fountain & steaming rice! 🫧🍚",
                triggerSpin: false,
                triggerTreat: true,
                cameoPose: cameo,
                cameoDuration: 1.65,
                runJoiRunway: false,
                humorPct: nil
            )
        case "joi":
            activeKind = .joiRainRunway
            startedAt = now
            duration = 2.5
            return PetTrickLaunch(
                quip: zh ? "窗外细雨落下——陪你换身心情 ✦" : "Soft city rain—a quiet change of mood ✦",
                triggerSpin: false,
                triggerTreat: false,
                cameoPose: nil,
                cameoDuration: 0,
                runJoiRunway: true,
                humorPct: nil
            )
        case "golden":
            fetchDir = -fetchDir
            activeKind = .goldenTennisCatch
            startedAt = now
            duration = 2.2
            return PetTrickLaunch(
                quip: zh ? "稳稳接住网球！双狗贴贴！🎾★" : "Tennis catch! Besties huddle! 🎾★",
                triggerSpin: false,
                triggerTreat: false,
                cameoPose: "duo",
                cameoDuration: 1.85,
                runJoiRunway: false,
                humorPct: nil
            )
        case "claude", "gemini", "chatgpt", "grok":
            let idx = aiTrickCount
            aiTrickCount += 1
            activeKind = character == "claude" ? .aiClaudeAudit
                : character == "gemini" ? .aiGeminiPrism
                : character == "chatgpt" ? .aiChatgptPlan : .aiGrokRoast
            startedAt = now
            duration = 1.9
            let fallback = zh ? "高能模式已启动！✦" : "Signature focus boost engaged! ✦"
            let q = PetAtlasCache.customQuip(character: character, category: "trick", isChinese: zh, counter: idx)
                ?? PetAtlasCache.customQuip(character: character, category: "happy", isChinese: zh, counter: idx)
                ?? fallback
            return PetTrickLaunch(
                quip: q,
                triggerSpin: false,
                triggerTreat: false,
                cameoPose: nil,
                cameoDuration: 0,
                runJoiRunway: false,
                humorPct: nil
            )
        default:
            if PetAtlasCache.isCustomCharacter(character) {
                activeKind = .none
                startedAt = now
                duration = 1.6
                let q = PetAtlasCache.customQuip(character: character, category: "happy", isChinese: zh, counter: pupTrickCount)
                    ?? (zh ? "开心互动！继续加油！♥" : "Happy play! Let’s keep going! ♥")
                pupTrickCount += 1
                return PetTrickLaunch(quip: q, triggerSpin: true, triggerTreat: false, cameoPose: nil, cameoDuration: 0, runJoiRunway: false, humorPct: nil)
            }
            pupTrickCount += 1
            fetchDir = -fetchDir
            activeKind = .pupBiscuitFetch
            startedAt = now
            duration = 2.0
            let showDuo = (pupTrickCount % 3 == 0)
            return PetTrickLaunch(
                quip: showDuo
                    ? (zh ? "叼回骨头啦！和小金毛贴贴！🦴♥" : "Bone fetched! Besties cameo! 🦴♥")
                    : (zh ? "咻——叼住小骨头冲刺回来！🦴♥" : "Zoomie biscuit fetch! Got it! 🦴♥"),
                triggerSpin: false,
                triggerTreat: false,
                cameoPose: showDuo ? "duo" : nil,
                cameoDuration: 1.6,
                runJoiRunway: false,
                humorPct: nil
            )
        }
    }

    mutating func startRockyBumpOffer(now: CFAbsoluteTime, durationSec: Double = 6.5) {
        activeKind = .rockyFistBumpChallenge
        startedAt = now
        duration = max(3.5, min(7.0, durationSec))
    }

    mutating func catchRockyBump(now: CFAbsoluteTime, zh: Bool) -> String {
        activeKind = .rockyFistBumpSuccess
        startedAt = now
        duration = 1.15
        return zh ? "超绝碰拳！太棒了！♬👊" : "Fist my bump! AMAZE! ♬👊"
    }

    func snapshot(now: CFAbsoluteTime) -> PetTrickSnapshot {
        guard isActive(now: now) else {
            return PetTrickSnapshot(kind: .none, progress: 0, humorPct: tarsHumorPct, fetchDir: fetchDir, rockyChallengeActive: false)
        }
        let p = max(0.0, min(1.0, (now - startedAt) / max(0.1, duration)))
        return PetTrickSnapshot(
            kind: activeKind,
            progress: p,
            humorPct: tarsHumorPct,
            fetchDir: fetchDir,
            rockyChallengeActive: activeKind == .rockyFistBumpChallenge
        )
    }
}

enum PetTrickRenderer {
    static func motionOffset(snap: PetRenderSnapshot) -> (dx: CGFloat, dy: CGFloat, angle: CGFloat) {
        let tr = snap.trick
        guard tr.kind != .none else { return (0, 0, 0) }
        let p = tr.progress
        switch tr.kind {
        case .pupBiscuitFetch:
            // Lateral zoomie dash out & snap back with triumphant hop
            let wave = sin(p * .pi * 2.0) * exp(-p * 0.45)
            let dx = tr.fetchDir * CGFloat(wave * 7.5)
            let dy = -CGFloat(abs(sin(p * .pi * 3.0)) * 3.8)
            return (dx, dy, tr.fetchDir * CGFloat(wave * 0.14))
        case .goldenTennisCatch:
            let hop = p > 0.35 && p < 0.78 ? sin(((p - 0.35) / 0.43) * .pi) : 0
            return (tr.fetchDir * CGFloat(sin(p * .pi) * 3.0), -CGFloat(hop * 6.5), CGFloat(sin(p * .pi * 2.0) * 0.06))
        case .whaleBubbleFeast:
            let breach = p > 0.25 && p < 0.80 ? sin(((p - 0.25) / 0.55) * .pi) : 0
            return (0, -CGFloat(breach * 6.2), CGFloat(sin(p * .pi * 2.0) * 0.09))
        case .rockyFistBumpChallenge:
            let pulse = sin(p * .pi * 12.0)
            return (CGFloat(pulse * 0.9), -CGFloat(abs(pulse) * 1.4), CGFloat(pulse * 0.05))
        case .rockyFistBumpSuccess:
            let pop = sin(p * .pi)
            return (0, -CGFloat(pop * 5.2), CGFloat(sin(p * .pi * 4.0) * 0.08 * (1.0 - p)))
        case .tarsHumorDial:
            let nod = sin(p * .pi * 2.0) * (1.0 - p)
            return (0, -CGFloat(abs(nod) * 1.8), CGFloat(nod * 0.05))
        case .joiRainRunway:
            return (0, -CGFloat(sin(p * .pi) * 2.0), 0)
        case .aiClaudeAudit, .aiGeminiPrism, .aiChatgptPlan, .aiGrokRoast:
            let sway = sin(p * .pi * 2.0) * (1.0 - p * 0.4)
            return (0, -CGFloat(sin(p * .pi) * 2.4), CGFloat(sway * 0.032))
        case .none:
            return (0, 0, 0)
        }
    }

    static func drawBack(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let tr = snap.trick
        guard tr.kind != .none else { return }
        let p = tr.progress
        ctx.saveGState()
        switch tr.kind {
        case .joiRainRunway:
            // Warm cinematic ambient night bokeh halo behind Joi (strictly no hologram cone/puck!)
            let a = CGFloat(sin(p * .pi) * (isDark ? 0.24 : 0.16))
            let warm = rgba(251, 207, 152, a)
            if let grad = CGGradient(colorsSpace: petRgbSpace, colors: [warm, withAlpha(warm, 0.0)] as CFArray, locations: [0.0, 1.0]) {
                ctx.drawRadialGradient(grad, startCenter: CGPoint(x: 32, y: 26), startRadius: 2, endCenter: CGPoint(x: 32, y: 26), endRadius: 25, options: [])
            }
        case .goldenTennisCatch:
            // Warm sunbeam halo during Besties Huddle
            let a = CGFloat(sin(p * .pi) * (isDark ? 0.34 : 0.24))
            ctx.setFillColor(rgba(251, 191, 36, a))
            ctx.fillEllipse(in: CGRect(x: 8, y: 10, width: 48, height: 48))
        case .whaleBubbleFeast:
            // Turquoise splashdown ripple ring at baseline
            if p > 0.55 {
                let rp = (p - 0.55) / 0.45
                let rx = CGFloat(10.0 + rp * 20.0)
                let ry = CGFloat(2.2 + rp * 3.8)
                let a = CGFloat((1.0 - rp) * 0.78)
                ctx.setStrokeColor(rgba(56, 189, 248, a))
                ctx.setLineWidth(1.4)
                ctx.strokeEllipse(in: CGRect(x: 32 - rx, y: 56 - ry, width: rx * 2, height: ry * 2))
            }
        case .pupBiscuitFetch:
            // Crisp comic speedlines behind lateral dash
            let a = CGFloat(sin(p * .pi) * (isDark ? 0.52 : 0.36))
            ctx.setStrokeColor(rgba(244, 114, 182, a))
            ctx.setLineWidth(1.2)
            for y in [22.0, 32.0, 42.0] as [CGFloat] {
                let x0: CGFloat = tr.fetchDir > 0 ? 5.0 : 59.0
                let x1: CGFloat = x0 + tr.fetchDir * 10.0
                ctx.beginPath(); ctx.move(to: CGPoint(x: x0, y: y)); ctx.addLine(to: CGPoint(x: x1, y: y)); ctx.strokePath()
            }
        default:
            break
        }
        ctx.restoreGState()
    }

    static func drawFront(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let tr = snap.trick
        guard tr.kind != .none else { return }
        let p = tr.progress
        ctx.saveGState()
        switch tr.kind {
        case .tarsHumorDial:
            // Micro-OLED 5-segment gauge bar + pulsing amber Cue Light
            let fade = CGFloat(min(1.0, p * 5.0) * min(1.0, (1.0 - p) * 5.0))
            let barRect = CGRect(x: 15, y: 5.5, width: 34, height: 5.2)
            ctx.setFillColor(rgba(15, 23, 42, 0.84 * fade))
            ctx.fill(barRect)
            ctx.setStrokeColor(rgba(56, 189, 248, 0.72 * fade)); ctx.setLineWidth(0.7)
            ctx.stroke(barRect)
            let steps = [0, 60, 75, 90, 100]
            let lit = steps.filter { $0 <= tr.humorPct && tr.humorPct > 0 }.count
            for i in 0..<5 {
                let segRect = CGRect(x: 17.0 + CGFloat(i) * 6.2, y: 6.9, width: 4.8, height: 2.4)
                let col: CGColor = i < lit
                    ? (tr.humorPct >= 90 ? rgba(245, 158, 11, 0.96 * fade) : rgba(56, 189, 248, 0.95 * fade))
                    : rgba(148, 163, 184, 0.25 * fade)
                ctx.setFillColor(col)
                ctx.fill(segRect)
            }
            // Blinking amber cue light on top-right edge
            let blink = CGFloat(0.45 + 0.55 * abs(sin(p * .pi * 8.0))) * fade
            ctx.setFillColor(rgba(251, 191, 36, blink))
            ctx.fillEllipse(in: CGRect(x: 51.0, y: 6.1, width: 4.0, height: 4.0))

        case .rockyFistBumpChallenge:
            // Canon Project Hail Mary hexagonal Xenonite acoustic sonar rings inviting Fist My Bump
            let challFade = CGFloat(min(1.0, p / 0.12) * min(1.0, (1.0 - p) / 0.18))
            for ring in 0..<2 {
                let rp = (p * 3.0 + Double(ring) * 0.5).truncatingRemainder(dividingBy: 1.0)
                let rad = CGFloat(11.0 + rp * 17.0)
                let a = CGFloat(sin(rp * .pi) * (isDark ? 0.80 : 0.68)) * challFade
                ctx.setStrokeColor(rgba(251, 191, 36, a))
                ctx.setLineWidth(1.45)
                strokeHexagon(in: ctx, cx: 32, cy: 32, r: rad, rot: CGFloat(rp * 0.35))
            }
            PetVectorRenderer.drawVectorNote(in: ctx, x: 50, y: 12 - CGFloat(sin(p * .pi * 6.0) * 2.0), color: rgba(52, 211, 153, 0.88 * challFade))

        case .rockyFistBumpSuccess:
            // Hexagonal Xenonite resonance wave + orbiting 25.984 um Astrophage IR specks
            for ring in 0..<2 {
                let delay = Double(ring) * 0.14
                let rp = max(0.0, min(1.0, (p - delay) / (1.0 - delay)))
                guard rp > 0.01 && rp < 0.999 else { continue }
                let rad = CGFloat(8.5 + rp * 23.0)
                let a = CGFloat(sin(rp * .pi) * 0.92)
                ctx.setStrokeColor(ring == 0 ? rgba(52, 211, 153, a) : rgba(251, 191, 36, a))
                ctx.setLineWidth(1.9 * CGFloat(1.0 - rp * 0.4))
                strokeHexagon(in: ctx, cx: 32, cy: 30, r: rad, rot: CGFloat(rp * 0.52))
            }
            let moteFade = CGFloat(sin(p * .pi))
            for idx in 0..<3 {
                let ang = CGFloat(p * .pi * 2.4 + Double(idx) * (.pi * 2.0 / 3.0))
                let mx = 32.0 + cos(ang) * CGFloat(12.0 + p * 12.0)
                let my = 30.0 + sin(ang) * CGFloat(10.0 + p * 8.0)
                ctx.setFillColor(rgba(220, 38, 38, 0.72 * moteFade))
                ctx.fillEllipse(in: CGRect(x: mx - 2.1, y: my - 2.1, width: 4.2, height: 4.2))
                ctx.setFillColor(rgba(15, 15, 20, 0.95 * moteFade))
                ctx.fillEllipse(in: CGRect(x: mx - 1.1, y: my - 1.1, width: 2.2, height: 2.2))
            }

        case .whaleBubbleFeast:
            // Twin arcing blowhole bubble fountain + warm rice steam wisps (smooth global fade in & out)
            let feastFade = CGFloat(min(1.0, p / 0.12) * min(1.0, (1.0 - p) / 0.22))
            for i in 0..<4 {
                let side: CGFloat = (i % 2 == 0) ? -1.0 : 1.0
                let bp = (p * 1.6 + Double(i) * 0.22).truncatingRemainder(dividingBy: 1.0)
                let bx = 32.0 + side * CGFloat(bp * 16.0)
                let by = 18.0 - CGFloat(sin(bp * .pi) * 12.0) + CGFloat(bp * 6.0)
                let a = CGFloat(sin(bp * .pi) * 0.86) * feastFade
                PetVectorRenderer.drawGlassBubble(in: ctx, cx: bx, cy: by, r: CGFloat(2.0 + bp * 1.6), stroke: rgba(105, 183, 255, a))
            }
            // Steaming wisps rising gently
            let sa = CGFloat(sin(p * .pi) * 0.65)
            ctx.setStrokeColor(rgba(255, 255, 255, sa)); ctx.setLineWidth(1.0)
            for s in [-3.0, 0.0, 3.0] as [CGFloat] {
                let sy = CGFloat(26.0 - p * 12.0)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: 32 + s, y: sy + 4))
                ctx.addQuadCurve(to: CGPoint(x: 32 + s, y: sy - 2), control: CGPoint(x: 32 + s + 2.2, y: sy + 1))
                ctx.strokePath()
            }

        case .joiRainRunway:
            // Face-safe diagonal rooftop rain streaks on left & right wings (never occluding center portrait)
            let fade = CGFloat(sin(p * .pi))
            let lanes: [CGFloat] = [7.0, 12.5, 16.5, 47.5, 51.5, 57.0]
            ctx.setLineWidth(1.05)
            for (idx, lx) in lanes.enumerated() {
                let dropP = (p * 2.8 + Double(idx) * 0.19).truncatingRemainder(dividingBy: 1.0)
                let yTop = CGFloat(4.0 + dropP * 44.0)
                let col = (idx % 2 == 0) ? rgba(56, 189, 248, 0.82 * fade) : rgba(244, 114, 182, 0.72 * fade)
                ctx.setStrokeColor(col)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: lx, y: yTop))
                ctx.addLine(to: CGPoint(x: lx - 2.2, y: yTop + 6.5))
                ctx.strokePath()
                if dropP > 0.82 {
                    PetVectorRenderer.drawSparkle(in: ctx, cx: lx - 2.0, cy: 55.5, r: 1.6, color: col)
                }
            }

        case .pupBiscuitFetch:
            // Ballistic vector dog bone smoothly fading in & shrinking into Pup's catch
            if p < 0.78 {
                let tp = min(1.0, p / 0.72)
                let fade = CGFloat(min(1.0, p / 0.08) * (p > 0.64 ? max(0.0, (0.78 - p) / 0.14) : 1.0))
                let bx = CGFloat(tr.fetchDir > 0 ? (8.0 + tp * 26.0) : (56.0 - tp * 26.0))
                let by = CGFloat(18.0 - sin(tp * .pi) * 12.0 + tp * 14.0)
                let sc = CGFloat(0.65 + 0.35 * fade)
                ctx.saveGState()
                ctx.translateBy(x: bx, y: by)
                ctx.scaleBy(x: sc, y: sc)
                ctx.rotate(by: CGFloat(tp * .pi * 3.0))
                ctx.setFillColor(rgba(255, 248, 225, 0.96 * fade))
                ctx.setStrokeColor(rgba(120, 82, 48, 0.88 * fade)); ctx.setLineWidth(0.75)
                ctx.fill(CGRect(x: -3.2, y: -1.1, width: 6.4, height: 2.2))
                for ex in [-3.4, 3.4] as [CGFloat] {
                    for ey in [-1.1, 1.1] as [CGFloat] {
                        ctx.fillEllipse(in: CGRect(x: ex - 1.2, y: ey - 1.2, width: 2.4, height: 2.4))
                    }
                }
                ctx.restoreGState()
            }

        case .goldenTennisCatch:
            // Bouncing neon-lime tennis ball smoothly shrinking into Golden's catch
            if p < 0.80 {
                let tp = min(1.0, p / 0.75)
                let fade = CGFloat(min(1.0, p / 0.08) * (p > 0.66 ? max(0.0, (0.80 - p) / 0.14) : 1.0))
                let bx = CGFloat(tr.fetchDir > 0 ? (6.0 + tp * 28.0) : (58.0 - tp * 28.0))
                let bounce = abs(sin(tp * .pi * 2.0))
                let by = CGFloat(52.0 - bounce * 26.0)
                let rad = CGFloat(3.2 * (0.65 + 0.35 * fade))
                let ballRect = CGRect(x: bx - rad, y: by - rad, width: rad * 2.0, height: rad * 2.0)
                ctx.setFillColor(rgba(190, 242, 100, 0.98 * fade))
                ctx.fillEllipse(in: ballRect)
                ctx.setStrokeColor(rgba(255, 255, 255, 0.92 * fade)); ctx.setLineWidth(0.85)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: bx - rad * 0.62, y: by - rad * 0.68))
                ctx.addQuadCurve(to: CGPoint(x: bx - rad * 0.62, y: by + rad * 0.68), control: CGPoint(x: bx + rad * 0.2, y: by))
                ctx.strokePath()
                ctx.setStrokeColor(rgba(63, 98, 18, 0.75 * fade)); ctx.setLineWidth(0.65)
                ctx.strokeEllipse(in: ballRect)
            }

        case .aiClaudeAudit:
            let fade = CGFloat(sin(p * .pi))
            let terra = rgba(217, 119, 87, 0.88 * fade)
            let amber = rgba(245, 198, 128, 0.82 * fade)
            ctx.setStrokeColor(terra); ctx.setLineWidth(1.15)
            ctx.beginPath()
            ctx.addArc(center: CGPoint(x: 32, y: 28), radius: CGFloat(17.0 + p * 6.0), startAngle: -2.6, endAngle: -0.5, clockwise: false)
            ctx.strokePath()
            for idx in 0..<3 {
                let ang = CGFloat(-2.5 + Double(idx) * 0.95 + p * 0.9)
                PetVectorRenderer.drawSparkle(in: ctx, cx: 32 + cos(ang) * 21.0, cy: 26 + sin(ang) * 16.0, r: 2.3, color: idx == 1 ? amber : terra)
            }

        case .aiGeminiPrism:
            let fade = CGFloat(sin(p * .pi))
            let cyan = rgba(56, 189, 248, 0.90 * fade)
            let violet = rgba(139, 92, 246, 0.88 * fade)
            for idx in 0..<4 {
                let ang = CGFloat(p * .pi * 2.2 + Double(idx) * (.pi * 0.5))
                let rx: CGFloat = 21.0 + CGFloat(sin(p * .pi)) * 3.0
                let ry: CGFloat = 15.0
                PetVectorRenderer.drawSparkle(in: ctx, cx: 32 + cos(ang) * rx, cy: 27 + sin(ang) * ry, r: idx % 2 == 0 ? 2.6 : 2.0, color: idx % 2 == 0 ? cyan : violet)
            }

        case .aiChatgptPlan:
            let fade = CGFloat(sin(p * .pi))
            let emerald = rgba(16, 163, 127, 0.88 * fade)
            let mint = rgba(110, 231, 183, 0.80 * fade)
            ctx.setStrokeColor(emerald); ctx.setLineWidth(1.25)
            strokeHexagon(in: ctx, cx: 32, cy: 28, r: CGFloat(17.0 + p * 5.0), rot: CGFloat(p * 0.85))
            for idx in 0..<3 {
                let ang = CGFloat(p * .pi * 1.8 + Double(idx) * (.pi * 2.0 / 3.0))
                ctx.setFillColor(mint)
                ctx.fillEllipse(in: CGRect(x: 32 + cos(ang) * 20.5 - 1.6, y: 28 + sin(ang) * 16.5 - 1.6, width: 3.2, height: 3.2))
            }

        case .aiGrokRoast:
            let fade = CGFloat(sin(p * .pi))
            let bolt = rgba(226, 232, 240, 0.94 * fade)
            let spark = rgba(56, 189, 248, 0.88 * fade)
            ctx.setLineWidth(1.35)
            for (side, col) in [(-1.0 as CGFloat, bolt), (1.0 as CGFloat, spark)] {
                let bx: CGFloat = 32.0 + side * CGFloat(19.0 + p * 4.5)
                let by: CGFloat = 17.0 + CGFloat(sin(p * .pi * 3.0)) * 3.0
                ctx.setStrokeColor(col)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: bx + side * 2.0, y: by - 4.0))
                ctx.addLine(to: CGPoint(x: bx - side * 1.5, y: by + 0.5))
                ctx.addLine(to: CGPoint(x: bx + side * 1.8, y: by + 0.5))
                ctx.addLine(to: CGPoint(x: bx - side * 1.8, y: by + 5.2))
                ctx.strokePath()
            }

        case .none:
            break
        }
        ctx.restoreGState()
    }

    private static func strokeHexagon(in ctx: CGContext, cx: CGFloat, cy: CGFloat, r: CGFloat, rot: CGFloat) {
        ctx.beginPath()
        for i in 0..<6 {
            let a = rot + CGFloat(i) * (.pi / 3.0)
            let pt = CGPoint(x: cx + cos(a) * r, y: cy + sin(a) * r)
            if i == 0 { ctx.move(to: pt) } else { ctx.addLine(to: pt) }
        }
        ctx.closePath()
        ctx.strokePath()
    }
}
