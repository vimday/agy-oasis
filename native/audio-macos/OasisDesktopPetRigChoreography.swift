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
    let isAtlas: Bool
    let reduceMotion: Bool
    let gazeX: Float
    let gazeY: Float
    let dragAngle: Float
    let warmth: Float
    let squeezeHold: Float
    let dizzyIntensity: Float
    let breathEnv: Float
    let speechActive: Bool
    let speechAmp: Float
    let speechPhase: Float
    let pokeProgress: Float
}

final class PetRigChoreographer {
    private var reaction: PetBodyReactionKind = .none
    private var reactionStart: CFAbsoluteTime = 0
    private var reactionDuration: Double = 0
    private var reactionSign: Float = 1.0
    private var lastIdlePhrase: PetBodyReactionKind = .none

    func reset() {
        reaction = .none
        reactionStart = 0
        reactionDuration = 0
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

    func triggerReaction(_ kind: PetBodyReactionKind, now: CFAbsoluteTime, duration: Double? = nil) {
        reaction = kind
        reactionStart = now
        reactionSign = Bool.random() ? 1.0 : -1.0
        switch kind {
        case .headPat:       reactionDuration = duration ?? 2.35
        case .bellyTickle:   reactionDuration = duration ?? 1.85
        case .poke:          reactionDuration = duration ?? 1.45
        case .noseBoop:      reactionDuration = duration ?? 1.15
        case .earFlickL, .earFlickR: reactionDuration = duration ?? 1.25
        case .tailTug:       reactionDuration = duration ?? 1.55
        case .plushSqueeze:  reactionDuration = duration ?? 1.35
        case .carapaceChime: reactionDuration = duration ?? 1.65
        case .clawTap:       reactionDuration = duration ?? 1.40
        case .hemSwish:      reactionDuration = duration ?? 1.75
        case .longSqueeze:   reactionDuration = duration ?? 1.50
        case .dizzyRecover:  reactionDuration = duration ?? 0.95
        case .hoverGreet:    reactionDuration = duration ?? 0.95
        case .scrollUp, .scrollDown: reactionDuration = duration ?? 1.15
        case .startle:       reactionDuration = duration ?? 1.75
        case .celebrate:     reactionDuration = duration ?? 2.60
        case .idleLook:      reactionDuration = duration ?? 3.40
        case .idleStretch:   reactionDuration = duration ?? 3.60
        case .idleWave:      reactionDuration = duration ?? 3.10
        case .none:          reactionDuration = 0
        }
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

    func computeTargets(input: PetChoreographyInput) -> PetSkeletonTargets {
        var out = PetSkeletonTargets()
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

        let tempMul: Float = input.temperament == "quiet" ? 0.48 : (input.temperament == "playful" ? 1.24 : 1.0)
        // Joi & Rocky stay dignified & photorealistic/rigid; Dogs & Whale are warmly expressive yet calm
        let charMul: Float = isJoi ? 0.72 : (isRocky ? 0.76 : 1.0)
        let amp = tempMul * charMul
        let env = max(0.0, min(1.0, input.breathEnv))

        out.rigStrength = 1.0
        out.dragFactor = input.isDragging ? 1.0 : 0.0
        out.pivotV = input.isDragging ? 0.26 : 0.95

        // 1. Slow Continuous Living Baseline (3.8–5.2s calm breathing & weight shift — zero jitter!)
        let slowFreq: Float = isJoi ? 1.18 : (isWhale ? 1.32 : (isRocky ? 1.25 : 1.48))
        let weightShift = sin(t * slowFreq * 0.52) * env
        let breathWave = sin(t * slowFreq) * env
        let lagWave = sin(t * slowFreq - 0.85) * env

        // Pelvis subtle grounded weight shift & spine counter-poise
        out.bones[0].dx += weightShift * (isJoi ? 0.0042 : 0.0068) * amp
        out.bones[0].angle += weightShift * (isJoi ? 0.012 : 0.020) * amp
        out.bones[1].angle += (-weightShift * 0.012 + breathWave * 0.008) * amp
        out.bones[1].dy -= breathWave * (isJoi ? 0.0030 : 0.0052) * amp

        // Head attentive gaze tracking + slow living poise
        let gazeHeadAng = input.gazeX * (isJoi ? 0.068 : 0.095) * tempMul
        let gazeHeadDy = input.gazeY * (isJoi ? 0.0045 : 0.0075) * tempMul
        out.bones[2].angle += gazeHeadAng + sin(t * slowFreq * 0.41 + 0.7) * (isJoi ? 0.024 : 0.036) * env * amp
        out.bones[2].dy += gazeHeadDy

        // Secondary organic follow-through on ears / ahoge / hair / tail / claw
        if isDog {
            let earLWave = sin(t * slowFreq * 0.95 + 0.3) * 0.055 * env * amp
            let earRWave = sin(t * slowFreq * 0.82 - 0.6) * 0.058 * env * amp
            out.bones[3].angle += earLWave - gazeHeadAng * 0.35
            out.bones[4].angle += earRWave - gazeHeadAng * 0.35
            if ch == "golden" {
                // Slow, warm, content Golden tail sway
                out.bones[7].angle += sin(t * 2.15) * 0.105 * env * tempMul
            }
        } else if isWhale {
            out.bones[3].angle += sin(t * 1.95 - 0.4) * 0.095 * env * tempMul // Springy ahoge
            out.bones[4].angle += lagWave * 0.045 * tempMul                   // Silky hair curtain
            out.bones[6].dy -= breathWave * 0.0055 * tempMul                  // Cuddly plushie bob
            out.bones[7].angle += sin(t * 1.45) * 0.088 * env * tempMul       // Working/outfit lower tail wave
        } else if isJoi {
            out.bones[3].angle += lagWave * 0.036 * tempMul                   // Feather-light L bob tip
            out.bones[4].angle += sin(t * slowFreq - 1.1) * 0.036 * env * tempMul
            out.bones[7].dx += sin(t * 0.95) * 0.0052 * env * tempMul         // Cinema coat-hem breeze
            out.bones[7].angle += sin(t * 0.95 - 0.5) * 0.024 * env * tempMul
        } else if isRocky {
            // Rigid carapace micro-poise + gentle inquiring outer claw
            out.bones[1].angle += sin(t * 1.05) * 0.022 * env * tempMul + input.gazeX * 0.032 * tempMul
            out.bones[6].angle += sin(t * 1.55) * 0.068 * env * tempMul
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
                out.bones[3].angle += sin(t * 3.1) * 0.11 * tempMul
                out.bones[7].angle += sin(t * 2.1) * 0.115 * tempMul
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
                if ch == "golden" { out.bones[7].angle += sin(t * 5.2) * 0.175 * tempMul }
            } else if isWhale {
                out.bones[3].angle += (0.09 + joy * 0.09) * tempMul
                out.bones[6].dy -= joyUp * 0.010 * tempMul
                out.bones[7].angle += sin(t * 3.4) * 0.15 * tempMul
            } else if isRocky {
                out.bones[6].angle += (0.10 + joy * 0.095) * tempMul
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

        // 3. Hover-Rub Cozy Warmth (Continuous Head-Pat Lean-In & Soft Flattened Ears!)
        if input.warmth > 0.02 && !input.isDragging {
            let w = min(1.0, input.warmth)
            let purr = sin(t * 3.6) * w
            out.bones[2].dy += 0.0085 * w * amp
            out.bones[2].angle += purr * (isJoi ? 0.045 : 0.068) * amp
            out.bones[1].dy += 0.0045 * w * amp
            if isDog {
                // Content folded ears + happy warm tail wag!
                out.bones[3].angle -= 0.145 * w * tempMul
                out.bones[4].angle += 0.145 * w * tempMul
                if ch == "golden" { out.bones[7].angle += sin(t * 5.6) * 0.18 * w * tempMul }
            } else if isWhale {
                out.bones[3].angle += purr * 0.09 * tempMul
                out.bones[4].angle += purr * 0.05 * tempMul
            } else if isRocky {
                out.bones[6].angle += (0.06 + purr * 0.07) * w * tempMul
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

        // 4. Expressive Conversational Talk Accent (Head Nod + Hand/Ear/Claw Rhythm!)
        if input.speechActive && input.speechAmp > 0.02 {
            let sa = min(1.0, input.speechAmp)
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
            }
        }

        // 5. Scruff-Suspended Drag Dangle (Gravity-Hanging Limbs, Feet, Ears & Tail!)
        if input.isDragging {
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

        // 6. Discrete Zone-Specific & Punctuated Idle Phrases (Slow, Smooth Bell-Envelope!)
        if reaction != .none && reactionDuration > 0 && input.now < reactionStart + reactionDuration && !input.isDragging {
            let prog = Float(max(0.0, min(1.0, (input.now - reactionStart) / reactionDuration)))
            let bell = sin(prog * .pi)
            let smoothBell = bell * bell * (3.0 - 2.0 * bell)
            let s = reactionSign

            switch reaction {
            case .headPat:
                // Cozy head dip into your palm, soft ear fold, warm gentle sway
                let nod = sin(prog * .pi * 2.0) * smoothBell
                out.bones[2].dy += 0.012 * smoothBell * amp
                out.bones[2].angle += (0.055 * s * smoothBell + 0.032 * nod) * amp
                out.bones[1].dy += 0.005 * smoothBell * amp
                if isDog {
                    out.bones[3].angle -= 0.165 * smoothBell * tempMul
                    out.bones[4].angle += 0.165 * smoothBell * tempMul
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 5.0) * 0.20 * smoothBell * tempMul }
                } else if isWhale {
                    out.bones[3].angle += 0.11 * smoothBell * tempMul
                } else if isRocky {
                    out.bones[6].angle += 0.12 * smoothBell * tempMul
                }

            case .bellyTickle:
                // Playful curled torso giggle, bouncing ears, lively paw/foot wiggle
                let giggle = sin(prog * .pi * 4.0) * smoothBell
                out.bones[1].angle += giggle * (isJoi ? 0.042 : 0.088) * amp
                out.bones[1].dy += 0.009 * smoothBell * amp
                out.bones[2].angle -= giggle * (isJoi ? 0.045 : 0.082) * amp
                if isDog {
                    out.bones[3].angle += giggle * 0.135 * tempMul
                    out.bones[4].angle -= giggle * 0.135 * tempMul
                    out.bones[5].angle -= abs(giggle) * 0.065 * tempMul
                    out.bones[6].angle += abs(giggle) * 0.065 * tempMul
                    out.bones[7].angle += giggle * 0.18 * tempMul
                } else if isWhale {
                    out.bones[3].angle += giggle * 0.15 * tempMul
                    out.bones[6].dy -= abs(giggle) * 0.012 * tempMul
                } else if isRocky {
                    out.bones[6].angle += giggle * 0.15 * tempMul
                }

            case .poke:
                // Friendly attentive perk + graceful micro-nod
                let nod = sin(prog * .pi * 2.0) * smoothBell
                out.bones[1].dy -= 0.008 * smoothBell * amp
                out.bones[2].angle += (0.068 * s * smoothBell + 0.032 * nod) * amp
                if isDog {
                    out.bones[3].angle += 0.125 * smoothBell * tempMul
                    out.bones[4].angle -= 0.105 * smoothBell * tempMul
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 4.0) * 0.16 * smoothBell * tempMul }
                } else if isWhale {
                    out.bones[3].angle += 0.14 * smoothBell * tempMul
                } else if isRocky {
                    out.bones[6].angle += 0.15 * smoothBell * tempMul
                }

            case .noseBoop:
                // Snappy cute nose-scrunch dip + delighted rebound + twin ear perk
                let scrunch = sin(min(1.0, prog * 2.2) * .pi)
                out.bones[2].dy += (0.011 * scrunch - 0.006 * smoothBell) * amp
                out.bones[2].angle += 0.062 * s * smoothBell * amp
                if isDog {
                    out.bones[3].angle += 0.175 * smoothBell * tempMul
                    out.bones[4].angle -= 0.175 * smoothBell * tempMul
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 5.0) * 0.19 * smoothBell * tempMul }
                }

            case .earFlickL:
                let flick = sin(prog * .pi * 3.0) * smoothBell
                out.bones[2].angle += 0.068 * smoothBell * amp // Curious head tilt away
                out.bones[3].angle += (0.20 * smoothBell + flick * 0.12) * tempMul
                out.bones[4].angle -= 0.045 * smoothBell * tempMul

            case .earFlickR:
                let flick = sin(prog * .pi * 3.0) * smoothBell
                out.bones[2].angle -= 0.068 * smoothBell * amp
                out.bones[4].angle -= (0.20 * smoothBell + flick * 0.12) * tempMul
                out.bones[3].angle += 0.045 * smoothBell * tempMul

            case .tailTug:
                let wag = sin(prog * .pi * 6.0) * smoothBell
                out.bones[1].dy -= 0.008 * smoothBell * amp
                out.bones[2].angle -= 0.075 * smoothBell * amp // Look back playfully!
                out.bones[7].angle += wag * 0.28 * tempMul
                if isDog {
                    out.bones[3].angle += 0.11 * smoothBell * tempMul
                    out.bones[4].angle -= 0.11 * smoothBell * tempMul
                }

            case .plushSqueeze:
                let sq = sin(prog * .pi * 2.0) * smoothBell
                out.bones[1].dy += 0.008 * smoothBell * amp
                out.bones[2].angle += 0.055 * s * smoothBell * amp
                out.bones[6].dy -= (0.014 * smoothBell + 0.008 * abs(sq)) * tempMul
                out.bones[3].angle += 0.16 * smoothBell * tempMul

            case .carapaceChime:
                let hum = sin(prog * .pi * 4.0) * smoothBell
                out.bones[1].angle += hum * 0.032 * tempMul
                out.bones[6].angle += (0.09 + hum * 0.08) * tempMul

            case .clawTap:
                let hi5 = sin(prog * .pi * 3.0) * smoothBell
                out.bones[1].angle -= 0.025 * smoothBell * tempMul
                out.bones[6].angle += (0.16 + hi5 * 0.14) * tempMul
                out.bones[6].dy -= 0.011 * smoothBell * tempMul

            case .hemSwish:
                let breeze = sin(prog * .pi * 2.0) * smoothBell
                out.bones[7].dx += 0.016 * s * smoothBell * tempMul
                out.bones[7].angle += (0.055 * s + 0.030 * breeze) * smoothBell * tempMul
                out.bones[3].angle += 0.055 * s * smoothBell * tempMul
                out.bones[4].angle += 0.055 * s * smoothBell * tempMul

            case .longSqueeze:
                // Affectionate elastic post-cuddle un-squish & contented nod
                out.bones[1].dy -= 0.009 * smoothBell * amp
                out.bones[2].angle += 0.050 * s * smoothBell * amp
                if isDog {
                    out.bones[3].angle += 0.10 * smoothBell * tempMul
                    out.bones[4].angle -= 0.10 * smoothBell * tempMul
                }

            case .dizzyRecover:
                // Playful wet-dog shake-off / composed poise reset!
                let shake = sin(prog * .pi * 6.0) * smoothBell
                if isJoi {
                    out.bones[2].angle += 0.042 * sin(prog * .pi * 2.0) * smoothBell
                    out.bones[3].angle += 0.05 * shake
                    out.bones[4].angle += 0.05 * shake
                } else {
                    out.bones[2].angle += shake * 0.13 * amp
                    out.bones[1].angle -= shake * 0.045 * amp
                    out.bones[3].angle += shake * 0.22 * tempMul
                    out.bones[4].angle += shake * 0.22 * tempMul
                    if ch == "golden" || isWhale { out.bones[7].angle += shake * 0.20 * tempMul }
                    if isRocky { out.bones[6].angle += (0.12 + shake * 0.12) * tempMul }
                }

            case .hoverGreet:
                // Subtle silent visual acknowledgment when cursor lands (zero spam!)
                out.bones[2].angle += 0.045 * s * smoothBell * amp
                if isDog {
                    out.bones[3].angle += 0.095 * smoothBell * tempMul
                    out.bones[4].angle -= 0.070 * smoothBell * tempMul
                } else if isWhale {
                    out.bones[3].angle += 0.115 * smoothBell * tempMul
                } else if isRocky {
                    out.bones[6].angle += 0.085 * smoothBell * tempMul
                } else if isJoi {
                    out.bones[3].angle += 0.032 * s * smoothBell * tempMul
                }

            case .scrollUp:
                out.bones[1].dy -= 0.011 * smoothBell * amp
                out.bones[2].dy -= 0.006 * smoothBell * amp
                if isDog {
                    out.bones[3].angle += 0.145 * smoothBell * tempMul
                    out.bones[4].angle -= 0.145 * smoothBell * tempMul
                } else if isWhale {
                    out.bones[3].angle += 0.15 * smoothBell * tempMul
                    out.bones[7].angle += 0.11 * smoothBell * tempMul
                } else if isJoi {
                    out.bones[3].angle += 0.06 * smoothBell * tempMul
                    out.bones[4].angle -= 0.06 * smoothBell * tempMul
                    out.bones[7].dx += 0.010 * smoothBell * tempMul
                } else if isRocky {
                    out.bones[6].angle += 0.14 * smoothBell * tempMul
                }

            case .scrollDown:
                out.bones[1].dy += 0.010 * smoothBell * amp
                out.bones[2].angle += 0.055 * s * smoothBell * amp
                if isDog {
                    out.bones[3].angle -= 0.11 * smoothBell * tempMul
                    out.bones[4].angle += 0.11 * smoothBell * tempMul
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 4.0) * 0.18 * smoothBell * tempMul }
                } else if isWhale {
                    out.bones[7].angle -= 0.18 * smoothBell * tempMul
                } else if isJoi {
                    out.bones[7].dx -= 0.010 * smoothBell * tempMul
                } else if isRocky {
                    out.bones[1].angle += 0.030 * smoothBell * tempMul
                }

            case .startle:
                // Crisp gentle recoil then slow relieved settle
                let recoil = sin(min(1.0, prog * 2.4) * .pi)
                out.bones[1].dy -= 0.010 * recoil * amp
                out.bones[2].angle += sin(prog * .pi * 3.0) * 0.075 * smoothBell * amp
                if isDog {
                    out.bones[3].angle -= 0.13 * smoothBell * tempMul
                    out.bones[4].angle += 0.13 * smoothBell * tempMul
                }

            case .celebrate:
                // Graceful celebratory double-nod + joyful ear/tail/claw flourish
                let sway = sin(prog * .pi * 3.0) * smoothBell
                out.bones[1].dy -= 0.011 * smoothBell * amp
                out.bones[1].angle += sway * 0.045 * amp
                out.bones[2].angle += sway * 0.065 * amp
                if isDog {
                    out.bones[3].angle += (0.11 + sway * 0.08) * smoothBell * tempMul
                    out.bones[4].angle += (-0.11 + sway * 0.08) * smoothBell * tempMul
                    if ch == "golden" { out.bones[7].angle += sin(prog * .pi * 6.0) * 0.21 * smoothBell * tempMul }
                } else if isRocky {
                    out.bones[6].angle += (0.12 + sway * 0.11) * smoothBell * tempMul
                } else if isWhale {
                    out.bones[3].angle += 0.13 * smoothBell * tempMul
                    out.bones[7].angle += sway * 0.16 * tempMul
                }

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
                if isDog {
                    out.bones[3].angle += (0.095 + wave * 0.075) * tempMul
                    out.bones[4].angle += (-0.065 + wave * 0.055) * tempMul
                    if ch == "pup" { out.bones[6].angle += (0.052 + wave * 0.042) * tempMul }
                    if ch == "golden" { out.bones[7].angle += wave * 0.21 * tempMul }
                } else if isWhale {
                    out.bones[3].angle += (0.08 + wave * 0.09) * tempMul
                    out.bones[6].dy -= 0.009 * smoothBell * tempMul
                    out.bones[7].angle += wave * 0.14 * tempMul
                } else if isRocky {
                    out.bones[6].angle += (0.08 + wave * 0.12) * tempMul
                }

            case .none:
                break
            }
        } else if reaction != .none && input.now >= reactionStart + reactionDuration {
            reaction = .none
            reactionDuration = 0
        }

        return out
    }
}
