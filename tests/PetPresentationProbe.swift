import AppKit

enum PetPresentationProbe {
    // Compare the visible silhouette at its actual framing, including the
    // neighbouring frames so a pasted idle frame cannot conceal a hard cut.
    private static func checkGreetingAnchors(_ clip: PetWalkClip, actor: String, pose: String) {
        let portrait = PetArtCache.image(for: actor, pose: pose, allowFallback: false)!
        let side = 144, count = side * side * 4
        let context = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8,
                                bytesPerRow: side * 4, space: CGColorSpaceCreateDeviceRGB(),
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        let bounds = CGRect(x: 0, y: 0, width: side, height: side)
        context.interpolationQuality = .high
        context.setBlendMode(.copy)
        context.clear(bounds)
        context.draw(portrait, in: bounds.insetBy(dx: 8, dy: 8))
        let pixels = context.data!.assumingMemoryBound(to: UInt8.self)
        let idle = Array(UnsafeBufferPointer(start: pixels, count: count))
        for i in [0, 1, clip.frameCount - 2, clip.frameCount - 1] {
            let frame = clip.slice(progress: (Double(i) + 0.5) / Double(clip.frameCount), flip: false)
            context.draw(frame.image.cropping(to: frame.pixelCropRect)!, in: bounds)
            var overlap = 0, union = 0, difference = 0
            for j in stride(from: 0, to: count, by: 4) {
                overlap += Int(min(idle[j + 3], pixels[j + 3]))
                union += Int(max(idle[j + 3], pixels[j + 3]))
                for k in j..<(j + 4) { difference += abs(Int(idle[k]) - Int(pixels[k])) }
            }
            precondition(overlap * 100 > union * 92 && difference * 100 < 8 * 4 * union,
                         "Greeting jumps from \(actor)/\(pose) at frame \(i)")
        }
    }

    static func verifyInterruptedChase(_ owner: OasisDesktopPetPanel) {
        var state = owner.state
        state.character = "rocky"
        state.style = "auto"
        state.mood = "idle"
        state.zenMode = false
        owner.applyOnMain(state)
        owner.handleQuickPlay("stroll")
        precondition(owner.physicsState.continuousWalk)
        for interruption in ["outfit", "zen", "sleep"] {
            owner.handleQuickPlay("chase")
            precondition(owner.physicsState.isChasing && owner.forceIgnoreMouseEvents && !owner.physicsState.continuousWalk)
            switch interruption {
            case "outfit": state.style = "basalt"
            case "zen": state.zenMode = true
            default: state.mood = "sleep"
            }
            owner.applyOnMain(state)
            precondition(!owner.physicsState.isChasing && !owner.forceIgnoreMouseEvents,
                         "Interrupted chase left the companion unclickable")
            state.zenMode = false
            owner.applyOnMain(state)
        }
    }

    static func verifyJoiMenu() {
        let owner = OasisDesktopPetPanel.shared
        let initial = owner.state
        defer {
            owner.state = owner.syncLockedState({ $0 = initial }, fields: ["character", "style"], guardLocal: false)
        }
        precondition(owner.buildContextMenu().item(withTitle: "Joi Local Video") == nil)
        owner.state = owner.syncLockedState({ $0.character = "joi" }, fields: ["character"])
        let menu = owner.buildContextMenu()
        let outfits = menu.item(withTitle: "Joi Outfit")!.submenu!
        let index = outfits.indexOfItem(withTitle: "Hologram")
        precondition(index >= 0)
        outfits.performActionForItem(at: index)
        precondition(owner.state.style == "hologram")
        let clips = menu.item(withTitle: "Joi Local Video")!.submenu!
        precondition(clips.item(withTitle: "Choose Video…")?.target === owner)
        precondition(clips.item(withTitle: "Play")?.isEnabled == owner.hasJoiClip)
        precondition(clips.item(withTitle: "Play Muted")?.isEnabled == owner.hasJoiClip)
        precondition(clips.item(withTitle: "Stop")?.isEnabled == false)
        precondition((clips.item(withTitle: "Unlink Video") != nil) == owner.hasCustomJoiClip)
        owner.state.locale = "zh-TW"
        let localized = owner.buildContextMenu()
        precondition(localized.item(withTitle: "Joi 本機影片")?.submenu?.item(withTitle: "選擇影片…") != nil)
        precondition(localized.item(withTitle: "Joi 穿搭造型")?.submenu?.item(withTitle: "全息投影")?.state == .on)
    }

    private static func automaticPortrait() {
        var clock = PetAutoPortraitClock()
        func show(_ mood: String, _ time: Double, ready: Bool = true, enabled: Bool = true,
                  occupied: Bool = false, speaking: Bool = false) -> Bool {
            clock.update(mood, at: time, enabled: enabled, ready: ready, occupied: occupied, speaking: speaking)
            return clock.showing
        }
        precondition(!show("waiting", 0) && clock.deadline == 2.5)
        precondition(!show("waiting", 2.49))
        precondition(!show("working", 2.499) && clock.deadline == nil)
        // Only a fresh contiguous 2.5 s request can enter, even if the
        // existing on-screen outfit has not caught up to the raw status.
        precondition(!show("waiting", 3) && !show("waiting", 5.49))
        precondition(!show("waiting", 5.5, occupied: true) && clock.deadline == nil)
        precondition(show("waiting", 6) && clock.deadline == 30)
        precondition(show("reading", 8) && clock.deadline == 8.75)
        precondition(show("waiting", 8.6) && clock.deadline == 30)
        precondition(show("working", 23) && show("reading", 23.4))
        precondition(show("reading", 23.75, speaking: true) && clock.deadline == 24.1)
        precondition(!show("reading", 24))
        precondition(!show("idle", 35) && clock.deadline == 80)
        precondition(!show("idle", 79.99))
        precondition(show("idle", 80) && clock.deadline == 92)
        precondition(show("idle", 91.99))
        precondition(show("idle", 92, occupied: true) && clock.deadline == 92.35)
        precondition(!show("idle", 92.8) && clock.deadline == nil)
        precondition(!show("idle", 900) && clock.deadline == nil)
        precondition(!show("working", 910))
        precondition(!show("idle", 920) && show("idle", 965))
        precondition(show("waiting", 966) && show("waiting", 989.9))
        precondition(!show("waiting", 990) && !show("waiting", 1010), "Waiting auto-visit must exit after 24s and not loop")
        precondition(!show("error", 1011, speaking: true))
        precondition(!show("waiting", 1012) && show("waiting", 1015))
        precondition(!show("sleep", 1016, speaking: true))
        precondition(!show("waiting", 1018, ready: false) && !show("waiting", 1040, ready: false))
        precondition(!show("waiting", 1050, enabled: false) && clock.deadline == nil)
        precondition(!show("waiting", 1060) && clock.deadline == 1062.5)
        precondition(show("waiting", 1062.5) && !show("waiting", 1063, enabled: false))
        precondition(!show("waiting", 1070, ready: false) && show("waiting", 1072.5))
        clock.dismiss(mood: "waiting")
        precondition(!clock.showing && !show("waiting", 1076), "Explicit dismiss suppresses immediate re-entry on same mood")
        precondition(!show("waiting", 1077, ready: false))
        precondition(!show("working", 1078) && !show("waiting", 1078.25) && !show("waiting", 1090),
                     "A short blip must not undo an explicit dismissal")
        precondition(!show("working", 1091) && !show("waiting", 1100))
        precondition(show("waiting", 1102.5) && clock.deadline == 1126.5)
        for t in stride(from: 1103.0, through: 1126, by: 1) {
            precondition(show("working", t) && show("waiting", t + 0.25))
            precondition(clock.deadline == 1126.5, "Repeated waiting updates cannot renew a visit")
        }
        precondition(!show("waiting", 1126.5) && !show("idle", 1127))
        precondition(!show("waiting", 1127.25) && !show("waiting", 1129.75))
        precondition(!show("working", 1130) && !show("waiting", 1131) && show("waiting", 1133.5))
        precondition(show("idle", 1134) && clock.deadline == 1134.75)
        precondition(!show("idle", 1134.75) && clock.deadline == 1179,
                     "A completed wait must schedule the next idle visit from actual idle onset")
        precondition(show("idle", 1179) && clock.deadline == 1191)
    }

    static func run() {
        automaticPortrait()
        let joi = DesktopPetState.parse(["character": "joi", "style": "hologram"])
        precondition(joi.style == "hologram")
        let audible = DesktopPetState.parse(["clipVolume": 0.38], fallback: joi)
        precondition(audible.clipVolume == 0.38)
        precondition(DesktopPetState.parse([:], fallback: audible).clipVolume == 0)
        precondition(DesktopPetState.parse(["clipVolume": true], fallback: audible).clipVolume == 0)
        precondition(DesktopPetState.parse(["clipVolume": Double.nan], fallback: audible).clipVolume == 0)
        precondition(DesktopPetState.parse(["clipVolume": 4.0]).clipVolume == 1)
        precondition(DesktopPetState.parse(["clipVolume": -1.0]).clipVolume == 0)
        for mood in ["idle", "working", "reading", "waiting", "happy", "sleep", "error"] {
            let pose = DesktopPetState.resolvePoseKey(character: joi.character, mood: mood, style: joi.style, altFrame: false)
            precondition(pose == (mood == "error" ? "error" : "coat"))
        }
        precondition(DesktopPetState.parse(["character": "golden"], fallback: joi).style == "auto")
        precondition(DesktopPetState.parse(["character": "whale", "style": "hologram"]).style == "auto")

        var held = PetSceneClock()
        held.update("idle", at: 0)
        held.update("working", at: 4)
        held.update("reading", at: 5, greetingUntil: 7)
        precondition(held.visible == "idle" && held.deadline == 7)
        var interrupted = held
        interrupted.update("reading", at: 5.1)
        precondition(interrupted.visible == "reading" && interrupted.deadline == nil)
        held.update("working", at: 7, greetingUntil: 7)
        precondition(held.visible == "working" && held.deadline == nil)
        held.update("waiting", at: 7.1, greetingUntil: 10)
        precondition(held.visible == "waiting")

        var scene = PetSceneClock()
        scene.update("idle", at: 0)
        scene.update("working", at: 0.1)
        scene.update("idle", at: 0.5)
        precondition(scene.visible == "idle" && scene.deadline == nil)
        scene.update("reading", at: 1)
        scene.update("working", at: 1.5)
        precondition(scene.visible == "idle" && scene.deadline == 1.8)
        scene.update("working", at: 1.8)
        precondition(scene.visible == "working")
        scene.update("reading", at: 2.0)
        scene.update("reading", at: 3.2)
        precondition(scene.visible == "working")
        scene.update("idle", at: 3.5)
        scene.update("reading", at: 4.0)
        scene.update("working", at: 4.1)
        precondition(scene.visible == "working" && scene.deadline == nil)
        scene.update("waiting", at: 4.2)
        precondition(scene.visible == "waiting")
        scene.update("error", at: 4.3)
        scene.update("error", at: 4.7)
        precondition(scene.visible == "error")
        scene.update("sleep", at: 5.0)
        scene.update("sleep", at: 7.9)
        precondition(scene.visible == "error")
        scene.update("sleep", at: 8.0)
        precondition(scene.visible == "sleep")
        scene.awaken(at: 8.1, duration: 2.4)
        scene.update("sleep", at: 11)
        scene.update("sleep", at: 25.4)
        precondition(scene.visible == "idle")
        scene.update("sleep", at: 25.6)
        precondition(scene.visible == "sleep")
        scene.update("waiting", at: 26.0)
        scene.noteAwake(at: 26.0)
        precondition(scene.visible == "waiting" && scene.deadline == nil && scene.sleepAfter == 41.0)

        for id in ["pup", "golden", "whale", "rocky", "joi", "tars"] {
            var presentation = PetPresentation()
            presentation.character = id
            presentation.startWake(10, reduced: false)
            presentation.startWake(10.5, reduced: false)
            precondition(presentation.wakeStart == 10)
            if id == "pup" || id == "golden" {
                precondition(presentation.wake?.duration == 2.4)
                for hz in [60, 120] {
                    var frames = Set<Int>()
                    for tick in 0..<Int(2.4 * Double(hz)) {
                        let frame = presentation.wakeFrame(10 + Double(tick) / Double(hz))!
                        precondition(frame.stateKey == "wake" && frame.pixelCropRect.width == 320)
                        frames.insert(Int(frame.pixelCropRect.minY) * 6 + Int(frame.pixelCropRect.minX))
                    }
                    precondition(frames.count == 36 && presentation.wakeFrame(12.401) == nil)
                }
            } else {
                precondition(presentation.wake == nil && presentation.waking(10.6) && !presentation.waking(11))
            }
            presentation.reset()
            presentation.startWake(20, reduced: true)
            precondition(presentation.wake == nil && !presentation.waking(20))
        }
        let optional = DesktopPetState.aiPersonaSet.map { ($0, "idle") } + ["rain", "noir", "sync"].map { ("joi", $0) }
        let pets = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent().appendingPathComponent("../assets/pet")
        let installed = optional.filter { actor, pose in
            let name = pose == "idle" ? "greet" : "greet_\(pose)"
            let exists = FileManager.default.fileExists(atPath: pets.appendingPathComponent("\(actor)/\(name).webp").path)
            precondition(exists || PetWalkClip.greeting(actor, pose: pose) == nil)
            return exists
        }
        for (actor, pose) in [("pup","idle"), ("golden","idle"), ("whale","idle"), ("whale","chibi"),
                              ("rocky","idle"), ("joi","coat"), ("joi","cyber"), ("joi","billboard"), ("tars","idle")] + installed {
            let greeting = PetWalkClip.greeting(actor, pose: pose)!
            precondition(greeting.frameCount == 72 && greeting.duration == 3 && greeting.stride == nil)
            if installed.contains(where: { $0 == (actor, pose) }) {
                checkGreetingAnchors(greeting, actor: actor, pose: pose)
            }
            var performance = PetPresentation()
            performance.greeting = (greeting, pose, 1)
            for n in 0..<72 {
                let frame = performance.greetingFrame(1 + (Double(n) + 0.25) / 24, pose: pose, allowed: true)!
                precondition(frame.isGreeting && frame.isRecorded && frame.frameBlend == 0)
                precondition(PetClipFit.framing(frame).scale == 1.125)
                precondition(frame.pixelCropRect.origin == CGPoint(x: n % 9 * 256, y: n / 9 * 256))
            }
            precondition(performance.greetingFrame(4, pose: pose, allowed: true) == nil)
            performance.greeting = (greeting, pose, 6)
            precondition(performance.greetingFrame(6.4, pose: pose, allowed: false) == nil)
            precondition(performance.greetingFrame(6.6, pose: pose, allowed: true) == nil)
            performance.greeting = (greeting, pose, 7)
            precondition(performance.greetingFrame(8, pose: "working", allowed: true) == nil)
            precondition(PetWalkClip.greeting(actor, pose: "working") == nil)
        }
        precondition(PetMetalRenderer.verifyShaderLibraryCompiles(), "Metal 3.0 shader library failed to compile")
        let takes = [("pup", "idle"), ("golden", "idle"), ("whale", "idle"), ("whale", "chibi"),
                     ("rocky", "idle"), ("joi", "coat"), ("joi", "cyber"), ("joi", "billboard"),
                     ("claude", "idle"), ("gemini", "idle"), ("chatgpt", "idle"), ("grok", "idle")]
        for (id, pose) in takes {
            let clip = PetWalkClip.load(id, pose: pose)!
            let frame = clip.slice(progress: 0, flip: false)
            let loop = clip.dragLoop(id)
            precondition(clip.fps == 24 && clip.frameCount == 72 && frame.isRecorded)
            precondition(loop.count >= 16 && loop.lowerBound >= 0 && loop.upperBound <= clip.frameCount)
            print("Walk \(id) \(pose) \(frame.image.width) \(frame.image.height) \(loop.lowerBound) \(loop.upperBound)")
            let fit = PetClipFit.framing(frame)
            precondition(fit.scale > 1 && abs(fit.y) < 0.03 && abs(fit.groundedY) < 0.07)
            let last = clip.slice(progress: 1, flip: true)
            precondition(last.pixelCropRect.maxY == CGFloat(last.image.height))
            precondition(PetClipFit.framing(last).x == -fit.x)
        }
    }
}
