import type { VectorCompanionId } from '@agy-oasis/sensory-engine';
import type { StudioMicroReaction } from './pet-micro-play.js';
import type { StudioPetTrickKind } from './pet-tricks-studio.js';

// The pivots belong to these specific 640×640 portraits. Never apply them
// to a user's replacement artwork, even if it has the same file name.
// Daemon snapshots include the asset digest. The offline Studio preview
// provides inline data instead, so match a sample past the common WebP header.
const PORTRAITS: Record<VectorCompanionId, [string, string]> = {
  pup: ['ca542bf08e98', 'Ucxcdury9RuNzW1d'], golden: ['f1dcfee97d3e', 'WnFqsfoKWmXU9qqq'],
  whale: ['dd0390c64aa2', 'drZt27bt0/0sKjIj'], rocky: ['320bebd50d6c', 'ykJZTTfFmKBTKL8p'],
  joi: ['fe969ca0927c', 'd0XqaImhUf75++99'], tars: ['28d47813c024', '8q931ydTkwkF/7k6'],
};

function matchesArt(token: string | undefined, [hash, sample]: [string, string]): boolean {
  const prefix = 'data:image/webp;base64,';
  return token === hash + '.w' || !!(token?.startsWith(prefix) && token.startsWith(sample, prefix.length + 256));
}

export function hasStageRig(id: VectorCompanionId, token?: string): boolean {
  return matchesArt(token, PORTRAITS[id]);
}

// Prefer an explicit replacement for either working portrait. Only apply the
// keyboard geometry to the original two-paws-at-the-desk illustration.
export function keyboardPortrait(id: VectorCompanionId, art?: Readonly<Record<string, string>>) {
  if ((id !== 'pup' && id !== 'golden') || !art?.working_b) return 'none';
  const white = id === 'pup';
  if (art.working && !matchesArt(art.working, white
    ? ['85449f5c1f1a', 'zp4BACJBVWoYohla'] : ['accd621377a3', 'i04tiR5qF3eP/ktu'])) return 'none';
  return matchesArt(art.working_b, white
    ? ['e04beec03b2c', 'c2cCgEhQlRqGaIaW'] : ['8407607afaed', '8fbSKbKHztvPv8+C']) ? 'animated' : 'replacement';
}

export interface StagePointer {
  x: number;
  y: number;
  over: boolean;
  warmth: number;
}

export interface StageMotionInput {
  typing: boolean;
  pointer: StagePointer;
  reaction: StudioMicroReaction;
  reactionSeq?: number;
  side: number;
  strolling: boolean;
  trick: StudioPetTrickKind;
  speechAmp?: number;
}

export function initialStageMotion() {
  return {
    time: 0, x: 0, y: 0, warmth: 0, press: 0, reachL: 0, reachR: 0, step: 0, pace: 0, dance: 0, speech: 0,
    action: 'none' as StudioMicroReaction, age: 0, side: 1, seq: 0,
  };
}

export type StageMotion = ReturnType<typeof initialStageMotion>;

export function isStageMotionSettled(s: StageMotion, input: StageMotionInput): boolean {
  if (input.typing || input.pointer.over || input.reaction !== 'none' || input.trick !== 'none' || input.strolling) {
    return false;
  }
  if ((input.speechAmp ?? 0) > 0.015 || s.time < 2.0) return false;
  return s.press < 0.008 && s.warmth < 0.008 && Math.abs(s.x) < 0.006 && Math.abs(s.y) < 0.006
    && s.pace < 0.006 && s.dance < 0.006 && (s.reachL + s.reachR) < 0.006 && s.speech < 0.008;
}

function ease(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// Exponential settling maintains the same response on high refresh displays.
// Press, gaze, feet and trailing ears each preserve their own phase on interruption.
export function advanceStageMotion(s: StageMotion, input: StageMotionInput, elapsed: number) {
  const dt = Math.min(0.06, Math.max(0, elapsed));
  const damp = (current: number, target: number, speed: number) => current + (target - current) * -Math.expm1(-dt * speed);
  const { pointer, reaction, trick } = input;
  s.time += dt;
  const seqChanged = typeof input.reactionSeq === 'number' && input.reactionSeq !== s.seq;
  if (reaction !== s.action || seqChanged) {
    s.age = 0;
    s.action = reaction;
    s.side = input.side;
    if (typeof input.reactionSeq === 'number') s.seq = input.reactionSeq;
  }
  s.age += dt;
  const down = reaction === 'press' || reaction === 'squeeze';
  const dance = trick === 'dance';
  const walking = input.strolling || trick === 'pup-fetch' || dance;
  const looking = pointer.over && !walking;
  s.x = damp(s.x, looking ? pointer.x : 0, 13);
  s.y = damp(s.y, looking ? pointer.y : 0, 13);
  s.press = damp(s.press, down ? 1 : 0, down ? 30 : 11);
  s.warmth = damp(s.warmth, pointer.warmth, 7);
  s.pace = damp(s.pace, walking ? 1 : 0, 13);
  s.dance = damp(s.dance, dance ? 1 : 0, 13);
  s.speech = damp(s.speech, Math.max(0, Math.min(1, input.speechAmp ?? 0)), 18);
  s.step += dt * 2 * Math.PI * (trick === 'pup-fetch' ? 3.3 : dance ? 2.8 : 1.85) * s.pace;
  const reach = (dir: number) => {
    const highFive = reaction === 'highFive' && s.side === dir;
    const side = ease((dir * pointer.x - 0.14) / 0.55);
    const height = Math.max(0.1, Math.min(1.24, 0.94 - pointer.y * 1.13));
    const target = looking ? Math.max(side * height, pressTarget(s.press, dir, s.x)) : 0;
    return highFive ? 1.35 : target;
  };
  s.reachL = damp(s.reachL, reach(-1), 16);
  s.reachR = damp(s.reachR, reach(1), 16);
}

function pressTarget(press: number, dir: number, x: number) {
  return press * (0.4 + 0.22 * dir * x);
}

export function stageJoints(s: StageMotion) {
  const { time: t, age, x, y, warmth, press, dance, pace, step } = s;
  const flick = (kind: StudioMicroReaction, period = 0.4) =>
    s.action === kind ? Math.sin(age * 2 * Math.PI / period) * (1 - ease(age / period)) : 0;
  const wave = (time: number) => ease(time / 0.32) * (1 - ease((time - 1.18) / 0.47)) * (0.92 - 0.18 * Math.cos(time * 15));
  const greeting = Math.max(wave(t), s.action === 'hoverGreet' ? wave(age * 3.2) : 0);
  const hello = greeting * (1 - ease((s.reachR + s.press + pace) * 1.25));
  const stride = Math.sin(step) * pace;
  const bounce = Math.abs(stride);
  const nod = flick('boop') + flick('land') + 0.7 * (flick('wheelDown') - flick('wheelUp'));
  const perk = flick('earFlick', 0.38);
  const tilt = 6 * x + 4 * warmth * Math.sin(t * 13) + 6 * stride + 4 * flick('dizzyRecover', 0.34);
  const breath = Math.sin(t * 2.1);
  const bob = y * 14 + press * 14 + nod * 14 + warmth * 8 - bounce * 13 - breath * 5 - s.speech * 6;
  const ears = -3 * breath + 10 * Math.cos(step - 0.55) * pace - 10 * press - 8 * warmth;
  const liftL = Math.max(hello, s.reachL, dance * (0.65 - 0.32 * Math.sin(step)));
  const liftR = Math.max(s.reachR, dance * (0.65 + 0.32 * Math.sin(step)));
  const pawHit = (dir: number) => s.side === dir ? flick('highFive', 0.46) : 0;
  return {
    tilt, bob, stride, breath, liftFootL: Math.max(0, stride) * 34, liftFootR: Math.max(0, -stride) * 34,
    earL: ears - (s.side < 0 ? 29 * perk : 0) + tilt,
    earR: -ears + (s.side > 0 ? 29 * perk : 0) + tilt,
    pawL: 91 * liftL + 18 * stride + 12 * pawHit(-1) + 4 * breath,
    pawR: -91 * liftR + 18 * stride - 12 * pawHit(1) - 4 * breath,
    raisedPaw: -22 * liftL + 8 * stride + 12 * pawHit(-1) + 2 * breath,
    tail: 7 * Math.sin(t * 4.2) + 18 * flick('tailWag', 0.28) + 8 * stride + 6 * warmth * Math.sin(t * 12),
    claw: -15 * Math.max(liftR, hello) + 14 * flick('clawTap') + 2 * breath + 5 * x,
    breeze: 3 * Math.sin(t * 2.8) + 12 * flick('hemSwish', 0.46) + 6 * x + 6 * stride,
    slabL: 9 * liftL + 6 * Math.max(0, stride) + (s.side < 0 ? 11 * perk : 0),
    slabR: -9 * liftR + 6 * Math.min(0, stride) - (s.side > 0 ? 11 * perk : 0),
  };
}
