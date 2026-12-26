import type { TranslatorFn } from '../App.js';
import { PET_MOODS } from './pet-card-helpers.js';
import { formatPetMoodLabel } from './pet-quips-studio.js';
import type { usePetPreview } from './pet-preview.js';

interface Props {
  preview: ReturnType<typeof usePetPreview>;
  locale: string;
  t: TranslatorFn;
  reset: () => void;
}

const FOLLOW_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '跟随系统', 'zh-TW': '跟隨系統', en: 'Follow system',
  ja: 'システム連動', ko: '시스템 따르기', fr: 'Suivre le système',
  de: 'System folgen', es: 'Seguir sistema', 'pt-BR': 'Seguir sistema',
  ru: 'Как в системе', vi: 'Theo hệ thống', tr: 'Sistemi izle', th: 'ตามระบบ',
};

export function PetMoodPicker({ preview, locale, t, reset }: Props) {
  const automatic = FOLLOW_LABELS[locale] ?? FOLLOW_LABELS.en;
  return <div class="oasis-pet-preview-controls">
    <button type="button" class="oasis-pet-follow" aria-pressed={preview.follow} disabled={!!preview.wake}
      onClick={() => { reset(); preview.toggle(); }}>
      {automatic}
      {preview.follow && <span aria-live="polite">{' · ' + formatPetMoodLabel(preview.live, locale, t)}</span>}
    </button>
    <div class="oasis-pet-moods" role="group" aria-label={t('oasis.mode.details')}>
      {PET_MOODS.map(mood => (
        <button key={mood} type="button" data-active={String(preview.mood === mood)} aria-pressed={preview.mood === mood}
          disabled={!!preview.wake} onClick={() => { reset(); preview.select(mood); }}>
          <span class="oasis-pet-dot" data-mood={mood} aria-hidden="true" />
          {formatPetMoodLabel(mood, locale, t)}
        </button>
      ))}
    </div>
  </div>;
}
