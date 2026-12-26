import type { LivingStageState } from './living-stage-dom.js';
import { getStyleIdsForCompanion, resolveCompanionPoseKey } from './pet-pose-map.js';
import type { CompanionPose } from './types.js';
import type { VectorCompanionId, VectorCompanionMood as Mood } from './vector-companions.js';

interface Portrait {
  identity: string;
  mood: Mood;
  shownAt: number;
  pending?: { mood: Mood; timer: ReturnType<typeof setTimeout> };
}

// Only gate automatic portrait changes. Direct input, captions and the
// instrument clocks continue to use the current stage state.
export class StagePortraits {
  private readonly slots = new Map<number, Portrait>();
  constructor(private readonly redraw: (index: number) => void) {}

  clearFrom(index = 0): void {
    for (const key of this.slots.keys()) if (key >= index) this.remove(key);
  }

  private remove(index: number): void {
    const pending = this.slots.get(index)?.pending;
    if (pending) clearTimeout(pending.timer);
    this.slots.delete(index);
  }

  select(index: number, identity: string | null, requested: Mood): Mood {
    const current = this.slots.get(index);
    if (!identity || current?.identity !== identity) {
      this.remove(index);
      if (identity) this.slots.set(index, { identity, mood: requested, shownAt: Date.now() });
      return requested;
    }
    if (current.pending?.mood === requested) return current.mood;
    if (current.pending) {
      clearTimeout(current.pending.timer);
      current.pending = undefined;
    }
    if (current.mood === requested) return current.mood;
    const now = Date.now();
    if (requested === 'error' || requested === 'waiting' || requested === 'sleep') {
      current.shownAt = now;
      current.mood = requested;
      return requested;
    }
    const delay = Math.max(650, current.shownAt + 1800 - now);
    const timer = setTimeout(() => {
      current.pending = undefined;
      current.mood = requested;
      current.shownAt = Date.now();
      this.redraw(index);
    }, delay);
    (timer as unknown as { unref?: () => void }).unref?.();
    current.pending = { mood: requested, timer };
    return current.mood;
  }
}

export function resolveStagePortrait(
  index: number, id: VectorCompanionId | null, state: LivingStageState, pose: CompanionPose,
  hook: Mood | null | undefined, portraits?: StagePortraits, interacting = false,
) {
  const poses = id && state.desktopPetPoses?.[id];
  const hasPortrait = id && (poses || state.desktopPetArt?.[id]);
  const style = state.desktopPetStyle ?? 'auto';
  const pinned = id && style !== 'auto' && getStyleIdsForCompanion(id).includes(style);
  // Click/trick feedback uses the current costume and its own immediate overlay.
  const requested = pose === 'sleep' ? 'sleep'
    : hook === 'error' || state.status === 'error' ? 'error'
    : hook === 'waiting' || state.status === 'waiting' ? 'waiting'
    : interacting ? state.status : hook ?? state.status;
  const mood = portraits?.select(index, hasPortrait ? `${id}/${style}` : null, requested) ?? requested;
  const key = id ? resolveCompanionPoseKey(id, pinned ? 'idle' : mood, style, Boolean(poses?.working_b)) : '';
  const artUri = id ? poses?.[key] ?? state.desktopPetArt?.[id] : undefined;
  const effMood = interacting && hook ? hook : mood;
  // Avoid applying typing props to the previous scene during a pending status.
  const displayPose = mood !== requested && (pose === 'working' || pose === 'reading' || pose === 'idle')
    ? mood === 'working' || mood === 'reading' ? mood : 'idle' : pose;
  return { key, artUri, effMood, displayPose };
}
