import {
  renderVectorCompanionDataUri,
  renderVectorCompanionPhotoLayers,
  type PetSpeechFrame,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { lookSector, visibleCells, type PreviewSheet } from './pet-atlas-preview.js';
import type { PetFxParticle } from './pet-living-fx.js';
import type { StudioPetTrickKind } from './pet-tricks-studio.js';
import { stageVariant, type StageMotionInput } from './pet-stage-motion.js';
import { eyeSplitRatio } from './pet-stage-webgl.js';
import { PetStageRig } from './PetStageRig.js';

const TREAT_GLYPHS: Readonly<Record<VectorCompanionId, string>> = {
  pup: '🦴', golden: '🎾', whale: '🍚', rocky: '◆', joi: '✦', tars: '◈',
  claude: '☕', gemini: '✦', chatgpt: '❖', grok: '⚡',
};
const TARS_GAUGE_STEPS = [0, 60, 75, 90, 100] as const;

function SpriteSheetLayer({ sheet: source, frozen, onBroken }: { sheet: PreviewSheet; frozen: boolean; onBroken: (url: string) => void }) {
  const root = useRef<HTMLSpanElement>(null), front = useRef<HTMLSpanElement>(null), back = useRef<HTMLSpanElement>(null);
  const [coverage, setCoverage] = useState<{ url: string; has: ReturnType<typeof visibleCells> }>();
  const [sector, setSector] = useState<number>();
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  useEffect(() => {
    if (typeof Image === 'undefined' || !source.url) return;
    let alive = true;
    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onerror = () => { if (alive) onBroken(source.url); };
    if (source.optionalRows && !frozen) probe.onload = () => {
      if (alive) setCoverage({ url: source.url, has: visibleCells(probe, source) });
    };
    probe.src = source.url;
    return () => { alive = false; probe.onerror = probe.onload = null; };
  }, [source.url, source.cols, source.rows, source.frameWidth, source.frameHeight, source.optionalRows, frozen, onBroken]);
  const has = coverage?.url === source.url ? coverage.has : undefined;
  const pointer = !frozen && !reduced && source.pointer && has?.(9, 0, 8) && has(10, 0, 8) ? source.pointer : undefined;
  useLayoutEffect(() => {
    if (!pointer) { setSector(undefined); return; }
    pointer.onMove = () => setSector(previous => lookSector(pointer, previous));
    pointer.onMove();
    return () => { pointer.onMove = undefined; };
  }, [pointer, source.url]);
  const sheet = pointer && sector != null
    ? { ...source, row: 9 + Math.floor(sector / 8), startCol: sector % 8, frames: 1, flipX: false }
    : source.reviewFallback && !has?.(source.row, source.startCol ?? 0, source.frames) ? source.reviewFallback : source;
  const { cols, rows, row, frames, fps, loop } = sheet;
  const start = sheet.startCol ?? 0;
  const blend = sheet.blendMode === 'crossfade' && frames > 1 && !reduced && !frozen;
  const position = (col: number) => `${cols > 1 ? col * 100 / (cols - 1) : 0}% ${rows > 1 ? row * 100 / (rows - 1) : 0}%`;
  useLayoutEffect(() => {
    const host = root.current!, a = front.current!, b = back.current;
    // Match PetAtlasAnimator's playback cursor without rerendering the component on every display refresh.
    const column = (step: number) => {
      const last = frames - 1;
      if (loop === 'oneshot') return start + Math.min(step, last);
      if (loop === 'pingpong' && last > 0) return start + last - Math.abs(last - step % (2 * last));
      return start + step % frames;
    };
    let prevCol = -1;
    function paint(cursor: number) {
      const step = Math.floor(cursor), col = column(step);
      if (prevCol !== col) {
        host.setAttribute('data-frame', String(col));
        a.style.backgroundPosition = position(col);
        if (b) b.style.backgroundPosition = position(column(step + 1));
        prevCol = col;
      }
      if (b) {
        const f = cursor - step, weight = f * f * (3 - 2 * f);
        a.style.opacity = String(1 - weight);
        b.style.opacity = String(weight);
      }
    }
    a.style.opacity = '1';
    paint(0);
    if (frozen || reduced || frames <= 1 || typeof requestAnimationFrame === 'undefined') return;
    let elapsed = 0, last: number | undefined, raf = 0, done = false;
    const tick = (now: number) => {
      elapsed += now - (last ?? now);
      last = now;
      const cursor = elapsed * fps / 1000;
      done = loop === 'oneshot' && cursor >= frames - 1;
      paint(done ? frames - 1 : cursor);
      if (!done) raf = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      last = undefined;
      if (!document.hidden && !done) raf = requestAnimationFrame(tick);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', sync); };
  }, [frozen, reduced, sheet.url, cols, rows, row, start, frames, fps, loop, blend]);

  const aspect = sheet.frameWidth && sheet.frameHeight ? sheet.frameWidth / sheet.frameHeight : 1;
  const cell = {
    position: 'absolute', inset: 0, backgroundRepeat: 'no-repeat',
    backgroundImage: `url("${sheet.url.replaceAll('"', '%22')}")`,
    backgroundSize: `${cols * 100}% ${rows * 100}%`,
    backgroundPosition: position(start),
  } as const;
  return (
    <span ref={root} class="oasis-pet-sheet" data-blend={sheet.blendMode} data-row={row} data-frame={start} aria-hidden="true"
      style={{
        isolation: 'isolate', margin: 'auto', transform: sheet.flipX ? 'scaleX(-1)' : undefined,
        width: `${100 * Math.min(1, aspect)}%`, height: `${100 * Math.min(1, 1 / aspect)}%`,
      }}>
      <span ref={front} style={cell} />
      {blend && <span ref={back} style={{ ...cell, mixBlendMode: 'plus-lighter', opacity: 0 }} />}
    </span>
  );
}

export interface PetSpecimenVisualProps {
  id: VectorCompanionId;
  mood: VectorCompanionMood;
  isDark: boolean;
  size: number;
  artUri?: string;
  spriteSheet?: PreviewSheet | null;
  blinkArtUri?: string;
  showBlink?: boolean;
  talkArtUri?: string;
  showTalk?: boolean;
  speech?: PetSpeechFrame;
  dizzyActive?: boolean;
  prevArtUri?: string;
  morph?: 'none' | 'fade' | 'hold';
  phase?: number;
  rosterClean?: boolean;
  poseKey?: string;
  particles?: readonly PetFxParticle[];
  surpriseHalo?: boolean;
  treatActive?: boolean;
  activeTrick?: StudioPetTrickKind;
  tarsHumorPct?: number;
  motion?: StageMotionInput;
}

export function PetSpecimenVisual({
  id, mood, isDark, size, artUri, spriteSheet, blinkArtUri, showBlink = false, talkArtUri, showTalk = false, speech, dizzyActive = false, prevArtUri,
  morph = 'none', phase = 0,
  rosterClean = false, poseKey, particles, surpriseHalo = false, treatActive = false,
  activeTrick = 'none', tarsHumorPct = 75, motion,
}: PetSpecimenVisualProps) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const liveSheet = spriteSheet && spriteSheet.url !== brokenUrl ? spriteSheet : null;
  const isJoiRosterPortrait = rosterClean && id === 'joi' && Boolean(artUri) && !liveSheet;
  const effPhase = mood === 'working' && (id === 'pup' || id === 'golden') ? phase : 0;
  const layers = useMemo(
    () => (isJoiRosterPortrait ? null : ((artUri || liveSheet) ? renderVectorCompanionPhotoLayers(id, mood, isDark, effPhase) : null)),
    [isJoiRosterPortrait, id, mood, isDark, effPhase, artUri, liveSheet],
  );
  const fallbackUri = useMemo(
    () => (layers || isJoiRosterPortrait ? '' : renderVectorCompanionDataUri(id, mood, isDark, undefined, effPhase)),
    [layers, isJoiRosterPortrait, id, mood, isDark, effPhase],
  );

  if (rosterClean && liveSheet) {
    return (
      <span class="oasis-pet-composite" data-char={id} data-mood={mood}
        style={{ width: `${size}px`, height: `${size}px` }}>
        <SpriteSheetLayer sheet={liveSheet} frozen onBroken={setBrokenUrl} />
      </span>
    );
  }

  if (isJoiRosterPortrait && artUri) {
    return (
      <span class="oasis-pet-composite oasis-pet-roster-portrait" data-char={id} data-mood={mood}
        style={{ width: `${size}px`, height: `${size}px` }}>
        <img class="oasis-pet-layer photo roster-joi" src={artUri} alt="" width={size} height={size} draggable={false} />
      </span>
    );
  }

  if (layers) {
    const talking = Boolean(!rosterClean && speech?.active);
    const amp = talking ? speech!.amplitude : 0;
    const variant = stageVariant(id, poseKey);
    const talkReady = Boolean(talking && showTalk && talkArtUri && morph === 'none' && !liveSheet);
    const blinkReady = Boolean(!rosterClean && showBlink && blinkArtUri && morph === 'none' && !liveSheet);
    return (
      <span class="oasis-pet-composite" data-char={id} data-mood={mood} data-pose={poseKey || undefined} data-morph={morph}
        data-talk={talking ? '1' : '0'} data-atlas={liveSheet ? '1' : undefined}
        style={{ width: `${size}px`, height: `${size}px`, '--talk-amp': amp.toFixed(3) }}>
        {surpriseHalo && <span class="oasis-pet-prism-halo" aria-hidden="true" />}
        <img class="oasis-pet-layer back" src={layers.backUri} alt="" width={size} height={size} draggable={false} />
        {liveSheet ? (
          <SpriteSheetLayer sheet={liveSheet} frozen={rosterClean} onBroken={setBrokenUrl} />
        ) : (
          <>
            {morph === 'fade' && prevArtUri && (
              <img key="out" class="oasis-pet-layer photo morph-out" src={prevArtUri} alt="" width={size} height={size} draggable={false} />
            )}
            {artUri && (
              <img key="cur"
                class={`oasis-pet-layer photo${morph !== 'none' ? ' morph-in' : ''}`}
                style={talkReady || blinkReady ? { opacity: 0 } : undefined}
                crossOrigin={artUri.startsWith('data:') ? undefined : 'anonymous'}
                src={artUri} alt="" width={size} height={size} draggable={false} />
            )}
            {!rosterClean && blinkArtUri && morph === 'none' && (
              <img class="oasis-pet-layer photo blink"
                crossOrigin={blinkArtUri.startsWith('data:') ? undefined : 'anonymous'}
                src={blinkArtUri} alt="" width={size} height={size} draggable={false}
                style={{ opacity: blinkReady ? 1 : 0, ...(blinkReady && talkReady ? { clipPath: `inset(0 0 ${((1 - eyeSplitRatio(id, variant)) * 100).toFixed(1)}% 0)`, zIndex: 2 } : {}) }} />
            )}
            {!rosterClean && talkArtUri && morph === 'none' && (
              <img class="oasis-pet-layer photo talk"
                crossOrigin={talkArtUri.startsWith('data:') ? undefined : 'anonymous'}
                src={talkArtUri} alt="" width={size} height={size} draggable={false}
                style={{ opacity: talkReady ? 1 : 0, ...(blinkReady && talkReady ? { clipPath: `inset(${(eyeSplitRatio(id, variant) * 100).toFixed(1)}% 0 0 0)` } : {}) }} />
            )}
            {!rosterClean && artUri && motion && mood !== 'sleep' && (
              <PetStageRig id={id} size={size} input={motion} blink={blinkReady} talk={talkReady} active={morph === 'none'} variant={variant} />
            )}
          </>
        )}
        {talking && id === 'rocky' && <span class="oasis-pet-voice-ring rocky" aria-hidden="true" />}
        {talking && id === 'tars' && (
          <span class="oasis-pet-voice-eq" aria-hidden="true">
            {speech!.eqBars.map((v, i) => <span key={i} style={{ transform: `scaleY(${v.toFixed(2)})` }} />)}
          </span>
        )}
        <img class="oasis-pet-layer front" src={layers.frontUri} alt="" width={size} height={size} draggable={false} />
        {(dizzyActive || (mood === 'error' && id !== 'joi')) && !rosterClean && (
          <span class="oasis-pet-dizzy-halo" aria-hidden="true"><span>✦</span><span>★</span></span>
        )}
        {treatActive && <span class="oasis-pet-treat" aria-hidden="true">{TREAT_GLYPHS[id]}</span>}
        {!rosterClean && activeTrick === 'tars-dial' && (
          <span class="oasis-pet-tars-dial" data-high={tarsHumorPct >= 90 ? '1' : '0'} aria-hidden="true">
            {TARS_GAUGE_STEPS.map((step) => (
              <span key={step} class="oasis-pet-tars-seg" data-lit={tarsHumorPct > 0 && step <= tarsHumorPct ? '1' : '0'} />
            ))}
            <span class="oasis-pet-tars-cue" />
          </span>
        )}
        {!rosterClean && (activeTrick === 'rocky-challenge' || activeTrick === 'rocky-bump') && (
          <span class={`oasis-pet-rocky-ring${activeTrick === 'rocky-bump' ? ' success' : ''}`} aria-hidden="true" />
        )}
        {!rosterClean && activeTrick === 'joi-rain' && <span class="oasis-pet-rain-curtain" aria-hidden="true" />}
        {!rosterClean && activeTrick === 'ai-claude-audit' && <span class="oasis-pet-ai-fx claude" aria-hidden="true" />}
        {!rosterClean && activeTrick === 'ai-gemini-prism' && <span class="oasis-pet-ai-fx gemini" aria-hidden="true" />}
        {!rosterClean && activeTrick === 'ai-chatgpt-plan' && <span class="oasis-pet-ai-fx chatgpt" aria-hidden="true" />}
        {!rosterClean && activeTrick === 'ai-grok-roast' && <span class="oasis-pet-ai-fx grok" aria-hidden="true" />}
        {particles && particles.length > 0 && (
          <span class="oasis-pet-fx-layer" aria-hidden="true">
            {particles.map((p) => (
              <span key={p.id} class="oasis-pet-fx-p" data-tone={p.tone}
                style={{
                  left: `${p.xPct}%`, top: `${p.yPct}%`,
                  '--fx-dx': `${p.dx}px`, '--fx-dy': `${p.dy}px`, '--fx-s': String(p.scale),
                }}>
                {p.glyph}
              </span>
            ))}
          </span>
        )}
      </span>
    );
  }

  return <img src={fallbackUri} alt="" width={size} height={size} draggable={false} />;
}
