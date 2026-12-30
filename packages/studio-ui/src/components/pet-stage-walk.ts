import { isAiCompanionId, type VectorCompanionId } from '@agy-oasis/sensory-engine';
import { useMemo, useRef, useState } from 'preact/hooks';
import { approach, backToRest, createApproach, landApproach, stepApproach } from './pet-stage-approach.js';
import { canUseWalkingLook, hasStageRig, isSeatedGolden, prefersCoatForDrag } from './pet-stage-motion.js';
import { AI_ANCHORS } from './pet-stage-gait.js';
import { useWalkSheet, type WalkSheet } from './pet-stage-sheet.js';

// The ground shadow sits at the painted sole, not at the bottom of its
// transparent square. All three measurements are in stage CSS pixels.
const PROFILE: Record<VectorCompanionId, [size: number, radius: number, floorInset: number]> = {
  pup: [158, 58, 4], golden: [158, 70, 0], whale: [198, 58, 10],
  rocky: [158, 78, 0], joi: [216, 46, 1], tars: [174, 51, 8],
  claude: [198, 56, 10], gemini: [198, 56, 10], chatgpt: [198, 56, 10], grok: [198, 56, 10],
};
const BRAKE_RATE = 5.8;

export function createStageWalk(id: VectorCompanionId, pose?: string, art?: WalkSheet, token?: string) {
  const [size, bodyRadius, floorInset] = PROFILE[id];
  const feet = isAiCompanionId(id) ? AI_ANCHORS[id] : undefined;
  const sheet = art?.id === id && id !== 'tars' ? art : undefined;
  const front = !sheet && (id === 'whale' || id === 'tars' || isAiCompanionId(id)) ? createApproach(id) : undefined;
  const crossing = id === 'rocky' && sheet?.fit;
  const cycle = size * (crossing ? 0.84 : 0.56);
  return {
    id, radius: pose === 'chibi' ? 68 : crossing ? 92 : bodyRadius, size, floorInset,
    footCenter: feet ? ((feet[2] + feet[3]) / 2 - 320) * size / 640 : id === 'whale' ? (pose === 'chibi' ? -7 : -15) : 0,
    sheet, strollSheet: sheet, dragSheet: undefined as WalkSheet | undefined, front, seated: isSeatedGolden(id, token), canWalk: !!(sheet || front), forward: id !== 'rocky', elapsed: 0,
    dragging: false, continuous: false, guideLeft: Infinity, dragTake: false,
    cycle, cruise: cycle / (sheet ? sheet.frames / sheet.fps : 1.5), bound: 0, offset: 0, velocity: 0,
    goal: 0, facing: 0, phase: 0, weight: 0, landing: 0, moving: false,
    queue: [] as number[], wake: null as (() => void) | null, onMoving: null as ((moving: boolean) => void) | null,
  };
}
export type StageWalk = ReturnType<typeof createStageWalk>;

type Portraits = Readonly<Record<string, string>> | undefined;

export function useStageWalk(id: VectorCompanionId, pose: string, enabled: boolean, tokens: Portraits, art: Portraits, sheet?: WalkSheet) {
  const [moving, setMoving] = useState(false);
  const walkPose = pose === 'chibi' ? pose : undefined;
  const coat = useWalkSheet(id, enabled && id === 'joi' && prefersCoatForDrag(pose, tokens ?? art ?? {}) ? art?.walk : undefined);
  const candidate = useMemo(() => {
    const next = createStageWalk(id, walkPose, sheet, tokens?.walk);
    next.onMoving = setMoving;
    if (coat && sheet && sheet.cell === coat.cell && sheet.frames === coat.frames) next.dragSheet = coat;
    return next;
  }, [id, walkPose, sheet, tokens?.walk, coat]);
  // Finishing the capture on the same sheet matters even if a new mood
  // supplies a different recording halfway through the gesture.
  const captured = useRef(candidate);
  const current = captured.current;
  if (!enabled || current.id !== id || !(current.moving || current.dragging || current.continuous)) {
    captured.current = candidate;
  }
  const walk = captured.current;
  const changeLook = enabled && !!art?.idle && !!art[pose] && canUseWalkingLook(id, pose, tokens);
  const activePoseKey = changeLook && moving && walk.moving ? 'idle' : pose;
  const rigEnabled = enabled && !!art?.[activePoseKey] && hasStageRig(id, tokens?.[activePoseKey], activePoseKey);
  const stageEnabled = enabled && (rigEnabled || changeLook || !!walk.sheet);
  return { walk, activePoseKey, rigEnabled, stageEnabled };
}

function confine(w: StageWalk, x: number) {
  return Math.min(w.bound, Math.max(-w.bound, x));
}

export function fitStageWalk(w: StageWalk, width: number) {
  if (w.forward) return;
  w.bound = Math.max(0, width * 0.5 - w.radius);
  w.offset = confine(w, w.offset);
  w.goal = confine(w, w.goal);
  w.queue = w.queue.map(x => confine(w, x));
  if (w.continuous && !w.moving && w.bound > 4) startContinuousWalk(w);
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
  if (!w.moving) w.sheet = w.strollSheet;
  w.queue.length = 0;
  w.dragTake = false;
  w.continuous = false;
  if (instant || (w.forward && x === 0)) w.dragging = false;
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
    w.moving = false;
    return;
  }
  if (!w.moving) w.elapsed = 0;
  if (!w.forward) {
    w.goal = confine(w, x);
    if (!w.moving) w.facing = Math.sign(w.goal - w.offset);
  }
  w.moving = w.forward || w.goal !== w.offset || w.velocity !== 0;
}

export function startContinuousWalk(w: StageWalk) {
  if (!w.canWalk) return;
  if (!w.moving) w.sheet = w.strollSheet;
  w.dragging = false;
  w.guideLeft = 0;
  w.continuous = true;
  if (w.front) {
    approach(w.front, false);
    syncApproach(w);
    w.wake?.();
    return;
  }
  if (!w.forward) {
    const range = Math.min(w.bound, w.cruise * 0.92);
    const first = w.offset > 0 ? -1 : 1;
    w.goal = confine(w, first * range);
    if (!w.facing) w.facing = first;
    w.moving = true;
    return;
  }
  if (!w.moving) w.elapsed = 0;
  if (w.sheet?.fit) w.dragTake = true;
  w.moving = true;
}

export function stopContinuousWalk(w: StageWalk) {
  if (!w.continuous) return;
  w.continuous = false;
  if (w.front) landApproach(w.front);
  else if (!w.forward) {
    const stop = w.velocity * Math.abs(w.velocity) / (2 * w.cruise * BRAKE_RATE);
    w.goal = confine(w, w.offset + stop);
    w.queue.length = 0;
  }
}

export function guideStageWalk(w: StageWalk, target: number) {
  if (!w.canWalk || w.seated) return;
  w.continuous = false;
  if (!w.moving) {
    walkTo(w, w.forward ? 1 : target);
    if (w.dragSheet) w.sheet = w.dragSheet;
  }
  if (!w.forward) {
    w.goal = confine(w, target);
    if (!w.facing) w.facing = 1;
  }
  w.queue.length = 0;
  w.dragging = true;
  w.guideLeft = w.front ? 0.22 : 0.38; // Generous grace window for slow trackpad drags without dropping mid-loop.
  if (w.sheet?.fit) {
    if (!w.dragTake) w.elapsed %= w.sheet.frames / w.sheet.fps;
    w.dragTake = w.moving = true;
  }
}

// A pause keeps ownership of the pointer so moving again resumes the same
// gesture. Decelerate to the next contact without chasing the old destination.
export function releaseStageWalk(w: StageWalk, paused = false) {
  if (!w.dragging) return;
  w.dragging = paused;
  w.guideLeft = 0;
  if (!w.moving) return;
  if (w.front) landApproach(w.front);
  else if (!w.forward) {
    const stop = w.velocity * Math.abs(w.velocity) / (2 * w.cruise * BRAKE_RATE);
    const gap = w.goal - w.offset;
    w.goal = confine(w, w.offset + (gap * stop >= 0 && Math.abs(gap) < Math.abs(stop) ? gap : stop));
  }
}

// Enter and leave the recording at its neutral poses. During a sustained
// drag, repeat only the middle strides and carry fractional frame time
// through the splice so 60 and 120 Hz displays play the same contacts.
function stepRecording(w: StageWalk, elapsed: number, guided: boolean) {
  const sheet = w.sheet!;
  const duration = sheet.frames / sheet.fps;
  const end = (Math.floor((w.elapsed + 1e-8) / duration) + 1) * duration;
  const prev = w.elapsed;
  w.elapsed += elapsed;
  const fit = sheet.fit;
  const loopActive = guided || w.continuous;
  if (!loopActive && w.dragTake && fit && (w.id === 'joi' || isAiCompanionId(w.id)) && fit.loopStart > 0) {
    const toeOff = w.id === 'joi' ? 10 : 4;
    if (sheet.frames === 72 && prev * sheet.fps < toeOff) {
      // Unwind the pre-step weight shift only while both feet are down.
      w.elapsed = Math.max(0, prev - elapsed);
      if (w.elapsed < 1e-8) {
        w.elapsed = 0;
        w.moving = w.dragTake = false;
      }
      return;
    }
    // A short drag can land directly at the matching contact in the outro.
    const entry = fit.loopStart / sheet.fps;
    if (prev < entry && w.elapsed >= entry - 1e-8) w.elapsed += (fit.loopEnd - fit.loopStart) / sheet.fps;
  }
  if (loopActive && w.dragTake && fit) {
    const cut = fit.loopEnd / sheet.fps;
    const span = (fit.loopEnd - fit.loopStart) / sheet.fps;
    if (prev >= cut - 1e-8) {
      // Once the outro is on screen, finish at neutral and re-enter through
      // frame zero. Wrapping mid-outro would jump into an unrelated pose.
      if (w.elapsed >= duration - 1e-8) w.elapsed = Math.max(0, w.elapsed - duration);
    } else if (w.elapsed >= cut - 1e-8 && span > 0) {
      w.elapsed = fit.loopStart / sheet.fps + (Math.max(0, w.elapsed - cut) % span);
    }
  }
  if (!loopActive && w.elapsed >= end - 1e-8) w.moving = w.dragTake = false;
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
  let remaining = Math.min(0.1, Math.max(0, elapsed));
  if (w.dragging && w.guideLeft > 0) {
    w.guideLeft -= remaining;
    if (w.guideLeft <= 0) releaseStageWalk(w, true);
  }
  const guided = (w.dragging && w.guideLeft > 0) || w.continuous;
  if (w.front) {
    stepApproach(w.front, elapsed, guided);
    if (guided && !w.front.stepping) approach(w.front, false);
    syncApproach(w);
    return;
  }
  if (!w.sheet || !w.moving) return;
  if (w.forward) return stepRecording(w, remaining, guided);
  const dtRecording = remaining;
  // Side-view footage is mirrored only once the horizontal velocity reverses.
  while (w.moving && remaining > 0.000001) {
    const dt = Math.min(remaining, 1 / 120);
    remaining -= dt;
    const gap = w.goal - w.offset;
    const acceleration = w.cruise * BRAKE_RATE;
    const desired = Math.sign(gap) * Math.min(w.cruise, Math.sqrt(2 * acceleration * Math.abs(gap)));
    w.velocity += Math.max(-acceleration * dt, Math.min(acceleration * dt, desired - w.velocity));
    const next = confine(w, w.offset + w.velocity * dt);
    const previous = w.offset;
    // A vertical drag can contain small horizontal jitter. Wait for a
    // deliberate reversal before reflecting the entire silhouette.
    const turn = !w.dragTake || gap * w.facing < -6;
    if (turn && Math.abs(w.velocity) > w.cruise * 0.1) w.facing = Math.sign(w.velocity);
    if (Math.abs(gap) < 0.04 || gap * (w.goal - next) <= 0) {
      w.offset = w.goal;
      w.velocity = 0;
      if (w.queue.length) w.goal = w.queue.shift()!;
      else if (w.continuous && w.bound > 4) {
        const range = Math.min(w.bound, w.cruise * 0.92);
        w.goal = confine(w, w.offset >= 0 ? -range : range);
      } else if (!w.dragTake) w.moving = false;
      else break;
    } else w.offset = next;
    if (!w.dragTake) w.elapsed += Math.min(dt, Math.abs(w.offset - previous) / w.cruise);
  }
  if (w.dragTake) stepRecording(w, dtRecording, guided);
}

export function stageHop(w: StageWalk) {
  const beat = Math.sin(w.phase);
  if (w.id === 'whale' || isAiCompanionId(w.id)) return -4.2 * beat * beat * w.weight + w.landing * 1.4;
  return 0;
}
