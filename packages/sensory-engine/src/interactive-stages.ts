/**
 * Shared contract & registry for the 10 sculptural interactive visualizers:
 * `celestial`, `koi`, `arcade`, `ferro`, `caustic` (Caustic Loom), `kintsugi` (Kintsugi Seam),
 * `murmur` (Starling Murmuration), `pendulum` (Pendulum Wave), `chladni` (Chladni Sand),
 * and `origami` (Kinetic Origami).
 * All render strictly borderless on transparent 56px Canvas 2D (0 roundRect, 0 clip, 0% idle CPU).
 */
import type { VisualizerMode, VisualizerPulseEvent } from './types.js';
import { CelestialStage } from './celestial-stage.js';
import { KoiStage } from './koi-stage.js';
import { ArcadeStage } from './arcade-stage.js';
import { FerroStage } from './ferro-stage.js';
import { CausticStage } from './caustic-stage.js';
import { KintsugiStage } from './kintsugi-stage.js';
import { MurmurStage } from './murmur-stage.js';
import { PendulumStage } from './pendulum-stage.js';
import { ChladniStage } from './chladni-stage.js';
import { OrigamiStage } from './origami-stage.js';

export const EXTRA_STAGE_HEIGHT = 56;
export const EXTRA_STAGE_IDS = [
  'celestial', 'koi', 'arcade', 'ferro', 'caustic', 'kintsugi', 'murmur', 'pendulum', 'chladni', 'origami',
] as const;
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
  return mode === 'celestial' || mode === 'koi' || mode === 'arcade' || mode === 'ferro'
    || mode === 'caustic' || mode === 'kintsugi' || mode === 'murmur'
    || mode === 'pendulum' || mode === 'chladni' || mode === 'origami';
}

export function createExtraStages(): Record<ExtraStageId, InteractiveStageEngine> {
  return {
    celestial: new CelestialStage(),
    koi: new KoiStage(),
    arcade: new ArcadeStage(),
    ferro: new FerroStage(),
    caustic: new CausticStage(),
    kintsugi: new KintsugiStage(),
    murmur: new MurmurStage(),
    pendulum: new PendulumStage(),
    chladni: new ChladniStage(),
    origami: new OrigamiStage(),
  };
}
