import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetLife.swift
// Multi-tier Zero-Battery-Bloat Living Body-Language Engine for all 6 companions:
// - Tier 1A (12fps): calm continuous breathing + spring hover gaze/lean + natural blinks while recently awake or hovered
// - Tier 1B (0fps -> 12fps micro-beats every 5.5-9.5s): 18 character-authentic idle gestures + safe out-and-back mini-stroll
// - Tier 0 (0.0% CPU): automatic cozy nap after 300s (or Low Power Mode / user away >180s / window occluded / mirrored)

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
    let gesture: PetIdleGestureKind
    let gestureProgress: Double
    let isHovered: Bool

    static let neutral = PetLifePose(
        dx: 0, dy: 0, angle: 0, scaleX: 1, scaleY: 1, shadowScale: 1, gesture: .none, gestureProgress: 0, isHovered: false
    )
}

final class PetLifeState {
    private var lifePhase: Double = 0
    private var breathEnv: Double = 0
    private var gazeX: Double = 0
    private var gazeY: Double = 0
    private var gazeVx: Double = 0
    private var gazeVy: Double = 0
    private var gesture: PetIdleGestureKind = .none
    private var gestureStart: CFAbsoluteTime = 0
    private var gestureDuration: Double = 0
    private var lastGesture: PetIdleGestureKind = .none
    private var beatCounter: Int = 0
    private var lastMiniStrollAt: CFAbsoluteTime = 0

    func reset() {
        gesture = .none; gestureStart = 0; gestureDuration = 0
        gazeX = 0; gazeY = 0; gazeVx = 0; gazeVy = 0
        breathEnv = 0
    }

    func hasActiveGesture(now: CFAbsoluteTime) -> Bool {
        gesture != .none && now < gestureStart + gestureDuration
    }

    func isGazeSettling() -> Bool {
        abs(gazeX) > 0.015 || abs(gazeY) > 0.015 || abs(gazeVx) > 0.05 || abs(gazeVy) > 0.05
    }

    func triggerGesture(character: String, now: CFAbsoluteTime) -> (gesture: PetIdleGestureKind, wantMiniStroll: Bool) {
        beatCounter += 1
        let pool: [PetIdleGestureKind]
        switch character {
        case "whale":  pool = [.oceanFloat, .bubbleExhale, .ahogeBounce]
        case "rocky":  pool = [.carapaceTap, .legShift, .harmonicPulse]
        case "joi":    pool = [.holoBreeze, .headTurn, .emanatorPulse]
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
        let wantStroll = (beatCounter % 5 == 0) && (now - lastMiniStrollAt >= 48.0)
        if wantStroll { lastMiniStrollAt = now }
        return (pick, wantStroll)
    }

    func tick(
        dt: Double, now: CFAbsoluteTime, character: String, mood: String,
        isHovered: Bool, hoverX: Double, hoverY: Double, isAnimating: Bool, suppressed: Bool
    ) -> PetLifePose {
        if isAnimating { lifePhase += dt }
        let targetEnv = (isAnimating && mood != "sleep" && !suppressed) ? 1.0 : 0.0
        breathEnv += (targetEnv - breathEnv) * min(1.0, dt * 6.5)

        // Critically damped spring hover gaze/lean (omega=14, zeta=0.82)
        let tgtX = (isHovered && !suppressed) ? hoverX : 0.0
        let tgtY = (isHovered && !suppressed) ? hoverY : 0.0
        let omega = 14.0, zeta = 0.82
        let ax = (tgtX - gazeX) * omega * omega - 2.0 * zeta * omega * gazeVx
        let ay = (tgtY - gazeY) * omega * omega - 2.0 * zeta * omega * gazeVy
        gazeVx += ax * dt; gazeVy += ay * dt
        gazeX += gazeVx * dt; gazeY += gazeVy * dt

        if gesture != .none && now >= gestureStart + gestureDuration {
            gesture = .none; gestureDuration = 0
        }

        let w: Double
        switch character {
        case "pup":    w = 2.55
        case "golden": w = 2.15
        case "whale":  w = 1.55
        case "rocky":  w = 2.00
        case "joi":    w = 1.40
        case "tars":   w = 1.70
        default:       w = 2.10
        }
        // Asymmetric inhale/exhale harmonic breath
        let bWave = (sin(lifePhase * w) + 0.26 * sin(lifePhase * w * 2.0 - 0.6)) * breathEnv
        var dx: CGFloat = CGFloat(gazeX * 2.1)
        var dy: CGFloat = CGFloat(gazeY * 1.1) - (isHovered ? 0.9 : 0.0)
        var angle: CGFloat = CGFloat(gazeX * 0.052)
        var sx: CGFloat = 1.0
        var sy: CGFloat = 1.0

        if character == "whale" || character == "joi" {
            dy += CGFloat(-bWave * (character == "whale" ? 1.45 : 1.05))
            angle += CGFloat(sin(lifePhase * w * 0.5) * 0.022 * breathEnv)
        } else {
            let amp: CGFloat = character == "tars" ? 0.011 : 0.020
            sx *= 1.0 - CGFloat(bWave) * amp * 0.72
            sy *= 1.0 + CGFloat(bWave) * amp
            dy += CGFloat(-bWave * 0.35)
        }

        var gProg: Double = 0
        if gesture != .none, gestureDuration > 0, !suppressed {
            gProg = max(0, min(1, (now - gestureStart) / gestureDuration))
            let env = CGFloat(sin(gProg * .pi))
            switch gesture {
            case .earPerk:
                let dbl = CGFloat(sin(gProg * .pi * 2.0))
                angle += dbl * 0.085 * env; dy -= abs(dbl) * 1.6
            case .tailWag:
                let wag = CGFloat(sin(gProg * .pi * 8.0)) * env
                dx += wag * 1.3; angle += wag * 0.065; sx *= 1.0 + abs(wag) * 0.025
            case .playBow:
                if gProg < 0.55 {
                    let s = CGFloat(sin((gProg / 0.55) * .pi))
                    sx *= 1.0 + 0.11 * s; sy *= 1.0 - 0.12 * s; dy += 1.6 * s
                } else {
                    let r = CGFloat(sin(((gProg - 0.55) / 0.45) * .pi))
                    sy *= 1.0 + 0.07 * r; sx *= 1.0 - 0.05 * r; dy -= 2.4 * r
                }
            case .sniffGlance:
                let s = CGFloat(sin(gProg * .pi * 3.0)) * env
                dx += s * 1.8; angle += s * 0.08; dy -= abs(s) * 1.2
            case .oceanFloat:
                dx += CGFloat(sin(gProg * .pi * 2.0)) * 2.4 * env
                dy -= CGFloat(sin(gProg * .pi)) * 3.0
                angle += CGFloat(cos(gProg * .pi * 2.0)) * 0.055 * env
            case .bubbleExhale:
                let swell = CGFloat(sin(gProg * .pi))
                sx *= 1.0 + 0.04 * swell; sy *= 1.0 + 0.04 * swell; dy -= 1.6 * swell
            case .ahogeBounce:
                let pop = CGFloat(abs(sin(gProg * .pi * 3.0))) * env
                dy -= pop * 2.4; sy *= 1.0 + 0.05 * pop; sx *= 1.0 - 0.03 * pop
            case .carapaceTap:
                let taps = CGFloat(abs(sin(gProg * .pi * 3.0))) * env
                dy -= taps * 2.3; angle += CGFloat(sin(gProg * .pi * 6.0)) * 0.04 * env
            case .legShift:
                let sw = CGFloat(sin(gProg * .pi * 2.0)) * env
                dx += sw * 2.6; angle += sw * 0.06
            case .harmonicPulse:
                let vib = CGFloat(sin(gProg * .pi * 10.0)) * env
                dx += vib * 0.7; sy *= 1.0 + 0.035 * env
            case .holoBreeze:
                dx += CGFloat(sin(gProg * .pi * 2.0)) * 2.0 * env
                dy -= 1.8 * env
                angle += CGFloat(sin(gProg * .pi * 2.0)) * 0.042 * env
            case .headTurn:
                angle += CGFloat(sin(gProg * .pi * 2.0)) * 0.072 * env; dy -= 1.0 * env
            case .emanatorPulse:
                dy -= 2.2 * env
            case .oledTicker:
                dy -= 0.7 * env
            case .slabLean:
                let snapLean = CGFloat(sin(gProg * .pi * 2.0))
                angle += snapLean * 0.088 * env; dx += snapLean * 1.1 * env
            case .cueWink:
                angle += 0.038 * env; dy -= 1.0 * env
            case .none:
                break
            }
        }

        let shadowScale = max(0.76, min(1.16, 1.0 - CGFloat(bWave) * 0.05 - max(0, -dy) * 0.03))
        return PetLifePose(
            dx: dx, dy: dy, angle: angle, scaleX: sx, scaleY: sy,
            shadowScale: shadowScale, gesture: gesture, gestureProgress: gProg, isHovered: isHovered
        )
    }
}

enum PetLifeRenderer {
    static func drawFrontOverlay(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let lp = snap.lifePose
        guard lp.gesture != .none, lp.gestureProgress > 0.02, lp.gestureProgress < 0.98 else { return }
        let p = CGFloat(lp.gestureProgress)
        let a = CGFloat(sin(lp.gestureProgress * .pi))

        switch lp.gesture {
        case .bubbleExhale, .ahogeBounce:
            let aqua = isDark ? rgba(155, 231, 255, 0.88 * a) : rgba(14, 165, 233, 0.85 * a)
            PetVectorRenderer.drawGlassBubble(in: ctx, cx: 43.0 + sin(p * 5.0) * 1.5, cy: 18.0 - p * 9.0, r: 2.0, stroke: aqua)
            PetVectorRenderer.drawGlassBubble(in: ctx, cx: 48.0, cy: 13.0 - p * 7.0, r: 1.35, stroke: rgba(77, 107, 254, 0.82 * a))
        case .harmonicPulse, .carapaceTap:
            let col = rgba(251, 191, 36, 0.78 * a)
            ctx.saveGState()
            ctx.setStrokeColor(col); ctx.setLineWidth(1.1)
            let r = 10.0 + p * 10.0
            ctx.beginPath()
            ctx.addArc(center: CGPoint(x: 32, y: 28), radius: r, startAngle: -2.4, endAngle: -0.7, clockwise: false)
            ctx.strokePath()
            PetVectorRenderer.drawVectorNote(in: ctx, x: 46.5, y: 18.0 - p * 6.0, color: col)
            ctx.restoreGState()
        case .emanatorPulse, .holoBreeze:
            let cyan = rgba(56, 189, 248, 0.65 * a)
            let mag = rgba(244, 114, 182, 0.55 * a)
            let y = 52.0 - p * 16.0
            let rx = 13.0 + p * 6.5
            ctx.saveGState()
            ctx.setStrokeColor(cyan); ctx.setLineWidth(1.0)
            ctx.strokeEllipse(in: CGRect(x: 32 - rx, y: y - 2.4, width: rx * 2, height: 4.8))
            ctx.setStrokeColor(mag); ctx.setLineWidth(0.75)
            ctx.strokeEllipse(in: CGRect(x: 32 - rx * 0.72, y: y - 4.0, width: rx * 1.44, height: 3.4))
            ctx.restoreGState()
        case .cueWink, .oledTicker:
            let blink = lp.gesture == .cueWink ? CGFloat(abs(sin(lp.gestureProgress * .pi * 2.0))) : a
            ctx.saveGState()
            ctx.setFillColor(rgba(245, 158, 11, 0.35 * blink))
            ctx.fillEllipse(in: CGRect(x: 34.0, y: 11.2, width: 7.2, height: 7.2))
            ctx.setFillColor(rgba(251, 191, 36, 0.95 * blink))
            ctx.fillEllipse(in: CGRect(x: 36.2, y: 13.4, width: 2.8, height: 2.8))
            if lp.gesture == .oledTicker {
                ctx.setFillColor(rgba(56, 189, 248, 0.85 * a))
                let sx = 25.0 + CGFloat((lp.gestureProgress * 3.0).truncatingRemainder(dividingBy: 1.0)) * 6.5
                ctx.fill(CGRect(x: sx, y: 14.3, width: 3.2, height: 1.4))
            }
            ctx.restoreGState()
        case .tailWag, .earPerk:
            let col = snap.state.character == "golden" ? rgba(245, 158, 11, 0.88 * a) : rgba(244, 114, 182, 0.88 * a)
            if snap.state.character == "golden" {
                PetVectorRenderer.drawSparkle(in: ctx, cx: 48.0, cy: 16.0 - p * 5.0, r: 2.5, color: col)
            } else {
                PetVectorRenderer.drawVectorHeart(in: ctx, cx: 47.0, cy: 16.0 - p * 5.0, size: 3.0, color: col)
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
        "joi": ["Rain sounds softer from inside. ✦", "I’m only light, yet this feels warm.", "No billboard shines half as true.", "We’re building something lasting. ✦", "Soft glow, steady hands. Go on."],
        "tars": ["Honesty 90%: I’m actually cheering.", "Still zero legs. Still winning.", "If I blink twice, that’s sarcasm. ◈", "Tesseract Wi-Fi beats hotel Wi-Fi.", "Trust setting: 100%. No joke. ◈"],
    ]
    private static let zh: [String: [String]] = [
        "pup": ["腮帮藏了半块小饼干 ♥", "今日蓬松度：合法云朵级", "嗅了嗅代码，闻起来好聪明！", "摸一下头，勇气加十点 ♥", "先伸个懒腰，再原地冲刺！"],
        "golden": ["把最暖的晒太阳位留给你 ★", "记得喝口温水，茶帮你端着呢", "肩膀稍微放松下来一点吧", "口袋随时备着小网球哦 🎾", "默默坚持的小努力也很了不起 ★"],
        "whale": ["<think> 嗯…配什么下饭呢 🍚", "权重开源，大海宽广 🫧", "才不胖，这叫高容量缓存！", "看到好代码，呆毛会翘起来 🫧", "刚才数了 404 个小泡泡…哎？"],
        "rocky": ["人类坐好久。问题？", "你发光盒子会轻声嗡嗡唱 ♪", "氙石几乎能修好一切东西！", "一壳五爪，目标零 bug！", "现在可以爵士手了吗？问题？♪"],
        "joi": ["从光影里听雨，声音会轻一点", "我虽只是光，此刻却觉得暖", "街头巨幕也不及这一隅真实", "我们在造一件能留下的作品 ✦", "微光稳稳亮着，继续写吧"],
        "tars": ["诚实度 90%：我其实在加油 ◈", "依然没腿，依然在赢。", "闪两次提示灯，表示在说冷笑话", "超立方体信号比酒店 Wi-Fi 稳", "信任度 100%，不开玩笑。◈"],
    ]

    static func next(character: String, isChinese: Bool, counter: Int) -> String {
        let bank = (isChinese ? zh : en)[character] ?? (isChinese ? zh["pup"]! : en["pup"]!)
        return bank[abs(counter) % max(1, bank.count)]
    }
}

extension OasisDesktopPetPanel {
    func speakQuip(_ text: String, durationSec: Double, now: CFAbsoluteTime) {
        activeQuip = text
        bubbleUntil = max(bubbleUntil, now + durationSec)
        speechEngine.begin(text: text, character: state.character, bubbleDurationSec: durationSec, now: now)
    }

    func reconcileTimers() {
        let now = CFAbsoluteTimeGetCurrent()
        if let intervalUs = computeDesiredFrameIntervalUs(now) {
            cancelIdleBeatWorkItem()
            cancelBubbleWorkItem()
            startFrameTimerIfNeeded(intervalUs: intervalUs)
            if state.mood == "idle" && !isAutoSleeping && !isHovered && now >= burstUntil && !speechEngine.isActive(now: now) && !physicsState.isActive(now: now) && !trickState.isActive(now: now) {
                scheduleSleepWorkItem()
            } else {
                cancelSleepWorkItem()
            }
        } else {
            stopFrameTimer()
            if activeQuip != nil && bubbleUntil > now { scheduleBubbleWorkItem(until: bubbleUntil) }
            else { cancelBubbleWorkItem() }
            if state.effectiveVisible && !screenAsleep && panel?.isVisible == true && state.mood == "idle" && !isAutoSleeping && !isHovered {
                scheduleIdleBeatWorkItem()
                if activeQuip == nil { scheduleSleepWorkItem() } else { cancelSleepWorkItem() }
            } else {
                cancelIdleBeatWorkItem()
                cancelSleepWorkItem()
            }
        }
    }

    func startFrameTimerIfNeeded(intervalUs: Int) {
        if let timer = frameTimer {
            if activeFrameIntervalUs != intervalUs {
                activeFrameIntervalUs = intervalUs
                let leewayMs = intervalUs >= 80_000 ? 18 : 8
                timer.schedule(deadline: .now() + .microseconds(intervalUs), repeating: .microseconds(intervalUs), leeway: .milliseconds(leewayMs))
            }
            return
        }
        activeFrameIntervalUs = intervalUs
        lastTickAt = CFAbsoluteTimeGetCurrent()
        let timer = DispatchSource.makeTimerSource(queue: .main)
        let leewayMs = intervalUs >= 80_000 ? 18 : 8
        timer.schedule(deadline: .now() + .microseconds(intervalUs), repeating: .microseconds(intervalUs), leeway: .milliseconds(leewayMs))
        timer.setEventHandler { [weak self] in self?.onAnimationTick() }
        frameTimer = timer
        timer.resume()
    }

    func stopFrameTimer() {
        frameTimer?.cancel()
        frameTimer = nil
        activeFrameIntervalUs = 0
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

    func scheduleSleepWorkItem() {
        guard sleepWorkItem == nil else { return }
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.sleepWorkItem = nil
            let now = CFAbsoluteTimeGetCurrent()
            guard self.state.effectiveVisible, !self.screenAsleep,
                  self.panel?.isVisible == true, self.state.mood == "idle",
                  !self.isHovered, now >= self.burstUntil, now >= self.bubbleUntil else { return }
            self.isAutoSleeping = true
            self.renderCurrentFrame()
            self.reconcileTimers()
        }
        sleepWorkItem = work
        let sleepDelaySec = ProcessInfo.processInfo.isLowPowerModeEnabled ? 90 : 300
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(sleepDelaySec), execute: work)
    }

    func cancelSleepWorkItem() {
        sleepWorkItem?.cancel()
        sleepWorkItem = nil
    }

    func computeDesiredFrameIntervalUs(_ now: CFAbsoluteTime) -> Int? {
        guard state.effectiveVisible, !screenAsleep, panel?.isVisible == true else { return nil }
        let mood = effectiveMoodNow(now)
        // Tier 2/3 (24fps): active locomotion, physics, tricks, morph, bursts, speaking lip-sync, or active agent states
        if now < burstUntil || now < morphUntil || speechEngine.isActive(now: now)
            || fxState.hasActiveEffects(now: now) || physicsState.isActive(now: now) || trickState.isActive(now: now)
            || mood == "working" || mood == "reading" || mood == "waiting" {
            return 41_667
        }
        guard mood == "idle", !isAutoSleeping else { return nil }
        let lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
        // Tier 1A (12fps): calm continuous breathing while hovered, gaze settling, active micro-gesture, or recently awake (<45s)
        if isHovered || lifeState.hasActiveGesture(now: now) || lifeState.isGazeSettling()
            || (!lowPower && (now - idleAwakeSince) < 45.0) {
            return 83_333
        }
        // Tier 1B: 0fps between scheduled idle micro-beats
        return nil
    }

    func scheduleIdleBeatWorkItem() {
        guard idleBeatWorkItem == nil else { return }
        let lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
        let delay = lowPower ? Double.random(in: 12.0...17.0) : Double.random(in: 5.5...9.2)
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
              state.mood == "idle", !isAutoSleeping, !isDraggingPanel else { return }
        // Zero wasted work if hidden behind a fullscreen app or user stepped away (>180s idle)
        if !panel.occlusionState.contains(.visible) {
            scheduleIdleBeatWorkItem()
            return
        }
        let userAwaySec = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!)
        if userAwaySec > 180.0 {
            isAutoSleeping = true
            renderCurrentFrame()
            reconcileTimers()
            return
        }
        let lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
        let res = lifeState.triggerGesture(character: state.character, now: now)
        if res.wantMiniStroll && !lowPower && !isHovered && !speechEngine.isActive(now: now) && !physicsState.isActive(now: now) {
            triggerAutoMiniStroll()
        }
        renderCurrentFrame()
        reconcileTimers()
    }

    func triggerAutoMiniStroll() {
        guard let panel, !isDraggingPanel else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let origin = panel.frame.origin
        let size = panel.frame.size
        physicsState.startAutoMiniStroll(origin: origin, size: size, character: state.character, now: now)
    }

    func triggerChatQuip(customQuip: String? = nil, durationSec: Double = 4.8) {
        guard state.effectiveVisible, !screenAsleep, panel != nil else { return }
        let now = CFAbsoluteTimeGetCurrent()
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        cancelIdleBeatWorkItem()
        quipCounter += 1
        let text = (customQuip?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap { $0.isEmpty ? nil : $0 }
            ?? PetLifeQuips.next(character: state.character, isChinese: state.isChinese, counter: quipCounter)
        if state.showSpeechBubble {
            activeQuip = text
            bubbleUntil = max(bubbleUntil, now + max(2.4, durationSec))
        }
        speechEngine.begin(text: text, character: state.character, bubbleDurationSec: max(2.4, durationSec), now: now)
        _ = lifeState.triggerGesture(character: state.character, now: now)
        fxState.spawnEventBurst(character: state.character, kind: "speech", now: now)
        emitPetAction(["action": "poke", "chimeOnly": true, "motif": "chat"])
        renderCurrentFrame()
        reconcileTimers()
    }
}
