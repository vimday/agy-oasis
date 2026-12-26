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

    // Project the painted sole's midpoint and bottom contour in sprite units.
    private static func foot(_ u: PetTarsSlabUniforms, endurance: Bool) -> SIMD2<Float> {
        precondition(u.rotAndPivot.y == 0)
        precondition(u.offsetDepth.z + u.offsetDepth.w == 0)
        let left = u.styleParams.z == 0
        let sole: Float = endurance ? (left ? 598 : 583) : (left ? 591 : 588)
        let radius = sole / 640 - u.rotAndPivot.w
        let a = u.rotAndPivot.z
        let x = u.offsetDepth.x - radius * sin(a)
        func edge(_ pixelX: Float, _ pixelY: Float) -> Float {
            let dx = pixelX / 640 - 0.5 * (u.slabUV.x + u.slabUV.y)
            let y = dx * sin(a) + (pixelY / 640 - u.rotAndPivot.w) * cos(a)
            let pitch = u.rotAndPivot.x
            let z = u.offsetDepth.z + y * sin(pitch) + u.offsetDepth.w * cos(pitch)
            let edge = (y * cos(pitch) - u.offsetDepth.w * sin(pitch)) / (1 - z * 0.62)
            return u.offsetDepth.y + u.rotAndPivot.w + edge
        }
        let y: Float
        if endurance {
            y = left ? max(edge(174, 599), edge(193, 599), edge(238, 596))
                     : max(edge(427, 585), edge(447, 584), edge(485, 581))
        } else {
            y = left ? max(edge(160, 592), edge(232, 591)) : max(edge(406, 590), edge(485, 589))
        }
        return .init(x, y)
    }

    static func run() {
        for endurance in [false, true] {
            // Three steps toward the viewer. Only the raised foot may tip.
            for i in 0...180 {
                let walk = PetTarsWalk(phase: Float(i) * .pi / 60, direction: 0, amount: 1, endurance: endurance)
                let parts = (0..<4).map { slab($0, endurance: endurance, walk: walk, scale: 1.06) }
                precondition(parts.allSatisfy { $0.globalRigid == .init(0, 0.02, 0, 1.06) })
                precondition(parts[1].offsetDepth == parts[2].offsetDepth && parts[1].rotAndPivot == parts[2].rotAndPivot)
                let swing = parts[i % 120 < 60 ? 0 : 3]
                let stance = parts[i % 120 < 60 ? 3 : 0]
                let planted = foot(stance, endurance: endurance)
                let raised = foot(swing, endurance: endurance)
                precondition(abs(planted.x) < 0.0001 && abs(planted.y - 0.944) < 0.001 && abs(stance.rotAndPivot.x) < 1e-6)
                precondition(raised.y < 0.945)
                if i % 60 == 0 { precondition(abs(raised.y - planted.y) < 0.001) }
                if i % 60 == 30 { precondition(raised.y < 0.89 && swing.rotAndPivot.x > 0.10) }
            }
            for direction: Float in [-1, 1] {
                for i in 0...120 {
                    let t = Float(i) / 120
                    let walk = PetTarsWalk(phase: t * 2 * .pi, direction: direction, amount: 1, endurance: endurance)
                    let chest = slab(1, endurance: endurance, walk: walk)
                    let other = slab(2, endurance: endurance, walk: walk)
                    precondition(chest.slabUV.y == other.slabUV.x)
                    precondition(chest.offsetDepth == other.offsetDepth && chest.rotAndPivot == other.rotAndPivot)
                    let left = slab(0, endurance: endurance, walk: walk)
                    let right = slab(3, endurance: endurance, walk: walk)
                    precondition([left, right].allSatisfy { $0.globalRigid == .init(0, 0, 0, 1) && $0.rotAndPivot.x == 0 })
                    precondition(left.offsetDepth.x == chest.offsetDepth.x && right.offsetDepth.x == chest.offsetDepth.x)
                    let a = foot(left, endurance: endurance), b = foot(right, endurance: endurance)
                    let support = i < 60 ? b : a
                    let swing = i < 60 ? a : b
                    // Add panel travel back to check the planted foot in screen space.
                    let groundX = support.x + direction * t * 0.32
                    precondition(abs(groundX - direction * (i < 60 ? 0.08 : 0.24)) < 0.0001)
                    precondition(abs(support.y - 0.944) < 0.001 && swing.y <= 0.945)
                    if i % 60 == 0 { precondition(abs(a.y - b.y) < 0.001) }
                    if i % 60 == 30 { precondition(support.y - swing.y > 0.09) }
                }
            }
        }
        // Stopping mid-swing should hand control back to the resting rig.
        var previous: Float = 0
        for i in 0...60 {
            let walk = PetTarsWalk(phase: .pi / 2, direction: 1, amount: 1 - Float(i) / 60, endurance: false)
            let left = slab(0, endurance: false, walk: walk)
            if i > 0 { precondition(abs(previous - left.offsetDepth.y) < 0.002) }
            previous = left.offsetDepth.y
        }
        precondition(previous == 0)
    }
}
