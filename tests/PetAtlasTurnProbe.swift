import CoreGraphics
import Foundation

enum PetAtlasTurnProbe {
    private static func sheet(rows: Int, facing: String = "right", left: Bool = false,
                              right: Bool = false, explicitFlip: Bool? = nil) -> PetAtlasBundle {
        var walk: [String: Any] = ["row": 1, "frames": 8]
        if let explicitFlip { walk["flipX"] = explicitFlip }
        var states: [String: Any] = ["idle": ["row": 0, "frames": 2], "walk": walk]
        if left { states["walkLeft"] = ["row": 2, "frames": 8] }
        if right { states["walkRight"] = ["row": 3, "frames": 6, "startCol": 1] }
        let raw: [String: Any] = [
            "atlas": "test.png", "cols": 8, "rows": rows, "frameWidth": 16, "frameHeight": 16,
            "states": states, "facing": facing, "stridePx": 10
        ]
        let manifest = PetAtlasManifest.parse(raw, expectedSlug: "probe")!
        let image = CGContext(data: nil, width: 128, height: 16 * rows, bitsPerComponent: 8, bytesPerRow: 512,
                              space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        return PetAtlasBundle(manifest: manifest, image: image.makeImage()!, key: "probe")
    }

    static func run() {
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
