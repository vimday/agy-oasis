import type { VisualizerMode, VisualizerPulseEvent } from './types.js';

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
