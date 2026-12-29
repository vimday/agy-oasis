/**
 * Starling Murmuration (`murmur`) — Transparent 56px Calligraphy Flock & Wind-Ribbon Solver.
 * 28 swept-wing calligraphy swifts with 4-point silk wakes driven by an O(N) Boids + curl-wind
 * solver (zero per-frame allocations in draw). Keystrokes lift thermal updrafts; clicks plant
 * wind-chime vortex perches; AI working glides along a smooth Lissajous wind current. Borderless.
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, pushCap, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

const BIRDS = 28;
const TRAIL = 4;
const BINS = 12;

interface Thermal { x: number; y: number; age: number; maxAge: number; strength: number; }
interface Vortex { x: number; y: number; age: number; maxAge: number; }

export class MurmurStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private phase = 0;
  private energy = 0;
  private braid = 0;
  private headwind = 0;
  private goldFlare = 0;
  private readonly bx = new Float32Array(BIRDS);
  private readonly by = new Float32Array(BIRDS);
  private readonly bvx = new Float32Array(BIRDS);
  private readonly bvy = new Float32Array(BIRDS);
  private readonly bBank = new Float32Array(BIRDS);
  private readonly bWing = new Float32Array(BIRDS);
  private readonly bDepth = new Float32Array(BIRDS);
  private readonly tx = new Float32Array(BIRDS * TRAIL);
  private readonly ty = new Float32Array(BIRDS * TRAIL);
  private readonly binN = new Float32Array(BINS);
  private readonly binX = new Float32Array(BINS);
  private readonly binY = new Float32Array(BINS);
  private readonly thermals: Thermal[] = [];
  private readonly vortices: Vortex[] = [];

  constructor() { this.seedPoisedArc(); }

  private seedPoisedArc(): void {
    for (let i = 0; i < BIRDS; i++) {
      const f = i / (BIRDS - 1), depth = 0.56 + ((i * 7) % 10) * 0.05;
      const x = 0.12 + f * 0.76, y = 0.50 + Math.sin(f * Math.PI * 2.15 - 0.5) * 0.19 + (depth - 0.8) * 0.16;
      const vx = 0.16 + depth * 0.06, vy = Math.cos(f * Math.PI * 2.15 - 0.5) * 0.08;
      this.bx[i] = x; this.by[i] = y; this.bvx[i] = vx; this.bvy[i] = vy;
      this.bBank[i] = 0; this.bWing[i] = i * 0.55; this.bDepth[i] = depth;
      for (let t = 0; t < TRAIL; t++) {
        this.tx[i * TRAIL + t] = x - vx * t * 0.045;
        this.ty[i * TRAIL + t] = y - vy * t * 0.045;
      }
    }
  }

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) { this.aiTag = inferLanternTag(orbMode); this.energy = Math.max(this.energy, 0.34); }
    else if (!this.thermals.length && !this.vortices.length) this.aiTag = '';
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.06, Math.min(0.94, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    this.energy = Math.min(1, Math.max(this.energy, 0.4 + intensity * 0.54));

    if (evt.special === 'backspace') {
      this.headwind = 1;
      for (let i = 0; i < BIRDS; i++) {
        this.bvx[i]! -= 0.18 + (i % 3) * 0.04;
        this.bBank[i] = Math.min(1, this.bBank[i]! + 0.55);
      }
      return;
    }
    if (evt.special === 'space') {
      for (let i = 0; i < BIRDS; i++) {
        this.bvy[i]! -= 0.22 * this.bDepth[i]!;
        this.bBank[i] = Math.min(1, this.bBank[i]! + 0.35);
      }
      pushCap(this.thermals, 6, { x: 0.5, y: 0.34, age: 0, maxAge: 0.95, strength: 1.1 });
      return;
    }
    if (isSend) {
      this.braid = 1;
      pushCap(this.thermals, 6, { x: 0.78, y: 0.42, age: 0, maxAge: 1.25, strength: 1.45 });
      return;
    }
    const pitchY = typeof evt.midi === 'number'
      ? Math.max(0.18, Math.min(0.80, 0.80 - ((evt.midi - 48) / 36) * 0.58))
      : 0.34 + ((Math.round(xr * 23) % 5) * 0.08);
    pushCap(this.thermals, 6, { x: xr, y: pitchY, age: 0, maxAge: 1.15, strength: 0.9 + intensity * 0.65 });
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.08, Math.min(0.92, xRatio));
    this.energy = Math.min(1, this.energy + 0.64);
    pushCap(this.vortices, 3, { x: xr, y: 0.48, age: 0, maxAge: 1.85 });
    const midi = PENTATONIC_CLICK_MIDI[Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length))]!;
    return { action: 'vortex', xRatio: xr, midi, bonusMidi: midi + 14 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption);
    this.energy = Math.min(1, this.energy + 0.48);
    if (mood === 'happy' || mood === 'done') { this.goldFlare = 1; this.braid = 0.85; }
    else if (mood === 'error') this.headwind = 0.85;
    else pushCap(this.thermals, 6, { x: 0.52, y: 0.42, age: 0, maxAge: 1.0, strength: 1.0 });
  }

  step(dtMs: number): number {
    const dt = Math.min(0.05, Math.max(0.008, dtMs / 1000));
    this.phase += dt * (this.aiWorking ? 1.55 : 0.75 + this.energy * 1.45);
    this.energy = Math.max(this.aiWorking ? 0.34 : 0, this.energy * Math.pow(0.18, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;
    this.braid = Math.max(0, this.braid - dt * 0.95);
    this.headwind = Math.max(0, this.headwind - dt * 2.2);
    this.goldFlare = Math.max(0, this.goldFlare - dt * 0.85);

    // Pass 1 (O(N)): global centroid, mean velocity & 12-bin horizontal density
    this.binN.fill(0); this.binX.fill(0); this.binY.fill(0);
    let cx = 0, cy = 0, avx = 0, avy = 0;
    for (let i = 0; i < BIRDS; i++) {
      const x = this.bx[i]!, y = this.by[i]!;
      cx += x; cy += y; avx += this.bvx[i]!; avy += this.bvy[i]!;
      const b = Math.max(0, Math.min(BINS - 1, (x * BINS) | 0));
      this.binN[b]! += 1; this.binX[b]! += x; this.binY[b]! += y;
    }
    cx /= BIRDS; cy /= BIRDS; avx /= BIRDS; avy /= BIRDS;
    const lissX = 0.5 + Math.sin(this.phase * 0.85) * 0.35, lissY = 0.48 + Math.sin(this.phase * 1.7) * 0.24;

    // Pass 2 (O(N)): cohesion + alignment + soft local separation + curl wind + attractors
    for (let i = 0; i < BIRDS; i++) {
      const x = this.bx[i]!, y = this.by[i]!;
      let vx = this.bvx[i]!, vy = this.bvy[i]!;
      const oldHeading = Math.atan2(vy, vx);
      let ax = (cx - x) * 0.95 + (avx - vx) * 1.65;
      let ay = (cy - y) * 1.15 + (avy - vy) * 1.65;

      const b = Math.max(0, Math.min(BINS - 1, (x * BINS) | 0)), bn = this.binN[b]!;
      if (bn > 1) {
        const sdx = x - (this.binX[b]! - x) / (bn - 1), sdy = y - (this.binY[b]! - y) / (bn - 1);
        const sd2 = Math.max(0.0012, sdx * sdx + sdy * sdy);
        if (sd2 < 0.014) { ax += (sdx / sd2) * 0.0038; ay += (sdy / sd2) * 0.0055; }
      }
      const peer = (i + 1) % BIRDS, pdx = x - this.bx[peer]!, pdy = y - this.by[peer]!;
      const pd2 = Math.max(0.0008, pdx * pdx + pdy * pdy);
      if (pd2 < 0.005) { ax += (pdx / pd2) * 0.0022; ay += (pdy / pd2) * 0.0034; }

      ax += Math.sin(y * 5.8 + this.phase * 1.1) * 0.22 - this.headwind * 0.55;
      ay += Math.cos(x * 7.2 - this.phase * 0.9) * 0.28;
      if (this.aiWorking) { ax += (lissX - x) * 1.25; ay += (lissY - y) * 1.55; }
      if (this.braid > 0.05) {
        const tgtY = 0.5 + ((i & 1) === 0 ? 1 : -1) * Math.sin(this.braid * Math.PI) * 0.28;
        ax += 0.42 * this.braid; ay += (tgtY - y) * 3.4 * this.braid;
      }
      for (let t = 0; t < this.thermals.length; t++) {
        const th = this.thermals[t]!, w = (1 - th.age / th.maxAge) * th.strength;
        ax += (th.x - x) * 2.2 * w; ay += (th.y - y) * 2.8 * w - 0.18 * w;
      }
      for (let v = 0; v < this.vortices.length; v++) {
        const vn = this.vortices[v]!, w = 1 - vn.age / vn.maxAge, dx = vn.x - x, dy = vn.y - y;
        ax += (dx * 2.6 - dy * 1.8) * w; ay += (dy * 3.0 + dx * 2.2) * w;
      }
      if (x < 0.08) ax += (0.08 - x) * 9.5; else if (x > 0.92) ax -= (x - 0.92) * 9.5;
      if (y < 0.14) ay += (0.14 - y) * 11.0; else if (y > 0.86) ay -= (y - 0.86) * 11.0;

      vx += ax * dt; vy += ay * dt;
      const spd = Math.hypot(vx, vy), minSpd = 0.14 + this.energy * 0.08, maxSpd = 0.34 + this.energy * 0.26;
      if (spd > maxSpd) { vx = (vx / spd) * maxSpd; vy = (vy / spd) * maxSpd; }
      else if (spd < minSpd && spd > 1e-4) { vx = (vx / spd) * minSpd; vy = (vy / spd) * minSpd; }

      let dH = Math.atan2(vy, vx) - oldHeading;
      if (dH > Math.PI) dH -= Math.PI * 2;
      if (dH < -Math.PI) dH += Math.PI * 2;
      this.bBank[i] = Math.min(1, Math.max(this.bBank[i]! * Math.pow(0.08, dt), Math.abs(dH) * 2.6));
      this.bWing[i]! += dt * (7.5 + spd * 18);

      const nx = Math.max(0.03, Math.min(0.97, x + vx * dt)), ny = Math.max(0.08, Math.min(0.92, y + vy * dt));
      const base = i * TRAIL;
      this.tx[base + 3] = this.tx[base + 2]!; this.ty[base + 3] = this.ty[base + 2]!;
      this.tx[base + 2] = this.tx[base + 1]!; this.ty[base + 2] = this.ty[base + 1]!;
      this.tx[base + 1] = this.tx[base]!; this.ty[base + 1] = this.ty[base]!;
      this.tx[base] = nx; this.ty[base] = ny;
      this.bx[i] = nx; this.by[i] = ny; this.bvx[i] = vx; this.bvy[i] = vy;
    }

    for (let i = this.thermals.length - 1; i >= 0; i--) {
      if ((this.thermals[i]!.age += dt) >= this.thermals[i]!.maxAge) this.thermals.splice(i, 1);
    }
    for (let i = this.vortices.length - 1; i >= 0; i--) {
      if ((this.vortices[i]!.age += dt) >= this.vortices[i]!.maxAge) this.vortices.splice(i, 1);
    }
    return Math.max(this.energy, this.braid, this.headwind, this.goldFlare, this.thermals.length ? 0.34 : 0, this.vortices.length ? 0.34 : 0);
  }

  reset(): void {
    this.energy = 0; this.braid = 0; this.headwind = 0; this.goldFlare = 0;
    this.thermals.length = 0; this.vortices.length = 0;
    this.seedPoisedArc();
    if (!this.aiWorking) this.aiTag = '';
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2);
    const pal = resolveMelodyHopPalette(isDark, accentHex);
    const gx = (nx: number) => padX + nx * uw, gy = (ny: number) => ny * h;

    // 1. Subtle fluid wind-ribbons (zero allocation)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ribA = (isDark ? 0.14 : 0.16) + this.energy * 0.18;
    for (let r = 0; r < 2; r++) {
      ctx.strokeStyle = rgba(r === 0 ? pal.accent : pal.harmony, ribA);
      ctx.lineWidth = r === 0 ? 0.9 : 0.7;
      ctx.beginPath();
      for (let s = 0; s <= 24; s++) {
        const f = s / 24, rx = padX + f * uw;
        const ry = h * (0.48 + r * 0.14) + Math.sin(f * Math.PI * 2.6 + this.phase * (0.9 + r * 0.35) + r * 1.4) * (7.5 + this.energy * 6);
        if (s === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
      }
      ctx.stroke();
    }

    // 2. Pointer wind-chime vortex perches
    for (let v = 0; v < this.vortices.length; v++) {
      const vt = this.vortices[v]!, t = vt.age / vt.maxAge, a = Math.min(1, (1 - t) * 1.4);
      const vx = gx(vt.x), vy = gy(vt.y);
      ctx.strokeStyle = rgba(pal.warm, a * 0.65); ctx.lineWidth = 0.95;
      ctx.beginPath(); ctx.arc(vx, vy, 4 + t * 18, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(pal.harmony, a * 0.42); ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.arc(vx, vy, 2 + t * 11, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = rgba(pal.specular, a * 0.88);
      ctx.beginPath(); ctx.arc(vx, vy, 1.7, 0, Math.PI * 2); ctx.fill();
    }

    // 3. 28 calligraphy swifts (tapered silk wakes + graceful curved swept wings)
    const ink = isDark ? pal.specular : '86,98,120';
    for (let i = 0; i < BIRDS; i++) {
      const depth = this.bDepth[i]!, bank = Math.max(this.bBank[i]!, this.goldFlare * 0.85), base = i * TRAIL;
      const x0 = gx(this.tx[base]!), y0 = gy(this.ty[base]!);
      const x1 = gx(this.tx[base + 1]!), y1 = gy(this.ty[base + 1]!);
      const x2 = gx(this.tx[base + 2]!), y2 = gy(this.ty[base + 2]!);
      const x3 = gx(this.tx[base + 3]!), y3 = gy(this.ty[base + 3]!);

      const wakeCol = bank > 0.36 ? pal.warm : (i & 1) === 0 ? pal.accent : pal.harmony;
      const wakeA = (isDark ? 0.16 + bank * 0.34 : 0.14 + bank * 0.24) * depth;
      ctx.strokeStyle = rgba(wakeCol, wakeA);
      ctx.lineWidth = (isDark ? 0.74 : 0.64) * depth;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = rgba(wakeCol, wakeA * 0.45);
      ctx.lineWidth = 0.42 * depth;
      ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke();

      const vx = this.bvx[i]!, vy = this.bvy[i]!, inv = 1 / Math.max(0.001, Math.hypot(vx, vy));
      const fx = vx * inv, fy = vy * inv, px = -fy, py = fx;
      const beat = Math.sin(this.bWing[i]!);
      const span = (4.4 + depth * 2.5) * (0.76 + 0.24 * Math.cos(this.bWing[i]!));
      const sweep = 3.2 + depth * 1.4 + beat * 0.8, dih = beat * 1.4 * depth;
      const wingCol = this.goldFlare > 0.22 || bank > 0.48
        ? pal.warm : bank > 0.24 ? pal.harmony : (i % 3 === 0 ? pal.accent : ink);
      const wingAlpha = isDark
        ? Math.min(0.95, 0.58 + depth * 0.36)
        : Math.min(0.76, 0.36 + depth * 0.32 + bank * 0.14);
      const tipX1 = x0 - fx * sweep + px * span, tipY1 = y0 - fy * sweep + py * span - dih;
      const midX1 = x0 - fx * (sweep * 0.22) + px * (span * 0.54), midY1 = y0 - fy * (sweep * 0.22) + py * (span * 0.54) - dih * 0.42;
      const beakX = x0 + fx * (1.85 * depth), beakY = y0 + fy * (1.85 * depth);
      const midX2 = x0 - fx * (sweep * 0.22) - px * (span * 0.54), midY2 = y0 - fy * (sweep * 0.22) - py * (span * 0.54) - dih * 0.42;
      const tipX2 = x0 - fx * sweep - px * span, tipY2 = y0 - fy * sweep - py * span - dih;

      ctx.strokeStyle = rgba(wingCol, wingAlpha);
      ctx.lineWidth = isDark ? 1.05 + depth * 0.42 : 0.78 + depth * 0.34;
      ctx.beginPath();
      ctx.moveTo(tipX1, tipY1);
      ctx.quadraticCurveTo(midX1, midY1, beakX, beakY);
      ctx.quadraticCurveTo(midX2, midY2, tipX2, tipY2);
      ctx.stroke();

      if (!isDark) {
        ctx.strokeStyle = rgba(pal.accent, wingAlpha * 0.48);
        ctx.lineWidth = 0.52 * depth;
        ctx.beginPath();
        ctx.moveTo(x0 - fx * (1.8 * depth), y0 - fy * (1.8 * depth));
        ctx.lineTo(beakX, beakY);
        ctx.stroke();
      }
    }

    if (uw >= 190 && this.aiTag) {
      ctx.save(); ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(pal.hud, 0.70);
      ctx.fillText(`MURMUR · ${this.aiTag}`, padX + uw, 8.5); ctx.restore();
    }
  }
}
