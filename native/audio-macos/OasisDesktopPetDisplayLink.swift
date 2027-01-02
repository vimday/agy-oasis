import AppKit
import CoreGraphics
import CoreVideo
import Foundation
import QuartzCore
import os

// OasisDesktopPetDisplayLink.swift
// Apple Fluid Interface primitives for macOS OasisDesktopPet:
// 1. `Spring1D`: closed-form analytical damped harmonic oscillator (frame-rate independent at 60Hz & 120Hz ProMotion).
// 2. `DisplayTickDriver`: macOS 14+ NSView.displayLink (CADisplayLink + CAFrameRateRange 60..120Hz) with
//    macOS 13 CVDisplayLink fallback (OSAllocatedUnfairLock single-flight coalescing), pausing cleanly at 0.0% idle CPU/GPU.
// 3. `PetPillLayer`: dedicated GPU-composited CALayer sublayer anchored at the speech tail tip (0.5, 0.0) with
//    cached CoreText rasterization (0 layouts/sec during motion), CASpringAnimation Dynamic-Island bloom-in,
//    liquid content morph, and calm epoch-guarded fade-out (zero pop-in / sudden-vanish hard cuts).

// MARK: - 1. Closed-Form Analytical Spring (WWDC23 Duration / Bounce API)

struct Spring1D {
    var value: Float = 0
    var velocity: Float = 0
    var target: Float = 0
    var omega: Float
    var zeta: Float

    init(value: Float = 0, target: Float = 0, omega: Float = 14.0, zeta: Float = 0.85) {
        self.value = value
        self.target = target
        self.omega = max(0.5, omega)
        self.zeta = max(0.05, zeta)
    }

    /// Apple WWDC23 perceptual parameterization: `duration` (response sec) and `bounce` in [-0.5, 0.6].
    static func perceptual(duration: Float, bounce: Float = 0.0, initial: Float = 0) -> Spring1D {
        let d = max(0.08, duration)
        let b = max(-0.5, min(0.6, bounce))
        let omega = (2.0 * Float.pi) / d
        let zeta: Float = b >= 0 ? max(0.15, 1.0 - b) : (1.0 / max(0.2, 1.0 + b))
        return Spring1D(value: initial, target: initial, omega: omega, zeta: zeta)
    }

    static func smooth(duration: Float = 0.42, initial: Float = 0) -> Spring1D {
        perceptual(duration: duration, bounce: 0.0, initial: initial)
    }

    static func snappy(duration: Float = 0.28, bounce: Float = 0.14, initial: Float = 0) -> Spring1D {
        perceptual(duration: duration, bounce: bounce, initial: initial)
    }

    static func bouncy(duration: Float = 0.44, bounce: Float = 0.30, initial: Float = 0) -> Spring1D {
        perceptual(duration: duration, bounce: bounce, initial: initial)
    }

    var isSettled: Bool {
        abs(value - target) < 0.0008 && abs(velocity) < 0.003
    }

    mutating func snap(to v: Float) {
        value = v
        target = v
        velocity = 0
    }

    mutating func impulse(_ dv: Float) {
        velocity += dv
    }

    mutating func step(dt rawDt: Float) {
        if !target.isFinite { target = 0 }
        if !value.isFinite || !velocity.isFinite {
            value = target
            velocity = 0
            return
        }
        let dt = max(0.0005, min(0.05, rawDt.isFinite ? rawDt : 0.016))
        let d0 = value - target
        if abs(d0) < 0.0008 && abs(velocity) < 0.003 {
            value = target
            velocity = 0
            return
        }
        if zeta < 0.999 {
            // Underdamped closed-form solution
            let wd = omega * sqrt(max(1e-6, 1.0 - zeta * zeta))
            let decay = exp(-zeta * omega * dt)
            let c = cos(wd * dt)
            let s = sin(wd * dt)
            let b = (velocity + zeta * omega * d0) / wd
            value = target + decay * (d0 * c + b * s)
            velocity = decay * ((b * wd - d0 * zeta * omega) * c - (d0 * wd + b * zeta * omega) * s)
        } else if zeta <= 1.001 {
            // Critically damped closed-form solution
            let decay = exp(-omega * dt)
            let b = velocity + omega * d0
            value = target + decay * (d0 + b * dt)
            velocity = decay * (velocity - omega * b * dt)
        } else {
            // Overdamped closed-form solution
            let disc = sqrt(max(1e-6, zeta * zeta - 1.0))
            let r1 = -omega * (zeta - disc)
            let r2 = -omega * (zeta + disc)
            let c2 = (velocity - r1 * d0) / (r2 - r1)
            let c1 = d0 - c2
            let e1 = exp(r1 * dt)
            let e2 = exp(r2 * dt)
            value = target + c1 * e1 + c2 * e2
            velocity = c1 * r1 * e1 + c2 * r2 * e2
        }
        if !value.isFinite || !velocity.isFinite || isSettled {
            value = target
            velocity = 0
        }
    }
}

// MARK: - 2. Display-Synced 60/120fps Tick Driver (0.0% Idle CPU/GPU)

@available(macOS 14.0, *)
private final class WeakDisplayLinkProxy: NSObject {
    private let block: (CADisplayLink) -> Void
    init(_ block: @escaping (CADisplayLink) -> Void) { self.block = block }
    @objc func step(_ link: CADisplayLink) { block(link) }
}

final class DisplayTickDriver {
    private let onTick: (Double) -> Void
    private var modernLink: AnyObject?
    private var legacyLink: CVDisplayLink?
    private var fallbackTimer: DispatchSourceTimer?
    private var lastTimestamp: Double = 0
    private(set) var isRunning = false
    private(set) var isHighRate = false
    var isAttached: Bool { modernLink != nil || legacyLink != nil }

    private struct LegacyState {
        var running = false
        var mainQueued = false
        var latestOutputSec: Double = 0
        var minIntervalSec: Double = 0
        var lastDispatchedSec: Double = 0
        var generation: UInt64 = 0
        weak var driver: DisplayTickDriver?
    }
    private final class LegacyCallbackBox {
        let lock: OSAllocatedUnfairLock<LegacyState>
        init(driver: DisplayTickDriver) {
            var initial = LegacyState()
            initial.driver = driver
            self.lock = OSAllocatedUnfairLock(initialState: initial)
        }
    }
    private var legacyBox: Unmanaged<LegacyCallbackBox>?

    init(onTick: @escaping (Double) -> Void) {
        self.onTick = onTick
    }

    deinit {
        detach()
    }

    func attach(to view: NSView) {
        detach()
        if #available(macOS 14.0, *) {
            let proxy = WeakDisplayLinkProxy { [weak self] dl in self?.handleCADisplayLink(dl) }
            let link = view.displayLink(target: proxy, selector: #selector(WeakDisplayLinkProxy.step(_:)))
            link.isPaused = true
            link.add(to: .main, forMode: .common)
            modernLink = link
            return
        }
        attachLegacyCVDisplayLink()
    }

    func updateDisplay(for screen: NSScreen?) {
        guard legacyLink != nil, let dl = legacyLink,
              let num = screen?.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else { return }
        CVDisplayLinkSetCurrentCGDisplay(dl, CGDirectDisplayID(num.uint32Value))
    }

    private static var shouldThrottleFrameRate: Bool {
        let info = ProcessInfo.processInfo
        return info.isLowPowerModeEnabled || info.thermalState == .serious || info.thermalState == .critical
    }

    func matches(highRate: Bool) -> Bool {
        isHighRate == (highRate && !Self.shouldThrottleFrameRate)
    }

    func setActive(_ active: Bool, highRate: Bool) {
        let targetHigh = highRate && !Self.shouldThrottleFrameRate

        if #available(macOS 14.0, *), let link = modernLink as? CADisplayLink {
            if active {
                if !isRunning || isHighRate != targetHigh {
                    link.preferredFrameRateRange = targetHigh
                        ? CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
                        : CAFrameRateRange(minimum: 24, maximum: 30, preferred: 30)
                    isHighRate = targetHigh
                }
                if !isRunning {
                    lastTimestamp = 0
                    isRunning = true
                    link.isPaused = false
                }
            } else if isRunning {
                isRunning = false
                isHighRate = false
                lastTimestamp = 0
                link.isPaused = true
            }
            return
        }

        if let dl = legacyLink {
            let minInterval = targetHigh ? 0.0 : (1.0 / 30.0)
            if active && !isRunning {
                isRunning = true
                isHighRate = targetHigh
                lastTimestamp = 0
                legacyBox?.takeUnretainedValue().lock.withLock {
                    $0.running = true
                    $0.mainQueued = false
                    $0.minIntervalSec = minInterval
                    $0.lastDispatchedSec = 0
                    $0.generation &+= 1
                }
                CVDisplayLinkStart(dl)
            } else if !active && isRunning {
                isRunning = false
                isHighRate = false
                lastTimestamp = 0
                legacyBox?.takeUnretainedValue().lock.withLock {
                    $0.running = false
                    $0.generation &+= 1
                }
                CVDisplayLinkStop(dl)
            } else {
                isHighRate = targetHigh
                legacyBox?.takeUnretainedValue().lock.withLock {
                    $0.minIntervalSec = minInterval
                }
            }
            return
        }

        // Headless fallback if neither CADisplayLink nor CVDisplayLink could bind
        if active {
            let intervalUs = targetHigh ? 16_667 : 33_333
            if isRunning && isHighRate == targetHigh && fallbackTimer != nil { return }
            stopFallbackTimer()
            isRunning = true
            isHighRate = targetHigh
            lastTimestamp = CFAbsoluteTimeGetCurrent()
            let t = DispatchSource.makeTimerSource(queue: .main)
            t.schedule(deadline: .now() + .microseconds(intervalUs), repeating: .microseconds(intervalUs), leeway: .milliseconds(2))
            t.setEventHandler { [weak self] in
                guard let self, self.isRunning else { return }
                let now = CFAbsoluteTimeGetCurrent()
                let dt = min(max(now - self.lastTimestamp, 1.0 / 240.0), 1.0 / 20.0)
                self.lastTimestamp = now
                self.onTick(dt)
            }
            fallbackTimer = t
            t.resume()
        } else {
            isRunning = false
            isHighRate = false
            stopFallbackTimer()
        }
    }

    func detach() {
        setActive(false, highRate: false)
        if #available(macOS 14.0, *), let link = modernLink as? CADisplayLink {
            link.invalidate()
        }
        if let dl = legacyLink {
            legacyBox?.takeUnretainedValue().lock.withLock {
                $0.running = false
                $0.driver = nil
                $0.generation &+= 1
            }
            CVDisplayLinkStop(dl)
            CVDisplayLinkSetOutputCallback(dl, nil, nil)
        }
        legacyBox?.release()
        legacyBox = nil
        modernLink = nil
        legacyLink = nil
        stopFallbackTimer()
    }

    private func stopFallbackTimer() {
        fallbackTimer?.cancel()
        fallbackTimer = nil
    }

    @available(macOS 14.0, *)
    private func handleCADisplayLink(_ link: CADisplayLink) {
        guard isRunning else { return }
        let now = link.timestamp
        let rawDt = (lastTimestamp > 0) ? (now - lastTimestamp) : (link.targetTimestamp - now)
        lastTimestamp = now
        let dt = min(max(rawDt, 1.0 / 240.0), 1.0 / 20.0)
        onTick(dt)
    }

    private func attachLegacyCVDisplayLink() {
        var dl: CVDisplayLink?
        guard CVDisplayLinkCreateWithActiveCGDisplays(&dl) == kCVReturnSuccess, let dl else { return }
        let box = LegacyCallbackBox(driver: self)
        let retained = Unmanaged.passRetained(box)
        let status = CVDisplayLinkSetOutputCallback(dl, { _, _, outTime, _, _, userInfo in
            guard let userInfo else { return kCVReturnSuccess }
            let box = Unmanaged<LegacyCallbackBox>.fromOpaque(userInfo).takeUnretainedValue()
            let ts = outTime.pointee
            let outSec = Double(ts.videoTime) / Double(max(1, ts.videoTimeScale))
            let dispatchGen: UInt64? = box.lock.withLock { s -> UInt64? in
                s.latestOutputSec = outSec
                if !s.running || s.mainQueued { return nil }
                if s.minIntervalSec > 0 && s.lastDispatchedSec > 0 && (outSec - s.lastDispatchedSec) < (s.minIntervalSec - 0.002) {
                    return nil
                }
                s.lastDispatchedSec = outSec
                s.mainQueued = true
                return s.generation
            }
            if let gen = dispatchGen {
                DispatchQueue.main.async {
                    let (driver, active, sec, matches) = box.lock.withLock { s -> (DisplayTickDriver?, Bool, Double, Bool) in
                        let sameGen = (s.generation == gen)
                        if sameGen { s.mainQueued = false }
                        return (s.driver, s.running, s.latestOutputSec, sameGen)
                    }
                    guard matches, active, let driver else { return }
                    let rawDt = (driver.lastTimestamp > 0) ? (sec - driver.lastTimestamp) : (1.0 / 60.0)
                    driver.lastTimestamp = sec
                    driver.onTick(min(max(rawDt, 1.0 / 240.0), 1.0 / 20.0))
                }
            }
            return kCVReturnSuccess
        }, retained.toOpaque())
        guard status == kCVReturnSuccess else {
            retained.release()
            return
        }
        legacyBox = retained
        legacyLink = dl
    }
}

// MARK: - 3. GPU-Composited Glass Pill Layer (Dynamic Island Spring Bloom & Calm Fade-Out)

final class PetPillLayer: CALayer {
    private struct CacheKey: Equatable {
        let kind: PetPillKind
        let text: String
        let leadDir: String
        let mood: String
        let accentHex: String?
        let fgHex: String?
        let surfaceHex: String?
        let isDark: Bool
        let isChinese: Bool
        let priceOnly: Bool
        let fontSize: Int
        let maxW: Int
        let scale: Int
    }

    private var cachedKey: CacheKey?
    private var isShowing = false
    private var transitionEpoch: UInt64 = 0
    private(set) var hitRect: CGRect? = nil

    override init() {
        super.init()
        anchorPoint = CGPoint(x: 0.5, y: 0.0) // Bottom-center speech tail tip
        isHidden = true
        opacity = 0
        masksToBounds = false
    }

    override init(layer: Any) {
        super.init(layer: layer)
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
    }

    func resetImmediately() {
        transitionEpoch &+= 1
        removeAllAnimations()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        isHidden = true
        opacity = 0
        transform = CATransform3DIdentity
        contents = nil
        CATransaction.commit()
        cachedKey = nil
        isShowing = false
        hitRect = nil
    }

    func sync(
        pill: PetPillContent?,
        snap: PetRenderSnapshot,
        metrics: PetLayoutMetrics,
        viewBounds: CGRect,
        scale: CGFloat,
        isDark: Bool,
        spriteTopY: CGFloat? = nil
    ) {
        let reduceMotion = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        guard let pill else {
            hide(reduceMotion: reduceMotion)
            return
        }

        let maxW = max(64.0, viewBounds.width - 8.0)
        let key = CacheKey(
            kind: pill.kind,
            text: pill.text,
            leadDir: pill.leadDir,
            mood: snap.effectiveMood,
            accentHex: snap.state.accentHex,
            fgHex: snap.state.fgHex,
            surfaceHex: snap.state.surfaceHex,
            isDark: isDark,
            isChinese: snap.state.isChinese,
            priceOnly: snap.state.marketPriceOnly,
            fontSize: Int((metrics.pillFontSize * 10.0).rounded()),
            maxW: Int(maxW.rounded()),
            scale: Int((scale * 10.0).rounded())
        )

        let wasShowing = isShowing
        let contentChanged = (key != cachedKey)
        var targetSize = bounds.size

        if contentChanged || contents == nil {
            guard let rendered = renderPillImage(pill: pill, snap: snap, metrics: metrics, maxW: maxW, scale: scale, isDark: isDark) else {
                hide(reduceMotion: reduceMotion)
                return
            }
            cachedKey = key
            targetSize = rendered.logicalSize
            if wasShowing && !reduceMotion {
                let fade = CATransition()
                fade.type = .fade
                fade.duration = 0.14
                fade.timingFunction = CAMediaTimingFunction(name: .easeOut)
                add(fade, forKey: "oasisPillMorphFade")
            }
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            contentsScale = scale
            contents = rendered.image
            CATransaction.commit()
        }

        // Compute anchor position (bottom-center of pill, floating smoothly above characterRect)
        let tailExtra: CGFloat = pill.kind == .speech ? 4.0 : 0.0
        let pillH = max(21.0, targetSize.height - tailExtra - 4.0)
        let pillW = max(36.0, targetSize.width - 4.0)
        let topAnchor = spriteTopY ?? metrics.characterRect.maxY
        let pillY = min(viewBounds.height - pillH - 3.0, topAnchor + 7.0)
        let anchorPos = CGPoint(x: round(viewBounds.midX * scale) / scale, y: round((pillY - tailExtra - 1.0) * scale) / scale)
        hitRect = CGRect(
            x: anchorPos.x - pillW * 0.5,
            y: pillY,
            width: pillW,
            height: pillH
        )

        if !wasShowing {
            transitionEpoch &+= 1
            let fromOp = presentation()?.opacity ?? 0
            removeAnimation(forKey: "oasisPillHide")
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            isHidden = false
            bounds = CGRect(origin: .zero, size: targetSize)
            position = anchorPos
            transform = CATransform3DIdentity
            opacity = 1.0
            CATransaction.commit()
            isShowing = true

            if !reduceMotion {
                let sc = CASpringAnimation(keyPath: "transform.scale")
                sc.fromValue = 0.86; sc.toValue = 1.0
                sc.mass = 1.0; sc.stiffness = 320.0; sc.damping = 24.0; sc.initialVelocity = 2.0
                sc.duration = sc.settlingDuration
                add(sc, forKey: "oasisPillShowScale")

                let py = CASpringAnimation(keyPath: "position.y")
                py.fromValue = anchorPos.y - 6.0; py.toValue = anchorPos.y
                py.mass = 1.0; py.stiffness = 320.0; py.damping = 24.0; py.initialVelocity = 1.5
                py.duration = py.settlingDuration
                add(py, forKey: "oasisPillShowY")
            }
            let op = CABasicAnimation(keyPath: "opacity")
            op.fromValue = fromOp; op.toValue = 1.0
            op.duration = reduceMotion ? 0.12 : 0.16
            op.timingFunction = CAMediaTimingFunction(name: .easeOut)
            add(op, forKey: "oasisPillShowOpacity")
        } else {
            let prevSize = bounds.size
            let sizeChanged = abs(prevSize.width - targetSize.width) > 0.5 || abs(prevSize.height - targetSize.height) > 0.5
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            bounds = CGRect(origin: .zero, size: targetSize)
            position = anchorPos
            CATransaction.commit()

            if contentChanged && !reduceMotion {
                if sizeChanged {
                    let bAnim = CASpringAnimation(keyPath: "bounds.size")
                    bAnim.fromValue = NSValue(size: prevSize); bAnim.toValue = NSValue(size: targetSize)
                    bAnim.mass = 1.0; bAnim.stiffness = 340.0; bAnim.damping = 28.0
                    bAnim.duration = bAnim.settlingDuration
                    add(bAnim, forKey: "oasisPillMorphBounds")
                }
                let tap = CASpringAnimation(keyPath: "transform.scale")
                tap.fromValue = 0.96; tap.toValue = 1.0
                tap.mass = 1.0; tap.stiffness = 360.0; tap.damping = 26.0
                tap.duration = tap.settlingDuration
                add(tap, forKey: "oasisPillMorphTap")
            }
        }
    }

    private func hide(reduceMotion: Bool) {
        hitRect = nil
        guard isShowing else { return }
        isShowing = false
        transitionEpoch &+= 1
        let epoch = transitionEpoch
        let fromOp = presentation()?.opacity ?? opacity
        let curPos = presentation()?.position ?? position

        CATransaction.begin()
        CATransaction.setCompletionBlock { [weak self] in
            guard let self, self.transitionEpoch == epoch else { return }
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            self.isHidden = true
            self.transform = CATransform3DIdentity
            self.contents = nil
            self.cachedKey = nil
            CATransaction.commit()
        }
        CATransaction.setAnimationDuration(reduceMotion ? 0.12 : 0.19)
        CATransaction.setAnimationTimingFunction(CAMediaTimingFunction(name: .easeInEaseOut))

        let op = CABasicAnimation(keyPath: "opacity")
        op.fromValue = fromOp; op.toValue = 0.0
        op.duration = reduceMotion ? 0.12 : 0.19

        let grp = CAAnimationGroup()
        grp.duration = reduceMotion ? 0.12 : 0.19
        grp.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        if reduceMotion {
            grp.animations = [op]
        } else {
            let sc = CABasicAnimation(keyPath: "transform.scale")
            sc.fromValue = 1.0; sc.toValue = 0.91
            let py = CABasicAnimation(keyPath: "position.y")
            py.fromValue = curPos.y; py.toValue = curPos.y - 4.5
            grp.animations = [op, sc, py]
        }

        CATransaction.setDisableActions(true)
        opacity = 0.0
        CATransaction.setDisableActions(false)
        add(grp, forKey: "oasisPillHide")
        CATransaction.commit()
    }

    private func renderPillImage(
        pill: PetPillContent,
        snap: PetRenderSnapshot,
        metrics: PetLayoutMetrics,
        maxW: CGFloat,
        scale: CGFloat,
        isDark: Bool
    ) -> (image: CGImage, logicalSize: CGSize)? {
        let isSpeech = pill.kind == .speech
        let isMarket = pill.kind == .market
        let fg: NSColor = {
            if let hex = snap.state.fgHex, let cg = cgColor(hex: hex), let ns = NSColor(cgColor: cg) {
                return ns.withAlphaComponent(1.0)
            }
            return isDark
                ? NSColor(srgbRed: 0.95, green: 0.95, blue: 0.93, alpha: 1.0)
                : NSColor(srgbRed: 0.11, green: 0.11, blue: 0.13, alpha: 1.0)
        }()
        let bgAlpha: CGFloat = isDark ? (isMarket ? 0.87 : 0.94) : (isMarket ? 0.91 : 0.97)
        let bg: NSColor = {
            if let hex = snap.state.surfaceHex, let cg = cgColor(hex: hex), let ns = NSColor(cgColor: cg) {
                return ns.withAlphaComponent(bgAlpha)
            }
            return isDark
                ? NSColor(srgbRed: 0.09, green: 0.09, blue: 0.11, alpha: bgAlpha)
                : NSColor(srgbRed: 0.985, green: 0.985, blue: 0.975, alpha: bgAlpha)
        }()
        let border = fg.withAlphaComponent(isDark ? (isMarket ? 0.14 : 0.18) : (isMarket ? 0.10 : 0.13))

        let pStyle = NSMutableParagraphStyle()
        pStyle.lineBreakMode = isSpeech ? .byWordWrapping : .byTruncatingTail
        pStyle.alignment = .left

        let font = NSFont.monospacedDigitSystemFont(ofSize: metrics.pillFontSize, weight: .medium)
        let attrText = pill.marketText ?? NSAttributedString(
            string: pill.text,
            attributes: [.font: font, .foregroundColor: fg, .paragraphStyle: pStyle]
        )
        let singleLineH = ceil(font.ascender - font.descender + font.leading)
        let dotAreaW: CGFloat = 14.0
        let padH: CGFloat = 9.0
        let maxTextW = max(40.0, maxW - dotAreaW - padH * 2.0)
        let textWMeasured: CGFloat
        let textHMeasured: CGFloat
        if isSpeech {
            let box = attrText.boundingRect(
                with: NSSize(width: maxTextW, height: singleLineH * 2.15),
                options: [.usesLineFragmentOrigin, .usesFontLeading]
            )
            textWMeasured = min(maxTextW, ceil(box.width))
            textHMeasured = min(singleLineH * 2.15, max(singleLineH, ceil(box.height)))
        } else {
            let sz = attrText.size()
            textWMeasured = min(maxTextW, ceil(sz.width))
            textHMeasured = singleLineH
        }

        let pillW = min(maxW, max(54.0, textWMeasured + dotAreaW + padH * 2.0))
        let pillH = max(21.0, textHMeasured + 8.0)
        let tailExtra: CGFloat = isSpeech ? 4.0 : 0.0
        let pad: CGFloat = 2.0
        let logicalW = ceil(pillW + pad * 2.0)
        let logicalH = ceil(pillH + tailExtra + pad * 2.0)
        let pxW = max(2, Int(ceil(logicalW * scale)))
        let pxH = max(2, Int(ceil(logicalH * scale)))

        let bi = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
        guard let ctx = CGContext(
            data: nil, width: pxW, height: pxH, bitsPerComponent: 8,
            bytesPerRow: pxW * 4, space: petRgbSpace, bitmapInfo: bi.rawValue
        ) else { return nil }

        ctx.scaleBy(x: scale, y: scale)
        let pillRect = CGRect(x: pad, y: pad + tailExtra, width: pillW, height: pillH)
        let cornerR = min(12.5, pillH / 2.0)

        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)

        // Subtle wallpaper separation halo
        let outerHalo = NSBezierPath(roundedRect: pillRect.insetBy(dx: -1.0, dy: -1.0), xRadius: cornerR + 1.0, yRadius: cornerR + 1.0)
        (isDark ? NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.30) : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.44)).setFill()
        outerHalo.fill()

        let pillPath = NSBezierPath(roundedRect: pillRect, xRadius: cornerR, yRadius: cornerR)
        bg.setFill()
        pillPath.fill()
        border.setStroke()
        pillPath.lineWidth = 1.0
        pillPath.stroke()

        // Subtle Apple top specular glass rim
        let rim = NSBezierPath()
        rim.move(to: NSPoint(x: pillRect.minX + cornerR, y: pillRect.maxY - 0.8))
        rim.line(to: NSPoint(x: pillRect.maxX - cornerR, y: pillRect.maxY - 0.8))
        (isDark ? NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.14) : NSColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.65)).setStroke()
        rim.lineWidth = 0.75
        rim.stroke()

        if isSpeech {
            let tail = NSBezierPath()
            let midX = pillRect.midX
            tail.move(to: NSPoint(x: midX - 4.0, y: pillRect.minY + 0.5))
            tail.line(to: NSPoint(x: midX, y: pillRect.minY - 3.5))
            tail.line(to: NSPoint(x: midX + 4.0, y: pillRect.minY + 0.5))
            tail.close()
            bg.setFill()
            tail.fill()
        }

        let dotColor: NSColor
        if isMarket {
            dotColor = PetMarketPillLayout.trendNSColor(
                dir: pill.leadDir, isChinese: snap.state.isChinese, isDark: isDark,
                alpha: snap.state.marketPriceOnly ? 0.78 : 0.92
            )
        } else {
            let dotCG = moodAccentCGColor(snap.effectiveMood, accentHex: snap.state.accentHex)
            dotColor = NSColor(cgColor: dotCG) ?? NSColor.systemTeal
        }
        let dotY = pillRect.midY
        dotColor.withAlphaComponent(0.26).setFill()
        NSBezierPath(ovalIn: CGRect(x: pillRect.minX + 6.5, y: dotY - 4.5, width: 9.0, height: 9.0)).fill()
        dotColor.setFill()
        NSBezierPath(ovalIn: CGRect(x: pillRect.minX + 8.5, y: dotY - 2.5, width: 5.0, height: 5.0)).fill()

        let textX = pillRect.minX + padH + dotAreaW - 2.0
        let textW = max(12.0, pillRect.maxX - textX - padH + 2.0)
        let textRect = CGRect(x: textX, y: pillRect.midY - textHMeasured / 2.0, width: textW, height: textHMeasured)
        if isSpeech {
            attrText.draw(with: textRect, options: [.usesLineFragmentOrigin, .usesFontLeading, .truncatesLastVisibleLine])
        } else {
            attrText.draw(in: textRect)
        }

        NSGraphicsContext.restoreGraphicsState()
        guard let img = ctx.makeImage() else { return nil }
        return (img, CGSize(width: logicalW, height: logicalH))
    }
}
