import AppKit
import CoreGraphics
import Foundation
import Metal
import QuartzCore
import simd

// OasisDesktopPetMetal.swift
// Native macOS GPU 60-120fps Live2D-style 2.5D Soft-Body Mesh Renderer (zero third-party deps, zero .metallib).
// - Procedural 16x20 triangle grid (640 tris, <0.08ms/frame) with grounded feet anchor (v=1.0 locked).
// - Character-calibrated organic chest breathing, second-order upper head/hair/ahoge pendulum lag,
//   2.5D cursor perspective tilt & face parallax, and smooth GPU dual-texture crossfade (lip-sync + pose + Joi scan-wipe).
// - Universal arm64 + x86_64 .shared staging -> .private mipmapped MTLTexture cache (<=16 entries).
// - Premultiplied .bgra8Unorm + sRGB colorspace for zero dark edge halos; automatic CG fallback on headless VMs.

struct PetMetalSpriteUniforms {
    var viewportRect: SIMD4<Float>     // (minX, minY, width, height) in NDC [-1, 1]
    var rigidTransform: SIMD4<Float>   // (dx, dy, angleRad, uniformScale) in sprite [0,1] space
    var scalePivot: SIMD4<Float>       // (scaleX, scaleY, pivotU, pivotV)
    var softBody: SIMD4<Float>         // (breathPhase, breathAmp, swayX, lagX)
    var gazeTilt: SIMD4<Float>         // (gazeX, gazeY, perspStrength, rigidMode [0=soft,1=rigid])
    var morphParams: SIMD4<Float>      // (blendT, wipeMode [0=fade,1=holoWipe], glitchAmt, timeSec)
    var fxTint: SIMD4<Float>           // (tintR, tintG, tintB, baseAlpha)
    var shimmerParams: SIMD4<Float>    // (shimmerPos, shimmerAlpha, ventPulse, buoyancyAmp)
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
    let blendT: Float                  // 0 = primary, 1 = secondary (or morph target)
    let wipeMode: Float                // 0 = smooth crossfade, 1 = Joi bottom-up holo scan-wipe
    let glitchAmt: Float
    let timeSec: Float
    let dxNorm: Float                  // horizontal shift in sprite-width fractions
    let dyNorm: Float                  // vertical shift in sprite-height fractions (+down)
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
    let shimmerPos: Float
    let shimmerAlpha: Float
    let ventPulse: Float
    let shadowScale: Float
    let shadowAlpha: Float
    let showShadow: Bool
    let isDark: Bool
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
    float4 shimmerParams;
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
constant uint kRows = 20;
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

    // Grounded stiffness weight: 0.0 at planted feet (v>=0.96), 1.0 at upper body/head (v<=0.20)
    float w = 1.0 - smoothstep(0.20, 0.96, uv.y);
    float wTop = 1.0 - smoothstep(0.05, 0.56, uv.y);
    wTop *= wTop;

    float rigid = clamp(u.gazeTilt.w, 0.0, 1.0);
    float soft = 1.0 - rigid;
    float2 p = uv;

    // 1. Organic chest radial breathing (Gaussian centered at v=0.55)
    float dv = (uv.y - 0.55) / 0.19;
    float du = (uv.x - 0.50) / 0.34;
    float chest = exp(-0.5 * (dv * dv + du * du));
    float breath = sin(u.softBody.x) + 0.24 * sin(u.softBody.x * 2.0 - 0.6);
    p.x += (uv.x - 0.50) * u.softBody.y * 0.036 * chest * breath * soft;
    p.y -= u.softBody.y * 0.014 * w * breath * soft;

    // 2. Live2D second-order spring sway + upper follow-through lag + Whale buoyant wave
    float wave = sin(u.softBody.x * 0.85 + uv.y * 3.2) * u.shimmerParams.w * w;
    float bendX = (u.softBody.z * w + u.softBody.w * wTop + wave) * soft;
    p.x += bendX;
    p.y += 0.32 * bendX * bendX * w;

    // 3. Grounded volume-preserving squash/stretch + rigid rotation around pivot
    float2 piv = u.scalePivot.zw;
    float2 rel = (p - piv) * u.scalePivot.xy;
    float ang = u.rigidTransform.z + u.softBody.z * 0.20 * rigid;
    float ca = cos(ang), sa = sin(ang);
    rel = float2(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca) * u.rigidTransform.w;
    p = piv + rel + u.rigidTransform.xy;

    // 4. Subtle 2.5D cursor perspective tilt (grounded via w; top leans toward cursor when gazeY < 0)
    float zTilt = ((uv.x - 0.5) * u.gazeTilt.x - (0.55 - uv.y) * u.gazeTilt.y) * u.gazeTilt.z * w;
    float persp = 1.0 / clamp(1.0 - zTilt, 0.91, 1.11);
    p = float2(0.5, 0.94) + (p - float2(0.5, 0.94)) * persp;

    VSOut out;
    out.position = float4(
        u.viewportRect.x + p.x * u.viewportRect.z,
        u.viewportRect.y + (1.0 - p.y) * u.viewportRect.w,
        0.0, 1.0
    );
    // Subtle Live2D face parallax shift (safe via clamp_to_zero sampler)
    out.uv = uv - u.gazeTilt.xy * float2(0.011, 0.007) * wTop * (1.0 - 0.65 * rigid);
    out.rawUV = uv;
    return out;
}

fragment float4 petSoftBodyFragment(VSOut in [[stage_in]],
                                    constant SpriteUniforms& u [[buffer(0)]],
                                    texture2d<float> texA [[texture(0)]],
                                    texture2d<float> texB [[texture(1)]]) {
    constexpr sampler s(coord::normalized, address::clamp_to_zero,
                        filter::linear, mip_filter::linear, max_anisotropy(4));

    float2 uv = in.uv;
    float glitch = u.morphParams.z;
    float4 colA, colB;
    if (glitch > 0.005) {
        float band = step(0.86, fract(sin(floor(in.rawUV.y * 18.0) * 12.9898 + floor(u.morphParams.w * 18.0)) * 43758.5453));
        float dx = band * glitch * 0.022 * ((fract(in.rawUV.y * 9.0) > 0.5) ? 1.0 : -1.0);
        float4 cMid = texA.sample(s, uv + float2(dx, 0.0));
        float4 cR = texA.sample(s, uv + float2(dx + 0.007 * glitch, 0.0));
        float4 cB = texA.sample(s, uv + float2(dx - 0.007 * glitch, 0.0));
        colA = float4(cR.r, cMid.g, cB.b, max(cMid.a, max(cR.a, cB.a) * 0.85));
        colB = texB.sample(s, uv + float2(dx, 0.0));
    } else {
        colA = texA.sample(s, uv);
        colB = texB.sample(s, uv);
    }

    float4 col;
    float t = clamp(u.morphParams.x, 0.0, 1.0);
    if (u.morphParams.y < 0.5) {
        col = mix(colA, colB, smoothstep(0.0, 1.0, t));
    } else {
        float splitV = 1.0 - t;
        float mask = smoothstep(splitV - 0.032, splitV + 0.032, in.rawUV.y);
        col = mix(colA, colB, mask);
        float beam = exp(-pow((in.rawUV.y - splitV) / 0.020, 2.0)) * sin(t * 3.14159265) * max(colA.a, colB.a);
        col.rgb = min(float3(1.0), col.rgb + u.fxTint.rgb * beam * 0.85 + float3(0.92, 0.98, 1.0) * beam * 0.45);
    }

    // Joi face-safe diagonal hologram shimmer
    if (u.shimmerParams.y > 0.001 && col.a > 0.01) {
        float2 faceD = (in.rawUV - float2(0.50, 0.16)) / float2(0.14, 0.13);
        float faceMask = smoothstep(0.85, 1.25, dot(faceD, faceD));
        float diag = abs((in.rawUV.x - in.rawUV.y * 0.22) - u.shimmerParams.x);
        float sheen = exp(-pow(diag / 0.055, 2.0)) * u.shimmerParams.y * faceMask * col.a;
        col.rgb = min(float3(1.0), col.rgb + float3(0.88, 0.96, 1.0) * sheen);
    }

    // Subtle mechanical/carapace luminance pulse for TARS/Rocky (zero rubbery stretch)
    if (u.shimmerParams.z > 0.001 && col.a > 0.01) {
        col.rgb = min(float3(1.0), col.rgb + u.fxTint.rgb * (u.shimmerParams.z * 0.10 * col.a));
    }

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
    private let maxCachedTextures = 16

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

        // Compile MSL 3.0 shaders asynchronously off the main thread so first-frame display has 0ms stall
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
    }

    private func textureFor(key: String, image: CGImage) -> MTLTexture? {
        let now = CFAbsoluteTimeGetCurrent()
        let imgId = ObjectIdentifier(image)
        if var hit = textures[key], hit.imageId == imgId {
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

        let mipCount = max(1, Int(floor(log2(Double(max(w, h))))) + 1)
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

        if textures.count >= maxCachedTextures,
           let victim = textures.min(by: { $0.value.lastUsed < $1.value.lastUsed })?.key {
            textures.removeValue(forKey: victim)
        }
        textures[key] = TexEntry(texture: tex, imageId: imgId, lastUsed: now)
        return tex
    }

    private func profile(for character: String) -> (breathAmp: Float, persp: Float, rigid: Float, buoyancy: Float) {
        switch character {
        case "whale":  return (1.10, 0.068, 0.0, 0.012)
        case "joi":    return (0.42, 0.075, 0.0, 0.005)
        case "rocky":  return (0.00, 0.048, 1.0, 0.000)
        case "tars":   return (0.00, 0.056, 1.0, 0.000)
        case "golden": return (0.95, 0.058, 0.0, 0.000)
        default:       return (1.00, 0.060, 0.0, 0.000)
        }
    }

    @discardableResult
    func render(params: PetMetalDrawParams, viewBounds: CGRect, spriteRect: CGRect) -> Bool {
        guard let spritePipeline, let shadowPipeline,
              viewBounds.width >= 4, viewBounds.height >= 4,
              let texA = textureFor(key: params.primaryKey, image: params.primaryImage) else { return false }
        let texB: MTLTexture
        if let secImg = params.secondaryImage, let secKey = params.secondaryKey,
           let loaded = textureFor(key: secKey, image: secImg) {
            texB = loaded
        } else {
            texB = texA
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

        // 1. Soft grounded contact shadow beneath spriteRect
        if params.showShadow && params.shadowAlpha > 0.005 {
            let cx = Float(spriteRect.midX) / w * 2.0 - 1.0 + params.dxNorm * (Float(spriteRect.width) / w * 2.0)
            let baseY = Float(spriteRect.minY + spriteRect.height * 0.055) / h * 2.0 - 1.0
            let rx = (Float(spriteRect.width) * 0.34 * params.shadowScale) / w * 2.0
            let ry = (Float(spriteRect.height) * 0.045 * params.shadowScale) / h * 2.0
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

        // 2. 16x20 soft-body character mesh
        let prof = profile(for: params.character)
        let minX = Float(spriteRect.minX) / w * 2.0 - 1.0
        let minY = Float(spriteRect.minY) / h * 2.0 - 1.0
        let rw = Float(spriteRect.width) / w * 2.0
        let rh = Float(spriteRect.height) / h * 2.0
        let effBreath = prof.breathAmp * params.breathEnv
        let effBuoyancy = prof.buoyancy * params.breathEnv

        var u = PetMetalSpriteUniforms(
            viewportRect: SIMD4<Float>(minX, minY, rw, rh),
            rigidTransform: SIMD4<Float>(params.dxNorm, params.dyNorm, params.angleRad, params.uniformScale),
            scalePivot: SIMD4<Float>(params.scaleX, params.scaleY, 0.50, 0.94),
            softBody: SIMD4<Float>(params.breathPhase, effBreath, params.swayX, params.lagX),
            gazeTilt: SIMD4<Float>(params.gazeX, params.gazeY, prof.persp, prof.rigid),
            morphParams: SIMD4<Float>(params.blendT, params.wipeMode, params.glitchAmt, params.timeSec),
            fxTint: SIMD4<Float>(params.tintRGB.x, params.tintRGB.y, params.tintRGB.z, params.baseAlpha),
            shimmerParams: SIMD4<Float>(params.shimmerPos, params.shimmerAlpha, params.ventPulse, effBuoyancy)
        )

        enc.setRenderPipelineState(spritePipeline)
        enc.setVertexBytes(&u, length: MemoryLayout<PetMetalSpriteUniforms>.stride, index: 0)
        enc.setFragmentBytes(&u, length: MemoryLayout<PetMetalSpriteUniforms>.stride, index: 0)
        enc.setFragmentTexture(texA, index: 0)
        enc.setFragmentTexture(texB, index: 1)
        enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 16 * 20 * 6)
        enc.endEncoding()

        cmd.present(drawable)
        cmd.commit()
        return true
    }
}
