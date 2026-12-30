import { isAiCompanionId, type VectorCompanionId } from '@agy-oasis/sensory-engine';
import { stageJoints, type StageMotion, type StageVariant } from './pet-stage-motion.js';
import { AI_ANCHORS, animateGait } from './pet-stage-gait.js';
import { armWeights, bearing } from './pet-stage-arms.js';

export const PORTRAIT_SIZE = 640;
export const RIG_MARGIN = 64;
export const JOINTS = 16;
const STRIDE = 2 + JOINTS;
const limit = (x: number, cap: number) => Math.max(-cap, Math.min(cap, x));
function smooth(from: number, to: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// Each vertex keeps its original UV for the lifetime of the portrait. Smooth
// attachment zones surround rigid interiors. Never cut, trace or fill the art.
// Slots 0–5 control expression, arms and tail. Slots 6–11 carry the
// individual supports, knee joints and shoulders. Slots 12–15 are elbows and wrists.
function weights(id: VectorCompanionId, x: number, y: number, variant?: StageVariant, rightLeg = false): number[] {
  const left = (full: number, off: number) => smooth(off, full, x);
  const right = (off: number, full: number) => smooth(off, full, x);
  const top = (full: number, off: number) => smooth(off, full, y);
  const below = (off: number, full: number) => smooth(off, full, y);
  // Cap the lever arm outside the limb, including transparent margins where
  // an unbounded rotation would otherwise pull distant triangles inside out.
  const cap = (cx: number, cy: number, radius: number) => Math.min(1, radius / Math.hypot(x - cx, y - cy));
  const split = (start: number, end: number) => Math.min(1, Math.max(0, (x - start) / (end - start)));
  if (id === 'pup') {
    const paw = below(290, 391) * top(447, 597);
    return [
      top(278, 478), top(85, 172) * left(206, 276) * cap(220, 121, 99),
      top(140, 211) * right(364, 470) * cap(451, 144, 108),
      paw * left(140, 275) * cap(166, 357, 113), paw * right(357, 486) * cap(468, 355, 113), 0,
      0, 0, 0, 0, below(240, 338) * top(405, 544),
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
      0, 0, 0, 0, below(290, 393) * top(436, 565),
    ];
  }
  if (id === 'whale') {
    if (variant === 'chibi') {
      const tailExcl = 1 - smooth(355, 425, x) * smooth(336, 420, y) * (1 - smooth(505, 575, y));
      const foot = below(437, 565) * tailExcl, r = split(284, 308);
      return [
        top(252, 348) * right(147, 234) * cap(307, 258, 181),
        top(45, 100) * cap(296, 71, 66), 0,
        below(177, 252) * top(306, 379) * left(201, 281) * cap(202, 316, 84),
        below(277, 361) * top(401, 458) * right(222, 312) * left(362, 446),
        below(331, 411) * right(351, 438) * top(490, 562) * cap(387, 479, 144),
        foot * (1 - r), foot * r, 0, 0, below(237, 312) * top(411, 515),
      ];
    }
    const tailCut = 1 - 0.65 * smooth(336, 405, x) * (1 - smooth(405, 455, y));
    const thigh = below(321, 441) * right(0, 215) * left(345, 440) * tailCut;
    const knee = below(398, 492);
    const channel = 268 + 8 * below(432, 520);
    const half = 24 - 14 * below(464, 552);
    const r = thigh * split(channel - half, channel + half), l = thigh - r;
    return [
      top(147, 247) * right(175, 237) * cap(270, 155, 156), top(32, 71) * cap(266, 49, 38), 0,
      top(166, 223) * left(187, 239) * below(98, 144) * cap(191, 189, 69), 0,
      below(226, 335) * top(407, 500) * right(316, 418) * cap(342, 374, 169),
      l * (1 - knee), r * (1 - knee), l * knee, r * knee, below(140, 197) * top(325, 422),
    ];
  }
  if (id === 'rocky') {
    return [
      right(150, 235) * left(410, 495) * top(355, 485),
      0, 0, 0, right(415, 455) * left(520, 548) * below(305, 345) * top(425, 475) * cap(471, 399, 76),
    ];
  }
  if (id === 'joi') {
    const draped = variant === 'sync' || variant === 'cyber';
    const rain = variant === 'rain', pointing = variant === 'billboard';
    const clasped = variant === 'noir', chin = variant === 'error';
    const shoulder = below(95, 149) * top(163, 227);
    const sleeve = below(113, 199) * top(354, 459);
    let sleeveL = below(chin ? 82 : 100, chin ? 124 : 151) * top(218, 284) * left(301, 355) * cap(255, 224, 103);
    if (draped) sleeveL = sleeve * left(264, 365) * right(89, 222);
    if (rain) sleeveL = below(62, 159) * top(198, 281) * right(133, 228) * left(251, 329) * cap(281, 221, 100);
    if (pointing) sleeveL = below(66, 109) * top(161, 232) * right(293, 372) * left(422, 518) * cap(309, 188, 147);
    if (clasped) sleeveL = below(146, 244) * top(289, 364) * cap(319, 240, 112);
    const sleeveR = clasped ? 0 : sleeve * right(rain ? 299 : 284, rain ? 403 : 389) * left(442, 581);
    const headX = rain ? 350 : variant === 'sync' ? 332 : pointing ? 310 : clasped ? 319 : 323;
    const hem = (clasped ? below(271, 361) : below(193, 298)) * (clasped || variant === 'sync' ? top(436, 554) : top(352, 448));
    return armWeights([
      top(93, 169) * cap(headX, 104, 110) * (pointing ? left(333, 386) : 1),
      below(94, 141) * top(182, 256) * cap(headX, 161, 110), 0, sleeveL, sleeveR,
      hem * cap(headX, 253, 165),
      0, 0, 0, 0, shoulder * left(headX - 32, headX + 14), shoulder * right(headX - 13, headX + 43),
    ], x, y, variant);
  }
  if (isAiCompanionId(id)) {
    const [, , , , face, hip] = AI_ANCHORS[id];
    const magic = id === 'chatgpt' || id === 'gemini';
    const thigh = below(354, 444) * (id === 'chatgpt' ? 1 - right(310, 330) * top(407, 485) : 1);
    const knee = below(414, 514);
    const centre = right(hip - 42, hip + 42);
    const r = thigh * (centre + ((rightLeg ? 1 : 0) - centre) * below(382, 444)), l = thigh - r;
    const palm = left(face - 73, face - 31) * top(230, 289) * below(18, 96) * cap(face - 54, 209, 132);
    const toy = right(hip - 32, hip + 17) * left(414, 458) * below(141, 195) * top(289, 354);
    return [
      top(154, 245) * (magic ? 1 - palm : 1) * cap(face, 155, 165),
      top(40, 111) * right(face - 75, face - 48) * cap(face, 82, 85), 0,
      magic ? palm : palm * below(id === 'claude' ? 72 : 140, 162) * cap(face - 61, 191, 77),
      magic ? 0 : toy, 0,
      l * (1 - knee), r * (1 - knee), l * knee, r * knee, below(147, 215) * top(333, 428),
    ];
  }
  // Four independent rigid titanium monolith slabs (exact seams 232 / 320 / 408).
  // Zero vertical rubber stretch: each slab rotates & vaults as a true solid body.
  const s0 = x < 232 ? 1 : 0, s1 = x >= 232 && x < 320 ? 1 : 0, s2 = x >= 320 && x <= 408 ? 1 : 0, s3 = x > 408 ? 1 : 0;
  return [1, 0, 0, s0, s3, 0, s0, s3, s1, s2];
}

function buildTarsSlabMesh() {
  // 4 cleanly separated rigid vertical slab strips so 2+2 crutch-stride & 360° pinwheel roll never bridge across seams!
  const strips: readonly [number, number][] = [[144, 232], [232, 320], [320, 408], [408, 496]];
  const cols = 8, rows = 40;
  const vPerStrip = (cols + 1) * (rows + 1);
  const vertices = new Float32Array(strips.length * vPerStrip * STRIDE);
  const indices = new Uint16Array(strips.length * cols * rows * 6);
  let vOff = 0, iOff = 0;
  strips.forEach(([x0, x1], s) => {
    const base = s * vPerStrip;
    const w = [1, 0, 0, s === 0 ? 1 : 0, s === 3 ? 1 : 0, 0, s === 0 ? 1 : 0, s === 3 ? 1 : 0, s === 1 ? 1 : 0, s === 2 ? 1 : 0];
    for (let r = 0; r <= rows; r++) {
      const y = r * PORTRAIT_SIZE / rows;
      for (let c = 0; c <= cols; c++) {
        const x = x0 + (x1 - x0) * c / cols;
        vertices.set([x, y, ...w], vOff * STRIDE);
        vOff++;
        if (r === rows || c === cols) continue;
        const i = base + r * (cols + 1) + c, b = i + cols + 1;
        indices.set([i, i + 1, b, i + 1, b + 1, b], iOff);
        iOff += 6;
      }
    }
  });
  return { vertices, indices: indices.subarray(0, iOff) };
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

export function buildStageMesh(id: VectorCompanionId, typing = false, variant?: StageVariant) {
  if (id === 'tars' && !typing) return buildTarsSlabMesh();
  const grid = typing ? 160 : 80;
  const weightAt = typing ? typingWeights : weights;
  const anchors = !typing && isAiCompanionId(id) ? AI_ANCHORS[id] : undefined;
  const width = grid + 1;
  const vertices = new Float32Array(width * width * STRIDE);
  const indices = new Uint16Array(grid * grid * 6);
  let next = 0;
  for (let row = 0; row <= grid; row++) {
    const y = row * PORTRAIT_SIZE / grid;
    const seam = anchors && anchors[5] + (anchors[6] - anchors[5]) * smooth(380, 558, y);
    for (let col = 0; col <= grid; col++) {
      const i = row * width + col;
      // Duplicate one UV column. No triangle may stretch from the moving
      // shoe to the planted shoe across a six-pixel transparent gap.
      const x = seam ? (col <= 40 ? col * seam / 40 : seam + (col - 41) * (640 - seam) / 39) : col * PORTRAIT_SIZE / grid;
      vertices.set([x, y, ...weightAt(id, x, y, variant, col > 40)], i * STRIDE);
      if (row === grid || col === grid || (seam && col === 40)) continue;
      // Retain every cell. The source alpha, including soft ankle edges,
      // determines the gaps between limbs throughout the stride.
      const b = i + width;
      indices.set([i, i + 1, b, i + 1, b + 1, b], next);
      next += 6;
    }
  }
  return { vertices, indices: indices.subarray(0, next) };
}

// Two rows of an affine displacement per joint. At rest all rows are zero,
// so every pixel samples its own source position. Rotations never scale a limb.
export function stageTransforms(id: VectorCompanionId, motion: StageMotion, out = new Float32Array(JOINTS * 6), typing = false, variant?: StageVariant) {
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
  const balance = bearing(motion);
  if (id === 'pup' || id === 'golden') {
    const golden = id === 'golden';
    rotation(0, 315, 320, limit(j.tilt * 0.33 + 0.5 * balance, 3), motion.x * 4 + 3 * balance, nod * 0.39 - 3 * motion.look);
    rotation(10, 306, 395, 0, 5 * balance, -2 * motion.look + motion.landing * 4);
    rotation(1, golden ? 207 : 220, 121, limit(j.earL * 0.37, 7));
    rotation(2, 451, golden ? 195 : 144, limit(j.earR * 0.37, 7));
    if (golden) {
      rotation(3, 145, 330, limit(j.raisedPaw * 0.37, 9));
      rotation(4, 438, 395, limit(j.pawR * 0.064, 7));
      rotation(5, 114, 520, limit(j.tail * 0.74, 12));
    } else {
      rotation(3, 166, 357, limit(j.pawL * 0.084, 9));
      rotation(4, 468, 355, limit(j.pawR * 0.084, 9));
    }
  } else if (id === 'whale' && variant === 'chibi') {
    rotation(0, 307, 258, limit(j.tilt * 0.3, 2.4), motion.x * 2 + 2 * balance, nod * 0.19 - 2 * motion.look);
    rotation(10, 301, 354, 0, 3 * balance, 2 * motion.landing);
    rotation(1, 296, 71, limit(j.earL * 0.36 + nod * 0.24, 6.8));
    rotation(3, 202, 316, limit(j.raisedPaw * 0.4, 8));
    rotation(4, 328, 391, limit(j.pawR * 0.025, 3), 0, -3.2 * motion.reachR);
    rotation(5, 387, 479, limit(j.tail * 0.45, 7));
  } else if (id === 'whale') {
    rotation(0, 270, 155, limit(j.tilt * 0.29, 2.4), motion.x * 2 + 1.05 * balance, nod * 0.15 - 2 * motion.look);
    rotation(10, 274, 260, 0, 3 * balance, 2 * motion.landing);
    rotation(1, 266, 49, limit(j.earL * 0.5 + nod * 0.25, 8));
    rotation(3, 191, 189, limit(j.raisedPaw * 0.32, 7));
    rotation(5, 342, 374, limit(j.tail * 0.41, 7));
  } else if (id === 'rocky') {
    rotation(0, 319, 309, limit(j.tilt * 0.25, 2), 0, nod * 0.20);
    rotation(4, 426, 373, limit(j.claw * 0.40, 6));
  } else if (id === 'joi') {
    const headX = variant === 'rain' ? 350 : variant === 'sync' ? 332 : variant === 'billboard' ? 310 : variant === 'noir' ? 319 : 323;
    const settle = motion.landing * 4.2;
    const roll = (j.tilt - 6 * j.stride) * 0.55 + j.breath - 1.35 * balance;
    rotation(0, headX, 104, limit(roll, 4.6), motion.x * 3.4 - 2.4 * balance, nod * 0.1 - 3.6 * motion.look - 1.8 * balance * balance + settle);
    rotation(1, headX, 175, 1.45 * balance, -2.6 * balance, -3.4 * balance * balance + settle);
  } else if (isAiCompanionId(id)) {
    const face = AI_ANCHORS[id][4];
    rotation(0, face, 155, limit(j.tilt * 0.28, 2.3), motion.x * 2 + 1.1 * balance, nod * 0.14 - 2 * motion.look);
    rotation(10, face, 265, 0, 2.8 * balance, 1.8 * motion.landing);
    rotation(1, face, 82, limit(j.earL * 0.23 + nod * 0.14, 3));
    // The star and orb follow the palm. Move the crab and plush with the
    // forearm, even while reaching toward the pointer.
    rotation(3, face - 54, 209, limit(j.pawL * 0.034, id === 'claude' ? 1.6 : 3));
    rotation(4, face + 55, 247, limit(j.pawR * 0.021, 2), 0, -3 * motion.reachR);
  } else {
    rotation(0, 320, 572, limit(j.tilt * 0.29 + (j.slabR + j.slabL) * 0.10, 2.6), 0, nod * 0.19);
    const hingeScale = 1 - motion.dance;
    const hinge = (slot: number, x: number, angle: number) => {
      const scale = (Math.cos(limit(angle * 1.9, 24) * Math.PI / 180) - 1) * hingeScale;
      out[slot * 6] = scale;
      out[slot * 6 + 2] = -x * scale;
    };
    hinge(3, 232, j.slabL);
    hinge(4, 408, j.slabR);
  }
  animateGait(id, motion, j, rotation, variant);
  return out;
}
