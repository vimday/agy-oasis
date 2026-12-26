import Foundation

enum PetPresentationProbe {
    static func run() {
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
        precondition(PetMetalRenderer.verifyShaderLibraryCompiles(), "Metal 3.0 shader library failed to compile")
        for (id, frames) in [("rocky", 72), ("joi", 80), ("pup", 48)] {
            let clip = PetWalkClip.load(id)!
            let frame = clip.slice(progress: 0, flip: false)
            precondition(clip.fps == 24 && clip.frameCount == frames && frame.isRecorded)
            let fit = PetClipFit.framing(frame)
            precondition(fit.scale > 1 && abs(fit.groundedY) < 0.03)
            let last = clip.slice(progress: 1, flip: true)
            precondition(last.pixelCropRect.maxY == CGFloat(last.image.height))
            precondition(PetClipFit.framing(last).x == -fit.x)
        }
    }
}
