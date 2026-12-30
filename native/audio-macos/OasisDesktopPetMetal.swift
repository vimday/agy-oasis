import AppKit
import CoreGraphics
import Foundation
import Metal
import QuartzCore
import simd

// OasisDesktopPetMetal.swift
// Living Companion Engine v3.0 — Native macOS GPU 60-120Hz Material-Honest 2.5D & Articulated Renderer (MSL 3.0, zero .metallib).
// - 4 Composable Rendering Primitives:
//   * P1: 640px Mipmapped HD Masters + Linear RGBA8 Rig/2.5D Depth Map (`rig.png`: R=depth, G=ears/hair/hem, B=calm breath, A=0px foot pin)
//   * P2: 4-Slot Fragment Composer (`texA`, `texB` pose morph, `texBlink` natural blink/squint, `texTalk` lip-sync) — zero cancellation!
//   * P3: Surgical Articulated / Multi-Layer Quads (TARS 4-slab 3D boxes + Whale 2-layer fluid back tail in OasisDesktopPetMetalRig.swift)
//   * P4: Community Atlas Engine (`custom:*` Confirmo 8x7 & Codex 8x9/8x11) with strict Motion Ownership Mutex & 160ms state transition blend.

struct PetMetalSpriteUniforms {
    var viewportRect: SIMD4<Float>     // (minX, minY, width, height) in NDC [-1, 1]
    var rigidTransform: SIMD4<Float>   // (dx, dy, angleRad, uniformScale) in sprite [0,1] space
    var scalePivot: SIMD4<Float>       // (scaleX, scaleY, pivotU, pivotV)
    var softBody: SIMD4<Float>         // (breathPhase, breathAmp, swayX, lagX)
    var gazeTilt: SIMD4<Float>         // (gazeX, gazeY, perspStrength, charMode: 0=pup..5=tars)
    var morphParams: SIMD4<Float>      // (blendT, sleepDim [0.92..1.0], talkBlend [0..1], timeSec)
    var fxTint: SIMD4<Float>           // (tintR, tintG, tintB, baseAlpha)
    var blinkAux: SIMD4<Float>         // (blinkBlend, eyeSplitV, ventPulse, secondaryAmp)
    var rimParams: SIMD4<Float>        // (rimR, rimG, rimB, rimIntensity [0.05..0.09])
    var mechParams: SIMD4<Float>       // (slabStepPhase, oledActive [0/1/2], oledHumorNorm, oledCuePulse)
    var atlasRect: SIMD4<Float>        // (u0, v0, uW, vH) in normalized atlas space (0,0,1,1 for single sprite)
    var nextAtlasRect: SIMD4<Float>    // next frame / transition target rect
    var walk: PetWalkPose
    var projection: SIMD4<Float>       // tint RGB and mix for the opt-in projection look
    var atlasControl: SIMD4<Float>     // (frameBlend, flipScale [-1..+1], isAtlas [0|1], hasRigMask [0|1])
}

struct PetMetalShadowUniforms {
    var centerNDC: SIMD4<Float>        // (cx, cy, rx, ry) in NDC [-1, 1]
    var colorAlpha: SIMD4<Float>       // (r, g, b, alpha)
}

struct PetMetalDrawParams {
    let character: String
    let primaryImage: CGImage
    let primaryKey: String
    let secondaryImage: CGImage?
    let secondaryKey: String?
    let blinkImage: CGImage?
    let blinkKey: String?
    let talkImage: CGImage?
    let talkKey: String?
    let rigImage: CGImage?
    let rigKey: String?
    let tailImage: CGImage?
    let tailKey: String?
    let tailAngleRad: Float
    let tailTipBend: Float
    let tailHeaveY: Float
    let blendT: Float
    let blinkBlend: Float
    let talkBlend: Float
    let sleepDim: Float
    let timeSec: Float
    let dxNorm: Float
    let dyNorm: Float
    let angleRad: Float
    let uniformScale: Float
    let scaleX: Float
    let scaleY: Float
    let breathPhase: Float
    let breathEnv: Float
    let swayX: Float
    let lagX: Float
    let gazeX: Float
    let gazeY: Float
    let tintRGB: SIMD3<Float>
    let baseAlpha: Float
    let ventPulse: Float
    let rimRGB: SIMD3<Float>
    let rimIntensity: Float
    let slabStepPhase: Float
    let walkAmount: Float
    let walkDirection: Float
    var walk: PetWalk? {
        PetWalk(character: character, poseKey: poseKey, phase: slabStepPhase, direction: walkDirection,
                amount: walkAmount)
    }
    var sleeves: PetSleeveRig {
        guard character == "joi", !isAtlas, secondaryImage == nil, primaryKey == "joi/\(poseKey)" else { return .empty }
        return PetSleeveRig(pose: poseKey, skeleton: skeleton)
    }
    let oledState: Float               // 0=off, 1=live, 2=error
    let oledHumorNorm: Float
    let oledCuePulse: Float
    let shadowScale: Float
    let shadowAlpha: Float
    var shadowRGB: SIMD3<Float> = SIMD3<Float>(0.02, 0.03, 0.06)
    let showShadow: Bool
    let isDark: Bool
    let atlasRect: SIMD4<Float>
    let nextAtlasRect: SIMD4<Float>
    let atlasFrameBlend: Float
    let flipScale: Float               // full-width horizontal mirror (1 = normal, -1 = mirrored)
    let isAtlas: Bool
    let physicsModeOverride: Int?
    let tarsArticulated: Bool
    let isWalking: Bool
    let isHappyBurst: Bool
    let isWorkingMood: Bool
    let isDragging: Bool
    let effectiveMood: String
    let poseKey: String
    let skeleton: PetSkeletonUniforms
    let tarsReaction: PetTarsReactionState
    let tarsSlabRig: PetTarsSlabSpringState?
    let frameDt: Float
    let flowEnergy: Float
    let flowBeatSign: Float
    let tarsSaluteProgress: Float
    let tarsWindmillProgress: Float
    let rigWeight: Float
    var projectsLight: Bool = false
}

private let kPetMetalShaderSource = """
#include <metal_stdlib>
using namespace metal;

struct SpriteUniforms {
    float4 viewportRect;
    float4 rigidTransform;
    float4 scalePivot;
    float4 softBody;
    float4 gazeTilt;
    float4 morphParams;
    float4 fxTint;
    float4 blinkAux;
    float4 rimParams;
    float4 mechParams;
    float4 atlasRect;
    float4 nextAtlasRect;
    float4 feet, body, detail;
    float4 projection;
    float4 atlasControl;
};

struct WalkVertex {
    float4 source;
    float4 feetX, feetY, bodyX, bodyY, detailX, detailY;
};

struct BoneTransformGPU {
    float4 row0;    // (m00, m01, tx, weightStrength)
    float4 row1;    // (m10, m11, ty, pinRelax)
    float4 capsule; // (cx, cy, invRx, invRy)
};

struct SkeletonUniforms {
    float4 header;              // x: boneCount, y: rigStrength, z: dragFactor, w: pivotV
    BoneTransformGPU bones[10]; // Eight upper-body joints plus two optional foot contacts
};

struct ShadowUniforms {
    float4 centerNDC;
    float4 colorAlpha;
};

struct VSOut {
    float4 position [[position]];
    float2 uv;
    float2 rawUV;
};

struct ShadowVSOut {
    float4 position [[position]];
    float2 local;
};

constant uint kCols = 24;
constant uint kRows = 32;
constant float2 kQuad[6] = {
    float2(0.0, 0.0), float2(1.0, 0.0), float2(0.0, 1.0),
    float2(1.0, 0.0), float2(1.0, 1.0), float2(0.0, 1.0)
};

vertex ShadowVSOut petShadowVertex(uint vid [[vertex_id]],
                                   constant ShadowUniforms& u [[buffer(0)]]) {
    float2 q = kQuad[vid % 6] * 2.0 - 1.0;
    ShadowVSOut out;
    out.position = float4(u.centerNDC.x + q.x * u.centerNDC.z,
                          u.centerNDC.y + q.y * u.centerNDC.w, 0.0, 1.0);
    out.local = q;
    return out;
}

fragment float4 petShadowFragment(ShadowVSOut in [[stage_in]],
                                  constant ShadowUniforms& u [[buffer(0)]]) {
    float d2 = dot(in.local, in.local);
    if (d2 >= 1.0) return float4(0.0);
    float falloff = exp(-d2 * 3.1) * (1.0 - smoothstep(0.62, 1.0, d2));
    float a = clamp(u.colorAlpha.a * falloff, 0.0, 0.85);
    return float4(u.colorAlpha.rgb * a, a);
}

vertex VSOut petSoftBodyVertex(uint vid [[vertex_id]],
                               constant SpriteUniforms& u [[buffer(0)]],
                               constant SkeletonUniforms& skel [[buffer(1)]],
                               const device WalkVertex* walk [[buffer(3)]],
                               texture2d<float> texRigMask [[texture(0)]]) {
    constexpr sampler rigSamp(coord::normalized, address::clamp_to_edge, filter::linear);

    uint cell = vid / 6;
    uint corner = vid % 6;
    bool stepping = u.body.w > 0.0;
    uint cols = stepping ? \(PetWalkProfile.columns) : kCols;
    uint rows = stepping ? \(PetWalkProfile.rows) : kRows;
    float2 g = float2(float(cell % cols), float(cell / cols)) + kQuad[corner];
    float2 uv = g / float2(float(cols), float(rows));

    uint node = 0;
    if (stepping) {
        // Column-major order draws the whole back leg before the front leg.
        // Alternating by row would interleave shins when their heights differ.
        uint split = uint(walk[0].source.z);
        uint column = cell / rows;
        g = float2(float(column), float(cell % rows)) + kQuad[corner];
        node = uint(g.y) * (cols + 2) + uint(g.x) + uint(column >= split);
        uv = walk[node].source.xy;
    }
    float flipScale = u.atlasControl.y;
    bool flipX = (flipScale < 0.0);
    float flipWidth = max(0.18, abs(flipScale));
    bool isAtlas = (u.atlasControl.z > 0.5);
    bool hasRig = (!isAtlas && u.atlasControl.w > 0.5);
    float2 charUV = float2(flipX ? (1.0 - uv.x) : uv.x, uv.y);

    int mode = int(round(u.gazeTilt.w)); // 0=pup, 1=golden, 2=whale, 3=joi, 4=rocky, 5=tars
    bool isRigid = (mode == 4 || mode == 5);
    float w = 1.0 - smoothstep(0.20, 0.96, uv.y);
    float wTop = 1.0 - smoothstep(0.05, 0.56, uv.y);
    wTop *= wTop;

    float2 p = uv;
    float phase = u.softBody.x;
    float bAmp = u.softBody.y;
    float breath = sin(phase) + 0.20 * sin(phase * 2.0 - 0.55);

    // Motion Ownership Mutex: external community atlases (`isAtlas == true`) skip all character soft-body warps!
    if (!isAtlas && u.body.w < 1.0) {
        float4 rig = hasRig ? texRigMask.sample(rigSamp, charUV, level(0)) : float4(0.5, 0.0, 0.0, 0.0);
        // Universal foot/shoe grounding guard so non-hero outfits & working poses never lift off their shadow!
        float pinKeep = hasRig ? (1.0 - rig.a) : (1.0 - smoothstep(0.84, 0.96, charUV.y));
        float breathW = hasRig ? rig.b : (exp(-0.5 * (pow((charUV.y - 0.50) / 0.22, 2.0) + pow((charUV.x - 0.50) / 0.34, 2.0))) * pinKeep);

        if (mode == 0 || mode == 1) {
            // PUP (0) & GOLDEN (1): restrained silky Moonlab breathing + independent animated ears (hero rig + outfit fallback)
            p.x += (uv.x - 0.50) * bAmp * 0.018 * breathW * breath * pinKeep;
            p.y -= bAmp * 0.0065 * pinKeep * breath;
            float bendX = (u.softBody.z * 0.65 * pinKeep + u.softBody.w * 0.60 * wTop * pinKeep);
            p.x += bendX;
            p.y += 0.18 * bendX * bendX * pinKeep;
            float earMask = hasRig
                ? rig.g
                : ((1.0 - smoothstep(0.08, 0.36, charUV.y)) * smoothstep(0.14, 0.28, abs(charUV.x - 0.50)) * pinKeep * 0.52);
            if (earMask > 0.005) {
                float earSide = (charUV.x < 0.50) ? -1.0 : 1.0;
                float earWave = sin(phase * 1.32 + earSide * 0.58) * 0.012 * u.blinkAux.w;
                float earFlop = u.softBody.w * 0.62 + earWave + u.gazeTilt.x * 0.008 * earSide;
                float earPerk = (0.5 + 0.5 * sin(phase * 0.68 + earSide * 0.42)) * bAmp * 0.0085 + abs(u.softBody.w) * 0.22;
                p.x += (flipX ? -1.0 : 1.0) * earFlop * earMask;
                p.y -= (earPerk + (mode == 1 ? -0.004 * sin(phase * 1.10) * u.blinkAux.w : 0.0)) * earMask;
            }
        } else if (mode == 6) {
            // AI PERSONA ANIME BIPED (6): calm chest breath + rig.g hair sway, rock-solid rig.a foot pin, zero whale-tail hip warp.
            p.x += (uv.x - 0.50) * bAmp * 0.013 * breathW * breath * pinKeep;
            p.y -= bAmp * 0.0052 * pinKeep * breath;
            float bendX = u.softBody.z * 0.52 * pinKeep + u.softBody.w * 0.44 * wTop * pinKeep;
            p.x += bendX;
            if (hasRig && rig.g > 0.005) {
                float flow = sin(phase * 0.90 + charUV.y * 3.0) * 0.0075 * u.blinkAux.w;
                p.x += (u.softBody.w * 0.55 + flow) * rig.g;
            }
        } else if (mode == 2) {
            // WHALE (2): calm buoyant chest breath + ahoge/hair curtain on hero, plus fluid lower-right tail sway on working/outfits!
            p.x += (uv.x - 0.50) * bAmp * 0.014 * breathW * breath * pinKeep;
            p.y -= bAmp * 0.0055 * pinKeep * breath;
            float bendX = u.softBody.z * 0.58 * pinKeep + u.softBody.w * 0.50 * wTop * pinKeep;
            p.x += bendX;
            if (hasRig && rig.g > 0.005) {
                float isAhoge = 1.0 - smoothstep(0.08, 0.13, charUV.y);
                float flow = sin(phase * 0.92 + charUV.y * 3.2) * 0.0085 * u.blinkAux.w;
                float ahogeBounce = sin(phase * 1.95 - 0.6) * 0.009 * u.blinkAux.w;
                p.x += (u.softBody.w * mix(0.65, 1.25, isAhoge) + mix(flow, ahogeBounce, isAhoge)) * rig.g;
                p.y -= abs(u.softBody.w) * 0.20 * isAhoge * rig.g;
            } else if (!hasRig) {
                float tailMask = smoothstep(0.50, 0.66, charUV.x)
                               * smoothstep(0.42, 0.54, charUV.y)
                               * (1.0 - smoothstep(0.76, 0.88, charUV.y)) * pinKeep;
                if (tailMask > 0.005) {
                    float tailWave = sin(phase * 1.15 - charUV.x * 2.4) * 0.0095 * u.blinkAux.w;
                    p.x += (tailWave + u.softBody.w * 0.42) * tailMask;
                    p.y += cos(phase * 1.15 - charUV.x * 2.0) * 0.0045 * u.blinkAux.w * tailMask;
                }
                float ahogeMask = (1.0 - smoothstep(0.06, 0.18, charUV.y))
                                * (1.0 - smoothstep(0.14, 0.28, abs(charUV.x - 0.50))) * pinKeep * 0.60;
                if (ahogeMask > 0.005) {
                    p.x += sin(phase * 1.85 - 0.6) * 0.0075 * u.blinkAux.w * ahogeMask;
                }
            }
        } else if (mode == 3) {
            // JOI (3): whisper-soft cinema chest breath + face-protected hair-tip & coat/dress-hem breeze across ALL outfits!
            p.x += (uv.x - 0.50) * bAmp * 0.009 * breathW * breath * pinKeep;
            p.y -= bAmp * 0.0035 * pinKeep * breath;
            p.x += u.softBody.z * 0.38 * pinKeep;
            if (hasRig && rig.g > 0.005) {
                float breeze = sin(phase * 0.72 + charUV.y * 2.4) * 0.0055 * u.blinkAux.w + u.softBody.w * 0.34;
                p.x += breeze * rig.g;
            } else if (!hasRig) {
                float faceDist = length(float2((charUV.x - 0.50) / 0.14, (charUV.y - 0.095) / 0.095));
                float faceProtect = smoothstep(0.85, 1.35, faceDist);
                float hemZone = smoothstep(0.46, 0.56, charUV.y) * (1.0 - smoothstep(0.68, 0.80, charUV.y)) * pinKeep;
                float hairOuter = smoothstep(0.08, 0.16, abs(charUV.x - 0.50)) * (1.0 - smoothstep(0.15, 0.24, charUV.y));
                float joiFallback = clamp(hemZone * 0.72 + hairOuter * 0.52, 0.0, 0.75) * faceProtect;
                if (joiFallback > 0.005) {
                    float breeze = sin(phase * 0.72 + charUV.y * 2.4) * 0.0046 * u.blinkAux.w + u.softBody.w * 0.24;
                    p.x += breeze * joiFallback;
                }
            }
        } else if (mode == 4) {
            // ROCKY (4): zero rubber stretch + restrained rigid carapace poise + gentle waving front-right claw via rig.g
            float wShell = (1.0 - smoothstep(0.46, 0.62, charUV.y)) * pinKeep;
            float rockAng = sin(phase * 0.78) * 0.012 * bAmp + u.gazeTilt.x * 0.018;
            float2 cPiv = float2(0.498, 0.482);
            float2 cr = p - cPiv;
            float caR = cos(rockAng), saR = sin(rockAng);
            p = mix(p, cPiv + float2(cr.x * caR - cr.y * saR, cr.x * saR + cr.y * caR), wShell);
            if (hasRig && rig.g > 0.005) {
                float wave = sin(phase * 1.45) * 0.008 * u.blinkAux.w;
                p.y -= wave * rig.g;
                p.x += wave * 0.45 * rig.g;
            } else if (!hasRig) {
                float clawMask = smoothstep(0.68, 0.80, charUV.x)
                               * smoothstep(0.32, 0.42, charUV.y)
                               * (1.0 - smoothstep(0.56, 0.66, charUV.y)) * pinKeep * 0.65;
                if (clawMask > 0.005) {
                    float wave = sin(phase * 1.45) * 0.0065 * u.blinkAux.w;
                    p.y -= wave * clawMask;
                    p.x += wave * 0.40 * clawMask;
                }
            }
        } else if (mode == 5) {
            // TARS (5) fallback for non-front skins (front chassis uses 3D 4-slab pipeline in OasisDesktopPetMetalRig.swift)
            float hyd = sin(u.mechParams.x) * 0.004 * bAmp * pinKeep;
            p.y += hyd;
        }

        // The header omits both foot contacts once the last step has settled.
        if (skel.header.x > 0.5 && skel.header.y > 0.002) {
            float dragRelax = clamp(skel.header.z, 0.0, 1.0);
            float skelPin = mix(pinKeep, 1.0, dragRelax * 0.92);
            float2 q = charUV;
            float2 accum = float2(0.0);
            float wSum = 0.0;
            int nBones = min(10, int(round(skel.header.x)));
            for (int bi = 0; bi < nBones; bi++) {
                BoneTransformGPU b = skel.bones[bi];
                float strength = b.row0.w;
                if (strength <= 0.001) continue;
                float2 d = (q - b.capsule.xy) * b.capsule.zw;
                float r2 = dot(d, d);
                if (r2 >= 3.2) continue;
                float wi = exp(-1.65 * r2) * strength;
                float bonePin = mix(skelPin, 1.0, clamp(b.row1.w, 0.0, 1.0));
                wi *= bonePin;
                float2 bp = float2(b.row0.x * q.x + b.row0.y * q.y + b.row0.z,
                                   b.row1.x * q.x + b.row1.y * q.y + b.row1.z);
                accum += bp * wi;
                wSum += wi;
            }
            float baseW = max(0.14, 1.0 - wSum);
            float2 skinnedChar = (accum + q * baseW) / (wSum + baseW);
            float2 deltaChar = (skinnedChar - q) * clamp(skel.header.y, 0.0, 1.0);
            p += float2(flipX ? -deltaChar.x : deltaChar.x, deltaChar.y);
        }
    }

    if (stepping) {
        WalkVertex v = walk[node];
        float x = dot(v.feetX, u.feet) + dot(v.bodyX, u.body) + dot(v.detailX, u.detail);
        float y = dot(v.feetY, u.feet) + dot(v.bodyY, u.body) + dot(v.detailY, u.detail);
        p = mix(p, uv, u.body.w) + float2(x, y) / 640.0;
    }

    // Grounded pivot transform. Atlas turns preserve the authored width.
    float2 piv = u.scalePivot.zw;
    float2 effScale = isRigid ? float2(flipWidth, 1.0) : float2(u.scalePivot.x * flipWidth, u.scalePivot.y);
    float rigidTapDy = isRigid ? (1.0 - u.scalePivot.y) * 0.09 : 0.0;
    float2 rel = (p - piv) * effScale;
    float ang = u.rigidTransform.z + (isRigid ? u.softBody.z * 0.12 : 0.0);
    float ca = cos(ang), sa = sin(ang);
    rel = float2(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca) * u.rigidTransform.w;
    p = piv + rel + u.rigidTransform.xy + float2(0.0, rigidTapDy);

    // Subtle 2.5D cursor perspective tilt (attenuated for external atlases)
    float perspStrength = isAtlas ? (u.gazeTilt.z * 0.45) : (u.gazeTilt.z * 0.78);
    float zTilt = ((uv.x - 0.5) * u.gazeTilt.x - (0.55 - uv.y) * u.gazeTilt.y) * perspStrength * w;
    float persp = 1.0 / clamp(1.0 - zTilt, 0.93, 1.08);
    p = float2(0.5, 0.94) + (p - float2(0.5, 0.94)) * persp;

    VSOut out;
    out.position = float4(
        u.viewportRect.x + p.x * u.viewportRect.z,
        u.viewportRect.y + (1.0 - p.y) * u.viewportRect.w,
        0.0, 1.0
    );
    // Fragment shader now provides universal silhouette-safe 2.5D depth parallax across all non-atlas poses
    float parallaxMul = 0.0;
    float2 parallaxUV = uv - u.gazeTilt.xy * float2(0.009, 0.006) * wTop * parallaxMul;
    out.uv = float2(flipX ? (1.0 - parallaxUV.x) : parallaxUV.x, parallaxUV.y);
    out.rawUV = charUV;
    return out;
}

static inline float4 sampleAtlasCell(texture2d<float> tex, sampler s, float2 localUV, float4 rect) {
    if (localUV.x < 0.0 || localUV.x > 1.0 || localUV.y < 0.0 || localUV.y > 1.0) {
        return float4(0.0);
    }
    float2 dim = float2(max(1.0, float(tex.get_width())), max(1.0, float(tex.get_height())));
    float2 halfPx = 0.5 / dim;
    float2 cellMin = rect.xy + halfPx;
    float2 cellMax = max(cellMin, rect.xy + rect.zw - halfPx);
    float2 cUV = clamp(rect.xy + localUV * rect.zw, cellMin, cellMax);
    return tex.sample(s, cUV);
}

\(petSleeveShader)

fragment float4 petSoftBodyFragment(VSOut in [[stage_in]],
                                    constant Sleeve* sleeves [[buffer(1)]],
                                    constant uint& sleeveCount [[buffer(2)]],
                                    constant SpriteUniforms& u [[buffer(0)]],
                                    texture2d<float> texA [[texture(0)]],
                                    texture2d<float> texB [[texture(1)]],
                                    texture2d<float> texBlink [[texture(2)]],
                                    texture2d<float> texTalk [[texture(3)]],
                                    texture2d<float> texRigMask [[texture(4)]]) {
    constexpr sampler s(coord::normalized, address::clamp_to_zero,
                        filter::linear, mip_filter::linear, max_anisotropy(4));
    constexpr sampler atlasS(coord::normalized, address::clamp_to_zero,
                             filter::linear, mip_filter::none);
    constexpr sampler rigS(coord::normalized, address::clamp_to_edge, filter::linear);

    int mode = int(round(u.gazeTilt.w));
    bool isAtlas = (u.atlasControl.z > 0.5);
    bool hasRig = (!isAtlas && u.atlasControl.w > 0.5);
    float2 uv = in.uv;

    // P1: True per-pixel 2.5D Spatial Depth Parallax (smoothly crossfaded between hero rig.png & universal fallback!)
    if (!isAtlas) {
        float rigW = clamp(u.atlasControl.w, 0.0, 1.0);
        float groundPin = smoothstep(0.82, 0.95, in.rawUV.y);
        float headTorso = exp(-0.5 * (pow((in.rawUV.x - 0.50) / 0.26, 2.0) + pow((in.rawUV.y - 0.34) / 0.28, 2.0)));
        float depthScale = (mode == 4 || mode == 5) ? 0.34 : 0.76;
        float fallbackBias = (headTorso - 0.35) * (1.0 - groundPin) * depthScale;
        float2 fallbackOff = u.gazeTilt.xy * float2(0.010, 0.0062) * fallbackBias;
        float2 dOff = fallbackOff;
        if (rigW > 0.01) {
            float4 rigF = texRigMask.sample(rigS, in.rawUV);
            float rigBias = (rigF.r - 0.50) * (1.0 - rigF.a);
            float2 rigOff = u.gazeTilt.xy * float2(0.012, 0.0075) * rigBias;
            dOff = mix(fallbackOff, rigOff, rigW);
        }
        uv = clamp(uv - dOff, float2(0.001), float2(0.999));
    }

    float t = clamp(u.morphParams.x, 0.0, 1.0);
    float4 col;

    if (isAtlas) {
        float4 c0 = sampleAtlasCell(texA, atlasS, uv, u.atlasRect);
        float fb = clamp(u.atlasControl.x, 0.0, 1.0);
        if (fb > 0.004) {
            float4 c1 = sampleAtlasCell(texA, atlasS, uv, u.nextAtlasRect);
            col = mix(c0, c1, fb);
        } else {
            col = c0;
        }
    } else {
        // P2 Slot 1 + 2: Primary pose <-> Morph target crossfade
        float4 colA, colB;
        if (mode == 3 && t > 0.005 && t < 0.995) {
            float bell = sin(t * 3.14159265);
            float2 px = float2(1.2 / max(1.0, float(texA.get_width())),
                               1.2 / max(1.0, float(texA.get_height()))) * bell;
            colA = mix(texA.sample(s, uv),
                       0.5 * (texA.sample(s, uv + float2(px.x, 0.0)) + texA.sample(s, uv - float2(px.x, 0.0))),
                       0.20 * bell);
            colB = mix(texB.sample(s, uv),
                       0.5 * (texB.sample(s, uv + float2(0.0, px.y)) + texB.sample(s, uv - float2(0.0, px.y))),
                       0.20 * bell);
        } else {
            colA = texA.sample(s, uv);
            colB = texB.sample(s, uv);
        }
        col = mix(colA, colB, smoothstep(0.0, 1.0, t));
        if (mode == 3 && t > 0.005 && t < 0.995) {
            float bell = sin(t * 3.14159265);
            col.rgb = min(float3(col.a), col.rgb + float3(0.028 * bell * col.a));
        }

        // P2 Slot 4: Independent Lip-Sync (`texTalk`) — composes cleanly alongside morphs & blinks!
        // Masked above body/tail zone on Whale (mode 2) so 2-layer back tail never ghosts.
        float talk = clamp(u.morphParams.z, 0.0, 1.0);
        if (talk > 0.004) {
            float4 colTalk = texTalk.sample(s, uv);
            float mouthMask = (mode == 2)
                ? (1.0 - smoothstep(0.32, 0.39, in.rawUV.y))
                : 1.0;
            col = mix(col, colTalk, smoothstep(0.0, 1.0, talk) * mouthMask);
        }

        // P2 Slot 3: Natural Eye Blink & Head-Pet Warm Squint (`texBlink`) — masked above eyeSplitV so lip-sync & Whale tail stay untouched!
        // Crisp mid-band curve on Pup/Golden prevents brief dot+crescent overlap during eye swaps.
        float blink = clamp(u.blinkAux.x, 0.0, 1.0);
        if (blink > 0.004) {
            float4 colBlink = texBlink.sample(s, uv);
            float eyeMask = (talk > 0.01 || t > 0.01 || mode == 2)
                ? (1.0 - smoothstep(u.blinkAux.y - 0.025, u.blinkAux.y + 0.025, in.rawUV.y))
                : 1.0;
            float blinkCurve = (mode == 0 || mode == 1) ? smoothstep(0.18, 0.82, blink) : smoothstep(0.0, 1.0, blink);
            col = mix(col, colBlink, blinkCurve * eyeMask);
        }
    }

    if (sleeveCount > 0) {
        float2 pos = uv * 640.0;
        float lod = max(0.0, log2(max(1e-6, max(length(dfdx(pos)), length(dfdy(pos))))) - 0.17);
        for (uint i = 0; i < sleeveCount; i++) {
            col = composeSleeve(col, pos, sleeves[i], texA, lod);
        }
    }

    // 4-neighbor interior Ambient Rim Light (5-9%, premultiplied-safe)
    if (u.rimParams.a > 0.002 && col.a > 0.04) {
        float aL, aR, aU, aD;
        if (isAtlas) {
            float2 cellDim = float2(max(1.0, float(texA.get_width()) * u.atlasRect.z),
                                    max(1.0, float(texA.get_height()) * u.atlasRect.w));
            float2 px = 1.8 / cellDim;
            aL = sampleAtlasCell(texA, atlasS, uv + float2(-px.x, 0.0), u.atlasRect).a;
            aR = sampleAtlasCell(texA, atlasS, uv + float2( px.x, 0.0), u.atlasRect).a;
            aU = sampleAtlasCell(texA, atlasS, uv + float2(0.0, -px.y), u.atlasRect).a;
            aD = sampleAtlasCell(texA, atlasS, uv + float2(0.0,  px.y), u.atlasRect).a;
            float fbRim = clamp(u.atlasControl.x, 0.0, 1.0);
            if (fbRim > 0.004) {
                aL = mix(aL, sampleAtlasCell(texA, atlasS, uv + float2(-px.x, 0.0), u.nextAtlasRect).a, fbRim);
                aR = mix(aR, sampleAtlasCell(texA, atlasS, uv + float2( px.x, 0.0), u.nextAtlasRect).a, fbRim);
                aU = mix(aU, sampleAtlasCell(texA, atlasS, uv + float2(0.0, -px.y), u.nextAtlasRect).a, fbRim);
                aD = mix(aD, sampleAtlasCell(texA, atlasS, uv + float2(0.0,  px.y), u.nextAtlasRect).a, fbRim);
            }
        } else {
            float2 px = float2(1.0 / max(1.0, float(texA.get_width())),
                               1.0 / max(1.0, float(texA.get_height()))) * 2.2;
            float sm = smoothstep(0.0, 1.0, t);
            if (sm > 0.005 && sm < 0.995) {
                aL = mix(texA.sample(s, uv + float2(-px.x, 0.0)).a, texB.sample(s, uv + float2(-px.x, 0.0)).a, sm);
                aR = mix(texA.sample(s, uv + float2( px.x, 0.0)).a, texB.sample(s, uv + float2( px.x, 0.0)).a, sm);
                aU = mix(texA.sample(s, uv + float2(0.0, -px.y)).a, texB.sample(s, uv + float2(0.0, -px.y)).a, sm);
                aD = mix(texA.sample(s, uv + float2(0.0,  px.y)).a, texB.sample(s, uv + float2(0.0,  px.y)).a, sm);
            } else {
                aL = (sm < 0.5 ? texA : texB).sample(s, uv + float2(-px.x, 0.0)).a;
                aR = (sm < 0.5 ? texA : texB).sample(s, uv + float2( px.x, 0.0)).a;
                aU = (sm < 0.5 ? texA : texB).sample(s, uv + float2(0.0, -px.y)).a;
                aD = (sm < 0.5 ? texA : texB).sample(s, uv + float2(0.0,  px.y)).a;
            }
        }
        float minN = min(min(aL, aR), min(aU, aD));
        float avgN = 0.25 * (aL + aR + aU + aD);
        float edge = clamp((col.a - avgN) * 1.45 + (col.a - minN) * 0.45, 0.0, 1.0);
        float upEdge = clamp(col.a - aU, 0.0, 1.0) * 0.35;
        float topBias = mix(1.0, 0.28, smoothstep(0.55, 0.94, in.rawUV.y));
        float morphFade = isAtlas ? 1.0 : (1.0 - 0.5 * sin(t * 3.14159265));
        float rim = smoothstep(0.06, 0.72, edge + upEdge) * topBias * morphFade * col.a;
        col.rgb = min(float3(col.a), col.rgb + u.rimParams.rgb * (u.rimParams.a * rim));
    }

    // Rocky pore-aligned warm molten-gold acoustic shimmer along lower pentagonal carapace rim
    if (mode == 4 && !isAtlas && u.blinkAux.z > 0.001 && col.a > 0.15) {
        float poreBand = smoothstep(0.31, 0.36, in.rawUV.y) * (1.0 - smoothstep(0.41, 0.46, in.rawUV.y))
                       * smoothstep(0.24, 0.32, in.rawUV.x) * (1.0 - smoothstep(0.66, 0.74, in.rawUV.x));
        float lum = dot(col.rgb / max(0.05, col.a), float3(0.299, 0.587, 0.114));
        float darkCrevice = smoothstep(0.38, 0.10, lum);
        float glow = (0.04 + 0.34 * poreBand * darkCrevice) * u.blinkAux.z * col.a;
        col.rgb = min(float3(col.a), col.rgb + float3(1.0, 0.72, 0.22) * glow);
    }

    // Colour the existing silhouette only. Keep eyes, hands, and all
    // sampling coordinates intact, including when the walk sheet takes over.
    if (u.projection.w > 0.0) {
        float luminance = dot(col.rgb, float3(0.24, 0.65, 0.11));
        float v = smoothstep(0.05, 0.94, in.rawUV.y);
        float3 ink = mix(u.projection.rgb, float3(0.18, 0.22, 0.90), v);
        float3 light = ink * col.a * 0.32 + luminance * float3(1.20, 0.69, 1.10);
        col.rgb = min(float3(col.a), mix(col.rgb, light, u.projection.w));
        col *= 1.0 - 0.38 * smoothstep(0.58, 0.97, in.rawUV.y);
    }

    // Subtle night-lamp luminance dim for solid resting sleep (keeps alpha 100% opaque!)
    float dim = clamp(u.morphParams.y, 0.75, 1.0);
    col.rgb *= dim;
    return col * u.fxTint.a;
}
"""

final class PetMetalRenderer {
    private struct TexEntry {
        let texture: MTLTexture
        let imageId: ObjectIdentifier
        var lastUsed: CFAbsoluteTime
    }

    private let device: MTLDevice
    private let queue: MTLCommandQueue
    private let rigCache: PetRigTextureCache
    private let hologramPass: PetHologramMetalPass
    private var spritePipeline: MTLRenderPipelineState?
    private var shadowPipeline: MTLRenderPipelineState?
    private var tarsPipeline: MTLRenderPipelineState?
    private var tailPipeline: MTLRenderPipelineState?
    private var hologramPipeline: MTLRenderPipelineState?
    private var textures: [String: TexEntry] = [:]
    private var atlasTextures: [String: TexEntry] = [:]
    private var walkGrid: (profile: PetWalkProfile, buffer: MTLBuffer)?
    private let maxCachedTextures = 36
    private let maxCachedAtlases = 4

    let metalLayer: CAMetalLayer
    var isReady: Bool { spritePipeline != nil && shadowPipeline != nil }
    var isHologramReady: Bool { hologramPipeline != nil }

    init?(onReady: @escaping () -> Void = {}) {
        guard let dev = MTLCreateSystemDefaultDevice(),
              let q = dev.makeCommandQueue() else { return nil }
        device = dev
        queue = q
        rigCache = PetRigTextureCache(device: dev, queue: q)
        hologramPass = PetHologramMetalPass(device: dev)

        let layer = CAMetalLayer()
        layer.device = dev
        layer.pixelFormat = .bgra8Unorm
        layer.colorspace = CGColorSpace(name: CGColorSpace.sRGB)
        layer.isOpaque = false
        layer.backgroundColor = CGColor.clear
        layer.framebufferOnly = true
        layer.presentsWithTransaction = false
        layer.displaySyncEnabled = true
        layer.allowsNextDrawableTimeout = false
        layer.maximumDrawableCount = 3
        metalLayer = layer

        // Compile all 5 MSL 3.0 pipelines asynchronously off the main thread (0ms startup hitch)
        let opts = Self.makeCompileOptions()
        let fullSource = kPetMetalShaderSource + "\n" + kPetMetalRigExtraShaders + "\n" + kPetHologramShaderSource
        dev.makeLibrary(source: fullSource, options: opts) { [weak self] lib, _ in
            guard let self, let lib,
                  let vSprite = lib.makeFunction(name: "petSoftBodyVertex"),
                  let fSprite = lib.makeFunction(name: "petSoftBodyFragment"),
                  let vShadow = lib.makeFunction(name: "petShadowVertex"),
                  let fShadow = lib.makeFunction(name: "petShadowFragment"),
                  let vTars = lib.makeFunction(name: "petTarsSlabVertex"),
                  let fTars = lib.makeFunction(name: "petTarsSlabFragment"),
                  let vTail = lib.makeFunction(name: "petTailLayerVertex"),
                  let fTail = lib.makeFunction(name: "petTailLayerFragment"),
                  let vHolo = lib.makeFunction(name: "petHologramVertex"),
                  let fHolo = lib.makeFunction(name: "petHologramFragment") else { return }

            func makePipe(v: MTLFunction, f: MTLFunction) -> MTLRenderPipelineState? {
                let desc = MTLRenderPipelineDescriptor()
                desc.vertexFunction = v
                desc.fragmentFunction = f
                let ca = desc.colorAttachments[0]!
                ca.pixelFormat = .bgra8Unorm
                ca.isBlendingEnabled = true
                ca.sourceRGBBlendFactor = .one
                ca.destinationRGBBlendFactor = .oneMinusSourceAlpha
                ca.sourceAlphaBlendFactor = .one
                ca.destinationAlphaBlendFactor = .oneMinusSourceAlpha
                return try? dev.makeRenderPipelineState(descriptor: desc)
            }

            guard let sp = makePipe(v: vSprite, f: fSprite),
                  let sh = makePipe(v: vShadow, f: fShadow) else { return }
            let tp = makePipe(v: vTars, f: fTars)
            let tlp = makePipe(v: vTail, f: fTail)
            let hp = makePipe(v: vHolo, f: fHolo)
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.spritePipeline = sp
                self.shadowPipeline = sh
                self.tarsPipeline = tp
                self.tailPipeline = tlp
                self.hologramPipeline = hp
                onReady()
            }
        }
    }

    func updateGeometry(bounds: CGRect, scale: CGFloat) {
        let pxW = max(2, Int(ceil(bounds.width * scale)))
        let pxH = max(2, Int(ceil(bounds.height * scale)))
        let targetSize = CGSize(width: pxW, height: pxH)
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        if metalLayer.frame != bounds { metalLayer.frame = bounds }
        if abs(metalLayer.contentsScale - scale) > 0.01 { metalLayer.contentsScale = scale }
        if metalLayer.drawableSize != targetSize { metalLayer.drawableSize = targetSize }
        CATransaction.commit()
    }

    private static func makeCompileOptions() -> MTLCompileOptions {
        let opts = MTLCompileOptions()
        opts.languageVersion = .version3_0
        if #available(macOS 15.0, *) {
            opts.mathMode = .fast
            opts.mathFloatingPointFunctions = .fast
        } else {
            opts.fastMathEnabled = true
        }
        return opts
    }

    static func verifyShaderLibraryCompiles() -> Bool {
        guard let dev = MTLCreateSystemDefaultDevice() else { return true }
        let fullSource = kPetMetalShaderSource + "\n" + kPetMetalRigExtraShaders + "\n" + kPetHologramShaderSource
        guard let lib = try? dev.makeLibrary(source: fullSource, options: makeCompileOptions()) else { return false }
        let fns = [
            "petSoftBodyVertex", "petSoftBodyFragment", "petShadowVertex", "petShadowFragment",
            "petTarsSlabVertex", "petTarsSlabFragment", "petTailLayerVertex", "petTailLayerFragment",
            "petHologramVertex", "petHologramFragment",
        ]
        return fns.allSatisfy { lib.makeFunction(name: $0) != nil }
    }

    @discardableResult
    func renderHologram(frame: PetHologramFrame, viewBounds: CGRect, spriteRect: CGRect) -> Bool {
        guard let hologramPipeline else { return false }
        return hologramPass.render(
            frame: frame, pipeline: hologramPipeline, commandQueue: queue,
            metalLayer: metalLayer, viewBounds: viewBounds, spriteRect: spriteRect
        )
    }

    func releaseAll() {
        textures.removeAll(keepingCapacity: false)
        atlasTextures.removeAll(keepingCapacity: false)
        rigCache.releaseAll()
        hologramPass.flushCache()
        walkGrid = nil
    }

    private func textureFor(key: String, image: CGImage, isAtlas: Bool = false) -> MTLTexture? {
        let now = CFAbsoluteTimeGetCurrent()
        let imgId = ObjectIdentifier(image)
        if isAtlas {
            if var hit = atlasTextures[key], hit.imageId == imgId {
                hit.lastUsed = now
                atlasTextures[key] = hit
                return hit.texture
            }
        } else if var hit = textures[key], hit.imageId == imgId {
            hit.lastUsed = now
            textures[key] = hit
            return hit.texture
        }
        let w = image.width, h = image.height
        guard w > 0, h > 0 else { return nil }
        let bytesPerRow = w * 4
        let totalBytes = bytesPerRow * h
        guard let staging = device.makeBuffer(length: totalBytes, options: .storageModeShared) else { return nil }

        let bi = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
        guard let ctx = CGContext(
            data: staging.contents(), width: w, height: h, bitsPerComponent: 8,
            bytesPerRow: bytesPerRow, space: petRgbSpace, bitmapInfo: bi.rawValue
        ) else { return nil }
        ctx.clear(CGRect(x: 0, y: 0, width: w, height: h))
        ctx.interpolationQuality = .high
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))

        let mipCount = isAtlas ? 1 : max(1, Int(floor(log2(Double(max(w, h))))) + 1)
        let td = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: w, height: h, mipmapped: mipCount > 1)
        td.mipmapLevelCount = mipCount
        td.storageMode = .private
        td.usage = [.shaderRead]
        guard let tex = device.makeTexture(descriptor: td),
              let cmd = queue.makeCommandBuffer(),
              let blit = cmd.makeBlitCommandEncoder() else { return nil }
        blit.copy(
            from: staging, sourceOffset: 0, sourceBytesPerRow: bytesPerRow,
            sourceBytesPerImage: totalBytes, sourceSize: MTLSize(width: w, height: h, depth: 1),
            to: tex, destinationSlice: 0, destinationLevel: 0, destinationOrigin: MTLOrigin(x: 0, y: 0, z: 0)
        )
        if mipCount > 1 { blit.generateMipmaps(for: tex) }
        blit.endEncoding()
        cmd.commit()

        if isAtlas {
            if atlasTextures.count >= maxCachedAtlases,
               let victim = atlasTextures.min(by: { $0.value.lastUsed < $1.value.lastUsed })?.key {
                atlasTextures.removeValue(forKey: victim)
            }
            atlasTextures[key] = TexEntry(texture: tex, imageId: imgId, lastUsed: now)
        } else {
            if textures.count >= maxCachedTextures,
               let victim = textures.min(by: { $0.value.lastUsed < $1.value.lastUsed })?.key {
                textures.removeValue(forKey: victim)
            }
            textures[key] = TexEntry(texture: tex, imageId: imgId, lastUsed: now)
        }
        return tex
    }

    private func profile(for character: String) -> (mode: Float, breathAmp: Float, persp: Float, secondary: Float, splitV: Float) {
        switch character {
        case "golden": return (1.0, 0.85, 0.044, 0.85, 0.425)
        case "whale":  return (2.0, 0.80, 0.052, 0.88, 0.280)
        case "joi":    return (3.0, 0.52, 0.055, 0.72, 0.165)
        case "rocky":  return (4.0, 0.65, 0.036, 0.75, 0.500)
        case "tars":   return (5.0, 0.60, 0.042, 0.00, 0.500)
        case "claude", "gemini", "chatgpt", "grok":
            return (6.0, 0.78, 0.048, 0.82, 0.280)
        default:       return (0.0, 0.88, 0.046, 0.90, 0.405)
        }
    }

    @discardableResult
    func render(params: PetMetalDrawParams, viewBounds: CGRect, spriteRect: CGRect) -> Bool {
        guard let spritePipeline, let shadowPipeline,
              viewBounds.width >= 4, viewBounds.height >= 4,
              let texA = textureFor(key: params.primaryKey, image: params.primaryImage, isAtlas: params.isAtlas),
              let fallbackRig = rigCache.fallbackNeutral else { return false }

        let texB = (!params.isAtlas && params.secondaryImage != nil && params.secondaryKey != nil)
            ? (textureFor(key: params.secondaryKey!, image: params.secondaryImage!) ?? texA) : texA
        let texBlink = (!params.isAtlas && params.blinkImage != nil && params.blinkKey != nil)
            ? (textureFor(key: params.blinkKey!, image: params.blinkImage!) ?? texA) : texA
        let texTalk = (!params.isAtlas && params.talkImage != nil && params.talkKey != nil)
            ? (textureFor(key: params.talkKey!, image: params.talkImage!) ?? texA) : texA
        let loadedRig: MTLTexture? = (!params.isAtlas && params.rigImage != nil && params.rigKey != nil)
            ? rigCache.texture(for: params.rigKey!, image: params.rigImage!) : nil
        let texRig = loadedRig ?? fallbackRig
        let hasRig = (loadedRig != nil)

        guard let drawable = metalLayer.nextDrawable(),
              let cmd = queue.makeCommandBuffer() else { return false }

        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = drawable.texture
        pass.colorAttachments[0].loadAction = .clear
        pass.colorAttachments[0].storeAction = .store
        pass.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)

        guard let enc = cmd.makeRenderCommandEncoder(descriptor: pass) else { return false }
        let w = Float(viewBounds.width)
        let h = Float(viewBounds.height)

        // 1. Soft grounded contact shadow beneath ALL companions (including grounded photorealistic Joi!)
        if params.showShadow && params.shadowAlpha > 0.005 {
            let cx = Float(spriteRect.midX) / w * 2.0 - 1.0 + params.dxNorm * (Float(spriteRect.width) / w * 2.0)
            let cameraScale = params.isAtlas ? 1 : params.uniformScale
            let plane = (params.character == "joi" ? 0.042 : 0.055) - Double((cameraScale - 1) * PetGaitClock.planeDrop / PetGaitClock.scaleChange)
            let baseY = Float(spriteRect.minY + spriteRect.height * plane) / h * 2.0 - 1.0
            let rxFrac: Float = params.character == "joi" ? 0.21 : 0.34
            let ryFrac: Float = params.character == "joi" ? 0.032 : 0.045
            let rx = (Float(spriteRect.width) * rxFrac * params.shadowScale * cameraScale) / w * 2.0
            let ry = (Float(spriteRect.height) * ryFrac * params.shadowScale) / h * 2.0
            let shadowRGB = params.shadowRGB
            var su = PetMetalShadowUniforms(
                centerNDC: SIMD4<Float>(cx, baseY, rx, ry),
                colorAlpha: SIMD4<Float>(shadowRGB.x, shadowRGB.y, shadowRGB.z, params.shadowAlpha)
            )
            enc.setRenderPipelineState(shadowPipeline)
            enc.setVertexBytes(&su, length: MemoryLayout<PetMetalShadowUniforms>.stride, index: 0)
            enc.setFragmentBytes(&su, length: MemoryLayout<PetMetalShadowUniforms>.stride, index: 0)
            enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 6)
        }

        let minX = Float(spriteRect.minX) / w * 2.0 - 1.0
        let minY = Float(spriteRect.minY) / h * 2.0 - 1.0
        let rw = Float(spriteRect.width) / w * 2.0
        let rh = Float(spriteRect.height) / h * 2.0
        let vpRect = SIMD4<Float>(minX, minY, rw, rh)

        // 2A. P3 TARS 3D Articulated 4-Slab Thin-Box Pipeline (exact vertical seams + local-space live OLED!)
        if params.tarsArticulated && !params.isAtlas, let tarsPipeline {
            let slabs = PetTarsArticulator.buildSortedSlabs(
                params: params, viewportRect: vpRect,
                isWalking: params.isWalking, isHappyBurst: params.isHappyBurst, isWorking: params.isWorkingMood,
                springState: params.tarsSlabRig, dt: params.frameDt,
                flowEnergy: params.flowEnergy, flowBeatSign: params.flowBeatSign,
                saluteProgress: params.tarsSaluteProgress, windmillProgress: params.tarsWindmillProgress
            )
            enc.setRenderPipelineState(tarsPipeline)
            enc.setFragmentTexture(texA, index: 0)
            for var su in slabs {
                enc.setVertexBytes(&su, length: MemoryLayout<PetTarsSlabUniforms>.stride, index: 0)
                enc.setFragmentBytes(&su, length: MemoryLayout<PetTarsSlabUniforms>.stride, index: 0)
                enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 36)
            }
            enc.endEncoding()
            cmd.present(drawable)
            cmd.commit()
            return true
        }

        let prof = profile(for: params.character)
        let effMode: Float = params.physicsModeOverride.map { Float($0) } ?? prof.mode
        let effBreath = prof.breathAmp * params.breathEnv
        let effSecondary = prof.secondary * params.breathEnv

        let dynPivotV: Float = params.isAtlas ? 0.95 : max(0.24, min(0.95, params.skeleton.header.w.isFinite ? params.skeleton.header.w : 0.95))
        let walk = params.walk

        // 2B. P3 Whale 2-Layer Fluid Back-Tail Pass (renders behind body_main.webp with zero skirt tearing!)
        if !params.isAtlas, let tailImg = params.tailImage, let tailKey = params.tailKey,
           let tailPipeline, let texTail = textureFor(key: tailKey, image: tailImg) {
            let hipShift = walk.map { $0.profile.weights(at: SIMD2(0.428, 0.547), right: nil).offset($0.pose) } ?? .zero
            let tailDx = params.dxNorm + hipShift.x * (params.flipScale < 0 ? -1.0 : 1.0)
            let tailDy = params.dyNorm + hipShift.y
            var tu = PetTailLayerUniforms(
                viewportRect: vpRect,
                rigidTransform: SIMD4<Float>(tailDx, tailDy, params.angleRad, params.uniformScale),
                scalePivot: SIMD4<Float>(params.scaleX, params.scaleY, 0.50, dynPivotV),
                tailWave: SIMD4<Float>(0.515, 0.585, params.tailAngleRad, params.tailTipBend),
                gazeAndDim: SIMD4<Float>(params.gazeX, params.gazeY, prof.persp * 0.78, params.sleepDim),
                rimParams: SIMD4<Float>(params.rimRGB.x, params.rimRGB.y, params.rimRGB.z, params.rimIntensity),
                tintAlpha: SIMD4<Float>(params.flipScale < 0 ? 1.0 : 0.0, params.baseAlpha, effBreath * 0.004 * sin(params.breathPhase), params.tailHeaveY)
            )
            enc.setRenderPipelineState(tailPipeline)
            enc.setVertexBytes(&tu, length: MemoryLayout<PetTailLayerUniforms>.stride, index: 0)
            enc.setFragmentBytes(&tu, length: MemoryLayout<PetTailLayerUniforms>.stride, index: 0)
            enc.setFragmentTexture(texTail, index: 0)
            enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 8 * 8 * 6)
        }

        // Cache one immutable set of joint weights. Resting pets and community
        // sheets keep the small mesh and never allocate the denser grid.
        if let profile = walk?.profile, walkGrid?.profile != profile {
            walkGrid = profile.vertices().withUnsafeBytes { bytes in
                guard let ptr = bytes.baseAddress,
                      let buffer = device.makeBuffer(bytes: ptr, length: bytes.count, options: .storageModeShared) else { return nil }
                return (profile, buffer)
            }
        }
        let dense = walk != nil && walkGrid != nil
        let effRigWeight: Float = hasRig ? max(0.0, min(1.0, params.rigWeight.isFinite ? params.rigWeight : 1.0)) : 0.0
        var u = PetMetalSpriteUniforms(
            viewportRect: vpRect,
            rigidTransform: SIMD4<Float>(params.dxNorm, params.dyNorm, params.angleRad, params.uniformScale),
            scalePivot: SIMD4<Float>(params.scaleX, params.scaleY, 0.50, dynPivotV),
            softBody: SIMD4<Float>(params.breathPhase, effBreath, params.swayX, params.lagX),
            gazeTilt: SIMD4<Float>(params.gazeX, params.gazeY, prof.persp, effMode),
            morphParams: SIMD4<Float>(params.blendT, params.sleepDim, params.talkBlend, params.timeSec),
            fxTint: SIMD4<Float>(params.tintRGB.x, params.tintRGB.y, params.tintRGB.z, params.baseAlpha),
            blinkAux: SIMD4<Float>(params.blinkBlend, prof.splitV, params.ventPulse, effSecondary),
            rimParams: SIMD4<Float>(params.rimRGB.x, params.rimRGB.y, params.rimRGB.z, params.rimIntensity),
            mechParams: SIMD4<Float>(params.slabStepPhase, params.oledState, params.oledHumorNorm, params.oledCuePulse),
            atlasRect: params.atlasRect,
            nextAtlasRect: params.nextAtlasRect,
            walk: dense ? walk?.pose ?? PetWalkPose() : PetWalkPose(),
            projection: SIMD4<Float>(0.84, 0.12, 0.85, params.projectsLight ? 0.80 : 0),
            atlasControl: SIMD4<Float>(params.atlasFrameBlend, params.flipScale, params.isAtlas ? 1.0 : 0.0, effRigWeight)
        )
        var skelUniform = params.isAtlas ? PetSkeletonUniforms.neutral : params.skeleton

        enc.setRenderPipelineState(spritePipeline)
        enc.setVertexBytes(&u, length: MemoryLayout<PetMetalSpriteUniforms>.stride, index: 0)
        enc.setVertexBytes(&skelUniform, length: MemoryLayout<PetSkeletonUniforms>.stride, index: 1)
        if dense, let grid = walkGrid {
            enc.setVertexBuffer(grid.buffer, offset: 0, index: 3)
        } else {
            var empty = PetWalkVertex()
            enc.setVertexBytes(&empty, length: MemoryLayout<PetWalkVertex>.stride, index: 3)
        }
        enc.setVertexTexture(texRig, index: 0)
        enc.setFragmentBytes(&u, length: MemoryLayout<PetMetalSpriteUniforms>.stride, index: 0)
        let sleeves = params.sleeves
        var count = UInt32(sleeves.arms.count)
        enc.setFragmentBytes(&count, length: MemoryLayout<UInt32>.stride, index: 2)
        if count > 0 {
            var layers = [SIMD4<Float>]()
            layers.reserveCapacity(Int(count) * (PetSleeve.capacity + 4))
            for arm in sleeves.arms { arm.append(to: &layers) }
            layers.withUnsafeBytes { bytes in
                enc.setFragmentBytes(bytes.baseAddress!, length: bytes.count, index: 1)
            }
        } else {
            // No per-frame arrays or textures on idle frames.
            enc.setFragmentBytes(&skelUniform, length: MemoryLayout<PetSkeletonUniforms>.stride, index: 1)
        }
        enc.setFragmentTexture(texA, index: 0)
        enc.setFragmentTexture(texB, index: 1)
        enc.setFragmentTexture(texBlink, index: 2)
        enc.setFragmentTexture(texTalk, index: 3)
        enc.setFragmentTexture(texRig, index: 4)
        enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: dense ? PetWalkProfile.columns * PetWalkProfile.rows * 6 : 24 * 32 * 6)
        enc.endEncoding()

        cmd.present(drawable)
        cmd.commit()
        return true
    }
}
