/**
 * Shared contract & registry for the 10 sculptural interactive visualizers:
 * `celestial`, `koi`, `arcade`, `ferro`, `caustic` (Caustic Loom), `kintsugi` (Kintsugi Seam),
 * `murmur` (Starling Murmuration), `pendulum` (Pendulum Wave), `chladni` (Chladni Sand),
 * and `origami` (Kinetic Origami).
 * All render strictly borderless on transparent 56px Canvas 2D (0 roundRect, 0 clip, 0% idle CPU).
 */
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
import type { ExtraStageId, InteractiveStageEngine } from './extra-stage-ids.js';

export {
  EXTRA_STAGE_HEIGHT, EXTRA_STAGE_IDS, isExtraStageMode,
  type ExtraStageId, type InteractiveStageEngine, type StagePointerHit,
} from './extra-stage-ids.js';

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
