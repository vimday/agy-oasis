import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { toZhTw } from '@agy-oasis/i18n/studio';
import type { StudioTransport } from '../transport.js';
import { ZOOM } from './pet-stage-approach.js';
import { sheetPainter } from './pet-stage-sheet.js';
import {
  fitStageWalk, guideStageWalk, releaseStageWalk, stageHop, startContinuousWalk, stepStageWalk, stopContinuousWalk, walkTo, type StageWalk,
} from './pet-stage-walk.js';

interface Props {
  walk: StageWalk;
  enabled: boolean;
  patrol: boolean;
  hint: string;
  locale: string;
  onWalkDrag: () => boolean;
  onLoopChange?: (looping: boolean, manual?: boolean) => void;
  children: ComponentChildren;
}

// The desktop accepts only a toggle. Pair an explicit stop with a confirmed
// button start on the same companion and transport. Space and ground clicks
// can also start a local preview, which has no desktop action to undo.
export function useWalkPatrol(key: string, api?: StudioTransport) {
  const [owner, setOwner] = useState('');
  const patrol = !!key && owner === key;
  const link = useMemo(() => ({ armed: false, active: false, wanted: false, busy: false, live: true }), [key, api]);
  useLayoutEffect(() => () => { link.live = false; }, [link]);
  useLayoutEffect(() => { if (!patrol) setOwner(''); }, [patrol]);

  const mirror = async (on: boolean) => {
    link.wanted = on;
    if (link.busy || !api?.sendPetEvent) return;
    link.busy = true;
    try {
      while (link.live && link.active !== link.wanted) {
        const result = await api.sendPetEvent({ kind: 'stroll' });
        if (!result.ok || !result.handled) break;
        link.active = !link.active;
      }
    } catch { /* Keep local playback independent of an unavailable desktop. */ }
    finally { link.busy = false; }
  };
  const change = (on: boolean, manual = false) => {
    if (patrol && (on ? link.armed : manual && link.wanted)) void mirror(on);
    link.armed = false;
    setOwner(on ? key : '');
  };
  const toggle = () => {
    if (patrol) change(false, true);
    else {
      link.armed = true;
      setOwner(key);
    }
  };
  return { patrol, change, toggle };
}

export function PetWalkStage({ walk, enabled, patrol, hint, locale, onWalkDrag, onLoopChange, children }: Props) {
  const label = (zh: string, en: string) => locale === 'zh-TW' ? toZhTw(zh) : locale === 'zh-CN' ? zh : en;
  const { front, forward, sheet } = walk;
  const playable = enabled && walk.canWalk;
  const instruction = walk.seated
    ? label('点地面或按空格散步，Esc 键停下', 'Click the ground or press Space to walk. Escape stops.')
    : forward
    ? label('拖动角色、点地面或按空格走近你，Esc 键站定', 'Drag the character, click the ground or press Space to step closer. Escape stops.')
    : label('拖动角色、点地面或按左右键移动，Home 键回中，Esc 键停下', 'Drag the character, click the ground or use the arrow keys to walk. Home returns to center. Escape stops.');
  const ref = useRef<HTMLDivElement>(null);
  const frames = useRef<HTMLCanvasElement>(null);
  const press = useRef<{ id: number; x: number; offset: number; lastX: number; lastY: number } | null>(null);
  const windowRelease = useRef<(() => void) | null>(null);
  const onLoopChangeRef = useRef(onLoopChange);
  onLoopChangeRef.current = onLoopChange;
  const controls = useRef<{
    go: (x: number) => void; startLoop: () => void; toggleLoop: () => void; stopLoop: () => void; sync: () => void; reduced: () => boolean;
  } | null>(null);
  const clearPress = () => {
    windowRelease.current?.();
    windowRelease.current = null;
    press.current = null;
  };
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !playable || typeof requestAnimationFrame === 'undefined') return;
    const drawSheet = sheet && frames.current ? sheetPainter(frames.current, sheet) : undefined;
    if (sheet && !drawSheet) return;
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let frame = 0, previous = 0;
    let visible = true, disposed = false, lastLoop = false;
    const reportLoop = (manual = false) => {
      if (lastLoop !== walk.continuous) {
        lastLoop = walk.continuous;
        onLoopChangeRef.current?.(walk.continuous, manual);
      }
    };
    const show = () => {
      reportLoop();
      if (drawSheet && walk.moving) drawSheet(walk.elapsed, walk.sheet?.image);
      if (walk.id === 'pup' && !sheet?.fit) {
        const t = walk.moving ? Math.min(1, walk.elapsed) : 0;
        el.style.setProperty('--walk-scale', (1 + 0.03 * t * t * (3 - 2 * t)).toFixed(5));
      }
      if (front) {
        const zoom = front.depth * ZOOM;
        el.style.setProperty('--walk-scale', (1 + zoom).toFixed(5));
        el.style.setProperty('--walk-drop', (zoom * (walk.size / 2 - 6 - walk.floorInset)).toFixed(2) + 'px');
      } else {
        el.style.setProperty('--walk-x', walk.offset.toFixed(2) + 'px');
        el.style.setProperty('--walk-goal', walk.goal.toFixed(2) + 'px');
      }
      el.style.setProperty('--walk-lift', stageHop(walk).toFixed(2) + 'px');
      const walking = walk.moving ? '1' : '0';
      const facing = forward ? 'front' : walk.facing > 0.03 ? 'right' : walk.facing < -0.03 ? 'left' : 'center';
      if (el.dataset.walking !== walking) {
        if (drawSheet && el.dataset.walking === '1') walk.wake?.();
        el.dataset.walking = walking;
        walk.onMoving?.(walk.moving);
      }
      if (el.dataset.facing !== facing) el.dataset.facing = facing;
    };
    const step = (now: number) => {
      if (previous) stepStageWalk(walk, (now - previous) / 1000);
      show();
      frame = (front?.active ?? walk.moving) ? requestAnimationFrame(step) : 0;
      previous = frame ? now : 0;
    };
    const sync = () => {
      if (disposed) return;
      if (media?.matches || document.hidden || !visible) {
        clearPress();
        if (media?.matches && (front?.active || walk.moving || walk.dragging)) walkTo(walk, walk.offset, true);
        else releaseStageWalk(walk);
      }
      if (visible && !document.hidden && (front?.active ?? walk.moving)) {
        if (!frame) frame = requestAnimationFrame(step);
      } else {
        if (frame) cancelAnimationFrame(frame);
        frame = previous = 0;
      }
      show();
    };
    controls.current = {
      go: x => {
        if (forward && sheet && walk.moving && x === 0) stopContinuousWalk(walk);
        else walkTo(walk, x, media?.matches);
        reportLoop(!media?.matches);
        sync();
      },
      startLoop: () => {
        if (media?.matches) { onLoopChangeRef.current?.(false); return; }
        if (!walk.continuous) startContinuousWalk(walk);
        sync();
      },
      toggleLoop: () => {
        if (media?.matches) { onLoopChangeRef.current?.(false); return; }
        if (walk.continuous) stopContinuousWalk(walk);
        else startContinuousWalk(walk);
        reportLoop(true);
        sync();
      },
      stopLoop: () => { if (walk.continuous) { stopContinuousWalk(walk); sync(); } },
      sync, reduced: () => !!media?.matches,
    };
    let lastWidth = -1;
    const resize = () => {
      if (disposed) return;
      const w = el.clientWidth;
      if (w <= 0 || w === lastWidth) return;
      lastWidth = w;
      fitStageWalk(walk, w);
      sync();
    };
    const dimensions = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    const viewport = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      sync();
    });
    dimensions?.observe(el);
    viewport?.observe(el);
    resize();
    media?.addEventListener?.('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      disposed = true;
      dimensions?.disconnect();
      viewport?.disconnect();
      clearPress();
      el.dataset.walking = '0';
      delete el.dataset.facing;
      controls.current = null;
      media?.removeEventListener?.('change', sync);
      document.removeEventListener('visibilitychange', sync);
      if (frame) cancelAnimationFrame(frame);
      walkTo(walk, 0, true);
      walk.onMoving?.(false);
      for (const key of ['x', 'goal', 'scale', 'drop', 'lift']) el.style.removeProperty('--walk-' + key);
    };
  }, [playable, walk]);

  // A decoded recording or re-enabled stage can replace the controller.
  // The parent owns the request across that handoff.
  useLayoutEffect(() => {
    if (!patrol) controls.current?.stopLoop();
    else if (controls.current) controls.current.startLoop();
    else if (playable) onLoopChangeRef.current?.(false);
  }, [patrol, playable, walk]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!playable || event.altKey || event.metaKey || event.ctrlKey) return;
    if (forward && event.key === ' ') {
      event.preventDefault(); event.stopPropagation();
      if (event.repeat) return;
      clearPress(); releaseStageWalk(walk);
      controls.current?.toggleLoop();
      return;
    }
    let goal = walk.goal;
    if (forward) {
      if (event.key === 'Escape' || event.key === 'Home') goal = 0;
      else return;
    } else switch (event.key) {
      case 'ArrowLeft': goal = Math.min(goal, walk.offset) - walk.cycle * 1.5; break;
      case 'ArrowRight': goal = Math.max(goal, walk.offset) + walk.cycle * 1.5; break;
      case 'Home': goal = 0; break;
      case 'Escape': goal = walk.offset + walk.velocity * 0.07; break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (forward && event.repeat) return;
    clearPress();
    releaseStageWalk(walk);
    controls.current?.go(goal);
  };
  const onClick = (event: MouseEvent) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds) return;
    if (forward) controls.current?.toggleLoop();
    else controls.current?.go(event.detail === 0 ? 0 : event.clientX - bounds.left - bounds.width / 2);
  };
  const onRelease = (event?: PointerEvent) => {
    if (!press.current || (event && event.pointerId !== press.current.id)) return;
    clearPress();
    if (walk.dragging) {
      releaseStageWalk(walk);
      controls.current?.sync();
    } else if (walk.moving && event?.type === 'pointerup') {
      controls.current?.go(walk.offset + walk.velocity * 0.05);
    }
  };
  const onPress = (event: PointerEvent) => {
    if (walk.seated || !playable || !controls.current || controls.current.reduced()) return;
    if (event.button !== 0 || event.isPrimary === false || !(event.target as Element).closest('.oasis-pet-specimen')) return;
    onRelease();
    const { pointerId: id, clientX: x, clientY: y } = event;
    press.current = { id, x, offset: walk.offset, lastX: x, lastY: y };
    if (typeof window.addEventListener === 'function') {
      const blur = () => onRelease();
      window.addEventListener('pointerup', onRelease);
      window.addEventListener('pointercancel', onRelease);
      window.addEventListener('blur', blur);
      windowRelease.current = () => {
        window.removeEventListener('pointerup', onRelease);
        window.removeEventListener('pointercancel', onRelease);
        window.removeEventListener('blur', blur);
      };
    }
  };
  const onMove = (event: PointerEvent) => {
    const start = press.current;
    if (!start || event.pointerId !== start.id || !controls.current) return;
    if (typeof event.buttons === 'number' && (event.buttons & 1) === 0) { onRelease(event); return; }
    const dx = event.clientX - start.lastX, dy = event.clientY - start.lastY;
    if (Math.hypot(dx, dy) < (walk.dragging ? 0.5 : 6)) return;
    if (!walk.dragging && !onWalkDrag()) { clearPress(); return; }
    start.lastX = event.clientX;
    start.lastY = event.clientY;
    // Preserve the grabbed point, even when the user takes hold of a claw.
    guideStageWalk(walk, start.offset + event.clientX - start.x);
    controls.current.sync();
  };
  return <>
    <div ref={ref} class="oasis-pet-runway" data-enabled={enabled ? '1' : '0'} data-front={forward ? '1' : '0'}
      data-sheet={playable && sheet ? walk.id : undefined}
      style={{ '--walk-width': walk.radius * 2 + 'px', '--walk-inset': walk.floorInset + 'px', '--walk-center': walk.footCenter + 'px' }}
      onKeyDown={onKeyDown}
      onPointerDown={onPress} onPointerMove={onMove} onPointerUp={onRelease} onPointerCancel={onRelease}
      onLostPointerCapture={onRelease}>
      {playable && <button type="button" class="oasis-pet-ground" aria-label={instruction}
        aria-keyshortcuts={forward ? 'Space Home Escape' : 'ArrowLeft ArrowRight Home Escape'} onClick={onClick}>
        {!forward && <span class="oasis-pet-route" aria-hidden="true" />}
        {!forward && <span class="oasis-pet-destination" aria-hidden="true" />}
      </button>}
      {children}
      {playable && sheet && <canvas ref={frames} class="oasis-pet-walk-sheet" aria-hidden="true"
        style={{ width: `calc(${walk.size}px * var(--pet-scale, 1))`, height: `calc(${walk.size}px * var(--pet-scale, 1))`, transform: sheet.fit
          ? 'translate(' + sheet.fit.dx / 3.2 + '%, ' + sheet.fit.dy / 3.2 + '%) scale(' + sheet.fit.scale + ')' : undefined }} />}
    </div>
    <span class="oasis-pet-gesture-hint">
      {hint}
      {playable && <span class="oasis-pet-walk-tip" title={instruction}>
        {forward ? <kbd>{label('空格', 'Space')}</kbd> : <><kbd>←</kbd><kbd>→</kbd></>}
        {walk.seated ? label('散步', 'walk') : label('或拖动角色步行', 'or drag to walk')}
      </span>}
    </span>
  </>;
}
