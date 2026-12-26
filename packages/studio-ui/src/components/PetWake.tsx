import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { WakeSequence } from './pet-preview.js';

const CELL = 320, COLS = 6, FRAMES = 36, FPS = 15;
export const WAKE_MS = FRAMES * 1000 / FPS;
export const SOFT_WAKE_MS = 920;
export const wakeFrame = (ms: number) => Math.max(0, Math.min(FRAMES - 1, Math.floor(ms * FPS / 1000 + 1e-7)));

interface Props {
  sequence: WakeSequence;
  done: () => void;
  size: number;
  greeting?: boolean;
}

// The final portrait is already mounted behind this overlay. Wait on the
// sleeping image until the first real frame can be drawn, then play once.
export function PetActionClip({ sequence, done, size, greeting = false }: Props) {
  const side = greeting ? 256 : CELL;
  const cols = greeting ? 9 : COLS;
  const rows = greeting ? 8 : COLS;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState(sequence.clip ? 'loading' : 'soft');
  useLayoutEffect(() => {
    setPhase(sequence.clip ? 'loading' : 'soft');
    const target = canvas.current;
    const context = target?.getContext('2d');
    let timer: ReturnType<typeof setTimeout>;
    let raf = 0, alive = true;
    let image: HTMLImageElement | undefined;
    const soft = () => {
      if (greeting) { done(); return; }
      setPhase('soft');
      timer = setTimeout(done, SOFT_WAKE_MS);
    };
    if (!sequence.clip || !context || !target || typeof requestAnimationFrame !== 'function' || typeof Image === 'undefined') {
      soft();
    } else {
      const source = image = new Image();
      const ready = () => {
        if (!alive) return;
        source.onload = source.onerror = null;
        clearTimeout(timer);
        if (!source.complete || source.naturalWidth !== cols * side || source.naturalHeight !== rows * side) { soft(); return; }
        let last = -1, start: number | undefined;
        const paint = (now: number) => {
          if (!alive) return;
          start ??= now;
          const elapsed = Math.max(0, now - start);
          const frame = greeting ? Math.min(71, Math.floor(elapsed * 24 / 1000 + 1e-7)) : wakeFrame(elapsed);
          if (frame !== last) {
            try {
              context.clearRect(0, 0, side, side);
              context.drawImage(source, frame % cols * side, Math.floor(frame / cols) * side, side, side, 0, 0, side, side);
            } catch { soft(); return; }
            target.dataset.frame = String(frame);
            if (last < 0) setPhase('playing');
            last = frame;
          }
          if (elapsed >= (greeting ? 3000 : WAKE_MS)) done();
          else raf = requestAnimationFrame(paint);
        };
        raf = requestAnimationFrame(paint);
      };
      timer = setTimeout(ready, 1200);
      source.onload = source.onerror = ready;
      source.src = sequence.clip;
    }
    return () => {
      alive = false;
      if (image) image.onload = image.onerror = null;
      clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [sequence, done, greeting]);
  return (
    <span class={greeting ? 'oasis-pet-greet' : 'oasis-pet-wake'} data-phase={phase} data-sleep-art={sequence.sleep ? '1' : '0'} aria-hidden="true"
      style={{ width: size + 'px', height: size + 'px' }}>
      {sequence.sleep && phase !== 'playing' && <img src={sequence.sleep} alt="" draggable={false} />}
      {sequence.clip && <canvas ref={canvas} width={side} height={side} />}
    </span>
  );
}

export const PetWake = PetActionClip;
