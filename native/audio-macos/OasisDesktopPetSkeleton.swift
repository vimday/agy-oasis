import CoreGraphics
import Foundation
import simd

// OasisDesktopPetSkeleton.swift
// Eight hierarchical body bones and two optional ground-relative foot contacts.
// Positions are in normalized art coordinates, with increasing Y pointing down.

enum PetBoneSlot: Int, CaseIterable {
    case pelvis = 0   // Root weight shift & subtle vertical cushion
    case spine = 1    // Upper torso lean, stretch & breathing poise
    case head = 2     // Neck-pivoted head tilt, curious look, talk nod, head-pat dip
    case earL = 3     // Left ear / ahoge / left hair-tip secondary pendulum
    case earR = 4     // Right ear / right hair curtain secondary pendulum
    case armL = 5     // Left paw / limb (strictly clamped to tearing-safe envelope)
    case armR = 6     // Right paw / plushie / Rocky isolated waving front-right claw
    case tail = 7     // Golden tail / coat hem / skirt / gravity-dangling legs during drag
}

struct PetBoneTransformGPU {
    var row0: SIMD4<Float>    // (m00, m01, tx, weightStrength)
    var row1: SIMD4<Float>    // (m10, m11, ty, pinRelax)
    var capsule: SIMD4<Float> // (cx, cy, invRx, invRy)

    static let identity = PetBoneTransformGPU(
        row0: SIMD4<Float>(1, 0, 0, 0),
        row1: SIMD4<Float>(0, 1, 0, 0),
        capsule: SIMD4<Float>(0.5, 0.5, 1, 1)
    )
}

/// Matches the 16-byte header and ten 48-byte transforms in Metal's SkeletonUniforms.
struct PetSkeletonUniforms {
    var header: SIMD4<Float> // x: boneCount, y: rigStrength, z: dragFactor, w: pivotV
    var b0: PetBoneTransformGPU
    var b1: PetBoneTransformGPU
    var b2: PetBoneTransformGPU
    var b3: PetBoneTransformGPU
    var b4: PetBoneTransformGPU
    var b5: PetBoneTransformGPU
    var b6: PetBoneTransformGPU
    var b7: PetBoneTransformGPU
    var footL: PetBoneTransformGPU
    var footR: PetBoneTransformGPU
    // Appended after the Metal vertex buffer prefix. Foreground joints are
    // passed to the fragment stage only for the calibrated paintings.
    var reachL = SIMD4<Float>.zero
    var reachR = SIMD4<Float>.zero

    static let neutral = PetSkeletonUniforms(
        header: SIMD4<Float>(0, 0, 0, 0.95),
        b0: .identity, b1: .identity, b2: .identity, b3: .identity,
        b4: .identity, b5: .identity, b6: .identity, b7: .identity,
        footL: .identity, footR: .identity
    )

    mutating func setBone(_ idx: Int, _ val: PetBoneTransformGPU) {
        switch idx {
        case 0: b0 = val
        case 1: b1 = val
        case 2: b2 = val
        case 3: b3 = val
        case 4: b4 = val
        case 5: b5 = val
        case 6: b6 = val
        case 7: b7 = val
        default: break
        }
    }
}

struct PetBoneRest {
    let parent: Int       // -1 for root
    let pivot: SIMD2<Float>
    let center: SIMD2<Float>
    let radius: SIMD2<Float>
    let strength: Float   // 0 disables bone safely on occlusion-sensitive joints
    let pinRelax: Float   // 0 respects ground pin, 1 overrides ground pin (e.g. Golden tail / drag legs)
}

struct PetBonePoseTarget {
    var angle: Float = 0  // radians
    var dx: Float = 0     // normalized UV offset
    var dy: Float = 0     // normalized UV offset
    static let zero = PetBonePoseTarget()
}

struct PetSkeletonTargets {
    var bones: [PetBonePoseTarget] = Array(repeating: .zero, count: 8)
    var step: (left: SIMD2<Float>, right: SIMD2<Float>)?
    var reachL = SIMD2<Float>.zero
    var reachR = SIMD2<Float>.zero
    var rigStrength: Float = 1.0
    var dragFactor: Float = 0.0
    var pivotV: Float = 0.95
    var scruffShiftY: Float = 0.0
}

private struct Affine2D {
    var a: Float
    var b: Float
    var tx: Float
    var c: Float
    var d: Float
    var ty: Float

    static let identity = Affine2D(a: 1, b: 0, tx: 0, c: 0, d: 1, ty: 0)

    static func local(pivot: SIMD2<Float>, angle: Float, dx: Float, dy: Float) -> Affine2D {
        let clampedAng = max(-0.42, min(0.42, angle.isFinite ? angle : 0))
        let clampedDx = max(-0.08, min(0.08, dx.isFinite ? dx : 0))
        let clampedDy = max(-0.08, min(0.08, dy.isFinite ? dy : 0))
        let ca = cos(clampedAng)
        let sa = sin(clampedAng)
        let px = pivot.x
        let py = pivot.y
        return Affine2D(
            a: ca, b: -sa, tx: px + clampedDx - (ca * px - sa * py),
            c: sa, d: ca,  ty: py + clampedDy - (sa * px + ca * py)
        )
    }

    static func * (lhs: Affine2D, rhs: Affine2D) -> Affine2D {
        Affine2D(
            a:  lhs.a * rhs.a  + lhs.b * rhs.c,
            b:  lhs.a * rhs.b  + lhs.b * rhs.d,
            tx: lhs.a * rhs.tx + lhs.b * rhs.ty + lhs.tx,
            c:  lhs.c * rhs.a  + lhs.d * rhs.c,
            d:  lhs.c * rhs.b  + lhs.d * rhs.d,
            ty: lhs.c * rhs.tx + lhs.d * rhs.ty + lhs.ty
        )
    }

    // Touch, gaze and secondary motion may each be safe in isolation but
    // combine to fold a small weighted region. Limit the composed displacement
    // in capsule units, preserving its rotation and the velocities near rest.
    func limitingReach(_ rest: PetBoneRest, limit: Float) -> Affine2D {
        let p = rest.center
        let shift = SIMD2(a * p.x + b * p.y + tx, c * p.x + d * p.y + ty) - p
        let safeRadius = SIMD2(max(0.015, rest.radius.x), max(0.015, rest.radius.y))
        let distance = simd_length(shift / safeRadius)
        let knee = limit * 0.72
        guard distance.isFinite, distance > knee else { return self }
        let reach = knee + (limit - knee) * tanh((distance - knee) / (limit - knee))
        let correction = shift * (1 - reach / distance)
        var limited = self
        limited.tx -= correction.x
        limited.ty -= correction.y
        return limited
    }

    // Preserve the face position while limiting the combined roll from the
    // pelvis, spine and neck. The ears sit far from all three pivots.
    func limitingRoll(about p: SIMD2<Float>, limit: Float) -> Affine2D {
        let angle = atan2(c, a)
        let shift = SIMD2(a * p.x + b * p.y + tx, c * p.x + d * p.y + ty) - p
        return .local(pivot: p, angle: limit * tanh(angle / limit), dx: shift.x, dy: shift.y)
    }
}

/// Calibrated anatomical rest-bone definitions measured directly on the 640x640 hero & pose masters.
enum PetSkeletonAnatomy {
    // Shoe/claw centers and taper radius. Separate slots keep the ankle planted
    // independently of the pelvis and avoid moving an arm weight across the face.
    static func contacts(character: String, poseKey: String) -> (left: SIMD2<Float>, right: SIMD2<Float>, radius: SIMD2<Float>)? {
        switch (character, poseKey) {
        case ("pup", "idle"), ("pup", "blink"), ("pup", "talk"):
            return (.init(0.342, 0.890), .init(0.655, 0.890), .init(0.150, 0.134))
        case ("whale", "chibi"):
            return (.init(0.405, 0.893), .init(0.522, 0.893), .init(0.071, 0.128))
        case ("whale", "idle"), ("whale", "working"), ("whale", "r1"), ("whale", "reading"):
            return (.init(0.395, 0.872), .init(0.496, 0.855), .init(0.070, 0.190))
        case ("claude", _), ("gemini", _), ("chatgpt", _), ("grok", _):
            return (.init(0.445, 0.892), .init(0.555, 0.892), .init(0.068, 0.175))
        case ("whale", "hoodie"):
            return (.init(0.431, 0.875), .init(0.530, 0.875), .init(0.068, 0.185))
        case ("joi", "coat"), ("joi", "cyber"), ("joi", "error"):
            return (.init(0.389, 0.890), .init(0.529, 0.888), .init(0.075, 0.204))
        case ("joi", "rain"):
            return (.init(0.501, 0.915), .init(0.562, 0.907), .init(0.049, 0.130))
        case ("joi", "noir"):
            return (.init(0.455, 0.915), .init(0.545, 0.915), .init(0.048, 0.128))
        case ("joi", "sync"):
            return (.init(0.439, 0.915), .init(0.572, 0.912), .init(0.056, 0.130))
        case ("joi", "billboard"):
            return (.init(0.422, 0.905), .init(0.558, 0.905), .init(0.062, 0.160))
        case ("rocky", "idle"), ("rocky", "waiting"):
            return (.init(0.110, 0.634), .init(0.254, 0.942), .init(0.125, 0.155))
        case ("rocky", "eva"):
            return (.init(0.277, 0.834), .init(0.717, 0.834), .init(0.145, 0.205))
        case ("rocky", "xenonite"):
            return (.init(0.144, 0.721), .init(0.858, 0.721), .init(0.114, 0.158))
        default:
            return nil
        }
    }

    // Alternate paintings have different face centers. Keep ear and paw weights
    // off keyboards, books, armor and thought bubbles.
    private static func dogScene(_ pose: String, golden: Bool) -> [PetBoneRest] {
        if pose == "working_b" {
            // The hand-drawn keyboard, desk and monitor are part of this same
            // painting. Anchor both wrists in image space, clear of those props.
            let face = SIMD2<Float>(golden ? 0.460 : 0.399, 0.470)
            let head = PetBoneRest(parent: -1, pivot: face + .init(0, 0.046), center: face,
                                   radius: .init(0.085, 0.053), strength: 2.4, pinRelax: 0)
            func wrist(_ u: Float, width: Float) -> PetBoneRest {
                // Only the 340 and 360 rows of the 24×32 grid can lift.
                // The next row passes through the keys and must stay put.
                let point = SIMD2<Float>(u, 350.0 / 640)
                return PetBoneRest(parent: -1, pivot: point, center: point, radius: .init(width, 0.026),
                                   strength: 2.70, pinRelax: 0)
            }
            let fixed = PetBoneRest(parent: -1, pivot: face, center: face, radius: .init(1, 1), strength: 0, pinRelax: 0)
            return [fixed, fixed, head, fixed, fixed, wrist(golden ? 0.437 : 0.381, width: 0.044),
                    wrist(golden ? 0.570 : 0.500, width: golden ? 0.031 : 0.023), fixed]
        }
        let face: SIMD2<Float>
        var radius = SIMD2<Float>(0.194, 0.150)
        var strength: Float = 2.55
        switch pose {
        case "working":
            face = .init(golden ? 0.460 : 0.399, 0.473)
            radius = .init(0.112, 0.096)
        case "reading": face = .init(0.495, 0.527)
        case "waiting": face = golden ? .init(0.495, 0.443) : .init(0.401, 0.422)
        case "happy": face = .init(0.495, golden ? 0.415 : 0.406)
        case "error": face = .init(0.498, golden ? 0.363 : 0.345)
        case "knight": face = .init(0.533, 0.527)
        case "holiday": face = .init(0.490, golden ? 0.405 : 0.267)
        case "royal": face = golden ? .init(0.494, 0.362) : .init(0.414, 0.309)
        default:
            face = .init(0.5, 0.36)
            strength = 0
        }
        let root = PetBoneRest(parent: -1, pivot: .init(0.50, 0.84), center: .init(0.50, 0.72), radius: .init(0.36, 0.22), strength: 0.22, pinRelax: 0)
        let spine = PetBoneRest(parent: 0, pivot: .init(0.50, 0.62), center: .init(0.50, 0.48), radius: .init(0.36, 0.24), strength: 0.21, pinRelax: 0)
        let head = PetBoneRest(parent: 1, pivot: face + .init(0, radius.y * 0.65), center: face, radius: radius, strength: strength, pinRelax: 0)
        let inactive = PetBoneRest(parent: 0, pivot: face, center: face, radius: radius, strength: 0, pinRelax: 0)
        return [root, spine, head, inactive, inactive, inactive, inactive, inactive]
    }

    // Position each sleeve on its own painting. The pivot is at the elbow for
    // a raised hand, and at the shoulder for a hanging arm.
    private static func joiArms(_ pose: String) -> (PetBoneRest, PetBoneRest) {
        func sleeve(_ x: Float, _ shoulder: Float) -> PetBoneRest {
            PetBoneRest(parent: 1, pivot: .init(shoulder, 0.208), center: .init(x, 0.486),
                        radius: .init(0.085, 0.186), strength: 1.68, pinRelax: 0)
        }
        let right = sleeve(0.624, 0.588)
        switch pose {
        case "rain":
            let palm = PetBoneRest(parent: 1, pivot: .init(0.445, 0.354), center: .init(0.365, 0.278),
                                   radius: .init(0.104, 0.099), strength: 2.14, pinRelax: 0)
            return (palm, sleeve(0.650, 0.632))
        case "billboard":
            // Keep the upper-left falloff below the jaw even at full reach.
            let pointer = PetBoneRest(parent: 1, pivot: .init(0.477, 0.293), center: .init(0.616, 0.206),
                                      radius: .init(0.082, 0.071), strength: 2.52, pinRelax: 0)
            return (pointer, sleeve(0.606, 0.541))
        case "cyber":
            return (sleeve(0.400, 0.420), right)
        case "sync":
            return (sleeve(0.370, 0.443), sleeve(0.674, 0.595))
        case "noir":
            // The two clasped hands share one transform over both sets of fingers.
            let pair = PetBoneRest(parent: 1, pivot: .init(0.5, 0.353), center: .init(0.5, 0.416),
                                   radius: .init(0.111, 0.077), strength: 1.45, pinRelax: 0)
            return (pair, pair)
        case "error":
            let chin = PetBoneRest(parent: 2, pivot: .init(0.490, 0.153), center: .init(0.461, 0.199),
                                   radius: .init(0.057, 0.081), strength: 1.72, pinRelax: 0)
            return (chin, right)
        default:
            let lapel = PetBoneRest(parent: 1, pivot: .init(0.391, 0.342), center: .init(0.439, 0.249),
                                    radius: .init(0.068, 0.091), strength: 1.42, pinRelax: 0)
            return (lapel, right)
        }
    }

    static func restBones(character: String, poseKey: String, isDragging: Bool) -> [PetBoneRest] {
        let isDefaultPose = poseKey == "idle" || poseKey == "talk" || poseKey == "blink"
        if !isDefaultPose && (character == "pup" || character == "golden") {
            return dogScene(poseKey, golden: character == "golden")
        }
        switch character {
        case "pup":
            // Keep a single broad head weight over the eyes, muzzle and crown.
            // The ear caps overlap it at the roots and taper past the silhouette.
            return [
                PetBoneRest(parent: -1, pivot: .init(0.495, 0.820), center: .init(0.495, 0.740), radius: .init(0.28, 0.20), strength: 0.45, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.495, 0.660), center: .init(0.495, 0.580), radius: .init(0.34, 0.20), strength: 1.05, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.495, 0.490), center: .init(0.478, 0.318), radius: .init(0.305, 0.257), strength: 3.65, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.340, 0.190), center: .init(0.312, 0.142), radius: .init(0.145, 0.148), strength: 3.05, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.690, 0.210), center: .init(0.748, 0.196), radius: .init(0.155, 0.155), strength: 3.05, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.250, 0.535), center: .init(0.206, 0.648), radius: .init(0.113, 0.150), strength: 1.58, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.740, 0.535), center: .init(0.784, 0.648), radius: .init(0.113, 0.150), strength: 1.58, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.500, 0.780), center: .init(0.500, 0.880), radius: .init(0.25, 0.11), strength: isDragging ? 0.92 : 0.25, pinRelax: isDragging ? 1.0 : 0.0),
            ]

        case "golden":
            return [
                PetBoneRest(parent: -1, pivot: .init(0.475, 0.830), center: .init(0.475, 0.750), radius: .init(0.28, 0.19), strength: 0.45, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.475, 0.680), center: .init(0.486, 0.607), radius: .init(0.350, 0.192), strength: 1.09, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.475, 0.560), center: .init(0.497, 0.352), radius: .init(0.310, 0.251), strength: 3.75, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.320, 0.210), center: .init(0.238, 0.145), radius: .init(0.210, 0.158), strength: 3.25, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.720, 0.300), center: .init(0.815, 0.320), radius: .init(0.204, 0.152), strength: 3.25, pinRelax: 0),
                // Raised paw on the left, forepaw just above the seated hind leg on the right.
                PetBoneRest(parent: 1,  pivot: .init(0.222, 0.550), center: .init(0.149, 0.433), radius: .init(0.122, 0.149), strength: 1.72, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.680, 0.608), center: .init(0.743, 0.684), radius: .init(0.099, 0.108), strength: 1.42, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.170, 0.810), center: .init(0.125, 0.802), radius: .init(0.097, 0.095), strength: 1.40, pinRelax: 0.90),
            ]

        case "whale" where poseKey == "chibi":
            // This painting has its own proportions and the tail is integral.
            return [
                PetBoneRest(parent: -1, pivot: .init(0.467, 0.786), center: .init(0.464, 0.700), radius: .init(0.197, 0.136), strength: 0.56, pinRelax: 0),
                PetBoneRest(parent: 0, pivot: .init(0.464, 0.636), center: .init(0.470, 0.559), radius: .init(0.233, 0.164), strength: 0.78, pinRelax: 0),
                PetBoneRest(parent: 1, pivot: .init(0.484, 0.459), center: .init(0.478, 0.318), radius: .init(0.267, 0.230), strength: 4.45, pinRelax: 0),
                PetBoneRest(parent: 2, pivot: .init(0.464, 0.126), center: .init(0.475, 0.067), radius: .init(0.134, 0.094), strength: 2.34, pinRelax: 0),
                PetBoneRest(parent: 1, pivot: .init(0.644, 0.357), center: .init(0.728, 0.552), radius: .init(0.110, 0.136), strength: 1.40, pinRelax: 0),
                PetBoneRest(parent: 1, pivot: .init(0.348, 0.565), center: .init(0.289, 0.451), radius: .init(0.091, 0.103), strength: 2.51, pinRelax: 0),
                PetBoneRest(parent: 1, pivot: .init(0.624, 0.608), center: .init(0.552, 0.567), radius: .init(0.133, 0.101), strength: 2.42, pinRelax: 0),
                PetBoneRest(parent: 0, pivot: .init(0.581, 0.725), center: .init(0.729, 0.720), radius: .init(0.151, 0.122), strength: 1.69, pinRelax: 0),
            ]
        case "whale" where poseKey == "plush":
            // The plush is a full whale. Its face occupies the lower-left body,
            // and the top ornament is a fountain with its own flexible stem.
            return [
                PetBoneRest(parent: -1, pivot: .init(0.420, 0.890), center: .init(0.420, 0.744), radius: .init(0.33, 0.18), strength: 0.40, pinRelax: 0),
                PetBoneRest(parent: 0, pivot: .init(0.370, 0.702), center: .init(0.370, 0.580), radius: .init(0.26, 0.20), strength: 0.28, pinRelax: 0),
                PetBoneRest(parent: 1, pivot: .init(0.302, 0.702), center: .init(0.300, 0.621), radius: .init(0.275, 0.180), strength: 2.85, pinRelax: 0),
                PetBoneRest(parent: 2, pivot: .init(0.375, 0.388), center: .init(0.386, 0.270), radius: .init(0.163, 0.120), strength: 1.50, pinRelax: 0),
                PetBoneRest(parent: 2, pivot: .init(0.375, 0.388), center: .init(0.386, 0.270), radius: .init(0.163, 0.120), strength: 0, pinRelax: 0),
                PetBoneRest(parent: 1, pivot: .init(0.130, 0.668), center: .init(0.070, 0.622), radius: .init(0.078, 0.096), strength: 1.40, pinRelax: 0),
                PetBoneRest(parent: 1, pivot: .init(0.556, 0.718), center: .init(0.637, 0.630), radius: .init(0.096, 0.096), strength: 1.40, pinRelax: 0),
                PetBoneRest(parent: 0, pivot: .init(0.720, 0.680), center: .init(0.849, 0.581), radius: .init(0.157, 0.142), strength: 1.46, pinRelax: 0),
            ]

        case "whale":
            let isHero = isDefaultPose || poseKey == "r1"
            let wrist: PetBoneRest
            switch poseKey {
            case "idle", "talk", "blink", "r1":
                // Hand above the cuff. The hair below the elbow stays outside the capsule.
                wrist = PetBoneRest(parent: 1, pivot: .init(0.302, 0.311), center: .init(0.278, 0.242), radius: .init(0.078, 0.101), strength: 2.1, pinRelax: 0)
            case "hoodie":
                wrist = PetBoneRest(parent: 1, pivot: .init(0.355, 0.410), center: .init(0.315, 0.325), radius: .init(0.080, 0.090), strength: 1.6, pinRelax: 0)
            case "working":
                wrist = PetBoneRest(parent: 1, pivot: .init(0.366, 0.397), center: .init(0.296, 0.414), radius: .init(0.078, 0.050), strength: 1.4, pinRelax: 0)
            default:
                // Occupied by a book, bowl, or plush toy.
                wrist = PetBoneRest(parent: 1, pivot: .init(0.30, 0.31), center: .init(0.28, 0.24), radius: .init(0.067, 0.086), strength: 0, pinRelax: 0)
            }
            let desk = poseKey == "working"
            let face: SIMD2<Float>
            switch poseKey {
            case "hoodie": face = .init(0.464, 0.206)
            case "happy", "waiting": face = .init(0.402, 0.179)
            case "working": face = .init(0.439, 0.200)
            default: face = .init(0.426, 0.177)
            }
            let tailCenter: SIMD2<Float> = .init(0.675, 0.575)
            return [
                PetBoneRest(parent: -1, pivot: .init(0.425, 0.600), center: .init(0.425, 0.510), radius: .init(0.16, 0.15), strength: 0.50, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.425, 0.420), center: .init(0.425, 0.345), radius: .init(0.15, 0.13), strength: 0.72, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: face + .init(0, 0.078), center: face, radius: .init(0.13, 0.110), strength: 2.58, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.410, 0.080), center: .init(0.425, 0.055), radius: .init(0.052, 0.045), strength: 1.00, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.495, 0.205), center: .init(0.560, 0.355), radius: .init(0.078, 0.145), strength: isHero ? 0.92 : 0.65, pinRelax: 0),
                wrist,
                PetBoneRest(parent: 1, pivot: .init(0.509, 0.398),
                            center: desk ? .init(0.417, 0.461) : .init(0.475, 0.398),
                            radius: desk ? .init(0.080, 0.050) : .init(0.106, 0.112),
                            strength: desk || isHero ? 1.22 : 0.45, pinRelax: 0),
                // Non-hero working/happy/waiting gets smooth lower-right whale tail articulation; drag dangles legs!
                PetBoneRest(parent: 0,  pivot: isDragging ? .init(0.425, 0.580) : .init(0.540, 0.585),
                            center: isDragging ? .init(0.425, 0.760) : tailCenter,
                            radius: isDragging ? .init(0.16, 0.18) : .init(0.14, 0.13),
                            strength: isDragging ? 0.92 : (isHero ? 0.38 : 0.95), pinRelax: isDragging ? 1.0 : 0.72),
            ]

        case "rocky":
            let isHero = (poseKey == "idle" || poseKey == "talk")
            let twoClaws = poseKey == "happy"
            let hasClaw = isHero || twoClaws || poseKey == "waiting"
            let holdingTool = poseKey == "working" || poseKey == "reading"
            let shellY: Float = twoClaws ? 0.545 : (holdingTool ? 0.520 : 0.482)
            let claw: PetBoneRest
            if holdingTool {
                // Move the held object together with both hands, away from rear legs.
                claw = PetBoneRest(parent: 0, pivot: .init(0.560, 0.720), center: .init(0.580, 0.760),
                                   radius: .init(0.220, 0.110), strength: 1.5, pinRelax: 1)
            } else {
                // Canon 5-legged Rocky: idle/waiting raised front-right tridactyl claw at (.745, .600), happy Jazz Hands high at (.74, .28).
                claw = PetBoneRest(parent: 0, pivot: twoClaws ? .init(0.680, 0.360) : .init(0.665, 0.583),
                                   center: twoClaws ? .init(0.750, 0.275) : .init(0.745, 0.600), radius: .init(0.088, 0.095),
                                   strength: hasClaw ? 1.55 : 0, pinRelax: isDragging ? 1 : 0)
            }
            return [
                PetBoneRest(parent: -1, pivot: .init(0.498, 0.580), center: .init(0.498, 0.540), radius: .init(0.22, 0.15), strength: 0.42, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.498, shellY), center: .init(0.498, shellY), radius: .init(0.20, 0.13), strength: 0.88, pinRelax: 0),
                // Carapace uses spine(1); head(2) stays 0 so rocky stone stays rigid (never rubbery!)
                PetBoneRest(parent: 1,  pivot: .init(0.498, 0.455), center: .init(0.498, 0.455), radius: .init(0.12, 0.10), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.405, 0.250), center: .init(0.385, 0.205), radius: .init(0.075, 0.070), strength: isHero ? 0.52 : 0.32, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.300, 0.560), center: .init(0.130, 0.610), radius: .init(0.095, 0.075), strength: isDragging ? 0.85 : (isHero ? 0.45 : 0.30), pinRelax: isDragging ? 1.0 : 0.45),
                PetBoneRest(parent: 0, pivot: twoClaws ? .init(0.310, 0.360) : .init(0.340, 0.620),
                            center: twoClaws ? .init(0.245, 0.275) : .init(0.254, 0.860), radius: .init(0.10, 0.12),
                            strength: twoClaws ? 1.36 : (isDragging ? 0.88 : 0), pinRelax: isDragging ? 1 : 0),
                claw,
                PetBoneRest(parent: 0,  pivot: .init(0.500, 0.660), center: .init(0.500, 0.800), radius: .init(0.26, 0.14), strength: isDragging ? 0.72 : 0.0, pinRelax: isDragging ? 1.0 : 0),
            ]

        case "joi":
            let longDress = (poseKey == "noir" || poseKey == "sync")
            let hemY: Float = longDress ? 0.665 : (poseKey == "rain" ? 0.555 : 0.520)
            let faceX: Float = {
                switch poseKey {
                case "rain": return 0.548
                case "sync": return 0.519
                case "billboard": return 0.484
                case "noir": return 0.499
                default: return 0.508
                }
            }()
            let torsoX: Float = {
                switch poseKey {
                case "rain": return 0.540
                case "sync": return 0.523
                case "billboard": return 0.496
                case "noir": return 0.499
                default: return 0.506
                }
            }()
            let face = SIMD2<Float>(faceX, 0.095)
            let arms = joiArms(poseKey)
            return [
                PetBoneRest(parent: -1, pivot: .init(torsoX, 0.520), center: .init(torsoX, 0.420), radius: .init(0.14, 0.16), strength: 0.48, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(torsoX, 0.355), center: .init(torsoX, 0.265), radius: .init(0.13, 0.13), strength: 0.72, pinRelax: 0),
                // Rigid photorealistic head pivoted cleanly at each outfit's true neck
                PetBoneRest(parent: 1,  pivot: face + .init(0, 0.073), center: face, radius: .init(0.097, 0.088), strength: 2.72, pinRelax: 0),
                // Outer bob-hair tips anchored strictly outside each outfit's face
                PetBoneRest(parent: 2,  pivot: .init(faceX - 0.044, 0.088), center: .init(faceX - 0.056, 0.128), radius: .init(0.020, 0.030), strength: 0.80, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(faceX + 0.044, 0.088), center: .init(faceX + 0.056, 0.128), radius: .init(0.020, 0.030), strength: 0.80, pinRelax: 0),
                arms.0, arms.1,
                // Coat/dress hem breeze when grounded (zero boot warp!), smooth leg trail when dragged!
                PetBoneRest(parent: 0,  pivot: isDragging ? .init(torsoX, 0.600) : .init(torsoX, hemY - 0.12),
                            center: isDragging ? .init(torsoX - 0.02, 0.785) : .init(torsoX, hemY),
                            radius: isDragging ? .init(0.15, 0.17) : .init(0.13, 0.092),
                            strength: isDragging ? 0.82 : 0.80, pinRelax: isDragging ? 1.0 : 0.0),
            ]

        case "claude", "gemini", "chatgpt", "grok":
            let face = SIMD2<Float>(0.50, 0.215)
            return [
                PetBoneRest(parent: -1, pivot: .init(0.50, 0.620), center: .init(0.50, 0.525), radius: .init(0.16, 0.15), strength: 0.48, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.50, 0.435), center: .init(0.50, 0.355), radius: .init(0.15, 0.13), strength: 0.70, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: face + .init(0, 0.075), center: face, radius: .init(0.125, 0.110), strength: 2.50, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.425, 0.220), center: .init(0.395, 0.310), radius: .init(0.065, 0.110), strength: isDefaultPose ? 0.75 : 0.45, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.575, 0.220), center: .init(0.605, 0.310), radius: .init(0.065, 0.110), strength: isDefaultPose ? 0.75 : 0.45, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.395, 0.370), center: .init(0.370, 0.455), radius: .init(0.072, 0.105), strength: isDefaultPose ? 0.90 : 0.40, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.605, 0.370), center: .init(0.630, 0.455), radius: .init(0.072, 0.105), strength: isDefaultPose ? 0.90 : 0.40, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.50, 0.620), center: .init(0.50, 0.780), radius: .init(0.15, 0.16), strength: isDragging ? 0.85 : 0.0, pinRelax: isDragging ? 1.0 : 0.0),
            ]

        default: // TARS non-front fallback skins ("case", "sleep") & custom non-atlas
            return [
                PetBoneRest(parent: -1, pivot: .init(0.50, 0.70), center: .init(0.50, 0.56), radius: .init(0.24, 0.26), strength: 0.35, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.50, 0.49), center: .init(0.50, 0.36), radius: .init(0.24, 0.24), strength: 0.45, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.50, 0.24), center: .init(0.50, 0.18), radius: .init(0.20, 0.14), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.30, 0.49), center: .init(0.30, 0.49), radius: .init(0.10, 0.28), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.70, 0.49), center: .init(0.70, 0.49), radius: .init(0.10, 0.28), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.30, 0.49), center: .init(0.30, 0.49), radius: .init(0.10, 0.28), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.70, 0.49), center: .init(0.70, 0.49), radius: .init(0.10, 0.28), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.50, 0.65), center: .init(0.50, 0.80), radius: .init(0.24, 0.16), strength: isDragging ? 0.55 : 0.0, pinRelax: isDragging ? 1.0 : 0),
            ]
        }
    }
}

// Contacts are translations in ground space. A fast, critically damped response
// keeps the sole from overshooting the ground on a reversal or an interrupted step.
private struct PetFootContact {
    private var x = Spring1D(omega: 46, zeta: 1)
    private var y = Spring1D(omega: 46, zeta: 1)

    var settled: Bool { x.isSettled && y.isSettled }

    mutating func step(target: SIMD2<Float>, center: SIMD2<Float>, radius: SIMD2<Float>, weight: Float, dt: Float) -> PetBoneTransformGPU {
        x.target = target.x
        y.target = target.y
        x.step(dt: dt)
        y.step(dt: dt)
        return PetBoneTransformGPU(
            row0: .init(1, 0, x.value, weight),
            row1: .init(0, 1, y.value, 1),
            capsule: .init(center.x, center.y, 1 / radius.x, 1 / radius.y)
        )
    }
}

final class PetSkeletonRigState {
    private struct BoneSprings {
        var angle: Spring1D
        var dx: Spring1D
        var dy: Spring1D

        init(omega: Float, zeta: Float) {
            angle = Spring1D(omega: omega, zeta: zeta)
            dx = Spring1D(omega: omega, zeta: zeta)
            dy = Spring1D(omega: omega, zeta: zeta)
        }

        mutating func step(target: PetBonePoseTarget, dt: Float) {
            angle.target = target.angle.isFinite ? target.angle : 0
            dx.target = target.dx.isFinite ? target.dx : 0
            dy.target = target.dy.isFinite ? target.dy : 0
            angle.step(dt: dt)
            dx.step(dt: dt)
            dy.step(dt: dt)
        }

        mutating func snapNeutral() {
            angle.snap(to: 0)
            dx.snap(to: 0)
            dy.snap(to: 0)
        }

        mutating func impulse(dAngle: Float = 0, dX: Float = 0, dY: Float = 0) {
            if dAngle.isFinite && abs(dAngle) > 0.0001 { angle.impulse(dAngle) }
            if dX.isFinite && abs(dX) > 0.0001 { dx.impulse(dX) }
            if dY.isFinite && abs(dY) > 0.0001 { dy.impulse(dY) }
        }

        mutating func reconfigure(omega: Float, zeta: Float) {
            angle.omega = omega; angle.zeta = zeta
            dx.omega = omega; dx.zeta = zeta
            dy.omega = omega; dy.zeta = zeta
        }

        var isSettled: Bool {
            angle.isSettled && dx.isSettled && dy.isSettled
        }

        var pose: PetBonePoseTarget {
            PetBonePoseTarget(angle: angle.value, dx: dx.value, dy: dy.value)
        }
    }

    private var bones: [BoneSprings]
    private var prevAngleVel: [Float] = Array(repeating: 0, count: 8)
    private var currentRest: [PetBoneRest] = []
    private var restBlending = false
    private var usingDesk = false
    private var configuredChar = ""
    private var strengthSpring = Spring1D.smooth(duration: 0.35, initial: 0)
    private var dragSpring = Spring1D.smooth(duration: 0.24, initial: 0)
    private var armL = PetArmDrive()
    private var armR = PetArmDrive()
    private var sleevePose = ""
    private var stepWeight = Spring1D.smooth(duration: 0.18)
    private var footL = PetFootContact()
    private var footR = PetFootContact()
    private var pivotVSpring = Spring1D.smooth(duration: 0.24, initial: 0.95)
    private(set) var lastUniforms: PetSkeletonUniforms = .neutral

    private static func springProfile(for character: String) -> [(Float, Float)] {
        switch character {
        case "golden": // Warm velvet-floppy ears (damped release overshoot) & rich wagging tail
            return [(9.0, 0.82), (10.0, 0.78), (10.8, 0.74), (10.5, 0.60), (10.2, 0.62), (11.5, 0.66), (11.5, 0.66), (11.8, 0.54)]
        case "whale":  // Buoyant body + crisp 2-3 cycle springy ahoge + fluid tail
            return [(9.2, 0.80), (10.4, 0.76), (11.5, 0.72), (16.5, 0.42), (9.8, 0.56), (12.0, 0.64), (12.0, 0.62), (10.2, 0.52)]
        case "claude", "gemini", "chatgpt", "grok":
            return [(9.8, 0.82), (10.8, 0.78), (11.8, 0.74), (11.2, 0.58), (11.2, 0.58), (12.2, 0.68), (12.2, 0.68), (10.5, 0.64)]
        case "rocky":  // Heavy volcanic basalt carapace + snappy hydraulic claws
            return [(8.5, 0.88), (9.2, 0.86), (11.0, 0.78), (13.0, 0.72), (15.5, 0.68), (15.0, 0.70), (15.5, 0.68), (12.0, 0.74)]
        case "joi":    // Graceful cinematic poise harmonized with fluid sleeves & coat/dress hem
            return [(10.2, 0.82), (11.0, 0.80), (12.2, 0.76), (12.6, 0.62), (12.4, 0.62), (13.0, 0.74), (13.0, 0.74), (9.6, 0.64)]
        case "tars":
            return [(11.5, 0.86), (11.5, 0.86), (12.0, 0.84), (13.0, 0.82), (13.0, 0.82), (13.0, 0.82), (13.0, 0.82), (12.0, 0.80)]
        default:       // Pup: fluffy, light, perky bouncing ears
            return [(10.0, 0.80), (11.2, 0.75), (12.8, 0.70), (14.5, 0.54), (13.8, 0.56), (13.0, 0.64), (13.0, 0.64), (12.5, 0.52)]
        }
    }

    init() {
        bones = Self.springProfile(for: "pup").map { BoneSprings(omega: $0.0, zeta: $0.1) }
    }

    func reset() {
        for i in 0..<bones.count { bones[i].snapNeutral(); prevAngleVel[i] = 0 }
        currentRest.removeAll()
        restBlending = false
        usingDesk = false
        configuredChar = ""
        sleevePose = ""
        armL = PetArmDrive()
        armR = PetArmDrive()
        strengthSpring.snap(to: 0)
        dragSpring.snap(to: 0)
        clearContacts()
        pivotVSpring.snap(to: 0.95)
        lastUniforms = .neutral
    }

    func impulseBone(_ slot: PetBoneSlot, dAngle: Float = 0, dX: Float = 0, dY: Float = 0) {
        let idx = slot.rawValue
        guard idx >= 0 && idx < bones.count else { return }
        bones[idx].impulse(dAngle: dAngle, dX: dX, dY: dY)
    }

    func isSettling() -> Bool {
        if !armL.settled || !armR.settled { return true }
        if !stepWeight.isSettled || !footL.settled || !footR.settled { return true }
        if restBlending || !strengthSpring.isSettled || !dragSpring.isSettled || !pivotVSpring.isSettled { return true }
        for b in bones {
            if !b.isSettled { return true }
        }
        return false
    }

    private func clearContacts() {
        stepWeight.snap(to: 0)
        footL = PetFootContact()
        footR = PetFootContact()
    }

    private func applyContacts(to out: inout PetSkeletonUniforms, character: String, poseKey: String, targets: PetSkeletonTargets, dt: Float) {
        guard targets.step != nil || stepWeight.value != 0 else { return }
        guard let contacts = PetSkeletonAnatomy.contacts(character: character, poseKey: poseKey) else {
            clearContacts()
            return
        }
        stepWeight.target = targets.step == nil ? 0 : 1.30
        stepWeight.step(dt: dt)
        if stepWeight.value == 0 {
            clearContacts()
            return
        }
        out.header.x = 10
        out.footL = footL.step(target: targets.step?.left ?? .zero, center: contacts.left, radius: contacts.radius, weight: stepWeight.value, dt: dt)
        out.footR = footR.step(target: targets.step?.right ?? .zero, center: contacts.right, radius: contacts.radius, weight: stepWeight.value, dt: dt)
    }

    private func blendRest(toward target: [PetBoneRest], fdt: Float) -> [PetBoneRest] {
        guard currentRest.count == target.count else {
            currentRest = target
            restBlending = false
            return currentRest
        }
        let alpha = 1.0 - exp(-fdt * 18.0)
        var stillDiff = false
        for i in 0..<target.count {
            let a = currentRest[i], b = target[i]
            // Fade inactive limbs at their own location. Sliding a vanishing
            // ear weight across the face during a pose change bends the eyes.
            if a.strength == 0 || b.strength == 0 {
                let delta = b.strength - a.strength
                if abs(delta) < 0.0006 {
                    currentRest[i] = b
                } else {
                    stillDiff = true
                    let r = a.strength == 0 ? b : a
                    currentRest[i] = PetBoneRest(parent: r.parent, pivot: r.pivot, center: r.center,
                        radius: r.radius, strength: a.strength + delta * alpha, pinRelax: r.pinRelax)
                }
                continue
            }
            let dp = simd_length(b.pivot - a.pivot)
            let dc = simd_length(b.center - a.center)
            let dr = simd_length(b.radius - a.radius)
            let ds = abs(b.strength - a.strength)
            let dpin = abs(b.pinRelax - a.pinRelax)
            if max(max(dp, dc), max(dr, max(ds, dpin))) < 0.0006 {
                currentRest[i] = b
            } else {
                stillDiff = true
                currentRest[i] = PetBoneRest(
                    parent: b.parent,
                    pivot: a.pivot + (b.pivot - a.pivot) * alpha,
                    center: a.center + (b.center - a.center) * alpha,
                    radius: a.radius + (b.radius - a.radius) * alpha,
                    strength: a.strength + (b.strength - a.strength) * alpha,
                    pinRelax: a.pinRelax + (b.pinRelax - a.pinRelax) * alpha
                )
            }
        }
        restBlending = stillDiff
        return currentRest
    }

    /// Steps all 8 bone springs analytically with parent-velocity inertial coupling & smooth rest blending.
    @discardableResult
    func step(
        dt: Double,
        character: String,
        poseKey: String,
        targets: PetSkeletonTargets,
        isDragging: Bool,
        panelAccelX: Float = 0
    ) -> PetSkeletonUniforms {
        let fdt = Float(max(0.001, min(0.05, dt)))
        let isDog = character == "pup" || character == "golden"
        let largeHead = isDog || (character == "whale" && poseKey == "chibi")
        let desk = isDog && poseKey == "working_b"
        if desk != usingDesk {
            // The panel crossfades these paintings. Do not interpolate a
            // standing wrist across the monitor as the new drawing appears.
            usingDesk = desk
            currentRest.removeAll()
            for i in bones.indices { bones[i].snapNeutral(); prevAngleVel[i] = 0 }
        }
        if configuredChar != character {
            clearContacts()
            configuredChar = character
            let prof = Self.springProfile(for: character)
            for i in 0..<min(bones.count, prof.count) {
                bones[i].reconfigure(omega: prof[i].0, zeta: prof[i].1)
            }
            currentRest.removeAll()
        }
        let targetRest = PetSkeletonAnatomy.restBones(character: character, poseKey: poseKey, isDragging: isDragging)
        let rest = blendRest(toward: targetRest, fdt: fdt)

        strengthSpring.target = max(0, min(1, targets.rigStrength.isFinite ? targets.rigStrength : 0))
        dragSpring.target = max(0, min(1, targets.dragFactor.isFinite ? targets.dragFactor : 0))
        pivotVSpring.target = max(0.22, min(0.95, targets.pivotV.isFinite ? targets.pivotV : 0.95))
        strengthSpring.step(dt: fdt)
        dragSpring.step(dt: fdt)
        pivotVSpring.step(dt: fdt)

        let kEarInert: Float = character == "whale" ? 0.32 : (character == "golden" ? 0.28 : (character == "joi" ? 0.14 : (character == "rocky" ? 0.0 : 0.22)))
        let kTailInert: Float = character == "rocky" ? 0.0 : (character == "joi" ? 0.18 : 0.26)
        let clampedPanelAcc = max(-14.0, min(14.0, panelAccelX.isFinite ? panelAccelX : 0))

        var world: [Affine2D] = Array(repeating: .identity, count: 8)
        var out = PetSkeletonUniforms.neutral
        let sleeves = character == "joi" && targets.rigStrength > 0 ? poseKey : ""
        if !sleeves.isEmpty && !sleevePose.isEmpty && sleeves != sleevePose {
            armL = PetArmDrive()
            armR = PetArmDrive()
        }
        if !sleeves.isEmpty {
            sleevePose = sleeves
            out.reachL = armL.step(targets.reachL, dt: fdt)
            out.reachR = armR.step(targets.reachR, dt: fdt)
        } else if !armL.settled || !armR.settled {
            // Smoothly relax raised arms back to neutral instead of snapping on pause.
            out.reachL = armL.step(.zero, dt: fdt)
            out.reachR = armR.step(.zero, dt: fdt)
        } else {
            sleevePose = ""
        }
        // TARS uses rigid metal slabs. Its non-front paints must stay rigid too.
        out.header = SIMD4<Float>(8.0, character == "tars" ? 0 : strengthSpring.value, dragSpring.value, pivotVSpring.value)

        for i in 0..<8 {
            // Parent-to-child inertial acceleration kick (Live2D/Spine secondary pendulum lag; dead-zoned for 0% settle!)
            if i == 3 || i == 4 {
                let headAcc = max(-22.0, min(22.0, (bones[2].angle.velocity - prevAngleVel[2]) / fdt))
                let kick = (abs(headAcc) > 0.08 ? -headAcc * kEarInert * fdt : 0) + (abs(clampedPanelAcc) > 0.2 ? clampedPanelAcc * 0.035 * kEarInert * fdt : 0)
                if abs(kick) > 0.0004 { bones[i].angle.impulse(kick) }
            } else if i == 7 {
                let pelvAcc = max(-22.0, min(22.0, (bones[0].angle.velocity - prevAngleVel[0]) / fdt))
                let kick = (abs(pelvAcc) > 0.08 ? -pelvAcc * kTailInert * fdt : 0) - (abs(clampedPanelAcc) > 0.2 ? clampedPanelAcc * 0.045 * kTailInert * fdt : 0)
                if abs(kick) > 0.0004 { bones[i].angle.impulse(kick) }
            }

            let tgt = i < targets.bones.count ? targets.bones[i] : .zero
            let prevV = bones[i].angle.velocity
            bones[i].step(target: tgt, dt: fdt)
            prevAngleVel[i] = prevV
            let p = bones[i].pose
            let r = rest[i]
            let followsHead = (largeHead || character == "joi") && r.parent == PetBoneSlot.head.rawValue
            let angle = followsHead ? 0.145 * tanh(p.angle / 0.145) : p.angle
            var local = Affine2D.local(pivot: r.pivot, angle: angle, dx: p.dx, dy: p.dy)
            // Ears, hair and the fingertips touching Joi's chin travel with
            // the head. Limit only their motion relative to it.
            if followsHead { local = local.limitingReach(r, limit: 0.16) }
            var w = (r.parent >= 0 && r.parent < i) ? (world[r.parent] * local) : local
            if r.strength > 0 && !followsHead {
                let limit: Float
                switch i {
                case PetBoneSlot.head.rawValue: limit = largeHead ? 0.14 : 0.18
                case PetBoneSlot.earL.rawValue, PetBoneSlot.earR.rawValue: limit = 0.25
                case PetBoneSlot.armL.rawValue, PetBoneSlot.armR.rawValue: limit = desk ? 0.74 : 0.35
                default: limit = 0.28
                }
                w = w.limitingReach(r, limit: limit)
                if largeHead && i == PetBoneSlot.head.rawValue { w = w.limitingRoll(about: r.center, limit: 0.125) }
                if character == "rocky" && i == PetBoneSlot.armR.rawValue {
                    w = w.limitingRoll(about: r.center, limit: 0.20)
                }
            }
            world[i] = w

            let invRx = 1.0 / max(0.015, r.radius.x)
            let invRy = 1.0 / max(0.015, r.radius.y)
            out.setBone(i, PetBoneTransformGPU(
                row0: SIMD4<Float>(w.a, w.b, w.tx, r.strength),
                row1: SIMD4<Float>(w.c, w.d, w.ty, r.pinRelax),
                capsule: SIMD4<Float>(r.center.x, r.center.y, invRx, invRy)
            ))
        }

        applyContacts(to: &out, character: character, poseKey: poseKey, targets: targets, dt: fdt)
        lastUniforms = out
        return out
    }
}
