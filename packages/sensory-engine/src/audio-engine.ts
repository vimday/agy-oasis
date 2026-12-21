import {
  type ActiveVoice,
  type WebAudioTimbre,
  createPinkNoiseBuffer,
  quantizeMidiToScale,
  ratioToMidi,
  synthFeltVoice,
  synthKalimbaVoice,
  synthRainVoice,
  synthTactileVoice,
} from './audio-voices.js';
import type {
  AcousticTimbre,
  HarmonicScaleId,
  NativeAudioRelay,
  NativeMidiNoteTuple,
  VisualizerMode,
  VisualizerPulseEvent,
} from './types.js';

export { HARMONIC_SCALES, midiToHz, quantizeMidiToScale, ratioToMidi } from './audio-voices.js';

export const AUDIO_IDLE_SLEEP_MS = 3000;
const MAX_ACTIVE_VOICES = 16;

export interface OasisAudioConfig {
  timbre: AcousticTimbre;
  scale: HarmonicScaleId;
  volume: number;
  muted: boolean;
  minIntervalMs?: number;
  nativeRelay?: NativeAudioRelay | null;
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
  private noiseBuffer: AudioBuffer | null = null;
  private idleSuspendTimer: ReturnType<typeof setTimeout> | null = null;
  private lastKeyAt = 0;
  private lastPawAt = 0;
  private readonly activeVoices: ActiveVoice[] = [];

  constructor(initial?: Partial<OasisAudioConfig>) {
    if (initial) this.updateConfig(initial);
  }

  updateConfig(patch: Partial<OasisAudioConfig>): void {
    this.config = { ...this.config, ...patch };
    if (this.masterGain && this.audioCtx) {
      const raw = Number(this.config.volume);
      const vol = Math.max(0, Math.min(1, Number.isFinite(raw) ? raw : 0.85));
      this.masterGain.gain.setTargetAtTime(vol * 0.88, this.audioCtx.currentTime, 0.015);
    }
    if (this.config.muted || this.config.timbre === 'off') {
      this.sleepImmediate(false);
    }
  }

  getState(): 'uninitialized' | AudioContextState {
    return this.audioCtx ? this.audioCtx.state : 'uninitialized';
  }

  unlock(): void {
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
    const intensity = Math.max(0.25, Math.min(1.0, Number(evt.intensity) || 0.9));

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
      const rapid = isLiveStep && dt > 0 && dt < 75;
      const rapidVel = rapid ? 0.58 + 0.42 * (dt / 75) : 1.0;
      const rapidDur = rapid ? 0.78 : 1.0;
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
    if (this.idleSuspendTimer !== null) {
      clearTimeout(this.idleSuspendTimer);
      this.idleSuspendTimer = null;
    }
    const ac = this.audioCtx;
    if (!ac) {
      this.activeVoices.length = 0;
      return;
    }
    const nowSec = ac.currentTime || 0;
    while (this.activeVoices.length > 0) this.activeVoices.shift()?.stop(nowSec);
    if (closePermanently) {
      try { void ac.close?.().catch(() => {}); } catch {}
      this.audioCtx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    } else if (ac.state === 'running') {
      try { void ac.suspend?.().catch(() => {}); } catch {}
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
      const rapidVel = isLiveStep && dt > 0 && dt < 75 ? 0.64 + 0.36 * (dt / 75) : 1.0;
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
      const xr = typeof evt.xRatio === 'number' ? evt.xRatio : 0.5;
      if (evt.special === 'space') {
        send([
          [quantizeMidiToScale(48, scale, 36, 95), Math.round(58 * intensity), 0, 740],
          [quantizeMidiToScale(55, scale, 36, 95), Math.round(56 * intensity), 14, 720],
          [quantizeMidiToScale(64, scale, 36, 95), Math.round(62 * intensity), 28, 760],
        ]);
      } else if (evt.special === 'backspace') {
        const bMidi = typeof evt.midi === 'number' ? quantizeMidiToScale(evt.midi, scale, 36, 95) : ratioToMidi(xr, false, scale);
        send([
          [bMidi, Math.round(64 * intensity), 0, 440],
          [Math.max(36, bMidi - 2), Math.round(50 * intensity), 28, 440],
        ]);
      } else {
        const midi =
          typeof evt.midi === 'number' ? quantizeMidiToScale(evt.midi, scale, 21, 108) : ratioToMidi(xr, Boolean(evt.isBlack), scale);
        send([[midi, Math.max(22, Math.min(114, Math.round(92 * intensity))), 0, 780]]);
      }
      return;
    }
    if ((evt.kind === 'petPaw' || evt.kind === 'petStep') && visMode === 'piano') {
      if (nowMs - this.lastPawAt < 95) return;
      this.lastPawAt = nowMs;
      const pr = typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio;
      send([[ratioToMidi(pr, false, scale), evt.kind === 'petStep' ? 46 : 32, 0, 460]]);
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.audioCtx) {
      const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
      const Ctor = g.AudioContext ?? g.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.audioCtx = new Ctor();
        this.masterGain = this.audioCtx.createGain();
        const rawVol = Number(this.config.volume);
        this.masterGain.gain.value = Math.max(0, Math.min(1, Number.isFinite(rawVol) ? rawVol : 0.85)) * 0.88;
        this.masterGain.connect(this.audioCtx.destination);
      } catch {
        this.audioCtx = null;
        this.masterGain = null;
        return null;
      }
    }
    if (this.audioCtx.state === 'suspended') {
      try { void this.audioCtx.resume?.().catch(() => {}); } catch {}
    }
    this.scheduleIdleSuspend();
    return this.audioCtx;
  }

  private scheduleIdleSuspend(): void {
    if (this.idleSuspendTimer !== null) clearTimeout(this.idleSuspendTimer);
    this.idleSuspendTimer = setTimeout(() => {
      this.idleSuspendTimer = null;
      if (this.audioCtx && this.audioCtx.state === 'running') {
        try { void this.audioCtx.suspend?.().catch(() => {}); } catch {}
      }
    }, AUDIO_IDLE_SLEEP_MS);
  }

  private readonly registerVoice = (voice: ActiveVoice, osc: AudioScheduledSourceNode, gain: GainNode): void => {
    this.activeVoices.push(voice);
    osc.onended = () => {
      const idx = this.activeVoices.indexOf(voice);
      if (idx >= 0) this.activeVoices.splice(idx, 1);
      try { gain.disconnect(); } catch {}
    };
  };

  private playWebAudioNote(
    timbre: WebAudioTimbre,
    midi: number,
    velocity: number,
    delaySec: number,
    durationSec: number,
    isDirectKey: boolean,
    nowMs: number,
  ): void {
    const ac = this.ensureContext();
    if (!ac || !this.masterGain) return;

    let vel = Math.max(0.12, Math.min(1.0, velocity));
    let dur = Math.max(0.16, Math.min(1.45, durationSec));
    if (isDirectKey) {
      const dt = nowMs - this.lastKeyAt;
      this.lastKeyAt = nowMs;
      if (dt > 0 && dt < 75) {
        vel *= 0.58 + 0.42 * (dt / 75);
        dur *= 0.74;
      }
    }

    const baseNow = ac.currentTime || 0;
    const t0 = baseNow + 0.002 + Math.max(0, delaySec);
    if (this.activeVoices.length >= MAX_ACTIVE_VOICES) this.activeVoices.shift()?.stop(baseNow);

    if (timbre === 'tactile') {
      this.noiseBuffer ??= createPinkNoiseBuffer(ac);
      synthTactileVoice(ac, this.masterGain, this.noiseBuffer, t0, midi, vel, this.registerVoice);
    } else if (timbre === 'kalimba') {
      synthKalimbaVoice(ac, this.masterGain, t0, midi, vel, dur, this.registerVoice);
    } else if (timbre === 'rain') {
      this.noiseBuffer ??= createPinkNoiseBuffer(ac);
      synthRainVoice(ac, this.masterGain, this.noiseBuffer, t0, midi, vel, dur, this.registerVoice);
    } else {
      synthFeltVoice(ac, this.masterGain, t0, midi, vel, dur, this.registerVoice);
    }
  }
}
