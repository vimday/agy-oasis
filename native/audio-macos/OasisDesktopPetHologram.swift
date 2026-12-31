import CoreGraphics
import CoreVideo
import Foundation
import Metal
import QuartzCore
import simd

// OasisDesktopPetHologram.swift
// Zero-copy Metal 3.0 Volumetric Hologram Engine for Blade Runner 2049 Joi.
// Renders HEVC-with-alpha CVPixelBuffers directly on `metalLayer` (zPosition = 1) with:
//   * +14% padded quad so 2.5D perspective tilt, RGB slice glitch & neon bloom never clip
//   * Auto-detected straight vs premultiplied alpha (zero edge fringe)
//   * Premultiplied zero-flash GPU idle <-> talk crossfade + optical refocus sweep
//   * Authentic dual-tone BR2049 magenta (#F44BB8) + cyan (#4FC3FF) volumetric airglow
//   * Organic rising vapor dissipation along left/bottom crop borders
//   * Localized fingertip/hair contact light-field ripple & Emanator RGB phase glitch

struct PetHologramUniforms {
    var viewportRect: SIMD4<Float>     // (minX, minY, width, height) in NDC [-1, 1]
    var transformA: SIMD4<Float>       // (dxNorm, dyNorm, scale, yawRad)
    var transformB: SIMD4<Float>       // (pitchRad, pressDip, timeSec, crossfadeT)
    var fxParams: SIMD4<Float>         // (glitchStrength, glitchDir, revealAlpha, sleepDim)
    var tapRipple: SIMD4<Float>        // (tapU, tapV, tapProgress, tapStrength)
    var optics: SIMD4<Float>           // (isDark, isPremulIdle, isPremulTalk, moodCode)
    var hoverAux: SIMD4<Float>         // (cuddleWarmth, hoverWeight, focusSweep, speechAmp)
}

struct PetHologramFrame {
    let idleBuffer: CVPixelBuffer
    let talkBuffer: CVPixelBuffer?
    let isPremulIdle: Bool
    let isPremulTalk: Bool
    let crossfadeT: Float
    let focusSweep: Float
    let revealAlpha: Float
    let sleepDim: Float
    let yawRad: Float
    let pitchRad: Float
    let dxNorm: Float
    let dyNorm: Float
    let scale: Float
    let pressDip: Float
    let glitchStrength: Float
    let glitchDir: Float
    let tapU: Float
    let tapV: Float
    let tapProgress: Float
    let tapStrength: Float
    let cuddleWarmth: Float
    let hoverWeight: Float
    let speechAmp: Float
    let timeSec: Float
    let moodCode: Float // 0=normal, 1=working/reading, 2=waiting, 3=error, 4=happy
    let isDark: Bool
    let onTalkFrameRendered: (() -> Void)?
}

let kPetHologramShaderSource = """
struct HologramUniforms {
    float4 viewportRect;
    float4 transformA;
    float4 transformB;
    float4 fxParams;
    float4 tapRipple;
    float4 optics;
    float4 hoverAux;
};

struct HoloVSOut {
    float4 position [[position]];
    float2 uv;
};

constant float kHoloPad = 0.14;
constant float2 kHoloQuad[6] = {
    float2(0.0, 0.0), float2(1.0, 0.0), float2(0.0, 1.0),
    float2(1.0, 0.0), float2(1.0, 1.0), float2(0.0, 1.0)
};

vertex HoloVSOut petHologramVertex(uint vid [[vertex_id]],
                                   constant HologramUniforms& u [[buffer(0)]]) {
    float2 q = mix(float2(-kHoloPad), float2(1.0 + kHoloPad), kHoloQuad[vid % 6]);
    float2 c = q - 0.5;
    float sc = max(0.5, u.transformA.z);
    c *= sc;

    // 2.5D cursor perspective foreshortening inside metalLayer (zero Z-fighting or layer clipping)
    float yaw = u.transformA.w;
    float pitch = u.transformB.x;
    float cy = cos(yaw), sy = sin(yaw);
    float cp = cos(pitch), sp = sin(pitch);
    float x1 = c.x * cy;
    float z1 = -c.x * sy;
    float y2 = c.y * cp - z1 * sp;
    float z2 = c.y * sp + z1 * cp;
    float persp = 1.0 / max(0.55, 1.0 - z2 * 0.48);

    float2 p = float2(x1 * persp, y2 * persp) + 0.5;
    p.x += u.transformA.x;
    p.y += u.transformA.y + u.transformB.y;

    float ndcX = u.viewportRect.x + p.x * u.viewportRect.z;
    float ndcY = u.viewportRect.y + (1.0 - p.y) * u.viewportRect.w;
    HoloVSOut out;
    out.position = float4(ndcX, ndcY, 0.0, 1.0);
    out.uv = q;
    return out;
}

static inline float4 sampleHoloTex(texture2d<float> tex, sampler s, float2 uv, float isPremul) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return float4(0.0);
    float2 cl = clamp(uv, float2(0.002), float2(0.998));
    float4 c = tex.sample(s, cl);
    float a = clamp(c.a, 0.0, 1.0);
    if (a < 0.004) return float4(0.0);
    float3 rgb = (isPremul > 0.5) ? min(c.rgb, float3(a)) : (c.rgb * a);
    return float4(rgb, a);
}

static inline float4 sampleHoloBlended(texture2d<float> texIdle,
                                       texture2d<float> texTalk,
                                       sampler s,
                                       float2 uv,
                                       float crossT,
                                       float premulIdle,
                                       float premulTalk) {
    float4 a = sampleHoloTex(texIdle, s, uv, premulIdle);
    if (crossT <= 0.001) return a;
    float4 b = sampleHoloTex(texTalk, s, uv, premulTalk);
    if (crossT >= 0.999) return b;
    float t = smoothstep(0.0, 1.0, crossT);
    return mix(a, b, t);
}

fragment float4 petHologramFragment(HoloVSOut in [[stage_in]],
                                    constant HologramUniforms& u [[buffer(0)]],
                                    texture2d<float> texIdle [[texture(0)]],
                                    texture2d<float> texTalk [[texture(1)]]) {
    constexpr sampler s(coord::normalized, address::clamp_to_edge, filter::linear);

    float2 uv = in.uv;
    float t = u.transformB.z;
    float crossT = clamp(u.transformB.w, 0.0, 1.0);
    float isDark = u.optics.x;
    float pIdle = u.optics.y;
    float pTalk = u.optics.z;
    int mood = int(round(u.optics.w));
    float glitch = clamp(u.fxParams.x, 0.0, 1.5);
    float glitchDir = u.fxParams.y;
    float reveal = clamp(u.fxParams.z, 0.0, 1.0);
    float sleepDim = clamp(u.fxParams.w, 0.60, 1.0);
    float cuddle = clamp(u.hoverAux.x, 0.0, 1.0);
    float hoverW = clamp(u.hoverAux.y, 0.0, 1.0);
    float focusSweep = clamp(u.hoverAux.z, 0.0, 1.0);
    float speechAmp = clamp(u.hoverAux.w, 0.0, 1.0);

    // Subtle intermittent Emanator micro-glitch during error mood (stays in Hologram instead of jarring eviction!)
    float errPulse = (mood == 3) ? (0.36 * pow(max(0.0, sin(t * 7.4) * sin(t * 17.3)), 2.0)) : 0.0;
    float effGlitch = min(1.5, glitch + errPulse);

    // Localized fingertip/hair contact light-field ripple refraction
    float tapP = clamp(u.tapRipple.z, 0.0, 1.0);
    float tapS = clamp(u.tapRipple.w, 0.0, 1.4);
    float ringEnergy = 0.0;
    float2 sampleUV = uv;
    if (tapS > 0.005 && tapP > 0.001 && tapP < 0.999) {
        float2 dTap = uv - u.tapRipple.xy;
        float dist = length(dTap);
        float radius = tapP * 0.44;
        float band = exp(-pow((dist - radius) / 0.055, 2.0)) * (1.0 - tapP);
        ringEnergy = band * tapS;
        float2 dir = dist > 0.001 ? (dTap / dist) : float2(0.0);
        sampleUV -= dir * (band * 0.0085 * tapS);
    }

    // Authentic Blade Runner 2049 horizontal slice-shear + chromatic RGB split during phase glitch
    float sliceShift = 0.0;
    float chromaSplit = (0.0016 + 0.0012 * hoverW + 0.0024 * focusSweep) + ringEnergy * 0.0055;
    if (effGlitch > 0.005) {
        float bandId = floor(uv.y * 26.0 + floor(t * 24.0) * 0.37);
        float h = fract(sin(bandId * 91.7 + floor(t * 19.0) * 17.3) * 43758.5453);
        float activeBand = step(0.54, h);
        sliceShift = activeBand * (h - 0.72) * 0.055 * effGlitch * glitchDir;
        chromaSplit += effGlitch * (0.0055 + activeBand * 0.0075);
    }
    sampleUV.x += sliceShift;

    // Sample core hologram + delicate chromatic prism edge dispersion
    float4 baseCol = sampleHoloBlended(texIdle, texTalk, s, sampleUV, crossT, pIdle, pTalk);
    float4 rCol = sampleHoloBlended(texIdle, texTalk, s, sampleUV + float2(chromaSplit, 0.0), crossT, pIdle, pTalk);
    float4 bCol = sampleHoloBlended(texIdle, texTalk, s, sampleUV - float2(chromaSplit, 0.0), crossT, pIdle, pTalk);

    float coreA = baseCol.a;
    float prismMix = clamp(0.14 + effGlitch * 0.48 + ringEnergy * 0.45 + focusSweep * 0.28, 0.0, 0.72);
    float3 coreRGB = float3(
        mix(baseCol.r, rCol.r, prismMix),
        baseCol.g,
        mix(baseCol.b, bCol.b, prismMix)
    );
    float combinedA = max(coreA, max(rCol.a, bCol.a) * (0.30 * prismMix));

    // Organic rising volumetric vapor dissipation along extreme left & bottom crop boundaries
    float vaporWave = 0.018 * sin(uv.y * 19.0 - t * 1.45) + 0.010 * sin(uv.y * 37.0 + t * 2.1);
    float leftFade = smoothstep(0.012 + vaporWave, 0.095 + vaporWave, uv.x);
    float bottomWave = 0.016 * sin(uv.x * 18.0 + t * 1.35) + 0.009 * cos(uv.x * 33.0 - t * 1.9);
    float bottomFade = 1.0 - smoothstep(0.845 + bottomWave, 0.948 + bottomWave, uv.y);
    float cropMask = clamp(leftFade * bottomFade, 0.0, 1.0);
    coreRGB *= cropMask;
    combinedA *= cropMask;

    // 8-tap radial volumetric BR2049 dual-tone neon airglow bloom (tight radius keeps carved armpits crisp!)
    float bloomA = 0.0;
    float r1 = 0.013, r2 = 0.025;
    const float2 dirs[8] = {
        float2(1, 0), float2(-1, 0), float2(0, 1), float2(0, -1),
        float2(0.707, 0.707), float2(-0.707, 0.707), float2(0.707, -0.707), float2(-0.707, -0.707)
    };
    for (int i = 0; i < 8; i++) {
        float2 o1 = sampleUV + dirs[i] * r1;
        float2 o2 = sampleUV + dirs[i] * r2;
        bloomA += sampleHoloBlended(texIdle, texTalk, s, o1, crossT, pIdle, pTalk).a * 0.078;
        bloomA += sampleHoloBlended(texIdle, texTalk, s, o2, crossT, pIdle, pTalk).a * 0.036;
    }
    bloomA *= clamp(smoothstep(-0.04, 0.08, uv.x) * (1.0 - smoothstep(0.86, 0.99, uv.y)), 0.0, 1.0);

    // Authentic Blade Runner 2049 dual-tone palette: electric cyan hair crown + neon rose-magenta body/fingertips
    float3 cyanNeon = float3(0.30, 0.78, 1.00);
    float3 magentaNeon = float3(0.96, 0.30, 0.72);
    float3 warmRose = float3(1.00, 0.56, 0.74);
    float3 moodAccent = magentaNeon;
    if (mood == 1) moodAccent = mix(magentaNeon, cyanNeon, 0.45);      // working: crisp electric cyan-violet
    else if (mood == 2) moodAccent = float3(1.00, 0.68, 0.46);         // waiting: warm amber-rose
    else if (mood == 3) moodAccent = float3(1.00, 0.24, 0.38);         // error: crimson Emanator phase alert
    else if (mood == 4) moodAccent = mix(magentaNeon, warmRose, 0.55); // happy: luminous rose-gold

    float verticalGrad = smoothstep(0.16, 0.72, uv.y);
    float3 holoGlowColor = mix(cyanNeon, moodAccent, verticalGrad);
    holoGlowColor = mix(holoGlowColor, warmRose, cuddle * 0.45);

    // Fresnel edge rim luminosity (isolates silhouette contour without washing out face detail)
    float eps = 0.0085;
    float aL = sampleHoloBlended(texIdle, texTalk, s, sampleUV - float2(eps, 0.0), crossT, pIdle, pTalk).a;
    float aR = sampleHoloBlended(texIdle, texTalk, s, sampleUV + float2(eps, 0.0), crossT, pIdle, pTalk).a;
    float aU = sampleHoloBlended(texIdle, texTalk, s, sampleUV - float2(0.0, eps), crossT, pIdle, pTalk).a;
    float aD = sampleHoloBlended(texIdle, texTalk, s, sampleUV + float2(0.0, eps), crossT, pIdle, pTalk).a;
    float edgeGrad = clamp(length(float2(aR - aL, aD - aU)) * 1.45, 0.0, 1.0) * combinedA;

    // Hairline optical scan-line wave (delicate 2.6% cinema shimmer, boosted slightly on speech/glitch)
    float scanWave = 0.5 + 0.5 * sin(uv.y * 230.0 - t * 3.8);
    float scanAmp = 0.026 + speechAmp * 0.022 + effGlitch * 0.065;
    coreRGB *= (1.0 - scanAmp * scanWave);

    // Optical refocus light sweep during idle <-> talk handoff
    if (focusSweep > 0.01) {
        float sweepY = mix(0.12, 0.92, focusSweep);
        float sweepBand = exp(-pow((uv.y - sweepY) / 0.09, 2.0)) * sin(focusSweep * 3.14159265) * combinedA;
        coreRGB += mix(cyanNeon, magentaNeon, 0.5) * (sweepBand * 0.16);
    }

    // Contact ripple luminous refraction ring across silhouette
    if (ringEnergy > 0.005) {
        float3 ringCol = mix(cyanNeon, float3(1.0, 0.78, 0.94), 0.5);
        coreRGB += ringCol * (ringEnergy * combinedA * 0.42);
    }

    // Subtle rim glow on hair/cheek/fingertip edge
    float rimGain = (isDark > 0.5 ? 0.24 : 0.14) + hoverW * 0.08 + cuddle * 0.10 + speechAmp * 0.06;
    coreRGB += holoGlowColor * (edgeGrad * rimGain);

    // Outer soft volumetric airglow halo (strictly outside core silhouette; clean & crisp on light themes)
    float outerMask = max(0.0, bloomA * (1.0 - combinedA * 0.92));
    float bloomGain = (isDark > 0.5 ? 0.30 : 0.11) + hoverW * 0.07 + cuddle * 0.09 + ringEnergy * 0.16;
    float3 bloomRGB = holoGlowColor * (outerMask * bloomGain);
    float bloomAlpha = clamp(outerMask * bloomGain * (isDark > 0.5 ? 0.54 : 0.24), 0.0, 0.42);

    // Compose premultiplied core + outer airglow halo
    float3 outRGB = coreRGB + bloomRGB * (1.0 - combinedA * 0.75);
    float outA = clamp(combinedA + bloomAlpha * (1.0 - combinedA), 0.0, 1.0);

    // Subtle BR2049 cinematic translucent breathing of light field (never ghosts out face!)
    float lightBreath = 0.97 + 0.03 * sin(t * 2.05);
    outRGB = min(float3(outA), outRGB * lightBreath * sleepDim);
    return float4(outRGB * reveal, outA * reveal);
}
"""

final class PetHologramMetalPass {
    private var textureCache: CVMetalTextureCache?

    init(device: MTLDevice) {
        var cache: CVMetalTextureCache?
        if CVMetalTextureCacheCreate(kCFAllocatorDefault, nil, device, nil, &cache) == kCVReturnSuccess {
            textureCache = cache
        }
    }

    func flushCache() {
        if let textureCache {
            CVMetalTextureCacheFlush(textureCache, 0)
        }
    }

    static func isPremultipliedAlpha(_ pixelBuffer: CVPixelBuffer) -> Bool {
        guard let mode = CVBufferCopyAttachment(pixelBuffer, kCVImageBufferAlphaChannelModeKey, nil) else {
            return true
        }
        let str = mode as? String ?? String(describing: mode)
        return str != (kCVImageBufferAlphaChannelMode_StraightAlpha as String)
    }

    private func makeTexture(from pixelBuffer: CVPixelBuffer) -> (texture: MTLTexture, handle: CVMetalTexture)? {
        guard let cache = textureCache else { return nil }
        let width = CVPixelBufferGetWidth(pixelBuffer)
        let height = CVPixelBufferGetHeight(pixelBuffer)
        guard width > 0, height > 0 else { return nil }
        var cvTex: CVMetalTexture?
        let status = CVMetalTextureCacheCreateTextureFromImage(
            kCFAllocatorDefault, cache, pixelBuffer, nil,
            .bgra8Unorm, width, height, 0, &cvTex
        )
        guard status == kCVReturnSuccess, let cvTex, let tex = CVMetalTextureGetTexture(cvTex) else { return nil }
        return (tex, cvTex)
    }

    @discardableResult
    func render(
        frame: PetHologramFrame,
        pipeline: MTLRenderPipelineState,
        commandQueue: MTLCommandQueue,
        metalLayer: CAMetalLayer,
        viewBounds: CGRect,
        spriteRect: CGRect
    ) -> PetMetalDrawOutcome {
        // Reclaim completed CoreVideo IOSurface texture wrappers every frame so
        // AVPlayerItemVideoOutput's buffer pool never stalls in the second half of playback.
        flushCache()
        guard viewBounds.width >= 4, viewBounds.height >= 4,
              let idleBound = makeTexture(from: frame.idleBuffer) else { return .unavailable }
        let talkBound = frame.talkBuffer.flatMap { makeTexture(from: $0) }
        guard let drawable = metalLayer.nextDrawable() else { return .drawableTimeout }
        guard let cmd = commandQueue.makeCommandBuffer() else { return .unavailable }

        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = drawable.texture
        pass.colorAttachments[0].loadAction = .clear
        pass.colorAttachments[0].storeAction = .store
        pass.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
        guard let enc = cmd.makeRenderCommandEncoder(descriptor: pass) else { return .unavailable }

        let w = Float(viewBounds.width)
        let h = Float(viewBounds.height)
        let vpRect = SIMD4<Float>(
            Float(spriteRect.minX) / w * 2.0 - 1.0,
            Float(spriteRect.minY) / h * 2.0 - 1.0,
            Float(spriteRect.width) / w * 2.0,
            Float(spriteRect.height) / h * 2.0
        )
        var uniforms = PetHologramUniforms(
            viewportRect: vpRect,
            transformA: SIMD4<Float>(frame.dxNorm, frame.dyNorm, frame.scale, frame.yawRad),
            transformB: SIMD4<Float>(frame.pitchRad, frame.pressDip, frame.timeSec, talkBound != nil ? frame.crossfadeT : 0.0),
            fxParams: SIMD4<Float>(frame.glitchStrength, frame.glitchDir, frame.revealAlpha, frame.sleepDim),
            tapRipple: SIMD4<Float>(frame.tapU, frame.tapV, frame.tapProgress, frame.tapStrength),
            optics: SIMD4<Float>(frame.isDark ? 1.0 : 0.0, frame.isPremulIdle ? 1.0 : 0.0, (talkBound != nil ? frame.isPremulTalk : frame.isPremulIdle) ? 1.0 : 0.0, frame.moodCode),
            hoverAux: SIMD4<Float>(frame.cuddleWarmth, frame.hoverWeight, frame.focusSweep, frame.speechAmp)
        )

        enc.setRenderPipelineState(pipeline)
        enc.setVertexBytes(&uniforms, length: MemoryLayout<PetHologramUniforms>.stride, index: 0)
        enc.setFragmentBytes(&uniforms, length: MemoryLayout<PetHologramUniforms>.stride, index: 0)
        enc.setFragmentTexture(idleBound.texture, index: 0)
        enc.setFragmentTexture(talkBound?.texture ?? idleBound.texture, index: 1)
        enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 6)
        enc.endEncoding()

        // Keep CVMetalTexture handles alive until GPU command buffer finishes.
        let keepIdle = idleBound.handle
        let keepTalk = talkBound?.handle
        let onTalk = talkBound == nil ? nil : frame.onTalkFrameRendered
        cmd.addCompletedHandler { buffer in
            _ = keepIdle
            _ = keepTalk
            if buffer.status == .completed, let onTalk {
                DispatchQueue.main.async { onTalk() }
            }
        }
        cmd.present(drawable)
        cmd.commit()
        return .rendered
    }
}
