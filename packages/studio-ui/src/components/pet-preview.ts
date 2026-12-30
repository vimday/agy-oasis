import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { VectorCompanionMood as Mood } from '@agy-oasis/sensory-engine';

export function systemMood(mode?: string): Mood {
  switch (mode) {
    case 'waiting': case 'breathing': return 'waiting';
    case 'done': case 'happy': case 'complete': return 'complete';
    case 'connecting': case 'working': case 'solving': case 'composing': return 'working';
    case 'searching': case 'reading': return 'reading';
    case 'sleep': case 'error': return mode;
    default: return 'idle';
  }
}

const urgent = (mood: Mood) => mood === 'waiting' || mood === 'error';
const busy = (mood: Mood) => mood === 'working' || mood === 'reading';

export function sceneDelay(mood: Mood, now: number, shownAt: number, sleepAfter: number, visible: Mood = 'idle', busySince = now) {
  if (urgent(mood)) return urgent(visible) ? Math.max(0, shownAt + 480 - now) : 0;
  const stable = mood === 'sleep' ? Math.max(3000, sleepAfter - now) : busySince + 650 - now;
  return Math.max(stable, shownAt + 1800 - now);
}

function useReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)';
  const get = () => typeof window === 'undefined' ? undefined : window.matchMedia?.(query);
  const [reduced, setReduced] = useState(() => !!get()?.matches);
  useEffect(() => {
    const media = get();
    if (!media) return;
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  return reduced;
}

export interface WakeSequence {
  sleep?: string;
  clip?: string;
}

function initialPreview(actor: string) {
  return { actor, mood: 'idle' as Mood, shownAt: 0, sleepAfter: 0, wake: null as WakeSequence | null };
}

export function usePetPreview(actor: string, mode?: string) {
  const live = systemMood(mode);
  const reduced = useReducedMotion();
  const [follow, setFollow] = useState(false);
  const [state, update] = useState(() => initialPreview(actor));
  const [greeting, setGreeting] = useState<{ clip: string }>();
  const current = state.actor === actor ? state : initialPreview(actor);
  const { mood, wake, shownAt, sleepAfter } = current;
  // A double click can dispatch another event before the next render.
  const locked = useRef(false);
  const busySince = useRef<number>();
  const sequence = useRef<WakeSequence>({});
  useLayoutEffect(() => {
    locked.current = false;
    busySince.current = undefined;
    setGreeting(undefined);
    update(s => s.actor === actor ? s : initialPreview(actor));
  }, [actor]);

  const select = (next: Mood) => {
    if (locked.current) return;
    setFollow(false);
    update(s => ({ ...s, mood: next, shownAt: Date.now() }));
  };
  const endWake = useCallback(() => {
    if (!locked.current) return;
    locked.current = false;
    const now = Date.now();
    update(s => ({ ...s, wake: null, shownAt: now, sleepAfter: now + 15000 }));
  }, []);
  useLayoutEffect(() => { if (reduced && wake) endWake(); }, [reduced, wake, endWake]);

  const awaken = useCallback(() => {
    if (locked.current || wake) return true;
    if (mood !== 'sleep') return false;
    locked.current = !reduced;
    const now = Date.now();
    const pending = reduced ? null : sequence.current;
    update(s => ({ ...s, mood: 'idle', shownAt: now, wake: pending, sleepAfter: now + 15000 }));
    return true;
  }, [mood, reduced, wake]);

  // The status text always uses live. Only the portrait waits for a stable
  // signal. Repeated snapshots of the same mood never restart this timer.
  useLayoutEffect(() => {
    const changing = follow && !wake && mood !== live;
    // A stream of alternating reading and working steps still means the
    // session is busy. Anchor the first transition to the start of the burst.
    if (!changing || !busy(live) || busy(mood)) busySince.current = undefined;
    if (!changing) return;
    const now = Date.now();
    if (busy(live) && !busy(mood)) busySince.current ??= now;
    // Let the tap finish while still tracking the latest live status.
    if (greeting && !urgent(live)) return;
    const apply = () => {
      if (locked.current) return;
      if (mood === 'sleep' && !reduced) { awaken(); return; }
      update(s => s.actor === actor ? { ...s, mood: live, shownAt: Date.now() } : s);
    };
    const delay = sceneDelay(live, now, shownAt, sleepAfter, mood, busySince.current);
    if (delay <= 0) { apply(); return; }
    const timer = setTimeout(apply, delay);
    return () => clearTimeout(timer);
  }, [actor, follow, wake, mood, live, shownAt, sleepAfter, awaken, reduced, greeting]);
  return {
    mood, live, follow, select, greeting, setGreeting, toggle: () => { if (!locked.current) setFollow(v => !v); },
    wake, sequence, awaken, endWake, reduced, resting: mood === 'sleep' || !!wake, justWoke: sleepAfter > Date.now(),
  };
}

// Keep the last decoded portrait on screen while its replacement loads —
// across moods, outfits, and companion switches alike.
// A superseded request cannot flash an out-of-date pose or retain a timer.
export function usePortraitFade(actor: string, uri: string | undefined, instant: boolean) {
  const [shown, setShown] = useState({ actor, uri });
  const [ready, setReady] = useState<string>();
  const change = !instant && typeof Image !== 'undefined' && !!uri && !!shown.uri && shown.uri !== uri;
  useLayoutEffect(() => {
    if (!change || !uri) {
      setShown(s => s.actor === actor && s.uri === uri ? s : { actor, uri });
      setReady(undefined);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const image = new Image();
    image.onload = () => {
      setReady(uri);
      timer = setTimeout(() => setShown({ actor, uri }), 320);
    };
    image.onerror = () => setShown({ actor, uri });
    image.src = uri;
    return () => {
      image.onload = null;
      image.onerror = null;
      if (timer) clearTimeout(timer);
      setReady(undefined);
    };
  }, [actor, uri, change]);
  const loading = change && ready !== uri;
  return {
    artUri: loading ? shown.uri : uri,
    prevArtUri: change && !loading ? shown.uri : undefined,
    morph: !change ? 'none' as const : loading ? 'hold' as const : 'fade' as const,
  };
}
