import CoreGraphics
import Foundation
import Metal
import QuartzCore
import simd

// OasisDesktopPetMetalRig.swift
// Living Companion Engine v3.0 GPU Extensions (MSL 3.0, zero external SDKs):
// 1. Raw-byte Linear RGBA8 Rig & 2.5D Depth Map loader (`rig.png`: R=depth, G=secondary sway/ears/hair/hem, B=breath, A=foot pin).
// 2. TARS 3D Articulated 4-Slab Thin-Box Pipeline (exact measured seams u=0.364/0.498/0.634, procedural brushed-titanium bevels,
//    CPU back-to-front Z-sorting, local-space live Metal OLED & amber Cue Light bound to inner core slabs 1 & 2).
// 3. Whale 2-Layer Fluid Back-Tail Pipeline (`tail_back.webp` rotated behind `body_main.webp` around hip pivot with zero skirt tearing).

struct PetTarsSlabUniforms {
    var viewportRect: SIMD4<Float>     // (minX, minY, width, height) in NDC [-1, 1]
    var slabUV: SIMD4<Float>           // (uMin, uMax, vMin, vMax) in source 640x640 texture
    var rotAndPivot: SIMD4<Float>      // (pitchX, yawY, rollZ, pivotY)
    var offsetDepth: SIMD4<Float>      // (dx, dy, dz, halfThickness)
    var globalRigid: SIMD4<Float>      // (dxNorm, dyNorm, angleRad, uniformScale)
    var oledParams: SIMD4<Float>       // (oledState [0/1/2], humorNorm, cuePulse, timeSec)
    var styleParams: SIMD4<Float>      // (sleepDim, baseAlpha, slabIndex [0..3], isDark [0|1])
    var rimParams: SIMD4<Float>        // (rimR, rimG, rimB, rimIntensity)
}

struct PetTailLayerUniforms {
    var viewportRect: SIMD4<Float>     // (minX, minY, width, height) in NDC [-1, 1]
    var rigidTransform: SIMD4<Float>   // (dxNorm, dyNorm, bodyAngleRad, uniformScale)
    var scalePivot: SIMD4<Float>       // (scaleX, scaleY, pivotU, pivotV)
    var tailWave: SIMD4<Float>         // (tailPivotU, tailPivotV, tailAngleRad, tipBend)
    var gazeAndDim: SIMD4<Float>       // (gazeX, gazeY, perspStrength, sleepDim)
    var rimParams: SIMD4<Float>        // (rimR, rimG, rimB, rimIntensity)
    var tintAlpha: SIMD4<Float>        // (flipX [0|1], baseAlpha, breathLiftY, 0)
}

let kPetMetalRigExtraShaders = """
struct TarsSlabUniforms {
    float4 viewportRect;
    float4 slabUV;
    float4 rotAndPivot;
    float4 offsetDepth;
    float4 globalRigid;
    float4 oledParams;
    float4 styleParams;
    float4 rimParams;
};

struct TarsVSOut {
    float4 position [[position]];
    float2 uv;
    float2 localPos;
    float faceShade;
    float isFront;
};

// Unit 3D thin box (all 6 faces: front + left + right + top + bottom + back = 36 verts)
// Encoded as faceIndex = vid / 6 (0=front, 1=left, 2=right, 3=top, 4=bottom, 5=back), corner = vid % 6.
vertex TarsVSOut petTarsSlabVertex(uint vid [[vertex_id]],
                                   constant TarsSlabUniforms& u [[buffer(0)]]) {
    uint face = vid / 6;
    uint c = vid % 6;
    float2 q = kQuad[c]; // [0..1]^2

    float u0 = u.slabUV.x, u1 = u.slabUV.y;
    float v0 = u.slabUV.z, v1 = u.slabUV.w;
    float cx = 0.5 * (u0 + u1);
    int slab = int(round(u.styleParams.z));
    float hw = 0.5 * (u1 - u0);
    float cy = u.rotAndPivot.w;
    float ht = u.offsetDepth.w; // half thickness in sprite UV units (~0.022)
    float pinwheelMix = clamp(u.styleParams.w, 0.0, 1.0);

    float3 lp;
    float3 nrm;
    float2 texUV;
    float isFront = 0.0;

    if (face == 0) {
        // Front face (+Z)
        lp = float3((q.x * 2.0 - 1.0) * hw, mix(v0, v1, q.y) - cy, ht);
        nrm = float3(0.0, 0.0, 1.0);
        texUV = float2(mix(u0, u1, q.x), mix(v0, v1, q.y));
        isFront = 1.0;
    } else if (face == 1) {
        // Left bevel (-X)
        lp = float3(-hw, mix(v0, v1, q.y) - cy, mix(-ht, ht, q.x));
        nrm = float3(-1.0, 0.0, 0.0);
        texUV = float2(u0 + 0.004, mix(v0, v1, q.y));
    } else if (face == 2) {
        // Right bevel (+X)
        lp = float3(hw, mix(v0, v1, q.y) - cy, mix(ht, -ht, q.x));
        nrm = float3(1.0, 0.0, 0.0);
        texUV = float2(u1 - 0.004, mix(v0, v1, q.y));
    } else if (face == 3) {
        // Top bevel (-Y)
        lp = float3((q.x * 2.0 - 1.0) * hw, v0 - cy, mix(-ht, ht, q.y));
        nrm = float3(0.0, -1.0, 0.0);
        texUV = float2(mix(u0, u1, q.x), v0 + 0.004);
    } else if (face == 4) {
        // Bottom bevel (+Y)
        lp = float3((q.x * 2.0 - 1.0) * hw, v1 - cy, mix(ht, -ht, q.y));
        nrm = float3(0.0, 1.0, 0.0);
        texUV = float2(mix(u0, u1, q.x), v1 - 0.004);
    } else {
        // Back face (-Z) — brushed titanium back plate for full 360-degree pitch/pinwheel articulation
        lp = float3((1.0 - q.x * 2.0) * hw, mix(v0, v1, q.y) - cy, -ht);
        nrm = float3(0.0, 0.0, -1.0);
        texUV = float2(mix(u1, u0, q.x), mix(v0, v1, q.y));
    }

    // Both central panels carry a single display during normal upright & crutch-walk poses.
    // During Miller's Planet pinwheel splay, smoothly blend inner pivots to each slab's center hub.
    if (slab == 1 || slab == 2) {
        float hingeX = (slab == 1) ? u1 : u0;
        float pivotX = mix(hingeX, cx, pinwheelMix);
        lp.x += cx - pivotX;
        cx = pivotX;
        if (pinwheelMix < 0.05 && ((slab == 1 && face == 2) || (slab == 2 && face == 1))) {
            lp.x = 0.0;
            lp.z = ht; // degenerate interior bevel only while closed over the OLED
        }
    }

    // 3D rotation Ry(yaw) * Rx(pitch) * Rz(roll) around slab hinge pivot
    float px = u.rotAndPivot.x, py = u.rotAndPivot.y, pz = u.rotAndPivot.z;
    float cxR = cos(px), sxR = sin(px);
    float cyR = cos(py), syR = sin(py);
    float czR = cos(pz), szR = sin(pz);

    // Rz
    float3 r1 = float3(lp.x * czR - lp.y * szR, lp.x * szR + lp.y * czR, lp.z);
    float3 n1 = float3(nrm.x * czR - nrm.y * szR, nrm.x * szR + nrm.y * czR, nrm.z);
    // Rx
    float3 r2 = float3(r1.x, r1.y * cxR - r1.z * sxR, r1.y * sxR + r1.z * cxR);
    float3 n2 = float3(n1.x, n1.y * cxR - n1.z * sxR, n1.y * sxR + n1.z * cxR);
    // Ry
    float3 r3 = float3(r2.x * cyR + r2.z * syR, r2.y, -r2.x * syR + r2.z * cyR);
    float3 n3 = float3(n2.x * cyR + n2.z * syR, n2.y, -n2.x * syR + n2.z * cyR);

    // Weak perspective projection around monolith center
    float zTotal = r3.z + u.offsetDepth.z;
    float persp = 1.0 / clamp(1.0 - zTotal * 0.62, 0.76, 1.32);
    float2 p = float2(cx + u.offsetDepth.x, cy + u.offsetDepth.y) + r3.xy * persp;
    // Perspective-aware backface culling for all 6 faces (bevels + front/back swap cleanly at >90 deg)
    float faceDistance = (face == 0 || face == 5) ? ht
                       : (face <= 2 ? hw * ((slab == 1 || slab == 2) ? mix(2.0, 1.0, pinwheelMix) : 1.0)
                                    : (face == 3 ? cy - v0 : v1 - cy));
    if (n3.z * (1.0 / 0.62 - u.offsetDepth.z) <= faceDistance) {
        p = float2(cx + u.offsetDepth.x, cy + u.offsetDepth.y);
    }

    // Global grounded panel transform
    float2 piv = float2(0.50, 0.94);
    float2 rel = p - piv;
    float ga = u.globalRigid.z;
    float cga = cos(ga), sga = sin(ga);
    rel = float2(rel.x * cga - rel.y * sga, rel.x * sga + rel.y * cga) * u.globalRigid.w;
    p = piv + rel + u.globalRigid.xy;

    // Directional studio titanium key light from top-left-front
    float3 lightDir = normalize(float3(-0.32, -0.45, 0.83));
    float ndl = max(0.0, dot(normalize(n3), lightDir));
    float shade = (isFront > 0.5) ? (0.86 + 0.16 * ndl) : (0.50 + 0.34 * ndl);

    TarsVSOut out;
    out.position = float4(
        u.viewportRect.x + p.x * u.viewportRect.z,
        u.viewportRect.y + (1.0 - p.y) * u.viewportRect.w,
        0.0, 1.0
    );
    out.uv = texUV;
    out.localPos = q;
    out.faceShade = shade;
    out.isFront = isFront;
    return out;
}

fragment float4 petTarsSlabFragment(TarsVSOut in [[stage_in]],
                                    constant TarsSlabUniforms& u [[buffer(0)]],
                                    texture2d<float> texA [[texture(0)]]) {
    constexpr sampler s(coord::normalized, address::clamp_to_zero,
                        filter::linear, mip_filter::linear, max_anisotropy(4));
    float4 col = texA.sample(s, in.uv);
    if (in.isFront < 0.5) {
        // Extruded titanium side bevel: use brushed metallic body tone even where outer UV tapers
        float edgeAlpha = smoothstep(0.02, 0.15, col.a);
        if (edgeAlpha < 0.05) discard_fragment();
        float3 metal = mix(float3(0.30, 0.33, 0.37), col.rgb / max(0.05, col.a), 0.55) * in.faceShade;
        float dim = clamp(u.styleParams.x, 0.75, 1.0);
        return float4(metal * dim * edgeAlpha, edgeAlpha) * u.styleParams.y;
    }

    col.rgb *= in.faceShade;

    // Local-space live chest OLED & amber Cue Light bound strictly to inner core slabs 1 & 2 (never bisected!)
    int slabIdx = int(round(u.styleParams.z));
    if ((slabIdx == 1 || slabIdx == 2) && u.oledParams.x > 0.5 && col.a > 0.5) {
        float2 oUV = (in.uv - float2(0.394, 0.181)) / float2(0.161, 0.061);
        if (oUV.x >= 0.0 && oUV.x <= 1.0 && oUV.y >= 0.0 && oUV.y <= 1.0) {
            float segF = oUV.x * 5.0;
            float segIdx = floor(segF);
            float segLocal = fract(segF);
            float2 aa = max(float2(0.001), 0.50 * fwidth(float2(segF, oUV.y)));
            float2 dist = abs(float2(segLocal, oUV.y) - 0.5) - float2(0.34, 0.30);
            float2 coverage = 1.0 - smoothstep(-aa, aa, dist);
            float inBar = coverage.x * coverage.y;
            bool isErr = u.oledParams.x > 1.5;
            float lit = isErr ? 1.0 : step(segIdx + 0.5, u.oledParams.y * 5.0 + 0.01);
            float scan = isErr
                ? (0.55 + 0.45 * sin(u.oledParams.w * 7.5))
                : (0.80 + 0.20 * sin(u.oledParams.w * 3.4 - segIdx * 0.85));
            float3 activeCol = isErr ? float3(0.97, 0.34, 0.34) : float3(0.36, 0.85, 1.00);
            float3 oledCol = mix(float3(0.05, 0.11, 0.17), activeCol * scan, lit);
            col.rgb = mix(col.rgb, min(float3(col.a), oledCol * col.a), inBar * 0.88);
        }
        if (slabIdx == 2 && u.oledParams.z > 0.01) {
            float cueD = length((in.uv - float2(0.5914, 0.2133)) / float2(0.020, 0.020));
            if (cueD < 1.8) {
                float core = exp(-cueD * cueD * 3.8) * u.oledParams.z;
                float halo = exp(-cueD * cueD * 1.1) * 0.32 * u.oledParams.z;
                float3 cueCol = (u.oledParams.x > 1.5) ? float3(0.98, 0.36, 0.32) : float3(1.00, 0.74, 0.20);
                col.rgb = min(float3(col.a), col.rgb + cueCol * (core + halo) * col.a);
            }
        }
    }

    // Subtle metallic studio rim along outer slab edges
    if (u.rimParams.a > 0.002 && col.a > 0.04) {
        float edgeL = smoothstep(0.06, 0.0, in.localPos.x);
        float edgeR = smoothstep(0.94, 1.0, in.localPos.x);
        float edgeT = smoothstep(0.05, 0.0, in.localPos.y);
        float rim = clamp(max(edgeT, max(edgeL * (slabIdx == 0 ? 1.0 : 0.35), edgeR * (slabIdx == 3 ? 1.0 : 0.35))), 0.0, 1.0) * col.a;
        col.rgb = min(float3(col.a), col.rgb + u.rimParams.rgb * (u.rimParams.a * 0.85 * rim));
    }

    float dim = clamp(u.styleParams.x, 0.75, 1.0);
    col.rgb *= dim;
    return col * u.styleParams.y;
}

struct TailLayerUniforms {
    float4 viewportRect;
    float4 rigidTransform;
    float4 scalePivot;
    float4 tailWave;
    float4 gazeAndDim;
    float4 rimParams;
    float4 tintAlpha;
};

struct TailVSOut {
    float4 position [[position]];
    float2 uv;
};

vertex TailVSOut petTailLayerVertex(uint vid [[vertex_id]],
                                    constant TailLayerUniforms& u [[buffer(0)]]) {
    uint cell = vid / 6;
    uint corner = vid % 6;
    float2 g = float2(float(cell % 8), float(cell / 8)) + kQuad[corner];
    float2 uv = g / float2(8.0, 8.0);
    bool flipX = (u.tintAlpha.x > 0.5);
    float2 charUV = float2(flipX ? (1.0 - uv.x) : uv.x, uv.y);

    // Rotate smoothly around hidden hip pivot behind navy skirt + quadratic S-wave tip lag & subtle figure-8 heave
    float2 tp = u.tailWave.xy;
    float2 relT = uv - tp;
    float distFrac = clamp(length(relT) / 0.28, 0.0, 1.0);
    float angT = u.tailWave.z + u.tailWave.w * distFrac * distFrac;
    float ct = cos(angT), st = sin(angT);
    float2 p = tp + float2(relT.x * ct - relT.y * st, relT.x * st + relT.y * ct);
    p.y -= u.tintAlpha.z + u.tintAlpha.w * distFrac * distFrac;

    // Match main body grounded transform + 2.5D tilt
    float2 piv = u.scalePivot.zw;
    float2 rel = (p - piv) * u.scalePivot.xy;
    float ba = u.rigidTransform.z;
    float cb = cos(ba), sb = sin(ba);
    rel = float2(rel.x * cb - rel.y * sb, rel.x * sb + rel.y * cb) * u.rigidTransform.w;
    p = piv + rel + u.rigidTransform.xy;

    float w = 1.0 - smoothstep(0.20, 0.96, uv.y);
    float zTilt = ((uv.x - 0.5) * u.gazeAndDim.x - (0.55 - uv.y) * u.gazeAndDim.y) * u.gazeAndDim.z * w;
    float persp = 1.0 / clamp(1.0 - zTilt, 0.91, 1.11);
    p = float2(0.5, 0.94) + (p - float2(0.5, 0.94)) * persp;

    TailVSOut out;
    out.position = float4(
        u.viewportRect.x + p.x * u.viewportRect.z,
        u.viewportRect.y + (1.0 - p.y) * u.viewportRect.w,
        0.0, 1.0
    );
    out.uv = charUV;
    return out;
}

fragment float4 petTailLayerFragment(TailVSOut in [[stage_in]],
                                     constant TailLayerUniforms& u [[buffer(0)]],
                                     texture2d<float> texTail [[texture(0)]]) {
    constexpr sampler s(coord::normalized, address::clamp_to_zero,
                        filter::linear, mip_filter::linear, max_anisotropy(4));
    float4 col = texTail.sample(s, in.uv);
    if (col.a < 0.004) discard_fragment();
    float dim = clamp(u.gazeAndDim.w, 0.75, 1.0);
    col.rgb *= dim;
    return col * u.tintAlpha.y;
}
"""

/// Uploads raw unpremultiplied linear RGBA8 rig/depth maps without sRGB gamma or alpha premultiplication corruption.
final class PetRigTextureCache {
    private struct Entry {
        let texture: MTLTexture
        let imageId: ObjectIdentifier
        var lastUsed: CFAbsoluteTime
    }

    private let device: MTLDevice
    private let queue: MTLCommandQueue
    private var cache: [String: Entry] = [:]
    let fallbackNeutral: MTLTexture?

    init(device: MTLDevice, queue: MTLCommandQueue) {
        self.device = device
        self.queue = queue
        // Neutral 1x1 linear RGBA8 fallback: R=0.5 (flat depth), G=0 (no sway), B=0 (no breath), A=0 (unpinned)
        let td = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: 1, height: 1, mipmapped: false)
        td.storageMode = .shared
        td.usage = [.shaderRead]
        if let tex = device.makeTexture(descriptor: td) {
            var px: [UInt8] = [128, 0, 0, 0]
            tex.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, withBytes: &px, bytesPerRow: 4)
            fallbackNeutral = tex
        } else {
            fallbackNeutral = nil
        }
    }

    func releaseAll() {
        cache.removeAll(keepingCapacity: false)
    }

    func texture(for key: String, image: CGImage) -> MTLTexture? {
        let now = CFAbsoluteTimeGetCurrent()
        let imgId = ObjectIdentifier(image)
        if var hit = cache[key], hit.imageId == imgId {
            hit.lastUsed = now
            cache[key] = hit
            return hit.texture
        }
        let w = image.width, h = image.height
        guard w > 0, h > 0, w <= 1024, h <= 1024,
              image.bitsPerComponent == 8, image.bitsPerPixel == 32,
              let providerData = image.dataProvider?.data as Data? else { return nil }
        let srcBpr = image.bytesPerRow
        let dstBpr = w * 4
        guard srcBpr >= dstBpr, providerData.count >= srcBpr * h else { return nil }

        let totalBytes = dstBpr * h
        guard let staging = device.makeBuffer(length: totalBytes, options: .storageModeShared) else { return nil }
        let dst = staging.contents().bindMemory(to: UInt8.self, capacity: totalBytes)
        let byteOrder32Little = image.bitmapInfo.contains(.byteOrder32Little)
        let alphaFirst = (image.alphaInfo == .first || image.alphaInfo == .premultipliedFirst || image.alphaInfo == .noneSkipFirst)

        providerData.withUnsafeBytes { raw in
            guard let src = raw.baseAddress?.assumingMemoryBound(to: UInt8.self) else { return }
            if !byteOrder32Little && !alphaFirst && srcBpr == dstBpr {
                memcpy(dst, src, totalBytes)
                return
            }
            for y in 0..<h {
                let sRow = src + y * srcBpr
                let dRow = dst + y * dstBpr
                if !byteOrder32Little && !alphaFirst {
                    memcpy(dRow, sRow, dstBpr)
                } else {
                    for x in 0..<w {
                        let so = x * 4, doff = x * 4
                        if byteOrder32Little && alphaFirst {
                            // BGRA -> RGBA
                            dRow[doff]     = sRow[so + 2]
                            dRow[doff + 1] = sRow[so + 1]
                            dRow[doff + 2] = sRow[so]
                            dRow[doff + 3] = sRow[so + 3]
                        } else if !byteOrder32Little && alphaFirst {
                            // ARGB -> RGBA
                            dRow[doff]     = sRow[so + 1]
                            dRow[doff + 1] = sRow[so + 2]
                            dRow[doff + 2] = sRow[so + 3]
                            dRow[doff + 3] = sRow[so]
                        } else {
                            // ABGR -> RGBA
                            dRow[doff]     = sRow[so + 3]
                            dRow[doff + 1] = sRow[so + 2]
                            dRow[doff + 2] = sRow[so + 1]
                            dRow[doff + 3] = sRow[so]
                        }
                    }
                }
            }
        }

        let td = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: w, height: h, mipmapped: false)
        td.storageMode = .private
        td.usage = [.shaderRead]
        guard let tex = device.makeTexture(descriptor: td),
              let cmd = queue.makeCommandBuffer(),
              let blit = cmd.makeBlitCommandEncoder() else { return nil }
        blit.copy(
            from: staging, sourceOffset: 0, sourceBytesPerRow: dstBpr,
            sourceBytesPerImage: totalBytes, sourceSize: MTLSize(width: w, height: h, depth: 1),
            to: tex, destinationSlice: 0, destinationLevel: 0, destinationOrigin: MTLOrigin(x: 0, y: 0, z: 0)
        )
        blit.endEncoding()
        cmd.commit()

        if cache.count >= 8, let victim = cache.min(by: { $0.value.lastUsed < $1.value.lastUsed })?.key {
            cache.removeValue(forKey: victim)
        }
        cache[key] = Entry(texture: tex, imageId: imgId, lastUsed: now)
        return tex
    }
}

/// Analytical Spring1D temporal solver for TARS's 4 independent titanium slabs (eliminates 1-frame snaps across states!).
final class PetTarsSlabSpringState {
    struct SlabSprings {
        var pitchX: Spring1D
        var yawY: Spring1D
        var rollZ: Spring1D
        var dx: Spring1D
        var dy: Spring1D
        var dz: Spring1D

        init(omega: Float, zeta: Float, initDz: Float) {
            pitchX = Spring1D(omega: omega, zeta: zeta)
            yawY = Spring1D(omega: omega, zeta: zeta)
            rollZ = Spring1D(omega: omega, zeta: zeta)
            dx = Spring1D(omega: omega, zeta: zeta)
            dy = Spring1D(omega: omega, zeta: zeta)
            dz = Spring1D(value: initDz, target: initDz, omega: omega, zeta: zeta)
        }

        mutating func step(pitch: Float, yaw: Float, roll: Float, tx: Float, ty: Float, tz: Float, dt: Float) {
            pitchX.target = pitch; yawY.target = yaw; rollZ.target = roll
            dx.target = tx; dy.target = ty; dz.target = tz
            pitchX.step(dt: dt); yawY.step(dt: dt); rollZ.step(dt: dt)
            dx.step(dt: dt); dy.step(dt: dt); dz.step(dt: dt)
        }

        mutating func snap(dzVal: Float) {
            pitchX.snap(to: 0); yawY.snap(to: 0); rollZ.snap(to: 0)
            dx.snap(to: 0); dy.snap(to: 0); dz.snap(to: dzVal)
        }

        var isSettled: Bool {
            pitchX.isSettled && yawY.isSettled && rollZ.isSettled && dx.isSettled && dy.isSettled && dz.isSettled
        }
    }

    var slabs: [SlabSprings]
    var pivotY = Spring1D(value: 0.49, target: 0.49, omega: 14.0, zeta: 0.80)
    var lastMaxExtraWidth: Float = 0

    init() {
        slabs = [
            SlabSprings(omega: 15.2, zeta: 0.72, initDz: -0.008),
            SlabSprings(omega: 14.0, zeta: 0.78, initDz: 0.016),
            SlabSprings(omega: 14.0, zeta: 0.78, initDz: 0.016),
            SlabSprings(omega: 15.2, zeta: 0.72, initDz: -0.008),
        ]
    }

    func reset() {
        for i in 0..<4 { slabs[i].snap(dzVal: (i == 1 || i == 2) ? 0.016 : -0.008) }
        pivotY.snap(to: 0.49)
        lastMaxExtraWidth = 0
    }

    func impulseSlab(_ idx: Int, dPitch: Float = 0, dYaw: Float = 0, dRoll: Float = 0, dY: Float = 0) {
        guard idx >= 0 && idx < slabs.count else { return }
        if dPitch.isFinite { slabs[idx].pitchX.impulse(dPitch) }
        if dYaw.isFinite { slabs[idx].yawY.impulse(dYaw) }
        if dRoll.isFinite { slabs[idx].rollZ.impulse(dRoll) }
        if dY.isFinite { slabs[idx].dy.impulse(dY) }
    }

    func isSettling() -> Bool {
        if !pivotY.isSettled { return true }
        for s in slabs where !s.isSettled { return true }
        return false
    }
}

// For a side chase, each planted foot cancels half a cycle of panel travel.
// At the camera the same hinge pitches forward over a stationary support.
// Solve after spring dynamics so contact is independent of frame rate.
struct PetTarsWalk {
    let amount: Float
    private let leftSwing: Bool
    private let front: Bool
    private let pitch: Float
    private let stanceX: Float
    private let swingX: Float
    private let lift: Float
    private let transfer: Float
    private let endurance: Bool

    // Authentic Interstellar 2+2 Crutch-Stride kinematics:
    // Phase A (0 <= p < 1): Outer crutches {0, 3} plant solidly and vault the inner core {1, 2} forward between them.
    // Phase B (1 <= p < 2): Inner core {1, 2} plants firmly while outer crutches {0, 3} lift clear, swing forward, and re-plant.
    private let outerSwing: Bool
    private let outerPitch: Float
    private let innerPitch: Float
    private let outerLift: Float
    private let innerLift: Float
    private let outerSplay: Float
    private let vaultArc: Float
    private let outerDz: Float
    private let innerDz: Float

    init(phase: Float, direction: Float, amount: Float, endurance: Bool) {
        self.amount = amount.isFinite ? min(1, max(0, amount)) : 0
        self.endurance = endurance
        front = direction == 0
        let cycle = phase.isFinite ? phase / (2 * .pi) : 0
        let p = 2 * (cycle - floor(cycle))
        leftSwing = p < 1
        outerSwing = p >= 1
        let t = p - floor(p)
        let halfStride = Float(PetGaitClock.stride("tars") * 0.5)
        let travel = halfStride * (direction.isFinite ? min(1, max(-1, direction)) : 0)
        stanceX = travel * (0.5 - t)
        let forward = t * t * t * (10 + t * (-15 + t * 6))
        swingX = travel * (2 * forward - 0.5 - t)
        let arc = sin(.pi * t)
        let raised = arc * arc
        // Symmetric C1-continuous cosine sweep across both halves (zero handoff pop at p = 0, 1, 2):
        // At t=0: sweep=-1; at t=1: sweep=+1.
        let sweep = -cos(.pi * t)
        let outerAmp: Float = 0.38
        let innerAmp: Float = 0.22
        let outerDzAmp: Float = 0.030
        let innerDzAmp: Float = 0.022
        if outerSwing {
            // Phase B: Inner core {1, 2} planted solidly on ground; outer crutches {0, 3} lift, splay cleanly, and swing forward.
            outerPitch = sweep * outerAmp
            innerPitch = -sweep * innerAmp
            outerLift = 0.092 * raised
            innerLift = 0
            outerSplay = 0.052 * raised
            vaultArc = 0
            outerDz = outerDzAmp * sweep
            innerDz = 0.012 - innerDzAmp * sweep
        } else {
            // Phase A: Outer crutches {0, 3} planted solidly on ground; inner core {1, 2} vaults upward & swings forward through them.
            outerPitch = -sweep * outerAmp
            innerPitch = sweep * innerAmp
            outerLift = 0
            innerLift = 0.072 * raised
            outerSplay = 0
            vaultArc = 0.044 * raised
            outerDz = -outerDzAmp * sweep
            innerDz = 0.012 + innerDzAmp * sweep
        }
        pitch = outerPitch
        lift = max(outerLift, innerLift)
        transfer = (outerSwing ? 1 : -1) * (front ? 0.005 : 0.010) * raised
    }

    // Project the opaque foot contour, not the padded texture rectangle.
    // Coordinates are (x from slab center, y from image top) in master pixels.
    private func soleY(left: Bool, sine: Float, cosine: Float) -> Float {
        func y(_ x: Float, _ v: Float) -> Float { (x * sine + v * cosine) / 640 }
        if endurance {
            return left ? max(y(-22, 599), y(-3, 599), y(42, 596))
                        : max(y(-26, 585), y(-6, 584), y(32, 581))
        }
        return left ? max(y(-31, 592), y(41, 591)) : max(y(-42, 590), y(38, 589))
    }

    func apply(to slab: inout PetTarsSlabUniforms) {
        guard amount > 0 else { return }
        let index = Int(slab.styleParams.z)
        let rotation: SIMD4<Float>
        let offset: SIMD4<Float>
        let depth = slab.offsetDepth.w
        let hinge: Float = 0.50
        if index == 1 || index == 2 {
            // Inner core pair {1, 2} stays coplanar (zero OLED split!) and vaults cleanly between outer crutches.
            let sole: Float = 590
            let bottom = sole / 640 - hinge
            let tilt = innerPitch
            let z = innerDz + bottom * sin(tilt) + depth * cos(tilt)
            let projected = (bottom * cos(tilt) - depth * sin(tilt)) / max(0.15, 1 - 0.62 * z)
            let footY: Float = 0.944 - innerLift - vaultArc
            let dy = footY - hinge - projected
            let xOff = front ? transfer : (outerSwing ? stanceX : swingX)
            rotation = .init(tilt, 0, 0, hinge)
            offset = .init(xOff, dy, innerDz, depth)
        } else {
            let left = index == 0
            let sideSign: Float = left ? -1 : 1
            let footX = outerSwing ? swingX : stanceX
            let footY: Float = 0.944 - outerLift
            let sole: Float = endurance ? (left ? 598 : 583) : (left ? 591 : 588)
            let reach = sole / 640 - hinge
            let sinRoll = max(-0.45, min(0.45, (transfer - footX) / reach))
            let roll = asin(sinRoll) + sideSign * outerSplay
            let cosRoll = cos(roll)
            let tilt = outerPitch
            let bottom = soleY(left: left, sine: sin(roll), cosine: cosRoll) - hinge * cosRoll
            let z = outerDz + bottom * sin(tilt) + depth * cos(tilt)
            let projected = (bottom * cos(tilt) - depth * sin(tilt)) / max(0.15, 1 - 0.62 * z)
            let dy = footY - hinge - projected
            rotation = .init(tilt, sideSign * outerSplay * 0.45, roll, hinge)
            offset = .init(transfer + sideSign * outerSplay * 0.14, dy, outerDz, depth)
        }
        let rest = 1 - amount
        slab.rotAndPivot = slab.rotAndPivot * rest + rotation * amount
        slab.offsetDepth = slab.offsetDepth * rest + offset * amount
        slab.globalRigid.x *= rest
        if !front { slab.globalRigid.y *= rest }
        slab.globalRigid.z *= rest
    }
}

/// Computes CPU back-to-front Z-sorted 3D kinematic uniforms for TARS's 4 independent brushed-titanium slabs.
enum PetTarsArticulator {
    // Bound the combined output, including spring overshoot, without a hard
    // stop when a salute, shake and the outer-panel flourish overlap.
    static func hingeAngle(_ value: Float, limit: Float) -> Float {
        guard value.isFinite else { return 0 }
        let knee = limit * 0.72
        if abs(value) <= knee { return value }
        let span = limit - knee
        let bounded = knee + span * tanh((abs(value) - knee) / span)
        return value < 0 ? -bounded : bounded
    }

    // Anchor the outer bevels to the opaque columns of each 640 px texture.
    // Extruding from transparent padding leaves a detached line during yaw.
    static let slabBoundsIdle: [(u0: Float, u1: Float)] = [
        (149.0 / 640.0, 0.364), // Slab 0: outer left
        (0.364, 0.498), // Slab 1: inner left (OLED left half)
        (0.498, 0.634), // Slab 2: inner right (OLED right half + Cue Light)
        (0.634, 490.0 / 640.0), // Slab 3: outer right
    ]

    static let slabBoundsEndurance: [(u0: Float, u1: Float)] = [
        (148.0 / 640.0, 0.383), // Slab 0: outer left
        (0.383, 0.520), // Slab 1: inner left
        (0.520, 0.648), // Slab 2: inner right
        (0.648, 492.0 / 640.0), // Slab 3: outer right
    ]

    static func buildSortedSlabs(
        params: PetMetalDrawParams,
        viewportRect: SIMD4<Float>,
        isWalking: Bool,
        isHappyBurst: Bool,
        isWorking: Bool,
        springState: PetTarsSlabSpringState? = nil,
        dt: Float = 0.016,
        flowEnergy: Float = 0,
        flowBeatSign: Float = 1,
        saluteProgress: Float = 0,
        windmillProgress: Float = 0
    ) -> [PetTarsSlabUniforms] {
        let bounds = (params.poseKey == "endurance") ? slabBoundsEndurance : slabBoundsIdle
        let walk = PetTarsWalk(phase: params.slabStepPhase, direction: params.walkDirection,
                               amount: params.isDragging ? 0 : params.walkAmount, endurance: params.poseKey == "endurance")
        let phase = isWalking || walk.amount > 0 ? params.breathPhase * 0.9 : params.slabStepPhase
        let env = params.breathEnv
        let gazeYaw = params.gazeX * 0.14
        let gazePitch = params.gazeY * 0.065
        let halfThick: Float = 0.022
        let tr = params.tarsReaction
        let dizzy = tr.dizzyIntensity
        let sqHold = tr.squeezeHold

        var targetPivotY: Float = params.isDragging ? 0.24 : (isHappyBurst || windmillProgress > 0.01 ? 0.52 : 0.49)
        if let ss = springState {
            ss.pivotY.target = targetPivotY
            ss.pivotY.step(dt: dt)
            targetPivotY = ss.pivotY.value
        }

        var items: [(zOrder: Float, uniform: PetTarsSlabUniforms)] = []
        items.reserveCapacity(4)
        var maxExtraW: Float = 0

        for i in 0..<4 {
            let b = bounds[i]
            let isInner = (i == 1 || i == 2)
            let phaseIndex: Float = isInner ? 1.5 : Float(i)
            let sideSign: Float = (i < 2) ? -1.0 : 1.0

            var pitchX: Float = gazePitch
            var yawY: Float = gazeYaw * (isInner ? 1.08 : 0.85) // Inner core subtle parallax lead
            var rollZ: Float = 0.0
            var dx: Float = 0.0
            var dy: Float = 0.0
            var dz: Float = isInner ? 0.016 : -0.008
            var effOledState = params.oledState
            var effCuePulse = params.oledCuePulse

            if tr.oledPing > 0.02 {
                effCuePulse = max(effCuePulse, 0.72 + 0.28 * sin(params.timeSec * 14.0))
                if isInner { dz += 0.012 * tr.oledPing; pitchX -= 0.04 * tr.oledPing }
            }
            if i == 0 && tr.slabImpulseL > 0.01 {
                pitchX += 0.18 * tr.slabImpulseL; yawY -= 0.14 * tr.slabImpulseL; dz += 0.020 * tr.slabImpulseL
            }
            if i == 3 && tr.slabImpulseR > 0.01 {
                pitchX += 0.18 * tr.slabImpulseR; yawY += 0.14 * tr.slabImpulseR; dz += 0.020 * tr.slabImpulseR
            }
            if flowEnergy > 0.02 {
                if !isInner {
                    pitchX += flowBeatSign * sideSign * 0.042 * flowEnergy
                    dy -= 0.005 * flowEnergy
                } else {
                    effCuePulse = max(effCuePulse, 0.55 * flowEnergy)
                }
            }
            if saluteProgress > 0.01 && saluteProgress < 0.99 {
                let sEnv = sin(saluteProgress * .pi)
                if i == 3 {
                    pitchX += 0.22 * sEnv; dy -= 0.016 * sEnv; dz += 0.014 * sEnv
                }
                if isInner { effCuePulse = max(effCuePulse, 0.90 * sEnv) }
            }
            if windmillProgress > 0.005 && windmillProgress < 0.995 && isInner {
                effCuePulse = max(effCuePulse, 0.95 * sin(windmillProgress * .pi))
            }
            if sqHold > 0.02 {
                if !isInner { dx -= sideSign * 0.012 * sqHold; yawY -= sideSign * 0.085 * sqHold }
                else { dy += 0.006 * sqHold; effCuePulse = max(effCuePulse, 0.85 * sqHold) }
            }
            if abs(tr.scrollTilt) > 0.01 {
                if !isInner { pitchX += tr.scrollTilt * sideSign * 0.11; dy -= tr.scrollTilt * 0.008 }
                else { effCuePulse = max(effCuePulse, 0.78) }
            }
            if tr.dominoProgress > 0.005 && tr.dominoProgress < 0.995 {
                let dPhase = tr.dominoProgress * 1.6 - phaseIndex * 0.18
                if dPhase > 0 && dPhase < 1 {
                    let w = sin(dPhase * .pi)
                    dy -= 0.016 * w; pitchX += 0.09 * w
                }
            }
            if dizzy > 0.02 {
                let jitter = sin(params.timeSec * 11.5 + phaseIndex * 1.1) * dizzy
                rollZ += jitter * 0.065; pitchX += cos(params.timeSec * 9.5 + phaseIndex) * 0.07 * dizzy
                effOledState = 2.0
            } else if tr.dizzyRecoverProgress > 0.01 && tr.dizzyRecoverProgress < 0.99 {
                let sweep = sin(tr.dizzyRecoverProgress * .pi)
                if !isInner { rollZ += sideSign * 0.06 * sweep; dy -= 0.010 * sweep }
                effCuePulse = max(effCuePulse, 0.95 * sweep)
            }

            if params.isDragging {
                let dangle = sin(params.timeSec * 4.4 + sideSign * 0.6) * 0.045
                if !isInner { rollZ += sideSign * 0.055 + params.angleRad * 0.28 + dangle; dy += 0.014 }
                else { pitchX += 0.045 }
            } else if isHappyBurst {
                let flourish = sin(params.timeSec * 3.8) * 0.5 + 0.5
                if !isInner {
                    rollZ += sideSign * (0.16 + 0.08 * flourish)
                    pitchX += sideSign * 0.07 * sin(params.timeSec * 4.2)
                    dx += sideSign * 0.022 * (0.6 + 0.4 * flourish)
                    dy -= 0.022 * (0.6 + 0.4 * flourish)
                } else {
                    dy -= 0.014 * flourish; dz += 0.010 * flourish
                }
            } else if params.effectiveMood == "error" {
                let alert = sin(params.timeSec * 4.2) * env
                if !isInner { rollZ += sideSign * 0.045 * alert; pitchX += alert * 0.035 }
                else { yawY += alert * 0.055 }
            } else if params.effectiveMood == "waiting" {
                let beckon = max(0.0, sin(params.timeSec * 1.9)) * env
                if !isInner { dy -= 0.009 * beckon; yawY += sideSign * (0.045 + 0.035 * beckon); rollZ += sideSign * 0.032 * beckon }
                else { pitchX += 0.035 * env }
            } else if isWorking {
                let cal = sin(phase * 1.15) * env
                let scan = sin(phase * 0.55) * env
                if !isInner { dy += cal * 0.011 * sideSign; pitchX += cal * 0.048 * sideSign; yawY += sideSign * 0.030 * scan }
                else { dy -= abs(cal) * 0.0045; yawY += scan * 0.045 }
            } else {
                let calm = sin(phase * 0.78) * env
                let shift = sin(phase * 0.42) * env
                dy += (isInner ? -0.0040 : 0.0065) * calm
                if !isInner { yawY += sideSign * (0.038 * calm + 0.025 * shift); pitchX += sideSign * 0.024 * shift }
                else { yawY += 0.030 * shift }
            }

            let fDx: Float, fDy: Float, fDz: Float
            if let ss = springState {
                ss.slabs[i].step(pitch: pitchX, yaw: yawY, roll: rollZ, tx: dx, ty: dy, tz: dz, dt: dt)
                pitchX = ss.slabs[i].pitchX.value
                yawY = ss.slabs[i].yawY.value
                rollZ = ss.slabs[i].rollZ.value
                fDx = ss.slabs[i].dx.value
                fDy = ss.slabs[i].dy.value
                fDz = ss.slabs[i].dz.value
            } else {
                fDx = dx; fDy = dy; fDz = dz
            }
            var fPitch = hingeAngle(pitchX, limit: 0.26)
            let fYaw = hingeAngle(yawY, limit: 0.22)
            var fRoll = hingeAngle(rollZ, limit: isInner ? 0.065 : 0.20)
            var outDx = fDx, outDy = fDy, outDz = fDz
            var outPivotY = targetPivotY
            var outScale = params.uniformScale
            var pinwheelMix: Float = 0.0
            // Iconic Miller's Planet 360-degree Pinwheel / 8-Spoke Asterisk Cartwheel Roll!
            if windmillProgress > 0.005 && windmillProgress < 0.995 {
                func smoothstep(_ a: Float, _ b: Float, _ x: Float) -> Float {
                    let t = min(1, max(0, (x - a) / (b - a)))
                    return t * t * (3 - 2 * t)
                }
                let pEnv = smoothstep(0.0, 0.18, windmillProgress) * (1.0 - smoothstep(0.82, 1.0, windmillProgress))
                // Eased monotonic 0 -> 4pi spin (exact 0 mod 2pi at endpoints; zero backwards whip-rewind!).
                let spin = windmillProgress * windmillProgress * (3.0 - 2.0 * windmillProgress) * .pi * 4.0
                let origCx = 0.5 * (b.u0 + b.u1)
                let spokeAngle = spin + Float(i) * (.pi * 0.25) * pEnv
                let rem = spokeAngle.truncatingRemainder(dividingBy: .pi * 0.25)
                let cycloid = 1.0 - cos(rem - .pi * 0.125)
                pinwheelMix = pEnv
                fRoll = fRoll * (1.0 - pEnv) + spokeAngle
                fPitch = fPitch * (1.0 - pEnv)
                outDx = outDx * (1.0 - pEnv) + (0.50 - origCx) * pEnv
                outDy = outDy * (1.0 - pEnv) - (0.042 * cycloid + 0.026) * pEnv
                outDz = outDz * (1.0 - pEnv) + (Float(i) - 1.5) * 0.018 * pEnv
                outPivotY = outPivotY * (1.0 - pEnv) + 0.485 * pEnv
                outScale *= (1.0 - 0.14 * pEnv)
            }
            var u = PetTarsSlabUniforms(
                viewportRect: viewportRect,
                slabUV: SIMD4<Float>(b.u0, b.u1, 0.024, 0.946),
                rotAndPivot: SIMD4<Float>(fPitch, fYaw, fRoll, outPivotY),
                offsetDepth: SIMD4<Float>(outDx, outDy, outDz, halfThick),
                globalRigid: SIMD4<Float>(params.dxNorm, params.dyNorm, params.angleRad, outScale),
                oledParams: SIMD4<Float>(effOledState, params.oledHumorNorm, effCuePulse, params.timeSec),
                styleParams: SIMD4<Float>(params.sleepDim, params.baseAlpha, Float(i), pinwheelMix),
                rimParams: SIMD4<Float>(params.rimRGB.x, params.rimRGB.y, params.rimRGB.z, params.rimIntensity)
            )
            walk.apply(to: &u)
            if !isInner || windmillProgress > 0.01 {
                let arm = max(u.rotAndPivot.w - u.slabUV.z, u.slabUV.w - u.rotAndPivot.w)
                maxExtraW = max(maxExtraW, abs(u.offsetDepth.x) + abs(sin(u.rotAndPivot.z)) * arm)
            }
            let centerX = 0.5 * (b.u0 + b.u1) - 0.5
            let zOrder = u.offsetDepth.z - centerX * sin(u.rotAndPivot.y)
            items.append((zOrder: zOrder, uniform: u))
        }

        springState?.lastMaxExtraWidth = min(0.24, maxExtraW)
        items.sort { $0.zOrder < $1.zOrder }
        return items.map { $0.uniform }
    }
}
