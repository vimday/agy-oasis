import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { DesktopPetAnchor, DesktopPetConfig, DesktopPetSize } from '@agy-oasis/protocol/browser';
import {
  VECTOR_COMPANION_IDS,
  VECTOR_COMPANION_META,
  getVectorCompanionQuip,
  renderVectorCompanionDataUri,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget } from '../studio-context.js';
import type { EntityMode, StudioSnapshot } from '../types.js';

export interface DesktopPetCardProps {
  snapshot: StudioSnapshot;
  isDark: boolean;
  onSensoryChange: (patch: { entityMode?: EntityMode; activeEntityPackId?: string | null }) => void | Promise<void>;
  onPetChange: (patch: Partial<DesktopPetConfig>) => void | Promise<void>;
  t: TranslatorFn;
}

const DEFAULT_PET: DesktopPetConfig = {
  enabled: false, character: 'pup', size: 'md', anchor: 'bottomRight',
  x: null, y: null, alwaysOnTop: true, autoHideOnMirror: true,
  showSpeechBubble: true, clickSound: true,
};

const CHAR_KEYS: Readonly<Record<VectorCompanionId, OasisMessageKey>> = {
  pup: 'oasis.pet.pup', rocky: 'oasis.pet.rocky', joi: 'oasis.pet.joi',
};

const MOODS: readonly VectorCompanionMood[] = [
  'idle', 'working', 'reading', 'waiting', 'complete', 'error', 'sleep',
];

const SIZES: ReadonlyArray<{ id: DesktopPetSize; key: OasisMessageKey }> = [
  { id: 'sm', key: 'oasis.pet.sizeSm' }, { id: 'md', key: 'oasis.pet.sizeMd' }, { id: 'lg', key: 'oasis.pet.sizeLg' },
];

const ANCHORS: ReadonlyArray<{ id: Exclude<DesktopPetAnchor, 'custom'>; key: OasisMessageKey }> = [
  { id: 'bottomRight', key: 'oasis.pet.anchorBR' },
  { id: 'bottomLeft', key: 'oasis.pet.anchorBL' },
  { id: 'topRight', key: 'oasis.pet.anchorTR' },
];

const PET_SWITCHES: ReadonlyArray<readonly ['alwaysOnTop' | 'showSpeechBubble' | 'clickSound', OasisMessageKey]> = [
  ['alwaysOnTop', 'oasis.pet.alwaysOnTop'],
  ['showSpeechBubble', 'oasis.pet.speechBubble'],
  ['clickSound', 'oasis.pet.clickSound'],
];

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function moodLabel(mood: VectorCompanionMood, locale: string, t: TranslatorFn): string {
  if (mood === 'idle') return cap(t('oasis.status.idle'));
  if (mood === 'working') return cap(t('oasis.status.working'));
  if (mood === 'waiting') return cap(t('oasis.status.waiting'));
  if (mood === 'complete') return cap(t('oasis.session.doneSubagents'));
  if (mood === 'error') return cap(t('oasis.power.errorLabel'));
  if (mood === 'reading') {
    if (locale === 'zh-CN') return '阅读';
    if (locale === 'zh-TW') return '閱讀';
    return locale === 'ja' ? '読取' : locale === 'ko' ? '읽기' : 'Reading';
  }
  return locale === 'zh-CN' || locale === 'zh-TW' ? '休眠' : locale === 'ja' ? '休止' : locale === 'ko' ? '휴면' : 'Sleep';
}

export function DesktopPetCard({ snapshot, isDark, onSensoryChange, onPetChange, t }: DesktopPetCardProps) {
  const pet = snapshot.desktopPet ?? DEFAULT_PET;
  const available = snapshot.desktopPetAvailable !== false;
  const character: VectorCompanionId = pet.character ?? 'pup';
  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  const isZh = locale === 'zh-CN' || locale === 'zh-TW';

  const [previewMood, setPreviewMood] = useState<VectorCompanionMood>('idle');
  const [tapCount, setTapCount] = useState(0);
  const [hopping, setHopping] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(() => Boolean(available && pet.enabled));
  const hopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const focusRef = useRef<HTMLButtonElement>(null);

  useSearchTarget('oasis.pet.title', () => {
    focusRef.current?.focus?.({ preventScroll: true });
    cardRef.current?.scrollIntoView?.({ block: 'start' });
  });

  useEffect(() => () => { if (hopTimerRef.current) clearTimeout(hopTimerRef.current); }, []);
  useEffect(() => { if (available && pet.enabled) setOptionsOpen(true); }, [available, pet.enabled]);

  const activeMeta = VECTOR_COMPANION_META[character];
  const stageUri = useMemo(
    () => renderVectorCompanionDataUri(character, previewMood, isDark, activeMeta.accentHex),
    [character, previewMood, isDark, activeMeta.accentHex],
  );
  const roster = useMemo(
    () => VECTOR_COMPANION_IDS.map((id) => {
      const meta = VECTOR_COMPANION_META[id];
      return { id, meta, uri: renderVectorCompanionDataUri(id, 'idle', isDark, meta.accentHex) };
    }),
    [isDark],
  );
  const quip = getVectorCompanionQuip(character, previewMood, locale, tapCount);
  const stageTargetId = `vector:${character}`;
  const entityMode = snapshot.sensory?.entityMode ?? 'off';
  const onStage = (entityMode === 'companion' || entityMode === 'hybrid')
    && snapshot.sensory?.activeEntityPackId === stageTargetId;

  const handlePoke = () => {
    setTapCount((n) => n + 1);
    setHopping(false);
    if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
    hopTimerRef.current = setTimeout(() => {
      setHopping(true);
      hopTimerRef.current = setTimeout(() => { hopTimerRef.current = null; setHopping(false); }, 420);
    }, 16);
  };

  return (
    <section ref={cardRef} class="oasis-card oasis-pet-card" data-character={character}>
      <div class="oasis-card-head">
        <h3>{t('oasis.pet.title')}</h3>
        <label class="oasis-switch oasis-pet-float-toggle">
          <input type="checkbox" role="switch" checked={Boolean(available && pet.enabled)} disabled={!available}
            aria-label={t('oasis.pet.float')}
            onChange={(e) => {
              const next = e.currentTarget.checked;
              if (next) setOptionsOpen(true);
              void onPetChange({ enabled: next });
            }} />
          <span class="oasis-switch-track" aria-hidden="true" />
          <span>{t('oasis.pet.float')}</span>
        </label>
      </div>

      {!available && <p class="oasis-pet-hint">{t('oasis.pet.macOnlyHint')}</p>}

      <div class="oasis-pet-stage" style={{ '--pet-accent': activeMeta.accentHex }}>
        <div class="oasis-pet-quip" aria-live="polite">{quip}</div>
        <button ref={focusRef} type="button" class="oasis-pet-specimen" data-hop={hopping ? '1' : '0'}
          data-mood={previewMood} aria-label={t(CHAR_KEYS[character])} onClick={handlePoke}>
          <img src={stageUri} alt={t(CHAR_KEYS[character])} width={78} height={78} draggable={false} />
          <span class="oasis-pet-plinth" aria-hidden="true" />
        </button>
        <div class="oasis-pet-moods" role="group" aria-label={t('oasis.pet.title')}>
          {MOODS.map((mood) => (
            <button key={mood} type="button" data-active={String(previewMood === mood)} aria-pressed={previewMood === mood}
              onClick={() => { setPreviewMood(mood); setTapCount(0); }}>
              <span class="oasis-pet-dot" data-mood={mood} aria-hidden="true" />
              {moodLabel(mood, locale, t)}
            </button>
          ))}
        </div>
      </div>

      <div class="oasis-pet-roster" role="group" aria-label={t('oasis.pet.title')}>
        {roster.map(({ id, meta, uri }) => {
          const selected = character === id;
          return (
            <button key={id} type="button" class="oasis-preset-card oasis-pet-choice"
              data-active={String(selected)} aria-pressed={selected} style={{ '--pet-accent': meta.accentHex }}
              onClick={() => { setTapCount(0); void onPetChange({ character: id }); }}>
              <img src={uri} alt="" width={44} height={44} draggable={false} />
              <span class="oasis-pet-name">{t(CHAR_KEYS[id])}</span>
              <span class="oasis-pet-sub">{isZh ? meta.zhSubtitle : meta.subtitle}</span>
            </button>
          );
        })}
      </div>

      <div class="oasis-pet-sync">
        <span class="oasis-pet-sync-meta">
          <strong>{t(CHAR_KEYS[character])}</strong>
          <span>{isZh ? activeMeta.zhSubtitle : activeMeta.subtitle}</span>
        </span>
        <button type="button" class={onStage ? 'oasis-btn sm ok' : 'oasis-btn sm primary'}
          aria-pressed={onStage} data-active={String(onStage)}
          onClick={() => { if (!onStage) void onSensoryChange({ entityMode: 'companion', activeEntityPackId: stageTargetId }); }}>
          {onStage && (
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8.5 3.2 3.2L13 4.5" /></svg>
          )}
          {t(onStage ? 'oasis.pet.inAppActive' : 'oasis.pet.inApp')}
        </button>
      </div>

      {available && (
        <details class="oasis-stage-options oasis-pet-options" open={optionsOpen}
          onToggle={(e) => setOptionsOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>{t('oasis.pet.float')}</summary>
          <div class="oasis-col oasis-pet-controls">
            <div class="oasis-pet-controls-grid">
              <div class="oasis-pet-field">
                <span class="oasis-field-label">{t('oasis.pet.size')}</span>
                <div class="oasis-seg" role="group" aria-label={t('oasis.pet.size')}>
                  {SIZES.map((item) => (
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
                  {ANCHORS.map((item) => (
                    <button key={item.id} type="button" data-active={String(pet.anchor === item.id)}
                      aria-pressed={pet.anchor === item.id}
                      onClick={() => void onPetChange({ anchor: item.id, x: null, y: null })}>
                      {t(item.key)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div class="oasis-row oasis-stage-switches">
              {PET_SWITCHES.map(([field, label]) => (
                <label key={field} class="oasis-switch">
                  <input type="checkbox" role="switch" checked={Boolean(pet[field])}
                    onChange={(e) => void onPetChange({ [field]: e.currentTarget.checked })} />
                  <span class="oasis-switch-track" aria-hidden="true" />
                  <span>{t(label)}</span>
                </label>
              ))}
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
