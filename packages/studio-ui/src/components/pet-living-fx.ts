import {
  getStyleIdsForCompanion,
  type DesktopPetStyleId,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import type { RefObject } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { studioRubMaxNy } from './pet-quips-micro-studio.js';
import type { PreviewPointer } from './pet-atlas-preview.js';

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
  whale: ['🫧', '✦', '🐋', '🍚'],
  rocky: ['♪', '♬', '◆', '♫'],
  joi: ['✦', '◇', '✧', '·'],
  tars: ['▪', '◈', '⚙', '✦'],
  claude: ['✳', '☕', '✦', '·'],
  gemini: ['✦', '✧', '◇', '⋆'],
  chatgpt: ['❖', '✦', '✧', '·'],
  grok: ['⚡', '✦', '✕', '★'],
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
  onRubBeat?: () => void;
}) {
  const { character, mood, specimenRef, onSpontaneousBeat, onRubBeat } = opts;
  const [particles, setParticles] = useState<readonly PetFxParticle[]>([]);
  const [curiosity, setCuriosity] = useState<PetCuriosityKind>('none');
  const [surpriseHalo, setSurpriseHalo] = useState(false);
  const [cameoStyle, setCameoStyle] = useState<DesktopPetStyleId | null>(null);
  const [rubbing, setRubbing] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [treatActive, setTreatActive] = useState(false);
  const [strolling, setStrolling] = useState(false);
  const seqRef = useRef(1);
  const particleTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const curiosityTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const rubClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const treatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const strollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const haloTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cameoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rubTrackRef = useRef({ lastNx: 0, lastDir: 0, reversals: 0, stroke: 0, warmth: 0, windowAt: 0, lastBurstAt: 0, lastQuipAt: 0 });
  const moveRafRef = useRef<number | null>(null);
  const pendingMoveRef = useRef<{ x: number; y: number } | null>(null);
  const pointer = useRef<PreviewPointer>({ x: 0, y: 0, warmth: 0, over: false });
  const lastBeatAtRef = useRef(0);
  const onBeatRef = useRef(onSpontaneousBeat);
  onBeatRef.current = onSpontaneousBeat;
  const onRubRef = useRef(onRubBeat);
  onRubRef.current = onRubBeat;

  const scheduleIn = useCallback((bag: Set<ReturnType<typeof setTimeout>>, fn: () => void, ms: number) => {
    const id = setTimeout(() => { bag.delete(id); fn(); }, ms);
    (id as unknown as { unref?: () => void }).unref?.();
    bag.add(id);
    return id;
  }, []);

  const scheduleOne = useCallback((slot: { current: ReturnType<typeof setTimeout> | null }, fn: () => void, ms: number) => {
    if (slot.current) clearTimeout(slot.current);
    const id = setTimeout(() => { slot.current = null; fn(); }, ms);
    (id as unknown as { unref?: () => void }).unref?.();
    slot.current = id;
  }, []);

  const clearCuriosity = useCallback(() => {
    for (const id of curiosityTimersRef.current) clearTimeout(id);
    curiosityTimersRef.current.clear();
  }, []);

  const clearSlots = useCallback(() => {
    for (const r of [rubClearRef, spinTimerRef, treatTimerRef, strollTimerRef, haloTimerRef, cameoTimerRef]) {
      if (r.current) { clearTimeout(r.current); r.current = null; }
    }
  }, []);

  useEffect(() => () => {
    clearCuriosity();
    for (const id of particleTimersRef.current) clearTimeout(id);
    particleTimersRef.current.clear();
    if (moveRafRef.current !== null && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(moveRafRef.current); moveRafRef.current = null; }
    clearSlots();
  }, [clearCuriosity, clearSlots]);

  const spawnBurst = useCallback((count: number, charId: VectorCompanionId, prism = false, origin?: { u: number; v: number }) => {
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
        xPct: origin ? origin.u * 100 + Math.cos(angle) * 6 : 26 + Math.random() * 48,
        yPct: origin ? origin.v * 100 + Math.sin(angle) * 6 : 16 + Math.random() * 38,
        dx: Math.round(Math.cos(angle) * dist),
        dy: Math.round(-12 - Math.abs(Math.sin(angle)) * 18 - Math.random() * 10),
        scale: Number((0.78 + Math.random() * 0.48).toFixed(2)),
      });
    }
    const ids = new Set(batch.map((p) => p.id));
    setParticles((prev) => {
      const room = Math.max(0, 10 - prev.length);
      return room > 0 ? [...prev, ...batch.slice(0, room)] : prev;
    });
    scheduleIn(particleTimersRef.current, () => {
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 980);
  }, [scheduleIn]);

  const showCameo = useCallback((style: DesktopPetStyleId, durationMs = 1350) => {
    setCameoStyle(style);
    scheduleOne(cameoTimerRef, () => setCameoStyle(null), durationMs);
  }, [scheduleOne]);

  const flashCameo = useCallback((charId: VectorCompanionId, durationMs = 1350) => {
    const styles = getStyleIdsForCompanion(charId).filter(
      (s) => s !== 'auto' && s !== 'hologram' && s !== 'glitch' && s !== 'sailor' && s !== 'basalt' && s !== 'tars',
    );
    if (styles.length === 0) return;
    showCameo(styles[Math.floor(Math.random() * styles.length)]!, durationMs);
  }, [showCameo]);

  const triggerPokeFx = useCallback((streak: number, origin: { u: number; v: number }) => {
    const isRare = streak >= 6 || streak % 3 === 0 || Math.random() < 0.16;
    spawnBurst(isRare ? 6 : 3, character, isRare, origin);
    if ((isRare || character === 'joi') && !reducedMotionPreferred()) {
      setSurpriseHalo(false);
      scheduleOne(haloTimerRef, () => {
        setSurpriseHalo(true);
        scheduleOne(haloTimerRef, () => setSurpriseHalo(false), 780);
      }, 16);
    }
    if (streak >= 6 && (streak === 6 || streak === 10)) flashCameo(character, 1200);
  }, [character, flashCameo, scheduleOne, spawnBurst]);

  const triggerSpin = useCallback(() => {
    if (reducedMotionPreferred()) return;
    setCuriosity('none');
    setRubbing(false);
    setSpinning(false);
    scheduleOne(spinTimerRef, () => {
      setSpinning(true);
      spawnBurst(4, character, character === 'joi');
      scheduleOne(spinTimerRef, () => setSpinning(false), 580);
    }, 16);
  }, [character, scheduleOne, spawnBurst]);

  const triggerTreat = useCallback(() => {
    if (reducedMotionPreferred()) return;
    setCuriosity('none');
    setRubbing(false);
    setStrolling(false);
    setTreatActive(false);
    scheduleOne(treatTimerRef, () => {
      setTreatActive(true);
      scheduleIn(particleTimersRef.current, () => spawnBurst(5, character, true), 360);
      scheduleOne(treatTimerRef, () => setTreatActive(false), 780);
    }, 16);
  }, [character, scheduleIn, scheduleOne, spawnBurst]);

  const triggerStroll = useCallback(() => {
    if (reducedMotionPreferred()) return;
    setCuriosity('none');
    setRubbing(false);
    setStrolling(false);
    scheduleOne(strollTimerRef, () => {
      setStrolling(true);
      spawnBurst(3, character, false);
      scheduleIn(particleTimersRef.current, () => spawnBurst(2, character, false), 1100);
      scheduleOne(strollTimerRef, () => setStrolling(false), 2400);
    }, 16);
  }, [character, scheduleIn, scheduleOne, spawnBurst]);

  const suppressRubRef = useRef(false);
  const onPointerMove = useCallback((e: PointerEvent, suppressRub = false) => {
    if (!specimenRef.current || reducedMotionPreferred()) return;
    suppressRubRef.current = suppressRub;
    pendingMoveRef.current = { x: e.clientX, y: e.clientY };
    const applyMove = () => {
      moveRafRef.current = null;
      const pt = pendingMoveRef.current;
      const el = specimenRef.current;
      if (!pt || !el) return;
      const r = (el.querySelector?.('.oasis-pet-composite') ?? el).getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const nx = Math.max(-1, Math.min(1, ((pt.x - r.left) / r.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((pt.y - r.top) / r.height) * 2 - 1));
      Object.assign(pointer.current, { x: nx, y: ny, over: true });
      pointer.current.onMove?.();
      el.style.setProperty('--pet-lx', `${(nx * 3.5).toFixed(2)}px`);
      el.style.setProperty('--pet-ly', `${(ny * 2.5).toFixed(2)}px`);
      el.style.setProperty('--pet-rot', `${(nx * 3.0).toFixed(2)}deg`);
      if (suppressRubRef.current) return;
      const rt = rubTrackRef.current;
      const now = Date.now();
      if (ny <= studioRubMaxNy(character) && mood !== 'sleep') {
        if (now - rt.windowAt > 950) { rt.reversals = 0; rt.stroke = 0; rt.windowAt = now; rt.lastDir = 0; rt.lastNx = nx; }
        const dx = nx - rt.lastNx;
        rt.lastNx = nx;
        if (Math.abs(dx) >= 0.045) {
          const dir = dx > 0 ? 1 : -1;
          rt.stroke += Math.abs(dx);
          rt.warmth = Math.min(1, rt.warmth + Math.min(0.16, Math.abs(dx) * 0.45));
          if (rt.lastDir !== 0 && dir !== rt.lastDir) { rt.reversals += 1; rt.warmth = Math.min(1, rt.warmth + 0.16); }
          rt.lastDir = dir;
          el.style.setProperty('--pet-warmth', rt.warmth.toFixed(2));
          pointer.current.warmth = rt.warmth;
          scheduleOne(rubClearRef, () => {
            rt.warmth = pointer.current.warmth = 0;
            specimenRef.current?.style.setProperty('--pet-warmth', '0');
            setRubbing(false);
          }, 960);
          if (rt.reversals >= 2 || rt.stroke >= 1.15 || rt.warmth >= 0.65) {
            setRubbing(true);
            if (now - rt.lastBurstAt >= 420) {
              rt.lastBurstAt = now;
              spawnBurst(2, character, character === 'joi', { u: (nx + 1) / 2, v: (ny + 1) / 2 });
            }
            if (now - rt.lastQuipAt >= 1900) { rt.lastQuipAt = now; onRubRef.current?.(); }
          }
        }
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      if (moveRafRef.current === null) moveRafRef.current = requestAnimationFrame(applyMove);
    } else {
      applyMove();
    }
  }, [character, mood, spawnBurst, specimenRef, scheduleOne]);

  const onPointerLeave = useCallback(() => {
    if (moveRafRef.current !== null && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(moveRafRef.current); moveRafRef.current = null; }
    pendingMoveRef.current = null;
    Object.assign(pointer.current, { x: 0, y: 0, warmth: 0, over: false });
    pointer.current.onMove?.();
    const el = specimenRef.current;
    if (!el) return;
    el.style.setProperty('--pet-lx', '0px');
    el.style.setProperty('--pet-ly', '0px');
    el.style.setProperty('--pet-rot', '0deg');
    el.style.setProperty('--pet-warmth', '0');
    rubTrackRef.current.reversals = 0;
    rubTrackRef.current.stroke = 0;
    rubTrackRef.current.warmth = 0;
    rubTrackRef.current.lastDir = 0;
    rubTrackRef.current.windowAt = 0;
    setRubbing(false);
  }, [specimenRef]);

  useEffect(() => {
    setCameoStyle(null); setRubbing(false); setSpinning(false); setTreatActive(false); setStrolling(false); setSurpriseHalo(false);
    clearSlots();
    onPointerLeave();
  }, [character, clearSlots, onPointerLeave, mood === 'sleep']);

  // Bounded stochastic autonomous curiosity beats (strictly zero work when sleeping or hidden)
  useEffect(() => {
    clearCuriosity();
    setCuriosity('none');
    if (mood === 'sleep' || reducedMotionPreferred()) return () => clearCuriosity();

    let cancelled = false;
    const queueNext = () => {
      if (cancelled) return;
      const delay = 22000 + Math.floor(Math.random() * 14000);
      scheduleIn(curiosityTimersRef.current, () => {
        if (cancelled) return;
        if (typeof document !== 'undefined' && !document.hidden) {
          const roll = Math.random();
          if (roll < 0.55) {
            setCuriosity('glance');
            scheduleIn(curiosityTimersRef.current, () => setCuriosity('none'), 1200);
          } else if (roll < 0.85) {
            setCuriosity('sparkle');
            spawnBurst(2, character, false);
            scheduleIn(curiosityTimersRef.current, () => setCuriosity('none'), 950);
          } else {
            setCuriosity('hop');
            const now = Date.now();
            if (now - lastBeatAtRef.current >= 32_000) { lastBeatAtRef.current = now; onBeatRef.current?.(); }
            scheduleIn(curiosityTimersRef.current, () => setCuriosity('none'), 760);
          }
        }
        queueNext();
      }, delay);
    };
    queueNext();
    return () => { cancelled = true; clearCuriosity(); };
  }, [character, mood, clearCuriosity, flashCameo, scheduleIn, spawnBurst]);

  return {
    particles, curiosity, surpriseHalo, cameoStyle, rubbing, spinning, treatActive, strolling, pointer: pointer.current,
    triggerPokeFx, triggerSpin, triggerTreat, triggerStroll, showCameo, spawnBurst, onPointerMove, onPointerLeave,
  };
}
