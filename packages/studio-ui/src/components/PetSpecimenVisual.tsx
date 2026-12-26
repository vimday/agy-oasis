import {
  renderVectorCompanionDataUri,
  renderVectorCompanionPhotoLayers,
  type PetSpeechFrame,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { StudioPetSpriteSheet } from '../types.js';
import type { PetFxParticle } from './pet-living-fx.js';
import type { StudioPetTrickKind } from './pet-tricks-studio.js';
import { stageVariant, type StageMotionInput } from './pet-stage-motion.js';
import { PetStageRig } from './PetStageRig.js';

const TREAT_GLYPHS: Readonly<Record<VectorCompanionId, string>> = { pup: '🦴', golden: '🎾', whale: '🍚', rocky: '◆', joi: '✦', tars: '◈' };
const TARS_GAUGE_STEPS = [0, 60, 75, 90, 100] as const;

function SpriteSheetLayer({ sheet, frozen, onBroken }: { sheet: StudioPetSpriteSheet; frozen: boolean; onBroken?: () => void }) {
  const [step, setStep] = useState(0);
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
    if (!onBroken || typeof Image === 'undefined' || !sheet.url) return;
    let alive = true;
    const probe = new Image();
    probe.onerror = () => { if (alive) onBroken(); };
    probe.src = sheet.url;
    return () => { alive = false; probe.onerror = null; };
  }, [sheet.url, onBroken]);
  useEffect(() => {
    setStep(0);
    if (frozen || reduced || sheet.frames <= 1) return;
    const ms = Math.max(45, Math.round(1000 / Math.max(1, sheet.fps)));
    let iv: ReturnType<typeof setInterval> | null = null;
    const stop = () => { if (iv !== null) { clearInterval(iv); iv = null; } };
    const start = () => {
      if (iv !== null || (typeof document !== 'undefined' && document.hidden)) return;
      iv = setInterval(() => {
        setStep((n) => {
          if (sheet.loop === 'oneshot') {
            const next = Math.min(sheet.frames - 1, n + 1);
            if (next >= sheet.frames - 1) stop();
            return next;
          }
          return n + 1;
        });
      }, ms);
    };
    const onVis = () => { if (document.hidden) stop(); else start(); };
    start();
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    return () => { stop(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis); };
  }, [frozen, reduced, sheet.url, sheet.row, sheet.startCol, sheet.frames, sheet.fps, sheet.loop]);

  const col = useMemo(() => {
    const start = Math.max(0, Math.min(sheet.cols - 1, sheet.startCol ?? 0));
    if (frozen || reduced || sheet.frames <= 1) return start;
    let offset = 0;
    if (sheet.loop === 'pingpong' && sheet.frames > 2) {
      const span = sheet.frames - 1, cycle = step % (span * 2);
      offset = cycle <= span ? cycle : span * 2 - cycle;
    } else {
      offset = sheet.loop === 'oneshot' ? Math.min(sheet.frames - 1, step) : step % sheet.frames;
    }
    return Math.min(sheet.cols - 1, start + offset);
  }, [frozen, reduced, sheet.cols, sheet.startCol, sheet.frames, sheet.loop, step]);

  const xPct = sheet.cols > 1 ? (col / (sheet.cols - 1)) * 100 : 0;
  const yPct = sheet.rows > 1 ? (sheet.row / (sheet.rows - 1)) * 100 : 0;
  const aspect = sheet.frameWidth && sheet.frameHeight && sheet.frameWidth !== sheet.frameHeight
    ? `${sheet.frameWidth} / ${sheet.frameHeight}` : undefined;
  return (
    <span
      class="oasis-pet-sheet"
      data-blend={sheet.blendMode}
      data-frame={col}
      aria-hidden="true"
      style={{
        ...(aspect ? { aspectRatio: aspect, margin: 'auto' } : {}),
        backgroundImage: `url("${sheet.url.replaceAll('"', '%22')}")`,
        backgroundSize: `${sheet.cols * 100}% ${sheet.rows * 100}%`,
        backgroundPosition: `${xPct.toFixed(4)}% ${yPct.toFixed(4)}%`,
      }}
    />
  );
}

export interface PetSpecimenVisualProps {
  id: VectorCompanionId;
  mood: VectorCompanionMood;
  isDark: boolean;
  size: number;
  artUri?: string;
  spriteSheet?: StudioPetSpriteSheet | null;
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
        <SpriteSheetLayer sheet={liveSheet} frozen onBroken={() => setBrokenUrl(liveSheet.url)} />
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
    const talkReady = Boolean(!variant && talking && showTalk && talkArtUri && morph === 'none' && !liveSheet);
    const blinkReady = Boolean(!variant && !rosterClean && showBlink && !talkReady && blinkArtUri && morph === 'none' && !liveSheet);
    return (
      <span class="oasis-pet-composite" data-char={id} data-mood={mood} data-pose={poseKey || undefined} data-morph={morph}
        data-talk={talking ? '1' : '0'} data-atlas={liveSheet ? '1' : undefined}
        style={{ width: `${size}px`, height: `${size}px`, '--talk-amp': amp.toFixed(3) }}>
        {surpriseHalo && <span class="oasis-pet-prism-halo" aria-hidden="true" />}
        <img class="oasis-pet-layer back" src={layers.backUri} alt="" width={size} height={size} draggable={false} />
        {liveSheet ? (
          <SpriteSheetLayer sheet={liveSheet} frozen={rosterClean} onBroken={() => setBrokenUrl(liveSheet.url)} />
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
                style={{ opacity: blinkReady ? 1 : 0 }} />
            )}
            {!rosterClean && talkArtUri && morph === 'none' && (
              <img class="oasis-pet-layer photo talk"
                crossOrigin={talkArtUri.startsWith('data:') ? undefined : 'anonymous'}
                src={talkArtUri} alt="" width={size} height={size} draggable={false}
                style={{ opacity: talkReady ? 1 : 0 }} />
            )}
            {!rosterClean && artUri && motion && mood !== 'sleep' && (
              <PetStageRig id={id} input={motion} blink={blinkReady} talk={talkReady} active={morph === 'none'} variant={variant} />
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
