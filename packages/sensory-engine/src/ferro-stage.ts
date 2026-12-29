/**
 * Ferrofluid & Lissajous Sculpture (`ferro`) — Transparent 56px Magnetic Liquid Wave + Phase Scope.
 * Real 1D 64-node spring-damper wave equation with nonlinear magnetic peak sharpening creates
 * glossy ferrofluid spikes across the composer edge, paired with a live vector Lissajous harmonic
 * oscilloscope on the right whose ratio shifts with every struck MIDI pitch.
 * Strictly borderless (0 roundRect, 0 clip, 0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, formatMidiNoteLabel, inferLanternTag, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

const NODES = 64;
const RATIOS: readonly [number, number][] = [[3, 2], [4, 3], [5, 4], [5, 3], [2, 1], [3, 4]];
const ENV = Float32Array.from({ length: NODES }, (_, i) => Math.sin((i / (NODES - 1)) * Math.PI));

interface MagPole { x: number; age: number; maxAge: number; strength: number; }

export class FerroStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private phase = 0;
  private energy = 0;
  private ratioIdx = 0;
  private lastNote = '';
  private readonly u = new Float32Array(NODES);
  private readonly v = new Float32Array(NODES);
  private readonly nextU = new Float32Array(NODES);
  private readonly yPts = new Float32Array(NODES);
  private readonly poles: MagPole[] = [];

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) {
      this.aiTag = inferLanternTag(orbMode);
      this.energy = Math.max(this.energy, 0.34);
    } else if (this.energy < 0.02) {
      this.aiTag = '';
    }
  }

  private injectImpulse(xRatio: number, strength: number, widthNodes = 3.2): void {
    const center = Math.max(2, Math.min(NODES - 3, xRatio * (NODES - 1)));
    const inv2 = 1 / Math.max(1.2, widthNodes * widthNodes);
    for (let i = 1; i < NODES - 1; i++) {
      const d = i - center;
      const w = Math.exp(-d * d * inv2);
      if (w > 0.03) this.v[i] = Math.max(-2.6, Math.min(2.6, this.v[i]! + strength * w));
    }
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.06, Math.min(0.94, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    this.energy = Math.min(1, Math.max(this.energy, 0.4 + intensity * 0.56));
    if (typeof evt.midi === 'number') {
      this.ratioIdx = Math.abs(Math.round(evt.midi)) % RATIOS.length;
      this.lastNote = formatMidiNoteLabel(evt.midi);
    } else {
      this.ratioIdx = (this.ratioIdx + 1) % RATIOS.length;
    }
    this.injectImpulse(xr, isSend ? 1.85 : 1.05 + intensity * 0.65, isSend ? 5.2 : 2.8);
    if (isSend) {
      this.injectImpulse(Math.max(0.1, xr - 0.18), 0.9, 2.4);
      this.injectImpulse(Math.min(0.9, xr + 0.18), 0.9, 2.4);
    }
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.06, Math.min(0.94, xRatio));
    this.energy = Math.min(1, this.energy + 0.68);
    if (this.poles.length >= 3) this.poles.shift();
    this.poles.push({ x: xr, age: 0, maxAge: 1.5, strength: 1.45 });
    this.injectImpulse(xr, 1.95, 3.8);
    const idx = Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length));
    const midi = PENTATONIC_CLICK_MIDI[idx]!;
    this.ratioIdx = idx % RATIOS.length;
    this.lastNote = formatMidiNoteLabel(midi);
    return { action: 'solo', xRatio: xr, midi, bonusMidi: midi + 12 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption);
    this.energy = Math.min(1, this.energy + 0.45);
    const isHappy = mood === 'happy' || mood === 'done';
    this.injectImpulse(0.32, isHappy ? 1.5 : 0.95, 4.0);
    this.injectImpulse(0.64, isHappy ? 1.5 : 0.85, 4.0);
  }

  step(dtMs: number): number {
    const dt = Math.min(0.04, Math.max(0.008, dtMs / 1000));
    this.phase += dt * (this.aiWorking ? 2.4 : 1.1 + this.energy * 2.2);
    const floorE = this.aiWorking ? 0.30 : 0;
    this.energy = Math.max(floorE, this.energy * Math.pow(0.18, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;

    // Gentle standing magnetic resonance while AI is actively streaming
    if (this.aiWorking) {
      const idxA = Math.floor((0.28 + Math.sin(this.phase * 0.7) * 0.20) * (NODES - 1));
      const idxB = Math.floor((0.58 + Math.cos(this.phase * 0.55) * 0.16) * (NODES - 1));
      if (idxA > 1 && idxA < NODES - 2) this.v[idxA]! += Math.sin(this.phase * 3.2) * 0.34;
      if (idxB > 1 && idxB < NODES - 2) this.v[idxB]! += Math.cos(this.phase * 2.7) * 0.28;
    }

    // Active pointer magnetic poles pull liquid spikes upward
    for (let i = this.poles.length - 1; i >= 0; i--) {
      const p = this.poles[i]!;
      p.age += dt;
      if (p.age >= p.maxAge) { this.poles.splice(i, 1); continue; }
      const fade = 1 - p.age / p.maxAge;
      this.injectImpulse(p.x, fade * 0.36, 2.5);
    }

    // Coupled 1D damped wave equation with spring restoring force
    const tension = 165 * dt;
    const spring = 28 * dt;
    const damp = Math.pow(0.06, dt);
    let maxAmp = 0;
    for (let i = 1; i < NODES - 1; i++) {
      const lap = this.u[i - 1]! + this.u[i + 1]! - 2 * this.u[i]!;
      let vel = (this.v[i]! + (lap * tension - this.u[i]! * spring)) * damp;
      vel = Math.max(-3.2, Math.min(3.2, vel));
      this.v[i] = vel;
      const val = Math.max(-1.25, Math.min(1.25, this.u[i]! + vel * dt * 11));
      this.nextU[i] = Math.abs(val) < 0.002 && Math.abs(vel) < 0.004 ? 0 : val;
      maxAmp = Math.max(maxAmp, Math.abs(this.nextU[i]!));
    }
    this.nextU[0] = 0; this.nextU[NODES - 1] = 0;
    this.u.set(this.nextU);
    return Math.max(this.energy, maxAmp, this.poles.length ? 0.35 : 0);
  }

  reset(): void {
    this.energy = 0; this.u.fill(0); this.v.fill(0); this.nextU.fill(0); this.poles.length = 0;
    if (!this.aiWorking) this.aiTag = '';
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2);
    const pal = resolveMelodyHopPalette(isDark, accentHex);
    const baseY = h - 3.5;
    const showScope = uw >= 260;
    const waveW = showScope ? uw - 56 : uw;

    // 1. Subtle magnetic field arcs when energized
    if (this.energy > 0.14 || this.aiWorking) {
      const fa = Math.min(0.32, 0.08 + this.energy * 0.24);
      ctx.strokeStyle = rgba(pal.harmony, fa);
      ctx.lineWidth = 0.75;
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        const cx = padX + waveW * (k === 0 ? 0.34 : 0.66);
        const rx = waveW * 0.18 + k * 8;
        ctx.ellipse(cx, baseY, rx, 14 + this.energy * 16, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 2. Glossy ferrofluid liquid meniscus with nonlinear magnetic peak sharpening
    const invN = 1 / (NODES - 1);
    for (let i = 0; i < NODES; i++) {
      const frac = i * invN;
      const raw = Math.abs(this.u[i]!) + (this.aiWorking ? 0.06 * Math.abs(Math.sin(frac * 14 + this.phase * 1.4)) : 0);
      // Nonlinear sharpening creates authentic ferrofluid Rosensweig spikes!
      const spike = Math.pow(Math.min(1.2, raw), 1.25) * 28 * ENV[i]!;
      this.yPts[i] = baseY - 2.2 - spike;
    }

    const fillGrad = ctx.createLinearGradient(0, baseY - 30, 0, baseY);
    fillGrad.addColorStop(0, rgba(pal.accent, isDark ? 0.62 : 0.50));
    fillGrad.addColorStop(0.55, rgba(pal.harmony, isDark ? 0.32 : 0.26));
    fillGrad.addColorStop(1, rgba(pal.accent, 0.04));
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.moveTo(padX, baseY);
    for (let i = 0; i < NODES; i++) ctx.lineTo(padX + i * invN * waveW, this.yPts[i]!);
    ctx.lineTo(padX + waveW, baseY);
    ctx.closePath();
    ctx.fill();

    // Specular metallic ridge highlight along the ferrofluid crest
    const crestGrad = ctx.createLinearGradient(padX, 0, padX + waveW, 0);
    crestGrad.addColorStop(0, rgba(pal.specular, 0));
    crestGrad.addColorStop(0.12, rgba(pal.specular, isDark ? 0.85 : 0.72));
    crestGrad.addColorStop(0.5, rgba(pal.accent, 0.96));
    crestGrad.addColorStop(0.88, rgba(pal.warm, isDark ? 0.82 : 0.68));
    crestGrad.addColorStop(1, rgba(pal.specular, 0));
    ctx.strokeStyle = crestGrad;
    ctx.lineWidth = 1.55;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < NODES; i++) {
      const px = padX + i * invN * waveW;
      if (i === 0) ctx.moveTo(px, this.yPts[i]!);
      else ctx.lineTo(px, this.yPts[i]!);
    }
    ctx.stroke();

    // Active pointer magnetic pole indicator
    for (const p of this.poles) {
      const fade = 1 - p.age / p.maxAge;
      const px = padX + p.x * waveW;
      ctx.strokeStyle = rgba(pal.warm, fade * 0.75);
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(px, baseY - 2); ctx.lineTo(px, 12); ctx.stroke();
      ctx.fillStyle = rgba(pal.specular, fade * 0.9);
      ctx.beginPath(); ctx.arc(px, 12, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    // 3. Precision vector Lissajous harmonic oscilloscope (right dial)
    if (showScope) {
      const cx = padX + uw - 22, cy = h * 0.52, r = 15;
      ctx.strokeStyle = rgba(pal.accent, isDark ? 0.22 : 0.18);
      ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.arc(cx, cy, r + 2, 0, Math.PI * 2); ctx.stroke();
      // Subtle crosshair reticle
      ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();

      const [fa, fb] = RATIOS[this.ratioIdx]!;
      const amp = r * (0.48 + Math.min(0.46, this.energy * 0.46));
      ctx.strokeStyle = rgba(this.energy > 0.55 ? pal.warm : pal.accent, isDark ? 0.90 : 0.82);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      const steps = 64;
      for (let s = 0; s <= steps; s++) {
        const t = (s / steps) * Math.PI * 2;
        const lx = cx + Math.sin(fa * t + this.phase * 1.1) * amp;
        const ly = cy + Math.sin(fb * t) * amp * 0.88;
        if (s === 0) ctx.moveTo(lx, ly); else ctx.lineTo(lx, ly);
      }
      ctx.stroke();
    }

    if (uw >= 190 && (this.aiTag || this.lastNote)) {
      ctx.save();
      ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(pal.hud, 0.72);
      const label = ['FERRO', this.aiTag, this.lastNote].filter(Boolean).join(' · ');
      ctx.fillText(label, padX + 2, 8.5);
      ctx.restore();
    }
  }
}
