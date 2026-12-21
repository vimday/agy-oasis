import type { OasisMotionClock } from './motion-clock.js';
import { resolvePianoPalette } from './piano-palettes.js';
import { PianoPhysicsEngine } from './piano-physics.js';
import {
  PAD_X, PIANO_CANVAS_HEIGHT, type PianoKeyHit,
  draw3DPiano, drawHorizonPulse, drawRippleSpectrum, hexToRgb, hitTestPianoKey,
} from './piano-renderer.js';
import { BAND_HEIGHT, type BandAction, drawBandStage } from './band-renderer.js';
import { type CyberRunAction, drawCyberRunStage } from './cyberrun-renderer.js';
import { DUEL_HEIGHT, type DuelAction, drawDuelStage } from './duel-renderer.js';
import { MELODYHOP_HEIGHT, type MelodyHopAction, drawMelodyHopStage } from './melodyhop-renderer.js';
import { drawCyberpunkStage, drawSpacewalkStage } from './stage-vibes-renderer.js';
import type { PianoRenderConfig, VisualizerPulseEvent } from './types.js';

export type { PianoRenderConfig } from './types.js';
export {
  PAD_X, PIANO_CANVAS_HEIGHT, PIANO_KEYBED_HEIGHT, PIANO_KEYBED_TOP,
  draw3DPiano, hitTestPianoKey, rgbTriplet, type PianoKeyHit,
} from './piano-renderer.js';

export interface PianoPointerOptions {
  onKeyStrike?: (hit: PianoKeyHit, pulse: VisualizerPulseEvent) => void;
  onRunnerAction?: (action: CyberRunAction | MelodyHopAction | BandAction | DuelAction, xRatio: number, midi?: number, bonusMidi?: number) => void;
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
    this.physics.cyberrun.setAiWorking(false); this.physics.melodyhop.setAiWorking(false); this.physics.band.setAiWorking(false); this.physics.duel.setAiWorking(false);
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
    let activeGlidePointerId: number | null = null;
    let lastGlideSlot = -1;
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

    const toXRatio = (e: PointerEvent): number | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return Math.max(0.03, Math.min(0.97, (e.clientX - rect.left - this.padX) / Math.max(1, rect.width - this.padX * 2)));
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || this.config.muted) return;
      if (this.config.mode === 'cyberrun' || this.config.mode === 'melodyhop' || this.config.mode === 'band' || this.config.mode === 'duel') {
        const xRatio = toXRatio(e);
        if (xRatio === null) return;
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.physics.lastPulseAt = nowMs;
        if (this.config.mode === 'melodyhop') {
          const hit = this.physics.melodyhop.triggerPointer(xRatio, nowMs, false);
          this.wakeAndDraw(nowMs);
          opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
          activeGlidePointerId = e.pointerId; lastGlideSlot = Math.min(8, Math.floor(xRatio * 9));
          try { canvas.setPointerCapture?.(e.pointerId); } catch {}
        } else if (this.config.mode === 'band' || this.config.mode === 'duel') {
          const hit = this.config.mode === 'band' ? this.physics.band.triggerPointer(xRatio, nowMs) : this.physics.duel.triggerPointer(xRatio, nowMs);
          this.wakeAndDraw(nowMs);
          opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
        } else {
          const action = this.physics.cyberrun.triggerPointer(xRatio, nowMs);
          this.wakeAndDraw(nowMs);
          opts.onRunnerAction?.(action, xRatio);
        }
        e.preventDefault(); e.stopPropagation();
        return;
      }
      if (this.config.mode !== 'piano') return;
      lastKeySig = '';
      if (!strikeFromEvent(e, 0.96)) return;
      activePointerId = e.pointerId;
      try { canvas.setPointerCapture?.(e.pointerId); } catch {}
      e.preventDefault(); e.stopPropagation();
    };

    const onMove = (e: PointerEvent) => {
      if (activeGlidePointerId !== null && e.pointerId === activeGlidePointerId && this.config.mode === 'melodyhop' && !this.config.muted) {
        const xRatio = toXRatio(e);
        if (xRatio === null) return;
        const slot = Math.min(8, Math.floor(xRatio * 9));
        if (slot === lastGlideSlot) return;
        lastGlideSlot = slot;
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.physics.lastPulseAt = nowMs;
        const hit = this.physics.melodyhop.triggerPointer(xRatio, nowMs, true);
        this.wakeAndDraw(nowMs);
        opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
        return;
      }
      if (activePointerId !== null && e.pointerId === activePointerId) strikeFromEvent(e, 0.84);
    };

    const onEnd = (e: PointerEvent) => {
      if (activeGlidePointerId !== null && e.pointerId === activeGlidePointerId) {
        activeGlidePointerId = null; lastGlideSlot = -1;
      } else if (activePointerId !== null && e.pointerId === activePointerId) {
        activePointerId = null; lastKeySig = '';
      } else return;
      try { canvas.releasePointerCapture?.(e.pointerId); } catch {}
      opts.onDragEnd?.();
    };

    const events = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onEnd], ['pointercancel', onEnd]] as const;
    for (const [ev, fn] of events) canvas.addEventListener(ev, fn);
    const unbind = () => {
      for (const [ev, fn] of events) canvas.removeEventListener(ev, fn);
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
    return this.config.mode === 'melodyhop' ? MELODYHOP_HEIGHT : this.config.mode === 'band' ? BAND_HEIGHT : this.config.mode === 'duel' ? DUEL_HEIGHT : PIANO_CANVAS_HEIGHT;
  }

  updateConfig(next: Partial<PianoRenderConfig>): void {
    const prevWorking = Boolean(this.config.aiWorking), prevHeight = this.activeCanvasHeight();
    this.config = { ...this.config, ...next }; if (next.locale !== undefined) this.physics.band.setLocale(next.locale);
    if (this.activeCanvasHeight() !== prevHeight && this.canvas) this.syncSize(this.widthCss, this.padX);
    if (this.config.mode === 'off' || this.config.muted) {
      this.physics.cyberrun.setAiWorking(false); this.physics.melodyhop.setAiWorking(false); this.physics.band.setAiWorking(false); this.physics.duel.setAiWorking(false);
      this.animating = false; this.lastPhysicsAt = 0; this.clock.sleep(this.subId); this.physics.reset(); this.clearCanvas();
      return;
    }
    const m = this.config.mode;
    if (m === 'cyberrun' || m === 'melodyhop' || m === 'band' || m === 'duel') {
      const active = Boolean(this.config.aiWorking);
      this.physics.cyberrun.setAiWorking(m === 'cyberrun' && active, this.config.orbMode);
      this.physics.melodyhop.setAiWorking(m === 'melodyhop' && active, this.config.orbMode);
      this.physics.band.setAiWorking(m === 'band' && active, this.config.orbMode);
      this.physics.duel.setAiWorking(m === 'duel' && active, this.config.orbMode);
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (active && !this.animating) { this.physics.lastPulseAt = nowMs; this.wakeAndDraw(nowMs); return; }
      if (!active && prevWorking) this.physics.lastPulseAt = nowMs;
    } else if (prevWorking) {
      this.physics.cyberrun.setAiWorking(false); this.physics.melodyhop.setAiWorking(false); this.physics.band.setAiWorking(false); this.physics.duel.setAiWorking(false);
    }
    if (!this.animating) this.drawIfDirty(false);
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
      this.canvas.style.width = `${w}px`; this.canvas.style.height = `${canvasH}px`;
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
    const m = this.config.mode;
    if ((m !== 'cyberrun' && m !== 'melodyhop' && m !== 'band' && m !== 'duel') || this.config.muted) return;
    this.physics.lastPulseAt = nowMs;
    if (m === 'melodyhop') this.physics.melodyhop.triggerHookEvent(mood, caption, nowMs);
    else if (m === 'band') this.physics.band.triggerHookEvent(mood, caption, nowMs);
    else if (m === 'duel') this.physics.duel.triggerHookEvent(mood, caption, nowMs);
    else this.physics.cyberrun.triggerHookEvent(mood, caption, nowMs);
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
    const canvasH = this.activeCanvasHeight();
    const w = this.canvas.width / dpr;
    const ctx = this.ctx;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, canvasH);

    const rgb: [number, number, number] = hexToRgb(this.config.accentHex);
    const accent = this.config.accentHex;
    const mode = this.config.mode;
    if (mode === 'piano') draw3DPiano(ctx, this.physics, w, canvasH, this.config.paletteOverride ?? resolvePianoPalette(this.config.themeSlug, this.config.isDark), this.padX, this.config.isDark);
    else if (mode === 'spectrum') drawRippleSpectrum(ctx, this.physics, w, canvasH, rgb, this.config.isDark, this.padX);
    else if (mode === 'pulse') drawHorizonPulse(ctx, this.physics, w, canvasH, rgb, this.config.isDark, this.padX);
    else if (mode === 'spacewalk') drawSpacewalkStage(ctx, w, canvasH, this.padX, this.physics.vibes, this.config.isDark, accent);
    else if (mode === 'cyberpunk') drawCyberpunkStage(ctx, w, canvasH, this.padX, this.physics.vibes, this.config.isDark, accent);
    else if (mode === 'melodyhop') drawMelodyHopStage(ctx, w, canvasH, this.padX, this.physics.melodyhop, this.config.isDark, accent);
    else if (mode === 'band') drawBandStage(ctx, w, canvasH, this.padX, this.physics.band, this.config.isDark, accent);
    else if (mode === 'duel') drawDuelStage(ctx, w, canvasH, this.padX, this.physics.duel, this.config.isDark, accent);
    else if (mode === 'cyberrun') drawCyberRunStage(ctx, w, canvasH, this.padX, this.physics.cyberrun, this.config.isDark, accent);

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
    const palKey = this.config.paletteOverride?.chassis ?? this.config.themeSlug;
    return `${this.widthCss}|${this.padX}|${dpr}|${this.config.mode}|${palKey}|${this.config.isDark ? 1 : 0}|${this.config.accentHex}|${this.config.aiWorking ? 1 : 0}|${this.config.orbMode ?? ''}`;
  }
}
