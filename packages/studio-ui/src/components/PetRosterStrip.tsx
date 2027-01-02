import { useEffect, useState } from 'preact/hooks';
import { toZhTw } from '@agy-oasis/i18n/studio';
import type { DesktopPetCharacter } from '@agy-oasis/protocol/browser';
import {
  AI_COMPANION_IDS,
  CLASSIC_COMPANION_IDS,
  VECTOR_COMPANION_META,
  type VectorCompanionId,
} from '@agy-oasis/sensory-engine';
import type { TranslatorFn } from '../App.js';
import type { StudioCustomPetEntry } from '../types.js';
import { resolveSidecarUrl } from '../sidecar-url.js';
import { useStudioApi } from '../studio-context.js';
import { isDirectSidecarHttp, PET_CHAR_KEYS } from './pet-card-helpers.js';
import { formatSourceFormatLabel } from './pet-quips-studio.js';
import { PetSpecimenVisual } from './PetSpecimenVisual.js';

export interface PetRosterStripProps {
  selectedCharacter: DesktopPetCharacter;
  activeStagePack: string | null | undefined;
  isDark: boolean;
  isZh: boolean;
  locale?: string;
  petArt?: Readonly<Record<string, string>>;
  customPets?: readonly StudioCustomPetEntry[];
  customResolvedArt?: Readonly<Record<string, { atlas?: string; preview?: string }>>;
  subFor: (id: VectorCompanionId) => string;
  onSelect: (character: DesktopPetCharacter) => void;
  onDeleteCustom?: (id: string) => void;
  t: TranslatorFn;
}

export function PetRosterStrip({
  selectedCharacter, activeStagePack, isDark, isZh, locale = isZh ? 'zh-CN' : 'en',
  petArt, customPets, customResolvedArt, subFor, onSelect, onDeleteCustom, t,
}: PetRosterStripProps) {
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const directHttp = isDirectSidecarHttp(useStudioApi());
  useEffect(() => { setConfirmDelId(null); }, [selectedCharacter]);
  const fmtZh = (s: string) => (locale === 'zh-TW' ? toZhTw(s) : s);
  const renderCard = (id: VectorCompanionId) => {
    const meta = VECTOR_COMPANION_META[id];
    const selected = selectedCharacter === id;
    const mountedOnStage = activeStagePack === `vector:${id}`;
    const label = PET_CHAR_KEYS[id] ? t(PET_CHAR_KEYS[id]!) : (isZh ? fmtZh(meta.zhName) : meta.name);
    return (
      <button key={id} type="button" class="oasis-preset-card oasis-pet-choice"
        data-active={String(selected)} data-staged={mountedOnStage ? '1' : '0'}
        aria-pressed={selected} style={{ '--pet-accent': meta.accentHex }}
        onClick={() => { setConfirmDelId(null); onSelect(id); }}>
        {mountedOnStage && <span class="oasis-pet-stage-tag">{isZh ? fmtZh('舞台') : 'Stage'}</span>}
        <span class="oasis-pet-medallion">
          <PetSpecimenVisual id={id} mood="idle" isDark={isDark} size={64} artUri={petArt?.[id]} rosterClean />
        </span>
        <span class="oasis-pet-name">{label}</span>
        <span class="oasis-pet-sub">{subFor(id)}</span>
      </button>
    );
  };
  return (
    <div class="oasis-pet-roster" role="group" aria-label={t('oasis.pet.title')}>
      <span class="oasis-pet-group-label">{isZh ? fmtZh(`经典伴侣 · ${CLASSIC_COMPANION_IDS.length}`) : `Classic · ${CLASSIC_COMPANION_IDS.length}`}</span>
      {CLASSIC_COMPANION_IDS.map(renderCard)}
      <span class="oasis-pet-group-label">{isZh ? fmtZh(`AI 拟人 · ${AI_COMPANION_IDS.length}`) : `AI Personas · ${AI_COMPANION_IDS.length}`}</span>
      <div class="oasis-pet-roster-ai">{AI_COMPANION_IDS.map(renderCard)}</div>
      {Boolean(customPets?.length) && (
        <span class="oasis-pet-group-label">{isZh ? fmtZh(`自定义 · ${customPets!.length}`) : `Custom · ${customPets!.length}`}</span>
      )}
      {(customPets ?? []).map((entry) => {
        const selected = selectedCharacter === entry.characterId;
        const label = (isZh && entry.zhName) ? fmtZh(entry.zhName) : entry.name;
        const resolved = customResolvedArt?.[entry.characterId];
        const hasDedicatedPreview = entry.previewUrl !== entry.atlasUrl && entry.previewUrl.includes('/preview.');
        const resolvedAtlas = resolved?.atlas ?? (directHttp || entry.atlasUrl.startsWith('data:') ? resolveSidecarUrl(entry.atlasUrl) : '');
        const resolvedPreview = resolved?.preview ?? (hasDedicatedPreview ? (directHttp || entry.previewUrl.startsWith('data:') ? resolveSidecarUrl(entry.previewUrl) : undefined) : resolvedAtlas || undefined);
        const previewSheet = resolvedAtlas ? {
          url: resolvedAtlas,
          cols: entry.cols,
          rows: entry.rows,
          row: entry.states.idle?.row ?? 0,
          startCol: entry.states.idle?.startCol ?? 0,
          flipX: entry.states.idle?.flipX,
          frames: 1,
          fps: 1,
          frameWidth: entry.frameWidth,
          frameHeight: entry.frameHeight,
          loop: 'loop' as const,
          blendMode: entry.blendMode,
        } : null;
        return (
          <div key={entry.characterId} class="oasis-pet-custom">
            <button type="button" class="oasis-preset-card oasis-pet-choice"
              data-active={String(selected)} aria-pressed={selected}
              onClick={() => { setConfirmDelId(null); onSelect(entry.characterId); }}>
              <span class="oasis-pet-medallion">
                <PetSpecimenVisual id="pup" mood="idle" isDark={isDark} size={64}
                  artUri={resolvedPreview} spriteSheet={hasDedicatedPreview && resolved?.preview !== undefined ? null : (hasDedicatedPreview && !resolved ? null : previewSheet)} rosterClean />
              </span>
              <span class="oasis-pet-name" title={label}>{label}</span>
              <span class="oasis-pet-sub">{`${entry.cols}×${entry.rows} · ${formatSourceFormatLabel(entry.sourceFormat, locale)}`}</span>
            </button>
            {onDeleteCustom && (
              <button type="button" class="oasis-pet-custom-del"
                data-confirm={confirmDelId === entry.id ? '1' : undefined}
                aria-label={confirmDelId === entry.id ? t('oasis.action.confirmDelete', 'Confirm Delete') : (isZh ? fmtZh(`移除 ${label}`) : `Remove ${label}`)}
                onBlur={() => setConfirmDelId((cur) => (cur === entry.id ? null : cur))}
                onClick={() => {
                  if (confirmDelId !== entry.id) { setConfirmDelId(entry.id); return; }
                  setConfirmDelId(null);
                  onDeleteCustom(entry.id);
                }}>
                {confirmDelId === entry.id ? '✓' : '×'}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
