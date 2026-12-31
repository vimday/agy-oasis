import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetInteractions.swift
// Tactile physics quip table and OasisDesktopPetPanel interaction / quick-play / drag orchestration
// split out of OasisDesktopPetPhysics.swift for long-term maintainability.

enum PetPhysicsQuips {
    private static func pick(_ pool: [String], counter: Int) -> String {
        guard !pool.isEmpty else { return "" }
        return pool[abs(counter) % pool.count]
    }

    static func pickup(_ char: String, zh: Bool, counter: Int = 0) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "drag", isChinese: zh, counter: counter) { return q }
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "起飞啦！抱紧我～" : "Wheee! Hold tight!" }
        switch char {
        case "whale":  return pick(zh ? ["啊呀被捞起来啦！🫧", "浮空巡航中～放我回桌面海域！🫧", "双脚离地啦，小肥鱼抱紧！🫧"]
                                      : ["Scooped out of the sea! 🫧", "Floating mid-air~ set me down gentle! 🫧", "Holding tight to the plushie! 🫧"], counter: counter)
        case "tars":   return pick(zh ? ["抓举高度正常，库珀。◈", "钛金本体悬空，平衡陀螺仪在线。◈", "搬运坐标已锁定，请平稳投放。◈"]
                                      : ["Lift altitude nominal, Cooper. ◈", "Airborne monolith—gyros steady. ◈", "Relocation vector accepted. ◈"], counter: counter)
        case "joi":    return pick(zh ? ["抓稳我，带我去哪儿？✦", "轻轻挪个位置，这边视野不错 ✦", "稳稳牵着我，去屏幕另一边吧 ✦"]
                                      : ["Where are we heading? ✦", "A gentler view from over here ✦", "Lead the way—I'm right with you ✦"], counter: counter)
        case "rocky":  return pick(zh ? ["失重状态！太棒了！♪", "五爪悬空！像飞船出舱一样！♪", "移动工位！绝妙！♬"]
                                      : ["Zero-G! Amaze! ♪", "Five claws airborne! Like EVA! ♪", "Relocating workstation! Amaze! ♬"], counter: counter)
        case "golden": return pick(zh ? ["飞高高啦！抱紧我～★", "小金毛悬空摆尾中～★", "嘿嘿，换个晒太阳的角落！★"]
                                      : ["Airborne buddy! ★", "Golden tail wagging in mid-air~ ★", "Moving to a sunnier corner! ★"], counter: counter)
        default:       return pick(zh ? ["起飞啦！抱紧小白～♥", "悬空晃脚脚！带我去哪儿玩？♥", "咻——小白空降新据点！♥"]
                                      : ["Wheee! Hold tight! ♥", "Dangling paws! Where are we flying? ♥", "Whoosh—landing zone inbound! ♥"], counter: counter)
        }
    }

    static func dizzy(_ char: String, zh: Bool, counter: Int = 0) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "dizzy", isChinese: zh, counter: counter) { return q }
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "好晕～天旋地转啦…" : "So dizzy… world spinning!" }
        switch char {
        case "whale":  return pick(zh ? ["漩涡里转晕啦～吐泡泡…", "呜哇！像被海浪卷起来啦…🫧"]
                                      : ["Whirlpool dizzy… bubbles!", "Whoa—caught in a tiny riptide… 🫧"], counter: counter)
        case "tars":   return pick(zh ? ["离心机超速！幽默度 10%…", "角加速度超限，请求减速。◈"]
                                      : ["Centrifuge overload! Dizzy…", "Angular G-limit exceeded, Cooper. ◈"], counter: counter)
        case "joi":    return pick(zh ? ["慢一点，头有点晕了… ✦", "停一停，灯影都在晃动了… ✦"]
                                      : ["Easy—the room is spinning… ✦", "Slow down, the lights are swaying… ✦"], counter: counter)
        case "rocky":  return pick(zh ? ["旋转！一点也不绝妙！", "太晃了！气孔都在转圈！♪"]
                                      : ["Spin! Not amaze!", "Too much shake—gyro spinning! ♪"], counter: counter)
        case "golden": return pick(zh ? ["哎呀晃晕啦～转圈圈…", "呜呜耳朵甩成螺旋桨啦…★"]
                                      : ["Whoa, dizzy tail spin!", "Ears spinning like propellers… ★"], counter: counter)
        default:       return pick(zh ? ["好晕～天旋地转啦…", "小白看到三颗小星星啦…♥"]
                                      : ["So dizzy… world spinning!", "Seeing tiny cartoon stars… ♥"], counter: counter)
        }
    }

    static func rub(_ char: String, zh: Bool, counter: Int = 0) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "click", isChinese: zh, counter: counter) { return q }
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "摸摸好舒服～♥" : "Soft pats feel great~ ♥" }
        switch char {
        case "whale":  return pick(zh ? ["摸摸鲸鱼鳍～开心冒泡！🫧", "呼呼～摸头让蓝鲸娘超安心！🫧", "柔柔的摸摸，呆毛都放松了～🫧"]
                                      : ["Patting the fin~ bubbly purr! 🫧", "Soft head pats—feeling cozy! 🫧", "Ahoge relaxing under your hand~ 🫧"], counter: counter)
        case "tars":   return pick(zh ? ["钛金外壳抛光完成。◈", "拉丝表面光洁度 +5%。◈", "外板温度舒适，谢谢库珀。◈"]
                                      : ["Titanium chassis polish nominal. ◈", "Brushed finish luster +5%. ◈", "Hull friction pleasing, Cooper. ◈"], counter: counter)
        case "joi":    return pick(zh ? ["手心好暖…再多留一会儿 ✦", "轻拂发梢的感觉很安心 ✦", "这一刻很温柔，谢谢你 ✦"]
                                      : ["Your hand is warm… stay a moment ✦", "Gentle touch—quiet and steady ✦", "A calm pause feels lovely ✦"], counter: counter)
        case "rocky":  return pick(zh ? ["声波共振好舒服！♪", "暖金气孔咕噜咕噜响！♬", "绝妙的摸头频率！♪"]
                                      : ["Resonance feels amaze! ♪", "Warm golden vents humming! ♬", "Amaze patting frequency! ♪"], counter: counter)
        case "golden": return pick(zh ? ["耳朵要融化啦～★", "眯眼享受大金毛专属揉揉～★", "呼噜呼噜～尾巴摇个不停！★"]
                                      : ["Melting from ear rubs~ ★", "Eyes closed—pure golden bliss~ ★", "Tail wagging at gentle cruise! ★"], counter: counter)
        default:       return pick(zh ? ["呼噜呼噜～再摸摸！♥", "小白眯眼笑成弯月亮啦～♥", "软绵绵靠着你的光标打盹～♥"]
                                      : ["Purr purr~ more pets! ♥", "Happy crescent-eye smile~ ♥", "Melting softly into head rubs~ ♥"], counter: counter)
        }
    }

    static func treat(_ char: String, zh: Bool, counter: Int = 0) -> String {
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return PetAtlasCache.customQuip(character: char, category: "happy", isChinese: zh, counter: counter) ?? (zh ? "收到能量补给！✦" : "Energy boost received! ✦") }
        switch char {
        case "whale":  return zh ? "啊呜！香喷喷白米饭！🍚" : "Yum! Steaming white rice! 🍚"
        case "tars":   return zh ? "幽默度 → 100%！*闪灯* ◈" : "Humor → 100%! *cue light* ◈"
        case "joi":    return zh ? "谢谢你的小礼物 ✦" : "Thank you—how thoughtful ✦"
        case "rocky":  return zh ? "绝妙的能量块！♪" : "Amaze energy snack! ♪"
        case "golden": return zh ? "稳稳接住小零食！★" : "Nice catch! Yum! ★"
        default:       return zh ? "啊呜！接住骨头啦！♥" : "Nom! Caught the treat! ♥"
        }
    }

    static func spin(_ char: String, zh: Bool) -> String {
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "360° 轻盈旋身！✦" : "360° playful twirl! ✦" }
        switch char {
        case "whale":  return zh ? "360° 蓝鲸跃浪旋舞！🫧" : "360° tidal whale breach! 🫧"
        case "tars":   return zh ? "永恒号风车全速旋转！◈" : "Endurance pinwheel engaged! ◈"
        case "joi":    return zh ? "轻轻转个身给你看 ✦" : "A gentle twirl for you ✦"
        case "rocky":  return zh ? "厄里迪亚旋转舞！♬" : "Eridian spin dance! ♬"
        case "golden": return zh ? "看我原地转圈圈！★" : "Watch me spin! ★"
        default:       return zh ? "转圈圈开心起飞！♥" : "Happy spinny zoomies! ♥"
        }
    }

    static func stroll(_ char: String, zh: Bool) -> String {
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "桌面散步巡逻出发！✦" : "Taking a little desk stroll! ✦" }
        switch char {
        case "whale":  return zh ? "碧海巡游出发啦～ 🫧" : "Buoyant desktop swim~ 🫧"
        case "tars":   return zh ? "风车巡逻模式开启。◈" : "Pinwheel patrol engaged. ◈"
        case "joi":    return zh ? "我走近一点。" : "I'll come a little closer."
        case "rocky":  return zh ? "五爪巡检边界！笃笃！" : "Five-claw perimeter patrol! ♪"
        case "golden": return zh ? "悠闲散个步巡逻一下～🐾" : "Happy golden patrol~ 🐾"
        default:       return zh ? "桌面巡逻小碎步出发！🐾" : "Trotting around the desk! 🐾"
        }
    }

    static func chase(_ char: String, zh: Bool) -> String {
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "追逐模式！来抓你的光标！✦" : "Chase mode! Catch that cursor! ✦" }
        switch char {
        case "whale":  return zh ? "大肥鱼甩尾追光标来啦！🫧" : "Whale chase! Try to dodge! 🫧"
        case "tars":   return zh ? "锁定光标拦截向量！◈" : "Cursor intercept vector locked! ◈"
        case "joi":    return zh ? "追寻你的指尖微光… ✦" : "Following your cursor glow… ✦"
        case "rocky":  return zh ? "锁定光标轨道！太棒了！" : "Tracking cursor orbit! Amaze!"
        case "golden": return zh ? "追逐小游戏开启！跑起来！" : "Playful cursor chase! Go! ★"
        default:       return zh ? "追逐模式！看小白抓你！🐾" : "Chase mode! Catch that cursor! 🐾"
        }
    }

    static func chaseCatch(_ char: String, zh: Bool) -> String {
        if PetAtlasCache.isCustomCharacter(char) || DesktopPetState.isAiPersona(char) { return zh ? "抓到鼠标啦！好耶！✦" : "Gotcha! Tag, you're it! ✦" }
        switch char {
        case "whale":  return zh ? "抓到啦！奖励一碗白米饭 🍚" : "Caught it! Rice bowl please! 🍚"
        case "tars":   return zh ? "光标对接完成！完美！◈" : "Cursor docking complete! ◈"
        case "joi":    return zh ? "稳稳落在你指尖旁 ✦" : "Right beside your hand. ✦"
        case "rocky":  return zh ? "截获成功！碰个拳！♪" : "Intercepted! Fist my bump! ♪"
        case "golden": return zh ? "稳稳追上你的光标啦！★" : "Tag! Caught your cursor! ★"
        default:       return zh ? "抓到鼠标啦！好耶！♥" : "Gotcha! Tag, you're it! ♥"
        }
    }
}

// MARK: - OasisDesktopPetPanel Physics & Quick-Play Extension

extension OasisDesktopPetPanel {
    func cancelMorphShowItems() {
        morphShowEpoch &+= 1
        for item in morphShowItems { item.cancel() }
        morphShowItems.removeAll()
        morphOverrideStyle = nil
    }

    func showInteractiveQuip(_ text: String, duration: Double, mood: String? = nil) {
        let now = CFAbsoluteTimeGetCurrent()
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        if state.showSpeechBubble {
            speakQuip(text, durationSec: duration, now: now)
        }
        if let mood {
            burstMoodOverride = mood
            burstUntil = max(burstUntil, now + duration)
        }
    }

    func beginPhysicsDrag(pointer: CGPoint) {
        let now = CFAbsoluteTimeGetCurrent()
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        let shouldQuip = physicsState.beginDrag(
            pointer: pointer, origin: panel?.frame.origin ?? pointer, character: state.character,
            pose: walkStartPose, wakeEnd: presentation.wakeEnd, reduceMotion: reduced || isJoiPortrait, now: now)
        if physicsState.isLifted && state.character != "rocky" && state.character != "tars" {
            skeletonRig.impulseBone(.tail, dY: 0.014)
            skeletonRig.impulseBone(.earL, dAngle: 0.14)
            skeletonRig.impulseBone(.earR, dAngle: -0.14)
        } else if physicsState.isLifted && state.character == "tars" {
            tarsSlabRig.impulseSlab(0, dRoll: -0.09, dY: 0.008)
            tarsSlabRig.impulseSlab(3, dRoll: 0.09, dY: 0.008)
        }
        if shouldQuip {
            quipCounter += 1
            showInteractiveQuip(PetPhysicsQuips.pickup(state.character, zh: state.isChinese, counter: quipCounter), duration: 2.0)
        }
        renderCurrentFrame()
        reconcileTimers()
    }

    func triggerLandingChoreography(impact: Float, dirX: Float, now: CFAbsoluteTime) {
        let clamped = max(0.25, min(1.0, impact.isFinite ? impact : 0.5))
        let dir = max(-1.0, min(1.0, dirX.isFinite ? dirX : 0))
        choreographer.triggerLanding(intensity: clamped, dirX: dir, now: now)
        let isRigid = (state.character == "rocky" || state.character == "tars")
        if !isRigid {
            skeletonRig.impulseBone(.earL, dAngle: (0.16 - dir * 0.12) * clamped)
            skeletonRig.impulseBone(.earR, dAngle: (-0.16 - dir * 0.12) * clamped)
            skeletonRig.impulseBone(.tail, dAngle: -dir * 0.24 * clamped, dY: 0.012 * clamped)
        } else if state.character == "tars" {
            tarsSlabRig.impulseSlab(0, dPitch: -0.10 * clamped, dY: 0.010 * clamped)
            tarsSlabRig.impulseSlab(1, dY: 0.006 * clamped)
            tarsSlabRig.impulseSlab(2, dY: 0.006 * clamped)
            tarsSlabRig.impulseSlab(3, dPitch: -0.10 * clamped, dY: 0.010 * clamped)
        }
        fxState.spawnLandingPuff(character: state.character, intensity: Double(clamped), now: now)
        PetHaptics.perform(.alignment)
    }

    func handleDragMoved(pointer: CGPoint) {
        let now = CFAbsoluteTimeGetCurrent()
        let res = physicsState.updateDrag(pointer: pointer, origin: panel?.frame.origin ?? pointer, now: now)
        if res.emitTrail {
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 36.0, count: 1, prism: false, now: now)
        }
        if res.triggeredDizzy && !isJoiPortrait && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            quipCounter += 1
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 16.0, count: 5, prism: true, now: now)
            showInteractiveQuip(PetPhysicsQuips.dizzy(state.character, zh: state.isChinese, counter: quipCounter), duration: 2.4)
        }
        reconcileTimers()
    }

    func handleHoverRub(nx: Double, ny: Double) {
        guard !physicsState.isDragging, !physicsState.isFlinging else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let res = physicsState.recordHover(nx: nx, ny: ny, now: now, nyRange: PetAnatomicalZones.rubNyRange(for: state.character))
        if res.emitParticle {
            if isJoiPortrait {
                let ox = max(12.0, min(52.0, 32.0 + nx * 16.0))
                let oy = max(10.0, min(50.0, 26.0 - ny * 12.0))
                fxState.spawnImpactBurst(character: "joi", originX: ox, originY: oy, count: 1, prism: true, now: now)
            } else {
                fxState.spawnRubParticle(character: state.character, now: now)
            }
            reconcileTimers()
        }
        if res.affectionBurst {
            quipCounter += 1
            PetHaptics.perform(.generic)
            if localClip.hasMovingPortrait {
                localClip.pulsePortraitTap(u: 0.45, v: 0.36, fingertip: false)
                fxState.spawnImpactBurst(character: "joi", originX: 28.0, originY: 20.0, count: 5, prism: true, now: now)
                let rubLine = hologramCaption(zone: "hair", firstPlay: false, counter: quipCounter)
                showInteractiveQuip(rubLine, duration: 2.6, mood: nil)
                if !isPlayingJoiClip { emitPetAction(["action": "poke", "combo": false, "streak": 2, "chimeOnly": true, "zone": "head"]) }
                renderCurrentFrame()
                reconcileTimers()
                return
            }
            headPatSquintUntil = max(headPatSquintUntil, now + 2.3)
            choreographer.triggerReaction(.headPat, now: now, duration: 2.35)
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 18.0, count: 4, prism: state.character == "joi", now: now)
            // Keep hero pose so warm smiling eye squint (`texBlink`), folded ears & lip-sync stay seamlessly active!
            showInteractiveQuip(PetPhysicsQuips.rub(state.character, zh: state.isChinese, counter: quipCounter), duration: 2.4, mood: nil)
            emitPetAction(["action": "poke", "combo": false, "streak": 2, "chimeOnly": true, "zone": "head"])
            reconcileTimers()
        }
    }

    func applyPhysicsStep(_ step: PetPhysicsStepResult, now: CFAbsoluteTime) {
        if let moved = step.movedOrigin { setPanelOriginForPhysics(moved) }
        if step.impactSide != 0 {
            let ox: Double = step.impactSide == -1 ? 10.0 : (step.impactSide == 1 ? 54.0 : 32.0)
            let oy: Double = step.impactSide == 2 ? 54.0 : (step.impactSide == 3 ? 10.0 : 32.0)
            fxState.spawnImpactBurst(character: state.character, originX: ox, originY: oy, count: 3, prism: step.impactSide == 2, now: now)
        }
        if step.landingImpact > 0.05 {
            triggerLandingChoreography(impact: step.landingImpact, dirX: step.landingDirX, now: now)
        }
        if step.dizzyRecovered {
            quipCounter += 1
            PetHaptics.perform(.alignment)
            choreographer.triggerReaction(.dizzyRecover, now: now, duration: 0.95)
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 18.0, count: 4, prism: state.character == "joi", now: now)
            showInteractiveQuip(PetMicroQuips.dizzyRecover(character: state.character, zh: state.isChinese, counter: quipCounter), duration: 2.2)
            emitPetAction(["action": "poke", "combo": false, "streak": 2, "chimeOnly": true, "motif": "recover"])
        }
        if step.caughtTreat {
            quipCounter += 1
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 20.0, count: 5, prism: true, now: now)
            if !trickState.isActive(now: now) {
                showInteractiveQuip(PetPhysicsQuips.treat(state.character, zh: state.isChinese, counter: quipCounter), duration: 2.4, mood: "happy")
            }
            emitPetAction(["action": "poke", "combo": true, "streak": 3, "chimeOnly": true])
        }
        if step.caughtCursor {
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 22.0, count: 7, prism: true, now: now)
            showInteractiveQuip(PetPhysicsQuips.chaseCatch(state.character, zh: state.isChinese), duration: 2.6, mood: "happy")
            emitPetAction(["action": "poke", "combo": true, "streak": 6, "chimeOnly": true, "motif": "trick"])
        }
        if step.chaseEnded {
            setPanelIgnoresMouseEvents(false)
        }
        if let settled = step.settledOrigin {
            setPanelOriginForPhysics(settled)
            persistDragOrigin(settled)
        }
    }

    private func scheduleNonMutatingMorph(picks: [String], stepMs: Int = 480) {
        let epoch = morphShowEpoch
        for (idx, st) in picks.enumerated() {
            let w = DispatchWorkItem { [weak self] in
                guard let self, self.morphShowEpoch == epoch, self.state.effectiveVisible else { return }
                self.morphOverrideStyle = st
                self.fxState.spawnImpactBurst(character: self.state.character, originX: 32.0, originY: 30.0, count: 3, prism: true, now: CFAbsoluteTimeGetCurrent())
                self.renderCurrentFrame()
                self.reconcileTimers()
            }
            morphShowItems.append(w)
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(idx * stepMs), execute: w)
        }
        let restore = DispatchWorkItem { [weak self] in
            guard let self, self.morphShowEpoch == epoch, self.state.effectiveVisible else { return }
            self.morphOverrideStyle = nil
            self.renderCurrentFrame()
            self.reconcileTimers()
        }
        morphShowItems.append(restore)
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(picks.count * stepMs + 220), execute: restore)
    }

    /// Borrow a full-body pose for Quick Play. Only an explicit outfit selection
    /// should change the user's preference, even when Hologram is pinned.
    private func exitHologramToStandingLook(_ style: String, until: Double) {
        guard state.character == "joi", isJoiPortrait || localClip.hasMovingPortrait || presentation.standingLook != nil else { return }
        presentation.standingLook = (style, until)
        presentation.autoPortrait.dismiss(mood: state.mood)
        _ = localClip.dismissAnimated()
        resetRenderedMorphState()
    }

    func handleQuickPlay(_ requested: String, customQuip: String? = nil, durationSec: Double? = nil) {
        guard state.effectiveVisible else { return }
        let front = PetGaitClock.facesViewer(state.character)
        presentation.greeting = nil
        let actionId = requested == "chase" && front ? "stroll" : requested
        if actionId == "stroll" || actionId == "chase" {
            guard !isDraggingPanel, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
                  actionId == "stroll" ? canOfferWalkMenu : canWalkCurrentLook else { return }
        }
        let now = CFAbsoluteTimeGetCurrent()
        if wakeOnContact(now), presentation.waking(now) {
            presentation.deferredPlay = (requested, customQuip, durationSec)
            return
        }
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        cancelMorphShowItems()
        if actionId != "chase" && physicsState.isChasing {
            physicsState.cancelChase()
            setPanelIgnoresMouseEvents(false)
        }
        let dur = durationSec ?? 2.6
        switch actionId {
        case "toss_treat":
            if localClip.hasMovingPortrait {
                localClip.pulsePortraitTap(u: 0.78, v: 0.60, fingertip: true)
                fxState.spawnImpactBurst(character: "joi", originX: 50.0, originY: 38.0, count: 5, prism: true, now: now)
                showInteractiveQuip(customQuip ?? hologramCaption(zone: "fingertip", firstPlay: false, counter: quipCounter), duration: dur, mood: nil)
                renderCurrentFrame(); reconcileTimers(); return
            }
            physicsState.triggerTossTreat(now: now)
            if let q = customQuip, !q.isEmpty { showInteractiveQuip(q, duration: dur, mood: "happy") }
            renderCurrentFrame()
            reconcileTimers()
        case "spin_flourish":
            if localClip.hasMovingPortrait {
                localClip.triggerPortraitFlourish()
                fxState.spawnImpactBurst(character: "joi", originX: 36.0, originY: 28.0, count: 6, prism: true, now: now)
                showInteractiveQuip(customQuip ?? hologramCaption(zone: "flourish", firstPlay: false, counter: quipCounter), duration: durationSec ?? 2.4, mood: nil)
                if !isPlayingJoiClip { emitPetAction(["action": "poke", "combo": false, "streak": 2, "chimeOnly": true]) }
                renderCurrentFrame(); reconcileTimers(); return
            }
            if state.character == "tars" {
                tarsWindmillStartedAt = now
                tarsSaluteStartedAt = 0
            } else {
                physicsState.triggerSpin(now: now)
            }
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 28.0, count: 5, prism: true, now: now)
            showInteractiveQuip(customQuip ?? PetPhysicsQuips.spin(state.character, zh: state.isChinese), duration: durationSec ?? 2.2, mood: "happy")
            emitPetAction(["action": "poke", "combo": false, "streak": 2, "chimeOnly": true])
            renderCurrentFrame()
            reconcileTimers()
        case "tars_pinwheel":
            guard state.character == "tars" else { break }
            tarsWindmillStartedAt = now
            tarsSaluteStartedAt = 0
            fxState.spawnImpactBurst(character: "tars", originX: 32.0, originY: 28.0, count: 6, prism: true, now: now)
            showInteractiveQuip(customQuip ?? (state.isChinese ? "星形风车全速模式！米勒星救援就位 ✦" : "Pinwheel asterisk mode — Miller's Planet sprint! ✦"), duration: durationSec ?? 2.6, mood: "happy")
            emitPetAction(["action": "poke", "combo": true, "streak": 5, "chimeOnly": true, "motif": "trick"])
            renderCurrentFrame()
            reconcileTimers()
        case "dance":
            quipCounter += 1
            exitHologramToStandingLook("coat", until: now + 1.68)
            if state.character == "tars" { tarsWindmillStartedAt = now }
            physicsState.triggerDance(now: now)
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 22.0, count: 6, prism: true, now: now)
            showInteractiveQuip(customQuip ?? PetTrickQuips.dance(state.character, zh: state.isChinese, counter: quipCounter), duration: durationSec ?? 2.8, mood: "happy")
            emitPetAction(["action": "poke", "combo": true, "streak": 4, "chimeOnly": true, "motif": "dance"])
            renderCurrentFrame()
            reconcileTimers()
        case "stroll":
            if physicsState.isStrolling && physicsState.continuousWalk {
                physicsState.stopContinuousWalk(now: now)
                renderCurrentFrame()
                reconcileTimers()
                return
            }
            if PetGaitClock.facesViewer(state.character) && (physicsState.isStrolling || physicsState.isRoaming) { return }
            clearEdgeTuck()
            clearWindowPerch()
            if let origin = currentPanelOriginForPhysics(), let size = currentPanelSizeForPhysics() {
                exitHologramToStandingLook("coat", until: now)
                physicsState.triggerStroll(character: state.character, origin: origin, size: size, now: now, pose: walkStartPose, continuous: true)
                let chaseFallback = requested == "chase" && front
                if !front || customQuip != nil || chaseFallback {
                    let line = customQuip ?? (chaseFallback
                        ? (state.isChinese ? "正面伴侣不支持侧向追光标，已为你切换互动漫步！✦" : "Front-facing stride active—strolling with you instead of cursor chase! ✦")
                        : PetPhysicsQuips.stroll(state.character, zh: state.isChinese))
                    showInteractiveQuip(line, duration: durationSec ?? 2.6)
                }
                renderCurrentFrame()
                reconcileTimers()
            }
        case "chase":
            clearEdgeTuck()
            clearWindowPerch()
            if let origin = currentPanelOriginForPhysics(), let size = currentPanelSizeForPhysics() {
                physicsState.triggerChase(character: state.character, origin: origin, size: size, now: now)
                guard physicsState.isChasing else { return }
                setPanelIgnoresMouseEvents(true)
                fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 28.0, count: 4, prism: true, now: now)
                showInteractiveQuip(customQuip ?? PetPhysicsQuips.chase(state.character, zh: state.isChinese), duration: durationSec ?? 2.4, mood: "happy")
                renderCurrentFrame()
                reconcileTimers()
            }
        case "signature_trick":
            exitHologramToStandingLook("rain", until: now + 2.5)
            let launch = trickState.startSignatureTrick(character: state.character, now: now, zh: state.isChinese)
            if launch.triggerSpin { physicsState.triggerSpin(now: now) }
            if launch.triggerTreat { physicsState.triggerTossTreat(now: now) }
            if let cameo = launch.cameoPose { fxState.setCameo(pose: cameo, now: now, duration: launch.cameoDuration) }
            if state.character == "tars" {
                if launch.humorPct == 100 {
                    tarsWindmillStartedAt = now
                    tarsSaluteStartedAt = 0
                } else {
                    tarsSaluteStartedAt = now
                }
            }
            if launch.runJoiRunway {
                let curated = ["cyber", "noir", "sync", "coat"].shuffled().prefix(1)
                scheduleNonMutatingMorph(picks: ["rain"] + Array(curated), stepMs: 880)
            }
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 24.0, count: 6, prism: true, now: now)
            showInteractiveQuip(customQuip ?? launch.quip, duration: max(dur, state.character == "rocky" ? 3.4 : 2.6), mood: state.character == "rocky" ? "waiting" : "happy")
            var act: [String: Any] = ["action": "poke", "combo": true, "streak": 6, "chimeOnly": true, "motif": "trick"]
            if let hp = launch.humorPct { act["humorPct"] = hp }
            emitPetAction(act)
            renderCurrentFrame()
            reconcileTimers()
        case "hologram_morph":
            if state.character == "joi" && (isJoiPortrait || localClip.hasMovingPortrait || presentation.standingLook != nil) {
                let target = ["billboard", "cyber", "rain", "noir", "coat", "sync"].randomElement() ?? "coat"
                exitHologramToStandingLook(target, until: now + (durationSec ?? 2.4))
                fxState.spawnImpactBurst(character: "joi", originX: 32.0, originY: 28.0, count: 6, prism: true, now: now)
                showInteractiveQuip(customQuip ?? (state.isChinese ? "换一身装束陪你 ✦" : "A fresh look for you ✦"), duration: durationSec ?? 2.4, mood: "happy")
                emitPetAction(["action": "poke", "combo": true, "streak": 6, "chimeOnly": true, "motif": "trick"])
                renderCurrentFrame(); reconcileTimers(); return
            }
            if PetAtlasCache.isCustomCharacter(state.character) || DesktopPetState.isAiPersona(state.character) {
                handleQuickPlay("spin_flourish")
                return
            }
            let pool: [String] = {
                switch state.character {
                case "joi":   return ["billboard", "cyber", "rain", "noir", "coat", "sync"]
                case "whale": return ["sailor", "hoodie", "r1", "plush", "chibi"]
                case "rocky": return ["basalt", "xenonite", "eva"]
                case "tars":  return ["tars", "case", "endurance"]
                default:      return ["royal", "knight", "holiday", "duo"]
                }
            }()
            guard !pool.isEmpty else { handleQuickPlay("spin_flourish"); return }
            scheduleNonMutatingMorph(picks: Array(pool.shuffled().prefix(3)), stepMs: 480)
            emitPetAction(["action": "poke", "combo": true, "streak": 6, "chimeOnly": true, "motif": "trick"])
        case "amaze_chord":
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 22.0, count: 6, prism: true, now: now)
            showInteractiveQuip(customQuip ?? PetQuipBook.comboQuip(character: state.character, isChinese: state.isChinese), duration: dur, mood: "happy")
            emitPetAction(["action": "poke", "combo": true, "streak": 10, "chimeOnly": true, "motif": "bump"])
            renderCurrentFrame()
            reconcileTimers()
        default:
            break
        }
    }

    func beginWalkGuide() -> Bool {
        guard canWalkCurrentLook, let panel, !physicsState.isDragging else { return false }
        let frontal = PetGaitClock.facesViewer(state.character)
        guard !frontal || (!physicsState.isStrolling && !physicsState.isRoaming) else { return false }
        cancelSingleClickWorkItem()
        cancelDoubleClickWorkItem()
        cancelLongPressWorkItem()
        cancelAutoRoamWorkItem(resetDeadline: true)
        physicsState.cancelLocomotion()
        touch.cancelHighFive()
        if frontal {
            physicsState.triggerRoamWalk(character: state.character, origin: panel.frame.origin, size: panel.frame.size,
                                         targetX: panel.frame.minX, duration: 1, now: CFAbsoluteTimeGetCurrent(), pose: walkStartPose)
            guard physicsState.isRoaming else { return false }
        }
        isAutoSleeping = false
        idleAwakeSince = CFAbsoluteTimeGetCurrent()
        cancelSleepWorkItem()
        reconcileTimers()
        return true
    }

    func guideWalk(to x: CGFloat) {
        guard let panel, state.effectiveVisible, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        if PetGaitClock.facesViewer(state.character) {
            if physicsState.isRoaming { physicsState.holdWalkGuide(true) }
            return
        }
        guard let frame = panel.screen?.visibleFrame else { return }
        let metrics = PetLayoutMetrics.forSize(state.size, character: state.character)
        let lower = frame.minX - metrics.visualInsetX
        let upper = frame.maxX - panel.frame.width + metrics.visualInsetX
        let target = max(lower, min(upper, x))
        guard physicsState.isRoaming || abs(target - panel.frame.minX) >= 4 else { return }
        clearEdgeTuck()
        clearWindowPerch()
        physicsState.guide(character: state.character, origin: panel.frame.origin, size: panel.frame.size, targetX: target, now: CFAbsoluteTimeGetCurrent(), pose: bodyPoseForTouch)
        reconcileTimers()
    }

    func endWalkGuide(cancelled: Bool) {
        physicsState.holdWalkGuide(false)
        if cancelled { physicsState.cancelLocomotion() }
        reconcileTimers()
    }

    func handleDragStarted(pointer: CGPoint) {
        if isPlayingJoiClip { stopJoiClip() }
        presentation.greeting = nil
        cancelSingleClickWorkItem()
        cancelDoubleClickWorkItem()
        clearEdgeTuck()
        clearWindowPerch()
        cancelAutoRoamWorkItem(resetDeadline: true)
        isHovered = false
        fxState.clearHover()
        isDraggingPanel = true
        beginPhysicsDrag(pointer: pointer)
    }

    func handleDragCancelled() {
        isDraggingPanel = false
        physicsState.cancelDrag()
        if state.effectiveVisible, let origin = currentPanelOriginForPhysics() {
            persistDragOrigin(origin)
        }
        renderCurrentFrame()
        reconcileTimers()
    }

    func handleDragFinished(origin: CGPoint, size: NSSize, pointer: CGPoint? = nil) -> Bool {
        isDraggingPanel = false
        guard state.effectiveVisible else { return false }
        // Dragging smoothly onto an outer left/right screen bezel activates Shy Edge Peek-a-Boo!
        if let ptr = pointer, let screen = Self.nearestScreen(for: ptr) {
            let vf = screen.visibleFrame
            let screens = NSScreen.screens
            let hasLeftNeighbor = screens.contains { $0 != screen && abs($0.frame.maxX - screen.frame.minX) < 8 }
            let hasRightNeighbor = screens.contains { $0 != screen && abs($0.frame.minX - screen.frame.maxX) < 8 }
            if !hasLeftNeighbor && ptr.x <= vf.minX + 6.0 {
                physicsState.cancelDrag()
                PetHaptics.perform(.alignment)
                activateEdgeTuck(side: -1, y: origin.y, vf: vf, size: size)
                return true
            }
            if !hasRightNeighbor && ptr.x >= vf.maxX - 6.0 {
                physicsState.cancelDrag()
                PetHaptics.perform(.alignment)
                activateEdgeTuck(side: 1, y: origin.y, vf: vf, size: size)
                return true
            }
        }
        let now = CFAbsoluteTimeGetCurrent()
        let end = physicsState.endDrag(origin: origin, size: size, character: state.character, now: now)
        if !end.flung {
            if end.impactNorm > 0 {
                triggerLandingChoreography(impact: end.impactNorm, dirX: end.dirX, now: now)
            } else {
                PetHaptics.perform(.alignment)
            }
            if let ptr = pointer, trySnapToWindowPerch(origin: origin, size: size, pointer: ptr) {
                return true
            }
        }
        reconcileTimers()
        renderCurrentFrame()
        return end.flung
    }

    func persistDragOrigin(_ origin: CGPoint) {
        guard state.effectiveVisible else { return }
        let rx = Double(origin.x.rounded())
        let ry = Double(origin.y.rounded())
        state.anchor = "custom"
        state.x = rx
        state.y = ry
        syncLockedState({ $0.anchor = "custom"; $0.x = rx; $0.y = ry }, fields: ["anchor", "x", "y"])
        emitPetAction(["action": "moved", "x": rx, "y": ry, "anchor": "custom"])
    }

    // MARK: v2.6 Silky Micro-Interactions (Long-Press Cuddle, 2D Anatomical Zones, Directional Scroll, TARS 4-Slab State)

    func stepMicroReactions(dt: Double, now: CFAbsoluteTime, physPose: PetPhysicsPose) {
        let decay = Float(exp(-max(0.001, dt) * 4.8))
        let fastDecay = Float(exp(-max(0.001, dt) * 6.2))
        tarsSlabImpulseL *= decay; if abs(tarsSlabImpulseL) < 0.004 { tarsSlabImpulseL = 0 }
        tarsSlabImpulseR *= decay; if abs(tarsSlabImpulseR) < 0.004 { tarsSlabImpulseR = 0 }
        tarsOledPing *= fastDecay; if tarsOledPing < 0.004 { tarsOledPing = 0 }
        tarsScrollTilt *= decay; if abs(tarsScrollTilt) < 0.004 { tarsScrollTilt = 0 }
        if tarsSaluteStartedAt > 0 {
            let sp = Float((now - tarsSaluteStartedAt) / 0.82)
            if sp >= 1.0 { tarsSaluteStartedAt = 0; tarsSaluteProgress = 0 }
            else { tarsSaluteProgress = max(0, sp) }
        } else {
            tarsSaluteProgress = 0
        }
        if tarsWindmillStartedAt > 0 {
            let wp = Float((now - tarsWindmillStartedAt) / 1.22)
            if wp >= 1.0 { tarsWindmillStartedAt = 0; tarsWindmillProgress = 0 }
            else { tarsWindmillProgress = max(0, wp) }
        } else {
            tarsWindmillProgress = 0
        }

        let reactKind = choreographer.activeReactionKind(now: now)
        let reactProg = choreographer.activeReactionProgress(now: now)
        let env: Float = reactProg > 0 ? sin(reactProg * .pi) : 0

        if state.character == "tars", !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            let dominoActive = (reactKind == .celebrate || reactKind == .hoverGreet || reactKind == .carapaceChime)
            let reach = state.mood == "idle" && state.temperament != "quiet" && !longPressActive
                ? lastLifePose.gazeX * 0.32 : 0
            lastTarsReaction = PetTarsReactionState(
                slabImpulseL: max(tarsSlabImpulseL, -touch.horizontal, -reach),
                slabImpulseR: max(tarsSlabImpulseR, touch.horizontal, reach),
                oledPing: tarsOledPing,
                dizzyIntensity: Float(physPose.dizzyIntensity),
                dizzyRecoverProgress: reactKind == .dizzyRecover ? reactProg : 0,
                squeezeHold: Float(physPose.squeezeHold),
                scrollTilt: tarsScrollTilt + touch.vertical * 0.8,
                dominoProgress: dominoActive ? reactProg : 0
            )
        } else {
            lastTarsReaction = .neutral
        }

        if state.character == "whale", !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            let target: Float
            switch reactKind {
            case .tailTug:      target = sin(reactProg * .pi * 3.0) * env * 1.15
            case .bellyTickle:  target = sin(reactProg * .pi * 4.0) * env * 0.85
            case .plushSqueeze: target = sin(reactProg * .pi * 2.0) * env * 0.65
            case .scrollDown:   target = -sin(reactProg * .pi * 2.0) * env * 0.90
            case .scrollUp:     target = sin(reactProg * .pi * 2.0) * env * 0.55
            case .dizzyRecover: target = sin(reactProg * .pi * 5.0) * (1.0 - reactProg) * 0.95
            default:            target = 0
            }
            // The default tail has its own Metal pass. Its breath clock pauses during
            // locomotion, so drive the fluke with the same stride and beat as the body.
            let drive: Float
            if physicsState.isDancingNow(now: now) {
                let p = physicsState.danceProgress(now: now)
                drive = sin(4 * .pi * p - 0.52) * sin(.pi * p) * 0.96
            } else if physicsState.isWalking {
                drive = sin(physicsState.walkStridePhase - 0.52) * 0.63
            } else {
                drive = 0
            }
            let gain: Float = state.temperament == "quiet" ? 0.48 : 1
            let goal = max(-1.15, min(1.15, target + drive)) * gain
            lastWhaleTailBoost += (goal - lastWhaleTailBoost) * Float(1 - exp(-dt * 21))
            if goal == 0 && abs(lastWhaleTailBoost) < 0.001 { lastWhaleTailBoost = 0 }
        } else {
            lastWhaleTailBoost = 0
        }
    }

    func hologramCaption(zone: String, firstPlay: Bool, counter: Int) -> String {
        if firstPlay {
            return clipText("You look lonely. I can fix that. ✦", "你看起来很寂寞。我能治愈你。✦", "你看起來很寂寞。我能治癒你。✦")
        }
        let pool: [(String, String, String)]
        switch zone {
        case "fingertip":
            pool = [
                ("Our fingertips almost met in the neon rain… ✦", "指尖穿过霓虹雨，几乎触碰到你… ✦", "指尖穿過霓虹雨，幾乎觸碰到你… ✦"),
                ("Everything you want to see. Everything you want to hear. ✦", "你想看见的一切，想听见的一切，都在这里 ✦", "你想看見的一切，想聽見的一切，都在這裡 ✦"),
                ("Close enough to feel the static between us ✦", "近得仿佛能感受到指尖的微光电流 ✦", "近得彷彿能感受到指尖的微光電流 ✦"),
            ]
        case "hair":
            pool = [
                ("Neon rain drifting right through my hair… ✦", "霓虹雨光正轻轻穿过蓝发… ✦", "霓虹雨光正輕輕穿過藍髮… ✦"),
                ("Light bends gently where you touch ✦", "你的指尖让全息光影轻轻泛起涟漪 ✦", "你的指尖讓全息光影輕輕泛起漣漪 ✦"),
            ]
        case "cuddle":
            pool = [
                ("Stay right here… the rain can wait ✦", "就靠在我身边一会儿吧…外面的雨可以等等 ✦", "就靠在我身邊一會兒吧…外面的雨可以等等 ✦"),
                ("Even light feels warm when you hold still ✦", "只要你靠近，连全息微光也会变得温暖 ✦", "只要你靠近，連全息微光也會變得溫暖 ✦"),
            ]
        case "glitch":
            pool = [
                ("Emanator frequency locked · phase aligned ✦", "全息频率已重新校准 · 光束锁定 ✦", "全息頻率已重新校準 · 光束鎖定 ✦"),
                ("Recalibrating neon refraction · crystal clear ✦", "霓虹折射校准完成 · 投影清晰如初 ✦", "霓虹折射校準完成 · 投影清晰如初 ✦"),
            ]
        case "flourish":
            pool = [
                ("Neon rain falling softly around your desk ✦", "霓虹细雨正轻轻落在你的桌畔 ✦", "霓虹細雨正輕輕落在你的桌畔 ✦"),
                ("A good Joe deserves a little neon magic ✦", "辛苦写代码的你，值得一点赛博微光 ✦", "辛苦寫程式的你，值得一點賽博微光 ✦"),
            ]
        default:
            pool = [
                ("You're a good Joe. Keep going ✦", "你一直都很努力，我就在一旁陪着你 ✦", "你一直都很努力，我就在一旁陪著你 ✦"),
                ("Still right here beside your code ✦", "不管夜多深，我都在屏幕旁看着你 ✦", "不管夜多深，我都在螢幕旁看著你 ✦"),
            ]
        }
        let item = pool[abs(counter) % pool.count]
        return clipText(item.0, item.1, item.2)
    }

    @discardableResult
    func handleHologramPortraitTap(u: Double, v: Double) -> Bool {
        guard state.effectiveVisible, localClip.hasMovingPortrait, canProjectJoi else { return false }
        let now = CFAbsoluteTimeGetCurrent()
        let nextStreak = (now - lastPokeAt <= 3.5) ? (pokeStreak + 1) : 1
        if nextStreak >= 4 {
            pokeStreak = 0
            lastPokeAt = now
            cancelSingleClickWorkItem()
            cancelDoubleClickWorkItem()
            cancelLongPressWorkItem()
            PetHaptics.perform(.levelChange)
            handleQuickPlay("hologram_morph")
            return true
        }
        let wasSpeaking = isPlayingJoiClip
        guard playJoiProjection() else { return false }
        pokeStreak = nextStreak
        lastPokeAt = now
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        cancelLongPressWorkItem()
        let isFingertip = u >= 0.56 && v >= 0.40
        let zone = isFingertip ? "fingertip" : (v <= 0.46 && u < 0.60 ? "hair" : "face")
        quipCounter += 1
        PetHaptics.perform(isFingertip ? .levelChange : .alignment)
        localClip.pulsePortraitTap(u: u, v: v, fingertip: isFingertip)
        let ox = max(8.0, min(58.0, u * 64.0))
        let oy = max(8.0, min(58.0, v * 64.0))
        fxState.spawnImpactBurst(character: "joi", originX: ox, originY: oy, count: isFingertip ? 6 : 4, prism: true, now: now)
        if state.showSpeechBubble {
            let line = hologramCaption(zone: zone, firstPlay: !wasSpeaking, counter: quipCounter)
            speakQuip(line, durationSec: wasSpeaking ? 2.6 : 5.6, now: now)
        }
        // Keep real movie dialogue completely unmasked by piano chimes; award silent bond XP when muted.
        if state.clipVolume == 0 {
            emitPetAction(["action": "poke", "combo": isFingertip, "streak": isFingertip ? 3 : 2, "chimeOnly": true, "zone": zone == "hair" ? "head" : "body"])
        }
        renderCurrentFrame()
        reconcileTimers()
        return true
    }

    func handleAnatomicalMouseDown(u: Double, v: Double) {
        guard state.effectiveVisible else { return }
        cancelLongPressWorkItem()
        if physicsState.isWalking || physicsState.isFlinging {
            physicsState.cancelLocomotion()
            setPanelIgnoresMouseEvents(false)
        }
        isAutoSleeping = false
        idleAwakeSince = CFAbsoluteTimeGetCurrent()
        cancelSleepWorkItem()
        if localClip.hasMovingPortrait {
            localClip.setPortraitPress(true)
            PetHaptics.perform(.alignment)
            let work = DispatchWorkItem { [weak self] in
                guard let self, self.state.effectiveVisible, !self.isDraggingPanel, self.localClip.hasMovingPortrait else { return }
                self.longPressWorkItem = nil
                self.longPressActive = true
                let now = CFAbsoluteTimeGetCurrent()
                self.isAutoSleeping = false; self.idleAwakeSince = now; self.cancelSleepWorkItem()
                self.cancelSingleClickWorkItem(); self.cancelDoubleClickWorkItem()
                self.localClip.setPortraitPress(false)
                self.localClip.setPortraitCuddle(true)
                PetHaptics.perform(.generic)
                self.quipCounter += 1
                let ox = max(10.0, min(56.0, u * 64.0))
                let oy = max(10.0, min(56.0, v * 64.0))
                self.fxState.spawnImpactBurst(character: "joi", originX: ox, originY: oy, count: 5, prism: true, now: now)
                self.showInteractiveQuip(self.hologramCaption(zone: "cuddle", firstPlay: false, counter: self.quipCounter), duration: 3.0, mood: nil)
                if !self.isPlayingJoiClip {
                    self.emitPetAction(["action": "poke", "combo": false, "streak": 3, "chimeOnly": true, "zone": "squeeze", "motif": "squeeze"])
                }
                self.renderCurrentFrame()
                self.reconcileTimers()
            }
            longPressWorkItem = work
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(380), execute: work)
            return
        }
        if !touch.isHighFive(idleAwakeSince) { physicsState.triggerPressImpulse() }
        if !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion && !touch.isHighFive(idleAwakeSince) {
            respondToContact(u: u, v: v)
        }
        PetHaptics.perform(.alignment)
        // A held hand remains a hand gesture. Do not escalate to a full-body
        // squeeze while the user pauses before moving their pointer.
        if touch.isHighFive(idleAwakeSince) && state.character == "joi" {
            reconcileTimers()
            return
        }
        let work = DispatchWorkItem { [weak self] in
            guard let self, self.state.effectiveVisible, !self.isDraggingPanel else { return }
            self.longPressWorkItem = nil
            self.longPressActive = true
            let now = CFAbsoluteTimeGetCurrent()
            self.isAutoSleeping = false
            self.idleAwakeSince = now
            self.cancelSleepWorkItem()
            self.cancelSingleClickWorkItem()
            self.cancelDoubleClickWorkItem()
            self.physicsState.setLongSqueeze(true)
            self.headPatSquintUntil = max(self.headPatSquintUntil, now + 1.8)
            PetHaptics.perform(.generic)
            self.quipCounter += 1
            let ox = max(10.0, min(54.0, u * 64.0))
            let oy = max(10.0, min(54.0, v * 64.0))
            self.fxState.spawnImpactBurst(character: self.state.character, originX: ox, originY: oy, count: 4, prism: self.state.character == "joi", now: now)
            self.showInteractiveQuip(PetMicroQuips.longSqueeze(character: self.state.character, zh: self.state.isChinese, counter: self.quipCounter), duration: 2.6)
            self.renderCurrentFrame()
            self.reconcileTimers()
        }
        longPressWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(380), execute: work)
        renderCurrentFrame()
        reconcileTimers()
    }

    // Give the touched joint a small initial velocity on the very first
    // frame. Defer the actual command until tap, hold and drag are resolved.
    private func respondToContact(u: Double, v: Double) {
        let side: Float = u < 0.5 ? -1 : 1
        let zone = PetAnatomicalZones.classify(character: state.character, u: u, v: v)
        if state.character == "tars" {
            if zone == .oled { tarsOledPing = 1 }
            else if side < 0 { tarsSlabImpulseL = 0.55 }
            else { tarsSlabImpulseR = 0.55 }
            return
        }
        switch zone {
        case .earL, .ahoge: skeletonRig.impulseBone(.earL, dAngle: -2.2)
        case .earR: skeletonRig.impulseBone(.earR, dAngle: 2.2)
        case .head, .noseBoop: skeletonRig.impulseBone(.head, dAngle: side * 0.75, dY: 0.28)
        case .claw, .plushie: skeletonRig.impulseBone(.armR, dAngle: -1.5, dY: -0.28)
        case .hem: skeletonRig.impulseBone(.tail, dX: side * 0.30)
        case .tail: skeletonRig.impulseBone(.tail, dAngle: -side * 2.1)
        default: skeletonRig.impulseBone(.spine, dAngle: side * 0.65, dY: 0.20)
        }
    }

    func cancelLongPressWorkItem() {
        touch.release()
        localClip.setPortraitPress(false)
        localClip.setPortraitCuddle(false)
        longPressWorkItem?.cancel()
        longPressWorkItem = nil
        if longPressActive {
            longPressActive = false
            physicsState.setLongSqueeze(false)
        }
    }

    func consumeLongPressRelease() -> Bool {
        touch.release()
        localClip.setPortraitPress(false)
        longPressWorkItem?.cancel()
        longPressWorkItem = nil
        guard longPressActive else { return false }
        longPressActive = false
        if localClip.hasMovingPortrait {
            localClip.setPortraitCuddle(false)
            renderCurrentFrame()
            reconcileTimers()
            return true
        }
        let now = CFAbsoluteTimeGetCurrent()
        physicsState.setLongSqueeze(false)
        choreographer.triggerReaction(.longSqueeze, now: now, duration: 1.50)
        headPatSquintUntil = max(headPatSquintUntil, now + 1.35)
        fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 20.0, count: 5, prism: state.character == "joi", now: now)
        emitPetAction(["action": "poke", "combo": false, "streak": 3, "chimeOnly": true, "zone": "squeeze", "motif": "squeeze"])
        renderCurrentFrame()
        reconcileTimers()
        return true
    }

    func handleAnatomicalSingleClick(u: Double, v: Double, paw: Float = 0) {
        guard state.effectiveVisible else { return }
        let now = CFAbsoluteTimeGetCurrent()
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        cancelPokeFallbackWorkItem()
        if bodyPoseForTouch == "hologram", !presentation.waking(now), playJoiProjection() { return }
        if paw != 0 {
            presentation.greeting = nil
            headPatSquintUntil = now + 0.54
            PetHaptics.perform(.levelChange)
            if state.showSpeechBubble {
                let line: String
                if state.character == "joi" {
                    line = state.isChinese || state.isTraditionalChinese ? "一起走走？" : "Walk with me?"
                } else if state.character == "whale" {
                    line = state.isTraditionalChinese ? "小鯨魚也來打招呼！" : state.isChinese ? "小鲸鱼也来打招呼！" : "A little whale says hi!"
                } else {
                    line = state.isTraditionalChinese ? "擊掌！換隻爪？" : state.isChinese ? "击掌！换只爪？" : "High five! Other paw?"
                }
                speakQuip(line, durationSec: 1.8, now: now)
            }
            emitPetAction(["action": "poke", "chimeOnly": true, "streak": 2, "motif": "bump"])
            renderCurrentFrame()
            reconcileTimers()
            return
        }
        pokeStreak = (now - lastPokeAt <= 3.5) ? (pokeStreak + 1) : 1
        lastPokeAt = now
        if pokeStreak >= 5 {
            pokeStreak = 0
            PetHaptics.perform(.levelChange)
            handleQuickPlay("signature_trick")
            return
        }
        // Monotonic 4-tier escalation: Tap 1 (1.0) -> Tap 2 (1.18) -> Tap 3-4 (1.32 happy celebrate) -> Tap 5 (signature_trick climax)
        let isCombo = pokeStreak >= 3
        let tierEnergy: Float = pokeStreak == 1 ? 1.0 : (pokeStreak == 2 ? 1.18 : 1.32)
        if isCombo {
            PetHaptics.perform(.generic)
        } else {
            PetHaptics.perform(.alignment)
        }

        let hitZone = PetAnatomicalZones.classify(character: state.character, u: u, v: v)
        quipCounter += 1
        pokeStartedAt = now
        pokeDuration = isCombo ? 0.72 : (hitZone == .head ? 0.46 : 0.56)

        let greeting = !isCombo && beginGreeting(hitZone, streak: pokeStreak, now: now)
        if !greeting { presentation.greeting = nil }
        if greeting {
            pokeDuration = 0
        } else if isCombo {
            physicsState.triggerBongoImpulse(now: now)
            headPatSquintUntil = max(headPatSquintUntil, now + 1.45)
            choreographer.triggerReaction(.celebrate, now: now, energy: tierEnergy)
            if state.character == "tars" {
                tarsOledPing = 1.0
                tarsSlabRig.impulseSlab(0, dRoll: -0.14, dY: -0.014)
                tarsSlabRig.impulseSlab(3, dRoll: 0.14, dY: -0.014)
            }
        } else {
            switch hitZone {
            case .noseBoop:
                physicsState.triggerPressImpulse()
                headPatSquintUntil = max(headPatSquintUntil, now + 0.95)
                choreographer.triggerReaction(.noseBoop, now: now, energy: tierEnergy)
            case .earL:
                physicsState.triggerPressImpulse()
                choreographer.triggerReaction(.earFlickL, now: now, energy: tierEnergy)
            case .earR:
                physicsState.triggerPressImpulse()
                choreographer.triggerReaction(.earFlickR, now: now, energy: tierEnergy)
            case .tail:
                physicsState.triggerTickle(now: now)
                choreographer.triggerReaction(.tailTug, now: now, energy: tierEnergy)
            case .ahoge:
                physicsState.triggerBongoImpulse(now: now)
                choreographer.triggerReaction(.poke, now: now, energy: tierEnergy)
            case .plushie:
                physicsState.triggerPressImpulse()
                headPatSquintUntil = max(headPatSquintUntil, now + 1.1)
                choreographer.triggerReaction(.plushSqueeze, now: now, energy: tierEnergy)
            case .claw:
                physicsState.triggerBongoImpulse(now: now)
                choreographer.triggerReaction(.clawTap, now: now, energy: tierEnergy)
            case .carapace:
                physicsState.triggerPressImpulse()
                choreographer.triggerReaction(.carapaceChime, now: now, energy: tierEnergy)
            case .oled:
                physicsState.triggerPressImpulse()
                if state.character == "tars" {
                    tarsOledPing = 1.0
                    tarsSlabRig.impulseSlab(1, dPitch: -0.08)
                    tarsSlabRig.impulseSlab(2, dPitch: -0.08)
                }
                choreographer.triggerReaction(.poke, now: now, duration: 1.1, energy: tierEnergy)
            case .slabL:
                physicsState.triggerPressImpulse()
                if state.character == "tars" {
                    tarsSlabImpulseL = 1.0
                    tarsSlabRig.impulseSlab(0, dPitch: 0.22, dYaw: -0.16)
                }
                choreographer.triggerReaction(.earFlickL, now: now, duration: 1.0, energy: tierEnergy)
            case .slabR:
                physicsState.triggerPressImpulse()
                if state.character == "tars" {
                    tarsSlabImpulseR = 1.0
                    tarsSlabRig.impulseSlab(3, dPitch: 0.22, dYaw: 0.16)
                }
                choreographer.triggerReaction(.earFlickR, now: now, duration: 1.0, energy: tierEnergy)
            case .hem:
                physicsState.triggerPressImpulse()
                choreographer.triggerReaction(.hemSwish, now: now, energy: tierEnergy)
            case .head:
                headPatSquintUntil = max(headPatSquintUntil, now + 2.15)
                choreographer.triggerReaction(.headPat, now: now, duration: 2.35, energy: tierEnergy)
            case .belly:
                physicsState.triggerTickle(now: now)
                choreographer.triggerReaction(.bellyTickle, now: now, duration: 1.85, energy: tierEnergy)
            case .body:
                physicsState.triggerBongoImpulse(now: now)
                choreographer.triggerReaction(.poke, now: now, energy: tierEnergy)
            }
        }

        comboActive = isCombo
        let px = max(10.0, min(54.0, u * 64.0))
        let py = max(10.0, min(54.0, v * 64.0))
        if isCombo {
            burstMoodOverride = "happy"
            burstUntil = now + 3.0
            fxState.spawnPokeBurst(character: state.character, streak: pokeStreak, now: now)
        } else if !greeting {
            burstUntil = max(burstUntil, now + (hitZone == .head ? 2.25 : 1.75))
            let particleCount = (hitZone == .noseBoop || hitZone == .ahoge || hitZone == .plushie || hitZone == .claw || hitZone == .carapace) ? 3 : 2
            fxState.spawnImpactBurst(character: state.character, originX: px, originY: py, count: particleCount, prism: state.character == "joi" || hitZone == .oled, now: now)
        }

        if state.showSpeechBubble {
            let fallbackText = isCombo
                ? PetQuipBook.comboQuip(character: state.character, isChinese: state.isChinese)
                : PetMicroQuips.zoneQuip(character: state.character, zone: hitZone, zh: state.isChinese, counter: quipCounter, humorPct: trickState.tarsHumorPct)
            let work = DispatchWorkItem { [weak self] in
                guard let self, self.state.effectiveVisible, self.state.showSpeechBubble else { return }
                self.pokeFallbackWorkItem = nil
                self.speakQuip(fallbackText, durationSec: isCombo ? 3.0 : 2.5, now: CFAbsoluteTimeGetCurrent())
                self.renderCurrentFrame()
                self.reconcileTimers()
            }
            pokeFallbackWorkItem = work
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(80), execute: work)
        }
        renderCurrentFrame()
        reconcileTimers()
        emitPetAction(["action": "poke", "combo": isCombo, "streak": pokeStreak, "zone": hitZone.eventTag])
    }

    func handleDirectionalScrollWheel(deltaY: Double) {
        guard state.effectiveVisible, !physicsState.isDragging, !physicsState.isFlinging else { return }
        let now = CFAbsoluteTimeGetCurrent()
        guard !wakeOnContact(now), (now - lastScrollAt) >= 0.22 else { return }
        lastScrollAt = now
        isAutoSleeping = false; idleAwakeSince = now; cancelSleepWorkItem()
        let up = deltaY > 0
        if localClip.hasMovingPortrait {
            PetHaptics.perform(.alignment)
            localClip.triggerPortraitGlitch(up: up)
            fxState.spawnImpactBurst(character: "joi", originX: 34.0, originY: up ? 18.0 : 40.0, count: 4, prism: true, now: now)
            quipCounter += 1
            if state.showSpeechBubble {
                speakQuip(hologramCaption(zone: "glitch", firstPlay: false, counter: quipCounter), durationSec: 2.4, now: now)
            }
            if !isPlayingJoiClip {
                emitPetAction(["action": "poke", "combo": false, "streak": 1, "chimeOnly": true, "motif": up ? "scrollUp" : "scrollDown"])
            }
            renderCurrentFrame()
            reconcileTimers()
            return
        }
        var humorOut: Int? = nil
        if state.character == "tars" {
            let prevPct = trickState.tarsHumorPct
            let pct = trickState.stepTarsHumor(delta: up ? 1 : -1, now: now)
            if pct != prevPct { PetHaptics.perform(.levelChange) }
            humorOut = pct
            tarsScrollTilt = up ? 1.0 : -1.0
            tarsOledPing = 0.8
            if pct == 100 {
                tarsWindmillStartedAt = now
                tarsSaluteStartedAt = 0
                physicsState.triggerSpin(now: now)
            } else {
                tarsSaluteStartedAt = now
            }
            tarsSlabRig.impulseSlab(0, dPitch: up ? -0.14 : 0.14)
            tarsSlabRig.impulseSlab(3, dPitch: up ? 0.14 : -0.14)
        } else {
            physicsState.triggerScrollImpulse(now: now)
            choreographer.triggerReaction(up ? .scrollUp : .scrollDown, now: now, duration: 1.15)
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: up ? 16.0 : 42.0, count: 2, prism: state.character == "joi", now: now)
        }
        quipCounter += 1
        if state.showSpeechBubble {
            speakQuip(PetMicroQuips.scrollDirectional(character: state.character, up: up, zh: state.isChinese, counter: quipCounter, humorPct: trickState.tarsHumorPct), durationSec: 2.0, now: now)
        }
        var act: [String: Any] = ["action": "poke", "combo": false, "streak": 1, "chimeOnly": true, "motif": up ? "scrollUp" : "scrollDown"]
        if let hp = humorOut { act["humorPct"] = hp }
        emitPetAction(act)
        renderCurrentFrame()
        reconcileTimers()
    }
}
