import AppKit
import CoreGraphics
import Foundation
import Metal
import QuartzCore
import simd

// OasisDesktopPetMetal.swift
// Native macOS GPU 60-120fps Material-Honest 2.5D Soft-Body & Segmented Rigid Mesh Renderer (MSL 3.0, zero .metallib).
// - Procedural 16x24 triangle grid (768 tris, <0.09ms/frame) with per-character material physics:
//   * pup (0) & golden (1): bouncy organic squash/stretch (golden 25% calmer & deeper breath)
//   * whale (2): buoyant breath + independent tail-fin wave + top ahoge crown spring (Track 1 exact UVs)
//   * joi (3): realistic restrained chest breath + hair/hem breeze + cinematic soft-focus crossfade + grounded shadow (zero holo/scanlines)
//   * rocky (4): zero rubber stretch + rigid basalt carapace rock + 5-leg pressure micro-step + warm vent resonance
//   * tars (5): zero rubber stretch + 4-slab vertical hydraulic step + live chest OLED bars & amber Cue Light (Track 1 exact UVs)
// - 3-texture slot composition (`texA`, `texB` lip-sync/morph, `texBlink` natural blink & head-pet squint)
// - 4-neighbor interior Ambient Rim Light (5-9% warm/accent key, premultiplied-alpha safe, zero exterior halo).

struct PetMetalSpriteUniforms {
    var viewportRect: SIMD4<Float>     // (minX, minY, width, height) in NDC [-1, 1]
    var rigidTransform: SIMD4<Float>   // (dx, dy, angleRad, uniformScale) in sprite [0,1] space
    var scalePivot: SIMD4<Float>       // (scaleX, scaleY, pivotU, pivotV)
    var softBody: SIMD4<Float>         // (breathPhase, breathAmp, swayX, lagX)
    var gazeTilt: SIMD4<Float>         // (gazeX, gazeY, perspStrength, charMode: 0=pup..5=tars)
    var morphParams: SIMD4<Float>      // (blendT, sleepDim [0.92..1.0], unused, timeSec)
    var fxTint: SIMD4<Float>           // (tintR, tintG, tintB, baseAlpha)
    var blinkAux: SIMD4<Float>         // (blinkBlend, eyeMouthSplitV, ventPulse, secondaryAmp)
    var rimParams: SIMD4<Float>        // (rimR, rimG, rimB, rimIntensity [0.05..0.09])
    var mechParams: SIMD4<Float>       // (slabStepPhase, oledActive [0=off,1=live,2=err], oledHumorNorm, oledCuePulse)
    var atlasRect: SIMD4<Float>        // (u0, v0, uW, vH) in normalized atlas space (0,0,1,1 for single sprite)
    var nextAtlasRect: SIMD4<Float>    // next frame rect for smooth crossfade
    var atlasControl: SIMD4<Float>     // (frameBlend, flipX [0|1], isAtlas [0|1], 0)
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
    let blendT: Float
    let blinkBlend: Float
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
    let oledState: Float               // 0=off, 1=live, 2=error
    let oledHumorNorm: Float
    let oledCuePulse: Float
    let shadowScale: Float
    let shadowAlpha: Float
    let showShadow: Bool
    let isDark: Bool
    let atlasRect: SIMD4<Float>
    let nextAtlasRect: SIMD4<Float>
    let atlasFrameBlend: Float
    let flipX: Bool
    let isAtlas: Bool
    let physicsModeOverride: Int?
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
    float4 atlasControl;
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

constant uint kCols = 16;
constant uint kRows = 24;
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
                               constant SpriteUniforms& u [[buffer(0)]]) {
    uint cell = vid / 6;
    uint corner = vid % 6;
    float2 g = float2(float(cell % kCols), float(cell / kCols)) + kQuad[corner];
    float2 uv = g / float2(float(kCols), float(kRows));
    bool flipX = (u.atlasControl.y > 0.5);
    float2 charUV = float2(flipX ? (1.0 - uv.x) : uv.x, uv.y);

    int mode = int(round(u.gazeTilt.w)); // 0=pup, 1=golden, 2=whale, 3=joi, 4=rocky, 5=tars
    bool isRigid = (mode == 4 || mode == 5);
    float w = 1.0 - smoothstep(0.20, 0.96, uv.y);
    float wTop = 1.0 - smoothstep(0.05, 0.56, uv.y);
    wTop *= wTop;

    float2 p = uv;
    float phase = u.softBody.x;
    float bAmp = u.softBody.y;
    float breath = sin(phase) + 0.24 * sin(phase * 2.0 - 0.6);

    if (mode == 0 || mode == 1) {
        // PUP (0) & GOLDEN (1): expressive soft-body; golden is calmer & deeper
        float rx = (mode == 1) ? 0.38 : 0.34;
        float ry = (mode == 1) ? 0.21 : 0.19;
        float dv = (charUV.y - 0.55) / ry;
        float du = (charUV.x - 0.50) / rx;
        float chest = exp(-0.5 * (dv * dv + du * du));
        p.x += (uv.x - 0.50) * bAmp * 0.036 * chest * breath;
        p.y -= bAmp * 0.014 * w * breath;
        float bendX = u.softBody.z * w + u.softBody.w * wTop;
        p.x += bendX;
        p.y += 0.32 * bendX * bendX * w;
    } else if (mode == 2) {
        // WHALE (2): buoyant chest breath + Track 1 exact tail-fin wave & ahoge crown spring
        float dv = (charUV.y - 0.52) / 0.20;
        float du = (charUV.x - 0.50) / 0.34;
        float chest = exp(-0.5 * (dv * dv + du * du));
        p.x += (uv.x - 0.50) * bAmp * 0.028 * chest * breath;
        p.y -= bAmp * 0.011 * w * breath;
        float wave = sin(phase * 0.85 + charUV.y * 3.0) * u.blinkAux.w * w;
        float bendX = u.softBody.z * w + u.softBody.w * wTop * 0.82 + wave;
        p.x += bendX;
        p.y += 0.26 * bendX * bendX * w;
        // Tail fin (charUV u=0.48..0.77, v=0.45..0.64, anchored at skirt root u=0.50)
        float wTail = smoothstep(0.49, 0.72, charUV.x)
                    * smoothstep(0.42, 0.50, charUV.y)
                    * (1.0 - smoothstep(0.60, 0.68, charUV.y));
        float tailOsc = sin(phase * 1.45 + charUV.x * 5.0) * 0.020 * u.blinkAux.w;
        p.x += (flipX ? -1.0 : 1.0) * tailOsc * 0.45 * wTail;
        p.y += tailOsc * wTail;
        // Top ahoge crest (charUV u=0.39..0.46, v=0.02..0.08)
        float wAhoge = (1.0 - smoothstep(0.02, 0.11, charUV.y))
                     * exp(-pow((charUV.x - 0.425) / 0.065, 2.0));
        float ahogeOsc = sin(phase * 2.25 - 0.7) * 0.012 * u.blinkAux.w;
        p.x += (u.softBody.w * 1.55 + ahogeOsc) * wAhoge;
        p.y -= abs(u.softBody.w) * 0.28 * wAhoge;
    } else if (mode == 3) {
        // JOI (3): realistic human chest breath + whisper-soft hair/coat-hem breeze (ZERO rubber squash)
        float dv = (charUV.y - 0.36) / 0.13;
        float du = (charUV.x - 0.50) / 0.19;
        float chest = exp(-0.5 * (dv * dv + du * du));
        p.x += (uv.x - 0.50) * bAmp * 0.016 * chest * breath;
        p.y -= bAmp * 0.005 * w * breath;
        float wHair = (1.0 - smoothstep(0.06, 0.28, charUV.y)) * smoothstep(0.06, 0.20, abs(charUV.x - 0.50));
        float wHem  = smoothstep(0.56, 0.84, charUV.y) * (1.0 - smoothstep(0.86, 0.94, charUV.y));
        float hairBreeze = sin(phase * 0.75 + charUV.y * 2.8) * 0.007 * u.blinkAux.w + u.softBody.w * 0.55;
        float hemBreeze  = sin(phase * 0.68 - charUV.y * 2.2) * 0.008 * u.blinkAux.w + u.softBody.w * 0.35;
        p.x += u.softBody.z * 0.55 * w + hairBreeze * wHair + hemBreeze * wHem;
    } else if (mode == 4) {
        // ROCKY (4): zero rubber stretch + rigid carapace rock + 5-leg weight shift
        float wShell = 1.0 - smoothstep(0.46, 0.62, charUV.y);
        float rockAng = sin(phase * 0.85) * 0.022 * bAmp + u.gazeTilt.x * 0.030;
        float2 cPiv = float2(0.498, 0.408);
        float2 cr = p - cPiv;
        float caR = cos(rockAng), saR = sin(rockAng);
        float2 rotated = cPiv + float2(cr.x * caR - cr.y * saR, cr.x * saR + cr.y * caR);
        p = mix(p, rotated, wShell);
        p.x += sin(phase * 0.85) * 0.006 * bAmp * wShell;
        float wLegs = smoothstep(0.54, 0.72, charUV.y) * (1.0 - smoothstep(0.92, 0.99, charUV.y));
        float legT = clamp((charUV.x - 0.06) / 0.88, 0.0, 1.0);
        float legPhase = floor(legT * 5.0) * 1.256637;
        float legPress = sin(phase * 1.70 + legPhase) * 0.005 * bAmp;
        float tiltLoad = (uv.x - 0.50) * rockAng * 0.20;
        p.y += (legPress + tiltLoad) * wLegs;
    } else if (mode == 5) {
        // TARS (5): zero rubber stretch + 4-slab vertical hydraulic offsets
        float slabU = clamp((charUV.x - 0.233) / 0.533, 0.0, 0.999);
        float s0 = 1.0 - smoothstep(0.235, 0.265, slabU);
        float s1 = smoothstep(0.235, 0.265, slabU) * (1.0 - smoothstep(0.485, 0.515, slabU));
        float s2 = smoothstep(0.485, 0.515, slabU) * (1.0 - smoothstep(0.735, 0.765, slabU));
        float s3 = smoothstep(0.735, 0.765, slabU);
        float hydPhase = u.mechParams.x;
        float stepOuter = sin(hydPhase) * 0.0080 * bAmp;
        float stepInner = -sin(hydPhase) * 0.0055 * bAmp;
        float leanStep = u.gazeTilt.x * 0.0055;
        float slabDy = s0 * (stepOuter - leanStep)
                     + s1 * (stepInner - leanStep * 0.33)
                     + s2 * (stepInner + leanStep * 0.33)
                     + s3 * (stepOuter + leanStep);
        p.y += slabDy * (1.0 - smoothstep(0.95, 1.0, charUV.y) * 0.25);
    }

    // Grounded transform: rigid chars convert squash scaleY into mechanical vertical press (zero rubber!)
    float2 piv = u.scalePivot.zw;
    float2 effScale = isRigid ? float2(1.0, 1.0) : u.scalePivot.xy;
    float rigidTapDy = isRigid ? (1.0 - u.scalePivot.y) * 0.13 : 0.0;
    float2 rel = (p - piv) * effScale;
    float ang = u.rigidTransform.z + (isRigid ? u.softBody.z * 0.18 : 0.0);
    float ca = cos(ang), sa = sin(ang);
    rel = float2(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca) * u.rigidTransform.w;
    p = piv + rel + u.rigidTransform.xy + float2(0.0, rigidTapDy);

    // 2.5D cursor perspective tilt (top leans toward cursor when gazeY < 0)
    float zTilt = ((uv.x - 0.5) * u.gazeTilt.x - (0.55 - uv.y) * u.gazeTilt.y) * u.gazeTilt.z * w;
    float persp = 1.0 / clamp(1.0 - zTilt, 0.91, 1.11);
    p = float2(0.5, 0.94) + (p - float2(0.5, 0.94)) * persp;

    VSOut out;
    out.position = float4(
        u.viewportRect.x + p.x * u.viewportRect.z,
        u.viewportRect.y + (1.0 - p.y) * u.viewportRect.w,
        0.0, 1.0
    );
    float parallaxMul = isRigid ? 0.25 : 1.0;
    float2 parallaxUV = uv - u.gazeTilt.xy * float2(0.011, 0.007) * wTop * parallaxMul;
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

fragment float4 petSoftBodyFragment(VSOut in [[stage_in]],
                                    constant SpriteUniforms& u [[buffer(0)]],
                                    texture2d<float> texA [[texture(0)]],
                                    texture2d<float> texB [[texture(1)]],
                                    texture2d<float> texBlink [[texture(2)]]) {
    constexpr sampler s(coord::normalized, address::clamp_to_zero,
                        filter::linear, mip_filter::linear, max_anisotropy(4));

    int mode = int(round(u.gazeTilt.w));
    bool isAtlas = (u.atlasControl.z > 0.5);
    float2 uv = in.uv;
    float t = clamp(u.morphParams.x, 0.0, 1.0);
    float4 col;

    if (isAtlas) {
        float4 c0 = sampleAtlasCell(texA, s, uv, u.atlasRect);
        float fb = clamp(u.atlasControl.x, 0.0, 1.0);
        if (fb > 0.004) {
            float4 c1 = sampleAtlasCell(texA, s, uv, u.nextAtlasRect);
            col = mix(c0, c1, fb);
        } else {
            col = c0;
        }
    } else {
        float4 colA, colB;
        if (mode == 3 && t > 0.005 && t < 0.995) {
            // Joi cinematic soft-focus optical dissolve (ZERO laser bar / ZERO scanlines!)
            float bell = sin(t * 3.14159265);
            float2 px = float2(1.4 / max(1.0, float(texA.get_width())),
                               1.4 / max(1.0, float(texA.get_height()))) * bell;
            colA = mix(texA.sample(s, uv),
                       0.5 * (texA.sample(s, uv + float2(px.x, 0.0)) + texA.sample(s, uv - float2(px.x, 0.0))),
                       0.24 * bell);
            colB = mix(texB.sample(s, uv),
                       0.5 * (texB.sample(s, uv + float2(0.0, px.y)) + texB.sample(s, uv - float2(0.0, px.y))),
                       0.24 * bell);
        } else {
            colA = texA.sample(s, uv);
            colB = texB.sample(s, uv);
        }
        col = mix(colA, colB, smoothstep(0.0, 1.0, t));
        if (mode == 3 && t > 0.005 && t < 0.995) {
            float bell = sin(t * 3.14159265);
            col.rgb = min(float3(col.a), col.rgb + float3(0.035 * bell * col.a));
        }

        // 3rd texture slot: natural eye blink & head-pet warm squint (composes independently above lip-sync texB)
        float blink = clamp(u.blinkAux.x, 0.0, 1.0);
        if (blink > 0.004) {
            float4 colBlink = texBlink.sample(s, uv);
            float eyeMask = (t > 0.01)
                ? (1.0 - smoothstep(u.blinkAux.y - 0.03, u.blinkAux.y + 0.03, in.rawUV.y))
                : 1.0;
            col = mix(col, colBlink, smoothstep(0.0, 1.0, blink) * eyeMask);
        }
    }

    // 4-neighbor alpha interior Ambient Rim Light (5-9%, premultiplied-safe, cell-clamped in atlas mode)
    if (u.rimParams.a > 0.002 && col.a > 0.04) {
        float aL, aR, aU, aD;
        if (isAtlas) {
            float2 cellDim = float2(max(1.0, float(texA.get_width()) * u.atlasRect.z),
                                    max(1.0, float(texA.get_height()) * u.atlasRect.w));
            float2 px = 2.0 / cellDim;
            aL = sampleAtlasCell(texA, s, uv + float2(-px.x, 0.0), u.atlasRect).a;
            aR = sampleAtlasCell(texA, s, uv + float2( px.x, 0.0), u.atlasRect).a;
            aU = sampleAtlasCell(texA, s, uv + float2(0.0, -px.y), u.atlasRect).a;
            aD = sampleAtlasCell(texA, s, uv + float2(0.0,  px.y), u.atlasRect).a;
            float fbRim = clamp(u.atlasControl.x, 0.0, 1.0);
            if (fbRim > 0.004) {
                aL = mix(aL, sampleAtlasCell(texA, s, uv + float2(-px.x, 0.0), u.nextAtlasRect).a, fbRim);
                aR = mix(aR, sampleAtlasCell(texA, s, uv + float2( px.x, 0.0), u.nextAtlasRect).a, fbRim);
                aU = mix(aU, sampleAtlasCell(texA, s, uv + float2(0.0, -px.y), u.nextAtlasRect).a, fbRim);
                aD = mix(aD, sampleAtlasCell(texA, s, uv + float2(0.0,  px.y), u.nextAtlasRect).a, fbRim);
            }
        } else {
            float2 px = float2(1.0 / max(1.0, float(texA.get_width())),
                               1.0 / max(1.0, float(texA.get_height()))) * 2.4;
            aL = (t < 0.5 ? texA : texB).sample(s, uv + float2(-px.x, 0.0)).a;
            aR = (t < 0.5 ? texA : texB).sample(s, uv + float2( px.x, 0.0)).a;
            aU = (t < 0.5 ? texA : texB).sample(s, uv + float2(0.0, -px.y)).a;
            aD = (t < 0.5 ? texA : texB).sample(s, uv + float2(0.0,  px.y)).a;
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

    // Rocky carapace warm internal acoustic glow (zero rubber stretch)
    if (mode == 4 && u.blinkAux.z > 0.001 && col.a > 0.01) {
        col.rgb = min(float3(col.a), col.rgb + u.fxTint.rgb * (u.blinkAux.z * 0.08 * col.a));
    }

    // TARS live chest OLED 5-bar humor/telemetry gauge & amber Cue Light at Track 1 exact UVs
    // OLED active: u=[0.394..0.555], v=[0.181..0.242]; Cue LED center: (0.5914, 0.2133)
    if (mode == 5 && u.mechParams.y > 0.5 && col.a > 0.5) {
        float2 oUV = (in.rawUV - float2(0.394, 0.181)) / float2(0.161, 0.061);
        if (oUV.x >= 0.0 && oUV.x <= 1.0 && oUV.y >= 0.0 && oUV.y <= 1.0) {
            float segF = oUV.x * 5.0;
            float segIdx = floor(segF);
            float segLocal = fract(segF);
            float inBar = step(0.16, segLocal) * step(segLocal, 0.84)
                        * step(0.20, oUV.y) * step(oUV.y, 0.80);
            bool isErr = u.mechParams.y > 1.5;
            float lit = isErr ? 1.0 : step(segIdx + 0.5, u.mechParams.z * 5.0 + 0.01);
            float scan = isErr
                ? (0.55 + 0.45 * sin(u.morphParams.w * 9.0))
                : (0.76 + 0.24 * sin(u.morphParams.w * 4.2 - segIdx * 0.9));
            float3 activeCol = isErr ? float3(0.97, 0.34, 0.34) : float3(0.36, 0.85, 1.00);
            float3 oledCol = mix(float3(0.06, 0.13, 0.19), activeCol * scan, lit);
            col.rgb = mix(col.rgb, min(float3(col.a), oledCol * col.a), inBar * 0.88);
        }
        float cueD = length((in.rawUV - float2(0.5914, 0.2133)) / float2(0.020, 0.020));
        if (cueD < 1.8 && u.mechParams.w > 0.01) {
            float core = exp(-cueD * cueD * 3.8) * u.mechParams.w;
            float halo = exp(-cueD * cueD * 1.1) * 0.35 * u.mechParams.w;
            float3 cueCol = (u.mechParams.y > 1.5) ? float3(0.98, 0.36, 0.32) : float3(1.00, 0.74, 0.20);
            col.rgb = min(float3(col.a), col.rgb + cueCol * (core + halo) * col.a);
        }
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
    private var spritePipeline: MTLRenderPipelineState?
    private var shadowPipeline: MTLRenderPipelineState?
    private var textures: [String: TexEntry] = [:]
    private var atlasTextures: [String: TexEntry] = [:]
    private let maxCachedTextures = 24
    private let maxCachedAtlases = 4

    let metalLayer: CAMetalLayer
    var isReady: Bool { spritePipeline != nil && shadowPipeline != nil }

    init?(onReady: @escaping () -> Void = {}) {
        guard let dev = MTLCreateSystemDefaultDevice(),
              let q = dev.makeCommandQueue() else { return nil }
        device = dev
        queue = q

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

        // Compile MSL 3.0 shaders asynchronously off the main thread (0ms first-frame hitch)
        let opts = MTLCompileOptions()
        opts.languageVersion = .version3_0
        if #available(macOS 15.0, *) {
            opts.mathMode = .fast
            opts.mathFloatingPointFunctions = .fast
        } else {
            opts.fastMathEnabled = true
        }
        dev.makeLibrary(source: kPetMetalShaderSource, options: opts) { [weak self] lib, _ in
            guard let self, let lib,
                  let vSprite = lib.makeFunction(name: "petSoftBodyVertex"),
                  let fSprite = lib.makeFunction(name: "petSoftBodyFragment"),
                  let vShadow = lib.makeFunction(name: "petShadowVertex"),
                  let fShadow = lib.makeFunction(name: "petShadowFragment") else { return }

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
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.spritePipeline = sp
                self.shadowPipeline = sh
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

    func releaseAll() {
        textures.removeAll(keepingCapacity: false)
        atlasTextures.removeAll(keepingCapacity: false)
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

        // Atlas sheets disable cross-cell mipmaps to prevent neighbor-cell bleeding; half-texel inset in MSL keeps edges razor clean.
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
        case "golden": return (1.0, 1.18, 0.058, 0.000, 0.430)
        case "whale":  return (2.0, 1.05, 0.068, 0.014, 0.210)
        case "joi":    return (3.0, 0.55, 0.072, 0.009, 0.145)
        case "rocky":  return (4.0, 0.85, 0.048, 0.000, 0.500)
        case "tars":   return (5.0, 0.80, 0.054, 0.000, 0.500)
        default:       return (0.0, 1.00, 0.060, 0.000, 0.405)
        }
    }

    @discardableResult
    func render(params: PetMetalDrawParams, viewBounds: CGRect, spriteRect: CGRect) -> Bool {
        guard let spritePipeline, let shadowPipeline,
              viewBounds.width >= 4, viewBounds.height >= 4,
              let texA = textureFor(key: params.primaryKey, image: params.primaryImage, isAtlas: params.isAtlas) else { return false }
        let texB: MTLTexture
        if !params.isAtlas, let secImg = params.secondaryImage, let secKey = params.secondaryKey,
           let loaded = textureFor(key: secKey, image: secImg) {
            texB = loaded
        } else {
            texB = texA
        }
        let texBlink: MTLTexture
        if !params.isAtlas, let bImg = params.blinkImage, let bKey = params.blinkKey,
           let loaded = textureFor(key: bKey, image: bImg) {
            texBlink = loaded
        } else {
            texBlink = texA
        }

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
            let baseY = Float(spriteRect.minY + spriteRect.height * (params.character == "joi" ? 0.042 : 0.055)) / h * 2.0 - 1.0
            let rxFrac: Float = params.character == "joi" ? 0.21 : 0.34
            let ryFrac: Float = params.character == "joi" ? 0.032 : 0.045
            let rx = (Float(spriteRect.width) * rxFrac * params.shadowScale) / w * 2.0
            let ry = (Float(spriteRect.height) * ryFrac * params.shadowScale) / h * 2.0
            let shadowRGB: SIMD3<Float> = params.isDark ? SIMD3<Float>(0.02, 0.03, 0.06) : SIMD3<Float>(0.08, 0.10, 0.16)
            var su = PetMetalShadowUniforms(
                centerNDC: SIMD4<Float>(cx, baseY, rx, ry),
                colorAlpha: SIMD4<Float>(shadowRGB.x, shadowRGB.y, shadowRGB.z, params.shadowAlpha)
            )
            enc.setRenderPipelineState(shadowPipeline)
            enc.setVertexBytes(&su, length: MemoryLayout<PetMetalShadowUniforms>.stride, index: 0)
            enc.setFragmentBytes(&su, length: MemoryLayout<PetMetalShadowUniforms>.stride, index: 0)
            enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 6)
        }

        // 2. 16x24 Material-Honest character mesh
        let prof = profile(for: params.character)
        let effMode: Float = params.physicsModeOverride.map { Float($0) } ?? prof.mode
        let minX = Float(spriteRect.minX) / w * 2.0 - 1.0
        let minY = Float(spriteRect.minY) / h * 2.0 - 1.0
        let rw = Float(spriteRect.width) / w * 2.0
        let rh = Float(spriteRect.height) / h * 2.0
        let effBreath = prof.breathAmp * params.breathEnv
        let effSecondary = prof.secondary * params.breathEnv

        var u = PetMetalSpriteUniforms(
            viewportRect: SIMD4<Float>(minX, minY, rw, rh),
            rigidTransform: SIMD4<Float>(params.dxNorm, params.dyNorm, params.angleRad, params.uniformScale),
            scalePivot: SIMD4<Float>(params.scaleX, params.scaleY, 0.50, 0.95),
            softBody: SIMD4<Float>(params.breathPhase, effBreath, params.swayX, params.lagX),
            gazeTilt: SIMD4<Float>(params.gazeX, params.gazeY, prof.persp, effMode),
            morphParams: SIMD4<Float>(params.blendT, params.sleepDim, 0.0, params.timeSec),
            fxTint: SIMD4<Float>(params.tintRGB.x, params.tintRGB.y, params.tintRGB.z, params.baseAlpha),
            blinkAux: SIMD4<Float>(params.blinkBlend, prof.splitV, params.ventPulse, effSecondary),
            rimParams: SIMD4<Float>(params.rimRGB.x, params.rimRGB.y, params.rimRGB.z, params.rimIntensity),
            mechParams: SIMD4<Float>(params.slabStepPhase, params.oledState, params.oledHumorNorm, params.oledCuePulse),
            atlasRect: params.atlasRect,
            nextAtlasRect: params.nextAtlasRect,
            atlasControl: SIMD4<Float>(params.atlasFrameBlend, params.flipX ? 1.0 : 0.0, params.isAtlas ? 1.0 : 0.0, 0.0)
        )

        enc.setRenderPipelineState(spritePipeline)
        enc.setVertexBytes(&u, length: MemoryLayout<PetMetalSpriteUniforms>.stride, index: 0)
        enc.setFragmentBytes(&u, length: MemoryLayout<PetMetalSpriteUniforms>.stride, index: 0)
        enc.setFragmentTexture(texA, index: 0)
        enc.setFragmentTexture(texB, index: 1)
        enc.setFragmentTexture(texBlink, index: 2)
        enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 16 * 24 * 6)
        enc.endEncoding()

        cmd.present(drawable)
        cmd.commit()
        return true
    }
}
