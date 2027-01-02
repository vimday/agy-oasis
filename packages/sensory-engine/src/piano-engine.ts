import type { OasisMotionClock } from './motion-clock.js';
import { resolvePianoPalette } from './piano-palettes.js';
import { PianoPhysicsEngine } from './piano-physics.js';
import { bindPianoCanvasPointer, type PianoPointerCallbacks } from './piano-pointer-controller.js';
import {
  PAD_X, PIANO_CANVAS_HEIGHT, type PianoKeyHit,
  draw3DPiano, drawHorizonPulse, drawRippleSpectrum, hexToRgb, hitTestPianoKey,
} from './piano-renderer.js';
import { EXTRA_STAGE_HEIGHT, EXTRA_STAGE_IDS, isExtraStageMode } from './extra-stage-ids.js';
import { getVisualizerBundle, type BandBeatLike } from './visualizer-registry.js';
import type { PianoRenderConfig, VisualizerPulseEvent } from './types.js';

export type { PianoRenderConfig } from './types.js';
export {
  PAD_X, PIANO_CANVAS_HEIGHT, PIANO_KEYBED_HEIGHT, PIANO_KEYBED_TOP,
  draw3DPiano, hitTestPianoKey, rgbTriplet, type PianoKeyHit,
} from './piano-renderer.js';

export interface PianoPointerOptions extends PianoPointerCallbacks {
  onBandBeat?: (beat: BandBeatLike) => void;
}

export class PianoVisualizerEngine {
  readonly physics = new PianoPhysicsEngine();
  private readonly clock: OasisMotionClock;
  private readonly subId: string;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private config: PianoRenderConfig = {
    mode: 'off', themeSlug: 'obsidian', isDark: true, accentHex: '#8972E6', contextPct: 0, muted: false,
  };
  private widthCss = 400; private padX = PAD_X; private lastStaticSig = ''; private animating = false; private lastPhysicsAt = 0;
  private unsub: (() => void) | null = null; private unbindPointer: (() => void) | null = null;
  private onBandBeat?: PianoPointerOptions['onBandBeat'];

  constructor(clock: OasisMotionClock, id = 'oasis-piano-visualizer') { this.clock = clock; this.subId = id; }

  syncRegisteredVisualizers(): boolean {
    const newlyBound = this.physics.syncRegisteredVisualizers();
    if (newlyBound && this.canvas) {
      this.lastStaticSig = '';
      this.applyCurrentState(true);
    }
    return newlyBound;
  }

  attach(canvas: HTMLCanvasElement, observeTarget?: Element | null, pointerOpts?: PianoPointerOptions): void {
    this.detach();
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lastStaticSig = '';
    this.unsub = this.clock.subscribe(
      this.subId,
      (nowMs, dtMs) => this.onTick(nowMs, dtMs),
      { target: observeTarget ?? canvas, pauseOnBlur: false },
    );
    this.syncSize(canvas.parentElement?.getBoundingClientRect().width || 400);
    if (pointerOpts) this.bindInteractivePointer(pointerOpts);
    this.updateConfig({});
  }

  setObserveTarget(target: Element | null): void {
    if (this.unsub) this.clock.setTarget(this.subId, target ?? this.canvas);
  }

  detach(): void {
    this.unbindPointer?.(); this.unbindPointer = null;
    this.unsub?.(); this.unsub = null;
    this.stopMotion(); this.clearCanvas();
    this.canvas = null; this.ctx = null;
  }

  isAnimating(): boolean { return this.animating; }

  private stopMotion(): void {
    this.animating = false;
    this.lastPhysicsAt = 0;
    this.lastStaticSig = '';
    if (this.unsub) this.clock.sleep(this.subId);
    for (const game of ['cyberrun', 'melodyhop', 'band', 'duel'] as const) this.physics[game].setAiWorking(false);
    this.physics.band.setLiveTelemetry(0, 0, true);
    for (const id of EXTRA_STAGE_IDS) this.physics.extras[id].setAiWorking(false);
    this.physics.reset();
  }

  hitTestKey(xCss: number, yCss: number): PianoKeyHit | null {
    return hitTestPianoKey(xCss, yCss, this.widthCss, this.padX);
  }

  bindInteractivePointer(opts: PianoPointerOptions = {}): () => void {
    this.unbindPointer?.();
    this.onBandBeat = opts.onBandBeat;
    const canvas = this.canvas;
    if (!canvas) return () => {};
    const unbindRaw = bindPianoCanvasPointer(canvas, {
      physics: this.physics,
      getConfig: () => this.config,
      getMetrics: () => ({ widthCss: this.widthCss, padX: this.padX }),
      hitTestKey: (x, y) => this.hitTestKey(x, y),
      pulse: (evt) => this.pulse(evt),
      wakeAndDraw: (nowMs) => this.wakeAndDraw(nowMs),
    }, opts);
    const unbind = () => {
      unbindRaw();
      if (this.unbindPointer === unbind) this.unbindPointer = null;
    };
    this.unbindPointer = unbind;
    return unbind;
  }

  clearCanvas(): void {
    if (!this.canvas || !this.ctx) return;
    this.ctx.save(); this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.restore(); this.lastStaticSig = '';
  }

  private activeCanvasHeight(): number {
    const m = this.config.mode;
    const bundle = getVisualizerBundle();
    if (isExtraStageMode(m)) return this.physics.extras[m]?.height ?? EXTRA_STAGE_HEIGHT;
    if (m === 'melodyhop') return bundle?.heights.melodyhop ?? 42;
    if (m === 'band') return bundle?.heights.band ?? 56;
    if (m === 'duel') return bundle?.heights.duel ?? 56;
    return PIANO_CANVAS_HEIGHT;
  }

  updateConfig(next: Partial<PianoRenderConfig>): void {
    const prev = this.config, prevHeight = this.activeCanvasHeight();
    const newlyBound = this.physics.syncRegisteredVisualizers();
    this.config = { ...prev, ...next };
    const { mode, muted } = this.config;
    if (next.locale !== undefined || (newlyBound && this.config.locale !== undefined)) this.physics.band.setLocale(this.config.locale);
    if ((this.activeCanvasHeight() !== prevHeight || newlyBound) && this.canvas) this.syncSize(this.widthCss, this.padX);
    if (mode !== prev.mode || (muted && !prev.muted)) this.stopMotion();
    if (mode === 'off' || muted) return this.drawIfDirty();
    if (mode === 'band' && (newlyBound || mode !== prev.mode || next.activeWorkers !== undefined || next.tokensPerSec !== undefined)) {
      const animatedChange = this.physics.band.setLiveTelemetry(this.config.activeWorkers, this.config.tokensPerSec, newlyBound || mode !== prev.mode);
      if (animatedChange && !this.animating) this.wakeAndDraw(typeof performance !== 'undefined' ? performance.now() : Date.now());
    }
    this.applyCurrentState(newlyBound, prev.orbMode);
  }

  private applyCurrentState(forceSync = false, prevOrbMode = this.config.orbMode): void {
    const { mode, muted, aiWorking, orbMode } = this.config;
    if (mode === 'off' || muted) return this.drawIfDirty();
    if (forceSync) {
      if (this.config.locale !== undefined) this.physics.band.setLocale(this.config.locale);
      if (this.canvas) this.syncSize(this.widthCss, this.padX);
      if (mode === 'band') this.physics.band.setLiveTelemetry(this.config.activeWorkers, this.config.tokensPerSec, true);
    }
    if (mode === 'cyberrun' || mode === 'melodyhop' || mode === 'band' || mode === 'duel' || isExtraStageMode(mode)) {
      const active = Boolean(aiWorking) || (mode === 'band' && (this.config.activeWorkers ?? 0) > 0);
      const game = isExtraStageMode(mode) ? this.physics.extras[mode] : this.physics[mode];
      const wasWorking = game.aiWorking;
      if (forceSync || wasWorking !== active || prevOrbMode !== orbMode) game.setAiWorking(active, orbMode);
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const reduced = this.isReducedMotion();
      if (!reduced && active && (!this.animating || !this.clock.isSubscriberActive(this.subId))) {
        this.animating = false; this.physics.lastPulseAt = nowMs; this.wakeAndDraw(nowMs); return;
      }
      if (!reduced && active && !this.clock.isRunning()) this.clock.wake(this.subId);
      if (!active && wasWorking) this.physics.lastPulseAt = nowMs;
    }
    if (!this.animating) this.drawIfDirty(forceSync);
  }

  syncSize(cssWidth: number, padX?: number): void {
    if (!this.canvas) return;
    const w = Math.max(160, Math.round(cssWidth));
    this.widthCss = w;
    if (typeof padX === 'number' && Number.isFinite(padX)) {
      const nextPad = Math.max(12, Math.round(padX));
      if (nextPad !== this.padX) { this.padX = nextPad; this.lastStaticSig = ''; }
    }
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const canvasH = this.activeCanvasHeight();
    const targetW = Math.round(w * dpr), targetH = Math.round(canvasH * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW; this.canvas.height = targetH;
      this.lastStaticSig = '';
    }
    if (this.canvas.style.width !== `${w}px`) this.canvas.style.width = `${w}px`;
    if (this.canvas.style.height !== `${canvasH}px`) this.canvas.style.height = `${canvasH}px`;
    const bandResized = this.physics.band.setStageWidth?.(Math.max(120, w - this.padX * 2));
    if (bandResized && this.config.mode === 'band' && !this.config.muted && !this.animating) {
      this.wakeAndDraw(typeof performance !== 'undefined' ? performance.now() : Date.now());
    }
  }

  pulse(evt: VisualizerPulseEvent, nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): void {
    if (this.config.mode === 'off' || this.config.muted || evt.kind === 'previewChord') return;
    const pct = Math.max(4, Math.min(96, Number(this.config.contextPct) || 10));
    this.physics.applyPulse(evt, this.config.mode, nowMs, pct / 100);
    this.wakeAndDraw(nowMs);
  }

  triggerHookEvent(mood: string, caption?: string, nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): void {
    const m = this.config.mode;
    if (this.config.muted) return;
    if (isExtraStageMode(m)) { this.physics.markUserPulse(nowMs); this.physics.extras[m].triggerHookEvent(mood, caption, nowMs); this.wakeAndDraw(nowMs); return; }
    if (m !== 'cyberrun' && m !== 'melodyhop' && m !== 'band' && m !== 'duel') return;
    this.physics.markUserPulse(nowMs);
    this.physics[m].triggerHookEvent(mood, caption, nowMs);
    this.wakeAndDraw(nowMs);
  }

  private isReducedMotion(): boolean {
    const win = this.canvas?.ownerDocument?.defaultView ?? (typeof window !== 'undefined' ? window : undefined);
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }

  private wakeAndDraw(nowMs: number): void {
    if (!this.ctx) return;
    if (this.isReducedMotion()) { this.physics.reset(); this.animating = false; this.lastPhysicsAt = 0; if (!this.clock.hidden) this.drawIfDirty(); return; }
    if (!this.animating) { this.animating = true; this.lastPhysicsAt = nowMs; if (!this.clock.hidden) this.drawFrame(); }
    this.clock.wake(this.subId);
  }

  drawIfDirty(force = false): void {
    if (!this.canvas || !this.ctx) return;
    if (!force && this.computeStaticSig() === this.lastStaticSig) return;
    this.drawFrame();
  }

  drawFrame(): void {
    if (!this.canvas || !this.ctx) return;
    if (this.config.mode === 'off' || this.config.muted) { this.clearCanvas(); this.lastStaticSig = 'blank'; return; }
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const canvasH = this.activeCanvasHeight();
    if (this.canvas.width !== Math.round(this.widthCss * dpr) || this.canvas.height !== Math.round(canvasH * dpr)) this.syncSize(this.widthCss, this.padX);
    const w = this.canvas.width / dpr, ctx = this.ctx, rgb = hexToRgb(this.config.accentHex), accent = this.config.accentHex, mode = this.config.mode;
    ctx.save(); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, canvasH);
    if (mode === 'piano') draw3DPiano(ctx, this.physics, w, canvasH, this.config.paletteOverride ?? resolvePianoPalette(this.config.themeSlug, this.config.isDark), this.padX, this.config.isDark);
    else if (mode === 'spectrum') drawRippleSpectrum(ctx, this.physics, w, canvasH, rgb, this.config.isDark, this.padX);
    else if (mode === 'pulse') drawHorizonPulse(ctx, this.physics, w, canvasH, rgb, this.config.isDark, this.padX);
    else getVisualizerBundle()?.drawMode(mode, ctx, w, canvasH, this.padX, this.physics, this.config.isDark, accent, this.config.ringActive);
    ctx.restore();
    this.lastStaticSig = this.computeStaticSig();
  }

  private onTick(nowMs: number, dtMs = 28): boolean {
    if (this.config.mode === 'off' || this.config.muted || !this.ctx) {
      this.animating = false; this.lastPhysicsAt = 0; this.physics.reset(); this.clearCanvas(); return false;
    }
    if (this.isReducedMotion()) {
      this.physics.reset(); this.drawFrame(); this.animating = false; this.lastPhysicsAt = 0; return false;
    }
    let elapsed = this.lastPhysicsAt > 0 ? nowMs - this.lastPhysicsAt : 28;
    if (!Number.isFinite(elapsed) || elapsed < -50) {
      this.lastPhysicsAt = nowMs;
      if (this.physics.lastPulseAt > nowMs || nowMs - this.physics.lastPulseAt > 60_000) this.physics.lastPulseAt = nowMs;
      elapsed = Math.max(14, Math.min(64, Number.isFinite(dtMs) ? dtMs : 28));
    } else if (elapsed < 0) { this.lastPhysicsAt = nowMs; return true; }
    const cap = this.clock.getFpsCap();
    if (elapsed >= (cap > 0 ? Math.max(8, Math.floor((1000 / cap) * 0.72)) : 14)) {
      this.lastPhysicsAt = nowMs;
      try {
        const res = this.physics.step(elapsed, this.config.mode, nowMs);
        if (this.config.mode === 'band') { const beat = this.physics.band.consumeBeat(); if (beat) this.onBandBeat?.(beat); }
        this.drawFrame();
        if (res.settled) { this.animating = false; this.lastPhysicsAt = 0; return false; }
      } catch { this.animating = false; this.lastPhysicsAt = 0; return false; }
    }
    return true;
  }

  private computeStaticSig(): string {
    if (this.config.mode === 'off' || this.config.muted) return 'blank';
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const palKey = `${this.config.themeSlug}:${this.config.paletteOverride?.chassis ?? ''}:${this.config.paletteOverride?.hammerCore ?? ''}`;
    return `${this.widthCss}|${this.padX}|${dpr}|${this.config.mode}|${getVisualizerBundle() ? 1 : 0}|${palKey}|${this.config.isDark ? 1 : 0}|${this.config.accentHex}|${this.config.aiWorking ? 1 : 0}|${this.config.orbMode ?? ''}|${this.config.activeWorkers ?? 0}|${Math.round(this.config.tokensPerSec ?? 0)}|${this.config.ringActive ? 1 : 0}`;
  }
}
