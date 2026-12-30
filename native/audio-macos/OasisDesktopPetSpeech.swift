import AppKit
import CoreGraphics
import Foundation

// OasisDesktopPetSpeech.swift
// Deterministic Text-to-Syllable Lip-Sync Cadence Engine + Universal Per-Character Speaking FX.
// Keeps Swift native lip-sync in exact parity with `packages/sensory-engine/src/pet-lip-sync.ts`.

struct PetSpeechBeat {
    let startSec: Double
    let openEndSec: Double
    let endSec: Double
    let stress: Double
}

struct PetSpeechFrame {
    let active: Bool
    let mouthOpen: Bool
    let amplitude: Double
    let stress: Double
    let beatIndex: Int
    let eqBars: [CGFloat]

    static let idle = PetSpeechFrame(
        active: false, mouthOpen: false, amplitude: 0, stress: 0, beatIndex: -1, eqBars: [0, 0, 0, 0, 0]
    )
}

struct PetSpeechMotion {
    let dx: CGFloat
    let dy: CGFloat
    let angle: CGFloat
    let scaleX: CGFloat
    let scaleY: CGFloat
    static let zero = PetSpeechMotion(dx: 0, dy: 0, angle: 0, scaleX: 1, scaleY: 1)
}

final class PetSpeechEngine {
    private var beats: [PetSpeechBeat] = []
    private var startedAt: CFAbsoluteTime = 0
    private var totalSec: Double = 0
    private var character: String = "pup"

    var talkUntil: CFAbsoluteTime { totalSec > 0 ? startedAt + totalSec : 0 }

    func clear() {
        beats.removeAll(keepingCapacity: false)
        startedAt = 0
        totalSec = 0
    }

    func isActive(now: CFAbsoluteTime) -> Bool {
        totalSec > 0 && now >= startedAt && now < startedAt + totalSec
    }

    @discardableResult
    func begin(text: String, character: String, bubbleDurationSec: Double, now: CFAbsoluteTime) -> CFAbsoluteTime {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let maxSec = min(3.4, max(0.35, bubbleDurationSec * 0.85))
        guard !trimmed.isEmpty, maxSec >= 0.2 else { clear(); return 0 }

        let tempo: Double
        switch character {
        case "pup":    tempo = 0.90
        case "rocky":  tempo = 0.94
        case "whale":  tempo = 0.96
        case "golden": tempo = 0.98
        case "tars":    tempo = 1.06
        case "joi":     tempo = 1.12
        case "claude":  tempo = 1.02
        case "gemini":  tempo = 0.97
        case "chatgpt": tempo = 0.99
        case "grok":    tempo = 0.91
        default:        tempo = 1.00
        }

        var out: [PetSpeechBeat] = []
        var cursor: Double = 0

        func pushBeat(openMs: Double, closeMs: Double, stress: Double) -> Bool {
            let o = (openMs * tempo) / 1000.0
            let c = (closeMs * tempo) / 1000.0
            if cursor + o > maxSec { return false }
            out.append(PetSpeechBeat(startSec: cursor, openEndSec: cursor + o, endSec: min(maxSec, cursor + o + c), stress: stress))
            cursor += o + c
            return cursor < maxSec
        }

        let scalars = Array(trimmed.unicodeScalars)
        var i = 0
        while i < scalars.count && cursor < maxSec {
            let u = scalars[i]
            let v = u.value
            if CharacterSet.whitespacesAndNewlines.contains(u) {
                cursor += 0.028 * tempo; i += 1; continue
            }
            if ",、;:·—–-".unicodeScalars.contains(u) {
                cursor += 0.135 * tempo; i += 1; continue
            }
            if ".。!！?？…".unicodeScalars.contains(u) {
                if "!！?？".unicodeScalars.contains(u), let last = out.last {
                    out[out.count - 1] = PetSpeechBeat(startSec: last.startSec, openEndSec: last.openEndSec, endSec: last.endSec, stress: 1.0)
                }
                cursor += 0.205 * tempo; i += 1; continue
            }
            if v == 0x266A || v == 0x266B || v == 0x266C { // ♪ ♫ ♬
                if !pushBeat(openMs: 125, closeMs: 55, stress: 1.0) { break }
                i += 1; continue
            }
            if (v >= 0x3040 && v <= 0x30FF) || (v >= 0x3400 && v <= 0x9FFF) || (v >= 0xAC00 && v <= 0xD7AF) {
                if !pushBeat(openMs: 94, closeMs: 48, stress: 0.55) { break }
                i += 1; continue
            }
            if (v >= 65 && v <= 90) || (v >= 97 && v <= 122) || (v >= 48 && v <= 57) {
                var j = i + 1
                while j < scalars.count {
                    let nv = scalars[j].value
                    let isWord = (nv >= 65 && nv <= 90) || (nv >= 97 && nv <= 122) || (nv >= 48 && nv <= 57) || nv == 39 || nv == 0x2019
                    if !isWord { break }
                    j += 1
                }
                let word = String(String.UnicodeScalarView(scalars[i..<j]))
                let syllables = Self.countWordBeats(word)
                for s in 0..<syllables {
                    if !pushBeat(openMs: s == 0 ? 96 : 84, closeMs: 46, stress: s == 0 ? 0.72 : 0.48) { break }
                }
                cursor += 0.026 * tempo
                i = j; continue
            }
            i += 1
        }

        guard let last = out.last else { clear(); return 0 }
        self.beats = out
        self.character = character
        self.startedAt = now
        self.totalSec = min(maxSec, last.endSec)
        return self.talkUntil
    }

    func sample(now: CFAbsoluteTime) -> PetSpeechFrame {
        guard !beats.isEmpty, totalSec > 0 else { return .idle }
        let elapsed = now - startedAt
        guard elapsed >= 0, elapsed < totalSec else { return .idle }

        var lo = 0, hi = beats.count - 1, idx = -1
        while lo <= hi {
            let mid = (lo + hi) >> 1
            let b = beats[mid]
            if elapsed < b.startSec { hi = mid - 1 }
            else if elapsed >= b.endSec { lo = mid + 1 }
            else { idx = mid; break }
        }
        guard idx >= 0 else {
            return PetSpeechFrame(active: true, mouthOpen: false, amplitude: 0, stress: 0, beatIndex: -1, eqBars: [0.08, 0.08, 0.08, 0.08, 0.08])
        }
        let b = beats[idx]
        let mouthOpen = elapsed < b.openEndSec
        // Smooth C1-continuous syllable envelope (0 -> peak -> 0, zero discontinuous step between open and close)
        let amp: Double
        if mouthOpen {
            let u = (elapsed - b.startSec) / max(0.001, b.openEndSec - b.startSec)
            let s = sin(u * .pi)
            amp = s * s * (0.64 + 0.36 * b.stress)
        } else {
            amp = 0.0
        }
        let ph = Double(idx) * 1.7 + elapsed * 18.0
        let weights: [Double] = [0.62, 0.86, 1.0, 0.84, 0.58]
        let bars = weights.enumerated().map { (k, w) -> CGFloat in
            CGFloat(max(0.08, min(1.0, amp * (w + 0.32 * abs(sin(ph + Double(k) * 1.1))))))
        }
        return PetSpeechFrame(active: true, mouthOpen: mouthOpen, amplitude: amp, stress: b.stress, beatIndex: idx, eqBars: bars)
    }

    private static let joiTalkPoses: Set<String> = ["coat", "rain", "noir", "sync", "billboard", "cyber"]

    static func talkPoseName(character: String, basePose: String) -> String? {
        let defPose = DesktopPetState.defaultPose(for: character)
        if basePose == defPose { return "talk" }
        if character == "joi" && joiTalkPoses.contains(basePose) { return "talk_\(basePose)" }
        if character == "whale" && basePose == "chibi" { return "talk_chibi" }
        return nil
    }

    static func shouldShowTalkSprite(character: String, basePose: String, speech: PetSpeechFrame) -> Bool {
        guard speech.active, talkPoseName(character: character, basePose: basePose) != nil else { return false }
        // Whale's `idle.webp` already has an open smile (`talk.webp` is closed-mouth); `chibi.webp` is closed (`talk_chibi.webp` is open).
        return (character == "whale" && basePose == "idle") ? !speech.mouthOpen : speech.mouthOpen
    }

    static func resolvedRenderPose(character: String, basePose: String, speech: PetSpeechFrame, isMorphing: Bool) -> String {
        guard !isMorphing, shouldShowTalkSprite(character: character, basePose: basePose, speech: speech),
              let talkPose = talkPoseName(character: character, basePose: basePose),
              PetArtCache.image(for: character, pose: talkPose, allowFallback: false) != nil else { return basePose }
        return talkPose
    }

    private static func countWordBeats(_ word: String) -> Int {
        let letters = word.lowercased().filter { $0 >= "a" && $0 <= "z" }
        if letters.isEmpty { return max(1, min(3, word.count)) }
        if letters.count <= 3 { return 1 }
        let trimmed = (letters.hasSuffix("e") && !letters.hasSuffix("le")) ? String(letters.dropLast()) : letters
        var count = 0
        var prevVowel = false
        for ch in trimmed {
            let isV = ch == "a" || ch == "e" || ch == "i" || ch == "o" || ch == "u" || ch == "y"
            if isV && !prevVowel { count += 1 }
            prevVowel = isV
        }
        return max(1, min(6, count))
    }
}

enum PetSpeechFX {
    static func motionOffset(character: String, speech: PetSpeechFrame) -> PetSpeechMotion {
        guard speech.active, speech.amplitude > 0.01 else { return .zero }
        let a = CGFloat(speech.amplitude)
        // Smooth continuous sway phase instead of 1-frame sign flips per beat
        let sway = CGFloat(sin(Double(speech.beatIndex) * 1.15))
        switch character {
        case "joi":
            return PetSpeechMotion(dx: 0, dy: -0.65 * a, angle: sway * 0.014 * a, scaleX: 1.0, scaleY: 1.0)
        case "tars":
            return PetSpeechMotion(dx: 0, dy: -0.45 * a, angle: sway * 0.016 * a, scaleX: 1.0, scaleY: 1.0)
        case "rocky":
            return PetSpeechMotion(dx: sway * 0.35 * a, dy: -0.85 * a, angle: sway * 0.022 * a, scaleX: 1.0, scaleY: 1.0)
        case "whale":
            return PetSpeechMotion(dx: 0, dy: -0.95 * a, angle: sway * 0.020 * a, scaleX: 1.0 - 0.010 * a, scaleY: 1.0 + 0.018 * a)
        case "claude", "gemini", "chatgpt", "grok":
            return PetSpeechMotion(dx: 0, dy: -0.72 * a, angle: sway * 0.015 * a, scaleX: 1.0, scaleY: 1.0)
        default: // pup / golden
            return PetSpeechMotion(dx: 0, dy: -1.05 * a, angle: sway * 0.022 * a, scaleX: 1.0 - 0.012 * a, scaleY: 1.0 + 0.022 * a)
        }
    }

    static func drawFront(in ctx: CGContext, snap: PetRenderSnapshot, isDark: Bool) {
        let sp = snap.speech
        guard sp.active, sp.amplitude > 0.03 else { return }
        let a = CGFloat(sp.amplitude)
        let ch = snap.state.character

        switch ch {
        case "tars":
            // Live 5-bar cyan micro-OLED voice equalizer + glowing amber Cue Light (Track 1 exact UVs)
            let frontPose = snap.poseKey == "idle" || snap.poseKey == "case" || snap.poseKey == "endurance" || snap.poseKey == "talk"
            let box = frontPose ? CGRect(x: 25.0, y: 11.4, width: 10.6, height: 4.2) : CGRect(x: 46.5, y: 13.0, width: 11.6, height: 5.8)
            ctx.saveGState()
            let bg = CGPath(roundedRect: box, cornerWidth: 1.2, cornerHeight: 1.2, transform: nil)
            ctx.addPath(bg); ctx.setFillColor(rgba(10, 18, 30, 0.86)); ctx.fillPath()
            ctx.addPath(bg); ctx.setStrokeColor(rgba(56, 189, 248, 0.65 * a + 0.25)); ctx.setLineWidth(0.55); ctx.strokePath()
            let barW: CGFloat = (box.width - 3.0) / 5.0
            for (idx, level) in sp.eqBars.prefix(5).enumerated() {
                let bh = max(0.8, (box.height - 1.4) * level)
                let bx = box.minX + 1.5 + CGFloat(idx) * barW
                let by = box.maxY - 0.7 - bh
                ctx.setFillColor(rgba(56, 189, 248, 0.92))
                ctx.fill(CGRect(x: bx + 0.25, y: by, width: max(0.7, barW - 0.55), height: bh))
            }
            let cueCenter = frontPose ? CGPoint(x: 37.85, y: 13.65) : CGPoint(x: 56.2, y: 11.2)
            ctx.setFillColor(rgba(245, 158, 11, 0.34 * a))
            ctx.fillEllipse(in: CGRect(x: cueCenter.x - 3.2, y: cueCenter.y - 3.2, width: 6.4, height: 6.4))
            ctx.setFillColor(rgba(251, 191, 36, 0.65 + 0.35 * a))
            ctx.fillEllipse(in: CGRect(x: cueCenter.x - 1.2, y: cueCenter.y - 1.2, width: 2.4, height: 2.4))
            ctx.restoreGState()

        case "rocky":
            // Eridian harmonic acoustic resonance arcs + floating musical note on stressed syllables
            ctx.saveGState()
            let amber = isDark ? rgba(251, 191, 36, 0.82 * a) : rgba(217, 119, 6, 0.82 * a)
            let emerald = rgba(52, 211, 153, 0.70 * a)
            for ring in 0..<2 {
                let r = 9.5 + CGFloat(ring) * 4.2 + a * 3.0
                ctx.setStrokeColor(ring == 0 ? amber : emerald)
                ctx.setLineWidth(ring == 0 ? 1.2 : 0.85)
                ctx.beginPath()
                ctx.addArc(center: CGPoint(x: 32.0, y: 27.0), radius: r, startAngle: -2.55, endAngle: -0.58, clockwise: false)
                ctx.strokePath()
            }
            if sp.stress >= 0.72 {
                let ny = 15.0 - a * 3.5
                PetVectorRenderer.drawVectorNote(in: ctx, x: 47.0, y: ny, color: amber)
            }
            ctx.restoreGState()

        case "joi":
            // Realistic subtle speaking warmth — no neon hologram rings at her feet!
            break

        case "whale":
            // Rising glossy glass voice bubbles beside cheek on open syllables
            if sp.mouthOpen {
                let aqua = isDark ? rgba(155, 231, 255, 0.90) : rgba(14, 165, 233, 0.88)
                PetVectorRenderer.drawGlassBubble(in: ctx, cx: 45.5, cy: 17.5 - a * 3.5, r: 1.8 + a * 0.7, stroke: aqua)
                if sp.stress >= 0.72 {
                    PetVectorRenderer.drawGlassBubble(in: ctx, cx: 49.5, cy: 12.5 - a * 2.5, r: 1.25, stroke: rgba(77, 107, 254, 0.85))
                }
            }

        case "claude", "gemini", "chatgpt", "grok":
            if sp.stress >= 0.68 && sp.mouthOpen {
                let col: CGColor = ch == "claude" ? rgba(217, 119, 87, 0.86 * a)
                    : ch == "gemini" ? rgba(107, 124, 255, 0.86 * a)
                    : ch == "chatgpt" ? rgba(16, 163, 127, 0.86 * a)
                    : (isDark ? rgba(226, 232, 240, 0.86 * a) : rgba(100, 116, 139, 0.86 * a))
                PetVectorRenderer.drawSparkle(in: ctx, cx: 47.5, cy: 17.5 - a * 3.0, r: 2.0 + a * 0.6, color: col)
            }

        default: // pup & golden
            // Crisp comic speaking accent lines beside cheek on stressed syllables
            if sp.stress >= 0.70 && sp.mouthOpen {
                let col = ch == "golden" ? rgba(245, 158, 11, 0.88 * a) : rgba(244, 114, 182, 0.88 * a)
                ctx.saveGState()
                ctx.setStrokeColor(col); ctx.setLineWidth(1.25)
                ctx.beginPath()
                ctx.move(to: CGPoint(x: 47.0, y: 21.0)); ctx.addLine(to: CGPoint(x: 51.0, y: 18.5))
                ctx.move(to: CGPoint(x: 48.0, y: 25.0)); ctx.addLine(to: CGPoint(x: 52.2, y: 24.5))
                ctx.strokePath()
                ctx.restoreGState()
            }
        }
    }
}
