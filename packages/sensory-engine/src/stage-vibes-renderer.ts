/**
 * V7.0 Borderless Composer Visualizers (`spacewalk` orbital starfield + `cyberpunk` synthwave horizon).
 * Zero opaque backdrop slabs, zero clipping boxes, zero rectangular border outlines:
 * stars, aurora ribbons, warp streaks, synthwave gridlines, and holo-pillars float completely
 * borderless above the composer seam and settle strictly to 0 fps within <= 700ms idle.
 */

export const STAGE_VIBE_HEIGHT = 28;
const MAX_BURSTS = 14;
const STAR_COUNT = 34;

export interface StageVibeBurst {
  xRatio: number; intensity: number; age: number; maxAgeMs: number;
  seed: number; dir: number; accentAlt: boolean;
}

export interface StageVibesState {
  readonly bursts: readonly StageVibeBurst[];
  readonly energy: number; readonly phase: number;
  readonly scanX: number; readonly scanAlpha: number; readonly glitchAmt: number;
}

export class StageVibesPhysics implements StageVibesState {
  readonly bursts: StageVibeBurst[] = [];
  energy = 0; phase = 0; scanX = 0; scanAlpha = 0; glitchAmt = 0;
  private seq = 0;

  excite(xRatio: number, intensity: number, special?: 'space' | 'backspace' | 'enter' | null): void {
    const xr = Math.max(0.03, Math.min(0.97, xRatio));
    const amp = Math.max(0.28, Math.min(1.0, intensity));
    this.seq = (this.seq + 1) & 0x7fff;
    const isMajor = special === 'enter' || special === 'space';
    if (this.bursts.length >= MAX_BURSTS) this.bursts.shift();
    this.bursts.push({
      xRatio: xr, intensity: isMajor ? Math.min(1.0, amp * 1.12) : amp,
      age: 0, maxAgeMs: isMajor ? 560 : 460 + (this.seq % 4) * 28,
      seed: (this.seq * 0.6180339) % 1, dir: this.seq % 2 === 0 ? 1 : -1,
      accentAlt: this.seq % 3 === 0 || special === 'enter',
    });
    if (special === 'enter') {
      if (this.bursts.length >= MAX_BURSTS) this.bursts.shift();
      this.bursts.push({
        xRatio: Math.max(0.08, Math.min(0.92, 1 - xr)), intensity: amp * 0.85,
        age: 0, maxAgeMs: 540, seed: ((this.seq + 7) * 0.6180339) % 1, dir: -1, accentAlt: false,
      });
    }
    this.energy = Math.min(1.0, Math.max(this.energy, amp * 0.92));
    this.scanX = xr;
    this.scanAlpha = Math.min(1.0, Math.max(this.scanAlpha, isMajor ? 1.0 : 0.72 * amp));
    this.glitchAmt = Math.min(1.0, Math.max(this.glitchAmt, isMajor ? 0.9 : 0.42 * amp));
  }

  step(dtMs: number): number {
    const dt = Math.max(8, Math.min(64, dtMs));
    const dtScale = dt / 28.0;
    let maxA = 0;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt / b.maxAgeMs;
      if (b.age >= 1.0) this.bursts.splice(i, 1);
      else maxA = Math.max(maxA, (1 - b.age) * b.intensity);
    }
    this.energy = this.energy * Math.pow(0.82, dtScale);
    if (this.energy < 0.008) this.energy = 0;
    this.scanAlpha = this.scanAlpha * Math.pow(0.76, dtScale);
    if (this.scanAlpha < 0.01) this.scanAlpha = 0;
    else this.scanX = (this.scanX + 0.055 * dtScale) % 1.0;
    this.glitchAmt = this.glitchAmt * Math.pow(0.58, dtScale);
    if (this.glitchAmt < 0.015) this.glitchAmt = 0;
    maxA = Math.max(maxA, this.energy, this.scanAlpha, this.glitchAmt);
    if (maxA > 0) this.phase = (this.phase + 0.11 * dtScale) % (Math.PI * 200);
    return maxA;
  }

  reset(): void {
    this.bursts.length = 0; this.energy = 0; this.scanAlpha = 0; this.glitchAmt = 0;
  }
}

function lensGeom(width: number, height: number, padX: number) {
  const inset = Math.max(12, Math.round(padX));
  const lensW = Math.max(120, width - inset * 2);
  const lensH = Math.min(STAGE_VIBE_HEIGHT, Math.max(16, height));
  const lensY = height - lensH;
  return { inset, lensW, lensH, lensY };
}

type Rgb = [number, number, number];
function hexRgb(hex?: string): Rgb | null {
  if (!hex) return null;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hslShift(rgb: Rgb, deg: number, satScale = 1, lightDelta = 0): Rgb {
  const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l0 = (max + min) / 2;
  const d = max - min;
  const s0 = d === 0 ? 0 : d / (1 - Math.abs(2 * l0 - 1));
  let h0 = 0;
  if (d !== 0) {
    if (max === r) h0 = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h0 = ((b - r) / d + 2) * 60;
    else h0 = ((r - g) / d + 4) * 60;
  }
  const h = ((h0 + deg) % 360 + 360) % 360;
  const s = Math.max(0, Math.min(1, s0 * satScale));
  const l = Math.max(0, Math.min(1, l0 + lightDelta));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const seg: Rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((seg[0] + m) * 255), Math.round((seg[1] + m) * 255), Math.round((seg[2] + m) * 255)];
}
function rgbStr(rgb: Rgb): string {
  return `${rgb[0]},${rgb[1]},${rgb[2]}`;
}

interface VibePalette {
  readonly swMain: string; readonly swAlt: string; readonly swGlow: string;
  readonly swSparkle: string; readonly swStarSoft: string;
  readonly cpMain: string; readonly cpAlt: string; readonly cpWash: string;
}

const VIBE_PALETTE_CACHE = new Map<string, VibePalette>();
function resolveVibePalette(accentHex: string | undefined, isDark: boolean): VibePalette {
  const key = `${accentHex ? accentHex.trim().toLowerCase() : ''}|${isDark ? '1' : '0'}`;
  const cached = VIBE_PALETTE_CACHE.get(key);
  if (cached) return cached;
  const accent = hexRgb(accentHex);
  const baseRgb: Rgb = accent ?? (isDark ? [0, 186, 201] : [16, 96, 128]);
  const pal: VibePalette = {
    swMain: accent ? rgbStr(hslShift(baseRgb, 0, 1, isDark ? 0.02 : -0.1)) : rgbStr(baseRgb),
    swAlt: accent ? rgbStr(hslShift(baseRgb, 52, 0.95, isDark ? 0.06 : -0.12)) : (isDark ? '112,102,255' : '67,56,202'),
    swGlow: accent ? rgbStr(hslShift(baseRgb, 18, 0.9, isDark ? 0.14 : -0.06)) : (isDark ? '98,236,245' : '14,140,164'),
    swSparkle: accent ? rgbStr(hslShift(baseRgb, 28, 0.72, isDark ? 0.3 : -0.04)) : (isDark ? '148,244,255' : '0,148,168'),
    swStarSoft: accent ? rgbStr(hslShift(baseRgb, 16, 0.58, isDark ? 0.24 : -0.22)) : (isDark ? '232,242,255' : '32,54,88'),
    cpMain: accent ? rgbStr(hslShift(accent, 0, 1, isDark ? 0.02 : -0.12)) : (isDark ? '0,240,255' : '14,116,144'),
    cpAlt: accent ? rgbStr(hslShift(accent, 145, 1, isDark ? 0.04 : -0.08)) : (isDark ? '255,42,133' : '190,24,93'),
    cpWash: accent ? rgbStr(hslShift(accent, 145, 1, isDark ? 0 : -0.14)) : (isDark ? '255,42,133' : '196,24,104'),
  };
  if (VIBE_PALETTE_CACHE.size >= 16) VIBE_PALETTE_CACHE.clear();
  VIBE_PALETTE_CACHE.set(key, pal);
  return pal;
}

function drawBottomFeatheredWash(
  ctx: CanvasRenderingContext2D, inset: number, lensY: number, lensW: number, lensH: number, rgb: string, peakAlpha: number,
): void {
  const bottomY = lensY + lensH;
  const wash = ctx.createLinearGradient(inset, lensY, inset, bottomY);
  wash.addColorStop(0, `rgba(${rgb},0)`);
  wash.addColorStop(0.52, `rgba(${rgb},${(peakAlpha * 0.36).toFixed(3)})`);
  wash.addColorStop(1, `rgba(${rgb},${peakAlpha.toFixed(3)})`);
  ctx.fillStyle = wash;
  ctx.beginPath();
  ctx.moveTo(inset, bottomY);
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    ctx.lineTo(inset + t * lensW, bottomY - Math.sin(t * Math.PI) * (lensH - 3));
  }
  ctx.closePath();
  ctx.fill();
}

export function drawSpacewalkStage(
  ctx: CanvasRenderingContext2D, width: number, height: number, padX: number, state: StageVibesState, isDark: boolean, accentHex?: string,
): void {
  const { inset, lensW, lensH, lensY } = lensGeom(width, height, padX);
  const energy = Math.max(0, Math.min(1, state.energy));
  const bottomY = lensY + lensH;
  const { swMain: main, swAlt: alt, swGlow: glow, swSparkle: sparkle, swStarSoft: starSoft } = resolveVibePalette(accentHex, isDark);

  // Subtle bottom-anchored atmospheric wash (0 at top -> 0.14..0.20 at bottom seam, borderless)
  drawBottomFeatheredWash(ctx, inset, lensY, lensW, lensH, main, 0.14 + energy * 0.06);

  // Drifting soft aurora nebula ribbon (fades cleanly to transparent at both edges)
  const aur = ctx.createLinearGradient(inset, lensY, inset + lensW, bottomY);
  const aA = (isDark ? 0.18 : 0.2) + energy * 0.24;
  aur.addColorStop(0, `rgba(${main},0)`);
  aur.addColorStop(0.24, `rgba(${main},${aA.toFixed(3)})`);
  aur.addColorStop(0.55, `rgba(${alt},${(aA * 0.84).toFixed(3)})`);
  aur.addColorStop(0.82, `rgba(${glow},${(aA * 0.72).toFixed(3)})`);
  aur.addColorStop(1, `rgba(${main},0)`);
  ctx.fillStyle = aur;
  ctx.beginPath();
  ctx.moveTo(inset, bottomY);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const edgeMask = Math.sin(t * Math.PI);
    const wave = Math.sin(t * Math.PI * 2.4 + state.phase * 0.65) * (3.0 + energy * 4.2) * edgeMask;
    ctx.lineTo(inset + t * lensW, bottomY - (4 + edgeMask * (lensH * 0.36)) + wave);
  }
  ctx.lineTo(inset + lensW, bottomY);
  ctx.closePath();
  ctx.fill();

  // Multi-layer deterministic starfield floating freely in open air
  for (let i = 0; i < STAR_COUNT; i++) {
    const u = (i * 0.6180339887) % 1;
    const sx = inset + 8 + u * (lensW - 16);
    const sy = lensY + 3 + (((i * 0.381966 + 0.13) % 1) * (lensH - 6));
    const layer = i % 3;
    const edgeFade = Math.min(1, Math.min(u, 1 - u) * 7);
    const tw = Math.min(0.95, (0.36 + 0.36 * (layer / 2) + energy * 0.26 * Math.abs(Math.sin(i * 1.9 + state.phase))) * edgeFade);
    ctx.fillStyle = isDark
      ? (i % 5 === 0 ? `rgba(${sparkle},${tw.toFixed(3)})` : `rgba(${starSoft},${tw.toFixed(3)})`)
      : (i % 5 === 0 ? `rgba(${sparkle},${tw.toFixed(3)})` : `rgba(${starSoft},${(tw * 0.85).toFixed(3)})`);
    ctx.beginPath(); ctx.arc(sx, sy, layer === 0 ? 0.65 : layer === 1 ? 0.95 : 1.25, 0, Math.PI * 2); ctx.fill();
  }

  // Keystroke shooting-star warp streaks + zero-G gravity ripples + stardust glints
  for (let i = 0; i < state.bursts.length; i++) {
    const b = state.bursts[i];
    const fade = Math.max(0, 1 - b.age);
    const bx = inset + b.xRatio * lensW;
    const by = lensY + lensH * (0.28 + b.seed * 0.44);
    ctx.strokeStyle = `rgba(${main},${(fade * fade * 0.72 * b.intensity).toFixed(3)})`;
    ctx.lineWidth = 1.05; ctx.beginPath(); ctx.arc(bx, by, 2.5 + b.age * (12 + b.intensity * 8), 0, Math.PI * 2); ctx.stroke();

    const hx = bx + b.age * (24 + b.intensity * 18) * b.dir;
    const hy = Math.max(2, by - b.age * 7.2);
    const tl = (14 + b.intensity * 12) * fade;
    const sg = ctx.createLinearGradient(hx - b.dir * tl, hy + tl * 0.24, hx, hy);
    sg.addColorStop(0, `rgba(${main},0)`);
    sg.addColorStop(0.6, `rgba(${glow},${(fade * 0.78).toFixed(3)})`);
    sg.addColorStop(1, isDark ? `rgba(255,255,255,${(fade * 0.96).toFixed(3)})` : `rgba(${main},${(fade * 0.96).toFixed(3)})`);
    ctx.strokeStyle = sg; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(hx - b.dir * tl, hy + tl * 0.24); ctx.lineTo(hx, hy); ctx.stroke();

    const gl = 2.2 * fade * b.intensity;
    ctx.strokeStyle = `rgba(${sparkle},${(fade * (isDark ? 0.92 : 0.9)).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(hx - gl, hy); ctx.lineTo(hx + gl, hy); ctx.moveTo(hx, hy - gl); ctx.lineTo(hx, hy + gl); ctx.stroke();
  }

  // Feathered bottom-only orbital hairline glow (fades transparent at both edges)
  const seam = ctx.createLinearGradient(inset, bottomY - 0.5, inset + lensW, bottomY - 0.5);
  seam.addColorStop(0, `rgba(${main},0)`);
  seam.addColorStop(0.22, `rgba(${main},${(0.32 + energy * 0.34).toFixed(3)})`);
  seam.addColorStop(0.5, `rgba(${sparkle},${(0.46 + energy * 0.4).toFixed(3)})`);
  seam.addColorStop(0.78, `rgba(${main},${(0.32 + energy * 0.34).toFixed(3)})`);
  seam.addColorStop(1, `rgba(${main},0)`);
  ctx.strokeStyle = seam; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(inset, bottomY - 0.6); ctx.lineTo(inset + lensW, bottomY - 0.6); ctx.stroke();
}

export function drawCyberpunkStage(
  ctx: CanvasRenderingContext2D, width: number, height: number, padX: number, state: StageVibesState, isDark: boolean, accentHex?: string,
): void {
  const { inset, lensW, lensH, lensY } = lensGeom(width, height, padX);
  const energy = Math.max(0, Math.min(1, state.energy));
  const bottomY = lensY + lensH;
  const horizonY = lensY + Math.round(lensH * 0.38);
  const { cpMain: main, cpAlt: alt, cpWash: wash } = resolveVibePalette(accentHex, isDark);

  // Subtle bottom-anchored synthwave atmospheric wash (0 at top -> 0.15..0.20 at bottom seam, borderless)
  drawBottomFeatheredWash(ctx, inset, lensY, lensW, lensH, wash, 0.14 + energy * 0.06);

  // Perspective synthwave grid rays (feathered toward edges, zero bounding box)
  const vpX = inset + lensW * 0.5;
  ctx.lineWidth = 0.85;
  for (let i = 1; i < 14; i++) {
    const t = i / 14;
    const edgeMask = Math.sin(t * Math.PI);
    const bx = inset + t * lensW;
    ctx.strokeStyle = `rgba(${main},${((0.18 + energy * 0.18) * edgeMask).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(vpX + (bx - vpX) * 0.32, horizonY); ctx.lineTo(bx, bottomY); ctx.stroke();
  }
  const scroll = (state.phase * 0.14) % 1;
  for (let r = 0; r < 4; r++) {
    const u = (r + scroll) / 4;
    const y = horizonY + u * u * (bottomY - horizonY);
    const rowA = (0.14 + u * 0.24) * (1 + energy * 0.4);
    const rowG = ctx.createLinearGradient(inset, y, inset + lensW, y);
    rowG.addColorStop(0, `rgba(${alt},0)`);
    rowG.addColorStop(0.18, `rgba(${alt},${rowA.toFixed(3)})`);
    rowG.addColorStop(0.82, `rgba(${alt},${rowA.toFixed(3)})`);
    rowG.addColorStop(1, `rgba(${alt},0)`);
    ctx.strokeStyle = rowG;
    ctx.beginPath(); ctx.moveTo(inset, y); ctx.lineTo(inset + lensW, y); ctx.stroke();
  }

  // Holographic horizon laser scanline fading cleanly to transparent at both ends
  const laser = ctx.createLinearGradient(inset, horizonY, inset + lensW, horizonY);
  laser.addColorStop(0, `rgba(${main},0)`);
  laser.addColorStop(0.18, `rgba(${main},${(0.34 + energy * 0.26).toFixed(3)})`);
  laser.addColorStop(0.5, `rgba(${alt},${(0.62 + energy * 0.34).toFixed(3)})`);
  laser.addColorStop(0.82, `rgba(${main},${(0.34 + energy * 0.26).toFixed(3)})`);
  laser.addColorStop(1, `rgba(${main},0)`);
  ctx.strokeStyle = laser; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(inset, horizonY); ctx.lineTo(inset + lensW, horizonY); ctx.stroke();

  // Keystroke cyber holo-pillar surges + racing scan beam + micro-glitch pulse
  for (let i = 0; i < state.bursts.length; i++) {
    const b = state.bursts[i];
    const fade = Math.max(0, 1 - b.age);
    const bx = inset + b.xRatio * lensW;
    const pH = lensH * (0.48 + b.intensity * 0.48) * Math.sin(Math.min(1, b.age * 1.4) * Math.PI * 0.5) * fade;
    const pW = 3.2 + b.intensity * 3.0;
    const rgb = b.accentAlt ? alt : main;
    const pg = ctx.createLinearGradient(bx, bottomY, bx, bottomY - pH - 2);
    pg.addColorStop(0, `rgba(${rgb},${(fade * 0.88).toFixed(3)})`);
    pg.addColorStop(0.55, `rgba(${rgb},${(fade * 0.48).toFixed(3)})`);
    pg.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = pg; ctx.fillRect(bx - pW * 0.5, bottomY - pH, pW, pH);
    ctx.fillStyle = isDark ? `rgba(255,255,255,${(fade * 0.9).toFixed(3)})` : `rgba(${rgb},${(fade * 0.92).toFixed(3)})`;
    ctx.fillRect(bx - 0.65, bottomY - pH * 0.88, 1.3, pH * 0.88);
  }
  if (state.scanAlpha > 0.01) {
    const sx = inset + state.scanX * lensW;
    const tr = ctx.createLinearGradient(sx - 24, lensY, sx + 2, lensY);
    tr.addColorStop(0, `rgba(${main},0)`);
    tr.addColorStop(0.75, `rgba(${main},${(state.scanAlpha * 0.36).toFixed(3)})`);
    tr.addColorStop(1, isDark ? `rgba(255,255,255,${(state.scanAlpha * 0.88).toFixed(3)})` : `rgba(${main},${(state.scanAlpha * 0.92).toFixed(3)})`);
    ctx.fillStyle = tr; ctx.fillRect(Math.max(inset, sx - 24), lensY + 3, 26, lensH - 3);
  }
  if (state.glitchAmt > 0.03) {
    const gy = lensY + 4 + ((state.phase * 13) % Math.max(6, lensH - 8));
    const ga = (state.glitchAmt * 0.54).toFixed(3);
    ctx.fillStyle = `rgba(${alt},${ga})`; ctx.fillRect(inset + lensW * 0.14 - 2, gy, lensW * 0.28, 1.5);
    ctx.fillStyle = `rgba(${main},${ga})`; ctx.fillRect(inset + lensW * 0.56 + 2, gy + 2, lensW * 0.26, 1.5);
  }

  // Feathered bottom-only neon hairline glow (fades transparent at both edges)
  const seam = ctx.createLinearGradient(inset, bottomY - 0.5, inset + lensW, bottomY - 0.5);
  seam.addColorStop(0, `rgba(${main},0)`);
  seam.addColorStop(0.2, `rgba(${main},${(0.36 + energy * 0.34).toFixed(3)})`);
  seam.addColorStop(0.5, `rgba(${alt},${(0.42 + energy * 0.38).toFixed(3)})`);
  seam.addColorStop(0.8, `rgba(${main},${(0.36 + energy * 0.34).toFixed(3)})`);
  seam.addColorStop(1, `rgba(${main},0)`);
  ctx.strokeStyle = seam; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(inset, bottomY - 0.6); ctx.lineTo(inset + lensW, bottomY - 0.6); ctx.stroke();
}
