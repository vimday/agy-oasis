import type { StageMotion, StageVariant, stageJoints } from './pet-stage-motion.js';

export type Pivot = (slot: number, x: number, y: number, degrees: number, dx?: number, dy?: number) => void;
type Chain = readonly [number, number, number, number, number, number];
type Pair = [Chain, Chain];

// Shoulder, elbow and wrist in the original 640px artwork. The raised hands
// need their own local axes. In particular the pointing arm crosses the chest.
const coat: Pair = [[271,142,255,217,274,180], [380,140,389,226,400,318]];
const arms: Record<Exclude<StageVariant, undefined | 'chibi'>, Pair> = {
  cyber: [[271,141,257,224,257,318], [382,140,391,222,399,318]],
  rain: [[296,140,284,225,250,184], [407,139,416,227,418,323]],
  sync: [[283,136,269,224,241,310], [388,137,396,224,429,309]],
  billboard: [[272,132,308,184,371,137], [348,183,360,230,384,305]],
  noir: [[261,141,251,225,293,260], [379,141,390,225,346,260]],
  error: [[272,144,261,207,290,146], coat[1]],
};
const chain = (variant: StageVariant, side: number) => (variant && variant !== 'chibi' ? arms[variant] : coat)[side];
function ease(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// Partition the original sleeve weight instead of adding rotations on top of
// each other. The palm and fingers travel together beyond the wrist.
export function armWeights(weights: number[], x: number, y: number, variant: StageVariant) {
  if (variant === 'noir') return weights;
  for (let i = 0; i < 2; i++) {
    const mass = weights[i + 3];
    const [, , ex, ey, wx, wy] = chain(variant, i);
    const length = Math.hypot(wx - ex, wy - ey);
    const along = ((x - ex) * (wx - ex) + (y - ey) * (wy - ey)) / length;
    const forearm = ease((along + 23) / 46);
    const wrist = ease((along - length + 21) / 26) * Math.min(1, 49 / Math.hypot(x - wx, y - wy));
    weights[i + 3] = mass * (1 - forearm);
    weights[i + 12] = mass * forearm * (1 - wrist);
    weights[i + 14] = mass * forearm * wrist;
  }
  return weights;
}

function jointOffset(x: number, y: number, angle: number) {
  const radians = angle * Math.PI / 180;
  const c = Math.cos(radians) - 1, s = Math.sin(radians);
  return [x * c - y * s, x * s + y * c];
}

function bend(rotate: Pivot, i: number, arm: Chain, shoulder: number, elbow: number, wrist: number) {
  const [sx, sy, ex, ey, wx, wy] = arm;
  const [dx, dy] = jointOffset(ex - sx, ey - sy, shoulder);
  const [hx, hy] = jointOffset(wx - ex, wy - ey, shoulder + elbow);
  rotate(3 + i, sx, sy, shoulder);
  rotate(12 + i, ex, ey, shoulder + elbow, dx, dy);
  rotate(14 + i, wx, wy, shoulder + elbow + wrist, dx + hx, dy + hy);
}

export function bearing(m: StageMotion) {
  const idle = Math.sin(m.time * 1.18) * 0.28 + Math.sin(m.time * 0.62) * 0.16;
  return (m.look ? m.load : Math.sin(m.step) * m.pace) + idle * (1 - m.pace);
}

export function upperBody(m: StageMotion, j: ReturnType<typeof stageJoints>, rotate: Pivot, variant: StageVariant) {
  const hip = bearing(m);
  const swing = Math.cos(m.step - 0.33) * m.pace;
  const point = variant === 'billboard' && m.handHigh;
  const live = ease((-m.y - 0.24) / 0.28);
  const locked = 1 - ease((m.handAge - 0.46) / 0.3);
  const raised = variant === 'billboard' ? live * (1 - locked) + Number(point) * locked : 0;
  const reachL = Math.min(1, Math.max(0, (j.pawL - j.stride * 18) / 102));
  const reachR = Math.min(1, Math.max(0, (-j.pawR + j.stride * 18) / 102));
  const left = Math.max(reachL, raised * reachR);
  const right = (1 - raised) * reachR;
  const tap = (delay: number) => ease((m.handAge - delay) / 0.15) * (1 - ease((m.handAge - delay - 0.21) / 0.43));
  if (variant === 'noir') {
    // The two hands are clasped. Keep their grip intact while adding poised runway counter-sway.
    const meet = 0.45 * Math.max(left, right) + 0.55 * tap(0.04);
    rotate(3, 319, 240, 1.7 * (right - left) - 1.75 * swing, -2.15 * hip, -7 * meet - 1.55 * swing);
  } else for (let i = 0; i < 2; i++) {
    const arm = chain(variant, i);
    const sign = i === 0 ? 1 : -1;
    const active = m.handSide !== 0 && (point ? i === 0 : m.handSide === -sign);
    const reach = i === 0 ? left : right;
    const signal = (delay: number) => 0.47 * reach + (active ? 0.53 * tap(delay) : 0);
    const shoulder = signal(0), elbow = signal(0.045);
    const wrist = signal(0.105) + (active ? 0.35 * Math.sin((m.handAge - 0.11) * 23) * tap(0.13) : 0);
    const walkSwing = (variant === 'sync' ? 2.25 : variant === 'rain' ? 1.15 : variant === 'billboard' ? 0.8 : 1.25) * swing;
    const drift = 0.24 * Math.sin(m.time * 2.1) + walkSwing;
    if (i === 0 && variant === 'rain') bend(rotate, i, arm, shoulder + drift * 0.62, 5.5 * elbow + drift * 0.65, 5.2 * wrist + 0.45 * walkSwing);
    else if (i === 0 && variant === 'billboard') bend(rotate, i, arm, -0.7 * shoulder, -3.6 * elbow - drift, -4.5 * wrist);
    else if (i === 0 && variant === 'error') bend(rotate, i, arm, 0.4 * shoulder, -2.2 * elbow - drift, -2.5 * wrist);
    else if (i === 0 && !variant) bend(rotate, i, arm, 1.2 * shoulder + drift, -4 * elbow - drift, -4 * wrist);
    else {
      const range = variant === 'sync' ? 0.88 : 0.92;
      const paceLift = variant === 'rain' || variant === 'billboard' ? 0.45 : 1.25;
      bend(rotate, i, arm, sign * (1.7 * shoulder * range + paceLift * m.pace) + drift,
        sign * (3.5 * elbow * range + paceLift * 0.85 * m.pace) + 1.05 * drift, sign * 5.3 * wrist * range + 0.48 * walkSwing);
    }
  }
  const breeze = (j.breeze - 6 * j.stride) * 0.17;
  const hemMul = variant === 'sync' ? 1.24 : variant === 'rain' ? 1.04 : variant === 'noir' ? 1.08 : 1.0;
  rotate(5, 323, 291, breeze - 1.75 * hemMul * hip, 7.0 * hemMul * hip, -3.2 * hip * hip + 3.2 * m.landing);
  rotate(10, 0, 0, 0, -2.2 * hip, -2.9 * left - 2.4 * swing);
  rotate(11, 0, 0, 0, -2.2 * hip, -2.9 * right + 2.4 * swing);
}
