import Foundation
import simd

enum PetTarsWalkProbe {
    private static func slab(_ index: Int, endurance: Bool, walk: PetTarsWalk, scale: Float = 1) -> PetTarsSlabUniforms {
        let bounds = endurance ? PetTarsArticulator.slabBoundsEndurance : PetTarsArticulator.slabBoundsIdle
        let b = bounds[index]
        var u = PetTarsSlabUniforms(
            viewportRect: .zero, slabUV: .init(b.u0, b.u1, 0.024, 0.946),
            rotAndPivot: .init(0.04, -0.03, 0.02, 0.49), offsetDepth: .init(0, 0, 0.016, 0.022),
            globalRigid: .init(0.01, 0.02, 0.03, scale), oledParams: .init(1, 0.7, 0, 0),
            styleParams: .init(1, 1, Float(index), 0), rimParams: .zero)
        walk.apply(to: &u)
        return u
    }

    // Project the painted sole bottom contour in sprite units for either outer crutch or inner core.
    private static func soleY(_ u: PetTarsSlabUniforms, endurance: Bool) -> Float {
        let idx = Int(u.styleParams.z)
        let a = u.rotAndPivot.z
        let pitch = u.rotAndPivot.x
        let hinge = u.rotAndPivot.w
        func edge(_ pixelX: Float, _ pixelY: Float) -> Float {
            let dx = pixelX / 640 - 0.5 * (u.slabUV.x + u.slabUV.y)
            let y = dx * sin(a) + (pixelY / 640 - hinge) * cos(a)
            let z = u.offsetDepth.z + y * sin(pitch) + u.offsetDepth.w * cos(pitch)
            let proj = (y * cos(pitch) - u.offsetDepth.w * sin(pitch)) / max(0.15, 1 - z * 0.62)
            return u.offsetDepth.y + hinge + proj
        }
        if idx == 1 || idx == 2 {
            return edge(0.5 * (u.slabUV.x + u.slabUV.y) * 640, 590)
        }
        let left = idx == 0
        if endurance {
            return left ? max(edge(174, 599), edge(193, 599), edge(238, 596))
                        : max(edge(427, 585), edge(447, 584), edge(485, 581))
        }
        return left ? max(edge(160, 592), edge(232, 591)) : max(edge(406, 590), edge(485, 589))
    }

    static func run() {
        for endurance in [false, true] {
            for direction: Float in [0, -1, 1] {
                var prevParts: [PetTarsSlabUniforms]?
                for i in 0...120 {
                    let t = Float(i) / 120
                    let walk = PetTarsWalk(phase: t * 2 * .pi, direction: direction, amount: 1, endurance: endurance)
                    let parts = (0..<4).map { slab($0, endurance: endurance, walk: walk, scale: direction == 0 ? 1.06 : 1) }
                    // Inner core {1, 2} must remain strictly coplanar (zero OLED split).
                    precondition(parts[1].slabUV.y == parts[2].slabUV.x)
                    precondition(parts[1].offsetDepth == parts[2].offsetDepth && parts[1].rotAndPivot == parts[2].rotAndPivot)
                    // Outer crutches {0, 3} pitch together as a true Interstellar 2+2 crutch pair.
                    precondition(abs(parts[0].rotAndPivot.x - parts[3].rotAndPivot.x) < 1e-5)
                    precondition(abs(parts[0].offsetDepth.z - parts[3].offsetDepth.z) < 1e-5)
                    let outerL = soleY(parts[0], endurance: endurance)
                    let outerR = soleY(parts[3], endurance: endurance)
                    let innerY = soleY(parts[1], endurance: endurance)
                    if i < 60 {
                        // Phase A: outer crutches planted on floor, inner core vaults forward.
                        precondition(abs(outerL - 0.944) < 0.004 && abs(outerR - 0.944) < 0.004,
                                     "Outer crutches left floor at i=\(i) dir=\(direction): \(outerL), \(outerR)")
                        if i == 30 { precondition(innerY < 0.85, "Inner core failed to vault at mid-stride: \(innerY)") }
                    } else if i < 120 {
                        // Phase B: inner core planted solidly, outer crutches lift and swing forward.
                        precondition(abs(innerY - 0.944) < 0.004, "Inner core left floor at i=\(i): \(innerY)")
                        if i == 90 { precondition(outerL < 0.87 && outerR < 0.87, "Outer crutches failed to lift: \(outerL), \(outerR)") }
                    }
                    if i % 60 == 0 {
                        precondition(abs(outerL - innerY) < 0.004 && abs(outerR - innerY) < 0.004)
                    }
                    // C1 continuity across the entire cycle including p=1 handoff.
                    if let prev = prevParts {
                        for k in 0..<4 {
                            precondition(abs(parts[k].rotAndPivot.x - prev[k].rotAndPivot.x) < 0.035, "Pitch pop slab \(k) at i=\(i)")
                            precondition(abs(parts[k].offsetDepth.z - prev[k].offsetDepth.z) < 0.01, "Depth pop slab \(k) at i=\(i)")
                        }
                    }
                    prevParts = parts
                }
            }
        }
        // Stopping mid-swing smoothly blends back to rest.
        var previous: Float = 0
        for i in 0...60 {
            let walk = PetTarsWalk(phase: .pi / 2, direction: 1, amount: 1 - Float(i) / 60, endurance: false)
            let inner = slab(1, endurance: false, walk: walk)
            if i > 0 { precondition(abs(previous - inner.offsetDepth.y) < 0.005) }
            previous = inner.offsetDepth.y
        }
        precondition(previous == 0)

        // Miller's Planet 360-degree Pinwheel Roll: monotonic forward spin (zero backwards whip-rewind) + smooth pinwheelMix.
        let dummyImg = PetArtCache.image(for: "tars", pose: "idle", allowFallback: true)!
        var prevRolls: [Float]?
        var prevMix: Float = 0
        for i in 1...99 {
            let p = Float(i) / 100.0
            let params = PetMetalDrawParams(
                character: "tars", primaryImage: dummyImg, primaryKey: "tars/idle",
                secondaryImage: nil, secondaryKey: nil, blinkImage: nil, blinkKey: nil,
                talkImage: nil, talkKey: nil, rigImage: nil, rigKey: nil, tailImage: nil, tailKey: nil,
                tailAngleRad: 0, tailTipBend: 0, tailHeaveY: 0, blendT: 0, blinkBlend: 0, talkBlend: 0,
                sleepDim: 1, timeSec: Float(i) * 0.02, dxNorm: 0, dyNorm: 0, angleRad: 0,
                uniformScale: 1, scaleX: 1, scaleY: 1, breathPhase: 0, breathEnv: 0,
                swayX: 0, lagX: 0, gazeX: 0, gazeY: 0, tintRGB: .zero, baseAlpha: 1,
                ventPulse: 0, rimRGB: .zero, rimIntensity: 0, slabStepPhase: 0, walkAmount: 0,
                walkDirection: 0, oledState: 1, oledHumorNorm: 0.75, oledCuePulse: 0,
                shadowScale: 1, shadowAlpha: 0, showShadow: false, isDark: true,
                atlasRect: .init(0, 0, 1, 1), nextAtlasRect: .init(0, 0, 1, 1),
                atlasFrameBlend: 0, flipScale: 1, isAtlas: false, physicsModeOverride: nil,
                tarsArticulated: true, isWalking: false, isHappyBurst: false, isWorkingMood: false,
                isDragging: false, effectiveMood: "idle", poseKey: "idle",
                skeleton: .neutral, tarsReaction: .neutral, tarsSlabRig: nil, frameDt: 1.0 / 60.0,
                flowEnergy: 0, flowBeatSign: 1, tarsSaluteProgress: 0, tarsWindmillProgress: p,
                rigWeight: 1
            )
            let slabs = PetTarsArticulator.buildSortedSlabs(
                params: params, viewportRect: .init(-1, -1, 2, 2),
                isWalking: false, isHappyBurst: false, isWorking: false,
                springState: nil, dt: 1.0 / 60.0, windmillProgress: p
            ).sorted { $0.styleParams.z < $1.styleParams.z }
            let rolls = slabs.map { $0.rotAndPivot.z }
            let mix = slabs[1].styleParams.w
            if let prev = prevRolls {
                // Slab 0 has zero spoke-offset retraction, so its roll must be strictly non-decreasing end-to-end.
                precondition(rolls[0] >= prev[0] - 1e-4, "TARS pinwheel rewound at p=\(p): \(prev[0]) -> \(rolls[0])")
                // Smooth inner-slab pivot blend (no 1-frame snap jump).
                precondition(abs(mix - prevMix) < 0.14, "TARS pinwheelMix popped at p=\(p): \(prevMix) -> \(mix)")
            }
            if i == 50 { precondition(mix > 0.99 && abs(slabs[3].rotAndPivot.z - slabs[0].rotAndPivot.z - 3 * .pi * 0.25) < 0.02) }
            prevRolls = rolls
            prevMix = mix
        }
        precondition(prevMix < 0.02)
    }
}
