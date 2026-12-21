/** Vibe Coding Band (`band`) Canvas Renderer — 56px OASIS Interactive Hacker-Band Stage (0 roundRect, 0 clip). */
import { resolveMelodyHopPalette, rgbaRgb as rgba, type MelodyHopPalette } from './melodyhop-palette.js';
import { BAND_HEIGHT, type BandMember, type BandState } from './band-physics.js';

export * from './band-physics.js';

const MATRIX_CHARS = '01ｱｲｳｴｵｶｷｸ{}[]<>=/;λ';

function drawMatrixRain(
  ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, s: BandState, isDark: boolean, cyan: string, mint: string, core: string,
): void {
  const uw = Math.max(40, w - padX * 2), stepY = 7.4, tick = Math.floor(s.phase * 2.8);
  const boost = 0.44 + s.energy * 0.52 + s.encoreFlash * 0.22;
  const pol = isDark ? 1 : 0.86;
  ctx.save();
  ctx.font = '700 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < s.rain.length; i++) {
    const d = s.rain[i]!;
    const cx = padX + d.x * uw, headY = d.y * (h - 2);
    const tailY = Math.max(2, headY - (d.len - 1) * stepY);
    const visHeadY = Math.min(h - 5, headY);
    if (visHeadY > tailY + 3) {
      const lg = ctx.createLinearGradient(cx, tailY, cx, visHeadY);
      lg.addColorStop(0, rgba(mint, 0));
      lg.addColorStop(0.75, rgba(mint, Math.min(0.32, 0.22 * d.bright * boost * pol)));
      lg.addColorStop(1, rgba(cyan, Math.min(0.46, 0.34 * d.bright * boost * pol)));
      ctx.strokeStyle = lg; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx, tailY); ctx.lineTo(cx, visHeadY); ctx.stroke();
    }
    for (let k = 0; k < d.len; k++) {
      const cy = headY - k * stepY;
      if (cy < 2 || cy > h - 5) continue;
      const base = k === 0 ? 1.0 : k === 1 ? 0.78 : Math.pow(1 - k / d.len, 0.85) * 0.64;
      const alpha = base * d.bright * boost * pol;
      if (alpha < 0.04) continue;
      const chIdx = (d.seed + k * 7 + (k === 0 ? tick * 2 : tick)) % MATRIX_CHARS.length;
      if (k === 0 && isDark) {
        ctx.fillStyle = rgba(cyan, Math.min(0.28, alpha * 0.34));
        ctx.beginPath(); ctx.arc(cx, cy, 4.4, 0, Math.PI * 2); ctx.fill();
      }
      const col = k === 0 ? core : k === 1 ? cyan : mint;
      ctx.fillStyle = rgba(col, Math.min(k === 0 ? 0.96 : 0.78, alpha));
      ctx.fillText(MATRIX_CHARS[chIdx]!, cx, cy);
    }
  }
  ctx.restore();
}

function drawHoloTerminal(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, phase: number, activity: number, cyan: string, mint: string,
): void {
  ctx.fillStyle = rgba(cyan, 0.06 + activity * 0.08);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = rgba(cyan, 0.44 + activity * 0.3);
  ctx.lineWidth = 0.95;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.stroke();
  const scroll = Math.floor(phase * 2.8);
  for (let row = 0; row < 3; row++) {
    const ry = y + 2.6 + row * 2.7;
    if (ry > y + h - 1.5) break;
    const lw = Math.max(3, (w - 4) * (0.35 + (((row * 17 + scroll * 5 + 3) % 9) / 9) * 0.58));
    ctx.fillStyle = rgba(row === 2 ? cyan : mint, 0.38 + activity * 0.42);
    ctx.fillRect(x + 2, ry, lw, 1.15);
  }
}

function drawMusician(
  ctx: CanvasRenderingContext2D, px: number, floorY: number, m: BandMember, s: BandState, isDark: boolean, cyan: string, azure: string, mint: string, gold: string, core: string,
): void {
  const main = m.role === 'keys' ? mint : m.role === 'guitar' ? cyan : m.role === 'bass' ? azure : cyan;
  const trim = m.role === 'drums' ? gold : m.role === 'keys' ? cyan : mint;
  const p = s.phase, act = Math.max(m.play, s.energy * 0.45), by = floorY - m.jump;
  const headbang = Math.sin(p * 2.0 + m.x * 11) * (0.6 + m.bob * 2.8);
  const sway = Math.sin(p * 1.3 + m.x * 8) * (0.03 + act * 0.16);
  const rapid = Math.sin(p * 4.8 + m.x * 13) * (0.35 + m.play * 3.6);
  const rapidAlt = Math.cos(p * 4.8 + m.x * 13) * (0.35 + m.play * 3.6);
  const hf = m.pose === 'highfive', toss = m.pose === 'toss', caught = m.pose === 'catch', swapping = m.pose === 'swap', dir = m.facing;

  const ln = (x0: number, y0: number, x1: number, y1: number) => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
  const st = (col: string, lw: number, fn: () => void) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); fn(); ctx.stroke(); };

  if (m.spot > 0.14) {
    const cone = ctx.createLinearGradient(px, 0, px, floorY);
    cone.addColorStop(0, rgba(main, m.spot * (isDark ? 0.14 : 0.09)));
    cone.addColorStop(1, rgba(main, 0));
    ctx.fillStyle = cone;
    ctx.beginPath(); ctx.moveTo(px - 3, 0); ctx.lineTo(px + 3, 0); ctx.lineTo(px + 18, floorY); ctx.lineTo(px - 18, floorY); ctx.closePath(); ctx.fill();
  }

  ctx.save(); ctx.translate(px, by); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // Subtle dash speed-lines when swapping stage positions!
  if (swapping && Math.abs(m.dx) > 0.01) {
    const trail = m.dx > 0 ? 1 : -1;
    st(rgba(cyan, 0.45), 1.1, () => { ln(trail * 6, -14, trail * 13, -14); ln(trail * 5, -9, trail * 11, -9); });
  }
  ctx.fillStyle = rgba(main, 0.16 + m.spot * 0.16);
  ctx.beginPath(); ctx.ellipse(0, 0.5, 9, 1.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgba(main, 0.94);

  if (m.role === 'keys') {
    drawHoloTerminal(ctx, 4.5, -24 - m.play * 1.1, 14.5, 10, p, act, cyan, mint);
    st(rgba(main, 0.94), 1.75, () => {
      ln(1.5, 0, 2.8, -8.6); ln(11.8, 0, 10.6, -8.6); ln(0.4, -8.6, 13, -8.6);
      ln(-5.6, 0, -4.4, -7.6); ln(-2.2, 0, -3.2, -7.6);
      ln(-3.8, -7.6, -2.2, -15.2 + headbang * 0.5);
    });
    st(rgba(core, 0.92), 1.45, () => {
      if (hf || toss) { ln(-2.2, -13.4, dir * 7.8, -20.5); ln(-2.4, -13.2, 3.6, -9.8); }
      else if (caught) { ln(-2.2, -13.4, dir * 6.5, -18.8); ln(-2.4, -13.2, dir * 4.5, -17.2); }
      else { ln(-2.6, -13.4 + headbang * 0.35, 3.8, -9.6 - Math.abs(rapid) * 0.65); ln(-1.8, -13 + headbang * 0.35, 7.6, -9.4 - Math.abs(rapidAlt) * 0.65); }
    });
    st(rgba(core, 0.78 + m.play * 0.2), 1.45, () => ln(9.0, -8.9, 12.2, -14.4));
    st(rgba(trim, 0.65 + m.play * 0.3), 2, () => ln(1.6, -9.4, 8.4, -9.4));
    const hx = -1.6, hy = -18.2 + headbang * 0.75;
    ctx.beginPath(); ctx.arc(hx, hy, 2.7, 0, Math.PI * 2); ctx.fill();
    st(rgba(core, 0.92), 1.3, () => ln(hx - 0.5 * dir, hy - 0.2, hx + 2.6 * dir, hy - 0.4));
    st(rgba(cyan, 0.72), 1.15, () => ctx.arc(hx, hy, 3.5, Math.PI * 1.0, Math.PI * 2.0));
  } else if (m.role === 'guitar' || m.role === 'bass') {
    const neckLen = m.role === 'bass' ? 12 : 10.4;
    if (m.role === 'bass') drawHoloTerminal(ctx, 7.6, -22, 11, 8, p + 1.5, act, cyan, mint);
    ctx.rotate(dir * (0.06 + m.play * 0.16) + sway + (swapping ? dir * 0.14 : 0));
    st(rgba(main, 0.94), 1.75, () => {
      ln(-4.6, 0, -0.8, -8.2); ln(4.6, 0, 0.8, -8.2);
      ln(0, -8.2, dir * 0.6, -16 + headbang * 0.4);
      if (hf || toss) { ln(0.2, -14.4, dir * 8.4, -21); ln(0.2, -14.2, -dir * 2.4, -10.5); }
      else if (caught) { ln(0.2, -14.4, dir * 7.2, -18.6); ln(0.2, -14.2, dir * 4.8, -16.8); }
      else { ln(0.2, -14.4, dir * 6.0, -13 - rapid * 0.24); ln(0.2, -14.2, -dir * 1.4, -10.4 + rapid * 0.62); }
    });
    const hx = dir * 0.6, hy = -19 + headbang * 0.75;
    ctx.beginPath(); ctx.arc(hx, hy, 2.7, 0, Math.PI * 2); ctx.fill();
    st(rgba(core, 0.92), 1.3, () => ln(hx - 1.1 * dir, hy - 0.2, hx + 2.5 * dir, hy - 0.4));
    st(rgba(trim, 0.92), 2.9, () => ln(-dir * 4.2, -9.4, dir * 1.6, -11.4));
    st(rgba(core, 0.92), 1.45, () => ln(-dir * 2.8, -10, dir * neckLen, -15 - rapid * 0.3));
  } else {
    st(rgba(main, 0.94), 1.75, () => {
      ln(-4, 0, -1.5, -6.8); ln(3, 0, 1.1, -6.8);
      ln(-0.2, -6.8, -0.2, -14.8 + headbang * 0.45);
    });
    const hx = -0.2, hy = -17.8 + headbang * 0.75;
    ctx.beginPath(); ctx.arc(hx, hy, 2.65, 0, Math.PI * 2); ctx.fill();
    st(rgba(core, 0.92), 1.3, () => ln(hx - 2, hy - 0.2, hx + 2, hy - 0.2));
    st(rgba(core, 0.92), 1.3, () => {
      if (hf) { ln(-0.6, -13, -8.5, -20.8); ln(0.6, -13, 6.2, -17.5); }
      else if (toss || caught) { ln(-0.6, -13, -7.8, -19.2); ln(0.6, -13, 7.6, -19.2); }
      else { ln(-0.6, -13, -8.2, -15 - rapid * 0.95); ln(0.6, -13, 8.2, -14 + rapidAlt * 0.95); }
    });
    st(rgba(azure, 0.8), 1.4, () => { ln(-8.8, 0, -8.8, -15); ln(8.6, 0, 8.6, -17.4); });
    st(rgba(gold, 0.82 + m.play * 0.16), 2, () => {
      ln(-12, -15.2 + rapid * 0.18, -5.6, -15.2 - rapid * 0.18);
      ln(5.2, -18.2 - m.play * 1.2, 12, -16.6 + m.play * 1.2);
    });
    st(rgba(mint, 0.5 + m.play * 0.42), 1.8, () => ctx.arc(0, -4.5, 4.1 + m.play * 0.45, 0, Math.PI * 2));
  }
  ctx.restore();
}

function drawInteractions(
  ctx: CanvasRenderingContext2D, padX: number, uw: number, floorY: number, s: BandState, cyan: string, gold: string, core: string,
): void {
  // 1. Parabolic code packet toss (`pass`)
  if (s.packet) {
    const a = s.members[s.packet.fromIdx]!, b = s.members[s.packet.toIdx]!, t = Math.max(0, Math.min(1, s.packet.progress));
    const x0 = padX + (a.x + a.dx) * uw, x1 = padX + (b.x + b.dx) * uw;
    const px = x0 + (x1 - x0) * t, arcY = floorY - 19 - Math.sin(t * Math.PI) * 18;
    for (let k = 1; k <= 3; k++) {
      const tp = Math.max(0, t - k * 0.08);
      ctx.fillStyle = rgba(cyan, 0.52 - k * 0.13);
      ctx.beginPath(); ctx.arc(x0 + (x1 - x0) * tp, floorY - 19 - Math.sin(tp * Math.PI) * 18, 1.4 - k * 0.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save(); ctx.font = '700 8px ui-monospace,SFMono-Regular,Menlo,monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(core, 0.96);
    ctx.fillText(s.packet.label, px, arcY); ctx.restore();
  }

  // 2. Duet harmonic bridge (`duet`) or High-Five spark (`highfive`)
  const inter = s.interaction;
  if (inter.kind === 'duet' || inter.kind === 'highfive') {
    const a = s.members[inter.a]!, b = s.members[inter.b]!;
    const ax = padX + (a.x + a.dx) * uw, bx = padX + (b.x + b.dx) * uw;
    const mx = (ax + bx) * 0.5, fade = Math.max(0, 1 - inter.ageMs / Math.max(1, inter.maxMs));
    if (inter.kind === 'duet') {
      const leftX = Math.min(ax, bx), rightX = Math.max(ax, bx);
      ctx.strokeStyle = rgba(cyan, fade * 0.72); ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(leftX + 8, floorY - 15);
      ctx.quadraticCurveTo(mx, floorY - 24 - Math.sin(s.phase * 5) * 3.5, rightX - 8, floorY - 15); ctx.stroke();
    } else {
      const hy = floorY - 21 - Math.min(a.jump, b.jump), r = 3.5 + (1 - fade) * 4;
      ctx.strokeStyle = rgba(gold, fade * 0.9); ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(mx - r, hy); ctx.lineTo(mx + r, hy); ctx.moveTo(mx, hy - r); ctx.lineTo(mx, hy + r); ctx.stroke();
    }
  }
}

// Reserve the reply before it fades in. Keep the conversation in reading order even
// while musicians swap positions, dropping the status line first on narrow panels.
function drawCaptions(ctx: CanvasRenderingContext2D, pad: number, width: number, s: BandState, dark: boolean): void {
  if (width < 180 || (!s.beats && !s.aiTag && !s.bubbles.length)) return;
  const role = s.interaction.tag && s.interaction.kind !== 'none' ? s.interaction.tag : s.members[s.soloIdx]?.role.toUpperCase();
  const status = [s.aiTag || 'OASIS', s.energy > 0.06 ? role : '', s.lastNoteLabel].filter(Boolean).join(' · ');
  const measure = (line: string) => ctx.measureText?.(line)?.width ?? line.length * 6.5;
  const gap = 9;
  const ink = dark ? '213,235,245' : '24,55,80';
  const highlight = dark ? '254,219,145' : '145,77,10';
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = '600 9px ui-monospace,SFMono-Regular,Menlo,monospace';
  let showStatus = s.beats > 0 || Boolean(s.aiTag);
  if (s.bubbles.length) {
    const statusWidth = measure(status);
    ctx.font = '550 10px -apple-system,BlinkMacSystemFont,system-ui,sans-serif';
    const widths = s.bubbles.map((b) => measure(b.text));
    const total = widths.reduce((sum, w) => sum + w, 0) + (widths.length > 1 ? gap : 0);
    showStatus = showStatus && total + statusWidth + gap <= width;
    const free = width - (showStatus ? statusWidth + gap : 0);
    const anchor = s.bubbles.reduce((sum, b) => sum + s.members[b.memberIdx]!.x, 0) / Math.max(1, widths.length);
    let left = pad + Math.max(0, Math.min(free - total, anchor * width - total / 2));
    ctx.textAlign = 'left';
    for (let i = 0; i < s.bubbles.length; i++) {
      const b = s.bubbles[i]!;
      if (b.delayMs > 0) continue;
      if (total > free && s.bubbles[i + 1]?.delayMs === 0) continue;
      const p = b.ageMs / b.maxMs;
      const alpha = Math.min(1, p / 0.12, (1 - p) / 0.22);
      ctx.fillStyle = rgba(b.gold ? highlight : ink, alpha);
      ctx.fillText(b.text, left, 9, free);
      left += widths[i]! + gap;
    }
  }
  if (showStatus) {
    ctx.font = '600 9px ui-monospace,SFMono-Regular,Menlo,monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(s.encoreFlash > 0.25 ? highlight : ink, 0.76 + s.energy * 0.16);
    ctx.fillText(status, pad + width, 9);
  }
  ctx.restore();
}

export function drawBandStage(
  ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, s: BandState, isDark: boolean, accentHex?: string,
): void {
  const uw = Math.max(40, w - padX * 2), floorY = h - 3.5;
  const pal: MelodyHopPalette = resolveMelodyHopPalette(isDark, accentHex);
  const cyan = isDark ? '56,189,248' : '2,132,199';
  const azure = isDark ? '96,165,250' : '37,99,235';
  const mint = isDark ? '52,211,153' : '5,150,105';
  const gold = isDark ? '253,224,71' : '217,119,6';
  const core = pal.core;

  drawMatrixRain(ctx, w, h, padX, s, isDark, cyan, mint, core);

  if (s.encoreFlash > 0.05) {
    const cx = padX + uw * 0.46, g = ctx.createRadialGradient(cx, floorY - 16, 2, cx, floorY - 16, uw * 0.38);
    g.addColorStop(0, rgba(cyan, s.encoreFlash * (isDark ? 0.11 : 0.07)));
    g.addColorStop(1, rgba(cyan, 0));
    ctx.fillStyle = g; ctx.fillRect(padX, 0, uw, h);
  }

  const fg = ctx.createLinearGradient(padX, 0, padX + uw, 0);
  fg.addColorStop(0, rgba(cyan, 0)); fg.addColorStop(0.14, rgba(cyan, isDark ? 0.28 : 0.22));
  fg.addColorStop(0.86, rgba(azure, isDark ? 0.26 : 0.2)); fg.addColorStop(1, rgba(azure, 0));
  ctx.strokeStyle = fg; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(padX, floorY); ctx.lineTo(padX + uw, floorY); ctx.stroke();

  const barStep = (uw * 0.7) / s.eq.length, barX0 = padX + uw * 0.13;
  ctx.lineCap = 'round'; ctx.lineWidth = 1.6;
  for (let i = 0; i < s.eq.length; i++) {
    const v = s.eq[i]!;
    if (v <= 0.02) continue;
    ctx.strokeStyle = rgba(i % 2 === 0 ? cyan : mint, 0.26 + v * 0.44);
    ctx.beginPath(); ctx.moveTo(barX0 + i * barStep, floorY - 0.5); ctx.lineTo(barX0 + i * barStep, floorY - (1.8 + v * 8.2)); ctx.stroke();
  }

  for (const m of s.members) drawMusician(ctx, padX + (m.x + m.dx) * uw, floorY, m, s, isDark, cyan, azure, mint, gold, core);
  drawInteractions(ctx, padX, uw, floorY, s, cyan, gold, core);

  for (const wv of s.waves) {
    const fade = Math.max(0, 1 - wv.age);
    ctx.strokeStyle = rgba(wv.gold ? gold : cyan, fade * 0.52); ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(padX + wv.x * uw, floorY - wv.y, 2 + wv.age * wv.maxR, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const n of s.notes) {
    const fade = Math.max(0, 1 - n.age);
    ctx.font = n.glyph.length > 1 ? '700 8px ui-monospace,SFMono-Regular,Menlo,monospace' : '600 9.5px ui-sans-serif,system-ui,sans-serif';
    ctx.fillStyle = rgba(n.gold ? gold : cyan, fade * 0.88);
    ctx.fillText(n.glyph, padX + n.x * uw, floorY - n.y);
  }
  ctx.restore();

  drawCaptions(ctx, padX, uw, s, isDark);
}

export { BAND_HEIGHT };
