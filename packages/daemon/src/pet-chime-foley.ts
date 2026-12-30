import {
  isBuiltinDesktopPetCharacter,
  type BuiltinDesktopPetCharacter, type DesktopPetCharacter, type OasisConfig,
} from '@agy-oasis/protocol';

export type PetClickZone =
  | 'head' | 'belly' | 'body'
  | 'noseBoop' | 'earFlick' | 'tailTug' | 'ahoge' | 'plushSqueeze'
  | 'clawTap' | 'carapaceChime' | 'oledTap' | 'slabTap' | 'hemSwish' | 'squeeze';

export type PetChimeMotif =
  | 'poke' | 'trick' | 'dance' | 'bump'
  | 'scroll' | 'scrollUp' | 'scrollDown' | 'squeeze' | 'recover' | 'chat';

export type PetFoleyKind = 'done' | 'error' | 'waiting' | 'bumpOffer' | 'cameo' | 'hydration';

export const POKE_MOTIFS: Readonly<Record<BuiltinDesktopPetCharacter, readonly number[]>> = {
  pup: [74, 78, 81],     // D5-F#5-A5 cheerful Maltese bounce
  golden: [72, 76, 79],  // C5-E5-G5 warm gentle Retriever triad
  whale: [64, 71, 78],   // E4-B4-F#5 crystalline deep-ocean Lydian chime
  rocky: [76, 83, 90],   // E5-B5-F#6 crystalline Eridian fifth+ninth
  joi: [81, 88, 95],     // A5-E6-B6 airy celesta shimmer
  tars: [69, 74, 81],    // A4-D5-A5 Interstellar quartal organ triad
  claude: [71, 74, 78],  // B4-D5-F#5 warm literary scholar triad
  gemini: [76, 81, 88],  // E5-A5-E6 shimmering starlight quartal
  chatgpt: [69, 73, 76], // A4-C#5-E5 composed emerald major triad
  grok: [67, 74, 79],    // G4-D5-G5 punchy cyber power fifth
};

export const TRICK_MOTIFS: Readonly<Record<BuiltinDesktopPetCharacter, readonly number[]>> = {
  pup: [74, 78, 81, 86],
  golden: [72, 76, 79, 84],
  whale: [64, 68, 71, 76, 83],
  rocky: [76, 83, 88, 95],
  joi: [81, 85, 88, 93, 95],
  tars: [69, 74, 76, 81],
  claude: [71, 74, 78, 83],
  gemini: [76, 80, 83, 88],
  chatgpt: [69, 73, 76, 81],
  grok: [67, 74, 77, 79],
};

export const DANCE_MOTIFS: Readonly<Record<BuiltinDesktopPetCharacter, readonly number[]>> = {
  pup: [74, 78, 81, 86, 81, 86],
  golden: [72, 76, 79, 84, 79, 84],
  whale: [64, 71, 76, 78, 83, 88],
  rocky: [76, 83, 90, 88, 95, 90],
  joi: [76, 81, 88, 92, 95, 100],
  tars: [69, 74, 79, 81, 86, 81],
  claude: [71, 74, 78, 83, 78, 83],
  gemini: [76, 81, 83, 88, 93, 88],
  chatgpt: [69, 73, 76, 81, 76, 81],
  grok: [67, 74, 79, 82, 79, 86],
};

const builtinAudioKey = (character: DesktopPetCharacter): BuiltinDesktopPetCharacter =>
  (isBuiltinDesktopPetCharacter(character) ? character : 'pup');

const clampMidi = (midi: number): number => Math.max(48, Math.min(104, Math.round(midi)));

function streakSemitoneLift(streak?: number): number {
  if (!streak || streak <= 1) return 0;
  if (streak === 2) return 2;
  if (streak === 3) return 4;
  if (streak === 4) return 5;
  return 7;
}

export function buildPetChimeNotes(
  character: DesktopPetCharacter,
  motif: PetChimeMotif,
  combo: boolean,
  volume: number,
  opts?: { streak?: number; zone?: PetClickZone },
): Array<[number, number, number, number]> {
  const ch = builtinAudioKey(character);
  const vel = Math.max(24, Math.min(76, Math.round(58 * volume)));
  const root = POKE_MOTIFS[ch][0] ?? 74;

  if (motif === 'bump') {
    const chord = ch === 'rocky' ? [64, 71, 76, 83, 90] : [...TRICK_MOTIFS[ch]];
    return chord.map((midi, i) => [midi, Math.max(28, vel + 8 - i * 2), i < 3 ? 0 : (i - 2) * 34, 420]);
  }
  if (motif === 'scroll' || motif === 'scrollUp' || motif === 'scrollDown' || motif === 'chat') {
    const delta = motif === 'chat' ? 4 : motif === 'scrollDown' ? -5 : 7;
    return [
      [root, Math.max(20, vel - 10), 0, 145],
      [clampMidi(root + delta), Math.max(18, vel - 14), 45, 190],
    ];
  }
  if (motif === 'squeeze') {
    return [
      [root, Math.max(18, vel - 12), 0, 280],
      [clampMidi(root + 4), Math.max(18, vel - 14), 38, 320],
      [clampMidi(root + 7), Math.max(16, vel - 18), 86, 360],
    ];
  }
  if (motif === 'recover') {
    return [
      [clampMidi(root - 2), Math.max(20, vel - 10), 0, 130],
      [clampMidi(root + 2), Math.max(22, vel - 8), 55, 160],
      [clampMidi(root + 7), Math.max(24, vel - 6), 115, 280],
    ];
  }

  // Zone-tuned micro-chimes for single anatomical interactions (subtle musical variety without noise)
  const zone = opts?.zone;
  const lift = motif === 'poke' && !combo ? streakSemitoneLift(opts?.streak) : 0;
  if (motif === 'poke' && !combo && zone) {
    if (zone === 'noseBoop' || zone === 'ahoge') {
      return [
        [clampMidi(root + 5 + lift), Math.max(20, vel - 6), 0, 140],
        [clampMidi(root + 12 + lift), Math.max(18, vel - 10), 42, 210],
      ];
    }
    if (zone === 'earFlick' || zone === 'hemSwish') {
      return [
        [clampMidi(root + 2 + lift), Math.max(18, vel - 10), 0, 130],
        [clampMidi(root + 7 + lift), Math.max(18, vel - 12), 48, 220],
      ];
    }
    if (zone === 'tailTug') {
      return [
        [clampMidi(root + 4 + lift), Math.max(20, vel - 8), 0, 115],
        [clampMidi(root + 9 + lift), Math.max(20, vel - 10), 42, 165],
        [clampMidi(root + 12 + lift), Math.max(18, vel - 12), 86, 220],
      ];
    }
    if (zone === 'plushSqueeze') {
      return [
        [clampMidi(root + lift), Math.max(20, vel - 8), 0, 150],
        [clampMidi(root + 4 + lift), Math.max(20, vel - 10), 54, 230],
      ];
    }
    if (zone === 'carapaceChime' || zone === 'clawTap') {
      return [76, 83, 90].map((m, i) => [clampMidi(m + Math.min(4, lift)), Math.max(20, vel - 6 - i * 3), i * 36, 260]);
    }
    if (zone === 'oledTap' || zone === 'slabTap') {
      return [
        [clampMidi(69 + lift), Math.max(20, vel - 8), 0, 120],
        [clampMidi(74 + lift), Math.max(18, vel - 10), 38, 170],
      ];
    }
  }

  const seq = motif === 'dance' ? DANCE_MOTIFS[ch] : motif === 'trick' ? TRICK_MOTIFS[ch] : POKE_MOTIFS[ch];
  const stepMs = motif === 'dance' ? 92 : motif === 'trick' ? 62 : 52;
  const notes: Array<[number, number, number, number]> = seq.map((midi, i) => [
    clampMidi(midi + lift), Math.max(20, vel - i * 3), i * stepMs, 260 + i * 32,
  ]);
  if (combo) notes.push([clampMidi((seq[0] ?? 74) + 12), Math.min(80, vel + 6), seq.length * stepMs + 10, 380]);
  return notes;
}

/** Strict audio gate for click chimes & Micro-Foley (honors mute, screen-mirroring, and Zen silence). */
export function canPlayPetAudio(cfg: OasisConfig, mirrored: boolean, respectZen = true): boolean {
  if (!cfg.desktopPet.clickSound || cfg.sensory.muted || cfg.sensory.volume <= 0) return false;
  if (cfg.sensory.autoMuteOnMirror && mirrored) return false;
  if (respectZen && cfg.scene === 'zen') return false;
  return true;
}

/**
 * Velocity-attenuated Micro-Foley signatures (40%+ quieter than typing piano).
 * Keeps gain in MIDI velocity (14..42) to avoid stomping NativePianoSampler's sticky outputVolume.
 */
export function buildPetFoleyNotes(
  character: DesktopPetCharacter,
  kind: PetFoleyKind,
  volume: number,
): Array<[number, number, number, number]> {
  const baseVel = Math.max(14, Math.min(40, Math.round(32 * Math.max(0.15, Math.min(1, volume)))));
  if (character === 'rocky') {
    const chord = kind === 'error' ? [62, 66, 69] : kind === 'bumpOffer' ? [64, 71, 76, 83] : [64, 71, 76];
    return chord.map((m, i) => [m, Math.max(14, baseVel - i * 3), i === 0 ? 0 : i * 28, 220]);
  }
  if (character === 'tars') {
    const pair = kind === 'error' ? [64, 62] : kind === 'waiting' ? [69, 76] : [69, 74, 81];
    return pair.map((m, i) => [m, Math.max(14, baseVel - i * 3), i * 36, 125]);
  }
  if (character === 'joi') {
    const pair = kind === 'error' ? [74, 72] : [76, 83];
    return pair.map((m, i) => [m, Math.max(14, baseVel - 4 - i * 2), i * 52, 230]);
  }
  if (character === 'whale') {
    const pair = kind === 'error' ? [64, 61] : [64, 71];
    return pair.map((m, i) => [m, Math.max(14, baseVel - 3 - i * 2), i * 44, 185]);
  }
  if (character === 'claude') {
    const seq = kind === 'error' ? [71, 69] : kind === 'waiting' ? [71, 74] : [71, 74, 78];
    return seq.map((m, i) => [m, Math.max(14, baseVel - 3 - i * 2), i * 44, 190]);
  }
  if (character === 'gemini') {
    const seq = kind === 'error' ? [76, 74] : kind === 'waiting' ? [76, 81] : [76, 81, 88];
    return seq.map((m, i) => [m, Math.max(14, baseVel - 3 - i * 2), i * 40, 210]);
  }
  if (character === 'chatgpt') {
    const seq = kind === 'error' ? [69, 67] : kind === 'waiting' ? [69, 73] : [69, 73, 76];
    return seq.map((m, i) => [m, Math.max(14, baseVel - 2 - i * 2), i * 42, 185]);
  }
  if (character === 'grok') {
    const seq = kind === 'error' ? [67, 65] : kind === 'waiting' ? [67, 74] : [67, 74, 79];
    return seq.map((m, i) => [m, Math.max(14, baseVel - 2 - i * 2), i * 36, 170]);
  }
  const root = character === 'golden' ? 72 : 74;
  const seq = kind === 'error' ? [root, root - 2] : kind === 'hydration' ? [root, root + 4, root + 7] : [root, root + 7];
  return seq.map((m, i) => [m, Math.max(14, baseVel - 2 - i * 2), i * 42, 165]);
}
