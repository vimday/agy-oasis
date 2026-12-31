/**
 * Melody Hop (`melodyhop`) Types, Music Helpers & Theme-Harmonized Painterly Palette.
 * Derives a cohesive 10-channel atmospheric palette from the active theme's accent hex
 * and light/dark polarity, cached per (accentHex, isDark) for zero per-frame allocation.
 */

export const MELODYHOP_HEIGHT = 42;
export const PHRASE_LENGTH = 8;
export const PENTATONIC_CLICK_MIDI = [62, 64, 66, 69, 71, 74, 76, 78, 81] as const;
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const;

export type MelodyHopAction = 'hop' | 'chime' | 'glide' | 'catch';
export type MelodyStoneKind = 'note' | 'chord' | 'lantern' | 'phrase';
export type MelodyTone = 'accent' | 'harmony' | 'warm' | 'blossom' | 'soft';

export interface MelodyNoteStone {
  x: number; pitchY: number; midi: number; kind: MelodyStoneKind; tag: string;
  collected: boolean; bloom: number; pluck: number; radius: number;
}
export interface MelodyRipple { x: number; y: number; age: number; maxAgeMs: number; maxR: number; tone: MelodyTone; }
export interface MelodyFloatGlyph { x: number; y: number; vy: number; vx: number; age: number; maxAgeMs: number; glyph: '♪' | '♫' | '✦'; tone: MelodyTone; }
export interface MelodyTrailDot { x: number; y: number; alpha: number; r: number; }
export interface MelodySparkle { x: number; y: number; vx: number; vy: number; age: number; maxAgeMs: number; size: number; tone: MelodyTone; }
export interface MelodyStarNode { x: number; y: number; alpha: number; midi: number; }
export interface MelodyBlossom { x: number; height: number; petals: 4 | 5; grow: number; tone: 'accent' | 'warm' | 'blossom'; sway: number; }
export interface MelodyPointerResult { action: MelodyHopAction; midi: number; bonusMidi?: number; xRatio: number; caughtStone: boolean; }

export interface MelodyHopState {
  readonly speed: number; readonly energy: number; readonly notesPlayed: number; readonly streak: number;
  readonly phrasesCompleted: number; readonly phraseProgress: number; readonly harmonyTier: 0 | 1 | 2 | 3;
  readonly phraseFlash: number; readonly smile: number; readonly twirl: number; readonly backStep: number;
  readonly hopperX: number; readonly hopY: number; readonly squash: number; readonly tilt: number;
  readonly wavePhase: number; readonly hillsPhase: number; readonly glissando: number;
  readonly lastMidi: number; readonly lastNoteLabel: string;
  readonly aiWorking: boolean; readonly aiTag: string;
  readonly stones: readonly MelodyNoteStone[]; readonly ripples: readonly MelodyRipple[];
  readonly glyphs: readonly MelodyFloatGlyph[]; readonly trail: readonly MelodyTrailDot[];
  readonly sparkles: readonly MelodySparkle[]; readonly constellation: readonly MelodyStarNode[];
  readonly blossoms: readonly MelodyBlossom[];
  readonly lastAction: MelodyHopAction | 'note' | 'send' | 'lantern' | null;
}

export interface MelodyHopPalette {
  readonly accent: string; readonly harmony: string; readonly warm: string; readonly blossom: string;
  readonly staff: string; readonly hillFar: string; readonly hillNear: string;
  readonly core: string; readonly glowCore: string; readonly specular: string; readonly ink: string; readonly eye: string; readonly hud: string;
}

export const rgbaRgb = (rgb: string, a: number): string => `rgba(${rgb},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
export const pushCap = <T>(arr: T[], max: number, item: T): void => { if (arr.length >= max) arr.shift(); arr.push(item); };

export function formatMidiNoteLabel(midi: number): string {
  const c = Math.max(24, Math.min(108, Math.round(midi)));
  return `${NOTE_NAMES[c % 12]}${Math.floor(c / 12) - 1}`;
}

export function midiToPitchHeight(midi: number): number {
  return 4.5 + Math.max(0, Math.min(1, (midi - 46) / 38)) * 19.5;
}

export function inferLanternTag(mood?: string, caption?: string): string {
  const m = (mood ?? '').toLowerCase(), c = (caption ?? '').toLowerCase();
  if (m === 'error') return 'FIX';
  if (/(read|search|grep|find|list|inspect|fetch|view|glob)/.test(c)) return 'READ';
  if (/(edit|write|patch|create|update|fix|refactor|format)/.test(c)) return 'EDIT';
  if (/(run|exec|bash|shell|cmd|test|build|npm|git|tool)/.test(c)) return 'RUN';
  if (m === 'reading' || m === 'searching') return 'READ';
  if (m === 'composing') return 'EDIT';
  return m === 'happy' || m === 'done' ? 'OK' : 'FLOW';
}

type Rgb = [number, number, number];
const CACHE = new Map<string, MelodyHopPalette>();

function parseHex(hex?: string): Rgb | null {
  const m = hex ? /^#?([0-9a-f]{6})$/i.exec(hex.trim()) : null;
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl([r0, g0, b0]: Rgb): [number, number, number] {
  const r = r0 / 255, g = g0 / 255, b = b0 / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2, d = max - min;
  if (d === 0) return [168, 0.45, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return [h, s, l];
}

function hslToStr(hDeg: number, sIn: number, lIn: number): string {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, sIn)), l = Math.max(0, Math.min(1, lIn));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const seg: Rgb =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] :
    h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `${Math.round((seg[0] + m) * 255)},${Math.round((seg[1] + m) * 255)},${Math.round((seg[2] + m) * 255)}`;
}

export function resolveMelodyHopPalette(isDark: boolean, accentHex?: string): MelodyHopPalette {
  const key = `${(accentHex ?? '').trim().toLowerCase()}|${isDark ? 1 : 0}`;
  const cached = CACHE.get(key);
  if (cached) return cached;

  const rgb = parseHex(accentHex);
  const [h0, s0] = rgb ? rgbToHsl(rgb) : [206, 0.50, 0.58];
  const sat = Math.max(0.28, Math.min(0.84, s0 || 0.50));

  const pal: MelodyHopPalette = isDark
    ? {
        accent: hslToStr(h0, Math.min(0.88, sat * 1.08), 0.72),
        harmony: hslToStr(h0 + 44, Math.min(0.84, sat * 0.96), 0.74),
        warm: '254,224,148',
        blossom: hslToStr(h0 - 42, Math.min(0.86, sat * 1.02), 0.77),
        staff: hslToStr(h0 + 18, Math.min(0.45, sat * 0.65), 0.78),
        hillFar: hslToStr(h0 + 28, Math.min(0.42, sat * 0.6), 0.58),
        hillNear: hslToStr(h0 - 10, Math.min(0.46, sat * 0.68), 0.48),
        core: '253,253,255', glowCore: '253,253,255', specular: '253,253,255', ink: '248,250,255', eye: '22,30,44', hud: hslToStr(h0 + 10, 0.34, 0.88),
      }
    : {
        accent: hslToStr(h0, Math.min(0.76, sat * 0.96), 0.30),
        harmony: hslToStr(h0 + 42, Math.min(0.70, sat * 0.88), 0.32),
        warm: '166,92,16',
        blossom: hslToStr(h0 - 40, Math.min(0.68, sat * 0.88), 0.35),
        staff: hslToStr(h0 + 16, Math.min(0.36, sat * 0.56), 0.36),
        hillFar: hslToStr(h0 + 26, Math.min(0.32, sat * 0.50), 0.44),
        hillNear: hslToStr(h0 - 8, Math.min(0.36, sat * 0.56), 0.34),
        core: '255,253,248', glowCore: '255,250,236', specular: hslToStr(h0, Math.min(0.68, sat * 0.85), 0.22), ink: '26,33,46', eye: '24,34,46', hud: hslToStr(h0 + 6, 0.34, 0.20),
      };

  if (CACHE.size > 48) CACHE.clear();
  CACHE.set(key, pal);
  return pal;
}
