import Foundation
import simd

// Local angles in the shoulder, elbow and wrist frames. The forearm follows
// the upper arm, the relaxed hand trails both. A new input can interrupt any
// stage without snapping the joint angles or restarting the other arm.
struct PetArmDrive {
    private var lift = Spring1D(omega: 16.5, zeta: 0.84)
    private var bend = Spring1D(omega: 15.0, zeta: 0.84)
    private var wrist = Spring1D(omega: 13.5, zeta: 0.82)
    private var guide = Spring1D(omega: 15.5, zeta: 0.84)
    var settled: Bool { lift.isSettled && bend.isSettled && wrist.isSettled && guide.isSettled }

    mutating func step(_ target: SIMD2<Float>, dt: Float) -> SIMD4<Float> {
        lift.target = target.x
        guide.target = target.y
        lift.step(dt: dt)
        guide.step(dt: dt)
        bend.target = lift.value
        bend.step(dt: dt)
        wrist.target = bend.value
        wrist.step(dt: dt)
        return .init(lift.value, bend.value, wrist.value, guide.value)
    }
}

// Source pixel space, y down. Each station traces the sleeve's inner edge
// and the contour of the garment behind it. When the elbow opens we can see
// clear space or a sliver of fabric there, never a stretched second hand.
struct PetSleeve {
    typealias V = SIMD4<Float>
    typealias Point = SIMD2<Float>
    let upper: V               // shoulder, elbow
    let lower: V               // wrist, forearm unit vector
    let local: V               // three rotations, outward side of cut
    let cuts: [SIMD3<Float>]   // y, inner sleeve x, garment edge x
    static let capacity = 16

    init(_ top: V, _ wrist: Point, _ angles: SIMD3<Float>, _ side: Float, _ points: [SIMD3<Float>]) {
        upper = top
        let dir = simd_normalize(wrist - Point(top.z, top.w))
        lower = .init(wrist.x, wrist.y, dir.x, dir.y)
        local = .init(angles, side)
        cuts = points
    }

    // Inverse forward kinematics, shared with the pointer hit test. Only the
    // hinge neighborhoods flex. The palm, cuff and fabric keep their lengths.
    func source(_ p: Point) -> Point {
        func undo(_ p: Point, _ pivot: Point, _ angle: Float) -> Point {
            let d = p - pivot
            return pivot + cos(angle) * d + sin(angle) * Point(d.y, -d.x)
        }
        func hinge(_ v: Float, _ width: Float) -> Float {
            let t = max(0, min(1, 0.5 + 0.5 * v / width))
            return t * t * (3 - 2 * t)
        }
        let elbow = Point(upper.z, upper.w), wrist = Point(lower.x, lower.y)
        let axis = Point(lower.z, lower.w)
        var q = undo(p, Point(upper.x, upper.y), local.x * hinge(p.y - upper.y - 22, 22))
        q = undo(q, elbow, local.y * hinge(dot(q - elbow, axis), 19))
        q = undo(q, wrist, local.z * hinge(dot(q - wrist, axis), 10))
        // Raised hands are already in clear space. Keep the painted arm
        // crossing the chest attached, even at full extension.
        if lower.w < 0 {
            // The blue bob ends at x=348. Do not bring the silhouette
            // into the wrist's inverse sample region, even on a hard pull.
            let protect = (1 - hinge(p.y - 133, 14)) * (1 - hinge(p.x - 359, 10))
            let weight = lower.z > 0
                ? hinge(p.x - 343, 25) * hinge(153 - p.y, 21) * (1 - protect)
                : hinge(271 - p.x, 19) * hinge(212 - p.y, 23)
            return p + (q - p) * weight * (lower.z > 0 ? hinge(p.y - 62, 8) : hinge(p.y - 116, 12))
        }
        return q
    }

    func edges(_ p: Point) -> Point? {
        guard !cuts.isEmpty, p.y >= cuts[0].x else { return nil }
        var a = cuts[0]
        for b in cuts.dropFirst() {
            if p.y <= b.x {
                let v = a + (b - a) * ((p.y - a.x) / (b.x - a.x))
                return Point(v.y, v.z)
            }
            a = b
        }
        return nil
    }

    var active: Bool { max(abs(local.x), abs(local.y), abs(local.z)) > 0.0004 }
    func append(to buffer: inout [V]) {
        precondition(cuts.count <= Self.capacity && (lower.w < 0 || cuts.count >= 2))
        buffer.append(contentsOf: [upper, lower, local, V(Float(cuts.count), 0, 0, 0)])
        for c in cuts { buffer.append(V(c, 0)) }
        for _ in cuts.count..<Self.capacity { buffer.append(.zero) }
    }
}

struct PetSleeveRig {
    let arms: [PetSleeve]
    static let empty = PetSleeveRig(arms: [])

    private init(arms: [PetSleeve]) { self.arms = arms }

    init(pose: String, skeleton: PetSkeletonUniforms) {
        let l = skeleton.reachL, r = skeleton.reachR
        guard l != .zero || r != .zero else { self = .empty; return }
        // A free hand comes towards the waist as its elbow opens. A hand
        // already at the collar, chin or clasped at the waist stays attached.
        func free(_ p: SIMD4<Float>, side: Float, gain: Float = 1) -> SIMD3<Float> {
            let shoulder = -side * 0.105 * p.x - 0.052 * p.w
            let elbow = side * 0.55 * p.y - 0.072 * p.w
            let wrist = -side * 0.275 * p.z + 0.085 * p.w
            return gain * SIMD3(shoulder, elbow, wrist)
        }
        var result = [PetSleeve]()
        func add(_ arm: PetSleeve) { if arm.active { result.append(arm) } }
        switch pose {
        case "coat", "blink", "talk", "error":
            add(PetSleeve([380,140,389,226], [400,318], free(r, side: 1), 1, [
                [140,378,380],[171,374,375],[200,370,371],[222,370,368],[237,373,371],
                [260,379,379],[286,386,386],[301,389,389],[317,389,392],[335,390,394],
                [346,389,395],[355,386,396],[359,397,397],[365,412,397]
            ]))
        case "cyber":
            add(PetSleeve([271,141,257,224], [257,318], free(l, side: -1), -1, [
                [141,271,269],[177,274,273],[209,277,278],[230,279,283],[250,274,276],
                [270,269,269],[295,268,265],[319,269,263],[339,270,262],[354,269,261],
                [361,267,261],[364,242,261]
            ]))
            add(PetSleeve([382,140,391,222], [399,318], free(r, side: 1), 1, [
                [140,380,383],[174,375,376],[205,373,373],[227,373,370],[250,379,378],
                [279,385,384],[303,388,386],[321,387,386],[346,387,386],[358,385,385],[364,413,385]
            ]))
        case "sync":
            add(PetSleeve([283,136,269,224], [241,310], free(l, side: -1, gain: 0.76), -1, [
                [136,282,282],[174,287,287],[206,288,292],[232,284,286],[251,274,278],
                [270,266,268],[291,258,261],[310,250,254],[334,247,251],[350,248,254]
            ]))
            add(PetSleeve([388,137,396,224], [429,309], free(r, side: 1, gain: 0.76), 1, [
                [137,387,387],[186,380,380],[208,379,376],[232,381,377],[251,390,393],
                [270,403,405],[290,413,410],[318,423,418],[348,423,415]
            ]))
        case "rain":
            let palm: SIMD3<Float> = [0, 0.175 * l.y + 0.11 * l.w,
                                      0.18 * l.z - 0.09 * l.w]
            add(PetSleeve([296,140,284,225], [250,184], palm, -1, []))
            add(PetSleeve([407,139,416,227], [418,323], free(r, side: 1, gain: 0.8), 1, [
                [139,399,400],[172,397,397],[207,398,395],[226,395,392],[241,396,392],
                [259,402,401],[283,406,408],[301,406,412],[322,404,416],[344,402,418],
                [361,401,419],[365,414,420],[370,431,421]
            ]))
        case "billboard":
            let point: SIMD3<Float> = [0, -0.102 * l.y + 0.088 * l.w,
                                       -0.165 * l.z + 0.063 * l.w]
            add(PetSleeve([272,132,308,184], [371,137], point, 1, []))
            add(PetSleeve([348,183,360,230], [384,305], free(r, side: 1, gain: 0.64), 1, [
                [183,360,360],[211,353,353],[229,354,354],[252,357,357],[268,361,361],
                [284,367,363],[309,374,368],[334,377,373],[348,378,375]
            ]))
        default: break
        }
        arms = result
    }
}

// Bound as a small constant buffer (640 bytes maximum, no new textures).
let petSleeveShader = """
struct Sleeve {
    float4 upper, lower, localAngles, count;
    float4 cuts[\(PetSleeve.capacity)];
};
static inline float2 unrotateJoint(float2 p, float2 pivot, float a) {
    float2 d = p - pivot;
    return pivot + cos(a) * d + sin(a) * float2(d.y, -d.x);
}
static inline float2 sleeveSource(float2 p, constant Sleeve& arm) {
    float2 shoulder = arm.upper.xy, elbow = arm.upper.zw, wrist = arm.lower.xy;
    float2 axis = arm.lower.zw;
    float2 q = unrotateJoint(p, shoulder, arm.localAngles.x * smoothstep(0.0, 44.0, p.y - shoulder.y));
    q = unrotateJoint(q, elbow, arm.localAngles.y * smoothstep(-19.0, 19.0, dot(q - elbow, axis)));
    q = unrotateJoint(q, wrist, arm.localAngles.z * smoothstep(-10.0, 10.0, dot(q - wrist, axis)));
    if (axis.y < 0.0) {
        float protect = (1.0 - smoothstep(119.0, 147.0, p.y)) * (1.0 - smoothstep(349.0, 369.0, p.x));
        float weight = axis.x > 0
            ? smoothstep(318.0, 368.0, p.x) * (1.0 - smoothstep(132.0, 174.0, p.y)) * (1.0 - protect)
            : (1.0 - smoothstep(252.0, 290.0, p.x)) * (1.0 - smoothstep(189.0, 235.0, p.y));
        weight *= axis.x > 0 ? smoothstep(54.0, 70.0, p.y) : smoothstep(104.0, 128.0, p.y);
        return mix(p, q, weight);
    }
    return q;
}
// Cut coordinates are in the original painting, before the body's movement.
static inline float3 sleeveEdges(float2 p, constant Sleeve& arm, float aa) {
    float3 a = arm.cuts[0].xyz;
    int n = int(arm.count.x);
    if (p.y < a.x || p.y > arm.cuts[n-1].x) return float3(0);
    for (int i=1; i<n; ++i) {
        float3 b = arm.cuts[i].xyz;
        if (p.y <= b.x) {
            float2 cut = mix(a.yz, b.yz, (p.y - a.x)/(b.x - a.x));
            return float3(cut, smoothstep(-aa, aa, (p.x - cut.x) * arm.localAngles.w));
        }
        a = b;
    }
    return float3(0);
}
static inline float4 composeSleeve(float4 base, float2 p, constant Sleeve& arm,
                                   texture2d<float> paint, float lod) {
    if (p.y < 50 || p.y > 405 || p.x < 118 || p.x > 540) return base;
    constexpr sampler samp(coord::normalized, address::clamp_to_zero, filter::linear, mip_filter::linear);
    float2 q = sleeveSource(p, arm);
    float motion = smoothstep(0.02, 1.8, length(q - p));
    if (motion == 0) return base;
    if (arm.lower.w < 0.0) {
        return mix(base, paint.sample(samp, q / 640.0, level(lod)), motion);
    }
    float aa = clamp(0.55 * exp2(lod), 0.75, 2.5);
    // Clear the original edge including the antialias fringe. Otherwise a
    // pixel of the old belt-side silhouette can stay behind a bent elbow.
    float3 rest = sleeveEdges(p + float2(1.8 * arm.localAngles.w, 0), arm, aa);
    float3 moved = sleeveEdges(q, arm, aa);
    float4 behind = base;
    if (rest.z > 0) {
        float side = arm.localAngles.w;
        float visible = smoothstep(-aa, aa, (rest.y - p.x) * side);
        float4 fabric = float4(0);
        if (visible > 0) {
            // Continue just the hidden hem to its authored silhouette.
            float edge = rest.x - side * (2.0 * aa + min(abs(p.x - rest.x), 6.0));
            fabric = paint.sample(samp, float2(edge, p.y) / 640.0, level(lod)) * visible;
        }
        behind = mix(base, fabric, rest.z);
    }
    if (moved.z > 0) {
        float4 front = paint.sample(samp, q / 640.0, level(lod)) * moved.z;
        behind = front + behind * (1.0 - front.a);
    }
    return mix(base, behind, motion);
}
"""
