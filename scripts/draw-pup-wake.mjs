#!/usr/bin/env node
// 36 drawings at 15 fps. Authoring only: @napi-rs/canvas 0.1.100, cwebp.
// node scripts/draw-pup-wake.mjs | cwebp -quiet -lossless -m 5 -o plugin/assets/pet/pup/wake.webp -- -
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const { createCanvas, Path2D, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas');

const side = 320;
const sheet = createCanvas(6 * side, 6 * side);
const c = sheet.getContext('2d');
const scratchB = createCanvas(side, side);
const ctxB = scratchB.getContext('2d');
const ink = '#161513';
const white = '#fff';
const blanket = '#add8eb';
const [sleep, idle] = await Promise.all(['sleep', 'idle'].map(async key =>
  loadImage(await readFile(new URL('../plugin/assets/pet/pup/' + key + '.webp', import.meta.url)))));
function path(d, width = 0, fill, stroke = ink) {
  const p = new Path2D(d);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (width) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p); }
}
function oval(x, y, rx, ry) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = ink; c.fill();
}
function mix(a, b, f) { return a + f * (b - a); }
function ease(start, end, t) {
  const s = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return s * s * (3 - 2 * s);
}
function pillow(down) {
  if (down >= 1) return;
  c.save();
  c.translate(0, 145 * down);
  c.globalAlpha = 1 - ease(0.2, 1, down);
  path('M65 408 Q24 325 56 248 C33 196 66 199 95 214 Q206 162 334 208 C394 180 504 177 564 199 Q613 180 588 226 Q622 290 599 394 Q614 442 568 421 L99 429 Q42 460 65 408Z', 10, white);
  path('M145 311 Q177 313 209 341 M158 358 Q182 348 205 355 M505 298 Q476 300 443 332 M494 347 Q464 338 445 344', 7, null, '#cecece');
  c.restore();
}
function quilt(down, tuck) {
  if (down >= 1) return;
  c.save();
  // Fold the quilt downward toward the resting floor line (y=610) instead of translating past the cell clip boundary.
  c.translate(0, 610);
  c.scale(1, Math.max(0.06, 1 - 0.88 * down));
  c.translate(0, -610);
  c.globalAlpha = 1 - ease(0.46, 0.92, down);
  const top = 'M32 465 C61 449 75 460 107 445 Q198 398 253 ' + (421 + tuck)
    + ' C310 ' + (379 + tuck) + ' 370 ' + (427 + tuck) + ' 428 413 Q491 395 549 421 Q588 433 608 442';
  path(top + ' L611 605 Q611 610 600 610 H45 Q28 610 28 586 L28 473Z', 0, blanket);
  path(top + ' M51 513 C119 513 191 448 295 464 Q400 486 481 467 Q535 461 604 494', 10);
  c.restore();
}

// The head nods into the paw. Both ears follow one beat later.
function head(t, rise, nod, contact) {
  const r = ease(2, 22, t) * 0.29 + 0.71 * rise;
  const ear = Math.sin((t - 3) * 0.76) * (contact * 7 + 13 * Math.sin(rise * Math.PI));
  c.save();
  c.translate(323 - 26 * r - 9 * contact, 330 - 106 * r + nod);
  c.rotate(-0.026 * (1 - r) - 0.069 * contact + 0.016 * r);
  const size = mix(0.812, 1, r);
  c.scale(size, size);
  const top = -95 - 33 * r;
  const height = top + ear + 20 * (1 - r);
  const earlyLeft = 'M-56 ' + (top + 17 - 15 * r) + ' C-72 ' + (height - 49) + ' -87 ' + (height - 12)
    + ' -108 ' + (height - 42) + ' C-139 ' + (height - 85) + ' -159 ' + (height - 60)
    + ' -186 ' + (height - 31) + ' C-207 ' + (height - 13) + ' -212 ' + (height + 40)
    + ' -170 ' + (top + 58) + ' Q-151 ' + (top + 63) + ' -136 ' + (top + 68);
  const earlyRight = 'M80 ' + (top + 9) + ' C105 ' + (top - 35) + ' 105 ' + (top - 5)
    + ' 124 ' + (top - 32) + ' C150 ' + (top - 63) + ' 178 ' + (top - 39)
    + ' 190 ' + (top - 5 - ear) + ' C215 ' + (top + 48 - ear) + ' 181 ' + (top + 59)
    + ' 142 ' + (top + 71);
  // At the top of the stretch the ears open to the exact idle contours.
  const close = ease(18, 32, t);
  function earLine(d, end) {
    let n = 0;
    return d.replace(/-?[0-9]+(?:\.[0-9]+)?(?:e[+-]?[0-9]+)?/gi, token =>
      String(mix(Number(token), end[n++], close)));
  }
  const left = earLine(earlyLeft, [-51,-141,-61,-155,-42,-178,-70,-187,-98,-202,-111,-170,-128,-158,-156,-138,-138,-111,-125,-94,-119,-85,-114,-77]);
  const right = earLine(earlyRight, [128,-117,142,-128,149,-127,163,-142,196,-186,226,-133,229,-102,257,-34,217,-54,181,-41]);
  path(left + ' L-133 8 L130 6 L159 ' + (top + 70) + ' L118 ' + (top + 10) + ' L48 ' + top + ' L-22 ' + top + ' L-91 ' + (top + 31) + 'Z', 0, white);
  path(left + ' L-85 -24 Z ' + right + ' L95 0 Z', 0, white);
  path('M-120 -65 L-55 ' + (top + 20) + ' H45 L150 -71 L150 0 H-119Z', 0, white);
  const outline = 'M-136 ' + (top + 68) + ' Q-155 -30 -150 -9 C-180 23 -166 43 -157 76 L-161 125 L165 124 L167 75 Q175 46 165 22 C180 -6 156 -23 142 ' + (top + 71);
  path(outline, 0, white);
  const w = mix(12, 15, r);
  path(left + ' ' + right, w);
  path('M-82 ' + (top + 32) + ' Q-68 ' + (top + 11) + ' -48 ' + (top + 12)
    + ' Q-20 ' + (top - 4) + ' -8 ' + top + ' M9 ' + top + ' Q30 ' + (top - 4)
    + ' 51 ' + (top + 10) + ' Q72 ' + (top + 9) + ' 93 ' + (top + 33), w);
  path('M-135 ' + (top + 79) + ' Q-155 -30 -150 -9 C-180 23 -166 56 -157 76 M155 ' + (top + 85) + ' Q168 -26 165 -8 C158 17 185 24 173 77', w);
  const open = Math.max(0, ease(13, 16, t) * 0.41 - ease(16, 18, t) * 0.41 + ease(18, 22, t) - ease(25, 27, t) + ease(28, 31, t));
  for (const sign of [-1, 1]) {
    const x = sign * (58 + 2 * r);
    if (open < 0.22) path('M' + (x - 12) + ' -3 q11 10 24 -1', 11);
    else oval(x, 0, 9 + 2 * (1 - open), 3 + 6 * open);
  }
  const snout = 1 + r * 0.38;
  c.scale(snout, snout);
  oval(-1, 0, 13, 8);
  path('M-1 4 Q-1 17 -2 23 C-8 31 -37 34 -45 28 M-2 23 C10 30 31 38 44 29', 11);
  c.restore();
}

// Arm contours in shoulder space. As the paw turns towards the cheek the
// elbow stays tucked against the ribs. Unfold the elbow before lowering it.
function arm(t, right, x, y, contact, wave) {
  if (right ? t < 16 : t < 5) return;
  const shapes = [
    // shoulder, outer elbow, paw, inside elbow, wrist
    [4, [1,3,-6,23,16,36,38,32,61,32,91,38,89,8,85,-17,50,-24,20,-3]],
    [8, [1,3,-15,24,12,52,40,18,68,-16,94,-23,88,-49,81,-81,43,-75,19,-39]],
    [15,[1,3,-13,31,9,54,41,24,64,2,95,-13,87,-43,77,-72,48,-77,20,-38]],
    [19,[1,3,-16,30,12,57,48,48,81,38,97,29,91,6,82,-24,47,-17,25,3]],
    [22,[1,2,-18,29,-1,75,34,79,77,83,98,58,80,38,66,25,50,38,37,20]],
    [25,[1,0,-27,34,-24,85,-8,99,19,122,53,98,44,75,39,61,32,55,35,42]],
    [29,[1,0,-12,10,-50,45,-56,85,-62,123,-23,137,-6,114,3,101,4,68,17,52]],
    [33,[1,0,-20,12,-48,60,-53,84,-58,124,-25,141,-3,129,7,113,1,67,16,52]]
  ];
  const frame = right ? Math.max(18.7, 18.7 + (t - 15) * 0.8) : t;
  const next = shapes.findIndex(([f]) => f > frame);
  const [b, dest] = shapes[next === -1 ? shapes.length - 1 : next];
  const [a, start] = shapes[next === -1 ? shapes.length - 2 : next - 1];
  const amount = Math.min(1, (frame - a) / (b - a));
  const coords = start.map((v, i) => {
    const rub = !right && i >= 8 ? contact * (i % 2 ? -19 - wave * 8 : -6 - wave * 12) : 0;
    return mix(v, dest[i], amount) + rub;
  });
  c.save();
  c.translate(x, y);
  if (right) c.scale(-1, 1);
  const outline = 'M' + coords.slice(0,2).join(' ') + 'C' + coords.slice(2).join(' ');
  path(outline + ' L28 0Z', 0, white);
  path(outline, mix(10, 15, ease(19, 29, t)));
  c.restore();
}
function drawPose(poseT) {
  c.lineJoin = c.lineCap = 'round';
  const e = (a,b) => ease(a,b,poseT);
  const rise = e(17, 30);
  const rub = e(4, 8) - e(16, 21);
  const wave = Math.sin((poseT - 8) * Math.PI / 2.4);
  const nod = 6 * (e(0, 3) - e(3, 6)) + rub * (4 + wave * 4) - 9 * (e(21, 29) - e(29, 34));
  const off = e(17, 28), body = e(3, 21) * 0.3 + 0.7 * rise;
  pillow(e(15, 26));
  const shoulder = 409 - body * 86 + nod;
  c.save();
  c.translate(320, 0);
  const width = 127 + 33 * body;
  path('M' + (-width) + ' ' + shoulder + ' Q-171 502 -154 574 C-150 606 -120 594 -98 599 Q-48 605 -39 590 L-29 556 Q-8 563 30 559 L44 591 C63 603 153 599 156 577 Q170 497 ' + width + ' ' + shoulder, 15, white);
  c.restore();
  head(poseT, rise, nod, rub);
  const left = 246, ly = 407, right = 400, ry = 404;
  const leftEdge = 320 - width, rightEdge = 320 + width;
  arm(poseT, true, rightEdge, shoulder, rub, wave);
  arm(poseT, false, leftEdge, shoulder, rub, wave);
  quilt(off, e(0, 3) * 5 - e(3, 12) * 9);
  if (poseT <= 4) {
    c.save(); c.translate(left,ly); c.rotate(rub * (-0.74 + wave * 0.18));
    path('M-37 6 C-30 -36 30 -26 37 3 Q42 25 12 22 Q-11 24 -16 10 L-37 6Z', 10, white);
    c.restore();
  }
  if (poseT <= 15) {
    c.save(); c.translate(right, ry);
    path('M-32 11 C-30 -27 24 -31 36 5 Q24 5 20 13 C10 33 -32 26 -32 11Z', 10, white);
    c.restore();
  }
}
function draw(t) {
  if (t === 0 || t >= 35) { c.drawImage(t === 0 ? sleep : idle, 0, 0, 640, 640); return; }
  drawPose(Math.min(33, t));
}
ctxB.drawImage(idle, 0, 0, side, side);
const idleData = ctxB.getImageData(0, 0, side, side).data;
for (let n = 0; n < 36; n++) {
  const ox = (n % 6) * side, oy = Math.floor(n / 6) * side;
  const blend = n === 33 ? 0.40 : n === 34 ? 0.78 : 0;
  c.save(); c.translate(ox, oy);
  c.beginPath(); c.rect(0, 0, side, side); c.clip();
  c.scale(side / 640, side / 640);
  draw(n); c.restore();
  if (blend > 0) {
    const imgA = c.getImageData(ox, oy, side, side);
    const d = imgA.data;
    const inv = 1 - blend;
    for (let i = 0; i < d.length; i += 4) {
      const aA = d[i + 3] * inv, aB = idleData[i + 3] * blend, a = aA + aB;
      if (a < 0.5) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; continue; }
      d[i] = Math.round((d[i] * aA + idleData[i] * aB) / a);
      d[i + 1] = Math.round((d[i + 1] * aA + idleData[i + 1] * aB) / a);
      d[i + 2] = Math.round((d[i + 2] * aA + idleData[i + 2] * aB) / a);
      d[i + 3] = Math.min(255, Math.round(a));
    }
    c.putImageData(imgA, ox, oy);
  }
}
process.stdout.write(sheet.toBuffer('image/png'));
