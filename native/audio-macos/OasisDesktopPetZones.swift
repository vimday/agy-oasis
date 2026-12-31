import CoreGraphics
import Foundation

// OasisDesktopPetZones.swift
// Anatomically calibrated 2D (u, v) hit-zone classification, rotating non-repeating bilingual
// micro-quip pools, character-calibrated hover-rub bounds, and TARS 3D 4-slab reaction state
// for agy-oasis v2.6.0.

enum PetHitZone: String {
    case noseBoop
    case earL
    case earR
    case tail
    case ahoge
    case plushie
    case claw
    case carapace
    case oled
    case slabL
    case slabR
    case hem
    case head
    case belly
    case body

    /// Maps fine-grained 2D anatomical zones into compact protocol event tags for Daemon chimes & PetMind.
    var eventTag: String {
        switch self {
        case .noseBoop: return "noseBoop"
        case .earL, .earR: return "earFlick"
        case .tail: return "tailTug"
        case .ahoge: return "ahoge"
        case .plushie: return "plushSqueeze"
        case .claw: return "clawTap"
        case .carapace: return "carapaceChime"
        case .oled: return "oledTap"
        case .slabL, .slabR: return "slabTap"
        case .hem: return "hemSwish"
        case .head: return "head"
        case .belly: return "belly"
        case .body: return "body"
        }
    }
}

struct PetTarsReactionState {
    var slabImpulseL: Float = 0
    var slabImpulseR: Float = 0
    var oledPing: Float = 0
    var dizzyIntensity: Float = 0
    var dizzyRecoverProgress: Float = 0
    var squeezeHold: Float = 0
    var scrollTilt: Float = 0
    var dominoProgress: Float = 0

    static let neutral = PetTarsReactionState()
}

enum PetAnatomicalZones {
    /// Classifies normalized sprite coordinates `u` (0=left..1=right), `v` (0=top..1=bottom)
    /// against each 640x640 companion's calibrated landmarks.
    static func classify(character: String, u: Double, v: Double) -> PetHitZone {
        let cu = max(0.0, min(1.0, u))
        let cv = max(0.0, min(1.0, v))
        switch character {
        case "pup":
            if cv < 0.27 && cu < 0.42 { return .earL }
            if cv < 0.30 && cu > 0.62 { return .earR }
            if cu >= 0.38 && cu <= 0.60 && cv >= 0.31 && cv <= 0.45 { return .noseBoop }
            if cv < 0.48 { return .head }
            if cv >= 0.72 { return .tail }
            return cv >= 0.56 ? .belly : .body

        case "golden":
            if cu < 0.26 && cv >= 0.68 { return .tail }
            if cv < 0.28 && cu < 0.38 { return .earL }
            if cv >= 0.20 && cv <= 0.42 && cu > 0.68 { return .earR }
            if cu >= 0.40 && cu <= 0.62 && cv >= 0.33 && cv <= 0.48 { return .noseBoop }
            if cv < 0.50 { return .head }
            return cv >= 0.58 ? .belly : .body

        case "whale":
            if cv < 0.14 && cu >= 0.30 && cu <= 0.56 { return .ahoge }
            if cu >= 0.54 && cv >= 0.46 && cv <= 0.76 { return .tail }
            if cu >= 0.34 && cu <= 0.56 && cv >= 0.32 && cv <= 0.50 { return .plushie }
            if cv < 0.29 { return .head }
            return cv >= 0.52 ? .belly : .body

        case "rocky":
            if cu >= 0.65 && cu <= 0.85 && cv >= 0.48 && cv <= 0.72 { return .claw }
            if cv >= 0.28 && cv <= 0.58 && cu >= 0.28 && cu <= 0.72 { return .carapace }
            return cv < 0.36 ? .head : .body

        case "joi":
            if cv < 0.21 { return .head }
            if cv >= 0.46 { return .hem }
            return .body

        case "tars":
            if cu >= 0.36 && cu <= 0.64 && cv >= 0.14 && cv <= 0.31 { return .oled }
            if cu < 0.364 { return .slabL }
            if cu > 0.634 { return .slabR }
            return cv >= 0.54 ? .belly : .body

        case "claude":
            if cu >= 0.41 && cu <= 0.56 && cv >= 0.14 && cv <= 0.23 { return .noseBoop }
            if cu >= 0.43 && cu <= 0.60 && cv >= 0.27 && cv <= 0.42 { return .plushie }
            if cv < 0.28 { return .head }
            return cv >= 0.62 ? .hem : cv >= 0.46 ? .belly : .body

        case "gemini":
            if cv < 0.14 && cu < 0.48 { return .earL }
            if cv < 0.14 && cu > 0.54 { return .earR }
            if cu >= 0.28 && cu <= 0.42 && cv >= 0.19 && cv <= 0.31 { return .oled }
            if cv < 0.28 { return .head }
            return cv >= 0.62 ? .hem : cv >= 0.46 ? .belly : .body

        case "chatgpt":
            if cv < 0.14 && cu < 0.40 { return .earL }
            if cv < 0.14 && cu >= 0.46 && cu <= 0.56 { return .earR }
            if cu >= 0.22 && cu <= 0.36 && cv >= 0.14 && cv <= 0.26 { return .oled }
            if (cu >= 0.55 && cv >= 0.47 && cv <= 0.66) || (cu >= 0.49 && cv >= 0.57 && cv <= 0.65) { return .tail }
            if cv < 0.28 { return .head }
            return cv >= 0.62 ? .hem : cv >= 0.46 ? .belly : .body

        case "grok":
            if cu >= 0.52 && cu <= 0.67 && cv >= 0.27 && cv <= 0.53 { return .plushie }
            if cv >= 0.05 && cv <= 0.34 && cu < 0.39 { return .earL }
            if cv >= 0.05 && cv <= 0.34 && cu > 0.61 { return .earR }
            if cv < 0.28 { return .head }
            return cv >= 0.62 ? .hem : cv >= 0.46 ? .belly : .body

        default:
            if cv < 0.40 { return .head }
            if cv > 0.58 { return .belly }
            return .body
        }
    }

    /// Character-calibrated hover-rub vertical window in normalized `ny` (-1 top .. +1 bottom).
    static func rubNyRange(for character: String) -> ClosedRange<Double> {
        switch character {
        case "joi":   return (-1.00)...(-0.34)
        case "whale", "claude", "gemini", "chatgpt", "grok": return (-1.00)...(-0.18)
        case "rocky": return (-0.65)...(0.18)
        case "tars":  return (-0.85)...(0.12)
        default:      return (-0.98)...(0.28)
        }
    }
}

enum PetMicroQuips {
    private static func pick(_ pool: [String], counter: Int) -> String {
        guard !pool.isEmpty else { return "" }
        return pool[abs(counter) % pool.count]
    }

    static func zoneQuip(character: String, zone: PetHitZone, zh: Bool, counter: Int, humorPct: Int = 75) -> String {
        if PetAtlasCache.isCustomCharacter(character),
           let q = PetAtlasCache.customQuip(character: character, category: "click", isChinese: zh, counter: counter) { return q }
        switch zone {
        case .noseBoop:
            if character == "claude" {
                return pick(zh ? ["喂！别把我的圆框眼镜碰歪啦～ ✳", "轻点推眼镜，差点看漏边界条件了！✳"]
                               : ["H-hey! Don't knock my round glasses askew! ✳", "Easy on the frames—I was tracing an invariant! ✳"], counter: counter)
            }
            if character == "golden" {
                return pick(zh ? ["啵！戳到小金毛鼻头啦～★", "鼻尖痒痒的，再戳一下！★", "嘿嘿～鼻头贴贴成功！★"]
                               : ["Boop! Right on the golden snoot~ ★", "Snoot tickles—boop again! ★", "Golden boop accepted! ★"], counter: counter)
            }
            return pick(zh ? ["啵！戳到小白鼻尖啦～♥", "鼻头软软的，再点一下！♥", "嘻嘻，鼻尖贴贴充电中！♥"]
                           : ["Boop! Right on the tiny nose~ ♥", "Soft nose boop detected! ♥", "Hehe—boop recharge complete! ♥"], counter: counter)

        case .earL, .earR:
            if character == "gemini" {
                return pick(zh ? ["喵！星空猫耳超敏感的，别乱揉啦～ ✦", "猫耳雷达捕捉到新灵感啦！✦"]
                               : ["Nya! Careful with the starlight cat ears~ ✦", "Cat-ear antenna locked onto a fresh spark! ✦"], counter: counter)
            }
            if character == "chatgpt" {
                return pick(zh ? ["哎呀，琉璃小龙角可不能随便捏哦～ ❖", "轻碰龙角算前辈特批的礼遇啦～ ❖"]
                               : ["Hehe—respect your senpai's crystal horns~ ❖", "Gentle horn tap accepted, junior~ ❖"], counter: counter)
            }
            if character == "grok" {
                return pick(zh ? ["别拽本小姐的金色双马尾！想捏去捏小红熊猫！⚡", "双马尾被弹了一下——小心我开启毒舌模式哦～ ⚡"]
                               : ["Hands off the blonde twin-tails! Poke the panda instead! ⚡", "Flick my twin-tails again and you get a roast~ ⚡"], counter: counter)
            }
            if character == "golden" {
                return pick(zh ? ["大耳朵被弹了一下～甩甩！★", "别揪垂耳啦，痒痒的～★", "耳朵雷达锁定你啦！★"]
                               : ["Floppy ear flicked~ wiggle! ★", "Hey, those ears tickle~ ★", "Golden ear radar locked on! ★"], counter: counter)
            }
            return pick(zh ? ["耳朵抖抖！捕捉到你啦～♥", "别弹小白耳朵，会害羞的！♥", "竖耳雷达已对准你的光标！♥"]
                           : ["Ear twitch! Caught you~ ♥", "Hey, my ears are ticklish! ♥", "Ear radar locked onto cursor! ♥"], counter: counter)

        case .tail:
            if character == "chatgpt" {
                return pick(zh ? ["咳咳，白龙尾巴可是很敏感的哦～ ❖", "尾巴轻摆一下，帮你扫清杂念～ ❖"]
                               : ["Ahem—mind the white dragon tail, please~ ❖", "Dragon tail swish—focus restored! ❖"], counter: counter)
            }
            if character == "whale" {
                return pick(zh ? ["呀！别捏鲸鱼尾巴啦～🫧", "大尾巴甩出两颗亮晶晶泡泡！🫧", "尾巴很敏感的哦，哼哼～🫧"]
                               : ["Eep! Careful with the whale tail~ 🫧", "Tail swish! Two shiny bubbles! 🫧", "Hey—my tail fin is ticklish! 🫧"], counter: counter)
            }
            return pick(zh ? ["尾巴摇出残影啦！★", "哎呀别拽小尾巴～呼呼！★", "摇尾巴发电机满功率运转！★"]
                           : ["Tail wagging at warp speed! ★", "Hey—hands off the fluffy tail~ ★", "Tail generator at 100%! ★"], counter: counter)

        case .ahoge:
            return pick(zh ? ["呆毛弹弹！灵感信号满格啦！🫧", "啵嘤～别拨弄我的天线呆毛！🫧", "呆毛接收到一条好主意！✦"]
                           : ["Ahoge boing! Inspiration full bars! 🫧", "Boing~ don't flick my antenna! 🫧", "Ahoge caught a bright idea! ✦"], counter: counter)

        case .plushie:
            if character == "claude" {
                return pick(zh ? ["Clawd 挥挥像素小钳子向你问好！✳", "怀里的小螃蟹说：这段代码很工整哦～ ✳"]
                               : ["Clawd waves its tiny pixel pincers at you! ✳", "Clawd approves of this clean architecture~ ✳"], counter: counter)
            }
            if character == "grok" {
                return pick(zh ? ["小红熊猫扶了扶墨镜：这波稳了！⚡", "捏小红熊猫可以，不许偷走它的迷你键盘！⚡"]
                               : ["Red panda adjusts its shades: looking sharp! ⚡", "Squeeze the panda all you want—hands off its mini keyboard! ⚡"], counter: counter)
            }
            return pick(zh ? ["啾咪～小肥鱼被捏出小泡泡！🫧", "软乎乎的蓝鲸抱枕，给你捏一下～🫧", "大肥鱼说今天写代码很顺利！🫧"]
                           : ["Squeak~ chubby whale plushie hug! 🫧", "Soft plushie squeeze—bubble pop! 🫧", "Plushie approves your architecture! 🫧"], counter: counter)

        case .claw:
            return pick(zh ? ["击爪成功！太棒了，朋友！♪", "笃笃！五爪工程确认！♪", "绝妙的碰爪！继续推进！♬"]
                           : ["Claw high-five! Amaze, friend! ♪", "Tap-tap! Five-claw ack! ♪", "Amaze bump! Full speed ahead! ♬"], counter: counter)

        case .carapace:
            return pick(zh ? ["背甲共鸣中… 叮咚～♬", "火山岩和弦响起，气孔微热！♪", "敲敲岩石外壳，回声很清脆！♪"]
                           : ["Carapace harmonic ping… ♪", "Eridian shell chord glowing warm! ♬", "Solid volcanic resonance! Amaze! ♪"], counter: counter)

        case .oled:
            if character == "gemini" {
                return pick(zh ? ["叮！四角星棱镜折射出蓝紫极光！✦", "戳到悬浮棱镜啦，多模态灵感 +1！✨"]
                               : ["Ping! Star prism refracting aurora light! ✦", "Prism tapped—multimodal spark +1! ✨"], counter: counter)
            }
            if character == "chatgpt" {
                return pick(zh ? ["翡翠光球脉动中，一切架构稳如泰山～ ❖", "轻触翡翠球，准备为你展开三步方案！❖"]
                               : ["Emerald orb humming steady—all systems aligned~ ❖", "Orb tapped—ready to lay out a crisp 3-step plan! ❖"], counter: counter)
            }
            if humorPct <= 20 {
                return pick(zh ? ["OLED 遥测正常。幽默度 \(humorPct)%。◈", "指示灯自检通过。◈"]
                               : ["OLED telemetry nominal. Humor \(humorPct)%. ◈", "Cue light diagnostic passed. ◈"], counter: counter)
            }
            return pick(zh ? ["别戳我屏幕，会留指纹的。◈", "指示灯闪烁——幽默度 \(humorPct)%，放心。◈", "OLED 亮度正常，你的代码也很亮眼。◈"]
                           : ["Don't smudge my OLED, Cooper. ◈", "Cue light active—humor \(humorPct)%. ◈", "Telemetry green. Coffee recommended. ◈"], counter: counter)

        case .slabL, .slabR:
            return pick(zh ? ["侧翼钛板液压校准完成。◈", "轻轻一推，外板偏转 4°。◈", "拉丝钛合金，手感不错吧？◈"]
                           : ["Outer titanium slab calibrated. ◈", "Hydraulic gimbal deflection nominal. ◈", "Brushed titanium—solid, right? ◈"], counter: counter)

        case .hem:
            if character == "claude" {
                return pick(zh ? ["轻轻拂过衣摆，节奏稳稳在线～ ✳", "理好衣角，继续陪你写代码～ ✳"]
                               : ["A soft brush along the hem—steady rhythm~ ✳", "Standing right beside your code~ ✳"], counter: counter)
            }
            if character == "gemini" {
                return pick(zh ? ["星光裙摆随风轻扬了一下～ ✦", "理好衣角，继续陪你写代码～ ✦"]
                               : ["Starlight hem catching a soft breeze~ ✦", "Standing right beside your code~ ✦"], counter: counter)
            }
            if character == "chatgpt" {
                return pick(zh ? ["轻轻拂过白西装衣摆，节奏很稳～ ❖", "理好衣角，继续陪你写代码～ ❖"]
                               : ["A soft brush along the blazer hem~ ❖", "Standing right beside your code~ ❖"], counter: counter)
            }
            if character == "grok" {
                return pick(zh ? ["轻点碰黑夹克衣摆——咱们全速前进～ ⚡", "理好衣角，继续陪你写代码～ ⚡"]
                               : ["Easy on the jacket hem—we're moving fast~ ⚡", "Standing right beside your code~ ⚡"], counter: counter)
            }
            return pick(zh ? ["风衣下摆随风轻扬了一下 ✦", "微风拂过，今晚的雨很安静 ✦", "轻轻理好衣角，继续陪你看代码 ✦"]
                           : ["Coat hem caught a soft breeze ✦", "Quiet night air, calm rhythm ✦", "Standing right beside you ✦"], counter: counter)

        case .head:
            if character == "joi" {
                return pick(zh ? ["轻拂发梢的感觉很温柔 ✦", "我在呢，别太紧绷 ✦", "微微偏头看着你写完这段 ✦"]
                               : ["A gentle brush—right here with you ✦", "Take a slow breath, I'm here ✦", "Watching calmly beside you ✦"], counter: counter)
            }
            return PetTrickQuips.headPat(character, zh: zh, counter: counter)

        case .belly:
            return PetTrickQuips.bellyTickle(character, zh: zh, counter: counter)

        case .body:
            return PetQuipBook.nextPokeQuip(character: character, isChinese: zh, counter: counter)
        }
    }

    static func longSqueeze(character: String, zh: Bool, counter: Int) -> String {
        if let q = PetAtlasCache.customQuip(character: character, category: "squeeze", isChinese: zh, counter: counter) { return q }
        switch character {
        case "pup":    return pick(zh ? ["长按揉成糯米团子啦～呼噜呼噜 ♥", "暖暖的抱抱，充电 100%！♥", "软绵绵靠在你掌心不想动了～♥"]
                                      : ["Squished into a cozy marshmallow loaf~ ♥", "Warm cuddle—recharged to 100%! ♥", "Melting happily into your palm~ ♥"], counter: counter)
        case "golden": return pick(zh ? ["靠在你手心里眯眼打呼噜～★", "温暖的大金毛抱抱，辛苦啦！★", "慢慢呼气，一切都会顺顺利利～★"]
                                      : ["Cozy golden cuddle—eyes happily closed~ ★", "Warm hug delivered! You've got this! ★", "Slow breath—everything's under control~ ★"], counter: counter)
        case "whale":  return pick(zh ? ["抱紧小鲸鱼蹭蹭～冒一串开心泡泡 🫧", "软糯糯的拥抱，思考速度 +20%！🫧", "好暖和，像潜进阳光海域～🫧"]
                                      : ["Big cozy whale hug—happy bubbles! 🫧", "Warm squeeze! Reasoning boost +20%! 🫧", "So warm, like a sunlit cove~ 🫧"], counter: counter)
        case "rocky":  return pick(zh ? ["持续声波共鸣！暖金气孔全亮！♬", "绝妙的工程蓄能！准备冲刺！♪", "五爪稳稳握住，你不是一个人！♪"]
                                      : ["Sustained harmonic hum! Pores glowing! ♬", "Amaze thermal resonance! Ready! ♪", "Five claws steady—you are not alone! ♪"], counter: counter)
        case "joi":    return pick(zh ? ["安静靠着停一会儿，世界慢下来了 ✦", "掌心的温度很真实，我一直都在 ✦", "歇十秒再继续，不着急 ✦"]
                                      : ["A quiet pause together—no rush ✦", "Warm and steady, right beside you ✦", "Rest a moment before the next step ✦"], counter: counter)
        case "tars":   return pick(zh ? ["外板收束拥抱姿态。幽默度稳定。◈", "抗压测试通过：钛合金情绪稳定。◈", "收到长按握手，战术士气 +10%。◈"]
                                      : ["Outer slabs braced for tactical hug. ◈", "Structural squeeze test: nominal. ◈", "Long-press acknowledged. Morale +10%. ◈"], counter: counter)
        default:       return zh ? "暖暖的长按抱抱～♥" : "Warm cozy cuddle~ ♥"
        }
    }

    static func dizzyRecover(character: String, zh: Bool, counter: Int) -> String {
        if PetAtlasCache.isCustomCharacter(character),
           let q = PetAtlasCache.customQuip(character: character, category: "dizzy", isChinese: zh, counter: counter) { return q }
        switch character {
        case "claude": return pick(zh ? ["推正圆框眼镜——思路重新清晰啦！✳", "呼，Clawd 也稳住钳子了，继续审 Diff～ ✳"]
                                      : ["Glasses back straight—invariants back in focus! ✳", "Phew, Clawd held on—back to clean code~ ✳"], counter: counter)
        case "gemini": return pick(zh ? ["星环归位！猫耳重新锁定灵感信号啦～ ✦", "呼——极光稳住啦，继续冲！✨"]
                                      : ["Orbit stabilized! Cat-ear radar back online~ ✦", "Phew—aurora steady again, let's roll! ✨"], counter: counter)
        case "chatgpt": return pick(zh ? ["轻理白西装——前辈又稳如泰山啦～ ❖", "翡翠球重新平稳脉动，随时继续推进！❖"]
                                       : ["Blazer straightened—senior dragon steady again~ ❖", "Emerald orb calm and aligned—ready to plan! ❖"], counter: counter)
        case "grok":   return pick(zh ? ["甩甩双马尾！小红熊猫把墨镜戴回去了！⚡", "稳住稳住——这点震荡还吓不倒本小姐！⚡"]
                                      : ["Twin-tails settled! Red panda's shades are back on! ⚡", "All steady—takes way more than that to rattle me! ⚡"], counter: counter)
        case "pup":    return pick(zh ? ["甩甩耳朵！小白满血复活啦！♥", "呼——晃回神了，毛都蓬松啦！♥"]
                                      : ["Shake-shake! Ears back online! ♥", "Phew—all fluffy and steady again! ♥"], counter: counter)
        case "golden": return pick(zh ? ["甩甩毛毛！又稳稳站好啦～★", "嘿嘿，转晕之后清醒多啦！★"]
                                      : ["Big golden shake-off! Steady again~ ★", "Hehe—all clear after that spin! ★"], counter: counter)
        case "whale":  return pick(zh ? ["啵！晕晕泡泡破掉啦～🫧", "呆毛回弹！继续潜心思考～🫧"]
                                      : ["Pop! Dizzy bubble cleared~ 🫧", "Ahoge sprung back! Ready to think~ 🫧"], counter: counter)
        case "rocky":  return pick(zh ? ["陀螺仪校准完毕！绝妙！♬", "站稳啦！五爪重新锁定地面！♪"]
                                      : ["Balance restored! Amaze! ♬", "Five claws locked back on deck! ♪"], counter: counter)
        case "joi":    return pick(zh ? ["轻轻眨眼，世界又安静下来了 ✦", "缓过神了，别再吓我啦 ✦"]
                                      : ["A soft blink—everything is still again ✦", "Steady now—go easy on me ✦"], counter: counter)
        case "tars":   return pick(zh ? ["陀螺仪重启完成，姿态正常。◈", "OLED 扫描恢复——没吐，放心。◈"]
                                      : ["Gyroscope rebooted. Attitude nominal. ◈", "OLED online—zero nausea reported. ◈"], counter: counter)
        default:       return zh ? "甩甩头清醒啦！♥" : "All steady again! ♥"
        }
    }

    static func scrollDirectional(character: String, up: Bool, zh: Bool, counter: Int, humorPct: Int) -> String {
        if character == "tars" {
            return zh ? "TARS 幽默度 → \(humorPct)% · \(up ? "调高" : "调低") ◈" : "TARS Humor → \(humorPct)% (\(up ? "+" : "−")) ◈"
        }
        switch character {
        case "whale":
            return up
                ? pick(zh ? ["向上浮游！吐两颗亮泡泡～🫧", "轻飘飘升起一点点！🫧"] : ["Buoyant float up! Twin bubbles~ 🫧", "Drifting gently upward! 🫧"], counter: counter)
                : pick(zh ? ["轻轻下潜甩个尾巴！🫧", "潜入深蓝思考一秒～🫧"] : ["Playful little dive & tail flick! 🫧", "Dipping into deep thought~ 🫧"], counter: counter)
        case "rocky":
            return up
                ? pick(zh ? ["音阶上行！叮叮咚～♪", "高频声波回响！绝妙！♬"] : ["Ascending Eridian chord! ♪", "High-note harmonic shimmer! ♬"], counter: counter)
                : pick(zh ? ["低音共鸣！沉稳有力～♬", "音阶下行，像飞船引擎嗡鸣！♪"] : ["Warm bass resonance! ♬", "Descending volcanic chord! ♪"], counter: counter)
        case "joi":
            return up
                ? pick(zh ? ["晚风轻拂，发梢微微扬起 ✦", "微光轻轻上浮 ✦"] : ["Evening breeze lifts her hair ✦", "Soft ambient glow rising ✦"], counter: counter)
                : pick(zh ? ["风衣衣摆轻轻垂落 ✦", "安静沉息，节奏正好 ✦"] : ["Coat hem settles in the breeze ✦", "Calm cadence, quiet focus ✦"], counter: counter)
        case "claude", "gemini", "chatgpt", "grok":
            if let q = PetAtlasCache.customQuip(character: character, category: "scroll", isChinese: zh, counter: counter) { return q }
            return up
                ? pick(zh ? ["精神一振！随时准备下一步 ✦", "轻轻扬眉，灵感上线～ ✦"] : ["Perked right up! Ready for the next step ✦", "Catching a fresh spark~ ✦"], counter: counter)
                : pick(zh ? ["轻轻伸展，在你身旁保持专注 ✦", "稳住节奏，继续推进～ ✦"] : ["Easy stretch—staying sharp beside you ✦", "Settling into crisp focus~ ✦"], counter: counter)
        case "golden":
            return up
                ? pick(zh ? ["小金毛精神一振！竖耳！★", "嘿咻！轻轻蹦一下～★"] : ["Golden perked right up! ★", "Happy little lift! ★"], counter: counter)
                : pick(zh ? ["伸个懒腰摇摇尾巴～★", "舒舒服服趴低伸展一下！★"] : ["Cozy play-bow stretch & wag~ ★", "Big comfy stretch! ★"], counter: counter)
        default:
            return up
                ? pick(zh ? ["小白蹦跶一下！耳朵飞起～♥", "咻！向上轻跳充电！♥"] : ["Perky little hop! Ears up~ ♥", "Boop-hop upward! ♥"], counter: counter)
                : pick(zh ? ["伸个小懒腰，爪爪前伸～♥", "软糯趴一下再继续干活！♥"] : ["Cute play-bow stretch~ ♥", "Comfy stretch before the next turn! ♥"], counter: counter)
        }
    }
}
