/** Shadow Duel (`duel`) Canvas Renderer — 42px borderless ink-and-light martial-arts strip (0 roundRect, 0 clip). */
import { resolveMelodyHopPalette, rgbaRgb as rgba, type MelodyHopPalette } from './melodyhop-palette.js';
import { DUEL_HEIGHT, type DuelFighter, type DuelPose, type DuelSide, type DuelState, type DuelWeapon } from './duel-physics.js';

export * from './duel-physics.js';

const toneOf = (s: DuelSide, p: MelodyHopPalette): readonly [string, string] => (s === 'L' ? [p.accent, p.harmony] : [p.warm, p.blossom]);

// [backLegX, backLegY, frontLegX, frontLegY, handX, handY, tipDx, tipDy] (relative to hip/shoulder, scaled by dir)
const POSE_RIG: Readonly<Record<DuelPose, readonly [number, number, number, number, number, number, number, number]>> = {
  ready:  [-3.1, 6.1, 3.2, 6.1, 4.4,  0.8,  6.5, -3.2],
  slash:  [-4.8, 6.0, 4.2, 6.0, 5.6, -1.2,  7.8,  2.6],
  kick:   [-3.0, 5.6, 7.8,-1.6,-3.2, -1.8, -4.8, -2.2],
  cross:  [-4.8, 6.0, 4.2, 6.0, 5.8,  0.2,  8.2, -0.8],
  wave:   [-3.1, 6.1, 3.2, 6.1, 6.0, -0.6,  0.0,  0.0],
  upper:  [-3.1, 6.1, 3.2, 6.1, 3.2, -4.4,  4.2, -7.0],
  clash:  [-4.8, 6.0, 4.2, 6.0, 4.8, -2.4,  6.8, -4.6],
  guard:  [-3.1, 6.1, 3.2, 6.1, 3.6, -1.4,  0.8, -6.8],
  recoil: [-4.5, 5.8, 2.2, 6.0, 3.6, -1.4,  0.8, -6.8],
  dodge:  [-4.5, 5.8, 2.2, 6.0, 4.4,  0.8,  6.5, -3.2],
  flip:   [-2.4, 3.6, 3.6, 2.2, 4.4,  0.8,  6.5, -3.2],
};

function drawFighter(
  ctx: CanvasRenderingContext2D, px: number, floorY: number, y: number, lean: number, flip: number,
  pose: DuelPose, side: DuelSide, weapon: DuelWeapon, ribbon: number, alpha: number, pal: MelodyHopPalette, ghost: boolean,
): void {
  const d = side === 'L' ? 1 : -1, [main, glow] = toneOf(side, pal), r = POSE_RIG[pose];
  const ink = rgba(main, alpha), rot = flip > 0.01 ? -d * flip * Math.PI * 2 : lean * 0.55;
  ctx.save();
  ctx.translate(px, floorY - y - 6.2);
  ctx.rotate(rot);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  if (!ghost) {
    const sc = Math.max(0.35, 1 - y / 22);
    ctx.save(); ctx.rotate(-rot);
    ctx.fillStyle = rgba(main, 0.2 * sc);
    ctx.beginPath(); ctx.ellipse(0, y + 6.3, 4.6 * sc, 1.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const ln = (x0: number, y0: number, x1: number, y1: number) => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = ghost ? 1.3 : 1.75;
  ctx.beginPath(); ln(0, 0, d * r[0], r[1]); ln(0, 0, d * r[2], r[3]); ln(0, 0, d * 0.5, -5.8); ctx.stroke();

  const hx = d * 0.7, hy = -8.4, sx = d * 0.4, sy = -4.8;
  ctx.beginPath(); ctx.arc(hx, hy, 2.25, 0, Math.PI * 2); ctx.fill();

  if (!ghost) {
    const wv = Math.sin(ribbon) * 1.4;
    ctx.strokeStyle = rgba(glow, alpha * 0.9); ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.moveTo(hx - d * 1.6, hy - 0.4);
    ctx.quadraticCurveTo(hx - d * 5.2, hy - 1.2 + wv, hx - d * 8.4, hy + 0.6 - wv * 0.8); ctx.stroke();
  }

  const handX = sx + d * r[4], handY = sy + r[5];
  const wScale = weapon === 'spear' ? 1.45 : weapon === 'daggers' ? 0.68 : 1.0;
  const tipX = handX + d * r[6] * wScale, tipY = handY + r[7] * wScale;
  const tailX = weapon === 'spear' ? handX - d * r[6] * 0.65 : handX;
  const tailY = weapon === 'spear' ? handY - r[7] * 0.65 : handY;
  ctx.strokeStyle = ink; ctx.lineWidth = ghost ? 1.2 : 1.55;
  ctx.beginPath(); ln(sx, sy, sx - d * 2.8, sy + 2); ln(sx, sy, handX, handY); ctx.stroke();

  if (pose !== 'wave') {
    for (const [col, lw] of ghost ? [[rgba(glow, alpha * 0.55), 1.2]] : [[rgba(glow, alpha * 0.55), 2.3], [rgba(pal.specular, alpha * 0.94), 1.05]]) {
      ctx.strokeStyle = col as string; ctx.lineWidth = lw as number;
      ctx.beginPath(); ln(tailX, tailY, tipX, tipY);
      if (weapon === 'daggers') ln(sx - d * 2.8, sy + 2, sx - d * 6.4, sy + 0.5);
      ctx.stroke();
    }
  } else if (!ghost) {
    ctx.fillStyle = rgba(pal.specular, alpha * 0.9);
    ctx.beginPath(); ctx.arc(handX, handY, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawDuelStage(
  ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, s: DuelState, isDark: boolean, accentHex?: string,
): void {
  const uw = Math.max(40, w - padX * 2), floorY = h - 3.5, pal = resolveMelodyHopPalette(isDark, accentHex);
  const cx = padX + uw * 0.47, moonR = 20 + s.clashFlash * 10;

  const moon = ctx.createRadialGradient(cx, floorY - 12, 1, cx, floorY - 12, moonR);
  moon.addColorStop(0, rgba(s.clashFlash > 0.15 ? pal.warm : pal.harmony, (isDark ? 0.13 : 0.09) + s.clashFlash * 0.16));
  moon.addColorStop(1, rgba(pal.harmony, 0));
  ctx.fillStyle = moon; ctx.beginPath(); ctx.arc(cx, floorY - 12, moonR, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = rgba(pal.hillFar, isDark ? 0.14 : 0.12); ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(padX, floorY - 2);
  ctx.quadraticCurveTo(padX + uw * 0.24, floorY - 15, padX + uw * 0.48, floorY - 6);
  ctx.quadraticCurveTo(padX + uw * 0.72, floorY - 17, padX + uw, floorY - 2); ctx.stroke();

  const fg = ctx.createLinearGradient(padX, 0, padX + uw, 0);
  fg.addColorStop(0, rgba(pal.staff, 0)); fg.addColorStop(0.14, rgba(pal.staff, 0.21));
  fg.addColorStop(0.84, rgba(pal.staff, 0.21)); fg.addColorStop(1, rgba(pal.staff, 0));
  ctx.strokeStyle = fg; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(padX, floorY); ctx.lineTo(padX + uw, floorY); ctx.stroke();

  for (const g of s.ghosts) drawFighter(ctx, padX + g.x * uw, floorY, g.y, g.lean, 0, g.pose, g.side, g.weapon, 0, g.alpha, pal, true);
  for (const f of s.fighters as readonly DuelFighter[]) {
    drawFighter(ctx, padX + f.x * uw, floorY, f.y, f.lean, f.flip, f.pose, f.side, f.weapon, f.ribbon, 0.96, pal, false);
  }

  ctx.lineCap = 'round';
  for (const a of s.arcs) {
    const px = padX + a.x * uw, py = floorY - a.y, fade = Math.max(0, 1 - a.age), [main, glow] = toneOf(a.side, pal);
    if (a.kind === 'cross') {
      const len = a.r * (0.72 + a.age * 0.45);
      for (const [lw, col] of [[2.6, rgba(main, fade * 0.45)], [1.15, rgba(pal.specular, fade * 0.95)]] as const) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
        ctx.moveTo(px - len * 0.72, py - len * 0.55); ctx.lineTo(px + len * 0.72, py + len * 0.55);
        ctx.moveTo(px - len * 0.72, py + len * 0.55); ctx.lineTo(px + len * 0.72, py - len * 0.55); ctx.stroke();
      }
      ctx.strokeStyle = rgba(glow, fade * 0.42); ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(px - len * 1.9, py); ctx.lineTo(px + len * 1.9, py); ctx.stroke();
    } else {
      const rad = a.r * (0.85 + a.age * 0.3);
      ctx.strokeStyle = rgba(main, fade * 0.55); ctx.lineWidth = 2.8 * fade + 0.8;
      ctx.beginPath(); ctx.arc(px, py, rad, a.a0, a.a1); ctx.stroke();
      ctx.strokeStyle = rgba(pal.specular, fade * 0.92); ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(px, py, rad, a.a0, a.a1); ctx.stroke();
    }
  }

  for (const wv of s.waves) {
    const fade = Math.max(0, 1 - wv.age), d = wv.side === 'L' ? 1 : -1, [main] = toneOf(wv.side, pal);
    const a0 = d > 0 ? -1 : Math.PI - 1, a1 = d > 0 ? 1 : Math.PI + 1;
    ctx.save(); ctx.translate(padX + wv.x * uw, floorY - wv.y);
    if (wv.deflected) ctx.rotate(-d * 0.9);
    ctx.strokeStyle = rgba(main, fade * 0.65); ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(-d * 2.5, 0, 5.2, a0, a1); ctx.stroke();
    ctx.strokeStyle = rgba(pal.specular, fade * 0.95); ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(-d * 2.5, 0, 5.2, a0, a1); ctx.stroke();
    ctx.restore();
  }

  for (const r of s.rings) {
    const fade = Math.max(0, 1 - r.age);
    ctx.strokeStyle = rgba(r.warm ? pal.warm : pal.accent, fade * 0.68); ctx.lineWidth = 1.2 * fade + 0.4;
    ctx.beginPath(); ctx.arc(padX + r.x * uw, floorY - r.y, 2.2 + r.age * r.maxR, 0, Math.PI * 2); ctx.stroke();
  }

  for (const sp of s.sparks) {
    const fade = Math.max(0, 1 - sp.age), sx = padX + sp.x * uw, sy = floorY - sp.y, r = sp.size * (0.45 + 0.55 * fade), m = r * 0.35;
    ctx.fillStyle = rgba(sp.warm ? pal.warm : pal.specular, fade * 0.92);
    ctx.beginPath();
    ctx.moveTo(sx, sy - r); ctx.lineTo(sx + m, sy - m); ctx.lineTo(sx + r, sy); ctx.lineTo(sx + m, sy + m);
    ctx.lineTo(sx, sy + r); ctx.lineTo(sx - m, sy + m); ctx.lineTo(sx - r, sy); ctx.lineTo(sx - m, sy - m);
    ctx.closePath(); ctx.fill();
  }

  if (uw >= 180 && (s.hits > 0 || s.aiTag)) {
    const parts = [s.aiTag, s.energy > 0.06 ? s.lastMoveLabel : '', s.hits > 0 ? String(s.hits) : ''].filter(Boolean);
    ctx.save();
    ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(s.clashFlash > 0.2 ? pal.warm : pal.hud, (isDark ? 0.72 : 0.68) + s.energy * 0.22);
    ctx.fillText(`⚔ ${parts.join(' · ')}`, padX + uw - 2, 4.5);
    ctx.restore();
  }
}

export { DUEL_HEIGHT };
