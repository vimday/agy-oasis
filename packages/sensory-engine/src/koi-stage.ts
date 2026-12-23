/**
 * Zen Ink Koi (`koi`) — Transparent 56px Articulated Sumi-e Koi Pond.
 * 4 procedural kinematic-spine koi (Kohaku, Sumi, Yamabuki gold, Asagi accent) glide gracefully;
 * keystrokes drop raindrops & sakura petals with expanding concentric water ripples that attract
 * nearby koi; clicks feed the pond; AI completion triggers a golden koi splash.
 * Strictly borderless (0 roundRect, 0 clip, 0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, pushCap, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

interface KoiFish {
  x: number; y: number; vx: number; vy: number;
  heading: number; swimPhase: number; size: number;
  variant: 'kohaku' | 'sumi' | 'gold' | 'asagi';
  targetX: number; targetY: number; hunger: number;
}
interface WaterRipple { x: number; y: number; age: number; maxAge: number; maxR: number; golden: boolean; }
interface SakuraPetal { x: number; y: number; vx: number; vy: number; rot: number; age: number; maxAge: number; gold: boolean; }

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export class KoiStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private energy = 0;
  private phase = 0;
  private seq = 0;
  private readonly fish: KoiFish[] = [
    { x: 0.24, y: 0.52, vx: 0.06, vy: 0.01, heading: 0.1, swimPhase: 0.0, size: 1.05, variant: 'kohaku', targetX: 0.65, targetY: 0.48, hunger: 0 },
    { x: 0.68, y: 0.62, vx: -0.05, vy: -0.01, heading: Math.PI, swimPhase: 2.1, size: 0.92, variant: 'sumi', targetX: 0.28, targetY: 0.56, hunger: 0 },
    { x: 0.48, y: 0.40, vx: 0.04, vy: 0.01, heading: -0.2, swimPhase: 4.0, size: 0.86, variant: 'gold', targetX: 0.78, targetY: 0.52, hunger: 0 },
    { x: 0.82, y: 0.46, vx: -0.04, vy: 0.01, heading: 2.8, swimPhase: 1.2, size: 0.80, variant: 'asagi', targetX: 0.35, targetY: 0.44, hunger: 0 },
  ];
  private readonly ripples: WaterRipple[] = [];
  private readonly petals: SakuraPetal[] = [];

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) {
      this.aiTag = inferLanternTag(orbMode);
      this.energy = Math.max(this.energy, 0.34);
    } else if (!this.ripples.length && !this.petals.length) {
      this.aiTag = '';
    }
  }

  private attractNearest(xr: number, yr: number, count: number): void {
    const ranked = [...this.fish].sort((a, b) => Math.hypot(a.x - xr, a.y - yr) - Math.hypot(b.x - xr, b.y - yr));
    for (let i = 0; i < Math.min(count, ranked.length); i++) {
      const f = ranked[i]!;
      f.targetX = xr + ((i % 2 === 0 ? 1 : -1) * i * 0.025);
      f.targetY = yr + (i - 0.5) * 0.05;
      f.hunger = 1.0;
    }
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.06, Math.min(0.94, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const yr = 0.28 + ((this.seq++ * 17) % 50) / 100;
    this.energy = Math.min(1, Math.max(this.energy, 0.36 + intensity * 0.52));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    pushCap(this.ripples, 12, { x: xr, y: yr, age: 0, maxAge: isSend ? 1.15 : 0.85, maxR: isSend ? 26 : 15 + intensity * 7, golden: isSend });
    if (isSend || this.seq % 2 === 0) {
      pushCap(this.petals, 14, {
        x: xr, y: Math.max(0.12, yr - 0.14), vx: (this.seq % 2 === 0 ? 1 : -1) * 0.04, vy: 0.06,
        rot: (this.seq * 0.9) % 6.28, age: 0, maxAge: 1.6, gold: isSend,
      });
    }
    this.attractNearest(xr, yr, isSend ? 3 : 1);
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.08, Math.min(0.92, xRatio));
    this.energy = Math.min(1, this.energy + 0.62);
    pushCap(this.ripples, 12, { x: xr, y: 0.50, age: 0, maxAge: 1.25, maxR: 28, golden: true });
    pushCap(this.ripples, 12, { x: xr, y: 0.50, age: -0.14, maxAge: 1.15, maxR: 20, golden: false });
    for (let k = 0; k < 3; k++) {
      pushCap(this.petals, 14, {
        x: xr + (k - 1) * 0.025, y: 0.36, vx: (k - 1) * 0.03, vy: 0.05, rot: k * 1.4, age: 0, maxAge: 1.5, gold: k === 1,
      });
    }
    this.attractNearest(xr, 0.50, 4);
    const idx = Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length));
    const midi = PENTATONIC_CLICK_MIDI[idx]!;
    return { action: 'catch', xRatio: xr, midi, bonusMidi: midi + 5 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption);
    this.energy = Math.min(1, this.energy + 0.45);
    const isHappy = mood === 'happy' || mood === 'done';
    const xr = 0.25 + ((this.seq++ * 29) % 50) / 100;
    pushCap(this.ripples, 12, { x: xr, y: 0.48, age: 0, maxAge: 1.2, maxR: isHappy ? 30 : 18, golden: isHappy });
    if (isHappy) {
      for (let k = 0; k < 5; k++) {
        pushCap(this.petals, 14, {
          x: xr + (k - 2) * 0.03, y: 0.45, vx: (k - 2) * 0.05, vy: -0.18 + Math.abs(k - 2) * 0.04,
          rot: k * 0.8, age: 0, maxAge: 1.4, gold: true,
        });
      }
      this.attractNearest(xr, 0.48, 4);
    }
  }

  step(dtMs: number): number {
    const dt = Math.min(0.06, Math.max(0.008, dtMs / 1000));
    this.phase += dt * (this.aiWorking ? 1.0 : 0.5 + this.energy * 0.9);
    const floorE = this.aiWorking ? 0.32 : 0;
    this.energy = Math.max(floorE, this.energy * Math.pow(0.20, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;

    for (let idx = 0; idx < this.fish.length; idx++) {
      const f = this.fish[idx]!;
      f.hunger = Math.max(0, f.hunger - dt * 0.45);
      const dx = f.targetX - f.x, dy = f.targetY - f.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.045) {
        // Serene figure-8 patrol target
        const a = this.phase * 0.6 + idx * 1.7;
        f.targetX = Math.max(0.10, Math.min(0.90, 0.5 + Math.cos(a) * 0.36));
        f.targetY = Math.max(0.24, Math.min(0.78, 0.52 + Math.sin(a * 1.7) * 0.24));
      }
      const desired = Math.atan2(dy * 0.35, dx);
      const turn = wrapAngle(desired - f.heading);
      f.heading = wrapAngle(f.heading + turn * Math.min(1, dt * (2.6 + f.hunger * 3.0)));
      const speed = (0.045 + this.energy * 0.08 + f.hunger * 0.075) * (0.85 + idx * 0.06);
      f.vx = Math.cos(f.heading) * speed;
      f.vy = Math.sin(f.heading) * speed * 1.6;
      f.x = Math.max(0.06, Math.min(0.94, f.x + f.vx * dt));
      f.y = Math.max(0.20, Math.min(0.84, f.y + f.vy * dt));
      f.swimPhase += dt * (4.2 + speed * 38);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i]!.age += dt;
      if (this.ripples[i]!.age >= this.ripples[i]!.maxAge) this.ripples.splice(i, 1);
    }
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const p = this.petals[i]!;
      p.age += dt;
      if (p.age >= p.maxAge) { this.petals.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.12 * dt;
      p.rot += dt * 1.8;
    }
    return Math.max(this.energy, this.ripples.length ? 0.30 : 0, this.petals.length ? 0.25 : 0);
  }

  reset(): void {
    this.energy = 0; this.ripples.length = 0; this.petals.length = 0;
    if (!this.aiWorking) this.aiTag = '';
  }

  private drawKoi(
    ctx: CanvasRenderingContext2D, px: number, py: number, f: KoiFish, isDark: boolean, accentRgb: string,
  ): void {
    const bodyCol = f.variant === 'kohaku' ? (isDark ? '248,242,240' : '236,228,220')
      : f.variant === 'sumi' ? (isDark ? '148,163,184' : '45,52,64')
        : f.variant === 'gold' ? (isDark ? '253,210,72' : '217,136,12')
          : accentRgb;
    const spotCol = f.variant === 'kohaku' ? (isDark ? '244,63,94' : '220,38,76')
      : f.variant === 'sumi' ? (isDark ? '30,41,59' : '15,23,42')
        : f.variant === 'gold' ? (isDark ? '254,240,138' : '245,158,11')
          : (isDark ? '248,250,252' : '255,255,255');

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(f.heading);
    const sc = f.size;
    // Soft underwater shadow offset slightly downward
    const wag1 = Math.sin(f.swimPhase) * 2.1 * sc;
    const wag2 = Math.sin(f.swimPhase - 1.2) * 3.4 * sc;
    const wag3 = Math.sin(f.swimPhase - 2.3) * 4.8 * sc;

    // Translucent pectoral fins
    ctx.fillStyle = rgba(bodyCol, isDark ? 0.34 : 0.42);
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(2.5 * sc, side * 2.1 * sc);
      ctx.quadraticCurveTo(-1.5 * sc, side * (6.2 + wag1 * 0.2) * sc, -4.2 * sc, side * 3.2 * sc);
      ctx.closePath(); ctx.fill();
    }

    // Articulated teardrop koi body (nose -> waist -> tail peduncle)
    ctx.fillStyle = rgba(bodyCol, isDark ? 0.90 : 0.94);
    ctx.beginPath();
    ctx.moveTo(8.5 * sc, 0);
    ctx.quadraticCurveTo(5.0 * sc, -3.5 * sc, 0, -2.5 * sc + wag1 * 0.35);
    ctx.quadraticCurveTo(-5.5 * sc, -1.6 * sc + wag2 * 0.6, -10.5 * sc, wag2);
    ctx.quadraticCurveTo(-5.5 * sc, 1.6 * sc + wag2 * 0.6, 0, 2.5 * sc + wag1 * 0.35);
    ctx.quadraticCurveTo(5.0 * sc, 3.5 * sc, 8.5 * sc, 0);
    ctx.closePath(); ctx.fill();
    if (!isDark && f.variant === 'kohaku') {
      ctx.strokeStyle = rgba('112,92,80', 0.42);
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    // Subtle sumi/kohaku dorsal marking
    ctx.fillStyle = rgba(spotCol, 0.85);
    ctx.beginPath(); ctx.ellipse(3.2 * sc, wag1 * 0.12, 2.8 * sc, 1.7 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-2.8 * sc, wag1 * 0.45, 2.0 * sc, 1.2 * sc, 0, 0, Math.PI * 2); ctx.fill();

    // Forked flowing veil tail
    ctx.fillStyle = rgba(bodyCol, isDark ? 0.56 : 0.62);
    ctx.beginPath();
    ctx.moveTo(-10.2 * sc, wag2);
    ctx.quadraticCurveTo(-14.2 * sc, wag3 - 3.6 * sc, -16.8 * sc, wag3 - 2.6 * sc);
    ctx.lineTo(-13.4 * sc, wag3 * 0.85);
    ctx.lineTo(-16.8 * sc, wag3 + 2.6 * sc);
    ctx.quadraticCurveTo(-14.2 * sc, wag3 + 3.6 * sc, -10.2 * sc, wag2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2);
    const pal = resolveMelodyHopPalette(isDark, accentHex);
    const gx = (nx: number) => padX + nx * uw;
    const gy = (ny: number) => ny * h;

    // 1. Subtle water horizon reflection line
    const wl = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    wl.addColorStop(0, rgba(pal.accent, 0));
    wl.addColorStop(0.2, rgba(pal.accent, isDark ? 0.18 : 0.22));
    wl.addColorStop(0.8, rgba(pal.harmony, isDark ? 0.18 : 0.22));
    wl.addColorStop(1, rgba(pal.harmony, 0));
    ctx.strokeStyle = wl; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(padX, h - 3); ctx.lineTo(padX + uw, h - 3); ctx.stroke();

    // 2. Articulated koi swimming transparently
    for (const f of this.fish) this.drawKoi(ctx, gx(f.x), gy(f.y), f, isDark, pal.accent);

    // 3. Concentric water ripples (double-ring zen interference)
    for (const rp of this.ripples) {
      if (rp.age < 0) continue;
      const t = rp.age / rp.maxAge;
      const col = rp.golden ? pal.warm : pal.accent;
      const rx = gx(rp.x), ry = gy(rp.y);
      ctx.strokeStyle = rgba(col, (1 - t) * (isDark ? 0.65 : 0.56));
      ctx.lineWidth = 1.05 - t * 0.45;
      ctx.beginPath(); ctx.ellipse(rx, ry, 2 + t * rp.maxR, (2 + t * rp.maxR) * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
      if (t > 0.16) {
        const t2 = (t - 0.16) / 0.84;
        ctx.strokeStyle = rgba(col, (1 - t2) * 0.34);
        ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.ellipse(rx, ry, 1.5 + t2 * rp.maxR * 0.72, (1.5 + t2 * rp.maxR * 0.72) * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // 4. Drifting sakura petals & gold leaf droplets
    for (const pt of this.petals) {
      const fade = Math.max(0, 1 - pt.age / pt.maxAge);
      ctx.save();
      ctx.translate(gx(pt.x), gy(pt.y));
      ctx.rotate(pt.rot);
      ctx.fillStyle = rgba(pt.gold ? pal.warm : pal.blossom, fade * 0.85);
      ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 1.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    if (uw >= 190 && this.aiTag) {
      ctx.save();
      ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(pal.hud, 0.66);
      ctx.fillText(`KOI · ${this.aiTag}`, padX + uw, 8.5);
      ctx.restore();
    }
  }
}
