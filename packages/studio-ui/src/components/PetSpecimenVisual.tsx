import {
  renderVectorCompanionDataUri,
  renderVectorCompanionPhotoLayers,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import { useMemo } from 'preact/hooks';
import type { PetFxParticle } from './pet-living-fx.js';

const TREAT_GLYPHS: Readonly<Record<VectorCompanionId, string>> = { pup: '🦴', golden: '🎾', whale: '🍚', rocky: '◆', joi: '✦', tars: '◈' };

export interface PetSpecimenVisualProps {
  id: VectorCompanionId;
  mood: VectorCompanionMood;
  isDark: boolean;
  size: number;
  artUri?: string;
  prevArtUri?: string;
  morph?: 'none' | 'scan' | 'pop';
  morphKey?: number;
  phase?: number;
  rosterClean?: boolean;
  poseKey?: string;
  particles?: readonly PetFxParticle[];
  surpriseHalo?: boolean;
  treatActive?: boolean;
}

export function PetSpecimenVisual({
  id, mood, isDark, size, artUri, prevArtUri,
  morph = 'none', morphKey = 0, phase = 0,
  rosterClean = false, poseKey, particles, surpriseHalo = false, treatActive = false,
}: PetSpecimenVisualProps) {
  const skipJoiPuck = rosterClean && id === 'joi' && Boolean(artUri);
  const layers = useMemo(
    () => (skipJoiPuck ? null : (artUri || (id === 'joi' && mood === 'sleep') ? renderVectorCompanionPhotoLayers(id, mood, isDark, phase) : null)),
    [skipJoiPuck, id, mood, isDark, phase, artUri],
  );
  const fallbackUri = useMemo(
    () => (layers || skipJoiPuck ? '' : renderVectorCompanionDataUri(id, mood, isDark, undefined, phase)),
    [layers, skipJoiPuck, id, mood, isDark, phase],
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
    return (
      <span class="oasis-pet-composite" data-char={id} data-mood={mood} data-pose={poseKey || undefined} data-morph={morph}
        style={{ width: `${size}px`, height: `${size}px` }}>
        {surpriseHalo && <span class="oasis-pet-prism-halo" aria-hidden="true" />}
        {id === 'joi' && surpriseHalo && <span class="oasis-pet-ripple" aria-hidden="true" />}
        <img class="oasis-pet-layer back" src={layers.backUri} alt="" width={size} height={size} draggable={false} />
        {morph === 'scan' && prevArtUri && (
          <img key={`out-${morphKey}`} class="oasis-pet-layer photo morph-out" src={prevArtUri} alt="" width={size} height={size} draggable={false} />
        )}
        {artUri && (
          <img key={morph !== 'none' ? `in-${morphKey}` : 'cur'}
            class={`oasis-pet-layer photo${morph !== 'none' ? ' morph-in' : ''}`}
            src={artUri} alt="" width={size} height={size} draggable={false} />
        )}
        {id === 'joi' && mood !== 'sleep' && <span class="oasis-pet-holo-fx" aria-hidden="true" />}
        {morph === 'scan' && <span key={`beam-${morphKey}`} class="oasis-pet-scanbeam" aria-hidden="true" />}
        <img class="oasis-pet-layer front" src={layers.frontUri} alt="" width={size} height={size} draggable={false} />
        {mood === 'error' && !rosterClean && (
          <span class="oasis-pet-dizzy-halo" aria-hidden="true"><span>✦</span><span>★</span></span>
        )}
        {treatActive && <span class="oasis-pet-treat" aria-hidden="true">{TREAT_GLYPHS[id]}</span>}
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
