import CoreGraphics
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
                let toeX: Float = pose == "chibi" ? 266 : 244
                let toe = SIMD2<Float>(toeX, 577) / 640
                let moved = toe + profile.weights(at: toe).offset(walk.pose)
                precondition(simd_distance(walk.sourcePoint(for: moved, right: false), toe) < 0.002)
            }
        }
    }

    // Validate against actual opaque pixels, independent of the hand-measured
    // landmarks. A centre split can put both shoes on the same support.
    private static func shoeChannels(_ id: String) {
        let profile = PetWalkProfile(character: id, pose: "idle")!
        let image = PetArtCache.image(for: id)!
        precondition(image.width == 640 && image.height == 640)
        let ctx = CGContext(data: nil, width: 640, height: 640, bitsPerComponent: 8, bytesPerRow: 640 * 4,
                            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: 640, height: 640))
        let rgba = ctx.data!.assumingMemoryBound(to: UInt8.self)
        func alpha(_ x: Int, _ y: Int) -> UInt8 { rgba[4 * (y * 640 + x) + 3] }
        for y in Int(profile.splitStart)..<600 {
            let x = Int(profile.seam(at: Float(y)).rounded())
            precondition(alpha(x, y) < 32, "Seam cuts \(id) at \(x),\(y)")
        }
        var count = [0, 0]
        for x in 0..<640 where alpha(x, 582) > 160 {
            let p = SIMD2<Float>(Float(x), 582) / 640
            let weights = profile.weights(at: p)
            let side = Float(x) < profile.seam(at: 582) ? 0 : 1
            count[side] += 1
            for support in 0...1 {
                let phase = Float.pi * (0.5 + Float(support))
                let shift = weights.offset(PetWalkPose(front: phase, amount: 1)) * 640
                precondition(side == support ? shift.y < -18 : simd_length(shift) < 0.01)
            }
        }
        precondition(count.min()! >= 24, "Missing foot in \(id)")
    }

    private static func puppy(hz: Int) -> [CGRect] {
        let layout = PetLayoutMetrics.forSize("md", character: "pup")
        var physics = PetPhysicsState()
        physics.triggerRoamWalk(character: "pup", origin: .zero, size: layout.panelSize, targetX: 220, duration: 5, now: 0)
        var unique = [CGRect]()
        for i in 0...(3 * hz) {
            let step = physics.tick(dt: 1 / Double(hz), now: Double(i) / Double(hz), character: "pup", charSize: layout.charSize)
            precondition(step.movedOrigin == nil && step.settledOrigin == nil && physics.gait.amount == 0)
            if i == 3 * hz { break }
            let frame = physics.walkFrame!
            precondition(!frame.flipX && frame.frameBlend == 0 && frame.fps == 24)
            if unique.last != frame.pixelCropRect { unique.append(frame.pixelCropRect) }
        }
        precondition(!physics.isWalking && physics.walkFrame == nil && unique.count == 72)
        _ = physics.tick(dt: 1 / Double(hz), now: 5, character: "pup", charSize: layout.charSize)
        precondition(!physics.isActive(now: 5))
        physics.triggerRoamWalk(character: "pup", origin: .zero, size: layout.panelSize, targetX: 120, duration: 1, now: 6)
        physics.holdWalkGuide(true)
        _ = physics.tick(dt: 1 / Double(hz), now: 8.26, character: "pup", charSize: layout.charSize)
        // The drag repeats frames 14..<38, then plays the original outro.
        precondition(physics.walkFrame?.pixelCropRect == unique[30])
        physics.holdWalkGuide(false)
        _ = physics.tick(dt: 1 / Double(hz), now: 9.98, character: "pup", charSize: layout.charSize)
        precondition(physics.walkFrame?.pixelCropRect == unique.last)
        _ = physics.tick(dt: 1 / Double(hz), now: 10.02, character: "pup", charSize: layout.charSize)
        precondition(!physics.isWalking && physics.walkFrame == nil)
        return unique
    }

    private static func drag(_ id: String, pose: String, hz: Int) {
        var pet = PetPhysicsState()
        let dt = 1 / Double(hz)
        func move(_ x: Double, _ y: Double, at time: Double) {
            let point = CGPoint(x: x, y: y)
            _ = pet.updateDrag(pointer: point, origin: point, now: time)
        }
        func tick(_ now: Double) {
            let result = pet.tick(dt: dt, now: now, character: id, charSize: 160, pose: pose)
            precondition(result.movedOrigin == nil && result.settledOrigin == nil)
        }
        _ = pet.beginDrag(pointer: .zero, origin: .zero, character: id, pose: pose,
                          wakeEnd: 0, reduceMotion: false, now: 0)
        move(4, 0, at: 0.1)
        precondition(pet.isDragging && !pet.isWalking && !pet.isLifted)
        let clip = pet.gait.clip
        if id == "joi" {
            let expected = pose == "cyber" ? pose : "coat"
            precondition(clip?.walkingPose == expected, "Incorrect drag take for \(pose)")
        }
        let loop = clip?.dragLoop(id)
        var frames = Set<Int>()
        var peaks = 0
        var previous: Float = 0
        // Coalesced pointer callbacks at 15 Hz must sustain a multi-cycle
        // drag at both refresh rates without repeatedly turning or lifting.
        for i in 0..<(10 * hz) {
            let time = 1 + Double(i) * dt
            if i % (hz / 15) == 0 { move(-10 - (time - 1) * 52, 0, at: time) }
            tick(time)
            let body = pet.pose(now: time, phase: time, character: id)
            precondition(pet.isWalking && body.angle == 0 && body.liftY == 0 && body.dragAccelX == 0)
            if let loop, let frame = pet.walkFrame {
                let r = frame.pixelCropRect
                let index = Int(r.minY / r.height) * (frame.image.width / Int(r.width)) + Int(r.minX / r.width)
                precondition(frame.flipX == (id == "rocky"))
                if i >= 5 * hz { frames.insert(index); precondition(loop.contains(index), "Replayed intro or outro in \(id)/\(pose) at \(hz)Hz: \(index)") }
            } else {
                precondition(pet.gait.direction == 0 && (i < hz || pet.gait.amount > 0.99))
                if pet.gait.phase < previous { peaks += 1 }
                previous = pet.gait.phase
            }
        }
        if let loop { precondition(frames == Set(loop)) } else { precondition(peaks >= 8) }
        // A small reversal is jitter, a sustained one changes heading.
        move(-524, 1, at: 11)
        precondition(pet.walkDirectionX < 0)
        move(-490, 1, at: 11.03)
        precondition(pet.walkDirectionX > 0 && pet.walkFrame?.flipX != true)
        for i in 1...(5 * hz) { tick(11.03 + Double(i) * dt) }
        precondition(pet.isDragging && !pet.isWalking && pet.walkFrame == nil && pet.gait.amount == 0,
                     "\(id) didn't settle at \(hz) Hz, walk \(pet.isWalking) amount \(pet.gait.amount)")
        move(-490, 40, at: 17)
        tick(17)
        precondition(pet.isWalking)
        move(-420, 75, at: 17.02)
        let release = pet.endDrag(origin: .zero, size: .zero, character: id, now: 17.02)
        precondition(!release.flung && !pet.isDragging && !pet.isFlinging && release.impactNorm == 0)
        for i in 1...(5 * hz) { tick(17.02 + Double(i) * dt) }
        precondition(!pet.isActive(now: 23) && pet.walkFrame == nil && pet.gait.clip == nil)
    }

    private static func resumeDuringOutro(hz: Int) {
        var pet = PetPhysicsState()
        _ = pet.beginDrag(pointer: .zero, origin: .zero, character: "joi", pose: "coat",
                          wakeEnd: 0, reduceMotion: false, now: 0)
        let clip = pet.gait.clip!
        let end = Double(clip.dragLoop("joi").upperBound) / clip.fps
        let dt = 1 / Double(hz)
        // Pause long enough to pass the loop cut, then resume four frames
        // before the original take ends. Preserve every settling frame.
        for i in 0..<(hz * 4) {
            let t = Double(i) * dt
            if t < end - 0.5 || t >= clip.duration - 4 / clip.fps {
                _ = pet.updateDrag(pointer: .zero, origin: CGPoint(x: 10 + 2 * i, y: 0), now: t)
            }
            _ = pet.tick(dt: dt, now: t, character: "joi", charSize: 160, pose: "coat")
            let frame = clip.slice(progress: t.truncatingRemainder(dividingBy: clip.duration) / clip.duration, flip: false)
            precondition(pet.isWalking && pet.walkFrame?.pixelCropRect == frame.pixelCropRect,
                         "Resume skipped the neutral stance at \(hz) Hz, t=\(t)")
        }
    }

    // Check the delivered artwork as well as the clock. Compare premultiplied
    // thumbnails so transparent RGB padding cannot dominate a silhouette jump.
    private static func checkRunwaySeam(_ clip: PetWalkClip, _ character: String = "joi") {
        let loop = clip.dragLoop(character)
        let side = 88, bytes = side * side * 4
        let rect = CGRect(x: 0, y: 0, width: side, height: side)
        let context = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8,
                                bytesPerRow: side * 4, space: CGColorSpaceCreateDeviceRGB(),
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.interpolationQuality = .high
        context.setBlendMode(.copy)
        func thumbnail(_ index: Int) -> [UInt8] {
            let frame = clip.slice(progress: (Double(index) + 0.5) / Double(clip.frameCount), flip: false)
            context.draw(frame.image.cropping(to: frame.pixelCropRect)!, in: rect)
            return Array(UnsafeBufferPointer(start: context.data!.assumingMemoryBound(to: UInt8.self), count: bytes))
        }
        func difference(_ a: [UInt8], _ b: [UInt8]) -> Int {
            var total = 0
            for i in a.indices { total += abs(Int(a[i]) - Int(b[i])) }
            return total
        }
        let first = thumbnail(loop.lowerBound)
        var previous = first, samples: [Int] = []
        for i in loop.dropFirst() {
            let next = thumbnail(i)
            samples.append(difference(previous, next))
            previous = next
        }
        let seam = difference(previous, first), median = samples.sorted()[samples.count / 2]
        if DesktopPetState.isAiPersona(character) || (character == "joi" && clip.walkingPose == "cyber") {
            // A perfectly still seam can hide a foot reset. Catch empty
            // holds and internal cuts even when the endpoint pair matches.
            precondition(seam > median / 4 && samples.allSatisfy { $0 > median / 6 && $0 < 3 * median },
                         "Hold or cut inside \(clip.clipKey)")
        }
        precondition(median > 0 && seam < 2 * median, "Runway cut \(clip.clipKey): \(seam) vs median \(median)")
    }

    private static func shortRunwayDrag() {
        var pet = PetPhysicsState()
        _ = pet.beginDrag(pointer: .zero, origin: .zero, character: "joi", pose: "coat",
                          wakeEnd: 0, reduceMotion: false, now: 0)
        _ = pet.updateDrag(pointer: .zero, origin: CGPoint(x: 14, y: 0), now: 0)
        let clip = pet.gait.clip!
        precondition(clip.frameCount == 72 && clip.dragLoop("joi") == 4..<65)
        func frame(at index: Int) -> CGRect? {
            _ = pet.tick(dt: 1 / clip.fps, now: (Double(index) + 0.5) / clip.fps, character: "joi", charSize: 160)
            return pet.walkFrame?.pixelCropRect
        }
        for index in 0...8 {
            precondition(frame(at: index) == clip.slice(progress: (Double(index) + 0.5) / 72, flip: false).pixelCropRect)
        }
        _ = pet.endDrag(origin: .zero, size: .zero, character: "joi", now: 8.5 / 24)
        for index in 9...16 {
            let target = Double(16 - index)
            precondition(frame(at: index) == clip.slice(progress: (target + 0.5) / 72, flip: false).pixelCropRect)
        }
        precondition(frame(at: 17) == nil)
        // A standalone stroll still plays the complete performance.
        pet.triggerStroll(character: "joi", origin: .zero, size: .zero, now: 0)
        precondition(frame(at: 60) == clip.slice(progress: 60.5 / 72, flip: false).pixelCropRect)
        precondition(frame(at: 72) == nil)
    }

    private static func resumeAtContact(_ id: String, pose: String? = nil) {
        var pet = PetPhysicsState()
        let activePose = pose ?? DesktopPetState.defaultPose(for: id)
        _ = pet.beginDrag(pointer: .zero, origin: .zero, character: id, pose: activePose,
                          wakeEnd: 0, reduceMotion: false, now: 0)
        func step(_ t: Double, _ x: CGFloat) {
            _ = pet.updateDrag(pointer: .zero, origin: CGPoint(x: x, y: 0), now: t)
            _ = pet.tick(dt: 1 / 120, now: t, character: id, charSize: 160, pose: activePose)
        }
        let contact = PetGaitClock.stepTime(id, pose: activePose)
        step(0, 8)
        step(0.2, 30)
        step(contact + 0.09, 30)
        let planted = pet.gait
        precondition(abs(planted.phase - .pi) < 0.001 && abs(planted.amount - 0.5) < 0.001)
        step(contact + 0.09 + 1 / 120, 35)
        precondition(abs(pet.gait.phase - planted.phase) < 0.07 && abs(pet.gait.amount - planted.amount) < 0.10)
    }

    private static func dragGuards() {
        var pet = PetPhysicsState()
        for (id, reduced, wakeEnd) in [("pup", true, 0.0), ("pup", false, 2.4),
                                       ("custom:no-walk", false, 0.0)] {
            _ = pet.beginDrag(pointer: .zero, origin: .zero, character: id, pose: "idle",
                              wakeEnd: wakeEnd, reduceMotion: reduced, now: 0)
            _ = pet.updateDrag(pointer: .zero, origin: CGPoint(x: 42, y: 0), now: 0.1)
            precondition(!pet.isWalking && pet.walkFrame == nil)
            if wakeEnd > 0 {
                _ = pet.updateDrag(pointer: .zero, origin: CGPoint(x: 77, y: 2), now: 2.5)
                precondition(pet.isWalking)
            }
            pet.cancelDrag()
            precondition(!pet.isDragging && !pet.isWalking && !pet.isLifted && pet.walkFrame == nil)
        }
    }

    static func run() {
        precondition(MemoryLayout<PetWalkPose>.stride == 48 && MemoryLayout<PetWalkVertex>.stride == 112)
        precondition(puppy(hz: 60) == puppy(hz: 120))
        for hz in [60, 120] {
            for id in ["pup", "rocky", "joi", "whale", "tars", "claude", "chatgpt", "gemini", "grok"] {
                drag(id, pose: DesktopPetState.defaultPose(for: id), hz: hz)
            }
            drag("whale", pose: "chibi", hz: hz)
            resumeDuringOutro(hz: hz)
        }
        for pose in ["idle", "chibi"] { checkRunwaySeam(PetWalkClip.load("whale", pose: pose)!, "whale") }
        var seated = PetPhysicsState()
        _ = seated.beginDrag(pointer: .zero, origin: .zero, character: "golden", pose: "idle", wakeEnd: 0, reduceMotion: false, now: 0)
        _ = seated.updateDrag(pointer: .zero, origin: .init(x: 90, y: 40), now: 0.1)
        precondition(seated.isDragging && !seated.isWalking && !seated.isLifted && seated.walkFrame == nil)
        _ = seated.endDrag(origin: .zero, size: .zero, character: "golden", now: 0.1)
        seated.triggerStroll(character: "golden", origin: .zero, size: .zero, now: 1)
        precondition(seated.isWalking && seated.walkFrame != nil)
        for id in ["claude", "gemini", "chatgpt", "grok"] {
            shoeChannels(id)
            geometry(id, pose: "idle")
            if let clip = PetWalkClip.load(id) {
                precondition(clip.frameCount == 72 && clip.fps == 24 && clip.bundled)
                checkRunwaySeam(clip, id)
            } else {
                let bin = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent()
                let file = bin.appendingPathComponent("../assets/pet/\(id)/walk.webp")
                precondition(!FileManager.default.fileExists(atPath: file.path), "\(id) walk failed frame validation")
                resumeAtContact(id)
            }
        }
        shortRunwayDrag()
        resumeAtContact("tars")
        // Non-chibi whale moods/outfits must route to bundled 24fps whale/walk.webp (zero mesh warp).
        precondition(PetWalkClip.load("whale", pose: "hoodie") != nil)
        precondition(PetWalkClip.load("whale", pose: "r1") != nil)
        // Continuous looping stroll keeps walking past a single clip cycle until explicitly stopped.
        do {
            var loopPet = PetPhysicsState()
            loopPet.triggerStroll(character: "pup", origin: .zero, size: .zero, now: 0, continuous: true)
            for i in 1...480 {
                _ = loopPet.tick(dt: 1.0 / 60.0, now: Double(i) / 60.0, character: "pup", charSize: 160, pose: "idle")
            }
            precondition(loopPet.isWalking && loopPet.continuousWalk && loopPet.walkFrame != nil)
            loopPet.stopContinuousWalk(now: 8.0)
            precondition(!loopPet.continuousWalk)
            for i in 1...180 {
                _ = loopPet.tick(dt: 1.0 / 60.0, now: 8.0 + Double(i) / 60.0, character: "pup", charSize: 160, pose: "idle")
            }
            precondition(!loopPet.isWalking && loopPet.walkFrame == nil)

            // TARS finishes its step. Joi stops before toe-off on this loop.
            for (ch, ps) in [("tars", "idle"), ("joi", "sync")] {
                var fPet = PetPhysicsState()
                fPet.triggerStroll(character: ch, origin: .zero, size: .zero, now: 0, pose: ps, continuous: true)
                for i in 1...480 {
                    _ = fPet.tick(dt: 1.0 / 60.0, now: Double(i) / 60.0, character: ch, charSize: 160, pose: ps)
                }
                precondition(fPet.isWalking && fPet.continuousWalk)
                fPet.stopContinuousWalk(now: 8.0)
                precondition(!fPet.continuousWalk)
                for i in 1...75 {
                    _ = fPet.tick(dt: 1.0 / 60.0, now: 8.0 + Double(i) / 60.0, character: ch, charSize: 160, pose: ps)
                }
                precondition(!fPet.isWalking && fPet.gait.amount == 0, "\(ch)/\(ps) failed to settle promptly after stopContinuousWalk")
            }
        }
        dragGuards()
        for id in ["golden", "rocky", "joi"] {
            precondition(PetWalkProfile(character: id, pose: "idle") == nil)
            if PetWalkClip.load(id) != nil { continue }
            var pet = PetPhysicsState()
            pet.triggerStroll(character: id, origin: .zero, size: .zero, now: 0)
            pet.triggerRoamWalk(character: id, origin: .zero, size: .zero, targetX: 99, duration: 1, now: 0)
            pet.triggerChase(character: id, origin: .zero, size: .zero, now: 0)
            precondition(!pet.isWalking && !pet.isActive(now: 0) && pet.walkFrame == nil)
        }
        for id in ["tars", "custom:probe"] {
            let a = route(character: id, hz: 60), b = route(character: id, hz: 120)
            for (x, y) in zip(a, b) { precondition(abs(x - y) < 0.01, "Different gait at 120 Hz") }
        }
        geometry("whale", pose: "idle")
        for pose in ["sync", "rain", "noir", "error"] {
            precondition(PetArtCache.isBundled("joi", pose: pose))
            precondition(PetWalkClip.load("joi", pose: pose) == nil)
            precondition(PetWalkProfile(character: "joi", pose: pose) == nil)
            let actor = PetWalkClip.forMotion("joi", pose: pose)!
            precondition(actor.walkingPose == "coat" && actor.clipKey == PetWalkClip.load("joi")?.clipKey)
            for hz in [60, 120] { drag("joi", pose: pose, hz: hz) }
        }
        for style in ["coat", "cyber", "billboard"] {
            let pose = DesktopPetState.resolvePoseKey(character: "joi", mood: "idle", style: style, altFrame: false)
            precondition(PetArtCache.isBundled("joi", pose: pose))
            precondition(PetWalk(character: "joi", poseKey: pose, phase: 1, direction: 0, amount: 1) == nil)
            let clip = PetWalkClip.forMotion("joi", pose: pose)!
            precondition(clip.walkingPose == pose)
            checkRunwaySeam(clip)
            for hz in [60, 120] { drag("joi", pose: pose, hz: hz) }
        }
        var guardClock = PetGaitClock()
        precondition(guardClock.startDrag("joi", pose: "error"))
        precondition(!guardClock.startDrag("joi", pose: "hologram"))
        let whale = DesktopPetState.parse(["character": "whale", "style": "chibi"])
        precondition(whale.style == "chibi" && PetArtCache.isBundled("whale", pose: "chibi"))
        geometry("whale", pose: whale.style)
        precondition(PetWalk(character: "joi", poseKey: "coat", phase: 0, direction: 1, amount: 0) == nil)
        precondition(PetWalkProfile(character: "pup", pose: "idle") == nil)
        precondition(PetWalkProfile(character: "custom:pup", pose: "idle") == nil)
    }
}
