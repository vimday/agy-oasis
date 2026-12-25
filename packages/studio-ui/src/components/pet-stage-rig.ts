import type { VectorCompanionId } from '@agy-oasis/sensory-engine';
import { stageJoints, type StageMotion } from './pet-stage-motion.js';

export const PORTRAIT_SIZE = 640;
export const RIG_MARGIN = 64;
export const JOINTS = 8;
const STRIDE = 2 + JOINTS;
const limit = (x: number, cap: number) => Math.max(-cap, Math.min(cap, x));
function smooth(from: number, to: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// Each vertex keeps its original UV for the lifetime of the portrait. Smooth
// attachment zones surround rigid interiors. Never cut, trace or fill the art.
// Slots: head, left and right ear, left and right hand, tail, two feet.
function weights(id: VectorCompanionId, x: number, y: number): number[] {
  const left = (full: number, off: number) => smooth(off, full, x);
  const right = (off: number, full: number) => smooth(off, full, x);
  const top = (full: number, off: number) => smooth(off, full, y);
  const below = (off: number, full: number) => smooth(off, full, y);
  // Cap the lever arm outside the limb, including transparent margins where
  // an unbounded rotation would otherwise pull distant triangles inside out.
  const cap = (cx: number, cy: number, radius: number) => Math.min(1, radius / Math.hypot(x - cx, y - cy));
  if (id === 'pup') {
    const paw = below(290, 391) * top(447, 597);
    const foot = below(427, 570);
    return [
      top(278, 478), top(85, 172) * left(206, 276) * cap(220, 121, 99),
      top(140, 211) * right(364, 470) * cap(451, 144, 108),
      paw * left(140, 275) * cap(166, 357, 113), paw * right(357, 486) * cap(468, 355, 113), 0,
      foot * left(258, 375), foot * right(258, 375),
    ];
  }
  if (id === 'golden') {
    return [
      top(299, 478) * Math.max(top(181, 371), right(34, 204)),
      top(145, 205) * left(163, 258) * cap(207, 121, 143),
      top(240, 318) * right(433, 528) * cap(451, 195, 151),
      below(154, 223) * top(335, 417) * left(108, 211) * cap(145, 330, 132),
      below(316, 421) * top(467, 572) * right(346, 470) * cap(438, 395, 110),
      below(395, 475) * left(80, 156) * cap(114, 520, 80),
    ];
  }
  if (id === 'whale') {
    return [
      top(147, 247) * right(175, 237) * cap(270, 155, 156), top(32, 71) * cap(266, 49, 38), 0,
      top(166, 223) * left(187, 239) * below(98, 144) * cap(191, 189, 69), 0,
      below(226, 335) * top(407, 500) * right(316, 418) * cap(342, 374, 169),
    ];
  }
  if (id === 'rocky') {
    // Anchor the planted front and rear feet around the rigid shell.
    return [
      right(115, 227) * left(385, 487) * top(322, 473),
      0, 0, 0, right(493, 553) * below(164, 232) * top(321, 424) * cap(524, 304, 110),
    ];
  }
  if (id === 'joi') return [top(93, 169) * cap(323, 104, 110), 0, 0, 0, 0, below(228, 343) * top(384, 461) * cap(337, 253, 168)];
  // Vertical hinges are continuous with the center display. Each outer
  // panel turns in depth under orthographic projection, without bending.
  return [1, 0, 0, x < 232 ? 1 : 0, x > 408 ? 1 : 0];
}

function typingWeights(id: VectorCompanionId, x: number, y: number) {
  // The desk scene is offset to the right in the golden portrait. Pin the
  // diagonal desk edge, chair, keyboard, monitor and thought bubble.
  const u = x - (id === 'golden' ? 39 : 0);
  const desk = Math.min(391, 471 - 0.35 * u);
  const wrist = smooth(323, 348, y);
  const left = smooth(201, 233, u) * smooth(286, 261, u) * smooth(desk - 3, desk - 27, y);
  const right = smooth(286, 322, u) * smooth(360, 343, u) * smooth(377, 354, y);
  return [0, 0, 0, wrist * left, wrist * right];
}

export function buildStageMesh(id: VectorCompanionId, typing = false) {
  const grid = typing ? 160 : 80;
  const weightAt = typing ? typingWeights : weights;
  const width = grid + 1;
  const vertices = new Float32Array(width * width * STRIDE);
  const indices = new Uint16Array(grid * grid * 6);
  let next = 0;
  for (let row = 0; row <= grid; row++) {
    for (let col = 0; col <= grid; col++) {
      const i = row * width + col;
      const x = col * PORTRAIT_SIZE / grid, y = row * PORTRAIT_SIZE / grid;
      vertices.set([x, y, ...weightAt(id, x, y)], i * STRIDE);
      if (row === grid || col === grid) continue;
      indices.set([i, i + 1, i + width, i + 1, i + width + 1, i + width], next);
      next += 6;
    }
  }
  return { vertices, indices };
}

// Two rows of an affine displacement per joint. At rest all rows are zero,
// so every pixel samples its own source position. Rotations never scale a limb.
export function stageTransforms(id: VectorCompanionId, motion: StageMotion, out = new Float32Array(JOINTS * 6), typing = false) {
  const rotation = (slot: number, x: number, y: number, deg: number, dx = 0, dy = 0) => {
    const a = deg * Math.PI / 180;
    const c = Math.cos(a) - 1, s = Math.sin(a);
    out.set([c, -s, dx - c * x + s * y, s, c, dy - s * x - c * y], slot * 6);
  };
  out.fill(0);
  if (typing) {
    const offset = id === 'golden' ? 39 : 0;
    const t = motion.time;
    const rhythm = Math.sin(t * 16.4 + 0.33 * Math.sin(t * 3.1));
    const lift = smooth(0, 0.14, t) * (1 - 0.65 * motion.press);
    rotation(3, 213 + offset, 360, -2.5 * lift * (1 + rhythm));
    rotation(4, 298 + offset, 339, -2.3 * lift * (1 - rhythm));
    return out;
  }
  const j = stageJoints(motion);
  const nod = limit(j.bob, 22);
  if (id === 'pup' || id === 'golden') {
    const golden = id === 'golden';
    rotation(0, 315, 320, limit(j.tilt * 0.38, 3), motion.x * 4, nod * 0.39);
    rotation(1, golden ? 207 : 220, 121, limit(j.earL * 0.37, 7));
    rotation(2, 451, golden ? 195 : 144, limit(j.earR * 0.37, 7));
    if (golden) {
      rotation(3, 145, 330, limit(j.raisedPaw * 0.37, 9));
      rotation(4, 438, 395, limit(j.pawR * 0.064, 7));
      rotation(5, 114, 520, limit(j.tail * 0.74, 12));
    } else {
      rotation(3, 166, 357, limit(j.pawL * 0.084, 9));
      rotation(4, 468, 355, limit(j.pawR * 0.084, 9));
      rotation(6, 222, 512, j.stride * 2, 0, -j.liftFootL * 0.23);
      rotation(7, 400, 512, j.stride * 2, 0, -j.liftFootR * 0.23);
    }
  } else if (id === 'whale') {
    rotation(0, 270, 155, limit(j.tilt * 0.35, 2.8), motion.x * 2, nod * 0.15);
    rotation(1, 266, 49, limit(j.earL * 0.5 + nod * 0.25, 8));
    rotation(3, 191, 189, limit(j.raisedPaw * 0.32, 7));
    rotation(5, 342, 374, limit(j.tail * 0.41, 7));
  } else if (id === 'rocky') {
    rotation(0, 301, 304, limit(j.tilt * 0.25, 2), 0, nod * 0.20);
    rotation(4, 524, 304, limit(j.claw * 0.40, 6));
  } else if (id === 'joi') {
    rotation(0, 323, 104, limit(j.tilt * 0.55 + j.breath, 4), motion.x * 1.2, nod * 0.07);
    rotation(5, 337, 253, limit(j.breeze * 0.16, 1.9));
  } else {
    rotation(0, 320, 572, limit(j.tilt * 0.29 + (j.slabR + j.slabL) * 0.10, 2.6), 0, nod * 0.19);
    const hinge = (slot: number, x: number, angle: number) => {
      const scale = Math.cos(limit(angle * 1.9, 24) * Math.PI / 180) - 1;
      out[slot * 6] = scale;
      out[slot * 6 + 2] = -x * scale;
    };
    hinge(3, 232, j.slabL);
    hinge(4, 408, j.slabR);
  }
  return out;
}
