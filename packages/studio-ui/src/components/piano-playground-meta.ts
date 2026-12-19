import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import { pianoPaletteFromThemeTokens, type PianoPalette } from '@agy-oasis/sensory-engine';
import type { AcousticVoice, HarmonicScaleId, PianoMelodyTrack, PianoMode } from '../types.js';

export const PIANO_VOICES: ReadonlyArray<{ id: AcousticVoice; key: OasisMessageKey; fallback: string }> = [
  { id: 'off', key: 'oasis.stage.silent', fallback: 'Silent' },
  { id: 'felt', key: 'oasis.audio.feltPiano', fallback: 'Felt' },
  { id: 'kalimba', key: 'oasis.audio.kalimba', fallback: 'Kalimba' },
  { id: 'tactile', key: 'oasis.audio.tactile', fallback: 'Tactile' },
  { id: 'rain', key: 'oasis.audio.softRain', fallback: 'Rain' },
  { id: 'grand', key: 'oasis.audio.coreAudio', fallback: 'Grand' },
];

export const PIANO_SCALES: readonly HarmonicScaleId[] = [
  'Dmaj9', 'F#m9', 'Cmaj9', 'Am9', 'pentatonic', 'chromatic',
];

export const PIANO_MODES: ReadonlyArray<{ id: PianoMode; key: OasisMessageKey; fallback: string }> = [
  { id: 'piano', key: 'oasis.stage.piano', fallback: 'Piano' },
  { id: 'spacewalk', key: 'oasis.stage.spacewalk', fallback: 'Spacewalk' },
  { id: 'cyberpunk', key: 'oasis.stage.cyberpunk', fallback: 'Cyberpunk' },
  { id: 'spectrum', key: 'oasis.stage.spectrum', fallback: 'Spectrum' },
  { id: 'pulse', key: 'oasis.stage.horizonPulse', fallback: 'Pulse' },
  { id: 'off', key: 'oasis.state.off', fallback: 'Off' },
];

export const MELODY_TRACK_KEYS: Readonly<Record<PianoMelodyTrack, { key: OasisMessageKey; fallback: string }>> = {
  nocturne: { key: 'oasis.piano.track.nocturne', fallback: 'Chopin — Nocturne Op. 9 No. 2' },
  antigravity: { key: 'oasis.piano.track.antigravity', fallback: 'Antigravity — Zero-G Drift' },
  'clair-de-lune': { key: 'oasis.piano.track.clairDeLune', fallback: 'Debussy — Clair de Lune' },
  gymnopedie: { key: 'oasis.piano.track.gymnopedie', fallback: 'Satie — Gymnopédie No. 1' },
  canon: { key: 'oasis.piano.track.canon', fallback: 'Pachelbel — Canon in D' },
  'fur-elise': { key: 'oasis.piano.track.furElise', fallback: 'Beethoven — Für Elise' },
  moonlight: { key: 'oasis.piano.track.moonlight', fallback: 'Beethoven — Moonlight Sonata' },
  minuet: { key: 'oasis.piano.track.minuet', fallback: 'Bach — Minuet in G' },
  'prelude-c': { key: 'oasis.piano.track.preludeC', fallback: 'Bach — Prelude in C Major' },
  gnossienne: { key: 'oasis.piano.track.gnossienne', fallback: 'Satie — Gnossienne No. 1' },
};

export const COMPACT_KEYS: ReadonlyArray<{ note: string; midi: number; xRatio: number }> = [
  { note: 'C4', midi: 60, xRatio: 0.41 }, { note: 'D4', midi: 62, xRatio: 0.44 },
  { note: 'E4', midi: 64, xRatio: 0.47 }, { note: 'F4', midi: 65, xRatio: 0.50 },
  { note: 'G4', midi: 67, xRatio: 0.53 }, { note: 'A4', midi: 69, xRatio: 0.56 },
  { note: 'B4', midi: 71, xRatio: 0.59 }, { note: 'C5', midi: 72, xRatio: 0.61 },
  { note: 'D5', midi: 74, xRatio: 0.64 }, { note: 'E5', midi: 76, xRatio: 0.67 },
  { note: 'F5', midi: 77, xRatio: 0.70 }, { note: 'G5', midi: 79, xRatio: 0.73 },
  { note: 'A5', midi: 81, xRatio: 0.76 }, { note: 'B5', midi: 83, xRatio: 0.79 },
];

export function buildPlaygroundPianoPalette(tokens: GeneratedThemeTokens, isDark: boolean): PianoPalette {
  const base = pianoPaletteFromThemeTokens(tokens.piano, isDark);
  if (!isDark) return base;
  return {
    ...base,
    chassis: '#13161f',
    restTop: '#eef1f7',
    restMid: '#e1e6f0',
    restBot: '#cdd4e2',
    restLip: '#9aa4b8',
    sideShadow: '10,14,24',
    pressTop: tokens.accent.primary,
    pressMid: tokens.accent.primary,
  };
}
