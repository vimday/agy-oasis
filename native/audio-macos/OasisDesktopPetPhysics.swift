import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetPhysics.swift
// ChatGPT/Apple-Fluid-grade tactile interaction physics for macOS OasisDesktopPet:
// - Grab pickup lift spring + ground shadow separation + damped pendulum sway while dragging.
// - Shake-to-dizzy detector (>= 4 rapid horizontal reversals in 0.70s) + damped wobble.
// - Ballistic throw / inertia fling across NSScreen.visibleFrame with wall/floor restitution bounce
//   and volume-preserving impact squash-and-stretch (scaleX = 1 / scaleY).
// - Hover-only continuous head-pat / rubbing gesture with escalating purr sway & affection burst.
// - Quick Play flourishes: Toss Treat parabolic catch & eased 360-degree Spin Flourish.
// - Strictly zero-idle-CPU: isActive(now:) returns false immediately upon settle.

struct PetPhysicsPose {
    var dx: CGFloat = 0
    var dy: CGFloat = 0
    var liftY: CGFloat = 0
    var angle: CGFloat = 0
    var scaleX: CGFloat = 1.0
    var scaleY: CGFloat = 1.0
    var isDragging = false
    var isAirborne = false
    var isRubbing = false
    var isSpinning = false
    var warmth: CGFloat = 0
    var dizzyIntensity: CGFloat = 0
    var treatVisible = false
    var treatAlpha: CGFloat = 1.0
    var treatX: CGFloat = 32
    var treatY: CGFloat = 16
    var shadowScale: CGFloat = 1.0
    var shadowAlphaScale: CGFloat = 1.0

    static let neutral = PetPhysicsPose()
}

struct PetPhysicsStepResult {
    var movedOrigin: CGPoint? = nil
    var settledOrigin: CGPoint? = nil
    var impactSide: Int = 0         // -1 left wall, 1 right wall, 2 floor, 3 ceiling
    var caughtTreat = false
    var emitTrail = false
    var caughtCursor = false
    var chaseEnded = false
}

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

struct PetPhysicsState {
    private struct DragSample { let x: Double; let y: Double; let t: CFAbsoluteTime }

    // Drag & pickup state
    private(set) var isDragging = false
    private var dragSamples: [DragSample] = []
    private var dragVx: Double = 0
    private var lastTrailAt: CFAbsoluteTime = 0
    private var lastPickupQuipAt: CFAbsoluteTime = 0

    // Shake-to-dizzy state
    private var lastShakeX: Double = 0
    private var lastShakeDir: Int = 0
    private var reversalTimes: [CFAbsoluteTime] = []
    private var dizzyStartedAt: CFAbsoluteTime = 0
    private(set) var dizzyUntil: CFAbsoluteTime = 0
    private var lastDizzyAt: CFAbsoluteTime = 0

    // Closed-form analytical secondary springs (identical silky feel at 60Hz & 120Hz ProMotion)
    private var liftSpring = Spring1D(omega: 18.0, zeta: 0.72)
    private var pendSpring = Spring1D(omega: 13.0, zeta: 0.56)
    private var squashSpring = Spring1D(value: 1.0, target: 1.0, omega: 20.0, zeta: 0.62)
    private var warmthSpring = Spring1D.smooth(duration: 0.85, initial: 0)

    // Smooth WWDC18 momentum glide state (zero violent wall-bounce pinball!)
    private(set) var isFlinging = false
    private var panelX: Double = 0
    private var panelY: Double = 0
    private var panelSize = NSSize.zero
    private var flingVx: Double = 0
    private var flingVy: Double = 0

    // Progressive continuous head-petting warmth state (0.0 -> 1.0)
    private var hasRubAnchor = false
    private var lastRubX: Double = 0
    private var lastRubDir: Int = 0
    private var rubReversals: Int = 0
    private var lastRubAt: CFAbsoluteTime = 0
    private var lastRubBurstAt: CFAbsoluteTime = 0
    private var lastRubParticleAt: CFAbsoluteTime = 0
    private var bongoDir: Double = 1.0

    // Quick play animations & bounded playful locomotion (0.0% idle CPU upon settle)
    private var spinStartedAt: CFAbsoluteTime = 0
    private var spinDuration: CFAbsoluteTime = 0
    private var treatStartedAt: CFAbsoluteTime = 0
    private var treatDuration: CFAbsoluteTime = 0
    private var treatCaught = false
    private var danceStartedAt: CFAbsoluteTime = 0
    private var danceDuration: CFAbsoluteTime = 0
    private var tickleUntil: CFAbsoluteTime = 0
    private(set) var isStrolling = false
    private var strollStartedAt: CFAbsoluteTime = 0
    private var strollUntil: CFAbsoluteTime = 0
    private var strollDir: Double = -1.0
    private var lastStrollTrailAt: CFAbsoluteTime = 0
    private(set) var isChasing = false
    private var chaseUntil: CFAbsoluteTime = 0
    private var chaseVx: Double = 0
    private var chaseVy: Double = 0
    private var chaseScreenFrame: CGRect = .zero
    private(set) var isRoaming = false
    private var roamStartX: Double = 0
    private var roamTargetX: Double = 0
    private var roamStartedAt: CFAbsoluteTime = 0
    private var roamUntil: CFAbsoluteTime = 0
    private(set) var lastMoveDeltaX: Double = 0
    private(set) var walkDirectionX: Double = 1.0
    private var bongoUntil: CFAbsoluteTime = 0

    var isWalking: Bool { isStrolling || isChasing || isRoaming }
    func isDancingNow(now: CFAbsoluteTime) -> Bool { danceDuration > 0 && now < danceStartedAt + danceDuration }

    mutating func reset() {
        isDragging = false; dragSamples.removeAll(); dragVx = 0
        lastShakeDir = 0; reversalTimes.removeAll(); dizzyUntil = 0
        liftSpring.snap(to: 0); pendSpring.snap(to: 0); squashSpring.snap(to: 1.0); warmthSpring.snap(to: 0)
        isFlinging = false; flingVx = 0; flingVy = 0
        hasRubAnchor = false; rubReversals = 0; lastRubDir = 0; lastRubAt = 0
        spinDuration = 0; treatDuration = 0; treatCaught = false
        danceDuration = 0; tickleUntil = 0
        isStrolling = false; strollUntil = 0
        isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
        isRoaming = false; roamUntil = 0; lastMoveDeltaX = 0; walkDirectionX = 1.0
        bongoUntil = 0
    }

    mutating func cancelLocomotion() {
        isFlinging = false; flingVx = 0; flingVy = 0
        isStrolling = false; strollUntil = 0
        isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
        isRoaming = false; roamUntil = 0; lastMoveDeltaX = 0
    }

    mutating func clearHover() {
        hasRubAnchor = false; rubReversals = 0; lastRubDir = 0; lastRubAt = 0
        warmthSpring.target = 0
    }

    func isActive(now: CFAbsoluteTime) -> Bool {
        if isDragging || isFlinging || isStrolling || isChasing || isRoaming { return true }
        if now < dizzyUntil || now < bongoUntil || now < tickleUntil { return true }
        if spinDuration > 0 && now < spinStartedAt + spinDuration { return true }
        if treatDuration > 0 && now < treatStartedAt + treatDuration { return true }
        if danceDuration > 0 && now < danceStartedAt + danceDuration { return true }
        if !liftSpring.isSettled || !pendSpring.isSettled || !squashSpring.isSettled || !warmthSpring.isSettled { return true }
        if warmthSpring.value > 0.015 { return true }
        return false
    }

    mutating func beginDrag(pointer: CGPoint, now: CFAbsoluteTime) -> Bool {
        isDragging = true
        isFlinging = false; flingVx = 0; flingVy = 0
        isStrolling = false; strollUntil = 0
        isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0
        isRoaming = false; roamUntil = 0; lastMoveDeltaX = 0
        dragSamples = [DragSample(x: Double(pointer.x), y: Double(pointer.y), t: now)]
        dragVx = 0
        lastShakeX = Double(pointer.x); lastShakeDir = 0; reversalTimes.removeAll()
        squashSpring.impulse(2.6)
        let shouldQuip = (now - lastPickupQuipAt) > 8.0
        if shouldQuip { lastPickupQuipAt = now }
        return shouldQuip
    }

    mutating func updateDrag(pointer: CGPoint, now: CFAbsoluteTime) -> (triggeredDizzy: Bool, emitTrail: Bool) {
        let px = Double(pointer.x), py = Double(pointer.y)
        if let prev = dragSamples.last {
            let dt = max(0.004, now - prev.t)
            let instVx = (px - prev.x) / dt
            let alpha = 1.0 - exp(-dt / 0.045)
            dragVx = max(-2800.0, min(2800.0, dragVx + (instVx - dragVx) * alpha))

            // Shake-to-dizzy horizontal reversal check
            let sdx = px - lastShakeX
            if abs(sdx) >= 6.0 {
                let dir = sdx > 0 ? 1 : -1
                if lastShakeDir != 0 && dir != lastShakeDir && abs(instVx) >= 360.0 {
                    reversalTimes.append(now)
                }
                lastShakeDir = dir
                lastShakeX = px
            }
        }
        dragSamples.append(DragSample(x: px, y: py, t: now))
        while dragSamples.count > 6 || (dragSamples.count > 2 && now - dragSamples[0].t > 0.095) {
            dragSamples.removeFirst()
        }
        reversalTimes.removeAll { now - $0 > 0.70 }

        var triggeredDizzy = false
        if reversalTimes.count >= 4 && (now - lastDizzyAt) > 3.0 {
            reversalTimes.removeAll()
            dizzyStartedAt = now
            dizzyUntil = now + 2.4
            lastDizzyAt = now
            triggeredDizzy = true
        }
        var emitTrail = false
        if abs(dragVx) > 260.0 && (now - lastTrailAt) >= 0.12 {
            lastTrailAt = now
            emitTrail = true
        }
        return (triggeredDizzy, emitTrail)
    }

    mutating func cancelDrag() {
        isDragging = false
        dragSamples.removeAll()
        dragVx = 0
    }

    /// Returns `true` if release speed crossed intentional flick threshold (>=650 pt/s) and entered smooth WWDC18 momentum glide.
    mutating func endDrag(origin: CGPoint, size: NSSize, now: CFAbsoluteTime) -> Bool {
        isDragging = false
        var vx = 0.0, vy = 0.0
        if let last = dragSamples.last, (now - last.t) <= 0.095, let first = dragSamples.first {
            let span = last.t - first.t
            if span >= 0.006 {
                vx = (last.x - first.x) / span
                vy = (last.y - first.y) / span
            }
        }
        dragSamples.removeAll()
        dragVx = 0

        let speed = hypot(vx, vy)
        if speed >= 650.0 {
            // Bounded gentle momentum glide (never violent wall-to-wall pinball!)
            let clamped = min(1150.0, speed * 0.62)
            let scale = clamped / speed
            flingVx = vx * scale
            flingVy = vy * scale
            panelX = Double(origin.x)
            panelY = Double(origin.y)
            panelSize = size
            isFlinging = true
            return true
        }
        // Silky grounded landing squash
        squashSpring.impulse(-2.8)
        return false
    }

    mutating func recordHover(nx: Double, ny: Double, now: CFAbsoluteTime) -> (emitParticle: Bool, affectionBurst: Bool) {
        if (now - lastRubAt) > 0.65 { rubReversals = 0; lastRubDir = 0; hasRubAnchor = false }
        guard abs(nx) <= 0.78, ny >= -0.98, ny <= 0.28 else { return (false, false) }
        if !hasRubAnchor {
            hasRubAnchor = true
            lastRubX = nx
            lastRubAt = now
            return (false, false)
        }
        let dx = nx - lastRubX
        guard abs(dx) >= 0.12 else { return (false, false) }
        let dir = dx > 0 ? 1 : -1
        if lastRubDir != 0 && dir != lastRubDir {
            rubReversals += 1
            warmthSpring.target = min(1.0, warmthSpring.target + 0.24)
            pendSpring.impulse(Float(dir) * 0.45)
        }
        lastRubAt = now
        lastRubDir = dir
        lastRubX = nx

        var emitParticle = false
        var affectionBurst = false
        if warmthSpring.value >= 0.55 && (now - lastRubParticleAt) >= 0.42 {
            lastRubParticleAt = now
            emitParticle = true
        }
        if rubReversals >= 5 && (now - lastRubBurstAt) >= 4.0 {
            lastRubBurstAt = now
            rubReversals = 2
            warmthSpring.target = 1.0
            squashSpring.impulse(-1.8)
            affectionBurst = true
        }
        return (emitParticle, affectionBurst)
    }

    mutating func triggerSpin(now: CFAbsoluteTime) {
        // Grounded 2.5D flourish (anticipation dip -> elastic hop -> cosine pseudo-turn; never upside-down JPEG tumbling!)
        spinStartedAt = now
        spinDuration = 0.76
        squashSpring.impulse(-2.4)
    }

    mutating func triggerDance(now: CFAbsoluteTime) {
        danceStartedAt = now
        danceDuration = 1.68
        squashSpring.impulse(-2.6)
    }

    mutating func triggerTickle(now: CFAbsoluteTime) {
        tickleUntil = max(tickleUntil, now + 0.52)
        squashSpring.impulse(-3.2)
    }

    mutating func triggerScrollImpulse(now: CFAbsoluteTime) {
        guard !isDragging && !isFlinging else { return }
        bongoDir = -bongoDir
        bongoUntil = max(bongoUntil, now + 0.26)
        squashSpring.impulse(-2.1)
        pendSpring.impulse(Float(bongoDir) * 0.42)
    }

    mutating func triggerTossTreat(now: CFAbsoluteTime) {
        treatStartedAt = now
        treatDuration = 0.78
        treatCaught = false
    }

    mutating func triggerPressImpulse() {
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        squashSpring.impulse(-1.1)
    }

    mutating func triggerCadenceImpulse(cadence: Int, hop: Bool, now: CFAbsoluteTime) {
        guard !isDragging && !isFlinging else { return }
        bongoDir = -bongoDir
        let amp = hop ? 2.5 : (cadence >= 3 ? 2.1 : (cadence == 2 ? 1.6 : 1.1))
        bongoUntil = max(bongoUntil, now + (hop ? 0.34 : 0.24))
        squashSpring.impulse(-Float(amp))
        pendSpring.impulse(Float(bongoDir) * Float(hop ? 0.42 : (0.18 + Double(cadence) * 0.08)))
    }

    mutating func triggerBongoImpulse(now: CFAbsoluteTime) {
        guard !isDragging && !isFlinging else { return }
        bongoDir = -bongoDir
        bongoUntil = max(bongoUntil, now + 0.26)
        squashSpring.impulse(-1.75)
        pendSpring.impulse(Float(bongoDir) * 0.34)
    }

    mutating func triggerStroll(origin: CGPoint, size: NSSize, now: CFAbsoluteTime) {
        isFlinging = false; flingVx = 0; flingVy = 0
        isChasing = false; chaseUntil = 0
        isRoaming = false; roamUntil = 0
        panelX = Double(origin.x); panelY = Double(origin.y); panelSize = size
        let vf = Self.visibleFrameContaining(CGPoint(x: panelX + Double(size.width) * 0.5, y: panelY + Double(size.height) * 0.5))
        strollDir = (panelX + Double(size.width) * 0.5 > Double(vf.midX)) ? -1.0 : 1.0
        walkDirectionX = strollDir
        strollStartedAt = now
        strollUntil = now + 3.4
        lastStrollTrailAt = now
        isStrolling = true
    }

    mutating func triggerRoamWalk(origin: CGPoint, size: NSSize, targetX: CGFloat, duration: Double, now: CFAbsoluteTime) {
        isFlinging = false; flingVx = 0; flingVy = 0
        isStrolling = false; strollUntil = 0
        isChasing = false; chaseUntil = 0
        panelX = Double(origin.x); panelY = Double(origin.y); panelSize = size
        roamStartX = panelX
        roamTargetX = Double(targetX)
        walkDirectionX = roamTargetX >= roamStartX ? 1.0 : -1.0
        roamStartedAt = now
        roamUntil = now + max(0.8, duration)
        lastMoveDeltaX = 0
        isRoaming = true
    }

    mutating func triggerChase(origin: CGPoint, size: NSSize, now: CFAbsoluteTime) {
        isFlinging = false; flingVx = 0; flingVy = 0
        isStrolling = false; strollUntil = 0
        isRoaming = false; roamUntil = 0
        panelX = Double(origin.x); panelY = Double(origin.y); panelSize = size
        chaseScreenFrame = Self.visibleFrameContaining(CGPoint(x: panelX + Double(size.width) * 0.5, y: panelY + Double(size.height) * 0.5))
        chaseVx = 0; chaseVy = 0
        chaseUntil = now + 5.0
        lastStrollTrailAt = now
        isChasing = true
    }

    mutating func cancelChase() {
        isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
    }

    mutating func tick(dt: Double, now: CFAbsoluteTime, character: String) -> PetPhysicsStepResult {
        var result = PetPhysicsStepResult()
        let stepDt = min(0.05, max(0.002, dt))
        let fdt = Float(stepDt)
        lastMoveDeltaX = 0

        // Smooth decay of head-pet warmth when pointer stops stroking
        if !isDragging && (now - lastRubAt) > 0.65 {
            warmthSpring.target = 0.0
        }
        warmthSpring.step(dt: fdt)

        liftSpring.target = isDragging ? (character == "joi" ? 2.6 : 4.2) : 0.0
        var targetAngle: Float = isDragging ? Float(max(-0.28, min(0.28, dragVx * 0.00028))) : 0.0
        if isStrolling {
            let p = max(0.0, min(1.0, (now - strollStartedAt) / max(0.1, strollUntil - strollStartedAt)))
            let ease = Float(sin(p * Double.pi))
            targetAngle += Float(strollDir * 0.065) * ease
        } else if isRoaming {
            let p = max(0.0, min(1.0, (now - roamStartedAt) / max(0.1, roamUntil - roamStartedAt)))
            let ease = Float(sin(p * Double.pi))
            targetAngle += Float(walkDirectionX * 0.045) * ease
        } else if isChasing {
            targetAngle += Float(max(-0.18, min(0.18, chaseVx * 0.00048)))
        } else if warmthSpring.value > 0.02 {
            targetAngle += Float(sin(now * 5.6)) * 0.055 * warmthSpring.value
        }
        pendSpring.target = targetAngle
        squashSpring.target = isDragging ? 1.04 : (1.0 - 0.032 * warmthSpring.value)

        liftSpring.step(dt: fdt)
        pendSpring.step(dt: fdt)
        squashSpring.step(dt: fdt)

        // Smooth WWDC18 momentum glide (zero violent gravity slam / wall-to-wall pinball)
        if isFlinging {
            let drag = exp(-5.2 * stepDt)
            flingVx *= drag
            flingVy *= drag
            panelX += flingVx * stepDt
            panelY += flingVy * stepDt

            let center = CGPoint(x: panelX + Double(panelSize.width) * 0.5, y: panelY + Double(panelSize.height) * 0.5)
            let vf = Self.visibleFrameContaining(center)
            let minX = Double(vf.minX), maxX = max(Double(vf.minX), Double(vf.maxX - panelSize.width))
            let minY = Double(vf.minY), maxY = max(Double(vf.minY), Double(vf.maxY - panelSize.height))

            if panelX < minX { panelX = minX; flingVx = abs(flingVx) * 0.18; squashSpring.impulse(-2.2); result.impactSide = -1 }
            else if panelX > maxX { panelX = maxX; flingVx = -abs(flingVx) * 0.18; squashSpring.impulse(-2.2); result.impactSide = 1 }
            if panelY < minY { panelY = minY; flingVy = abs(flingVy) * 0.18; squashSpring.impulse(-2.2); result.impactSide = 2 }
            else if panelY > maxY { panelY = maxY; flingVy = -abs(flingVy) * 0.18; squashSpring.impulse(-2.2); result.impactSide = 3 }

            if hypot(flingVx, flingVy) < 14.0 {
                isFlinging = false; flingVx = 0; flingVy = 0
                squashSpring.impulse(-2.4)
                let snapped = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, pointer: nil, snapEdges: true)
                result.settledOrigin = snapped
            } else {
                result.movedOrigin = CGPoint(x: round(panelX * 2.0) * 0.5, y: round(panelY * 2.0) * 0.5)
            }
        }

        // Manual Desktop Stroll with smooth ease-in-out acceleration & gentle deceleration (zero abrupt stop!)
        if isStrolling {
            let prevX = panelX
            let dur = max(0.1, strollUntil - strollStartedAt)
            let p = max(0.0, min(1.0, (now - strollStartedAt) / dur))
            let ease = sin(p * Double.pi) // 0 -> 1 -> 0 smooth speed bell!
            let baseSpeed: Double = (character == "pup" || character == "tars") ? 118.0 : 98.0
            panelX += strollDir * baseSpeed * ease * stepDt
            let vf = Self.visibleFrameContaining(CGPoint(x: panelX + Double(panelSize.width) * 0.5, y: panelY + Double(panelSize.height) * 0.5))
            let minX = Double(vf.minX + 12), maxX = max(minX, Double(vf.maxX - panelSize.width - 12))
            if panelX <= minX { panelX = minX; strollDir = 1.0; squashSpring.impulse(-1.8) }
            else if panelX >= maxX { panelX = maxX; strollDir = -1.0; squashSpring.impulse(-1.8) }
            walkDirectionX = strollDir
            lastMoveDeltaX = panelX - prevX
            if now >= strollUntil {
                isStrolling = false; strollUntil = 0
                let settled = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, pointer: nil, snapEdges: false)
                result.settledOrigin = settled
            } else {
                result.movedOrigin = CGPoint(x: round(panelX * 2.0) * 0.5, y: round(panelY * 2.0) * 0.5)
            }
        }

        // Autonomous gentle horizontal roam along current bottom/window rail (stride-locked)
        if isRoaming {
            let prevX = panelX
            let dur = max(0.2, roamUntil - roamStartedAt)
            let p = max(0.0, min(1.0, (now - roamStartedAt) / dur))
            let smooth = p * p * (3.0 - 2.0 * p)
            panelX = roamStartX + (roamTargetX - roamStartX) * smooth
            lastMoveDeltaX = panelX - prevX
            if now >= roamUntil {
                isRoaming = false; roamUntil = 0
                panelX = roamTargetX
                result.settledOrigin = CGPoint(x: floor(panelX), y: floor(panelY))
            } else {
                result.movedOrigin = CGPoint(x: round(panelX * 2.0) * 0.5, y: round(panelY * 2.0) * 0.5)
            }
        }

        // Bounded Playful Cursor Chase with smooth arrival deceleration
        if isChasing {
            let prevX = panelX
            let mouse = NSEvent.mouseLocation
            let vf = chaseScreenFrame.width > 0
                ? chaseScreenFrame
                : Self.visibleFrameContaining(CGPoint(x: panelX + Double(panelSize.width) * 0.5, y: panelY + Double(panelSize.height) * 0.5))
            let minX = Double(vf.minX), maxX = max(minX, Double(vf.maxX - panelSize.width))
            let minY = Double(vf.minY), maxY = max(minY, Double(vf.maxY - panelSize.height))
            let targetX = max(minX, min(maxX, Double(mouse.x) - Double(panelSize.width) * 0.5))
            let targetY = max(minY, min(maxY, Double(mouse.y) - Double(panelSize.height) * 0.35))
            let dxM = targetX - panelX
            let dyM = targetY - panelY
            let dist = hypot(dxM, dyM)
            if dist <= 40.0 {
                isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
                squashSpring.impulse(-3.2)
                result.caughtCursor = true
                result.chaseEnded = true
                result.settledOrigin = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, pointer: nil, snapEdges: false)
            } else if now >= chaseUntil {
                isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
                result.chaseEnded = true
                result.settledOrigin = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, pointer: nil, snapEdges: false)
            } else {
                let desiredSpeed = min(340.0, max(70.0, dist * 1.45))
                let tx = (dxM / dist) * desiredSpeed
                let ty = (dyM / dist) * desiredSpeed
                let blend = 1.0 - exp(-stepDt * 7.5)
                chaseVx += (tx - chaseVx) * blend
                chaseVy += (ty - chaseVy) * blend
                panelX = max(minX, min(maxX, panelX + chaseVx * stepDt))
                panelY = max(minY, min(maxY, panelY + chaseVy * stepDt))
                lastMoveDeltaX = panelX - prevX
                if abs(chaseVx) > 8.0 { walkDirectionX = chaseVx >= 0 ? 1.0 : -1.0 }
                result.movedOrigin = CGPoint(x: round(panelX * 2.0) * 0.5, y: round(panelY * 2.0) * 0.5)
            }
        }

        // Treat leap catch beat
        if treatDuration > 0 && !treatCaught && now >= treatStartedAt + treatDuration * 0.66 {
            treatCaught = true
            squashSpring.impulse(-3.0)
            result.caughtTreat = true
        }
        if treatDuration > 0 && now >= treatStartedAt + treatDuration { treatDuration = 0 }
        if spinDuration > 0 && now >= spinStartedAt + spinDuration { spinDuration = 0 }
        if danceDuration > 0 && now >= danceStartedAt + danceDuration { danceDuration = 0 }
        if rubReversals > 0 && (now - lastRubAt) > 0.65 { rubReversals = 0; lastRubDir = 0; hasRubAnchor = false }

        return result
    }

    func pose(now: CFAbsoluteTime, phase: Double, character: String = "pup") -> PetPhysicsPose {
        var out = PetPhysicsPose()
        out.isDragging = isDragging
        out.isAirborne = isFlinging
        out.liftY = CGFloat(max(0, liftSpring.value))
        out.warmth = CGFloat(max(0, min(1, warmthSpring.value)))
        out.isRubbing = out.warmth > 0.22 && !isDragging && !isFlinging

        var angle = Double(pendSpring.value)
        var dx = 0.0, dy = 0.0
        var sy = Double(squashSpring.value)
        var extraScaleX = 1.0

        if isDragging {
            angle += sin(phase * 6.5) * 0.025
        }
        if isStrolling {
            let dur = max(0.1, strollUntil - strollStartedAt)
            let p = max(0.0, min(1.0, (now - strollStartedAt) / dur))
            let env = sin(p * Double.pi)
            let elapsed = max(0.0, now - strollStartedAt)
            switch character {
            case "whale":
                dy -= sin(elapsed * 4.4) * 2.8 * env
                angle += cos(elapsed * 4.4) * 0.045 * env
            case "tars":
                // Dignified Endurance alternating stride tilt (never upside-down ceiling fan!)
                let step = sin(elapsed * 5.2)
                dy -= abs(step) * 2.4 * env
                angle += step * 0.13 * env
            case "joi":
                dy -= (1.8 + sin(elapsed * 3.4) * 0.9) * env
            case "rocky":
                dy -= abs(sin(elapsed * 9.5)) * 2.1 * env
                angle += sin(elapsed * 9.5) * 0.055 * env
            default:
                let freq = character == "pup" ? 9.2 : 7.6
                dy -= abs(sin(elapsed * freq)) * (character == "pup" ? 2.6 : 3.4) * env
                angle += sin(elapsed * freq) * 0.055 * env
            }
        }
        if isChasing {
            dy -= abs(sin(phase * 8.5)) * (character == "joi" ? 1.5 : 2.6)
        }
        if now < bongoUntil {
            let rem = max(0.0, (bongoUntil - now) / 0.26)
            dy -= sin(rem * Double.pi) * 1.9
        }
        if now < dizzyUntil {
            let elapsed = max(0.0, now - dizzyStartedAt)
            let decay = exp(-1.2 * elapsed)
            angle += 0.20 * decay * sin(16.0 * elapsed)
            dx += 1.8 * decay * cos(12.0 * elapsed)
            dy += 0.8 * decay * sin(24.0 * elapsed)
            out.dizzyIntensity = CGFloat(max(0.0, min(1.0, (dizzyUntil - now) / 2.4)))
        }
        if now < tickleUntil {
            let rem = max(0.0, (tickleUntil - now) / 0.52)
            angle += sin(rem * Double.pi * 5.0) * 0.11 * rem
            sy *= 1.0 - sin(rem * Double.pi) * 0.085
        }
        // 4-Beat Grounded Celebration Dance (zero upside-down 360° JPEG spins!)
        if danceDuration > 0 && now < danceStartedAt + danceDuration {
            let p = max(0.0, min(1.0, (now - danceStartedAt) / danceDuration))
            let beat = p * 4.0
            let frac = beat.truncatingRemainder(dividingBy: 1.0)
            let hop = sin(frac * Double.pi)
            let env = sin(p * Double.pi)
            switch character {
            case "whale":
                dx += sin(beat * Double.pi) * 4.0 * env
                dy -= (1.8 + hop * 3.8) * env
                angle += cos(beat * Double.pi) * 0.10 * env
            case "tars":
                let dir = (Int(beat) % 2 == 0 ? 1.0 : -1.0)
                dx += dir * sin(frac * Double.pi) * 3.2 * env
                dy -= hop * 3.2 * env
                angle += dir * sin(frac * Double.pi) * 0.15 * env
            case "joi":
                dx += sin(beat * Double.pi) * 2.8 * env
                dy -= (2.0 + sin(beat * Double.pi * 2.0) * 1.2) * env
                angle += sin(beat * Double.pi) * 0.07 * env
            case "rocky":
                dy -= hop * 4.0 * env
                angle += (Int(beat) % 2 == 0 ? 1.0 : -1.0) * hop * 0.13 * env
            case "golden":
                dx += sin(beat * Double.pi) * 3.4 * env
                dy -= hop * 4.8 * env
                angle += sin(beat * Double.pi) * 0.10 * env
            default:
                dx += sin(beat * Double.pi * 2.0) * 3.0 * env
                dy -= abs(sin(beat * Double.pi * 2.0)) * 4.4 * env
                angle += sin(beat * Double.pi * 2.0) * 0.11 * env
            }
        }
        // Grounded 2.5D Flourish: 70ms anticipation dip -> elastic hop + smooth Y-axis foreshortening (never upside-down!)
        if spinDuration > 0 && now < spinStartedAt + spinDuration {
            let p = max(0.0, min(1.0, (now - spinStartedAt) / spinDuration))
            if p < 0.14 {
                let a = sin((p / 0.14) * Double.pi * 0.5)
                sy *= 1.0 - 0.10 * a
                dy += 1.2 * a
            } else {
                let fp = (p - 0.14) / 0.86
                let hop = sin(fp * Double.pi)
                dy -= hop * 5.2
                angle += sin(fp * Double.pi * 2.0) * 0.12 * hop
                // Subtle 2.5D pseudo-turn cosine dip (clamped >= 0.72 so portrait stays crisp & recognizable)
                extraScaleX = 1.0 - 0.24 * sin(fp * Double.pi)
                sy *= 1.0 + 0.06 * hop
            }
        }
        // Toss treat parabolic arc with smooth fade-in & shrink-into-catch tail (zero mid-air vanish!)
        if treatDuration > 0 && now < treatStartedAt + treatDuration {
            let p = max(0.0, min(1.0, (now - treatStartedAt) / treatDuration))
            if p < 0.76 {
                let tp = min(1.0, p / 0.66)
                out.treatVisible = true
                let fadeIn = min(1.0, p / 0.08)
                let fadeOut = p > 0.62 ? max(0.0, (0.76 - p) / 0.14) : 1.0
                out.treatAlpha = CGFloat(fadeIn * fadeOut)
                out.treatX = CGFloat(8.0 + tp * 24.0)
                out.treatY = CGFloat(14.0 - sin(tp * Double.pi) * 10.0 + tp * 12.0)
                if p > 0.36 && p < 0.66 {
                    let lp = (p - 0.36) / 0.30
                    dy -= sin(lp * Double.pi * 0.5) * 6.5
                    sy *= 1.0 + sin(lp * Double.pi * 0.5) * 0.09
                } else if p >= 0.66 {
                    let lp = (p - 0.66) / 0.34
                    dy -= cos(lp * Double.pi * 0.5) * 6.5
                }
            } else {
                let lp = (p - 0.66) / 0.34
                dy -= cos(lp * Double.pi * 0.5) * 6.5
            }
        }

        let clampedSy = max(0.86, min(1.16, sy))
        let invSx = pow(clampedSy, -0.82) * extraScaleX
        out.dx = CGFloat(dx)
        out.dy = CGFloat(dy - Double(out.liftY))
        out.angle = CGFloat(angle)
        out.scaleY = CGFloat(clampedSy)
        out.scaleX = CGFloat(max(0.68, min(1.18, invSx)))
        let liftFrac = max(0.0, min(1.0, (-Double(out.dy)) / 7.0))
        out.shadowScale = isFlinging ? 0.82 : CGFloat(1.0 - 0.28 * liftFrac)
        out.shadowAlphaScale = isFlinging ? 0.55 : CGFloat(1.0 - 0.48 * liftFrac)
        return out
    }

    private static func visibleFrameContaining(_ point: CGPoint) -> CGRect {
        if let screen = OasisDesktopPetPanel.nearestScreen(for: point) { return screen.visibleFrame }
        return CGRect(x: 0, y: 0, width: 1440, height: 900)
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
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 18.0, count: 4, prism: state.character == "joi", now: now)
            showInteractiveQuip(PetPhysicsQuips.rub(state.character, zh: state.isChinese), duration: 2.4, mood: "happy")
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
