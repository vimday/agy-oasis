const clamp = (t: number) => Math.max(0, Math.min(t, 1));
const ease = (t: number) => { const u = clamp(t); return u * u * (3 - 2 * u); };
const STEP_TIME = { whale: 0.46, tars: 0.44, claude: 0.46, gemini: 0.46, chatgpt: 0.46, grok: 0.46 };
const LEAD = 0.17, SETTLE = 0.32, HOLD = 2.1, RETURN = 1.75;
export const ZOOM = 0.105;

export function createApproach(id: keyof typeof STEP_TIME) {
  return {
    stepTime: STEP_TIME[id], elapsed: 0, count: 3, origin: 0, target: 0, depth: 0, returnFrom: 0,
    phase: 0, weight: 0, load: 0, look: 0, landing: 0, contactL: 0, contactR: 0,
    active: false, stepping: false, returning: false,
  };
}

export type Approach = ReturnType<typeof createApproach>;

export function approach(a: Approach, reduced: boolean) {
  if (reduced) {
    Object.assign(a, { active: false, stepping: false, returning: false, depth: 1, weight: 0, phase: 0,
      load: 0, look: 0, landing: 0, contactL: 0, contactR: 0 });
    return;
  }
  if (a.stepping) return;
  a.origin = a.depth;
  a.count = a.depth > 0.62 ? 2 : 3;
  a.target = Math.min(1.18, a.origin + 1);
  a.active = a.stepping = true;
  a.returning = false;
  a.elapsed = 0;
}

export function backToRest(a: Approach, reduced: boolean) {
  if (reduced) {
    approach(a, true);
    a.depth = 0;
    return;
  }
  if (a.stepping) {
    // Finish the current footfall. Do not reverse a heel in the air.
    landApproach(a, 0);
    a.returning = true;
  } else {
    a.active = a.returning = true;
    a.returnFrom = a.depth;
    a.elapsed = 0;
  }
}

export function landApproach(a: Approach, minimum = 1) {
  a.count = Math.min(a.count, Math.max(minimum, Math.ceil((a.elapsed - LEAD) / a.stepTime)));
}

// Keep the body centered. The camera closes in once per footfall, with
// a gentle pause during weight transfer. A planted sole cancels the small
// vertical displacement caused by the changing camera distance.
export function stepApproach(a: Approach, elapsed: number, guided = false) {
  if (!a.active) return;
  const canExtend = a.elapsed <= LEAD + a.count * a.stepTime;
  a.elapsed += Math.min(0.065, Math.max(0, elapsed));
  if (!a.stepping) {
    const t = (a.elapsed - (a.returning ? 0 : HOLD)) / RETURN;
    a.depth = a.returnFrom * (1 - ease(t));
    if (t >= 1) a.active = false;
    return;
  }
  // One continuous clock drives both legs. Let new footfalls use the full
  // cadence at the closest plane without zooming in again on every lap.
  const beat = Math.max(0, (a.elapsed - LEAD) / a.stepTime);
  if (guided && !a.returning && canExtend && beat >= a.count) a.count++;
  const steps = Math.min(a.count, beat);
  const index = Math.min(Math.max(0, a.count - 1), Math.floor(steps));
  const t = steps - index;
  const total = a.origin > 0.62 ? 2 : 3;
  const progress = 0.38 * t + 0.62 * ease(t);
  const delta = (a.target - a.origin) / total;
  a.depth = a.origin + delta * Math.min(total, index + progress);
  const end = clamp((a.elapsed - LEAD - a.count * a.stepTime) / SETTLE);
  const lead = ease(a.elapsed / LEAD);
  const falloff = 1 - ease(end);
  a.phase = steps * Math.PI;
  a.weight = lead * falloff;
  a.look = ease(a.elapsed / 0.12) * falloff;
  a.load = (0.91 * Math.sin(a.phase) + 0.24 * Math.cos(a.phase)) * a.weight;
  a.landing = Math.sin(Math.PI * end) * (1 - end);
  const pixelDrop = 288 * ZOOM * delta / (1 + ZOOM * a.depth) * falloff;
  const support = index < total ? -progress * pixelDrop : 0;
  const lifted = index > 0 && index <= total ? -(1 - ease(t)) * pixelDrop : 0;
  a.contactL = index % 2 ? support : lifted;
  a.contactR = index % 2 ? lifted : support;
  if (end >= 1) {
    a.stepping = false;
    a.returnFrom = a.depth;
    a.elapsed = 0;
  }
}
