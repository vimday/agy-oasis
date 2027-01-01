import AppKit
import CoreGraphics
import Foundation

// Dragging, momentum, touch and play share a single display tick.
// PetGaitClock handles walking and playback of the optional frame sequences.

struct PetPhysicsStepResult {
    var movedOrigin: CGPoint? = nil
    var settledOrigin: CGPoint? = nil
    var impactSide: Int = 0         // -1 left wall, 1 right wall, 2 floor, 3 ceiling
    var landingImpact: Float = 0    // 0..1 when fling settles into grounded landing
    var landingDirX: Float = 0      // -1..+1 horizontal momentum direction at landing
    var caughtTreat = false
    var caughtCursor = false
    var chaseEnded = false
    var dizzyRecovered = false
}

struct PetPhysicsState {
    private struct DragSample { let x: Double; let y: Double; let t: CFAbsoluteTime }

    // Drag, pickup & shake-to-dizzy state
    private(set) var isDragging = false
    private var dragWalk: PetDragWalk?
    private(set) var isLifted = false
    private var dragSamples: [DragSample] = []
    private var dragVx: Double = 0, dragAx: Double = 0
    private var lastTrailAt: CFAbsoluteTime = 0, lastPickupQuipAt: CFAbsoluteTime = 0
    private var lastShakeX: Double = 0, lastShakeDir: Int = 0
    private var reversalTimes: [CFAbsoluteTime] = []
    private var dizzyStartedAt: CFAbsoluteTime = 0, lastDizzyAt: CFAbsoluteTime = 0
    private(set) var dizzyUntil: CFAbsoluteTime = 0

    // Closed-form analytical secondary springs (identical silky feel at 60Hz & 120Hz ProMotion)
    private var liftSpring = Spring1D(omega: 18.0, zeta: 0.72)
    private var pendSpring = Spring1D(omega: 13.0, zeta: 0.56)
    private var squashSpring = Spring1D(value: 1.0, target: 1.0, omega: 20.0, zeta: 0.62)
    private var warmthSpring = Spring1D.smooth(duration: 0.56, initial: 0)
    private var squeezeSpring = Spring1D.smooth(duration: 0.32, initial: 0)
    private var flowEnergySpring = Spring1D.smooth(duration: 0.32, initial: 0)
    private var lastCadenceAt: CFAbsoluteTime = 0
    private var flowBeatSign: Float = 1.0
    private(set) var isSqueezing = false
    private var dizzyRecoveryPending = false
    private(set) var gait = PetGaitClock()
    var walkStridePhase: Float { gait.phase }
    mutating func holdWalkGuide(_ held: Bool) { gait.repeatWhileGuided = held }
    var walkFrame: PetAtlasFrameSlice? { isWalking ? gait.frame(facing: walkDirectionX) : nil }

    // Smooth WWDC18 momentum glide & head-petting warmth state
    private(set) var isFlinging = false
    private var panelX: Double = 0, panelY: Double = 0, panelSize = NSSize.zero
    private var flingVx: Double = 0, flingVy: Double = 0
    private var hasRubAnchor = false
    private var lastRubX: Double = 0, lastRubDir: Int = 0, rubReversals: Int = 0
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
    private(set) var continuousWalk = false
    private var strollStartedAt: CFAbsoluteTime = 0
    private var strollUntil: CFAbsoluteTime = 0
    private var strollDir: Double = -1.0
    private(set) var isChasing = false
    private var chaseUntil: CFAbsoluteTime = 0
    private var chaseVx: Double = 0
    private var chaseVy: Double = 0
    private var chaseScreenFrame: CGRect = .zero
    private var strollScreenFrame: CGRect = .zero
    private(set) var isRoaming = false
    private var roamStartX: Double = 0
    private var roamTargetX: Double = 0
    private var roamStartedAt: CFAbsoluteTime = 0
    private var roamUntil: CFAbsoluteTime = 0
    private var guideVelocity: Double?
    private(set) var lastMoveDeltaX: Double = 0
    private(set) var walkDirectionX: Double = 1.0
    private var bongoUntil: CFAbsoluteTime = 0

    var isWalking: Bool { isStrolling || isChasing || isRoaming || dragWalk?.active == true }
    func isDancingNow(now: CFAbsoluteTime) -> Bool { danceDuration > 0 && now < danceStartedAt + danceDuration }
    func danceProgress(now: CFAbsoluteTime) -> Float {
        guard isDancingNow(now: now) else { return 0 }
        return Float(max(0, min(1, (now - danceStartedAt) / danceDuration)))
    }
    func isCatchingTreat(now: CFAbsoluteTime) -> Bool {
        treatDuration > 0 && now < treatStartedAt + treatDuration
    }

    mutating func reset() {
        cancelDrag()
        lastShakeDir = 0; reversalTimes.removeAll(); dizzyUntil = 0
        liftSpring.snap(to: 0); pendSpring.snap(to: 0); squashSpring.snap(to: 1.0); warmthSpring.snap(to: 0)
        squeezeSpring.snap(to: 0); flowEnergySpring.snap(to: 0); lastCadenceAt = 0; flowBeatSign = 1.0
        isSqueezing = false; dizzyRecoveryPending = false; gait = PetGaitClock()
        isFlinging = false; flingVx = 0; flingVy = 0
        hasRubAnchor = false; rubReversals = 0; lastRubDir = 0; lastRubAt = 0
        spinDuration = 0; treatDuration = 0; treatCaught = false
        danceDuration = 0; tickleUntil = 0
        isStrolling = false; continuousWalk = false; strollUntil = 0; strollScreenFrame = .zero; strollScreenFrame = .zero
        isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
        isRoaming = false; roamUntil = 0; lastMoveDeltaX = 0; walkDirectionX = 1.0
        bongoUntil = 0
    }

    mutating func cancelLocomotion(resetGait: Bool = false) {
        // An outfit switch invalidates the old clip and approach scale even
        // when a walk is already settling. Ordinary stops keep their easing.
        if dragWalk != nil || resetGait { dragWalk = nil; gait = PetGaitClock() }
        isFlinging = false; flingVx = 0; flingVy = 0
        isStrolling = false; continuousWalk = false; strollUntil = 0; strollScreenFrame = .zero
        isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
        isRoaming = false; roamUntil = 0; lastMoveDeltaX = 0; gait.repeatWhileGuided = false
    }

    mutating func clearHover() {
        hasRubAnchor = false; rubReversals = 0; lastRubDir = 0; lastRubAt = 0
        warmthSpring.target = 0
    }

    func isActive(now: CFAbsoluteTime) -> Bool {
        if isDragging || isFlinging || isWalking || gait.amount > 0 || gait.proximity > 0 { return true }
        if now < dizzyUntil || now < bongoUntil || now < tickleUntil { return true }
        if spinDuration > 0 && now < spinStartedAt + spinDuration { return true }
        if treatDuration > 0 && now < treatStartedAt + treatDuration { return true }
        if danceDuration > 0 && now < danceStartedAt + danceDuration { return true }
        if !liftSpring.isSettled || !pendSpring.isSettled || !squashSpring.isSettled || !warmthSpring.isSettled || !squeezeSpring.isSettled || !flowEnergySpring.isSettled { return true }
        if warmthSpring.value > 0.015 || squeezeSpring.value > 0.015 || flowEnergySpring.value > 0.015 || isSqueezing || dizzyRecoveryPending { return true }
        return false
    }

    mutating func beginDrag(pointer: CGPoint, origin: CGPoint, character: String, pose: String,
                            wakeEnd: Double, reduceMotion: Bool, now: CFAbsoluteTime) -> Bool {
        cancelLocomotion()
        isDragging = true
        gait = PetGaitClock()
        // Moving the seated Golden is a pickup, not a request to stand.
        // Explicit strolls and user-authored walk sheets remain available.
        let seated = character == "golden" && !reduceMotion && PetWalkClip.load(character)?.bundled == true
        if !reduceMotion && !seated && gait.startDrag(character, pose: pose) {
            dragWalk = PetDragWalk(origin: origin, wakeEnd: wakeEnd)
            liftSpring.snap(to: 0)
            pendSpring.snap(to: 0)
            squashSpring.snap(to: 1)
            clearHover()
            warmthSpring.snap(to: 0)
        }
        dragSamples = [DragSample(x: Double(pointer.x), y: Double(pointer.y), t: now)]
        dragVx = 0; dragAx = 0
        lastShakeX = Double(pointer.x); lastShakeDir = 0; reversalTimes.removeAll()
        isLifted = dragWalk == nil && !seated && !reduceMotion && now >= wakeEnd
        guard isLifted else { return false }
        squashSpring.impulse(-1.35) // 50ms grasp anticipation compression before lift!
        let shouldQuip = (now - lastPickupQuipAt) > 8.0
        if shouldQuip { lastPickupQuipAt = now }
        return shouldQuip
    }

    mutating func updateDrag(pointer: CGPoint, origin: CGPoint, now: CFAbsoluteTime) -> (triggeredDizzy: Bool, emitTrail: Bool) {
        dragWalk?.sample(origin: origin, now: now)
        if let dragWalk { walkDirectionX = dragWalk.facing }
        let px = Double(pointer.x), py = Double(pointer.y)
        if let prev = dragSamples.last {
            let dt = max(0.004, now - prev.t)
            let instVx = (px - prev.x) / dt
            let alpha = 1.0 - exp(-dt / 0.045)
            let prevVx = dragVx
            dragVx = max(-2800.0, min(2800.0, dragVx + (instVx - dragVx) * alpha))
            dragAx = max(-9000.0, min(9000.0, (dragVx - prevVx) / dt))

            // Shake-to-dizzy horizontal reversal check (only when physically lifted, never during planted drag-walk)
            if isLifted {
                let sdx = px - lastShakeX
                if abs(sdx) >= 6.0 {
                    let dir = sdx > 0 ? 1 : -1
                    if lastShakeDir != 0 && dir != lastShakeDir && abs(instVx) >= 360.0 { reversalTimes.append(now) }
                    lastShakeDir = dir; lastShakeX = px
                }
            }
        }
        dragSamples.append(DragSample(x: px, y: py, t: now))
        while dragSamples.count > 6 || (dragSamples.count > 2 && now - dragSamples[0].t > 0.095) {
            dragSamples.removeFirst()
        }
        reversalTimes.removeAll { now - $0 > 0.70 }

        var triggeredDizzy = false
        if isLifted && reversalTimes.count >= 4 && (now - lastDizzyAt) > 3.0 {
            reversalTimes.removeAll()
            dizzyStartedAt = now
            dizzyUntil = now + 2.4
            dizzyRecoveryPending = true
            lastDizzyAt = now
            triggeredDizzy = true
        }
        var emitTrail = false
        if isLifted && abs(dragVx) > 260.0 && (now - lastTrailAt) >= 0.12 {
            lastTrailAt = now
            emitTrail = true
        }
        return (triggeredDizzy, emitTrail)
    }

    mutating func cancelDrag() {
        if dragWalk != nil { dragWalk = nil; gait = PetGaitClock() }
        isLifted = false
        isDragging = false
        dragSamples.removeAll()
        dragVx = 0; dragAx = 0
    }

    /// Returns fling status plus normalized release speed & horizontal momentum direction for landing whip-back.
    mutating func endDrag(origin: CGPoint, size: NSSize, character: String = "pup", now: CFAbsoluteTime) -> (flung: Bool, impactNorm: Float, dirX: Float) {
        isDragging = false
        if !isLifted {
            // A planted actor should not slide past the pointer on release.
            if dragWalk?.active != true { dragWalk = nil; gait = PetGaitClock() }
            dragSamples.removeAll()
            dragVx = 0; dragAx = 0
            return (false, 0, 0)
        }
        isLifted = false
        var vx = 0.0, vy = 0.0
        if let last = dragSamples.last, (now - last.t) <= 0.095, let first = dragSamples.first {
            let span = last.t - first.t
            if span >= 0.006 {
                vx = (last.x - first.x) / span
                vy = (last.y - first.y) / span
            }
        }
        let prevDragVx = dragVx
        dragSamples.removeAll()
        dragVx = 0; dragAx = 0

        let speed = hypot(vx, vy)
        let dirX: Float = Float(max(-1.0, min(1.0, (abs(vx) > 20 ? vx : prevDragVx) / 420.0)))
        if speed >= 650.0 && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            let clamped = min(1150.0, speed * 0.62)
            let scale = clamped / speed
            flingVx = vx * scale
            flingVy = vy * scale
            panelX = Double(origin.x)
            panelY = Double(origin.y)
            panelSize = size
            isFlinging = true
            return (true, 1.0, dirX)
        }
        let impactNorm = Float(max(0.38, min(1.0, speed / 580.0)))
        let massMul: Float = character == "tars" ? 0.35 : (character == "joi" ? 0.48 : (character == "rocky" ? 0.52 : (character == "whale" ? 1.08 : 1.0)))
        squashSpring.impulse(-2.25 * massMul * impactNorm)
        return (false, impactNorm, dirX)
    }

    mutating func recordHover(nx: Double, ny: Double, now: CFAbsoluteTime, nyRange: ClosedRange<Double> = (-0.98)...(0.28)) -> (emitParticle: Bool, affectionBurst: Bool) {
        if (now - lastRubAt) > 0.72 { rubReversals = 0; lastRubDir = 0; hasRubAnchor = false }
        guard abs(nx) <= 0.80, nyRange.contains(ny) else { return (false, false) }
        if !hasRubAnchor {
            hasRubAnchor = true
            lastRubX = nx
            lastRubAt = now
            return (false, false)
        }
        let dx = nx - lastRubX
        guard abs(dx) >= 0.055 else { return (false, false) }
        let dir = dx > 0 ? 1 : -1
        // Dual-input accumulation: gentle single-direction strokes AND playful back-and-forth reversals!
        warmthSpring.target = min(1.0, warmthSpring.target + Float(min(0.14, abs(dx) * 0.42)))
        if lastRubDir != 0 && dir != lastRubDir {
            rubReversals += 1
            warmthSpring.target = min(1.0, warmthSpring.target + 0.18)
            pendSpring.impulse(Float(dir) * 0.42)
        }
        lastRubAt = now
        lastRubDir = dir
        lastRubX = nx

        var emitParticle = false
        var affectionBurst = false
        if warmthSpring.value >= 0.48 && (now - lastRubParticleAt) >= 0.42 {
            lastRubParticleAt = now
            emitParticle = true
        }
        if (rubReversals >= 4 || warmthSpring.value >= 0.88) && (now - lastRubBurstAt) >= 4.0 {
            lastRubBurstAt = now
            rubReversals = 2
            warmthSpring.target = 1.0
            squashSpring.impulse(-1.6)
            affectionBurst = true
        }
        return (emitParticle, affectionBurst)
    }

    mutating func triggerSpin(now: CFAbsoluteTime) { spinStartedAt = now; spinDuration = 0.76; squashSpring.impulse(-2.4) }
    mutating func triggerDance(now: CFAbsoluteTime) { danceStartedAt = now; danceDuration = 1.68; squashSpring.impulse(-2.6) }
    mutating func triggerTickle(now: CFAbsoluteTime) { tickleUntil = max(tickleUntil, now + 0.52); squashSpring.impulse(-3.2) }
    mutating func triggerTossTreat(now: CFAbsoluteTime) { treatStartedAt = now; treatDuration = 0.78; treatCaught = false }
    mutating func triggerScrollImpulse(now: CFAbsoluteTime) {
        guard !isDragging && !isFlinging else { return }
        bongoDir = -bongoDir; bongoUntil = max(bongoUntil, now + 0.26)
        squashSpring.impulse(-2.1); pendSpring.impulse(Float(bongoDir) * 0.42)
    }
    mutating func triggerPressImpulse() {
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        squashSpring.impulse(-1.1)
    }

    mutating func setLongSqueeze(_ active: Bool) {
        isSqueezing = active; squeezeSpring.target = active ? 1.0 : 0.0
        if !active { squashSpring.impulse(1.6) }
    }

    mutating func triggerCadenceImpulse(cadence: Int, hop: Bool, character: String = "pup", now: CFAbsoluteTime) {
        guard !isDragging && !isFlinging else { return }
        bongoDir = -bongoDir
        flowBeatSign = Float(bongoDir)
        lastCadenceAt = now
        let norm = Float(max(0.22, min(1.0, Double(max(1, cadence)) / 9.0)))
        flowEnergySpring.target = max(flowEnergySpring.target, hop ? 0.92 : norm)
        bongoUntil = max(bongoUntil, now + (hop ? 0.34 : 0.24))
        // Material-honest typing resonance: no rubber squash on photorealistic Joi or rigid Rocky/TARS!
        let softChar = (character != "joi" && character != "rocky" && character != "tars")
        if softChar {
            let amp = hop ? 2.2 : (1.0 + Double(norm) * 1.1)
            squashSpring.impulse(-Float(amp))
            pendSpring.impulse(flowBeatSign * Float(hop ? 0.38 : (0.16 + Double(norm) * 0.20)))
        }
    }

    mutating func triggerBongoImpulse(now: CFAbsoluteTime) {
        guard !isDragging && !isFlinging else { return }
        bongoDir = -bongoDir
        bongoUntil = max(bongoUntil, now + 0.26)
        squashSpring.impulse(-1.75)
        pendSpring.impulse(Float(bongoDir) * 0.34)
    }

    mutating func triggerStroll(character: String, origin: CGPoint, size: NSSize, now: CFAbsoluteTime, pose: String = "", continuous: Bool = false) {
        guard !isDragging, gait.start(character, pose: pose) else { return }
        dragWalk = nil
        isFlinging = false; flingVx = 0; flingVy = 0
        isChasing = false; chaseUntil = 0
        isRoaming = false; roamUntil = 0
        panelX = Double(origin.x); panelY = Double(origin.y); panelSize = size
        let vf = Self.visibleFrameContaining(CGPoint(x: panelX + Double(size.width) * 0.5, y: panelY + Double(size.height) * 0.5))
        strollScreenFrame = vf
        strollDir = (panelX + Double(size.width) * 0.5 > Double(vf.midX)) ? -1.0 : 1.0
        walkDirectionX = strollDir
        strollStartedAt = now
        continuousWalk = continuous
        gait.repeatWhileGuided = continuous
        strollUntil = continuous ? .infinity : now + 4.8
        isStrolling = true
    }

    mutating func stopContinuousWalk(now: CFAbsoluteTime) {
        guard continuousWalk else { return }
        continuousWalk = false
        gait.repeatWhileGuided = false
        if isStrolling && strollUntil.isInfinite {
            if gait.direction != 0 {
                strollStartedAt = now - 0.55
                strollUntil = now + 0.55
            } else if !gait.hasDragTake && gait.amount == 0 {
                isStrolling = false
                strollUntil = 0
                strollScreenFrame = .zero
            }
        }
    }

    mutating func triggerRoamWalk(character: String, origin: CGPoint, size: NSSize, targetX: CGFloat, duration: Double, now: CFAbsoluteTime, pose: String = "") {
        guard !isDragging, gait.start(character, pose: pose) else { return }
        dragWalk = nil
        guideVelocity = nil
        isFlinging = false; flingVx = 0; flingVy = 0
        isStrolling = false; continuousWalk = false; strollUntil = 0; strollScreenFrame = .zero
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

    mutating func guide(character: String, origin: CGPoint, size: NSSize, targetX: CGFloat, now: CFAbsoluteTime, pose: String = "") {
        if !isRoaming || guideVelocity == nil {
            triggerRoamWalk(character: character, origin: origin, size: size, targetX: targetX, duration: 1, now: now, pose: pose)
            guideVelocity = 0
        }
        roamTargetX = targetX
    }

    mutating func triggerChase(character: String, origin: CGPoint, size: NSSize, now: CFAbsoluteTime) {
        guard !isDragging, !PetGaitClock.facesViewer(character), gait.start(character) else { return }
        dragWalk = nil
        isFlinging = false; flingVx = 0; flingVy = 0
        isStrolling = false; continuousWalk = false; strollUntil = 0; strollScreenFrame = .zero
        isRoaming = false; roamUntil = 0
        panelX = Double(origin.x); panelY = Double(origin.y); panelSize = size
        chaseScreenFrame = Self.visibleFrameContaining(CGPoint(x: panelX + Double(size.width) * 0.5, y: panelY + Double(size.height) * 0.5))
        chaseVx = 0; chaseVy = 0
        chaseUntil = now + 5.0
        isChasing = true
    }

    mutating func cancelChase() {
        isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
    }

    mutating func tick(dt: Double, now: CFAbsoluteTime, character: String, charSize: CGFloat, pose: String = "idle", metrics: PetLayoutMetrics? = nil) -> PetPhysicsStepResult {
        var result = PetPhysicsStepResult()
        let stepDt = min(0.05, max(0.002, dt))
        let fdt = Float(stepDt)
        let previousY = panelY
        let walking = isWalking
        let stride = (gait.clip?.stride ?? PetGaitClock.stride(character)) * charSize
        lastMoveDeltaX = 0

        if dizzyRecoveryPending && dizzyUntil > 0 && now >= dizzyUntil {
            dizzyRecoveryPending = false
            result.dizzyRecovered = true
            squashSpring.impulse(1.8)
        }

        liftSpring.target = isLifted ? (character == "joi" ? 2.6 : 4.2) : 0.0
        var targetAngle: Float = isLifted ? Float(max(-0.28, min(0.28, dragVx * 0.00028))) : 0.0
        if !isWalking && warmthSpring.value > 0.02 {
            targetAngle += Float(sin(now * 5.6)) * 0.055 * warmthSpring.value
        }
        pendSpring.target = targetAngle
        squashSpring.target = isLifted ? 1.04 : (1.0 - 0.032 * warmthSpring.value)

        // Asymmetric warmth decay (snappy 0.56s purr attack, cozy 1.35s afterglow decay when cursor stops)
        if !isDragging && (now - lastRubAt) > 0.72 { warmthSpring.target = 0 }
        warmthSpring.omega = warmthSpring.target < warmthSpring.value ? 4.65 : 11.2
        warmthSpring.step(dt: fdt)
        squeezeSpring.target = isSqueezing ? 1.0 : 0.0
        squeezeSpring.step(dt: fdt)
        if now > lastCadenceAt + 0.65 { flowEnergySpring.target = 0 }
        flowEnergySpring.omega = flowEnergySpring.target < flowEnergySpring.value ? 4.8 : 18.0
        flowEnergySpring.step(dt: fdt)
        if !isDragging { dragAx *= exp(-stepDt * 10.0); if abs(dragAx) < 1.0 { dragAx = 0 } }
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
            let ix = Double(metrics?.visualInsetX ?? 0), ib = Double(metrics?.visualInsetBottom ?? 0)
            let minX = Double(vf.minX) - ix, maxX = max(minX, Double(vf.maxX - panelSize.width) + ix)
            let minY = Double(vf.minY) - ib, maxY = max(minY, Double(vf.maxY - panelSize.height))

            if panelX < minX { panelX = minX; flingVx = abs(flingVx) * 0.18; squashSpring.impulse(-2.2); result.impactSide = -1 }
            else if panelX > maxX { panelX = maxX; flingVx = -abs(flingVx) * 0.18; squashSpring.impulse(-2.2); result.impactSide = 1 }
            if panelY < minY { panelY = minY; flingVy = abs(flingVy) * 0.18; squashSpring.impulse(-2.2); result.impactSide = 2 }
            else if panelY > maxY { panelY = maxY; flingVy = -abs(flingVy) * 0.18; squashSpring.impulse(-2.2); result.impactSide = 3 }

            if hypot(flingVx, flingVy) < 14.0 {
                let lastDirX = Float(max(-1.0, min(1.0, flingVx / 40.0)))
                isFlinging = false; flingVx = 0; flingVy = 0
                let massMul: Float = character == "tars" ? 0.38 : (character == "joi" ? 0.50 : (character == "rocky" ? 0.55 : 1.0))
                squashSpring.impulse(-2.2 * massMul)
                result.landingImpact = 0.72
                result.landingDirX = lastDirX
                let snapped = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, metrics: metrics, pointer: nil, snapEdges: true)
                result.settledOrigin = snapped
            } else {
                result.movedOrigin = CGPoint(x: round(panelX * 2.0) * 0.5, y: round(panelY * 2.0) * 0.5)
            }
        }

        let approaching = (isStrolling || isRoaming) && PetGaitClock.facesViewer(character)
        if approaching {
            let start = isStrolling ? strollStartedAt : roamStartedAt
            if gait.approach(now: now, start: start, character: character, pose: pose) {
                isStrolling = false
                isRoaming = false
                guideVelocity = nil
            }
        }

        if isStrolling && !approaching {
            let prevX = panelX
            let ease: Double
            if continuousWalk {
                let rampIn = min(1.0, max(0.0, (now - strollStartedAt) / 0.35))
                ease = rampIn * rampIn * (3.0 - 2.0 * rampIn)
            } else {
                let dur = max(0.1, strollUntil - strollStartedAt)
                let p = max(0.0, min(1.0, (now - strollStartedAt) / dur))
                ease = sin(p * Double.pi) // 0 -> 1 -> 0 smooth speed bell!
            }
            let baseSpeed = gait.speedLimit(stride, fallback: stride * 1.75)
            panelX += strollDir * baseSpeed * ease * stepDt
            let vf = strollScreenFrame.width > 0 ? strollScreenFrame : Self.visibleFrameContaining(CGPoint(x: panelX + Double(panelSize.width) * 0.5, y: panelY + Double(panelSize.height) * 0.5))
            let inset = metrics?.visualInsetX ?? max(0, (panelSize.width - charSize) / 2 - 6)
            let minX = vf.minX - inset, maxX = max(minX, vf.maxX - panelSize.width + inset)
            if panelX <= minX { panelX = minX; strollDir = 1.0; squashSpring.impulse(-1.8) }
            else if panelX >= maxX { panelX = maxX; strollDir = -1.0; squashSpring.impulse(-1.8) }
            walkDirectionX = strollDir
            lastMoveDeltaX = panelX - prevX
            if !continuousWalk && now >= strollUntil {
                isStrolling = false; continuousWalk = false; strollUntil = 0; strollScreenFrame = .zero; strollScreenFrame = .zero
                let settled = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, metrics: metrics, pointer: nil, snapEdges: false)
                result.settledOrigin = settled
            } else {
                result.movedOrigin = CGPoint(x: round(panelX * 2.0) * 0.5, y: round(panelY * 2.0) * 0.5)
            }
        }

        if isRoaming && !approaching {
            let prevX = panelX
            let arrived: Bool
            if let velocity = guideVelocity {
                let remaining = roamTargetX - panelX
                let limit = gait.speedLimit(stride, fallback: stride * 1.52)
                let desired = max(-limit, min(limit, remaining * 8))
                let speed = velocity + (desired - velocity) * (1 - exp(-stepDt * 19))
                guideVelocity = speed
                panelX += speed * stepDt
                if abs(speed) > 0.2 { walkDirectionX = speed < 0 ? -1 : 1 }
                arrived = abs(remaining) < 0.3 && abs(speed) < 3
            } else {
                let dur = max(0.2, roamUntil - roamStartedAt)
                let p = max(0.0, min(1.0, (now - roamStartedAt) / dur))
                panelX = roamStartX + (roamTargetX - roamStartX) * p * p * (3 - 2 * p)
                arrived = now >= roamUntil
            }
            lastMoveDeltaX = panelX - prevX
            if arrived {
                isRoaming = false; roamUntil = 0
                panelX = roamTargetX
                result.settledOrigin = CGPoint(x: floor(panelX), y: floor(panelY))
            } else {
                result.movedOrigin = CGPoint(x: round(panelX * 2.0) * 0.5, y: round(panelY * 2.0) * 0.5)
            }
        }

        if isChasing {
            let prevX = panelX
            let mouse = NSEvent.mouseLocation
            let vf = chaseScreenFrame.width > 0
                ? chaseScreenFrame
                : Self.visibleFrameContaining(CGPoint(x: panelX + Double(panelSize.width) * 0.5, y: panelY + Double(panelSize.height) * 0.5))
            let ix = Double(metrics?.visualInsetX ?? 0), ib = Double(metrics?.visualInsetBottom ?? 0)
            let minX = Double(vf.minX) - ix, maxX = max(minX, Double(vf.maxX - panelSize.width) + ix)
            let minY = Double(vf.minY) - ib, maxY = max(minY, Double(vf.maxY - panelSize.height))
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
                result.settledOrigin = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, metrics: metrics, pointer: nil, snapEdges: false)
            } else if now >= chaseUntil {
                isChasing = false; chaseUntil = 0; chaseVx = 0; chaseVy = 0; chaseScreenFrame = .zero
                result.chaseEnded = true
                result.settledOrigin = OasisDesktopPetPanel.clampAndSnap(origin: CGPoint(x: panelX, y: panelY), size: panelSize, metrics: metrics, pointer: nil, snapEdges: false)
            } else {
                let desiredSpeed = min(gait.speedLimit(stride, fallback: 340), max(70.0, dist * 1.45))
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

        if let moved = dragWalk?.tick(now: now, held: isDragging, gait: &gait, character: character, pose: pose) {
            lastMoveDeltaX = moved
            if !isDragging && !isWalking { dragWalk = nil; gait = PetGaitClock() }
        } else if !approaching {
            gait.advance(dt: stepDt, now: now, walking: walking, distance: hypot(lastMoveDeltaX, panelY - previousY),
                         facing: walkDirectionX, stride: stride)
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
        if dragWalk != nil || (isDragging && !isLifted) { return .neutral }
        var out = PetPhysicsPose()
        out.approach = gait.proximity
        out.isDragging = isDragging
        out.isAirborne = isFlinging
        out.liftY = CGFloat(max(0, liftSpring.value))
        out.warmth = CGFloat(max(0, min(1, warmthSpring.value)))
        out.squeezeHold = CGFloat(max(0, min(1, squeezeSpring.value)))
        out.isRubbing = (out.warmth > 0.22 || out.squeezeHold > 0.15) && !isDragging && !isFlinging

        var angle = Double(pendSpring.value)
        var dx = 0.0, dy = 0.0
        var sy = Double(squashSpring.value) - Double(out.squeezeHold) * (character == "joi" ? 0.024 : 0.058)

        if isDragging {
            angle += sin(phase * 6.5) * 0.025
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
                let a = sin((p / 0.14) * Double.pi)
                sy *= 1.0 - 0.10 * a
                dy += 1.2 * a
            } else {
                let fp = (p - 0.14) / 0.86
                let hop = sin(fp * Double.pi)
                dy -= hop * 5.2
                angle += sin(fp * Double.pi * 2.0) * 0.12 * hop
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
                    sy *= 1.0 + sin(lp * Double.pi) * 0.09
                } else if p >= 0.66 {
                    let lp = (p - 0.66) / 0.34
                    dy -= cos(lp * Double.pi * 0.5) * 6.5
                }
            } else {
                let lp = (p - 0.66) / 0.34
                dy -= cos(lp * Double.pi * 0.5) * 6.5
            }
        }

        let rebound = CGFloat(1 + 0.024 * tanh((sy - 1) * 6))
        out.dx = CGFloat(dx); out.dy = CGFloat(dy - Double(out.liftY)); out.angle = CGFloat(angle)
        out.scaleY = rebound; out.scaleX = rebound
        let liftFrac = max(0.0, min(1.0, (-Double(out.dy)) / 7.0))
        out.shadowScale = isFlinging ? 0.82 : CGFloat(1.0 - 0.28 * liftFrac)
        out.shadowAlphaScale = isFlinging ? 0.55 : CGFloat(1.0 - 0.48 * liftFrac)
        out.dragAccelX = Float(max(-14.0, min(14.0, dragAx / 550.0)))
        out.flowEnergy = Float(max(0.0, min(1.0, flowEnergySpring.value))); out.flowBeatSign = flowBeatSign
        return out
    }

    private static func visibleFrameContaining(_ point: CGPoint) -> CGRect {
        OasisDesktopPetPanel.nearestScreen(for: point)?.visibleFrame ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
    }
}
