import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetTarsWhale.swift
// Dedicated 3x Retina CoreGraphics renderers for Oasis v2.0.0's two new companions:
// - `tars`: Interstellar brushed-titanium 4-slab tactical monolith + live micro-OLED telemetry & amber Cue Light.
// - `whale`: DeepSeek Community "蓝色大肥鱼 / 蓝鲸娘" (Blue Whale Girl & Chubby Whale Plush) + buoyant bubble aura.

extension PetVectorRenderer {

    // MARK: 3e. DeepSeek Blue Whale Girl / 蓝色大肥鱼 (`whale`)

    static func drawWhale(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke
        let phys = snap.physicsPose

        let hopY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 8.2 : 5.6))
            : (happy ? -2.4 - CGFloat(abs(sin(t * 6.4)) * 2.8) : (mood == "working" ? CGFloat(sin(t * 5.2) * 1.1) : CGFloat(sin(t * 2.0) * 1.0))))
        let liftFactor = max(0.0, min(1.0, Double(max(0, -hopY)) / 8.0))
        let shadowRx = (mood == "sleep" ? 20.0 : 18.0) * phys.shadowScale * CGFloat(1.0 - 0.25 * liftFactor)
        let shadowA = (isDark ? 0.36 : 0.15) * phys.shadowAlphaScale * CGFloat(1.0 - 0.40 * liftFactor)
        drawGroundShadow(in: ctx, cx: 32 + phys.dx * 0.4, cy: 58.2, rx: shadowRx, ry: 2.3, alpha: shadowA)

        if isDark {
            if let glow = CGGradient(
                colorsSpace: petRgbSpace,
                colors: [rgba(77, 107, 254, 0.28), rgba(56, 189, 248, 0.09), rgba(56, 189, 248, 0.0)] as CFArray,
                locations: [0.0, 0.64, 1.0]
            ) {
                ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 32, y: 34), startRadius: 2, endCenter: CGPoint(x: 32, y: 34), endRadius: 26, options: [])
            }
        }

        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 28.0) * 1.4) : 0
        let tilt: CGFloat = happy ? CGFloat(sin(t * 6.2) * 0.045) : (snap.isAnimating && mood == "working" ? CGFloat(sin(t * 3.8) * 0.025) : 0)
        let fx = PetFXRenderer.motionOffset(snap: snap)
        let lp = snap.lifePose
        let spm = PetSpeechFX.motionOffset(character: "whale", speech: snap.speech)
        let morphPop: CGFloat = (snap.morphProgress < 0.999 ? CGFloat(1.0 + 0.055 * sin(snap.morphProgress * .pi)) : 1.0) * fx.scale
        let spinScale: CGFloat = phys.isSpinning ? 0.86 : 1.0
        let sx = morphPop * phys.scaleX * lp.scaleX * spm.scaleX * spinScale
        let sy = morphPop * phys.scaleY * lp.scaleY * spm.scaleY * spinScale
        let pivotY: CGFloat = phys.isSpinning ? 32.0 : (phys.isDragging ? 18.0 : 54.0)

        ctx.saveGState()
        ctx.translateBy(x: 32.0 + shakeX + fx.dx + phys.dx + lp.dx + spm.dx, y: pivotY + hopY + fx.dy + phys.dy + lp.dy + spm.dy)
        ctx.rotate(by: tilt + fx.angle + phys.angle + lp.angle + spm.angle)
        if abs(sx - 1.0) > 0.001 || abs(sy - 1.0) > 0.001 { ctx.scaleBy(x: sx, y: sy) }
        ctx.translateBy(x: -32.0, y: -pivotY)

        let drawRect = CGRect(x: 2.0, y: 1.5, width: 60.0, height: 60.0)
        let baseAlpha: CGFloat = (mood == "sleep" && !isPoke) ? 0.92 : 1.0
        let renderPose = PetSpeechEngine.resolvedRenderPose(character: "whale", basePose: snap.poseKey, speech: snap.speech, isMorphing: snap.morphProgress < 0.999)
        if let sprite = PetArtCache.image(for: "whale", pose: renderPose) {
            if snap.morphProgress < 0.999, let prevKey = snap.previousPoseKey, prevKey != snap.poseKey,
               let prevSprite = PetArtCache.image(for: "whale", pose: prevKey) {
                drawUprightImage(in: ctx, image: prevSprite, rect: drawRect, alpha: baseAlpha * CGFloat(1.0 - snap.morphProgress))
                drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: baseAlpha * CGFloat(snap.morphProgress))
            } else {
                drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: baseAlpha)
            }
        } else {
            drawWhaleFallback(in: ctx)
        }
        ctx.restoreGState()

        // Signature DeepSeek aquatic bubble & <think> starlight overlays
        let dsBlue = isDark ? rgba(105, 183, 255) : rgba(77, 107, 254)
        let aqua = isDark ? rgba(155, 231, 255) : rgba(14, 165, 233)
        if mood == "sleep" && !isPoke {
            drawGlassBubble(in: ctx, cx: 49.0, cy: 20.0, r: 2.6, stroke: aqua)
            drawVectorZ(in: ctx, x: 44.0, y: 24.5, size: 4.8, color: isDark ? rgba(186, 230, 253, 0.90) : rgba(30, 58, 138, 0.85), width: 1.5)
            drawVectorZ(in: ctx, x: 50.2, y: 17.0, size: 3.8, color: isDark ? rgba(186, 230, 253, 0.56) : rgba(30, 58, 138, 0.54), width: 1.3)
        } else if mood == "working" {
            let bob = snap.isAnimating ? CGFloat(sin(t * 5.2) * 1.6) : 0
            drawGlassBubble(in: ctx, cx: 10.5, cy: 19.0 + bob, r: 2.7, stroke: aqua)
            drawGlassBubble(in: ctx, cx: 53.5, cy: 15.0 - bob * 0.8, r: 2.1, stroke: dsBlue)
            drawSparkle(in: ctx, cx: 14.0, cy: 11.5 - bob * 0.5, r: 2.6, color: dsBlue)
        } else if mood == "reading" {
            let bob = snap.isAnimating ? CGFloat(sin(t * 3.4) * 1.4) : 0
            drawGlassBubble(in: ctx, cx: 51.0, cy: 13.5 + bob, r: 2.9, stroke: aqua)
            drawGlassBubble(in: ctx, cx: 55.2, cy: 20.5 - bob * 0.6, r: 1.8, stroke: dsBlue)
        } else if mood == "waiting" {
            let bob = snap.isAnimating ? CGFloat(sin(t * 4.0) * 1.4) : 0
            drawGlassBubble(in: ctx, cx: 51.5, cy: 13.5 + bob, r: 3.4, stroke: aqua)
        } else if happy {
            let fy = snap.isAnimating ? CGFloat(sin(t * 6.0) * 1.6) : 0
            drawSparkle(in: ctx, cx: 11.0, cy: 13.0 + fy, r: 3.0, color: dsBlue)
            drawSparkle(in: ctx, cx: 53.0, cy: 12.0 - fy * 0.7, r: 3.2, color: aqua)
            drawGlassBubble(in: ctx, cx: 54.0, cy: 23.5 - fy * 0.5, r: 2.4, stroke: aqua)
        } else if mood == "error" {
            // Classic anime glossy blue sweatdrop + coral alert X
            let drop = CGMutablePath()
            drop.move(to: CGPoint(x: 52.0, y: 10.0))
            drop.addCurve(to: CGPoint(x: 52.0, y: 17.2), control1: CGPoint(x: 54.5, y: 13.2), control2: CGPoint(x: 54.8, y: 16.0))
            drop.addCurve(to: CGPoint(x: 52.0, y: 10.0), control1: CGPoint(x: 49.2, y: 16.0), control2: CGPoint(x: 49.5, y: 13.2))
            drop.closeSubpath()
            ctx.addPath(drop); ctx.setFillColor(withAlpha(aqua, 0.85)); ctx.fillPath()
            ctx.addPath(drop); ctx.setStrokeColor(dsBlue); ctx.setLineWidth(0.95); ctx.strokePath()
            drawVectorExclamation(in: ctx, cx: 11.5, cy: 16.0, color: rgba(239, 68, 68))
        }
    }

    static func drawGlassBubble(in ctx: CGContext, cx: CGFloat, cy: CGFloat, r: CGFloat, stroke: CGColor) {
        ctx.setFillColor(withAlpha(stroke, 0.16))
        ctx.fillEllipse(in: CGRect(x: cx - r, y: cy - r, width: r * 2.0, height: r * 2.0))
        ctx.setStrokeColor(stroke); ctx.setLineWidth(1.05)
        ctx.strokeEllipse(in: CGRect(x: cx - r, y: cy - r, width: r * 2.0, height: r * 2.0))
        let hr = max(0.7, r * 0.30)
        ctx.setFillColor(rgba(255, 255, 255, 0.90))
        ctx.fillEllipse(in: CGRect(x: cx - r * 0.42 - hr * 0.5, y: cy - r * 0.42 - hr * 0.5, width: hr, height: hr))
    }

    private static func drawWhaleFallback(in ctx: CGContext) {
        let out = rgba(20, 30, 60)
        let body = CGPath(ellipseIn: CGRect(x: 14.0, y: 18.0, width: 34.0, height: 26.0), transform: nil)
        ctx.addPath(body); ctx.setFillColor(rgba(77, 107, 254)); ctx.fillPath()
        ctx.addPath(body); ctx.setStrokeColor(out); ctx.setLineWidth(1.8); ctx.strokePath()
        ctx.setFillColor(rgba(244, 248, 255))
        ctx.fillEllipse(in: CGRect(x: 18.0, y: 34.0, width: 24.0, height: 9.0))
        ctx.setFillColor(out); ctx.fillEllipse(in: CGRect(x: 24.0, y: 28.0, width: 3.4, height: 3.8))
    }

    // MARK: 3f. Interstellar TARS Brushed-Titanium 4-Slab Tactical Monolith (`tars`)

    static func drawTars(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let mood = snap.effectiveMood
        let t = snap.phase
        let isPoke = snap.pokeProgress > 0.001
        let happy = mood == "happy" || isPoke
        let phys = snap.physicsPose

        let hopY: CGFloat = !snap.isAnimating ? 0 : (isPoke
            ? -CGFloat(sin(snap.pokeProgress * .pi) * (snap.comboBoost ? 7.4 : 4.8))
            : (happy ? -2.0 - CGFloat(abs(sin(t * 6.5)) * 2.4) : (mood == "working" ? CGFloat(sin(t * 8.0) * 0.7) : CGFloat(sin(t * 2.0) * 0.4))))
        let liftFactor = max(0.0, min(1.0, Double(max(0, -hopY)) / 8.0))
        let shadowRx = (mood == "sleep" ? 16.0 : 19.0) * phys.shadowScale * CGFloat(1.0 - 0.25 * liftFactor)
        let shadowA = (isDark ? 0.38 : 0.16) * phys.shadowAlphaScale * CGFloat(1.0 - 0.40 * liftFactor)
        drawGroundShadow(in: ctx, cx: 32 + phys.dx * 0.4, cy: 58.2, rx: shadowRx, ry: 2.2, alpha: shadowA)

        if isDark {
            if let glow = CGGradient(
                colorsSpace: petRgbSpace,
                colors: [rgba(56, 189, 248, 0.24), rgba(148, 163, 184, 0.08), rgba(148, 163, 184, 0.0)] as CFArray,
                locations: [0.0, 0.62, 1.0]
            ) {
                ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 32, y: 34), startRadius: 2, endCenter: CGPoint(x: 32, y: 34), endRadius: 25, options: [])
            }
        }

        let shakeX: CGFloat = (snap.isAnimating && mood == "error" && !isPoke) ? CGFloat(sin(t * 30.0) * 1.5) : 0
        let tilt: CGFloat = happy ? CGFloat(sin(t * 6.5) * 0.04) : (mood == "reading" ? 0.045 : 0)
        let fx = PetFXRenderer.motionOffset(snap: snap)
        let lp = snap.lifePose
        let spm = PetSpeechFX.motionOffset(character: "tars", speech: snap.speech)
        let morphPop: CGFloat = (snap.morphProgress < 0.999 ? CGFloat(1.0 + 0.045 * sin(snap.morphProgress * .pi)) : 1.0) * fx.scale
        let spinScale: CGFloat = phys.isSpinning ? 0.86 : 1.0
        let sx = morphPop * phys.scaleX * lp.scaleX * spm.scaleX * spinScale
        let sy = morphPop * phys.scaleY * lp.scaleY * spm.scaleY * spinScale
        let pivotY: CGFloat = phys.isSpinning ? 32.0 : (phys.isDragging ? 18.0 : 54.0)

        ctx.saveGState()
        ctx.translateBy(x: 32.0 + shakeX + fx.dx + phys.dx + lp.dx + spm.dx, y: pivotY + hopY + fx.dy + phys.dy + lp.dy + spm.dy)
        ctx.rotate(by: tilt + fx.angle + phys.angle + lp.angle + spm.angle)
        if abs(sx - 1.0) > 0.001 || abs(sy - 1.0) > 0.001 { ctx.scaleBy(x: sx, y: sy) }
        ctx.translateBy(x: -32.0, y: -pivotY)

        let drawRect = CGRect(x: 3.0, y: 2.0, width: 58.0, height: 58.0)
        let baseAlpha: CGFloat = (mood == "sleep" && !isPoke) ? 0.90 : 1.0
        let renderPose = PetSpeechEngine.resolvedRenderPose(character: "tars", basePose: snap.poseKey, speech: snap.speech, isMorphing: snap.morphProgress < 0.999)
        if let sprite = PetArtCache.image(for: "tars", pose: renderPose) {
            if snap.morphProgress < 0.999, let prevKey = snap.previousPoseKey, prevKey != snap.poseKey,
               let prevSprite = PetArtCache.image(for: "tars", pose: prevKey) {
                drawUprightImage(in: ctx, image: prevSprite, rect: drawRect, alpha: baseAlpha * CGFloat(1.0 - snap.morphProgress))
                drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: baseAlpha * CGFloat(snap.morphProgress))
            } else {
                drawUprightImage(in: ctx, image: sprite, rect: drawRect, alpha: baseAlpha)
            }
        } else {
            drawTarsFallback(in: ctx, isDark: isDark)
        }
        ctx.restoreGState()

        // Signature Interstellar micro-OLED telemetry bars & warm amber Cue Light LED
        let cyan = isDark ? rgba(56, 189, 248) : rgba(2, 132, 199)
        let amber = isDark ? rgba(245, 158, 11) : rgba(217, 119, 6)
        if mood == "sleep" && !isPoke {
            ctx.setFillColor(withAlpha(amber, 0.72)); ctx.fillEllipse(in: CGRect(x: 44.0, y: 23.0, width: 2.6, height: 2.6))
            drawVectorZ(in: ctx, x: 45.0, y: 18.0, size: 4.5, color: isDark ? rgba(203, 213, 225, 0.86) : rgba(71, 85, 105, 0.84), width: 1.45)
        } else if mood == "working" {
            let p = snap.isAnimating ? CGFloat(sin(t * 7.5) * 1.4) : 0
            ctx.setStrokeColor(withAlpha(cyan, 0.90)); ctx.setLineWidth(1.4)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 7.5, y: 19.5 + p)); ctx.addLine(to: CGPoint(x: 14.5, y: 19.5 + p))
            ctx.move(to: CGPoint(x: 7.5, y: 23.0 + p)); ctx.addLine(to: CGPoint(x: 12.0, y: 23.0 + p))
            ctx.strokePath()
            ctx.setStrokeColor(withAlpha(amber, 0.90)); ctx.setLineWidth(1.4)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 49.5, y: 16.0 - p)); ctx.addLine(to: CGPoint(x: 56.0, y: 16.0 - p))
            ctx.move(to: CGPoint(x: 51.5, y: 19.5 - p)); ctx.addLine(to: CGPoint(x: 56.0, y: 19.5 - p))
            ctx.strokePath()
        } else if mood == "reading" {
            let sy = snap.isAnimating ? CGFloat(sin(t * 4.2) * 2.0) : 0
            ctx.setStrokeColor(withAlpha(cyan, 0.92)); ctx.setLineWidth(1.35)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 47.0, y: 16.5 + sy)); ctx.addLine(to: CGPoint(x: 57.5, y: 16.5 + sy))
            ctx.setStrokeColor(withAlpha(cyan, 0.56)); ctx.setLineWidth(1.0)
            ctx.move(to: CGPoint(x: 49.0, y: 20.0 + sy)); ctx.addLine(to: CGPoint(x: 56.5, y: 20.0 + sy))
            ctx.strokePath()
        } else if mood == "waiting" {
            // Pulsing amber Cue Light ("I have a cue light I can use to show you when I'm joking")
            let pulse = snap.isAnimating ? CGFloat(0.45 + 0.55 * (0.5 + 0.5 * sin(t * 6.0))) : 0.9
            ctx.setFillColor(withAlpha(amber, 0.28 * pulse))
            ctx.fillEllipse(in: CGRect(x: 47.0, y: 11.0, width: 9.0, height: 9.0))
            ctx.setFillColor(withAlpha(amber, pulse))
            ctx.fillEllipse(in: CGRect(x: 49.8, y: 13.8, width: 3.4, height: 3.4))
        } else if happy {
            let fy = snap.isAnimating ? CGFloat(sin(t * 6.0) * 1.4) : 0
            drawSparkle(in: ctx, cx: 11.0, cy: 13.0 + fy, r: 2.8, color: cyan)
            drawSparkle(in: ctx, cx: 53.0, cy: 12.0 - fy, r: 3.0, color: rgba(52, 211, 153))
            drawSparkle(in: ctx, cx: 54.0, cy: 25.0, r: 2.1, color: amber)
        } else if mood == "error" {
            drawVectorExclamation(in: ctx, cx: 51.5, cy: 15.0, color: rgba(239, 68, 68))
            ctx.setFillColor(amber); ctx.fillEllipse(in: CGRect(x: 10.0, y: 14.0, width: 3.2, height: 3.2))
        }
    }

    private static func drawTarsFallback(in ctx: CGContext, isDark: Bool) {
        let out = isDark ? rgba(15, 23, 42) : rgba(30, 41, 59)
        let metal = isDark ? rgba(148, 163, 184) : rgba(100, 116, 139)
        for x in [17.0, 24.6, 32.4, 40.2] as [CGFloat] {
            let rect = CGRect(x: x, y: 11.0, width: 6.8, height: 42.0)
            ctx.setFillColor(metal); ctx.fill(rect)
            ctx.setStrokeColor(out); ctx.setLineWidth(1.1); ctx.stroke(rect)
        }
        ctx.setFillColor(rgba(11, 16, 22)); ctx.fill(CGRect(x: 25.8, y: 17.5, width: 12.4, height: 6.0))
        ctx.setFillColor(rgba(56, 189, 248)); ctx.fill(CGRect(x: 27.4, y: 20.0, width: 6.5, height: 1.5))
        ctx.setFillColor(rgba(245, 158, 11)); ctx.fillEllipse(in: CGRect(x: 35.2, y: 19.6, width: 2.0, height: 2.0))
    }
}
