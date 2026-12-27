import type { VectorCompanionId } from '@agy-oasis/sensory-engine';
import type { StageMotion, stageJoints, StageVariant } from './pet-stage-motion.js';
import { upperBody, type Pivot } from './pet-stage-arms.js';

type Joints = ReturnType<typeof stageJoints>;

export function footLift(phase: number) {
  return Math.max(0, Math.sin(phase)) ** 2;
}

export function animateGait(id: VectorCompanionId, m: StageMotion, j: Joints, rotate: Pivot, variant: StageVariant) {
  if (id === 'joi') upperBody(m, j, rotate, variant);
  const joiMesh = id === 'joi' && (variant === 'sync' || variant === 'rain' || variant === 'noir');
  if (!m.pace || (id !== 'whale' && id !== 'tars' && !joiMesh)) return;
  const liftL = footLift(m.step) * m.pace, liftR = footLift(m.step + Math.PI) * m.pace;
  if (joiMesh) {
    const cx = variant === 'rain' ? 346 : variant === 'noir' ? 320 : 340;
    const liftAmp = variant === 'rain' ? 14.5 : variant === 'noir' ? 12.0 : 11.2;
    for (const side of [0, 1]) {
      const lift = side ? liftR : liftL, contact = side ? m.contactR : m.contactL, bend = side ? -lift : lift;
      rotate(8 + side, cx + (side ? 14 : -14), 584, -0.55 * bend, 1.65 * bend, contact - liftAmp * lift);
    }
    return;
  }
  if (variant === 'chibi') {
    rotate(6, 259, 578, -1.8 * liftL, 2 * liftL, m.contactL - 15 * liftL);
    rotate(7, 335, 578, 1.8 * liftR, -2 * liftR, m.contactR - 15 * liftR);
    return;
  }
  if (id === 'whale') {
    for (const side of [0, 1]) {
      const lift = side ? liftR : liftL;
      const contact = side ? m.contactR : m.contactL;
      const bend = side ? -lift : lift;
      rotate(6 + side, side ? 290 : 244, 334, -1.55 * bend, 0, -6 * lift + contact * 0.33);
      rotate(8 + side, side ? 316 : 251, 582, -0.9 * bend, 4 * bend, contact - 20 * lift);
    }
    return;
  }
  // Authentic Interstellar TARS: 360° 8-Spoke Pinwheel Roll on dance + 2+2 Crutch-Stride on walk!
  if (m.dance > 0.02) {
    const env = m.dance;
    const hubs: readonly [number, number][] = [[6, 188], [8, 276], [9, 364], [7, 452]];
    const cycloid = 1 - Math.cos((((m.spin % 45) + 45) % 45 - 22.5) * Math.PI / 180);
    hubs.forEach(([slot, cx], i) => {
      rotate(slot, cx, 310, m.spin + i * 45 * env, (320 - cx) * env, (-26 * cycloid - 14) * env);
    });
    return;
  }
  // 2+2 Crutch-Stride: Phase A outer {6,7} crutches plant & vault inner core {8,9} forward; Phase B inner plants & outer swings forward.
  const cycle = ((m.step / (2 * Math.PI)) % 1 + 1) % 1;
  const p = cycle * 2, outerSwing = p >= 1, t = p - Math.floor(p);
  const arc = Math.sin(Math.PI * t), raised = arc * arc * m.pace, sweep = -Math.cos(Math.PI * t) * m.pace;
  const outerRoll = (outerSwing ? 1 : -1) * sweep * 2.2;
  const outerLift = outerSwing ? 34 * raised : 0;
  const innerLift = outerSwing ? 0 : 28 * raised;
  const vault = (outerSwing ? 8 : 22) * raised;
  const splay = (outerSwing ? 4.2 : 1.8) * raised;
  rotate(6, 188, 315, -splay - outerRoll, -5 * raised, m.contactR - outerLift - vault * 0.4);
  rotate(7, 452, 315, splay + outerRoll, 5 * raised, m.contactR - outerLift - vault * 0.4);
  rotate(8, 320, 315, 0, 0, m.contactL - innerLift - vault);
  rotate(9, 320, 315, 0, 0, m.contactL - innerLift - vault);
}
