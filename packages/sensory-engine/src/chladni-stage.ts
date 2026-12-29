/**
 * Chladni Sand (`chladni`) — Transparent 56px 2D Acoustic Cymatics & Nodal Standing Waves.
 * 160 crystalline mineral grains steered by the analytical gradient ∇F of standing-wave
 * eigenmodes F(x,y;n,m) = cos(nπx)cos(mπy) - cos(mπx)cos(nπy) over edge-faded nodal contours.
 * Typing excites eigenmodes & acoustic scatter; clicks bow an interference antinode; AI working
 * smoothly crossfades adjacent modes like a breathing geometric river. Borderless (0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

const N = 160, GX = 36, GY = 10, MAX_HALO = 3, PI = Math.PI;
const MODES: readonly (readonly [number, number])[] = [[3, 1], [4, 1], [5, 1], [5, 2], [6, 1], [6, 2], [7, 2], [4, 2]];

export class ChladniStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private energy = 0; private phase = 0; private modeA = 0; private modeB = 0;
  private mix = 0; private polarity = 1; private meridianSweep = 0; private mandalaGlow = 0;
  private goldFlash = 0; private emberFlash = 0; private seq = 0; private haloCursor = 0;
  private fVal = 0; private fGx = 0; private fGy = 0;
  private readonly px = new Float32Array(N); private readonly py = new Float32Array(N);
  private readonly vx = new Float32Array(N); private readonly vy = new Float32Array(N);
  private readonly heat = new Float32Array(N); private readonly grid = new Float32Array(GX * GY);
  private readonly cnx = new Float32Array(GX); private readonly cmx = new Float32Array(GX);
  private readonly cny = new Float32Array(GY); private readonly cmy = new Float32Array(GY);
  private readonly haloX = new Float32Array(MAX_HALO);
  private readonly haloAge = new Float32Array(MAX_HALO);
  private readonly haloMax = new Float32Array(MAX_HALO);

  constructor() { this.seedCrystallized(); }

  private evalMode(x: number, y: number, idx: number, weight: number): void {
    const [n, m] = MODES[idx]!, np = n * PI, mp = m * PI, p = weight * this.polarity;
    const nx = np * x, mx = mp * x, ny = np * y, my = mp * y;
    const cnx = Math.cos(nx), smx = Math.sin(mx), cmx = Math.cos(mx), snx = Math.sin(nx);
    const cmy = Math.cos(my), sny = Math.sin(ny), cny = Math.cos(ny), smy = Math.sin(my);
    this.fVal += p * (cnx * cmy - cmx * cny);
    this.fGx += p * (-np * snx * cmy + mp * smx * cny);
    this.fGy += p * (-mp * cnx * smy + np * cmx * sny);
  }

  private evalField(x: number, y: number): void {
    this.fVal = 0; this.fGx = 0; this.fGy = 0;
    if (this.mix <= 0.001 || this.modeA === this.modeB) this.evalMode(x, y, this.modeA, 1);
    else if (this.mix >= 0.999) this.evalMode(x, y, this.modeB, 1);
    else { this.evalMode(x, y, this.modeA, 1 - this.mix); this.evalMode(x, y, this.modeB, this.mix); }
  }

  private seedCrystallized(): void {
    this.modeA = 0; this.modeB = 0; this.mix = 0; this.polarity = 1;
    this.vx.fill(0); this.vy.fill(0); this.heat.fill(0); this.haloAge.fill(9); this.haloMax.fill(1);
    for (let i = 0; i < N; i++) {
      let x = 0.05 + ((i + 0.5) / N) * 0.90, y = 0.09 + ((i * 0.61803398875) % 1) * 0.82;
      for (let it = 0; it < 28; it++) {
        this.evalField(x, y);
        const step = 0.042 / (Math.hypot(this.fGx, this.fGy) + 0.55);
        x = Math.max(0.04, Math.min(0.96, x - this.fVal * this.fGx * step));
        y = Math.max(0.08, Math.min(0.92, y - this.fVal * this.fGy * step));
      }
      this.px[i] = x; this.py[i] = y;
    }
  }

  private selectMode(nextIdx: number): void {
    const idx = ((nextIdx % MODES.length) + MODES.length) % MODES.length;
    if (idx === this.modeB && this.mix > 0.8) return;
    this.modeA = this.mix > 0.5 ? this.modeB : this.modeA;
    this.modeB = idx; this.mix = this.modeA === this.modeB ? 1 : 0.15;
  }

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) {
      this.aiTag = inferLanternTag(orbMode); this.energy = Math.max(this.energy, 0.36);
      if (this.modeA === this.modeB) this.modeB = (this.modeA + 1) % MODES.length;
    } else if (this.energy < 0.02) this.aiTag = '';
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.06, Math.min(0.94, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    this.energy = Math.min(1, Math.max(this.energy, 0.44 + intensity * 0.52));
    if (evt.special === 'space') {
      this.meridianSweep = 1;
      for (let i = 0; i < N; i++) { this.vy[i] = this.vy[i]! + (0.5 - this.py[i]!) * 2.8; this.heat[i] = Math.max(this.heat[i]!, 0.52); }
      return;
    }
    if (evt.special === 'backspace') {
      this.polarity = -this.polarity;
      for (let i = 0; i < N; i++) {
        this.vx[i] = -this.vx[i]! * 0.45 + (this.px[i]! >= xr ? -0.18 : 0.18); this.heat[i] = Math.max(this.heat[i]!, 0.45);
      }
      return;
    }
    if (isSend) {
      this.selectMode(6); this.mandalaGlow = 1;
      for (let i = 0; i < N; i++) {
        const a = i * 2.39996;
        this.vx[i] = this.vx[i]! + Math.cos(a) * 0.46; this.vy[i] = this.vy[i]! + Math.sin(a) * 0.85; this.heat[i] = 0.96;
      }
      return;
    }
    this.selectMode(typeof evt.midi === 'number' ? Math.abs(Math.round(evt.midi)) % MODES.length : this.seq++ % MODES.length);
    for (let i = 0; i < N; i++) {
      const dx = this.px[i]! - xr, dy = this.py[i]! - 0.5, d2 = dx * dx + dy * dy * 0.35;
      if (d2 >= 0.068) continue;
      const push = (1 - d2 / 0.068) * (0.42 + intensity * 0.48), a = i * 1.9 + xr * 9;
      this.vx[i] = this.vx[i]! + Math.cos(a) * push * 0.65; this.vy[i] = this.vy[i]! + Math.sin(a) * push * 1.25;
      this.heat[i] = Math.min(1, Math.max(this.heat[i]!, 0.45 + push));
    }
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.06, Math.min(0.94, xRatio));
    this.energy = Math.min(1, this.energy + 0.66);
    this.selectMode((this.modeB + 1) % MODES.length);
    const slot = this.haloCursor++ % MAX_HALO;
    this.haloX[slot] = xr; this.haloAge[slot] = 0; this.haloMax[slot] = 1.35;
    for (let i = 0; i < N; i++) {
      const dx = this.px[i]! - xr, dy = this.py[i]! - 0.5, dist = Math.max(0.02, Math.hypot(dx, dy * 0.55));
      if (dist >= 0.28) continue;
      const rep = (1 - dist / 0.28) * 0.82;
      this.vx[i] = this.vx[i]! + (dx / dist) * rep * 0.65; this.vy[i] = this.vy[i]! + (dy / dist) * rep * 1.25;
      this.heat[i] = Math.min(1, Math.max(this.heat[i]!, 0.62 + rep * 0.5));
    }
    const midi = PENTATONIC_CLICK_MIDI[Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length))]!;
    return { action: 'resonate', xRatio: xr, midi, bonusMidi: midi + 7 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption); this.energy = Math.min(1, this.energy + 0.5);
    if (mood === 'happy' || mood === 'done') {
      this.selectMode(3); this.goldFlash = 1;
      for (let i = 0; i < N; i++) this.heat[i] = 0.92;
    } else if (mood === 'error') {
      this.emberFlash = 1;
      for (let i = 0; i < N; i++) {
        this.vx[i] = this.vx[i]! + ((i & 1) === 0 ? 0.36 : -0.36);
        this.vy[i] = this.vy[i]! + (((i * 7) % 5) - 2) * 0.24; this.heat[i] = 0.95;
      }
    } else {
      this.selectMode((this.modeB + 1) % MODES.length);
      for (let i = 0; i < N; i += 2) this.heat[i] = Math.max(this.heat[i]!, 0.58);
    }
  }

  step(dtMs: number): number {
    const dt = Math.min(0.05, Math.max(0.008, dtMs / 1000));
    this.phase += dt * (this.aiWorking ? 1.1 : 0.7 + this.energy * 1.1);
    this.energy = Math.max(this.aiWorking ? 0.36 : 0, this.energy * Math.pow(0.20, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;
    this.meridianSweep = Math.max(0, this.meridianSweep - dt * 1.4); this.mandalaGlow = Math.max(0, this.mandalaGlow - dt * 0.95);
    this.goldFlash = Math.max(0, this.goldFlash - dt * 0.9); this.emberFlash = Math.max(0, this.emberFlash - dt * 1.45);
    if (this.aiWorking) {
      this.mix += dt * 0.38;
      if (this.mix >= 1) { this.modeA = this.modeB; this.modeB = (this.modeB + 1) % MODES.length; this.mix -= 1; }
    } else if (this.modeA !== this.modeB) {
      this.mix = Math.min(1, this.mix + dt * 2.4);
      if (this.mix >= 0.999) { this.modeA = this.modeB; this.mix = 0; }
    }

    let haloActive = false;
    for (let h = 0; h < MAX_HALO; h++) {
      if (this.haloAge[h]! < this.haloMax[h]! && (this.haloAge[h] = this.haloAge[h]! + dt) < this.haloMax[h]!) haloActive = true;
    }
    const damp = Math.pow(0.055, dt), heatDamp = Math.pow(0.16, dt), kPull = 1.95 + this.goldFlash * 1.6;
    let maxVel = 0;
    for (let i = 0; i < N; i++) {
      let x = this.px[i]!, y = this.py[i]!, vx = this.vx[i]!, vy = this.vy[i]!;
      this.evalField(x, y);
      const force = -this.fVal * kPull / (Math.hypot(this.fGx, this.fGy) + 0.55);
      const jitter = Math.abs(this.fVal) * (0.04 + this.energy * 0.14);
      vx = (vx + (force * this.fGx * 0.65 + Math.sin(this.phase * 4.3 + i * 1.7) * jitter) * dt) * damp;
      vy = (vy + (force * this.fGy * 1.20 + Math.cos(this.phase * 3.9 + i * 2.3) * jitter) * dt) * damp;
      if (this.meridianSweep > 0.35) vy += (0.5 - y) * 3.2 * this.meridianSweep * dt;
      x += vx * dt; y += vy * dt;
      if (x < 0.04) { x = 0.04; vx = Math.abs(vx) * 0.4; } else if (x > 0.96) { x = 0.96; vx = -Math.abs(vx) * 0.4; }
      if (y < 0.08) { y = 0.08; vy = Math.abs(vy) * 0.4; } else if (y > 0.92) { y = 0.92; vy = -Math.abs(vy) * 0.4; }
      this.px[i] = x; this.py[i] = y; this.vx[i] = vx; this.vy[i] = vy;
      const nh = this.heat[i]! * heatDamp; this.heat[i] = nh < 0.01 ? 0 : nh;
      const spd = Math.hypot(vx, vy); if (spd > maxVel) maxVel = spd;
    }
    return Math.max(this.energy, Math.min(1, maxVel), this.mandalaGlow, this.goldFlash, this.emberFlash, haloActive ? 0.32 : 0);
  }

  reset(): void {
    this.energy = 0; this.meridianSweep = 0; this.mandalaGlow = 0; this.goldFlash = 0; this.emberFlash = 0;
    this.seedCrystallized();
    if (!this.aiWorking) this.aiTag = '';
  }

  private fillGrid(modeIdx: number, weight: number, clear: boolean): void {
    const [n, m] = MODES[modeIdx]!, np = n * PI, mp = m * PI, p = weight * this.polarity;
    for (let i = 0; i < GX; i++) { const x = i / (GX - 1); this.cnx[i] = Math.cos(np * x); this.cmx[i] = Math.cos(mp * x); }
    for (let j = 0; j < GY; j++) { const y = j / (GY - 1); this.cny[j] = Math.cos(np * y); this.cmy[j] = Math.cos(mp * y); }
    for (let j = 0; j < GY; j++) {
      const row = j * GX, cny = this.cny[j]!, cmy = this.cmy[j]!;
      for (let i = 0; i < GX; i++) {
        const v = p * (this.cnx[i]! * cmy - this.cmx[i]! * cny);
        this.grid[row + i] = clear ? v : this.grid[row + i]! + v;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2), uh = Math.max(20, h - 8), y0 = 4;
    const pal = resolveMelodyHopPalette(isDark, accentHex), emberCol = isDark ? '248,113,92' : '202,64,46';

    // 1. Edge-faded nodal zero contours via zero-allocation Marching Squares
    if (this.mix <= 0.001 || this.modeA === this.modeB) this.fillGrid(this.modeA, 1, true);
    else { this.fillGrid(this.modeA, 1 - this.mix, true); this.fillGrid(this.modeB, this.mix, false); }
    const boost = Math.max(this.mandalaGlow, this.goldFlash * 0.9, this.aiWorking ? 0.36 : 0);
    const col = this.emberFlash > 0.2 ? emberCol : (this.goldFlash > 0.15 || this.mandalaGlow > 0.25) ? pal.warm : pal.accent;
    const cA = (isDark ? 0.16 : 0.18) + boost * (isDark ? 0.42 : 0.36);
    const cGrad = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    cGrad.addColorStop(0, rgba(col, 0)); cGrad.addColorStop(0.14, rgba(col, cA));
    cGrad.addColorStop(0.5, rgba(this.mandalaGlow > 0.2 ? pal.specular : pal.harmony, Math.min(0.85, cA * 1.15)));
    cGrad.addColorStop(0.86, rgba(col, cA)); cGrad.addColorStop(1, rgba(col, 0));
    ctx.strokeStyle = cGrad; ctx.lineWidth = 0.72 + boost * 0.55; ctx.lineCap = 'round';
    ctx.beginPath();
    const dx = uw / (GX - 1), dy = uh / (GY - 1);
    for (let j = 0; j < GY - 1; j++) {
      const row = j * GX, py0 = y0 + j * dy;
      for (let i = 0; i < GX - 1; i++) {
        const v00 = this.grid[row + i]!, v10 = this.grid[row + i + 1]!;
        const v01 = this.grid[row + GX + i]!, v11 = this.grid[row + GX + i + 1]!, px0 = padX + i * dx;
        let cnt = 0, xA = 0, yA = 0, xB = 0, yB = 0;
        if ((v00 > 0) !== (v10 > 0)) { xA = px0 + (v00 / (v00 - v10)) * dx; yA = py0; cnt = 1; }
        if ((v10 > 0) !== (v11 > 0)) { const ex = px0 + dx, ey = py0 + (v10 / (v10 - v11)) * dy; if (cnt++ === 0) { xA = ex; yA = ey; } else { xB = ex; yB = ey; } }
        if (cnt < 2 && (v01 > 0) !== (v11 > 0)) { const ex = px0 + (v01 / (v01 - v11)) * dx, ey = py0 + dy; if (cnt++ === 0) { xA = ex; yA = ey; } else { xB = ex; yB = ey; } }
        if (cnt < 2 && (v00 > 0) !== (v01 > 0)) { const ex = px0, ey = py0 + (v00 / (v00 - v01)) * dy; if (cnt++ === 0) { xA = ex; yA = ey; } else { xB = ex; yB = ey; } }
        if (cnt >= 2) { ctx.moveTo(xA, yA); ctx.lineTo(xB, yB); }
      }
    }
    ctx.stroke();

    // 2. Pointer bowed-violin antinode interference halos & 160 crystalline grains
    for (let k = 0; k < MAX_HALO; k++) {
      if (this.haloAge[k]! >= this.haloMax[k]!) continue;
      const t = this.haloAge[k]! / this.haloMax[k]!, a = Math.max(0, 1 - t), hx = padX + this.haloX[k]! * uw, hy = h * 0.5;
      ctx.strokeStyle = rgba(pal.warm, a * 0.65); ctx.lineWidth = 0.95; ctx.beginPath(); ctx.arc(hx, hy, 4 + t * 20, 0, PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(pal.harmony, a * 0.38); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(hx, hy, 2 + t * 11, 0, PI * 2); ctx.stroke();
    }
    const baseGrain = isDark ? pal.specular : '68,78,94';
    for (let i = 0; i < N; i++) {
      const u = this.px[i]!, gx = padX + u * uw, gy = y0 + this.py[i]! * uh;
      const ht = Math.max(this.heat[i]!, this.goldFlash * 0.85, this.mandalaGlow * 0.55), edgeA = Math.min(1, Math.sin(u * PI) * 2.5);
      const gCol = this.emberFlash > 0.25 ? emberCol : ht > 0.48 ? pal.warm : ht > 0.18 ? pal.accent : (i % 3 === 0 ? pal.harmony : baseGrain);
      ctx.fillStyle = rgba(gCol, ((isDark ? 0.56 : 0.50) + ht * 0.40) * edgeA);
      ctx.beginPath(); ctx.arc(gx, gy, (isDark ? 1.05 : 1.0) + ht * 0.62 + ((i & 3) === 0 ? 0.22 : 0), 0, PI * 2); ctx.fill();
    }

    if (uw >= 190 && this.aiTag) {
      ctx.save(); ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(pal.hud, 0.72);
      ctx.fillText(`CHLADNI · ${this.aiTag}`, padX + uw, 8.5); ctx.restore();
    }
  }
}
