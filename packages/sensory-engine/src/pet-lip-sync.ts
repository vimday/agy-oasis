import type { VectorCompanionId } from './vector-companions.js';

export interface PetSpeechBeat {
  readonly startMs: number;
  readonly openEndMs: number;
  readonly endMs: number;
  readonly stress: number;
}

export interface PetSpeechTimeline {
  readonly character: VectorCompanionId;
  readonly totalMs: number;
  readonly beats: readonly PetSpeechBeat[];
}

export interface PetSpeechFrame {
  readonly active: boolean;
  readonly mouthOpen: boolean;
  readonly amplitude: number;
  readonly stress: number;
  readonly beatIndex: number;
  readonly eqBars: readonly [number, number, number, number, number];
}

export const IDLE_SPEECH_FRAME: PetSpeechFrame = {
  active: false,
  mouthOpen: false,
  amplitude: 0,
  stress: 0,
  beatIndex: -1,
  eqBars: [0, 0, 0, 0, 0],
};

const TEMPO: Readonly<Record<VectorCompanionId, number>> = {
  pup: 0.9, rocky: 0.94, whale: 0.96, golden: 0.98, tars: 1.06, joi: 1.12,
  claude: 1.02, gemini: 0.97, chatgpt: 0.99, grok: 0.91,
};

const CJK_RE = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/;
const SOFT_PAUSE_RE = /[,、;:·—–-]/;
const HARD_PAUSE_RE = /[.。!！?？…]/;
const EMPH_RE = /[!！?？♪♬]/;

function countLatinSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.endsWith('e') && !clean.endsWith('le') ? clean.slice(0, -1) : clean;
  const groups = trimmed.match(/[aeiouy]+/g);
  return Math.max(1, Math.min(6, groups ? groups.length : 1));
}

/** Parses EN/CJK text and punctuation into a deterministic syllable lip-sync cadence. */
export function buildSpeechTimeline(
  text: string,
  character: VectorCompanionId,
  maxTalkMs = 3400,
): PetSpeechTimeline {
  const clean = text.trim();
  if (!clean || maxTalkMs < 200) return { character, totalMs: 0, beats: [] };
  const tempo = TEMPO[character] ?? 1;
  const beats: PetSpeechBeat[] = [];
  let cursor = 0;

  const pushBeat = (openMs: number, closeMs: number, stress: number): boolean => {
    const o = Math.round(openMs * tempo);
    const c = Math.round(closeMs * tempo);
    if (cursor + o > maxTalkMs) return false;
    beats.push({ startMs: cursor, openEndMs: cursor + o, endMs: Math.min(maxTalkMs, cursor + o + c), stress });
    cursor += o + c;
    return cursor < maxTalkMs;
  };

  let i = 0;
  while (i < clean.length && cursor < maxTalkMs) {
    const ch = clean[i]!;
    if (/\s/.test(ch)) { cursor += Math.round(28 * tempo); i += 1; continue; }
    if (SOFT_PAUSE_RE.test(ch)) { cursor += Math.round(135 * tempo); i += 1; continue; }
    if (HARD_PAUSE_RE.test(ch)) {
      if (EMPH_RE.test(ch) && beats.length) {
        const last = beats[beats.length - 1]!;
        beats[beats.length - 1] = { ...last, stress: 1 };
      }
      cursor += Math.round(205 * tempo);
      i += 1;
      continue;
    }
    if (ch === '♪' || ch === '♬' || ch === '♫') {
      if (!pushBeat(125, 55, 1)) break;
      i += 1;
      continue;
    }
    if (CJK_RE.test(ch)) {
      if (!pushBeat(94, 48, 0.55)) break;
      i += 1;
      continue;
    }
    if (/[A-Za-z0-9]/.test(ch)) {
      let j = i + 1;
      while (j < clean.length && /[A-Za-z0-9'’]/.test(clean[j]!)) j += 1;
      const tok = clean.slice(i, j);
      const count = /[A-Za-z]/.test(tok) ? countLatinSyllables(tok) : Math.min(3, tok.length);
      for (let s = 0; s < count; s += 1) {
        if (!pushBeat(s === 0 ? 96 : 84, 46, s === 0 ? 0.72 : 0.48)) break;
      }
      cursor += Math.round(26 * tempo);
      i = j;
      continue;
    }
    i += 1;
  }

  const totalMs = beats.length ? Math.min(maxTalkMs, beats[beats.length - 1]!.endMs) : 0;
  return { character, totalMs, beats };
}

/** Samples the live speaking mouth state, amplitude, and 5-bar voice equalizer at `elapsedMs`. */
export function sampleSpeechFrame(timeline: PetSpeechTimeline | null, elapsedMs: number): PetSpeechFrame {
  if (!timeline || !timeline.beats.length || elapsedMs < 0 || elapsedMs >= timeline.totalMs) {
    return IDLE_SPEECH_FRAME;
  }
  const beats = timeline.beats;
  let lo = 0;
  let hi = beats.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = beats[mid]!;
    if (elapsedMs < b.startMs) hi = mid - 1;
    else if (elapsedMs >= b.endMs) lo = mid + 1;
    else { idx = mid; break; }
  }
  if (idx < 0) return { ...IDLE_SPEECH_FRAME, active: true };
  const b = beats[idx]!;
  const mouthOpen = elapsedMs < b.openEndMs;
  const amp = mouthOpen
    ? Math.sin(((elapsedMs - b.startMs) / Math.max(1, b.openEndMs - b.startMs)) * Math.PI) * (0.62 + 0.38 * b.stress)
    : 0.22 * (1 - (elapsedMs - b.openEndMs) / Math.max(1, b.endMs - b.openEndMs));
  const ph = idx * 1.7 + elapsedMs * 0.018;
  const bar = (w: number, off: number) => Math.max(0.08, Math.min(1, amp * (w + 0.32 * Math.abs(Math.sin(ph + off)))));
  return {
    active: true,
    mouthOpen,
    amplitude: amp,
    stress: b.stress,
    beatIndex: idx,
    eqBars: [bar(0.62, 0), bar(0.86, 1.1), bar(1.0, 2.2), bar(0.84, 3.3), bar(0.58, 4.4)],
  };
}

const JOI_TALK_POSES = new Set(['coat', 'rain', 'noir', 'sync', 'billboard', 'cyber']);

/** Returns whether to show the companion's pixel-locked `talk` (or `talk_<pose>`) sprite. */
export function shouldShowTalkSprite(
  character: VectorCompanionId,
  basePoseKey: string,
  speech: PetSpeechFrame,
): boolean {
  if (!speech.active) return false;
  const defPose = character === 'joi' ? 'coat' : 'idle';
  const supported = basePoseKey === defPose
    || (character === 'joi' && JOI_TALK_POSES.has(basePoseKey))
    || (character === 'whale' && basePoseKey === 'chibi');
  if (!supported) return false;
  // Whale's `idle.webp` already has an open smile (`talk.webp` is closed-mouth); `chibi.webp` is closed (`talk_chibi.webp` is open).
  return (character === 'whale' && basePoseKey === 'idle') ? !speech.mouthOpen : speech.mouthOpen;
}
