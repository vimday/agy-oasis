import type { DesktopPetCharacter } from '@agy-oasis/protocol/browser';
import {
  VECTOR_COMPANION_IDS,
  VECTOR_COMPANION_META,
  type VectorCompanionId,
} from '@agy-oasis/sensory-engine';
import type { TranslatorFn } from '../App.js';
import type { StudioCustomPetEntry } from '../types.js';
import { PET_CHAR_KEYS } from './pet-card-helpers.js';
import { PetSpecimenVisual } from './PetSpecimenVisual.js';

export interface PetRosterStripProps {
  selectedCharacter: DesktopPetCharacter;
  activeStagePack: string | null | undefined;
  isDark: boolean;
  isZh: boolean;
  petArt?: Readonly<Record<string, string>>;
  customPets?: readonly StudioCustomPetEntry[];
  subFor: (id: VectorCompanionId) => string;
  onSelect: (character: DesktopPetCharacter) => void;
  onDeleteCustom?: (id: string) => void;
  t: TranslatorFn;
}

export function PetRosterStrip({
  selectedCharacter, activeStagePack, isDark, isZh, petArt, customPets, subFor, onSelect, onDeleteCustom, t,
}: PetRosterStripProps) {
  return (
    <div class="oasis-pet-roster" role="group" aria-label={t('oasis.pet.title')}>
      {VECTOR_COMPANION_IDS.map((id) => {
        const meta = VECTOR_COMPANION_META[id];
        const selected = selectedCharacter === id;
        const mountedOnStage = activeStagePack === `vector:${id}`;
        return (
          <button key={id} type="button" class="oasis-preset-card oasis-pet-choice"
            data-active={String(selected)} data-staged={mountedOnStage ? '1' : '0'}
            aria-pressed={selected} style={{ '--pet-accent': meta.accentHex }}
            onClick={() => onSelect(id)}>
            <PetSpecimenVisual id={id} mood="idle" isDark={isDark} size={64} artUri={petArt?.[id]} rosterClean />
            <span class="oasis-pet-name">{t(PET_CHAR_KEYS[id])}</span>
            <span class="oasis-pet-sub">{subFor(id)}</span>
          </button>
        );
      })}
      {(customPets ?? []).map((entry) => {
        const selected = selectedCharacter === entry.characterId;
        const label = (isZh && entry.zhName) ? entry.zhName : entry.name;
        const previewSheet = {
          url: entry.atlasUrl,
          cols: entry.cols,
          rows: entry.rows,
          row: entry.states.idle?.row ?? 0,
          frames: 1,
          fps: 1,
          loop: 'loop' as const,
          blendMode: entry.blendMode,
        };
        return (
          <div key={entry.characterId} class="oasis-preset-card oasis-pet-choice"
            data-active={String(selected)} role="button" tabIndex={0}
            aria-pressed={selected}
            onClick={() => onSelect(entry.characterId)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(entry.characterId); } }}>
            {onDeleteCustom && (
              <button type="button" class="oasis-pet-custom-del"
                aria-label={isZh ? `移除 ${label}` : `Remove ${label}`}
                onClick={(e) => { e.stopPropagation(); onDeleteCustom(entry.id); }}>
                ×
              </button>
            )}
            <span class="oasis-pet-custom-badge">{`${entry.cols}×${entry.rows}`}</span>
            <PetSpecimenVisual id="pup" mood="idle" isDark={isDark} size={64}
              artUri={entry.previewUrl} spriteSheet={entry.previewUrl.includes('/preview.') ? null : previewSheet} rosterClean />
            <span class="oasis-pet-name">{label}</span>
            <span class="oasis-pet-sub">{entry.sourceFormat}</span>
          </div>
        );
      })}
    </div>
  );
}
