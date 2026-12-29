/**
 * Neon Micro-Arcade (`arcade`) — Transparent 56px Geometry-Wars Vector Shooter.
 * Typing steers the delta-wing starfighter to that key column and fires twin neon bolts at
 * drifting geometric drone formations; hits shatter targets into micro-sparks & build COMBO;
 * AI streaming unleashes autonomous spread-lasers; clicking fires an EMP shockwave burst.
 * Strictly borderless (0 roundRect, 0 clip, 0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, pushCap, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

interface TargetBlock {
  x: number; y: number; baseX: number; shape: 0 | 1 | 2;
  alive: boolean; hp: number; tone: 'accent' | 'harmony' | 'warm';
}
interface LaserBolt { x: number; y: number; vx: number; vy: number; warm: boolean; }
interface ArcadeSpark { x: number; y: number; vx: number; vy: number; age: number; maxAge: number; warm: boolean; }
interface EmpWave { x: number; y: number; age: number; maxAge: number; maxR: number; warm: boolean; }

export class ArcadeStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private phase = 0;
  private energy = 0;
  private shipX = 0.5;
  private shipTargetX = 0.5;
  private combo = 0;
  private score = 0;
  private waveFlash = 0;
  private aiFireCd = 0;
  private seq = 0;
  private readonly targets: TargetBlock[] = [];
  private readonly bolts: LaserBolt[] = [];
  private readonly sparks: ArcadeSpark[] = [];
  private readonly waves: EmpWave[] = [];

  constructor() {
    this.spawnWave();
  }

  private spawnWave(): void {
    this.targets.length = 0;
    const cols = 10;
    for (let row = 0; row < 2; row++) {
      for (let c = 0; c < cols; c++) {
        const bx = 0.10 + (c / (cols - 1)) * 0.80;
        const tone = row === 0 ? (c % 3 === 0 ? 'warm' : 'harmony') : 'accent';
        this.targets.push({
          x: bx, y: row === 0 ? 0.22 : 0.42, baseX: bx,
          shape: ((c + row) % 3) as 0 | 1 | 2, alive: true, hp: 1, tone,
        });
      }
    }
  }

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) {
      this.aiTag = inferLanternTag(orbMode);
      this.energy = Math.max(this.energy, 0.38);
    } else if (!this.bolts.length && !this.sparks.length) {
      this.aiTag = '';
    }
  }

  private fireVolley(xr: number, spread: boolean, warm: boolean): void {
    pushCap(this.bolts, 24, { x: xr - 0.008, y: 0.78, vx: spread ? -0.10 : 0, vy: -1.45, warm });
    pushCap(this.bolts, 24, { x: xr + 0.008, y: 0.78, vx: spread ? 0.10 : 0, vy: -1.45, warm });
    if (spread) pushCap(this.bolts, 24, { x: xr, y: 0.74, vx: 0, vy: -1.62, warm: true });
  }

  private shatter(t: TargetBlock): void {
    t.alive = false;
    this.combo += 1;
    this.score += 10 * Math.min(8, 1 + Math.floor(this.combo / 4));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + (this.seq++ % 3) * 0.4;
      pushCap(this.sparks, 28, {
        x: t.x, y: t.y, vx: Math.cos(a) * 0.26, vy: Math.sin(a) * 0.55,
        age: 0, maxAge: 0.46, warm: t.tone === 'warm' || k === 0,
      });
    }
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.08, Math.min(0.92, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    this.shipTargetX = xr;
    this.energy = Math.min(1, Math.max(this.energy, 0.42 + intensity * 0.54));
    this.fireVolley(xr, isSend, isSend);
    if (isSend) pushCap(this.waves, 6, { x: xr, y: 0.76, age: 0, maxAge: 0.58, maxR: 26, warm: true });
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.08, Math.min(0.92, xRatio));
    this.shipTargetX = xr;
    this.energy = Math.min(1, this.energy + 0.65);
    pushCap(this.waves, 6, { x: xr, y: 0.40, age: 0, maxAge: 0.68, maxR: 34, warm: true });
    let hits = 0;
    for (const t of this.targets) {
      if (t.alive && Math.abs(t.x - xr) < 0.13) { this.shatter(t); hits++; }
    }
    if (!hits) this.fireVolley(xr, true, true);
    const idx = Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length));
    const midi = PENTATONIC_CLICK_MIDI[idx]!;
    return { action: hits ? 'clash' : 'strike', xRatio: xr, midi, bonusMidi: hits ? midi + 7 : undefined };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption);
    this.energy = Math.min(1, this.energy + 0.48);
    if (mood === 'happy' || mood === 'done') {
      this.waveFlash = 1;
      for (const t of this.targets) if (t.alive) this.shatter(t);
      pushCap(this.waves, 6, { x: 0.5, y: 0.42, age: 0, maxAge: 0.85, maxR: 48, warm: true });
    } else {
      const alive = this.targets.filter((t) => t.alive);
      const pick = alive[this.seq++ % Math.max(1, alive.length)];
      const xr = pick ? pick.x : 0.5;
      this.shipTargetX = xr;
      this.fireVolley(xr, true, false);
    }
  }

  step(dtMs: number): number {
    const dt = Math.min(0.06, Math.max(0.008, dtMs / 1000));
    this.phase += dt * (this.aiWorking ? 1.4 : 0.6 + this.energy * 1.1);
    const floorE = this.aiWorking ? 0.36 : 0;
    this.energy = Math.max(floorE, this.energy * Math.pow(0.16, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;
    this.waveFlash = Math.max(0, this.waveFlash - dt * 1.4);

    // Drift formation gracefully
    const sway = Math.sin(this.phase * 0.9) * 0.045;
    let aliveCount = 0;
    for (const t of this.targets) {
      if (!t.alive) continue;
      aliveCount++;
      t.x = Math.max(0.06, Math.min(0.94, t.baseX + sway));
    }
    if (aliveCount === 0) {
      this.waveFlash = Math.max(this.waveFlash, 0.85);
      this.spawnWave();
    }

    // Autonomous AI overdrive firing while working
    if (this.aiWorking) {
      this.aiFireCd -= dt;
      if (this.aiFireCd <= 0) {
        this.aiFireCd = 0.42;
        const alive = this.targets.filter((t) => t.alive);
        const target = alive[this.seq++ % Math.max(1, alive.length)];
        if (target) {
          this.shipTargetX = target.x;
          this.fireVolley(this.shipX, this.seq % 3 === 0, this.seq % 4 === 0);
        }
      }
    }

    // Smooth starfighter glide
    this.shipX += (this.shipTargetX - this.shipX) * Math.min(1, dt * 12);

    // Advance bolts & detect collisions
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]!;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < 0.04 || b.x < 0.02 || b.x > 0.98) { this.bolts.splice(i, 1); continue; }
      for (const t of this.targets) {
        if (t.alive && Math.abs(t.x - b.x) < 0.032 && Math.abs(t.y - b.y) < 0.095) {
          this.shatter(t);
          this.bolts.splice(i, 1);
          break;
        }
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i]!;
      sp.age += dt;
      if (sp.age >= sp.maxAge) { this.sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      this.waves[i]!.age += dt;
      if (this.waves[i]!.age >= this.waves[i]!.maxAge) this.waves.splice(i, 1);
    }
    return Math.max(this.energy, this.waveFlash, this.bolts.length ? 0.45 : 0, this.sparks.length ? 0.35 : 0, this.waves.length ? 0.30 : 0);
  }

  reset(): void {
    this.energy = 0; this.waveFlash = 0; this.bolts.length = 0; this.sparks.length = 0; this.waves.length = 0;
    if (!this.aiWorking) this.aiTag = '';
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2);
    const pal = resolveMelodyHopPalette(isDark, accentHex);
    const gx = (nx: number) => padX + nx * uw;
    const gy = (ny: number) => ny * h;

    // 1. Subtle neon runway horizon
    const floorY = h - 3.5;
    const fg = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    fg.addColorStop(0, rgba(pal.accent, 0));
    fg.addColorStop(0.14, rgba(pal.accent, isDark ? 0.3 : 0.22));
    fg.addColorStop(0.86, rgba(pal.harmony, isDark ? 0.28 : 0.2));
    fg.addColorStop(1, rgba(pal.harmony, 0));
    ctx.strokeStyle = fg; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padX, floorY); ctx.lineTo(padX + uw, floorY); ctx.stroke();

    // 2. Geometric wireframe targets (diamond / chevron / hex-bar)
    ctx.lineWidth = 1.2;
    for (const t of this.targets) {
      if (!t.alive) continue;
      const tx = gx(t.x), ty = gy(t.y), col = pal[t.tone];
      ctx.strokeStyle = rgba(col, isDark ? 0.86 : 0.78);
      ctx.fillStyle = rgba(col, isDark ? 0.14 : 0.12);
      ctx.beginPath();
      if (t.shape === 0) {
        ctx.moveTo(tx, ty - 3.6); ctx.lineTo(tx + 4.4, ty); ctx.lineTo(tx, ty + 3.6); ctx.lineTo(tx - 4.4, ty);
      } else if (t.shape === 1) {
        ctx.moveTo(tx - 4.5, ty - 2.6); ctx.lineTo(tx + 4.5, ty - 2.6); ctx.lineTo(tx, ty + 3.4);
      } else {
        ctx.moveTo(tx - 4.8, ty); ctx.lineTo(tx - 2.4, ty - 3.2); ctx.lineTo(tx + 2.4, ty - 3.2);
        ctx.lineTo(tx + 4.8, ty); ctx.lineTo(tx + 2.4, ty + 3.2); ctx.lineTo(tx - 2.4, ty + 3.2);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // 3. Twin neon plasma bolts
    ctx.lineCap = 'round';
    for (const b of this.bolts) {
      const bx = gx(b.x), by = gy(b.y);
      ctx.strokeStyle = rgba(b.warm ? pal.warm : pal.accent, 0.94);
      ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - b.vx * 4, by + 6.5); ctx.stroke();
      ctx.fillStyle = rgba(pal.specular, 0.95);
      ctx.beginPath(); ctx.arc(bx, by, 1.15, 0, Math.PI * 2); ctx.fill();
    }

    // 4. Delta-wing wireframe starfighter
    const sx = gx(this.shipX), sy = floorY - 3;
    const tilt = Math.max(-0.28, Math.min(0.28, (this.shipTargetX - this.shipX) * 2.2));
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(tilt);
    if (this.energy > 0.15) {
      ctx.fillStyle = rgba(pal.warm, 0.45 + this.energy * 0.45);
      ctx.beginPath(); ctx.moveTo(-2.4, 1.2); ctx.lineTo(0, 4.5 + this.energy * 3); ctx.lineTo(2.4, 1.2); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = rgba(pal.accent, isDark ? 0.24 : 0.2);
    ctx.strokeStyle = rgba(pal.ink, 0.92);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -8.5); ctx.lineTo(7.2, 1.4); ctx.lineTo(2.4, -0.4); ctx.lineTo(0, 1.2); ctx.lineTo(-2.4, -0.4); ctx.lineTo(-7.2, 1.4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // 5. Shatter micro-sparks & EMP waves
    for (const sp of this.sparks) {
      const fade = Math.max(0, 1 - sp.age / sp.maxAge);
      ctx.fillStyle = rgba(sp.warm ? pal.warm : pal.accent, fade * 0.92);
      ctx.fillRect(gx(sp.x) - 1.1, gy(sp.y) - 1.1, 2.2, 2.2);
    }
    for (const wv of this.waves) {
      const t = wv.age / wv.maxAge;
      ctx.strokeStyle = rgba(wv.warm ? pal.warm : pal.harmony, (1 - t) * 0.78);
      ctx.lineWidth = 1.4 - t * 0.7;
      ctx.beginPath(); ctx.arc(gx(wv.x), gy(wv.y), 3 + t * wv.maxR, 0, Math.PI * 2); ctx.stroke();
    }

    // 6. Crisp retro vector HUD
    if (uw >= 190 && (this.score > 0 || this.aiTag)) {
      ctx.save();
      ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(this.waveFlash > 0.25 ? pal.warm : pal.hud, 0.78);
      const parts = [this.waveFlash > 0.25 ? 'WAVE CLEAR' : this.aiTag || 'ARCADE', this.combo > 1 ? `×${this.combo}` : '', this.score > 0 ? String(this.score) : ''].filter(Boolean);
      ctx.fillText(parts.join(' · '), padX + uw, 8.5);
      ctx.restore();
    }
  }
}
