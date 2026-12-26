import { useCallback, useLayoutEffect, useState } from 'preact/hooks';
import type { StageWalk } from './pet-stage-walk.js';

export function greetingArt(id: string, pose: string, art?: Record<string, string>) {
  if (id === 'whale' && pose === 'chibi') return art?.greet_chibi;
  if (pose === (id === 'joi' ? 'coat' : 'idle')) return art?.greet;
}

// Only the selected look can answer. Keep the same sequence object across
// renders so a second tap or telemetry update can't rewind the film.
export function useGreeting(walk: StageWalk, clip?: string) {
  const [take, setTake] = useState<{ clip: string }>();
  const stop = useCallback(() => setTake(undefined), []);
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
