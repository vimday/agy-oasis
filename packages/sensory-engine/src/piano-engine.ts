import type { OasisMotionClock } from './motion-clock.js';
import { resolvePianoPalette } from './piano-palettes.js';
import { PianoPhysicsEngine } from './piano-physics.js';
import {
  PAD_X, PIANO_CANVAS_HEIGHT, type PianoKeyHit,
  draw3DPiano, drawHorizonPulse, drawRippleSpectrum, hexToRgb, hitTestPianoKey,
} from './piano-renderer.js';
import { BAND_HEIGHT, type BandAction, type BandBeatEvent, drawBandStage } from './band-renderer.js';
import { type CyberRunAction, drawCyberRunStage } from './cyberrun-renderer.js';
import { DUEL_HEIGHT, type DuelAction, drawDuelStage } from './duel-renderer.js';
import { EXTRA_STAGE_IDS, isExtraStageMode } from './interactive-stages.js';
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
  onRunnerAction?: (action: CyberRunAction | MelodyHopAction | BandAction | DuelAction | string, xRatio: number, midi?: number, bonusMidi?: number) => void;
  onBandBeat?: (beat: BandBeatEvent) => void;
  onDragEnd?: () => void;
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
  private unsub: (() => void) | null = null; private unbindPointer: (() => void) | null = null; private onBandBeat?: (beat: BandBeatEvent) => void;

  constructor(clock: OasisMotionClock, id = 'oasis-piano-visualizer') { this.clock = clock; this.subId = id; }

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

    let activePointerId: number | null = null;
    let activeGlidePointerId: number | null = null;
    let lastGlideSlot = -1;
    let lastKeySig = '';

    const strikeFromEvent = (e: PointerEvent, intensity: number): boolean => {
      if (this.config.mode !== 'piano' || this.config.muted) return false;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const hit = this.hitTestKey((e.clientX - rect.left) * this.widthCss / rect.width,
        (e.clientY - rect.top) * PIANO_CANVAS_HEIGHT / rect.height);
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
      const x = (e.clientX - rect.left) * this.widthCss / rect.width;
      return Math.max(0.03, Math.min(0.97, (x - this.padX) / Math.max(1, this.widthCss - this.padX * 2)));
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || this.config.muted) return;
      if (this.config.mode === 'cyberrun' || this.config.mode === 'melodyhop' || this.config.mode === 'band' || this.config.mode === 'duel' || isExtraStageMode(this.config.mode)) {
        const xRatio = toXRatio(e);
        if (xRatio === null) return;
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.physics.markUserPulse(nowMs);
        if (this.config.mode === 'melodyhop') {
          const hit = this.physics.melodyhop.triggerPointer(xRatio, nowMs, false);
          this.wakeAndDraw(nowMs);
          opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
          activeGlidePointerId = e.pointerId; lastGlideSlot = Math.min(8, Math.floor(xRatio * 9));
          try { canvas.setPointerCapture?.(e.pointerId); } catch {}
        } else if (isExtraStageMode(this.config.mode)) {
          const hit = this.physics.extras[this.config.mode].triggerPointer(xRatio, nowMs);
          this.wakeAndDraw(nowMs);
          opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
        } else if (this.config.mode === 'band' || this.config.mode === 'duel') {
          const hit = this.config.mode === 'band' ? this.physics.band.triggerPointer(xRatio, nowMs, false) : this.physics.duel.triggerPointer(xRatio, nowMs);
          this.wakeAndDraw(nowMs);
          opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
          if (this.config.mode === 'band') {
            activeGlidePointerId = e.pointerId; lastGlideSlot = 'memberIdx' in hit ? (hit.memberIdx ?? -1) : -1;
            try { canvas.setPointerCapture?.(e.pointerId); } catch {}
          }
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
      const m = this.config.mode;
      if (activeGlidePointerId !== null && e.pointerId === activeGlidePointerId && (m === 'melodyhop' || m === 'band') && !this.config.muted) {
        const xRatio = toXRatio(e);
        if (xRatio === null) return;
        const slots = m === 'band' ? this.physics.band.activeCount : 9;
        const slot = Math.min(slots - 1, Math.floor(xRatio * slots));
        if (slot === lastGlideSlot) return;
        lastGlideSlot = slot;
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.physics.markUserPulse(nowMs);
        const hit = m === 'band' ? this.physics.band.triggerPointer(xRatio, nowMs, true) : this.physics.melodyhop.triggerPointer(xRatio, nowMs, true);
        this.wakeAndDraw(nowMs);
        opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
        return;
      }
      if (m === 'band' && !this.config.muted && activeGlidePointerId === null) {
        const xr = toXRatio(e);
        if (xr !== null && this.physics.band.setHover(xr)) this.wakeAndDraw(typeof performance !== 'undefined' ? performance.now() : Date.now());
        return;
      }
      if (activePointerId !== null && e.pointerId === activePointerId) strikeFromEvent(e, 0.84);
    };
    const onLeave = () => { if (this.config.mode === 'band' && this.physics.band.setHover(null)) this.wakeAndDraw(typeof performance !== 'undefined' ? performance.now() : Date.now()); };

    const onEnd = (e: PointerEvent) => {
      if (activeGlidePointerId !== null && e.pointerId === activeGlidePointerId) {
        activeGlidePointerId = null; lastGlideSlot = -1;
      } else if (activePointerId !== null && e.pointerId === activePointerId) {
        activePointerId = null; lastKeySig = '';
      } else return;
      try { canvas.releasePointerCapture?.(e.pointerId); } catch {}
      opts.onDragEnd?.();
    };

    const events = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onEnd], ['pointercancel', onEnd], ['lostpointercapture', onEnd], ['pointerleave', onLeave]] as const;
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
    const m = this.config.mode;
    return isExtraStageMode(m) ? this.physics.extras[m].height : m === 'melodyhop' ? MELODYHOP_HEIGHT : m === 'band' ? BAND_HEIGHT : m === 'duel' ? DUEL_HEIGHT : PIANO_CANVAS_HEIGHT;
  }

  updateConfig(next: Partial<PianoRenderConfig>): void {
    const prev = this.config, prevHeight = this.activeCanvasHeight();
    this.config = { ...prev, ...next };
    const { mode, muted, aiWorking, orbMode } = this.config;
    if (next.locale !== undefined) this.physics.band.setLocale(next.locale);
    if (this.activeCanvasHeight() !== prevHeight && this.canvas) this.syncSize(this.widthCss, this.padX);
    if (mode !== prev.mode || (muted && !prev.muted)) this.stopMotion();
    if (mode === 'off' || muted) return this.drawIfDirty();
    if (mode === 'band' && (mode !== prev.mode || next.activeWorkers !== undefined || next.tokensPerSec !== undefined)) {
      const animatedChange = this.physics.band.setLiveTelemetry(this.config.activeWorkers, this.config.tokensPerSec, mode !== prev.mode);
      if (animatedChange && !this.animating) this.wakeAndDraw(typeof performance !== 'undefined' ? performance.now() : Date.now());
    }
    if (mode === 'cyberrun' || mode === 'melodyhop' || mode === 'band' || mode === 'duel' || isExtraStageMode(mode)) {
      const active = Boolean(aiWorking) || (mode === 'band' && (this.config.activeWorkers ?? 0) > 0);
      const game = isExtraStageMode(mode) ? this.physics.extras[mode] : this.physics[mode];
      const wasWorking = game.aiWorking;
      if (wasWorking !== active || prev.orbMode !== orbMode) game.setAiWorking(active, orbMode);
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (active && (!this.animating || !this.clock.isSubscriberActive(this.subId))) {
        this.animating = false; this.physics.lastPulseAt = nowMs; this.wakeAndDraw(nowMs); return;
      }
      if (active && !this.clock.isRunning()) this.clock.wake(this.subId);
      if (!active && wasWorking) this.physics.lastPulseAt = nowMs;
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
      this.lastStaticSig = '';
    }
    if (this.canvas.style.width !== `${w}px`) this.canvas.style.width = `${w}px`;
    if (this.canvas.style.height !== `${canvasH}px`) this.canvas.style.height = `${canvasH}px`;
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

  private wakeAndDraw(nowMs: number): void {
    if (!this.ctx) return;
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
    else if (mode === 'spacewalk') drawSpacewalkStage(ctx, w, canvasH, this.padX, this.physics.vibes, this.config.isDark, accent);
    else if (mode === 'cyberpunk') drawCyberpunkStage(ctx, w, canvasH, this.padX, this.physics.vibes, this.config.isDark, accent);
    else if (mode === 'melodyhop') drawMelodyHopStage(ctx, w, canvasH, this.padX, this.physics.melodyhop, this.config.isDark, accent);
    else if (mode === 'band') drawBandStage(ctx, w, canvasH, this.padX, this.physics.band, this.config.isDark, accent);
    else if (mode === 'duel') drawDuelStage(ctx, w, canvasH, this.padX, this.physics.duel, this.config.isDark, accent);
    else if (mode === 'cyberrun') drawCyberRunStage(ctx, w, canvasH, this.padX, this.physics.cyberrun, this.config.isDark, accent);
    else if (isExtraStageMode(mode)) this.physics.extras[mode].draw(ctx, w, canvasH, this.padX, this.config.isDark, accent);
    ctx.restore();
    this.lastStaticSig = this.computeStaticSig();
  }

  private onTick(nowMs: number, dtMs = 28): boolean {
    if (this.config.mode === 'off' || this.config.muted || !this.ctx) {
      this.animating = false; this.lastPhysicsAt = 0; this.physics.reset(); this.clearCanvas(); return false;
    }
    let elapsed = this.lastPhysicsAt > 0 ? nowMs - this.lastPhysicsAt : 28;
    if (!Number.isFinite(elapsed) || elapsed < -50) {
      this.lastPhysicsAt = nowMs;
      if (this.physics.lastPulseAt > nowMs || nowMs - this.physics.lastPulseAt > 60_000) this.physics.lastPulseAt = nowMs;
      elapsed = Math.max(24, Math.min(64, Number.isFinite(dtMs) ? dtMs : 28));
    } else if (elapsed < 0) { this.lastPhysicsAt = nowMs; return true; }
    const cap = this.clock.getFpsCap();
    if (elapsed >= (cap > 0 ? Math.max(8, Math.floor((1000 / cap) * 0.72)) : 24)) {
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
    return `${this.widthCss}|${this.padX}|${dpr}|${this.config.mode}|${palKey}|${this.config.isDark ? 1 : 0}|${this.config.accentHex}|${this.config.aiWorking ? 1 : 0}|${this.config.orbMode ?? ''}|${this.config.activeWorkers ?? 0}|${Math.round(this.config.tokensPerSec ?? 0)}`;
  }
}
