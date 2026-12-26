#!/usr/bin/env node
// Golden waking up, 36 drawings at 15 fps. Coordinates are on a 640-unit
// square. Authoring tools are @napi-rs/canvas 0.1.100 and cwebp.
// node scripts/draw-golden-wake.mjs | cwebp -quiet -lossless -m 6 -o plugin/assets/pet/golden/wake.webp -- -
import { createRequire } from 'node:module';

const { createCanvas } = createRequire(import.meta.url)('@napi-rs/canvas');
const side = 320;
const sheet = createCanvas(6 * side, 6 * side);
const pen = sheet.getContext('2d');
pen.lineCap = pen.lineJoin = 'round';
const ink = '#171511';
const collar = '#e5776a';
const rad = Math.PI / 180;
const blend = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
function ease(value) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

// Monotone tangents keep the pen moving through the middle drawings without
// overshooting a contact point at the floor or the corner of an eye.
function at(keys, frame) {
  const i = keys.findLastIndex(([f]) => f <= frame);
  if (i < 0) return keys[0].slice(1);
  if (i === keys.length - 1) return keys[i].slice(1);
  const a = keys[i], b = keys[i + 1];
  const span = b[0] - a[0], t = (frame - a[0]) / span;
  return a.slice(1).map((x, k) => {
    const slope = j => (keys[j + 1][k + 1] - keys[j][k + 1]) / (keys[j + 1][0] - keys[j][0]);
    const tangent = j => {
      if (!j || j === keys.length - 1) return 0;
      const u = slope(j - 1), v = slope(j);
      return u * v > 0 ? 2 * u * v / (u + v) : 0;
    };
    return x + (b[k + 1] - x) * ease(t) +
      span * t * (1 - t) * ((1 - t) * tangent(i) - t * tangent(i + 1));
  });
}

// A contour starts with one point followed by cubic control triples.
// Filling an open contour joins it to the next layer without an ink seam.
let coat, width;
function draw(points, fill = coat, stroke = ink, weight = width) {
  pen.beginPath();
  pen.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 6) pen.bezierCurveTo(...points.slice(i, i + 6));
  if (fill) { pen.fillStyle = fill; pen.fill(); }
  if (stroke) { pen.strokeStyle = stroke; pen.lineWidth = weight; pen.stroke(); }
}
function stroke(points, weight = width, color = ink) { draw(points, null, color, weight); }
function fill(points) { draw(points, coat, null); }
function join(...lines) { return lines.flatMap((line, i) => i ? line.slice(2) : line); }

// Nose position, head angle relative to the sitting pose, apparent size,
// left and right ear swing. The head leads the weight off the resting paw.
const headKeys = [
  [0, 414,423,21,.82,0,0], [2, 414,421,21,.82,-2,1], [4, 415,426,22,.82,3,-2],
  [7, 405,402,19,.84,-4,4], [10, 365,328,10,.91,-6,12],
  [13, 326,258,1,.975,2,7], [15, 308,237,-4,1,7,-4],
  [18, 304,255,-9,1,-4,4], [20, 299,250,-12,1,1,1],
  [22, 309,260,-6,1,-3,4], [24, 302,253,-10,1,2,-2],
  [26, 310,247,-6,1,-2,1], [29, 326,234,-1,1,-2,5],
  [31, 325,237,.7,1,-1,-2], [33, 318,243,-.4,1,2,2], [35, 319,240,0,1,0,0],
];

// The sleeping head is seen at an angle. Trace both outlines in a common
// nose-centred plane, then rotate the complete head, including the features.
function asleep(points) {
  const result = [];
  const c = Math.cos(21 * rad), s = Math.sin(21 * rad);
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i] - 414, y = points[i+1] - 423;
    result.push(319 + (x*c + y*s) / .82, 240 + (y*c - x*s) / .82);
  }
  return result;
}
function rotateEar(path, degrees) {
  const result = [...path], c = Math.cos(degrees * rad), s = Math.sin(degrees * rad);
  const cx = (path[0] + path.at(-2)) / 2, cy = (path[1] + path.at(-1)) / 2;
  for (let i = 2; i < result.length - 2; i += 2) {
    const x = path[i] - cx, y = path[i+1] - cy;
    result[i] = cx + x*c - y*s;
    result[i+1] = cy + x*s + y*c;
  }
  return result;
}

function face(f, turn) {
  // Open the far eye first. The near lid closes again under the paw.
  const [near, far, smile] = at([
    [0,0,0,0], [9,0,0,0], [12,.25,.58,0], [14,.72,.98,0],
    [16,0,.57,.5], [18,0,0,1], [23,0,0,1], [25,0,.39,.6],
    [27,.5,.88,0], [29,1,1,0], [31,1,1,0], [32,.12,.12,.5], [34,1,1,0],
  ], f);
  pen.save();
  pen.translate(319,240);
  pen.rotate(11 * rad);
  for (const [side, open] of [[-1,near],[1,far]]) {
    const x = (side < 0 ? -60 : 56) * (1-turn) + side*57.5*turn;
    const y = -1 - turn*5.5;
    const span = 9.1 * (1 - open);
    const arc = span * (1 - open) * (1 - smile * 2) * 1.03;
    stroke([x-span,y-arc*.5, x-span*.57,y+arc*.8, x+span*.57,y+arc*.8, x+span+.01,y-arc*.5], 10 + open * 8.6);
  }
  const mouth = blend(
    [-72,39, -53,56, -9,48, 2,21, 10,43, 30,43, 45,33],
    [-48,26, -39,39, -11,36, 0,22, 15,38, 37,41, 50,27], turn);
  stroke(mouth, 16.5 - turn*4.7);
  stroke([0,6, 0,12, 0,16, 0,23], 14 - 3*turn);
  draw(blend([-18,-3, -20,-16, 22,-18, 15,-2, 12,10, -6,18, -18,-3],
             [-15,-1, -16,-13, 16,-11, 15,-2, 16,11, -13,14, -15,-1], turn), ink, null);
  pen.restore();
}

function drawHead(f, pose, turn) {
  const [x, y, tilt, size, earL, earR] = pose;
  const outline = (sleep, sit) => blend(asleep(sleep), sit, turn);
  const left = outline(
    [255,344, 261,336, 268,326, 278,320, 289,311, 301,305, 314,300],
    [166,317, 132,282, 131,235, 165,203, 172,184, 179,171, 192,158]);
  const ear1 = rotateEar(outline(
    [314,300, 282,255, 267,163, 325,151, 357,143, 379,163, 381,200, 382,225, 376,254, 388,282],
    [192,158, 122,163, 74,126, 84,65, 91,29, 131,19, 157,44, 181,69, 194,105, 235,112]), earL);
  const crown = outline(
    [388,282, 430,280, 464,298, 501,343],
    [235,112, 300,78, 402,100, 449,163]);
  const ear2 = rotateEar(outline(
    [501,343, 535,331, 546,293, 571,291, 628,286, 622,403, 520,410],
    [449,163, 491,181, 538,148, 571,164, 618,187, 579,282, 473,245]), earR);
  const right = outline(
    [520,410, 519,434, 510,442, 515,470, 521,511, 482,545, 421,542],
    [473,245, 473,272, 482,275, 480,302, 480,337, 454,359, 431,366]);
  const band = outline(
    [421,542, 341,513, 249,416, 255,344],
    [431,366, 357,394, 232,371, 166,319]);
  pen.save();
  pen.translate(x,y);
  pen.rotate(tilt * rad);
  pen.scale(size,size);
  pen.translate(-319,-240);
  const weight = width / size;
  fill(join(left,ear1,crown,ear2,right,band));
  stroke(band, weight + 1.2 - turn*.6, collar);
  stroke(join(left,ear1,crown,ear2,right), weight);
  stroke(outline([520,410, 520,382, 512,357, 499,339],
                 [473,245, 473,234, 470,230, 468,224]),weight);
  face(f,turn);
  pen.restore();
}

// The rear leg rolls out of the sleeping silhouette and takes the weight.
// The far haunch becomes visible under the supporting foreleg.
function body(f, up) {
  const pose = (sleep,sit) => blend(sleep,sit,up);
  const tail = pose(
    [88,405, 63,391, 62,377, 54,360, 45,346, 41,372, 47,386, 21,372, 27,418, 84,421],
    [116,505, 91,505, 79,487, 65,480, 52,474, 51,498, 66,516, 48,522, 68,549, 119,539]);
  const [wag] = at([[0,0],[4,1],[7,12],[10,-11],[13,15],[17,-3],[23,1],[26,17],[28,-16],[30,20],[32,-9],[34,5],[35,0]],f);
  pen.save();
  pen.translate(tail[0]+10,tail[1]+9);
  pen.rotate(wag*rad);
  pen.translate(-tail[0]-10,-tail[1]-9);
  draw(tail,coat,ink,width*.9);
  pen.restore();
  const seat = pose(
    [158,583, 230,593, 306,577, 493,586, 539,585, 555,520, 524,499, 509,488, 493,479, 478,477],
    [321,574, 408,560, 478,593, 496,567, 525,543, 536,483, 503,485, 479,495, 462,474, 444,475]);
  const back = pose(
    [132,369, 78,389, 69,443, 66,528, 62,608, 126,622, 158,583],
    [123,394, 107,466, 96,541, 151,574, 189,600, 306,632, 321,574]);
  const shoulder = pose(
    [255,344, 225,314, 166,306, 132,369],
    [166,317, 140,334, 125,362, 123,394]);
  const seam = pose(
    [158,583, 166,568, 168,553, 168,544],
    [321,574, 339,530, 307,495, 276,520]);
  const armR = pose(
    [466,436, 496,448, 525,472, 495,488, 490,491, 486,483, 478,477, 471,461, 470,450, 468,441],
    [427,355, 510,420, 538,461, 495,482, 477,491, 459,477, 444,475, 443,453, 436,428, 429,417]);
  draw(armR);
  const cap = [seat.at(-2),seat.at(-1), armR[0],armR[1], armR[0],armR[1], armR[0],armR[1],
               368,343, 298,313, shoulder[0],shoulder[1]];
  fill(join(shoulder,back,seat,cap));
  stroke(join(back,seat));
  if (f < 13) stroke(shoulder);
  stroke(seam);
  if (up > .35) {
    const a = ease((up-.35)/.65);
    const x = seam.at(-2) + 3*a, y = seam.at(-1) - 4*a;
    stroke([x,y, x-11*a,y-12*a, x-30*a,y-17*a, x-43*a,y-19*a]);
  }
  stroke(armR.slice(-8));
}

// Silhouette of the near paw from the elbow, around the toes and back
// to the soft inner wrist. Keep the toes rounded at the eye contact.
const pawKeys = [
  [0, 132,369, 129,395, 126,430, 149,447, 165,460, 195,462, 210,452, 227,440, 233,421, 228,403, 228,402, 227,400, 226,399],
  [5, 131,369, 128,395, 128,431, 151,448, 166,461, 195,461, 211,450, 227,438, 232,421, 228,406, 227,404, 227,402, 226,401],
  [9, 128,377, 125,409, 139,441, 168,449, 195,456, 219,451, 233,433, 248,412, 244,390, 226,375, 217,368, 209,365, 203,365],
  [12, 124,389, 139,424, 181,427, 207,408, 237,388, 265,359, 254,334, 245,308, 219,299, 196,311, 186,316, 175,326, 165,339],
  [15, 154,391, 181,385, 194,381, 211,351, 226,325, 269,300, 260,264, 253,238, 224,221, 198,235, 177,246, 137,288, 121,323],
  [17, 151,392, 171,392, 192,376, 208,344, 226,305, 265,286, 264,252, 262,217, 231,197, 201,211, 166,227, 135,299, 121,337],
  [25, 151,392, 171,392, 192,376, 208,344, 226,305, 265,286, 264,252, 262,217, 231,197, 201,211, 166,227, 135,299, 121,337],
  [27, 152,383, 180,378, 194,366, 198,324, 201,295, 219,267, 206,240, 194,211, 163,204, 139,216, 102,234, 94,320, 111,371],
  [29, 179,290, 161,265, 157,261, 146,254, 135,218, 125,191, 92,194, 63,197, 45,221, 51,264, 59,317, 95,370, 123,394],
  [31, 181,280, 160,260, 144,274, 135,249, 121,214, 101,193, 78,199, 47,207, 37,239, 49,280, 60,322, 101,373, 123,394],
  [33, 166,317, 146,298, 140,278, 139,258, 129,226, 109,207, 88,212, 58,219, 41,251, 54,287, 66,328, 103,373, 123,394],
  [35, 166,317, 146,298, 140,278, 139,258, 123,222, 108,205, 86,210, 56,216, 41,249, 53,286, 66,328, 100,373, 123,394],
];

function rub(f, up) {
  const p = at(pawKeys,f);
  const [dx,dy] = at([[15,0,0],[17,2,-4],[19,16,11],[21,-6,-1],[23,15,11],[25,-4,6],[27,0,0]],f);
  const strength = [0,.08,.3,.45,.82,1,1,1,1,1,.65,.27,0];
  for (let i = 0; i < strength.length; i++) {
    p[2*i] += dx * strength[i];
    p[2*i+1] += dy * strength[i];
  }
  const [x, y] = blend([132,369], [123,394], up);
  if (f <= 12) {
    p[0] = x;
    p[1] = y;
  } else if (f < 29) {
    const gap = y - p.at(-1);
    p.push(p.at(-2)-gap*.20, y-gap*.63, x-gap*.35,y-gap*.26, x,y);
  }
  if (f >= 29) {
    // The high paw now passes behind the cheek.
    fill([...p, 170,368, 202,329, 203,298]);
    stroke([p[6]+16,p[7]+18, p[6]+8,p[7]+14, p[6]+3,p[7]+8, ...p.slice(6)]);
  } else draw(p);
}

for (let f = 0; f < 36; f++) {
  const pose = at(headKeys,f);
  const [turn] = at([[0,0],[5,.02],[9,.34],[12,.8],[15,1]],f);
  const [up] = at([[0,0],[4,0],[7,.08],[10,.46],[14,.94],[16,1]],f);
  coat = 'rgb(' + blend([231,200,153],[228,198,151],up).map(Math.round).join(',') + ')';
  width = 13.6 - up * .9;
  pen.save();
  pen.translate((f % 6)*side,Math.floor(f / 6)*side);
  pen.scale(side/640,side/640);
  body(f,up);
  if (f >= 29) rub(f,up);
  drawHead(f,pose,turn);
  if (f < 29) rub(f,up);
  pen.restore();
}
process.stdout.write(sheet.toBuffer('image/png'));
