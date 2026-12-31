/** Vibe Coding Band (`band`) Canvas Renderer — 56px OASIS Interactive Hacker-Band Stage (0 roundRect, 0 clip). */
import { resolveMelodyHopPalette, rgbaRgb as rgba, type MelodyHopPalette } from './melodyhop-palette.js';
import { BAND_HEIGHT, type BandMember, type BandState } from './band-physics.js';

export * from './band-physics.js';

const MATRIX_CHARS = '01ｱｲｳｴｵｶｷｸ{}[]<>=/;λ';

function drawMatrixRain(
  ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, s: BandState, isDark: boolean, accent: string, blossom: string, ink: string,
): void {
  const uw = Math.max(40, w - padX * 2), stepY = 6.4, tick = Math.floor(s.phase * 3.0);
  const boost = 0.30 + s.energy * 0.38 + s.encoreFlash * 0.14;
  const pol = isDark ? 1 : 0.86;
  ctx.save();
  ctx.font = '400 7.2px ui-monospace,SFMono-Regular,Menlo,monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < s.rain.length; i++) {
    const d = s.rain[i]!;
    const cx = padX + d.x * uw, headY = d.y * (h - 2);
    for (let k = 0; k < d.len; k++) {
      const cy = headY - k * stepY;
      if (cy < 16 || cy > h - 4) continue;
      const topFade = cy < 24 ? Math.max(0.16, (cy - 15) / 9) : 1;
      const edgeFade = cy > h - 16 ? Math.max(0.18, (h - 3 - cy) / 13) : 1;
      const falloff = k === 0 ? 1.0 : k === 1 ? 0.72 : Math.pow(1 - k / d.len, 1.15) * 0.54;
      const alpha = falloff * d.bright * boost * pol * topFade * edgeFade;
      if (alpha < 0.035) continue;
      const chIdx = (d.seed + k * 7 + (k === 0 ? tick * 2 : tick)) % MATRIX_CHARS.length;
      const col = k === 0 ? ink : k === 1 ? accent : blossom;
      ctx.fillStyle = rgba(col, Math.min(k === 0 ? 0.56 : 0.42, alpha));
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
  ctx: CanvasRenderingContext2D, px: number, floorY: number, m: BandMember, idx: number, s: BandState, isDark: boolean, cyan: string, azure: string, mint: string, gold: string, core: string,
): void {
  if (m.enter <= 0.02) return;
  const main = m.role === 'keys' || m.role === 'violin' ? mint : m.role === 'bass' || m.role === 'dj' ? azure : m.role === 'sax' || m.role === 'perc' ? gold : cyan;
  const trim = m.role === 'drums' || m.role === 'keytar' || m.role === 'vocal' ? gold : m.role === 'keys' || m.role === 'sax' ? cyan : mint;
  const p = s.phase, act = Math.max(m.play, s.energy * 0.45), by = floorY - m.jump, hovered = idx === s.hoverIdx;
  const headbang = Math.sin(p * 2.0 + m.x * 11) * (0.6 + m.bob * 2.8);
  const sway = Math.sin(p * 1.3 + m.x * 8) * (0.03 + act * 0.16);
  const rapid = Math.sin(p * 4.8 + m.x * 13) * (0.35 + m.play * 3.6);
  const rapidAlt = Math.cos(p * 4.8 + m.x * 13) * (0.35 + m.play * 3.6);
  const hf = m.pose === 'highfive', toss = m.pose === 'toss', caught = m.pose === 'catch', swapping = m.pose === 'swap', dir = m.facing;

  const ln = (x0: number, y0: number, x1: number, y1: number) => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
  const lwBoost = isDark ? 0 : 0.14;
  const st = (col: string, lw: number, fn: () => void) => { ctx.strokeStyle = col; ctx.lineWidth = lw + lwBoost; ctx.beginPath(); fn(); ctx.stroke(); };

  ctx.save();
  if (m.enter < 0.99) ctx.globalAlpha = m.enter;
  if (m.spot > 0.14 || hovered) {
    const spotAlpha = Math.max(m.spot, hovered ? 0.68 : 0);
    const cone = ctx.createLinearGradient(px, 0, px, floorY);
    cone.addColorStop(0, rgba(main, spotAlpha * (isDark ? 0.17 : 0.11)));
    cone.addColorStop(1, rgba(main, 0));
    ctx.fillStyle = cone;
    ctx.beginPath(); ctx.moveTo(px - 3, 0); ctx.lineTo(px + 3, 0); ctx.lineTo(px + 19, floorY); ctx.lineTo(px - 19, floorY); ctx.closePath(); ctx.fill();
  }

  ctx.translate(px, by); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // Subtle dash speed-lines when swapping stage positions!
  if (swapping && Math.abs(m.dx) > 0.01) {
    const trail = m.dx > 0 ? 1 : -1;
    st(rgba(cyan, 0.45), 1.1, () => { ln(trail * 6, -14, trail * 13, -14); ln(trail * 5, -9, trail * 11, -9); });
  }
  ctx.fillStyle = rgba(main, 0.16 + m.spot * 0.18 + (hovered ? 0.16 : 0));
  ctx.beginPath(); ctx.ellipse(0, 0.5, hovered ? 11 : 9, hovered ? 1.8 : 1.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgba(main, 0.94);

  if (m.role === 'keys') {
    const f = dir;
    drawHoloTerminal(ctx, f > 0 ? 4.5 : -19, -24 - m.play * 1.1, 14.5, 10, p, act, cyan, mint);
    st(rgba(main, 0.94), 1.75, () => {
      ln(f * 1.5, 0, f * 2.8, -8.6); ln(f * 11.8, 0, f * 10.6, -8.6); ln(f * 0.4, -8.6, f * 13, -8.6);
      ln(-f * 5.6, 0, -f * 4.4, -7.6); ln(-f * 2.2, 0, -f * 3.2, -7.6);
      ln(-f * 3.8, -7.6, -f * 2.2, -15.2 + headbang * 0.5);
    });
    st(rgba(core, 0.92), 1.45, () => {
      if (hf || toss) { ln(-f * 2.2, -13.4, f * 7.8, -20.5); ln(-f * 2.4, -13.2, f * 3.6, -9.8); }
      else if (caught) { ln(-f * 2.2, -13.4, f * 6.5, -18.8); ln(-f * 2.4, -13.2, f * 4.5, -17.2); }
      else { ln(-f * 2.6, -13.4 + headbang * 0.35, f * 3.8, -9.6 - Math.abs(rapid) * 0.65); ln(-f * 1.8, -13 + headbang * 0.35, f * 7.6, -9.4 - Math.abs(rapidAlt) * 0.65); }
    });
    st(rgba(core, 0.78 + m.play * 0.2), 1.45, () => ln(f * 9.0, -8.9, f * 12.2, -14.4));
    st(rgba(trim, 0.65 + m.play * 0.3), 2, () => ln(f * 1.6, -9.4, f * 8.4, -9.4));
    const hx = -f * 1.6, hy = -18.2 + headbang * 0.75;
    ctx.beginPath(); ctx.arc(hx, hy, 2.7, 0, Math.PI * 2); ctx.fill();
    st(rgba(core, 0.92), 1.3, () => ln(hx - 0.5 * f, hy - 0.2, hx + 2.6 * f, hy - 0.4));
    st(rgba(cyan, 0.72), 1.15, () => ctx.arc(hx, hy, 3.5, Math.PI * 1.0, Math.PI * 2.0));
  } else if (m.role === 'guitar' || m.role === 'bass' || m.role === 'keytar') {
    const neckLen = m.role === 'bass' ? 12 : m.role === 'keytar' ? 9.5 : 10.4;
    if (m.role === 'bass') drawHoloTerminal(ctx, dir > 0 ? 7.6 : -18.6, -22, 11, 8, p + 1.5, act, cyan, mint);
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
    st(rgba(trim, 0.92), m.role === 'keytar' ? 3.2 : 2.9, () => ln(-dir * 4.2, -9.4, dir * (m.role === 'keytar' ? 3.2 : 1.6), -11.4));
    st(rgba(core, 0.92), 1.45, () => ln(-dir * 2.8, -10, dir * neckLen, -15 - rapid * 0.3));
  } else if (m.role === 'drums') {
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
  } else {
    ctx.rotate(sway + (swapping ? dir * 0.12 : 0));
    st(rgba(main, 0.94), 1.7, () => { ln(-4.2, 0, -0.8, -8); ln(4.2, 0, 0.8, -8); ln(0, -8, dir * 0.4, -15.6 + headbang * 0.4); });
    const hx = dir * 0.4, hy = -18.6 + headbang * 0.72, ar = Math.abs(rapid), aa = Math.abs(rapidAlt);
    ctx.beginPath(); ctx.arc(hx, hy, 2.65, 0, Math.PI * 2); ctx.fill();
    st(rgba(core, 0.92), 1.25, () => ln(hx - dir, hy - 0.2, hx + 2.3 * dir, hy - 0.4));
    if (m.role === 'sax') {
      st(rgba(main, 0.92), 1.45, () => { ln(0, -14, dir * 4.8, -13.5); ln(0, -13.5, dir * 4.5, -10.2); });
      st(rgba(gold, 0.92), 1.9, () => { ln(dir * 2.2, -17, dir * 6.4, -10.2); ln(dir * 6.4, -10.2, dir * 8.8, -12.6 - ar * 0.3); });
    } else if (m.role === 'dj' || m.role === 'perc') {
      const dj = m.role === 'dj';
      if (dj) st(rgba(cyan, 0.76), 1.15, () => ctx.arc(hx, hy, 3.4, Math.PI, Math.PI * 2));
      st(rgba(azure, 0.84), dj ? 1.6 : 1.25, () => { if (dj) ln(-7.5, -8.4, 7.5, -8.4); ln(dj ? -6.2 : -4.2, 0, dj ? -6.2 : -4.2, -8.6); ln(dj ? 6.2 : 4.2, 0, dj ? 6.2 : 4.2, -8.6); });
      st(rgba(core, 0.9), 1.35, () => { ln(-0.4, -13.5, dj ? -4.5 : -5.2, (dj ? -9.2 : -10.2) - ar * (dj ? 0.4 : 0.8)); ln(0.4, -13.5, dj ? 4.5 : 5.2, (dj ? -9.2 : -10.2) - aa * (dj ? 0.4 : 0.8)); });
      st(rgba(dj ? mint : trim, 0.84), dj ? 1.5 : 2.2, () => { ln(-6, -9.3, -2.2, -9.3); ln(2.2, -9.3, 6, -9.3); });
    } else if (m.role === 'violin') {
      st(rgba(main, 0.92), 1.45, () => { ln(0, -14, dir * 6.8, -15.4); ln(0, -13.8, -dir * 2.5 + rapid * 0.7, -11.4); });
      st(rgba(gold, 0.9), 2.1, () => ln(dir * 1.4, -15.8, dir * 6.2, -14.6));
      st(rgba(core, 0.9), 1.15, () => ln(-dir * 3.2 + rapid * 0.8, -10.2, dir * 7.8 + rapid * 0.6, -16.8));
    } else {
      st(rgba(main, 0.92), 1.45, () => { ln(0, -14, dir * 5.2, -16.8); ln(0, -13.6, -dir * 4.8, -18.2 - ar * 0.5); });
      st(rgba(core, 0.82), 1.2, () => { ln(dir * 6.4, 0, dir * 6.4, -17.2); ln(dir * 5.2, -17.4, dir * 7.6, -17.4); });
      if (act > 0.12) st(rgba(gold, 0.5 + act * 0.4), 1.1, () => ctx.arc(dir * 7.6, -17.4, 2.2 + m.play * 2.2, -0.7, 0.7));
    }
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
function drawCaptions(ctx: CanvasRenderingContext2D, pad: number, width: number, s: BandState, pal: MelodyHopPalette, isDark: boolean): void {
  const crewCount = Math.max(s.activeCount, (s.liveWorkers ?? 0) > 1 ? Math.min(10, 3 + s.liveWorkers!) : 0);
  if (width < 180 || (!s.beats && !s.aiTag && !s.bubbles.length && crewCount <= 4 && s.hoverIdx < 0)) return;
  const hoverRole = s.hoverIdx >= 0 ? s.members[s.hoverIdx]?.role.toUpperCase() : undefined;
  const role = hoverRole ?? (s.interaction.tag && s.interaction.kind !== 'none' ? s.interaction.tag : s.members[s.soloIdx]?.role.toUpperCase());
  const crewTag = crewCount > 4 ? `${crewCount}x` : '';
  const tpsTag = s.aiWorking && s.liveTps >= 1 ? `${Math.round(s.liveTps)}t/s` : '';
  const status = [s.aiTag || 'OASIS', crewTag, tpsTag || (s.energy > 0.06 || hoverRole ? role : ''), s.lastNoteLabel].filter(Boolean).join(' · ');
  const measure = (line: string) => ctx.measureText?.(line)?.width ?? line.length * 6.5;
  const gap = 9;
  const ink = pal.hud;
  const highlight = pal.warm;
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = '600 9px ui-monospace,SFMono-Regular,Menlo,monospace';
  const inset = Math.max(pad, Math.ceil((width + pad * 2) * 0.045));
  const innerW = Math.max(120, width + (pad - inset) * 2);
  let showStatus = s.beats > 0 || Boolean(s.aiTag) || crewCount > 4 || Boolean(hoverRole);
  if (s.bubbles.length) {
    const statusWidth = measure(status);
    ctx.font = '550 10px -apple-system,BlinkMacSystemFont,system-ui,sans-serif';
    const sep = ' → ', sepW = measure(sep);
    const widths = s.bubbles.map((b) => measure(b.text));
    const total = widths.reduce((sum, w) => sum + w, 0) + (widths.length > 1 ? sepW : 0);
    showStatus = showStatus && total + statusWidth + gap <= innerW;
    const free = innerW - (showStatus ? statusWidth + gap : 0);
    const anchor = s.bubbles.reduce((sum, b) => sum + s.members[b.memberIdx]!.x, 0) / Math.max(1, widths.length);
    const stacked = total > free && s.bubbles.length > 1;
    let left = inset + Math.max(0, Math.min(free - Math.min(free, total), anchor * innerW - Math.min(free, total) / 2));
    ctx.textAlign = 'left';
    ctx.shadowColor = isDark ? 'rgba(8,12,18,0.88)' : 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 5;
    for (let i = 0; i < s.bubbles.length; i++) {
      const b = s.bubbles[i]!;
      if (b.delayMs > 0) continue;
      if (stacked) {
        const showReply = s.bubbles[0]!.ageMs >= 900 && s.bubbles[1]!.delayMs === 0;
        if ((i === 0 && showReply) || (i === 1 && !showReply)) continue;
      } else if (i === 1 && s.bubbles[0] && s.bubbles[0].delayMs === 0) {
        const availSep = Math.max(0, inset + free - left);
        if (availSep > sepW) { ctx.fillStyle = rgba(ink, 0.45); ctx.fillText(sep, left, 11, availSep); left += sepW; }
      }
      const p = b.ageMs / b.maxMs;
      const alpha = Math.min(1, p / 0.09, (1 - p) / 0.12) * (i === 1 ? 0.84 : 0.98);
      const avail = Math.max(20, inset + free - left);
      ctx.fillStyle = rgba(b.gold ? highlight : ink, Math.min(1, alpha));
      ctx.fillText(b.text, left, 11, avail);
      left += widths[i]!;
    }
    ctx.shadowBlur = 0;
  }
  if (showStatus) {
    ctx.font = '600 9px ui-monospace,SFMono-Regular,Menlo,monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(s.encoreFlash > 0.25 || hoverRole ? highlight : ink, 0.84 + s.energy * 0.14);
    ctx.fillText(status, inset + innerW, 11, innerW);
  }
  ctx.restore();
}

export function drawBandStage(
  ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, s: BandState, isDark: boolean, accentHex?: string, ringActive = false,
): void {
  const uw = Math.max(40, w - padX * 2), floorY = h - 1.5;
  const pal: MelodyHopPalette = resolveMelodyHopPalette(isDark, accentHex);
  const cyan = pal.accent;
  const azure = pal.harmony;
  const mint = pal.blossom;
  const gold = pal.warm;
  const ink = pal.ink;

  drawMatrixRain(ctx, w, h, padX, s, isDark, cyan, mint, ink);

  if (s.encoreFlash > 0.05) {
    const cx = padX + uw * 0.46, g = ctx.createRadialGradient(cx, floorY - 16, 2, cx, floorY - 16, uw * 0.38);
    g.addColorStop(0, rgba(cyan, s.encoreFlash * (isDark ? 0.11 : 0.07)));
    g.addColorStop(1, rgba(cyan, 0));
    ctx.fillStyle = g; ctx.fillRect(padX, 0, uw, h);
  }

  if (!ringActive) {
    const fg = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    fg.addColorStop(0, rgba(cyan, 0)); fg.addColorStop(0.14, rgba(cyan, isDark ? 0.18 : 0.14));
    fg.addColorStop(0.86, rgba(azure, isDark ? 0.16 : 0.13)); fg.addColorStop(1, rgba(azure, 0));
    ctx.strokeStyle = fg; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padX, floorY); ctx.lineTo(padX + uw, floorY); ctx.stroke();
  }

  const barStep = (uw * 0.7) / s.eq.length, barX0 = padX + uw * 0.13;
  ctx.lineCap = 'round'; ctx.lineWidth = 1.25;
  for (let i = 0; i < s.eq.length; i++) {
    const v = s.eq[i]!;
    if (v <= 0.04) continue;
    ctx.strokeStyle = rgba(i % 2 === 0 ? cyan : mint, 0.13 + v * 0.24);
    ctx.beginPath(); ctx.moveTo(barX0 + i * barStep, floorY - 0.5); ctx.lineTo(barX0 + i * barStep, floorY - (1.2 + v * 4.8)); ctx.stroke();
  }

  for (let i = 0; i < s.members.length; i++) drawMusician(ctx, padX + (s.members[i]!.x + s.members[i]!.dx) * uw, floorY, s.members[i]!, i, s, isDark, cyan, azure, mint, gold, ink);
  drawInteractions(ctx, padX, uw, floorY, s, cyan, gold, ink);

  for (const wv of s.waves) {
    const fade = Math.max(0, 1 - wv.age);
    ctx.strokeStyle = rgba(wv.gold ? gold : cyan, fade * 0.38); ctx.lineWidth = 1.0;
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

  drawCaptions(ctx, padX, uw, s, pal, isDark);
}

export { BAND_HEIGHT };
