import AppKit
import CoreGraphics
import Foundation

// MARK: - 1. State & Protocol Models

struct DesktopPetState: Equatable {
    var visible = false
    var mirrored = false
    var autoHideOnMirror = true
    var character = "pup"        // "pup" | "golden" | "rocky" | "joi"
    var size = "md"              // "sm" | "md" | "lg"
    var alwaysOnTop = true
    var showSpeechBubble = true
    var anchor = "bottomRight"   // "bottomRight" | "bottomLeft" | "topRight" | "custom"
    var x: Double? = nil
    var y: Double? = nil
    var mood = "idle"            // "idle" | "working" | "reading" | "waiting" | "happy" | "error" | "sleep"
    var statusLabel: String? = nil
    var toolName: String? = nil
    var tps: Double? = nil
    var ctxPct: Int? = nil
    var locale = "en"
    var isDark: Bool? = nil
    var accentHex: String? = nil

    var effectiveVisible: Bool {
        visible && !(mirrored && autoHideOnMirror)
    }

    var isChinese: Bool {
        locale.lowercased().hasPrefix("zh")
    }

    static func parse(_ obj: [String: Any], fallback: DesktopPetState = DesktopPetState()) -> DesktopPetState {
        var s = fallback
        if let v = obj["visible"] as? Bool { s.visible = v }
        if let m = obj["mirrored"] as? Bool { s.mirrored = m }
        if let a = obj["autoHideOnMirror"] as? Bool { s.autoHideOnMirror = a }
        if let ch = (obj["character"] as? String)?.lowercased(), ["pup", "golden", "rocky", "joi"].contains(ch) {
            s.character = ch
        }
        if let sz = (obj["size"] as? String)?.lowercased(), ["sm", "md", "lg"].contains(sz) {
            s.size = sz
        }
        if let top = obj["alwaysOnTop"] as? Bool { s.alwaysOnTop = top }
        if let sb = obj["showSpeechBubble"] as? Bool { s.showSpeechBubble = sb }
        if let anc = obj["anchor"] as? String {
            switch anc {
            case "bottomRight", "bottomLeft", "topRight", "custom": s.anchor = anc
            default: break
            }
        }
        if obj["x"] is NSNull {
            s.x = nil
        } else if let xVal = parseFiniteDouble(obj["x"]) {
            s.x = max(-32768.0, min(32768.0, xVal))
        }
        if obj["y"] is NSNull {
            s.y = nil
        } else if let yVal = parseFiniteDouble(obj["y"]) {
            s.y = max(-32768.0, min(32768.0, yVal))
        }
        if let rawMood = (obj["mood"] as? String)?.lowercased() {
            s.mood = normalizeMood(rawMood)
        }
        if obj["statusLabel"] is NSNull {
            s.statusLabel = nil
        } else if let lbl = obj["statusLabel"] as? String {
            s.statusLabel = sanitizeSingleLine(lbl, maxLen: 40)
        }
        if obj["toolName"] is NSNull {
            s.toolName = nil
        } else if let tool = obj["toolName"] as? String {
            s.toolName = sanitizeSingleLine(tool, maxLen: 32)
        }
        if obj["tps"] is NSNull {
            s.tps = nil
        } else if let t = parseFiniteDouble(obj["tps"]) {
            s.tps = max(0, min(9999, t))
        }
        if obj["ctxPct"] is NSNull {
            s.ctxPct = nil
        } else if let pct = parseFiniteDouble(obj["ctxPct"]) {
            s.ctxPct = Int(max(0.0, min(100.0, pct)).rounded())
        }
        if let loc = obj["locale"] as? String, !loc.isEmpty {
            s.locale = String(loc.prefix(16))
        }
        if obj["isDark"] is NSNull {
            s.isDark = nil
        } else if let dark = obj["isDark"] as? Bool {
            s.isDark = dark
        }
        if obj["accentHex"] is NSNull {
            s.accentHex = nil
        } else if let hex = obj["accentHex"] as? String, !hex.isEmpty {
            s.accentHex = String(hex.prefix(16))
        }
        return s
    }

    static func normalizeMood(_ raw: String) -> String {
        switch raw {
        case "working", "thinking", "solving", "composing": return "working"
        case "reading", "searching": return "reading"
        case "waiting", "awaiting", "breathing": return "waiting"
        case "happy", "complete", "done": return "happy"
        case "error", "alert": return "error"
        case "sleep", "sleeping", "zen": return "sleep"
        default: return "idle"
        }
    }

    static func sanitizeSingleLine(_ raw: String, maxLen: Int) -> String? {
        var out = ""
        out.reserveCapacity(min(raw.count, maxLen))
        var prevSpace = true
        for scalar in raw.unicodeScalars {
            if scalar.value < 0x20 || scalar.value == 0x7F || CharacterSet.whitespacesAndNewlines.contains(scalar) {
                if !prevSpace { out.append(" "); prevSpace = true }
            } else {
                out.unicodeScalars.append(scalar)
                prevSpace = false
            }
            if out.count >= maxLen { break }
        }
        let trimmed = out.trimmingCharacters(in: .whitespaces)
        return trimmed.isEmpty ? nil : trimmed
    }

    static func parseFiniteDouble(_ raw: Any?) -> Double? {
        if let n = raw as? NSNumber {
            if CFGetTypeID(n) == CFBooleanGetTypeID() { return nil }
            let d = n.doubleValue
            return d.isFinite ? d : nil
        }
        if let d = raw as? Double, d.isFinite { return d }
        if let i = raw as? Int { return Double(i) }
        return nil
    }
}

struct DesktopPetEvent {
    let kind: String      // "poke" | "tool" | "done" | "waiting" | "error" | "speech"
    let label: String?
    let quip: String?
    let durationMs: Int

    static func parse(_ obj: [String: Any]) -> DesktopPetEvent {
        let kind = (obj["kind"] as? String)?.lowercased() ?? "poke"
        let label = (obj["label"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 40) }
        let quip = (obj["quip"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 64) }
        let rawDur: Int
        if let d = DesktopPetState.parseFiniteDouble(obj["durationMs"]) {
            rawDur = Int(max(600.0, min(6000.0, d)).rounded())
        } else {
            rawDur = 2500
        }
        return DesktopPetEvent(kind: kind, label: label, quip: quip, durationMs: rawDur)
    }
}

struct PetLayoutMetrics {
    let panelSize: NSSize
    let charSize: CGFloat
    let pillFontSize: CGFloat

    static func forSize(_ size: String) -> PetLayoutMetrics {
        switch size {
        case "sm": return PetLayoutMetrics(panelSize: NSSize(width: 176, height: 106), charSize: 58, pillFontSize: 9.5)
        case "lg": return PetLayoutMetrics(panelSize: NSSize(width: 246, height: 164), charSize: 92, pillFontSize: 11.0)
        default:   return PetLayoutMetrics(panelSize: NSSize(width: 210, height: 134), charSize: 74, pillFontSize: 10.5)
        }
    }

    var characterRect: CGRect {
        CGRect(x: floor((panelSize.width - charSize) / 2.0), y: 6.0, width: charSize, height: charSize)
    }

    var characterHitRect: CGRect { characterRect.insetBy(dx: -4.0, dy: -4.0) }
}

struct PetRenderSnapshot {
    let state: DesktopPetState
    let effectiveMood: String
    let phase: Double
    let blinking: Bool
    let isAnimating: Bool
    let pokeProgress: Double  // 0...1 while poke hop is active, 0 otherwise
    let comboBoost: Bool
    let isHovered: Bool
    let activeQuip: String?
}
