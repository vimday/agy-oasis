import type { OasisPetQuips } from '@agy-oasis/protocol/browser';
import type { VectorCompanionId, VectorCompanionMood } from '@agy-oasis/sensory-engine';
import type { RefObject } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { playPreviewChime } from './pet-card-helpers.js';
import {
  pickStudioDizzyQuip, pickStudioDizzyRecoverQuip, pickStudioLongSqueezeQuip, pickStudioWheelQuip,
} from './pet-quips-micro-studio.js';
import { pickStudioQuip } from './pet-quips-studio.js';

export type StudioMicroReaction =
  | 'none' | 'press' | 'land' | 'boop' | 'earFlick' | 'tailWag' | 'clawTap' | 'hemSwish'
  | 'squeeze' | 'dizzyRecover' | 'wheelUp' | 'wheelDown' | 'hoverGreet' | 'highFive';

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function usePetMicroPlay(opts: {
  character: VectorCompanionId;
  displayMood: VectorCompanionMood;
  custom: boolean;
  customQuips?: OasisPetQuips;
  hasSpriteSheet: boolean;
  hasBlinkArt: boolean;
  rubbing: boolean;
  isZh: boolean;
  locale: string;
  canChime: boolean;
  volume: number;
  specimenRef: RefObject<HTMLButtonElement>;
  setQuipText: (text: string) => void;
  spawnBurst: (count: number, charId: VectorCompanionId, prism?: boolean) => void;
  stepTarsHumor: (delta: 1 | -1) => void;
  recordPokeXp: (delta?: number) => void;
}) {
  const {
    character, displayMood, custom, customQuips, hasSpriteSheet, hasBlinkArt, rubbing,
    isZh, locale, canChime, volume, specimenRef, setQuipText, spawnBurst, stepTarsHumor, recordPokeXp,
  } = opts;
  const pickCustomOr = (cat: 'squeeze' | 'dizzy' | 'scroll', fallback: () => string) => {
    const list = isZh ? customQuips?.zh?.[cat] : customQuips?.[cat];
    return Array.isArray(list) && list.length ? pickStudioQuip(character, cat, isZh, { locale, custom, customQuips }) : fallback();
  };

  const [blinkNow, setBlinkNow] = useState(false);
  const [warmSquint, setWarmSquint] = useState(false);
  const [microReaction, setMicroReaction] = useState<StudioMicroReaction>('none');
  const [reactionSeq, setReactionSeq] = useState(0);
  const [dizzyActive, setDizzyActive] = useState(false);

  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const squintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dizzyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blinkHoldRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerDownRef = useRef(false);
  const capturedIdRef = useRef<number | null>(null);
  const hitSide = useRef(1);
  const hitHigh = useRef(false);
  const squeezingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const dragMovedRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef(0);
  const lastWheelAtRef = useRef(0);
  const lastGreetAtRef = useRef(0);
  const shakeRef = useRef({ lastX: 0, lastDir: 0, times: [] as number[], lastDizzyAt: 0 });

  const clearTimer = (slot: { current: ReturnType<typeof setTimeout> | null }) => {
    if (slot.current) { clearTimeout(slot.current); slot.current = null; }
  };

  useEffect(() => () => {
    for (const r of [pressTimerRef, reactTimerRef, squintTimerRef, dizzyTimerRef, blinkTimerRef, blinkHoldRef]) clearTimer(r);
  }, []);

  useEffect(() => {
    clearTimer(pressTimerRef); clearTimer(reactTimerRef); clearTimer(squintTimerRef); clearTimer(dizzyTimerRef);
    pointerDownRef.current = false; squeezingRef.current = false; suppressClickRef.current = false; dragMovedRef.current = false;
    if (capturedIdRef.current !== null) {
      const pid = capturedIdRef.current; capturedIdRef.current = null;
      try { specimenRef.current?.releasePointerCapture?.(pid); } catch {}
    }
    specimenRef.current?.style.setProperty('--pet-drag-x', '0px');
    specimenRef.current?.style.setProperty('--pet-drag-rot', '0deg');
    setWarmSquint(false); setMicroReaction('none'); setDizzyActive(false);
  }, [character, specimenRef, displayMood === 'sleep']);

  // Natural non-periodic blinking (3.2-6.4s interval, 130ms blink, 15% double-blink; zero timer wakeups when hidden/sleep)
  useEffect(() => {
    clearTimer(blinkTimerRef); clearTimer(blinkHoldRef); setBlinkNow(false);
    if (custom || hasSpriteSheet || !hasBlinkArt || displayMood === 'sleep' || reducedMotion()) return;
    let cancelled = false;
    const arm = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      clearTimer(blinkTimerRef);
      const wait = 3200 + Math.floor(Math.random() * 3200);
      blinkTimerRef.current = setTimeout(() => {
        blinkTimerRef.current = null;
        if (cancelled) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        setBlinkNow(true);
        const dbl = Math.random() < 0.15;
        blinkHoldRef.current = setTimeout(() => {
          setBlinkNow(false);
          if (dbl && !cancelled) {
            blinkHoldRef.current = setTimeout(() => {
              if (cancelled) return;
              setBlinkNow(true);
              blinkHoldRef.current = setTimeout(() => { setBlinkNow(false); arm(); }, 115);
            }, 130);
          } else {
            arm();
          }
        }, 130);
      }, wait);
      (blinkTimerRef.current as unknown as { unref?: () => void }).unref?.();
    };
    const onVis = () => {
      if (cancelled) return;
      if (document.hidden) { clearTimer(blinkTimerRef); clearTimer(blinkHoldRef); setBlinkNow(false); }
      else if (!blinkTimerRef.current && !blinkHoldRef.current) arm();
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    arm();
    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
      clearTimer(blinkTimerRef); clearTimer(blinkHoldRef);
    };
  }, [character, custom, displayMood, hasBlinkArt, hasSpriteSheet]);

  const triggerWarmSquint = useCallback((ms = 1400) => {
    clearTimer(squintTimerRef);
    setWarmSquint(true);
    squintTimerRef.current = setTimeout(() => { squintTimerRef.current = null; setWarmSquint(false); }, ms);
    (squintTimerRef.current as unknown as { unref?: () => void }).unref?.();
  }, []);

  const triggerMicroReaction = useCallback((kind: StudioMicroReaction, ms = 420) => {
    if (reducedMotion() && kind !== 'none') return;
    clearTimer(reactTimerRef);
    setReactionSeq((n) => n + 1);
    setMicroReaction(kind);
    if (kind !== 'none') {
      reactTimerRef.current = setTimeout(() => { reactTimerRef.current = null; setMicroReaction('none'); }, ms);
      (reactTimerRef.current as unknown as { unref?: () => void }).unref?.();
    }
  }, []);

  const onPointerEnter = useCallback(() => {
    if (displayMood === 'sleep' || reducedMotion()) return;
    const now = Date.now();
    if (now - lastGreetAtRef.current < 12000) return;
    lastGreetAtRef.current = now;
    triggerMicroReaction('hoverGreet', 520);
  }, [displayMood, triggerMicroReaction]);

  const onPointerDown = useCallback((e: PointerEvent) => {
    if (e.button !== 0 || e.isPrimary === false) return;
    clearTimer(reactTimerRef);
    try {
      specimenRef.current?.setPointerCapture?.(e.pointerId);
      capturedIdRef.current = e.pointerId;
    } catch { capturedIdRef.current = null; }
    pointerDownRef.current = true;
    squeezingRef.current = false;
    suppressClickRef.current = false;
    dragMovedRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    shakeRef.current.lastX = e.clientX;
    shakeRef.current.lastDir = 0;
    shakeRef.current.times = [];
    if (!reducedMotion()) { setReactionSeq((n) => n + 1); setMicroReaction('press'); }
    clearTimer(pressTimerRef);
    pressTimerRef.current = setTimeout(() => {
      pressTimerRef.current = null;
      if (!pointerDownRef.current) return;
      squeezingRef.current = true;
      suppressClickRef.current = true;
      setReactionSeq((n) => n + 1);
      setMicroReaction('squeeze');
      setWarmSquint(true);
      recordPokeXp(3);
      spawnBurst(4, character, character === 'joi');
      setQuipText(pickCustomOr('squeeze', () => pickStudioLongSqueezeQuip(character, isZh, locale)));
      if (canChime) playPreviewChime(character, false, volume * 0.78, 4);
    }, 380);
    (pressTimerRef.current as unknown as { unref?: () => void }).unref?.();
  }, [canChime, character, custom, customQuips, isZh, locale, recordPokeXp, setQuipText, spawnBurst, specimenRef, volume]);

  const onPointerMoveHold = useCallback((e: PointerEvent) => {
    // Once a long press has been recognised, sliding is a rub. Keep the
    // portrait grounded and don't send the same stroke to the shake detector.
    if (!pointerDownRef.current || squeezingRef.current || e.isPrimary === false) return;
    const totalDx = e.clientX - dragStartXRef.current;
    if (Math.hypot(totalDx, e.clientY - dragStartYRef.current) >= 6) {
      dragMovedRef.current = true;
      clearTimer(pressTimerRef);
      if (specimenRef.current && !reducedMotion()) {
        const clampedX = Math.max(-7, Math.min(7, totalDx * 0.14));
        const clampedRot = Math.max(-5.5, Math.min(5.5, totalDx * 0.11));
        specimenRef.current.style.setProperty('--pet-drag-x', `${clampedX.toFixed(2)}px`);
        specimenRef.current.style.setProperty('--pet-drag-rot', `${clampedRot.toFixed(2)}deg`);
      }
    }
    const sk = shakeRef.current, dx = e.clientX - sk.lastX;
    if (Math.abs(dx) < 10) return;
    clearTimer(pressTimerRef);
    const dir = dx > 0 ? 1 : -1;
    sk.lastX = e.clientX;
    const now = Date.now();
    if (sk.lastDir !== 0 && dir !== sk.lastDir) {
      sk.times = sk.times.filter((t) => now - t <= 720);
      sk.times.push(now);
      if (sk.times.length >= 4 && now - sk.lastDizzyAt >= 2600) {
        sk.lastDizzyAt = now; sk.times = [];
        suppressClickRef.current = true;
        squeezingRef.current = false;
        dragMovedRef.current = false;
        setDizzyActive(true);
        setMicroReaction('none');
        spawnBurst(5, character, true);
        setQuipText(pickCustomOr('dizzy', () => pickStudioDizzyQuip(character, isZh, locale)));
        clearTimer(dizzyTimerRef);
        dizzyTimerRef.current = setTimeout(() => {
          dizzyTimerRef.current = null;
          setDizzyActive(false);
          triggerMicroReaction('dizzyRecover', 680);
          spawnBurst(4, character, character === 'joi');
          setQuipText(pickStudioDizzyRecoverQuip(character, isZh, locale));
          if (canChime) playPreviewChime(character, false, volume * 0.72, 7);
        }, 1450);
        (dizzyTimerRef.current as unknown as { unref?: () => void }).unref?.();
      }
    }
    sk.lastDir = dir;
  }, [canChime, character, isZh, locale, setQuipText, spawnBurst, specimenRef, triggerMicroReaction, volume]);

  const endPress = useCallback(() => {
    const wasDown = pointerDownRef.current;
    pointerDownRef.current = false;
    clearTimer(pressTimerRef);
    if (capturedIdRef.current !== null) {
      const pid = capturedIdRef.current;
      capturedIdRef.current = null;
      try { specimenRef.current?.releasePointerCapture?.(pid); } catch {}
    }
    if (specimenRef.current) {
      specimenRef.current.style.setProperty('--pet-drag-x', '0px');
      specimenRef.current.style.setProperty('--pet-drag-rot', '0deg');
    }
    if (squeezingRef.current) {
      squeezingRef.current = false;
      dragMovedRef.current = false;
      triggerWarmSquint(1100);
      triggerMicroReaction('boop', 360);
      if (canChime) playPreviewChime(character, false, volume * 0.7, 7);
    } else if (dragMovedRef.current) {
      dragMovedRef.current = false;
      suppressClickRef.current = true;
      triggerMicroReaction('land', 420);
      if (canChime) playPreviewChime(character, false, volume * 0.62, 2);
    } else if (wasDown) {
      setMicroReaction((prev) => (prev === 'press' ? 'none' : prev));
    }
  }, [canChime, character, specimenRef, triggerMicroReaction, triggerWarmSquint, volume]);

  const consumeSuppressClick = useCallback((): boolean => {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    return true;
  }, []);

  const onWheel = useCallback((e: WheelEvent) => {
    if (Math.abs(e.deltaY) < 2) return;
    const now = Date.now();
    if (now - lastWheelAtRef.current < 220) return;
    lastWheelAtRef.current = now;
    e.preventDefault();
    const up = e.deltaY < 0;
    if (!custom && character === 'tars') {
      stepTarsHumor(up ? 1 : -1);
      return;
    }
    triggerMicroReaction(up ? 'wheelUp' : 'wheelDown', 400);
    spawnBurst(2, character, character === 'joi');
    setQuipText(pickCustomOr('scroll', () => pickStudioWheelQuip(character, up, isZh, locale)));
    if (canChime) playPreviewChime(character, false, volume * 0.72, up ? 5 : -3);
  }, [canChime, character, custom, customQuips, isZh, locale, setQuipText, spawnBurst, stepTarsHumor, triggerMicroReaction, volume]);

  const getClickCoords = useCallback((e?: MouseEvent): { u: number; v: number; hasPointer: boolean } => {
    if (!e || e.detail === 0 || !specimenRef.current || typeof e.clientX !== 'number' || typeof e.clientY !== 'number' || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) {
      hitSide.current = 1; hitHigh.current = false;
      return { u: 0.5, v: 0.5, hasPointer: false };
    }
    const el = specimenRef.current;
    const r = (el.querySelector?.('.oasis-pet-composite') ?? el).getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) { hitSide.current = 1; hitHigh.current = false; return { u: 0.5, v: 0.5, hasPointer: false }; }
    hitSide.current = e.clientX - r.left < r.width * 0.5 ? -1 : 1;
    hitHigh.current = (e.clientY - r.top) / r.height < 0.315;
    return {
      u: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      v: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
      hasPointer: true,
    };
  }, [specimenRef]);

  const awaitingHold = useCallback(() => pointerDownRef.current && !squeezingRef.current, []);

  const claimWalk = useCallback(() => {
    if (!pointerDownRef.current || squeezingRef.current) return false;
    pointerDownRef.current = false;
    dragMovedRef.current = false;
    suppressClickRef.current = true;
    clearTimer(pressTimerRef);
    if (specimenRef.current) {
      specimenRef.current.style.setProperty('--pet-drag-x', '0px');
      specimenRef.current.style.setProperty('--pet-drag-rot', '0deg');
    }
    setMicroReaction((prev) => (prev === 'press' ? 'none' : prev));
    return true;
  }, [specimenRef]);

  return {
    showBlink: Boolean((blinkNow || warmSquint || rubbing) && !custom && !hasSpriteSheet && hasBlinkArt && displayMood !== 'sleep'),
    microReaction, reactionSeq, side: hitSide.current, hitHigh: hitHigh.current, dizzyActive,
    awaitingHold, claimWalk, onPointerEnter, onPointerDown, onPointerMoveHold,
    onPointerUp: endPress, onPointerCancel: endPress, onWheel, consumeSuppressClick,
    triggerMicroReaction, triggerWarmSquint, getClickCoords,
  };
}
