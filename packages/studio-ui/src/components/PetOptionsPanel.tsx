import type { DesktopPetConfig } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { PET_ANCHORS, PET_SIZES, PET_SWITCHES } from './pet-card-helpers.js';
import { getV24Copy } from './v24-labels.js';

export interface PetOptionsPanelProps {
  pet: DesktopPetConfig;
  locale?: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  onPetChange: (patch: Partial<DesktopPetConfig>) => void | Promise<void>;
  t: TranslatorFn;
}

export function PetOptionsPanel({ pet, locale, open, onToggle, onPetChange, t }: PetOptionsPanelProps) {
  const copy = getV24Copy(locale);
  const currentTemp = pet.temperament ?? 'calm';
  return (
    <details class="oasis-stage-options oasis-pet-options" open={open}
      onToggle={(e) => onToggle((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>{`${t('oasis.pet.size')} · ${t('oasis.pet.anchor')} · ${copy.temperamentLabel}`}</summary>
      <div class="oasis-col oasis-pet-controls">
        <div class="oasis-pet-controls-grid">
          <div class="oasis-pet-field">
            <span class="oasis-field-label">{t('oasis.pet.size')}</span>
            <div class="oasis-seg" role="group" aria-label={t('oasis.pet.size')}>
              {PET_SIZES.map((item) => (
                <button key={item.id} type="button" data-active={String(pet.size === item.id)}
                  aria-pressed={pet.size === item.id} onClick={() => void onPetChange({ size: item.id })}>
                  {t(item.key)}
                </button>
              ))}
            </div>
          </div>
          <div class="oasis-pet-field">
            <span class="oasis-field-label">{t('oasis.pet.anchor')}</span>
            <div class="oasis-seg" role="group" aria-label={t('oasis.pet.anchor')}>
              {PET_ANCHORS.map((item) => (
                <button key={item.id} type="button" data-active={String(pet.anchor === item.id)}
                  aria-pressed={pet.anchor === item.id}
                  onClick={() => void onPetChange({ anchor: item.id, x: null, y: null })}>
                  {t(item.key)}
                </button>
              ))}
            </div>
          </div>
          <div class="oasis-pet-field">
            <span class="oasis-field-label">{copy.temperamentLabel}</span>
            <div class="oasis-seg" role="group" aria-label={copy.temperamentLabel}>
              {copy.temperaments.map((item) => (
                <button key={item.id} type="button" data-temperament={item.id} data-active={String(currentTemp === item.id)}
                  aria-pressed={currentTemp === item.id} onClick={() => void onPetChange({ temperament: item.id })}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div class="oasis-row oasis-stage-switches">
          {PET_SWITCHES.map(([field, label]) => {
            const disabled = field === 'marketPriceOnly' && !pet.showMarketTicker;
            return (
              <label key={field} class="oasis-switch" data-disabled={disabled ? '1' : '0'}>
                <input type="checkbox" role="switch" checked={Boolean(pet[field])} disabled={disabled}
                  onChange={(e) => void onPetChange({ [field]: e.currentTarget.checked })} />
                <span class="oasis-switch-track" aria-hidden="true" />
                <span>{t(label)}</span>
              </label>
            );
          })}
        </div>
      </div>
    </details>
  );
}
