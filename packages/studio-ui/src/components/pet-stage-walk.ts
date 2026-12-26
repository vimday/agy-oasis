import type { VectorCompanionId } from '@agy-oasis/sensory-engine';
import { approach, backToRest, createApproach, stepApproach } from './pet-stage-approach.js';
import type { WalkSheet } from './pet-stage-sheet.js';

// Portrait size and clickable silhouette radius in CSS pixels.
const PROFILE: Record<VectorCompanionId, [number, number]> = {
  pup: [158, 58], golden: [158, 70], whale: [198, 58],
  rocky: [158, 78], joi: [216, 46], tars: [174, 51],
};

export function createStageWalk(id: VectorCompanionId, pose?: string, art?: WalkSheet) {
  const [size, bodyRadius] = PROFILE[id];
  const sheet = art?.id === id && (id === 'pup' || id === 'rocky' || id === 'joi') ? art : undefined;
  const front = id === 'whale' || id === 'tars' ? createApproach(id) : undefined;
  const crossing = id === 'rocky' && sheet?.fit;
  const cycle = size * (crossing ? 0.84 : 0.56);
  return {
    id, radius: pose === 'chibi' ? 68 : crossing ? 92 : bodyRadius, size,
    sheet, front, canWalk: !!(sheet || front), forward: id !== 'rocky', elapsed: 0, dragging: false,
    cycle, cruise: cycle / (sheet ? sheet.frames / sheet.fps : 1.5), bound: 0, offset: 0, velocity: 0,
    goal: 0, facing: 0, phase: 0, weight: 0, landing: 0, moving: false,
    queue: [] as number[], wake: null as (() => void) | null,
  };
}
export type StageWalk = ReturnType<typeof createStageWalk>;

function confine(w: StageWalk, x: number) {
  return Math.min(w.bound, Math.max(-w.bound, x));
}

export function fitStageWalk(w: StageWalk, width: number) {
  if (w.forward) return;
  w.bound = Math.max(0, width * 0.5 - w.radius);
  w.offset = confine(w, w.offset);
  w.goal = confine(w, w.goal);
  w.queue = w.queue.map(x => confine(w, x));
}

function syncApproach(w: StageWalk) {
  if (!w.front) return;
  w.moving = w.front.stepping;
  w.phase = w.front.phase;
  w.weight = w.front.weight;
  w.landing = w.front.landing;
}

export function walkTo(w: StageWalk, x: number, instant = false) {
  if (!w.canWalk) return;
  w.queue.length = 0;
  if (w.front) {
    if (x === 0) backToRest(w.front, instant);
    else approach(w.front, instant);
    syncApproach(w);
    if (!instant) w.wake?.();
    return;
  }
  if (instant || (w.forward && x === 0)) {
    w.goal = w.offset = confine(w, x);
    w.elapsed = w.velocity = w.facing = 0;
    w.moving = w.dragging = false;
    return;
  }
  if (!w.moving) w.elapsed = 0;
  if (!w.forward) {
    w.goal = confine(w, x);
    if (!w.moving) w.facing = Math.sign(w.goal - w.offset);
  }
  w.moving = w.forward || w.goal !== w.offset || w.velocity !== 0;
}

export function patrolStage(w: StageWalk) {
  if (!w.canWalk) return;
  if (w.forward) { walkTo(w, 1); return; }
  const start = w.offset;
  const range = Math.min(w.bound, w.cruise * 0.84);
  const first = start > 0 ? -1 : 1;
  walkTo(w, start + first * range);
  w.queue.push(confine(w, start - first * range), start);
}

export function stepStageWalk(w: StageWalk, elapsed: number) {
  if (w.front) {
    stepApproach(w.front, elapsed);
    syncApproach(w);
    return;
  }
  if (!w.sheet || !w.moving) return;
  let remaining = Math.min(0.1, Math.max(0, elapsed));
  if (w.forward) {
    // Finish the cycle already on screen at release, including after a long
    // drag. Keep the clock continuous so the zoom does not restart each lap.
    const duration = w.sheet.frames / w.sheet.fps;
    const end = (Math.floor((w.elapsed + 1e-8) / duration) + 1) * duration;
    w.elapsed += remaining;
    if (!w.dragging && w.elapsed >= end - 1e-8) w.moving = false;
    return;
  }
  // Side-view footage is mirrored only once the horizontal velocity reverses.
  while (w.moving && remaining > 0.000001) {
    const dt = Math.min(remaining, 1 / 120);
    remaining -= dt;
    const gap = w.goal - w.offset;
    const acceleration = w.cruise * 5.8;
    const desired = Math.sign(gap) * Math.min(w.cruise, Math.sqrt(2 * acceleration * Math.abs(gap)));
    w.velocity += Math.max(-acceleration * dt, Math.min(acceleration * dt, desired - w.velocity));
    const next = confine(w, w.offset + w.velocity * dt);
    const previous = w.offset;
    if (Math.abs(w.velocity) > 0.01) w.facing = Math.sign(w.velocity);
    if (Math.abs(gap) < 0.04 || gap * (w.goal - next) <= 0) {
      w.offset = w.goal;
      w.velocity = 0;
      if (w.queue.length) w.goal = w.queue.shift()!;
      else w.moving = false;
    } else w.offset = next;
    w.elapsed += Math.min(dt, Math.abs(w.offset - previous) / w.cruise);
  }
}

export function stageHop(w: StageWalk) {
  const beat = Math.sin(w.phase);
  return w.id === 'whale' ? -4.2 * beat * beat * w.weight + w.landing * 1.4 : 0;
}
