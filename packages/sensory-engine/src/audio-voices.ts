import { connectWithStereoPan } from './ambient-soundscape.js';
import { GRAND_WHITE_MIDI } from './piano-palettes.js';
import type { AcousticTimbre, HarmonicScaleId, NativeMidiNoteTuple, VisualizerPulseEvent } from './types.js';

export const HARMONIC_SCALES: Readonly<Record<HarmonicScaleId, readonly number[]>> = Object.freeze({
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  pentatonic: [0, 2, 4, 7, 9],
  cPentatonic: [0, 2, 4, 7, 9],
  Dmaj9: [1, 2, 4, 6, 9, 11],
  dmaj9: [1, 2, 4, 6, 9, 11],
  'F#m9': [1, 4, 6, 8, 9, 11],
  fsharpMin9: [1, 4, 6, 8, 9, 11],
  Cmaj9: [0, 2, 4, 7, 11],
  Am9: [0, 2, 4, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
});

export interface ActiveVoice {
  stop: (nowSec: number) => void;
}

export type VoiceReleaseFn = (voice: ActiveVoice, osc: AudioScheduledSourceNode, ...nodes: AudioNode[]) => void;

export type WebAudioTimbre = Exclude<AcousticTimbre, 'off' | 'grand' | 'native-grand'>;

export function clampAudioVolume(raw: unknown): number {
  const n = Number(raw);
  return Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0.85));
}

export function clampAudioIntensity(raw: unknown): number {
  const n = Number(raw);
  return Math.max(0.25, Math.min(1.0, Number.isFinite(n) && n > 0 ? n : 0.9));
}

export function computeRapidVelScale(dtMs: number, floor = 0.58): number {
  return dtMs > 0 && dtMs < 75 ? floor + (1 - floor) * (dtMs / 75) : 1.0;
}

function stopGainSmoothly(gain: GainNode, nowSec: number, rampSec: number): void {
  gain.gain.cancelScheduledValues(nowSec);
  const cur = gain.gain.value;
  gain.gain.setValueAtTime(Math.max(0.0001, Number.isFinite(cur) && cur > 0 ? cur : 0.0001), nowSec);
  gain.gain.linearRampToValueAtTime(0.0001, nowSec + rampSec);
}

export function midiToHz(midi: number): number {
  return 440.0 * Math.pow(2.0, (midi - 69.0) / 12.0);
}

export function quantizeMidiToScale(midi: number, scale: HarmonicScaleId, minMidi = 48, maxMidi = 91): number {
  const clamped = Math.max(minMidi, Math.min(maxMidi, Math.round(midi)));
  if (scale === 'chromatic') return clamped;
  const pcs = HARMONIC_SCALES[scale] ?? HARMONIC_SCALES.pentatonic;
  let best = clamped;
  let bestDist = 999;
  for (let delta = -6; delta <= 6; delta++) {
    const candidate = clamped + delta;
    if (candidate < minMidi || candidate > maxMidi) continue;
    if (pcs.includes(((candidate % 12) + 12) % 12)) {
      const dist = Math.abs(delta);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
  }
  return best;
}

export function ratioToMidi(xRatio: number, isBlack: boolean, scale: HarmonicScaleId): number {
  const clamped = Math.max(0, Math.min(0.999, Number(xRatio) || 0.5));
  const idx = Math.min(GRAND_WHITE_MIDI.length - 1, Math.floor(clamped * GRAND_WHITE_MIDI.length));
  return quantizeMidiToScale(GRAND_WHITE_MIDI[idx] + (isBlack ? 1 : 0), scale, 36, 95);
}

export function createPinkNoiseBuffer(ac: AudioContext): AudioBuffer {
  const len = Math.max(1024, Math.floor(ac.sampleRate * 0.08));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const ch = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + 0.06 * (Math.random() * 2 - 1)) / 1.06;
    ch[i] = last * 2.4;
  }
  return buf;
}

export function synthFeltVoice(
  ac: AudioContext,
  dest: AudioNode,
  t0: number,
  midi: number,
  vel: number,
  dur: number,
  onRelease: VoiceReleaseFn,
): void {
  const freq = midiToHz(Math.max(40, Math.min(96, midi)));
  const oscBody = ac.createOscillator();
  const oscHarm = ac.createOscillator();
  const harmGain = ac.createGain();
  const filter = ac.createBiquadFilter();
  const voiceGain = ac.createGain();

  oscBody.type = 'triangle';
  oscBody.frequency.setValueAtTime(freq * 1.0045, t0);
  oscBody.frequency.exponentialRampToValueAtTime(freq, t0 + 0.012);

  oscHarm.type = 'sine';
  oscHarm.frequency.setValueAtTime(freq * 2.0014, t0);
  harmGain.gain.setValueAtTime(0.22, t0);
  harmGain.gain.exponentialRampToValueAtTime(0.018, t0 + Math.min(0.2, dur * 0.55));

  filter.type = 'lowpass';
  filter.Q.value = 0.68;
  filter.frequency.setValueAtTime(Math.min(2450, Math.max(420, freq * (2.35 + vel * 1.45))), t0);
  filter.frequency.exponentialRampToValueAtTime(Math.min(1350, Math.max(260, freq * 1.24)), t0 + 0.25);

  const peak = Math.max(0.008, 0.132 * vel);
  voiceGain.gain.setValueAtTime(0.0001, t0);
  voiceGain.gain.linearRampToValueAtTime(peak, t0 + 0.006);
  voiceGain.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.44), t0 + 0.1);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  voiceGain.gain.linearRampToValueAtTime(0, t0 + dur + 0.01);

  oscBody.connect(filter);
  oscHarm.connect(harmGain);
  harmGain.connect(filter);
  filter.connect(voiceGain);
  const panner = connectWithStereoPan(ac, voiceGain, dest, midi);

  let hammerOsc: OscillatorNode | null = null;
  let hammerGain: GainNode | null = null;
  if (vel > 0.24) {
    hammerOsc = ac.createOscillator(); hammerGain = ac.createGain();
    hammerOsc.type = 'sine';
    hammerOsc.frequency.setValueAtTime(138, t0);
    hammerOsc.frequency.exponentialRampToValueAtTime(62, t0 + 0.018);
    hammerGain.gain.setValueAtTime(0.0001, t0);
    hammerGain.gain.linearRampToValueAtTime(0.028 * vel, t0 + 0.002);
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);
    hammerOsc.connect(hammerGain); hammerGain.connect(panner ?? dest);
    hammerOsc.start(t0); hammerOsc.stop(t0 + 0.026);
  }

  const voice: ActiveVoice = {
    stop: (nowSec) => {
      try {
        stopGainSmoothly(voiceGain, nowSec, 0.016);
        if (hammerGain) stopGainSmoothly(hammerGain, nowSec, 0.008);
        oscBody.stop(nowSec + 0.02);
        oscHarm.stop(nowSec + 0.02);
        hammerOsc?.stop(nowSec + 0.01);
      } catch {}
    },
  };
  const cleanupNodes: AudioNode[] = [voiceGain, ...(panner ? [panner] : []), ...(hammerGain ? [hammerGain] : [])];
  onRelease(voice, oscBody, ...cleanupNodes);
  oscBody.start(t0);
  oscHarm.start(t0);
  oscBody.stop(t0 + dur + 0.016);
  oscHarm.stop(t0 + dur + 0.016);
}

export function synthKalimbaVoice(
  ac: AudioContext,
  dest: AudioNode,
  t0: number,
  midi: number,
  vel: number,
  dur: number,
  onRelease: VoiceReleaseFn,
): void {
  const freq = midiToHz(Math.max(52, Math.min(96, midi)));
  const oscFund = ac.createOscillator();
  const oscTine = ac.createOscillator();
  const tineGain = ac.createGain();
  const voiceGain = ac.createGain();

  oscFund.type = 'sine';
  oscFund.frequency.setValueAtTime(freq, t0);
  oscTine.type = 'sine';
  oscTine.frequency.setValueAtTime(freq * 2.756, t0);
  tineGain.gain.setValueAtTime(0.16 * vel, t0);
  tineGain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.045);

  const kDur = Math.min(0.68, dur * 1.15);
  voiceGain.gain.setValueAtTime(0.0001, t0);
  voiceGain.gain.linearRampToValueAtTime(Math.max(0.008, 0.145 * vel), t0 + 0.003);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, t0 + kDur);

  oscFund.connect(voiceGain);
  oscTine.connect(tineGain);
  tineGain.connect(voiceGain);
  const panner = connectWithStereoPan(ac, voiceGain, dest, midi);

  const voice: ActiveVoice = {
    stop: (nowSec) => {
      try {
        stopGainSmoothly(voiceGain, nowSec, 0.014);
        oscFund.stop(nowSec + 0.018);
        oscTine.stop(nowSec + 0.018);
      } catch {}
    },
  };
  onRelease(voice, oscFund, voiceGain, ...(panner ? [panner] : []));
  oscFund.start(t0);
  oscTine.start(t0);
  oscFund.stop(t0 + kDur + 0.015);
  oscTine.stop(t0 + 0.06);
}

export function synthTactileVoice(
  ac: AudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  t0: number,
  midi: number,
  vel: number,
  onRelease: VoiceReleaseFn,
): void {
  const jitter = 1 + ((midi % 12) - 6) / 60;
  const thock = ac.createOscillator();
  const thockGain = ac.createGain();
  const clickSrc = ac.createBufferSource();
  const clickFilter = ac.createBiquadFilter();
  const clickGain = ac.createGain();

  thock.type = 'sine';
  thock.frequency.setValueAtTime(250 * jitter, t0);
  thock.frequency.exponentialRampToValueAtTime(88 * jitter, t0 + 0.024);
  thockGain.gain.setValueAtTime(0.0001, t0);
  thockGain.gain.linearRampToValueAtTime(0.14 * vel, t0 + 0.002);
  thockGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.036);

  clickSrc.buffer = noiseBuffer;
  clickFilter.type = 'bandpass';
  clickFilter.frequency.setValueAtTime(1850 * jitter, t0);
  clickFilter.Q.value = 1.8;
  clickGain.gain.setValueAtTime(0.095 * vel, t0);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.015);

  thock.connect(thockGain);
  clickSrc.connect(clickFilter);
  clickFilter.connect(clickGain);
  const panner = connectWithStereoPan(ac, thockGain, dest, midi);
  clickGain.connect(panner ?? dest);

  const voice: ActiveVoice = {
    stop: (nowSec) => {
      try {
        stopGainSmoothly(thockGain, nowSec, 0.008);
        stopGainSmoothly(clickGain, nowSec, 0.008);
        thock.stop(nowSec + 0.01);
        clickSrc.stop(nowSec + 0.01);
      } catch {}
    },
  };
  onRelease(voice, thock, thockGain, clickGain, ...(panner ? [panner] : []));
  thock.start(t0);
  clickSrc.start(t0);
  thock.stop(t0 + 0.042);
  clickSrc.stop(t0 + 0.022);
}

export function synthRainVoice(
  ac: AudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  t0: number,
  midi: number,
  vel: number,
  dur: number,
  onRelease: VoiceReleaseFn,
): void {
  const freq = midiToHz(Math.max(58, Math.min(96, midi)));
  const drop = ac.createOscillator();
  const dropGain = ac.createGain();
  const mist = ac.createBufferSource();
  const mistFilter = ac.createBiquadFilter();
  const mistGain = ac.createGain();

  drop.type = 'sine';
  drop.frequency.setValueAtTime(freq * 0.94, t0);
  drop.frequency.exponentialRampToValueAtTime(freq * 1.06, t0 + 0.032);
  dropGain.gain.setValueAtTime(0.0001, t0);
  dropGain.gain.linearRampToValueAtTime(0.068 * vel, t0 + 0.008);
  dropGain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(0.28, dur * 0.6));

  mist.buffer = noiseBuffer;
  mistFilter.type = 'bandpass';
  mistFilter.frequency.setValueAtTime(Math.min(3400, freq * 2.2), t0);
  mistFilter.Q.value = 3.2;
  mistGain.gain.setValueAtTime(0.0001, t0);
  mistGain.gain.linearRampToValueAtTime(0.048 * vel, t0 + 0.01);
  mistGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);

  drop.connect(dropGain);
  mist.connect(mistFilter);
  mistFilter.connect(mistGain);
  const panner = connectWithStereoPan(ac, dropGain, dest, midi);
  mistGain.connect(panner ?? dest);

  const voice: ActiveVoice = {
    stop: (nowSec) => {
      try {
        stopGainSmoothly(dropGain, nowSec, 0.015);
        stopGainSmoothly(mistGain, nowSec, 0.015);
        drop.stop(nowSec + 0.018);
        mist.stop(nowSec + 0.018);
      } catch {}
    },
  };
  onRelease(voice, drop, dropGain, mistGain, ...(panner ? [panner] : []));
  drop.start(t0);
  mist.start(t0);
  drop.stop(t0 + 0.3);
  mist.stop(t0 + 0.075);
}

export function buildNativeKeyNoteTuples(
  evt: VisualizerPulseEvent, scale: HarmonicScaleId, intensity: number,
): NativeMidiNoteTuple[] {
  const xr = typeof evt.xRatio === 'number' ? evt.xRatio : 0.5;
  if (evt.special === 'space') {
    return [
      [quantizeMidiToScale(48, scale, 36, 95), Math.round(58 * intensity), 0, 740],
      [quantizeMidiToScale(55, scale, 36, 95), Math.round(56 * intensity), 14, 720],
      [quantizeMidiToScale(64, scale, 36, 95), Math.round(62 * intensity), 28, 760],
    ];
  }
  if (evt.special === 'backspace') {
    const bMidi = typeof evt.midi === 'number' ? quantizeMidiToScale(evt.midi, scale, 36, 95) : ratioToMidi(xr, false, scale);
    return [
      [bMidi, Math.round(64 * intensity), 0, 440],
      [Math.max(36, bMidi - 2), Math.round(50 * intensity), 28, 440],
    ];
  }
  const midi = typeof evt.midi === 'number' ? quantizeMidiToScale(evt.midi, scale, 21, 108) : ratioToMidi(xr, Boolean(evt.isBlack), scale);
  return [[midi, Math.max(22, Math.min(114, Math.round(92 * intensity))), 0, 780]];
}
