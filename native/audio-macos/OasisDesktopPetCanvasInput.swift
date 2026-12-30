import AppKit
import CoreGraphics
import Foundation
import QuartzCore

// OasisDesktopPetCanvasInput.swift
// Non-activating floating NSPanel, proximity hover tracking, pointer drag/click dispatch,
// hologram sprite framing, and status pill content resolution for PetCanvasView.

final class PetPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }
}

final class PetHoverZoneView: NSView {
    weak var delegateView: PetCanvasView?
    private var trackingArea: NSTrackingArea?
    var trackingEnabled = true {
        didSet {
            guard trackingEnabled != oldValue else { return }
            updateTrackingAreas()
        }
    }

    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingArea {
            removeTrackingArea(existing)
            trackingArea = nil
        }
        guard trackingEnabled else { return }
        let area = NSTrackingArea(
            rect: .zero,
            options: [.mouseEnteredAndExited, .mouseMoved, .activeAlways, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingArea = area
    }

    override func mouseEntered(with event: NSEvent) { delegateView?.updateProximityPoint(event.locationInWindow) }
    override func mouseMoved(with event: NSEvent) { delegateView?.updateProximityPoint(event.locationInWindow) }
    override func mouseExited(with event: NSEvent) { delegateView?.clearProximity() }
}

extension PetCanvasView {
    func resolveSpriteRect(for snap: PetRenderSnapshot) -> CGRect {
        guard snap.atlasSlice == nil, snap.state.character == "joi", snap.poseKey == "hologram",
              snap.morphProgress >= 0.999 || snap.previousPoseKey == nil || snap.previousPoseKey == "hologram",
              let img = PetArtCache.image(for: "joi", pose: "hologram", allowFallback: false),
              img.width > 0, img.height > 0 else {
            return metrics.characterRect
        }
        let aspect = CGFloat(img.width) / CGFloat(img.height)
        if aspect <= 1.15 {
            guard controller?.localClip.hasMovingPortrait == true,
                  let mask = PetAlphaHitMaskCache.mask(for: img, assetKey: "joi/hologram"),
                  mask.uvBounds.height < 0.74 else {
                return metrics.characterRect
            }
            // Square-padded BR2049 hologram clips carry ~22% top and ~14% bottom padding:
            // give an optical ~1.16x fill within the panel bounds so she has cinematic presence.
            let maxSide = min(floor(metrics.charSize * 1.16), bounds.width - 8.0, bounds.height - 28.0)
            let side = max(metrics.charSize, maxSide)
            let x = floor((bounds.width - side) * 0.5)
            let y = floor(max(4.0, metrics.characterRect.minY - (side - metrics.charSize) * 0.28))
            return CGRect(x: x, y: y, width: side, height: side)
        }
        let maxW = min(max(metrics.charSize, bounds.width - 12.0), floor(metrics.charSize * 1.66))
        let targetH = min(metrics.charSize, floor(maxW / aspect))
        let targetW = min(maxW, floor(targetH * aspect))
        let x = floor((bounds.width - targetW) * 0.5)
        let y = floor(metrics.characterRect.minY + max(0.0, (metrics.characterRect.height - targetH) * 0.36))
        return CGRect(x: x, y: y, width: targetW, height: targetH)
    }

    func isInHoverPillCorridor(_ local: CGPoint) -> Bool {
        guard let pr = pillLayer.hitRect else { return false }
        let visR = petVisibleRect
        guard visR.width > 4, visR.height > 4, pr.minY >= visR.maxY - 12 else { return false }
        let left = max(min(visR.minX, pr.minX), pr.minX - 4)
        let right = min(max(visR.maxX, pr.maxX), pr.maxX + 4)
        guard right > left else { return false }
        let corridor = CGRect(x: left, y: visR.maxY - 6, width: right - left, height: (pr.minY - visR.maxY) + 12)
        return corridor.contains(local)
    }

    func isNearVisibleSilhouette(_ local: CGPoint, margin: CGFloat) -> Bool {
        let visR = petVisibleRect
        guard visR.width > 4, visR.height > 4 else { return false }
        return visR.insetBy(dx: -margin, dy: -margin).contains(local)
    }

    func updateProximityPoint(_ windowPoint: NSPoint) {
        let local = convert(windowPoint, from: nil)
        let externalDrag = (NSEvent.pressedMouseButtons != 0) && !hasActivePointerCapture
        updateProximity(localPoint: local, target: hitTarget(at: local), externalDragActive: externalDrag, keepPillHover: false)
    }

    func updateProximity(localPoint local: CGPoint, target: PetHitTarget, externalDragActive: Bool, keepPillHover: Bool = false) {
        // Keep gaze coordinates anchored to the resting silhouette as the paw reaches.
        let visR = liveHitGeometry.visibleCharacterRect(spriteRect: currentSpriteRect)
        guard visR.width > 0, visR.height > 0 else { return }
        let sat: DesktopPetSatellite? = {
            if !externalDragActive, case .satellite(let s) = target { return s }
            return nil
        }()
        controller?.handleSatelliteHovered(sat)
        let directHover = (target.isInteractive || keepPillHover) && !externalDragActive
        let dxOut = max(visR.minX - local.x, 0, local.x - visR.maxX)
        let dyOut = max(visR.minY - local.y, 0, local.y - visR.maxY)
        let edgeDist = hypot(dxOut, dyOut)
        let u = max(0.0, min(1.0, Double(edgeDist / max(1.0, metrics.proximityRadius))))
        let falloff = externalDragActive ? 0.0 : (1.0 - (u * u * (3.0 - 2.0 * u)))
        let rawNx = max(-1.0, min(1.0, Double((local.x - visR.midX) / max(16.0, visR.width * 0.5))))
        let rawNy = max(-1.0, min(1.0, Double((visR.midY - local.y) / max(16.0, visR.height * 0.5))))
        controller?.handleProximityMoved(nx: rawNx * falloff, ny: rawNy * falloff, weight: falloff, directHover: directHover)
    }

    func handleMouseDragged(with event: NSEvent) {
        guard isDragging, let win = window else { return }
        let cur = win.convertPoint(toScreen: event.locationInWindow)
        let dx = cur.x - dragStartScreen.x
        let dy = cur.y - dragStartScreen.y
        if guidingWalk {
            controller?.guideWalk(to: panelStartOrigin.x + dx)
            return
        }
        if !didDrag, let controller, let part = pressedPart, part.paw != 0, !controller.longPressActive,
           !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
           controller.touch.heldLift != nil || hypot(dx, dy) >= 4 {
            if controller.touch.heldLift == nil {
                controller.cancelLongPressWorkItem()
                PetHaptics.perform(.alignment)
            }
            controller.touch.guidePaw(side: part.paw, dx: dx, dy: dy, size: metrics.charSize,
                                      articulated: liveHitGeometry.character == "joi")
            return
        }
        if !didDrag, let controller, controller.longPressActive {
            controller.touch.rub(dx: dx, dy: dy, size: metrics.charSize)
            return
        }
        if !didDrag && hypot(dx, dy) >= 4.0 {
            didDrag = true
            controller?.cancelLongPressWorkItem()
            controller?.handleDragStarted(pointer: cur)
        }
        guard didDrag else { return }
        let rawOrigin = CGPoint(x: panelStartOrigin.x + dx, y: panelStartOrigin.y + dy)
        let bounded = OasisDesktopPetPanel.boundDuringDrag(origin: rawOrigin, size: win.frame.size, metrics: metrics, pointer: cur)
        win.setFrameOrigin(bounded)
        controller?.handleDragMoved(pointer: cur)
    }

    // A display tick can see the button released before AppKit dispatches
    // mouseUp. Only abandon a capture that still exists after that event.
    func scheduleCaptureRecovery() {
        guard captureRecovery == nil else { return }
        let item = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.captureRecovery = nil
            if self.hasActivePointerCapture && NSEvent.pressedMouseButtons & 1 == 0 {
                self.cancelOperation(nil)
            }
        }
        captureRecovery = item
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(100), execute: item)
    }

    func cancelPendingCaptureRecovery() {
        captureRecovery?.cancel()
        captureRecovery = nil
    }

    func cancelActiveDrag() {
        let wasGuiding = guidingWalk
        guidingWalk = false
        pressedPart = nil
        cancelPendingCaptureRecovery()
        isDragging = false
        didDrag = false
        mouseDownOnPill = false
        mouseDownPillRect = nil
        mouseDownSatellite = nil
        if wasGuiding { controller?.endWalkGuide(cancelled: true) }
    }

    func handleCancelOperation() {
        let wasDragging = didDrag
        cancelActiveDrag()
        controller?.touch.cancelHighFive()
        controller?.cancelLongPressWorkItem()
        if wasDragging { controller?.handleDragCancelled() }
        controller?.refreshMousePassthroughNow()
        controller?.reconcileTimers()
    }

    func handleMouseUp(with event: NSEvent) {
        defer { pressedPart = nil }
        cancelPendingCaptureRecovery()
        defer { controller?.refreshMousePassthroughNow() }
        if let sat = mouseDownSatellite {
            mouseDownSatellite = nil
            let local = convert(event.locationInWindow, from: nil)
            if satelliteLayer.hitTestSatellite(at: local)?.id == sat.id {
                controller?.handleSatelliteClick(sat)
            }
            return
        }
        if mouseDownOnPill {
            let hitTarget = (pillLayer.hitRect ?? mouseDownPillRect)?.insetBy(dx: -4, dy: -4)
            mouseDownOnPill = false
            mouseDownPillRect = nil
            let local = convert(event.locationInWindow, from: nil)
            if let hitTarget, hitTarget.contains(local) {
                controller?.handlePillClick()
            }
            return
        }
        guard isDragging else { return }
        isDragging = false
        if guidingWalk {
            guidingWalk = false
            controller?.endWalkGuide(cancelled: false)
            return
        }
        if let controller, controller.touch.heldLift != nil {
            controller.touch.release()
            PetHaptics.perform(.generic)
            controller.reconcileTimers()
            return
        }
        if didDrag {
            didDrag = false
            if let win = window {
                let releasePointer = win.convertPoint(toScreen: event.locationInWindow)
                let rawOrigin = win.frame.origin
                let handled = controller?.handleDragFinished(origin: rawOrigin, size: win.frame.size, pointer: releasePointer) ?? false
                if !handled {
                    let snapped = OasisDesktopPetPanel.clampAndSnap(origin: rawOrigin, size: win.frame.size, metrics: metrics, pointer: releasePointer, snapEdges: true)
                    if abs(snapped.x - rawOrigin.x) > 0.5 || abs(snapped.y - rawOrigin.y) > 0.5 {
                        PetHaptics.perform(.alignment)
                    }
                    win.setFrameOrigin(snapped)
                    controller?.persistDragOrigin(snapped)
                }
            }
            return
        }
        // A wake touch has no pressed body part. Dragging the panel still works.
        guard let part = pressedPart else { return }
        if !didDrag && controller?.consumeLongPressRelease() == true {
            return
        }
        if let controller, controller.localClip.hasMovingPortrait {
            if event.clickCount >= 3 {
                controller.cancelLongPressWorkItem()
                controller.cancelSingleClickWorkItem()
                controller.cancelDoubleClickWorkItem()
                controller.handleQuickPlay("signature_trick")
                return
            }
            if event.clickCount == 2 {
                controller.cancelLongPressWorkItem()
                controller.cancelSingleClickWorkItem()
                controller.scheduleDoubleClick()
                return
            }
            if controller.handleHologramPortraitTap(u: part.u, v: part.v) {
                return
            }
        }
        if event.clickCount >= 3 {
            controller?.touch.cancelHighFive()
            controller?.cancelLongPressWorkItem()
            controller?.cancelSingleClickWorkItem()
            controller?.cancelDoubleClickWorkItem()
            controller?.handleQuickPlay("signature_trick")
        } else if event.clickCount == 2 {
            controller?.touch.cancelHighFive()
            controller?.cancelLongPressWorkItem()
            controller?.cancelSingleClickWorkItem()
            controller?.scheduleDoubleClick()
        } else if event.clickCount == 1 {
            if controller?.tryCatchRockyBumpNow() == true { return }
            // The paw, ear or nose may have moved away from the pointer since the press.
            controller?.scheduleSingleClick(u: part.u, v: part.v, paw: part.paw)
        }
    }

    func resolvePillContent(snap: PetRenderSnapshot, isDark: Bool) -> PetPillContent? {
        let fmt: (String) -> String = { snap.state.isTraditionalChinese ? PetZhTw.convert($0) : $0 }
        if let sat = snap.hoveredSatellite {
            return PetPillContent(
                kind: .telemetry,
                text: fmt(PetSatelliteLayer.summaryText(hovered: sat, all: snap.state.satellites, isChinese: snap.state.isChinese)),
                marketText: nil,
                leadDir: "flat"
            )
        }
        if let quip = snap.activeQuip, !quip.isEmpty, snap.state.showSpeechBubble {
            return PetPillContent(kind: .speech, text: fmt(quip), marketText: nil, leadDir: "flat")
        }
        if snap.isHovered {
            var parts: [String] = []
            if (snap.state.mood == "working" || snap.state.mood == "reading"),
               let tool = snap.state.toolName, !tool.isEmpty {
                parts.append(tool)
            } else if let label = snap.state.statusLabel, !label.isEmpty {
                parts.append(label)
            } else {
                parts.append(PetQuipBook.moodLabel(snap.effectiveMood, isChinese: snap.state.isChinese))
            }
            if let tps = snap.state.tps, tps > 0.5 { parts.append("\(Int(tps.rounded())) t/s") }
            if let pct = snap.state.ctxPct { parts.append("\(pct)%") }
            if snap.state.character == "tars" { parts.append(snap.state.isChinese ? "幽默:\(snap.trick.humorPct)%" : "H:\(snap.trick.humorPct)%") }
            if snap.state.bondLevel > 1 { parts.append("♥ Lv.\(snap.state.bondLevel)") }
            return PetPillContent(kind: .telemetry, text: fmt(parts.joined(separator: " · ")), marketText: nil, leadDir: "flat")
        }
        if snap.state.showMarketTicker && !snap.state.marketItems.isEmpty {
            let fg = isDark
                ? NSColor(srgbRed: 0.95, green: 0.95, blue: 0.93, alpha: 1.0)
                : NSColor(srgbRed: 0.11, green: 0.11, blue: 0.13, alpha: 1.0)
            let font = NSFont.monospacedDigitSystemFont(ofSize: metrics.pillFontSize, weight: .medium)
            let maxTextW = max(40.0, max(64.0, bounds.width - 8.0) - 32.0)
            if let built = PetMarketPillLayout.buildMarketAttributedString(
                items: snap.state.marketItems,
                priceOnly: snap.state.marketPriceOnly,
                size: snap.state.size,
                isChinese: snap.state.isChinese,
                isDark: isDark,
                font: font,
                fg: fg,
                maxTextW: maxTextW
            ) {
                return PetPillContent(kind: .market, text: built.attr.string, marketText: built.attr, leadDir: built.leadDir)
            }
        }
        return nil
    }
}
