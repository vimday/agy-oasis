import Foundation
import simd

enum PetHandProbe {
    typealias Point = SIMD2<Float>

    static let hands: [(String, Point, Point)] = [
        ("coat", .init(282, 152), .init(402, 338)),
        ("cyber", .init(257, 340), .init(399, 338)),
        ("rain", .init(229, 174), .init(415, 343)),
        ("sync", .init(233, 331), .init(436, 333)),
        ("billboard", .init(417, 109), .init(389, 326)),
        ("noir", .init(302, 271), .init(333, 273)),
        ("error", .init(295, 130), .init(399, 334)),
        ("chibi", .init(183, 288), .init(326, 398))
    ]

    static func run() {
        for (pose, left, right) in hands {
            let character = pose == "chibi" ? "whale" : "joi"
            func side(_ p: Point) -> Float {
                let u = Double(p.x / 640), v = Double(p.y / 640)
                return pose == "chibi" ? PetTouchState.chibiHand(u: u, v: v) : PetTouchState.joiHand(pose: pose, u: u, v: v)
            }
            precondition(side(left) == -1 && side(right) == 1)
            precondition(side(pose == "chibi" ? .init(312, 225) : .init(321, 74)) == 0)
            for pixel in [left, right] {
                let rig = PetSkeletonRigState()
                var touch = PetTouchState()
                let hand = side(pixel)
                touch.highFive(side: hand, now: 1)
                var tap: Float = 0
                var drag = [Float]()
                for i in 0...240 {
                    if i == 60 || i == 90 { touch.guidePaw(side: hand, dx: i == 60 ? -80 : 80, dy: 80, size: 120) }
                    if i == 120 { touch.release() }
                    let input = PetStrideProbe.input(character, at: 1 + Double(i) / 60, pose: pose)
                    var targets = PetSkeletonTargets()
                    touch.step(dt: 1.0 / 60, input: input, targets: &targets)
                    let u = rig.step(dt: 1.0 / 60, character: character, poseKey: pose, targets: targets, isDragging: false)
                    let layers = PetSleeveRig(pose: pose, skeleton: u)
                    var handAt = pixel
                    if let arm = layers.arms.first {
                        // Forward-transform the joint chain, then verify the
                        // same inverse used by the on-screen hand hit test.
                        func turn(_ p: Point, about pivot: Point, by angle: Float) -> Point {
                            let d = p - pivot
                            return pivot + cos(angle) * d + sin(angle) * Point(-d.y, d.x)
                        }
                        let s = Point(arm.upper.x, arm.upper.y), e = Point(arm.upper.z, arm.upper.w)
                        let w = Point(arm.lower.x, arm.lower.y)
                        handAt = turn(pixel, about: w, by: arm.local.z)
                        handAt = turn(handAt, about: e, by: arm.local.y)
                        handAt = turn(handAt, about: s, by: arm.local.x)
                        precondition(simd_distance(arm.source(handAt), pixel) < 0.5, "Lost \(pose) hand at \(i) \(handAt) -> \(arm.source(handAt)) expected \(pixel)")
                        if pose == "billboard" && hand < 0 {
                            // The wrist passes the bob and pink dress. The
                            // hand layer must never sample across either.
                            for p in [Point(341, 60), Point(347, 100), Point(344, 195), Point(332, 212)] {
                                precondition(arm.source(p) == p, "Pointing moved hair or dress")
                            }
                        }
                        if i == 15 {
                            let drive = hand < 0 ? u.reachL : u.reachR
                            precondition(drive.x > drive.y && drive.y > drive.z && drive.z > 0)
                        }
                        if i == 28 && pose == "coat" {
                            let elbow = turn(e, about: s, by: arm.local.x)
                            precondition(elbow.x > e.x + 5 && handAt.x < pixel.x - 16,
                                         "Wrist and elbow translated together")
                            precondition(arm.edges(handAt)!.x > handAt.x, "Hand did not overlap the coat")
                        }
                    }
                    let delta = handAt - pixel + u.displacement(at: handAt / 640) * 640
                    if i < 60 { tap = max(tap, simd_length(delta)) }
                    if i == 89 || i == 119 { drag.append(delta.x) }
                    if i == 240 { precondition(simd_length(delta) < 0.1) }
                    if i == 30 || i == 89 || i == 119 {
                        checkMesh(u, pose: pose)
                        if pose == "noir" { precondition(u.b5.row0 == u.b6.row0 && u.b5.row1 == u.b6.row1) }
                    }
                }
                let layered = character == "joi" && pose != "noir" && (hand > 0 || !["coat", "error"].contains(pose))
                let range: ClosedRange<Float> = layered ? 10...58 : 2...28
                precondition(range.contains(tap) && drag[1] > drag[0], "Unresponsive \(pose) \(hand) tap \(tap) drag \(drag)")
                precondition(!touch.isSettling && !rig.isSettling())
            }
        }
    }

    private static func checkMesh(_ u: PetSkeletonUniforms, pose: String) {
        let grid = (0...32).map { y in (0...24).map { x -> Point in
            let p = Point(Float(x) / 24, Float(y) / 32)
            return p + u.displacement(at: p)
        } }
        func area(_ a: Point, _ b: Point, _ c: Point) -> Float {
            let ab = b - a, ac = c - a
            return 24 * 32 * (ab.x * ac.y - ab.y * ac.x)
        }
        for y in 0..<32 {
            for x in 0..<24 {
                let a = grid[y][x], b = grid[y][x + 1], c = grid[y + 1][x], d = grid[y + 1][x + 1]
                precondition(min(area(a,b,c), area(b,d,c)) > 0.20, "\(pose) collapsed near \(x),\(y)")
            }
        }
    }
}
