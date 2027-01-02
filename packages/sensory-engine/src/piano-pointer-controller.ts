import { isExtraStageMode } from './extra-stage-ids.js';
import type { PianoPhysicsEngine } from './piano-physics.js';
import { PIANO_CANVAS_HEIGHT, type PianoKeyHit } from './piano-renderer.js';
import type { PianoRenderConfig, VisualizerPulseEvent } from './types.js';

export interface PianoPointerHost {
  readonly physics: PianoPhysicsEngine;
  getConfig: () => PianoRenderConfig;
  getMetrics: () => { widthCss: number; padX: number };
  hitTestKey: (xCss: number, yCss: number) => PianoKeyHit | null;
  pulse: (evt: VisualizerPulseEvent) => void;
  wakeAndDraw: (nowMs: number) => void;
}

export interface PianoPointerCallbacks {
  onKeyStrike?: (hit: PianoKeyHit, pulse: VisualizerPulseEvent) => void;
  onRunnerAction?: (action: string, xRatio: number, midi?: number, bonusMidi?: number) => void;
  onDragEnd?: () => void;
}

export function bindPianoCanvasPointer(
  canvas: HTMLCanvasElement,
  host: PianoPointerHost,
  opts: PianoPointerCallbacks = {},
): () => void {
  let activePointerId: number | null = null;
  let activeGlidePointerId: number | null = null;
  let lastGlideSlot = -1;
  let lastGlideAt = 0;
  let lastKeySig = '';

  const strikeFromEvent = (e: PointerEvent, intensity: number): boolean => {
    const cfg = host.getConfig();
    if (cfg.mode !== 'piano' || cfg.muted) return false;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const { widthCss } = host.getMetrics();
    const hit = host.hitTestKey(
      ((e.clientX - rect.left) * widthCss) / rect.width,
      ((e.clientY - rect.top) * PIANO_CANVAS_HEIGHT) / rect.height,
    );
    if (!hit) return false;
    const sig = `${hit.isBlack ? 'b' : 'w'}:${hit.whiteIdx}`;
    if (sig === lastKeySig) return true;
    lastKeySig = sig;
    const pulse: VisualizerPulseEvent = {
      kind: 'key', xRatio: hit.xRatio, isBlack: hit.isBlack, midi: hit.midi, intensity,
    };
    host.pulse(pulse);
    opts.onKeyStrike?.(hit, pulse);
    return true;
  };

  const toXRatio = (e: PointerEvent): number | null => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const { widthCss, padX } = host.getMetrics();
    const x = ((e.clientX - rect.left) * widthCss) / rect.width;
    return Math.max(0.03, Math.min(0.97, (x - padX) / Math.max(1, widthCss - padX * 2)));
  };

  const onDown = (e: PointerEvent) => {
    const cfg = host.getConfig();
    if (e.button !== 0 || cfg.muted) return;
    const m = cfg.mode;
    if (m === 'cyberrun' || m === 'melodyhop' || m === 'band' || m === 'duel' || isExtraStageMode(m)) {
      const xRatio = toXRatio(e);
      if (xRatio === null) return;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      host.physics.markUserPulse(nowMs);
      if (m === 'melodyhop') {
        const hit = host.physics.melodyhop.triggerPointer(xRatio, nowMs, false);
        host.wakeAndDraw(nowMs);
        if (typeof hit !== 'string') opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
        activeGlidePointerId = e.pointerId; lastGlideSlot = Math.min(8, Math.floor(xRatio * 9));
        try { canvas.setPointerCapture?.(e.pointerId); } catch {}
      } else if (isExtraStageMode(m)) {
        const hit = host.physics.extras[m].triggerPointer(xRatio, nowMs);
        host.wakeAndDraw(nowMs);
        opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
        activeGlidePointerId = e.pointerId; lastGlideSlot = Math.min(11, Math.floor(xRatio * 12)); lastGlideAt = nowMs;
        try { canvas.setPointerCapture?.(e.pointerId); } catch {}
      } else if (m === 'band' || m === 'duel') {
        const hit = m === 'band' ? host.physics.band.triggerPointer(xRatio, nowMs, false) : host.physics.duel.triggerPointer(xRatio, nowMs);
        host.wakeAndDraw(nowMs);
        if (typeof hit !== 'string') opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
        if (m === 'band') {
          activeGlidePointerId = e.pointerId;
          const slots = Math.max(1, host.physics.band.activeCount);
          lastGlideSlot = Math.min(slots - 1, Math.floor(xRatio * slots));
          try { canvas.setPointerCapture?.(e.pointerId); } catch {}
        }
      } else {
        const action = host.physics.cyberrun.triggerPointer(xRatio, nowMs);
        host.wakeAndDraw(nowMs);
        opts.onRunnerAction?.(typeof action === 'string' ? action : action.action, xRatio);
      }
      e.preventDefault(); e.stopPropagation();
      return;
    }
    if (m !== 'piano') return;
    lastKeySig = '';
    if (!strikeFromEvent(e, 0.96)) return;
    activePointerId = e.pointerId;
    try { canvas.setPointerCapture?.(e.pointerId); } catch {}
    e.preventDefault(); e.stopPropagation();
  };

  const onMove = (e: PointerEvent) => {
    const cfg = host.getConfig();
    const m = cfg.mode;
    if (activeGlidePointerId !== null && e.pointerId === activeGlidePointerId && !cfg.muted && (m === 'melodyhop' || m === 'band' || isExtraStageMode(m))) {
      const xRatio = toXRatio(e);
      if (xRatio === null) return;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const slots = m === 'band' ? host.physics.band.activeCount : m === 'melodyhop' ? 9 : 12;
      const slot = Math.min(slots - 1, Math.floor(xRatio * slots));
      if (slot === lastGlideSlot || (isExtraStageMode(m) && nowMs - lastGlideAt < 48)) return;
      lastGlideSlot = slot; lastGlideAt = nowMs;
      host.physics.markUserPulse(nowMs);
      if (isExtraStageMode(m)) {
        const hit = host.physics.extras[m].triggerPointer(xRatio, nowMs);
        host.wakeAndDraw(nowMs);
        opts.onRunnerAction?.('glide', hit.xRatio, hit.midi, hit.bonusMidi);
      } else {
        const hit = m === 'band' ? host.physics.band.triggerPointer(xRatio, nowMs, true) : host.physics.melodyhop.triggerPointer(xRatio, nowMs, true);
        host.wakeAndDraw(nowMs);
        if (typeof hit !== 'string') opts.onRunnerAction?.(hit.action, hit.xRatio, hit.midi, hit.bonusMidi);
      }
      return;
    }
    if (m === 'band' && !cfg.muted && activeGlidePointerId === null) {
      const xr = toXRatio(e);
      if (xr !== null && host.physics.band.setHover(xr)) {
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        host.physics.markUserPulse(nowMs);
        host.wakeAndDraw(nowMs);
      }
      return;
    }
    if (activePointerId !== null && e.pointerId === activePointerId) strikeFromEvent(e, 0.84);
  };

  const onLeave = () => {
    if (host.getConfig().mode === 'band' && host.physics.band.setHover(null)) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      host.physics.markUserPulse(nowMs);
      host.wakeAndDraw(nowMs);
    }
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

  const events = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onEnd], ['pointercancel', onEnd], ['lostpointercapture', onEnd], ['pointerleave', onLeave]] as const;
  for (const [ev, fn] of events) canvas.addEventListener(ev, fn);
  return () => { for (const [ev, fn] of events) canvas.removeEventListener(ev, fn); };
}
