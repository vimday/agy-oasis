import {
  renderVectorCompanionDataUri,
  renderVectorCompanionPhotoLayers,
  type PetSpeechFrame,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import { useMemo } from 'preact/hooks';
import type { PetFxParticle } from './pet-living-fx.js';
import type { StudioPetTrickKind } from './pet-tricks-studio.js';

const TREAT_GLYPHS: Readonly<Record<VectorCompanionId, string>> = { pup: '🦴', golden: '🎾', whale: '🍚', rocky: '◆', joi: '✦', tars: '◈' };
const TARS_GAUGE_STEPS = [0, 60, 75, 90, 100] as const;

export interface PetSpecimenVisualProps {
  id: VectorCompanionId;
  mood: VectorCompanionMood;
  isDark: boolean;
  size: number;
  artUri?: string;
  talkArtUri?: string;
  showTalk?: boolean;
  speech?: PetSpeechFrame;
  prevArtUri?: string;
  morph?: 'none' | 'scan' | 'pop';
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
  id, mood, isDark, size, artUri, talkArtUri, showTalk = false, speech, prevArtUri,
  morph = 'none', morphKey = 0, phase = 0,
  rosterClean = false, poseKey, particles, surpriseHalo = false, treatActive = false,
  activeTrick = 'none', tarsHumorPct = 75,
}: PetSpecimenVisualProps) {
  const skipJoiPuck = rosterClean && id === 'joi' && Boolean(artUri);
  const effPhase = mood === 'working' && (id === 'pup' || id === 'golden') ? phase : 0;
  const layers = useMemo(
    () => (skipJoiPuck ? null : (artUri || (id === 'joi' && mood === 'sleep') ? renderVectorCompanionPhotoLayers(id, mood, isDark, effPhase) : null)),
    [skipJoiPuck, id, mood, isDark, effPhase, artUri],
  );
  const fallbackUri = useMemo(
    () => (layers || skipJoiPuck ? '' : renderVectorCompanionDataUri(id, mood, isDark, undefined, effPhase)),
    [layers, skipJoiPuck, id, mood, isDark, effPhase],
  );

  if (skipJoiPuck && artUri) {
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
    const talkReady = Boolean(talking && showTalk && talkArtUri && morph === 'none');
    return (
      <span class="oasis-pet-composite" data-char={id} data-mood={mood} data-pose={poseKey || undefined} data-morph={morph}
        data-talk={talking ? '1' : '0'}
        style={{ width: `${size}px`, height: `${size}px`, '--talk-amp': amp.toFixed(3) }}>
        {surpriseHalo && <span class="oasis-pet-prism-halo" aria-hidden="true" />}
        {id === 'joi' && surpriseHalo && <span class="oasis-pet-ripple" aria-hidden="true" />}
        <img class="oasis-pet-layer back" src={layers.backUri} alt="" width={size} height={size} draggable={false} />
        {morph === 'scan' && prevArtUri && (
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
        {id === 'joi' && mood !== 'sleep' && <span class="oasis-pet-holo-fx" aria-hidden="true" />}
        {talking && id === 'joi' && <span class="oasis-pet-voice-ring joi" aria-hidden="true" />}
        {talking && id === 'rocky' && <span class="oasis-pet-voice-ring rocky" aria-hidden="true" />}
        {talking && id === 'tars' && (
          <span class="oasis-pet-voice-eq" aria-hidden="true">
            {speech!.eqBars.map((v, i) => <span key={i} style={{ transform: `scaleY(${v.toFixed(2)})` }} />)}
          </span>
        )}
        {morph === 'scan' && <span key={`beam-${morphKey}`} class="oasis-pet-scanbeam" aria-hidden="true" />}
        <img class="oasis-pet-layer front" src={layers.frontUri} alt="" width={size} height={size} draggable={false} />
        {mood === 'error' && !rosterClean && (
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
