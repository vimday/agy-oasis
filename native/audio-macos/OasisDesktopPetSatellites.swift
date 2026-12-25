import AppKit
import CoreGraphics
import Foundation
import QuartzCore

// OasisDesktopPetSatellites.swift
// Multi-Agent / Subagent / External Worker GPU Orbital Satellite Dots (1-4 CAShapeLayers).
// - Cyan = running, Amber pulsing (CAAnimationGroup, 0 Swift CPU ticks) = waiting approval, Red = error.
// - Hover surfaces crisp queue summary in PetPillLayer; click focuses that session/worker in Antigravity.

struct DesktopPetSatellite: Equatable {
    let id: String
    let label: String
    let status: String // "running" | "waiting" | "error"
    let kind: String   // "session" | "subagent" | "worker"
    let conversationId: String?

    static func parseList(_ raw: Any?) -> [DesktopPetSatellite] {
        guard let list = raw as? [[String: Any]] else { return [] }
        var out: [DesktopPetSatellite] = []
        for item in list.prefix(4) {
            guard let id = (item["id"] as? String).flatMap({ DesktopPetState.sanitizeSingleLine($0, maxLen: 40) }),
                  let label = (item["label"] as? String).flatMap({ DesktopPetState.sanitizeSingleLine($0, maxLen: 28) }) else {
                continue
            }
            let rawStatus = (item["status"] as? String)?.lowercased() ?? "running"
            let status = (rawStatus == "waiting" || rawStatus == "error") ? rawStatus : "running"
            let rawKind = (item["kind"] as? String)?.lowercased() ?? "session"
            let kind = (rawKind == "subagent" || rawKind == "worker") ? rawKind : "session"
            let cid = (item["conversationId"] as? String).flatMap { DesktopPetState.sanitizeSingleLine($0, maxLen: 128) }
            out.append(DesktopPetSatellite(id: id, label: label, status: status, kind: kind, conversationId: cid))
        }
        return out
    }
}

extension OasisDesktopPetPanel {
    // A larger, keyboard-accessible target for the same sessions as the
    // floating dots. Capture each ID now, since tasks can finish mid-menu.
    func buildActivityMenu() -> NSMenu? {
        let zh = state.isChinese
        let tw = state.isTraditionalChinese
        var rows = state.satellites
        if let id = state.conversationId, !id.isEmpty,
           !["idle", "sleep"].contains(state.mood),
           !rows.contains(where: { $0.conversationId == id }) {
            let status = ["waiting", "error", "happy"].contains(state.mood) ? state.mood : "running"
            let rawTool = (state.toolName ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let label = rawTool.isEmpty ? (tw ? "目前工作階段" : zh ? "当前会话" : "Current session") : rawTool
            rows.insert(.init(id: "main", label: label, status: status, kind: "session", conversationId: id), at: 0)
        }
        guard !rows.isEmpty else { return nil }
        let menu = NSMenu(title: tw ? "目前活動 (\(rows.count))" : zh ? "当前活动 (\(rows.count))" : "Activity (\(rows.count))")
        menu.delegate = self
        let groups = [
            ("waiting", tw ? "等待確認" : zh ? "等你确认" : "Needs input", "questionmark.circle"),
            ("error", tw ? "發生錯誤" : zh ? "出错" : "Error", "exclamationmark.triangle"),
            ("happy", tw ? "已完成" : zh ? "已完成" : "Ready", "checkmark.circle"),
            ("running", tw ? "執行中" : zh ? "进行中" : "Running", "play.circle")
        ]
        var addedIds = Set<String>()
        for (status, label, symbol) in groups {
            for row in rows where row.status == status {
                addedIds.insert(row.id)
                let title = "\(label) · \(row.label)"
                let item = menu.addItem(withTitle: title, action: #selector(menuFocusHost(_:)), keyEquivalent: "")
                item.target = self
                item.representedObject = row.conversationId
                item.image = NSImage(systemSymbolName: symbol, accessibilityDescription: label)
            }
        }
        // Fallback so non-canonical statuses never produce a silent empty submenu
        for row in rows where !addedIds.contains(row.id) {
            let label = tw ? "執行中" : zh ? "进行中" : "Running"
            let item = menu.addItem(withTitle: "\(label) · \(row.label)", action: #selector(menuFocusHost(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = row.conversationId
            item.image = NSImage(systemSymbolName: "play.circle", accessibilityDescription: label)
        }
        return menu
    }
}

final class PetSatelliteLayer: CALayer {
    private struct DotNode {
        let satellite: DesktopPetSatellite
        let center: CGPoint
        let dot: CAShapeLayer
        let halo: CAShapeLayer
    }

    private var nodes: [DotNode] = []
    private var lastSignature = ""

    override init() {
        super.init()
        backgroundColor = CGColor.clear
        isOpaque = false
    }

    override init(layer: Any) {
        super.init(layer: layer)
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
    }

    func resetImmediately() {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for n in nodes {
            n.halo.removeAllAnimations()
            n.dot.removeAllAnimations()
            n.halo.removeFromSuperlayer()
            n.dot.removeFromSuperlayer()
        }
        nodes.removeAll()
        lastSignature = ""
        CATransaction.commit()
    }

    func hitTestSatellite(at localPoint: CGPoint) -> DesktopPetSatellite? {
        var best: (sat: DesktopPetSatellite, d2: CGFloat)? = nil
        let hitRadius: CGFloat = 8.5
        let maxD2 = hitRadius * hitRadius
        for n in nodes {
            let dx = localPoint.x - n.center.x
            let dy = localPoint.y - n.center.y
            let d2 = dx * dx + dy * dy
            if d2 <= maxD2 && (best == nil || d2 < best!.d2) {
                best = (n.satellite, d2)
            }
        }
        return best?.sat
    }

    func sync(
        satellites: [DesktopPetSatellite],
        metrics: PetLayoutMetrics,
        viewBounds: CGRect,
        isDark: Bool,
        hoveredId: String?,
        allowPulse: Bool = true
    ) {
        let clamped = Array(satellites.prefix(4))
        if clamped.isEmpty {
            if !nodes.isEmpty { resetImmediately() }
            return
        }
        let sig = clamped.map { "\($0.id)|\($0.status)|\($0.label)" }.joined(separator: ";")
            + "#\(Int(viewBounds.width))x\(Int(viewBounds.height))|\(isDark ? 1 : 0)|\(allowPulse ? 1 : 0)|\(hoveredId ?? "")"
        if sig == lastSignature && frame == viewBounds { return }
        lastSignature = sig

        let reduceMotion = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        let r = metrics.characterRect
        let orbitR = min(r.width * 0.56 + 6.0, (viewBounds.width * 0.5) - 12.0)
        let centerX = r.midX
        let centerY = r.midY + r.height * 0.14
        let dotR: CGFloat = 4.6

        // Upper-right orbital arc from 42° down to -18°
        let anglesDeg: [CGFloat] = clamped.count == 1 ? [32]
            : clamped.count == 2 ? [40, 14]
            : clamped.count == 3 ? [44, 20, -4]
            : [48, 26, 4, -18]

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        frame = viewBounds
        for n in nodes {
            n.halo.removeAllAnimations()
            n.dot.removeAllAnimations()
            n.halo.removeFromSuperlayer()
            n.dot.removeFromSuperlayer()
        }
        nodes.removeAll()

        for (idx, sat) in clamped.enumerated() {
            let rad = anglesDeg[idx] * .pi / 180.0
            let cx = max(10, min(viewBounds.width - 10, centerX + cos(rad) * orbitR))
            let cy = max(12, min(viewBounds.height - 16, centerY + sin(rad) * orbitR))
            let pt = CGPoint(x: round(cx * 2.0) * 0.5, y: round(cy * 2.0) * 0.5)
            let isHov = hoveredId == sat.id
            let radius = isHov ? (dotR + 1.1) : dotR

            let fillCol: CGColor
            switch sat.status {
            case "error":   fillCol = CGColor(srgbRed: 0.94, green: 0.27, blue: 0.27, alpha: 1.0)
            case "waiting": fillCol = CGColor(srgbRed: 0.96, green: 0.62, blue: 0.04, alpha: 1.0)
            default:        fillCol = CGColor(srgbRed: 0.22, green: 0.74, blue: 0.97, alpha: 1.0)
            }

            let halo = CAShapeLayer()
            let haloR = radius + 3.2
            halo.bounds = CGRect(x: -haloR, y: -haloR, width: haloR * 2, height: haloR * 2)
            halo.position = pt
            halo.path = CGPath(ellipseIn: halo.bounds, transform: nil)
            halo.fillColor = fillCol.copy(alpha: sat.status == "running" ? 0.22 : 0.34)
            halo.opacity = isHov ? 1.0 : 0.78

            let dot = CAShapeLayer()
            dot.bounds = CGRect(x: -radius, y: -radius, width: radius * 2, height: radius * 2)
            dot.position = pt
            dot.path = CGPath(ellipseIn: dot.bounds, transform: nil)
            dot.fillColor = fillCol
            dot.strokeColor = isDark
                ? CGColor(srgbRed: 0.07, green: 0.09, blue: 0.13, alpha: 0.92)
                : CGColor(srgbRed: 1.0, green: 1.0, blue: 1.0, alpha: 0.94)
            dot.lineWidth = 1.4
            dot.shadowColor = CGColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.45)
            dot.shadowOpacity = 1.0
            dot.shadowRadius = 2.5
            dot.shadowOffset = CGSize(width: 0, height: -1)

            addSublayer(halo)
            addSublayer(dot)

            // GPU-driven CoreAnimation pulse for waiting/error satellites (paused during sleep/occlusion/low-power!)
            if allowPulse && !reduceMotion && (sat.status == "waiting" || sat.status == "error") {
                let scaleAnim = CABasicAnimation(keyPath: "transform.scale")
                scaleAnim.fromValue = 0.85
                scaleAnim.toValue = 1.42
                let alphaAnim = CABasicAnimation(keyPath: "opacity")
                alphaAnim.fromValue = 0.82
                alphaAnim.toValue = 0.12
                let group = CAAnimationGroup()
                group.animations = [scaleAnim, alphaAnim]
                group.duration = sat.status == "error" ? 0.95 : 1.35
                group.autoreverses = true
                group.repeatCount = .infinity
                group.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
                halo.add(group, forKey: "satPulse")
            }

            nodes.append(DotNode(satellite: sat, center: pt, dot: dot, halo: halo))
        }
        CATransaction.commit()
    }

    static func summaryText(hovered: DesktopPetSatellite, all: [DesktopPetSatellite], isChinese: Bool) -> String {
        let icon: String
        let statusText: String
        switch hovered.status {
        case "error":
            icon = "⚠"
            statusText = isChinese ? "报错" : "Error"
        case "waiting":
            icon = "⏳"
            statusText = isChinese ? "待确认" : "Waiting"
        default:
            icon = "●"
            statusText = isChinese ? "运行中" : "Running"
        }
        let extra = all.count > 1 ? " · +\(all.count - 1)" : ""
        return "\(icon) \(statusText) · \(hovered.label)\(extra)"
    }
}
