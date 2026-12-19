import { midiToPianoKey } from './piano-palettes.js';
import { REPERTOIRE_PART_A, type MelodyStep, type MelodyTrackDef } from './piano-repertoire-a.js';
import { REPERTOIRE_PART_B } from './piano-repertoire-b.js';
import { REPERTOIRE_PART_C } from './piano-repertoire-c.js';
import type { MelodyChordNote, PianoMelodyLoopMode, PianoMelodyTrack, VisualizerPulseEvent } from './types.js';

export type { MelodyStep, MelodyTrackDef };

export interface MelodyProgress {
  step: number;
  total: number;
  trackId: PianoMelodyTrack;
  trackIndex: number;
  trackCount: number;
  loopMode: PianoMelodyLoopMode;
}

export const MELODY_IDLE_RESET_MS = 8000;

export const MELODY_TRACK_IDS: readonly PianoMelodyTrack[] = Object.freeze([
  'nocturne',
  'antigravity',
  'clair-de-lune',
  'gymnopedie',
  'canon',
  'fur-elise',
  'moonlight',
  'minuet',
  'prelude-c',
  'gnossienne',
]);

export const MELODY_TRACKS: Readonly<Record<PianoMelodyTrack, MelodyTrackDef>> = Object.freeze({
  ...REPERTOIRE_PART_A,
  ...REPERTOIRE_PART_B,
  ...REPERTOIRE_PART_C,
});

function buildStepPulse(
  step: MelodyStep,
  kind: 'melodyStep' | 'melodyPreview',
): VisualizerPulseEvent {
  const sorted = [...step.n].sort((a, b) => a - b);
  const rollMs = Math.max(0, step.r ?? 0);
  const durMs = Math.max(160, step.d ?? 720);
  const lastIdx = Math.max(0, sorted.length - 1);
  const notes: MelodyChordNote[] = sorted.map((midi, i) => ({
    midi,
    vel: Number((step.v * (i === lastIdx ? 1.0 : 0.86)).toFixed(3)),
    delayMs: i * rollMs,
    durationMs: durMs,
  }));
  const topMidi = sorted[lastIdx] ?? 60;
  const pos = midiToPianoKey(topMidi);
  return {
    kind,
    notes,
    midi: topMidi,
    xRatio: pos.xRatio,
    isBlack: pos.isBlack,
    intensity: step.v,
    special: null,
    bypassQuantize: true,
  };
}

/**
 * Key-independent expressive Masterpiece Melody Sequencer.
 * Every typing keystroke advances through authentic piano arrangements, loops cleanly,
 * auto-resets after >8s idle back to step 0 (opening hook), and supports non-advancing
 * soft tonic-bass Backspace taps + cancellable live track previews.
 */
export class MelodySequencer {
  private trackId: PianoMelodyTrack;
  private loopMode: PianoMelodyLoopMode = 'repeat';
  private cursor = 0;
  private lastStepAt = 0;
  private onTrackAdvance: ((nextTrack: PianoMelodyTrack) => void) | null = null;
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private previewActive = false;

  constructor(initialTrack: PianoMelodyTrack = 'nocturne', initialLoopMode: PianoMelodyLoopMode = 'repeat') {
    this.trackId = MELODY_TRACKS[initialTrack] ? initialTrack : 'nocturne';
    this.loopMode = initialLoopMode === 'queue' ? 'queue' : 'repeat';
  }

  getTrack(): PianoMelodyTrack {
    return this.trackId;
  }

  getLoopMode(): PianoMelodyLoopMode {
    return this.loopMode;
  }

  setLoopMode(mode: PianoMelodyLoopMode): void {
    this.loopMode = mode === 'queue' ? 'queue' : 'repeat';
  }

  setOnTrackAdvance(cb: ((nextTrack: PianoMelodyTrack) => void) | null): void {
    this.onTrackAdvance = cb;
  }

  getCursor(): number {
    return this.cursor;
  }

  getProgress(): MelodyProgress {
    const track = MELODY_TRACKS[this.trackId] ?? MELODY_TRACKS.nocturne;
    const idx = Math.max(0, MELODY_TRACK_IDS.indexOf(this.trackId));
    return {
      step: this.cursor,
      total: track.steps.length,
      trackId: this.trackId,
      trackIndex: idx,
      trackCount: MELODY_TRACK_IDS.length,
      loopMode: this.loopMode,
    };
  }

  isPreviewing(): boolean {
    return this.previewActive;
  }

  setTrack(id: PianoMelodyTrack): void {
    const valid: PianoMelodyTrack = MELODY_TRACKS[id] ? id : 'nocturne';
    if (valid === this.trackId) return;
    this.trackId = valid;
    this.cursor = 0;
    this.lastStepAt = 0;
  }

  reset(): void {
    this.cursor = 0;
    this.lastStepAt = 0;
  }

  nextStep(nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): VisualizerPulseEvent {
    const track = MELODY_TRACKS[this.trackId];
    if (this.lastStepAt > 0 && nowMs - this.lastStepAt > MELODY_IDLE_RESET_MS) {
      this.cursor = 0;
    }
    this.lastStepAt = nowMs;
    const step = track.steps[this.cursor % track.steps.length];
    const nextCursor = this.cursor + 1;
    if (nextCursor >= track.steps.length) {
      this.cursor = 0;
      if (this.loopMode === 'queue') {
        const curIdx = Math.max(0, MELODY_TRACK_IDS.indexOf(this.trackId));
        const nextTrack = MELODY_TRACK_IDS[(curIdx + 1) % MELODY_TRACK_IDS.length];
        this.trackId = nextTrack;
        this.onTrackAdvance?.(nextTrack);
      }
    } else {
      this.cursor = nextCursor;
    }
    return buildStepPulse(step, 'melodyStep');
  }

  backspacePulse(): VisualizerPulseEvent {
    const bass = MELODY_TRACKS[this.trackId].tonicBassMidi;
    const pos = midiToPianoKey(bass);
    return {
      kind: 'melodyStep',
      notes: [{ midi: bass, vel: 0.24, delayMs: 0, durationMs: 180 }],
      midi: bass,
      xRatio: pos.xRatio,
      isBlack: pos.isBlack,
      intensity: 0.24,
      special: 'backspace',
      bypassQuantize: true,
    };
  }

  previewTrack(
    id: PianoMelodyTrack,
    onStep: (evt: VisualizerPulseEvent) => void,
    onDone?: () => void,
  ): void {
    this.stopPreview();
    const track = MELODY_TRACKS[id] ?? MELODY_TRACKS.nocturne;
    const count = Math.min(track.previewStepCount, track.steps.length);
    if (count <= 0) {
      onDone?.();
      return;
    }
    this.previewActive = true;
    let idx = 0;

    const emitNext = () => {
      if (!this.previewActive) return;
      const step = track.steps[idx];
      onStep(buildStepPulse(step, 'melodyPreview'));
      idx += 1;
      if (idx >= count) {
        this.previewTimer = setTimeout(() => {
          this.previewTimer = null;
          this.previewActive = false;
          onDone?.();
        }, Math.max(160, step.g ?? 260));
        return;
      }
      this.previewTimer = setTimeout(emitNext, Math.max(120, step.g ?? 260));
    };

    emitNext();
  }

  stopPreview(): void {
    this.previewActive = false;
    if (this.previewTimer !== null) {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
  }
}
