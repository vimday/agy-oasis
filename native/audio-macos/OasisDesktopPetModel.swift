import AppKit
import CoreGraphics
import Foundation

// MARK: - 1. State & Protocol Models

struct DesktopPetMarketItem: Equatable {
    let symbol: String
    let label: String
    let price: String
    let barePrice: String
    let delta: String
    let dir: String // "up" | "down" | "flat"
}

struct DesktopPetState: Equatable {
    var visible = false
    var mirrored = false
    var autoHideOnMirror = true
    var character = "pup"        // "pup" | "golden" | "whale" | "rocky" | "joi" | "tars"
    var style = "auto"           // "auto" | persona / outfit / chassis skin per character
    var clipVolume: Double = 0
    var size = "md"              // "sm" | "md" | "lg" | "xl"
    var alwaysOnTop = true
    var showSpeechBubble = true
    var showMarketTicker = false
    var marketPriceOnly = false
    var autonomousRoam = false
    var smartPresence = false
    var temperament = "calm"     // "quiet" | "calm" | "playful"
    var zenMode = false
    var marketItems: [DesktopPetMarketItem] = []
    var satellites: [DesktopPetSatellite] = []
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
    var surfaceHex: String? = nil
    var fgHex: String? = nil
    var bondLevel = 1
    var humorPct: Int? = nil
    var conversationId: String? = nil

    var effectiveVisible: Bool {
        visible && !(mirrored && autoHideOnMirror)
    }

    var isChinese: Bool {
        locale.lowercased().hasPrefix("zh")
    }

    var isTraditionalChinese: Bool {
        let l = locale.lowercased()
        return l.hasPrefix("zh-tw") || l.hasPrefix("zh-hk") || l.hasPrefix("zh-hant")
    }

    static let aiPersonaSet: Set<String> = ["claude", "gemini", "chatgpt", "grok"]
    static func isAiPersona(_ character: String) -> Bool { aiPersonaSet.contains(character) }

    static func parse(_ obj: [String: Any], fallback: DesktopPetState = DesktopPetState()) -> DesktopPetState {
        var s = fallback
        if let v = obj["visible"] as? Bool { s.visible = v }
        if let m = obj["mirrored"] as? Bool { s.mirrored = m }
        if let a = obj["autoHideOnMirror"] as? Bool { s.autoHideOnMirror = a }
        if let ch = (obj["character"] as? String)?.lowercased(),
           (["pup", "golden", "whale", "rocky", "joi", "tars"].contains(ch) || aiPersonaSet.contains(ch) || PetAtlasCache.isCustomCharacter(ch)) {
            s.character = ch
        }
        if let raw = (obj["style"] as? String)?.lowercased() {
            let style = raw == "domestic" ? "sync" : raw
            if isStyleValid(style, for: s.character) { s.style = style }
        }
        if !isStyleValid(s.style, for: s.character) { s.style = "auto" }
        // Older helpers may omit audio policy. Never retain a previous unmuted volume.
        s.clipVolume = min(1, max(0, parseFiniteDouble(obj["clipVolume"]) ?? 0))
        if let sz = (obj["size"] as? String)?.lowercased(), ["sm", "md", "lg", "xl"].contains(sz) {
            s.size = sz
        }
        if let top = obj["alwaysOnTop"] as? Bool { s.alwaysOnTop = top }
        if let sb = obj["showSpeechBubble"] as? Bool { s.showSpeechBubble = sb }
        if let smt = obj["showMarketTicker"] as? Bool { s.showMarketTicker = smt }
        if let mpo = obj["marketPriceOnly"] as? Bool { s.marketPriceOnly = mpo }
        if let ar = obj["autonomousRoam"] as? Bool { s.autonomousRoam = ar }
        if let sp = obj["smartPresence"] as? Bool { s.smartPresence = sp }
        if let tmp = (obj["temperament"] as? String)?.lowercased(), ["quiet", "calm", "playful"].contains(tmp) {
            s.temperament = tmp
        }
        if let zm = obj["zenMode"] as? Bool { s.zenMode = zm }
        if obj["satellites"] is NSNull {
            s.satellites = []
        } else if obj["satellites"] != nil {
            s.satellites = DesktopPetSatellite.parseList(obj["satellites"])
        }
        if obj["marketItems"] is NSNull {
            s.marketItems = []
        } else if let rawItems = obj["marketItems"] as? [[String: Any]] {
            var parsedItems: [DesktopPetMarketItem] = []
            for raw in rawItems.prefix(3) {
                guard let price = (raw["price"] as? String).flatMap({ sanitizeSingleLine($0, maxLen: 16) }) else { continue }
                let barePrice = (raw["barePrice"] as? String).flatMap({ sanitizeSingleLine($0, maxLen: 16) }) ?? price
                let symbol = (raw["symbol"] as? String).flatMap({ sanitizeSingleLine($0, maxLen: 18) }) ?? ""
                let label = (raw["label"] as? String).flatMap({ sanitizeSingleLine($0, maxLen: 12) }) ?? symbol
                let delta = (raw["delta"] as? String).flatMap({ sanitizeSingleLine($0, maxLen: 10) }) ?? ""
                let rawDir = (raw["dir"] as? String)?.lowercased() ?? "flat"
                let dir = (rawDir == "up" || rawDir == "down") ? rawDir : "flat"
                parsedItems.append(DesktopPetMarketItem(symbol: symbol, label: label, price: price, barePrice: barePrice, delta: delta, dir: dir))
            }
            s.marketItems = parsedItems
        }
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
        if obj["surfaceHex"] is NSNull {
            s.surfaceHex = nil
        } else if let hex = obj["surfaceHex"] as? String, !hex.isEmpty {
            s.surfaceHex = String(hex.prefix(16))
        }
        if obj["fgHex"] is NSNull {
            s.fgHex = nil
        } else if let hex = obj["fgHex"] as? String, !hex.isEmpty {
            s.fgHex = String(hex.prefix(16))
        }
        if let bl = parseFiniteDouble(obj["bondLevel"]) {
            s.bondLevel = Int(max(1.0, min(5.0, bl)).rounded())
        }
        if let hp = parseFiniteDouble(obj["humorPct"]) {
            s.humorPct = Int(max(0.0, min(100.0, hp)).rounded())
        }
        if obj["conversationId"] is NSNull {
            s.conversationId = nil
        } else if let cid = obj["conversationId"] as? String {
            s.conversationId = sanitizeSingleLine(cid, maxLen: 128)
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

    static func defaultPose(for character: String) -> String {
        character == "joi" ? "coat" : "idle"
    }

    static func isStyleValid(_ style: String, for character: String) -> Bool {
        if style == "auto" { return true }
        switch character {
        case "joi":   return ["coat", "rain", "noir", "sync", "cyber", "billboard", "glitch", "hologram"].contains(style)
        case "whale": return ["sailor", "hoodie", "r1", "plush", "chibi"].contains(style)
        case "rocky": return ["basalt", "xenonite", "eva"].contains(style)
        case "tars":  return ["tars", "case", "endurance"].contains(style)
        case "pup", "golden": return ["royal", "knight", "holiday", "duo"].contains(style)
        default: return false
        }
    }

    static func resolvePoseKey(character: String, mood: String, style: String, altFrame: Bool) -> String {
        if character == "joi" {
            if mood == "sleep" { return "coat" }
            if mood == "error" { return "error" }
            if style == "hologram" { return "coat" }
            if style == "domestic" { return "sync" }
            if style != "auto" && isStyleValid(style, for: character) {
                return style == "glitch" ? "error" : style
            }
            switch mood {
            case "working": return "rain"
            case "waiting": return "coat"
            case "reading": return "noir"
            case "happy":   return "sync"
            default:        return "coat"
            }
        }
        if character == "whale" {
            if mood == "sleep" { return "sleep" }
            if mood == "error" { return "error" }
            if style == "sailor" { return "idle" }
            if ["hoodie", "r1", "plush", "chibi"].contains(style) { return style }
            switch mood {
            case "working", "reading", "waiting", "happy": return mood
            default: return "idle"
            }
        }
        if character == "rocky" {
            if mood == "sleep" { return "sleep" }
            if mood == "error" { return "error" }
            if style == "basalt" { return "idle" }
            if ["xenonite", "eva"].contains(style) { return style }
            switch mood {
            case "working", "reading", "waiting", "happy": return mood
            default: return "idle"
            }
        }
        if character == "tars" {
            if mood == "sleep" { return "sleep" }
            if style == "tars" { return "idle" }
            if ["case", "endurance"].contains(style) { return style }
            // Keep canonical orthographic 4-slab monolith for live Metal 3D articulation across idle/working/reading/waiting/happy/error
            return "idle"
        }
        if isAiPersona(character) {
            if mood == "sleep" { return "sleep" }
            if mood == "error" { return "error" }
            switch mood {
            case "working", "reading": return "working"
            case "waiting": return "waiting"
            case "happy":   return "happy"
            default:        return "idle"
            }
        }
        if mood == "sleep" { return "sleep" }
        if mood == "error" { return "error" }
        if ["royal", "knight", "holiday", "duo"].contains(style) { return style }
        if mood == "working" { return altFrame ? "working_b" : "working" }
        switch mood {
        case "reading", "waiting", "happy": return mood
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
    let kind: String      // "poke" | "tool" | "done" | "waiting" | "error" | "speech" | "stroll" | "chase" | "trick" | "spin" | "treat" | "dance" | "chat" | "cadence"
    let label: String?
    let quip: String?
    let durationMs: Int
    let humorPct: Int?
    let passive: Bool
    let urgent: Bool
    let taskDurationSec: Int?
    let cameo: String?
    let challenge: String?
    let hop: Bool
    let cadence: Int
    let conversationId: String?

    static func parse(_ obj: [String: Any]) -> DesktopPetEvent {
        let kind = (obj["kind"] as? String)?.lowercased() ?? "poke"
        let label = (obj["label"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 40) }
        let quip = (obj["quip"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 64) }
        let rawDur: Int
        if let d = DesktopPetState.parseFiniteDouble(obj["durationMs"]) {
            rawDur = Int(max(240.0, min(7000.0, d)).rounded())
        } else {
            rawDur = 2500
        }
        let humorPct = DesktopPetState.parseFiniteDouble(obj["humorPct"]).map { Int(max(0.0, min(100.0, $0)).rounded()) }
        let passive = (obj["passive"] as? Bool) == true
        let urgent = (obj["urgent"] as? Bool) == true
        let taskDurationSec = DesktopPetState.parseFiniteDouble(obj["taskDurationSec"]).map { Int(max(0.0, min(86400.0, $0)).rounded()) }
        let cameo = (obj["cameo"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0.lowercased(), maxLen: 20) }
        let challenge = (obj["challenge"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 20) }
        let hop = (obj["hop"] as? Bool) == true
        let cadence = DesktopPetState.parseFiniteDouble(obj["cadence"]).map { Int(max(0.0, min(12.0, $0)).rounded()) } ?? 0
        let conversationId = (obj["conversationId"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 128) }
        return DesktopPetEvent(
            kind: kind, label: label, quip: quip, durationMs: rawDur, humorPct: humorPct,
            passive: passive, urgent: urgent, taskDurationSec: taskDurationSec,
            cameo: cameo, challenge: challenge, hop: hop, cadence: cadence, conversationId: conversationId
        )
    }
}

struct PetLayoutMetrics {
    let panelSize: NSSize
    let charSize: CGFloat
    let pillFontSize: CGFloat
    let hitInsetX: CGFloat
    let proximityRadius: CGFloat
    let bottomMargin: CGFloat

    static func forSize(_ size: String, character: String = "pup") -> PetLayoutMetrics {
        let baseChar: CGFloat
        let basePanelW: CGFloat
        let headroom: CGFloat
        let pillFont: CGFloat
        switch size {
        case "sm": baseChar = 80;  basePanelW = 208; headroom = 60; pillFont = 10.0
        case "lg": baseChar = 136; basePanelW = 276; headroom = 68; pillFont = 11.5
        case "xl": baseChar = 176; basePanelW = 316; headroom = 74; pillFont = 12.0
        default:   baseChar = 104; basePanelW = 236; headroom = 62; pillFont = 10.5
        }
        // Optical height compensation for tall full-body figures (Joi & Blue Whale Girl).
        // Panel retains pill/FX headroom; pixel-exact alpha hit-mask + dynamic click-through keeps transparent margins 100% pass-through.
        let isTallAnime = character == "whale" || DesktopPetState.isAiPersona(character)
        let opticalScale: CGFloat = character == "joi" ? 1.34 : (isTallAnime ? 1.22 : 1.0)
        let effChar = floor((baseChar * opticalScale) / 2.0) * 2.0
        let sidePad: CGFloat = 64.0
        let proxR: CGFloat = 34.0
        let bottomPad: CGFloat = 56.0
        let panelW = max(basePanelW, effChar + sidePad * 2.0)
        let panelH = effChar + headroom + bottomPad
        let hitInsetX: CGFloat = character == "joi" ? floor(effChar * 0.30) : (isTallAnime ? floor(effChar * 0.22) : floor(effChar * 0.12))
        return PetLayoutMetrics(
            panelSize: NSSize(width: panelW, height: panelH),
            charSize: effChar, pillFontSize: pillFont, hitInsetX: hitInsetX,
            proximityRadius: proxR, bottomMargin: bottomPad
        )
    }

    var characterRect: CGRect {
        CGRect(x: floor((panelSize.width - charSize) / 2.0), y: bottomMargin, width: charSize, height: charSize)
    }

    var characterHitRect: CGRect { characterRect.insetBy(dx: hitInsetX, dy: floor(charSize * 0.06)) }
    var proximityRect: CGRect { CGRect(origin: .zero, size: panelSize) }
    var visualInsetX: CGFloat { max(0, characterRect.minX - 6.0) }
    var visualInsetBottom: CGFloat { max(0, bottomMargin - 6.0) }
}

struct PetRenderSnapshot {
    let state: DesktopPetState
    let effectiveMood: String
    let poseKey: String
    let previousCharacter: String?
    let previousPoseKey: String?
    let morphProgress: Double
    let phase: Double
    let isAnimating: Bool
    let pokeProgress: Double
    let comboBoost: Bool
    let isHovered: Bool
    let proximityWeight: Double
    let edgePeekTiltRad: CGFloat
    let activeQuip: String?
    let hoverX: Double
    let hoverY: Double
    let curiosityKind: PetCuriosityKind
    let curiosityProgress: Double
    let surpriseHaloProgress: Double
    let fxParticles: [PetParticle]
    let physicsPose: PetPhysicsPose
    let trick: PetTrickSnapshot
    let speech: PetSpeechFrame
    let lifePose: PetLifePose
    let skeleton: PetSkeletonUniforms
    let tarsReaction: PetTarsReactionState
    let tarsSlabRig: PetTarsSlabSpringState?
    let frameDt: Float
    let flowEnergy: Float
    let flowBeatSign: Float
    let walkStridePhase: Float
    let walkAmount: Float
    let walkDirection: Float
    let tarsSaluteProgress: Float
    let tarsWindmillProgress: Float
    let whaleTailBoost: Float
    let atlasSlice: PetAtlasFrameSlice?
    let hoveredSatellite: DesktopPetSatellite?
    let isWalking: Bool
}

// MARK: - Right-Click Native NSMenu Extension

extension OasisDesktopPetPanel {
    func buildContextMenu() -> NSMenu {
        let zh = state.isChinese
        let menu = NSMenu(title: zh ? (state.isTraditionalChinese ? "綠洲桌面伴侶" : "绿洲桌面伴侣") : "Oasis Desktop Pet")
        menu.delegate = self
        if let activity = buildActivityMenu() {
            let item = menu.addItem(withTitle: activity.title, action: nil, keyEquivalent: "")
            item.submenu = activity
            menu.addItem(.separator())
        }

        let chars: [(id: String, title: String)] = [
            ("pup", zh ? "线条小狗 · 小白" : "Maltese (Line Pup)"),
            ("golden", zh ? "线条小狗 · 小金毛" : "Golden (Line Pup)"),
            ("whale", zh ? "蓝鲸娘 · 蓝色大肥鱼" : "Blue Whale · DeepSeek"),
            ("rocky", zh ? "石头 · Rocky" : "Rocky · Eridian"),
            ("joi", zh ? "Joi · 光影伴侣" : "Joi · Companion"),
            ("tars", zh ? "TARS · 星际穿越" : "TARS · Interstellar"),
        ]
        for item in chars {
            let mi = NSMenuItem(title: item.title, action: #selector(menuSelectCharacter(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = item.id; mi.state = (state.character == item.id) ? .on : .off
            menu.addItem(mi)
        }
        menu.addItem(.separator())
        let aiChars: [(id: String, title: String)] = [
            ("claude", zh ? "Claude 娘 · 小C" : "Claude · Scholar"),
            ("gemini", zh ? "Gemini · 双子星" : "Gemini · Twin-Star"),
            ("chatgpt", zh ? "ChatGPT · 白龙娘" : "ChatGPT · Senpai"),
            ("grok", zh ? "Grok · 暗夜双马尾" : "Grok · Red Panda"),
        ]
        for item in aiChars {
            let mi = NSMenuItem(title: item.title, action: #selector(menuSelectCharacter(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = item.id; mi.state = (state.character == item.id) ? .on : .off
            menu.addItem(mi)
        }
        let customCompanions = PetAtlasCache.listCustomCompanions()
        if !customCompanions.isEmpty {
            menu.addItem(.separator())
            for custom in customCompanions {
                let title = "✦ " + ((zh ? custom.zhName : nil) ?? custom.name)
                let mi = NSMenuItem(title: title, action: #selector(menuSelectCharacter(_:)), keyEquivalent: "")
                mi.target = self; mi.representedObject = custom.characterId; mi.state = (state.character == custom.characterId) ? .on : .off
                menu.addItem(mi)
            }
        }

        if state.character == "joi" {
            menu.addItem(.separator())
            let styleItem = NSMenuItem(title: zh ? "Joi 穿搭造型" : "Joi Outfit", action: nil, keyEquivalent: "")
            let styleSub = NSMenu(title: "Joi Outfit")
            let styles: [(id: String, title: String)] = [
                ("auto", zh ? "自动换装 (跟随状态)" : "Auto (Mood-Synced)"),
                ("coat", zh ? "风衣长靴 (默认)" : "Wool Coat (Default)"),
                ("hologram", zh ? "全息投影" : "Hologram"),
                ("rain", zh ? "雨夜透明雨衣" : "Clear PVC Raincoat"),
                ("noir", zh ? "暗夜丝绒旗袍" : "Noir Cheongsam"),
                ("sync", zh ? "丝绸晚礼 (流光)" : "Pearl Silk Gown"),
                ("cyber", zh ? "午夜霓虹风衣" : "Cyber Editorial"),
                ("billboard", zh ? "霓虹夜幕装" : "Neon Billboard"),
                ("glitch", zh ? "柔光关切神态" : "Concerned Pose"),
            ]
            for st in styles {
                let mi = NSMenuItem(title: st.title, action: #selector(menuSelectStyle(_:)), keyEquivalent: "")
                mi.target = self; mi.representedObject = st.id; mi.state = (state.style == st.id) ? .on : .off
                styleSub.addItem(mi)
            }
            styleItem.submenu = styleSub
            menu.addItem(styleItem)
            menu.addItem(joiClipMenuItem())
        } else if state.character == "pup" || state.character == "golden" {
            menu.addItem(.separator())
            let styleItem = NSMenuItem(title: zh ? "线条小狗官方造型" : "Moonlab Official Look", action: nil, keyEquivalent: "")
            let styleSub = NSMenu(title: "Moonlab Look")
            let styles: [(id: String, title: String)] = [
                ("auto", zh ? "自动多态 (8 种表情动作)" : "Auto (8 Mood Poses)"),
                ("royal", zh ? "国王王座 (金冠名场面)" : "Royal Throne"),
                ("knight", zh ? "勇敢小骑士 (宝剑圆盾)" : "Brave Knight"),
                ("holiday", zh ? "圣诞小红帽围巾" : "Festive Scarf"),
                ("duo", zh ? "双狗贴贴 (小白×小金毛)" : "Besties Duo"),
            ]
            for st in styles {
                let mi = NSMenuItem(title: st.title, action: #selector(menuSelectStyle(_:)), keyEquivalent: "")
                mi.target = self; mi.representedObject = st.id
                let active = (state.style == st.id) || (st.id == "auto" && !["royal", "knight", "holiday", "duo"].contains(state.style))
                mi.state = active ? .on : .off
                styleSub.addItem(mi)
            }
            styleItem.submenu = styleSub
            menu.addItem(styleItem)
        } else if state.character == "whale" {
            menu.addItem(.separator())
            let styleItem = NSMenuItem(title: zh ? "蓝鲸娘造型" : "Whale Outfit", action: nil, keyEquivalent: "")
            let styleSub = NSMenu(title: "Whale Outfit")
            let styles: [(id: String, title: String)] = [
                ("auto", zh ? "自动多态 (7 种情绪)" : "Auto (7 Mood Poses)"),
                ("sailor", zh ? "深海蓝白水手服" : "DeepSeek Sailor"),
                ("hoodie", zh ? "软糯鲸鱼连帽衫" : "Cozy Whale Hoodie"),
                ("r1", zh ? "R1 星光推理披风" : "R1 Starlight Sage"),
                ("chibi", state.isTraditionalChinese ? "Q 版藍鯨娘" : zh ? "Q 版蓝鲸娘" : "Chibi Whale"),
                ("plush", zh ? "蓝色大肥鱼本体" : "Chubby Whale Mascot"),
            ]
            for st in styles {
                let mi = NSMenuItem(title: st.title, action: #selector(menuSelectStyle(_:)), keyEquivalent: "")
                mi.target = self; mi.representedObject = st.id
                let active = (state.style == st.id) || (st.id == "auto" && !["sailor", "hoodie", "r1", "plush", "chibi"].contains(state.style))
                mi.state = active ? .on : .off
                styleSub.addItem(mi)
            }
            styleItem.submenu = styleSub
            menu.addItem(styleItem)
        } else if state.character == "rocky" {
            menu.addItem(.separator())
            let styleItem = NSMenuItem(title: zh ? "Rocky 工程涂装" : "Rocky Suit", action: nil, keyEquivalent: "")
            let styleSub = NSMenu(title: "Rocky Suit")
            let styles: [(id: String, title: String)] = [
                ("auto", zh ? "自动多态 (含碰拳)" : "Auto (7 Mood Poses)"),
                ("basalt", zh ? "玄武岩 · 橄榄工装" : "Basalt Engineer"),
                ("xenonite", zh ? "琥珀氙石晶甲" : "Xenonite Crystal Armor"),
                ("eva", zh ? "圣母号深空 EVA" : "Hail Mary EVA Suit"),
            ]
            for st in styles {
                let mi = NSMenuItem(title: st.title, action: #selector(menuSelectStyle(_:)), keyEquivalent: "")
                mi.target = self; mi.representedObject = st.id
                let active = (state.style == st.id) || (st.id == "auto" && !["basalt", "xenonite", "eva"].contains(state.style))
                mi.state = active ? .on : .off
                styleSub.addItem(mi)
            }
            styleItem.submenu = styleSub
            menu.addItem(styleItem)
        } else if state.character == "tars" {
            menu.addItem(.separator())
            let styleItem = NSMenuItem(title: zh ? "TARS 机身涂装" : "TARS Chassis", action: nil, keyEquivalent: "")
            let styleSub = NSMenu(title: "TARS Chassis")
            let styles: [(id: String, title: String)] = [
                ("auto", zh ? "自动多态 (7 种姿态)" : "Auto (7 Tactical Poses)"),
                ("tars", zh ? "拉丝钛金 (TARS)" : "Brushed Titanium (TARS)"),
                ("case", zh ? "哑光石墨 (CASE)" : "Matte Graphite (CASE)"),
                ("endurance", zh ? "永恒号陶瓷白 EVA" : "Endurance Ceramic EVA"),
            ]
            for st in styles {
                let mi = NSMenuItem(title: st.title, action: #selector(menuSelectStyle(_:)), keyEquivalent: "")
                mi.target = self; mi.representedObject = st.id
                let active = (state.style == st.id) || (st.id == "auto" && !["tars", "case", "endurance"].contains(state.style))
                mi.state = active ? .on : .off
                styleSub.addItem(mi)
            }
            styleItem.submenu = styleSub
            menu.addItem(styleItem)
        }

        menu.addItem(.separator())
        let playItem = NSMenuItem(title: zh ? "✦ 快速互动" : "✦ Quick Play", action: nil, keyEquivalent: "")
        let playSub = NSMenu(title: "Quick Play")
        let dog = state.style == "auto" && PetArtCache.usesBuiltInDog(state.character)
        if (state.character == "joi" || (state.character == "whale" && state.style == "chibi"))
            && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            playSub.addItem(withTitle: zh ? "轻点手掌打招呼 · 拖动手掌引导动作" : "Tap a hand to greet · Drag it to guide the gesture", action: nil, keyEquivalent: "")
        }
        if dog && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            playSub.addItem(withTitle: zh ? "待机时点爪击掌 · 拖爪挥手" : "When idle, tap a paw or drag it to wave", action: nil, keyEquivalent: "")
        }
        playSub.addItem(withTitle: zh ? "长按后滑动揉一揉 · 拖身体移动" : "Hold and rub · Drag the body to move", action: nil, keyEquivalent: "")
        let canWalk = !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion && canOfferWalkMenu
        if !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion && canWalkCurrentLook {
            let hint = PetGaitClock.facesViewer(state.character)
                ? (zh ? "按住 ⌥ 轻点，让伴侣走近" : "Option-click to come closer")
                : (zh ? "按住 ⌥ 左右拖动，带伴侣散步" : "Option-drag sideways to lead a walk")
            playSub.addItem(withTitle: hint, action: nil, keyEquivalent: "")
        }
        playSub.addItem(.separator())
        let walkingNow = physicsState.isStrolling && physicsState.continuousWalk
        let plays: [(id: String, title: String)] = [
            ("chat", zh ? "💬 闲聊一句" : "💬 Chat / Random Quip"),
            ("signature_trick", PetTrickQuips.signatureMenuTitle(character: state.character, zh: zh)),
            ("tars_pinwheel", zh ? "星形风车翻滚 ✦" : "Pinwheel Asterisk Roll ✦"),
            ("dance", zh ? "四拍欢庆舞 ♪" : "Celebration Dance ♪"),
            ("toss_treat", zh ? "投喂零食 / 白米饭 / 棱镜" : "Toss Treat / Rice / Prism"),
            ("spin_flourish", zh ? "元气轻跃 ✦" : "Playful Flourish ✦"),
            ("stroll", walkingNow
                ? (zh ? "停止步行 ⏹" : "Stop Walking ⏹")
                : (zh ? "持续循环步行 🐾" : "Continuous Walk 🐾")),
            ("chase", zh ? "追逐鼠标光标 🎯" : "Playful Cursor Chase 🎯"),
            ("hologram_morph", zh ? "随机变装秀" : "Surprise Morph Show"),
            ("amaze_chord", zh ? "演奏专属和弦 ♪" : "Play Chime Chord ♪"),
        ]
        for pl in plays {
            if pl.id == "tars_pinwheel" && state.character != "tars" { continue }
            if pl.id == "hologram_morph" && (DesktopPetState.isAiPersona(state.character) || PetAtlasCache.isCustomCharacter(state.character)) { continue }
            if pl.id == "stroll" && !canWalk { continue }
            if pl.id == "chase" && (!canWalkCurrentLook || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion || PetGaitClock.facesViewer(state.character)) { continue }
            let mi = NSMenuItem(title: pl.title, action: #selector(menuQuickPlay(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = pl.id
            playSub.addItem(mi)
        }
        playItem.submenu = playSub
        menu.addItem(playItem)

        menu.addItem(.separator())
        for sz in [("sm", zh ? "尺寸: S (小)" : "Size: S"), ("md", zh ? "尺寸: M (中)" : "Size: M"), ("lg", zh ? "尺寸: L (大)" : "Size: L"), ("xl", zh ? "尺寸: XL (特大)" : "Size: XL")] {
            let mi = NSMenuItem(title: sz.1, action: #selector(menuSelectSize(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = sz.0; mi.state = (state.size == sz.0) ? .on : .off
            menu.addItem(mi)
        }

        menu.addItem(.separator())
        let snapItem = NSMenuItem(title: zh ? "吸附到角落" : "Snap to Corner", action: nil, keyEquivalent: "")
        let snapSub = NSMenu(title: "Corner")
        for (id, title) in [("bottomRight", zh ? "右下角" : "Bottom Right"), ("bottomLeft", zh ? "左下角" : "Bottom Left"), ("topRight", zh ? "右上角" : "Top Right")] {
            let mi = NSMenuItem(title: title, action: #selector(menuSelectAnchor(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = id; mi.state = (state.anchor == id) ? .on : .off
            snapSub.addItem(mi)
        }
        snapItem.submenu = snapSub
        menu.addItem(snapItem)

        let peekItem = NSMenuItem(
            title: zh ? (isEdgeTucked ? "从边缘出来" : "靠边探头 (Peek-a-Boo)") : (isEdgeTucked ? "Step Out from Edge" : "Peek at Screen Edge"),
            action: #selector(menuToggleEdgePeek(_:)),
            keyEquivalent: ""
        )
        peekItem.target = self; peekItem.state = isEdgeTucked ? .on : .off
        menu.addItem(peekItem)

        let bubbleItem = NSMenuItem(title: zh ? "状态气泡" : "Speech Bubbles", action: #selector(menuToggleSpeechBubble(_:)), keyEquivalent: "")
        bubbleItem.target = self; bubbleItem.state = state.showSpeechBubble ? .on : .off
        menu.addItem(bubbleItem)

        let marketItem = NSMenuItem(title: zh ? "桌面行情" : "Market Ticker", action: nil, keyEquivalent: "")
        let marketSub = NSMenu(title: "Market Ticker")
        let showMarketMi = NSMenuItem(title: zh ? "显示行情" : "Show Ticker", action: #selector(menuToggleMarketTicker(_:)), keyEquivalent: "")
        showMarketMi.target = self; showMarketMi.state = state.showMarketTicker ? .on : .off
        marketSub.addItem(showMarketMi)
        let priceOnlyMi = NSMenuItem(title: zh ? "仅显示价格" : "Price Only", action: #selector(menuToggleMarketPriceOnly(_:)), keyEquivalent: "")
        priceOnlyMi.target = self; priceOnlyMi.state = state.marketPriceOnly ? .on : .off
        priceOnlyMi.isEnabled = state.showMarketTicker
        marketSub.addItem(priceOnlyMi)
        marketItem.submenu = marketSub
        menu.addItem(marketItem)

        let roamItem = NSMenuItem(title: zh ? "自由漫步" : "Autonomous Roam", action: #selector(menuToggleAutonomousRoam(_:)), keyEquivalent: "")
        roamItem.target = self; roamItem.state = state.autonomousRoam ? .on : .off
        if canWalk { menu.addItem(roamItem) }

        let smartItem = NSMenuItem(title: zh ? "智能防打扰" : "Smart Presence", action: #selector(menuToggleSmartPresence(_:)), keyEquivalent: "")
        smartItem.target = self; smartItem.state = state.smartPresence ? .on : .off
        menu.addItem(smartItem)

        let tempItem = NSMenuItem(title: zh ? "陪伴克制度" : "Temperament", action: nil, keyEquivalent: "")
        let tempSub = NSMenu(title: "Temperament")
        for (id, title) in [
            ("quiet", zh ? "安静专注 (Quiet)" : "Quiet (Minimal Motion)"),
            ("calm", zh ? "温和优雅 (Calm · 默认)" : "Calm (Default)"),
            ("playful", zh ? "灵动活泼 (Playful)" : "Playful (Expressive)"),
        ] {
            let mi = NSMenuItem(title: title, action: #selector(menuSelectTemperament(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = id; mi.state = (state.temperament == id) ? .on : .off
            tempSub.addItem(mi)
        }
        tempItem.submenu = tempSub
        menu.addItem(tempItem)

        let topItem = NSMenuItem(title: zh ? "始终置顶" : "Always on Top", action: #selector(menuToggleAlwaysOnTop(_:)), keyEquivalent: "")
        topItem.target = self; topItem.state = state.alwaysOnTop ? .on : .off
        menu.addItem(topItem)

        let focusItem = NSMenuItem(title: zh ? "聚焦 Antigravity" : "Focus Antigravity", action: #selector(menuFocusHost(_:)), keyEquivalent: "")
        focusItem.target = self
        menu.addItem(focusItem)

        menu.addItem(.separator())
        let hideItem = NSMenuItem(title: zh ? "隐藏桌面伙伴" : "Hide Desktop Pet", action: #selector(menuHidePet(_:)), keyEquivalent: "")
        hideItem.target = self
        menu.addItem(hideItem)
        if state.isTraditionalChinese { PetZhTw.apply(to: menu) }
        return menu
    }

    @objc private func menuToggleEdgePeek(_ sender: NSMenuItem) {
        toggleEdgePeekMode()
    }

    @objc private func menuSelectAnchor(_ sender: NSMenuItem) {
        guard let anc = sender.representedObject as? String, ["bottomRight", "bottomLeft", "topRight"].contains(anc) else { return }
        clearEdgeTuck()
        let next = syncLockedState({ $0.anchor = anc; $0.x = nil; $0.y = nil }, fields: ["anchor", "x", "y"])
        applyOnMain(next)
        emitPetAction(["action": "setAnchor", "anchor": anc])
    }

    @objc private func menuToggleSpeechBubble(_ sender: NSMenuItem) {
        let show = !state.showSpeechBubble
        if !show { activeQuip = nil; bubbleUntil = 0; cancelBubbleWorkItem() }
        let next = syncLockedState({ $0.showSpeechBubble = show }, fields: ["showSpeechBubble"])
        applyOnMain(next)
        emitPetAction(["action": "setShowSpeechBubble", "showSpeechBubble": show])
    }

    @objc private func menuToggleMarketTicker(_ sender: NSMenuItem) {
        let show = !state.showMarketTicker
        let next = syncLockedState({ $0.showMarketTicker = show }, fields: ["showMarketTicker"])
        applyOnMain(next)
        emitPetAction(["action": "setShowMarketTicker", "showMarketTicker": show])
    }

    @objc private func menuToggleMarketPriceOnly(_ sender: NSMenuItem) {
        let only = !state.marketPriceOnly
        let next = syncLockedState({ $0.marketPriceOnly = only }, fields: ["marketPriceOnly"])
        applyOnMain(next)
        emitPetAction(["action": "setMarketPriceOnly", "marketPriceOnly": only])
    }

    @objc private func menuSelectCharacter(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String,
              (["pup", "golden", "whale", "rocky", "joi", "tars"].contains(id) || DesktopPetState.isAiPersona(id) || PetAtlasCache.isCustomCharacter(id)) else { return }
        activeQuip = nil; bubbleUntil = 0; cancelBubbleWorkItem()
        let next = syncLockedState({
            $0.character = id
            if !DesktopPetState.isStyleValid($0.style, for: id) || PetAtlasCache.isCustomCharacter(id) { $0.style = "auto" }
        }, fields: ["character", "style"])
        applyOnMain(next)
        emitPetAction(["action": "setCharacter", "character": id])
    }

    @objc private func menuToggleAutonomousRoam(_ sender: NSMenuItem) {
        let on = !state.autonomousRoam
        let next = syncLockedState({ $0.autonomousRoam = on }, fields: ["autonomousRoam"])
        applyOnMain(next)
        emitPetAction(["action": "setAutonomousRoam", "autonomousRoam": on])
    }

    @objc private func menuToggleSmartPresence(_ sender: NSMenuItem) {
        let on = !state.smartPresence
        let next = syncLockedState({ $0.smartPresence = on }, fields: ["smartPresence"])
        applyOnMain(next)
        emitPetAction(["action": "setSmartPresence", "smartPresence": on])
    }

    @objc private func menuSelectTemperament(_ sender: NSMenuItem) {
        guard let tmp = sender.representedObject as? String, ["quiet", "calm", "playful"].contains(tmp) else { return }
        let next = syncLockedState({ $0.temperament = tmp }, fields: ["temperament"])
        applyOnMain(next)
        emitPetAction(["action": "setTemperament", "temperament": tmp])
    }

    @objc private func menuSelectStyle(_ sender: NSMenuItem) {
        guard let st = sender.representedObject as? String,
              DesktopPetState.isStyleValid(st, for: state.character) else { return }
        presentation.standingLook = nil
        presentation.deferredPlay = nil
        cancelMorphShowItems()
        if physicsState.isWalking { physicsState.cancelLocomotion(resetGait: true) }
        let next = syncLockedState({ $0.style = st }, fields: ["style"])
        applyOnMain(next)
        emitPetAction(["action": "setStyle", "style": st])
    }

    private func joiClipMenuItem() -> NSMenuItem {
        let title = clipText("Joi Local Video", "Joi 本地视频", "Joi 本機影片")
        let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        let clips = NSMenu(title: title)
        clips.autoenablesItems = false
        func add(_ label: String, _ selector: Selector, enabled: Bool = true) {
            let command = clips.addItem(withTitle: label, action: selector, keyEquivalent: "")
            command.target = self
            command.isEnabled = enabled
        }
        let selected = hasJoiClip
        add(clipText("Choose Video…", "选择视频…", "選擇影片…"), #selector(menuChooseJoiClip(_:)))
        clips.addItem(.separator())
        add(clipText("Play", "播放", "播放"), #selector(menuPlayJoiClip(_:)), enabled: selected)
        add(clipText("Play Muted", "静音播放", "靜音播放"), #selector(menuPlayJoiClipMuted(_:)), enabled: selected)
        add(clipText("Stop", "停止播放", "停止播放"), #selector(menuStopJoiClip(_:)), enabled: isPlayingJoiClip)
        if hasCustomJoiClip {
            clips.addItem(.separator())
            add(clipText("Unlink Video", "取消视频关联", "取消影片連結"), #selector(menuForgetJoiClip(_:)))
        }
        item.submenu = clips
        return item
    }

    @objc private func menuChooseJoiClip(_ sender: NSMenuItem) { chooseJoiClip() }
    @objc private func menuPlayJoiClip(_ sender: NSMenuItem) { playJoiClip() }
    @objc private func menuPlayJoiClipMuted(_ sender: NSMenuItem) { playJoiClipMuted() }
    @objc private func menuStopJoiClip(_ sender: NSMenuItem) { stopJoiClip() }
    @objc private func menuForgetJoiClip(_ sender: NSMenuItem) { if state.character == "joi" { forgetJoiClip() } }

    @objc private func menuQuickPlay(_ sender: NSMenuItem) {
        guard let actionId = sender.representedObject as? String else { return }
        if actionId == "chat" { triggerChatQuip(); return }
        handleQuickPlay(actionId)
    }

    @objc private func menuSelectSize(_ sender: NSMenuItem) {
        guard let sz = sender.representedObject as? String, ["sm", "md", "lg", "xl"].contains(sz) else { return }
        let next = syncLockedState({ $0.size = sz }, fields: ["size"])
        applyOnMain(next)
        emitPetAction(["action": "setSize", "size": sz])
    }

    @objc private func menuToggleAlwaysOnTop(_ sender: NSMenuItem) {
        let top = !state.alwaysOnTop
        let next = syncLockedState({ $0.alwaysOnTop = top }, fields: ["alwaysOnTop"])
        applyOnMain(next)
        emitPetAction(["action": "setAlwaysOnTop", "alwaysOnTop": top])
    }

    @objc func menuFocusHost(_ sender: NSMenuItem) {
        activateHostApplication()
        var payload: [String: Any] = ["action": "focusHost"]
        if let id = sender.representedObject as? String { payload["conversationId"] = id }
        emitPetAction(payload)
    }

    @objc private func menuHidePet(_ sender: NSMenuItem) {
        _ = syncLockedState({ $0.visible = false }, fields: ["visible"], guardLocal: true)
        state.visible = false
        hideAndRelease()
        emitPetAction(["action": "hide"])
    }
}
