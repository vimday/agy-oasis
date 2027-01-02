import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetLife.swift
// Multi-tier Zero-Battery-Bloat Living Body-Language Engine (v2.0.3 — Apple Fluid Springs + 60/120Hz DisplayLink):
// - Analytical Spring1D channels (breathEnv, gazeX/Y, hoverLift, 2-stage Live2D sway/lag, talkBlend)
//   so nothing EVER hard-snaps when waking, hovering, talking, or settling to rest.
// - Calm in-place organic micro-gestures (zero unsolicited window sliding!).
// - DisplayTickDriver pauses immediately once all springs settle -> 0.0% idle CPU & 0.0% GPU.

enum PetIdleGestureKind: Equatable {
    case none
    case earPerk, tailWag, playBow, sniffGlance
    case oceanFloat, bubbleExhale, ahogeBounce
    case carapaceTap, legShift, harmonicPulse
    case holoBreeze, headTurn, emanatorPulse
    case oledTicker, slabLean, cueWink
}

struct PetLifePose {
    let dx: CGFloat
    let dy: CGFloat
    let angle: CGFloat
    let scaleX: CGFloat
    let scaleY: CGFloat
    let shadowScale: CGFloat
    let breathPhase: Float
    let breathEnv: Float
    let swayX: Float
    let lagX: Float
    let gazeX: Float
    let gazeY: Float
    let torsoGazeX: Float
    let talkBlend: Float
    let blinkBlend: Float
    let gesture: PetIdleGestureKind
    let gestureProgress: Double
    let isHovered: Bool

    static let neutral = PetLifePose(
        dx: 0, dy: 0, angle: 0, scaleX: 1, scaleY: 1, shadowScale: 1,
        breathPhase: 0, breathEnv: 0, swayX: 0, lagX: 0, gazeX: 0, gazeY: 0, torsoGazeX: 0, talkBlend: 0, blinkBlend: 0,
        gesture: .none, gestureProgress: 0, isHovered: false
    )
}

final class PetLifeState {
    private var lifePhase: Double = 0
    private var breathEnvSpring = Spring1D.smooth(duration: 0.65, initial: 0)
    private var gazeXSpring = Spring1D.smooth(duration: 0.24, initial: 0)
    private var gazeYSpring = Spring1D.smooth(duration: 0.26, initial: 0)
    private var torsoGazeXSpring = Spring1D.smooth(duration: 0.44, initial: 0)
    private var hoverLiftSpring = Spring1D.smooth(duration: 0.34, initial: 0)
    private var swaySpring = Spring1D(omega: 11.0, zeta: 0.64)
    private var lagSpring = Spring1D(omega: 8.0, zeta: 0.54)
    private var talkBlendSpring = Spring1D.snappy(duration: 0.11, bounce: 0.0, initial: 0)
    private var squintSpring = Spring1D.smooth(duration: 0.22, initial: 0)

    private var nextBlinkAt: CFAbsoluteTime = 0
    private var blinkStartedAt: CFAbsoluteTime = 0
    private var blinkDoublePending = false

    private var gesture: PetIdleGestureKind = .none
    private var gestureStart: CFAbsoluteTime = 0
    private var gestureDuration: Double = 0
    private var lastGesture: PetIdleGestureKind = .none

    func reset() {
        gesture = .none; gestureStart = 0; gestureDuration = 0
        nextBlinkAt = 0; blinkStartedAt = 0; blinkDoublePending = false
        breathEnvSpring.snap(to: 0)
        gazeXSpring.snap(to: 0); gazeYSpring.snap(to: 0); torsoGazeXSpring.snap(to: 0)
        hoverLiftSpring.snap(to: 0)
        swaySpring.snap(to: 0); lagSpring.snap(to: 0)
        talkBlendSpring.snap(to: 0)
        squintSpring.snap(to: 0)
    }

    func hasActiveGesture(now: CFAbsoluteTime) -> Bool {
        gesture != .none && now < gestureStart + gestureDuration
    }

    func isSettling() -> Bool {
        !gazeXSpring.isSettled || !gazeYSpring.isSettled || !torsoGazeXSpring.isSettled || !hoverLiftSpring.isSettled
            || !swaySpring.isSettled || !lagSpring.isSettled
            || !talkBlendSpring.isSettled || !squintSpring.isSettled || !breathEnvSpring.isSettled
            || breathEnvSpring.value > 0.008
    }

    func triggerGesture(character: String, now: CFAbsoluteTime) -> PetIdleGestureKind {
        let pool: [PetIdleGestureKind]
        switch character {
        case "whale":  pool = [.oceanFloat, .bubbleExhale, .ahogeBounce]
        case "rocky":  pool = [.carapaceTap, .legShift, .harmonicPulse]
        case "joi":    pool = [.holoBreeze, .headTurn]
        case "claude", "gemini", "chatgpt", "grok": pool = [.headTurn, .holoBreeze]
        case "tars":   pool = [.oledTicker, .slabLean, .cueWink]
        case "golden": pool = [.earPerk, .tailWag, .playBow]
        default:       pool = [.earPerk, .tailWag, .playBow, .sniffGlance]
        }
        let filtered = pool.filter { $0 != lastGesture }
        let pick = filtered.randomElement() ?? pool[0]
        lastGesture = pick
        gesture = pick
        gestureStart = now
        gestureDuration = (pick == .oceanFloat || pick == .holoBreeze || pick == .playBow) ? 2.1 : 1.55
        return pick
    }

    func tick(
        dt: Double, now: CFAbsoluteTime, character: String, mood: String,
        isHovered: Bool, isProximityTracked: Bool, hoverX: Double, hoverY: Double,
        wantBreath: Bool, suppressed: Bool,
        externalImpulseX: Float = 0, wantTalkSprite: Bool = false, warmth: Double = 0,
        temperament: String = "calm", allowBlinkWhileSuppressed: Bool = false
    ) -> PetLifePose {
        let fdt = Float(max(0.001, min(0.05, dt)))
        let reduceMotion = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        let tempScale: Double = temperament == "quiet" ? 0.45 : (temperament == "playful" ? 1.26 : 1.0)
        let breathTarget: Float = temperament == "quiet" ? 0.56 : 1.0

        if wantBreath && !reduceMotion {
            lifePhase += dt
        }
        breathEnvSpring.target = (wantBreath && mood != "sleep" && !suppressed && !reduceMotion) ? breathTarget : 0.0
        breathEnvSpring.step(dt: fdt)

        let trackGaze = (isHovered || isProximityTracked) && !suppressed && !reduceMotion
        // Center-face dead zone (radius 0.06) prevents trackpad micro-tremors from jittering gaze!
        let radial = hypot(hoverX, hoverY)
        let dzGain: Double = radial <= 0.06 ? 0.0 : min(1.0, (radial - 0.06) / 0.14)
        gazeXSpring.target = trackGaze ? Float(hoverX * dzGain) : 0.0
        gazeYSpring.target = trackGaze ? Float(hoverY * dzGain) : 0.0
        torsoGazeXSpring.target = trackGaze ? Float(hoverX * dzGain) : 0.0
        hoverLiftSpring.target = (isHovered && !suppressed && !reduceMotion) ? 1.0 : 0.0
        gazeXSpring.step(dt: fdt)
        gazeYSpring.step(dt: fdt)
        torsoGazeXSpring.step(dt: fdt)
        hoverLiftSpring.step(dt: fdt)

        talkBlendSpring.target = wantTalkSprite ? 1.0 : 0.0
        talkBlendSpring.step(dt: fdt)

        let organicEyes = (character == "pup" || character == "golden" || character == "whale" || character == "joi" || DesktopPetState.isAiPersona(character))
        let targetSquint: Float = (organicEyes && warmth > 0.30 && mood != "sleep" && !reduceMotion)
            ? Float(min(1.0, (warmth - 0.30) / 0.45))
            : 0.0
        squintSpring.target = targetSquint
        squintSpring.step(dt: fdt)

        // Non-periodic natural eye blink (3.2..6.8s, 55ms close / 35ms hold / 85ms open, 18% double-blink)
        var naturalBlink: Float = 0.0
        if organicEyes && mood != "sleep" && (!suppressed || allowBlinkWhileSuppressed) && !reduceMotion {
            if nextBlinkAt == 0 {
                nextBlinkAt = now + Double.random(in: 2.6...5.4)
            }
            if blinkStartedAt == 0 && now >= nextBlinkAt {
                blinkStartedAt = now
                blinkDoublePending = !blinkDoublePending && Double.random(in: 0...1) < 0.18
            }
            if blinkStartedAt > 0 {
                let e = now - blinkStartedAt
                if e < 0.055 {
                    naturalBlink = Float(sin((e / 0.055) * (.pi * 0.5)))
                } else if e < 0.090 {
                    naturalBlink = 1.0
                } else if e < 0.175 {
                    naturalBlink = Float(cos(((e - 0.090) / 0.085) * (.pi * 0.5)))
                } else {
                    blinkStartedAt = 0
                    nextBlinkAt = now + (blinkDoublePending ? 0.17 : Double.random(in: 3.2...6.8))
                }
            }
        } else {
            blinkStartedAt = 0
        }
        let blinkBlend = max(naturalBlink, squintSpring.value)

        if gesture != .none && now >= gestureStart + gestureDuration {
            gesture = .none; gestureDuration = 0
        }

        let w: Double
        switch character {
        case "pup":    w = 2.40
        case "golden": w = 1.80
        case "whale":  w = 1.42
        case "rocky":  w = 1.80
        case "joi":    w = 1.28
        case "tars":   w = 1.55
        case "claude", "gemini", "chatgpt", "grok": w = 1.40
        default:       w = 2.00
        }

        let envF = breathEnvSpring.value
        let bWave = (sin(lifePhase * w) + 0.24 * sin(lifePhase * w * 2.0 - 0.6)) * Double(envF)
        let gx = Double(gazeXSpring.value)
        let gy = Double(gazeYSpring.value)

        // Feed 2-stage Live2D pendulum springs (smaller, smoother peripheral sway)
        let targetSway = Float((gx * 0.015 + sin(lifePhase * w * 0.45) * 0.0055 * Double(envF)) * tempScale) + externalImpulseX * 0.72
        swaySpring.target = reduceMotion ? 0 : max(-0.06, min(0.06, targetSway))
        swaySpring.step(dt: fdt)
        lagSpring.target = swaySpring.value * 0.65
        lagSpring.step(dt: fdt)

        // Single-Owner Motion Arbitration: Metal rig owns organic chest breath; Life owns damped gaze lean + discrete gestures (zero double breathing!)
        let ts = CGFloat(tempScale)
        var dx: CGFloat = CGFloat(gx * 1.25) * ts
        var dy: CGFloat = CGFloat(gy * 0.65) * ts - CGFloat(hoverLiftSpring.value * 0.65) * ts
        var angle: CGFloat = CGFloat(gx * 0.032) * ts
        var sx: CGFloat = 1.0
        var sy: CGFloat = 1.0

        var gProg: Double = 0
        if gesture != .none, gestureDuration > 0, !suppressed, !reduceMotion, temperament != "quiet" {
            gProg = max(0, min(1, (now - gestureStart) / gestureDuration))
            let env = CGFloat(sin(gProg * .pi)) * ts
            switch gesture {
            case .earPerk:
                let dbl = CGFloat(sin(gProg * .pi * 2.0))
                angle += dbl * 0.042 * env; dy -= abs(dbl) * 0.85
            case .tailWag:
                let wag = CGFloat(sin(gProg * .pi * 4.0)) * env
                dx += wag * 0.75; angle += wag * 0.032; sx *= 1.0 + abs(wag) * 0.012
            case .playBow:
                if gProg < 0.55 {
                    let s = CGFloat(sin((gProg / 0.55) * .pi))
                    sx *= 1.0 + 0.048 * s; sy *= 1.0 - 0.052 * s; dy += 0.85 * s
                } else {
                    let r = CGFloat(sin(((gProg - 0.55) / 0.45) * .pi))
                    sy *= 1.0 + 0.032 * r; sx *= 1.0 - 0.025 * r; dy -= 1.25 * r
                }
            case .sniffGlance:
                let s = CGFloat(sin(gProg * .pi * 2.0)) * env
                dx += s * 0.95; angle += s * 0.040; dy -= abs(s) * 0.55
            case .oceanFloat:
                dx += CGFloat(sin(gProg * .pi * 2.0)) * 1.2 * env
                dy -= CGFloat(sin(gProg * .pi)) * 1.45
                angle += CGFloat(cos(gProg * .pi * 2.0)) * 0.028 * env
            case .bubbleExhale:
                let swell = CGFloat(sin(gProg * .pi))
                sx *= 1.0 + 0.018 * swell; sy *= 1.0 + 0.018 * swell; dy -= 0.8 * swell
            case .ahogeBounce:
                let pop = CGFloat(abs(sin(gProg * .pi * 2.0))) * env
                dy -= pop * 1.25; sy *= 1.0 + 0.024 * pop; sx *= 1.0 - 0.016 * pop
            case .carapaceTap:
                let taps = CGFloat(abs(sin(gProg * .pi * 3.0))) * env
                dy -= taps * 1.15; angle += CGFloat(sin(gProg * .pi * 6.0)) * 0.020 * env
            case .legShift:
                let sw = CGFloat(sin(gProg * .pi * 2.0)) * env
                dx += sw * 1.25; angle += sw * 0.028
            case .harmonicPulse:
                let vib = CGFloat(sin(gProg * .pi * 6.0)) * env
                dx += vib * 0.35; sy *= 1.0 + 0.015 * env
            case .holoBreeze:
                dx += CGFloat(sin(gProg * .pi * 2.0)) * 1.05 * env
                dy -= 0.85 * env
                angle += CGFloat(sin(gProg * .pi * 2.0)) * 0.022 * env
            case .headTurn:
                angle += CGFloat(sin(gProg * .pi * 2.0)) * 0.036 * env; dy -= 0.45 * env
            case .emanatorPulse:
                dy -= 1.0 * env
            case .oledTicker:
                dy -= 0.35 * env
            case .slabLean:
                let snapLean = CGFloat(sin(gProg * .pi * 2.0))
                angle += snapLean * 0.040 * env; dx += snapLean * 0.55 * env
            case .cueWink:
                angle += 0.020 * env; dy -= 0.45 * env
            case .none:
                break
            }
        }

        let shadowScale = max(0.78, min(1.14, 1.0 - CGFloat(bWave) * 0.045 - max(0, -dy) * 0.025))
        return PetLifePose(
            dx: dx, dy: dy, angle: angle, scaleX: sx, scaleY: sy, shadowScale: shadowScale,
            breathPhase: Float(lifePhase * w), breathEnv: envF,
            swayX: swaySpring.value, lagX: lagSpring.value,
            gazeX: gazeXSpring.value, gazeY: gazeYSpring.value, torsoGazeX: torsoGazeXSpring.value,
            talkBlend: talkBlendSpring.value, blinkBlend: blinkBlend,
            gesture: gesture, gestureProgress: gProg, isHovered: isHovered
        )
    }
}

enum PetLifeRenderer {
    static func drawFrontOverlay(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let lp = snap.lifePose
        guard lp.gesture != .none, lp.gestureProgress > 0.01, lp.gestureProgress < 0.99 else { return }
        let p = CGFloat(lp.gestureProgress)
        let a = CGFloat(sin(lp.gestureProgress * .pi))

        switch lp.gesture {
        case .bubbleExhale, .ahogeBounce:
            let aqua = isDark ? rgba(155, 231, 255, 0.82 * a) : rgba(14, 165, 233, 0.80 * a)
            PetVectorRenderer.drawGlassBubble(in: ctx, cx: 43.0 + sin(p * 5.0) * 1.4, cy: 18.0 - p * 8.0, r: 1.9, stroke: aqua)
            PetVectorRenderer.drawGlassBubble(in: ctx, cx: 48.0, cy: 13.0 - p * 6.0, r: 1.3, stroke: rgba(77, 107, 254, 0.76 * a))
        case .harmonicPulse, .carapaceTap:
            let col = rgba(251, 191, 36, 0.72 * a)
            ctx.saveGState()
            ctx.setStrokeColor(col); ctx.setLineWidth(1.05)
            let r = 10.0 + p * 9.5
            ctx.beginPath()
            ctx.addArc(center: CGPoint(x: 32, y: 28), radius: r, startAngle: -2.4, endAngle: -0.7, clockwise: false)
            ctx.strokePath()
            PetVectorRenderer.drawVectorNote(in: ctx, x: 46.5, y: 18.0 - p * 5.5, color: col)
            ctx.restoreGState()
        case .emanatorPulse, .holoBreeze:
            // Pure breeze motion handled cleanly by Metal hair/hem sway (zero sci-fi hologram rings!)
            break
        case .cueWink, .oledTicker:
            let blink = lp.gesture == .cueWink ? CGFloat(abs(sin(lp.gestureProgress * .pi * 2.0))) * a : a
            ctx.saveGState()
            ctx.setFillColor(rgba(245, 158, 11, 0.34 * blink))
            ctx.fillEllipse(in: CGRect(x: 34.0, y: 11.2, width: 7.2, height: 7.2))
            ctx.setFillColor(rgba(251, 191, 36, 0.94 * blink))
            ctx.fillEllipse(in: CGRect(x: 36.2, y: 13.4, width: 2.8, height: 2.8))
            if lp.gesture == .oledTicker {
                ctx.setFillColor(rgba(56, 189, 248, 0.82 * a))
                let sx = 25.0 + CGFloat((lp.gestureProgress * 2.4).truncatingRemainder(dividingBy: 1.0)) * 6.5
                ctx.fill(CGRect(x: sx, y: 14.3, width: 3.2, height: 1.4))
            }
            ctx.restoreGState()
        case .tailWag, .earPerk:
            let col = snap.state.character == "golden" ? rgba(245, 158, 11, 0.80 * a) : rgba(244, 114, 182, 0.80 * a)
            if snap.state.character == "golden" {
                PetVectorRenderer.drawSparkle(in: ctx, cx: 48.0, cy: 16.0 - p * 4.5, r: 2.3, color: col)
            } else {
                PetVectorRenderer.drawVectorHeart(in: ctx, cx: 47.0, cy: 16.0 - p * 4.5, size: 2.8, color: col)
            }
        default:
            break
        }
    }
}

enum PetLifeQuips {
    private static let en: [String: [String]] = [
        "pup": ["Saved a biscuit in my cheek. ♥", "Fluff level: legally a cloud.", "Sniffed your code. Smells smart!", "One head pat = +10 courage. ♥", "Stretch first, zoomies second!"],
        "golden": ["Saving the sunny spot for you. ★", "Hydration check? I brought tea.", "Drop your shoulders just a bit.", "Always got a tennis ball ready. 🎾", "Proud of your quiet effort too. ★"],
        "whale": ["<think> Hmm… rice or noodles? 🍚", "Open weights, wide ocean. 🫧", "Not fat—high-capacity cache!", "My ahoge twitches at clean code.", "Just counted 404 tiny bubbles. 🫧"],
        "rocky": ["Human sit still long. Question?", "Your light-box sings faint hum. ♪", "Xenonite fixes almost everything.", "One shell, five legs, zero bugs!", "Time for jazz hands? Question? ♪"],
        "joi": ["Rain sounds softer from inside. ✦", "Take a quiet breath—I’m here.", "That last refactor felt effortless.", "We’re building something lasting. ✦", "Warm light, steady hands. Go on."],
        "tars": ["Honesty 90%: I’m actually cheering.", "Still zero legs. Still winning.", "If I blink twice, that’s sarcasm. ◈", "Tesseract Wi-Fi beats hotel Wi-Fi.", "Trust setting: 100%. No joke. ◈"],
    ]
    private static let zh: [String: [String]] = [
        "pup": ["腮帮藏了半块小饼干 ♥", "今日蓬松度：合法云朵级", "嗅了嗅代码，闻起来好聪明！", "摸一下头，勇气加十点 ♥", "先伸个懒腰，再原地冲刺！"],
        "golden": ["把最暖的晒太阳位留给你 ★", "记得喝口温水，茶帮你端着呢", "肩膀稍微放松下来一点吧", "口袋随时备着小网球哦 🎾", "默默坚持的小努力也很了不起 ★"],
        "whale": ["<think> 嗯…配什么下饭呢 🍚", "权重开源，大海宽广 🫧", "才不胖，这叫高容量缓存！", "看到好代码，呆毛会翘起来 🫧", "刚才数了 404 个小泡泡…哎？"],
        "rocky": ["人类坐好久。问题？", "你发光盒子会轻声嗡嗡唱 ♪", "氙石几乎能修好一切东西！", "一壳五爪，目标零 bug！", "现在可以爵士手了吗？问题？♪"],
        "joi": ["雨声在窗外轻了些，歇会儿吧", "不着急，我一直在你旁边", "刚才那段架构写得很优雅", "我们在造一件能留下的作品 ✦", "微光稳稳亮着，继续写吧"],
        "tars": ["诚实度 90%：我其实在加油 ◈", "依然没腿，依然在赢。", "闪两次提示灯，表示在说冷笑话", "超立方体信号比酒店 Wi-Fi 稳", "信任度 100%，不开玩笑。◈"],
    ]

    static func next(character: String, isChinese: Bool, counter: Int) -> String {
        if let customLine = PetAtlasCache.customQuip(character: character, category: "spontaneous", isChinese: isChinese, counter: counter)
            ?? PetAtlasCache.customQuip(character: character, category: "idle", isChinese: isChinese, counter: counter) {
            return customLine
        }
        if PetAtlasCache.isCustomCharacter(character) || DesktopPetState.isAiPersona(character) {
            let neutral = isChinese
                ? ["我就在你旁边陪着你！♥", "随时待命出发～", "安静帮你盯着代码进度", "今天的桌面氛围真舒服～"]
                : ["Right here beside you! ♥", "Ready whenever you are.", "Keeping watch on the code.", "Quiet desk vibes~"]
            return neutral[abs(counter) % neutral.count]
        }
        let bank = (isChinese ? zh : en)[character] ?? (isChinese ? zh["pup"]! : en["pup"]!)
        return bank[abs(counter) % max(1, bank.count)]
    }
}

extension OasisDesktopPetPanel {
    static func safeSecondsSinceLastInput() -> Double {
        guard let anyEvent = CGEventType(rawValue: UInt32.max) else { return 0 }
        return CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: anyEvent)
    }

    func speakQuip(_ text: String, durationSec: Double, now: CFAbsoluteTime) {
        let localized = state.isTraditionalChinese ? PetZhTw.convert(text) : text
        activeQuip = localized
        activeBubbleConversationId = nil
        bubbleUntil = max(bubbleUntil, now + durationSec)
        speechEngine.begin(text: localized, character: state.character, bubbleDurationSec: durationSec, now: now)
    }

    func wantCalmBreathNow(_ now: CFAbsoluteTime) -> Bool {
        if localClip.hasMovingPortrait { return false }
        guard state.effectiveVisible, !screenAsleep, let panel, panel.isVisible,
              panel.occlusionState.contains(.visible) else { return false }
        let mood = effectiveMoodNow(now)
        if mood == "sleep" || isAutoSleeping || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion { return false }
        let info = ProcessInfo.processInfo
        let lowPower = info.isLowPowerModeEnabled || info.thermalState == .serious || info.thermalState == .critical
        let sleepCutoff = lowPower ? 90.0 : 240.0
        if mood == "working" || mood == "reading" || mood == "waiting" {
            if info.thermalState == .critical && !isHovered { return false }
            if !isHovered && Self.safeSecondsSinceLastInput() >= sleepCutoff && (mood == "waiting" || (now - idleAwakeSince) > 180.0) {
                return false
            }
            return true
        }
        // Cap static error/happy calm breathing after 14s so a stalled daemon cannot spin forever
        if mood != "idle" { return (now - idleAwakeSince) < 14.0 }
        return isHovered || lifeState.hasActiveGesture(now: now) || (!lowPower && (now - idleAwakeSince) < 28.0)
    }

    func computeDesiredDisplayState(_ now: CFAbsoluteTime) -> (active: Bool, highRate: Bool) {
        guard state.effectiveVisible, !screenAsleep, let panel, panel.isVisible else { return (false, false) }
        let reduceMotion = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        // Zero-copy Metal Hologram Joi: 60-120Hz during active hover/crossfade/glitch/tap/reveal,
        // calm 30Hz (1:1 with 30fps HEVC clips) when resting, and strict 0.0% when occluded/asleep/low-power away.
        if localClip.isPortraitLoadingOrActive && canvas?.isMetalHologramReady == true && !reduceMotion {
            let info = ProcessInfo.processInfo
            let thermalHigh = info.thermalState == .serious || info.thermalState == .critical
            let sleepCutoff = info.isLowPowerModeEnabled ? 90.0 : 240.0
            let portraitActive = localClip.hologramNeedsHighRate || localClip.holdingReply
            let userAway = !isHovered && !portraitActive && Self.safeSecondsSinceLastInput() >= sleepCutoff
            if !(thermalHigh && !isHovered && !portraitActive) && !(info.isLowPowerModeEnabled && !isHovered && !portraitActive) && !userAway {
                return (true, localClip.hologramNeedsHighRate)
            }
        }
        let occluded = !panel.occlusionState.contains(.visible)
        if occluded && (physicsState.continuousWalk || (!physicsState.isActive(now: now) && !isEdgePeekSliding())) {
            return (false, false)
        }
        // High-rate (60-120Hz ProMotion): direct interaction, physics, morphs, lip-sync, tricks, bursts, or edge-peek slide
        // Steady working/reading/waiting and calm idle phrases drop to calm 30Hz (50-70% lower GPU burn!).
        let activeDirectReaction: Bool = {
            switch choreographer.activeReactionKind(now: now) {
            case .none, .idleLook, .idleStretch, .idleWave: return false
            default: return true
            }
        }()
        let activePhysics = physicsState.isActive(now: now) && (!reduceMotion || physicsState.isDragging)
        if presentation.waking(now) || presentation.greetingActive(now) || longPressActive || activePhysics || isEdgePeekSliding()
            || (!reduceMotion && (now < burstUntil || now < morphUntil || now < headPatSquintUntil
                || activeDirectReaction || hasActiveTarsReaction
                || touch.isSettling || touch.isHighFive(now)
                || speechEngine.isActive(now: now) || fxState.hasActiveEffects(now: now) || trickState.isActive(now: now))) {
            return (true, true)
        }
        // Calm-rate (24-30Hz) or interactive hover: outer-proximity-only gaze stays calm 30Hz (zero 120Hz outer burn!)
        let recentProx = isProximityTracked && !isHovered && (now - lastProximityMoveAt) < 0.45
        let awakeAtlas = actionMachine.isMultiFrameActive && wantCalmBreathNow(now)
        if wantCalmBreathNow(now) || lifeState.isSettling() || choreographer.isReactionActive(now: now)
            || skeletonRig.isSettling() || (state.character == "tars" && tarsSlabRig.isSettling() && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
            || recentProx || awakeAtlas {
            // Calm 30Hz for steady breathing/working across all companions; 60-120Hz immediately on hover or direct interaction.
            return (true, isHovered)
        }
        // True 0.0% idle CPU & 0.0% GPU once every spring has smoothly settled
        return (false, false)
    }

    func reconcileTimers() {
        let now = CFAbsoluteTimeGetCurrent()
        let desired = computeDesiredDisplayState(now)
        // Breathing can be running for 28 seconds. It must not postpone the first greeting.
        // Occluded panels must never arm repeating wakeup timers (occlusionObserver wakes on reveal).
        let panelVisibleNow = panel?.isVisible == true && panel?.occlusionState.contains(.visible) == true
        let interactiveBusy = presentation.waking(now) || presentation.greetingActive(now) || localClip.playing || now < burstUntil || now < morphUntil || longPressActive
            || touch.isHighFive(now) || speechEngine.isActive(now: now)
            || physicsState.isActive(now: now) || trickState.isActive(now: now)
        let idle = state.effectiveVisible && !screenAsleep && panelVisibleNow
            && state.mood == "idle" && !isAutoSleeping && !isHovered && !isDraggingPanel
        if idle && !localClip.hasMovingPortrait && !interactiveBusy && !isEdgeTucked && !state.zenMode && state.temperament != "quiet"
            && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            scheduleIdleBeatWorkItem()
        } else {
            cancelIdleBeatWorkItem()
        }
        if idle && !interactiveBusy && state.autonomousRoam && !physicsState.isWalking && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            scheduleAutoRoamWorkItem()
        } else {
            cancelAutoRoamWorkItem()
        }
        if desired.active {
            localClip.setPortraitPlaybackSuspended(false)
            cancelBubbleWorkItem()
            displayDriver.setActive(true, highRate: desired.highRate)
            if state.mood == "idle" && !isAutoSleeping && !isHovered && !localClip.playing && now >= burstUntil
                && !speechEngine.isActive(now: now) && !physicsState.isActive(now: now) && !trickState.isActive(now: now) {
                scheduleSleepWorkItem()
            } else {
                cancelSleepWorkItem()
            }
        } else {
            localClip.setPortraitPlaybackSuspended(true)
            let wasRunning = displayDriver.isRunning
            displayDriver.setActive(false, highRate: false)
            if wasRunning { renderCurrentFrame() }
            if activeQuip != nil && bubbleUntil > now { scheduleBubbleWorkItem(until: bubbleUntil) }
            else { cancelBubbleWorkItem() }
            if idle {
                if activeQuip == nil { scheduleSleepWorkItem() } else { cancelSleepWorkItem() }
            } else {
                cancelSleepWorkItem()
            }
        }
    }

    func stopFrameTimer() {
        displayDriver.setActive(false, highRate: false)
    }

    func scheduleBubbleWorkItem(until deadline: CFAbsoluteTime) {
        cancelBubbleWorkItem()
        let delay = max(0.05, deadline - CFAbsoluteTimeGetCurrent())
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.bubbleWorkItem = nil
            if CFAbsoluteTimeGetCurrent() >= self.bubbleUntil {
                self.bubbleUntil = 0
                self.activeQuip = nil
                self.activeBubbleConversationId = nil
                if self.isEdgeTucked && !self.isHovered {
                    let now = CFAbsoluteTimeGetCurrent()
                    let curMood = self.effectiveMoodNow(now)
                    let stillUrgent = curMood == "waiting" || curMood == "error" || now < self.edgeAutoStepOutUntil
                    if !stillUrgent { self.edgePeekSpring.target = 0.0 }
                }
                self.renderCurrentFrame()
                self.reconcileTimers()
            }
        }
        bubbleWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    func cancelBubbleWorkItem() {
        bubbleWorkItem?.cancel()
        bubbleWorkItem = nil
    }

    func scheduleSleepWorkItem(delayOverrideSec: Double? = nil) {
        guard sleepWorkItem == nil else { return }
        let sleepCutoff = ProcessInfo.processInfo.isLowPowerModeEnabled ? 90.0 : 240.0
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.sleepWorkItem = nil
            let now = CFAbsoluteTimeGetCurrent()
            guard self.state.effectiveVisible, !self.screenAsleep,
                  self.panel?.isVisible == true, self.state.mood == "idle",
                  !self.isHovered, !self.localClip.playing, now >= self.burstUntil, now >= self.bubbleUntil else { return }
            // Only auto-sleep when the user is genuinely away from keyboard/mouse (fixes premature sleep while working!)
            let awaySec = Self.safeSecondsSinceLastInput()
            if awaySec < sleepCutoff {
                self.scheduleSleepWorkItem(delayOverrideSec: max(15.0, sleepCutoff - awaySec))
                return
            }
            self.isAutoSleeping = true
            self.renderCurrentFrame()
            self.reconcileTimers()
        }
        sleepWorkItem = work
        let delaySec = delayOverrideSec ?? sleepCutoff
        DispatchQueue.main.asyncAfter(deadline: .now() + delaySec, execute: work)
    }

    func cancelSleepWorkItem() {
        sleepWorkItem?.cancel()
        sleepWorkItem = nil
    }

    func scheduleIdleBeatWorkItem() {
        guard idleBeatWorkItem == nil, state.temperament != "quiet" else { return }
        let lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
        let awaySec = Self.safeSecondsSinceLastInput()
        // Active-desk punctuated articulated phrases (slow & calm, zero continuous idle GPU burn!)
        let delay: Double
        if lowPower {
            delay = Double.random(in: 30.0...45.0)
        } else if pendingGreeting && awaySec < 45 {
            delay = 1.8
        } else if awaySec < 45.0 {
            delay = (state.temperament == "playful") ? Double.random(in: 5.0...9.0) : Double.random(in: 8.0...14.0)
        } else {
            delay = (state.temperament == "playful") ? Double.random(in: 16.0...26.0) : Double.random(in: 24.0...38.0)
        }
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.idleBeatWorkItem = nil
            self.fireIdleBeat()
        }
        idleBeatWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    func cancelIdleBeatWorkItem() {
        idleBeatWorkItem?.cancel()
        idleBeatWorkItem = nil
    }

    private func fireIdleBeat() {
        let now = CFAbsoluteTimeGetCurrent()
        guard state.effectiveVisible, !screenAsleep, let panel, panel.isVisible,
              state.mood == "idle", !isAutoSleeping, !isDraggingPanel, !isHovered, !isEdgeTucked,
              !state.zenMode, state.temperament != "quiet",
              !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        guard panel.occlusionState.contains(.visible) else {
            // Do not reschedule while occluded — occlusionObserver calls reconcileTimers() when uncovered.
            return
        }
        if now < burstUntil || physicsState.isActive(now: now)
            || trickState.isActive(now: now) || speechEngine.isActive(now: now)
            || choreographer.isReactionActive(now: now) || touch.isHighFive(now) {
            scheduleIdleBeatWorkItem()
            return
        }
        let sleepCutoff = ProcessInfo.processInfo.isLowPowerModeEnabled ? 90.0 : 240.0
        if Self.safeSecondsSinceLastInput() > sleepCutoff {
            isAutoSleeping = true
            renderCurrentFrame()
            reconcileTimers()
            return
        }
        if pendingGreeting {
            pendingGreeting = false
            choreographer.triggerReaction(.idleWave, now: now, duration: 2.05)
            if state.character == "tars" { tarsSaluteStartedAt = now }
        } else {
            choreographer.triggerCalmIdlePhrase(character: state.character, now: now)
            _ = lifeState.triggerGesture(character: state.character, now: now)
        }
        renderCurrentFrame()
        reconcileTimers()
    }

    func triggerChatQuip(customQuip: String? = nil, durationSec: Double = 4.8) {
        guard state.effectiveVisible, !screenAsleep, panel != nil else { return }
        let now = CFAbsoluteTimeGetCurrent()
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        cancelIdleBeatWorkItem()
        quipCounter += 1
        let rawText = (customQuip?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap { $0.isEmpty ? nil : $0 }
            ?? PetLifeQuips.next(character: state.character, isChinese: state.isChinese, counter: quipCounter)
        let text = state.isTraditionalChinese ? PetZhTw.convert(rawText) : rawText
        activeBubbleConversationId = nil
        if state.showSpeechBubble {
            activeQuip = text
            bubbleUntil = max(bubbleUntil, now + max(2.4, durationSec))
        }
        speechEngine.begin(text: text, character: state.character, bubbleDurationSec: max(2.4, durationSec), now: now)
        choreographer.triggerReaction(.poke, now: now, duration: 2.0)
        _ = lifeState.triggerGesture(character: state.character, now: now)
        emitPetAction(["action": "poke", "chimeOnly": true, "motif": "chat"])
        renderCurrentFrame()
        reconcileTimers()
    }
}
