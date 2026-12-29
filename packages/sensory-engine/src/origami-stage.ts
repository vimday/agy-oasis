/**
 * Kinetic Origami (`origami`) — Transparent 56px 3D-Shaded Miura-Ori Tessellation Ribbon.
 * 16 hinged columns × 2 herringbone rows (32 facets) with real 3D facet normals cross(e1, e2)
 * and directional Lambertian shading (ndotl): warm porcelain paper in Light mode, anodized
 * titanium-obsidian with specular accent crease glints in Dark mode. Soft edge fade (0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

const COLS = 16, VERTS = COLS + 1, MAX_BLOOM = 3;
const LX = -0.44, LY = -0.58, LZ = 0.685; // Normalized directional gallery key light

function parseRgb(rgb: string, out: Float32Array, off: number): void {
  const p1 = rgb.indexOf(','), p2 = rgb.indexOf(',', p1 + 1);
  out[off] = Number(rgb.slice(0, p1)) || 128;
  out[off + 1] = Number(rgb.slice(p1 + 1, p2)) || 128;
  out[off + 2] = Number(rgb.slice(p2 + 1)) || 128;
}

export class OrigamiStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private phase = 0; private energy = 0; private snapWave = 0; private snapCursor = -1;
  private goldSweep = 0; private emberCrimp = 0; private bloomCursor = 0;
  private readonly fold = new Float32Array(VERTS); private readonly vel = new Float32Array(VERTS);
  private readonly sheen = new Float32Array(VERTS); private readonly vx = new Float32Array(3 * VERTS);
  private readonly vy = new Float32Array(3 * VERTS); private readonly vz = new Float32Array(3 * VERTS);
  private readonly sx = new Float32Array(3 * VERTS); private readonly sy = new Float32Array(3 * VERTS);
  private readonly bloomCol = new Float32Array(MAX_BLOOM);
  private readonly bloomAge = new Float32Array(MAX_BLOOM);
  private readonly rgbBuf = new Float32Array(9);

  constructor() { this.bloomAge.fill(9); }

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) { this.aiTag = inferLanternTag(orbMode); this.energy = Math.max(this.energy, 0.36); }
    else if (this.energy < 0.02) this.aiTag = '';
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.04, Math.min(0.96, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    this.energy = Math.min(1, Math.max(this.energy, 0.44 + intensity * 0.52));
    if (evt.special === 'space') {
      for (let i = 0; i < VERTS; i++) { this.vel[i] = this.vel[i]! - 2.35; this.sheen[i] = Math.max(this.sheen[i]!, 0.46); }
      return;
    }
    if (evt.special === 'backspace') {
      for (let i = COLS - 4; i < VERTS; i++) {
        const w = (i - (COLS - 5)) / 5;
        this.vel[i] = this.vel[i]! + 3.4 * w; this.sheen[i] = Math.max(this.sheen[i]!, 0.55 * w);
      }
      return;
    }
    if (isSend) {
      this.snapWave = 1; this.snapCursor = 0; this.vel[0] = this.vel[0]! + 4.8; this.sheen[0] = 1;
      return;
    }
    const k = Math.max(0, Math.min(COLS, Math.round(xr * COLS)));
    const dir = typeof evt.midi === 'number' && evt.midi % 2 === 1 ? -1 : 1;
    for (let d = -2; d <= 2; d++) {
      const j = k + d;
      if (j < 0 || j >= VERTS) continue;
      const w = Math.exp(-d * d * 0.52);
      this.vel[j] = this.vel[j]! + dir * (3.2 + intensity * 2.8) * w;
      this.sheen[j] = Math.min(1, Math.max(this.sheen[j]!, (0.72 + intensity * 0.28) * w));
    }
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.05, Math.min(0.95, xRatio));
    this.energy = Math.min(1, this.energy + 0.66);
    const k = Math.max(0, Math.min(COLS, Math.round(xr * COLS)));
    this.vel[k] = this.vel[k]! + 5.6; this.sheen[k] = 1;
    if (k > 0) { this.vel[k - 1] = this.vel[k - 1]! - 2.6; this.sheen[k - 1] = Math.max(this.sheen[k - 1]!, 0.78); }
    if (k < COLS) { this.vel[k + 1] = this.vel[k + 1]! - 2.6; this.sheen[k + 1] = Math.max(this.sheen[k + 1]!, 0.78); }
    const slot = this.bloomCursor++ % MAX_BLOOM;
    this.bloomCol[slot] = k; this.bloomAge[slot] = 0;
    const midi = PENTATONIC_CLICK_MIDI[Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length))]!;
    return { action: 'fold', xRatio: xr, midi, bonusMidi: midi + 5 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption); this.energy = Math.min(1, this.energy + 0.48);
    if (mood === 'happy' || mood === 'done') {
      this.goldSweep = 1;
      for (let i = 0; i < VERTS; i++) { this.vel[i] = this.vel[i]! - 2.8; this.sheen[i] = 0.92; }
    } else if (mood === 'error') {
      this.emberCrimp = 1;
      for (let i = 0; i < VERTS; i++) { this.vel[i] = this.vel[i]! + ((i & 1) === 0 ? 4.4 : -3.2); this.sheen[i] = 0.94; }
    } else {
      for (let i = 4; i <= 12; i++) { this.vel[i] = this.vel[i]! + 1.8 * Math.sin(((i - 4) / 8) * Math.PI); this.sheen[i] = 0.62; }
    }
  }

  step(dtMs: number): number {
    const dt = Math.min(0.05, Math.max(0.008, dtMs / 1000));
    this.phase += dt * (this.aiWorking ? 1.45 : 0.9 + this.energy * 0.7);
    this.energy = Math.max(this.aiWorking ? 0.36 : 0, this.energy * Math.pow(0.20, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;
    this.goldSweep = Math.max(0, this.goldSweep - dt * 0.95);
    this.emberCrimp = Math.max(0, this.emberCrimp - dt * 1.45);
    if (this.snapWave > 0) {
      this.snapWave = Math.max(0, this.snapWave - dt * 1.65);
      const lead = Math.min(COLS, Math.floor((1 - this.snapWave) * (VERTS + 1)));
      while (this.snapCursor < lead) {
        if (++this.snapCursor < VERTS) { this.vel[this.snapCursor] = this.vel[this.snapCursor]! + 4.8; this.sheen[this.snapCursor] = 1; }
      }
    }

    let bloomActive = false;
    for (let b = 0; b < MAX_BLOOM; b++) {
      if (this.bloomAge[b]! >= 0.95) continue;
      this.bloomAge[b] = this.bloomAge[b]! + dt;
      const dist = this.bloomAge[b]! * 16, fade = Math.max(0, 1 - this.bloomAge[b]! / 0.95);
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const idx = Math.round(this.bloomCol[b]! + sgn * dist);
        if (idx >= 0 && idx < VERTS) {
          this.vel[idx] = this.vel[idx]! + 2.1 * fade * dt * 22;
          this.sheen[idx] = Math.max(this.sheen[idx]!, 0.85 * fade);
        }
      }
      if (this.bloomAge[b]! < 0.95) bloomActive = true;
    }

    const damp = Math.pow(0.045, dt), sheenDamp = Math.pow(0.16, dt);
    let maxAct = 0;
    for (let i = 0; i < VERTS; i++) {
      const f = this.fold[i]!, target = this.aiWorking ? Math.sin(i * 0.56 - this.phase * 1.9) * 0.28 : 0;
      const left = i > 0 ? this.fold[i - 1]! : f, right = i < COLS ? this.fold[i + 1]! : f;
      const v = (this.vel[i]! + ((target - f) * 28 + (left + right - 2 * f) * 16) * dt) * damp;
      const nf = Math.max(-0.34, Math.min(0.68, f + v * dt));
      this.vel[i] = Math.abs(v) < 0.004 && !this.aiWorking ? 0 : v;
      this.fold[i] = Math.abs(nf) < 0.004 && !this.aiWorking ? 0 : nf;
      const ns = Math.max(this.aiWorking ? 0.22 + 0.16 * Math.abs(Math.sin(i * 0.56 - this.phase * 1.9)) : 0, this.sheen[i]! * sheenDamp);
      this.sheen[i] = ns < 0.008 && !this.aiWorking ? 0 : ns;
      const a = Math.abs(this.fold[i]!) + Math.abs(this.vel[i]!) * 0.18 + this.sheen[i]! * 0.4;
      if (a > maxAct) maxAct = a;
    }
    return Math.max(this.energy, maxAct, this.snapWave, this.goldSweep, this.emberCrimp, bloomActive ? 0.32 : 0);
  }

  reset(): void {
    this.energy = 0; this.snapWave = 0; this.snapCursor = -1; this.goldSweep = 0; this.emberCrimp = 0;
    this.fold.fill(0); this.vel.fill(0); this.sheen.fill(0); this.bloomAge.fill(9);
    if (!this.aiWorking) this.aiTag = '';
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2), scaleY = h / this.height;
    const pal = resolveMelodyHopPalette(isDark, accentHex), emberCol = isDark ? '248,113,92' : '202,64,46';
    parseRgb(pal.accent, this.rgbBuf, 0); parseRgb(pal.warm, this.rgbBuf, 3); parseRgb(emberCol, this.rgbBuf, 6);
    const tr = this.emberCrimp > 0.2 ? this.rgbBuf[6]! : this.goldSweep > 0.18 ? this.rgbBuf[3]! : this.rgbBuf[0]!;
    const tg = this.emberCrimp > 0.2 ? this.rgbBuf[7]! : this.goldSweep > 0.18 ? this.rgbBuf[4]! : this.rgbBuf[1]!;
    const tb = this.emberCrimp > 0.2 ? this.rgbBuf[8]! : this.goldSweep > 0.18 ? this.rgbBuf[5]! : this.rgbBuf[2]!;

    // 1. Build 3D Miura-Ori 3×17 vertex mesh with physical accordion contraction
    const baseDx = uw / COLS, midY = h * 0.51, rowH = 14.2 * scaleY, skewX = Math.min(8.5, baseDx * 0.24);
    let totalW = 0;
    for (let c = 0; c < COLS; c++) {
      const f = Math.max(0.08, Math.min(1.12, 0.44 + (this.fold[c]! + this.fold[c + 1]!) * 0.5));
      totalW += baseDx * (0.76 + 0.24 * Math.cos(f * 1.15));
    }
    let curX = padX + (uw - totalW) * 0.5;
    for (let i = 0; i < VERTS; i++) {
      const sgn = (i & 1) === 0 ? 1 : -1, f = Math.max(0.08, Math.min(1.12, 0.44 + this.fold[i]!));
      const dz = 13.5 * Math.sin(f), zigY = 2.6 * scaleY * (0.45 + 0.55 * Math.sin(f));
      const z0 = sgn * dz, z1 = sgn * dz + 2.2 * Math.sin(f), i0 = i, i1 = VERTS + i, i2 = VERTS * 2 + i;
      this.vx[i0] = curX;         this.vy[i0] = midY - rowH + sgn * zigY; this.vz[i0] = z0;
      this.vx[i1] = curX + skewX; this.vy[i1] = midY - sgn * zigY;        this.vz[i1] = z1;
      this.vx[i2] = curX;         this.vy[i2] = midY + rowH + sgn * zigY; this.vz[i2] = z0;
      this.sx[i0] = this.vx[i0]! + z0 * 0.08; this.sy[i0] = this.vy[i0]! - z0 * 0.22 * scaleY;
      this.sx[i1] = this.vx[i1]! + z1 * 0.08; this.sy[i1] = this.vy[i1]! - z1 * 0.22 * scaleY;
      this.sx[i2] = this.vx[i2]! + z0 * 0.08; this.sy[i2] = this.vy[i2]! - z0 * 0.22 * scaleY;
      if (i < COLS) {
        const fc = Math.max(0.08, Math.min(1.12, 0.44 + (this.fold[i]! + this.fold[i + 1]!) * 0.5));
        curX += baseDx * (0.76 + 0.24 * Math.cos(fc * 1.15));
      }
    }

    // 2. Render 32 Miura-Ori facets with real 3D cross(e1, e2) normals & Lambertian ndotl
    ctx.lineJoin = 'round';
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < COLS; c++) {
        const edgeA = Math.min(1, Math.sin(((c + 0.5) / COLS) * Math.PI) * 2.15);
        const a = r * VERTS + c, b = a + 1, d = (r + 1) * VERTS + c + 1, e = (r + 1) * VERTS + c;
        const e1x = this.vx[b]! - this.vx[a]!, e1y = this.vy[b]! - this.vy[a]!, e1z = this.vz[b]! - this.vz[a]!;
        const e2x = this.vx[e]! - this.vx[a]!, e2y = this.vy[e]! - this.vy[a]!, e2z = this.vz[e]! - this.vz[a]!;
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const ndotl = Math.max(0, Math.min(1, (nx * LX + ny * LY + nz * LZ) / Math.max(1e-5, Math.hypot(nx, ny, nz))));
        const sh = Math.max(this.sheen[c]!, this.sheen[c + 1]!, this.goldSweep * 0.7);
        const tint = Math.min(0.68, (isDark ? 0.14 : 0.08) + sh * (isDark ? 0.36 : 0.24) + ndotl * ndotl * ndotl * 0.09);
        const bR = isDark ? 22 + ndotl * 58 : 216 + ndotl * 38, bG = isDark ? 26 + ndotl * 64 : 211 + ndotl * 40, bB = isDark ? 36 + ndotl * 76 : 202 + ndotl * 44;
        const fr = Math.round(bR * (1 - tint) + tr * tint), fg = Math.round(bG * (1 - tint) + tg * tint), fb = Math.round(bB * (1 - tint) + tb * tint);
        ctx.fillStyle = `rgba(${fr},${fg},${fb},${(((isDark ? 0.64 : 0.56) + ndotl * 0.26) * edgeA).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(this.sx[a]!, this.sy[a]!); ctx.lineTo(this.sx[b]!, this.sy[b]!);
        ctx.lineTo(this.sx[d]!, this.sy[d]!); ctx.lineTo(this.sx[e]!, this.sy[e]!); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(isDark ? pal.staff : '124,116,104', (isDark ? 0.16 : 0.18) * edgeA);
        ctx.lineWidth = 0.55; ctx.stroke();
      }
    }

    // 3. Specular mountain-crease strokes & luminous central ridge thread
    ctx.lineCap = 'round';
    for (let i = 0; i < VERTS; i += 2) {
      const edgeA = Math.min(1, Math.sin((i / COLS) * Math.PI) * 2.2);
      if (edgeA < 0.08) continue;
      const sh = Math.max(this.sheen[i]!, this.goldSweep * 0.75);
      const col = this.emberCrimp > 0.25 ? emberCol : (this.goldSweep > 0.18 || sh > 0.55) ? pal.warm : pal.accent;
      ctx.strokeStyle = rgba(col, ((isDark ? 0.34 : 0.28) + sh * 0.58) * edgeA); ctx.lineWidth = 0.8 + sh * 0.7;
      ctx.beginPath(); ctx.moveTo(this.sx[i]!, this.sy[i]!); ctx.lineTo(this.sx[VERTS + i]!, this.sy[VERTS + i]!);
      ctx.lineTo(this.sx[VERTS * 2 + i]!, this.sy[VERTS * 2 + i]!); ctx.stroke();
    }
    const ridgeBoost = Math.max(this.goldSweep, this.snapWave * 0.85, this.aiWorking ? 0.65 : 0);
    const ridgeCol = this.emberCrimp > 0.2 ? emberCol : this.goldSweep > 0.15 ? pal.warm : pal.accent;
    const rg = ctx.createLinearGradient(padX, 0, padX + uw, 0), rA = (isDark ? 0.26 : 0.24) + ridgeBoost * 0.56;
    rg.addColorStop(0, rgba(ridgeCol, 0)); rg.addColorStop(0.16, rgba(ridgeCol, rA));
    rg.addColorStop(0.5, rgba(ridgeBoost > 0.3 ? pal.specular : pal.harmony, Math.min(0.95, rA * 1.2)));
    rg.addColorStop(0.84, rgba(ridgeCol, rA)); rg.addColorStop(1, rgba(ridgeCol, 0));
    ctx.strokeStyle = rg; ctx.lineWidth = 0.85 + ridgeBoost * 0.65;
    ctx.beginPath();
    for (let i = 0; i < VERTS; i++) { const idx = VERTS + i; if (i === 0) ctx.moveTo(this.sx[idx]!, this.sy[idx]!); else ctx.lineTo(this.sx[idx]!, this.sy[idx]!); }
    ctx.stroke();

    if (uw >= 190 && this.aiTag) {
      ctx.save(); ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(pal.hud, 0.72);
      ctx.fillText(`ORIGAMI · ${this.aiTag}`, padX + uw, 8.5); ctx.restore();
    }
  }
}
