import type { VectorCompanionId } from '@agy-oasis/sensory-engine';
import type { StudioMicroReaction } from './pet-micro-play.js';
import type { StudioPetTrickKind } from './pet-tricks-studio.js';
import type { StageWalk } from './pet-stage-walk.js';

// The pivots belong to these specific 640×640 portraits. Never apply them
// to a user's replacement artwork, even if it has the same file name.
// Daemon snapshots include the asset digest. The offline Studio preview
// provides inline data instead, so match a sample past the common WebP header.
const PORTRAITS: Record<VectorCompanionId, [string, string]> = {
  pup: ['ca542bf08e98', 'Ucxcdury9RuNzW1d'], golden: ['f1dcfee97d3e', 'WnFqsfoKWmXU9qqq'],
  whale: ['dd0390c64aa2', 'drZt27bt0/0sKjIj'], rocky: ['50b046f60f50', '1yt2NxJCgjxISJEg'],
  joi: ['fe969ca0927c', 'd0XqaImhUf75++99'], tars: ['28d47813c024', '8q931ydTkwkF/7k6'],
  claude: ['a4d7a5ad2a78', 'Mqf5+szVyVRxTn9R'], gemini: ['78f804e40df1', 'tpEs/f/XXTDxzNwj'],
  chatgpt: ['82c8585883d3', 'nyDp5VCip6TB8T2J'], grok: ['84905143fde0', 'zAvymKx9kknLd+RJ'],
};

const WARDROBE = {
  cyber: ['a29ab268f004', 'PkVS+/+rnnUWW3Tx'], rain: ['47ed970795a3', '/sfNJcd55lpuqS0R'],
  billboard: ['a27e0b3e0f69', '4KaIxWh0aBbHxRh+'], noir: ['a4865fcad10d', '2N/2z5AdrXqO45zY'],
  sync: ['7de793521fb1', 'RBQUC9h7PQrF7nGK'], error: ['1efdac58e675', 'MXNda70tov8TYHHb'],
  chibi: ['afbc42050865', 'gVwHEWX5oAXa1UMH'],
} satisfies Record<string, [string, string]>;
export type StageVariant = keyof typeof WARDROBE | undefined;

export function stageVariant(id: VectorCompanionId, pose?: string): StageVariant {
  if (id === 'whale' && pose === 'chibi') return pose;
  if (id === 'joi' && pose && pose !== 'chibi' && Object.hasOwn(WARDROBE, pose)) return pose as StageVariant;
}

function matchesArt(token: string | undefined, [hash, sample]: [string, string], offset = 256): boolean {
  const prefix = 'data:image/webp;base64,';
  return token === hash + '.w' || !!(token?.startsWith(prefix) && token.startsWith(sample, prefix.length + offset));
}

const AI_WALKS: Partial<Record<VectorCompanionId, [string, string]>> = {
  claude: ['e44ba8204a06', '0CACppEGgzSJnTsE'], gemini: ['1b00b927b808', 'D9n18BAy5TV4zd5h'],
  chatgpt: ['629d35e6b94b', 'o+EyD18nTGV9EwFm'], grok: ['edf16f70a2ed', 'YopJzRPeOw5axpS4'],
};

export function isCustomAiWalk(id: VectorCompanionId, walkToken?: string): boolean {
  if (!walkToken || !(/^[0-9a-f]{12}\.[wp]$/.test(walkToken) || walkToken.startsWith('data:image/'))) return false;
  const spec = AI_WALKS[id];
  return !spec || !matchesArt(walkToken, spec);
}

export function isSeatedGolden(id: VectorCompanionId, token?: string) {
  return id === 'golden' && matchesArt(token, ['c9512c0989e7', 'iip9ful5vVRt1fbi']);
}

// Borrow only the supplied recording, never an unrelated user walk.
export function canBorrowJoiWalk(pose: string, tokens: Readonly<Record<string, string>>) {
  return hasStageRig('joi', tokens.coat, 'coat') && (pose === 'hologram' || hasStageRig('joi', tokens[pose], pose))
    && matchesArt(tokens.walk, ['247e4c0243d1', 'YZsc2rgunNZgzG5Y']);
}

export function prefersCoatForDrag(pose: string, tokens: Readonly<Record<string, string>>) {
  return pose === 'billboard' && canBorrowJoiWalk(pose, tokens)
    && matchesArt(tokens.walk_billboard, ['4a9b40d26d88', '+9AvmvYLABbp7ExY']);
}

export function usesOriginalJoiEyes(art?: Readonly<Record<string, string>>) {
  return matchesArt(art?.coat, PORTRAITS.joi) && matchesArt(art?.blink, ['557bca75b503', 'z31EgTuRAonBbFco'], 12288);
}

export function usesOriginalDog(id: VectorCompanionId, art?: Readonly<Record<string, string>>) {
  if (id !== 'pup' && id !== 'golden') return false;
  return matchesArt(art?.idle, PORTRAITS[id]) && matchesArt(art?.sleep, id === 'pup'
    ? ['b248eb5cd42b', 'xXe02rZtmPx/erbO'] : ['63fd02ee5464', 'pFkpPUniAQjhXj14']);
}

export function hasStageRig(id: VectorCompanionId, token?: string, pose?: string): boolean {
  const variant = stageVariant(id, pose);
  if (variant) return matchesArt(token, WARDROBE[variant]);
  const idle = id === 'joi' ? 'coat' : 'idle';
  return (!pose || pose === idle) && matchesArt(token, PORTRAITS[id]);
}

// These outfits have no compatible joint map. Switch to a verified walking
// portrait for the gesture only, never when either image is a replacement.
const STATIONARY_LOOKS: Partial<Record<VectorCompanionId, Record<string, [string, string]>>> = {
  claude: {
    working: ['bb8c6403566c', 'P/TIjiDAnwKcxEE4'], waiting: ['3af16a71f957', 's57Mg0qnQBp3OoU0'],
    happy: ['f33d503bb67f', 'WMwRm4S7V7tk/L5Z'], error: ['e2f6a578f28a', 'Gvq9tjy6oY0ZAJ2y'],
  },
  gemini: {
    working: ['27de17fa91df', 'sTGXzMfLTa57rFmZ'], waiting: ['2a457d1c7859', 'Oru5J9TGli/PDImN'],
    happy: ['4e075e9fa7b6', 'oSbE/gnGcbfk6KVk'], error: ['2f7b45cead24', 'hZoUXff0UlOdyRc7'],
  },
  chatgpt: {
    working: ['f48c6d84b9b9', 'KoUK2Jhad7/o0FnA'], waiting: ['ff0d148532f8', '3//3/X/f//f9f9//'],
    happy: ['20bbac1676b9', 'acS+/EXTw8qsuDGq'], error: ['e10103c35471', 'YZsxj8e+3D3Hc0Bk'],
  },
  grok: {
    working: ['16f33ca76ca4', '0jfNGCAJTsghutER'], waiting: ['a0f46067c5d7', 'D1ywBhfaSwJ/DfmQ'],
    happy: ['faf17d1c393f', 'haS60p1S27ZtjG3b'], error: ['999629b220fd', 'uUvydxPgJtnllXAb'],
  },
  whale: {
    hoodie: ['dedabb471c9c', 'Fbq4Tt0yNvzRhH5z'], plush: ['9b7fd3e7f4f2', 'l9S0S0EGP6wNkM60'],
    r1: ['01f149324723', 'mLO9zkzPnNfru0XE'], reading: ['e96907020d0e', '35rv95YVEROAd9r/'],
    working: ['e09197537e34', 'JEly/ln3gS7v7D8i'], waiting: ['f6d668d2d1f3', 'k+SjCs2AXJI8PKkZ'],
    error: ['5d105821ca76', 'kIbg7jJaQWO4u0yD'], happy: ['bc01052dd2a6', 'bdvxRnq+tKndVGPb'],
  },
  tars: {
    case: ['fb9e9eb540d0', 'FLuJFqtpATgbwEii'], endurance: ['9234e324cbcd', 'sMP9lk7IoolxPPYP'],
    reading: ['4ceb73e10f93', '08k2jrZt27Zt27Y9'], working: ['b601bce6a21b', '7XMA6frTdcvzn5Ob'],
    waiting: ['8686a927728f', '6IiYgBj4z3/+X+T4'], error: ['a8ed3254d44a', 'lMOqXUlpZVQm8bKD'],
    happy: ['8dd958a1fd94', 'X4fCYRQL2vZVK4WV'],
  },
};

export function canUseWalkingLook(id: VectorCompanionId, pose: string, art?: Readonly<Record<string, string>>) {
  const looks = STATIONARY_LOOKS[id];
  if (!looks || !art || !Object.hasOwn(looks, pose)) return false;
  return matchesArt(art[pose], looks[pose]!) && hasStageRig(id, art.idle);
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
  quiet?: boolean;
  typing: boolean;
  walk?: StageWalk;
  pointer: StagePointer;
  reaction: StudioMicroReaction;
  reactionSeq?: number;
  side: number;
  hitHigh?: boolean;
  strolling: boolean;
  trick: StudioPetTrickKind;
  speechAmp?: number;
}

export function initialStageMotion() {
  return {
    time: 0, x: 0, y: 0, warmth: 0, press: 0, reachL: 0, reachR: 0, step: 0, pace: 0, dance: 0, spin: 0, speech: 0,
    action: 'none' as StudioMicroReaction, age: 0, side: 1, seq: 0, facing: 0, landing: 0,
    load: 0, look: 0, contactL: 0, contactR: 0, handAge: 1, handSide: 0, handHigh: false,
  };
}

export type StageMotion = ReturnType<typeof initialStageMotion>;

export function isStageMotionSettled(s: StageMotion, input: StageMotionInput): boolean {
  if (input.typing || input.pointer.over || input.reaction !== 'none' || input.trick !== 'none' || input.strolling || input.walk?.moving) {
    return false;
  }
  if ((input.speechAmp ?? 0) > 0.015 || s.time < 2.0 || s.handAge < 0.82) return false;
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
  const { pointer, reaction, trick, walk } = input;
  s.time += dt;
  const seqChanged = typeof input.reactionSeq === 'number' && input.reactionSeq !== s.seq;
  if (reaction !== s.action || seqChanged) {
    s.age = 0;
    s.action = reaction;
    s.side = input.side;
    if (reaction === 'highFive') {
      s.handAge = 0;
      s.handSide = input.side;
      s.handHigh = input.hitHigh ?? pointer.y < -0.37;
    }
    if (typeof input.reactionSeq === 'number') s.seq = input.reactionSeq;
  }
  s.age += dt;
  s.handAge += dt;
  const down = reaction === 'press' || reaction === 'squeeze';
  const dance = trick === 'dance';
  const walking = (walk?.front && walk.moving) || trick === 'pup-fetch' || dance;
  const looking = pointer.over && !walking;
  s.x = damp(s.x, looking ? pointer.x : walk?.moving ? walk.facing * walk.weight * 0.7 : 0, 13);
  s.y = damp(s.y, looking ? pointer.y : 0, 13);
  s.press = damp(s.press, down ? 1 : 0, down ? 30 : 11);
  s.warmth = damp(s.warmth, pointer.warmth, 7);
  if (dance) s.spin += dt * 300 * Math.max(0.25, s.dance);
  else if (s.spin > 0) {
    const goal = Math.ceil(s.spin / 360) * 360;
    s.spin = Math.min(goal, s.spin + dt * 420);
    if (goal - s.spin < 0.5) s.spin = 0;
  }
  s.dance = damp(s.dance, (dance || s.spin > 0) ? 1 : 0, 13);
  s.speech = damp(s.speech, Math.max(0, Math.min(1, input.speechAmp ?? 0)), 18);
  if (walk?.moving) {
    s.pace = walk.weight;
    s.step = walk.phase;
    s.facing = walk.facing;
    s.landing = walk.landing;
    s.load = walk.front?.load ?? 0;
    s.look = walk.front?.look ?? 0;
    s.contactL = walk.front?.contactL ?? 0;
    s.contactR = walk.front?.contactR ?? 0;
  } else {
    s.load = damp(s.load, 0, 18);
    s.look = damp(s.look, 0, 18);
    s.contactL = damp(s.contactL, 0, 18);
    s.contactR = damp(s.contactR, 0, 18);
    s.facing = damp(s.facing, 0, 18);
    s.landing = damp(s.landing, 0, 18);
    s.pace = damp(s.pace, walking ? 1 : 0, 13);
    s.step += dt * 2 * Math.PI * (trick === 'pup-fetch' ? 3.3 : 2.8) * s.pace;
  }
  const reach = (dir: number) => {
    const highFive = reaction === 'highFive' && s.side === dir;
    const side = walk?.id === 'joi' ? ease((dir * pointer.x - 0.02) / 0.18) : ease((dir * pointer.x - 0.14) / 0.55);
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
  const bob = y * 14 + press * 14 + nod * 14 + warmth * 8 - bounce * 13 - breath * 5 - s.speech * 6 + s.landing * 12;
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
