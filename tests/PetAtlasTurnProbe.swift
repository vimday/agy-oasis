import CoreGraphics
import Foundation

enum PetAtlasTurnProbe {
    private static func sheet(rows: Int, facing: String = "right", left: Bool = false,
                              right: Bool = false, explicitFlip: Bool? = nil,
                              lookFrames: Int? = nil, blankSector: Int? = nil, review: Bool = false,
                              blankReview: Bool = false) -> PetAtlasBundle {
        var walk: [String: Any] = ["row": 1, "frames": 8]
        if let explicitFlip { walk["flipX"] = explicitFlip }
        var states: [String: Any] = ["idle": ["row": 0, "frames": 2], "walk": walk]
        if left { states["walkLeft"] = ["row": 2, "frames": 8] }
        if right { states["walkRight"] = ["row": 3, "frames": 6, "startCol": 1] }
        states["working"] = ["row": 4, "frames": 5]
        if review { states["review"] = ["row": 8, "frames": 6] }
        if let lookFrames {
            states["look1"] = ["row": 9, "frames": 8]
            states["look2"] = ["row": 10, "frames": lookFrames]
            states["sleep"] = ["row": 6, "frames": 4]
        }
        let raw: [String: Any] = [
            "atlas": "test.png", "cols": 8, "rows": rows, "frameWidth": 16, "frameHeight": 16,
            "states": states, "facing": facing, "stridePx": 10
        ]
        let manifest = PetAtlasManifest.parse(raw, expectedSlug: "probe")!
        let image = CGContext(data: nil, width: 128, height: 16 * rows, bitsPerComponent: 8, bytesPerRow: 512,
                              space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        if lookFrames != nil || review {
            image.fill(CGRect(x: 0, y: 0, width: 128, height: 16 * rows))
            if blankReview { image.clear(CGRect(x: 32, y: (rows - 9) * 16, width: 16, height: 16)) }
            if let i = blankSector {
                image.clear(CGRect(x: (i % 8) * 16, y: (rows - 10 - i / 8) * 16, width: 16, height: 16))
            }
        }
        return PetAtlasBundle(manifest: manifest, image: image.makeImage()!, key: "probe")
    }

    private static func verifyLookDirections() {
        let atlas = sheet(rows: 11, lookFrames: 8)
        var machine = PetActionMachine()
        func draw(_ point: SIMD2<Double>?, wanted: String = "idle", dt: Double = 0,
                  reduced: Bool = false, bundle: PetAtlasBundle? = nil, character: String = "custom:probe") -> PetAtlasFrameSlice {
            machine.frame(in: bundle ?? atlas, character: character, wanted: wanted, dt: dt,
                          walkDeltaX: 0, walkDirX: 0, reduceMotion: reduced, proximity: point)!
        }
        func target(_ sector: Double) -> SIMD2<Double> {
            let angle = sector * .pi / 8
            return SIMD2(sin(angle), -cos(angle))
        }
        for sector in 0..<16 {
            let frame = draw(target(Double(sector)))
            let row = 9 + sector / 8, col = sector % 8
            precondition(frame.stateKey == "look" && !frame.flipX && !frame.isMultiFrame)
            precondition(frame.pixelCropRect == CGRect(x: 16 * col, y: 16 * row, width: 16, height: 16))
            precondition(abs(frame.frameRect.y * 11 - Float(row)) < 0.0001 && frame.frameRect.x * 8 == Float(col))
            precondition(frame.frameRect == frame.nextFrameRect && frame.frameBlend == 0)
            // A stationary pointer is a single cell, not an 8 fps spin.
            for _ in 0..<8 { precondition(draw(target(Double(sector)), dt: 0.05).frameRect == frame.frameRect) }
        }
        let up = draw(SIMD2(0, -1)).pixelCropRect
        for jitter in [0.49, 0.53, 0.47, 15.48, 15.54] { precondition(draw(target(jitter)).pixelCropRect == up) }
        precondition(draw(target(15.1)).pixelCropRect.minX == 112)
        precondition(draw(SIMD2(-0.14, 0)).stateKey == "look")
        for x in [0.05, -0.13, 0.14, 0] { precondition(draw(SIMD2(x, 0)).stateKey == "idle") }
        precondition(draw(SIMD2(.nan, 0)).stateKey == "idle")
        let right = SIMD2<Double>(1, 0)
        for action in ["drag", "walk", "happy", "waiting", "working", "error", "sleep"] {
            precondition(draw(right).stateKey == "look")
            // Even if the desired row falls back to idle, it must not track.
            let active = draw(right, wanted: action, dt: 0.01)
            precondition(active.stateKey != "look" && active.frameRect.y < 9.0 / 11.0)
        }
        precondition(draw(right).stateKey == "look")
        precondition(draw(nil).stateKey == "idle")
        precondition(draw(right, reduced: true).stateKey == "idle")
        precondition(draw(right, character: "pup").stateKey == "idle")
        for bad in [sheet(rows: 9), sheet(rows: 11), sheet(rows: 11, lookFrames: 7),
                    sheet(rows: 11, lookFrames: 8, blankSector: 4)] {
            precondition(!bad.hasLookDirections && draw(right, bundle: bad).stateKey == "idle")
        }
        for rows in [9, 11] {
            let valid = sheet(rows: rows, lookFrames: rows == 11 ? 8 : nil, review: true)
            let reading = draw(right, wanted: "reading", bundle: valid)
            precondition(reading.stateKey == "review" && reading.pixelCropRect.minY == 8 * 16)
            precondition(draw(right, wanted: "working", bundle: valid).stateKey == "working")
            for bad in [sheet(rows: rows), sheet(rows: rows, review: true, blankReview: true)] {
                precondition(draw(right, wanted: "reading", bundle: bad).stateKey == "working")
            }
        }
    }

    static func run() {
        verifyLookDirections()
        for rows in [9, 11] {
            let atlas = sheet(rows: rows, left: true)
            var machine = PetActionMachine()
            for i in 1...24 {
                let sign: Double = i.isMultiple(of: 2) ? 1 : -1
                let frame = machine.frame(in: atlas, character: "custom:probe", wanted: "walk", dt: 1 / 120,
                                          walkDeltaX: sign * 10, walkDirX: sign, reduceMotion: false)!
                let row: Float = sign < 0 ? 2 : 1
                precondition(abs(frame.frameRect.y * Float(rows) - row) < 0.0001)
                precondition(frame.pixelCropRect.minY == CGFloat(row) * 16)
                precondition(frame.pixelCropRect.minX == CGFloat(i % 8) * 16)
                precondition(frame.flipScale == 1 && !frame.flipX && frame.stateKey == "walk")
            }
        }
        // A single walking row uses the declared facing. Per-state overrides
        // take precedence even for the initial frame or Reduce Motion.
        for explicit in [nil, true, false] as [Bool?] {
            let atlas = sheet(rows: 7, facing: "left", explicitFlip: explicit)
            var machine = PetActionMachine()
            for i in 0...12 {
                let sign: Double = i.isMultiple(of: 2) ? 1 : -1
                let frame = machine.frame(in: atlas, character: "custom:probe", wanted: "walk", dt: i == 0 ? 0 : 1 / 60,
                                          walkDeltaX: sign * 4, walkDirX: sign, reduceMotion: i == 12)!
                precondition(frame.flipX == (explicit ?? (sign > 0)))
                precondition(frame.flipScale == (frame.flipX ? -1 : 1))
                if i == 12 { precondition(!frame.isMultiFrame && frame.pixelCropRect.minX == 0) }
            }
        }
        let both = sheet(rows: 9, left: true, right: true)
        var machine = PetActionMachine()
        func next(_ state: String, direction: Double) -> PetAtlasFrameSlice {
            machine.frame(in: both, character: "custom:probe", wanted: state, dt: 1 / 60,
                          walkDeltaX: 5, walkDirX: direction, reduceMotion: false)!
        }
        _ = next("idle", direction: 0)
        precondition(next("walk", direction: -1).frameBlend > 0)
        let turned = next("walk", direction: 1)
        precondition(turned.frameBlend == 0 && turned.pixelCropRect.minX == 32 && turned.pixelCropRect.minY == 48)
        precondition(next("walk", direction: 0).frameRect.y == turned.frameRect.y)
    }
}
