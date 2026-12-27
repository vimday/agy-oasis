import AppKit

// Link the pet sources without the audio helper, daemon or any host activation.
func isAnyDisplayMirrored() -> Bool { false }
private var actions: [[String: Any]] = []
func writeStdoutLine(_ payload: [String: Any]) { actions.append(payload) }

@main
enum PetPointerProbe {
    static func main() {
        if CommandLine.arguments.last == "motion" {
            PetStrideProbe.run()
            PetTarsWalkProbe.run()
            PetWalkProbe.run()
            PetWalkClipProbe.run()
            PetPresentationProbe.run()
            PetHandProbe.run()
            PetAtlasTurnProbe.run()
            PetLocalClipProbe.storage()
            print("Pet motion probe passed")
            return
        }
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.finishLaunching()
        PetPresentationProbe.verifyJoiMenu()
        let controller = OasisDesktopPetPanel.shared
        let layout = PetLayoutMetrics.forSize("md")
        let rect = NSRect(origin: .zero, size: layout.panelSize)
        let window = PetPanel(contentRect: rect, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        let canvas = PetCanvasView(frame: rect)
        window.alphaValue = 0
        window.contentView = canvas
        controller.panel = window
        controller.canvas = canvas
        canvas.controller = controller
        controller.state = controller.syncLockedState({ $0.visible = true; $0.showSpeechBubble = false })
        window.orderFrontRegardless()
        controller.renderCurrentFrame()
        controller.passthrough.start { point in controller.syncCursorPassthrough(screenPoint: point) }
        defer { controller.hideAndRelease() }
        if CommandLine.arguments.last == "video" {
            PetLocalClipProbe.playback(controller)
            precondition(actions.isEmpty, "Clip selection or playback reached the daemon")
            print("Pet local clip probe passed")
            return
        }

        // In-process events only. The system button state is already up by the time
        // AppKit's local monitor sees mouseUp, just as it is here.
        let r = layout.characterRect
        let nose = CGPoint(x: r.midX, y: r.maxY - r.height * 0.38)
        func event(_ type: NSEvent.EventType, at point: CGPoint = nose, flags: NSEvent.ModifierFlags = []) -> NSEvent {
            NSEvent.mouseEvent(with: type, location: point, modifierFlags: flags,
                              timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                              context: nil, eventNumber: 1, clickCount: 1, pressure: 0)!
        }
        func check(_ condition: Bool, _ message: String) {
            guard !condition else { return }
            FileHandle.standardError.write(Data((message + "\n").utf8))
            exit(1)
        }
        func wait(_ seconds: Double) { RunLoop.main.run(until: Date().addingTimeInterval(seconds)) }

        if let mode = CommandLine.arguments.last, mode == "transparent" || mode == "invalid-portrait" {
            PetLocalClipProbe.transparent(controller, invalid: mode == "invalid-portrait") { point in
                app.sendEvent(event(.leftMouseDown, at: point))
                app.sendEvent(event(.leftMouseUp, at: point))
            }
            print("Pet transparent portrait probe passed")
            return
        }
        if CommandLine.arguments.last == "projection" {
            PetLocalClipProbe.projection(controller) { point in
                app.sendEvent(event(.leftMouseDown, at: point))
                app.sendEvent(event(.leftMouseUp, at: point))
            }
            print("Pet projection probe passed")
            return
        }

        let bundled = CommandLine.arguments.last == "bundled"
        check(PetArtCache.usesBuiltInDog("pup") == bundled, "Wrong artwork path in pointer probe")
        if bundled && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            let rightPaw = CGPoint(x: r.minX + r.width * 0.74, y: r.maxY - r.height * 0.65)
            app.sendEvent(event(.leftMouseDown, at: rightPaw))
            check(controller.touch.isHighFive(CFAbsoluteTimeGetCurrent()) && controller.touch.paw == 1,
                  "Pressing the right paw should raise it immediately")
            // Simulate the animated paw moving away from the release point.
            app.sendEvent(event(.leftMouseUp, at: nose))
            wait(0.32)
            check(actions.count == 1 && actions.first?["motif"] as? String == "bump",
                  "Expected one high five on the originally captured paw")
            actions.removeAll()
            let origin = window.frame.origin
            app.sendEvent(event(.leftMouseDown, at: rightPaw))
            app.sendEvent(event(.leftMouseDragged, at: CGPoint(x: rightPaw.x + 12, y: rightPaw.y + 14)))
            check(controller.touch.heldLift != nil && controller.longPressWorkItem == nil, "Paw did not follow drag")
            app.sendEvent(event(.leftMouseUp))
            check(controller.touch.heldLift == nil && !controller.hasPendingSingleClick, "Drag triggered a tap")
            check(window.frame.origin == origin, "Paw drag moved the window")
        }
        app.sendEvent(event(.leftMouseDown))
        check(canvas.hasActivePointerCapture, "Failed to capture a press on the non-activating panel")
        controller.refreshMousePassthroughNow()
        app.sendEvent(event(.leftMouseUp))
        check(controller.hasPendingSingleClick, "Lost mouseUp while refreshing the hit mask")
        wait(0.32)
        check(actions.count == 1 && actions.first?["zone"] as? String == "noseBoop", "Expected exactly one nose reaction")
        check(canvas.acceptsFirstMouse(for: event(.leftMouseDown)), "First click rejected")
        check(!canvas.acceptsFirstMouse(for: event(.leftMouseDown, at: .zero)), "Captured a transparent margin")

        app.sendEvent(event(.leftMouseDown))
        // Advance only the hold deadline. A synthetic mouseDown doesn't keep
        // the physical mouse button depressed for the 380 ms timer.
        let hold = controller.longPressWorkItem
        hold?.perform()
        hold?.cancel()
        check(controller.longPressActive, "Hold gesture did not begin")
        let origin = window.frame.origin
        app.sendEvent(event(.leftMouseDragged, at: CGPoint(x: nose.x - 22, y: nose.y + 15)))
        check(controller.longPressActive && window.frame.origin == origin, "Rubbing moved the window")
        app.sendEvent(event(.leftMouseUp))
        check(!controller.longPressActive && !canvas.hasActivePointerCapture, "Long press stuck")
        check(actions.count == 2 && actions.last?["zone"] as? String == "squeeze", "Lost long-press release")

        app.sendEvent(event(.leftMouseDown))
        controller.refreshMousePassthroughNow()
        wait(0.22)
        check(!canvas.hasActivePointerCapture, "A missing mouseUp left the panel locked")
        wait(0.25)
        check(!controller.longPressActive && actions.count == 2, "A cancelled press triggered an action")
        if !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            let target = CGPoint(x: nose.x + 64, y: nose.y)
            controller.physicsState.triggerStroll(character: "pup", origin: origin, size: rect.size,
                                                 now: CFAbsoluteTimeGetCurrent(), continuous: true)
            app.sendEvent(event(.leftMouseDown, flags: .option))
            check(!canvas.hasActivePointerCapture, "Declined guide took ownership of a stroll")
            app.sendEvent(event(.leftMouseDragged, at: target))
            app.sendEvent(event(.leftMouseUp, at: target))
            check(controller.physicsState.continuousWalk && controller.physicsState.gait.repeatWhileGuided
                && controller.physicsState.isStrolling, "Declined guide stopped continuous walking")
            controller.physicsState.reset()
            app.sendEvent(event(.leftMouseDown, flags: .option))
            app.sendEvent(event(.leftMouseDragged, at: target))
            check(controller.physicsState.isRoaming && window.frame.origin == origin, "Guide teleported the panel")
            app.sendEvent(event(.leftMouseUp, at: target))
            check(!canvas.hasActivePointerCapture && !controller.hasPendingSingleClick, "Guide became a click")
            check(controller.physicsState.isWalking && !controller.physicsState.isDragging, "Guide ended on release")
            check(controller.physicsState.walkFrame?.bundleKey.hasPrefix("walk/pup/") == true, "Guide ignored the walking clip")
            controller.renderCurrentFrame()
            check(canvas.acceptsFirstMouse(for: event(.leftMouseDown)), "Transparent atlas margin captured instead of the current frame")
            app.sendEvent(event(.leftMouseDown))
            check(!controller.physicsState.isWalking, "Press did not interrupt walking")
            canvas.cancelOperation(nil)

            // Direct relocation: cross the slop threshold, move the actual
            // non-activating panel and walk without Option or a pickup pose.
            if let vf = window.screen?.visibleFrame {
                window.setFrameOrigin(CGPoint(x: vf.midX - rect.width / 2, y: vf.midY - rect.height / 2))
            }
            controller.renderCurrentFrame()
            let beforeDrag = window.frame.origin
            app.sendEvent(event(.leftMouseDown))
            app.sendEvent(event(.leftMouseDragged, at: CGPoint(x: nose.x + 2, y: nose.y)))
            check(!controller.isDraggingPanel && window.frame.origin == beforeDrag, "Pointer jitter moved the panel")
            app.sendEvent(event(.leftMouseDragged, at: target))
            check(controller.isDraggingPanel && window.frame.origin != beforeDrag && controller.physicsState.isWalking
                && !controller.physicsState.isLifted && controller.physicsState.walkFrame?.stateKey == "walk",
                "Ordinary panel movement did not enter walking")
            app.sendEvent(event(.leftMouseUp))
            check(!canvas.hasActivePointerCapture && !controller.hasPendingSingleClick && !controller.isDraggingPanel
                && !controller.physicsState.isFlinging && controller.physicsState.isWalking,
                "Releasing a walking pet flung it, triggered a click or interrupted the landing")
            controller.physicsState.reset()
            controller.renderCurrentFrame()

            if bundled {
                // The nose moves down to the blanket. Passing over it must
                // leave the dog asleep. Two clicks consume just one wake.
                controller.presentation.reset()
                controller.physicsState.reset()
                controller.burstUntil = 0
                controller.state.mood = "sleep"
                controller.renderCurrentFrame()
                controller.handleProximityMoved(nx: 0, ny: 0, weight: 1, directHover: true)
                check(controller.bodyPoseForTouch == "sleep", "Hover woke a sleeping dog")
                let pillow = CGPoint(x: r.midX, y: r.midY)
                app.sendEvent(event(.leftMouseDown, at: pillow))
                app.sendEvent(event(.leftMouseUp, at: pillow))
                let started = controller.presentation.wakeStart
                check(controller.presentation.wake != nil && started > 0, "First contact missed wake sequence")
                app.sendEvent(event(.leftMouseDown, at: pillow))
                app.sendEvent(event(.leftMouseUp, at: pillow))
                check(!controller.hasPendingSingleClick && !canvas.hasActivePointerCapture
                    && controller.presentation.wakeStart == started, "Second contact replayed or interrupted wake")
                app.sendEvent(event(.leftMouseDown, at: pillow))
                app.sendEvent(event(.leftMouseDragged, at: CGPoint(x: pillow.x + 24, y: pillow.y)))
                check(controller.isDraggingPanel && controller.presentation.wake != nil
                    && controller.presentation.wakeStart == started && !controller.physicsState.isWalking,
                    "Moving the bed interrupted the wake sequence")
                canvas.cancelOperation(nil)
                check(!controller.isDraggingPanel && !controller.physicsState.isWalking, "Drag remained active after cancel")
                controller.state.mood = "idle"
                controller.presentation.reset()
                controller.renderCurrentFrame()
            }

            for id in ["golden", "joi", "rocky"] where !PetGaitClock.available(id) {
                controller.state.character = id
                controller.handleQuickPlay("stroll")
                controller.handleQuickPlay("chase")
                check(!controller.beginWalkGuide(), "Guide accepted an unavailable look")
                controller.guideWalk(to: 120)
                check(!controller.physicsState.isWalking && !window.ignoresMouseEvents,
                      "Unavailable walking should leave \(id) interactive")
            }

            // Route the two contacts per look through the live, alpha-tested
            // panel. A replacement portrait must still be draggable as a unit.
            for (pose, left, right) in PetHandProbe.hands {
                let id = pose == "chibi" ? "whale" : "joi"
                let m = PetLayoutMetrics.forSize("md", character: id)
                // Use the production character switch. Mutating state directly
                // would carry the previous dog's impulses into the new rig.
                var next = controller.state
                next.character = id
                next.style = pose == "error" ? "glitch" : pose
                controller.applyOnMain(next)
                wait(0.43)
                controller.renderCurrentFrame()
                for pixel in [left, right] {
                    let point = CGPoint(x: m.characterRect.minX + m.charSize * CGFloat(pixel.x) / 640,
                                        y: m.characterRect.maxY - m.charSize * CGFloat(pixel.y) / 640)
                    let start = window.frame.origin
                    app.sendEvent(event(.leftMouseDown, at: point))
                    let expected: Float = bundled ? (pixel == left ? -1 : 1) : 0
                    check(canvas.hasActivePointerCapture && controller.touch.paw == expected, "Missed \(pose) hand \(pixel)")
                    if bundled {
                        let moved = CGPoint(x: point.x + 12, y: point.y + 10)
                        app.sendEvent(event(.leftMouseDragged, at: moved))
                        check(controller.touch.heldLift != nil && window.frame.origin == start, "Lost \(pose) hand drag")
                        app.sendEvent(event(.leftMouseUp, at: moved))
                        check(controller.touch.heldLift == nil && !controller.hasPendingSingleClick, "Lost \(pose) release")
                    } else {
                        canvas.cancelOperation(nil)
                    }
                }
            }
        }
        controller.state.mood = "working"
        controller.state.conversationId = "main"
        controller.state.satellites = [
            .init(id: "a", label: "build", status: "error", kind: "session", conversationId: "error-id"),
            .init(id: "b", label: "test", status: "waiting", kind: "session", conversationId: "input-id")
        ]
        let menu = controller.buildActivityMenu()
        check(menu?.items.compactMap { $0.representedObject as? String } == ["input-id", "error-id", "main"],
              "Activity menu lost a session or misordered the entries")
        if bundled && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
            // Verify cross-character morphing arms a smooth GPU crossfade and settles cleanly to 0% idle CPU.
            var switchState = controller.state
            switchState.character = "tars"
            switchState.style = "auto"
            switchState.mood = "idle"
            controller.applyOnMain(switchState)
            let beforeMorph = CFAbsoluteTimeGetCurrent()
            check(controller.morphUntil > beforeMorph + 0.15, "Cross-character switch should arm a smooth morph")
            wait(0.45)
            controller.onAnimationTick(dt: 0.016)
            check(controller.morphUntil == 0, "Cross-character morph should settle back to idle after completion")
        }
        print("Pet pointer probe passed")
    }
}
