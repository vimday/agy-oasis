import { useEffect, useRef } from 'preact/hooks';
import {
  OasisMotionClock,
  ProgressOrbEngine,
  type ProgressOrbMode,
} from '@agy-oasis/sensory-engine';
import type { OrbState } from '../types.js';

interface ParticleOrbProps {
  state: OrbState;
  size?: number;
  isDark?: boolean;
  accentRgb?: readonly [number, number, number];
  forceAnimate?: boolean;
}

function toProgressOrbMode(state: OrbState): ProgressOrbMode {
  if (state === 'waiting') return 'breathing';
  return state;
}

/**
 * 3D Fibonacci Particle Progress Orb backed directly by `@agy-oasis/sensory-engine`'s
 * `ProgressOrbEngine` + wake-on-demand `OasisMotionClock` (strict 0 fps when idle/hidden).
 */
export function ParticleOrb({
  state,
  size = 112,
  isDark = false,
  accentRgb,
  forceAnimate = false,
}: ParticleOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ProgressOrbEngine | null>(null);
  const clockRef = useRef<OasisMotionClock | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const clock = new OasisMotionClock({ fpsCap: 0 });
    const engine = new ProgressOrbEngine(clock, 'studio-companion-orb');
    clockRef.current = clock;
    engineRef.current = engine;
    engine.attach(canvas, size, isDark);
    engine.setMode(toProgressOrbMode(state), { isDark, forceAnimate, accentRgb });

    return () => {
      engine.detach();
      clock.dispose();
      engineRef.current = null;
      clockRef.current = null;
    };
  }, [size]);

  useEffect(() => {
    engineRef.current?.setMode(toProgressOrbMode(state), { isDark, forceAnimate, accentRgb });
  }, [state, isDark, forceAnimate, accentRgb?.[0], accentRgb?.[1], accentRgb?.[2]]);

  const onPointerMove = (e: PointerEvent) => {
    const el = canvasRef.current;
    if (!el || !engineRef.current) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    engineRef.current.setHoverTilt(nx, ny);
  };

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={`Progress orb: ${state}`}
      onPointerMove={onPointerMove}
      onPointerLeave={() => engineRef.current?.clearHoverTilt()}
      style={{
        display: 'block',
        width: `${size}px`,
        height: `${size}px`,
        cursor: 'grab',
        touchAction: 'none',
      }}
    />
  );
}
