import AppKit
import CoreGraphics
import Foundation
import simd

// OasisDesktopPetRigChoreography.swift
// Calm, Graceful, Low-Amplitude 120fps Articulated Body-Language Choreographer for agy-oasis v2.5.0.
// - Smooth, slow, physically eased limb & head choreography across all 12 states & all 6 companions.
// - Distinct zone-specific interactive body language (headPat dip + ear fold + warm smile squint,
//   bellyTickle torso curl + kicking feet, poke friendly perk + nod, scruff-pivot drag dangle,
//   expressive talk head-nod & gesture accent).
// - Strictly respects temperament (`quiet` 0.45x / `calm` 1.0x / `playful` 1.26x) and Reduce Motion.

enum PetBodyReactionKind: Equatable {
    case none
    case headPat
    case bellyTickle
    case poke
    case noseBoop
    case earFlickL
    case earFlickR
    case tailTug
    case plushSqueeze
    case carapaceChime
    case clawTap
    case hemSwish
    case longSqueeze
    case dizzyRecover
    case hoverGreet
    case scrollUp
    case scrollDown
    case startle
    case celebrate
    case landSettle
    case focusLeanIn
    case expectantPerk
    case triumphRebound
    case concernRecoil
    case idleLook
    case idleStretch
    case idleWave
}

struct PetChoreographyInput {
    let now: CFAbsoluteTime
    let phase: Double
    let character: String
    let poseKey: String
    let mood: String
    let temperament: String
    let isHovered: Bool
    let isProximityTracked: Bool
    let isDragging: Bool
    let isWalking: Bool
    let isDancing: Bool
    let danceProgress: Float
    let isAtlas: Bool
    let reduceMotion: Bool
    let gazeX: Float
    let gazeY: Float
    let torsoGazeX: Float
    let dragAngle: Float
    let warmth: Float
    let squeezeHold: Float
    let dizzyIntensity: Float
    let breathEnv: Float
    let speechActive: Bool
    let speechAmp: Float
    let speechPhase: Float
    let pokeProgress: Float
    let flowEnergy: Float
    let flowBeatSign: Float
    let whaleTailBoost: Float
    let hasTalkSprite: Bool
    let hasBlinkSprite: Bool
    let edgeShyDir: Float
    var walkPhase: Float = 0
    var walkAmount: Float = 0
}

final class PetRigChoreographer {
    private var reaction: PetBodyReactionKind = .none
    private var reactionStart: CFAbsoluteTime = 0
    private var reactionDuration: Double = 0
    private var reactionSign: Float = 1.0
    private var reactionEnergy: Float = 1.0
    private var lastIdlePhrase: PetBodyReactionKind = .none
    private var lastPhase: Double?
    private var purrPhase: Float = 0
    private var wagPhase: Float = 0
    private var flowPhase: Float = 0
    private var dragTrail: Float = 0

    func reset() {
        lastPhase = nil
        purrPhase = 0
        wagPhase = 0
        flowPhase = 0
        dragTrail = 0
        reaction = .none
        reactionStart = 0
        reactionDuration = 0
        reactionEnergy = 1.0
    }

    func isReactionActive(now: CFAbsoluteTime) -> Bool {
        reaction != .none && now < reactionStart + reactionDuration
    }

    func activeReactionKind(now: CFAbsoluteTime) -> PetBodyReactionKind {
        isReactionActive(now: now) ? reaction : .none
    }

    func activeReactionProgress(now: CFAbsoluteTime) -> Float {
        guard isReactionActive(now: now), reactionDuration > 0 else { return 0 }
        return Float(max(0.0, min(1.0, (now - reactionStart) / reactionDuration)))
    }

    func triggerReaction(_ kind: PetBodyReactionKind, now: CFAbsoluteTime, duration: Double? = nil, energy: Float = 1.0, sign: Float? = nil) {
        reaction = kind
        reactionStart = now
        reactionSign = sign ?? (Bool.random() ? 1.0 : -1.0)
        reactionEnergy = max(0.55, min(1.45, energy.isFinite ? energy : 1.0))
        switch kind {
        case .headPat:       reactionDuration = duration ?? 2.35
        case .bellyTickle:   reactionDuration = duration ?? 1.85
        case .poke:          reactionDuration = duration ?? 1.25
        case .noseBoop:      reactionDuration = duration ?? 1.05
        case .earFlickL, .earFlickR: reactionDuration = duration ?? 1.10
        case .tailTug:       reactionDuration = duration ?? 1.45
        case .plushSqueeze:  reactionDuration = duration ?? 1.25
        case .carapaceChime: reactionDuration = duration ?? 1.55
        case .clawTap:       reactionDuration = duration ?? 1.25
        case .hemSwish:      reactionDuration = duration ?? 1.65
        case .longSqueeze:   reactionDuration = duration ?? 1.40
        case .dizzyRecover:  reactionDuration = duration ?? 0.95
        case .hoverGreet:    reactionDuration = duration ?? 0.90
        case .scrollUp, .scrollDown: reactionDuration = duration ?? 1.05
        case .startle:       reactionDuration = duration ?? 1.55
        case .celebrate:     reactionDuration = duration ?? 2.40
        case .landSettle:    reactionDuration = duration ?? 0.58
        case .focusLeanIn:   reactionDuration = duration ?? 0.62
        case .expectantPerk: reactionDuration = duration ?? 0.72
        case .triumphRebound: reactionDuration = duration ?? 0.85
        case .concernRecoil: reactionDuration = duration ?? 0.76
        case .idleLook:      reactionDuration = duration ?? 3.40
        case .idleStretch:   reactionDuration = duration ?? 3.60
        case .idleWave:      reactionDuration = duration ?? 3.10
        case .none:          reactionDuration = 0
        }
    }

    func triggerLanding(intensity: Float, dirX: Float, now: CFAbsoluteTime) {
        let s: Float = abs(dirX) > 0.05 ? (dirX > 0 ? 1.0 : -1.0) : (Bool.random() ? 1.0 : -1.0)
        triggerReaction(.landSettle, now: now, duration: 0.58, energy: max(0.65, min(1.35, 0.70 + intensity * 0.65)), sign: s)
    }

    func triggerMoodTransition(from prevMood: String, to nextMood: String, temperament: String, now: CFAbsoluteTime) {
        guard prevMood != nextMood, temperament != "quiet",
              !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        if nextMood == "error" {
            triggerReaction(.concernRecoil, now: now)
        } else if nextMood == "waiting" {
            triggerReaction(.expectantPerk, now: now)
        } else if nextMood == "happy" && (prevMood == "working" || prevMood == "reading") {
            triggerReaction(.triumphRebound, now: now)
        } else if (nextMood == "working" || nextMood == "reading") && (prevMood == "idle" || prevMood == "sleep") {
            triggerReaction(.focusLeanIn, now: now)
        }
    }

    /// Match position and velocity at wind-up, peak, overshoot and rest.
    private static func anticipationPeakSettle(_ p: Float, antEnd: Float = 0.14, peakAt: Float = 0.34) -> Float {
        if p <= 0 || p >= 1 { return 0 }
        func ease(_ u: Float) -> Float { u * u * (3 - 2 * u) }
        if p < antEnd { return -0.28 * ease(p / antEnd) }
        if p < peakAt { return -0.28 + 1.28 * ease((p - antEnd) / (peakAt - antEnd)) }
        let u = (p - peakAt) / (1 - peakAt)
        if u < 0.60 { return 1 - 1.09 * ease(u / 0.60) }
        return -0.09 * (1 - ease((u - 0.60) / 0.40))
    }

    /// Crisp fast attack (0.18) + graceful eased follow-through (0.82), exact 0 at endpoints.
    private static func crispAttackSettle(_ p: Float, attack: Float = 0.18) -> Float {
        if p <= 0 || p >= 1 { return 0 }
        if p < attack {
            return sin((p / attack) * .pi * 0.5)
        }
        let u = (p - attack) / max(0.01, 1.0 - attack)
        return pow(max(0, cos(u * .pi * 0.5)), 1.45)
    }

    /// Triggers a calm, dignified, slow articulated idle phrase (head look, soft stretch, or subtle wave/ear perk).
    func triggerCalmIdlePhrase(character: String, now: CFAbsoluteTime) {
        let pool: [PetBodyReactionKind] = (character == "joi")
            ? [.idleLook, .idleLook, .idleStretch]
            : [.idleLook, .idleStretch, .idleWave]
        let filtered = pool.filter { $0 != lastIdlePhrase }
        let pick = filtered.randomElement() ?? pool[0]
        lastIdlePhrase = pick
        triggerReaction(pick, now: now)
    }

    // Only dance uses spring-driven foot accents. Walking uses PetWalkPose
    // directly so an ankle spring cannot lag behind a grounded contact.
    private static func applyDance(_ input: PetChoreographyInput, amplitude: Float, to out: inout PetSkeletonTargets) {
        guard !input.isDragging, !input.isWalking, input.isDancing else { return }
        let p = min(1, max(0, input.danceProgress))
        let phase = p * 4 * .pi
        let env = amplitude * max(0, sin(p * .pi))
        let cycle = sin(phase)
        let side = cycle * env
        let trail = sin(phase - 0.66) * env
        let lift: Float
        let reach: Float
        switch input.character {
        case "pup", "golden":
            out.bones[1].angle -= 0.040 * side
            out.bones[2].angle += 0.065 * trail
            out.bones[3].angle += 0.095 * trail
            out.bones[4].angle -= 0.095 * trail
            guard input.poseKey == "idle" || input.poseKey == "blink" || input.poseKey == "talk" else { return }
            if input.character == "golden" {
                // The seated drawing already has its left paw raised.
                out.bones[5].angle += 0.158 * side
                out.bones[5].dy -= 0.012 * max(0, side)
                out.bones[6].dy -= 0.018 * max(0, -side)
                out.bones[7].angle -= 0.202 * trail
                return
            }
            lift = 0.030
            reach = 0.016
            let left = max(0, -side)
            let right = max(0, side)
            let swing: Float = 0.13
            let raise: Float = 0.029
            out.bones[5].angle += swing * left
            out.bones[6].angle -= swing * right
            out.bones[5].dy -= raise * left
            out.bones[6].dy -= raise * right
        case "whale":
            let small = input.poseKey == "chibi"
            lift = small ? 0.026 : 0.044
            reach = small ? 0.012 : 0.020
            out.bones[1].angle -= 0.037 * side
            out.bones[2].angle += 0.063 * trail
            out.bones[3].angle += 0.18 * trail
            out.bones[4].angle -= 0.076 * trail
            out.bones[5].angle += (small ? 0.15 : 0.236) * side
            out.bones[5].dy -= (small ? 0.013 : 0.022) * abs(side)
            out.bones[6].dy -= 0.011 * max(0, -side)
        case "rocky":
            lift = 0.052
            reach = 0.028
            out.bones[1].angle -= 0.035 * side
            out.bones[3].angle += 0.068 * trail
            out.bones[6].angle -= 0.194 * side
            out.bones[6].dy -= 0.039 * max(0, side)
        case "joi":
            // Expressive runway cadence across all Joi outfits
            let close = input.poseKey != "coat" && input.poseKey != "cyber" && input.poseKey != "rain"
            lift = close ? 0.032 : 0.044
            reach = close ? 0.012 : 0.024
            out.bones[0].dx += 0.014 * side
            out.bones[1].angle -= 0.052 * side
            out.bones[2].angle += 0.058 * trail
            out.bones[5].dy -= 0.018 * max(0, side)
            out.bones[7].dx -= 0.034 * trail
        case "claude", "gemini", "chatgpt", "grok":
            lift = 0.036
            reach = 0.018
            out.bones[1].angle -= 0.034 * side
            out.bones[2].angle += 0.054 * trail
            out.bones[3].angle += 0.070 * trail
            out.bones[4].angle -= 0.070 * trail
            out.bones[5].angle += 0.140 * side
            out.bones[6].angle -= 0.140 * side
        default:
            return
        }
        let swing = -cos(phase) * reach * env * 0.65
        // The squared positive half-cycle has zero velocity at heel strike.
        let rise = lift * cycle * cycle * env
        out.step = (.init(swing, cycle > 0 ? -rise : 0), .init(-swing, cycle < 0 ? -rise : 0))
    }

    private static func greet(_ input: PetChoreographyInput, progress: Float, beats: Float, envelope: Float, to out: inout PetSkeletonTargets) {
        let sweep = sin(progress * .pi * beats) * envelope
        switch input.character {
        case "pup", "golden":
            guard input.poseKey == "idle" || input.poseKey == "blink" || input.poseKey == "talk" else { return }
            if input.character == "golden" {
                out.bones[5].angle += 0.135 * sweep
                out.bones[5].dx += 0.011 * sweep
                out.bones[5].dy -= 0.012 * envelope
                out.bones[7].angle += 0.180 * sweep
            } else {
                out.bones[6].angle -= 0.084 * envelope + 0.072 * sweep
                out.bones[6].dx += 0.011 * envelope
                out.bones[6].dy -= 0.026 * envelope + 0.009 * sweep
            }
        case "whale" where input.poseKey != "working":
            // Turn about the cuff while the other hand gathers the plush toy.
            out.bones[5].angle += 0.255 * sweep - 0.040 * envelope
            out.bones[5].dx += 0.018 * sweep
            out.bones[5].dy -= 0.018 * envelope
            out.bones[6].dy -= 0.012 * envelope
            out.bones[3].angle += 0.12 * envelope
        case "rocky":
            // Negative rotation raises the right claw in top-left artwork space.
            out.bones[6].angle += 0.138 * sweep - 0.096 * envelope
            out.bones[6].dy -= 0.024 * envelope
            out.bones[6].dx += 0.010 * sweep
        case "joi":
            out.bones[5].angle += (input.poseKey == "rain" ? 0.116 : 0.046) * envelope
            out.bones[5].dy -= 0.014 * envelope
            out.bones[6].angle -= 0.059 * envelope + 0.024 * sweep
            out.bones[6].dy -= 0.012 * envelope
            out.bones[2].dy += 0.006 * envelope
            out.bones[7].dx += 0.012 * sweep
            // Articulated sleeve kinematics across all Joi outfits (zero Gaussian torso distortion!)
            let waveGuide = 0.34 * sweep
            switch input.poseKey {
            case "noir":
                // Clasped hands move gently together in a poised greeting bow
                out.bones[6] = out.bones[5]
            case "rain":
                out.reachL += SIMD2(0.42 * envelope, waveGuide * 0.85)
                out.reachR += SIMD2(0.36 * envelope, -waveGuide * 0.65)
            case "billboard":
                out.reachL += SIMD2(0.32 * envelope, waveGuide * 0.65)
                out.reachR += SIMD2(0.46 * envelope, -waveGuide * 0.70)
            case "sync", "cyber":
                out.reachL += SIMD2(0.34 * envelope, waveGuide * 0.72)
                out.reachR += SIMD2(0.52 * envelope, -waveGuide * 0.80)
            default:
                out.reachR += SIMD2(0.50 * envelope, -waveGuide * 0.75)
            }
        case "claude", "gemini", "chatgpt", "grok":
            out.bones[2].angle += 0.042 * sweep
            out.bones[5].angle += 0.165 * sweep - 0.028 * envelope
            out.bones[5].dy -= 0.014 * envelope
            out.bones[6].angle -= 0.045 * envelope
        default:
            break
        }
    }

    func computeTargets(input: PetChoreographyInput) -> PetSkeletonTargets {
        var out = PetSkeletonTargets()
        let dt = Float(max(0, min(0.05, input.phase - (lastPhase ?? input.phase))))
        lastPhase = input.phase
        if !input.isDragging || input.reduceMotion || input.mood == "sleep" || input.isAtlas { dragTrail = 0 }
        if input.isAtlas || input.reduceMotion || input.mood == "sleep" {
            out.rigStrength = 0.0
            out.dragFactor = 0.0
            out.pivotV = 0.95
            return out
        }

        let t = Float(input.phase)
        let ch = input.character
        let isJoi = (ch == "joi")
        let isRocky = (ch == "rocky")
        let isDog = (ch == "pup" || ch == "golden")
        let isWhale = (ch == "whale")
        let isAi = DesktopPetState.isAiPersona(ch)

        let tempMul: Float = input.temperament == "quiet" ? 0.48 : (input.temperament == "playful" ? 1.24 : 1.0)
        // Joi & Rocky stay dignified & photorealistic/rigid; Dogs & Whale are warmly expressive yet calm
        let charMul: Float = isJoi ? 0.72 : (isRocky ? 0.76 : (isAi ? 0.88 : 1.0))
        let amp = tempMul * charMul
        let env = max(0.0, min(1.0, input.breathEnv))

        out.rigStrength = 1.0
        out.dragFactor = input.isDragging ? 1.0 : 0.0
        out.pivotV = input.isDragging ? 0.26 : 0.95
        Self.applyDance(input, amplitude: tempMul, to: &out)

        // 1. Slow Continuous Living Baseline (3.8–5.2s calm breathing & weight shift — zero jitter!)
        let slowFreq: Float = isJoi ? 1.18 : ((isWhale || isAi) ? 1.32 : (isRocky ? 1.25 : 1.48))
        let weightShift = sin(t * slowFreq * 0.52) * env
        let breathWave = sin(t * slowFreq) * env
        let lagWave = sin(t * slowFreq - 0.85) * env

        // Pelvis subtle grounded weight shift + delayed torso gaze follow (head leads, shoulders follow!)
        let torsoLag = input.torsoGazeX * (isJoi ? 0.022 : 0.032) * tempMul
        out.bones[0].dx += weightShift * (isJoi ? 0.0042 : 0.0068) * amp
        out.bones[0].angle += weightShift * (isJoi ? 0.012 : 0.020) * amp
        out.bones[1].angle += (-weightShift * 0.012 + breathWave * 0.008) * amp + torsoLag
        out.bones[1].dy -= breathWave * (isJoi ? 0.0030 : 0.0052) * amp

        // Head attentive gaze tracking + shy edge-peek inward curiosity tilt
        let gazeHeadAng = input.gazeX * (isJoi ? 0.068 : 0.095) * tempMul
        let gazeHeadDy = input.gazeY * (isJoi ? 0.0045 : 0.0075) * tempMul
        out.bones[2].angle += gazeHeadAng + input.edgeShyDir * (isJoi ? 0.048 : 0.088) * amp + sin(t * slowFreq * 0.41 + 0.7) * (isJoi ? 0.024 : 0.036) * env * amp
        out.bones[2].dy += gazeHeadDy
        if abs(input.edgeShyDir) > 0.05 && isDog {
            out.bones[input.edgeShyDir > 0 ? 3 : 4].angle += 0.11 * abs(input.edgeShyDir) * tempMul
        }

        // Secondary organic follow-through on ears / ahoge / hair / tail / claw
        if isDog {
            let earLWave = sin(t * slowFreq * 0.95 + 0.3) * 0.055 * env * amp
            let earRWave = sin(t * slowFreq * 0.82 - 0.6) * 0.058 * env * amp
            out.bones[3].angle += earLWave - gazeHeadAng * 0.35
            out.bones[4].angle += earRWave - gazeHeadAng * 0.35
            if ch == "golden" {
                out.bones[7].angle += sin(t * 2.15) * 0.105 * env * tempMul
            }
        } else if isWhale {
            out.bones[3].angle += sin(t * 1.95 - 0.4) * 0.095 * env * tempMul // Springy ahoge
            out.bones[4].angle += lagWave * 0.045 * tempMul                   // Silky hair curtain
            out.bones[6].dy -= breathWave * 0.0055 * tempMul                  // Cuddly plushie bob
            // Route interactive whaleTailBoost into bones[7] so working/outfits/hoodie/r1 keep lively tail kicks!
            out.bones[7].angle += (sin(t * 1.45) * 0.088 * env + input.whaleTailBoost * 0.16) * tempMul
        } else if isJoi {
            out.bones[3].angle += lagWave * 0.036 * tempMul                   // Feather-light L bob tip
            out.bones[4].angle += sin(t * slowFreq - 1.1) * 0.036 * env * tempMul
            out.bones[7].dx += sin(t * 0.95) * 0.0052 * env * tempMul         // Cinema coat-hem breeze
            out.bones[7].angle += sin(t * 0.95 - 0.5) * 0.024 * env * tempMul
            // Synchronized articulated opposing arm swing for procedural Joi walks (sync & rain)
            if input.walkAmount > 0.01 && !input.isDragging {
                let wAmt = min(1.0, input.walkAmount) * tempMul
                let sw = cos(input.walkPhase - 0.25) * wAmt
                if input.poseKey == "sync" {
                    out.reachL += SIMD2(0.42 * wAmt + 0.48 * sw, 0.44 * sw)
                    out.reachR += SIMD2(0.42 * wAmt - 0.48 * sw, -0.44 * sw)
                } else if input.poseKey == "rain" {
                    out.reachL += SIMD2(0.32 * wAmt + 0.36 * sw, 0.34 * sw)
                    out.reachR += SIMD2(0.44 * wAmt - 0.52 * sw, -0.46 * sw)
                }
            }
        } else if isRocky {
            // Rigid carapace micro-poise + gentle inquiring outer claw + grounded left counter-poise
            out.bones[1].angle += sin(t * 1.05) * 0.022 * env * tempMul + input.gazeX * 0.032 * tempMul
            out.bones[4].angle -= sin(t * 1.55 + 0.8) * 0.038 * env * tempMul
            out.bones[6].angle += sin(t * 1.55) * 0.068 * env * tempMul
        } else if isAi {
            out.bones[3].angle += lagWave * 0.044 * tempMul
            out.bones[4].angle += sin(t * slowFreq - 1.0) * 0.044 * env * tempMul
            out.bones[5].dy -= breathWave * 0.004 * tempMul
            out.bones[6].dy -= breathWave * 0.004 * tempMul
        }

        // 1B. Character-Differentiated Typing-Flow Resonance (zero rubber squash on Joi/Rocky/TARS!)
        if input.flowEnergy > 0.02 && !input.isDragging {
            let fe = min(1.0, input.flowEnergy)
            let bs = input.flowBeatSign
            // Integrate changes in angular speed. Multiplying uptime by a changing
            // rate jumps between unrelated poses after a long session.
            let rate: Float = isWhale ? 2.2 + 1.5 * fe : 2.6 + 2.0 * fe
            flowPhase = (flowPhase + dt * rate).truncatingRemainder(dividingBy: 2 * .pi)
            if isDog {
                out.bones[2].dy += fe * 0.0045 * tempMul
                out.bones[2].angle += bs * fe * 0.042 * tempMul
                out.bones[3].angle += bs * fe * 0.095 * tempMul
                out.bones[4].angle -= bs * fe * 0.095 * tempMul
                if ch == "golden" { out.bones[7].angle += sin(flowPhase) * 0.19 * fe * tempMul }
            } else if isWhale {
                out.bones[3].angle += bs * fe * 0.135 * tempMul
                out.bones[7].angle += sin(flowPhase) * 0.12 * fe * tempMul
            } else if isRocky {
                out.bones[6].angle += bs * fe * 0.11 * tempMul
                out.bones[4].angle -= bs * fe * 0.06 * tempMul
            } else if isJoi {
                // Serene micro-nod & whisper-soft coat hem shimmer (zero cartoonish bounce!)
                out.bones[2].angle += bs * fe * 0.018 * tempMul
                out.bones[7].dx += bs * fe * 0.006 * tempMul
            } else if isAi {
                out.bones[2].angle += bs * fe * 0.026 * tempMul
                out.bones[3].angle += bs * fe * 0.055 * tempMul
                out.bones[4].angle -= bs * fe * 0.055 * tempMul
            }
        }

        // 2. Mood-Specific Calm Continuous Choreography (Zero Frozen Working/Reading/Waiting/Happy/Error!)
        switch input.mood {
        case "working":
            // Calm focused cadence (0.55–0.75 Hz, small & smooth so peripheral vision stays serene)
            let workBeat = sin(t * 3.4) * env
            let slowFocus = sin(t * 1.35) * env
            out.bones[1].angle += slowFocus * (isJoi ? 0.016 : 0.026) * amp
            out.bones[2].angle += slowFocus * (isJoi ? 0.038 : 0.052) * amp
            out.bones[2].dy += abs(workBeat) * (isJoi ? 0.0025 : 0.0055) * amp
            if isDog {
                out.bones[3].angle += workBeat * 0.055 * tempMul
                out.bones[4].angle -= workBeat * 0.055 * tempMul
                if ch == "golden" { out.bones[7].angle += sin(t * 3.0) * 0.11 * tempMul }
            } else if isWhale {
                out.bones[3].angle += sin(t * 3.1) * 0.11 * env * tempMul
                out.bones[7].angle += sin(t * 2.1) * 0.115 * env * tempMul
                if input.poseKey == "working" {
                    let tap = sin(t * 8.2) * env * tempMul
                    out.bones[5].dy -= 0.017 * max(0, tap)
                    out.bones[6].dy -= 0.017 * max(0, -tap)
                }
            } else if isJoi && input.poseKey == "rain" {
                out.bones[5].angle += slowFocus * 0.094 * tempMul
                out.bones[5].dy -= workBeat * 0.008 * tempMul
            } else if isRocky {
                // Rhythmic basalt engineering drum on outer front-right claw
                out.bones[6].angle += sin(t * 3.2) * 0.095 * tempMul
                out.bones[6].dy -= abs(sin(t * 3.2)) * 0.006 * tempMul
            }

        case "reading":
            // Slow thoughtful side-to-side scan (like reading lines of code!)
            let scan = sin(t * 1.15) * env
            out.bones[2].angle += scan * (isJoi ? 0.052 : 0.068) * amp
            out.bones[2].dx += scan * (isJoi ? 0.004 : 0.007) * amp
            out.bones[1].angle += scan * 0.018 * amp
            if isDog {
                out.bones[3].angle += sin(t * 1.15 - 0.5) * 0.050 * tempMul
                out.bones[4].angle += sin(t * 1.15 - 0.7) * 0.050 * tempMul
            } else if isWhale {
                out.bones[3].angle += sin(t * 2.0) * 0.075 * tempMul
            }

        case "waiting":
            // Expectant, inquisitive head tilt + slow gentle beckoning pulse every ~3.2s
            let waitPulse = max(0.0, sin(t * 1.95))
            out.bones[2].angle += (0.068 + 0.028 * waitPulse) * amp
            out.bones[1].angle += 0.022 * amp
            if isDog {
                out.bones[3].angle += (0.085 + 0.055 * waitPulse) * tempMul // Perked attentive ear!
                out.bones[4].angle -= 0.045 * tempMul
                if ch == "pup" { out.bones[5].angle -= 0.042 * waitPulse * tempMul }
                if ch == "golden" { out.bones[7].angle += sin(t * 2.8) * 0.115 * tempMul }
            } else if isRocky {
                out.bones[6].angle += (0.075 + 0.085 * waitPulse) * tempMul // Beckoning claw!
            } else if isWhale {
                out.bones[3].angle += (0.065 + 0.080 * waitPulse) * tempMul
                out.bones[7].angle += sin(t * 2.2) * 0.11 * tempMul
            }

        case "happy":
            // Warm, buoyant double-nod & tail/ear joy (graceful 2.2Hz, never frantic)
            let joy = sin(t * 4.2) * env
            let joyUp = abs(sin(t * 2.1)) * env
            out.bones[1].dy -= joyUp * (isJoi ? 0.005 : 0.011) * amp
            out.bones[2].angle += joy * (isJoi ? 0.045 : 0.075) * amp
            if isDog {
                out.bones[3].angle += (0.085 + joy * 0.075) * tempMul
                out.bones[4].angle += (-0.085 + joy * 0.075) * tempMul
                if ch == "pup" {
                    out.bones[5].angle -= 0.052 * joyUp * tempMul
                    out.bones[6].angle += 0.052 * joyUp * tempMul
                }
                if ch == "golden" { out.bones[7].angle += sin(t * 5.2) * 0.175 * env * tempMul }
            } else if isWhale {
                out.bones[3].angle += (0.09 + joy * 0.09) * tempMul
                out.bones[6].dy -= joyUp * 0.010 * tempMul
                out.bones[7].angle += sin(t * 3.4) * 0.15 * env * tempMul
            } else if isRocky {
                out.bones[5].angle += (0.068 * env + joy * 0.11) * tempMul
                out.bones[6].angle -= (0.068 * env - joy * 0.11) * tempMul
                out.bones[5].dy -= 0.020 * max(0, joy) * tempMul
                out.bones[6].dy -= 0.020 * max(0, -joy) * tempMul
            }

        case "error":
            // Restrained worried head shake & drooped ears (zero violent 30Hz buzzing!)
            let worry = sin(t * 3.8) * env
            out.bones[2].angle += worry * (isJoi ? 0.050 : 0.072) * amp
            out.bones[1].dy += 0.006 * env * amp
            if isDog {
                out.bones[3].angle -= 0.115 * env * tempMul // Soft worried ear droop
                out.bones[4].angle += 0.115 * env * tempMul
            } else if isWhale {
                out.bones[3].angle -= 0.140 * env * tempMul // Drooped ahoge
            } else if isRocky {
                out.bones[1].angle += worry * 0.028 * tempMul
            }

        default:
            break
        }

        // 3. Progressive 3-Stage S-Curve Petting Purr-Melt (Notice -> Slowing Purr -> Bliss Peak)
        if input.warmth > 0.02 && !input.isDragging {
            let rw = min(1.0, input.warmth)
            let w = rw * rw * (3.0 - 2.0 * rw) // Smoothstep S-curve
            let petBoost: Float = input.hasBlinkSprite ? 1.0 : 1.15 // Procedural warmth compensation on outfits
            purrPhase = (purrPhase + dt * (3.8 - 1.4 * w)).truncatingRemainder(dividingBy: 2 * .pi)
            wagPhase = (wagPhase + dt * (4.2 + 2.4 * w)).truncatingRemainder(dividingBy: 2 * .pi)
            let purr = sin(purrPhase) * w
            let meltDy = (0.0045 * w + 0.0095 * w * w) * petBoost
            out.bones[2].dy += meltDy * amp
            out.bones[2].angle += (purr * (isJoi ? 0.042 : 0.068) + input.gazeX * 0.035 * w * (1.0 - w * 0.5)) * amp
            out.bones[1].dy += 0.0055 * w * w * amp * petBoost
            if isDog {
                out.bones[3].angle -= (0.08 * w + 0.10 * w * w) * tempMul * petBoost
                out.bones[4].angle += (0.08 * w + 0.10 * w * w) * tempMul * petBoost
                if ch == "golden" { out.bones[7].angle += sin(wagPhase) * (0.12 + 0.13 * w) * w * tempMul }
            } else if isWhale {
                out.bones[3].angle += purr * 0.09 * tempMul * (1.0 - 0.35 * w)
                out.bones[4].angle += purr * 0.05 * tempMul
                out.bones[7].angle += sin(t * 1.8) * 0.12 * w * tempMul
            } else if isRocky {
                out.bones[6].angle += (0.06 + purr * 0.075) * w * tempMul
            } else if isJoi {
                out.bones[3].angle += purr * 0.032 * tempMul
                out.bones[4].angle += purr * 0.032 * tempMul
            }
        }

        // 3B. Tactile Long-Press Cuddle / Squeeze Hold (cozy cushion + ear fold + gentle purr!)
        if input.squeezeHold > 0.02 && !input.isDragging {
            let sq = min(1.0, input.squeezeHold)
            let breathe = sin(t * 2.8) * sq
            out.bones[1].dy += (isJoi ? 0.005 : 0.011) * sq * amp
            out.bones[2].dy += (isJoi ? 0.006 : 0.012) * sq * amp
            out.bones[2].angle += breathe * (isJoi ? 0.036 : 0.055) * amp
            if isDog {
                out.bones[3].angle -= 0.18 * sq * tempMul
                out.bones[4].angle += 0.18 * sq * tempMul
                if ch == "golden" { out.bones[7].angle += sin(t * 6.2) * 0.19 * sq * tempMul }
            } else if isWhale {
                out.bones[3].angle -= 0.08 * sq * tempMul
                out.bones[6].dy -= 0.010 * sq * tempMul
            } else if isRocky {
                out.bones[6].angle += (0.08 + breathe * 0.05) * sq * tempMul
            }
        }

        // 3C. Articulated Drag-Shake Dizzy Counter-Lag (head/ears wobble out-of-phase!)
        if input.dizzyIntensity > 0.02 {
            let dz = min(1.0, input.dizzyIntensity)
            let sw = sin(t * 8.4) * dz
            let lag = sin(t * 8.4 - 1.1) * dz
            out.bones[2].angle += sw * (isJoi ? 0.065 : 0.115) * amp
            out.bones[1].angle -= sw * 0.035 * amp
            if isDog {
                out.bones[3].angle += lag * 0.16 * tempMul
                out.bones[4].angle += lag * 0.16 * tempMul
            } else if isWhale {
                out.bones[3].angle += lag * 0.19 * tempMul
                out.bones[4].angle += lag * 0.09 * tempMul
            } else if isRocky {
                out.bones[6].angle += lag * 0.13 * tempMul
            }
        }

        // 4. Expressive Conversational Talk Accent (boosted subtly on outfits without texTalk!)
        if input.speechActive && input.speechAmp > 0.02 {
            let talkComp: Float = input.hasTalkSprite ? 1.0 : (isJoi ? 1.10 : 1.20)
            let sa = min(1.0, input.speechAmp) * talkComp
            let cad = sin(input.speechPhase * 1.45)
            out.bones[2].dy += sa * (isJoi ? 0.0042 : 0.0072) * amp
            out.bones[2].angle += cad * sa * (isJoi ? 0.036 : 0.056) * amp
            if isDog {
                out.bones[3].angle += sa * 0.065 * tempMul
                out.bones[4].angle -= sa * 0.065 * tempMul
            } else if isWhale {
                out.bones[3].angle += sa * 0.085 * tempMul
            } else if isRocky {
                out.bones[6].angle += (0.06 + cad * 0.075) * sa * tempMul
            } else if isJoi && input.walkAmount < 0.02 && input.poseKey != "noir" {
                let gesture = 0.22 * sa * tempMul
                out.reachR += SIMD2(gesture, cad * 0.14 * sa * tempMul)
                if input.poseKey == "rain" || input.poseKey == "sync" || input.poseKey == "cyber" {
                    out.reachL += SIMD2(gesture * 0.72, -cad * 0.12 * sa * tempMul)
                }
            }
        }

        // 5. While suspended, the paws follow the change of direction first.
        // The feet and ears catch up, then settle when the pointer stops.
        let hero = input.poseKey == "idle" || input.poseKey == "talk" || input.poseKey == "blink"
        if input.isDragging && (hero && (isDog || isWhale || isRocky) || (isWhale && input.poseKey == "chibi")) {
            let swing = max(-0.32, min(0.32, input.dragAngle))
            dragTrail += (swing - dragTrail) * (1 - exp(-11 * dt))
            let lag = dragTrail
            let change = swing - lag
            if isRocky {
                // Keep the carapace rigid. The front leg hangs lower than
                // the far contact, with the free claw turned slightly inward.
                out.bones[4].angle -= 0.16 * lag
                out.bones[5].angle += 0.32 * lag
                out.bones[6].angle += 0.067 - 0.24 * change
                out.bones[6].dy += 0.009
            } else {
                out.bones[1].angle += 0.13 * swing
                out.bones[2].angle -= 0.22 * swing
                if isDog {
                    let raised = ch == "golden"
                    out.bones[3].angle += -0.076 + 0.34 * lag
                    out.bones[4].angle += 0.076 + 0.34 * lag
                    out.bones[5].angle += raised ? -0.034 - 0.24 * swing : 0.044 + 0.26 * swing
                    out.bones[6].angle += -0.044 + 0.24 * swing
                    out.bones[5].dy -= 0.023 * change
                    out.bones[6].dy += 0.023 * change
                    out.bones[7].angle += raised ? -0.49 * lag : 0.10 * lag
                } else {
                    out.bones[3].angle -= 0.45 * lag
                    out.bones[4].angle += 0.29 * lag
                    out.bones[5].angle -= 0.045 + 0.20 * swing
                    out.bones[6].dy -= 0.009 + 0.012 * abs(change)
                    out.bones[7].angle += (input.poseKey == "chibi" ? -0.39 : 0.16) * lag
                }
                if ch == "pup" || isWhale {
                    let dx = (isWhale ? -0.031 : -0.023) * lag
                    out.step = (.init(dx, 0.008 - 0.026 * change), .init(dx, 0.008 + 0.026 * change))
                }
            }
        } else if input.isDragging {
            let swing = max(-0.35, min(0.35, input.dragAngle))
            let dangleWave = sin(t * 4.8) * 0.055
            out.bones[1].angle += swing * 0.22
            out.bones[2].angle -= swing * 0.18 // Head naturally tries to stay upright!
            out.bones[3].angle += (-0.11 + swing * 0.35 + dangleWave) * charMul
            out.bones[4].angle += ( 0.11 + swing * 0.35 - dangleWave) * charMul
            out.bones[5].angle += ( 0.055 + swing * 0.25 + dangleWave * 0.8) * charMul
            out.bones[6].angle += (-0.055 + swing * 0.25 - dangleWave * 0.8) * charMul
            // Lower legs / tail swing gently beneath scruff pivot with soft paddling kick!
            out.bones[7].angle += (swing * 0.45 + sin(t * 5.8) * (isJoi ? 0.045 : 0.095))
            out.bones[7].dy += (isJoi ? 0.008 : 0.014)
        }

        // 6. Discrete Zone-Specific, Landing, Mood-Transition & Idle Phrases (Asymmetric Disney Envelopes!)
        if reaction != .none && reactionDuration > 0 && input.now < reactionStart + reactionDuration && !input.isDragging {
            let prog = Float(max(0.0, min(1.0, (input.now - reactionStart) / reactionDuration)))
            let bell = sin(prog * .pi)
            let smoothBell = bell * bell * (3.0 - 2.0 * bell)
            let antPeak = Self.anticipationPeakSettle(prog)
            let crisp = Self.crispAttackSettle(prog)
            let s = reactionSign
            let eAmp = amp * reactionEnergy
            let eTemp = tempMul * reactionEnergy

            switch reaction {
            case .headPat:
                let nod = sin(prog * .pi * 2.0) * smoothBell
                out.bones[2].dy += 0.012 * crisp * eAmp
                out.bones[2].angle += (0.055 * s * crisp + 0.032 * nod) * eAmp
                out.bones[1].dy += 0.005 * crisp * eAmp
                if isDog {
                    out.bones[3].angle -= 0.165 * crisp * eTemp
                    out.bones[4].angle += 0.165 * crisp * eTemp
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 5.0) * 0.21 * crisp * eTemp }
                } else if isWhale {
                    out.bones[3].angle += 0.11 * crisp * eTemp
                    out.bones[5].angle -= 0.114 * crisp * eTemp
                    out.bones[6].dy -= 0.009 * crisp * eTemp
                } else if isRocky {
                    out.bones[6].angle += 0.12 * crisp * eTemp
                } else if isJoi {
                    out.bones[5].dy -= 0.012 * crisp * eTemp
                    out.bones[7].dx -= 0.010 * s * nod * eTemp
                    if input.poseKey == "noir" {
                        out.bones[6].dy -= 0.012 * crisp * eTemp
                    } else {
                        out.reachR += SIMD2(0.26 * crisp * eTemp, 0.16 * s * nod * eTemp)
                        if input.poseKey == "rain" || input.poseKey == "sync" || input.poseKey == "cyber" {
                            out.reachL += SIMD2(0.22 * crisp * eTemp, -0.14 * s * nod * eTemp)
                        }
                    }
                }

            case .bellyTickle:
                let giggle = sin(prog * .pi * 4.0) * crisp
                out.bones[1].angle += giggle * (isJoi ? 0.042 : 0.088) * eAmp
                out.bones[1].dy += 0.009 * crisp * eAmp
                out.bones[2].angle -= giggle * (isJoi ? 0.045 : 0.082) * eAmp
                if isDog {
                    out.bones[3].angle += giggle * 0.135 * eTemp
                    out.bones[4].angle -= giggle * 0.135 * eTemp
                    out.bones[5].angle -= abs(giggle) * 0.065 * eTemp
                    out.bones[6].angle += abs(giggle) * 0.065 * eTemp
                    out.bones[7].angle += giggle * 0.19 * eTemp
                } else if isWhale {
                    out.bones[3].angle += giggle * 0.15 * eTemp
                    out.bones[6].dy -= abs(giggle) * 0.012 * eTemp
                } else if isRocky {
                    out.bones[6].angle += giggle * 0.15 * eTemp
                }

            case .poke:
                // Two-phase anticipation dip -> snappy friendly perk & damped rebound!
                out.bones[1].dy -= 0.009 * antPeak * eAmp
                out.bones[2].angle += 0.078 * s * antPeak * eAmp
                if isDog {
                    out.bones[3].angle += 0.140 * antPeak * eTemp
                    out.bones[4].angle -= 0.118 * antPeak * eTemp
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 4.0) * 0.18 * crisp * eTemp }
                } else if isWhale {
                    out.bones[3].angle += 0.165 * antPeak * eTemp
                } else if isRocky {
                    out.bones[6].angle += 0.165 * antPeak * eTemp
                } else if isJoi {
                    // Warm articulated greeting response on outfits without a recorded greet clip (rain/noir/sync)
                    Self.greet(input, progress: prog, beats: 2.2, envelope: crisp * eTemp * 0.92, to: &out)
                    out.bones[7].dx += 0.012 * s * crisp * eTemp
                }

            case .noseBoop:
                out.bones[2].dy -= 0.010 * antPeak * eAmp
                out.bones[2].angle += 0.068 * s * antPeak * eAmp
                if isDog {
                    out.bones[3].angle += 0.185 * antPeak * eTemp
                    out.bones[4].angle -= 0.185 * antPeak * eTemp
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 5.0) * 0.20 * crisp * eTemp }
                }

            case .earFlickL:
                let flick = sin(prog * .pi * 3.0) * crisp
                out.bones[2].angle += 0.068 * crisp * eAmp
                out.bones[3].angle += (0.21 * crisp + flick * 0.13) * eTemp
                out.bones[4].angle -= 0.045 * crisp * eTemp

            case .earFlickR:
                let flick = sin(prog * .pi * 3.0) * crisp
                out.bones[2].angle -= 0.068 * crisp * eAmp
                out.bones[4].angle -= (0.21 * crisp + flick * 0.13) * eTemp
                out.bones[3].angle += 0.045 * crisp * eTemp

            case .tailTug:
                let wag = sin(prog * .pi * 6.0) * crisp
                out.bones[1].dy -= 0.008 * crisp * eAmp
                out.bones[2].angle -= 0.075 * crisp * eAmp
                out.bones[7].angle += wag * 0.30 * eTemp
                if isDog {
                    out.bones[3].angle += 0.115 * crisp * eTemp
                    out.bones[4].angle -= 0.115 * crisp * eTemp
                }

            case .plushSqueeze:
                let sq = sin(prog * .pi * 2.0) * crisp
                out.bones[1].dy += 0.008 * crisp * eAmp
                out.bones[2].angle += 0.055 * s * crisp * eAmp
                out.bones[6].dy -= (0.015 * crisp + 0.008 * abs(sq)) * eTemp
                out.bones[3].angle += 0.175 * antPeak * eTemp

            case .carapaceChime:
                let hum = sin(prog * .pi * 4.0) * crisp
                out.bones[1].angle += hum * 0.032 * eTemp
                out.bones[4].angle -= hum * 0.055 * eTemp
                out.bones[6].angle += (0.10 * crisp + hum * 0.09) * eTemp

            case .clawTap:
                out.bones[1].angle -= 0.028 * antPeak * eTemp
                out.bones[4].angle -= 0.055 * crisp * eTemp
                out.bones[6].angle -= 0.162 * antPeak * eTemp
                out.bones[6].dy -= 0.028 * antPeak * eTemp
                out.bones[6].dx += 0.016 * antPeak * eTemp

            case .hemSwish:
                let breeze = sin(prog * .pi * 2.0) * crisp
                out.bones[7].dx += 0.017 * s * crisp * eTemp
                out.bones[7].angle -= (0.058 * s + 0.032 * breeze) * crisp * eTemp
                out.bones[3].angle += 0.058 * s * crisp * eTemp
                out.bones[4].angle += 0.058 * s * crisp * eTemp
                if isJoi && input.poseKey != "noir" {
                    out.reachR += SIMD2(0.28 * crisp * eTemp, 0.22 * s * breeze * eTemp)
                    if input.poseKey == "sync" || input.poseKey == "cyber" || input.poseKey == "rain" {
                        out.reachL += SIMD2(0.24 * crisp * eTemp, -0.20 * s * breeze * eTemp)
                    }
                }

            case .longSqueeze:
                out.bones[1].dy -= 0.010 * antPeak * eAmp
                out.bones[2].angle += 0.054 * s * crisp * eAmp
                if isDog {
                    out.bones[3].angle += 0.12 * antPeak * eTemp
                    out.bones[4].angle -= 0.12 * antPeak * eTemp
                }

            case .dizzyRecover:
                let shake = sin(prog * .pi * 6.0) * crisp
                if isJoi {
                    out.bones[2].angle += 0.042 * sin(prog * .pi * 2.0) * crisp
                    out.bones[3].angle += 0.05 * shake
                    out.bones[4].angle += 0.05 * shake
                } else {
                    out.bones[2].angle += shake * 0.13 * eAmp
                    out.bones[1].angle -= shake * 0.045 * eAmp
                    out.bones[3].angle += shake * 0.22 * eTemp
                    out.bones[4].angle += shake * 0.22 * eTemp
                    if ch == "golden" || isWhale { out.bones[7].angle += shake * 0.21 * eTemp }
                    if isRocky { out.bones[6].angle += (0.12 * crisp + shake * 0.12) * eTemp }
                }

            case .hoverGreet:
                out.bones[2].angle += 0.048 * s * crisp * eAmp
                Self.greet(input, progress: prog, beats: 2.6, envelope: crisp * eTemp, to: &out)
                if isDog {
                    out.bones[3].angle += 0.105 * crisp * eTemp
                    out.bones[4].angle -= 0.075 * crisp * eTemp
                }

            case .scrollUp:
                out.bones[1].dy -= 0.012 * antPeak * eAmp
                out.bones[2].dy -= 0.006 * antPeak * eAmp
                if isDog {
                    out.bones[3].angle += 0.155 * antPeak * eTemp
                    out.bones[4].angle -= 0.155 * antPeak * eTemp
                } else if isWhale {
                    out.bones[3].angle += 0.165 * antPeak * eTemp
                    out.bones[7].angle += 0.12 * crisp * eTemp
                } else if isJoi {
                    out.bones[3].angle += 0.06 * crisp * eTemp
                    out.bones[4].angle -= 0.06 * crisp * eTemp
                    out.bones[7].dx += 0.011 * crisp * eTemp
                } else if isRocky {
                    out.bones[6].angle += 0.15 * antPeak * eTemp
                }

            case .scrollDown:
                out.bones[1].dy += 0.010 * crisp * eAmp
                out.bones[2].angle += 0.055 * s * crisp * eAmp
                if isDog {
                    out.bones[3].angle -= 0.115 * crisp * eTemp
                    out.bones[4].angle += 0.115 * crisp * eTemp
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 4.0) * 0.18 * crisp * eTemp }
                } else if isWhale {
                    out.bones[7].angle -= 0.19 * crisp * eTemp
                } else if isJoi {
                    out.bones[7].dx -= 0.011 * crisp * eTemp
                } else if isRocky {
                    out.bones[1].angle += 0.030 * crisp * eTemp
                }

            case .startle:
                out.bones[1].dy -= 0.010 * crisp * eAmp
                out.bones[2].angle += sin(prog * .pi * 3.0) * 0.075 * crisp * eAmp
                if isDog {
                    out.bones[3].angle -= 0.135 * crisp * eTemp
                    out.bones[4].angle += 0.135 * crisp * eTemp
                }

            case .celebrate:
                let sway = sin(prog * .pi * 3.0) * crisp
                out.bones[1].dy -= 0.012 * antPeak * eAmp
                out.bones[1].angle += sway * 0.048 * eAmp
                out.bones[2].angle += sway * 0.070 * eAmp
                if isDog {
                    out.bones[3].angle += (0.12 + sway * 0.085) * crisp * eTemp
                    out.bones[4].angle += (-0.12 + sway * 0.085) * crisp * eTemp
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 6.0) * 0.22 * crisp * eTemp }
                } else if isRocky {
                    out.bones[6].angle += (0.14 + sway * 0.12) * crisp * eTemp
                    out.bones[4].angle -= (0.06 + sway * 0.06) * crisp * eTemp
                } else if isWhale {
                    out.bones[3].angle += 0.15 * antPeak * eTemp
                    out.bones[7].angle += sway * 0.18 * eTemp
                } else if isJoi {
                    Self.greet(input, progress: prog, beats: 3.0, envelope: crisp * eTemp, to: &out)
                    out.bones[7].dx += 0.014 * sway * eTemp
                }

            case .landSettle:
                // Weighty drop landing cushion + directional ear/hair/hem/tail whip-back settle!
                let settle = Self.anticipationPeakSettle(prog, antEnd: 0.22, peakAt: 0.48)
                let whip = sin(prog * .pi * 2.0) * (1.0 - prog)
                out.bones[0].dy += (isRocky ? 0.004 : 0.009) * crisp * eAmp
                out.bones[1].dy += (isRocky ? 0.005 : 0.011) * crisp * eAmp
                out.bones[2].angle += s * 0.058 * whip * eAmp
                if isDog {
                    out.bones[3].angle += (s * 0.16 * whip - 0.08 * settle) * eTemp
                    out.bones[4].angle += (s * 0.16 * whip + 0.08 * settle) * eTemp
                    if ch == "golden" { out.bones[7].angle += -s * 0.20 * whip * eTemp }
                } else if isWhale {
                    out.bones[3].angle += (s * 0.20 * whip + 0.14 * settle) * eTemp
                    out.bones[7].angle += -s * 0.18 * whip * eTemp
                } else if isJoi {
                    out.bones[7].dx += s * 0.015 * whip * eTemp
                    out.bones[3].angle += s * 0.055 * whip * eTemp
                    out.bones[4].angle += s * 0.055 * whip * eTemp
                } else if isRocky {
                    out.bones[4].angle -= 0.07 * crisp * eTemp
                    out.bones[6].angle += 0.09 * crisp * eTemp
                }

            case .focusLeanIn:
                // Crisp settle-in when AI starts working/reading
                out.bones[1].dy += 0.005 * crisp * amp
                out.bones[2].angle += 0.038 * s * crisp * amp
                if isDog { out.bones[3].angle += 0.09 * crisp * tempMul; out.bones[4].angle -= 0.09 * crisp * tempMul }
                else if isWhale { out.bones[3].angle += 0.11 * crisp * tempMul }
                else if isRocky { out.bones[6].angle += 0.08 * crisp * tempMul }

            case .expectantPerk:
                // Curious head-cock overshoot when waiting for user approval
                out.bones[2].angle += 0.105 * antPeak * amp
                if isDog { out.bones[3].angle += 0.14 * antPeak * tempMul; out.bones[4].angle -= 0.05 * crisp * tempMul }
                else if isWhale { out.bones[3].angle += 0.13 * antPeak * tempMul }
                else if isRocky { out.bones[6].angle += 0.14 * antPeak * tempMul }

            case .triumphRebound:
                // Buoyant completion rebound after working/reading -> happy
                out.bones[1].dy -= 0.011 * antPeak * amp
                out.bones[2].angle += 0.068 * s * antPeak * amp
                if isDog {
                    out.bones[3].angle += 0.15 * antPeak * tempMul
                    out.bones[4].angle -= 0.15 * antPeak * tempMul
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 5.0) * 0.21 * crisp * tempMul }
                } else if isWhale {
                    out.bones[3].angle += 0.16 * antPeak * tempMul
                    out.bones[7].angle += 0.15 * antPeak * tempMul
                } else if isRocky {
                    out.bones[6].angle += 0.17 * antPeak * tempMul
                    out.bones[4].angle -= 0.07 * crisp * tempMul
                }

            case .concernRecoil:
                // Crisp recoil -> damped sympathetic head-shake & soft ear droop on error
                let shake = sin(prog * .pi * 3.0) * crisp
                out.bones[1].dy += 0.007 * crisp * amp
                out.bones[2].angle += shake * 0.072 * amp
                if isDog { out.bones[3].angle -= 0.13 * crisp * tempMul; out.bones[4].angle += 0.13 * crisp * tempMul }
                else if isWhale { out.bones[3].angle -= 0.15 * crisp * tempMul }

            case .idleLook:
                // Slow, contemplative look to one side, brief gentle pause, return gracefully
                let lookCurve = sin(prog * .pi)
                let sideEase = lookCurve * lookCurve * (3.0 - 2.0 * lookCurve)
                out.bones[2].angle += 0.088 * s * sideEase * amp
                out.bones[2].dx += 0.008 * s * sideEase * amp
                out.bones[1].angle += 0.028 * s * sideEase * amp
                if isDog {
                    out.bones[3].angle += 0.095 * s * sideEase * tempMul
                    out.bones[4].angle += 0.065 * s * sideEase * tempMul
                } else if isWhale {
                    out.bones[4].angle -= 0.065 * s * sideEase * tempMul
                }

            case .idleStretch:
                // Slow cozy stretch: gentle upward inhale, tiny shoulder lift, soft exhale settle
                let stretch = sin(prog * .pi)
                out.bones[1].dy -= 0.011 * stretch * amp
                out.bones[1].angle += 0.022 * s * sin(prog * .pi * 2.0) * amp
                out.bones[2].dy -= 0.005 * stretch * amp
                out.bones[2].angle -= 0.042 * s * stretch * amp
                if isDog {
                    out.bones[3].angle += 0.105 * stretch * tempMul
                    out.bones[4].angle -= 0.105 * stretch * tempMul
                    if ch == "pup" {
                        out.bones[5].angle -= 0.050 * stretch * tempMul
                        out.bones[6].angle += 0.050 * stretch * tempMul
                    }
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 3.0) * 0.15 * stretch * tempMul }
                } else if isJoi {
                    out.bones[7].dx += 0.009 * s * stretch * tempMul
                } else if isRocky {
                    out.bones[6].angle += 0.11 * stretch * tempMul
                }

            case .idleWave:
                // Slow friendly hello / ear-perk / tail-wag / claw-wave
                let wave = sin(prog * .pi * 3.0) * smoothBell
                out.bones[2].angle += 0.055 * s * smoothBell * amp
                Self.greet(input, progress: prog, beats: 4.5, envelope: smoothBell * tempMul, to: &out)
                if isDog {
                    out.bones[3].angle += (0.095 * smoothBell + wave * 0.075) * tempMul
                    out.bones[4].angle += (-0.065 * smoothBell + wave * 0.055) * tempMul
                }

            case .none:
                break
            }
        } else if reaction != .none && input.now >= reactionStart + reactionDuration {
            reaction = .none
            reactionDuration = 0
        }

        if isDog && input.poseKey == "working_b" {
            // The resting paws already meet the keyboard. Alternate small
            // lifts, letting each spring settle onto the keys between beats.
            let beat = Float(sin(input.phase * 7.8 + 0.26 * sin(input.phase * 1.9)))
            let lift: Float = input.mood == "working" && !input.isDragging ? 0.022 * min(1, tempMul) : 0
            out.bones[5] = PetBonePoseTarget(dy: -lift * max(0, beat))
            out.bones[6] = PetBonePoseTarget(dy: -lift * max(0, -beat))
        }
        if isRocky && (input.poseKey == "working" || input.poseKey == "reading") {
            out.bones[6].angle = max(-0.042, min(0.042, out.bones[6].angle))
            out.bones[6].dy = max(-0.012, min(0.012, out.bones[6].dy))
        }
        return out
    }
}
