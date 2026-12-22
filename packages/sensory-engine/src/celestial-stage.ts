/**
 * Celestial Orrery (`celestial`) — Transparent 56px Kepler Planetarium & Gravity-Slingshot Sandbox.
 * Keystrokes launch luminous starlight comets bent by real inverse-square gravity around binary stars;
 * clicks drop temporary gravity-well pulsars; AI working ignites orbital constellation links.
 * Strictly borderless (0 roundRect, 0 clip, 0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, pushCap, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

interface Planet {
  cx: number; cy: number; rx: number; ry: number;
  angle: number; speed: number; radius: number; mass: number;
  tone: 'accent' | 'harmony' | 'warm' | 'blossom'; ring?: boolean;
}
interface Comet {
  x: number; y: number; vx: number; vy: number;
  age: number; maxAge: number; tone: 'accent' | 'warm' | 'harmony';
  trail: Array<{ x: number; y: number }>;
}
interface GravityWell { x: number; y: number; age: number; maxAge: number; mass: number; }
interface NovaRing { x: number; y: number; age: number; maxAge: number; maxR: number; warm: boolean; }

export class CelestialStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private phase = 0;
  private energy = 0;
  private novaFlash = 0;
  private seq = 0;
  private readonly planets: Planet[] = [
    { cx: 0.44, cy: 0.56, rx: 0.11, ry: 0.28, angle: 0.5, speed: 1.35, radius: 2.3, mass: 0.008, tone: 'harmony' },
    { cx: 0.44, cy: 0.56, rx: 0.21, ry: 0.36, angle: 2.6, speed: 0.82, radius: 3.1, mass: 0.014, tone: 'accent', ring: true },
    { cx: 0.44, cy: 0.56, rx: 0.33, ry: 0.41, angle: 4.4, speed: 0.52, radius: 2.5, mass: 0.010, tone: 'warm' },
    { cx: 0.74, cy: 0.52, rx: 0.14, ry: 0.30, angle: 1.4, speed: -0.95, radius: 2.2, mass: 0.009, tone: 'blossom' },
  ];
  private readonly comets: Comet[] = [];
  private readonly wells: GravityWell[] = [];
  private readonly rings: NovaRing[] = [];

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) {
      this.aiTag = inferLanternTag(orbMode);
      this.energy = Math.max(this.energy, 0.36);
    } else if (!this.comets.length && !this.wells.length) {
      this.aiTag = '';
    }
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.05, Math.min(0.95, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    this.energy = Math.min(1, Math.max(this.energy, 0.38 + intensity * 0.55));
    const dir = xr < 0.46 ? 1 : -1;
    const speedX = dir * (0.28 + intensity * 0.26);
    const vy = -0.34 - ((this.seq++ % 4) * 0.08);
    const tone = evt.kind === 'send' || evt.special === 'enter' ? 'warm' : this.seq % 3 === 0 ? 'harmony' : 'accent';
    pushCap(this.comets, 14, {
      x: xr, y: 0.88, vx: speedX, vy, age: 0, maxAge: 1.55, tone, trail: [{ x: xr, y: 0.88 }],
    });
    if (evt.kind === 'send' || evt.special === 'enter') {
      this.novaFlash = Math.min(1, this.novaFlash + 0.85);
      pushCap(this.rings, 8, { x: 0.44, y: 0.56, age: 0, maxAge: 0.85, maxR: 34, warm: true });
    } else if (this.seq % 2 === 0) {
      pushCap(this.rings, 8, { x: xr, y: 0.84, age: 0, maxAge: 0.55, maxR: 12, warm: false });
    }
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.06, Math.min(0.94, xRatio));
    this.energy = Math.min(1, this.energy + 0.58);
    pushCap(this.wells, 3, { x: xr, y: 0.48, age: 0, maxAge: 2.2, mass: 0.065 });
    pushCap(this.rings, 8, { x: xr, y: 0.48, age: 0, maxAge: 0.78, maxR: 22, warm: true });
    // Launch twin counter-orbiting comets to showcase the new gravity well immediately
    for (const side of [-1, 1] as const) {
      const sx = Math.max(0.06, Math.min(0.94, xr + side * 0.14));
      pushCap(this.comets, 14, {
        x: sx, y: 0.74, vx: -side * 0.22, vy: -0.36, age: 0, maxAge: 1.7,
        tone: side > 0 ? 'warm' : 'accent', trail: [{ x: sx, y: 0.74 }],
      });
    }
    const idx = Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length));
    const midi = PENTATONIC_CLICK_MIDI[idx]!;
    return { action: 'chime', xRatio: xr, midi, bonusMidi: midi + 7 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption);
    this.energy = Math.min(1, this.energy + 0.45);
    if (mood === 'happy' || mood === 'done') {
      this.novaFlash = 1;
      pushCap(this.rings, 8, { x: 0.44, y: 0.56, age: 0, maxAge: 0.95, maxR: 42, warm: true });
      pushCap(this.rings, 8, { x: 0.74, y: 0.52, age: 0, maxAge: 0.82, maxR: 28, warm: false });
    } else {
      pushCap(this.rings, 8, { x: 0.44, y: 0.56, age: 0, maxAge: 0.65, maxR: 20, warm: false });
    }
  }

  step(dtMs: number): number {
    const dt = Math.min(0.06, Math.max(0.008, dtMs / 1000));
    const rate = this.aiWorking ? 1.15 : 0.45 + this.energy * 1.1;
    this.phase += dt * rate;
    const floorE = this.aiWorking ? 0.34 : 0;
    this.energy = Math.max(floorE, this.energy * Math.pow(0.18, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;
    this.novaFlash = Math.max(0, this.novaFlash - dt * 1.5);

    for (const p of this.planets) p.angle += p.speed * dt * rate;

    // Gravity attractors: primary star + binary companion + user click wells
    const attractors: Array<{ x: number; y: number; m: number }> = [
      { x: 0.44, y: 0.56, m: 0.048 },
      { x: 0.74, y: 0.52, m: 0.022 },
      ...this.wells.map((w) => ({ x: w.x, y: w.y, m: w.mass })),
    ];

    for (let i = this.comets.length - 1; i >= 0; i--) {
      const c = this.comets[i]!;
      c.age += dt;
      if (c.age >= c.maxAge) { this.comets.splice(i, 1); continue; }
      for (const a of attractors) {
        const dx = a.x - c.x, dy = (a.y - c.y) * 0.42;
        const d2 = Math.max(0.004, dx * dx + dy * dy);
        const f = a.m / d2;
        c.vx += dx * f * dt;
        c.vy += dy * f * dt * 2.1;
      }
      c.vx = Math.max(-0.9, Math.min(0.9, c.vx * (1 - 0.18 * dt)));
      c.vy = Math.max(-1.2, Math.min(1.2, c.vy * (1 - 0.18 * dt)));
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.y < 0.08) { c.y = 0.08; c.vy = Math.abs(c.vy) * 0.55; }
      if (c.y > 0.94) { c.y = 0.94; c.vy = -Math.abs(c.vy) * 0.55; }
      c.trail.push({ x: c.x, y: c.y });
      if (c.trail.length > 10) c.trail.shift();
    }

    for (let i = this.wells.length - 1; i >= 0; i--) {
      this.wells[i]!.age += dt;
      if (this.wells[i]!.age >= this.wells[i]!.maxAge) this.wells.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i]!.age += dt;
      if (this.rings[i]!.age >= this.rings[i]!.maxAge) this.rings.splice(i, 1);
    }
    return Math.max(this.energy, this.novaFlash, this.comets.length ? 0.35 : 0, this.wells.length ? 0.35 : 0, this.rings.length ? 0.25 : 0);
  }

  reset(): void {
    this.energy = 0; this.novaFlash = 0; this.comets.length = 0; this.wells.length = 0; this.rings.length = 0;
    if (!this.aiWorking) this.aiTag = '';
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2);
    const pal = resolveMelodyHopPalette(isDark, accentHex);
    const gx = (nx: number) => padX + nx * uw;
    const gy = (ny: number) => ny * h;
    const glow = 0.28 + this.energy * 0.52 + this.novaFlash * 0.2;

    // 1. Hairline celestial baseline with precision degree ticks
    const baseY = h - 3;
    const bg = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    bg.addColorStop(0, rgba(pal.accent, 0));
    bg.addColorStop(0.15, rgba(pal.accent, isDark ? 0.22 : 0.18));
    bg.addColorStop(0.85, rgba(pal.harmony, isDark ? 0.22 : 0.18));
    bg.addColorStop(1, rgba(pal.harmony, 0));
    ctx.strokeStyle = bg; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(padX, baseY); ctx.lineTo(padX + uw, baseY); ctx.stroke();
    ctx.strokeStyle = rgba(pal.accent, isDark ? 0.26 : 0.22);
    for (let i = 1; i < 12; i++) {
      const tx = padX + (i / 12) * uw;
      ctx.beginPath(); ctx.moveTo(tx, baseY); ctx.lineTo(tx, baseY - (i % 3 === 0 ? 3.5 : 1.8)); ctx.stroke();
    }

    // 2. Concentric Kepler ellipses
    for (const p of this.planets) {
      ctx.strokeStyle = rgba(pal[p.tone], (isDark ? 0.16 : 0.14) + this.energy * 0.14);
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(gx(p.cx), gy(p.cy), p.rx * uw, p.ry * h, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Primary & companion stars
    const stars: Array<{ x: number; y: number; r: number; col: string }> = [
      { x: gx(0.44), y: gy(0.56), r: 4.0 + this.energy * 1.4 + this.novaFlash * 1.8, col: pal.warm },
      { x: gx(0.74), y: gy(0.52), r: 2.6 + this.energy * 0.8, col: pal.harmony },
    ];
    for (const st of stars) {
      const halo = ctx.createRadialGradient(st.x, st.y, 0.5, st.x, st.y, st.r * 3.8);
      halo.addColorStop(0, rgba(st.col, Math.min(0.65, glow * 0.65)));
      halo.addColorStop(1, rgba(st.col, 0));
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(st.x, st.y, st.r * 3.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(pal.core, 0.95); ctx.beginPath(); ctx.arc(st.x, st.y, st.r * 0.56, 0, Math.PI * 2); ctx.fill();
    }

    // 4. Orbiting planets + AI constellation links
    const planetPts: Array<{ x: number; y: number; col: string }> = [];
    for (const p of this.planets) {
      const px = gx(p.cx) + Math.cos(p.angle) * p.rx * uw;
      const py = gy(p.cy) + Math.sin(p.angle) * p.ry * h;
      const col = pal[p.tone];
      planetPts.push({ x: px, y: py, col });
      if (p.ring) {
        ctx.strokeStyle = rgba(col, 0.55); ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.ellipse(px, py, p.radius * 2.1, p.radius * 0.65, -0.32, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = rgba(col, 0.92); ctx.beginPath(); ctx.arc(px, py, p.radius, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(pal.core, 0.72); ctx.beginPath(); ctx.arc(px - 0.6, py - 0.6, p.radius * 0.38, 0, Math.PI * 2); ctx.fill();
    }
    if (this.aiWorking || this.energy > 0.25) {
      const linkA = (this.aiWorking ? 0.26 : 0.14) + this.energy * 0.2;
      ctx.lineWidth = 0.75;
      for (const pt of planetPts) {
        ctx.strokeStyle = rgba(pt.col, linkA);
        ctx.beginPath(); ctx.moveTo(stars[0]!.x, stars[0]!.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
      }
    }

    // 5. User-dropped gravity wells (pulsar spacetime ripples)
    for (const wl of this.wells) {
      const p = wl.age / wl.maxAge;
      const alpha = Math.min(1, (1 - p) * 1.4);
      const wx = gx(wl.x), wy = gy(wl.y);
      for (let k = 0; k < 2; k++) {
        const r = 4 + ((this.phase * 14 + k * 7) % 14);
        ctx.strokeStyle = rgba(pal.warm, alpha * (1 - r / 18) * 0.7);
        ctx.lineWidth = 0.95;
        ctx.beginPath(); ctx.arc(wx, wy, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = rgba(pal.core, alpha * 0.9);
      ctx.beginPath(); ctx.arc(wx, wy, 2.0, 0, Math.PI * 2); ctx.fill();
    }

    // 6. Slingshot comets & tapered trails
    ctx.lineCap = 'round';
    for (const c of this.comets) {
      const fade = Math.max(0, 1 - c.age / c.maxAge);
      const col = pal[c.tone];
      for (let k = 1; k < c.trail.length; k++) {
        const frac = k / c.trail.length;
        ctx.strokeStyle = rgba(col, fade * frac * 0.78);
        ctx.lineWidth = 0.6 + frac * 1.6;
        ctx.beginPath();
        ctx.moveTo(gx(c.trail[k - 1]!.x), gy(c.trail[k - 1]!.y));
        ctx.lineTo(gx(c.trail[k]!.x), gy(c.trail[k]!.y));
        ctx.stroke();
      }
      const hx = gx(c.x), hy = gy(c.y);
      ctx.fillStyle = rgba(pal.core, fade * 0.96);
      ctx.beginPath(); ctx.arc(hx, hy, 1.75, 0, Math.PI * 2); ctx.fill();
    }

    // 7. Expanding perihelion / supernova rings
    for (const rg of this.rings) {
      const t = rg.age / rg.maxAge;
      const r = 3 + t * rg.maxR;
      ctx.strokeStyle = rgba(rg.warm ? pal.warm : pal.accent, (1 - t) * 0.68);
      ctx.lineWidth = 1.15 - t * 0.5;
      ctx.beginPath(); ctx.arc(gx(rg.x), gy(rg.y), r, 0, Math.PI * 2); ctx.stroke();
    }

    // 8. Quiet top-right telemetry tag
    if (uw >= 190 && (this.aiTag || this.wells.length > 0)) {
      ctx.save();
      ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(pal.hud, 0.72);
      const tag = this.wells.length ? `GRAVITY WELL · ${this.aiTag || 'ORBIT'}` : `ORBIT · ${this.aiTag}`;
      ctx.fillText(tag, padX + uw, 8.5);
      ctx.restore();
    }
  }
}
