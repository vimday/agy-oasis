import type { OasisMessageKey } from '@agy-oasis/i18n';
import { parseHexColor, type GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import { MELODY_TRACK_IDS, MELODY_TRACKS, hasVisualizerBundle, midiToPianoKey, pianoPaletteFromThemeTokens, type PianoPalette, type VisualizerPulseEvent } from '@agy-oasis/sensory-engine';
import { resolveSidecarUrl } from '../sidecar-url.js';
import type { AcousticVoice, HarmonicScaleId, PianoMelodyTrack, PianoMode } from '../types.js';

export const PIANO_VOICES: ReadonlyArray<{ id: AcousticVoice; key: OasisMessageKey }> = [
  { id: 'off', key: 'oasis.stage.silent' },
  { id: 'felt', key: 'oasis.audio.feltPiano' },
  { id: 'kalimba', key: 'oasis.audio.kalimba' },
  { id: 'tactile', key: 'oasis.audio.tactile' },
  { id: 'rain', key: 'oasis.audio.softRain' },
  { id: 'grand', key: 'oasis.audio.coreAudio' },
];

export const PIANO_SCALES: readonly HarmonicScaleId[] = [
  'Dmaj9', 'F#m9', 'Cmaj9', 'Am9', 'pentatonic', 'chromatic',
];

export const PIANO_MODES: ReadonlyArray<{ id: PianoMode; key: OasisMessageKey }> = [
  { id: 'band', key: 'oasis.stage.band' },
  { id: 'melodyhop', key: 'oasis.stage.melodyhop' },
  { id: 'pendulum', key: 'oasis.stage.pendulum' },
  { id: 'chladni', key: 'oasis.stage.chladni' },
  { id: 'origami', key: 'oasis.stage.origami' },
  { id: 'caustic', key: 'oasis.stage.caustic' },
  { id: 'kintsugi', key: 'oasis.stage.kintsugi' },
  { id: 'murmur', key: 'oasis.stage.murmur' },
  { id: 'celestial', key: 'oasis.stage.celestial' },
  { id: 'koi', key: 'oasis.stage.koi' },
  { id: 'arcade', key: 'oasis.stage.arcade' },
  { id: 'ferro', key: 'oasis.stage.ferro' },
  { id: 'duel', key: 'oasis.stage.duel' },
  { id: 'cyberrun', key: 'oasis.stage.cyberrun' },
  { id: 'piano', key: 'oasis.stage.piano' },
  { id: 'spacewalk', key: 'oasis.stage.spacewalk' },
  { id: 'cyberpunk', key: 'oasis.stage.cyberpunk' },
  { id: 'spectrum', key: 'oasis.stage.spectrum' },
  { id: 'pulse', key: 'oasis.stage.horizonPulse' },
  { id: 'off', key: 'oasis.state.off' },
];

export const MELODY_TRACK_KEYS = Object.fromEntries(
  MELODY_TRACK_IDS.map((id) => [id, { key: MELODY_TRACKS[id].i18nKey }]),
) as Record<PianoMelodyTrack, { key: OasisMessageKey }>;

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export function noteName(midi: number): string {
  return NOTES[midi % 12] + (Math.floor(midi / 12) - 1);
}

export const COMPACT_KEYS = Array.from({ length: 14 }, (_, i) => {
  const midi = 60 + 12 * Math.floor(i / 7) + [0, 2, 4, 5, 7, 9, 11][i % 7];
  return { midi, note: noteName(midi) };
});

// A piano key always plays its printed note. Only the typing map uses the chosen scale.
export function pianoKeyPulse(midi: number, intensity = 0.92): VisualizerPulseEvent {
  const { xRatio, isBlack } = midiToPianoKey(midi);
  return {
    kind: 'key', midi, xRatio, isBlack, intensity, bypassQuantize: true,
    notes: [{ midi, durationMs: 480, vel: intensity * 0.8 }],
  };
}

export function buildPlaygroundPianoPalette(tokens: GeneratedThemeTokens, isDark: boolean): PianoPalette {
  const base = pianoPaletteFromThemeTokens(tokens.piano, isDark);
  if (!isDark) return { ...base, pressTop: tokens.accent.primary, pressMid: tokens.accent.primary };
  const s0Rgb = parseHexColor(tokens.surfaces.s0);
  return {
    ...base,
    chassis: tokens.piano.woodFrame || tokens.surfaces.s0,
    restTop: tokens.piano.whiteKeyTop,
    restMid: tokens.piano.whiteKeyFace,
    restBot: tokens.piano.whiteKeyFace,
    restLip: tokens.piano.whiteKeyEdge,
    sideShadow: `${Math.max(4, Math.round(s0Rgb.r * 0.55))},${Math.max(4, Math.round(s0Rgb.g * 0.55))},${Math.max(4, Math.round(s0Rgb.b * 0.55))}`,
    pressTop: tokens.accent.primary,
    pressMid: tokens.accent.primary,
  };
}

export function ensureStudioVisualizersScript(onReady: () => void): (() => void) | undefined {
  if (typeof document === 'undefined' || typeof window === 'undefined') return undefined;
  if (hasVisualizerBundle()) { onReady(); return undefined; }
  const resolved = resolveSidecarUrl('/studio-visualizers.js');
  const proto = window.location?.protocol ?? '';
  if (!/^https?:\/\//i.test(resolved) && !/^https?:$/i.test(proto)) return undefined;
  let alive = true;
  const fire = () => { if (alive) onReady(); };
  const existing = document.querySelector<HTMLScriptElement>('script[data-oasis-viz="1"]');
  if (existing) {
    if (existing.dataset.oasisLoaded === '1') { fire(); return undefined; }
    existing.addEventListener('load', fire, { once: true });
    return () => { alive = false; existing.removeEventListener('load', fire); };
  }
  const el = document.createElement('script');
  el.dataset.oasisViz = '1';
  el.src = resolved;
  el.async = true;
  el.addEventListener('load', () => { el.dataset.oasisLoaded = '1'; }, { once: true });
  el.addEventListener('error', () => { el.remove(); }, { once: true });
  el.addEventListener('load', fire, { once: true });
  document.head?.appendChild(el);
  return () => { alive = false; el.removeEventListener('load', fire); };
}
