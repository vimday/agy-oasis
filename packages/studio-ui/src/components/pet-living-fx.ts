import {
  getStyleIdsForCompanion,
  type DesktopPetStyleId,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import type { RefObject } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

export type PetCuriosityKind = 'none' | 'glance' | 'hop' | 'sparkle';

export interface PetFxParticle {
  readonly id: number;
  readonly glyph: string;
  readonly tone: 'accent' | 'alt' | 'gold' | 'prism';
  readonly xPct: number;
  readonly yPct: number;
  readonly dx: number;
  readonly dy: number;
  readonly scale: number;
}

const CHAR_GLYPHS: Readonly<Record<VectorCompanionId, readonly string[]>> = {
  pup: ['♥', '✦', '🐾', '🦴'],
  golden: ['★', '♥', '🐾', '🌟'],
  rocky: ['♪', '♬', '◆', '♫'],
  joi: ['✦', '◇', '✧', '·'],
};

const TONES: readonly PetFxParticle['tone'][] = ['accent', 'alt', 'gold', 'prism'];

function reducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function usePetLivingFx(opts: {
  character: VectorCompanionId;
  mood: VectorCompanionMood;
  specimenRef: RefObject<HTMLButtonElement>;
  onSpontaneousBeat?: () => void;
}) {
  const { character, mood, specimenRef, onSpontaneousBeat } = opts;
  const [particles, setParticles] = useState<readonly PetFxParticle[]>([]);
  const [curiosity, setCuriosity] = useState<PetCuriosityKind>('none');
  const [surpriseHalo, setSurpriseHalo] = useState(false);
  const [cameoStyle, setCameoStyle] = useState<DesktopPetStyleId | null>(null);
  const seqRef = useRef(1);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const onBeatRef = useRef(onSpontaneousBeat);
  onBeatRef.current = onSpontaneousBeat;

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    (id as unknown as { unref?: () => void }).unref?.();
    timersRef.current.add(id);
    return id;
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current.clear();
  }, []);

  const spawnBurst = useCallback((count: number, charId: VectorCompanionId, prism = false) => {
    if (reducedMotionPreferred()) return;
    const glyphs = CHAR_GLYPHS[charId] ?? CHAR_GLYPHS.pup;
    const batch: PetFxParticle[] = [];
    for (let i = 0; i < count; i++) {
      const id = seqRef.current++;
      const angle = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.7;
      const dist = 16 + Math.random() * 20;
      batch.push({
        id,
        glyph: glyphs[Math.floor(Math.random() * glyphs.length)]!,
        tone: prism ? 'prism' : TONES[Math.floor(Math.random() * 3)]!,
        xPct: 26 + Math.random() * 48,
        yPct: 16 + Math.random() * 38,
        dx: Math.round(Math.cos(angle) * dist),
        dy: Math.round(-12 - Math.abs(Math.sin(angle)) * 18 - Math.random() * 10),
        scale: Number((0.78 + Math.random() * 0.48).toFixed(2)),
      });
    }
    const ids = new Set(batch.map((p) => p.id));
    setParticles((prev) => [...prev.slice(-6), ...batch]);
    schedule(() => {
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 980);
  }, [schedule]);

  const flashCameo = useCallback((charId: VectorCompanionId, durationMs = 1350) => {
    const styles = getStyleIdsForCompanion(charId).filter((s) => s !== 'auto' && s !== 'glitch');
    if (styles.length === 0) return;
    const pick = styles[Math.floor(Math.random() * styles.length)]!;
    setCameoStyle(pick);
    schedule(() => setCameoStyle(null), durationMs);
  }, [schedule]);

  const triggerPokeFx = useCallback((streak: number) => {
    const isRare = streak >= 6 || streak % 3 === 0 || Math.random() < 0.16;
    spawnBurst(isRare ? 6 : 3, character, isRare);
    if ((isRare || character === 'joi') && !reducedMotionPreferred()) {
      setSurpriseHalo(false);
      schedule(() => {
        setSurpriseHalo(true);
        schedule(() => setSurpriseHalo(false), 780);
      }, 16);
    }
    if (streak >= 6 && (streak === 6 || streak === 10)) flashCameo(character, 1200);
  }, [character, flashCameo, schedule, spawnBurst]);

  const onPointerMove = useCallback((e: PointerEvent) => {
    const el = specimenRef.current;
    if (!el || reducedMotionPreferred()) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    el.style.setProperty('--pet-lx', `${(nx * 3.5).toFixed(2)}px`);
    el.style.setProperty('--pet-ly', `${(ny * 2.5).toFixed(2)}px`);
    el.style.setProperty('--pet-rot', `${(nx * 3.0).toFixed(2)}deg`);
  }, [specimenRef]);

  const onPointerLeave = useCallback(() => {
    const el = specimenRef.current;
    if (!el) return;
    el.style.removeProperty('--pet-lx');
    el.style.removeProperty('--pet-ly');
    el.style.removeProperty('--pet-rot');
  }, [specimenRef]);

  // Bounded stochastic autonomous curiosity beats (strictly zero work when sleeping or hidden)
  useEffect(() => {
    clearTimers();
    setCuriosity('none');
    setCameoStyle(null);
    if (mood === 'sleep' || reducedMotionPreferred()) return () => clearTimers();

    let cancelled = false;
    const queueNext = () => {
      if (cancelled) return;
      const delay = 4800 + Math.floor(Math.random() * 4800);
      schedule(() => {
        if (cancelled) return;
        if (typeof document === 'undefined' || !document.hidden) {
          const roll = Math.random();
          if (roll < 0.34) {
            setCuriosity('glance');
            schedule(() => setCuriosity('none'), 1200);
          } else if (roll < 0.72) {
            setCuriosity('sparkle');
            spawnBurst(2, character, false);
            schedule(() => setCuriosity('none'), 950);
          } else if (roll < 0.90) {
            setCuriosity('hop');
            spawnBurst(1, character, false);
            schedule(() => setCuriosity('none'), 760);
          } else {
            setCuriosity('sparkle');
            spawnBurst(4, character, true);
            flashCameo(character, 1350);
            onBeatRef.current?.();
            schedule(() => setCuriosity('none'), 1100);
          }
        }
        queueNext();
      }, delay);
    };
    queueNext();
    return () => { cancelled = true; clearTimers(); };
  }, [character, mood, clearTimers, flashCameo, schedule, spawnBurst]);

  return { particles, curiosity, surpriseHalo, cameoStyle, triggerPokeFx, onPointerMove, onPointerLeave };
}
