import Foundation
import simd

enum PetWalkProbe {
    private static func route(character: String, hz: Int) -> [Float] {
        let layout = PetLayoutMetrics.forSize("md", character: character)
        var physics = PetPhysicsState()
        let dx = PetGaitClock.stride(character) * layout.charSize * 4
        physics.triggerRoamWalk(character: character, origin: .zero, size: layout.panelSize, targetX: dx, duration: 4, now: 0)
        var phases = [Float]()
        if PetGaitClock.facesViewer(character) {
            var near: Float = 0
            var lifts = [Int]()
            var swinging = 0
            for i in 1...(hz * 9) {
                let now = Double(i) / Double(hz)
                let step = physics.tick(dt: 1 / Double(hz), now: now, character: character, charSize: layout.charSize)
                precondition(step.movedOrigin == nil && step.settledOrigin == nil, "Frontal walk moved the window")
                let g = physics.gait
                precondition(g.direction == 0 && g.proximity <= 1 && g.proximity >= 0)
                if physics.isWalking { precondition(g.proximity >= near) }
                near = g.proximity
                if i % (hz / 30) == 0 {
                    phases.append(contentsOf: [sin(g.phase) * g.amount, cos(g.phase) * g.amount, g.amount, near])
                }
                if let walk = PetWalk(character: character, poseKey: "idle",
                                      phase: g.phase, direction: g.direction, amount: g.amount) {
                    let f = walk.pose.feet
                    let leg = f.y > 0.05 ? -1 : (f.w > 0.05 ? 1 : 0)
                    if leg != 0 && leg != swinging { lifts.append(leg) }
                    swinging = leg
                }
                if i == 5 * hz / 2 { precondition(near == 1 && g.amount == 0) }
            }
            if character != "tars" { precondition(lifts == [-1, 1, -1]) }
            precondition(!physics.isActive(now: 9) && near == 0)
            return phases
        }
        for i in 1...(hz * 4) {
            let step = physics.tick(dt: 1 / Double(hz), now: Double(i) / Double(hz), character: character, charSize: layout.charSize)
            guard let x = (step.movedOrigin ?? step.settledOrigin)?.x else { preconditionFailure("Lost walking panel") }
            if i % (hz / 30) == 0 {
                let phase = physics.walkStridePhase
                phases.append(contentsOf: [sin(phase), cos(phase), physics.gait.amount])
                let expected = x * 8 * .pi / dx
                precondition(abs(sin(Double(phase) - expected)) < 0.33, "Panel and stance out of phase")
            }
        }
        precondition(!physics.isWalking && physics.gait.amount > 0 && physics.isActive(now: 4))
        for i in 1...(hz / 3) {
            _ = physics.tick(dt: 1 / Double(hz), now: 4 + Double(i) / Double(hz), character: character, charSize: layout.charSize)
        }
        precondition(physics.gait.amount == 0 && !physics.isActive(now: 4.5))
        return phases
    }

    private static func geometry(_ id: String, pose: String) {
        let profile = PetWalkProfile(character: id, pose: pose)!
        let grid = profile.vertices()
        let cols = PetWalkProfile.columns, rows = PetWalkProfile.rows
        let pitch = cols + 2
        precondition(grid.count == pitch * (rows + 1))
        let distance = Float(PetGaitClock.stride(id))
        var points = [SIMD2<Float>](repeating: .zero, count: grid.count)
        func oriented(_ a: Int, _ b: Int, _ c: Int) -> Bool {
            let u = points[b] - points[a], v = points[c] - points[a]
            return (u.x * v.y - u.y * v.x) * Float(rows * cols) > 0.16
        }
        let headings: [Float] = PetGaitClock.facesViewer(id) ? [-1, 0, 1] : [-1, 1]
        for direction in headings {
            for frame in 0..<(direction == 0 ? 36 : 24) {
                let t = Float(frame) / 24
                let walk = PetWalk(character: id, poseKey: pose, phase: 2 * .pi * t, direction: direction, amount: 1)!
                let f = walk.pose.feet
                let planted = t < 0.5 ? f.z : f.x
                let world = planted / 640 + t * distance * direction
                if direction != 0 {
                    precondition(abs(world - direction * distance * (t < 0.5 ? 0.25 : 0.75)) < 0.0001)
                }
                precondition(min(f.y, f.w) == 0)
                for i in grid.indices {
                    let v = grid[i]
                    points[i] = SIMD2(v.source.x, v.source.y) + v.offset(walk.pose)
                }
                for y in 0..<rows {
                    for x in 0..<cols {
                        let a = y * pitch + x + (x >= profile.seamColumn ? 1 : 0)
                        let b = a + 1, c = a + pitch, d = c + 1
                        precondition(oriented(a, b, c) && oriented(b, d, c), "Fold in \(id)/\(pose), \(x) \(y), \(frame)")
                    }
                }
                let toe = SIMD2<Float>(pose == "chibi" ? 266 : 244, 577) / 640
                let moved = toe + profile.weights(at: toe).offset(walk.pose)
                precondition(simd_distance(walk.sourcePoint(for: moved, right: false), toe) < 0.002)
            }
        }
    }

    private static func puppy(hz: Int) -> [CGRect] {
        let layout = PetLayoutMetrics.forSize("md", character: "pup")
        var physics = PetPhysicsState()
        physics.triggerRoamWalk(character: "pup", origin: .zero, size: layout.panelSize, targetX: 220, duration: 5, now: 0)
        var unique = [CGRect]()
        for i in 0...(2 * hz) {
            let step = physics.tick(dt: 1 / Double(hz), now: Double(i) / Double(hz), character: "pup", charSize: layout.charSize)
            precondition(step.movedOrigin == nil && step.settledOrigin == nil && physics.gait.amount == 0)
            if i == 2 * hz { break }
            let frame = physics.walkFrame!
            precondition(!frame.flipX && frame.frameBlend == 0 && frame.fps == 24)
            if unique.last != frame.pixelCropRect { unique.append(frame.pixelCropRect) }
        }
        precondition(!physics.isWalking && physics.walkFrame == nil && unique.count == 48)
        _ = physics.tick(dt: 1 / Double(hz), now: 5, character: "pup", charSize: layout.charSize)
        precondition(!physics.isActive(now: 5))
        physics.triggerRoamWalk(character: "pup", origin: .zero, size: layout.panelSize, targetX: 120, duration: 1, now: 6)
        physics.holdWalkGuide(true)
        _ = physics.tick(dt: 1 / Double(hz), now: 8.26, character: "pup", charSize: layout.charSize)
        precondition(physics.walkFrame?.pixelCropRect == unique[6])
        physics.holdWalkGuide(false)
        _ = physics.tick(dt: 1 / Double(hz), now: 9.97, character: "pup", charSize: layout.charSize)
        precondition(physics.walkFrame?.pixelCropRect == unique.last)
        _ = physics.tick(dt: 1 / Double(hz), now: 10, character: "pup", charSize: layout.charSize)
        precondition(!physics.isWalking && physics.walkFrame == nil)
        return unique
    }

    static func run() {
        precondition(MemoryLayout<PetWalkPose>.stride == 48 && MemoryLayout<PetWalkVertex>.stride == 112)
        precondition(puppy(hz: 60) == puppy(hz: 120))
        for id in ["golden", "rocky", "joi"] {
            precondition(PetWalkProfile(character: id, pose: "idle") == nil)
            if id != "golden" && PetWalkClip.load(id) != nil { continue }
            var pet = PetPhysicsState()
            pet.triggerStroll(character: id, origin: .zero, size: .zero, now: 0)
            pet.triggerRoamWalk(character: id, origin: .zero, size: .zero, targetX: 99, duration: 1, now: 0)
            pet.triggerChase(character: id, origin: .zero, size: .zero, now: 0)
            precondition(!pet.isWalking && !pet.isActive(now: 0) && pet.walkFrame == nil)
        }
        for id in ["whale", "tars", "custom:probe"] {
            let a = route(character: id, hz: 60), b = route(character: id, hz: 120)
            for (x, y) in zip(a, b) { precondition(abs(x - y) < 0.01, "Different gait at 120 Hz") }
            if id == "whale" { geometry(id, pose: "idle") }
        }
        for style in ["coat", "cyber", "rain", "sync", "noir", "billboard", "glitch"] {
            let pose = DesktopPetState.resolvePoseKey(character: "joi", mood: "idle", style: style, altFrame: false)
            precondition(PetArtCache.isBundled("joi", pose: pose))
            precondition(PetWalk(character: "joi", poseKey: pose, phase: 1, direction: 0, amount: 1) == nil)
        }
        let whale = DesktopPetState.parse(["character": "whale", "style": "chibi"])
        precondition(whale.style == "chibi" && PetArtCache.isBundled("whale", pose: "chibi"))
        geometry("whale", pose: whale.style)
        precondition(PetWalk(character: "joi", poseKey: "coat", phase: 0, direction: 1, amount: 0) == nil)
        precondition(PetWalkProfile(character: "pup", pose: "idle") == nil)
        precondition(PetWalkProfile(character: "custom:pup", pose: "idle") == nil)
    }
}
