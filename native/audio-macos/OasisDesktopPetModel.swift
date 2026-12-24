import AppKit
import CoreGraphics
import Foundation

// MARK: - 1. State & Protocol Models

struct DesktopPetState: Equatable {
    var visible = false
    var mirrored = false
    var autoHideOnMirror = true
    var character = "pup"        // "pup" | "golden" | "whale" | "rocky" | "joi" | "tars"
    var style = "auto"           // "auto" | persona / outfit / chassis skin per character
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
        if let ch = (obj["character"] as? String)?.lowercased(),
           ["pup", "golden", "whale", "rocky", "joi", "tars"].contains(ch) {
            s.character = ch
        }
        if let st = (obj["style"] as? String)?.lowercased(),
           ["auto", "billboard", "cyber", "rain", "noir", "domestic", "coat", "sync", "glitch",
            "royal", "knight", "holiday", "duo",
            "sailor", "hoodie", "r1", "plush",
            "basalt", "xenonite", "eva",
            "tars", "case", "endurance"].contains(st) {
            s.style = st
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

    static func defaultPose(for character: String) -> String {
        character == "joi" ? "billboard" : "idle"
    }

    static func resolvePoseKey(character: String, mood: String, style: String, altFrame: Bool) -> String {
        if character == "joi" {
            if mood == "sleep" { return "" }
            if mood == "error" { return "error" }
            if ["billboard", "cyber", "rain", "noir", "domestic", "coat", "sync", "glitch"].contains(style) {
                return style == "glitch" ? "error" : style
            }
            switch mood {
            case "working": return "rain"
            case "waiting": return "coat"
            case "reading": return "noir"
            case "happy":   return "domestic"
            default:        return "billboard"
            }
        }
        if character == "whale" {
            if mood == "sleep" { return "sleep" }
            if mood == "error" { return "error" }
            if ["hoodie", "r1", "plush"].contains(style) { return style }
            switch mood {
            case "working", "reading", "waiting", "happy": return mood
            default: return "idle"
            }
        }
        if character == "rocky" {
            if mood == "sleep" { return "sleep" }
            if mood == "error" { return "error" }
            if ["xenonite", "eva"].contains(style) { return style }
            switch mood {
            case "working", "reading", "waiting", "happy": return mood
            default: return "idle"
            }
        }
        if character == "tars" {
            if mood == "sleep" { return "sleep" }
            if mood == "error" { return "error" }
            if ["case", "endurance"].contains(style) { return style }
            switch mood {
            case "working", "reading", "waiting", "happy": return mood
            default: return "idle"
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
        case "sm": return PetLayoutMetrics(panelSize: NSSize(width: 204, height: 132), charSize: 80, pillFontSize: 10.0)
        case "lg": return PetLayoutMetrics(panelSize: NSSize(width: 276, height: 204), charSize: 136, pillFontSize: 11.5)
        default:   return PetLayoutMetrics(panelSize: NSSize(width: 236, height: 164), charSize: 104, pillFontSize: 10.5)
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
    let poseKey: String
    let previousPoseKey: String?
    let morphProgress: Double // 0...1 during scan-wipe / pop-bounce morph, 1.0 when settled
    let phase: Double
    let isAnimating: Bool
    let pokeProgress: Double  // 0...1 while poke hop is active, 0 otherwise
    let comboBoost: Bool
    let isHovered: Bool
    let activeQuip: String?
    let hoverX: Double
    let hoverY: Double
    let curiosityKind: PetCuriosityKind
    let curiosityProgress: Double
    let surpriseHaloProgress: Double
    let fxParticles: [PetParticle]
    let physicsPose: PetPhysicsPose
}

// MARK: - Right-Click Native NSMenu Extension

extension OasisDesktopPetPanel {
    func buildContextMenu() -> NSMenu {
        let zh = state.isChinese
        let menu = NSMenu(title: "Oasis Desktop Pet")

        let chars: [(id: String, title: String)] = [
            ("pup", zh ? "线条小狗 · 小白" : "Maltese (Line Pup)"),
            ("golden", zh ? "线条小狗 · 小金毛" : "Golden (Line Pup)"),
            ("whale", zh ? "蓝鲸娘 · 蓝色大肥鱼" : "Blue Whale · DeepSeek"),
            ("rocky", zh ? "石头 · Rocky" : "Rocky · Eridian"),
            ("joi", zh ? "Joi · 全息伴侣" : "Joi · Hologram"),
            ("tars", zh ? "TARS · 星际穿越" : "TARS · Interstellar"),
        ]
        for item in chars {
            let mi = NSMenuItem(title: item.title, action: #selector(menuSelectCharacter(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = item.id; mi.state = (state.character == item.id) ? .on : .off
            menu.addItem(mi)
        }

        if state.character == "joi" {
            menu.addItem(.separator())
            let styleItem = NSMenuItem(title: zh ? "Joi 全息形象" : "Joi Persona", action: nil, keyEquivalent: "")
            let styleSub = NSMenu(title: "Joi Persona")
            let styles: [(id: String, title: String)] = [
                ("auto", zh ? "自动换装 (跟随状态)" : "Auto (Mood-Synced)"),
                ("billboard", zh ? "巨幕全息 (霓虹粉)" : "Billboard Hologram"),
                ("cyber", zh ? "棱镜幻梦 (霓虹赛博)" : "Cyber Neon"),
                ("rain", zh ? "雨夜透明黄雨衣" : "Clear PVC Raincoat"),
                ("noir", zh ? "暗夜黑发旗袍" : "Noir Cheongsam"),
                ("domestic", zh ? "1950s 暖金复古" : "1950s Housewife"),
                ("coat", zh ? "黑衣风衣 (旋翼车)" : "Spinner Black Coat"),
                ("sync", zh ? "霓虹同频 (Bibi 酒吧)" : "Bibi's Hologram Sync"),
                ("glitch", zh ? "信号裂隙 (冻结)" : "Emanator Freeze"),
            ]
            for st in styles {
                let mi = NSMenuItem(title: st.title, action: #selector(menuSelectStyle(_:)), keyEquivalent: "")
                mi.target = self; mi.representedObject = st.id; mi.state = (state.style == st.id) ? .on : .off
                styleSub.addItem(mi)
            }
            styleItem.submenu = styleSub
            menu.addItem(styleItem)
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
                ("plush", zh ? "蓝色大肥鱼本体" : "Chubby Whale Mascot"),
            ]
            for st in styles {
                let mi = NSMenuItem(title: st.title, action: #selector(menuSelectStyle(_:)), keyEquivalent: "")
                mi.target = self; mi.representedObject = st.id
                let active = (state.style == st.id) || (st.id == "auto" && !["sailor", "hoodie", "r1", "plush"].contains(state.style))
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
        let plays: [(id: String, title: String)] = [
            ("toss_treat", zh ? "投喂零食 / 白米饭 / 棱镜" : "Toss Treat / Rice / Prism"),
            ("spin_flourish", zh ? "开心转圈圈 (360°)" : "Spin Flourish (360°)"),
            ("stroll", zh ? "桌面漫步巡逻 🐾" : "Desktop Stroll 🐾"),
            ("chase", zh ? "追逐鼠标光标 🎯" : "Playful Cursor Chase 🎯"),
            ("signature_trick", zh ? "触发招牌绝技 ✨" : "Signature Trick ✨"),
            ("hologram_morph", zh ? "随机变装秀" : "Surprise Morph Show"),
            ("amaze_chord", zh ? "演奏专属和弦 ♪" : "Play Chime Chord ♪"),
        ]
        for pl in plays {
            let mi = NSMenuItem(title: pl.title, action: #selector(menuQuickPlay(_:)), keyEquivalent: "")
            mi.target = self; mi.representedObject = pl.id
            playSub.addItem(mi)
        }
        playItem.submenu = playSub
        menu.addItem(playItem)

        menu.addItem(.separator())
        for sz in [("sm", zh ? "尺寸: S (小)" : "Size: S"), ("md", zh ? "尺寸: M (中)" : "Size: M"), ("lg", zh ? "尺寸: L (大)" : "Size: L")] {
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

        let bubbleItem = NSMenuItem(title: zh ? "状态气泡" : "Speech Bubbles", action: #selector(menuToggleSpeechBubble(_:)), keyEquivalent: "")
        bubbleItem.target = self; bubbleItem.state = state.showSpeechBubble ? .on : .off
        menu.addItem(bubbleItem)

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
        return menu
    }

    @objc private func menuSelectAnchor(_ sender: NSMenuItem) {
        guard let anc = sender.representedObject as? String, ["bottomRight", "bottomLeft", "topRight"].contains(anc) else { return }
        let next = syncLockedState { $0.anchor = anc; $0.x = nil; $0.y = nil }
        applyOnMain(next)
        emitPetAction(["action": "setAnchor", "anchor": anc])
    }

    @objc private func menuToggleSpeechBubble(_ sender: NSMenuItem) {
        let show = !state.showSpeechBubble
        if !show { activeQuip = nil; bubbleUntil = 0; cancelBubbleWorkItem() }
        let next = syncLockedState { $0.showSpeechBubble = show }
        applyOnMain(next)
        emitPetAction(["action": "setShowSpeechBubble", "showSpeechBubble": show])
    }

    @objc private func menuSelectCharacter(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String, ["pup", "golden", "whale", "rocky", "joi", "tars"].contains(id) else { return }
        activeQuip = nil; bubbleUntil = 0; cancelBubbleWorkItem()
        let next = syncLockedState { $0.character = id }
        applyOnMain(next)
        emitPetAction(["action": "setCharacter", "character": id])
    }

    @objc private func menuSelectStyle(_ sender: NSMenuItem) {
        guard let st = sender.representedObject as? String,
              ["auto", "billboard", "cyber", "rain", "noir", "domestic", "coat", "sync", "glitch",
               "royal", "knight", "holiday", "duo",
               "sailor", "hoodie", "r1", "plush",
               "basalt", "xenonite", "eva",
               "tars", "case", "endurance"].contains(st) else { return }
        let next = syncLockedState { $0.style = st }
        applyOnMain(next)
        emitPetAction(["action": "setStyle", "style": st])
    }

    @objc private func menuQuickPlay(_ sender: NSMenuItem) {
        guard let actionId = sender.representedObject as? String else { return }
        handleQuickPlay(actionId)
    }

    @objc private func menuSelectSize(_ sender: NSMenuItem) {
        guard let sz = sender.representedObject as? String, ["sm", "md", "lg"].contains(sz) else { return }
        let next = syncLockedState { $0.size = sz }
        applyOnMain(next)
        emitPetAction(["action": "setSize", "size": sz])
    }

    @objc private func menuToggleAlwaysOnTop(_ sender: NSMenuItem) {
        let top = !state.alwaysOnTop
        let next = syncLockedState { $0.alwaysOnTop = top }
        applyOnMain(next)
        emitPetAction(["action": "setAlwaysOnTop", "alwaysOnTop": top])
    }

    @objc private func menuFocusHost(_ sender: NSMenuItem) {
        activateHostApplication()
        emitPetAction(["action": "focusHost"])
    }

    @objc private func menuHidePet(_ sender: NSMenuItem) {
        _ = syncLockedState({ $0.visible = false }, guardLocal: false)
        state.visible = false
        hideAndRelease()
        emitPetAction(["action": "hide"])
    }
}
