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

const TREAT_GLYPHS: Readonly<Record<VectorCompanionId, string>> = { pup: '🦴', golden: '🎾', whale: '🍚', rocky: '◆', joi: '✦', tars: '◈' };
const TARS_GAUGE_STEPS = [0, 60, 75, 90, 100] as const;

function SpriteSheetLayer({ sheet, frozen }: { sheet: StudioPetSpriteSheet; frozen: boolean }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    setStep(0);
    if (frozen || sheet.frames <= 1) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ms = Math.max(45, Math.round(1000 / Math.max(1, sheet.fps)));
    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setStep((n) => (sheet.loop === 'oneshot' ? Math.min(sheet.frames - 1, n + 1) : n + 1));
    }, ms);
    return () => clearInterval(iv);
  }, [frozen, sheet.url, sheet.row, sheet.frames, sheet.fps, sheet.loop]);

  const col = useMemo(() => {
    if (frozen || sheet.frames <= 1) return 0;
    if (sheet.loop === 'pingpong' && sheet.frames > 2) {
      const span = sheet.frames - 1;
      const cycle = step % (span * 2);
      return cycle <= span ? cycle : span * 2 - cycle;
    }
    return sheet.loop === 'oneshot' ? Math.min(sheet.frames - 1, step) : step % sheet.frames;
  }, [frozen, sheet.frames, sheet.loop, step]);

  const xPct = sheet.cols > 1 ? (col / (sheet.cols - 1)) * 100 : 0;
  const yPct = sheet.rows > 1 ? (sheet.row / (sheet.rows - 1)) * 100 : 0;
  return (
    <span
      class="oasis-pet-sheet"
      data-blend={sheet.blendMode}
      data-frame={col}
      aria-hidden="true"
      style={{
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
  talkArtUri?: string;
  showTalk?: boolean;
  speech?: PetSpeechFrame;
  prevArtUri?: string;
  morph?: 'none' | 'fade' | 'pop';
  morphKey?: number;
  phase?: number;
  rosterClean?: boolean;
  poseKey?: string;
  particles?: readonly PetFxParticle[];
  surpriseHalo?: boolean;
  treatActive?: boolean;
  activeTrick?: StudioPetTrickKind;
  tarsHumorPct?: number;
}

export function PetSpecimenVisual({
  id, mood, isDark, size, artUri, spriteSheet, talkArtUri, showTalk = false, speech, prevArtUri,
  morph = 'none', morphKey = 0, phase = 0,
  rosterClean = false, poseKey, particles, surpriseHalo = false, treatActive = false,
  activeTrick = 'none', tarsHumorPct = 75,
}: PetSpecimenVisualProps) {
  const isJoiRosterPortrait = rosterClean && id === 'joi' && Boolean(artUri) && !spriteSheet;
  const effPhase = mood === 'working' && (id === 'pup' || id === 'golden') ? phase : 0;
  const layers = useMemo(
    () => (isJoiRosterPortrait ? null : ((artUri || spriteSheet) ? renderVectorCompanionPhotoLayers(id, mood, isDark, effPhase) : null)),
    [isJoiRosterPortrait, id, mood, isDark, effPhase, artUri, spriteSheet],
  );
  const fallbackUri = useMemo(
    () => (layers || isJoiRosterPortrait ? '' : renderVectorCompanionDataUri(id, mood, isDark, undefined, effPhase)),
    [layers, isJoiRosterPortrait, id, mood, isDark, effPhase],
  );

  if (rosterClean && spriteSheet) {
    return (
      <span class="oasis-pet-composite" data-char={id} data-mood={mood}
        style={{ width: `${size}px`, height: `${size}px` }}>
        <SpriteSheetLayer sheet={spriteSheet} frozen />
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
    const talkReady = Boolean(talking && showTalk && talkArtUri && morph === 'none' && !spriteSheet);
    return (
      <span class="oasis-pet-composite" data-char={id} data-mood={mood} data-pose={poseKey || undefined} data-morph={morph}
        data-talk={talking ? '1' : '0'}
        style={{ width: `${size}px`, height: `${size}px`, '--talk-amp': amp.toFixed(3) }}>
        {surpriseHalo && <span class="oasis-pet-prism-halo" aria-hidden="true" />}
        <img class="oasis-pet-layer back" src={layers.backUri} alt="" width={size} height={size} draggable={false} />
        {spriteSheet ? (
          <SpriteSheetLayer sheet={spriteSheet} frozen={rosterClean} />
        ) : (
          <>
            {morph === 'fade' && prevArtUri && (
              <img key={`out-${morphKey}`} class="oasis-pet-layer photo morph-out" src={prevArtUri} alt="" width={size} height={size} draggable={false} />
            )}
            {artUri && (
              <img key="cur"
                class={`oasis-pet-layer photo${morph !== 'none' ? ' morph-in' : ''}`}
                style={talkReady ? { opacity: 0 } : undefined}
                src={artUri} alt="" width={size} height={size} draggable={false} />
            )}
            {!rosterClean && talkArtUri && morph === 'none' && (
              <img class="oasis-pet-layer photo talk" src={talkArtUri} alt="" width={size} height={size} draggable={false}
                style={{ opacity: talkReady ? 1 : 0 }} />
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
        {mood === 'error' && !rosterClean && id !== 'joi' && (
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
