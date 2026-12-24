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
    var dizzyIntensity: CGFloat = 0
    var treatVisible = false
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
}

enum PetPhysicsQuips {
    static func pickup(_ char: String, zh: Bool) -> String {
        switch char {
        case "joi":    return zh ? "投影盘随行中 ✦" : "Emanator tether active. ✦"
        case "rocky":  return zh ? "失重状态！太棒了！" : "Zero-G! Amaze!"
        case "golden": return zh ? "飞高高啦！抱紧我～" : "Airborne buddy!"
        default:       return zh ? "起飞啦！抱紧小白～" : "Wheee! Hold tight!"
        }
    }

    static func dizzy(_ char: String, zh: Bool) -> String {
        switch char {
        case "joi":    return zh ? "全息相位旋转中… ✦" : "Emanator phase spinning… ✦"
        case "rocky":  return zh ? "旋转！一点也不绝妙！" : "Spin! Not amaze!"
        case "golden": return zh ? "哎呀晃晕啦～转圈圈…" : "Whoa, dizzy tail spin!"
        default:       return zh ? "好晕～天旋地转啦…" : "So dizzy… world spinning!"
        }
    }

    static func rub(_ char: String, zh: Bool) -> String {
        switch char {
        case "joi":    return zh ? "触感模拟…好温暖。✦" : "Tactile sync… so warm. ✦"
        case "rocky":  return zh ? "声波共振好舒服！♪" : "Resonance feels amaze! ♪"
        case "golden": return zh ? "耳朵要融化啦～★" : "Melting from ear rubs~ ★"
        default:       return zh ? "呼噜呼噜～再摸摸！♥" : "Purr purr~ more pets! ♥"
        }
    }

    static func treat(_ char: String, zh: Bool) -> String {
        switch char {
        case "joi":    return zh ? "捕获光棱脉冲！✦" : "Captured light prism! ✦"
        case "rocky":  return zh ? "绝妙的能量块！♪" : "Amaze energy snack! ♪"
        case "golden": return zh ? "稳稳接住小零食！★" : "Nice catch! Yum! ★"
        default:       return zh ? "啊呜！接住骨头啦！♥" : "Nom! Caught the treat! ♥"
        }
    }

    static func spin(_ char: String, zh: Bool) -> String {
        switch char {
        case "joi":    return zh ? "全息 360° 折射！✦" : "360° hologram refraction! ✦"
        case "rocky":  return zh ? "厄里迪亚旋转舞！♬" : "Eridian spin dance! ♬"
        case "golden": return zh ? "看我原地转圈圈！★" : "Watch me spin! ★"
        default:       return zh ? "转圈圈开心起飞！♥" : "Happy spinny zoomies! ♥"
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

    // Secondary springs (canvas 64x64 space)
    private var liftY: Double = 0
    private var liftVel: Double = 0
    private var pendAngle: Double = 0
    private var pendVel: Double = 0
    private var squashY: Double = 1.0
    private var squashVel: Double = 0

    // Ballistic throw state (screen pt space, +y UP)
    private(set) var isFlinging = false
    private var panelX: Double = 0
    private var panelY: Double = 0
    private var panelSize = NSSize.zero
    private var flingVx: Double = 0
    private var flingVy: Double = 0

    // Hover head-rub state
    private var lastRubX: Double = 0
    private var lastRubDir: Int = 0
    private var rubReversals: Int = 0
    private var lastRubAt: CFAbsoluteTime = 0
    private var lastRubBurstAt: CFAbsoluteTime = 0
    private var lastRubParticleAt: CFAbsoluteTime = 0

    // Quick play animations
    private var spinStartedAt: CFAbsoluteTime = 0
    private var spinDuration: CFAbsoluteTime = 0
    private var treatStartedAt: CFAbsoluteTime = 0
    private var treatDuration: CFAbsoluteTime = 0
    private var treatCaught = false

    mutating func reset() {
        isDragging = false; dragSamples.removeAll(); dragVx = 0
        lastShakeDir = 0; reversalTimes.removeAll(); dizzyUntil = 0
        liftY = 0; liftVel = 0; pendAngle = 0; pendVel = 0; squashY = 1.0; squashVel = 0
        isFlinging = false; flingVx = 0; flingVy = 0
        rubReversals = 0; lastRubDir = 0; lastRubAt = 0
        spinDuration = 0; treatDuration = 0; treatCaught = false
    }

    mutating func clearHover() {
        rubReversals = 0; lastRubDir = 0; lastRubAt = 0
    }

    func isActive(now: CFAbsoluteTime) -> Bool {
        if isDragging || isFlinging { return true }
        if now < dizzyUntil { return true }
        if spinDuration > 0 && now < spinStartedAt + spinDuration { return true }
        if treatDuration > 0 && now < treatStartedAt + treatDuration { return true }
        if rubReversals >= 2 && (now - lastRubAt) < 0.48 { return true }
        if liftY > 0.08 || abs(liftVel) > 0.25 { return true }
        if abs(pendAngle) > 0.008 || abs(pendVel) > 0.04 { return true }
        if abs(squashY - 1.0) > 0.008 || abs(squashVel) > 0.04 { return true }
        return false
    }

    mutating func beginDrag(pointer: CGPoint, now: CFAbsoluteTime) -> Bool {
        isDragging = true
        isFlinging = false; flingVx = 0; flingVy = 0
        dragSamples = [DragSample(x: Double(pointer.x), y: Double(pointer.y), t: now)]
        dragVx = 0
        lastShakeX = Double(pointer.x); lastShakeDir = 0; reversalTimes.removeAll()
        squashVel += 4.2
        let shouldQuip = (now - lastPickupQuipAt) > 6.0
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

    /// Returns `true` if release speed crossed threshold and entered ballistic fling.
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
        if speed >= 220.0 {
            let clamped = min(2400.0, speed)
            let scale = clamped / speed
            flingVx = vx * scale
            flingVy = vy * scale
            panelX = Double(origin.x)
            panelY = Double(origin.y)
            panelSize = size
            isFlinging = true
            return true
        }
        // Gentle drop settle with tactile squash
        squashVel -= 3.6
        return false
    }

    mutating func recordHover(nx: Double, ny: Double, now: CFAbsoluteTime) -> (emitParticle: Bool, affectionBurst: Bool) {
        if (now - lastRubAt) > 0.45 { rubReversals = 0; lastRubDir = 0 }
        guard abs(nx) <= 0.74, ny >= -0.98, ny <= 0.16 else { return (false, false) }
        if lastRubDir == 0 && rubReversals == 0 {
            lastRubX = nx; lastRubAt = now; return (false, false)
        }
        let dx = nx - lastRubX
        guard abs(dx) >= 0.14 else { return (false, false) }
        let dir = dx > 0 ? 1 : -1
        if lastRubDir != 0 && dir != lastRubDir {
            rubReversals += 1
            lastRubAt = now
        }
        lastRubDir = dir
        lastRubX = nx

        var emitParticle = false
        var affectionBurst = false
        if rubReversals >= 2 && (now - lastRubParticleAt) >= 0.22 {
            lastRubParticleAt = now
            emitParticle = true
        }
        if rubReversals >= 5 && (now - lastRubBurstAt) >= 3.5 {
            lastRubBurstAt = now
            rubReversals = 2
            affectionBurst = true
        }
        return (emitParticle, affectionBurst)
    }

    mutating func triggerSpin(now: CFAbsoluteTime) {
        spinStartedAt = now
        spinDuration = 0.68
        squashVel += 3.8
    }

    mutating func triggerTossTreat(now: CFAbsoluteTime) {
        treatStartedAt = now
        treatDuration = 0.72
        treatCaught = false
    }

    mutating func tick(dt: Double, now: CFAbsoluteTime, character: String) -> PetPhysicsStepResult {
        var result = PetPhysicsStepResult()
        let subSteps = 2
        let subDt = min(0.05, max(0.004, dt)) / Double(subSteps)
        let targetLift = isDragging ? (character == "joi" ? 2.8 : 4.5) : 0.0
        let targetAngle = isDragging ? max(-0.34, min(0.34, dragVx * 0.00032)) : 0.0
        let targetSquashY = isDragging ? 1.05 : 1.0

        for _ in 0..<subSteps {
            // Pickup lift spring (omega=20, zeta=0.62)
            let liftAcc = 400.0 * (targetLift - liftY) - 24.8 * liftVel
            liftVel += liftAcc * subDt
            liftY = max(0.0, liftY + liftVel * subDt)

            // Pendulum sway spring (omega=14, zeta=0.42)
            let pAcc = 196.0 * (targetAngle - pendAngle) - 11.76 * pendVel
            pendVel += pAcc * subDt
            pendAngle = max(-0.42, min(0.42, pendAngle + pendVel * subDt))

            // Squash & stretch spring (omega=22, zeta=0.52)
            let sAcc = 484.0 * (targetSquashY - squashY) - 22.88 * squashVel
            squashVel += sAcc * subDt
            squashY = max(0.72, min(1.24, squashY + squashVel * subDt))

            // Ballistic throw integration across NSScreen.visibleFrame
            if isFlinging {
                flingVx *= exp(-1.55 * subDt)
                flingVy += -2100.0 * subDt
                flingVy = max(-2500.0, min(2200.0, flingVy))
                panelX += flingVx * subDt
                panelY += flingVy * subDt

                let center = CGPoint(x: panelX + Double(panelSize.width) * 0.5, y: panelY + Double(panelSize.height) * 0.5)
                let vf = Self.visibleFrameContaining(center)
                let minX = Double(vf.minX), maxX = max(Double(vf.minX), Double(vf.maxX - panelSize.width))
                let minY = Double(vf.minY), maxY = max(Double(vf.minY), Double(vf.maxY - panelSize.height))

                if panelX < minX {
                    panelX = minX; flingVx = abs(flingVx) * 0.62; squashVel += 4.8; result.impactSide = -1
                } else if panelX > maxX {
                    panelX = maxX; flingVx = -abs(flingVx) * 0.62; squashVel += 4.8; result.impactSide = 1
                }
                if panelY > maxY {
                    panelY = maxY; flingVy = -abs(flingVy) * 0.52; squashVel -= 4.0; result.impactSide = 3
                } else if panelY <= minY {
                    let impactSpeed = abs(flingVy)
                    panelY = minY
                    if impactSpeed >= 95.0 {
                        flingVy = impactSpeed * 0.54
                        flingVx *= 0.76
                        let imp = min(1.0, max(0.14, impactSpeed / 1200.0))
                        squashY = 1.0 - 0.26 * imp
                        squashVel = -1.2 * imp
                        result.impactSide = 2
                    } else {
                        flingVy = 0
                        flingVx *= exp(-9.5 * subDt)
                    }
                }
                if abs(flingVx) < 18.0 && abs(flingVy) < 18.0 && panelY <= minY + 1.0 {
                    isFlinging = false; flingVx = 0; flingVy = 0
                    let snapped = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, pointer: nil, snapEdges: true)
                    result.settledOrigin = snapped
                } else {
                    result.movedOrigin = CGPoint(x: floor(panelX), y: floor(panelY))
                }
            }
        }

        // Treat leap catch beat
        if treatDuration > 0 && !treatCaught && now >= treatStartedAt + treatDuration * 0.66 {
            treatCaught = true
            squashVel -= 4.4
            result.caughtTreat = true
        }
        if treatDuration > 0 && now >= treatStartedAt + treatDuration { treatDuration = 0 }
        if spinDuration > 0 && now >= spinStartedAt + spinDuration { spinDuration = 0 }
        if rubReversals > 0 && (now - lastRubAt) > 0.48 { rubReversals = 0; lastRubDir = 0 }

        return result
    }

    func pose(now: CFAbsoluteTime, phase: Double) -> PetPhysicsPose {
        var out = PetPhysicsPose()
        out.isDragging = isDragging
        out.isAirborne = isFlinging
        out.liftY = CGFloat(liftY)
        var angle = pendAngle
        var dx = 0.0, dy = 0.0
        var sy = squashY

        if isDragging {
            angle += sin(phase * 9.0) * 0.035
        }
        if isFlinging {
            angle += max(-0.28, min(0.28, flingVx * 0.00018))
            sy = max(0.84, min(1.18, sy + min(0.14, abs(flingVy) / 4200.0)))
        }
        // Dizzy spiral wobble
        if now < dizzyUntil {
            let elapsed = max(0.0, now - dizzyStartedAt)
            let decay = exp(-1.1 * elapsed)
            angle += 0.24 * decay * sin(18.0 * elapsed)
            dx += 2.3 * decay * cos(14.0 * elapsed)
            dy += 1.0 * decay * sin(28.0 * elapsed)
            out.dizzyIntensity = CGFloat(max(0.0, min(1.0, (dizzyUntil - now) / 2.4)))
        }
        // Hover head-rub purr sway
        if rubReversals >= 2 && (now - lastRubAt) < 0.48 && !isDragging && !isFlinging {
            out.isRubbing = true
            angle += sin(phase * 14.0) * 0.072
            sy *= 0.96 + abs(sin(phase * 14.0)) * 0.035
        }
        // Spin flourish (smooth eased 360-degree spin + hop; pivots around center with safe scale)
        if spinDuration > 0 && now < spinStartedAt + spinDuration {
            let p = max(0.0, min(1.0, (now - spinStartedAt) / spinDuration))
            let ease = 1.0 - pow(1.0 - p, 3.0)
            out.isSpinning = true
            angle += ease * Double.pi * 2.0
            dy -= sin(p * Double.pi) * 4.0
        }
        // Toss treat parabolic arc + leap catch
        if treatDuration > 0 && now < treatStartedAt + treatDuration {
            let p = max(0.0, min(1.0, (now - treatStartedAt) / treatDuration))
            if p < 0.66 {
                let tp = p / 0.66
                out.treatVisible = true
                out.treatX = CGFloat(8.0 + tp * 24.0)
                out.treatY = CGFloat(14.0 - sin(tp * Double.pi) * 10.0 + tp * 12.0)
                if p > 0.36 {
                    let lp = (p - 0.36) / 0.30
                    dy -= sin(lp * Double.pi * 0.5) * 7.5
                    sy *= 1.0 + sin(lp * Double.pi * 0.5) * 0.11
                }
            } else {
                let lp = (p - 0.66) / 0.34
                dy -= cos(lp * Double.pi * 0.5) * 7.5
            }
        }

        let clampedSy = max(0.72, min(1.24, sy))
        out.dx = CGFloat(dx)
        out.dy = CGFloat(dy - liftY)
        out.angle = CGFloat(angle)
        out.scaleY = CGFloat(clampedSy)
        out.scaleX = CGFloat(1.0 / clampedSy)
        let liftFrac = max(0.0, min(1.0, (-Double(out.dy)) / 7.0))
        out.shadowScale = isFlinging ? 0.55 : CGFloat(1.0 - 0.34 * liftFrac)
        out.shadowAlphaScale = isFlinging ? 0.25 : CGFloat(1.0 - 0.56 * liftFrac)
        return out
    }

    private static func visibleFrameContaining(_ point: CGPoint) -> CGRect {
        let screens = NSScreen.screens
        if let hit = screens.first(where: { $0.frame.contains(point) }) { return hit.visibleFrame }
        return screens.first?.visibleFrame ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
    }
}

// MARK: - OasisDesktopPetPanel Physics & Quick-Play Extension

extension OasisDesktopPetPanel {
    func cancelMorphShowItems() {
        morphShowEpoch &+= 1
        for item in morphShowItems { item.cancel() }
        morphShowItems.removeAll()
    }

    private func showInteractiveQuip(_ text: String, duration: Double, mood: String? = nil) {
        let now = CFAbsoluteTimeGetCurrent()
        isAutoSleeping = false
        idleAwakeSince = now
        cancelSleepWorkItem()
        if state.showSpeechBubble {
            activeQuip = text
            bubbleUntil = max(bubbleUntil, now + duration)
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
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 18.0, count: 4, prism: state.character == "joi", now: now)
            showInteractiveQuip(PetPhysicsQuips.rub(state.character, zh: state.isChinese), duration: 2.4, mood: "happy")
            emitPetAction(["action": "poke", "combo": false, "streak": 2])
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
            showInteractiveQuip(PetPhysicsQuips.treat(state.character, zh: state.isChinese), duration: 2.4, mood: "happy")
            emitPetAction(["action": "poke", "combo": true, "streak": 3])
        }
        if let settled = step.settledOrigin {
            setPanelOriginForPhysics(settled)
            persistDragOrigin(settled)
        }
    }

    func handleQuickPlay(_ actionId: String) {
        guard state.effectiveVisible else { return }
        let now = CFAbsoluteTimeGetCurrent()
        cancelMorphShowItems()
        switch actionId {
        case "toss_treat":
            physicsState.triggerTossTreat(now: now)
            renderCurrentFrame()
            reconcileTimers()
        case "spin_flourish":
            physicsState.triggerSpin(now: now)
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 28.0, count: 5, prism: true, now: now)
            showInteractiveQuip(PetPhysicsQuips.spin(state.character, zh: state.isChinese), duration: 2.2, mood: "happy")
            emitPetAction(["action": "poke", "combo": false, "streak": 2])
            renderCurrentFrame()
            reconcileTimers()
        case "hologram_morph":
            let pool: [String] = state.character == "joi"
                ? ["billboard", "cyber", "rain", "noir", "domestic", "coat", "sync"]
                : (state.character == "rocky" ? [] : ["royal", "knight", "holiday", "duo"])
            guard !pool.isEmpty else { handleQuickPlay("spin_flourish"); return }
            let epoch = morphShowEpoch
            let origStyle = state.style
            let picks = Array(pool.shuffled().prefix(3))
            for (idx, st) in picks.enumerated() {
                let w = DispatchWorkItem { [weak self] in
                    guard let self, self.morphShowEpoch == epoch, self.state.effectiveVisible else { return }
                    self.state.style = st
                    self.fxState.spawnImpactBurst(character: self.state.character, originX: 32.0, originY: 30.0, count: 3, prism: true, now: CFAbsoluteTimeGetCurrent())
                    self.renderCurrentFrame()
                    self.reconcileTimers()
                }
                morphShowItems.append(w)
                DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(idx * 480), execute: w)
            }
            let restore = DispatchWorkItem { [weak self] in
                guard let self, self.morphShowEpoch == epoch, self.state.effectiveVisible else { return }
                self.state.style = origStyle
                self.renderCurrentFrame()
                self.reconcileTimers()
            }
            morphShowItems.append(restore)
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(picks.count * 480 + 180), execute: restore)
            emitPetAction(["action": "poke", "combo": true, "streak": 6])
        case "amaze_chord":
            fxState.spawnImpactBurst(character: state.character, originX: 32.0, originY: 22.0, count: 6, prism: true, now: now)
            showInteractiveQuip(PetQuipBook.comboQuip(character: state.character, isChinese: state.isChinese), duration: 2.6, mood: "happy")
            emitPetAction(["action": "poke", "combo": true, "streak": 10])
            renderCurrentFrame()
            reconcileTimers()
        default:
            break
        }
    }

    func handleDragStarted(pointer: CGPoint) {
        cancelSingleClickWorkItem()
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

    func handleDragFinished(origin: CGPoint, size: NSSize) -> Bool {
        isDraggingPanel = false
        guard state.effectiveVisible else { return false }
        let flung = physicsState.endDrag(origin: origin, size: size, now: CFAbsoluteTimeGetCurrent())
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
        syncLockedState { $0.anchor = "custom"; $0.x = rx; $0.y = ry }
        emitPetAction(["action": "moved", "x": rx, "y": ry, "anchor": "custom"])
    }
}
