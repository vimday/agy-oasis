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

enum PetMetalDrawOutcome {
    case rendered
    case drawableTimeout
    case unavailable
}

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
        layer.allowsNextDrawableTimeout = true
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
    func renderHologram(frame: PetHologramFrame, viewBounds: CGRect, spriteRect: CGRect) -> PetMetalDrawOutcome {
        guard let hologramPipeline else { return .unavailable }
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

    private func profile(for character: String, poseKey: String = "") -> (mode: Float, breathAmp: Float, persp: Float, secondary: Float, splitV: Float) {
        switch character {
        case "golden": return (1.0, 0.85, 0.044, 0.85, 0.425)
        case "whale":  return (2.0, 0.80, 0.052, 0.88, poseKey.hasSuffix("/chibi") ? 0.391 : 0.203)
        case "joi":    return (3.0, 0.52, 0.055, 0.72, 0.112)
        case "rocky":  return (4.0, 0.65, 0.036, 0.75, 0.500)
        case "tars":   return (5.0, 0.60, 0.042, 0.00, 0.500)
        case "claude": return (6.0, 0.78, 0.048, 0.82, 0.194)
        case "gemini", "chatgpt": return (6.0, 0.78, 0.048, 0.82, 0.203)
        case "grok":   return (6.0, 0.78, 0.048, 0.82, 0.181)
        default:       return (0.0, 0.88, 0.046, 0.90, 0.405)
        }
    }

    @discardableResult
    func render(params: PetMetalDrawParams, viewBounds: CGRect, spriteRect: CGRect) -> PetMetalDrawOutcome {
        guard let spritePipeline, let shadowPipeline,
              viewBounds.width >= 4, viewBounds.height >= 4,
              let texA = textureFor(key: params.primaryKey, image: params.primaryImage, isAtlas: params.isAtlas),
              let fallbackRig = rigCache.fallbackNeutral else { return .unavailable }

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

        guard let drawable = metalLayer.nextDrawable() else { return .drawableTimeout }
        guard let cmd = queue.makeCommandBuffer() else { return .unavailable }

        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = drawable.texture
        pass.colorAttachments[0].loadAction = .clear
        pass.colorAttachments[0].storeAction = .store
        pass.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)

        guard let enc = cmd.makeRenderCommandEncoder(descriptor: pass) else { return .unavailable }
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
            return .rendered
        }

        let prof = profile(for: params.character, poseKey: params.primaryKey)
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
                if let base = bytes.baseAddress, bytes.count > 0 {
                    enc.setFragmentBytes(base, length: bytes.count, index: 1)
                }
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
        return .rendered
    }
}
