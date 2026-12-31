import type { ExtraStageId, InteractiveStageEngine, StagePointerHit } from './extra-stage-ids.js';
import type { VisualizerMode, VisualizerPulseEvent } from './types.js';

export interface StageVibesLike {
  excite(xRatio: number, intensity: number, special?: 'space' | 'backspace' | 'enter' | null): void;
  step(dtMs: number): number;
  reset(): void;
}

export interface StageRunnerLike {
  readonly aiWorking: boolean;
  setAiWorking(active: boolean, orbMode?: string): void;
  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number, nowMs: number): void;
  triggerPointer(xRatio: number, nowMs: number, glide?: boolean): StagePointerHit | string;
  triggerHookEvent(mood: string, caption?: string, nowMs?: number): void;
  step(dtMs: number): number;
  reset(): void;
}

export interface BandBeatLike {
  midi: number;
  bonusMidi?: number;
  durationMs: number;
  intensity: number;
  xRatio: number;
}

export interface BandStageLike extends StageRunnerLike {
  readonly activeCount: number;
  setLocale(locale?: string): void;
  setStageWidth?(widthPx: number): boolean;
  setLiveTelemetry(activeWorkers?: number, tokensPerSec?: number, snap?: boolean): boolean;
  setHover(xRatio: number | null): boolean;
  consumeBeat(): BandBeatLike | null;
}

export interface RegisteredVisualizerBundle {
  readonly heights: { band: number; melodyhop: number; duel: number };
  createVibes: () => StageVibesLike;
  createMelodyHop: () => StageRunnerLike;
  createBand: () => BandStageLike;
  createDuel: () => StageRunnerLike;
  createCyberRun: () => StageRunnerLike;
  createExtras: () => Record<ExtraStageId, InteractiveStageEngine>;
  drawMode: (
    mode: VisualizerMode,
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    padX: number,
    engines: { vibes: StageVibesLike; melodyhop: StageRunnerLike; band: BandStageLike; duel: StageRunnerLike; cyberrun: StageRunnerLike; extras: Record<ExtraStageId, InteractiveStageEngine> },
    isDark: boolean,
    accentHex: string,
    ringActive?: boolean,
  ) => boolean;
}

const GLOBAL_KEY = '__OasisVisualizerBundle';

export function registerVisualizerBundle(bundle: RegisteredVisualizerBundle): void {
  (globalThis as Record<string, unknown>)[GLOBAL_KEY] = bundle;
}

export function getVisualizerBundle(): RegisteredVisualizerBundle | null {
  const g = (globalThis as Record<string, unknown>)[GLOBAL_KEY];
  return g && typeof g === 'object' ? (g as RegisteredVisualizerBundle) : null;
}

export function hasVisualizerBundle(): boolean {
  return getVisualizerBundle() !== null;
}

const NOOP_HIT: StagePointerHit = { action: 'tap', xRatio: 0.5, midi: 64 };
export const NOOP_VIBES: StageVibesLike = { excite() {}, step: () => 0, reset() {} };
export const NOOP_RUNNER: StageRunnerLike = {
  aiWorking: false, setAiWorking() {}, onPulse() {}, triggerPointer: () => NOOP_HIT,
  triggerHookEvent() {}, step: () => 0, reset() {},
};
export const NOOP_BAND: BandStageLike = {
  ...NOOP_RUNNER, activeCount: 4, setLocale() {}, setLiveTelemetry: () => false, setHover: () => false, consumeBeat: () => null,
};
export const NOOP_EXTRA: InteractiveStageEngine = {
  height: 56, aiWorking: false, setAiWorking() {}, onPulse() {}, triggerPointer: () => NOOP_HIT,
  triggerHookEvent() {}, step: () => 0, reset() {}, draw() {},
};
