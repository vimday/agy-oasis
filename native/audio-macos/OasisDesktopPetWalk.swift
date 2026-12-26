import Foundation
import simd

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
    private var playedUntil = 0.0
    var repeatWhileGuided = false

    static func available(_ character: String) -> Bool {
        switch character {
        case "whale", "tars": return true
        case "pup", "joi", "rocky": return PetWalkClip.load(character) != nil
        default: return PetAtlasCache.isCustomCharacter(character)
        }
    }

    mutating func start(_ character: String) -> Bool {
        guard Self.available(character) else { return false }
        repeatWhileGuided = false
        clip = PetWalkClip.load(character)
        if clip != nil {
            clipTime = 0
            playedUntil = 0
            cycles = 0
            ramp = 0
            direction = Self.facesViewer(character) ? 0 : 1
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

    static let scaleChange: Float = 0.083
    static let planeDrop: Float = 0.032

    static func facesViewer(_ character: String) -> Bool {
        switch character {
        case "joi", "whale", "pup", "tars": return true
        default: return false
        }
    }

    static func stepTime(_ character: String, pose: String) -> Double {
        switch character {
        case "whale": return pose == "chibi" ? 0.42 : 0.48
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
        if let clip {
            // Finish the current cycle on release, even after a missed tick.
            if repeatWhileGuided { playedUntil = floor(elapsed / clip.duration) * clip.duration }
            clipTime = elapsed - playedUntil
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

    static func stride(_ character: String) -> Double {
        switch character {
        case "whale": return 0.16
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
        let toe = ease(0.13, 0.82, step) - ease(2.13, 2.86, step)
        feet = .init(5 * toe, leading ? swing : 0, leading ? 0 : -3 * knee, leading ? 0 : swing)
        let load = sin((step + 0.13) * .pi)
        let roll = 0.5 * (1 - cos(t * 2 * .pi))
        let sweep = -cos((step - 0.04) * .pi) * ease(0, 0.42, step) * (1 - ease(2.36, 3, step))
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
    case whale, chibi

    static let columns = 72
    static let rows = 96

    init?(character: String, pose: String) {
        switch (character, pose) {
        case ("whale", "idle"): self = .whale
        case ("whale", "chibi"): self = .chibi
        default: return nil
        }
    }

    // Two independent contours below the hem keep the shoes separate.
    var seamColumn: Int { self == .chibi ? 33 : 30 }
    var splitStart: Float { self == .chibi ? 493 : 393 }

    func seam(at y: Float) -> Float {
        self == .chibi ? 297 : 264 + max(0, min(16, (y - 440) * 0.18))
    }

    func weights(at uv: SIMD2<Float>, right: Bool? = nil) -> PetWalkVertex {
        let x = uv.x * 640, y = uv.y * 640
        func smooth(_ a: Float, _ b: Float, _ v: Float) -> Float {
            let t = min(1, max(0, (v - a) / (b - a)))
            return t * t * (3 - 2 * t)
        }
        var w = PetWalkVertex()
        w.source = .init(uv.x, uv.y, Float(seamColumn), 0)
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
        w.bodyY = .init(0, -6 * (1 - load), 0, small ? 0 : 11 * weight * load)
        if small {
            let tail = smooth(351, 445, x) * smooth(336, 429, y) * (1 - smooth(500, 580, y))
                * (1 - smooth(532, 632, x))
            w.feetX *= 1 - 0.58 * tail
            w.feetY *= 1 - 0.58 * tail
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
