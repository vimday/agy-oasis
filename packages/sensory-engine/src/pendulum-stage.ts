/**
 * Pendulum Wave (`pendulum`) — Transparent 56px Mach's Wave Pendulum & Harmonic Catenary.
 * 21 hairline filaments descend from an invisible datum with linearly incremented frequencies
 * (ω_i = 2.6 + i*0.24) and arched lengths (L_i = 24 + 14*sin(π·i/20)) forming a tranquil
 * catenary arch at 0fps rest. Keystrokes pluck Gaussian-coupled braided waves; clicks launch
 * counter-propagating solitons; AI working sustains a Foucault wave. Borderless (0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

const N = 21, TOP_Y = 4.5, MAX_SOL = 4;

export class PendulumStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private clock = 0; private energy = 0; private bowFlash = 0; private cascade = 0;
  private goldFlash = 0; private emberFlash = 0; private dampFlash = 0; private solCursor = 0;
  private readonly omega = new Float32Array(N); private readonly len = new Float32Array(N);
  private readonly amp = new Float32Array(N); private readonly phase = new Float32Array(N);
  private readonly glow = new Float32Array(N); private readonly prevX = new Float32Array(N);
  private readonly prevY = new Float32Array(N); private readonly bxBuf = new Float32Array(N);
  private readonly byBuf = new Float32Array(N); private readonly solX = new Float32Array(MAX_SOL);
  private readonly solAge = new Float32Array(MAX_SOL); private readonly solMax = new Float32Array(MAX_SOL);

  constructor() {
    for (let i = 0; i < N; i++) { this.omega[i] = 2.6 + i * 0.24; this.len[i] = 24 + 14 * Math.sin((Math.PI * i) / (N - 1)); }
    this.seedRest();
  }

  private seedRest(): void {
    this.amp.fill(0); this.phase.fill(0); this.glow.fill(0); this.solAge.fill(9); this.solMax.fill(1);
    for (let i = 0; i < N; i++) { this.prevX[i] = i / (N - 1); this.prevY[i] = (TOP_Y + this.len[i]!) / this.height; }
  }

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) {
      this.aiTag = inferLanternTag(orbMode); this.energy = Math.max(this.energy, 0.36);
      for (let i = 0; i < N; i++) this.amp[i] = Math.max(this.amp[i]!, 0.36);
    } else if (this.energy < 0.02) this.aiTag = '';
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.04, Math.min(0.96, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    this.energy = Math.min(1, Math.max(this.energy, 0.42 + intensity * 0.54));
    if (evt.special === 'space') {
      this.bowFlash = 1;
      for (let i = 0; i < N; i++) {
        const arch = Math.sin((Math.PI * i) / (N - 1));
        this.phase[i] = Math.PI * 0.42; this.amp[i] = Math.min(1, Math.max(this.amp[i]!, 0.54 + arch * 0.32)); this.glow[i] = Math.max(this.glow[i]!, 0.58 + arch * 0.26);
      }
      return;
    }
    if (evt.special === 'backspace') {
      this.dampFlash = 0.9;
      for (let i = N - 3; i < N; i++) { this.amp[i] = this.amp[i]! * 0.22; this.glow[i] = Math.max(this.glow[i]!, 0.44); }
      return;
    }
    if (isSend) {
      this.cascade = 1;
      for (let i = 0; i < N; i++) {
        const arch = Math.sin((Math.PI * i) / (N - 1));
        this.phase[i] = i * 0.381966; this.amp[i] = Math.min(1, Math.max(this.amp[i]!, 0.72 + arch * 0.26)); this.glow[i] = Math.max(this.glow[i]!, 0.86);
      }
      return;
    }
    const k = Math.max(0, Math.min(N - 1, Math.round(xr * (N - 1))));
    const pitchBias = typeof evt.midi === 'number' ? Math.max(-1, Math.min(1, (evt.midi - 66) / 18)) : 0;
    for (let d = -2; d <= 2; d++) {
      const j = k + d;
      if (j < 0 || j >= N) continue;
      const w = Math.exp(-d * d * 0.46);
      this.amp[j] = Math.min(1, Math.max(this.amp[j]!, 0.34) + (0.42 + intensity * 0.38) * w);
      this.phase[j] = this.phase[j]! + (0.48 + pitchBias * 0.28) * w;
      this.glow[j] = Math.min(1, Math.max(this.glow[j]!, (0.65 + intensity * 0.35) * w));
    }
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.05, Math.min(0.95, xRatio));
    this.energy = Math.min(1, this.energy + 0.65);
    const k = Math.max(0, Math.min(N - 1, Math.round(xr * (N - 1))));
    for (let d = -2; d <= 2; d++) {
      const j = k + d;
      if (j < 0 || j >= N) continue;
      const w = Math.exp(-d * d * 0.55);
      this.amp[j] = Math.min(1, Math.max(this.amp[j]!, 0.92 * w)); this.glow[j] = Math.min(1, Math.max(this.glow[j]!, w)); this.phase[j] = Math.PI * 0.48 + d * 0.28;
    }
    const slot = this.solCursor++ % MAX_SOL;
    this.solX[slot] = xr; this.solAge[slot] = 0; this.solMax[slot] = 1.1;
    const midi = PENTATONIC_CLICK_MIDI[Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length))]!;
    return { action: 'pluck', xRatio: xr, midi, bonusMidi: midi + 12 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption); this.energy = Math.min(1, this.energy + 0.48);
    if (mood === 'happy' || mood === 'done') {
      this.goldFlash = 1; this.cascade = 0.85;
      for (let i = 0; i < N; i++) { this.phase[i] = Math.PI * 0.42; this.amp[i] = Math.max(this.amp[i]!, 0.72); this.glow[i] = 0.95; }
    } else if (mood === 'error') {
      this.emberFlash = 1;
      for (let i = 0; i < N; i++) {
        this.phase[i] = (i & 1) === 0 ? Math.PI * 0.45 : -Math.PI * 0.45;
        this.amp[i] = Math.max(this.amp[i]!, 0.68); this.glow[i] = 0.92;
      }
    } else {
      for (let i = 6; i <= 14; i++) {
        const w = 1 - Math.abs(i - 10) / 5;
        this.amp[i] = Math.min(1, Math.max(this.amp[i]!, 0.48 * w)); this.glow[i] = Math.max(this.glow[i]!, 0.65 * w);
      }
    }
  }

  step(dtMs: number): number {
    const dt = Math.min(0.05, Math.max(0.008, dtMs / 1000));
    this.clock += dt * (this.aiWorking ? 1.08 : 0.9 + this.energy * 0.45);
    this.energy = Math.max(this.aiWorking ? 0.36 : 0, this.energy * Math.pow(0.22, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;
    this.bowFlash = Math.max(0, this.bowFlash - dt * 1.45); this.cascade = Math.max(0, this.cascade - dt * 0.95);
    this.goldFlash = Math.max(0, this.goldFlash - dt * 0.95); this.emberFlash = Math.max(0, this.emberFlash - dt * 1.5);
    this.dampFlash = Math.max(0, this.dampFlash - dt * 2.4);

    let solActive = false;
    for (let s = 0; s < MAX_SOL; s++) {
      if (this.solAge[s]! >= this.solMax[s]!) continue;
      this.solAge[s] = this.solAge[s]! + dt;
      const dist = this.solAge[s]! * 0.82, fade = Math.max(0, 1 - this.solAge[s]! / this.solMax[s]!);
      const lx = this.solX[s]! - dist, rx = this.solX[s]! + dist;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        if (Math.abs(u - lx) < 0.045 || Math.abs(u - rx) < 0.045) {
          this.amp[i] = Math.min(1, Math.max(this.amp[i]!, 0.62 * fade));
          this.glow[i] = Math.min(1, Math.max(this.glow[i]!, 0.85 * fade));
        }
      }
      if (this.solAge[s]! < this.solMax[s]!) solActive = true;
    }

    let maxAmp = 0;
    const damp = Math.pow(0.26, dt), glowDamp = Math.pow(0.18, dt);
    for (let i = 0; i < N; i++) {
      const a0 = this.amp[i]!, s0 = Math.sin(this.phase[i]!) * a0, l = this.len[i]!;
      this.prevX[i] = i / (N - 1) + (s0 * l * 0.34) / 480;
      this.prevY[i] = (TOP_Y + l + s0 * 5.6 - s0 * s0 * 4.2) / this.height;
      if (this.aiWorking) {
        const floor = 0.40 + 0.08 * Math.sin(this.clock * 0.95 + i * 0.34);
        this.amp[i] = Math.max(0.32, a0 + (Math.max(floor, a0 * damp) - a0) * Math.min(1, dt * 4.5));
        this.glow[i] = Math.max(0.22 + 0.14 * Math.abs(Math.sin(this.phase[i]!)), this.glow[i]! * glowDamp);
      } else {
        const nextA = a0 * damp, nextG = this.glow[i]! * glowDamp;
        this.amp[i] = nextA < 0.008 ? 0 : nextA; this.glow[i] = nextG < 0.008 ? 0 : nextG;
      }
      if (this.amp[i]! > 0) this.phase[i] = this.phase[i]! + this.omega[i]! * dt;
      if (this.amp[i]! > maxAmp) maxAmp = this.amp[i]!;
    }
    return Math.max(this.energy, maxAmp, this.cascade, this.bowFlash, this.goldFlash, this.emberFlash, solActive ? 0.32 : 0);
  }

  reset(): void {
    this.energy = 0; this.bowFlash = 0; this.cascade = 0; this.goldFlash = 0; this.emberFlash = 0; this.dampFlash = 0;
    this.seedRest();
    if (!this.aiWorking) this.aiTag = '';
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2), scaleY = h / this.height;
    const pal = resolveMelodyHopPalette(isDark, accentHex), emberCol = isDark ? '248,113,92' : '202,64,46';

    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), ax = padX + u * uw, s = Math.sin(this.phase[i]!) * this.amp[i]!, l = this.len[i]! * scaleY;
      this.bxBuf[i] = ax + s * l * 0.34;
      this.byBuf[i] = TOP_Y * scaleY + l + (s * 5.6 - s * s * 4.2) * scaleY;
    }

    // 1. Subtle edge-faded suspension datum & glowing phase-envelope spline
    const dGrad = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    dGrad.addColorStop(0, rgba(pal.staff, 0)); dGrad.addColorStop(0.14, rgba(pal.staff, isDark ? 0.16 : 0.18));
    dGrad.addColorStop(0.5, rgba(pal.staff, isDark ? 0.24 : 0.26)); dGrad.addColorStop(0.86, rgba(pal.staff, isDark ? 0.16 : 0.18));
    dGrad.addColorStop(1, rgba(pal.staff, 0));
    ctx.strokeStyle = dGrad; ctx.lineWidth = 0.65;
    ctx.beginPath(); ctx.moveTo(padX, TOP_Y * scaleY); ctx.lineTo(padX + uw, TOP_Y * scaleY); ctx.stroke();

    const envBoost = Math.max(this.cascade, this.bowFlash * 0.8, this.goldFlash, this.aiWorking ? 0.42 : 0);
    const envCol = this.emberFlash > 0.2 ? emberCol : (this.goldFlash > 0.15 || this.cascade > 0.2) ? pal.warm : pal.accent;
    const envGrad = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    const envA = (isDark ? 0.20 : 0.22) + envBoost * (isDark ? 0.58 : 0.50);
    envGrad.addColorStop(0, rgba(envCol, envA * 0.12)); envGrad.addColorStop(0.15, rgba(envCol, envA * 0.85));
    envGrad.addColorStop(0.5, rgba(this.goldFlash > 0.2 ? pal.specular : envCol, Math.min(0.92, envA * 1.15)));
    envGrad.addColorStop(0.85, rgba(pal.harmony, envA * 0.85)); envGrad.addColorStop(1, rgba(pal.harmony, envA * 0.12));
    ctx.strokeStyle = envGrad; ctx.lineWidth = 0.85 + envBoost * 0.85; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(this.bxBuf[0]!, this.byBuf[0]!);
    for (let i = 1; i < N - 1; i++) {
      ctx.quadraticCurveTo(this.bxBuf[i]!, this.byBuf[i]!, (this.bxBuf[i]! + this.bxBuf[i + 1]!) * 0.5, (this.byBuf[i]! + this.byBuf[i + 1]!) * 0.5);
    }
    ctx.lineTo(this.bxBuf[N - 1]!, this.byBuf[N - 1]!); ctx.stroke();

    // 2. Pointer acoustic ripple rings & counter-propagating soliton glints
    for (let s = 0; s < MAX_SOL; s++) {
      if (this.solAge[s]! >= this.solMax[s]!) continue;
      const t = this.solAge[s]! / this.solMax[s]!, a = Math.max(0, 1 - t), sx = padX + this.solX[s]! * uw;
      const sy = (TOP_Y + 24 + 14 * Math.sin(Math.PI * this.solX[s]!)) * scaleY;
      ctx.strokeStyle = rgba(pal.warm, a * 0.62); ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(sx, sy, 3.5 + t * 18, 0, Math.PI * 2); ctx.stroke();
      const dist = this.solAge[s]! * 0.82;
      for (let d = -1; d <= 1; d += 2) {
        const u = this.solX[s]! + d * dist;
        if (u <= 0.02 || u >= 0.98) continue;
        ctx.fillStyle = rgba(pal.specular, a * 0.85);
        ctx.beginPath(); ctx.arc(padX + u * uw, (TOP_Y + 24 + 14 * Math.sin(Math.PI * u)) * scaleY, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 3. 21 hairline filaments, motion trails & specular luminous bobs
    const bobBase = isDark ? pal.staff : '82,92,108';
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), ax = padX + u * uw, bx = this.bxBuf[i]!, by = this.byBuf[i]!;
      const g = this.glow[i]!, s = Math.sin(this.phase[i]!) * this.amp[i]!;
      const edgeA = Math.min(1, 0.42 + Math.sin(u * Math.PI) * 0.78);
      const tone = this.emberFlash > 0.25 ? emberCol : (i >= N - 3 && this.dampFlash > 0.12) ? pal.harmony : (this.goldFlash > 0.18 || g > 0.62) ? pal.warm : (i & 1) === 0 ? pal.accent : pal.harmony;
      ctx.strokeStyle = rgba(g > 0.2 ? tone : pal.staff, ((isDark ? 0.24 : 0.26) + g * 0.44) * edgeA);
      ctx.lineWidth = 0.65 + g * 0.35;
      ctx.beginPath(); ctx.moveTo(ax, TOP_Y * scaleY); ctx.lineTo(bx, by); ctx.stroke();
      if (this.amp[i]! > 0.04) {
        ctx.strokeStyle = rgba(tone, Math.min(0.45, this.amp[i]! * 0.36) * edgeA); ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.moveTo(padX + this.prevX[i]! * uw, this.prevY[i]! * h); ctx.lineTo(bx, by); ctx.stroke();
      }
      const r = (2.35 + Math.sin(u * Math.PI) * 0.75) * (1 + s * 0.14);
      if (g > 0.08 || this.goldFlash > 0.1) {
        const ha = Math.max(g, this.goldFlash) * (isDark ? 0.46 : 0.34) * edgeA;
        const hg = ctx.createRadialGradient(bx, by, 0.4, bx, by, r * 3.1);
        hg.addColorStop(0, rgba(pal.specular, ha)); hg.addColorStop(0.45, rgba(tone, ha * 0.65)); hg.addColorStop(1, rgba(tone, 0));
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(bx, by, r * 3.1, 0, Math.PI * 2); ctx.fill();
      }
      const bg = ctx.createRadialGradient(bx - r * 0.34, by - r * 0.34, 0.2, bx, by, r);
      bg.addColorStop(0, rgba(pal.specular, (isDark ? 0.96 : 0.92) * edgeA));
      bg.addColorStop(0.55, rgba(g > 0.12 ? tone : (isDark ? pal.accent : bobBase), (isDark ? 0.84 : 0.76) * edgeA));
      bg.addColorStop(1, rgba(isDark ? pal.eye : bobBase, (isDark ? 0.90 : 0.82) * edgeA));
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }

    if (uw >= 190 && this.aiTag) {
      ctx.save(); ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(pal.hud, 0.72);
      ctx.fillText(`PENDULUM · ${this.aiTag}`, padX + uw, 8.5); ctx.restore();
    }
  }
}
