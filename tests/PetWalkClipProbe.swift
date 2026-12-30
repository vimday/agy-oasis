import CoreGraphics
import Foundation
import ImageIO

enum PetWalkClipProbe {
    private static func write(_ url: URL, columns: Int = 4, rows: Int = 3, side: Int = 32,
                              extraWidth: Int = 0, blank: Int? = nil, opaque: Int? = nil) {
        let w = columns * side + extraWidth, h = rows * side
        let context = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        for i in 0..<(columns * rows) where i != blank {
            let inset = i == opaque ? 0 : side / 4
            let cell = CGRect(x: i % columns * side, y: i / columns * side, width: side, height: side)
            context.setFillColor(red: CGFloat(i) / CGFloat(columns * rows), green: 0.4, blue: 0.8, alpha: 1)
            context.fill(cell.insetBy(dx: CGFloat(inset), dy: CGFloat(inset)))
        }
        let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(dest, context.makeImage()!, nil)
        precondition(CGImageDestinationFinalize(dest))
    }

    private static func check(_ clip: PetWalkClip, id: String, side: Int) {
        let columns = id == "pup" ? 4 : 6
        let rows = id == "pup" ? 3 : 6
        precondition(clip.frameCount == columns * rows && clip.fps == (id == "pup" ? 12 : 24))
        precondition(clip.duration == (id == "pup" ? 1 : 1.5))
        precondition(clip.dragLoop(id) == 0..<clip.frameCount)
        let initial = clip.slice(progress: 0, flip: false)
        precondition(initial.bundleKey.hasPrefix("walk/\(id)/") && initial.physicsMode == 4)
        for i in 0..<(columns * rows) {
            let col = i % columns, row = i / columns
            for flip in [true, false] {
                let frame = clip.slice(progress: (Double(i) + 0.95) / Double(clip.frameCount), flip: flip)
                precondition(frame.image === initial.image && frame.bundleKey == initial.bundleKey)
                precondition(frame.isCrisp && frame.frameBlend == 0 && frame.frameRect == frame.nextFrameRect)
                precondition(frame.flipX == flip && frame.flipScale == (flip ? -1 : 1))
                precondition(frame.stateKey == "walk" && frame.isMultiFrame && frame.fps == clip.fps)
                precondition(frame.pixelCropRect == CGRect(x: col * side, y: row * side, width: side, height: side))
                precondition(abs(frame.frameRect.x * Float(columns) - Float(col)) < 0.0001)
                precondition(abs(frame.frameRect.y * Float(rows) - Float(row)) < 0.0001)
            }
        }
        for t: Double in [-1, .nan, -.infinity] {
            precondition(clip.slice(progress: t, flip: false).frameRect == initial.frameRect)
        }
        for t: Double in [1, 2, .infinity] {
            let last = clip.slice(progress: t, flip: false)
            precondition(last.pixelCropRect.maxX == CGFloat(columns * side) && last.pixelCropRect.maxY == CGFloat(rows * side))
        }
    }

    private static func communityDrag(_ home: URL) {
        defer { PetAtlasCache.releaseAll() }
        for (slug, rows) in [("carry", ["idle", "drag"]), ("single", ["idle", "drag", "walk"]),
                             ("two-way", ["idle", "drag", "walkLeft", "walkRight"])] {
            let folder = home.appendingPathComponent("pet-art/" + slug)
            try! FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let states = Dictionary(uniqueKeysWithValues: rows.enumerated().map { ($1, ["row": $0, "frames": 4]) })
            let manifest: [String: Any] = ["atlas": "sheet.png", "cols": 4, "rows": rows.count, "states": states,
                                           "frameWidth": 32, "frameHeight": 32, "stridePx": 12]
            try! JSONSerialization.data(withJSONObject: manifest).write(to: folder.appendingPathComponent("oasis-pet.json"))
            write(folder.appendingPathComponent("sheet.png"), rows: rows.count)
            let id = "custom:" + slug
            var pet = PetPhysicsState()
            var machine = PetActionMachine()
            _ = pet.beginDrag(pointer: .zero, origin: .zero, character: id, pose: "idle",
                              wakeEnd: 0, reduceMotion: false, now: 0)
            _ = pet.updateDrag(pointer: .zero, origin: CGPoint(x: -12, y: 0), now: 0.01)
            _ = pet.tick(dt: 0.01, now: 0.01, character: id, charSize: 160)
            let frame = machine.advance(dt: 0.01, character: id, style: "auto", effectiveMood: "idle",
                isDragging: pet.isLifted, isWalking: pet.isWalking, walkDeltaX: pet.lastMoveDeltaX,
                walkDirX: pet.walkDirectionX, isDancing: false, isPoke: false, isSleeping: false,
                hasCameo: false, reduceMotion: false)!
            precondition(frame.stateKey == (slug == "carry" ? "drag" : "walk"))
            precondition(frame.pixelCropRect.minY == (slug == "carry" ? 32 : 64))
            precondition(frame.flipX == (slug == "single"))
        }
    }

    private static func playback(_ user: URL) {
        // Install only inside this test's own temporary home.
        let previous = ProcessInfo.processInfo.environment["AGY_OASIS_HOME"]
        setenv("AGY_OASIS_HOME", user.path, 1)
        PetWalkClip.releaseAll()
        defer {
            if let previous { setenv("AGY_OASIS_HOME", previous, 1) } else { unsetenv("AGY_OASIS_HOME") }
            PetWalkClip.releaseAll()
            PetArtCache.releaseAll()
        }
        communityDrag(user)
        let folder = user.appendingPathComponent("pet-art/claude")
        try! FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        write(folder.appendingPathComponent("walk.png"), columns: 9, rows: 8, side: 352)
        var gait = PetGaitClock()
        precondition(gait.startDrag("claude", pose: "working") && gait.clip?.bundled == false)
        gait.repeatWhileGuided = true
        precondition(!gait.approach(now: 8, start: 0, character: "claude", pose: "working"))
        precondition(gait.frame(facing: -1)?.flipX == false && gait.proximity == 0 && gait.amount == 0)
        write(folder.appendingPathComponent("walk.png"), columns: 6, rows: 6)
        PetWalkClip.releaseAll()
        precondition(gait.startDrag("claude", pose: "working") && gait.clip == nil)
        write(folder.appendingPathComponent("idle.png"), columns: 1, rows: 1, side: 640)
        PetArtCache.releaseAll()
        precondition(PetArtCache.isBundled("claude", pose: "working"))
        precondition(!PetGaitClock.canWalk("claude", pose: "working"))
        write(folder.appendingPathComponent("walk.png"), columns: 9, rows: 8, side: 352)
        PetWalkClip.releaseAll()
        precondition(PetGaitClock.canWalk("claude", pose: "idle"), "Custom AI idle + custom walk must remain walkable")
        let custom = user.appendingPathComponent("pet-art/golden")
        try! FileManager.default.createDirectory(at: custom, withIntermediateDirectories: true)
        write(custom.appendingPathComponent("walk.png"), columns: 9, rows: 8)
        var golden = PetPhysicsState()
        _ = golden.beginDrag(pointer: .zero, origin: .zero, character: "golden", pose: "idle",
                             wakeEnd: 0, reduceMotion: false, now: 0)
        _ = golden.updateDrag(pointer: .zero, origin: CGPoint(x: 12, y: 0), now: 0.01)
        precondition(golden.isWalking && golden.walkFrame != nil && golden.gait.clip?.bundled == false)
        let size = CGSize(width: 160, height: 180)
        for id in ["joi", "rocky"] {
            let file = user.appendingPathComponent("pet-art/\(id)/walk.png")
            try! FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            write(file, columns: 6, rows: 6)
            if id == "joi" {
                precondition(PetWalkClip.forMotion("joi", pose: "coat")?.frameCount == 36)
                precondition(PetWalkClip.forMotion("joi", pose: "rain") == nil,
                             "Do not borrow a user-supplied recording for another outfit")
            }
            var pet = PetPhysicsState()
            pet.triggerRoamWalk(character: id, origin: .zero, size: size, targetX: -72, duration: 3, now: 0)
            precondition(pet.isWalking && pet.walkFrame!.flipX == (id == "rocky"))
            let first = pet.walkFrame!
            var visited = [CGRect]()
            for n in 0..<180 {
                let t = Double(n) / 120
                let state = pet.tick(dt: 1 / 120, now: t, character: id, charSize: 160, pose: "noir")
                let frame = pet.walkFrame!
                precondition(frame.image === first.image && frame.frameBlend == 0 && pet.gait.amount == 0)
                if id == "joi" {
                    precondition(state.movedOrigin == nil && state.settledOrigin == nil && pet.gait.proximity == 0)
                } else {
                    precondition(state.movedOrigin!.x <= 0 && frame.flipX)
                }
                if frame.pixelCropRect != visited.last { visited.append(frame.pixelCropRect) }
            }
            if id == "joi" {
                precondition(visited.count == 36)
                _ = pet.tick(dt: 1 / 120, now: 1.5, character: id, charSize: 160)
            } else {
                precondition(visited.count > 10 && visited.count < 18)
                pet.cancelLocomotion()
            }
            precondition(pet.walkFrame == nil && !pet.isWalking)
        }
    }

    static func run() {
        let fm = FileManager.default
        let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? fm.removeItem(at: root) }
        playback(root.appendingPathComponent("isolated-home"))
        let user = root.appendingPathComponent("user"), bundled = root.appendingPathComponent("assets")
        var store = PetWalkClip.Store(userRoot: user, bundledRoots: [bundled])
        // Even a build without optional AI footage must exercise both paths.
        let ai = bundled.appendingPathComponent("claude/walk.png")
        try! fm.createDirectory(at: ai.deletingLastPathComponent(), withIntermediateDirectories: true)
        write(ai, columns: 9, rows: 8, side: 352)
        let sheet = store.load("claude", now: 0)!
        let frame = sheet.slice(progress: 1, flip: false)
        precondition(sheet.bundled && sheet.duration == 3 && sheet.fps == 24)
        precondition(frame.pixelCropRect == CGRect(x: 2816, y: 2464, width: 352, height: 352))
        precondition(PetClipFit.framing(frame).scale == 1.125)
        let shadow = user.appendingPathComponent("claude")
        try! fm.createDirectory(at: shadow, withIntermediateDirectories: true)
        let greet = ai.deletingLastPathComponent().appendingPathComponent("greet.webp")
        let source = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent().appendingPathComponent("../assets/pet/pup/greet.webp")
        precondition(store.load("claude", now: 0, action: "greet") == nil)
        try! fm.copyItem(at: source, to: greet)
        let hello = store.load("claude", now: 3, action: "greet")!
        precondition(hello.duration == 3 && hello.slice(progress: 0, flip: false).isGreeting)
        write(shadow.appendingPathComponent("idle.png"), columns: 1, rows: 1)
        precondition(store.load("claude", now: 6, action: "greet") == nil)
        precondition(store.load("claude", now: 3) == nil)
        try! fm.removeItem(at: shadow)
        write(ai, columns: 9, rows: 8, side: 320)
        precondition(store.load("claude", now: 6) == nil)
        write(ai, columns: 9, rows: 8, side: 352, blank: 71)
        precondition(store.load("claude", now: 9) == nil)
        for id in ["pup", "joi", "rocky"] {
            let customDir = user.appendingPathComponent(id)
            let baseDir = bundled.appendingPathComponent(id)
            for dir in [customDir, baseDir] { try! fm.createDirectory(at: dir, withIntermediateDirectories: true) }
            let base = baseDir.appendingPathComponent("walk.png")
            let custom = customDir.appendingPathComponent("walk.png")
            if id == "joi" {
                let action = "walk_cyber"
                write(baseDir.appendingPathComponent(action + ".png"), columns: 6, rows: 6)
                precondition(store.load(id, now: 0, action: action)?.bundled == true)
                let coat = customDir.appendingPathComponent("coat.png")
                write(coat, columns: 1, rows: 1)
                precondition(store.load(id, now: 3, action: action) == nil)
                try! fm.removeItem(at: coat)
                write(customDir.appendingPathComponent("cyber.png"), columns: 1, rows: 1)
                precondition(store.load(id, now: 6, action: action) == nil)
                let own = customDir.appendingPathComponent(action + ".png")
                write(own, columns: 6, rows: 6)
                precondition(store.load(id, now: 9, action: action)?.bundled == false)
                try! Data("broken".utf8).write(to: own)
                precondition(store.load(id, now: 12, action: action) == nil)
            }
            let cols = id == "pup" ? 4 : 6, rows = id == "pup" ? 3 : 6
            precondition(store.load(id, now: 0) == nil)
            write(base, columns: cols, rows: rows)
            precondition(store.load(id, now: 0.5) == nil)
            let clip = store.load(id, now: 3)!
            check(clip, id: id, side: 32)
            let original = clip.slice(progress: 0, flip: false)
            let reused = store.load(id, now: 6)!.slice(progress: 1, flip: false)
            precondition(reused.image === original.image)

            // An override should never turn into the supplied character mid-step.
            let pose = DesktopPetState.defaultPose(for: id)
            let override = id == "rocky" ? user.appendingPathComponent("rocky.png") : customDir.appendingPathComponent(pose + ".png")
            write(override, columns: 1, rows: 1)
            precondition(store.load(id, now: 6.1)!.slice(progress: 0, flip: false).image === original.image)
            precondition(store.load(id, now: 9) == nil)
            write(custom, columns: cols, rows: rows, side: 24)
            check(store.load(id, now: 12)!, id: id, side: 24)
            try! fm.removeItem(at: override)
            try! Data("not an image".utf8).write(to: custom)
            precondition(store.load(id, now: 15) == nil)
            try! fm.removeItem(at: custom)
            check(store.load(id, now: 18)!, id: id, side: 32)
        }

        let url = user.appendingPathComponent("pup/walk.png")
        func reject(_ create: () -> Void) {
            create()
            var fresh = PetWalkClip.Store(userRoot: user, bundledRoots: [bundled])
            precondition(fresh.load("pup", now: 0) == nil)
        }
        reject { write(url, extraWidth: 1) }
        reject { write(url, rows: 4) }
        reject { write(url, blank: 11) }
        reject { write(url, opaque: 7) }
        reject { write(url, side: 513) }
        reject {
            write(url)
            let handle = try! FileHandle(forWritingTo: url)
            try! handle.truncate(atOffset: 16 * 1024 * 1024 + 1)
            try! handle.close()
        }
        for id in ["golden", "whale"] { precondition(PetWalkClip.load(id) != nil) }
        precondition(PetWalkClip.load("whale", pose: "chibi") != nil)
        precondition(PetWalkClip.load("whale", pose: "hoodie") != nil)
        for id in ["tars", "custom:pup", "../pup"] { precondition(PetWalkClip.load(id) == nil) }
        PetWalkClip.releaseAll()
    }
}
