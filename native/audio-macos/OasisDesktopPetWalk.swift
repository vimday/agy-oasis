import Foundation
import simd

extension PetWalkClip {
    // Repeat only matching contacts. The frames outside this range include
    // the first weight transfer and the return to the painted idle stance.
    func dragLoop(_ character: String) -> Range<Int> {
        switch (character, frameCount) {
        case ("pup", 72): return 14..<38
        case ("pup", 48): return 17..<37
        case ("golden", 72): return 22..<44
        case ("whale", 72): return clipKey.hasPrefix("walk_chibi/") ? 21..<46 : 19..<59
        case ("rocky", 72): return 18..<54
        case ("joi", 72):
            if clipKey.hasPrefix("walk_cyber/") { return 14..<55 }
            if clipKey.hasPrefix("walk_billboard/") { return 14..<58 }
            return 14..<54
        case ("joi", 117): return 46..<79
        default: return 0..<frameCount
        }
    }
}

// AppKit owns the origin while relocating the panel. Sample its actual
// displacement (including screen bounds), then let the display clock play the
// steps. One coalesced mouse event must never skip a whole stride.
struct PetDragWalk {
    private var anchor: CGPoint
    private var extremeX: CGFloat
    private var pendingDistance = 0.0
    private var movedAt = -Double.infinity
    private var startedAt: Double?
    private let wakeEnd: Double
    private(set) var facing = 1.0
    var active: Bool { startedAt != nil }

    init(origin: CGPoint, wakeEnd: Double) {
        anchor = origin
        extremeX = origin.x
        self.wakeEnd = wakeEnd
    }

    mutating func sample(origin: CGPoint, now: Double) {
        let distance = hypot(origin.x - anchor.x, origin.y - anchor.y)
        guard now >= wakeEnd else {
            anchor = origin
            extremeX = origin.x
            return
        }
        guard distance >= (active ? 1.5 : 6) else { return }
        if !active {
            startedAt = now
            facing = origin.x < anchor.x ? -1 : 1
            extremeX = origin.x
        } else if (origin.x - extremeX) * facing < -8 {
            // Turning needs deliberate travel. A shaky pointer or a vertical
            // drag should not keep reflecting a lateral sprite.
            facing = -facing
            extremeX = origin.x
        }
        if (origin.x - extremeX) * facing > 0 { extremeX = origin.x }
        pendingDistance += distance
        anchor = origin
        movedAt = now
    }

    mutating func tick(now: Double, held: Bool, gait: inout PetGaitClock, character: String, pose: String) -> Double {
        guard let start = startedAt else { return 0 }
        let grace = gait.clip != nil ? 0.38 : 0.22
        let moving = held && now - movedAt < grace
        let elapsed = max(0, now - start)
        let delta = pendingDistance * facing
        pendingDistance = 0
        if gait.followDrag(elapsed: elapsed, moving: moving, character: character, pose: pose) {
            startedAt = nil
        }
        return delta
    }
}

// One phase cycle is two steps. Measure the route in sprite widths so changing
// the panel padding, optical scale or refresh rate does not change foot travel.
struct PetGaitClock {
    private var cycles: Double = 0
    private var ramp: Double = 0
    private(set) var direction: Float = 1
    var phase: Float { Float(cycles * 2 * .pi) }
    var amount: Float { Float(ramp * ramp * (3 - 2 * ramp)) }

    // Pin one decoded sheet for the gesture. An outfit change or a file
    // replacement cannot splice a different character into the current take.
    private(set) var clip: PetWalkClip?
    private var clipTime = 0.0
    private var dragTime: Double?
    private var nextContact = 0.0
    var repeatWhileGuided = false
    var hasDragTake: Bool { dragTime != nil }

    static func available(_ character: String) -> Bool {
        switch character {
        case "whale", "tars": return true
        case "pup", "golden", "joi", "rocky": return PetWalkClip.load(character) != nil
        default: return PetAtlasCache.isCustomCharacter(character)
        }
    }

    static func canWalk(_ character: String, pose: String, requireCustomManifest: Bool = false) -> Bool {
        if PetAtlasCache.isCustomCharacter(character) {
            guard requireCustomManifest else { return true }
            guard let states = PetAtlasCache.bundle(for: character)?.manifest.states else { return false }
            return states["walk"] != nil || (states["walkleft"] != nil && states["walkright"] != nil)
        }
        if character == "whale" || character == "tars" {
            let p = pose.isEmpty ? DesktopPetState.defaultPose(for: character) : pose
            return PetArtCache.isBundled(character, pose: p)
        }
        if character == "joi" && !pose.isEmpty && pose != "coat" {
            let hasClip = PetWalkClip.load(character, pose: pose) != nil
            let hasMesh = PetWalkProfile(character: character, pose: pose) != nil && PetArtCache.isBundled(character, pose: pose)
            return hasClip || hasMesh
        }
        return available(character)
    }

    mutating func startDrag(_ character: String, pose: String) -> Bool {
        guard Self.canWalk(character, pose: pose, requireCustomManifest: true) else { return false }
        return start(character, pose: pose)
    }

    mutating func start(_ character: String, pose: String = "") -> Bool {
        guard Self.canWalk(character, pose: pose) else { return false }
        repeatWhileGuided = false
        clip = PetWalkClip.load(character, pose: pose)
        dragTime = nil
        direction = Self.facesViewer(character) ? 0 : 1
        if clip != nil {
            clipTime = 0
            cycles = 0
            ramp = 0
        }
        return true
    }

    func frame(facing: Double) -> PetAtlasFrameSlice? {
        guard let clip else { return nil }
        if direction == 0 { return clip.slice(progress: clipTime / clip.duration, flip: false) }
        return clip.slice(progress: cycles, flip: facing < 0)
    }

    // A front-facing painting takes three steps into depth. The window stays
    // anchored. Keep the approach separate from limb envelopes so the last
    // planted foot can settle before the close framing relaxes.
    private(set) var proximity: Float = 0
    private var approachStart: Double?
    private var startProximity: Float = 0
    private var relaxAt = 0.0
    private var restProximity: Float = 0

    static let scaleChange: Float = 0.105
    static let planeDrop: Float = 0.042

    static func facesViewer(_ character: String) -> Bool {
        switch character {
        case "joi", "whale", "pup", "golden", "tars": return true
        default: return false
        }
    }

    static func stepTime(_ character: String, pose: String) -> Double {
        switch character {
        case "whale": return pose == "chibi" ? 0.42 : 0.48
        case "joi": return 0.48
        default: return 0.54
        }
    }

    mutating func approach(now: Double, start: Double, character: String, pose: String) -> Bool {
        if start != approachStart {
            approachStart = start
            startProximity = proximity
            stepDuration = Self.stepTime(character, pose: pose)
        }
        let elapsed = max(0, now - start)
        if repeatWhileGuided || dragTime != nil {
            return followDrag(elapsed: elapsed, moving: repeatWhileGuided, character: character, pose: pose)
        }
        if let clip {
            clipTime = elapsed
            // The camera motion is already in a runway take. The drawn
            // pup has two contacts on one plane, so add a small depth cue.
            if character == "pup" && clip.frameCount == 12 {
                let t = Float(min(1, elapsed / clip.duration))
                proximity = startProximity + (0.36 - startProximity) * t * t * (3 - 2 * t)
                relaxAt = now + 0.8
                restProximity = proximity
            }
            return clipTime >= clip.duration
        }
        let beat = min(3, max(0, (elapsed - 0.14) / stepDuration))
        // Match the stationary velocity at the two ends of the walk.
        let edge = min(beat, 3 - beat)
        let t = beat - (beat < 1.5 ? 1 : -1) * edge * pow(max(0, 1 - edge / 0.28), 2)
        let rest = elapsed - 0.14 - stepDuration * 3
        direction = 0
        cycles = t * 0.5
        ramp = min(1, elapsed / 0.18, max(0, 1 - rest / 0.29))
        let p = t / 3
        proximity = startProximity + (1 - startProximity) * Float(p * p * (3 - 2 * p))
        relaxAt = min(now, start + 0.43 + stepDuration * 3) + 1.75
        restProximity = proximity
        return rest >= 0.29
    }

    private var stepDuration = 0.0

    // A drag is independent of stroll/roam and never writes back a target
    // position. Release finishes the current take. A paused, still-held
    // pointer can resume without rewinding a take already settling.
    fileprivate mutating func followDrag(elapsed: Double, moving: Bool, character: String, pose: String) -> Bool {
        let previous = dragTime ?? 0
        let dt = max(0, elapsed - previous)
        let first = dragTime == nil
        dragTime = elapsed
        if let clip {
            let loop = clip.dragLoop(character)
            let start = Double(loop.lowerBound) / clip.fps
            let end = Double(loop.upperBound) / clip.fps
            let period = Double(loop.count) / clip.fps
            let t = first ? elapsed : clipTime + dt
            if moving && t >= end {
                // Once the outro has begun, finish it and restart at the
                // matching neutral pose. Its frames are outside the stride.
                if clipTime >= end {
                    clipTime = t.truncatingRemainder(dividingBy: clip.duration)
                } else {
                    clipTime = start + (t - end).truncatingRemainder(dividingBy: period)
                }
            } else if !moving && !repeatWhileGuided && character == "joi" && clipTime < start && t >= start {
                // The long runway take has matching contacts at 46 and 79.
                // A short drag can land on the latter and settle immediately.
                clipTime = t + period
            } else {
                clipTime = t
            }
            cycles = clipTime / clip.duration
            if clipTime < clip.duration { return false }
            clipTime = 0
            cycles = 0
            dragTime = nil
            return true
        }
        // Imported pets drive their own walk row by panel distance.
        guard Self.facesViewer(character) else { return !moving }
        let step = Self.stepTime(character, pose: pose)
        direction = 0
        // A brief pause can end while the planted foot is still settling.
        // Resume from that exact contact and blend strength without a jump.
        if first { nextContact = step; cycles = 0; ramp = 0 }
        let travel = moving ? dt : min(dt, max(0, nextContact - previous))
        cycles = (cycles + travel / (2 * step)).truncatingRemainder(dividingBy: 1)
        if moving {
            let beat = cycles * 2
            nextContact = elapsed + (floor(beat) + 1 - beat) * step
        }
        ramp = max(0, min(1, ramp + travel / 0.14) - (dt - travel) / 0.18)
        if elapsed < nextContact + 0.18 { return false }
        dragTime = nil
        cycles = 0
        ramp = 0
        return true
    }

    static func stride(_ character: String) -> Double {
        switch character {
        case "whale", "joi": return 0.16
        case "rocky": return 0.54
        case "tars": return 0.32
        default: return 0.20
        }
    }

    func speedLimit(_ stride: Double, fallback: Double) -> Double {
        guard let clip else { return fallback }
        return stride / clip.duration
    }

    // Roaming uses a cubic ease with a peak velocity of 1.5x the average.
    static func duration(distance: Double, width: Double, character: String) -> Double {
        let clip = PetWalkClip.load(character)
        let speed = width * (clip?.stride ?? stride(character)) * (clip.map { 1 / $0.duration } ?? 1.65)
        return max(0.85, abs(distance) * 1.5 / max(1, speed))
    }

    mutating func advance(dt: Double, now: Double, walking: Bool, distance: Double, facing: Double, stride: Double) {
        approachStart = nil
        if proximity > 0 && now > relaxAt {
            let t = min(1, (now - relaxAt) / 2.10)
            proximity = restProximity * Float(1 - t * t * (3 - 2 * t))
        }
        if walking, let clip {
            // The lateral clip is a stride cycle. Hold on the current
            // contact when tracking stops rather than marching in place.
            cycles += min(distance / max(1, stride), dt / clip.duration)
            cycles -= floor(cycles)
        } else if walking {
            let sign: Float = facing < 0 ? -1 : 1
            direction += (sign - direction) * (ramp == 0 ? 1 : Float(1 - exp(-14 * dt)))
            // Chasing the cursor can exceed walking speed. Cap cadence instead
            // of stretching anatomy, including after a delayed display tick.
            cycles += min(distance / max(1, stride), dt * 2.15)
            cycles -= floor(cycles)
            ramp = min(1, ramp + dt / 0.18)
        } else if ramp > 0 {
            ramp = max(0, ramp - dt / 0.20)
            if ramp == 0 { cycles = 0 }
        }
    }
}

// Each column is an independent motion channel in the original 640 px artwork.
// Keep this layout in sync with WalkVertex and SpriteUniforms in the Metal shader.
struct PetWalkVertex {
    var source = SIMD4<Float>.zero
    var feetX = SIMD4<Float>.zero, feetY = SIMD4<Float>.zero
    var bodyX = SIMD4<Float>.zero, bodyY = SIMD4<Float>.zero
    var detailX = SIMD4<Float>.zero, detailY = SIMD4<Float>.zero

    func offset(_ p: PetWalkPose) -> SIMD2<Float> {
        let x = dot(feetX, p.feet) + dot(bodyX, p.body) + dot(detailX, p.detail)
        let y = dot(feetY, p.feet) + dot(bodyY, p.body) + dot(detailY, p.detail)
        return SIMD2(x, y) / 640
    }
}

struct PetWalkPose {
    var feet = SIMD4<Float>.zero   // left travel, lift, right travel, lift
    var body = SIMD4<Float>.zero   // weight transfer, rise, counter-swing, mix
    var detail = SIMD4<Float>.zero // knee leads, delayed follow-through, heading

    init() {}

    // One short approach from the painted stance back into that stance.
    // Each shoe stays put laterally between its own lift and the next one.
    // Load the supporting hip before toe-off. The knee leads the toe and
    // the opposite arm reaches its forward limit just as the heel lands.
    init(front phase: Float, amount: Float) {
        let step = min(3, max(0, phase / .pi))
        let index = min(2, Int(step))
        let t = step - Float(index)
        func ease(_ a: Float, _ b: Float, _ x: Float) -> Float {
            let t = min(1, max(0, (x - a) / (b - a)))
            return t * t * (3 - 2 * t)
        }
        let leading = index != 1
        let swing = ease(0.08, 0.55, t) * (1 - ease(0.55, 0.94, t))
        let knee = ease(0.01, 0.44, t) * (1 - ease(0.44, 0.88, t))
        // Return the swinging shoe to its own lane before planting. This
        // keeps the support foot fixed through the seam of a repeated stride.
        let toe = leading ? swing : 0
        feet = .init(8.5 * toe, leading ? swing : 0, leading ? 0 : -6.2 * knee, leading ? 0 : swing)
        let load = sin((step + 0.13) * .pi)
        let roll = 0.5 * (1 - cos(t * 2 * .pi))
        let sweep = -cos((step - 0.04) * .pi)
        body = .init(load, roll, sweep, amount)
        detail = .init(leading ? knee : 0, leading ? 0 : knee, sin((step - 0.09) * .pi), 0)
        feet *= amount
        detail *= amount
        body *= .init(amount, amount, amount, 1)
    }

    init(phase: Float, direction: Float, amount: Float, stride: Float) {
        let half = (phase / .pi).truncatingRemainder(dividingBy: 2)
        let t = half - floor(half)
        let side = sin(phase)
        let lift = side * side
        let reach = direction * stride * 160
        // Both shoe velocities equal -panel velocity at handoff. During the
        // passing pose the unloaded knee leads, then the foot overtakes it.
        let swing = reach * (4 * t * t * (3 - 2 * t) - 2 * t - 1)
        let support = reach * (1 - 2 * t)
        feet = half < 1 ? .init(swing, lift, support, 0) : .init(support, 0, swing, lift)
        detail = .init(feet.y * direction, feet.w * direction, sin(phase - 0.72), direction)
        body = .init(side, lift, cos(phase - 0.24) * direction, amount)
        feet *= amount
        detail *= amount
        body *= .init(amount, amount, amount, 1)
    }
}

enum PetWalkProfile: String {
    case whale, chibi, joiSync, joiRain, joiNoir

    static let columns = 72
    static let rows = 96

    init?(character: String, pose: String) {
        switch (character, pose) {
        case ("whale", "idle"): self = .whale
        case ("whale", "chibi"): self = .chibi
        case ("joi", "sync"): self = .joiSync
        case ("joi", "rain"): self = .joiRain
        case ("joi", "noir"): self = .joiNoir
        default: return nil
        }
    }

    var isJoi: Bool { self == .joiSync || self == .joiRain || self == .joiNoir }

    // Two independent contours below the hem keep the shoes separate.
    var seamColumn: Int {
        switch self {
        case .whale: return 30
        case .chibi: return 33
        case .joiSync: return 38
        case .joiRain: return 39
        case .joiNoir: return 36
        }
    }

    var splitStart: Float {
        switch self {
        case .whale: return 393
        case .chibi: return 493
        case .joiSync: return 536
        case .joiRain: return 406
        case .joiNoir: return 510
        }
    }

    func seam(at y: Float) -> Float {
        switch self {
        case .whale: return 264 + max(0, min(16, (y - 440) * 0.18))
        case .chibi: return 297
        case .joiSync: return 340
        case .joiRain: return 346
        case .joiNoir: return 320
        }
    }

    func weights(at uv: SIMD2<Float>, right: Bool? = nil) -> PetWalkVertex {
        let x = uv.x * 640, y = uv.y * 640
        func smooth(_ a: Float, _ b: Float, _ v: Float) -> Float {
            let t = min(1, max(0, (v - a) / (b - a)))
            return t * t * (3 - 2 * t)
        }
        var w = PetWalkVertex()
        w.source = .init(uv.x, uv.y, Float(seamColumn), 0)
        if isJoi {
            // Natural, expressive runway locomotion calibrated to exact 640px garment hems:
            // rain PVC hem y=412, noir qipao hem y=512 (R slit knee y=435), sync sheer hem y=524..548.
            let split = seam(at: y)
            let hemCut: Float = self == .joiRain ? 408 : self == .joiNoir ? 488 : 504
            let travel = smooth(hemCut - 18, 606, y)
            let load = smooth(hemCut - 22, 604, y)
            let r = smooth(split - 48, split + 48, x)
            let side = right ?? (x > split)
            let weight = r + ((side ? 1 : 0) - r) * smooth(splitStart, splitStart + 44, y)
            let lift = load * (self == .joiRain ? 25.5 : self == .joiNoir ? 22.0 : 20.5)
            w.feetX = .init((1 - weight) * travel * 1.18, 0, weight * travel * 1.18, 0)
            w.feetY = .init(0, -(1 - weight) * lift, 0, -weight * lift)
            // Anatomically placed knee-lead depth cue below each garment's real hem line
            let kneeY: Float = self == .joiRain ? 448 : self == .joiNoir ? 522 : 542
            let kneeBand = smooth(hemCut - 24, kneeY, y) * (1 - smooth(kneeY, 602, y))
            let kneeLift: Float = (self == .joiRain ? -7.2 : self == .joiNoir ? -4.4 : -3.4) * kneeBand
            let rKnee = smooth(split - 42, split + 42, x)
            w.detailY.x = kneeLift * (1 - rKnee)
            w.detailY.y = kneeLift * rKnee
            if self == .joiNoir {
                // Highlight viewer-right leg slit knee (x=330..378, y=410..480) cleanly advancing on right stride
                let slitKnee = smooth(322, 344, x) * (1 - smooth(372, 396, x))
                    * smooth(388, 434, y) * (1 - smooth(456, 504, y))
                w.detailY.y -= 5.2 * slitKnee
            }
            // Expressive runway hip weight-transfer, graceful vertical cadence & fluid garment hem billow
            let headX: Float = self == .joiRain ? 350 : self == .joiSync ? 332 : 319
            let hipSway: Float = self == .joiNoir ? 8.4 : self == .joiSync ? 7.8 : 7.6
            let stepBounce: Float = self == .joiRain ? -6.8 : -6.2
            w.bodyX.x = hipSway * (1 - travel)
            w.bodyY = .init(0, stepBounce * (1 - load), 0, 0)
            let hemTop: Float = self == .joiRain ? 300 : self == .joiSync ? 280 : 368
            let hem = smooth(hemTop, hemTop + 68, y) * (1 - smooth(hemCut - 20, hemCut + 28, y))
            w.detailX.z -= (self == .joiSync ? 8.2 : self == .joiRain ? 6.4 : 5.6) * hem
            w.turn(headX, hemTop + 20, sway: -(self == .joiSync ? 0.032 : self == .joiRain ? 0.026 : 0.022) * hem,
                   trail: -(self == .joiSync ? 0.024 : self == .joiRain ? 0.018 : 0.015) * hem)
            if self == .joiSync {
                // Gossamer outer side ribbons (x<270 or x>394, y=250..495) float gracefully with each step
                let ribbon = smooth(54, 114, abs(x - 334)) * smooth(245, 320, y) * (1 - smooth(450, 520, y))
                w.bodyY.z += 4.6 * ribbon
                w.detailX.z -= 3.6 * ribbon
            }
            if self == .joiNoir {
                // Keep clasped waist hands coherent with poised opposing counter-sway while walking
                let clasp = smooth(256, 286, x) * (1 - smooth(354, 384, x))
                    * smooth(218, 248, y) * (1 - smooth(286, 314, y))
                w.turn(319, 236, swing: 0.048 * clasp, trail: -0.030 * clasp)
                w.bodyY.z -= 4.4 * clasp
            }
            let upper = 1 - smooth(150, 290, y)
            w.bodyX.x -= 4.2 * upper
            w.detailX.w += 4.2 * upper
            w.turn(headX, 136, sway: -0.022 * upper, trail: 0.017 * upper)
            return w
        }
        let small = self == .chibi
        let split: Float = small ? 297 : 264
        let hip: Float = small ? 435 : 344
        let travel = smooth(hip, small ? 578 : 555, y)
        let load = smooth(hip, small ? 556 : 523, y)
        let r = smooth(split - 58, split + 58, x)
        let side = right ?? (x > seam(at: y))
        let weight = r + ((side ? 1 : 0) - r) * smooth(splitStart, splitStart + 62, y)
        let lift = load * (small ? 22 : 32)
        w.feetX = .init((1 - weight) * travel, 0, weight * travel, 0)
        w.feetY = .init(0, -(1 - weight) * lift, 0, -weight * lift)
        w.bodyX.x = 7 * (1 - travel)
        w.bodyY = .init(0, -6 * (1 - load), 0, 0)
        if small {
            let tail = smooth(351, 445, x) * smooth(336, 429, y) * (1 - smooth(500, 580, y))
                * (1 - smooth(532, 632, x))
            w.feetX *= 1 - 0.94 * tail
            w.feetY *= 1 - 0.94 * tail
            w.turn(372, 464, trail: -0.105 * tail)
        }
        // Let the knee catch the hem first. Both shoes keep their painted
        // width and the heel stays quiet until the toe actually lifts.
        let knee: Float = small ? 519 : 429
        let fold = smooth(knee - 90, knee, y) * (1 - smooth(knee, small ? 561 : 523, y))
        let right = smooth(split - 48, split + 48, x)
        let bend = (small ? -4 : -7) * fold
        w.detailY.x = bend * (1 - right)
        w.detailY.y = bend * right * (1 - smooth(352, 407, x))
        let hem = smooth(small ? 389 : 283, small ? 461 : 357, y) * (1 - smooth(small ? 485 : 378, small ? 534 : 436, y))
        w.detailX.z -= (small ? 4 : 5) * hem
        w.turn(small ? 298 : 270, small ? 405 : 278, sway: -0.034 * hem)

        let upper = 1 - smooth(small ? 305 : 166, small ? 442 : 297, y)
        w.bodyX.x -= 4 * upper
        w.detailX.w += 5 * upper
        w.turn(small ? 310 : 273, small ? 293 : 158, sway: -0.018 * upper, trail: 0.015 * upper)
        let curlX: Float = small ? 293 : 263
        let curl = (1 - smooth(small ? 61 : 32, small ? 107 : 68, y))
            * (1 - smooth(54, 119, abs(x - curlX)))
        w.turn(curlX, small ? 84 : 45, trail: -0.124 * curl)

        // The open palm pivots first at the elbow, then at the cuff.
        // Keep the thumb off the cheek and carry the plush with the sleeve.
        let cuff: Float = small ? 315 : 198
        let arm = smooth(59, 145, x) * (1 - smooth(196, 243, x)) * smooth(cuff - 119, cuff - 63, y)
            * (1 - smooth(cuff + 7, cuff + 74, y))
        w.turn(small ? 222 : 210, cuff + 44, swing: -0.087 * arm)
        w.turn(small ? 201 : 194, cuff, trail: -0.079 * arm)
        w.bodyY.z += 3 * arm
        let hold = smooth(small ? 265 : 219, small ? 313 : 272, x) * (1 - smooth(small ? 388 : 334, small ? 457 : 380, x))
            * smooth(cuff - 29, cuff + 22, y) * (1 - smooth(cuff + 87, cuff + 141, y))
        w.turn(small ? 394 : 340, cuff + 66, swing: 0.045 * hold)
        w.detailY.z += 2.5 * hold
        return w
    }

    func vertices() -> [PetWalkVertex] {
        let scale = SIMD2(Float(Self.columns), Float(Self.rows))
        var grid = [PetWalkVertex]()
        grid.reserveCapacity((Self.rows + 1) * (Self.columns + 2))
        for y in 0...Self.rows {
            let split = seamColumn
            for x in 0...Self.columns {
                var uv = SIMD2(Float(x), Float(y)) / scale
                if split > 0 {
                    let adapt = max(0, 1 - Float(abs(x - split)) / 8)
                    uv.x += adapt * (seam(at: uv.y * 640) / 640 - Float(split) / scale.x)
                }
                grid.append(weights(at: uv, right: x > split))
                if x == split { grid.append(weights(at: uv, right: true)) }
            }
        }
        return grid
    }
}

struct PetWalk {
    let profile: PetWalkProfile
    let pose: PetWalkPose

    init?(character: String, poseKey: String, phase: Float, direction: Float, amount: Float) {
        guard amount > 0, let profile = PetWalkProfile(character: character, pose: poseKey) else { return nil }
        self.profile = profile
        if direction == 0 && PetGaitClock.facesViewer(character) {
            pose = PetWalkPose(front: phase, amount: amount)
        } else {
            pose = PetWalkPose(phase: phase, direction: direction, amount: amount,
                               stride: Float(PetGaitClock.stride(character)))
        }
    }

    // Invert the same field at the pointer. A fixed-point iteration alone can
    // oscillate at the narrow gap between shoes, where local scale exceeds 2.
    func sourcePoint(for point: SIMD2<Float>, right: Bool? = nil) -> SIMD2<Float> {
        func at(_ q: SIMD2<Float>) -> SIMD2<Float> { q + profile.weights(at: q, right: right).offset(pose) }
        var q = point
        let eps: Float = 0.001
        for _ in 0..<6 {
            let v = at(q)
            if simd_distance_squared(v, point) < 1e-7 { break }
            let dx = (at(q + .init(eps, 0)) - v) / eps
            let dy = (at(q + .init(0, eps)) - v) / eps
            let jacobian = simd_float2x2(dx, dy)
            guard jacobian.determinant > 0.01 else { break }
            let change = jacobian.inverse * (v - point)
            q -= change * min(1, 0.045 / max(0.001, simd_length(change)))
        }
        return q
    }
}

private extension PetWalkVertex {
    // Tangent of a small rotation about a painted joint. Compute it once when
    // building the mesh so Metal and pointer inversion use the same arc.
    mutating func turn(_ x: Float, _ y: Float, sway: Float = 0, swing: Float = 0, trail: Float = 0) {
        let dx = y - source.y * 640
        let dy = source.x * 640 - x
        bodyX.x += dx * sway
        bodyY.x += dy * sway
        bodyX.z += dx * swing
        bodyY.z += dy * swing
        detailX.z += dx * trail
        detailY.z += dy * trail
    }
}
