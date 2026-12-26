import Foundation
import simd

enum PetStrideProbe {
    static func input(_ character: String, at t: Double, walk: Float? = nil, dance: Float? = nil,
                              warmth: Float = 0, reduce: Bool = false, atlas: Bool = false, mood: String = "idle",
                              pose: String? = nil, drag: Float? = nil) -> PetChoreographyInput {
        PetChoreographyInput(
            now: t, phase: t, character: character, poseKey: pose ?? (character == "joi" ? "coat" : "idle"),
            mood: mood, temperament: "calm", isHovered: false, isProximityTracked: false, isDragging: drag != nil,
            isWalking: walk != nil,
            isDancing: dance != nil, danceProgress: dance ?? 0, isAtlas: atlas, reduceMotion: reduce,
            gazeX: 0, gazeY: 0, torsoGazeX: 0, dragAngle: drag ?? 0, warmth: warmth, squeezeHold: 0,
            dizzyIntensity: 0, breathEnv: 0, speechActive: false, speechAmp: 0, speechPhase: 0,
            pokeProgress: 0, flowEnergy: 0, flowBeatSign: 0, whaleTailBoost: 0, hasTalkSprite: true,
            hasBlinkSprite: true, edgeShyDir: 0
        )
    }

    private static func danceCycle(_ character: String, hz: Int) -> SIMD2<Float> {
        let director = PetRigChoreographer()
        let rig = PetSkeletonRigState()
        let dt = 1 / Double(hz)
        var peak = SIMD2<Float>.zero
        for frame in 1...(hz * 4) {
            let t = dt * Double(frame)
            let dancing = t <= 2
            let state = input(character, at: t, dance: dancing ? Float(t) * 0.5 : nil)
            let targets = director.computeTargets(input: state)
            let u = rig.step(dt: dt, character: character, poseKey: state.poseKey, targets: targets, isDragging: false)
            if frame == 1 { precondition(u.footL.row0.w < 0.4) }
            if dancing {
                precondition(u.header.x == 10 && u.footL.row1.z <= 0 && u.footR.row1.z <= 0)
                let a = SIMD2(u.footL.capsule.x, u.footL.capsule.y)
                let b = SIMD2(u.footR.capsule.x, u.footR.capsule.y)
                let left = -u.displacement(at: a, pin: 1).y
                let right = -u.displacement(at: b, pin: 1).y
                peak = simd_max(peak, SIMD2(left, right))
                if frame == hz * 5 / 4 { precondition(left > 0.020 && right < 0.004) }
                if frame == hz * 3 / 4 { precondition(right > 0.020 && left < 0.004) }
            } else if frame == hz * 2 + 1 {
                precondition(u.footL.row0.w > 0.9)
            }
        }
        precondition(!rig.isSettling() && rig.lastUniforms.header.x == 8)
        return peak
    }

    private static func gesture(_ character: String, kind: PetBodyReactionKind, hand: SIMD2<Float>, minimum: Float) {
        let director = PetRigChoreographer()
        let rig = PetSkeletonRigState()
        director.triggerReaction(kind, now: 0, duration: 1, sign: 1)
        var peak: Float = 0
        var previous = SIMD2<Float>.zero
        for frame in 0...360 {
            let state = input(character, at: Double(frame) / 120)
            let targets = director.computeTargets(input: state)
            let u = rig.step(dt: 1.0 / 120, character: character, poseKey: state.poseKey, targets: targets, isDragging: false)
            let delta = u.displacement(at: hand)
            precondition(simd_length(delta - previous) < 0.008)
            precondition(u.header.x == 8)
            precondition(simd_length(u.displacement(at: .init(0.395, 0.93), pin: 1)) < 0.0001)
            peak = max(peak, simd_length(delta))
            previous = delta
        }
        precondition(peak >= minimum && !rig.isSettling(), "\(character) \(kind) peak \(peak), settling \(rig.isSettling())")
    }

    private static func strongRub(_ character: String, landmarks: [SIMD2<Float>]) {
        // These small capsules can fold when hand motion and torso lean add up.
        let rig = PetSkeletonRigState()
        let director = PetRigChoreographer()
        var touch = PetTouchState()
        touch.rub(dx: -120, dy: 130, size: 120)
        for i in 0...60 {
            let state = input(character, at: Double(i) / 60)
            var targets = director.computeTargets(input: state)
            touch.step(dt: 1.0 / 60, input: state, targets: &targets)
            let u = rig.step(dt: 1.0 / 60, character: character, poseKey: state.poseKey, targets: targets, isDragging: false)
            guard i % 6 == 0 else { continue }
            func vertex(_ x: Int, _ y: Int) -> SIMD2<Float> {
                let p = SIMD2(Float(x) / 24, Float(y) / 32)
                return p + u.displacement(at: p)
            }
            func oriented(_ a: SIMD2<Float>, _ b: SIMD2<Float>, _ c: SIMD2<Float>) -> Bool {
                let edge = b - a, v = c - a
                return edge.x * v.y > edge.y * v.x
            }
            for x in 0..<24 {
                for y in 0..<32 {
                    let a = vertex(x, y), b = vertex(x + 1, y), c = vertex(x, y + 1), d = vertex(x + 1, y + 1)
                    precondition(oriented(a, b, c) && oriented(b, d, c), "\(character) folded near \(x), \(y)")
                }
            }
            // The shader interpolates the two triangles of each cell. Track
            // relative eye/nose or carapace distances through that same mesh.
            func point(_ uv: SIMD2<Float>) -> SIMD2<Float> {
                let xy = uv * SIMD2(24, 32)
                let x = Int(xy.x), y = Int(xy.y)
                let tx = xy.x - Float(x), ty = xy.y - Float(y)
                let a = vertex(x, y), b = vertex(x + 1, y), c = vertex(x, y + 1), d = vertex(x + 1, y + 1)
                if tx + ty < 1 { return a + tx * (b - a) + ty * (c - a) }
                return d + (1 - tx) * (c - d) + (1 - ty) * (b - d)
            }
            for i in landmarks.indices {
                let a = landmarks[i], b = landmarks[(i + 1) % landmarks.count]
                let ratio = simd_distance(point(a), point(b)) / simd_distance(a, b)
                precondition(abs(ratio - 1) < 0.03, "\(character) shape drift \(ratio)")
            }
        }
        touch.release()
        var targets = PetSkeletonTargets()
        for _ in 0..<100 { touch.step(dt: 1.0 / 60, input: input(character, at: 2), targets: &targets) }
        precondition(!touch.isSettling)
    }

    // Distances in master pixels. Keep the eye line (or Rocky's shell)
    // intact while the palm visibly swings relative to its own joint.
    private static func joints() {
        typealias P = SIMD2<Float>
        let marks: [(String, String, P, P, P, P)] = [
            ("whale", "idle", .init(255, 115), .init(291, 113), .init(178, 156), .init(211, 243)),
            ("whale", "chibi", .init(268, 229), .init(349, 218), .init(187, 287), .init(222, 363))
        ]
        for (name, pose, a, b, hand, hinge) in marks {
            var low = P(repeating: .infinity), high = -low
            for i in 0...36 {
                let walk = PetWalk(character: name, poseKey: pose, phase: Float(i) * .pi / 12,
                                   direction: 0, amount: 1)!
                func shift(_ p: P) -> P { walk.profile.weights(at: p / 640).offset(walk.pose) * 640 }
                precondition(abs(simd_distance(a, b) - simd_distance(a + shift(a), b + shift(b))) < 0.06)
                let relative = shift(hand) - shift(hinge)
                low = simd_min(low, relative)
                high = simd_max(high, relative)
            }
            precondition((10...34).contains(simd_length(high - low)), "Arm travel outside range for \(name) \(pose)")
        }
    }

    private static func suspended(_ character: String, pose: String = "idle") {
        let director = PetRigChoreographer()
        let rig = PetSkeletonRigState()
        let feet = character == "pup" || character == "whale"
        var paused = SIMD2<Float>.zero
        for frame in 0...315 {
            let angle: Float = frame < 32 ? 0.28 : (frame < 64 ? -0.28 : 0)
            let drag: Float? = frame < 174 ? angle : nil
            let state = input(character, at: 1 + Double(frame) / 60, pose: pose, drag: drag)
            let targets = director.computeTargets(input: state)
            let u = rig.step(dt: 1.0 / 60, character: character, poseKey: pose, targets: targets, isDragging: state.isDragging)
            if frame == 32 && feet {
                // The wrist is already reversing, but the hanging feet
                // should still be trailing the previous direction.
                precondition(u.header.x == 10 && targets.step!.left.x < 0)
                precondition(targets.step!.left.y > targets.step!.right.y)
            }
            let arm = character == "rocky" ? u.b6 : u.b5
            let hand = u.displacement(at: .init(arm.capsule.x, arm.capsule.y))
            if frame == 145 { paused = hand }
            if frame == 173 { precondition(simd_distance(hand, paused) < 0.001, "Hand still swinging after a pause") }
        }
        precondition(!rig.isSettling() && rig.lastUniforms.header.x == 8)
    }

    private static func highFive(_ character: String, side: Float, hz: Int) -> Float {
        let rig = PetSkeletonRigState()
        var touch = PetTouchState()
        touch.highFive(side: side, now: 1)
        var peak: Float = 0
        for frame in 0...(2 * hz) {
            let state = input(character, at: 1 + Double(frame) / Double(hz))
            var targets = PetSkeletonTargets()
            touch.step(dt: 1 / Float(hz), input: state, targets: &targets)
            if frame == 0 { precondition(targets.bones[side < 0 ? 5 : 6].dy == 0) }
            let u = rig.step(dt: 1 / Double(hz), character: character, poseKey: "idle", targets: targets, isDragging: false)
            let wrist = side < 0 ? u.b5 : u.b6
            let pt = SIMD2(wrist.capsule.x, wrist.capsule.y)
            let delta = u.displacement(at: pt)
            let hit = u.sourcePoint(for: pt + delta)
            precondition(simd_distance(hit, pt) < 0.003)
            precondition(PetTouchState.pawSide(character: character, u: Double(hit.x), v: Double(hit.y)) == side)
            peak = max(peak, -delta.y)
            if frame == hz * 2 { precondition(simd_length(delta) < 0.001) }
        }
        precondition(peak > 0.008 && peak < 0.046, "\(character) paw lift \(peak)")
        return peak
    }

    private static func guidePawFoldFree(_ character: String) {
        for side: Float in [-1, 1] {
            for drag in [SIMD2<Float>(-120, -120), SIMD2<Float>(120, 120), SIMD2<Float>(120, -120)] {
                let rig = PetSkeletonRigState()
                let director = PetRigChoreographer()
                var touch = PetTouchState()
                touch.highFive(side: side, now: 1)
                touch.guidePaw(side: side, dx: CGFloat(drag.x), dy: CGFloat(drag.y), size: 120)
                for i in 0...36 {
                    let state = input(character, at: 1 + Double(i) / 60)
                    var targets = director.computeTargets(input: state)
                    touch.step(dt: 1.0 / 60, input: state, targets: &targets)
                    let u = rig.step(dt: 1.0 / 60, character: character, poseKey: "idle", targets: targets, isDragging: false)
                    guard i % 6 == 0 else { continue }
                    func vertex(_ x: Int, _ y: Int) -> SIMD2<Float> {
                        let p = SIMD2(Float(x) / 24, Float(y) / 32)
                        return p + u.displacement(at: p)
                    }
                    func oriented(_ a: SIMD2<Float>, _ b: SIMD2<Float>, _ c: SIMD2<Float>) -> Bool {
                        let edge = b - a, v = c - a
                        return edge.x * v.y > edge.y * v.x
                    }
                    for x in 0..<24 {
                        for y in 0..<32 {
                            let a = vertex(x, y), b = vertex(x + 1, y), c = vertex(x, y + 1), d = vertex(x + 1, y + 1)
                            precondition(oriented(a, b, c) && oriented(b, d, c), "\(character) guidePaw folded near \(x), \(y)")
                        }
                    }
                }
                touch.release()
                var targets = PetSkeletonTargets()
                touch.step(dt: 1.0 / 60, input: input(character, at: 2), targets: &targets)
                precondition(targets.bones[2].angle == 0, "Paw release triggered a face rub")
                for _ in 0..<120 { touch.step(dt: 1.0 / 60, input: input(character, at: 3), targets: &targets) }
                precondition(!touch.isSettling)
            }
        }
    }

    static func typing(_ dog: String, hz: Int) -> SIMD2<Float> {
        let rig = PetSkeletonRigState()
        let director = PetRigChoreographer()
        var peak = SIMD2<Float>.zero
        for frame in 1...(hz * 2) {
            let state = input(dog, at: Double(frame) / Double(hz), mood: "working", pose: "working_b")
            let u = rig.step(dt: 1 / Double(hz), character: dog, poseKey: state.poseKey,
                             targets: director.computeTargets(input: state), isDragging: false)
            func offset(_ x: Float, _ y: Float) -> SIMD2<Float> {
                u.displacement(at: SIMD2(x, y) / 640) * 640
            }
            let left = -offset(dog == "pup" ? 240 : 280, 360).y
            let right = -offset(dog == "pup" ? 320 : 368, 360).y
            if max(left, right) > 6 { precondition(min(left, right) < 1) }
            peak = simd_max(peak, .init(left, right))
            for point in [offset(400, 120), offset(428, 340), offset(332, 480)] {
                precondition(simd_length(point) < 0.1, "Desk moved during typing")
            }
        }
        precondition(peak.min() > 5 && peak.max() < 12, "\(dog) key travel \(peak)")
        return peak
    }

    static func run() {
        precondition(MemoryLayout<PetSkeletonUniforms>.stride == 528)
        joints()
        for ch in ["pup", "golden", "whale", "rocky"] { suspended(ch) }
        suspended("whale", pose: "chibi")
        for ch in ["pup", "whale", "rocky", "joi"] {
            let a = danceCycle(ch, hz: 60)
            let b = danceCycle(ch, hz: 120)
            precondition(simd_length(a - b) < 0.002)
            let director = PetRigChoreographer()
            let beat1 = director.computeTargets(input: input(ch, at: 0.63, dance: 0.375))
            let beat2 = director.computeTargets(input: input(ch, at: 1.05, dance: 0.625))
            precondition(beat1.step!.right.y < -0.02 && beat2.step!.left.y < -0.02)
            for state in [input(ch, at: 1, walk: 1, reduce: true), input(ch, at: 1, walk: 1, atlas: true),
                          input(ch, at: 1, walk: 1, mood: "sleep")] {
                let disabled = director.computeTargets(input: state)
                precondition(disabled.step == nil && disabled.rigStrength == 0)
            }
        }
        gesture("whale", kind: .hoverGreet, hand: .init(7.0 / 24, 7.0 / 32), minimum: 0.020)
        gesture("rocky", kind: .clawTap, hand: .init(22.0 / 24, 13.0 / 32), minimum: 0.030)
        gesture("joi", kind: .hoverGreet, hand: .init(10.0 / 24, 8.0 / 32), minimum: 0.008)
        gesture("joi", kind: .hoverGreet, hand: .init(15.0 / 24, 16.0 / 32), minimum: 0.010)
        strongRub("pup", landmarks: [.init(0.37, 0.348), .init(0.556, 0.356), .init(0.46, 0.407)])
        strongRub("golden", landmarks: [.init(0.412, 0.348), .init(0.590, 0.383), .init(0.492, 0.435)])
        strongRub("rocky", landmarks: [.init(0.41, 0.46), .init(0.578, 0.46), .init(0.512, 0.334)])
        strongRub("whale", landmarks: [.init(0.399, 0.18), .init(0.455, 0.177), .init(0.428, 0.219)])
        strongRub("joi", landmarks: [.init(0.493, 0.093), .init(0.528, 0.093), .init(0.510, 0.129)])
        for angle: Float in [-1, 0, 0.4, 1] {
            precondition(abs(PetTarsArticulator.hingeAngle(angle, limit: 0.20)) <= 0.20)
        }
        for dog in ["pup", "golden"] {
            precondition(simd_distance(typing(dog, hz: 60), typing(dog, hz: 120)) < 0.25)
            guidePawFoldFree(dog)
            for side: Float in [-1, 1] {
                let a = highFive(dog, side: side, hz: 60)
                let b = highFive(dog, side: side, hz: 120)
                precondition(abs(a - b) < 0.002)
            }
        }
        var corrupt = PetSkeletonRigState().lastUniforms
        for badCount: Float in [Float.nan, -1, 99] {
            corrupt.header.x = badCount
            let d = corrupt.displacement(at: SIMD2(0.5, 0.5))
            precondition(d.x.isFinite && d.y.isFinite && simd_length(d) < 0.0001)
        }

        let director = PetRigChoreographer()
        director.triggerReaction(.poke, now: 0, duration: 1, sign: 1)
        let before = director.computeTargets(input: input("whale", at: 0.139999))
        let after = director.computeTargets(input: input("whale", at: 0.140001))
        precondition(abs(after.bones[3].angle - before.bones[3].angle) < 0.001)
        var previous: Float = 0
        for i in 0...120 {
            let state = input("whale", at: 3600 + Double(i) / 120, warmth: Float(i) / 120)
            let angle = director.computeTargets(input: state).bones[2].angle
            precondition(abs(angle - previous) < 0.004)
            previous = angle
        }
    }
}
