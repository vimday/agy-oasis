import type { OasisMotionClock } from './motion-clock.js';
import { resolvePianoPalette } from './piano-palettes.js';
import { PianoPhysicsEngine } from './piano-physics.js';
import {
  PAD_X,
  PIANO_CANVAS_HEIGHT,
  type PianoKeyHit,
  draw3DPiano,
  drawHorizonPulse,
  drawRippleSpectrum,
  hexToRgb,
  hitTestPianoKey,
} from './piano-renderer.js';
import { type CyberRunAction, drawCyberRunStage } from './cyberrun-renderer.js';
import { drawCyberpunkStage, drawSpacewalkStage } from './stage-vibes-renderer.js';
import type { PianoRenderConfig, VisualizerPulseEvent } from './types.js';

export type { PianoRenderConfig } from './types.js';

export {
  PAD_X,
  PIANO_CANVAS_HEIGHT,
  PIANO_KEYBED_HEIGHT,
  PIANO_KEYBED_TOP,
  draw3DPiano,
  hitTestPianoKey,
  rgbTriplet,
  type PianoKeyHit,
} from './piano-renderer.js';

export interface PianoPointerOptions {
  onKeyStrike?: (hit: PianoKeyHit, pulse: VisualizerPulseEvent) => void;
  onRunnerAction?: (action: CyberRunAction, xRatio: number) => void;
  onDragEnd?: () => void;
}

export class PianoVisualizerEngine {
  readonly physics = new PianoPhysicsEngine();
  private readonly clock: OasisMotionClock;
  private readonly subId: string;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private config: PianoRenderConfig = {
    mode: 'off',
    themeSlug: 'obsidian',
    isDark: true,
    accentHex: '#8972E6',
    contextPct: 0,
    muted: false,
  };
  private widthCss = 400;
  private padX = PAD_X;
  private lastStaticSig = '';
  private animating = false;
  private lastPhysicsAt = 0;
  private unsub: (() => void) | null = null;
  private unbindPointer: (() => void) | null = null;

  constructor(clock: OasisMotionClock, id = 'oasis-piano-visualizer') {
    this.clock = clock;
    this.subId = id;
  }

  attach(canvas: HTMLCanvasElement, observeTarget?: Element | null, pointerOpts?: PianoPointerOptions): void {
    this.detach();
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lastStaticSig = '';
    this.unsub = this.clock.subscribe(
      this.subId,
      (nowMs) => this.onTick(nowMs),
      { target: observeTarget ?? canvas, pauseOnBlur: false },
    );
    this.syncSize(canvas.parentElement?.getBoundingClientRect().width || 400);
    if (pointerOpts) this.bindInteractivePointer(pointerOpts);
    if (this.config.mode === 'off' || this.config.muted) this.clearCanvas();
    else this.drawIfDirty(true);
  }

  detach(): void {
    this.unbindPointer?.();
    this.unbindPointer = null;
    this.unsub?.();
    this.unsub = null;
    this.animating = false;
    this.lastPhysicsAt = 0;
    this.lastStaticSig = '';
    this.physics.cyberrun.setAiWorking(false);
    this.physics.reset();
    this.clearCanvas();
    this.canvas = null;
    this.ctx = null;
  }

  isAnimating(): boolean {
    return this.animating;
  }

  hitTestKey(xCss: number, yCss: number): PianoKeyHit | null {
    return hitTestPianoKey(xCss, yCss, this.widthCss, this.padX);
  }

  bindInteractivePointer(opts: PianoPointerOptions = {}): () => void {
    this.unbindPointer?.();
    const canvas = this.canvas;
    if (!canvas) return () => {};

    let activePointerId: number | null = null;
    let lastKeySig = '';

    const strikeFromEvent = (e: PointerEvent, intensity: number): boolean => {
      if (this.config.mode !== 'piano' || this.config.muted) return false;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const hit = this.hitTestKey(e.clientX - rect.left, e.clientY - rect.top);
      if (!hit) return false;
      const sig = `${hit.isBlack ? 'b' : 'w'}:${hit.whiteIdx}`;
      if (sig === lastKeySig) return true;
      lastKeySig = sig;
      const pulse: VisualizerPulseEvent = {
        kind: 'key',
        xRatio: hit.xRatio,
        isBlack: hit.isBlack,
        midi: hit.midi,
        intensity,
      };
      this.pulse(pulse);
      opts.onKeyStrike?.(hit, pulse);
      return true;
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || this.config.muted) return;
      if (this.config.mode === 'cyberrun') {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const usableW = Math.max(1, rect.width - this.padX * 2);
        const xRatio = Math.max(0, Math.min(1, (e.clientX - rect.left - this.padX) / usableW));
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.physics.lastPulseAt = nowMs;
        const action = this.physics.cyberrun.triggerPointer(xRatio, nowMs);
        this.wakeAndDraw(nowMs);
        opts.onRunnerAction?.(action, xRatio);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (this.config.mode !== 'piano') return;
      lastKeySig = '';
      if (!strikeFromEvent(e, 0.96)) return;
      activePointerId = e.pointerId;
      try { canvas.setPointerCapture?.(e.pointerId); } catch {}
      e.preventDefault();
      e.stopPropagation();
    };

    const onMove = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      strikeFromEvent(e, 0.84);
    };

    const onEnd = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      activePointerId = null;
      lastKeySig = '';
      try { canvas.releasePointerCapture?.(e.pointerId); } catch {}
      opts.onDragEnd?.();
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onEnd);
    canvas.addEventListener('pointercancel', onEnd);

    const unbind = () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onEnd);
      canvas.removeEventListener('pointercancel', onEnd);
      if (this.unbindPointer === unbind) this.unbindPointer = null;
    };
    this.unbindPointer = unbind;
    return unbind;
  }

  clearCanvas(): void {
    if (!this.canvas || !this.ctx) return;
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.restore();
    this.lastStaticSig = '';
  }

  updateConfig(next: Partial<PianoRenderConfig>): void {
    const prevWorking = Boolean(this.config.aiWorking);
    this.config = { ...this.config, ...next };
    if (this.config.mode === 'off' || this.config.muted) {
      this.physics.cyberrun.setAiWorking(false);
      this.animating = false;
      this.lastPhysicsAt = 0;
      this.clock.sleep(this.subId);
      this.physics.reset();
      this.clearCanvas();
      return;
    }
    if (this.config.mode === 'cyberrun') {
      const active = Boolean(this.config.aiWorking);
      this.physics.cyberrun.setAiWorking(active, this.config.orbMode);
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (active && !this.animating) {
        this.physics.lastPulseAt = nowMs;
        this.wakeAndDraw(nowMs);
        return;
      }
      if (!active && prevWorking) this.physics.lastPulseAt = nowMs;
    } else if (prevWorking) {
      this.physics.cyberrun.setAiWorking(false);
    }
    if (!this.animating) this.drawIfDirty(false);
  }

  syncSize(cssWidth: number, padX?: number): void {
    if (!this.canvas) return;
    const w = Math.max(160, Math.round(cssWidth));
    this.widthCss = w;
    if (typeof padX === 'number' && Number.isFinite(padX)) {
      const nextPad = Math.max(12, Math.round(padX));
      if (nextPad !== this.padX) {
        this.padX = nextPad;
        this.lastStaticSig = '';
      }
    }
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(PIANO_CANVAS_HEIGHT * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${PIANO_CANVAS_HEIGHT}px`;
      this.lastStaticSig = '';
    }
  }

  pulse(evt: VisualizerPulseEvent, nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): void {
    if (this.config.mode === 'off' || this.config.muted || evt.kind === 'previewChord') return;
    const pct = Math.max(4, Math.min(96, Number(this.config.contextPct) || 10));
    this.physics.applyPulse(evt, this.config.mode, nowMs, pct / 100);
    this.wakeAndDraw(nowMs);
  }

  triggerHookEvent(mood: string, caption?: string, nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): void {
    if (this.config.mode !== 'cyberrun' || this.config.muted) return;
    this.physics.lastPulseAt = nowMs;
    this.physics.cyberrun.triggerHookEvent(mood, caption, nowMs);
    this.wakeAndDraw(nowMs);
  }

  private wakeAndDraw(nowMs: number): void {
    this.drawFrame();
    if (!this.animating) {
      this.animating = true;
      this.lastPhysicsAt = nowMs;
      this.clock.wake(this.subId);
    }
  }

  drawIfDirty(force = false): void {
    if (!this.canvas || !this.ctx) return;
    if (this.config.mode === 'off' || this.config.muted) {
      this.clearCanvas();
      return;
    }
    const sig = this.computeStaticSig();
    if (!force && sig === this.lastStaticSig) return;
    this.drawFrame();
  }

  drawFrame(): void {
    if (!this.canvas || !this.ctx) return;
    if (this.config.mode === 'off' || this.config.muted) {
      this.clearCanvas();
      return;
    }
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const w = this.canvas.width / dpr;
    const ctx = this.ctx;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, PIANO_CANVAS_HEIGHT);

    const warn = this.config.contextPct >= 80;
    const rgb: [number, number, number] = warn ? [217, 119, 6] : hexToRgb(this.config.accentHex);

    if (this.config.mode === 'piano') {
      const pal = this.config.paletteOverride ?? resolvePianoPalette(this.config.themeSlug, this.config.isDark);
      draw3DPiano(ctx, this.physics, w, PIANO_CANVAS_HEIGHT, pal, this.padX, this.config.isDark);
    } else if (this.config.mode === 'spectrum') {
      drawRippleSpectrum(ctx, this.physics, w, PIANO_CANVAS_HEIGHT, rgb, this.config.isDark, this.padX);
    } else if (this.config.mode === 'pulse') {
      drawHorizonPulse(ctx, this.physics, w, PIANO_CANVAS_HEIGHT, rgb, this.config.isDark, this.padX);
    } else if (this.config.mode === 'spacewalk') {
      drawSpacewalkStage(ctx, w, PIANO_CANVAS_HEIGHT, this.padX, this.physics.vibes, this.config.isDark, warn ? '#D97706' : this.config.accentHex);
    } else if (this.config.mode === 'cyberpunk') {
      drawCyberpunkStage(ctx, w, PIANO_CANVAS_HEIGHT, this.padX, this.physics.vibes, this.config.isDark, warn ? '#D97706' : this.config.accentHex);
    } else if (this.config.mode === 'cyberrun') {
      drawCyberRunStage(ctx, w, PIANO_CANVAS_HEIGHT, this.padX, this.physics.cyberrun, this.config.isDark, warn ? '#D97706' : this.config.accentHex);
    }

    ctx.restore();
    this.lastStaticSig = this.computeStaticSig();
  }

  private onTick(nowMs: number): boolean {
    if (this.config.mode === 'off' || this.config.muted || !this.ctx) {
      this.animating = false;
      this.physics.reset();
      this.clearCanvas();
      return false;
    }
    const elapsed = this.lastPhysicsAt > 0 ? nowMs - this.lastPhysicsAt : 28;
    if (elapsed >= 24) {
      this.lastPhysicsAt = nowMs;
      const res = this.physics.step(elapsed, this.config.mode, nowMs);
      this.drawFrame();
      if (res.settled) {
        this.animating = false;
        this.lastPhysicsAt = 0;
        return false; // Strict 0 fps stop!
      }
    }
    return true;
  }

  private computeStaticSig(): string {
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const warn = this.config.contextPct >= 80 ? '1' : '0';
    const palKey = this.config.paletteOverride?.chassis ?? this.config.themeSlug;
    return `${this.widthCss}|${this.padX}|${dpr}|${this.config.mode}|${palKey}|${this.config.isDark ? 1 : 0}|${this.config.accentHex}|${warn}|${this.config.aiWorking ? 1 : 0}|${this.config.orbMode ?? ''}`;
  }
}
