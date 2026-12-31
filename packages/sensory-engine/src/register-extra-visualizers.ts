import { BAND_HEIGHT, BandPhysics, drawBandStage } from './band-renderer.js';
import { CyberRunPhysics, drawCyberRunStage } from './cyberrun-renderer.js';
import { DUEL_HEIGHT, DuelPhysics, drawDuelStage } from './duel-renderer.js';
import { isExtraStageMode } from './extra-stage-ids.js';
import { createExtraStages } from './interactive-stages.js';
import { MELODYHOP_HEIGHT, MelodyHopPhysics, drawMelodyHopStage } from './melodyhop-renderer.js';
import { StageVibesPhysics, drawCyberpunkStage, drawSpacewalkStage } from './stage-vibes-renderer.js';
import { registerVisualizerBundle, type BandStageLike, type StageRunnerLike } from './visualizer-registry.js';

export function registerDefaultVisualizers(): void {
  registerVisualizerBundle({
    heights: { band: BAND_HEIGHT, melodyhop: MELODYHOP_HEIGHT, duel: DUEL_HEIGHT },
    createVibes: () => new StageVibesPhysics(),
    createMelodyHop: () => new MelodyHopPhysics() as unknown as StageRunnerLike,
    createBand: () => new BandPhysics() as unknown as BandStageLike,
    createDuel: () => new DuelPhysics() as unknown as StageRunnerLike,
    createCyberRun: () => new CyberRunPhysics() as unknown as StageRunnerLike,
    createExtras: () => createExtraStages(),
    drawMode(mode, ctx, w, h, padX, engines, isDark, accentHex, ringActive) {
      if (mode === 'spacewalk') { drawSpacewalkStage(ctx, w, h, padX, engines.vibes as StageVibesPhysics, isDark, accentHex); return true; }
      if (mode === 'cyberpunk') { drawCyberpunkStage(ctx, w, h, padX, engines.vibes as StageVibesPhysics, isDark, accentHex); return true; }
      if (mode === 'melodyhop') { drawMelodyHopStage(ctx, w, h, padX, engines.melodyhop as unknown as MelodyHopPhysics, isDark, accentHex); return true; }
      if (mode === 'band') { drawBandStage(ctx, w, h, padX, engines.band as unknown as BandPhysics, isDark, accentHex, Boolean(ringActive)); return true; }
      if (mode === 'duel') { drawDuelStage(ctx, w, h, padX, engines.duel as unknown as DuelPhysics, isDark, accentHex); return true; }
      if (mode === 'cyberrun') { drawCyberRunStage(ctx, w, h, padX, engines.cyberrun as unknown as CyberRunPhysics, isDark, accentHex); return true; }
      if (isExtraStageMode(mode)) { engines.extras[mode].draw(ctx, w, h, padX, isDark, accentHex); return true; }
      return false;
    },
  });
}

registerDefaultVisualizers();
