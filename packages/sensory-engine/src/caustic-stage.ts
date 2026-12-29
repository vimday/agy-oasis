/**
 * Caustic Loom (`caustic`) — Transparent 56px Refractive Optics & Spectral Caustics.
 * Three diamond-cut glass prisms float along an optical horizon; keystrokes fire collimated
 * beams split via Snell-law dispersion into spectral fans & caustic interference ribbons;
 * clicks drop parabolic focus lenses; AI working sweeps prism precession. Borderless (0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, pushCap, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

interface GlassPrism {
  x: number; y: number; rx: number; ry: number;
  baseAngle: number; tilt: number; targetTilt: number; glow: number;
}
interface LightBeam {
  srcX: number; prismIdx: number; incidence: number; age: number; maxAge: number;
  strength: number; collapsed: boolean; warmTint: boolean;
}
interface FocusLens { x: number; y: number; age: number; maxAge: number; }

const DISPERSION_N = [1.47, 1.54, 1.62] as const;
const CAUSTIC_SAMPLES = 44;

function snellDeflect(incidence: number, n2: number): number {
  return Math.asin(Math.max(-0.92, Math.min(0.92, Math.sin(incidence) / n2))) * 1.85;
}
function drawGlow(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c0: string, a0: number, c1: string, a1: number,
): void {
  const g = ctx.createRadialGradient(x, y, 0.3, x, y, r);
  g.addColorStop(0, rgba(c0, a0)); g.addColorStop(0.5, rgba(c1, a1)); g.addColorStop(1, rgba(c1, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

export class CausticStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private phase = 0;
  private energy = 0;
  private tirSweep = 0;
  private collapse = 0;
  private wavelengthNm = 0;
  private seq = 0;
  private readonly causticBuf = new Float32Array(CAUSTIC_SAMPLES);
  private readonly prisms: GlassPrism[] = [
    { x: 0.24, y: 0.44, rx: 10.5, ry: 12.0, baseAngle: -0.14, tilt: -0.14, targetTilt: -0.14, glow: 0 },
    { x: 0.50, y: 0.40, rx: 12.0, ry: 13.5, baseAngle: 0.04, tilt: 0.04, targetTilt: 0.04, glow: 0 },
    { x: 0.76, y: 0.44, rx: 10.5, ry: 12.0, baseAngle: 0.14, tilt: 0.14, targetTilt: 0.14, glow: 0 },
  ];
  private readonly beams: LightBeam[] = [];
  private readonly lenses: FocusLens[] = [];

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) { this.aiTag = inferLanternTag(orbMode); this.energy = Math.max(this.energy, 0.34); }
    else if (!this.beams.length && !this.lenses.length) this.aiTag = '';
  }

  private nearestPrism(xr: number): number {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < this.prisms.length; i++) {
      const d = Math.abs(this.prisms[i]!.x - xr);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  private updateWavelength(midi?: number): void {
    if (typeof midi === 'number') this.wavelengthNm = Math.round(420 + Math.max(0, Math.min(1, (midi - 48) / 40)) * 230);
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.06, Math.min(0.94, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    this.energy = Math.min(1, Math.max(this.energy, 0.38 + intensity * 0.54));
    this.updateWavelength(evt.midi);
    const pitchNorm = typeof evt.midi === 'number'
      ? Math.max(-1, Math.min(1, (evt.midi - 66) / 18)) : (((this.seq++ * 7) % 11) - 5) / 5;

    if (evt.special === 'backspace') {
      this.collapse = 1;
      const idx = this.nearestPrism(xr);
      this.prisms[idx]!.glow = 0.9;
      pushCap(this.beams, 12, { srcX: xr, prismIdx: idx, incidence: 0.08, age: 0, maxAge: 0.72, strength: 0.9, collapsed: true, warmTint: false });
      return;
    }
    if (isSend) {
      this.tirSweep = 1;
      for (let i = 0; i < this.prisms.length; i++) {
        const p = this.prisms[i]!;
        p.targetTilt = p.baseAngle + pitchNorm * 0.22; p.glow = 1;
        pushCap(this.beams, 12, { srcX: Math.max(0.08, Math.min(0.92, p.x + (i - 1) * 0.07)), prismIdx: i, incidence: 0.34 + pitchNorm * 0.24, age: 0, maxAge: 1.05, strength: 1, collapsed: false, warmTint: true });
      }
      return;
    }
    const idx = this.nearestPrism(xr), prism = this.prisms[idx]!;
    prism.targetTilt = prism.baseAngle + pitchNorm * 0.32;
    prism.glow = Math.min(1, Math.max(prism.glow, 0.55 + intensity * 0.45));
    pushCap(this.beams, 12, { srcX: xr, prismIdx: idx, incidence: Math.max(-0.62, Math.min(0.62, (prism.x - xr) * 1.45 + pitchNorm * 0.28)), age: 0, maxAge: 0.95, strength: 0.55 + intensity * 0.45, collapsed: false, warmTint: evt.special === 'space' });
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.06, Math.min(0.94, xRatio)), idx = this.nearestPrism(xr);
    this.energy = Math.min(1, this.energy + 0.62);
    pushCap(this.lenses, 3, { x: xr, y: 0.50, age: 0, maxAge: 1.85 });
    this.prisms[idx]!.glow = 1;
    pushCap(this.beams, 12, { srcX: xr, prismIdx: idx, incidence: (this.prisms[idx]!.x - xr) * 1.3, age: 0, maxAge: 1.05, strength: 0.95, collapsed: false, warmTint: true });
    const midi = PENTATONIC_CLICK_MIDI[Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length))]!;
    this.updateWavelength(midi);
    return { action: 'focus', xRatio: xr, midi, bonusMidi: midi + 12 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption);
    this.energy = Math.min(1, this.energy + 0.46);
    if (mood === 'happy' || mood === 'done') { this.tirSweep = 1; for (const p of this.prisms) p.glow = 1; }
    else if (mood === 'error') { this.collapse = 0.85; this.prisms[1]!.glow = 0.95; }
    else this.prisms[this.seq++ % this.prisms.length]!.glow = 0.85;
  }

  step(dtMs: number): number {
    const dt = Math.min(0.05, Math.max(0.008, dtMs / 1000));
    this.phase += dt * (this.aiWorking ? 1.35 : 0.6 + this.energy * 1.3);
    this.energy = Math.max(this.aiWorking ? 0.34 : 0, this.energy * Math.pow(0.16, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;
    this.tirSweep = Math.max(0, this.tirSweep - dt * 1.35);
    this.collapse = Math.max(0, this.collapse - dt * 3.1);

    for (let i = 0; i < this.prisms.length; i++) {
      const p = this.prisms[i]!;
      const goal = this.aiWorking
        ? p.baseAngle + Math.sin(this.phase * 1.2 + i * 1.9) * 0.22
        : p.baseAngle + (p.targetTilt - p.baseAngle) * Math.min(1, this.energy * 1.4);
      p.tilt += (goal - p.tilt) * Math.min(1, dt * 6.5);
      p.glow = Math.max(this.aiWorking ? 0.26 : 0, p.glow * Math.pow(0.14, dt));
      if (p.glow < 0.008 && !this.aiWorking) p.glow = 0;
    }
    for (let i = this.beams.length - 1; i >= 0; i--) if ((this.beams[i]!.age += dt) >= this.beams[i]!.maxAge) this.beams.splice(i, 1);
    for (let i = this.lenses.length - 1; i >= 0; i--) if ((this.lenses[i]!.age += dt) >= this.lenses[i]!.maxAge) this.lenses.splice(i, 1);
    return Math.max(this.energy, this.tirSweep, this.collapse, this.beams.length ? 0.34 : 0, this.lenses.length ? 0.34 : 0);
  }

  reset(): void {
    this.energy = 0; this.tirSweep = 0; this.collapse = 0; this.wavelengthNm = 0;
    this.beams.length = 0; this.lenses.length = 0;
    for (const p of this.prisms) { p.tilt = p.baseAngle; p.targetTilt = p.baseAngle; p.glow = 0; }
    if (!this.aiWorking) this.aiTag = '';
  }

  private drawPrism(
    ctx: CanvasRenderingContext2D, px: number, py: number, p: GlassPrism,
    isDark: boolean, accent: string, harmony: string, core: string,
  ): void {
    ctx.save(); ctx.translate(px, py); ctx.rotate(p.tilt);
    const { rx, ry } = p;
    const bodyA = (isDark ? 0.14 : 0.16) + p.glow * 0.22;
    const fill = ctx.createLinearGradient(-rx, -ry, rx, ry);
    fill.addColorStop(0, rgba(core, bodyA * 0.95)); fill.addColorStop(0.5, rgba(accent, bodyA * 0.65)); fill.addColorStop(1, rgba(harmony, bodyA * 0.4));
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(0, -ry); ctx.lineTo(rx, 0); ctx.lineTo(0, ry); ctx.lineTo(-rx, 0); ctx.closePath(); ctx.fill();
    // Faceted crystal bevel & internal specular ridge
    ctx.strokeStyle = rgba(core, (isDark ? 0.34 : 0.44) + p.glow * 0.42); ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.moveTo(0, -ry); ctx.lineTo(rx * 0.28, -ry * 0.12); ctx.lineTo(0, ry);
    ctx.moveTo(-rx, 0); ctx.lineTo(rx * 0.28, -ry * 0.12); ctx.lineTo(rx, 0); ctx.stroke();

    ctx.strokeStyle = rgba(p.glow > 0.3 ? core : accent, (isDark ? 0.48 : 0.56) + p.glow * 0.36); ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.moveTo(0, -ry); ctx.lineTo(rx, 0); ctx.lineTo(0, ry); ctx.lineTo(-rx, 0); ctx.closePath(); ctx.stroke();
    if (p.glow > 0.08) drawGlow(ctx, 0, 0, ry * 1.45, core, p.glow * 0.42, accent, p.glow * 0.2);
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2), pal = resolveMelodyHopPalette(isDark, accentHex), baseY = h - 3.5;
    const gx = (nx: number) => padX + nx * uw, gy = (ny: number) => ny * h;

    // 1. Optical horizon hairline & rangefinder vernier ticks
    const hGrad = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    hGrad.addColorStop(0, rgba(pal.accent, 0)); hGrad.addColorStop(0.14, rgba(pal.accent, isDark ? 0.24 : 0.26));
    hGrad.addColorStop(0.5, rgba(pal.specular, isDark ? 0.22 : 0.18)); hGrad.addColorStop(0.86, rgba(pal.harmony, isDark ? 0.24 : 0.26));
    hGrad.addColorStop(1, rgba(pal.harmony, 0));
    ctx.strokeStyle = hGrad; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(padX, baseY); ctx.lineTo(padX + uw, baseY); ctx.stroke();
    ctx.strokeStyle = rgba(pal.staff, isDark ? 0.28 : 0.30);
    for (let i = 1; i < 16; i++) {
      const tx = padX + (i / 16) * uw;
      ctx.beginPath(); ctx.moveTo(tx, baseY); ctx.lineTo(tx, baseY - (i % 4 === 0 ? 3.5 : 1.6)); ctx.stroke();
    }

    // 2. Whisper-faint standing & energized caustic interference ribbons
    const restAmp = 0.14 + this.energy * 0.52 + this.tirSweep * 0.34;
    for (let i = 0; i < CAUSTIC_SAMPLES; i++) {
      const f = i / (CAUSTIC_SAMPLES - 1);
      const wv = Math.sin(f * 18 + this.phase * 1.4) * 0.55 + Math.cos(f * 31 - this.phase * 1.9) * 0.45;
      this.causticBuf[i] = Math.sin(f * Math.PI) * (0.28 + Math.abs(wv) * 0.72) * restAmp;
    }
    ctx.lineCap = 'round';
    for (let layer = 0; layer < 2; layer++) {
      ctx.strokeStyle = rgba(layer === 0 ? pal.accent : pal.harmony, (isDark ? 0.22 : 0.24) + this.energy * 0.34);
      ctx.lineWidth = layer === 0 ? 1.1 : 0.8;
      ctx.beginPath();
      for (let i = 0; i < CAUSTIC_SAMPLES; i++) {
        const px = padX + (i / (CAUSTIC_SAMPLES - 1)) * uw;
        const amp = this.causticBuf[i]! * (layer === 0 ? 9.5 : 6.2);
        const py = baseY - 1.8 - amp * (layer === 0 ? 1 : 0.75 + 0.25 * Math.sin(i * 0.7 + this.phase));
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // 3. Autonomous AI collimated sweep & Total-Internal-Reflection prism bridge
    if (this.aiWorking || this.tirSweep > 0.04) {
      const sweepA = Math.max(this.tirSweep * 0.75, this.aiWorking ? 0.34 : 0);
      const p0 = this.prisms[0]!, p1 = this.prisms[1]!, p2 = this.prisms[2]!;
      const bg = ctx.createLinearGradient(gx(p0.x), 0, gx(p2.x), 0);
      bg.addColorStop(0, rgba(pal.accent, sweepA)); bg.addColorStop(0.5, rgba(pal.specular, Math.min(0.92, sweepA * 1.2))); bg.addColorStop(1, rgba(pal.warm, sweepA));
      ctx.strokeStyle = bg; ctx.lineWidth = 1.0 + this.tirSweep * 0.9;
      ctx.beginPath(); ctx.moveTo(gx(p0.x), gy(p0.y)); ctx.lineTo(gx(p1.x), gy(p1.y)); ctx.lineTo(gx(p2.x), gy(p2.y)); ctx.stroke();
      if (this.aiWorking) {
        const scanX = 0.2 + 0.6 * (0.5 + 0.5 * Math.sin(this.phase * 0.95));
        const sp = this.prisms[this.nearestPrism(scanX)]!;
        ctx.strokeStyle = rgba(pal.specular, isDark ? 0.36 : 0.42); ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(gx(scanX), baseY); ctx.lineTo(gx(sp.x), gy(sp.y)); ctx.stroke();
      }
    }

    // 4. Collimated incoming beams & Snell-law 3-ray spectral dispersion fans
    for (const b of this.beams) {
      const fade = Math.max(0, 1 - b.age / b.maxAge);
      const p = this.prisms[b.prismIdx]!;
      const px = gx(p.x), py = gy(p.y), collapsed = b.collapsed || this.collapse > 0.15;
      ctx.strokeStyle = rgba(collapsed ? pal.specular : pal.accent, fade * b.strength * (isDark ? 0.78 : 0.72));
      ctx.lineWidth = collapsed ? 1.55 : 1.15;
      ctx.beginPath(); ctx.moveTo(gx(b.srcX), baseY); ctx.lineTo(px, py); ctx.stroke();

      const dirSign = b.srcX <= p.x ? 1 : -1;
      for (let k = 0; k < 3; k++) {
        const angle = snellDeflect(b.incidence + p.tilt * 0.85, DISPERSION_N[k]!) * (collapsed ? 0.04 : 1);
        let outX = Math.max(padX + 6, Math.min(padX + uw - 6, px + dirSign * (44 + k * 22) + angle * 58));
        let outY = baseY - 1;
        for (let l = 0; l < this.lenses.length; l++) {
          const ln = this.lenses[l]!, lx = gx(ln.x);
          if (Math.abs(outX - lx) < 58) {
            const pull = (1 - ln.age / ln.maxAge) * 0.72;
            outX += (lx - outX) * pull; outY += (Math.min(baseY - 4, gy(ln.y) + 13) - outY) * pull;
          }
        }
        const col = collapsed ? pal.specular : k === 0 ? pal.accent : k === 1 ? pal.harmony : (b.warmTint ? pal.blossom : pal.warm);
        ctx.strokeStyle = rgba(col, fade * b.strength * (isDark ? 0.72 : 0.68));
        ctx.lineWidth = collapsed ? 1.1 : 1.05 - k * 0.14;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo((px + outX) * 0.5, py + (outY - py) * 0.25, outX, outY); ctx.stroke();
        ctx.fillStyle = rgba(col, fade * 0.65);
        ctx.beginPath(); ctx.ellipse(outX, outY, 5.5 - k * 0.8, 1.4, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 5. Suspended diamond-cut glass prisms & pointer focus lenses
    for (const p of this.prisms) this.drawPrism(ctx, gx(p.x), gy(p.y), p, isDark, pal.accent, pal.harmony, pal.specular);
    for (const ln of this.lenses) {
      const a = Math.min(1, (1 - ln.age / ln.maxAge) * 1.4), lx = gx(ln.x), ly = gy(ln.y), fy = Math.min(baseY - 4, ly + 13);
      ctx.strokeStyle = rgba(pal.warm, a * 0.78); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(lx - 13, ly - 9); ctx.quadraticCurveTo(lx, ly + 4, lx + 13, ly - 9); ctx.stroke();
      ctx.strokeStyle = rgba(pal.specular, a * 0.55); ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.moveTo(lx - 10, ly - 5); ctx.lineTo(lx, fy); ctx.moveTo(lx + 10, ly - 5); ctx.lineTo(lx, fy); ctx.stroke();
      drawGlow(ctx, lx, fy, 8.5, pal.specular, a * 0.9, pal.warm, a * 0.42);
    }

    if (uw >= 190 && (this.aiTag || this.wavelengthNm > 0)) {
      ctx.save(); ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(pal.hud, 0.72);
      ctx.fillText(`CAUSTIC · ${this.aiTag || `${this.wavelengthNm}nm`}`, padX + uw, 8.5); ctx.restore();
    }
  }
}
