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
    const liftAmp = variant === 'rain' ? 18 : 13;
    for (const side of [0, 1]) {
      const lift = side ? liftR : liftL, contact = side ? m.contactR : m.contactL, bend = side ? -lift : lift;
      rotate(6 + side, cx + (side ? 16 : -16), 348, -1.1 * bend, 0, -4 * lift + contact * 0.3);
      rotate(8 + side, cx + (side ? 14 : -14), 584, -0.7 * bend, 2.6 * bend, contact - liftAmp * lift);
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
  // TARS alternates diagonal pairs. Keep the OLED and its frame together.
  const innerL = footLift(m.step + Math.PI - 0.32), innerR = footLift(m.step - 0.32);
  rotate(6, 0, 0, 0, 0, m.contactL - 33 * liftL);
  rotate(7, 0, 0, 0, 0, m.contactR - 33 * liftR);
  rotate(8, 0, 0, 0, 0, m.contactR - 24 * innerL * m.pace);
  rotate(9, 0, 0, 0, 0, m.contactL - 24 * innerR * m.pace);
}
