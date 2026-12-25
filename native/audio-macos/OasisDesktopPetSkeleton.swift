import CoreGraphics
import Foundation
import simd

// OasisDesktopPetSkeleton.swift
// GPU 2D 8-Bone Hierarchical Skeletal Skinning & Analytical Spring Rig for agy-oasis v2.5.0.
// - Zero-ABI-break `[[buffer(1)]]` uniform struct (400 bytes, 16-byte aligned, inline setVertexBytes).
// - Normalized Gaussian capsule Linear Blend Skinning (sum W_i == 1.0) -> mathematically zero mesh cracks/tearing.
// - Per-character & per-pose-family rest anatomy calibrated directly to the 640x640 HD masters.
// - Analytical Spring1D per bone channel -> identical silky 60-120Hz feel & clean settle to 0.0% idle CPU/GPU.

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

/// 400-byte contiguous C-layout struct bound to `petSoftBodyVertex` at `[[buffer(1)]]`.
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

    static let neutral = PetSkeletonUniforms(
        header: SIMD4<Float>(0, 0, 0, 0.95),
        b0: .identity, b1: .identity, b2: .identity, b3: .identity,
        b4: .identity, b5: .identity, b6: .identity, b7: .identity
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
}

/// Calibrated anatomical rest-bone definitions measured directly on the 640x640 hero & pose masters.
enum PetSkeletonAnatomy {
    static func restBones(character: String, poseKey: String, isDragging: Bool) -> [PetBoneRest] {
        let isDesk = (poseKey == "working" || poseKey == "working_b") && (character == "pup" || character == "golden")
        let isDuo = (poseKey == "duo") && (character == "pup" || character == "golden")
        if isDuo {
            // Safe side-by-side duo pose: gentle unified torso sway, zero single-center ear stretching!
            return [
                PetBoneRest(parent: -1, pivot: .init(0.50, 0.84), center: .init(0.50, 0.72), radius: .init(0.36, 0.22), strength: 0.42, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.50, 0.62), center: .init(0.50, 0.48), radius: .init(0.36, 0.24), strength: 0.56, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.50, 0.46), center: .init(0.50, 0.34), radius: .init(0.28, 0.18), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.30, 0.22), center: .init(0.30, 0.22), radius: .init(0.10, 0.10), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.70, 0.22), center: .init(0.70, 0.22), radius: .init(0.10, 0.10), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.30, 0.55), center: .init(0.30, 0.55), radius: .init(0.10, 0.10), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.70, 0.55), center: .init(0.70, 0.55), radius: .init(0.10, 0.10), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.50, 0.80), center: .init(0.50, 0.86), radius: .init(0.30, 0.12), strength: isDragging ? 0.72 : 0.0, pinRelax: isDragging ? 1.0 : 0),
            ]
        }
        switch character {
        case "pup":
            if isDesk {
                return [
                    PetBoneRest(parent: -1, pivot: .init(0.54, 0.72), center: .init(0.54, 0.64), radius: .init(0.24, 0.16), strength: 0.35, pinRelax: 0),
                    PetBoneRest(parent: 0,  pivot: .init(0.54, 0.54), center: .init(0.54, 0.48), radius: .init(0.22, 0.16), strength: 0.55, pinRelax: 0),
                    PetBoneRest(parent: 1,  pivot: .init(0.54, 0.44), center: .init(0.54, 0.32), radius: .init(0.20, 0.16), strength: 0.90, pinRelax: 0),
                    PetBoneRest(parent: 2,  pivot: .init(0.41, 0.22), center: .init(0.38, 0.17), radius: .init(0.09, 0.09), strength: 0.95, pinRelax: 0),
                    PetBoneRest(parent: 2,  pivot: .init(0.67, 0.22), center: .init(0.70, 0.17), radius: .init(0.09, 0.09), strength: 0.95, pinRelax: 0),
                    PetBoneRest(parent: 1,  pivot: .init(0.36, 0.50), center: .init(0.36, 0.54), radius: .init(0.08, 0.08), strength: 0.0,  pinRelax: 0),
                    PetBoneRest(parent: 1,  pivot: .init(0.70, 0.50), center: .init(0.70, 0.54), radius: .init(0.08, 0.08), strength: 0.0,  pinRelax: 0),
                    PetBoneRest(parent: 0,  pivot: .init(0.54, 0.80), center: .init(0.54, 0.86), radius: .init(0.22, 0.10), strength: 0.0,  pinRelax: 0),
                ]
            }
            return [
                PetBoneRest(parent: -1, pivot: .init(0.495, 0.820), center: .init(0.495, 0.740), radius: .init(0.28, 0.20), strength: 0.45, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.495, 0.660), center: .init(0.495, 0.580), radius: .init(0.26, 0.20), strength: 0.65, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.495, 0.490), center: .init(0.465, 0.355), radius: .init(0.23, 0.19), strength: 0.95, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.340, 0.190), center: .init(0.312, 0.142), radius: .init(0.11, 0.11), strength: 1.00, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.690, 0.210), center: .init(0.748, 0.196), radius: .init(0.115, 0.12), strength: 1.00, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.250, 0.515), center: .init(0.210, 0.625), radius: .init(0.085, 0.115), strength: 0.60, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.740, 0.515), center: .init(0.780, 0.625), radius: .init(0.085, 0.115), strength: 0.60, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.500, 0.780), center: .init(0.500, 0.880), radius: .init(0.25, 0.11), strength: isDragging ? 0.92 : 0.25, pinRelax: isDragging ? 1.0 : 0.0),
            ]

        case "golden":
            if isDesk {
                return [
                    PetBoneRest(parent: -1, pivot: .init(0.56, 0.72), center: .init(0.56, 0.64), radius: .init(0.24, 0.16), strength: 0.35, pinRelax: 0),
                    PetBoneRest(parent: 0,  pivot: .init(0.56, 0.54), center: .init(0.56, 0.48), radius: .init(0.22, 0.16), strength: 0.55, pinRelax: 0),
                    PetBoneRest(parent: 1,  pivot: .init(0.56, 0.44), center: .init(0.56, 0.32), radius: .init(0.20, 0.16), strength: 0.90, pinRelax: 0),
                    PetBoneRest(parent: 2,  pivot: .init(0.42, 0.22), center: .init(0.39, 0.18), radius: .init(0.10, 0.09), strength: 0.95, pinRelax: 0),
                    PetBoneRest(parent: 2,  pivot: .init(0.70, 0.24), center: .init(0.73, 0.22), radius: .init(0.10, 0.09), strength: 0.95, pinRelax: 0),
                    PetBoneRest(parent: 1,  pivot: .init(0.38, 0.50), center: .init(0.38, 0.54), radius: .init(0.08, 0.08), strength: 0.0,  pinRelax: 0),
                    PetBoneRest(parent: 1,  pivot: .init(0.72, 0.50), center: .init(0.72, 0.54), radius: .init(0.08, 0.08), strength: 0.0,  pinRelax: 0),
                    PetBoneRest(parent: 0,  pivot: .init(0.56, 0.80), center: .init(0.56, 0.86), radius: .init(0.22, 0.10), strength: 0.0,  pinRelax: 0),
                ]
            }
            return [
                PetBoneRest(parent: -1, pivot: .init(0.475, 0.830), center: .init(0.475, 0.750), radius: .init(0.28, 0.19), strength: 0.45, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.475, 0.680), center: .init(0.470, 0.620), radius: .init(0.25, 0.18), strength: 0.65, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.475, 0.560), center: .init(0.497, 0.381), radius: .init(0.22, 0.18), strength: 0.95, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.320, 0.210), center: .init(0.248, 0.145), radius: .init(0.12, 0.10), strength: 1.00, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.720, 0.300), center: .init(0.812, 0.320), radius: .init(0.125, 0.10), strength: 1.00, pinRelax: 0),
                // Arms disabled on grounded Golden hero (cheek & hind-paw silhouette contact); reactivated gently when dragged!
                PetBoneRest(parent: 1,  pivot: .init(0.235, 0.555), center: .init(0.165, 0.460), radius: .init(0.09, 0.12), strength: isDragging ? 0.45 : 0.0, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.680, 0.620), center: .init(0.740, 0.665), radius: .init(0.08, 0.09), strength: isDragging ? 0.45 : 0.0, pinRelax: 0),
                // Clean protruding tail on Golden! Active at 120fps across idle, talk, headPat, happy & drag!
                PetBoneRest(parent: 0,  pivot: .init(0.170, 0.810), center: .init(0.125, 0.802), radius: .init(0.075, 0.078), strength: 1.00, pinRelax: 0.90),
            ]

        case "whale":
            let isHero = (poseKey == "idle" || poseKey == "talk" || poseKey == "blink")
            return [
                PetBoneRest(parent: -1, pivot: .init(0.425, 0.600), center: .init(0.425, 0.510), radius: .init(0.16, 0.15), strength: 0.50, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.425, 0.420), center: .init(0.425, 0.345), radius: .init(0.15, 0.13), strength: 0.72, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.430, 0.255), center: .init(0.426, 0.168), radius: .init(0.13, 0.105), strength: 0.96, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.410, 0.080), center: .init(0.425, 0.055), radius: .init(0.052, 0.045), strength: 1.00, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.495, 0.205), center: .init(0.560, 0.355), radius: .init(0.078, 0.145), strength: isHero ? 0.92 : 0.65, pinRelax: 0),
                // L-arm disabled on hero (overlaps L-hair curtain); gentle sway on non-hero poses
                PetBoneRest(parent: 1,  pivot: .init(0.360, 0.290), center: .init(0.285, 0.310), radius: .init(0.065, 0.085), strength: 0.0, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.465, 0.330), center: .init(0.475, 0.415), radius: .init(0.080, 0.085), strength: isHero ? 0.58 : 0.45, pinRelax: 0),
                // Non-hero working/happy/waiting gets smooth lower-right whale tail articulation; drag dangles legs!
                PetBoneRest(parent: 0,  pivot: isDragging ? .init(0.425, 0.580) : .init(0.540, 0.585),
                            center: isDragging ? .init(0.425, 0.760) : .init(0.675, 0.575),
                            radius: isDragging ? .init(0.16, 0.18) : .init(0.14, 0.13),
                            strength: isDragging ? 0.92 : (isHero ? 0.38 : 0.95), pinRelax: isDragging ? 1.0 : 0.72),
            ]

        case "rocky":
            let isHero = (poseKey == "idle" || poseKey == "talk")
            return [
                PetBoneRest(parent: -1, pivot: .init(0.498, 0.560), center: .init(0.498, 0.520), radius: .init(0.22, 0.15), strength: 0.42, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.498, 0.408), center: .init(0.495, 0.405), radius: .init(0.20, 0.13), strength: 0.88, pinRelax: 0),
                // Carapace uses spine(1); head(2) stays 0 so rocky stone stays rigid (never rubbery!)
                PetBoneRest(parent: 1,  pivot: .init(0.498, 0.408), center: .init(0.495, 0.405), radius: .init(0.12, 0.10), strength: 0.0,  pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.440, 0.270), center: .init(0.430, 0.240), radius: .init(0.075, 0.070), strength: isHero ? 0.55 : 0.35, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.320, 0.540), center: .init(0.140, 0.560), radius: .init(0.095, 0.075), strength: isDragging ? 0.85 : (isHero ? 0.50 : 0.32), pinRelax: isDragging ? 1.0 : 0.45),
                PetBoneRest(parent: 0,  pivot: .init(0.380, 0.580), center: .init(0.310, 0.820), radius: .init(0.11, 0.14), strength: isDragging ? 0.88 : 0.0, pinRelax: isDragging ? 1.0 : 0),
                // Isolated front-right waving claw tip (strictly outside planted rear-right leg!)
                PetBoneRest(parent: 0,  pivot: .init(0.805, 0.525), center: .init(0.888, 0.455), radius: .init(0.090, 0.112), strength: isHero ? 1.00 : 0.65, pinRelax: 0.85),
                PetBoneRest(parent: 0,  pivot: .init(0.500, 0.660), center: .init(0.500, 0.800), radius: .init(0.26, 0.14), strength: isDragging ? 0.72 : 0.0, pinRelax: isDragging ? 1.0 : 0),
            ]

        case "joi":
            let longDress = (poseKey == "noir" || poseKey == "sync")
            let hemY: Float = longDress ? 0.690 : 0.520
            return [
                PetBoneRest(parent: -1, pivot: .init(0.508, 0.520), center: .init(0.506, 0.420), radius: .init(0.14, 0.16), strength: 0.44, pinRelax: 0),
                PetBoneRest(parent: 0,  pivot: .init(0.508, 0.355), center: .init(0.506, 0.265), radius: .init(0.13, 0.13), strength: 0.68, pinRelax: 0),
                // Rigid photorealistic head pivoted cleanly at exact neck (.507, .168)
                PetBoneRest(parent: 1,  pivot: .init(0.507, 0.168), center: .init(0.508, 0.095), radius: .init(0.092, 0.078), strength: 0.96, pinRelax: 0),
                // Tiny outer bob-hair tips (zero overlap on face or fur collar!)
                PetBoneRest(parent: 2,  pivot: .init(0.468, 0.088), center: .init(0.456, 0.128), radius: .init(0.020, 0.030), strength: 0.80, pinRelax: 0),
                PetBoneRest(parent: 2,  pivot: .init(0.546, 0.088), center: .init(0.558, 0.128), radius: .init(0.020, 0.030), strength: 0.80, pinRelax: 0),
                // Arms kept 0 on grounded Joi (photorealistic lapel/coat-seam integrity)
                PetBoneRest(parent: 1,  pivot: .init(0.415, 0.205), center: .init(0.415, 0.275), radius: .init(0.05, 0.08), strength: 0.0, pinRelax: 0),
                PetBoneRest(parent: 1,  pivot: .init(0.595, 0.205), center: .init(0.615, 0.380), radius: .init(0.04, 0.12), strength: 0.0, pinRelax: 0),
                // Coat/dress hem breeze when grounded (zero boot warp!), smooth leg trail when dragged!
                PetBoneRest(parent: 0,  pivot: isDragging ? .init(0.506, 0.600) : .init(0.506, hemY - 0.12),
                            center: isDragging ? .init(0.480, 0.785) : .init(0.506, hemY),
                            radius: isDragging ? .init(0.15, 0.17) : .init(0.125, 0.085),
                            strength: isDragging ? 0.82 : 0.78, pinRelax: isDragging ? 1.0 : 0.0),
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

/// Analytical Spring1D skeletal state: guarantees butter-smooth 60-120fps bone interpolation and clean 0.0% settle.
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
    private var configuredChar = ""
    private var strengthSpring = Spring1D.smooth(duration: 0.35, initial: 0)
    private var dragSpring = Spring1D.smooth(duration: 0.24, initial: 0)
    private var pivotVSpring = Spring1D.smooth(duration: 0.24, initial: 0.95)
    private(set) var lastUniforms: PetSkeletonUniforms = .neutral

    private static func springProfile(for character: String) -> [(Float, Float)] {
        switch character {
        case "golden": // Warm velvet-floppy ears & rich wagging tail
            return [(9.0, 0.82), (10.0, 0.78), (10.8, 0.74), (10.5, 0.48), (10.2, 0.50), (11.5, 0.66), (11.5, 0.66), (11.8, 0.50)]
        case "whale":  // Buoyant body + crisp 2-3 cycle springy ahoge + fluid tail
            return [(9.2, 0.80), (10.4, 0.76), (11.5, 0.72), (16.5, 0.42), (9.8, 0.56), (12.0, 0.64), (12.0, 0.62), (10.2, 0.52)]
        case "rocky":  // Heavy volcanic basalt carapace + snappy hydraulic claws
            return [(8.5, 0.88), (9.2, 0.86), (11.0, 0.78), (13.0, 0.72), (15.5, 0.68), (15.0, 0.70), (15.5, 0.68), (12.0, 0.74)]
        case "joi":    // Dignified cinematic poise + silky bob tips & wool coat hem
            return [(7.8, 0.88), (8.6, 0.86), (9.6, 0.82), (11.2, 0.64), (11.0, 0.64), (11.5, 0.78), (11.5, 0.78), (8.2, 0.62)]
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
        configuredChar = ""
        strengthSpring.snap(to: 0)
        dragSpring.snap(to: 0)
        pivotVSpring.snap(to: 0.95)
        lastUniforms = .neutral
    }

    func impulseBone(_ slot: PetBoneSlot, dAngle: Float = 0, dX: Float = 0, dY: Float = 0) {
        let idx = slot.rawValue
        guard idx >= 0 && idx < bones.count else { return }
        bones[idx].impulse(dAngle: dAngle, dX: dX, dY: dY)
    }

    func isSettling() -> Bool {
        if restBlending || !strengthSpring.isSettled || !dragSpring.isSettled || !pivotVSpring.isSettled { return true }
        for b in bones {
            if !b.isSettled { return true }
        }
        return false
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
        if configuredChar != character {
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
        out.header = SIMD4<Float>(8.0, strengthSpring.value, dragSpring.value, pivotVSpring.value)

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
            let local = Affine2D.local(pivot: r.pivot, angle: p.angle, dx: p.dx, dy: p.dy)
            let w = (r.parent >= 0 && r.parent < i) ? (world[r.parent] * local) : local
            world[i] = w

            let invRx = 1.0 / max(0.015, r.radius.x)
            let invRy = 1.0 / max(0.015, r.radius.y)
            out.setBone(i, PetBoneTransformGPU(
                row0: SIMD4<Float>(w.a, w.b, w.tx, r.strength),
                row1: SIMD4<Float>(w.c, w.d, w.ty, r.pinRelax),
                capsule: SIMD4<Float>(r.center.x, r.center.y, invRx, invRy)
            ))
        }

        lastUniforms = out
        return out
    }
}
