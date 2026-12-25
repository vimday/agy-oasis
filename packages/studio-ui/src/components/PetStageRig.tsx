import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { VectorCompanionId } from '@agy-oasis/sensory-engine';
import { advanceStageMotion, initialStageMotion, isStageMotionSettled, type StageMotionInput } from './pet-stage-motion.js';
import { createStageRenderer } from './pet-stage-webgl.js';

interface Props {
  id: VectorCompanionId;
  input: StageMotionInput;
  blink: boolean;
  talk: boolean;
  active?: boolean;
}

const IDLE_AWAKE_MS = 9500;

// Keep Preact out of the render loop. Settles cleanly to 0% RAF once idle calm window ends,
// wakes instantaneously on pointer/reaction/speech/blink changes, and falls back to <img> on any GPU error.
export function PetStageRig(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  current.current = props;
  const wakeRef = useRef<(() => void) | null>(null);
  const { id, input: { typing }, active = true } = props;

  useLayoutEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host || typeof requestAnimationFrame !== 'function' || typeof WebGL2RenderingContext === 'undefined') return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const motion = initialStageMotion();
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
      const idle = getIdleImg();
      if (!isActive || !idle || !idle.complete || idle.naturalWidth !== 640 || idle.naturalHeight !== 640) {
        pause(false);
        return;
      }
      const elapsed = previous ? (now - previous) / 1000 : 0;
      const settled = isStageMotionSettled(motion, input) && !blinking && !talking;
      const minInterval = typing ? 1 / 30 : settled ? 1 / 20 : 0;
      if (!previous || elapsed >= minInterval) {
        previous = now;
        advanceStageMotion(motion, input, elapsed);
        const blinkImg = (!typing && blinking) ? host.querySelector<HTMLImageElement>('img.blink') : null;
        const talkImg = (!typing && talking) ? host.querySelector<HTMLImageElement>('img.talk') : null;
        const expression = talkImg ?? blinkImg;
        const source = expression?.complete && expression.naturalWidth === 640 && expression.naturalHeight === 640 ? expression : idle;
        if (!renderer?.paint(source, motion)) { pause(true); return; }
        if (!painted) { host.dataset.rig = '1'; painted = true; }
        if (settled && now >= awakeUntil) {
          stopLoop();
          return;
        }
      }
      raf = requestAnimationFrame(animate);
    };
    const update = (extendAwake = false) => {
      if (extendAwake) awakeUntil = performance.now() + IDLE_AWAKE_MS;
      const isActive = current.current.active ?? true;
      const idle = getIdleImg();
      const running = !disposed && isActive && visible && !document.hidden && !reduce?.matches
        && !!idle && idle.complete && idle.naturalWidth === 640 && idle.naturalHeight === 640;
      if (!running) { pause(false); return; }
      renderer ??= createStageRenderer(canvas, id, typing);
      if (renderer && !raf) raf = requestAnimationFrame(animate);
    };
    const wake = () => update(true);
    wakeRef.current = wake;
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
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', wake);
    idleImg?.addEventListener('load', wake);
    host.addEventListener('pointerenter', wake);
    host.addEventListener('pointermove', wake);
    host.addEventListener('pointerdown', wake);
    reduce?.addEventListener?.('change', wake);
    document.addEventListener('visibilitychange', wake);
    update(true);
    return () => {
      disposed = true;
      wakeRef.current = null;
      observer?.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', wake);
      idleImg?.removeEventListener('load', wake);
      host.removeEventListener('pointerenter', wake);
      host.removeEventListener('pointermove', wake);
      host.removeEventListener('pointerdown', wake);
      reduce?.removeEventListener?.('change', wake);
      document.removeEventListener('visibilitychange', wake);
      pause(true);
    };
  }, [id, typing]);

  useEffect(() => {
    wakeRef.current?.();
  }, [active, props.blink, props.talk, props.input.reaction, props.input.reactionSeq, props.input.trick, props.input.strolling, props.input.speechAmp]);

  return <canvas class="oasis-pet-rig" ref={ref} aria-hidden="true" />;
}
