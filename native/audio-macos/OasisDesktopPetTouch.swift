import CoreGraphics
import Foundation

/// Hand displacement is relative to the press, so the panel stays put while
/// the user rubs the pet. Release retargets the same springs, retaining velocity.
struct PetTouchState {
    private var x = Spring1D.snappy(duration: 0.18)
    private var y = Spring1D.snappy(duration: 0.18)
    private(set) var paw: Float = 0
    private(set) var heldLift: Float?
    private var tapAt: CFAbsoluteTime = 0

    var horizontal: Float { x.value }
    var vertical: Float { y.value }
    var isSettling: Bool { !x.isSettled || !y.isSettled }

    mutating func rub(dx: CGFloat, dy: CGFloat, size: CGFloat) {
        paw = 0
        tapAt = 0
        heldLift = nil
        let reach = max(16, size * 0.28)
        x.target = Float(max(-1, min(1, dx / reach)))
        y.target = Float(max(-1, min(1, -dy / reach)))
    }

    mutating func release() {
        heldLift = nil
        x.target = 0
        y.target = 0
    }

    mutating func cancelHighFive() {
        paw = 0
        tapAt = 0
        heldLift = nil
    }

    mutating func highFive(side: Float, now: CFAbsoluteTime) {
        heldLift = nil
        paw = side
        tapAt = now
    }

    // Only called after alpha testing the default source image. Golden's
    // raised left paw sits much higher than its resting right paw.
    static func pawSide(character: String, u: Double, v: Double) -> Float {
        switch character {
        case "pup" where (0.56...0.735).contains(v):
            if u < 0.26 { return -1 }
            if u > 0.72 { return 1 }
        case "golden":
            if u < 0.21 && (0.31...0.59).contains(v) { return -1 }
            if u > 0.69 && (0.61...0.735).contains(v) { return 1 }
        default: break
        }
        return 0
    }

    mutating func guidePaw(side: Float, dx: CGFloat, dy: CGFloat, size: CGFloat) {
        // Start from the captured point. A paw may already be raised or swaying.
        let reach = max(10, size * 0.16)
        heldLift = Float(max(-0.55, min(1, 0.55 + dy / reach)))
        x.target = Float(max(-1, min(1, dx / reach)))
        paw = side
        tapAt = 0
    }

    func isHighFive(_ now: CFAbsoluteTime) -> Bool {
        paw != 0 && (heldLift != nil || (tapAt > 0 && now >= tapAt && now - tapAt < 0.86))
    }

    mutating func step(dt: Float, input i: PetChoreographyInput, targets: inout PetSkeletonTargets) {
        if i.isAtlas || i.reduceMotion || i.mood == "sleep" || i.isDragging {
            self = PetTouchState()
            return
        }
        x.step(dt: dt)
        y.step(dt: dt)
        let dx = heldLift == nil ? horizontal : 0
        let dy = vertical
        let isRocky = i.character == "rocky"
        let scale: Float = i.character == "joi" ? 0.58 : (isRocky ? 0.65 : 1)
        targets.bones[1].angle += dx * 0.034 * scale
        if !isRocky {
            // Preserve Rocky's solid basalt shell rigidity during hold-rub (no rubber carapace squash!)
            targets.bones[2].angle += dx * 0.052 * scale
            targets.bones[2].dy += dy * 0.013 * scale
            targets.bones[3].angle -= (dx + dy) * 0.068 * scale
            targets.bones[4].angle -= (dx - dy) * 0.068 * scale
            targets.bones[7].angle -= dx * 0.092 * scale
        }

        // Gaze is already low-pass filtered. Avoid reaching during locomotion,
        // work or quiet time, while still accepting deliberate touches.
        let following = i.mood == "idle" && i.temperament != "quiet" && !i.isDancing && !i.isWalking
            && !isHighFive(i.now) && i.squeezeHold < 0.05
        let look: Float = following ? i.gazeX : 0
        switch i.character {
        case "rocky":
            targets.bones[6].dy += dy * 0.024 - max(0, look) * 0.017
            targets.bones[6].angle += dx * 0.14 - look * 0.07
        case "whale":
            targets.bones[5].angle += dx * 0.13 + look * 0.096
            targets.bones[5].dy -= max(0, -look) * 0.014
            targets.bones[6].dy += dy * 0.012
        case "joi":
            targets.bones[7].dx -= look * 0.010 + dx * 0.013
            targets.bones[5].dy += dy * 0.010
        case "pup", "golden":
            guard i.poseKey == "idle" else { return }
            let contact = isHighFive(i.now) && !i.isDancing && !i.isWalking
            let side: Float = contact ? paw : (look > 0 ? 1 : -1)
            let arm = side < 0 ? 5 : 6
            let t = Float(i.now - tapAt)
            let envelope: Float = contact ? max(0, min(1, (0.86 - t) / 0.36)) : 0
            let lift = heldLift ?? (contact ? envelope : abs(look) * 0.48)
            let sweep = heldLift == nil ? sin(t * 15) * envelope : horizontal
            // Keep the seated paw and collar attached. Only the raised
            // front paw has room to sweep through a wider lateral arc.
            if i.character == "golden" && side < 0 {
                targets.bones[arm].dx += 0.016 * sweep - 0.005 * lift
                targets.bones[arm].dy -= 0.012 * lift
                targets.bones[arm].angle += 0.115 * sweep
            } else {
                let gain: Float = i.character == "golden" ? 0.65 : 1
                targets.bones[arm].dx += (side * 0.014 * lift + 0.010 * sweep) * gain
                targets.bones[arm].dy -= 0.030 * lift * gain
                targets.bones[arm].angle -= side * 0.09 * lift + 0.058 * sweep
            }
            targets.bones[2].angle += side * 0.035 * lift
        default: break // TARS uses independent rigid slabs.
        }
    }
}
