#!/usr/bin/env node
// Optional 12-frame walk for local use. Draw at 640 design units per cell.
// Authoring only, with @napi-rs/canvas 0.1.100 and cwebp outside the app bundle.
// node scripts/draw-pup-walk.mjs | cwebp -quiet -lossless -m 6 -o /tmp/pup-walk.webp -- -
import { createRequire } from 'node:module';
const { createCanvas, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas');
const size = 384;
const sheet = createCanvas(4 * size, 3 * size);
const pen = sheet.getContext('2d');
const ink = '#161513';
pen.strokeStyle = ink;
pen.lineJoin = pen.lineCap = 'round';

function shape(d, fill = 'white', width = 15) {
  const path = new Path2D(d);
  if (fill) {
    pen.fillStyle = fill;
    pen.fill(path);
  }
  if (width) {
    pen.lineWidth = width;
    pen.stroke(path);
  }
}
function line(d, width) { shape(d, null, width); }

// The far paw disappears behind the belly. The near paw rolls forward,
// exposing a curved inside edge. The shoulder stays on the same contour.
const paws = [
  'M157 328 Q120 357 120 395 C117 433 143 447 162 432 Q167 402 171 387',
  'M157 328 Q126 349 117 385 C99 421 112 469 157 452 Q155 433 169 383',
  'M157 328 Q142 341 134 361 C117 370 117 391 105 411 M108 437 C112 453 123 449 130 460 Q145 467 157 459 C163 443 154 428 165 417 Q158 399 173 380',
  'M157 328 Q131 346 122 369 C82 419 126 454 151 444 Q180 439 183 380',
  'M157 328 Q131 345 116 367 C94 413 136 431 157 424 C195 413 177 384 194 365',
  'M157 328 C95 367 125 409 158 402 C202 395 187 372 206 354',
];
function paw(index, right) {
  pen.save();
  if (right) {
    pen.translate(637, 6);
    pen.scale(-1, 1);
  }
  if (index >= 4) line('M158 411 Q156 424 158 443');
  shape(paws[index].replace(' M108', ' L108') + ' L195 325 Z', 'white', 0);
  line(paws[index]);
  pen.restore();
}

// Side contour of one hind leg from the hip to the inside of the heel.
// Each exposure has a different silhouette, including the sole on the
// passing drawing. In the support drawings the pad stays on y=598.
const pads = [
  'C158 486 161 495 157 503 C165 518 156 527 162 543 Q161 565 166 577 M178 591 C191 606 205 591 217 598 Q227 601 234 598 Q249 603 260 598 M279 589 L293 557',
  'C160 484 149 517 163 554 Q167 582 187 583 C211 591 222 579 242 583 Q285 586 289 549',
  'Q147 497 150 524 C149 557 180 568 201 563 C228 562 248 568 266 555 Q285 544 284 526',
  'C151 465 139 513 173 531 C201 545 217 531 243 539 C280 541 292 523 290 497',
  'C157 488 137 520 164 545 Q187 562 213 557 Q239 559 258 555 C275 550 297 539 292 521',
  'Q146 519 159 567 Q164 592 198 592 C240 597 282 598 286 553',
];
const inner = [[293,557], [289,549], [284,526], [290,497], [292,521], [286,553]];
function pad(index, right, dx, dy) {
  pen.save();
  if (right) {
    pen.translate(640, 0);
    pen.scale(-1, 1);
  }
  const start = 'M' + (158 + (right ? -dx : dx)) + ' ' + (440 + dy) + ' ';
  const path = start + pads[index];
  shape(path.replaceAll(' M', ' L') + ' L322 475 L322 380 L195 376 Z', 'white', 0);
  line(path);
  if (index === 3 || index === 4) line(index === 3
    ? 'M161 510 Q177 469 236 480' : 'M157 529 Q170 498 212 501', 13);
  pen.restore();
}

function head(ear, smile, tongue) {
  shape('M159 327 Q161 310 155 291 Q146 240 171 212 Q170 186 183 168 L183 146 L216 84 L241 83 Q269 93 302 97 Q343 88 386 108 L425 106 L470 117 L477 187 L455 205 C474 227 453 239 465 251 Q479 267 472 293 L479 334 L452 355 L172 354 Z', 'white', 0);
  line('M158 300 C147 279 152 233 172 213 Q169 191 183 176 M454 203 Q470 214 462 244 C481 269 467 277 472 303');
  shape('M187 140 L223 62 L240 94 L231 118 Z M399 153 L427 116 L487 120 L473 185 L438 200 Z', 'white', 0);
  shape(`M183 147 C159 118 ${139 - ear} ${91 + ear} 166 ${67 + ear} Q182 ${56 + ear} 190 ${44 + ear} C211 ${20 + ear} 243 ${31 + ear} 241 58 Q239 75 248 82`);
  shape(`M425 106 Q452 ${94 + ear} 468 ${75 + ear} C491 ${53 + ear} ${524 + ear} ${72 + ear} 528 113 Q550 177 505 180 Q484 181 477 187`);
  line('M211 128 Q222 109 250 109 Q270 92 295 97 M333 99 Q362 92 381 111 Q406 112 418 131');
  if (smile) line('M222 222 Q237 198 252 222 M341 227 Q356 205 371 228', 13);
  else {
    line('M237 222 l1 1 M356 227 l1 1', 17);
  }
  shape('M278 218 Q276 207 295 210 Q316 211 311 222 Q307 232 294 231 Q280 230 278 218Z', ink, 0);
  if (tongue) {
    shape(`M262 265 Q287 ${268 + tongue} 321 269 L292 254Z`, '#fa92a0', 10);
  }
  line('M293 225 L293 256 C273 266 249 269 233 262 M293 256 Q337 279 356 270', 16);
}

// Two unequal steps. Weight arrives over the planted leg before toe-off,
// the opposite paw comes forward, then the ears and smile catch up.
const cels = [
  // shift, rise, tilt, ear, feet L/R, paws L/R, smile, tongue
  [0, 0, 0, 0, 0, 0, 2, 2, false, 0],
  [8, -3, -1, 3, 1, 0, 1, 3, false, 0],
  [15, 8, -2, 5, 2, 0, 0, 4, false, 26],
  [16, 11, -2, -1, 3, 0, 0, 5, false, 52],
  [10, 8, -1, -6, 4, 0, 1, 5, true, 55],
  [3, 0, 0, -5, 5, 0, 2, 4, true, 59],
  [-5, -4, 1, 3, 0, 0, 3, 2, true, 55],
  [-13, 3, 2, 6, 0, 1, 4, 1, false, 49],
  [-17, 9, 2, 3, 0, 2, 5, 0, false, 52],
  [-15, 11, 2, -5, 0, 3, 5, 0, false, 43],
  [-8, 6, 1, -8, 0, 4, 4, 1, false, 24],
  [-2, -2, 0, -3, 0, 5, 3, 2, false, 0],
];
cels.forEach(([dx, rise, tilt, ear, left, right, a, b, smile, tongue], i) => {
  pen.save();
  pen.translate((i % 4) * size, Math.floor(i / 4) * size);
  pen.scale(size / 640, size / 640);
  pen.translate(dx, -rise);
  shape('M156 321 L480 321 L482 445 L440 496 L200 496 L158 447 Z', 'white', 0);
  pen.save();
  pen.translate(317, 326);
  pen.rotate(tilt * Math.PI / 180);
  pen.translate(-317, -326);
  head(ear, smile, tongue);
  pen.restore();
  pen.translate(-dx, rise);
  const [x, y] = inner[left], [u, v] = inner[right];
  const seam = `M${x - 5} ${y - 2} Q${320 + dx / 3} ${566 - rise} ${640 - u + 4} ${v + 2}`;
  shape(seam + ' L409 405 L236 405 Z', 'white', 0);
  pad(left, false, dx, -rise);
  pad(right, true, dx, -rise);
  line(seam, 14);
  pen.translate(dx, -rise);
  paw(a, false);
  paw(b, true);
  pen.restore();
});
process.stdout.write(sheet.toBuffer('image/png'));
