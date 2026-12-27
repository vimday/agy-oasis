import type { PianoChassisTokens } from '@agy-oasis/theme-engine';
import { DARK_PIANO_PALETTES } from './piano-palettes-dark.js';
import type { PianoPalette } from './types.js';

export { DARK_PIANO_PALETTES };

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

/**
 * Refined architectural frosted keybed palettes:
 * - Light themes (`mist`, `alabaster`, `latte`, `solarized`, `sakura`, `porcelain`, `matcha`, `washi`, `travertine`): frosted trays, satin ivory keys, matte graphite sharps.
 * - Dark themes (`obsidian`, `moss`, `vesper`, `carbon`, `verdigris`, `bordeaux`, `titanium`, ...): smoked anodized trays, low-glare ivory keys, velvety ebony sharps.
 */
export const LIGHT_PIANO_PALETTES: Readonly<Record<string, PianoPalette>> = Object.freeze({
  atelier: {
    chassis: 'rgba(235,234,230,0.90)', cheekTop: 'rgba(243,242,238,0.95)', cheekBot: 'rgba(215,213,208,0.95)',
    rail: 'rgba(65,91,153,0.14)', pinDot: 'rgba(176,148,96,0.78)',
    felt: 'rgba(65,91,153,0.28)', stringLine: '56,64,92',
    restTop: '#FEFCFA', restMid: '#F8F7F4', restBot: '#EFECE8', restLip: '#D2CFC8',
    pressTop: '#DEE2EE', pressMid: '#CFD6E8', pressBot: '#BFC9E0', pressLip: '#9AA7C8',
    sideShadow: '26,28,38',
    blackRestTop: '#2E303A', blackRestMid: '#22242C', blackRestBot: '#181A20', blackCrown: '#3F4250',
    blackPressTop: '#2D4172', blackPressMid: '#37508A', blackPressBot: '#1E2C4F', blackPressCrown: '#415B99',
    hammerShank: 'rgba(128,116,102,0.72)', hammerRim: 'rgba(28,30,40,0.44)', hammerFelt: '#FAF9F6', hammerCore: '#415B99',
    noteInk: '65,91,153',
  },
  folio: {
    chassis: 'rgba(236,232,222,0.90)', cheekTop: 'rgba(245,241,232,0.95)', cheekBot: 'rgba(216,210,198,0.95)',
    rail: 'rgba(126,83,31,0.15)', pinDot: 'rgba(176,142,84,0.82)',
    felt: 'rgba(126,83,31,0.28)', stringLine: '86,70,50',
    restTop: '#FFFCF6', restMid: '#F9F5EC', restBot: '#EFEAE0', restLip: '#D5CFC2',
    pressTop: '#ECE3D4', pressMid: '#E0D3BE', pressBot: '#D2C2A8', pressLip: '#B49F80',
    sideShadow: '38,32,24',
    blackRestTop: '#332E28', blackRestMid: '#26221E', blackRestBot: '#1B1815', blackCrown: '#453F37',
    blackPressTop: '#5E411C', blackPressMid: '#704D21', blackPressBot: '#3E2B12', blackPressCrown: '#7E531F',
    hammerShank: 'rgba(136,114,84,0.74)', hammerRim: 'rgba(36,30,22,0.44)', hammerFelt: '#FCF9F2', hammerCore: '#7E531F',
    noteInk: '126,83,31',
  },
  inkslate: {
    chassis: 'rgba(232,237,241,0.92)', cheekTop: 'rgba(241,245,248,0.96)', cheekBot: 'rgba(210,219,228,0.96)',
    rail: 'rgba(0,106,116,0.16)', pinDot: 'rgba(124,58,237,0.72)',
    felt: 'rgba(0,106,116,0.28)', stringLine: '42,68,84',
    restTop: '#FDFEFF', restMid: '#F6FAFC', restBot: '#EBF1F6', restLip: '#C7D3DE',
    pressTop: '#D4EAEF', pressMid: '#C0E0E8', pressBot: '#ABD5E0', pressLip: '#7FB4C4',
    sideShadow: '20,34,46',
    blackRestTop: '#24313E', blackRestMid: '#19232D', blackRestBot: '#10171F', blackCrown: '#344658',
    blackPressTop: '#0E5E6F', blackPressMid: '#006A74', blackPressBot: '#093E4A', blackPressCrown: '#0891B2',
    hammerShank: 'rgba(100,118,136,0.72)', hammerRim: 'rgba(20,34,46,0.44)', hammerFelt: '#F8FBFD', hammerCore: '#006A74',
    noteInk: '0,106,116',
  },
  mist: {
    chassis: 'rgba(232,227,218,0.86)', cheekTop: 'rgba(220,214,204,0.92)', cheekBot: 'rgba(196,190,179,0.92)',
    rail: 'rgba(42,34,24,0.10)', pinDot: 'rgba(182,150,92,0.72)',
    felt: 'rgba(148,72,68,0.28)', stringLine: '62,56,48',
    restTop: '#FCFBF8', restMid: '#F8F5EF', restBot: '#F3EFE7', restLip: '#DDD7CC',
    pressTop: '#E2DDD4', pressMid: '#D4CEC3', pressBot: '#C9C2B6', pressLip: '#B5AEA1',
    sideShadow: '42,34,24',
    blackRestTop: '#3C3936', blackRestMid: '#312E2B', blackRestBot: '#262422', blackCrown: '#46423E',
    blackPressTop: '#56524D', blackPressMid: '#484440', blackPressBot: '#35322F', blackPressCrown: '#635F5A',
    hammerShank: 'rgba(128,108,86,0.68)', hammerRim: 'rgba(48,42,36,0.42)', hammerFelt: '#F8F5EE', hammerCore: '#9A4A48',
    noteInk: '62,56,48',
  },
  alabaster: {
    chassis: 'rgba(236,229,217,0.88)', cheekTop: 'rgba(222,212,196,0.94)', cheekBot: 'rgba(198,187,170,0.94)',
    rail: 'rgba(54,42,28,0.11)', pinDot: 'rgba(186,148,84,0.76)',
    felt: 'rgba(148,72,68,0.30)', stringLine: '84,66,46',
    restTop: '#FDFBF7', restMid: '#F9F4EA', restBot: '#F2EBD9', restLip: '#D9CEBC',
    pressTop: '#E3DACB', pressMid: '#D4C9B8', pressBot: '#C7BBA9', pressLip: '#B2A592',
    sideShadow: '52,40,26',
    blackRestTop: '#3F3A35', blackRestMid: '#332E29', blackRestBot: '#27231F', blackCrown: '#4A443E',
    blackPressTop: '#595149', blackPressMid: '#4A433C', blackPressBot: '#36312C', blackPressCrown: '#685F56',
    hammerShank: 'rgba(132,102,72,0.70)', hammerRim: 'rgba(54,42,28,0.44)', hammerFelt: '#FAF6EE', hammerCore: '#9A4844',
    noteInk: '84,66,46',
  },
  latte: {
    chassis: 'rgba(230,233,239,0.88)', cheekTop: 'rgba(220,224,232,0.94)', cheekBot: 'rgba(196,201,214,0.94)',
    rail: 'rgba(76,79,105,0.11)', pinDot: 'rgba(136,57,239,0.72)',
    felt: 'rgba(136,57,239,0.28)', stringLine: '76,79,105',
    restTop: '#FAFBFD', restMid: '#F3F5FA', restBot: '#EAEFF6', restLip: '#CCD2E0',
    pressTop: '#DCE1EC', pressMid: '#CDD4E3', pressBot: '#C0C8DA', pressLip: '#A8B1C7',
    sideShadow: '56,58,82',
    blackRestTop: '#3E4158', blackRestMid: '#313448', blackRestBot: '#252738', blackCrown: '#4B4F6B',
    blackPressTop: '#5B4E7A', blackPressMid: '#4C4068', blackPressBot: '#362D4D', blackPressCrown: '#8839EF',
    hammerShank: 'rgba(124,112,152,0.70)', hammerRim: 'rgba(56,58,82,0.44)', hammerFelt: '#F6F7FB', hammerCore: '#8839EF',
    noteInk: '76,79,105',
  },
  solarized: {
    chassis: 'rgba(238,232,213,0.90)', cheekTop: 'rgba(228,221,199,0.95)', cheekBot: 'rgba(206,198,174,0.95)',
    rail: 'rgba(101,123,131,0.13)', pinDot: 'rgba(38,139,210,0.76)',
    felt: 'rgba(38,139,210,0.28)', stringLine: '88,110,117',
    restTop: '#FEF9EC', restMid: '#FDF6E3', restBot: '#F5EDD6', restLip: '#D8CEB2',
    pressTop: '#E6DEC4', pressMid: '#D8CFB2', pressBot: '#CBC1A2', pressLip: '#B5AA89',
    sideShadow: '72,66,46',
    blackRestTop: '#2E434A', blackRestMid: '#21353B', blackRestBot: '#16272C', blackCrown: '#3A535C',
    blackPressTop: '#265B7A', blackPressMid: '#1E4C68', blackPressBot: '#14354A', blackPressCrown: '#268BD2',
    hammerShank: 'rgba(147,161,161,0.74)', hammerRim: 'rgba(7,54,66,0.46)', hammerFelt: '#FDF6E3', hammerCore: '#268BD2',
    noteInk: '88,110,117',
  },
  sakura: {
    chassis: 'rgba(246,235,239,0.92)', cheekTop: 'rgba(252,244,247,0.96)', cheekBot: 'rgba(232,216,222,0.96)',
    rail: 'rgba(200,75,120,0.18)', pinDot: 'rgba(186,138,76,0.84)',
    felt: 'rgba(204,72,118,0.34)', stringLine: '204,72,118',
    restTop: '#FFFDFD', restMid: '#FDF7F9', restBot: '#F7EBF0', restLip: '#CDB4BE',
    pressTop: '#ECCCD8', pressMid: '#E3BCCB', pressBot: '#D6A8BA', pressLip: '#A8798C',
    sideShadow: '88,42,60',
    blackRestTop: '#4A2B38', blackRestMid: '#3C202C', blackRestBot: '#2A141E', blackCrown: '#683F50',
    blackPressTop: '#963A5E', blackPressMid: '#B54872', blackPressBot: '#5E2038', blackPressCrown: '#F8BBD0',
    hammerShank: 'rgba(186,120,136,0.68)', hammerRim: 'rgba(74,43,56,0.68)', hammerFelt: '#FFF8FA', hammerCore: '#D64B7B',
    noteInk: '188,58,104',
  },
  porcelain: {
    chassis: 'rgba(232,236,243,0.90)', cheekTop: 'rgba(241,244,249,0.95)', cheekBot: 'rgba(208,214,225,0.95)',
    rail: 'rgba(42,68,148,0.14)', pinDot: 'rgba(47,85,212,0.80)',
    felt: 'rgba(47,85,212,0.28)', stringLine: '56,70,104',
    restTop: '#FCFDFF', restMid: '#F4F7FC', restBot: '#E9EEF6', restLip: '#C6CFE0',
    pressTop: '#D6E0F2', pressMid: '#C5D3EC', pressBot: '#B5C6E5', pressLip: '#94A9CE',
    sideShadow: '36,48,78',
    blackRestTop: '#2E3548', blackRestMid: '#222838', blackRestBot: '#171C28', blackCrown: '#3E4760',
    blackPressTop: '#2B479E', blackPressMid: '#3658C0', blackPressBot: '#1E3372', blackPressCrown: '#5B82F6',
    hammerShank: 'rgba(104,122,162,0.72)', hammerRim: 'rgba(34,42,64,0.48)', hammerFelt: '#F7F9FD', hammerCore: '#2F55D4',
    noteInk: '47,85,212',
  },
  matcha: {
    chassis: 'rgba(227,234,222,0.90)', cheekTop: 'rgba(236,241,231,0.95)', cheekBot: 'rgba(202,213,195,0.95)',
    rail: 'rgba(45,98,68,0.14)', pinDot: 'rgba(176,146,84,0.80)',
    felt: 'rgba(46,112,74,0.30)', stringLine: '58,84,66',
    restTop: '#FAFDF7', restMid: '#F3F8EE', restBot: '#E8F0E1', restLip: '#C5D3BC',
    pressTop: '#D5E3CE', pressMid: '#C4D7BC', pressBot: '#B4CBA9', pressLip: '#94B089',
    sideShadow: '38,58,42',
    blackRestTop: '#2E3C32', blackRestMid: '#222E25', blackRestBot: '#172119', blackCrown: '#3E5043',
    blackPressTop: '#2B5E42', blackPressMid: '#367653', blackPressBot: '#1E4430', blackPressCrown: '#4FA876',
    hammerShank: 'rgba(114,132,102,0.72)', hammerRim: 'rgba(38,56,42,0.48)', hammerFelt: '#F6FAF2', hammerCore: '#2F744E',
    noteInk: '47,116,78',
  },
  washi: {
    chassis: 'rgba(236,233,230,0.90)', cheekTop: 'rgba(244,241,238,0.95)', cheekBot: 'rgba(214,209,204,0.95)',
    rail: 'rgba(170,30,34,0.14)', pinDot: 'rgba(170,30,34,0.78)',
    felt: 'rgba(170,30,34,0.32)', stringLine: '62,54,50',
    restTop: '#FEFDFB', restMid: '#F8F6F2', restBot: '#EFECE6', restLip: '#CFCAC2',
    pressTop: '#E6D6D4', pressMid: '#DABEC0', pressBot: '#CEACAE', pressLip: '#AC888A',
    sideShadow: '46,38,34',
    blackRestTop: '#2A2726', blackRestMid: '#201E1D', blackRestBot: '#161414', blackCrown: '#3B3735',
    blackPressTop: '#7E181B', blackPressMid: '#961B1F', blackPressBot: '#5A1012', blackPressCrown: '#AA1E22',
    hammerShank: 'rgba(130,114,104,0.72)', hammerRim: 'rgba(42,39,38,0.48)', hammerFelt: '#FAF8F4', hammerCore: '#AA1E22',
    noteInk: '170,30,34',
  },
  travertine: {
    chassis: 'rgba(226,224,217,0.92)', cheekTop: 'rgba(235,233,226,0.96)', cheekBot: 'rgba(202,199,190,0.96)',
    rail: 'rgba(133,79,0,0.14)', pinDot: 'rgba(164,104,16,0.82)',
    felt: 'rgba(133,79,0,0.30)', stringLine: '74,68,58',
    restTop: '#FBF9F4', restMid: '#F3F0E8', restBot: '#E8E4D9', restLip: '#C7C2B4',
    pressTop: '#E1D8C6', pressMid: '#D4C8B2', pressBot: '#C6B89E', pressLip: '#A6977C',
    sideShadow: '50,48,44',
    blackRestTop: '#32302C', blackRestMid: '#262421', blackRestBot: '#1B1917', blackCrown: '#43403A',
    blackPressTop: '#633B00', blackPressMid: '#784700', blackPressBot: '#462900', blackPressCrown: '#854F00',
    hammerShank: 'rgba(134,116,90,0.72)', hammerRim: 'rgba(50,48,44,0.48)', hammerFelt: '#F6F3EC', hammerCore: '#854F00',
    noteInk: '133,79,0',
  },
});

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
