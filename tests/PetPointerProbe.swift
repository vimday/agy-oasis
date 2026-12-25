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
            print("Pet motion probe passed")
            return
        }
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.finishLaunching()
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

        // In-process events only. The system button state is already up by the time
        // AppKit's local monitor sees mouseUp, just as it is here.
        let r = layout.characterRect
        let nose = CGPoint(x: r.midX, y: r.maxY - r.height * 0.38)
        func event(_ type: NSEvent.EventType, at point: CGPoint = nose) -> NSEvent {
            NSEvent.mouseEvent(with: type, location: point, modifierFlags: [],
                              timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                              context: nil, eventNumber: 1, clickCount: 1, pressure: 0)!
        }
        func check(_ condition: Bool, _ message: String) {
            guard !condition else { return }
            FileHandle.standardError.write(Data((message + "\n").utf8))
            exit(1)
        }
        func wait(_ seconds: Double) { RunLoop.main.run(until: Date().addingTimeInterval(seconds)) }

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
        controller.state.mood = "working"
        controller.state.conversationId = "main"
        controller.state.satellites = [
            .init(id: "a", label: "build", status: "error", kind: "session", conversationId: "error-id"),
            .init(id: "b", label: "test", status: "waiting", kind: "session", conversationId: "input-id")
        ]
        let menu = controller.buildActivityMenu()
        check(menu?.items.compactMap { $0.representedObject as? String } == ["input-id", "error-id", "main"],
              "Activity menu lost a session or misordered the entries")
        print("Pet pointer probe passed")
    }
}
