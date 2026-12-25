import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetFX.swift
// Bounded stochastic living-motion & micro-VFX engine for macOS OasisDesktopPet.
// - Fixed-cap particle pool (<= 10 value structs) — zero heap churn per frame.
// - Autonomous curiosity beats (glanceTilt, miniHop, sparklePuff, ambientDrift, rareFlourish)
//   gated strictly so they never defeat the 90s auto-sleep 0.0% idle CPU invariant.

enum PetParticleKind: UInt8 {
    case sparkle
    case heart
    case note
    case paw
    case prism
    case shard
    case bokeh
    case bubble
}

struct PetParticle {
    var x: Double
    var y: Double
    var vx: Double
    var vy: Double
    var age: Double
    var life: Double
    var size: Double
    var rot: Double
    var kind: PetParticleKind
    var r: CGFloat
    var g: CGFloat
    var b: CGFloat
}

enum PetCuriosityKind: UInt8 {
    case none
    case glanceTilt
    case miniHop
    case sparklePuff
    case ambientDrift
    case rareFlourish
}

struct PetFXState {
    private static let maxParticles = 10
    private var rng: UInt64 = 0x5EED_CAFE_1337_2049
    private var seeded = false

    private(set) var particles: [PetParticle] = []
    private(set) var curiosityKind: PetCuriosityKind = .none
    private(set) var curiosityStartedAt: CFAbsoluteTime = 0
    private(set) var curiosityDuration: CFAbsoluteTime = 0
    private(set) var nextCuriosityAt: CFAbsoluteTime = 0
    private(set) var surpriseHaloStartedAt: CFAbsoluteTime = 0
    private(set) var surpriseHaloUntil: CFAbsoluteTime = 0
    private(set) var cameoPose: String? = nil
    private(set) var cameoUntil: CFAbsoluteTime = 0

    var hoverX: Double = 0
    var hoverY: Double = 0

    mutating func reset() {
        particles.removeAll(keepingCapacity: false)
        curiosityKind = .none
        curiosityStartedAt = 0
        curiosityDuration = 0
        nextCuriosityAt = 0
        surpriseHaloStartedAt = 0
        surpriseHaloUntil = 0
        cameoPose = nil
        cameoUntil = 0
        hoverX = 0
        hoverY = 0
    }

    mutating func clearHover() {
        hoverX = 0
        hoverY = 0
    }

    func activeCameoPose(now: CFAbsoluteTime) -> String? {
        guard let p = cameoPose, now < cameoUntil else { return nil }
        return p
    }

    func hasActiveEffects(now: CFAbsoluteTime) -> Bool {
        !particles.isEmpty || (curiosityKind != .none && now < curiosityStartedAt + curiosityDuration) || now < surpriseHaloUntil || now < cameoUntil
    }

    func curiosityProgress(now: CFAbsoluteTime) -> Double {
        guard curiosityKind != .none, curiosityDuration > 0 else { return 0 }
        let p = (now - curiosityStartedAt) / curiosityDuration
        return (p > 0 && p < 1.0) ? p : 0
    }

    func surpriseHaloProgress(now: CFAbsoluteTime) -> Double {
        guard now < surpriseHaloUntil, surpriseHaloUntil > surpriseHaloStartedAt else { return 0 }
        return max(0.0, min(1.0, (now - surpriseHaloStartedAt) / (surpriseHaloUntil - surpriseHaloStartedAt)))
    }

    private mutating func nextUnit() -> Double {
        if !seeded {
            seeded = true
            let bits = UInt64(bitPattern: Int64(CFAbsoluteTimeGetCurrent() * 1_000_000))
            rng ^= bits &+ 0x9E37_79B9_7F4A_7C15
            if rng == 0 { rng = 0xCAFE_BABE_DEAD_BEEF }
        }
        var x = rng
        x ^= x >> 12
        x ^= x << 25
        x ^= x >> 27
        rng = x
        let mixed = x &* 0x2545_F491_4F6C_DD1D
        return Double(mixed >> 11) / Double(UInt64(1) << 53)
    }

    private mutating func randRange(_ lo: Double, _ hi: Double) -> Double {
        lo + nextUnit() * (hi - lo)
    }

    private mutating func appendParticle(_ p: PetParticle) {
        if particles.count >= Self.maxParticles {
            particles.removeFirst()
        }
        particles.append(p)
    }

    private mutating func spawnCharacterParticle(character: String, originX: Double, originY: Double, prism: Bool) {
        let angle = randRange(-Double.pi * 0.88, -Double.pi * 0.12)
        let speed = randRange(12.0, 26.0)
        let life = randRange(0.75, 1.25)
        let kind: PetParticleKind
        let col: (CGFloat, CGFloat, CGFloat)
        if prism {
            kind = nextUnit() < 0.5 ? .prism : .sparkle
            let roll = nextUnit()
            col = roll < 0.33 ? (56, 189, 248) : (roll < 0.66 ? (244, 114, 182) : (253, 224, 71))
        } else {
            switch character {
            case "joi":
                kind = nextUnit() < 0.55 ? .bokeh : .prism
                let roll = nextUnit()
                col = roll < 0.45 ? (56, 189, 248) : (roll < 0.85 ? (244, 114, 182) : (253, 224, 130))
            case "whale":
                let roll = nextUnit()
                kind = roll < 0.62 ? .bubble : .sparkle
                col = roll < 0.52 ? (77, 107, 254) : (105, 183, 255)
            case "tars":
                let roll = nextUnit()
                kind = roll < 0.50 ? .shard : .sparkle
                col = roll < 0.58 ? (56, 189, 248) : (245, 158, 11)
            case "rocky":
                let roll = nextUnit()
                kind = roll < 0.48 ? .note : (roll < 0.82 ? .shard : .sparkle)
                col = kind == .note ? (52, 211, 153) : (245, 158, 11)
            case "golden":
                let roll = nextUnit()
                kind = roll < 0.45 ? .sparkle : (roll < 0.80 ? .heart : .paw)
                col = roll < 0.55 ? (245, 178, 72) : (244, 114, 132)
            default:
                let roll = nextUnit()
                kind = roll < 0.50 ? .heart : (roll < 0.82 ? .sparkle : .paw)
                col = roll < 0.60 ? (244, 93, 107) : (245, 158, 11)
            }
        }
        appendParticle(PetParticle(
            x: originX + randRange(-10.0, 10.0),
            y: originY + randRange(-4.0, 6.0),
            vx: cos(angle) * speed,
            vy: sin(angle) * speed - 6.0,
            age: 0,
            life: life,
            size: randRange(2.2, 3.8),
            rot: randRange(-0.5, 0.5),
            kind: kind,
            r: col.0, g: col.1, b: col.2
        ))
    }

    private mutating func triggerCameo(character: String, now: CFAbsoluteTime, duration: CFAbsoluteTime = 1.35) {
        let pool: [String]
        if character == "joi" { pool = ["billboard", "cyber", "rain", "noir", "domestic", "coat", "sync"] }
        else if character == "pup" || character == "golden" { pool = ["royal", "knight", "holiday", "duo"] }
        else if character == "whale" { pool = ["hoodie", "r1", "plush"] }
        else if character == "rocky" { pool = ["xenonite", "eva", "waiting"] }
        else if character == "tars" { pool = ["case", "endurance"] }
        else { return }
        cameoPose = pool[Int(nextUnit() * Double(pool.count)) % pool.count]
        cameoUntil = now + duration
    }

    mutating func setCameo(pose: String, now: CFAbsoluteTime, duration: CFAbsoluteTime = 1.45) {
        guard !pose.isEmpty else { return }
        cameoPose = pose
        cameoUntil = max(cameoUntil, now + duration)
    }

    mutating func spawnImpactBurst(character: String, originX: Double, originY: Double, count: Int, prism: Bool = false, now: CFAbsoluteTime) {
        for _ in 0..<count { spawnCharacterParticle(character: character, originX: originX, originY: originY, prism: prism) }
        if prism { surpriseHaloStartedAt = now; surpriseHaloUntil = now + 0.72 }
    }

    mutating func spawnRubParticle(character: String, now: CFAbsoluteTime) {
        spawnCharacterParticle(character: character, originX: 32.0, originY: character == "joi" ? 42.0 : 16.0, prism: character == "joi")
    }

    mutating func spawnPokeBurst(character: String, streak: Int, now: CFAbsoluteTime) {
        let isRare = streak >= 6 || (streak >= 3 && streak % 3 == 0) || nextUnit() < 0.16
        let count = isRare ? 6 : 3
        let oy = character == "joi" ? 48.0 : 22.0
        for _ in 0..<count {
            spawnCharacterParticle(character: character, originX: 32.0, originY: oy, prism: isRare)
        }
        if isRare || character == "joi" {
            surpriseHaloStartedAt = now
            surpriseHaloUntil = now + 0.78
        }
        if streak >= 6 && (streak == 6 || streak == 10) {
            triggerCameo(character: character, now: now, duration: 1.25)
        }
    }

    mutating func spawnEventBurst(character: String, kind: String, now: CFAbsoluteTime) {
        switch kind {
        case "done", "dance":
            for _ in 0..<5 { spawnCharacterParticle(character: character, originX: 32.0, originY: 20.0, prism: true) }
            surpriseHaloStartedAt = now
            surpriseHaloUntil = now + 0.78
        case "speech", "waiting":
            for _ in 0..<2 { spawnCharacterParticle(character: character, originX: 32.0, originY: 22.0, prism: false) }
        default:
            break
        }
    }

    mutating func tick(dt: Double, now: CFAbsoluteTime, character: String, mood: String, allowCuriosity: Bool) {
        if !particles.isEmpty {
            var kept: [PetParticle] = []
            kept.reserveCapacity(particles.count)
            for var p in particles {
                p.age += dt
                if p.age < p.life {
                    p.x += p.vx * dt
                    p.y += p.vy * dt
                    p.vx *= max(0.0, 1.0 - dt * 1.4)
                    let grav = (p.kind == .bokeh || p.kind == .bubble) ? -6.5 : ((p.kind == .paw || p.kind == .heart) ? 18.0 : 12.0)
                    p.vy += grav * dt
                    kept.append(p)
                }
            }
            particles = kept
        }
        if cameoPose != nil && now >= cameoUntil { cameoPose = nil }

        if curiosityKind != .none && now >= curiosityStartedAt + curiosityDuration {
            curiosityKind = .none
        }

        guard allowCuriosity, mood != "sleep" else { return }
        if nextCuriosityAt <= 0 {
            nextCuriosityAt = now + randRange(4.8, 8.8)
            return
        }
        if curiosityKind == .none && now >= nextCuriosityAt {
            let roll = nextUnit()
            curiosityStartedAt = now
            if roll < 0.34 {
                curiosityKind = .glanceTilt
                curiosityDuration = 1.15
            } else if roll < 0.64 {
                curiosityKind = .sparklePuff
                curiosityDuration = 0.95
                for _ in 0..<2 { spawnCharacterParticle(character: character, originX: 32.0, originY: 22.0, prism: false) }
            } else if roll < 0.84 {
                curiosityKind = .miniHop
                curiosityDuration = 0.72
                spawnCharacterParticle(character: character, originX: 32.0, originY: 24.0, prism: false)
            } else if roll < 0.94 {
                curiosityKind = .ambientDrift
                curiosityDuration = 1.35
            } else {
                curiosityKind = .rareFlourish
                curiosityDuration = 1.05
                for _ in 0..<4 { spawnCharacterParticle(character: character, originX: 32.0, originY: character == "joi" ? 46.0 : 20.0, prism: true) }
                surpriseHaloStartedAt = now
                surpriseHaloUntil = now + 0.78
                triggerCameo(character: character, now: now, duration: 1.35)
            }
            nextCuriosityAt = now + randRange(5.5, 10.8)
        }
    }
}

enum PetFXRenderer {
    static func motionOffset(snap: PetRenderSnapshot) -> (dx: CGFloat, dy: CGFloat, angle: CGFloat, scale: CGFloat) {
        guard snap.effectiveMood != "sleep" else { return (0, 0, 0, 1.0) }
        var dx: CGFloat = snap.isHovered ? CGFloat(snap.hoverX) * 1.4 : 0
        var dy: CGFloat = snap.isHovered ? CGFloat(snap.hoverY) * 0.9 : 0
        var angle: CGFloat = snap.isHovered ? CGFloat(snap.hoverX) * 0.05 : 0
        var scale: CGFloat = 1.0

        let p = snap.curiosityProgress
        if p > 0.001 && p < 0.999 && snap.pokeProgress <= 0.001 {
            let s = sin(p * .pi)
            switch snap.curiosityKind {
            case .glanceTilt:
                angle += CGFloat(sin(p * .pi * 2.0) * 0.075)
                dy -= CGFloat(s * 0.9)
            case .miniHop:
                dy -= CGFloat(s * 3.8)
                scale = CGFloat(1.0 + s * 0.04)
            case .ambientDrift:
                dx += CGFloat(sin(p * .pi * 2.0) * 1.2)
                dy -= CGFloat(s * 1.6)
            case .rareFlourish:
                dy -= CGFloat(s * 4.2)
                angle += CGFloat(sin(p * .pi * 2.0) * 0.05)
                scale = CGFloat(1.0 + s * 0.055)
            case .sparklePuff, .none:
                break
            }
        }
        let tr = PetTrickRenderer.motionOffset(snap: snap)
        return (dx + tr.dx, dy + tr.dy, angle + tr.angle, scale)
    }

    static func drawBack(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let hp = snap.surpriseHaloProgress
        guard hp > 0.001 && hp < 0.999 else { return }
        ctx.saveGState()
        if snap.state.character == "joi" {
            for i in 0..<2 {
                let p = max(0.0, min(1.0, hp - Double(i) * 0.15))
                guard p > 0.01 else { continue }
                let ryPos = CGFloat(52.0 - p * 20.0)
                let rx = CGFloat(8.0 + p * 19.0)
                let ry = CGFloat(2.0 + p * 3.6)
                let a = CGFloat((1.0 - p) * (isDark ? 0.68 : 0.52))
                ctx.setStrokeColor(i == 0 ? rgba(56, 189, 248, a) : rgba(244, 114, 182, a))
                ctx.setLineWidth(1.35 * CGFloat(1.0 - p * 0.45))
                ctx.strokeEllipse(in: CGRect(x: 32.0 - rx, y: ryPos - ry, width: rx * 2.0, height: ry * 2.0))
            }
            let fa = CGFloat(sin(hp * .pi) * (isDark ? 0.50 : 0.34))
            ctx.setStrokeColor(rgba(186, 230, 253, fa)); ctx.setLineWidth(0.9)
            ctx.beginPath(); ctx.move(to: CGPoint(x: 5.0, y: 31.0)); ctx.addLine(to: CGPoint(x: 59.0, y: 31.0)); ctx.strokePath()
        } else {
            let radius = CGFloat(14.0 + hp * 16.0)
            let alpha = CGFloat((1.0 - hp) * (isDark ? 0.62 : 0.48))
            let col: CGColor = snap.state.character == "whale" ? rgba(77, 107, 254, alpha)
                : (snap.state.character == "rocky" ? rgba(251, 191, 36, alpha) : rgba(56, 189, 248, alpha))
            ctx.setStrokeColor(col)
            ctx.setLineWidth(1.6 * CGFloat(1.0 - hp * 0.5))
            ctx.strokeEllipse(in: CGRect(x: 32.0 - radius, y: 31.0 - radius, width: radius * 2.0, height: radius * 2.0))
        }
        ctx.restoreGState()
    }

    static func drawFront(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let phys = snap.physicsPose
        let showDizzy = phys.dizzyIntensity > 0.04 || (snap.effectiveMood == "error" && snap.isAnimating)
        guard !snap.fxParticles.isEmpty || showDizzy || phys.treatVisible else { return }
        ctx.saveGState()
        if showDizzy {
            let a = CGFloat(max(Double(phys.dizzyIntensity), 0.78) * (isDark ? 0.92 : 0.82))
            let cy: CGFloat = 9.0 + phys.dy * 0.4
            let cx: CGFloat = 32.0 + phys.dx * 0.5
            let ringCol = snap.state.character == "joi" ? rgba(56, 189, 248, a) : rgba(251, 191, 36, a)
            ctx.setStrokeColor(withAlpha(ringCol, a * 0.65)); ctx.setLineWidth(1.0)
            ctx.strokeEllipse(in: CGRect(x: cx - 10.5, y: cy - 2.6, width: 21.0, height: 5.2))
            for i in 0..<2 {
                let ang = snap.phase * 7.5 + Double(i) * Double.pi
                let sx = cx + CGFloat(cos(ang) * 10.5)
                let sy = cy + CGFloat(sin(ang) * 2.6)
                PetVectorRenderer.drawSparkle(in: ctx, cx: sx, cy: sy, r: 2.3, color: i == 0 ? ringCol : rgba(244, 114, 182, a))
            }
        }
        if phys.treatVisible {
            let tx = phys.treatX, ty = phys.treatY
            if snap.state.character == "whale" {
                // Cute miniature white ceramic bowl piled with fluffy white rice!
                ctx.setFillColor(rgba(255, 255, 255, 0.96))
                ctx.fillEllipse(in: CGRect(x: tx - 3.6, y: ty - 3.6, width: 7.2, height: 5.0))
                ctx.setFillColor(rgba(77, 107, 254, 0.95))
                ctx.fill(CGRect(x: tx - 3.4, y: ty - 0.6, width: 6.8, height: 2.8))
                ctx.setStrokeColor(rgba(20, 30, 60, 0.85)); ctx.setLineWidth(0.75)
                ctx.strokeEllipse(in: CGRect(x: tx - 3.6, y: ty - 3.6, width: 7.2, height: 5.0))
            } else {
                let tCol: CGColor = snap.state.character == "joi" ? rgba(0, 212, 255, 0.96)
                    : (snap.state.character == "tars" ? rgba(245, 158, 11, 0.96)
                    : (snap.state.character == "rocky" ? rgba(52, 211, 153, 0.96) : rgba(251, 191, 36, 0.98)))
                PetVectorRenderer.drawSparkle(in: ctx, cx: tx, cy: ty, r: 3.8, color: tCol)
                ctx.setFillColor(rgba(255, 255, 255, 0.92))
                ctx.fillEllipse(in: CGRect(x: tx - 1.5, y: ty - 1.5, width: 3.0, height: 3.0))
            }
        }
        for p in snap.fxParticles {
            let frac = max(0.0, min(1.0, p.age / max(0.05, p.life)))
            let fadeIn = min(1.0, frac / 0.18)
            let fadeOut = max(0.0, 1.0 - max(0.0, frac - 0.35) / 0.65)
            let alpha = CGFloat(fadeIn * fadeOut * (isDark ? 0.95 : 0.88))
            guard alpha > 0.02 else { continue }
            let col = rgba(p.r, p.g, p.b, alpha)
            let x = CGFloat(p.x), y = CGFloat(p.y), sz = CGFloat(p.size)
            switch p.kind {
            case .sparkle:
                PetVectorRenderer.drawSparkle(in: ctx, cx: x, cy: y, r: sz, color: col)
            case .heart:
                PetVectorRenderer.drawVectorHeart(in: ctx, cx: x, cy: y, size: sz * 0.95, color: col)
            case .note:
                PetVectorRenderer.drawVectorNote(in: ctx, x: x, y: y, color: col)
            case .paw:
                ctx.setFillColor(col)
                ctx.fillEllipse(in: CGRect(x: x - sz * 0.45, y: y - sz * 0.2, width: sz * 0.9, height: sz * 0.72))
                for dx in [-0.45, 0.0, 0.45] as [CGFloat] {
                    ctx.fillEllipse(in: CGRect(x: x + dx * sz - sz * 0.18, y: y - sz * 0.72, width: sz * 0.36, height: sz * 0.36))
                }
            case .prism:
                let path = CGMutablePath()
                path.move(to: CGPoint(x: x, y: y - sz))
                path.addLine(to: CGPoint(x: x + sz * 0.68, y: y))
                path.addLine(to: CGPoint(x: x, y: y + sz))
                path.addLine(to: CGPoint(x: x - sz * 0.68, y: y))
                path.closeSubpath()
                ctx.addPath(path); ctx.setFillColor(col); ctx.fillPath()
            case .shard:
                let hex = CGMutablePath()
                for i in 0..<6 {
                    let a = CGFloat(i) * (.pi / 3.0) + CGFloat(p.rot)
                    let pt = CGPoint(x: x + cos(a) * sz * 0.85, y: y + sin(a) * sz * 0.85)
                    if i == 0 { hex.move(to: pt) } else { hex.addLine(to: pt) }
                }
                hex.closeSubpath()
                ctx.addPath(hex); ctx.setFillColor(col); ctx.fillPath()
            case .bokeh:
                ctx.setFillColor(withAlpha(col, alpha * 0.45))
                ctx.fillEllipse(in: CGRect(x: x - sz, y: y - sz, width: sz * 2.0, height: sz * 2.0))
                ctx.setStrokeColor(col); ctx.setLineWidth(0.75)
                ctx.strokeEllipse(in: CGRect(x: x - sz * 0.85, y: y - sz * 0.85, width: sz * 1.7, height: sz * 1.7))
            case .bubble:
                PetVectorRenderer.drawGlassBubble(in: ctx, cx: x, cy: y, r: sz * 0.95, stroke: col)
            }
        }
        ctx.restoreGState()
    }
}
