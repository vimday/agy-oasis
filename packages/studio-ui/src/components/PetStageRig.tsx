import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { VectorCompanionId } from '@agy-oasis/sensory-engine';
import { advanceStageMotion, initialStageMotion, isStageMotionSettled, type StageMotionInput, type StageVariant } from './pet-stage-motion.js';
import { createStageRenderer } from './pet-stage-webgl.js';

interface Props {
  id: VectorCompanionId;
  size: number;
  input: StageMotionInput;
  blink: boolean;
  talk: boolean;
  active?: boolean;
  variant: StageVariant;
}

const IDLE_AWAKE_MS = 9500;

// Keep Preact out of the render loop. Settles cleanly to 0% RAF once idle calm window ends,
// wakes instantaneously on pointer/reaction/speech/blink changes, and falls back to <img> on any GPU error.
export function PetStageRig(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  current.current = props;
  const wakeRef = useRef<((extendAwake?: boolean) => void) | null>(null);
  const { id, size, input: { typing, walk }, active = true, variant } = props;

  useLayoutEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host || typeof requestAnimationFrame !== 'function' || typeof WebGL2RenderingContext === 'undefined') return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const motion = initialStageMotion();
    if (current.current.input.quiet) motion.time = 2;
    let renderer: ReturnType<typeof createStageRenderer> = null;
    let visible = typeof IntersectionObserver === 'undefined';
    let disposed = false;
    let raf = 0;
    let previous = 0;
    let painted = false;
    let awakeUntil = performance.now() + IDLE_AWAKE_MS;

    const getIdleImg = () => host.querySelector<HTMLImageElement>('img.photo:not(.talk,.blink)');
    const stopLoop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = previous = 0;
    };
    const pause = (dropRenderer = false) => {
      stopLoop();
      painted = false;
      delete host.dataset.rig;
      if (dropRenderer && renderer) {
        renderer.destroy();
        renderer = null;
      }
    };
    const animate = (now: number) => {
      const { input, blink: blinking, talk: talking, active: isActive = true } = current.current;
      if (input.walk?.sheet && input.walk.moving) { stopLoop(); return; }
      const idle = getIdleImg();
      if (!isActive || !idle || !idle.complete || idle.naturalWidth !== 640 || idle.naturalHeight !== 640) {
        pause(false);
        return;
      }
      const elapsed = previous ? (now - previous) / 1000 : 0;
      const settled = isStageMotionSettled(motion, input) && !talking;
      const minInterval = typing ? 1 / 30 : settled ? 1 / 60 : 0;
      if (!previous || elapsed >= minInterval) {
        previous = now;
        advanceStageMotion(motion, input, elapsed);
        const blinkImg = (!typing && blinking) ? host.querySelector<HTMLImageElement>('img.blink') : null;
        const talkImg = (!typing && talking) ? host.querySelector<HTMLImageElement>('img.talk') : null;
        const blinkReady = blinkImg?.complete && blinkImg.naturalWidth === 640 && blinkImg.naturalHeight === 640 ? blinkImg : null;
        const talkReady = talkImg?.complete && talkImg.naturalWidth === 640 && talkImg.naturalHeight === 640 ? talkImg : null;
        const source = talkReady ?? blinkReady ?? idle;
        const blinkOverlay = talkReady && blinkReady ? blinkReady : null;
        if (!renderer?.paint(source, motion, blinkOverlay)) { pause(true); return; }
        if (!painted) { host.dataset.rig = '1'; painted = true; }
        if (settled && now >= awakeUntil) {
          stopLoop();
          return;
        }
      }
      raf = requestAnimationFrame(animate);
    };
    const update = (extendAwake = false) => {
      if (disposed) return;
      if (extendAwake) awakeUntil = performance.now() + IDLE_AWAKE_MS;
      const isActive = current.current.active ?? true;
      const sheetWalking = Boolean(current.current.input.walk?.sheet && current.current.input.walk.moving);
      const idle = getIdleImg();
      const running = isActive && visible && !document.hidden && !reduce?.matches && !sheetWalking
        && !!idle && idle.complete && idle.naturalWidth === 640 && idle.naturalHeight === 640;
      if (!running) { pause(false); return; }
      renderer ??= createStageRenderer(canvas, id, typing, variant, size);
      if (renderer && !raf) raf = requestAnimationFrame(animate);
    };
    const wake = () => update(true);
    const repaint = () => update(false);
    const resetMotion = () => {
      // Discard interrupted poses rather than replaying an old step or tap
      // when the user re-enables animation.
      Object.assign(motion, initialStageMotion(), { time: Math.max(2, motion.time) });
      wake();
    };
    wakeRef.current = (extend = true) => update(extend);
    if (walk) walk.wake = wake;
    const lost = (event: Event) => {
      event.preventDefault();
      pause(true);
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      update(visible);
    });
    observer?.observe(host);
    const idleImg = getIdleImg();
    const blinkEl = host.querySelector<HTMLImageElement>('img.blink');
    const talkEl = host.querySelector<HTMLImageElement>('img.talk');
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', wake);
    idleImg?.addEventListener('load', wake);
    blinkEl?.addEventListener('load', repaint);
    talkEl?.addEventListener('load', repaint);
    const target = host.parentElement ?? host;
    target.addEventListener('pointerenter', wake);
    target.addEventListener('pointermove', wake);
    target.addEventListener('pointerdown', wake);
    reduce?.addEventListener?.('change', resetMotion);
    document.addEventListener('visibilitychange', wake);
    update(true);
    return () => {
      disposed = true;
      if (walk?.wake === wake) walk.wake = null;
      wakeRef.current = null;
      observer?.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', wake);
      idleImg?.removeEventListener('load', wake);
      blinkEl?.removeEventListener('load', repaint);
      talkEl?.removeEventListener('load', repaint);
      target.removeEventListener('pointerenter', wake);
      target.removeEventListener('pointermove', wake);
      target.removeEventListener('pointerdown', wake);
      reduce?.removeEventListener?.('change', resetMotion);
      document.removeEventListener('visibilitychange', wake);
      pause(true);
    };
  }, [id, size, typing, walk, variant]);

  useEffect(() => {
    wakeRef.current?.(true);
  }, [active, props.input.reaction, props.input.reactionSeq, props.input.trick, props.input.strolling, props.input.speechAmp]);

  useEffect(() => {
    wakeRef.current?.(props.talk);
  }, [props.blink, props.talk]);

  return <canvas class="oasis-pet-rig" ref={ref} aria-hidden="true" />;
}
