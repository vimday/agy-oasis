import type { AmbientSoundscape } from '@agy-oasis/protocol';
import { createSympatheticBus, OasisAmbientSoundscape, type SympatheticBus } from './ambient-soundscape.js';
import {
  type ActiveVoice,
  type WebAudioTimbre,
  buildNativeKeyNoteTuples,
  clampAudioIntensity,
  clampAudioVolume,
  computeRapidVelScale,
  createPinkNoiseBuffer,
  quantizeMidiToScale,
  ratioToMidi,
  synthFeltVoice,
  synthKalimbaVoice,
  synthRainVoice,
  synthTactileVoice,
} from './audio-voices.js';
import type {
  AcousticTimbre, HarmonicScaleId, NativeAudioRelay, NativeMidiNoteTuple, VisualizerMode, VisualizerPulseEvent,
} from './types.js';

export { HARMONIC_SCALES, midiToHz, quantizeMidiToScale, ratioToMidi } from './audio-voices.js';

export const AUDIO_IDLE_SLEEP_MS = 3000;
export const AUDIO_SLEEP_SUSPEND_DELAY_MS = 24;
const MAX_ACTIVE_VOICES = 16;

export interface OasisAudioConfig {
  timbre: AcousticTimbre; scale: HarmonicScaleId; volume: number; muted: boolean;
  ambientMode?: AmbientSoundscape; ambientVolume?: number; ambientMuted?: boolean;
  minIntervalMs?: number; nativeRelay?: NativeAudioRelay | null;
}

/**
 * Cross-platform WebAudio Micro-Acoustics (`felt`, `kalimba`, `tactile`, `rain`) + Harmonic Quantizer
 * + Optional macOS CoreAudio bridge relay (`pianoNotes`), with strict `3.0s` auto-suspend (`0%` idle CPU).
 */
export class OasisAudioEngine {
  private config: OasisAudioConfig = {
    timbre: 'off',
    scale: 'Dmaj9',
    volume: 0.85,
    muted: false,
    minIntervalMs: 28,
    nativeRelay: null,
  };

  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sympBus: SympatheticBus | null = null;
  private ambient: OasisAmbientSoundscape | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private idleSuspendTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSuspendTimer: ReturnType<typeof setTimeout> | null = null;
  private playGen = 0;
  private lastKeyAt = 0;
  private lastPawAt = 0;
  private readonly activeVoices: ActiveVoice[] = [];

  constructor(initial?: Partial<OasisAudioConfig>) { if (initial) this.updateConfig(initial); }

  updateConfig(patch: Partial<OasisAudioConfig>): void {
    const previousVolume = this.config.volume;
    this.config = { ...this.config, ...patch };
    if (this.masterGain && this.audioCtx && previousVolume !== this.config.volume) {
      this.masterGain.gain.setTargetAtTime(clampAudioVolume(this.config.volume) * 0.88, this.audioCtx.currentTime, 0.015);
    }
    const native = this.config.nativeRelay && (this.config.timbre === 'native-grand' || this.config.timbre === 'grand');
    if (this.pendingSuspendTimer === null && (this.config.muted || this.config.timbre === 'off' || native)) this.sleepImmediate(false);
    const ambMode = this.config.ambientMode ?? 'off';
    const ambMuted = this.config.ambientMuted ?? this.config.muted;
    if (ambMode !== 'off' || this.ambient) {
      this.ambient ??= new OasisAmbientSoundscape();
      this.ambient.updateConfig({ mode: ambMode, volume: this.config.ambientVolume ?? 0.28, muted: ambMuted });
    }
  }

  getState(): 'uninitialized' | AudioContextState {
    return this.audioCtx ? this.audioCtx.state : 'uninitialized';
  }

  unlock(): void {
    this.ambient?.unlock();
    if (this.config.muted || this.config.timbre === 'off') return;
    if ((this.config.timbre === 'grand' || this.config.timbre === 'native-grand') && this.config.nativeRelay) return;
    this.ensureContext();
  }

  triggerPulse(
    evt: VisualizerPulseEvent,
    visMode: VisualizerMode = 'piano',
    playheadRatio = 0.5,
    nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now(),
  ): void {
    if (this.config.muted || this.config.timbre === 'off') return;
    const timbre = this.config.timbre;
    const scale = this.config.scale;
    const intensity = clampAudioIntensity(evt.intensity);

    const isNativeGrand = timbre === 'grand' || timbre === 'native-grand';
    if (isNativeGrand && this.config.nativeRelay) {
      if (this.config.volume > 0) this.emitNativeRelay(evt, visMode, playheadRatio, intensity, nowMs, scale);
      return;
    }

    const webTimbre: WebAudioTimbre = isNativeGrand ? 'felt' : timbre;

    if (evt.kind === 'previewChord') {
      [60, 64, 67, 74]
        .map((m) => quantizeMidiToScale(m, scale))
        .forEach((m, i) => this.playWebAudioNote(webTimbre, m, 0.62 + i * 0.05, i * 0.042, 0.56, false, nowMs));
      return;
    }

    if (evt.notes && evt.notes.length > 0) {
      const isLiveStep = evt.kind === 'melodyStep';
      if (isLiveStep && nowMs - this.lastKeyAt < (this.config.minIntervalMs ?? 28)) return;
      const dt = nowMs - this.lastKeyAt;
      if (isLiveStep) this.lastKeyAt = nowMs;
      const rapidVel = isLiveStep ? computeRapidVelScale(dt, 0.58) : 1.0;
      const rapidDur = isLiveStep && dt > 0 && dt < 75 ? 0.78 : 1.0;
      for (const nt of evt.notes) {
        const midi = evt.bypassQuantize
          ? Math.max(36, Math.min(95, Math.round(nt.midi)))
          : quantizeMidiToScale(nt.midi, scale, 36, 95);
        const vel = (nt.vel ?? intensity) * rapidVel;
        const delaySec = Math.max(0, (nt.delayMs ?? 0) / 1000);
        const durSec = Math.max(0.16, ((nt.durationMs ?? 720) / 1000) * rapidDur);
        this.playWebAudioNote(webTimbre, midi, vel, delaySec, durSec, false, nowMs);
      }
      return;
    }

    if (evt.kind === 'send' || (evt.kind === 'key' && evt.special === 'enter')) {
      [55, 60, 64, 67, 71, 74]
        .map((m) => quantizeMidiToScale(m, scale))
        .forEach((m, i) =>
          this.playWebAudioNote(webTimbre, m, (0.52 + i * 0.05) * intensity, i * 0.036, 0.56, false, nowMs),
        );
      return;
    }

    if (evt.kind === 'key') {
      if (nowMs - this.lastKeyAt < (this.config.minIntervalMs ?? 28)) return;
      const xr = typeof evt.xRatio === 'number' ? evt.xRatio : 0.5;
      if (evt.special === 'space') {
        this.playWebAudioNote(webTimbre, quantizeMidiToScale(57, scale), 0.48 * intensity, 0, 0.52, true, nowMs);
        this.playWebAudioNote(webTimbre, quantizeMidiToScale(64, scale), 0.54 * intensity, 0.015, 0.52, false, nowMs);
      } else if (evt.special === 'backspace') {
        const bMidi = typeof evt.midi === 'number' ? quantizeMidiToScale(evt.midi, scale) : ratioToMidi(xr, false, scale);
        this.playWebAudioNote(webTimbre, bMidi, 0.54 * intensity, 0, 0.34, true, nowMs);
        this.playWebAudioNote(webTimbre, quantizeMidiToScale(bMidi - 2, scale), 0.42 * intensity, 0.026, 0.34, false, nowMs);
      } else {
        const midi =
          typeof evt.midi === 'number'
            ? quantizeMidiToScale(evt.midi, scale, 36, 95)
            : ratioToMidi(xr, Boolean(evt.isBlack), scale);
        this.playWebAudioNote(webTimbre, midi, 0.8 * intensity, 0, 0.48, true, nowMs);
      }
      return;
    }

    if ((evt.kind === 'petPaw' || evt.kind === 'petStep') && visMode === 'piano') {
      if (nowMs - this.lastPawAt < 88) return;
      this.lastPawAt = nowMs;
      const pr = typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio;
      this.playWebAudioNote(webTimbre, ratioToMidi(pr, false, scale), evt.kind === 'petStep' ? 0.36 : 0.24, 0, 0.32, false, nowMs);
    }
  }

  sleepImmediate(closePermanently = false): void {
    if (closePermanently) { this.ambient?.dispose(); this.ambient = null; }
    this.playGen++;
    if (this.idleSuspendTimer !== null) { clearTimeout(this.idleSuspendTimer); this.idleSuspendTimer = null; }
    if (this.pendingSuspendTimer !== null) { clearTimeout(this.pendingSuspendTimer); this.pendingSuspendTimer = null; }
    const ac = this.audioCtx;
    if (!ac) { this.activeVoices.length = 0; return; }
    const nowSec = ac.currentTime || 0;
    while (this.activeVoices.length > 0) this.activeVoices.shift()?.stop(nowSec);
    if (closePermanently) {
      this.sympBus?.dispose(); this.sympBus = null;
      try { void ac.close?.().catch(() => {}); } catch {}
      this.audioCtx = null; this.masterGain = null; this.noiseBuffer = null;
    } else if (ac.state === 'running') {
      this.pendingSuspendTimer = setTimeout(() => {
        this.pendingSuspendTimer = null;
        if (this.audioCtx === ac && ac.state === 'running') { try { void ac.suspend?.().catch(() => {}); } catch {} }
      }, AUDIO_SLEEP_SUSPEND_DELAY_MS);
    }
  }

  dispose(): void {
    this.sleepImmediate(true);
  }

  private emitNativeRelay(
    evt: VisualizerPulseEvent,
    visMode: VisualizerMode,
    playheadRatio: number,
    intensity: number,
    nowMs: number,
    scale: HarmonicScaleId,
  ): void {
    const relay = this.config.nativeRelay;
    if (!relay) return;
    const send = (notes: NativeMidiNoteTuple[]) => {
      if (notes.length > 0) relay({ type: 'pianoNotes', notes, volume: this.config.volume });
    };

    if (evt.kind === 'previewChord') {
      send([60, 64, 67, 74].map((m, i) => [quantizeMidiToScale(m, scale), 80 + i * 4, i * 42, 860] as NativeMidiNoteTuple));
      return;
    }
    if (evt.notes && evt.notes.length > 0) {
      const isLiveStep = evt.kind === 'melodyStep';
      if (isLiveStep && nowMs - this.lastKeyAt < (this.config.minIntervalMs ?? 28)) return;
      const dt = nowMs - this.lastKeyAt;
      if (isLiveStep) this.lastKeyAt = nowMs;
      const rapidVel = isLiveStep ? computeRapidVelScale(dt, 0.64) : 1.0;
      send(
        evt.notes.map((nt) => {
          const midi = evt.bypassQuantize
            ? Math.max(36, Math.min(95, Math.round(nt.midi)))
            : quantizeMidiToScale(nt.midi, scale, 36, 95);
          const vel = Math.max(18, Math.min(116, Math.round((nt.vel ?? intensity) * rapidVel * 104)));
          const delayMs = Math.max(0, Math.round(nt.delayMs ?? 0));
          const durMs = Math.max(140, Math.min(2000, Math.round(nt.durationMs ?? 760)));
          return [midi, vel, delayMs, durMs] as NativeMidiNoteTuple;
        }),
      );
      return;
    }
    if (evt.kind === 'send' || (evt.kind === 'key' && evt.special === 'enter')) {
      const vScale = Math.max(0.55, Math.min(1.0, intensity));
      send(
        [55, 60, 64, 67, 71, 74].map(
          (m, i) => [quantizeMidiToScale(m, scale), Math.round((74 + i * 4.4) * vScale), i * 36, i === 5 ? 920 : 860] as NativeMidiNoteTuple,
        ),
      );
      return;
    }
    if (evt.kind === 'key') {
      if (nowMs - this.lastKeyAt < (this.config.minIntervalMs ?? 28)) return;
      this.lastKeyAt = nowMs;
      send(buildNativeKeyNoteTuples(evt, scale, intensity));
      return;
    }
    if ((evt.kind === 'petPaw' || evt.kind === 'petStep') && visMode === 'piano') {
      if (nowMs - this.lastPawAt < 95) return;
      this.lastPawAt = nowMs;
      const pr = typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio;
      send([[ratioToMidi(pr, false, scale), evt.kind === 'petStep' ? 46 : 32, 0, 460]]);
    }
  }

  private ensureContext(): { ac: AudioContext; resuming: Promise<void> | null } | null {
    if (this.pendingSuspendTimer !== null) { clearTimeout(this.pendingSuspendTimer); this.pendingSuspendTimer = null; }
    if (!this.audioCtx) {
      const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
      const Ctor = g.AudioContext ?? g.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.audioCtx = new Ctor();
        this.masterGain = this.audioCtx.createGain();
        this.masterGain.gain.value = clampAudioVolume(this.config.volume) * 0.88;
        this.masterGain.connect(this.audioCtx.destination);
        this.sympBus = createSympatheticBus(this.audioCtx, this.masterGain);
      } catch {
        try { void this.audioCtx?.close?.().catch(() => {}); } catch {}
        this.audioCtx = null; this.masterGain = null;
        return null;
      }
    }
    const ac = this.audioCtx;
    let resuming: Promise<void> | null = null;
    if (ac.state === 'suspended') {
      try {
        const res = ac.resume?.();
        if (res && typeof res.then === 'function') {
          resuming = res.catch(() => {});
          void res.then(() => {
            if (this.audioCtx !== ac || ac.state !== 'running') return;
            const off = this.config.muted || this.config.timbre === 'off' || Boolean(this.config.nativeRelay && (this.config.timbre === 'native-grand' || this.config.timbre === 'grand'));
            if (off) { try { void ac.suspend?.().catch(() => {}); } catch {} } else if (this.idleSuspendTimer === null) this.scheduleIdleSuspend();
          }).catch(() => {});
        }
      } catch {}
    }
    this.scheduleIdleSuspend();
    return { ac, resuming };
  }

  private scheduleIdleSuspend(): void {
    if (this.idleSuspendTimer !== null) clearTimeout(this.idleSuspendTimer);
    this.idleSuspendTimer = setTimeout(() => { this.idleSuspendTimer = null; if (this.audioCtx?.state === 'running') { try { void this.audioCtx.suspend?.().catch(() => {}); } catch {} } }, AUDIO_IDLE_SLEEP_MS);
  }

  private readonly registerVoice = (voice: ActiveVoice, osc: AudioScheduledSourceNode, ...nodes: AudioNode[]): void => {
    this.activeVoices.push(voice);
    osc.onended = () => {
      const idx = this.activeVoices.indexOf(voice);
      if (idx >= 0) this.activeVoices.splice(idx, 1);
      for (const n of nodes) { try { n.disconnect(); } catch {} }
    };
  };

  private synthVoiceNow(ac: AudioContext, dest: AudioNode, timbre: WebAudioTimbre, t0: number, midi: number, vel: number, dur: number): void {
    const baseNow = ac.currentTime || 0;
    if (this.activeVoices.length >= MAX_ACTIVE_VOICES) this.activeVoices.shift()?.stop(baseNow);
    if (timbre === 'tactile') {
      this.noiseBuffer ??= createPinkNoiseBuffer(ac);
      synthTactileVoice(ac, dest, this.noiseBuffer, t0, midi, vel, this.registerVoice);
    } else if (timbre === 'kalimba') {
      synthKalimbaVoice(ac, dest, t0, midi, vel, dur, this.registerVoice);
    } else if (timbre === 'rain') {
      this.noiseBuffer ??= createPinkNoiseBuffer(ac);
      synthRainVoice(ac, dest, this.noiseBuffer, t0, midi, vel, dur, this.registerVoice);
    } else {
      synthFeltVoice(ac, dest, t0, midi, vel, dur, this.registerVoice);
    }
  }

  private playWebAudioNote(timbre: WebAudioTimbre, midi: number, velocity: number, delaySec: number, durationSec: number, isDirectKey: boolean, nowMs: number): void {
    const ctxState = this.ensureContext();
    if (!ctxState || !this.masterGain) return;
    const { ac, resuming } = ctxState;
    let vel = Math.max(0.12, Math.min(1.0, velocity));
    let dur = Math.max(0.16, Math.min(1.45, durationSec));
    if (isDirectKey) {
      const dt = nowMs - this.lastKeyAt;
      this.lastKeyAt = nowMs;
      if (dt > 0 && dt < 75) { vel *= computeRapidVelScale(dt, 0.58); dur *= 0.74; }
    }
    const safeDelay = Math.max(0, delaySec);
    if (resuming) {
      const gen = this.playGen;
      void resuming.then(() => {
        if (gen !== this.playGen || this.audioCtx !== ac || !this.masterGain || this.config.muted || this.config.timbre === 'off') return;
        this.synthVoiceNow(ac, this.sympBus?.input ?? this.masterGain, timbre, (ac.currentTime || 0) + 0.004 + safeDelay, midi, vel, dur);
      });
      return;
    }
    const coldLead = ac.state === 'suspended' ? 0.028 : 0.002;
    this.synthVoiceNow(ac, this.sympBus?.input ?? this.masterGain, timbre, (ac.currentTime || 0) + coldLead + safeDelay, midi, vel, dur);
  }
}
