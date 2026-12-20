import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import { midiToPianoKey, pianoPaletteFromThemeTokens, type PianoPalette, type VisualizerPulseEvent } from '@agy-oasis/sensory-engine';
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
