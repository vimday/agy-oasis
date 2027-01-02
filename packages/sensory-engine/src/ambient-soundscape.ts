import type { AmbientSoundscape } from '@agy-oasis/protocol';

export interface SympatheticBus {
  readonly input: AudioNode;
  dispose: () => void;
}

/** Maps piano MIDI 36..96 across a seated stereo field (-0.42 bass left to +0.42 treble right). */
export function midiToStereoPan(midi: number): number {
  const norm = (Math.max(36, Math.min(96, midi)) - 66) / 30;
  return Math.max(-0.42, Math.min(0.42, Number((norm * 0.42).toFixed(3))));
}

/** Connects a voice output to `dest` via a pitch-mapped StereoPannerNode when supported. */
export function connectWithStereoPan(
  ac: AudioContext,
  source: AudioNode,
  dest: AudioNode,
  midi: number,
): StereoPannerNode | null {
  if (typeof ac.createStereoPanner === 'function') {
    try {
      const panner = ac.createStereoPanner();
      panner.pan.value = midiToStereoPan(midi);
      source.connect(panner);
      panner.connect(dest);
      return panner;
    } catch {}
  }
  source.connect(dest);
  return null;
}

/**
 * Featherweight dual-tap sympathetic resonance send bus (0 external audio files).
 * Consumes 0% CPU once `AudioContext.suspend()` fires after idle.
 */
export function createSympatheticBus(ac: AudioContext, masterGain: GainNode): SympatheticBus {
  const acExt = ac as AudioContext & { createDelay?: (maxDelayTime?: number) => DelayNode };
  if (typeof acExt.createDelay !== 'function' || typeof ac.createBiquadFilter !== 'function') {
    return { input: masterGain, dispose: () => {} };
  }
  try {
    const input = ac.createGain();
    const d1 = acExt.createDelay(0.2);
    const d2 = acExt.createDelay(0.2);
    const lp = ac.createBiquadFilter();
    const fb = ac.createGain();
    const wet = ac.createGain();

    d1.delayTime.value = 0.041;
    d2.delayTime.value = 0.067;
    lp.type = 'lowpass';
    lp.frequency.value = 1850;
    lp.Q.value = 0.5;
    fb.gain.value = 0.18;
    wet.gain.value = 0.15;

    input.connect(masterGain);
    input.connect(d1);
    d1.connect(d2);
    d2.connect(lp);
    lp.connect(fb);
    fb.connect(d1);
    lp.connect(wet);
    wet.connect(masterGain);

    return {
      input,
      dispose: () => {
        for (const n of [input, d1, d2, lp, fb, wet]) { try { n.disconnect(); } catch {} }
      },
    };
  } catch {
    return { input: masterGain, dispose: () => {} };
  }
}

export interface AmbientSoundscapeConfig {
  mode: AmbientSoundscape;
  volume: number;
  muted: boolean;
}

function createSeamlessNoiseBuffer(ac: AudioContext, kind: 'brown' | 'pink'): AudioBuffer {
  const sr = ac.sampleRate || 44100;
  const len = Math.max(4096, Math.floor(sr * 2.5));
  const buf = ac.createBuffer(1, len, sr);
  const ch = buf.getChannelData(0);
  if (kind === 'brown') {
    let acc = 0;
    for (let i = 0; i < len; i++) {
      acc = (acc + 0.024 * (Math.random() * 2 - 1)) / 1.024;
      ch[i] = Math.max(-1, Math.min(1, acc * 3.1));
    }
  } else {
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.015) * 1.45));
    }
  }
  // Crossfade tail into head over 64ms for click-free loop boundaries.
  const fade = Math.min(Math.floor(sr * 0.064), Math.floor(len / 8));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    ch[i] = ch[i]! * t + ch[len - fade + i]! * (1 - t);
  }
  return buf;
}

/**
 * Zero-asset procedural WebAudio focus soundscapes (`brown-noise`, `rain-window`, `lofi-warmth`).
 * Automatically suspends its AudioContext when muted or set to `off` (0% idle CPU).
 */
export class OasisAmbientSoundscape {
  private config: AmbientSoundscapeConfig = { mode: 'off', volume: 0.28, muted: true };
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeMode: AmbientSoundscape = 'off';
  private activeNodes: AudioNode[] = [];
  private activeSources: AudioScheduledSourceNode[] = [];
  private brownBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(initial?: Partial<AmbientSoundscapeConfig>) {
    if (initial) this.updateConfig(initial);
  }

  getMode(): AmbientSoundscape { return this.activeMode; }
  isRunning(): boolean { return this.activeMode !== 'off' && this.audioCtx?.state === 'running'; }

  updateConfig(patch: Partial<AmbientSoundscapeConfig>): void {
    const oldVolume = this.config.volume;
    this.config = { ...this.config, ...patch };
    const vol = Math.max(0, Math.min(1, Number.isFinite(this.config.volume) ? this.config.volume : 0.28));
    this.config.volume = vol;
    if (this.config.muted || this.config.mode === 'off' || vol <= 0.001) {
      this.stopPlayback(false);
      return;
    }
    if (this.audioCtx && (this.activeMode !== this.config.mode || oldVolume !== vol || this.stopTimer !== null)) {
      this.startOrUpdate(this.config.mode, vol);
    }
  }

  unlock(): void {
    if (this.config.muted || this.config.mode === 'off' || this.config.volume <= 0.001) return;
    if (!this.isRunning()) this.startOrUpdate(this.config.mode, this.config.volume);
  }

  dispose(): void {
    this.stopPlayback(true);
  }

  private ensureContext(): AudioContext | null {
    if (this.stopTimer !== null) { clearTimeout(this.stopTimer); this.stopTimer = null; }
    if (!this.audioCtx) {
      const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
      const Ctor = g.AudioContext ?? g.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.audioCtx = new Ctor();
        this.masterGain = this.audioCtx.createGain();
        this.masterGain.gain.value = 0.0001;
        this.masterGain.connect(this.audioCtx.destination);
      } catch {
        this.dispose();
        return null;
      }
    }
    const ac = this.audioCtx;
    if (ac.state === 'suspended') {
      try {
        void ac.resume?.()?.then?.(() => {
          if (this.audioCtx === ac && ac.state === 'running' && (this.activeMode === 'off' || this.config.muted || this.config.mode === 'off')) {
            try { void ac.suspend?.()?.catch?.(() => {}); } catch {}
          }
        })?.catch?.(() => {});
      } catch {}
    }
    return ac;
  }

  private teardownGraph(): void {
    for (const s of this.activeSources) { try { s.stop(); } catch {} try { s.disconnect(); } catch {} }
    for (const n of this.activeNodes) { try { n.disconnect(); } catch {} }
    this.activeSources = [];
    this.activeNodes = [];
    this.activeMode = 'off';
  }

  private startOrUpdate(mode: Exclude<AmbientSoundscape, 'off'>, vol: number): void {
    const ac = this.ensureContext();
    if (!ac || !this.masterGain) return;
    const now = ac.currentTime || 0;
    const targetGain = vol * 0.24;
    if (this.activeMode !== mode) {
      this.teardownGraph();
      try { this.buildSceneGraph(ac, this.masterGain, mode, now); }
      catch { this.dispose(); return; }
      this.activeMode = mode;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0.0001, now);
      this.masterGain.gain.linearRampToValueAtTime(targetGain, now + 0.24);
    } else {
      const gain = this.masterGain.gain;
      if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
      else gain.cancelScheduledValues(now);
      gain.setTargetAtTime(targetGain, now, 0.04);
    }
  }

  private buildSceneGraph(
    ac: AudioContext,
    dest: GainNode,
    mode: Exclude<AmbientSoundscape, 'off'>,
    now: number,
  ): void {
    const src = ac.createBufferSource();
    src.loop = true;
    if (mode === 'brown-noise') {
      this.brownBuf ??= createSeamlessNoiseBuffer(ac, 'brown');
      src.buffer = this.brownBuf;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 0.6;
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 46;
      src.connect(hp); hp.connect(lp); lp.connect(dest);
      this.activeNodes.push(hp, lp);
      this.activeSources.push(src);
      src.start(now);
      return;
    }
    this.pinkBuf ??= createSeamlessNoiseBuffer(ac, 'pink');
    src.buffer = this.pinkBuf;
    if (mode === 'rain-window') {
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1120; bp.Q.value = 0.52;
      const sub = ac.createBiquadFilter(); sub.type = 'lowpass'; sub.frequency.value = 240;
      const subGain = ac.createGain(); subGain.gain.value = 0.45;
      const lfo = ac.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.09;
      const lfoDepth = ac.createGain(); lfoDepth.gain.value = 220;
      lfo.connect(lfoDepth); lfoDepth.connect(bp.frequency);
      src.connect(bp); bp.connect(dest);
      src.connect(sub); sub.connect(subGain); subGain.connect(dest);
      this.activeNodes.push(bp, sub, subGain, lfoDepth);
      this.activeSources.push(src, lfo);
      src.start(now); lfo.start(now);
      return;
    }
    // lofi-warmth: velvety tape hiss + subtle drifting warm fifth hum
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 920; lp.Q.value = 0.7;
    const hissGain = ac.createGain(); hissGain.gain.value = 0.55;
    const hum1 = ac.createOscillator(); hum1.type = 'sine'; hum1.frequency.value = 110;
    const hum2 = ac.createOscillator(); hum2.type = 'triangle'; hum2.frequency.value = 165;
    const humLp = ac.createBiquadFilter(); humLp.type = 'lowpass'; humLp.frequency.value = 260;
    const humGain = ac.createGain(); humGain.gain.value = 0.06;
    const lfo = ac.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.14;
    const lfoDepth = ac.createGain(); lfoDepth.gain.value = 0.018;
    lfo.connect(lfoDepth); lfoDepth.connect(humGain.gain);
    src.connect(lp); lp.connect(hissGain); hissGain.connect(dest);
    hum1.connect(humLp); hum2.connect(humLp); humLp.connect(humGain); humGain.connect(dest);
    this.activeNodes.push(lp, hissGain, humLp, humGain, lfoDepth);
    this.activeSources.push(src, hum1, hum2, lfo);
    src.start(now); hum1.start(now); hum2.start(now); lfo.start(now);
  }

  private stopPlayback(closePermanently: boolean): void {
    if (!closePermanently && this.stopTimer !== null) return;
    if (this.stopTimer !== null) { clearTimeout(this.stopTimer); this.stopTimer = null; }
    const ac = this.audioCtx;
    if (!ac) { this.teardownGraph(); return; }
    const now = ac.currentTime || 0;
    if (this.masterGain && !closePermanently && this.activeMode !== 'off') {
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value || 0.0001), now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
      } catch {}
      this.stopTimer = setTimeout(() => {
        this.stopTimer = null;
        this.teardownGraph();
        if (this.audioCtx === ac && ac.state === 'running') {
          try { void ac.suspend?.()?.catch?.(() => {}); } catch {}
        }
      }, 140);
      return;
    }
    this.teardownGraph();
    if (closePermanently) {
      try { void ac.close?.()?.catch?.(() => {}); } catch {}
      this.audioCtx = null; this.masterGain = null; this.brownBuf = null; this.pinkBuf = null;
    } else if (ac.state === 'running') {
      try { void ac.suspend?.()?.catch?.(() => {}); } catch {}
    }
  }
}
