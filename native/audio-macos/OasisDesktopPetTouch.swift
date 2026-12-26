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
    private var palmHeight: Float = 0
    private var guideStart: Float = 0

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
        if paw != side { palmHeight = 0 }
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

    // Alpha testing has already excluded empty pixels around the fingertips.
    static func joiHand(pose: String, u: Double, v: Double) -> Float {
        let x = 640 * u, y = 640 * v
        func hit(_ xs: ClosedRange<Double>, _ ys: ClosedRange<Double>) -> Bool {
            xs.contains(x) && ys.contains(y)
        }
        switch pose {
        case "billboard":
            // Her arm crosses the body. Both hands appear on the right.
            if hit(352...425, 101...152) { return -1 }
            if hit(370...406, 292...350) { return 1 }
        case "rain":
            if hit(198...266, 150...198) { return -1 }
            if hit(397...438, 297...371) { return 1 }
        case "sync":
            if hit(217...255, 289...354) { return -1 }
            if hit(417...451, 289...354) { return 1 }
        case "noir":
            if hit(277...362, 246...294) { return x < 320 ? -1 : 1 }
        case "coat", "blink", "talk", "cyber", "error":
            if hit(387...418, 294...365) { return 1 }
            if pose == "cyber" { return hit(236...274, 295...365) ? -1 : 0 }
            if pose == "error" { return hit(279...323, 94...157) ? -1 : 0 }
            if hit(260...306, 128...192) { return -1 }
        default: break
        }
        return 0
    }

    static func chibiHand(u: Double, v: Double) -> Float {
        let x = u * 640, y = v * 640
        if (146...217).contains(x) && (247...318).contains(y) { return -1 }
        if (301...399).contains(x) && (373...419).contains(y) { return 1 }
        return 0
    }

    mutating func guidePaw(side: Float, dx: CGFloat, dy: CGFloat, size: CGFloat, articulated: Bool = false) {
        // Start from the captured point. A paw may already be raised or swaying.
        let reach = max(10, size * 0.16)
        if heldLift == nil { guideStart = articulated ? palmHeight : 0.55 }
        heldLift = max(articulated ? -0.22 : -0.55, min(1, guideStart + Float(dy / reach)))
        x.target = Float(max(-1, min(1, dx / reach)))
        paw = side
        tapAt = 0
    }

    func isHighFive(_ now: CFAbsoluteTime) -> Bool {
        paw != 0 && (heldLift != nil || (tapAt > 0 && now >= tapAt && now - tapAt < 0.86))
    }

    private func ease(_ t: Float) -> Float {
        let a = max(0, min(1, t))
        return a * a * (3 - 2 * a)
    }

    private mutating func moveHand(_ i: PetChoreographyInput, targets: inout PetSkeletonTargets) {
        guard isHighFive(i.now), !i.isDancing else { palmHeight = 0; return }
        let time = Float(i.now - tapAt)
        let pulse = ease(time / 0.29) * (1 - ease((time - 0.37) / 0.49))
        let lift = heldLift ?? pulse
        palmHeight = lift
        let sweep = heldLift == nil ? sin(time * 8) * lift * 0.34 : horizontal
        let arm = paw < 0 ? 5 : 6
        var hand = targets.bones[arm]
        targets.bones[2].angle += paw * 0.027 * lift
        switch i.poseKey {
        case "chibi":
            // A lifted hand draws the shoulder up. The loose forelock trails
            // the head, while the other arm keeps the plush tucked in.
            targets.bones[1].angle -= paw * 0.010 * lift
            targets.bones[3].angle -= 0.062 * sweep
            if paw < 0 {
                hand.angle += 0.14 * sweep - 0.05 * lift
                hand.dx += 0.007 * sweep - 0.005 * lift
                hand.dy -= 0.022 * lift
                targets.bones[6].dy -= 0.005 * lift
            } else {
                // Keep the plush and the supporting forearm together.
                hand.angle += 0.058 * sweep
                hand.dx += 0.011 * sweep
                hand.dy -= 0.023 * lift
                targets.bones[7].angle -= 0.095 * lift
            }
        case "noir":
            // One clasp. The two elbows flex together, then her head follows.
            hand.angle = paw * 0.053 * lift
            hand.dx = 0.013 * sweep
            hand.dy = -0.020 * lift
            targets.bones[5] = hand
            targets.bones[6] = hand
            targets.bones[2].dy += 0.006 * lift
        case "error" where paw < 0:
            // Keep the index finger under the chin throughout a small nod.
            hand = PetBonePoseTarget(angle: 0.116 * lift - 0.13 * sweep)
            targets.bones[2].dy += 0.009 * lift
        case "coat" where paw < 0, "blink" where paw < 0, "talk" where paw < 0:
            hand.angle -= 0.063 * lift
            hand.dx += 0.010 * sweep
            hand.dy -= 0.017 * lift
        default:
            let drive = SIMD2(lift, heldLift == nil ? 0 : horizontal)
            if paw < 0 { targets.reachL = drive } else { targets.reachR = drive }
            targets.bones[1].angle += paw * 0.012 * lift
            targets.bones[2].dy += 0.004 * lift
        }
        targets.bones[arm] = hand
    }

    mutating func step(dt: Float, input i: PetChoreographyInput, targets: inout PetSkeletonTargets) {
        if i.isAtlas || i.reduceMotion || i.mood == "sleep" || i.isDragging {
            self = PetTouchState()
            return
        }
        x.step(dt: dt)
        y.step(dt: dt)
        // A released paw can still have horizontal spring velocity. Do not
        // reinterpret that tail of the gesture as a new rub across the face.
        let dx = heldLift == nil && paw == 0 ? horizontal : 0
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
            if i.poseKey == "chibi" { moveHand(i, targets: &targets) }
        case "joi":
            targets.bones[7].dx -= look * 0.010 + dx * 0.013
            if i.poseKey == "error" {
                targets.bones[5].dy = 0
            } else {
                targets.bones[5].dy += dy * 0.010
            }
            targets.bones[6].angle -= max(0, look) * 0.037
            targets.bones[6].dy += dy * 0.007
            if i.poseKey == "noir" { targets.bones[6] = targets.bones[5] }
            moveHand(i, targets: &targets)
        case "pup", "golden":
            guard i.poseKey == "idle" else { return }
            let contact = isHighFive(i.now) && !i.isDancing && !i.isWalking
            let side: Float = contact ? paw : (look > 0 ? 1 : -1)
            let arm = side < 0 ? 5 : 6
            // Reach, turn the paw, then release the shoulder. A held paw
            // follows the pointer with no automatic wave superimposed.
            let t = contact && heldLift == nil ? Float(i.now - tapAt) : 0
            let reach = ease(t / 0.20) * (1 - ease((t - 0.37) / 0.49))
            let lift = contact ? (heldLift ?? reach) : abs(look) * 0.48
            let sweep = contact && heldLift != nil ? horizontal : sin(t * 9.4 - 0.42) * reach * 0.72
            let follow = ease(t / 0.33) * (1 - ease((t - 0.46) / 0.40))
            targets.bones[1].angle -= side * 0.014 * lift
            targets.bones[2].angle += side * (0.032 * lift + 0.016 * follow)
            targets.bones[side < 0 ? 3 : 4].angle += side * 0.073 * follow
            // Keep the seated paw and collar attached. Only the raised
            // front paw has room to sweep through a wider lateral arc.
            if i.character == "golden" && side < 0 {
                targets.bones[arm].dx += 0.010 * sweep - 0.006 * lift
                targets.bones[arm].dy -= 0.014 * lift
                targets.bones[arm].angle += 0.14 * sweep + 0.027 * lift
            } else {
                let gain: Float = i.character == "golden" ? 0.65 : 1
                targets.bones[arm].dx += (side * 0.009 * lift + 0.008 * sweep) * gain
                targets.bones[arm].dy -= 0.027 * lift * gain
                targets.bones[arm].angle -= (side * 0.121 * lift + 0.072 * sweep) * gain
            }
            if i.character == "golden" { targets.bones[7].angle += 0.18 * follow }
        default: break // TARS uses independent rigid slabs.
        }
    }
}
