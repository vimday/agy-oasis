/**
 * Kintsugi Seam (`kintsugi`) — Transparent 56px Wabi-Sabi Porcelain & Molten Gold Craft.
 * Keystrokes nucleate organic midpoint-displaced porcelain fractures chased by molten-gold
 * filaments with incandescent tips that weave into a gilded lattice; clicks bloom resonance
 * capillaries; enter triggers a kiln flash with rising gold-dust motes. Borderless (0% idle CPU).
 */
import {
  PENTATONIC_CLICK_MIDI, inferLanternTag, pushCap, resolveMelodyHopPalette, rgbaRgb as rgba,
} from './melodyhop-palette.js';
import type { InteractiveStageEngine, StagePointerHit } from './interactive-stages.js';
import type { VisualizerPulseEvent } from './types.js';

interface GoldSeam {
  x0: number; y0: number; x1: number; y1: number; x2: number; y2: number; x3: number; y3: number;
  crack: number; mend: number; age: number; maxAge: number; ember: boolean; width: number;
}
interface GoldMote { x: number; y: number; vx: number; vy: number; age: number; maxAge: number; size: number; }
interface ResonanceNode { x: number; y: number; age: number; maxAge: number; }

const MAX_SEAMS = 28;
const MAX_MOTES = 16;
const HORIZON_KNOTS: readonly [number, number][] = [
  [0.0, 0.0], [0.11, -1.4], [0.23, 0.9], [0.36, -1.8], [0.49, 0.7],
  [0.62, -1.5], [0.74, 1.1], [0.87, -1.2], [1.0, 0.0],
];

function drawGoldBead(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, core: string, a0: number, gold: string, a1: number,
): void {
  const g = ctx.createRadialGradient(x, y, 0.3, x, y, r);
  g.addColorStop(0, rgba(core, a0)); g.addColorStop(0.5, rgba(gold, a1)); g.addColorStop(1, rgba(gold, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

export class KintsugiStage implements InteractiveStageEngine {
  readonly height = 56;
  aiWorking = false;
  private aiTag = '';
  private phase = 0;
  private energy = 0;
  private kilnSweep = 0;
  private leafWash = 0;
  private lotusGlow = 0;
  private emberFlash = 0;
  private seq = 0;
  private readonly seams: GoldSeam[] = [];
  private readonly motes: GoldMote[] = [];
  private readonly nodes: ResonanceNode[] = [];
  private readonly pxBuf = new Float32Array(4);
  private readonly pyBuf = new Float32Array(4);

  setAiWorking(active: boolean, orbMode?: string): void {
    this.aiWorking = active;
    if (active) { this.aiTag = inferLanternTag(orbMode); this.energy = Math.max(this.energy, 0.34); }
    else if (!this.seams.length && !this.motes.length) this.aiTag = '';
  }

  private spawnBranch(x0: number, y0: number, x3: number, y3: number, jagged: number, ember = false, width = 1.25): void {
    const dx = x3 - x0, dy = y3 - y0, len = Math.max(0.02, Math.hypot(dx, dy));
    const nx = -dy / len, ny = dx / len;
    const s1 = ((this.seq++ * 37) % 19 - 9) / 9, s2 = ((this.seq++ * 53) % 19 - 9) / 9;
    const j1 = jagged * (0.45 + Math.abs(s1) * 0.55) * (s1 >= 0 ? 1 : -1);
    const j2 = jagged * (0.45 + Math.abs(s2) * 0.55) * (s2 >= 0 ? -1 : 1);
    pushCap(this.seams, MAX_SEAMS, {
      x0, y0,
      x1: Math.max(0.03, Math.min(0.97, x0 + dx * 0.34 + nx * j1)),
      y1: Math.max(0.10, Math.min(0.92, y0 + dy * 0.34 + ny * j1 * 1.45)),
      x2: Math.max(0.03, Math.min(0.97, x0 + dx * 0.68 + nx * j2)),
      y2: Math.max(0.10, Math.min(0.92, y0 + dy * 0.68 + ny * j2 * 1.45)),
      x3, y3, crack: 0.14, mend: 0, age: 0, maxAge: 2.35, ember, width,
    });
  }

  private spawnMote(x: number, y: number, lift = 0.24): void {
    pushCap(this.motes, MAX_MOTES, {
      x, y, vx: (((this.seq++ * 29) % 11) - 5) * 0.012,
      vy: -lift - (this.seq % 3) * 0.06, age: 0, maxAge: 1.15, size: 1.0 + (this.seq % 3) * 0.4,
    });
  }

  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number): void {
    const xr = Math.max(0.06, Math.min(0.94, typeof evt.xRatio === 'number' ? evt.xRatio : playheadRatio));
    const isSend = evt.kind === 'send' || evt.special === 'enter';
    this.energy = Math.min(1, Math.max(this.energy, 0.4 + intensity * 0.54));

    if (evt.special === 'space') {
      this.leafWash = 1;
      for (let k = 0; k < 4; k++) this.spawnMote(0.18 + k * 0.21, 0.88, 0.18);
      return;
    }
    if (isSend) {
      this.kilnSweep = 1;
      for (const s of this.seams) s.age = Math.min(s.age, s.maxAge * 0.45);
      for (let k = 0; k < 6; k++) this.spawnMote(0.12 + k * 0.15, 0.84 - (k % 2) * 0.22, 0.28);
      if (this.seams.length < 3) this.spawnBranch(xr, 0.92, Math.max(0.1, Math.min(0.9, xr + 0.07)), 0.24, 0.036, false, 1.45);
      return;
    }

    const pitchNorm = typeof evt.midi === 'number'
      ? Math.max(-1, Math.min(1, (evt.midi - 66) / 18)) : (((this.seq * 13) % 11) - 5) / 5;
    const tipX = Math.max(0.05, Math.min(0.95, xr + pitchNorm * 0.11));
    const tipY = Math.max(0.14, 0.52 - intensity * 0.32 - Math.abs(pitchNorm) * 0.08);
    this.spawnBranch(xr, 0.92, tipX, tipY, 0.022 + Math.abs(pitchNorm) * 0.024, false, 1.15 + intensity * 0.35);

    // Rapid typing weaves adjacent branches into a living gilded lattice
    for (let i = this.seams.length - 2; i >= Math.max(0, this.seams.length - 5); i--) {
      const prev = this.seams[i]!, dist = Math.abs(prev.x2 - tipX);
      if (dist > 0.025 && dist < 0.14 && prev.age < 0.85) {
        this.spawnBranch(tipX, tipY, prev.x2, prev.y2, 0.016, false, 0.95);
        break;
      }
    }
    if (this.seq % 2 === 0) this.spawnMote(tipX, tipY, 0.18);
  }

  triggerPointer(xRatio: number): StagePointerHit {
    const xr = Math.max(0.08, Math.min(0.92, xRatio));
    this.energy = Math.min(1, this.energy + 0.64);
    pushCap(this.nodes, 4, { x: xr, y: 0.56, age: 0, maxAge: 1.4 });
    for (const a of [-2.55, -1.72, -0.82, 0.52] as const) {
      this.spawnBranch(xr, 0.56, Math.max(0.05, Math.min(0.95, xr + Math.cos(a) * 0.11)),
        Math.max(0.12, Math.min(0.90, 0.56 + Math.sin(a) * 0.34)), 0.020, false, 1.15);
    }
    for (let k = 0; k < 4; k++) this.spawnMote(xr + (k - 1.5) * 0.025, 0.54, 0.24);
    const midi = PENTATONIC_CLICK_MIDI[Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length))]!;
    return { action: 'mend', xRatio: xr, midi, bonusMidi: midi + 7 };
  }

  triggerHookEvent(mood: string, caption?: string): void {
    this.aiTag = inferLanternTag(mood, caption);
    this.energy = Math.min(1, this.energy + 0.48);
    if (mood === 'happy' || mood === 'done') {
      this.lotusGlow = 1; this.kilnSweep = 0.9;
      for (let k = 0; k < 6; k++) this.spawnMote(0.32 + k * 0.072, 0.64, 0.26);
    } else if (mood === 'error') {
      this.emberFlash = 1;
      this.spawnBranch(0.46, 0.90, 0.55, 0.20, 0.042, true, 1.45);
      this.spawnBranch(0.55, 0.42, 0.66, 0.24, 0.028, true, 1.15);
    } else this.leafWash = 0.72;
  }

  step(dtMs: number): number {
    const dt = Math.min(0.05, Math.max(0.008, dtMs / 1000));
    this.phase += dt * (this.aiWorking ? 1.05 : 0.5 + this.energy * 1.1);
    this.energy = Math.max(this.aiWorking ? 0.34 : 0, this.energy * Math.pow(0.18, dt));
    if (this.energy < 0.01 && !this.aiWorking) this.energy = 0;
    this.kilnSweep = Math.max(0, this.kilnSweep - dt * 1.15);
    this.leafWash = Math.max(0, this.leafWash - dt * 1.25);
    this.lotusGlow = Math.max(0, this.lotusGlow - dt * 0.9);
    this.emberFlash = Math.max(0, this.emberFlash - dt * 1.15);

    for (let i = this.seams.length - 1; i >= 0; i--) {
      const s = this.seams[i]!;
      s.age += dt; s.crack = Math.min(1, s.crack + dt * 5.8); s.mend = Math.min(1, s.mend + dt * 2.45);
      if (s.age >= s.maxAge) this.seams.splice(i, 1);
    }
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i]!;
      if ((m.age += dt) >= m.maxAge) { this.motes.splice(i, 1); continue; }
      m.x += m.vx * dt; m.y += m.vy * dt; m.vy *= Math.pow(0.45, dt);
    }
    for (let i = this.nodes.length - 1; i >= 0; i--) if ((this.nodes[i]!.age += dt) >= this.nodes[i]!.maxAge) this.nodes.splice(i, 1);
    return Math.max(this.energy, this.kilnSweep, this.leafWash, this.lotusGlow, this.emberFlash, this.seams.length ? 0.32 : 0, this.motes.length ? 0.26 : 0);
  }

  reset(): void {
    this.energy = 0; this.kilnSweep = 0; this.leafWash = 0; this.lotusGlow = 0; this.emberFlash = 0;
    this.seams.length = 0; this.motes.length = 0; this.nodes.length = 0;
    if (!this.aiWorking) this.aiTag = '';
  }

  private traceFrac(ctx: CanvasRenderingContext2D, progress: number): [number, number] {
    const px = this.pxBuf, py = this.pyBuf;
    const segs = progress * 3, full = Math.floor(segs), frac = segs - full;
    let tx = px[0]!, ty = py[0]!;
    ctx.beginPath(); ctx.moveTo(tx, ty);
    for (let k = 0; k < 3; k++) {
      if (k < full) { tx = px[k + 1]!; ty = py[k + 1]!; ctx.lineTo(tx, ty); }
      else if (k === full && frac > 0.01) {
        tx = px[k]! + (px[k + 1]! - px[k]!) * frac; ty = py[k]! + (py[k + 1]! - py[k]!) * frac;
        ctx.lineTo(tx, ty); break;
      }
    }
    ctx.stroke();
    return [tx, ty];
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void {
    const uw = Math.max(60, w - padX * 2);
    const pal = resolveMelodyHopPalette(isDark, accentHex);
    const gx = (nx: number) => padX + nx * uw, gy = (ny: number) => ny * h;
    const baseY = h - 4.0;
    const goldSatin = isDark ? '224,176,86' : '168,104,22';
    const goldBright = isDark ? pal.warm : '226,154,36';
    const crackInk = isDark ? '14,18,26' : '64,56,48';
    const emberCol = isDark ? '248,113,92' : '202,64,46';

    // 1. Serene subtle gold-leaf horizon seam (0fps rest in both light & dark)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba(crackInk, isDark ? 0.34 : 0.16); ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let i = 0; i < HORIZON_KNOTS.length; i++) {
      const [fx, oy] = HORIZON_KNOTS[i]!;
      const hx = padX + fx * uw, hy = baseY + oy;
      if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
    }
    ctx.stroke();

    const seamGrad = ctx.createLinearGradient(padX, 0, padX + uw, 0);
    const restA = (isDark ? 0.42 : 0.48) + this.energy * 0.32 + this.leafWash * 0.26;
    seamGrad.addColorStop(0, rgba(goldSatin, 0)); seamGrad.addColorStop(0.14, rgba(goldSatin, restA * 0.85));
    seamGrad.addColorStop(0.5, rgba(goldBright, Math.min(0.95, restA)));
    seamGrad.addColorStop(0.86, rgba(goldSatin, restA * 0.85)); seamGrad.addColorStop(1, rgba(goldSatin, 0));
    ctx.strokeStyle = seamGrad; ctx.lineWidth = 1.15 + this.leafWash * 0.7; ctx.stroke();

    if (this.leafWash > 0.02) {
      const wx = padX + (1 - this.leafWash) * uw;
      const wg = ctx.createRadialGradient(wx, baseY, 1, wx, baseY, 54);
      wg.addColorStop(0, rgba(pal.specular, this.leafWash * 0.55)); wg.addColorStop(0.45, rgba(goldBright, this.leafWash * 0.32)); wg.addColorStop(1, rgba(goldBright, 0));
      ctx.fillStyle = wg; ctx.beginPath(); ctx.ellipse(wx, baseY - 1, 54, 11, 0, 0, Math.PI * 2); ctx.fill();
    }

    // 2. AI working central living gold vein
    if (this.aiWorking) {
      const flowT = (this.phase * 0.32) % 1, vy = h * 0.54;
      ctx.strokeStyle = rgba(goldSatin, isDark ? 0.36 : 0.44); ctx.lineWidth = 1.05;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const f = i / 8, vx = padX + (0.14 + f * 0.72) * uw, yv = vy + Math.sin(f * Math.PI * 3 + this.phase * 0.8) * 5.2;
        if (i === 0) ctx.moveTo(vx, yv); else ctx.lineTo(vx, yv);
      }
      ctx.stroke();
      const bx = padX + (0.14 + flowT * 0.72) * uw, by = vy + Math.sin(flowT * Math.PI * 3 + this.phase * 0.8) * 5.2;
      drawGoldBead(ctx, bx, by, 8.5, pal.specular, 0.92, goldBright, 0.48);
    }

    // 3. Porcelain fracture seams chased by molten gold filaments
    const kilnX = 1 - this.kilnSweep;
    for (const s of this.seams) {
      const fade = Math.min(1, Math.max(0, 1 - s.age / s.maxAge) * 1.85);
      this.pxBuf[0] = gx(s.x0); this.pxBuf[1] = gx(s.x1); this.pxBuf[2] = gx(s.x2); this.pxBuf[3] = gx(s.x3);
      this.pyBuf[0] = gy(s.y0); this.pyBuf[1] = gy(s.y1); this.pyBuf[2] = gy(s.y2); this.pyBuf[3] = gy(s.y3);

      ctx.strokeStyle = rgba(crackInk, fade * (isDark ? 0.46 : 0.38)); ctx.lineWidth = s.width + 0.5;
      this.traceFrac(ctx, s.crack);

      const kilnBoost = this.kilnSweep > 0.02 ? Math.max(0, 1 - Math.abs(s.x0 - kilnX) * 4.5) * this.kilnSweep : 0;
      const heat = Math.max(0, 1 - s.age * 1.15) + kilnBoost;
      const goldCol = s.ember && this.emberFlash > 0.25 ? emberCol : heat > 0.45 ? goldBright : goldSatin;
      ctx.strokeStyle = rgba(goldCol, fade * (0.68 + Math.min(0.3, heat * 0.3)));
      ctx.lineWidth = s.width + kilnBoost * 0.7;
      const [tipX, tipY] = this.traceFrac(ctx, s.mend);
      if (s.mend < 0.99 || kilnBoost > 0.35) drawGoldBead(ctx, tipX, tipY, 5.8, pal.specular, fade * 0.95, goldBright, fade * 0.5);
    }

    // 4. Pointer resonance nodes, lotus bloom & rising gold-dust motes
    for (const nd of this.nodes) {
      const t = nd.age / nd.maxAge;
      ctx.strokeStyle = rgba(goldBright, (1 - t) * 0.62); ctx.lineWidth = 0.95;
      ctx.beginPath(); ctx.arc(gx(nd.x), gy(nd.y), 2.5 + t * 18, 0, Math.PI * 2); ctx.stroke();
    }
    if (this.lotusGlow > 0.03) drawGoldBead(ctx, gx(0.5), gy(0.52), 34, pal.specular, this.lotusGlow * 0.52, goldBright, this.lotusGlow * 0.34);
    for (const m of this.motes) {
      ctx.fillStyle = rgba(goldBright, Math.max(0, 1 - m.age / m.maxAge) * 0.88);
      ctx.beginPath(); ctx.arc(gx(m.x), gy(m.y), m.size, 0, Math.PI * 2); ctx.fill();
    }

    if (uw >= 190 && this.aiTag) {
      ctx.save(); ctx.font = '600 8.5px ui-monospace,SFMono-Regular,Menlo,monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(pal.hud, 0.70);
      ctx.fillText(`KINTSUGI · ${this.aiTag}`, padX + uw, 8.5); ctx.restore();
    }
  }
}
