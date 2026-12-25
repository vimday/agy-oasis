import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetInteractions.swift
// Tactile physics quip table and OasisDesktopPetPanel interaction / quick-play / drag orchestration
// split out of OasisDesktopPetPhysics.swift for long-term maintainability.

enum PetPhysicsQuips {
    static func pickup(_ char: String, zh: Bool) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "drag", isChinese: zh, counter: 0) { return q }
        if PetAtlasCache.isCustomCharacter(char) { return zh ? "起飞啦！抱紧我～" : "Wheee! Hold tight!" }
        switch char {
        case "whale":  return zh ? "啊呀被捞起来啦！🫧" : "Scooped out of the sea! 🫧"
        case "tars":   return zh ? "抓举高度正常，库珀。◈" : "Lift altitude nominal, Cooper. ◈"
        case "joi":    return zh ? "抓稳我，带我去哪儿？✦" : "Where are we heading? ✦"
        case "rocky":  return zh ? "失重状态！太棒了！" : "Zero-G! Amaze!"
        case "golden": return zh ? "飞高高啦！抱紧我～" : "Airborne buddy!"
        default:       return zh ? "起飞啦！抱紧小白～" : "Wheee! Hold tight!"
        }
    }

    static func dizzy(_ char: String, zh: Bool) -> String {
        if PetAtlasCache.isCustomCharacter(char) { return zh ? "好晕～天旋地转啦…" : "So dizzy… world spinning!" }
        switch char {
        case "whale":  return zh ? "漩涡里转晕啦～吐泡泡…" : "Whirlpool dizzy… bubbles!"
        case "tars":   return zh ? "离心机超速！幽默度 10%…" : "Centrifuge overload! Dizzy…"
        case "joi":    return zh ? "慢一点，头有点晕了… ✦" : "Easy—the room is spinning… ✦"
        case "rocky":  return zh ? "旋转！一点也不绝妙！" : "Spin! Not amaze!"
        case "golden": return zh ? "哎呀晃晕啦～转圈圈…" : "Whoa, dizzy tail spin!"
        default:       return zh ? "好晕～天旋地转啦…" : "So dizzy… world spinning!"
        }
    }

    static func rub(_ char: String, zh: Bool) -> String {
        if let q = PetAtlasCache.customQuip(character: char, category: "click", isChinese: zh, counter: 1) { return q }
        if PetAtlasCache.isCustomCharacter(char) { return zh ? "摸摸好舒服～♥" : "Soft pats feel great~ ♥" }
        switch char {
        case "whale":  return zh ? "摸摸鲸鱼鳍～开心冒泡！🫧" : "Patting the fin~ bubbly purr! 🫧"
        case "tars":   return zh ? "钛金外壳抛光完成。◈" : "Titanium chassis polish nominal. ◈"
        case "joi":    return zh ? "手心好暖…再多留一会儿 ✦" : "Your hand is warm… stay a moment ✦"
        case "rocky":  return zh ? "声波共振好舒服！♪" : "Resonance feels amaze! ♪"
        case "golden": return zh ? "耳朵要融化啦～★" : "Melting from ear rubs~ ★"
        default:       return zh ? "呼噜呼噜～再摸摸！♥" : "Purr purr~ more pets! ♥"
        }
    }

    static func treat(_ char: String, zh: Bool) -> String {
        if PetAtlasCache.isCustomCharacter(char) { return zh ? "啊呜！接住小零食啦！♥" : "Nom! Caught the treat! ♥" }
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
        if PetAtlasCache.isCustomCharacter(char) { return zh ? "360° 开心转圈圈！♥" : "360° happy twirl! ♥" }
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
        if PetAtlasCache.isCustomCharacter(char) { return zh ? "桌面散步巡逻出发！🐾" : "Taking a little desk stroll! 🐾" }
        switch char {
        case "whale":  return zh ? "碧海巡游出发啦～ 🫧" : "Buoyant desktop swim~ 🫧"
        case "tars":   return zh ? "风车巡逻模式开启。◈" : "Pinwheel patrol engaged. ◈"
        case "joi":    return zh ? "踏着微光漫步屏幕旁 ✦" : "Gliding across neon light~ ✦"
        case "rocky":  return zh ? "五爪巡检边界！笃笃！" : "Five-claw perimeter patrol! ♪"
        case "golden": return zh ? "悠闲散个步巡逻一下～🐾" : "Happy golden patrol~ 🐾"
        default:       return zh ? "桌面巡逻小碎步出发！🐾" : "Trotting around the desk! 🐾"
        }
    }

    static func chase(_ char: String, zh: Bool) -> String {
        if PetAtlasCache.isCustomCharacter(char) { return zh ? "追逐模式！来抓你的光标！🐾" : "Chase mode! Catch that cursor! 🐾" }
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
        if PetAtlasCache.isCustomCharacter(char) { return zh ? "抓到鼠标啦！好耶！♥" : "Gotcha! Tag, you're it! ♥" }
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

    private func showInteractiveQuip(_ text: String, duration: Double, mood: String? = nil) {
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
        if physicsState.beginDrag(pointer: pointer, now: now) {
            showInteractiveQuip(PetPhysicsQuips.pickup(state.character, zh: state.isChinese), duration: 2.0)
        }
        renderCurrentFrame()
        reconcileTimers()
    }

    func handleDragMoved(pointer: CGPoint) {
        let now = CFAbsoluteTimeGetCurrent()
        let res = physicsState.updateDrag(pointer: pointer, now: now)
        if res.emitTrail {
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 36.0, count: 1, prism: false, now: now)
        }
        if res.triggeredDizzy {
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 16.0, count: 5, prism: true, now: now)
            showInteractiveQuip(PetPhysicsQuips.dizzy(state.character, zh: state.isChinese), duration: 2.4)
        }
        reconcileTimers()
    }

    func handleHoverRub(nx: Double, ny: Double) {
        guard !physicsState.isDragging, !physicsState.isFlinging else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let res = physicsState.recordHover(nx: nx, ny: ny, now: now)
        if res.emitParticle {
            fxState.spawnRubParticle(character: state.character, now: now)
            reconcileTimers()
        }
        if res.affectionBurst {
            PetHaptics.perform(.generic)
            headPatSquintUntil = max(headPatSquintUntil, now + 2.3)
            choreographer.triggerReaction(.headPat, now: now, duration: 2.35)
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 18.0, count: 4, prism: state.character == "joi", now: now)
            // Keep hero pose so warm smiling eye squint (`texBlink`), folded ears & lip-sync stay seamlessly active!
            showInteractiveQuip(PetPhysicsQuips.rub(state.character, zh: state.isChinese), duration: 2.4, mood: nil)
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
        if step.caughtTreat {
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 20.0, count: 5, prism: true, now: now)
            if !trickState.isActive(now: now) {
                showInteractiveQuip(PetPhysicsQuips.treat(state.character, zh: state.isChinese), duration: 2.4, mood: "happy")
            }
            emitPetAction(["action": "poke", "combo": true, "streak": 3, "chimeOnly": true])
        }
        if step.emitTrail {
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 44.0, count: 1, prism: false, now: now)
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

    func handleQuickPlay(_ actionId: String, customQuip: String? = nil, durationSec: Double? = nil) {
        guard state.effectiveVisible else { return }
        let now = CFAbsoluteTimeGetCurrent()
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
            physicsState.triggerTossTreat(now: now)
            if let q = customQuip, !q.isEmpty { showInteractiveQuip(q, duration: dur, mood: "happy") }
            renderCurrentFrame()
            reconcileTimers()
        case "spin_flourish":
            physicsState.triggerSpin(now: now)
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 28.0, count: 5, prism: true, now: now)
            showInteractiveQuip(customQuip ?? PetPhysicsQuips.spin(state.character, zh: state.isChinese), duration: durationSec ?? 2.2, mood: "happy")
            emitPetAction(["action": "poke", "combo": false, "streak": 2, "chimeOnly": true])
            renderCurrentFrame()
            reconcileTimers()
        case "dance":
            physicsState.triggerDance(now: now)
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 22.0, count: 6, prism: true, now: now)
            showInteractiveQuip(customQuip ?? PetTrickQuips.dance(state.character, zh: state.isChinese), duration: durationSec ?? 2.8, mood: "happy")
            emitPetAction(["action": "poke", "combo": true, "streak": 4, "chimeOnly": true, "motif": "dance"])
            renderCurrentFrame()
            reconcileTimers()
        case "stroll":
            clearEdgeTuck()
            clearWindowPerch()
            if let origin = currentPanelOriginForPhysics(), let size = currentPanelSizeForPhysics() {
                physicsState.triggerStroll(origin: origin, size: size, now: now)
                fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 42.0, count: 3, prism: false, now: now)
                showInteractiveQuip(customQuip ?? PetPhysicsQuips.stroll(state.character, zh: state.isChinese), duration: durationSec ?? 2.4, mood: "working")
                renderCurrentFrame()
                reconcileTimers()
            }
        case "chase":
            clearEdgeTuck()
            clearWindowPerch()
            if let origin = currentPanelOriginForPhysics(), let size = currentPanelSizeForPhysics() {
                setPanelIgnoresMouseEvents(true)
                physicsState.triggerChase(origin: origin, size: size, now: now)
                fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 28.0, count: 4, prism: true, now: now)
                showInteractiveQuip(customQuip ?? PetPhysicsQuips.chase(state.character, zh: state.isChinese), duration: durationSec ?? 2.4, mood: "happy")
                renderCurrentFrame()
                reconcileTimers()
            }
        case "signature_trick":
            let launch = trickState.startSignatureTrick(character: state.character, now: now, zh: state.isChinese)
            if launch.triggerSpin { physicsState.triggerSpin(now: now) }
            if launch.triggerTreat { physicsState.triggerTossTreat(now: now) }
            if let cameo = launch.cameoPose { fxState.setCameo(pose: cameo, now: now, duration: launch.cameoDuration) }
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
            if PetAtlasCache.isCustomCharacter(state.character) {
                handleQuickPlay("spin_flourish")
                return
            }
            let pool: [String] = {
                switch state.character {
                case "joi":   return ["billboard", "cyber", "rain", "noir", "coat", "sync"]
                case "whale": return ["sailor", "hoodie", "r1", "plush"]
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

    func handleDragStarted(pointer: CGPoint) {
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
        let flung = physicsState.endDrag(origin: origin, size: size, now: CFAbsoluteTimeGetCurrent())
        if !flung, let ptr = pointer, trySnapToWindowPerch(origin: origin, size: size, pointer: ptr) {
            return true
        }
        reconcileTimers()
        renderCurrentFrame()
        return flung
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
}
