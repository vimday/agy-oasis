import type { OasisMotionClock } from './motion-clock.js';
import {
  ORB_PARTICLE_COUNT,
  type OrbChannels,
  type OrbParticle,
  drawMorphOrb,
  orbParticleTarget,
} from './progress-orb-math.js';
import type { ProgressOrbMode } from './types.js';

export { ORB_PARTICLE_COUNT, drawMorphOrb, orbParticleTarget } from './progress-orb-math.js';
export type { OrbChannels, OrbParticle } from './progress-orb-math.js';

const ORB_SEARCH_RE =
  /search|read|view|grep|find|list|glob|browse|inspect|resource|fetch|web|doc|wiki|drive|outline|symbol|lookup|query/i;
const ORB_CONNECT_RE = /subagent|swarm|agent|message|mcp|connect|sync|remote|ssh|quota|account|auth|login/i;

export interface OrbActivitySample {
  status?: string;
  label?: string;
  groupKey?: string;
}

export interface OrbModeInput {
  status?: string;
  phase?: string;
  phaseDetail?: string;
  recentActivity?: readonly OrbActivitySample[];
}

export function resolveProgressOrbMode(input: OrbModeInput = {}): ProgressOrbMode {
  const { status = 'idle', phase = '', phaseDetail = '', recentActivity = [] } = input;
  if (status === 'error') return 'error';
  if (status === 'complete' || status === 'done') return 'done';
  if (status === 'stopped') return 'stopped';
  if (status === 'canceling') return 'working';
  if (status !== 'running') return 'idle';
  if (phase === 'waiting') return 'breathing';
  if (phase === 'subagent' || phase === 'background' || phase === 'retrying') return 'connecting';
  if (phase === 'streaming') return 'composing';
  if (phase === 'tool') {
    const activeCall = Array.isArray(recentActivity) ? recentActivity.find((c) => c && c.status === 'running') : undefined;
    const hint = `${phaseDetail || ''} ${activeCall?.label || ''} ${activeCall?.groupKey || ''}`;
    if (ORB_CONNECT_RE.test(hint)) return 'connecting';
    if (ORB_SEARCH_RE.test(hint) || activeCall?.groupKey === 'reads' || activeCall?.groupKey === 'searches') {
      return 'searching';
    }
    return 'working';
  }
  if (phaseDetail === 'waiting-model') return 'connecting';
  return 'solving';
}

export function isOrbModeAnimated(mode: ProgressOrbMode): boolean {
  return (
    mode === 'solving' ||
    mode === 'searching' ||
    mode === 'working' ||
    mode === 'composing' ||
    mode === 'connecting' ||
    mode === 'breathing'
  );
}

export class ProgressOrbEngine {
  private readonly clock: OasisMotionClock;
  private readonly subId: string;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private unsub: (() => void) | null = null;
  private size = 40;
  private isDark = true;
  private mode: ProgressOrbMode = 'idle';
  private forceAnimate = false;
  private accentRgb: readonly [number, number, number] | undefined;

  private readonly particles: OrbParticle[];
  private readonly channels: OrbChannels = { edge: 0, check: 0, stop: 0, err: 0 };
  private t = 1.2;
  private tiltX = 0;
  private tiltY = 0;
  private targetX = 0;
  private targetY = 0;
  private animating = false;

  constructor(clock: OasisMotionClock, id = 'oasis-progress-orb') {
    this.clock = clock;
    this.subId = id;
    this.particles = Array.from({ length: ORB_PARTICLE_COUNT }, (_, i) => orbParticleTarget('idle', i, this.t));
  }

  attach(canvas: HTMLCanvasElement, size = 40, isDark = true): void {
    this.detach();
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = size;
    this.isDark = isDark;
    this.resizeCanvas();
    this.unsub = this.clock.subscribe(this.subId, (_now, dtMs) => this.step(dtMs / 1000), {
      target: canvas,
      pauseOnBlur: true,
    });
    if (this.shouldAnimate()) {
      this.drawNow();
      this.wake();
    } else {
      this.snapToTarget();
    }
  }

  detach(): void {
    this.unsub?.();
    this.unsub = null;
    this.animating = false;
    this.mode = 'idle';
    this.t = 0;
    this.tiltX = this.tiltY = this.targetX = this.targetY = 0;
    for (let i = 0; i < this.particles.length; i++) this.particles[i] = orbParticleTarget('idle', i, 0);
    this.canvas = null;
    this.ctx = null;
  }

  setSize(size: number): void {
    const next = Math.max(16, Math.round(size));
    if (next === this.size) return;
    this.size = next;
    this.resizeCanvas();
    this.drawNow();
  }

  setMode(
    mode: ProgressOrbMode,
    opts?: { isDark?: boolean; forceAnimate?: boolean; accentRgb?: readonly [number, number, number] },
  ): void {
    const prev = this.mode;
    this.mode = mode;
    if (opts?.isDark !== undefined) this.isDark = opts.isDark;
    if (opts?.forceAnimate !== undefined) this.forceAnimate = opts.forceAnimate;
    if (opts?.accentRgb !== undefined) this.accentRgb = opts.accentRgb;
    if (!this.shouldAnimate()) {
      this.targetX = 0;
      this.targetY = 0;
    }
    if (this.prefersReducedMotion()) {
      this.targetX = 0;
      this.targetY = 0;
      this.tiltX = 0;
      this.tiltY = 0;
      this.snapToTarget();
      this.animating = false;
      this.drawNow();
      return;
    }
    if (prev !== mode || this.shouldAnimate()) {
      this.drawNow();
      this.wake();
    } else this.drawNow();
  }

  setHoverTilt(nx: number, ny: number): void {
    if (this.prefersReducedMotion()) return;
    this.targetY = Math.max(-1, Math.min(1, nx)) * 0.28;
    this.targetX = -Math.max(-1, Math.min(1, ny)) * 0.28;
    this.wake();
  }

  clearHoverTilt(): void {
    if (this.prefersReducedMotion()) return;
    this.targetX = 0;
    this.targetY = 0;
    this.wake();
  }

  isAnimating(): boolean {
    return this.animating;
  }

  ensureAwake(): void {
    if (this.shouldAnimate()) this.wake();
  }

  step(dtSec: number): boolean {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    const animated = this.shouldAnimate();
    if (animated) this.t += dt;
    const k = 1 - Math.exp(-dt * 6.2);
    this.tiltX += (this.targetX - this.tiltX) * Math.min(1, dt * 10);
    this.tiltY += (this.targetY - this.tiltY) * Math.min(1, dt * 10);

    let maxDelta = 0;
    for (let i = 0; i < ORB_PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      const tg = orbParticleTarget(this.mode, i, this.t);
      const dx = tg.x - p.x;
      const dy = tg.y - p.y;
      const dz = tg.z - p.z;
      const da = tg.a - p.a;
      p.x += dx * k;
      p.y += dy * k;
      p.z += dz * k;
      p.a += da * k;
      p.r += (tg.r - p.r) * k;
      maxDelta = Math.max(maxDelta, Math.abs(dx) + Math.abs(dy) + Math.abs(dz) + Math.abs(da));
    }

    const targets: OrbChannels = {
      edge: this.mode === 'connecting' ? 1 : 0,
      check: this.mode === 'done' || this.mode === 'complete' ? 1 : 0,
      stop: this.mode === 'stopped' ? 1 : 0,
      err: this.mode === 'error' ? 1 : 0,
    };
    for (const key of ['edge', 'check', 'stop', 'err'] as const) {
      const diff = targets[key] - this.channels[key];
      this.channels[key] += diff * k;
      if (Math.abs(diff) > maxDelta) maxDelta = Math.abs(diff);
    }

    this.drawNow();
    if (!animated && maxDelta < 0.004 && Math.abs(this.targetX - this.tiltX) < 0.002 && Math.abs(this.targetY - this.tiltY) < 0.002) {
      this.snapToTarget();
      this.animating = false;
      return false; // Strict 0 fps settle stop!
    }
    return true;
  }

  private prefersReducedMotion(): boolean {
    const win = this.canvas?.ownerDocument?.defaultView ?? (typeof window !== 'undefined' ? window : undefined);
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }

  private shouldAnimate(): boolean {
    if (this.prefersReducedMotion()) return false;
    return this.forceAnimate || isOrbModeAnimated(this.mode);
  }

  private wake(): void {
    this.animating = true;
    this.clock.wake(this.subId);
  }

  private resizeCanvas(): void {
    if (!this.canvas) return;
    const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
    const px = Math.round(this.size * dpr);
    if (this.canvas.width !== px || this.canvas.height !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
      this.canvas.style.width = `${this.size}px`;
      this.canvas.style.height = `${this.size}px`;
    }
  }

  private snapToTarget(): void {
    for (let i = 0; i < ORB_PARTICLE_COUNT; i++) this.particles[i] = orbParticleTarget(this.mode, i, this.t);
    this.channels.edge = this.mode === 'connecting' ? 1 : 0;
    this.channels.check = this.mode === 'done' || this.mode === 'complete' ? 1 : 0;
    this.channels.stop = this.mode === 'stopped' ? 1 : 0;
    this.channels.err = this.mode === 'error' ? 1 : 0;
    this.tiltX = this.targetX;
    this.tiltY = this.targetY;
    this.drawNow();
  }

  private drawNow(): void {
    if (!this.canvas || !this.ctx) return;
    this.resizeCanvas();
    const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
    this.ctx.save();
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMorphOrb(this.ctx, this.size, this.particles, this.channels, this.t, this.isDark, this.tiltX, this.tiltY, this.accentRgb);
    this.ctx.restore();
  }
}
