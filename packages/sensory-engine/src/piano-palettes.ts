import type { PianoChassisTokens } from '@agy-oasis/theme-engine';
import { DARK_PIANO_PALETTES } from './piano-palettes-dark.js';
import { LIGHT_PIANO_PALETTES } from './piano-palettes-light.js';
import type { PianoPalette } from './types.js';

export { DARK_PIANO_PALETTES, LIGHT_PIANO_PALETTES };

export const NUM_WHITE_KEYS = 35; // 5 full octaves C2..B6
export const NUM_SPECTRUM_BARS = 60;
export const NUM_PULSE_SAMPLES = 64;
export const SETTLE_IDLE_MS = 600;
export const ORGANIC_SETTLE_MAX_MS = 2400;

const ORGANIC_SETTLE_MODES = new Set([
  'band', 'melodyhop', 'duel', 'cyberrun',
  'celestial', 'koi', 'arcade', 'ferro', 'caustic', 'kintsugi', 'murmur', 'pendulum', 'chladni', 'origami',
]);

export function isOrganicSettleMode(mode: string): boolean {
  return ORGANIC_SETTLE_MODES.has(mode);
}

export function resolveSettleIdleMs(mode: string, aiCooldown: boolean, dtMs: number): number {
  if (!ORGANIC_SETTLE_MODES.has(mode) || aiCooldown || dtMs >= SETTLE_IDLE_MS) return SETTLE_IDLE_MS;
  return ORGANIC_SETTLE_MAX_MS;
}

export const GRAND_WHITE_MIDI: readonly number[] = Object.freeze([
  36, 38, 40, 41, 43, 45, 47,
  48, 50, 52, 53, 55, 57, 59,
  60, 62, 64, 65, 67, 69, 71,
  72, 74, 76, 77, 79, 81, 83,
  84, 86, 88, 89, 91, 93, 95,
]);

export const PC_TO_WHITE_OFFSET: readonly number[] = Object.freeze([0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]);
export const PC_IS_BLACK: readonly number[] = Object.freeze([0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]);
export const PENTATONIC_PHRASE: readonly number[] = Object.freeze([0, 2, 4, 5, 7, 5, 4, 2, -2, 0, 2, 4]);
export const ARPEGGIO_SCALE_OFFSETS: readonly number[] = Object.freeze([0, 1, 2, 4, 5]);

export const PIANO_PALETTES: Readonly<Record<string, PianoPalette>> = Object.freeze({
  ...DARK_PIANO_PALETTES,
  ...LIGHT_PIANO_PALETTES,
});

export function resolvePianoPalette(themeSlug: string, isDark: boolean): PianoPalette {
  const pool = isDark ? DARK_PIANO_PALETTES : LIGHT_PIANO_PALETTES;
  return pool[themeSlug] ?? (isDark ? DARK_PIANO_PALETTES.obsidian : LIGHT_PIANO_PALETTES.mist);
}

export function pianoPaletteFromThemeTokens(
  tokens: PianoChassisTokens,
  isDark: boolean,
  themeSlug?: string,
): PianoPalette {
  const pool = isDark ? DARK_PIANO_PALETTES : LIGHT_PIANO_PALETTES;
  const curated = themeSlug ? pool[themeSlug] : undefined;
  const base = curated ?? (isDark ? DARK_PIANO_PALETTES.obsidian : LIGHT_PIANO_PALETTES.mist);
  return {
    ...base,
    felt: curated ? base.felt : (tokens.feltCrimson || base.felt),
    pinDot: tokens.brassPin || base.pinDot,
    restTop: tokens.whiteKeyTop || base.restTop,
    restMid: tokens.whiteKeyFace || base.restMid,
    restLip: tokens.whiteKeyEdge || base.restLip,
    blackRestTop: tokens.blackKeyTop || base.blackRestTop,
    blackRestMid: tokens.blackKeySide || base.blackRestMid,
    hammerCore: curated ? base.hammerCore : (tokens.activeGlow || base.hammerCore),
  };
}

export function hasBlackAfter(wIdx: number): boolean {
  if (wIdx < 0 || wIdx >= NUM_WHITE_KEYS - 1) return false;
  const mod = wIdx % 7;
  return mod !== 2 && mod !== 6;
}

export function nearestBlackKey(targetWhiteIdx: number): number {
  if (hasBlackAfter(targetWhiteIdx)) return targetWhiteIdx;
  if (hasBlackAfter(targetWhiteIdx - 1)) return targetWhiteIdx - 1;
  if (hasBlackAfter(targetWhiteIdx + 1)) return targetWhiteIdx + 1;
  return -1;
}

export function midiToPianoKey(midi: number): { wIdx: number; isBlack: boolean; xRatio: number } {
  const clamped = Math.max(36, Math.min(95, Math.round(midi)));
  const rel = clamped - 36;
  const oct = Math.floor(rel / 12);
  const pc = rel % 12;
  const wIdx = Math.max(0, Math.min(NUM_WHITE_KEYS - 1, oct * 7 + PC_TO_WHITE_OFFSET[pc]));
  const isBlack = Boolean(PC_IS_BLACK[pc]) && hasBlackAfter(wIdx);
  const xRatio = isBlack ? (wIdx + 1) / NUM_WHITE_KEYS : (wIdx + 0.5) / NUM_WHITE_KEYS;
  return { wIdx, isBlack, xRatio };
}

export function buildHarmonicArpeggioSteps(playheadRatio: number): number[] {
  const targetIdx = Math.max(8, Math.min(NUM_WHITE_KEYS - 1, Math.floor(playheadRatio * NUM_WHITE_KEYS)));
  const steps: number[] = [];
  for (let oct = 0; oct < 5; oct++) {
    for (let s = 0; s < ARPEGGIO_SCALE_OFFSETS.length; s++) {
      const k = 1 + oct * 7 + ARPEGGIO_SCALE_OFFSETS[s];
      if (k >= 1 && k <= targetIdx) steps.push(k);
    }
  }
  if (steps.length === 0 || steps[steps.length - 1] !== targetIdx) steps.push(targetIdx);
  if (steps.length > 12) {
    const sampled: number[] = [];
    for (let i = 0; i < 12; i++) {
      const idx = Math.min(steps.length - 1, Math.round((i / 11) * (steps.length - 1)));
      if (sampled.length === 0 || sampled[sampled.length - 1] !== steps[idx]) sampled.push(steps[idx]);
    }
    return sampled;
  }
  return steps;
}

export function stepHammerAxis(
  lift: Float32Array, vel: Float32Array, press: Float32Array, k: number, dtScale: number, gravity: number, damp: number,
): number {
  if (lift[k] <= 0.006 && Math.abs(vel[k]) <= 0.006) return 0;
  lift[k] += vel[k] * dtScale;
  if (lift[k] >= 1.0) { lift[k] = 1.0; vel[k] = -0.34; } else vel[k] -= gravity;
  const check = press[k] > 0.35 ? 0.20 : 0.0;
  if (lift[k] <= check) { lift[k] = check * damp; vel[k] = 0; }
  if (lift[k] < 0.008 && Math.abs(vel[k]) < 0.008) { lift[k] = 0; vel[k] = 0; return 0; }
  return lift[k];
}

export function exciteGaussianTargets(
  targets: Float32Array, xRatio: number, spread: number, minSpreadSq: number, intensity: number, envCutoff: number, modulate: boolean,
): void {
  const len = targets.length;
  const center = Math.max(0, Math.min(len - 1, xRatio * (len - 1)));
  const invSigma2 = 1.0 / Math.max(minSpreadSq, spread * spread);
  for (let i = 0; i < len; i++) {
    const d = i - center;
    const env = Math.exp(-d * d * invSigma2);
    if (env > envCutoff) {
      const boost = intensity * env * (modulate ? 0.68 + 0.32 * Math.abs(Math.sin(i * 2.17 + center * 0.83)) : 1);
      if (boost > targets[i]) targets[i] = Math.min(1.0, boost);
    }
  }
}
