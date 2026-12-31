import { clampFpsCap, isElementVisibleInViewport } from './visibility-gate.js';

export { clampFpsCap, isElementVisibleInViewport } from './visibility-gate.js';

export const DEFAULT_FPS_CAP = 0;
export const FPS_CAP_PRESETS = Object.freeze([0, 15, 24, 30, 45, 60] as const);
const FRAME_REQUEST_LEAD_MS = 4;
const BLUR_THROTTLE_MS = 50;

export type MotionFrameCallback = (nowMs: number, dtMs: number) => boolean | void;

export interface MotionSubscriberOptions { target?: Element | null; pauseOnBlur?: boolean; onVisibilityChange?: (visible: boolean) => void; }

interface SubscriberEntry {
  id: string; callback: MotionFrameCallback; target: Element | null; pauseOnBlur: boolean;
  onVisibilityChange?: (visible: boolean) => void; inViewport: boolean; active: boolean; lastTickMs: number;
}

export interface MotionClockDiagnostics {
  running: boolean; fpsCap: number; activeSubscribers: number; oneShotCount: number; hidden: boolean; focused: boolean;
}

/**
 * Single wake-on-demand rAF coordinator shared by all Oasis visuals.
 * Configurable FPS cap (`0` adaptive / `15..60`), `IntersectionObserver` + `checkVisibility()`
 * + `visibilitychange` + `focus/blur` gating, guaranteeing strict `0 fps` at rest.
 */
export class OasisMotionClock {
  private readonly subscribers = new Map<string, SubscriberEntry>();
  private readonly oneShots = new Set<{ callback: (nowMs: number) => void }>();
  private readonly observedTargets = new Map<Element, Set<string>>();
  private io: IntersectionObserver | null = null;

  private fpsCap = DEFAULT_FPS_CAP;
  private frameIntervalMs = 0;
  private rafId: number | null = null;
  private wakeTimer: ReturnType<typeof setTimeout> | null = null;
  private nextFrameAt: number | null = null;
  private listenersBound = false;
  private disposed = false;

  private readonly doc: Document | undefined;
  private readonly win: Window | undefined;

  constructor(options?: { fpsCap?: number; doc?: Document; win?: Window }) {
    this.doc = options?.doc ?? (typeof document !== 'undefined' ? document : undefined);
    this.win = options?.win ?? (typeof window !== 'undefined' ? window : undefined);
    this.setFpsCap(options?.fpsCap ?? DEFAULT_FPS_CAP);
  }

  get hidden(): boolean { return Boolean(this.doc?.hidden); }
  get active(): boolean { return this.fpsCap > 0; }
  getFpsCap(): number { return this.fpsCap; }

  setFpsCap(fps: number): void {
    const clamped = clampFpsCap(fps);
    if (clamped === this.fpsCap && (clamped === 0 ? this.frameIntervalMs === 0 : this.frameIntervalMs > 0)) return;
    this.fpsCap = clamped;
    this.frameIntervalMs = clamped > 0 ? 1000 / clamped : 0;
    this.nextFrameAt = null;
    this.cancelScheduled();
    this.scheduleNext();
  }

  isRunning(): boolean { return this.rafId !== null || this.wakeTimer !== null; }

  isSubscriberActive(id: string): boolean { return Boolean(this.subscribers.get(id)?.active); }

  setTarget(id: string, target: Element | null): void {
    const entry = this.subscribers.get(id);
    if (!entry || entry.target === target) return;
    if (entry.target) this.unobserveTarget(entry.target, id);
    entry.target = target;
    entry.inViewport = true;
    entry.lastTickMs = 0;
    if (target) this.observeTarget(target, id);
    if (this.hasRunnableWork()) this.scheduleNext();
    else this.pruneIfIdle();
  }

  getDiagnostics(): MotionClockDiagnostics {
    let activeSubscribers = 0;
    for (const sub of this.subscribers.values()) if (sub.active) activeSubscribers++;
    return {
      running: this.isRunning(),
      fpsCap: this.fpsCap,
      activeSubscribers,
      oneShotCount: this.oneShots.size,
      hidden: this.hidden,
      focused: this.isFocused(),
    };
  }

  subscribe(id: string, callback: MotionFrameCallback, opts?: MotionSubscriberOptions): () => void {
    if (this.disposed) return () => {};
    this.unsubscribe(id);
    const entry: SubscriberEntry = {
      id, callback, target: opts?.target ?? null, pauseOnBlur: opts?.pauseOnBlur ?? true,
      onVisibilityChange: opts?.onVisibilityChange, inViewport: true, active: false, lastTickMs: 0,
    };
    this.subscribers.set(id, entry);
    if (entry.target) this.observeTarget(entry.target, id);
    this.ensureListeners();
    return () => { if (this.subscribers.get(id) === entry) this.unsubscribe(id); };
  }

  unsubscribe(id: string): void {
    const prev = this.subscribers.get(id);
    if (!prev) return;
    if (prev.target) this.unobserveTarget(prev.target, id);
    this.subscribers.delete(id);
    this.pruneIfIdle();
  }

  wake(id?: string): void {
    if (this.disposed) return;
    if (id !== undefined) {
      const entry = this.subscribers.get(id);
      if (entry) { entry.active = true; this.reobserveIfStale(entry); }
    } else {
      for (const entry of this.subscribers.values()) { entry.active = true; this.reobserveIfStale(entry); }
    }
    this.ensureListeners();
    this.scheduleNext();
  }

  sleep(id: string): void {
    const entry = this.subscribers.get(id);
    if (!entry) return;
    entry.active = false;
    entry.lastTickMs = 0;
    this.pruneIfIdle();
  }

  requestFrame(callback: (nowMs: number) => void): () => void {
    if (this.disposed) return () => {};
    const entry = { callback };
    this.oneShots.add(entry);
    this.ensureListeners();
    this.scheduleNext();
    return () => {
      this.oneShots.delete(entry);
      this.pruneIfIdle();
    };
  }

  dispose(): void {
    this.disposed = true;
    this.cancelScheduled();
    this.subscribers.clear(); this.oneShots.clear(); this.observedTargets.clear();
    this.io?.disconnect(); this.io = null;
    this.unbindListeners();
  }

  private now(): number { return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now(); }
  private isFocused(): boolean { return !this.doc || typeof this.doc.hasFocus !== 'function' || this.doc.hasFocus() !== false; }

  private canEntryRun(entry: SubscriberEntry, focused: boolean): boolean {
    if (!entry.active) return false;
    if (!isElementVisibleInViewport(entry.target, entry.inViewport, this.doc, this.win)) return false;
    return focused || !entry.pauseOnBlur;
  }

  private effectiveInterval(focused: boolean): number {
    const base = !focused && this.fpsCap === 0 ? BLUR_THROTTLE_MS : this.frameIntervalMs;
    return this.win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? Math.max(base, 100) : base;
  }

  private hasRunnableWork(): boolean {
    if (this.disposed || this.doc?.hidden) return false;
    if (this.oneShots.size > 0) return true;
    const focused = this.isFocused();
    for (const entry of this.subscribers.values()) {
      if (this.canEntryRun(entry, focused)) return true;
    }
    return false;
  }

  private cancelScheduled(): void {
    if (this.wakeTimer !== null) { clearTimeout(this.wakeTimer); this.wakeTimer = null; }
    if (this.rafId !== null) {
      if (this.win?.cancelAnimationFrame) this.win.cancelAnimationFrame(this.rafId);
      else if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.nextFrameAt = null;
  }

  private pruneIfIdle(): void {
    if (!this.hasRunnableWork()) this.cancelScheduled();
    if (this.subscribers.size === 0 && this.oneShots.size === 0) this.unbindListeners();
  }

  private scheduleNext(): void {
    if (this.rafId !== null || this.wakeTimer !== null) return;
    if (!this.hasRunnableWork()) { this.nextFrameAt = null; return; }
    const raf = this.win?.requestAnimationFrame ?? (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
    if (!raf) return;

    const focused = this.isFocused();
    const interval = this.effectiveInterval(focused);
    let remaining = interval > 0 && this.nextFrameAt !== null ? this.nextFrameAt - this.now() : 0;
    if (!Number.isFinite(remaining) || remaining > interval + 50) { this.nextFrameAt = null; remaining = 0; }
    if (remaining > FRAME_REQUEST_LEAD_MS) {
      this.wakeTimer = setTimeout(() => {
        this.wakeTimer = null;
        this.scheduleNext();
      }, Math.ceil(remaining - FRAME_REQUEST_LEAD_MS));
      return;
    }
    this.rafId = raf.call(this.win, this.onFrame);
  }

  private readonly onFrame = (nowMs: number): void => {
    this.rafId = null;
    if (this.disposed || this.doc?.hidden) { this.nextFrameAt = null; return; }

    const focused = this.isFocused();
    const interval = this.effectiveInterval(focused);
    if (interval > 0 && this.nextFrameAt !== null && nowMs + 0.5 < this.nextFrameAt) {
      if (this.nextFrameAt - nowMs <= interval + 50) { this.scheduleNext(); return; }
      this.nextFrameAt = null;
    }
    this.nextFrameAt =
      interval <= 0
        ? null
        : this.nextFrameAt === null || nowMs - this.nextFrameAt >= interval
          ? nowMs + interval
          : this.nextFrameAt + interval;

    if (this.oneShots.size > 0) {
      const shots = Array.from(this.oneShots);
      this.oneShots.clear();
      for (const s of shots) {
        try { s.callback(nowMs); } catch {}
      }
    }

    for (const entry of this.subscribers.values()) {
      if (!this.canEntryRun(entry, focused)) { entry.lastTickMs = 0; continue; }
      const dtMs = entry.lastTickMs > 0 ? Math.min(100, Math.max(1, nowMs - entry.lastTickMs)) : 16.67;
      entry.lastTickMs = nowMs;
      let keepGoing: boolean | void = false;
      try { keepGoing = entry.callback(nowMs, dtMs); } catch { keepGoing = false; }
      if (keepGoing === false) { entry.active = false; entry.lastTickMs = 0; }
    }

    this.scheduleNext();
  };

  private readonly onGlobalWake = (): void => {
    if (this.disposed) return;
    if (this.doc?.hidden) {
      this.cancelScheduled();
      for (const entry of this.subscribers.values()) {
        entry.lastTickMs = 0;
        entry.onVisibilityChange?.(false);
      }
      return;
    }
    const focused = this.isFocused();
    for (const entry of this.subscribers.values()) {
      this.reobserveIfStale(entry);
      const vis = isElementVisibleInViewport(entry.target, entry.inViewport, this.doc, this.win);
      entry.onVisibilityChange?.(vis && (focused || !entry.pauseOnBlur));
    }
    if (focused && this.wakeTimer !== null) { clearTimeout(this.wakeTimer); this.wakeTimer = null; this.nextFrameAt = null; }
    if (this.hasRunnableWork()) this.scheduleNext();
    else this.cancelScheduled();
  };

  private reobserveIfStale(entry: SubscriberEntry): void {
    if (!entry.active || entry.inViewport || !entry.target || !this.io || this.doc?.hidden) return;
    if (!isElementVisibleInViewport(entry.target, true, this.doc, this.win)) return;
    entry.inViewport = true;
    try { this.io.unobserve(entry.target); this.io.observe(entry.target); } catch {}
  }

  private ensureListeners(): void {
    if (this.listenersBound || !this.doc) return;
    this.listenersBound = true;
    this.doc.addEventListener?.('visibilitychange', this.onGlobalWake);
    this.win?.addEventListener?.('focus', this.onGlobalWake);
    this.win?.addEventListener?.('blur', this.onGlobalWake);
    this.win?.addEventListener?.('resize', this.onGlobalWake, { passive: true });
  }

  private unbindListeners(): void {
    if (!this.listenersBound || !this.doc) return;
    this.listenersBound = false;
    this.doc.removeEventListener?.('visibilitychange', this.onGlobalWake);
    this.win?.removeEventListener?.('focus', this.onGlobalWake);
    this.win?.removeEventListener?.('blur', this.onGlobalWake);
    this.win?.removeEventListener?.('resize', this.onGlobalWake);
  }

  private observeTarget(target: Element, id: string): void {
    let ids = this.observedTargets.get(target);
    if (!ids) {
      ids = new Set();
      this.observedTargets.set(target, ids);
      if (!this.io && typeof IntersectionObserver === 'function') {
        this.io = new IntersectionObserver(
          (entries) => {
            for (const ioEntry of entries) {
              const targetIds = this.observedTargets.get(ioEntry.target);
              if (!targetIds) continue;
              const visible = Boolean(ioEntry.isIntersecting);
              for (const subId of targetIds) {
                const sub = this.subscribers.get(subId);
                if (sub) {
                  sub.inViewport = visible;
                  sub.onVisibilityChange?.(visible && !this.doc?.hidden && (this.isFocused() || !sub.pauseOnBlur));
                }
              }
            }
            if (this.hasRunnableWork()) this.scheduleNext();
            else this.cancelScheduled();
          },
          { threshold: 0 },
        );
      }
      this.io?.observe(target);
    }
    ids.add(id);
  }

  private unobserveTarget(target: Element, id: string): void {
    const ids = this.observedTargets.get(target);
    if (!ids) return;
    ids.delete(id);
    if (ids.size === 0) {
      this.observedTargets.delete(target);
      this.io?.unobserve(target);
    }
  }
}
