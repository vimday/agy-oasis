/**
 * Shared contract & registry for the 4 sculptural interactive visualizers:
 * `celestial` (Celestial Orrery), `koi` (Zen Ink Koi), `arcade` (Neon Micro-Arcade), `ferro` (Ferrofluid Waves).
 * All render strictly borderless on transparent 56px Canvas 2D (0 roundRect, 0 clip, 0% idle CPU).
 */
import type { VisualizerMode, VisualizerPulseEvent } from './types.js';
import { CelestialStage } from './celestial-stage.js';
import { KoiStage } from './koi-stage.js';
import { ArcadeStage } from './arcade-stage.js';
import { FerroStage } from './ferro-stage.js';

export const EXTRA_STAGE_HEIGHT = 56;
export const EXTRA_STAGE_IDS = ['celestial', 'koi', 'arcade', 'ferro'] as const;
export type ExtraStageId = (typeof EXTRA_STAGE_IDS)[number];

export interface StagePointerHit {
  action: string;
  xRatio: number;
  midi: number;
  bonusMidi?: number;
}

export interface InteractiveStageEngine {
  readonly height: number;
  readonly aiWorking: boolean;
  setAiWorking(active: boolean, orbMode?: string): void;
  onPulse(evt: VisualizerPulseEvent, playheadRatio: number, intensity: number, nowMs: number): void;
  triggerPointer(xRatio: number, nowMs: number): StagePointerHit;
  triggerHookEvent(mood: string, caption?: string, nowMs?: number): void;
  step(dtMs: number): number;
  reset(): void;
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, padX: number, isDark: boolean, accentHex?: string): void;
}

export function isExtraStageMode(mode: VisualizerMode): mode is ExtraStageId {
  return mode === 'celestial' || mode === 'koi' || mode === 'arcade' || mode === 'ferro';
}

export function createExtraStages(): Record<ExtraStageId, InteractiveStageEngine> {
  return {
    celestial: new CelestialStage(),
    koi: new KoiStage(),
    arcade: new ArcadeStage(),
    ferro: new FerroStage(),
  };
}
