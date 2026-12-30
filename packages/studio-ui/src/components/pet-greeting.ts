import { useCallback, useLayoutEffect } from 'preact/hooks';
import { isAiCompanionId } from '@agy-oasis/sensory-engine';
import { canBorrowJoiWalk, canUseWalkingLook, hasStageRig, isCustomAiWalk } from './pet-stage-motion.js';
import type { StageWalk } from './pet-stage-walk.js';
import type { usePetPreview } from './pet-preview.js';

export function greetingArt(id: string, pose: string, art?: Record<string, string>, tokens?: Readonly<Record<string, string>>) {
  if (isAiCompanionId(id) && !hasStageRig(id, (tokens ?? art)?.idle)) return;
  if (id === 'whale' && pose === 'chibi') return art?.greet_chibi;
  if (id === 'joi' && pose !== 'coat' && art?.['greet_' + pose]) return art['greet_' + pose];
  if (pose === (id === 'joi' ? 'coat' : 'idle')) return art?.greet;
}

export function poseWalkArt(id: string, pose: string, art?: Record<string, string>, tokens?: Readonly<Record<string, string>>) {
  if (isAiCompanionId(id)) {
    const stamps = tokens ?? art;
    const matches = pose === 'idle'
      ? (hasStageRig(id, stamps?.idle) || isCustomAiWalk(id, stamps?.walk))
      : canUseWalkingLook(id, pose, stamps);
    return matches ? art?.walk : undefined;
  }
  if (id === 'whale' && pose !== 'idle') return pose === 'chibi' ? art?.walk_chibi : art?.walk;
  if (id === 'joi' && pose !== 'coat') {
    const own = art?.['walk_' + pose];
    if (own) return own;
    if (!['rain', 'noir', 'sync', 'error', 'hologram'].includes(pose)) return;
    if (!canBorrowJoiWalk(pose, tokens ?? art ?? {})) return;
  }
  return art?.walk;
}

export function poseExprArt(id: string, pose: string, kind: 'blink' | 'talk', art?: Record<string, string>) {
  if (pose === (id === 'joi' ? 'coat' : 'idle')) return art?.[kind];
  return art?.[kind + '_' + pose];
}

export function joiSleepBlink(sleepPose: string, hasOrigCoat: boolean, art?: Record<string, string>) {
  return sleepPose === 'coat' ? (hasOrigCoat ? art?.blink : undefined) : art?.['blink_' + sleepPose];
}

// Only the selected look can answer. Keep the same sequence object across
// renders so a second tap or telemetry update can't rewind the film.
export function useGreeting(walk: StageWalk, preview: ReturnType<typeof usePetPreview>, clip?: string) {
  const { greeting: take, setGreeting: setTake } = preview;
  const stop = useCallback(() => setTake(undefined), [setTake]);
  useLayoutEffect(() => {
    if (take && (take.clip !== clip || walk.moving)) stop();
  }, [clip, walk, walk.moving, take, stop]);
  const tryStart = (zone: string) => {
    if (!clip || walk.moving || !['head', 'body', 'carapace', 'plushie'].includes(zone)) return false;
    setTake(prev => prev?.clip === clip ? prev : { clip });
    return true;
  };
  return { stop, tryStart, take: take?.clip === clip ? take : undefined };
}
