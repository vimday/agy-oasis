import {
  BASELINE_BOTTOM_PAD, KEY_HEIGHT, PAD_X, PIANO_CANVAS_HEIGHT, PIANO_KEYBED_HEIGHT, PIANO_KEYBED_TOP,
  hexToRgb, hitTestPianoKey, type PianoKeyHit,
} from './piano-hit-test.js';
import { NUM_PULSE_SAMPLES, NUM_SPECTRUM_BARS, NUM_WHITE_KEYS, hasBlackAfter } from './piano-palettes.js';
import type { PianoPhysicsEngine } from './piano-physics.js';
import type { PianoPalette } from './types.js';

export { PAD_X, PIANO_CANVAS_HEIGHT, PIANO_KEYBED_HEIGHT, PIANO_KEYBED_TOP, hexToRgb, hitTestPianoKey, type PianoKeyHit };

export function rgbTriplet(raw: string | undefined, fallback: string): string {
  const s = (raw || '').trim();
  const fn = s.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})/i);
  if (fn) return `${fn[1]},${fn[2]},${fn[3]}`;
  if (/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(s)) return s.replace(/\s+/g, '');
  if (s.startsWith('#')) { const [r, g, b] = hexToRgb(s); return `${r},${g},${b}`; }
  return fallback;
}

function mixHex(hexA: string, hexB: string, t: number): string {
  if (t <= 0.005) return hexA;
  if (t >= 0.995) return hexB;
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

export function drawHorizonPulse(
  ctx: CanvasRenderingContext2D,
  p: PianoPhysicsEngine,
  w: number,
  h: number,
  rgb: [number, number, number],
  isDark: boolean,
  padX = PAD_X,
): void {
  const insetX = Math.max(12, Math.round(padX));
  const usableW = Math.max(100, w - insetX * 2);
  const yBase = h - 4.0;
  const baseStr = `${rgb[0]},${rgb[1]},${rgb[2]}`;

  ctx.fillStyle = isDark ? 'rgba(242,239,233,0.14)' : 'rgba(34,28,22,0.12)';
  ctx.beginPath();
  ctx.roundRect(insetX, yBase - 1, usableW, 2, 1);
  ctx.fill();

  let maxLvl = 0;
  for (let i = 0; i < NUM_PULSE_SAMPLES; i++) {
    if (p.pulseSamples[i] > maxLvl) maxLvl = p.pulseSamples[i];
  }
  if (maxLvl < 0.008) return;

  const segW = usableW / (NUM_PULSE_SAMPLES - 1);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = `rgba(${baseStr},${Math.min(0.95, 0.42 + maxLvl * 0.55).toFixed(3)})`;
  ctx.beginPath();
  for (let i = 0; i < NUM_PULSE_SAMPLES; i++) {
    const x = insetX + i * segW;
    const y = yBase - p.pulseSamples[i] * 9.5;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = `rgba(${baseStr},${Math.min(0.24, maxLvl * 0.24).toFixed(3)})`;
  ctx.stroke();
  ctx.restore();
}

export function drawRippleSpectrum(
  ctx: CanvasRenderingContext2D,
  p: PianoPhysicsEngine,
  w: number,
  h: number,
  rgb: [number, number, number],
  isDark: boolean,
  padX = PAD_X,
): void {
  const insetX = Math.max(12, Math.round(padX));
  const usableW = Math.max(100, w - insetX * 2);
  const step = usableW / NUM_SPECTRUM_BARS;
  const barW = Math.max(1.8, Math.min(3.0, step * 0.52));
  const baselineY = h - BASELINE_BOTTOM_PAD;
  const maxBarH = baselineY - 4.0;
  const baseStr = `${rgb[0]},${rgb[1]},${rgb[2]}`;

  for (let i = 0; i < NUM_SPECTRUM_BARS; i++) {
    const lvl = p.barLevels[i];
    const cap = p.peakCaps[i];
    const restProfile = 1.8 + (Math.sin(i * 0.52) * 0.5 + 0.5) * 1.5;
    const barH = Math.min(maxBarH, restProfile + lvl * (maxBarH - restProfile));
    const x = insetX + i * step + (step - barW) * 0.5;
    const y = baselineY - barH;

    if (lvl > 0.04) {
      const grad = ctx.createLinearGradient(0, baselineY, 0, y);
      grad.addColorStop(0, `rgba(${baseStr},${Math.min(0.78, 0.18 + lvl * 0.44).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${baseStr},${Math.min(1.0, 0.45 + lvl * 0.55).toFixed(3)})`);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = isDark ? 'rgba(242,239,233,0.18)' : 'rgba(34,28,22,0.15)';
    }
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, 1.2);
    ctx.fill();

    if (lvl > 0.06 && barH > 3.2) {
      ctx.fillStyle = `rgba(${baseStr},${(0.07 + lvl * 0.16).toFixed(3)})`;
      ctx.fillRect(x, baselineY + 0.6, barW, Math.min(2.6, barH * 0.2));
    }
    if (cap > 0.05) {
      const capH = Math.min(maxBarH + 1.2, restProfile + cap * (maxBarH - restProfile));
      const capY = Math.min(y - 1.6, baselineY - capH - 1.2);
      ctx.fillStyle = `rgba(${baseStr},${Math.min(1.0, 0.48 + cap * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(x, Math.max(0.5, capY), barW, 1.5, 0.75);
      ctx.fill();
    }
  }
}

function drawHammer(ctx: CanvasRenderingContext2D, hx: number, hy: number, topY: number, pal: PianoPalette, sc: number): void {
  ctx.fillStyle = pal.hammerShank;
  ctx.fillRect(hx - 0.7 * sc, hy + 2.0 * sc, 1.4 * sc, Math.max(1, topY - hy - 2.0 * sc));
  ctx.fillStyle = pal.hammerRim;
  ctx.beginPath();
  ctx.roundRect(hx - 2.5 * sc, hy - 0.4, 5.0 * sc, 3.5 * sc, 1.3);
  ctx.fill();
  ctx.fillStyle = pal.hammerFelt;
  ctx.beginPath();
  ctx.roundRect(hx - 1.9 * sc, hy + 0.1, 3.8 * sc, 2.5 * sc, 0.9);
  ctx.fill();
  ctx.fillStyle = pal.hammerCore;
  ctx.fillRect(hx - 1.0 * sc, hy + 1.0 * sc, 2.0 * sc, 1.2 * sc);
}

export function draw3DPiano(
  ctx: CanvasRenderingContext2D,
  p: PianoPhysicsEngine,
  w: number,
  h: number,
  pal: PianoPalette,
  padX = PAD_X,
  isDark?: boolean,
): void {
  const insetX = Math.max(12, Math.round(padX));
  const usableW = Math.max(120, w - insetX * 2);
  const keyW = usableW / NUM_WHITE_KEYS;
  const restBottomY = h - BASELINE_BOTTOM_PAD;
  const topY = restBottomY - KEY_HEIGHT;
  const isLightTray = typeof isDark === 'boolean' ? !isDark
    : pal.chassis.startsWith('rgba(232') || pal.restTop.startsWith('#FC') || pal.restTop.startsWith('#FD') || pal.restTop.startsWith('#F8');
  const shadowRgb = rgbTriplet(pal.sideShadow, '18,16,24');
  const stringRgb = rgbTriplet(pal.stringLine, '156,144,124');
  const noteRgb = rgbTriplet(pal.noteInk, '140,148,176');

  let maxHammerLift = 0;
  for (let hk = 0; hk < NUM_WHITE_KEYS; hk++) {
    maxHammerLift = Math.max(maxHammerLift, p.hammerLift[hk], p.blackHammerLift[hk]);
  }
  if (maxHammerLift > 0.08) {
    ctx.fillStyle = `rgba(${stringRgb},${Math.min(0.11, maxHammerLift * 0.12).toFixed(3)})`;
    ctx.fillRect(insetX + 2, Math.max(1.4, topY - 7.4), usableW - 4, 0.7);
  }
  for (let k = 0; k < NUM_WHITE_KEYS; k++) {
    if (p.hammerLift[k] > 0.05) drawHammer(ctx, insetX + (k + 0.5) * keyW, Math.max(1.3, topY - 1.4 - p.hammerLift[k] * 6.4), topY, pal, 0.96);
    if (p.blackHammerLift[k] > 0.05 && hasBlackAfter(k)) drawHammer(ctx, insetX + (k + 1) * keyW, Math.max(1.2, topY - 1.5 - p.blackHammerLift[k] * 6.6), topY, pal, 0.88);
  }

  // Refined frosted architectural tray, slim 2.2px end-cheeks & Middle-C brass pin-dot
  ctx.fillStyle = pal.chassis;
  ctx.beginPath();
  ctx.roundRect(insetX - 2.6, topY - 1.6, usableW + 5.2, KEY_HEIGHT + 2.1, [3.6, 3.6, 1.8, 1.8]);
  ctx.fill();
  ctx.fillStyle = `rgba(${shadowRgb},0.14)`;
  ctx.fillRect(insetX - 2.0, restBottomY + 0.15, usableW + 4.0, 0.75);

  const cheekGrad = ctx.createLinearGradient(0, topY - 1.5, 0, restBottomY + 0.3);
  cheekGrad.addColorStop(0, pal.cheekTop);
  cheekGrad.addColorStop(1, pal.cheekBot);
  ctx.fillStyle = cheekGrad;
  ctx.beginPath();
  ctx.roundRect(insetX - 2.4, topY - 1.4, 2.2, KEY_HEIGHT + 1.7, [2.4, 0.8, 0.8, 1.4]);
  ctx.roundRect(insetX + usableW + 0.2, topY - 1.4, 2.2, KEY_HEIGHT + 1.7, [0.8, 2.4, 1.4, 0.8]);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(insetX - 2.2, topY - 1.2, usableW + 4.4, 0.65);

  ctx.fillStyle = pal.rail;
  ctx.fillRect(insetX - 0.2, topY - 1.25, usableW + 0.4, 0.75);
  ctx.fillStyle = pal.pinDot;
  ctx.beginPath();
  ctx.arc(insetX + 14.5 * keyW, topY - 0.88, 0.72, 0, Math.PI * 2);
  ctx.fill();

  const restLipH = 1.9;
  const sharedWhite = ctx.createLinearGradient(0, topY, 0, topY + KEY_HEIGHT - restLipH);
  sharedWhite.addColorStop(0, pal.restTop);
  sharedWhite.addColorStop(0.38, pal.restMid);
  sharedWhite.addColorStop(1, pal.restBot);
  const sharedFeltAO = ctx.createLinearGradient(0, topY + 0.9, 0, topY + 2.5);
  sharedFeltAO.addColorStop(0, `rgba(${shadowRgb},0.11)`);
  sharedFeltAO.addColorStop(1, `rgba(${shadowRgb},0)`);
  const seamColor = isLightTray ? 'rgba(42,34,24,0.13)' : 'rgba(0,0,0,0.42)';

  for (let k = 0; k < NUM_WHITE_KEYS; k++) {
    const press = p.whitePress[k];
    const isPressed = press > 0.006;
    const shadeT = isPressed ? Math.min(1.0, Math.pow(press, 0.82)) : 0;
    const x = insetX + k * keyW + 0.35;
    const kw = Math.max(2.6, keyW - 0.7);
    const topDrop = press * 1.75;
    const plunge = press * 2.1;
    const ky = topY + topDrop;
    const kh = KEY_HEIGHT - topDrop + plunge;
    const lipH = Math.max(1.3, restLipH - press * 0.45);

    if (plunge > 0.25) {
      ctx.fillStyle = `rgba(${shadowRgb},${Math.min(0.28, press * 0.3).toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(x - 0.15, restBottomY + 0.15, kw + 0.3, plunge + 0.65, [0, 0, 1.8, 1.8]);
      ctx.fill();
    }
    if (isPressed) {
      const kg = ctx.createLinearGradient(0, ky, 0, ky + kh - lipH);
      kg.addColorStop(0, mixHex(pal.restTop, pal.pressTop, shadeT));
      kg.addColorStop(0.38, mixHex(pal.restMid, pal.pressMid, shadeT));
      kg.addColorStop(1, mixHex(pal.restBot, pal.pressBot, shadeT));
      ctx.fillStyle = kg;
    } else ctx.fillStyle = sharedWhite;
    ctx.beginPath();
    ctx.roundRect(x, ky, kw, kh, [0.9, 0.9, 1.8, 1.8]);
    ctx.fill();

    if (k > 0) {
      ctx.fillStyle = seamColor;
      ctx.fillRect(insetX + k * keyW - 0.35, topY + 0.8, 0.7, KEY_HEIGHT - 1.2);
    }
    ctx.fillStyle = `rgba(255,255,255,${Math.max(0.06, 0.28 - shadeT * 0.2).toFixed(3)})`;
    ctx.fillRect(x + 0.15, ky + 1.2, 0.5, Math.max(1, kh - lipH - 2.0));
    if (isPressed) {
      const fbH = 1.7 + press * 3.0;
      const fbg = ctx.createLinearGradient(0, ky, 0, ky + fbH);
      fbg.addColorStop(0, `rgba(${shadowRgb},${Math.min(0.46, 0.14 + press * 0.36).toFixed(3)})`);
      fbg.addColorStop(1, `rgba(${shadowRgb},0)`);
      ctx.fillStyle = fbg;
      ctx.fillRect(x, ky, kw, fbH);
    } else {
      ctx.fillStyle = sharedFeltAO;
      ctx.fillRect(x, topY + 1.1, kw, 1.6);
    }

    const leftDelta = press - (k > 0 ? p.whitePress[k - 1] : -0.18);
    if (leftDelta > 0.04) {
      const sw = Math.min(2.1, kw * 0.24);
      const lsg = ctx.createLinearGradient(x, 0, x + sw, 0);
      lsg.addColorStop(0, `rgba(${shadowRgb},${Math.min(0.44, leftDelta * 0.44).toFixed(3)})`);
      lsg.addColorStop(1, `rgba(${shadowRgb},0)`);
      ctx.fillStyle = lsg;
      ctx.fillRect(x, ky, sw, kh - lipH);
    }
    const rightDelta = press - (k < NUM_WHITE_KEYS - 1 ? p.whitePress[k + 1] : -0.14);
    if (rightDelta > 0.04) {
      const sw = Math.min(1.9, kw * 0.21);
      const rsg = ctx.createLinearGradient(x + kw, 0, x + kw - sw, 0);
      rsg.addColorStop(0, `rgba(${shadowRgb},${Math.min(0.38, rightDelta * 0.38).toFixed(3)})`);
      rsg.addColorStop(1, `rgba(${shadowRgb},0)`);
      ctx.fillStyle = rsg;
      ctx.fillRect(x + kw - sw, ky, sw, kh - lipH);
    }

    ctx.fillStyle = pal.felt;
    ctx.fillRect(x, topY, kw, 1.05);
    ctx.fillStyle = `rgba(255,255,255,${Math.max(0.14, 0.72 - shadeT * 0.48).toFixed(3)})`;
    ctx.fillRect(x + 0.25, ky + kh - lipH - 0.65, Math.max(1, kw - 0.5), 0.65);
    ctx.fillStyle = isPressed ? mixHex(pal.restLip, pal.pressLip, shadeT) : pal.restLip;
    ctx.beginPath();
    ctx.roundRect(x, ky + kh - lipH, kw, lipH, [0, 0, 1.6, 1.6]);
    ctx.fill();
  }

  // 25 3-Facet Matte Graphite/Ebony Black Keys with dynamic cast shadow lengthening under press
  const blackW = Math.max(3.0, keyW * 0.60);
  const blackH = 9.0;
  const sharedBlack = ctx.createLinearGradient(0, topY, 0, topY + blackH);
  sharedBlack.addColorStop(0, pal.blackRestTop);
  sharedBlack.addColorStop(0.72, pal.blackRestMid);
  sharedBlack.addColorStop(1, pal.blackRestBot);

  for (let k = 0; k < NUM_WHITE_KEYS - 1; k++) {
    if (!hasBlackAfter(k)) continue;
    const press = p.blackPress[k];
    const isPressed = press > 0.006;
    const shadeT = isPressed ? Math.min(1.0, Math.pow(press, 0.78)) : 0;
    const bx = insetX + (k + 1) * keyW - blackW * 0.5;
    const topDrop = press * 1.65;
    const by = topY + topDrop;
    const bh = Math.max(7.0, blackH - press * 0.75);
    const underPress = 0.5 * (p.whitePress[k] + p.whitePress[k + 1]);
    const relH = Math.max(0.06, 1.0 - press * 0.9 + underPress * 0.52);

    ctx.fillStyle = `rgba(${shadowRgb},${Math.min(0.42, Math.max(0.08, 0.28 - press * 0.2 + underPress * 0.12)).toFixed(3)})`;
    ctx.beginPath();
    ctx.roundRect(bx + 1.2 * relH, by + 1.45 * relH, blackW, bh, [0.9, 0.9, 1.5, 1.5]);
    ctx.fill();

    if (isPressed) {
      ctx.fillStyle = `rgba(${shadowRgb},${Math.min(0.38, press * 0.38).toFixed(3)})`;
      ctx.fillRect(bx - 0.3, topY + 1.0, blackW + 0.6, bh + topDrop - 0.6);
      ctx.fillStyle = pal.felt;
      ctx.fillRect(bx, topY, blackW, Math.min(1.2, topDrop + 0.3));
    }
    if (isPressed) {
      const bg = ctx.createLinearGradient(0, by, 0, by + bh);
      bg.addColorStop(0, mixHex(pal.blackRestTop, pal.blackPressTop, shadeT));
      bg.addColorStop(0.72, mixHex(pal.blackRestMid, pal.blackPressMid, shadeT));
      bg.addColorStop(1, mixHex(pal.blackRestBot, pal.blackPressBot, shadeT));
      ctx.fillStyle = bg;
    } else ctx.fillStyle = sharedBlack;
    ctx.beginPath();
    ctx.roundRect(bx, by, blackW, bh, [0.85, 0.85, 1.45, 1.45]);
    ctx.fill();

    const inset = Math.min(0.8, blackW * 0.14);
    const noseH = Math.max(0.8, 1.65 - press * 0.85);
    const crownH = Math.max(1.6, bh - noseH - 0.35);
    ctx.fillStyle = isPressed ? mixHex(pal.blackCrown, pal.blackPressCrown, shadeT) : pal.blackCrown;
    ctx.beginPath();
    ctx.roundRect(bx + inset, by + 0.3, Math.max(1.2, blackW - inset * 2), crownH, [0.65, 0.65, 0.45, 0.45]);
    ctx.fill();

    ctx.fillStyle = `rgba(255,255,255,${(0.11 + shadeT * 0.16).toFixed(3)})`;
    ctx.fillRect(bx + inset, by + 0.7, 0.5, Math.max(1, crownH - 0.7));
    ctx.fillStyle = `rgba(255,255,255,${(0.24 + shadeT * 0.2).toFixed(3)})`;
    ctx.fillRect(bx + inset * 0.75, by + bh - noseH, Math.max(1, blackW - inset * 1.5), 0.8);
  }

  if (p.motes.length > 0 && typeof ctx.fillText === 'function') {
    ctx.font = '600 10px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const mt of p.motes) {
      ctx.fillStyle = `rgba(${noteRgb},${Math.max(0, (1.0 - mt.age / mt.maxAge) * 0.58).toFixed(3)})`;
      ctx.fillText(mt.glyph, insetX + mt.xRatio * usableW, mt.y);
    }
  }
}
