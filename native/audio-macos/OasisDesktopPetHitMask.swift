import AppKit
import CoreGraphics
import Foundation
import simd

// OasisDesktopPetHitMask.swift
// Pixel-exact visual silhouette hit-testing + self-verifying dynamic macOS WindowServer click-through.
// - Samples actual rendered sprite alpha (128x128 for HD sprites, 256x256 for atlases) with exact
//   inverse rigid/flip/atlas transform and 1-cell (~1pt) outline dilation so clickable & hoverable
//   regions match the visible character, visible pill capsule, and visible satellite dots.
// - Toggles `NSPanel.ignoresMouseEvents` dynamically via zero-idle global+local mouse-move monitors
//   (no Accessibility permission required for mouse movement; self-verifies on first global event,
//   never breaks if a locked-down environment ever blocks global monitoring).

enum PetHitTarget {
    case none
    case satellite(DesktopPetSatellite)
    case pill(CGRect)
    case character(u: Double, v: Double)

    var isInteractive: Bool {
        if case .none = self { return false }
        return true
    }
}

struct PetAlphaHitMask {
    let dim: Int
    let bits: [UInt8]       // row-major [row * dim + col], row 0 = image top (v = 0), col 0 = left (u = 0)
    let uvBounds: CGRect    // tight opaque bounding box in top-left normalized UV [0..1]x[0..1]
    var lastUsedAt: CFAbsoluteTime

    func hit(u: Double, v: Double, atlasRect: SIMD4<Float> = SIMD4<Float>(0, 0, 1, 1)) -> Bool {
        guard u >= 0.0, u <= 1.0, v >= 0.0, v <= 1.0, dim > 0 else { return false }
        let au = Double(atlasRect.x) + u * Double(atlasRect.z)
        let av = Double(atlasRect.y) + v * Double(atlasRect.w)
        guard au >= 0.0, au <= 1.0, av >= 0.0, av <= 1.0 else { return false }
        let col = min(dim - 1, max(0, Int(floor(au * Double(dim)))))
        let row = min(dim - 1, max(0, Int(floor(av * Double(dim)))))
        return bits[row * dim + col] != 0
    }

    func uvBoundsForAtlas(_ rect: SIMD4<Float>) -> CGRect {
        guard rect.z > 0.001, rect.w > 0.001, dim > 0 else { return uvBounds }
        if rect.x <= 0.0001 && rect.y <= 0.0001 && rect.z >= 0.9999 && rect.w >= 0.9999 {
            return uvBounds
        }
        let c0 = max(0, Int(floor(Double(rect.x) * Double(dim))))
        let c1 = min(dim - 1, Int(ceil(Double(rect.x + rect.z) * Double(dim))) - 1)
        let r0 = max(0, Int(floor(Double(rect.y) * Double(dim))))
        let r1 = min(dim - 1, Int(ceil(Double(rect.y + rect.w) * Double(dim))) - 1)
        guard c0 <= c1, r0 <= r1 else { return CGRect(x: 0.15, y: 0.10, width: 0.70, height: 0.85) }
        var minC = c1, maxC = c0, minR = r1, maxR = r0
        var found = false
        for r in r0...r1 {
            let base = r * dim
            for c in c0...c1 where bits[base + c] != 0 {
                if c < minC { minC = c }
                if c > maxC { maxC = c }
                if r < minR { minR = r }
                if r > maxR { maxR = r }
                found = true
            }
        }
        guard found else { return CGRect(x: 0.15, y: 0.10, width: 0.70, height: 0.85) }
        let invW = 1.0 / Double(rect.z)
        let invH = 1.0 / Double(rect.w)
        let uMin = max(0.0, min(1.0, (Double(minC) / Double(dim) - Double(rect.x)) * invW))
        let uMax = max(uMin, min(1.0, (Double(maxC + 1) / Double(dim) - Double(rect.x)) * invW))
        let vMin = max(0.0, min(1.0, (Double(minR) / Double(dim) - Double(rect.y)) * invH))
        let vMax = max(vMin, min(1.0, (Double(maxR + 1) / Double(dim) - Double(rect.y)) * invH))
        return CGRect(x: uMin, y: vMin, width: max(0.04, uMax - uMin), height: max(0.04, vMax - vMin))
    }
}

enum PetAlphaHitMaskCache {
    private struct CacheKey: Hashable {
        let assetKey: String
        let imageId: ObjectIdentifier
        let width: Int
        let height: Int
    }

    private static var cache: [CacheKey: PetAlphaHitMask] = [:]
    private static let maxEntries = 44
    private static let alphaThreshold: UInt8 = 20

    static func releaseAll() {
        cache.removeAll(keepingCapacity: false)
    }

    static func mask(for image: CGImage, assetKey: String = "") -> PetAlphaHitMask? {
        let key = CacheKey(assetKey: assetKey, imageId: ObjectIdentifier(image), width: image.width, height: image.height)
        let now = CFAbsoluteTimeGetCurrent()
        if var existing = cache[key] {
            existing.lastUsedAt = now
            cache[key] = existing
            return existing
        }
        guard let built = buildMask(for: image, now: now) else { return nil }
        if cache.count >= maxEntries,
           let victim = cache.min(by: { $0.value.lastUsedAt < $1.value.lastUsedAt })?.key {
            cache.removeValue(forKey: victim)
        }
        cache[key] = built
        return built
    }

    private static func buildMask(for image: CGImage, now: CFAbsoluteTime) -> PetAlphaHitMask? {
        let w = image.width, h = image.height
        guard w > 0, h > 0 else { return nil }
        let dim = (w > 640 || h > 640) ? 256 : 128
        var rgba = [UInt8](repeating: 0, count: dim * dim * 4)
        let drew: Bool = rgba.withUnsafeMutableBytes { buf in
            guard let ptr = buf.baseAddress,
                  let ctx = CGContext(
                      data: ptr,
                      width: dim,
                      height: dim,
                      bitsPerComponent: 8,
                      bytesPerRow: dim * 4,
                      space: petRgbSpace,
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
                  ) else { return false }
            ctx.clear(CGRect(x: 0, y: 0, width: dim, height: dim))
            ctx.interpolationQuality = .medium
            ctx.draw(image, in: CGRect(x: 0, y: 0, width: dim, height: dim))
            return true
        }
        guard drew else { return nil }

        // Threshold + 1-cell 3x3 morphological dilation (~0.8-1.4pt hairline forgiveness on thin outlines/limbs)
        var dilated = [UInt8](repeating: 0, count: dim * dim)
        var minC = dim, maxC = -1, minR = dim, maxR = -1
        for r in 0..<dim {
            let rowOff = r * dim
            for c in 0..<dim where rgba[(rowOff + c) * 4 + 3] >= alphaThreshold {
                if c < minC { minC = c }
                if c > maxC { maxC = c }
                if r < minR { minR = r }
                if r > maxR { maxR = r }
                let rLo = max(0, r - 1), rHi = min(dim - 1, r + 1)
                let cLo = max(0, c - 1), cHi = min(dim - 1, c + 1)
                for rr in rLo...rHi {
                    let off = rr * dim
                    for cc in cLo...cHi {
                        dilated[off + cc] = 1
                    }
                }
            }
        }
        let uvBounds: CGRect
        if maxC >= minC && maxR >= minR {
            let u0 = Double(minC) / Double(dim)
            let v0 = Double(minR) / Double(dim)
            let u1 = Double(maxC + 1) / Double(dim)
            let v1 = Double(maxR + 1) / Double(dim)
            uvBounds = CGRect(x: u0, y: v0, width: max(0.04, u1 - u0), height: max(0.04, v1 - v0))
        } else {
            uvBounds = CGRect(x: 0.20, y: 0.15, width: 0.60, height: 0.75)
        }
        return PetAlphaHitMask(dim: dim, bits: dilated, uvBounds: uvBounds, lastUsedAt: now)
    }

    /// Rounded-capsule SDF hit test matching `PetPillLayer`'s exact rendered rounded rectangle.
    static func roundedRectContains(_ rect: CGRect, point: CGPoint, cornerRadius: CGFloat) -> Bool {
        guard rect.contains(point) else { return false }
        let r = min(cornerRadius, min(rect.width, rect.height) * 0.5)
        guard r > 0.5 else { return true }
        let inner = rect.insetBy(dx: r, dy: r)
        let dx = max(inner.minX - point.x, 0, point.x - inner.maxX)
        let dy = max(inner.minY - point.y, 0, point.y - inner.maxY)
        return (dx * dx + dy * dy) <= (r * r)
    }

    /// Deterministic geometry self-test (verifies Y-orientation, asymmetric silhouette alpha, flipX, atlas UV & capsule SDF).
    static func runSelfTest() -> Bool {
        let w = 64, h = 64
        var rgba = [UInt8](repeating: 0, count: w * h * 4)
        // Paint ONLY top-left quadrant (rows 4..<28, cols 4..<28 in top-down image coords) opaque
        for r in 4..<28 {
            for c in 4..<28 {
                let idx = (r * w + c) * 4
                rgba[idx] = 255; rgba[idx + 1] = 255; rgba[idx + 2] = 255; rgba[idx + 3] = 255
            }
        }
        let img: CGImage? = rgba.withUnsafeMutableBytes { buf in
            guard let ptr = buf.baseAddress,
                  let ctx = CGContext(
                      data: ptr, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                      space: CGColorSpaceCreateDeviceRGB(),
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
                  ) else { return nil }
            return ctx.makeImage()
        }
        guard let cgImg = img, let mask = buildMask(for: cgImg, now: 0) else { return false }
        guard mask.hit(u: 0.25, v: 0.25) else { return false }
        guard !mask.hit(u: 0.75, v: 0.25) else { return false }
        guard !mask.hit(u: 0.25, v: 0.75) else { return false }
        guard !mask.hit(u: 0.75, v: 0.75) else { return false }
        // Verify uvBounds tight around top-left quadrant
        guard mask.uvBounds.minX < 0.12 && mask.uvBounds.maxX < 0.50 else { return false }
        guard mask.uvBounds.minY < 0.12 && mask.uvBounds.maxY < 0.50 else { return false }
        // Verify AppKit Y-up mapping via PetLiveHitGeometry (identity, flipX, transform, atlasRect & tailImage)
        let geo = PetLiveHitGeometry(
            character: "pup", primaryKey: "test/tl", primaryImage: cgImg,
            tailKey: nil, tailImage: nil, tailAngleRad: 0, tailTipBend: 0,
            atlasRect: SIMD4<Float>(0, 0, 1, 1), dxNorm: 0, dyNorm: 0, angleRad: 0,
            scaleX: 1, scaleY: 1, pivotV: 0.94, flipScale: 1, tarsExtraWidth: 0
        )
        let spriteRect = CGRect(x: 50, y: 50, width: 100, height: 100)
        // Top-left in AppKit Y-up is (x = 50+25 = 75, y = 150-25 = 125)
        guard geo.hitCharacterUV(localPoint: CGPoint(x: 75, y: 125), spriteRect: spriteRect) != nil else { return false }
        // Bottom-left in AppKit Y-up is (x = 75, y = 75) -> transparent!
        guard geo.hitCharacterUV(localPoint: CGPoint(x: 75, y: 75), spriteRect: spriteRect) == nil else { return false }
        // Horizontal flipX (-1): opaque top-left now mirrors to top-right (x = 125, y = 125)
        let geoFlip = PetLiveHitGeometry(
            character: "pup", primaryKey: "test/tl", primaryImage: cgImg,
            tailKey: nil, tailImage: nil, tailAngleRad: 0, tailTipBend: 0,
            atlasRect: SIMD4<Float>(0, 0, 1, 1), dxNorm: 0.10, dyNorm: 0, angleRad: 0,
            scaleX: 1, scaleY: 1, pivotV: 0.94, flipScale: -1, tarsExtraWidth: 0
        )
        guard geoFlip.hitCharacterUV(localPoint: CGPoint(x: 135, y: 125), spriteRect: spriteRect) != nil else { return false }
        guard geoFlip.hitCharacterUV(localPoint: CGPoint(x: 75, y: 125), spriteRect: spriteRect) == nil else { return false }
        // Sub-rect atlasRect targeting top-left quadrant (0..0.5, 0..0.5) makes center (0.5, 0.5) hit (0.25, 0.25)
        let geoAtlas = PetLiveHitGeometry(
            character: "custom:t", primaryKey: "test/atlas", primaryImage: cgImg,
            tailKey: nil, tailImage: nil, tailAngleRad: 0, tailTipBend: 0,
            atlasRect: SIMD4<Float>(0.0, 0.0, 0.5, 0.5), dxNorm: 0, dyNorm: 0, angleRad: 0,
            scaleX: 1, scaleY: 1, pivotV: 0.95, flipScale: 1, tarsExtraWidth: 0
        )
        guard geoAtlas.hitCharacterUV(localPoint: CGPoint(x: 100, y: 100), spriteRect: spriteRect) != nil else { return false }
        // Tail image hit test (opaque top-left as tail layer when primary is nil-hit on right)
        let geoTail = PetLiveHitGeometry(
            character: "whale", primaryKey: "test/tl", primaryImage: cgImg,
            tailKey: "test/tail", tailImage: cgImg, tailAngleRad: 0.0, tailTipBend: 0.0,
            atlasRect: SIMD4<Float>(0, 0, 1, 1), dxNorm: 0, dyNorm: 0, angleRad: 0,
            scaleX: 1, scaleY: 1, pivotV: 0.94, flipScale: 1, tarsExtraWidth: 0
        )
        guard geoTail.hitCharacterUV(localPoint: CGPoint(x: 75, y: 125), spriteRect: spriteRect) != nil else { return false }
        // Rounded capsule corner check
        let pill = CGRect(x: 0, y: 0, width: 100, height: 24)
        guard roundedRectContains(pill, point: CGPoint(x: 50, y: 12), cornerRadius: 12) else { return false }
        guard !roundedRectContains(pill, point: CGPoint(x: 1, y: 1), cornerRadius: 12) else { return false }
        return true
    }
}

struct PetLiveHitGeometry {
    let character: String
    let primaryKey: String
    let primaryImage: CGImage?
    let tailKey: String?
    let tailImage: CGImage?
    let tailAngleRad: Float
    let tailTipBend: Float
    let atlasRect: SIMD4<Float>
    let dxNorm: Float
    let dyNorm: Float
    let angleRad: Float
    let scaleX: Float
    let scaleY: Float
    let pivotV: Float
    let flipScale: Float
    let tarsExtraWidth: Float

    static let empty = PetLiveHitGeometry(
        character: "pup", primaryKey: "", primaryImage: nil,
        tailKey: nil, tailImage: nil, tailAngleRad: 0, tailTipBend: 0,
        atlasRect: SIMD4<Float>(0, 0, 1, 1), dxNorm: 0, dyNorm: 0, angleRad: 0,
        scaleX: 1, scaleY: 1, pivotV: 0.94, flipScale: 1, tarsExtraWidth: 0
    )

    /// Exact analytical inverse of `petSoftBodyVertex` rigid transform + pixel-alpha silhouette hit test.
    func hitCharacterUV(localPoint: CGPoint, spriteRect: CGRect) -> (u: Double, v: Double)? {
        guard spriteRect.width > 1, spriteRect.height > 1 else { return nil }
        let px = Double((localPoint.x - spriteRect.minX) / spriteRect.width)
        let py = Double((spriteRect.maxY - localPoint.y) / spriteRect.height)

        let isRigid = (character == "rocky" || character == "tars")
        let flipX = (flipScale < 0)
        let flipWidth = max(0.20, Double(abs(flipScale)))
        let effScaleX = isRigid ? flipWidth : max(0.20, Double(scaleX) * flipWidth)
        let effScaleY = isRigid ? 1.0 : max(0.20, Double(scaleY))
        let pivX = 0.50
        let pivY = Double(max(0.24, min(0.95, pivotV)))

        let rx = px - pivX - Double(dxNorm)
        let ry = py - pivY - Double(dyNorm)
        let ang = -Double(angleRad)
        let ca = cos(ang), sa = sin(ang)
        let rotX = rx * ca - ry * sa
        let rotY = rx * sa + ry * ca

        let uRaw = pivX + rotX / effScaleX
        let vRaw = pivY + rotY / effScaleY
        guard uRaw >= 0.0, uRaw <= 1.0, vRaw >= 0.0, vRaw <= 1.0 else { return nil }
        let u = flipX ? (1.0 - uRaw) : uRaw
        let v = vRaw

        guard let primaryImage, let mask = PetAlphaHitMaskCache.mask(for: primaryImage, assetKey: primaryKey) else {
            let insetX: Double = character == "joi" ? 0.30 : (character == "whale" ? 0.22 : 0.14)
            guard u >= insetX && u <= (1.0 - insetX) && v >= 0.08 && v <= 0.96 else { return nil }
            return (u, v)
        }
        if mask.hit(u: u, v: v, atlasRect: atlasRect) {
            return (u, v)
        }
        // TARS 3D 4-slab splay forgiveness during happy/windmill/drag/slabImpulse (exact outer slab bounds)
        if character == "tars" && tarsExtraWidth > 0.005 {
            let b = mask.uvBounds
            let pad = Double(tarsExtraWidth)
            if u >= Double(b.minX) - pad && u <= Double(b.maxX) + pad && v >= Double(b.minY) - 0.02 && v <= Double(b.maxY) + 0.02 {
                return (u, v)
            }
        }
        // Whale 2-layer split (`body_main` + animated `tail_back` in pre-flip UV space with quadratic tip bend)
        if let tailImage, let tailMask = PetAlphaHitMaskCache.mask(for: tailImage, assetKey: tailKey ?? "whale/tail_back") {
            let pivotTU = 0.515, pivotTV = 0.585
            let tdx = uRaw - pivotTU, tdy = vRaw - pivotTV
            let distFrac = min(1.0, hypot(tdx, tdy) / 0.28)
            let tAng = -(Double(tailAngleRad) + Double(tailTipBend) * distFrac * distFrac)
            let tca = cos(tAng), tsa = sin(tAng)
            let tuRaw = pivotTU + tdx * tca - tdy * tsa
            let tvRaw = pivotTV + tdx * tsa + tdy * tca
            let tu = flipX ? (1.0 - tuRaw) : tuRaw
            if tailMask.hit(u: tu, v: tvRaw) {
                return (u, v)
            }
        }
        return nil
    }

    /// Tight AppKit Y-up bounding rectangle of the actually visible opaque silhouette.
    func visibleCharacterRect(spriteRect: CGRect) -> CGRect {
        guard spriteRect.width > 1, spriteRect.height > 1 else { return spriteRect }
        var uv: CGRect
        if let primaryImage, let mask = PetAlphaHitMaskCache.mask(for: primaryImage, assetKey: primaryKey) {
            uv = mask.uvBoundsForAtlas(atlasRect)
            if let tailImage, let tailMask = PetAlphaHitMaskCache.mask(for: tailImage, assetKey: tailKey ?? "whale/tail_back") {
                uv = uv.union(tailMask.uvBounds)
            }
            if character == "tars" && tarsExtraWidth > 0.005 {
                uv = uv.insetBy(dx: -CGFloat(tarsExtraWidth), dy: 0)
            }
        } else {
            let insetX: CGFloat = character == "joi" ? 0.30 : (character == "whale" ? 0.22 : 0.14)
            uv = CGRect(x: insetX, y: 0.08, width: 1.0 - insetX * 2.0, height: 0.88)
        }
        let uMin = flipScale < 0 ? (1.0 - uv.maxX) : uv.minX
        let x = spriteRect.minX + (uMin + CGFloat(dxNorm)) * spriteRect.width
        let y = spriteRect.maxY - (uv.maxY + CGFloat(dyNorm)) * spriteRect.height
        return CGRect(x: x, y: y, width: uv.width * spriteRect.width, height: uv.height * spriteRect.height)
    }
}

/// Zero-idle, event-driven dynamic WindowServer click-through coordinator.
/// Keeps `NSPanel.ignoresMouseEvents = true` whenever the pointer is over transparent space,
/// external drags are active, or chase mode is running, and flips to `false` only when the
/// cursor is directly over a rendered pixel of the character, visible pill, or satellite dot.
final class PetMousePassthroughController {
    private var globalMonitor: Any?
    private var localMonitor: Any?
    private(set) var globalMonitorVerified = false
    private var isStarted = false

    func start(onMove: @escaping (CGPoint) -> Void) {
        guard !isStarted else { return }
        isStarted = true
        let mask: NSEvent.EventTypeMask = [
            .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged,
            .leftMouseUp, .rightMouseUp
        ]
        globalMonitor = NSEvent.addGlobalMonitorForEvents(matching: mask) { [weak self] _ in
            guard let self else { return }
            if !self.globalMonitorVerified {
                self.globalMonitorVerified = true
            }
            onMove(NSEvent.mouseLocation)
        }
        localMonitor = NSEvent.addLocalMonitorForEvents(matching: mask) { event in
            onMove(NSEvent.mouseLocation)
            return event
        }
    }

    func stop() {
        isStarted = false
        if let gm = globalMonitor { NSEvent.removeMonitor(gm); globalMonitor = nil }
        if let lm = localMonitor { NSEvent.removeMonitor(lm); localMonitor = nil }
    }

    deinit {
        stop()
    }
}

// MARK: - OasisDesktopPetPanel Dynamic Click-Through & Corridor Hover Bridge

extension OasisDesktopPetPanel {
    func setPanelIgnoresMouseEvents(_ ignore: Bool) {
        forceIgnoreMouseEvents = ignore
        if ignore {
            panel?.ignoresMouseEvents = true
            isHovered = false
            fxState.clearHover()
            physicsState.clearHover()
        } else {
            refreshMousePassthroughNow()
        }
    }

    @discardableResult
    func applyPassthroughFlag(for screenPoint: CGPoint) -> (inPanel: Bool, local: CGPoint, target: PetHitTarget, externalDrag: Bool, inPillCorridor: Bool) {
        guard state.effectiveVisible, let panel, panel.isVisible, let canvas else {
            return (false, .zero, .none, false, false)
        }
        if passthrough.globalMonitorVerified {
            canvas.setHoverZoneEnabled(false)
        }
        let buttons = NSEvent.pressedMouseButtons
        if buttons == 0 && canvas.hasActivePointerCapture && !isDraggingPanel {
            canvas.cancelActiveDrag()
            cancelLongPressWorkItem()
        }
        let pointerHeld = isDraggingPanel || canvas.hasActivePointerCapture
        let isRightOrCtrl = ((buttons & 2) != 0) || NSEvent.modifierFlags.contains(.control)
        let externalDrag = ((buttons & 1) != 0) && !isRightOrCtrl && !pointerHeld

        if forceIgnoreMouseEvents {
            if !panel.ignoresMouseEvents { panel.ignoresMouseEvents = true }
            return (false, .zero, .none, externalDrag, false)
        }
        if !panel.frame.contains(screenPoint) {
            let wantIgnore = passthrough.globalMonitorVerified && !pointerHeld
            if panel.ignoresMouseEvents != wantIgnore { panel.ignoresMouseEvents = wantIgnore }
            return (false, .zero, .none, externalDrag, false)
        }
        let winPt = panel.convertPoint(fromScreen: screenPoint)
        let local = canvas.convert(winPt, from: nil)
        let target = canvas.hitTarget(at: local)

        let now = CFAbsoluteTimeGetCurrent()
        // Keep hover telemetry pill reachable across the narrow transparent gap between head and pill
        // while still keeping `panel.ignoresMouseEvents = true` in that gap!
        let inCorridor = !target.isInteractive && !externalDrag && isHovered && canvas.isInHoverPillCorridor(local)
        // Brief (~200ms) double-click hold inside visible bounding box so Click 1 squash never drops Click 2
        let holdDblClick = !target.isInteractive && !externalDrag && hasPendingSingleClick && canvas.isNearVisibleSilhouette(local, margin: 5.0)
        let wantCapture = !externalDrag && (pointerHeld || target.isInteractive || holdDblClick)
        let wantIgnore = passthrough.globalMonitorVerified && !wantCapture
        if panel.ignoresMouseEvents != wantIgnore {
            panel.ignoresMouseEvents = wantIgnore
        }
        if !target.isInteractive && !inCorridor && !pointerHeld && isHovered && now > hoverPillGraceUntil {
            // Stationary-cursor hover recovery when pet moved/tucked out from under pointer
            isHovered = false
            hoveredSatellite = nil
            physicsState.clearHover()
        }
        return (true, local, target, externalDrag, inCorridor)
    }

    func refreshMousePassthroughNow() {
        _ = applyPassthroughFlag(for: NSEvent.mouseLocation)
    }

    func syncCursorPassthrough(screenPoint: CGPoint) {
        guard state.effectiveVisible, let panel, panel.isVisible, let canvas else { return }
        let res = applyPassthroughFlag(for: screenPoint)
        if !res.inPanel {
            if !isDraggingPanel && !canvas.hasActivePointerCapture && (isHovered || isProximityTracked || hoveredSatellite != nil) {
                handleProximityExited()
            }
            return
        }
        if res.target.isInteractive {
            hoverPillGraceUntil = CFAbsoluteTimeGetCurrent() + 0.24
        }
        canvas.updateProximity(
            localPoint: res.local,
            target: res.target,
            externalDragActive: res.externalDrag,
            keepPillHover: res.inPillCorridor
        )
    }
}
