import {
  NUM_PULSE_SAMPLES, NUM_SPECTRUM_BARS, NUM_WHITE_KEYS, PENTATONIC_PHRASE,
  buildHarmonicArpeggioSteps, exciteGaussianTargets, hasBlackAfter, isOrganicSettleMode,
  midiToPianoKey, nearestBlackKey, resolveSettleIdleMs, stepHammerAxis,
} from './piano-palettes.js';
import { EXTRA_STAGE_IDS, isExtraStageMode, type ExtraStageId, type InteractiveStageEngine } from './extra-stage-ids.js';
import {
  NOOP_BAND, NOOP_EXTRA, NOOP_RUNNER, NOOP_VIBES, getVisualizerBundle,
  type BandStageLike, type RegisteredVisualizerBundle, type StageRunnerLike, type StageVibesLike,
} from './visualizer-registry.js';
import type { VisualizerMode, VisualizerPulseEvent } from './types.js';

const createNoopExtras = (): Record<ExtraStageId, InteractiveStageEngine> => ({
  celestial: NOOP_EXTRA, koi: NOOP_EXTRA, arcade: NOOP_EXTRA, ferro: NOOP_EXTRA, caustic: NOOP_EXTRA,
  kintsugi: NOOP_EXTRA, murmur: NOOP_EXTRA, pendulum: NOOP_EXTRA, chladni: NOOP_EXTRA, origami: NOOP_EXTRA,
});

const isVibeMode = (m: VisualizerMode): boolean => m === 'spacewalk' || m === 'cyberpunk';

export {
  ARPEGGIO_SCALE_OFFSETS, GRAND_WHITE_MIDI, NUM_PULSE_SAMPLES, NUM_SPECTRUM_BARS, NUM_WHITE_KEYS,
  ORGANIC_SETTLE_MAX_MS, PC_IS_BLACK, PC_TO_WHITE_OFFSET, PENTATONIC_PHRASE, PIANO_PALETTES, SETTLE_IDLE_MS,
  buildHarmonicArpeggioSteps, hasBlackAfter, isOrganicSettleMode, midiToPianoKey, nearestBlackKey,
  pianoPaletteFromThemeTokens, resolvePianoPalette, resolveSettleIdleMs,
} from './piano-palettes.js';

interface PendingRollNote { atMs: number; midi: number; intensity: number; spawnMote: boolean; }

export interface FloatingMote { xRatio: number; y: number; vy: number; age: number; maxAge: number; glyph: '♪' | '♫'; }
export interface ArpeggioState { steps: number[]; cursor: number; intensity: number; accMs?: number; }
export interface PhysicsStepResult { maxActivity: number; settled: boolean; }

/**
 * Pure headless Grand Piano + Ripple Spectrum + 2px Horizon Pulse physics core.
 * Runs in both browser and Node test environments with `dtScale`-independent double-escapement
 * hammer throw physics and strict `<= 620ms` settle-to-0-fps guarantee.
 */
export class PianoPhysicsEngine {
  readonly barLevels = new Float32Array(NUM_SPECTRUM_BARS); readonly barTargets = new Float32Array(NUM_SPECTRUM_BARS);
  readonly peakCaps = new Float32Array(NUM_SPECTRUM_BARS); readonly peakHoldTicks = new Float32Array(NUM_SPECTRUM_BARS);
  readonly pulseSamples = new Float32Array(NUM_PULSE_SAMPLES); readonly pulseTargets = new Float32Array(NUM_PULSE_SAMPLES);
  readonly whitePress = new Float32Array(NUM_WHITE_KEYS); readonly whiteHold = new Float32Array(NUM_WHITE_KEYS);
  readonly blackPress = new Float32Array(NUM_WHITE_KEYS); readonly blackHold = new Float32Array(NUM_WHITE_KEYS);
  readonly hammerLift = new Float32Array(NUM_WHITE_KEYS); readonly hammerVel = new Float32Array(NUM_WHITE_KEYS);
  readonly blackHammerLift = new Float32Array(NUM_WHITE_KEYS); readonly blackHammerVel = new Float32Array(NUM_WHITE_KEYS);

  readonly motes: FloatingMote[] = [];
  vibes: StageVibesLike = NOOP_VIBES; melodyhop: StageRunnerLike = NOOP_RUNNER;
  band: BandStageLike = NOOP_BAND; duel: StageRunnerLike = NOOP_RUNNER;
  cyberrun: StageRunnerLike = NOOP_RUNNER; extras: Record<ExtraStageId, InteractiveStageEngine> = createNoopExtras();
  private boundBundle: RegisteredVisualizerBundle | null = null;
  private readonly pendingRolls: PendingRollNote[] = [];
  arpeggio: ArpeggioState | null = null;
  lastPulseAt = 0;
  private aiCooldown = false;
  private lastTokenNoteAt = 0; private melodyCursor = 0; private moteSeq = 0;

  constructor() { this.syncRegisteredVisualizers(); }

  syncRegisteredVisualizers(): boolean {
    const b = getVisualizerBundle();
    if (!b || b === this.boundBundle) return Boolean(this.boundBundle);
    this.boundBundle = b;
    this.vibes = b.createVibes(); this.melodyhop = b.createMelodyHop(); this.band = b.createBand();
    this.duel = b.createDuel(); this.cyberrun = b.createCyberRun(); this.extras = b.createExtras();
    return true;
  }

  markUserPulse(nowMs: number): void { this.lastPulseAt = nowMs; this.aiCooldown = false; }

  pressWhiteKey(wIdx: number, intensity: number, holdFrames: number): void {
    if (wIdx < 0 || wIdx >= NUM_WHITE_KEYS) return;
    this.whitePress[wIdx] = Math.min(1.0, Math.max(this.whitePress[wIdx], intensity));
    if (holdFrames > 0) this.whiteHold[wIdx] = Math.max(this.whiteHold[wIdx], holdFrames);
    if (intensity >= 0.36) {
      this.hammerVel[wIdx] = Math.max(this.hammerVel[wIdx], 0.36 + intensity * 0.42);
      this.hammerLift[wIdx] = Math.min(1.0, Math.max(this.hammerLift[wIdx], intensity * 0.55));
    }
  }
  pressBlackKey(bIdx: number, intensity: number, holdFrames: number): void {
    if (bIdx < 0 || bIdx >= NUM_WHITE_KEYS - 1) return;
    this.blackPress[bIdx] = Math.min(1.0, Math.max(this.blackPress[bIdx], intensity));
    if (holdFrames > 0) this.blackHold[bIdx] = Math.max(this.blackHold[bIdx], holdFrames);
    if (intensity >= 0.36) {
      this.blackHammerVel[bIdx] = Math.max(this.blackHammerVel[bIdx], 0.36 + intensity * 0.42);
      this.blackHammerLift[bIdx] = Math.min(1.0, Math.max(this.blackHammerLift[bIdx], intensity * 0.55));
    }
  }
  spawnMote(xRatio: number, yTop: number): void {
    if (this.motes.length >= 10) this.motes.shift();
    const glyph: '♪' | '♫' = this.moteSeq % 2 === 0 ? '♪' : '♫';
    this.moteSeq = (this.moteSeq + 1) & 0x7fff;
    this.motes.push({ xRatio: Math.max(0.02, Math.min(0.98, xRatio)), y: yTop, vy: 0.4 + (this.motes.length % 3) * 0.09, age: 0, maxAge: 18, glyph });
  }

  strikePianoAtRatio(xRatio: number, isBlack: boolean, intensity: number, midiOpt?: number): void {
    if (typeof midiOpt === 'number' && midiOpt >= 36 && midiOpt <= 95) {
      this.strikeMelodyNote('piano', midiOpt, intensity, true);
      return;
    }
    const wIdx = Math.max(0, Math.min(NUM_WHITE_KEYS - 1, Math.floor(Math.max(0, Math.min(0.999, xRatio)) * NUM_WHITE_KEYS)));
    if (isBlack) {
      const bIdx = nearestBlackKey(wIdx);
      if (bIdx >= 0) { this.pressBlackKey(bIdx, intensity, 4); this.spawnMote((bIdx + 1) / NUM_WHITE_KEYS, 9.2); return; }
    }
    this.pressWhiteKey(wIdx, intensity, 3);
    this.spawnMote((wIdx + 0.5) / NUM_WHITE_KEYS, 10.0);
  }

  private strikeMelodyNote(mode: VisualizerMode, midi: number, intensity: number, spawnMote: boolean): void {
    const pos = midiToPianoKey(Math.max(36, Math.min(95, Math.round(midi))));
    if (mode === 'piano') {
      if (pos.isBlack) { this.pressBlackKey(pos.wIdx, intensity, 4); if (spawnMote) this.spawnMote((pos.wIdx + 1) / NUM_WHITE_KEYS, 9.2); }
      else { this.pressWhiteKey(pos.wIdx, intensity, 3); if (spawnMote) this.spawnMote(pos.xRatio, 10.0); }
    } else if (mode === 'spectrum') this.exciteSpectrum(pos.xRatio, 3.6, intensity);
    else if (mode === 'pulse') this.excitePulseLine(pos.xRatio, 4.6, intensity);
    else if (isVibeMode(mode)) this.vibes.excite(pos.xRatio, intensity);
  }

  exciteSpectrum(xRatio: number, spreadBars: number, intensity: number): void {
    exciteGaussianTargets(this.barTargets, xRatio, spreadBars, 1.5, intensity, 0.04, true);
  }

  excitePulseLine(xRatio: number, spread: number, intensity: number): void {
    exciteGaussianTargets(this.pulseTargets, xRatio, spread, 2.0, intensity, 0.03, false);
  }

  applyPulse(evt: VisualizerPulseEvent, mode: VisualizerMode, nowMs: number, playheadRatio: number): void {
    if (mode === 'off' || evt.kind === 'previewChord') return;
    this.markUserPulse(nowMs);
    const intensity = Math.max(0.32, Math.min(1.0, Number(evt.intensity) || 0.96));
    if (mode === 'melodyhop') { this.melodyhop.onPulse(evt, playheadRatio, intensity, nowMs); return; }
    if (mode === 'band') { this.band.onPulse(evt, playheadRatio, intensity, nowMs); return; }
    if (mode === 'duel') { this.duel.onPulse(evt, playheadRatio, intensity, nowMs); return; }
    if (mode === 'cyberrun') { this.cyberrun.onPulse(evt, playheadRatio, intensity, nowMs); return; }
    if (isExtraStageMode(mode)) { this.extras[mode].onPulse(evt, playheadRatio, intensity, nowMs); return; }

    if (evt.kind === 'send' || (evt.kind === 'key' && evt.special === 'enter')) {
      if (isVibeMode(mode)) this.vibes.excite(playheadRatio, intensity, 'enter');
      this.arpeggio = { steps: buildHarmonicArpeggioSteps(playheadRatio), cursor: 0, intensity };
      return;
    }

    if ((evt.kind === 'melodyStep' || evt.kind === 'melodyPreview') && evt.notes?.length) {
      const lastIdx = evt.notes.length - 1;
      for (let i = 0; i < evt.notes.length; i++) {
        const nt = evt.notes[i];
        const nInt = Math.max(0.24, Math.min(1.0, nt.vel ?? intensity));
        const delay = Math.max(0, nt.delayMs ?? 0);
        const isTop = i === lastIdx;
        if (delay <= 4) this.strikeMelodyNote(mode, nt.midi, nInt, isTop);
        else this.pendingRolls.push({ atMs: nowMs + delay, midi: nt.midi, intensity: nInt, spawnMote: isTop });
      }
      return;
    }

    if (evt.kind === 'key') {
      const xr = typeof evt.xRatio === 'number' ? evt.xRatio : 0.5;
      if (evt.special === 'space') {
        if (mode === 'piano') {
          const mid = Math.floor(NUM_WHITE_KEYS * 0.5);
          this.pressWhiteKey(mid - 4, 0.84, 3); this.pressWhiteKey(mid - 2, 0.92, 3);
          this.pressWhiteKey(mid, 1.0, 3); this.pressWhiteKey(mid + 3, 0.88, 3);
          this.spawnMote(0.5, 11.5);
        } else if (mode === 'spectrum') this.exciteSpectrum(0.5, 7.5, 0.86);
        else if (isVibeMode(mode)) this.vibes.excite(0.5, 0.94, 'space');
        else this.excitePulseLine(0.5, 9.0, 0.9);
      } else if (evt.special === 'backspace') {
        if (mode === 'piano') {
          const bk = Math.max(1, Math.min(NUM_WHITE_KEYS - 1, Math.floor(xr * NUM_WHITE_KEYS)));
          this.pressWhiteKey(bk, 0.88, 2); this.pressWhiteKey(bk - 1, 0.56, 1);
        } else if (mode === 'spectrum') this.exciteSpectrum(xr, 3.0, 0.82);
        else if (isVibeMode(mode)) this.vibes.excite(xr, 0.56, 'backspace');
        else this.excitePulseLine(xr, 4.0, 0.72);
      } else if (mode === 'piano') this.strikePianoAtRatio(xr, Boolean(evt.isBlack), intensity, evt.midi);
      else if (mode === 'spectrum') this.exciteSpectrum(xr, 3.4, intensity);
      else if (isVibeMode(mode)) this.vibes.excite(xr, intensity);
      else this.excitePulseLine(xr, 4.5, intensity);
      return;
    }

    if (evt.kind === 'petPaw' || evt.kind === 'petStep') {
      const pr = typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio;
      const isStep = evt.kind === 'petStep';
      if (mode === 'piano') {
        const k = Math.max(isStep ? 1 : 0, Math.min(NUM_WHITE_KEYS - (isStep ? 2 : 1), Math.floor(pr * NUM_WHITE_KEYS)));
        this.pressWhiteKey(k, isStep ? 0.92 : Math.min(0.62, intensity), isStep ? 2 : 1);
        if (isStep) { this.pressWhiteKey(k - 1, 0.42, 1); this.pressWhiteKey(k + 1, 0.42, 1); this.spawnMote(pr, 11.5); }
        else if ((this.moteSeq++ & 3) === 0) this.spawnMote(pr, 12.0);
      } else if (mode === 'spectrum') this.exciteSpectrum(pr, isStep ? 4.8 : 2.8, isStep ? 0.9 : intensity * 0.72);
      else if (isVibeMode(mode)) this.vibes.excite(pr, isStep ? 0.88 : intensity * 0.72);
      else this.excitePulseLine(pr, isStep ? 5.5 : 3.5, isStep ? 0.85 : intensity * 0.65);
      return;
    }

    if (mode === 'spectrum') this.exciteSpectrum(playheadRatio, 6.2, intensity);
    else if (mode === 'pulse') this.excitePulseLine(playheadRatio, 8.0, intensity);
    else if (isVibeMode(mode)) this.vibes.excite(playheadRatio, intensity);
    else if (nowMs - this.lastTokenNoteAt >= 52) {
      this.lastTokenNoteAt = nowMs;
      const baseKey = Math.max(4, Math.min(NUM_WHITE_KEYS - 5, Math.floor(playheadRatio * NUM_WHITE_KEYS)));
      const offset = PENTATONIC_PHRASE[this.melodyCursor % PENTATONIC_PHRASE.length];
      this.melodyCursor = (this.melodyCursor + 1) % 1024;
      const k1 = Math.max(0, Math.min(NUM_WHITE_KEYS - 1, baseKey + offset));
      if (this.melodyCursor % 3 === 1 && hasBlackAfter(k1)) this.pressBlackKey(k1, 0.84 + intensity * 0.16, 3);
      else this.pressWhiteKey(k1, 0.8 + intensity * 0.2, 2);
      if (intensity > 0.65) this.pressWhiteKey(Math.min(NUM_WHITE_KEYS - 1, k1 + 4), 0.64 + intensity * 0.25, 1);
      if (this.melodyCursor % 3 === 0) this.spawnMote((k1 + 0.5) / NUM_WHITE_KEYS, 11.5);
    }
  }

  step(dtMs: number, mode: VisualizerMode, nowMs: number): PhysicsStepResult {
    const dtScale = Math.min(2.2, Math.max(0.25, dtMs / 28.0));
    let maxActivity = this.stepArpeggio(mode, dtMs);
    if (this.pendingRolls.length > 0) {
      for (let i = this.pendingRolls.length - 1; i >= 0; i--) {
        if (this.pendingRolls[i].atMs <= nowMs) {
          const r = this.pendingRolls.splice(i, 1)[0];
          this.strikeMelodyNote(mode, r.midi, r.intensity, r.spawnMote);
          this.lastPulseAt = Math.max(this.lastPulseAt, nowMs);
          maxActivity = Math.max(maxActivity, r.intensity);
        }
      }
    }

    if (mode === 'spectrum') maxActivity = Math.max(maxActivity, this.stepSpectrum(dtScale));
    else if (mode === 'pulse') maxActivity = Math.max(maxActivity, this.stepPulse(dtScale));
    else if (mode === 'piano') maxActivity = Math.max(maxActivity, this.stepPiano(dtScale));
    else if (isVibeMode(mode)) maxActivity = Math.max(maxActivity, this.vibes.step(dtMs));
    else if (mode === 'melodyhop') maxActivity = Math.max(maxActivity, this.melodyhop.step(dtMs));
    else if (mode === 'band') maxActivity = Math.max(maxActivity, this.band.step(dtMs));
    else if (mode === 'duel') maxActivity = Math.max(maxActivity, this.duel.step(dtMs));
    else if (mode === 'cyberrun') maxActivity = Math.max(maxActivity, this.cyberrun.step(dtMs));
    else if (isExtraStageMode(mode)) maxActivity = Math.max(maxActivity, this.extras[mode].step(dtMs));

    const idleElapsed = nowMs - this.lastPulseAt;
    const keepAlive = (mode === 'cyberrun' && this.cyberrun.aiWorking) || (mode === 'melodyhop' && this.melodyhop.aiWorking) || (mode === 'band' && this.band.aiWorking) || (mode === 'duel' && this.duel.aiWorking) || (isExtraStageMode(mode) && this.extras[mode].aiWorking);
    if (keepAlive) this.aiCooldown = true;
    const ceilingMs = resolveSettleIdleMs(mode, this.aiCooldown, dtMs);
    if (!keepAlive && !this.arpeggio && this.pendingRolls.length === 0 && (idleElapsed >= ceilingMs || (idleElapsed > 120 && maxActivity < 0.012))) {
      const hard = !isOrganicSettleMode(mode) || this.aiCooldown || idleElapsed >= ceilingMs;
      this.aiCooldown = false;
      this.settleMode(mode, hard);
      return { maxActivity: 0, settled: true };
    }
    return { maxActivity, settled: false };
  }

  private settleMode(mode: VisualizerMode, hard: boolean): void {
    if (!isOrganicSettleMode(mode)) { this.reset(); return; }
    if (isExtraStageMode(mode) || !hard) return;
    if (mode === 'band' || mode === 'melodyhop' || mode === 'duel' || mode === 'cyberrun') this[mode].reset();
  }

  reset(): void {
    this.aiCooldown = false; this.arpeggio = null; this.pendingRolls.length = 0; this.motes.length = 0;
    this.vibes.reset(); this.melodyhop.reset(); this.band.reset(); this.duel.reset(); this.cyberrun.reset();
    for (const id of EXTRA_STAGE_IDS) this.extras[id].reset();
    this.barLevels.fill(0); this.barTargets.fill(0); this.peakCaps.fill(0); this.peakHoldTicks.fill(0);
    this.pulseSamples.fill(0); this.pulseTargets.fill(0);
    this.whitePress.fill(0); this.whiteHold.fill(0); this.blackPress.fill(0); this.blackHold.fill(0);
    this.hammerLift.fill(0); this.hammerVel.fill(0); this.blackHammerLift.fill(0); this.blackHammerVel.fill(0);
  }

  private stepArpeggio(mode: VisualizerMode, dtMs: number): number {
    if (!this.arpeggio) return 0;
    const acc = (this.arpeggio.accMs ?? 28) + dtMs;
    if (acc < 28) { this.arpeggio.accMs = acc; return 1; }
    this.arpeggio.accMs = acc - 28;
    if (this.arpeggio.cursor < this.arpeggio.steps.length) {
      const idx = this.arpeggio.steps[this.arpeggio.cursor];
      const prog = this.arpeggio.cursor / Math.max(1, this.arpeggio.steps.length - 1);
      const noteInt = Math.min(1.0, (0.68 + prog * 0.3) * this.arpeggio.intensity);
      if (mode === 'piano') {
        this.pressWhiteKey(idx, noteInt, 2);
        if (this.arpeggio.cursor % 3 === 1 && hasBlackAfter(idx)) this.pressBlackKey(idx, noteInt * 0.84, 2);
        if (this.arpeggio.cursor % 3 === 0) this.spawnMote((idx + 0.5) / NUM_WHITE_KEYS, 9.5);
      } else if (mode === 'spectrum') this.exciteSpectrum((idx + 0.5) / NUM_WHITE_KEYS, 2.8, noteInt * 0.9);
      else if (isVibeMode(mode)) this.vibes.excite((idx + 0.5) / NUM_WHITE_KEYS, noteInt * 0.92);
      else this.excitePulseLine((idx + 0.5) / NUM_WHITE_KEYS, 4.0, noteInt * 0.95);
      this.arpeggio.cursor += 1;
      if (this.arpeggio.cursor >= this.arpeggio.steps.length) this.arpeggio = null;
      return 1;
    }
    this.arpeggio = null;
    return 0;
  }

  private stepSpectrum(dtScale: number): number {
    let maxA = 0;
    const decayBar = Math.pow(0.82, dtScale), decayTgt = Math.pow(0.72, dtScale), decayCap = Math.pow(0.90, dtScale);
    for (let i = 0; i < NUM_SPECTRUM_BARS; i++) {
      const tgt = this.barTargets[i];
      this.barLevels[i] = tgt > this.barLevels[i] ? this.barLevels[i] + (tgt - this.barLevels[i]) * Math.min(1.0, 0.58 * dtScale) : this.barLevels[i] * decayBar;
      this.barTargets[i] *= decayTgt;
      if (this.barLevels[i] < 0.006) this.barLevels[i] = 0;
      if (this.barTargets[i] < 0.006) this.barTargets[i] = 0;
      if (this.barLevels[i] >= this.peakCaps[i]) { this.peakCaps[i] = this.barLevels[i]; this.peakHoldTicks[i] = 5; }
      else if (this.peakHoldTicks[i] > 0) this.peakHoldTicks[i] = Math.max(0, this.peakHoldTicks[i] - dtScale);
      else this.peakCaps[i] = Math.max(0, this.peakCaps[i] * decayCap - 0.012 * dtScale);
      maxA = Math.max(maxA, this.barLevels[i], this.peakCaps[i]);
    }
    return maxA;
  }

  private stepPulse(dtScale: number): number {
    let maxA = 0;
    const decay = Math.pow(0.80, dtScale), decayTgt = Math.pow(0.70, dtScale);
    for (let i = 0; i < NUM_PULSE_SAMPLES; i++) {
      const tgt = this.pulseTargets[i];
      this.pulseSamples[i] = tgt > this.pulseSamples[i] ? this.pulseSamples[i] + (tgt - this.pulseSamples[i]) * Math.min(1.0, 0.56 * dtScale) : this.pulseSamples[i] * decay;
      this.pulseTargets[i] *= decayTgt;
      if (this.pulseSamples[i] < 0.005) this.pulseSamples[i] = 0;
      if (this.pulseTargets[i] < 0.005) this.pulseTargets[i] = 0;
      if (this.pulseSamples[i] > maxA) maxA = this.pulseSamples[i];
    }
    return maxA;
  }

  private stepPiano(dtScale: number): number {
    let maxA = 0;
    const keyDecay = Math.pow(0.84, dtScale), blackDecay = Math.pow(0.835, dtScale), gravity = 0.22 * dtScale, damp = Math.pow(0.80, dtScale);

    for (let k = 0; k < NUM_WHITE_KEYS; k++) {
      if (this.whiteHold[k] > 0) this.whiteHold[k] = Math.max(0, this.whiteHold[k] - dtScale);
      else this.whitePress[k] = this.whitePress[k] > 0.008 ? this.whitePress[k] * keyDecay : 0;

      if (this.blackHold[k] > 0) this.blackHold[k] = Math.max(0, this.blackHold[k] - dtScale);
      else this.blackPress[k] = this.blackPress[k] > 0.008 ? this.blackPress[k] * blackDecay : 0;

      const wh = stepHammerAxis(this.hammerLift, this.hammerVel, this.whitePress, k, dtScale, gravity, damp);
      const bh = stepHammerAxis(this.blackHammerLift, this.blackHammerVel, this.blackPress, k, dtScale, gravity, damp);
      maxA = Math.max(maxA, this.whitePress[k], this.blackPress[k], wh, bh);
    }
    for (let m = this.motes.length - 1; m >= 0; m--) {
      this.motes[m].y -= this.motes[m].vy * dtScale;
      this.motes[m].age += dtScale;
      if (this.motes[m].age >= this.motes[m].maxAge) this.motes.splice(m, 1);
      else maxA = Math.max(maxA, 0.18);
    }
    return maxA;
  }
}
