import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { DesktopPetAnchor, DesktopPetConfig, DesktopPetSize } from '@agy-oasis/protocol/browser';
import {
  VECTOR_COMPANION_IDS,
  VECTOR_COMPANION_META,
  getVectorCompanionChime,
  getVectorCompanionComboQuip,
  getVectorCompanionEmote,
  getVectorCompanionQuip,
  renderVectorCompanionDataUri,
  renderVectorCompanionPhotoLayers,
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
  pup: 'oasis.pet.pup', golden: 'oasis.pet.golden', rocky: 'oasis.pet.rocky', joi: 'oasis.pet.joi',
};

const ZH_TW_SUBS: Readonly<Record<VectorCompanionId, string>> = {
  pup: '小白 · 官方畫風', golden: '小金毛 · 官方畫風', rocky: '挽救計畫·寫實石頭', joi: '銀翼殺手 2049',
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

const READING_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '阅读', 'zh-TW': '閱讀', ja: '読取', ko: '읽기', fr: 'Lecture', de: 'Lesen',
  es: 'Leyendo', ru: 'Чтение', 'pt-BR': 'Lendo', vi: 'Đọc', tr: 'Okuma', th: 'กำลังอ่าน',
};

const SLEEP_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '休眠', 'zh-TW': '休眠', ja: '休止', ko: '휴면', fr: 'Veille', de: 'Ruhe',
  es: 'Reposo', ru: 'Сон', 'pt-BR': 'Repouso', vi: 'Ngủ', tr: 'Uyku', th: 'พักผ่อน',
};

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function moodLabel(mood: VectorCompanionMood, locale: string, t: TranslatorFn): string {
  if (mood === 'idle') return cap(t('oasis.status.idle'));
  if (mood === 'working') return cap(t('oasis.status.working'));
  if (mood === 'waiting') return cap(t('oasis.status.waiting'));
  if (mood === 'complete') return cap(t('oasis.session.doneSubagents'));
  if (mood === 'error') return cap(t('oasis.power.errorLabel'));
  return mood === 'reading' ? (READING_LABELS[locale] ?? 'Reading') : (SLEEP_LABELS[locale] ?? 'Sleep');
}

let previewAudioCtx: AudioContext | null = null;
function playPreviewChime(id: VectorCompanionId, combo: boolean, volume: number): void {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    previewAudioCtx ??= new Ctx();
    if (previewAudioCtx.state === 'suspended') void previewAudioCtx.resume();
    const t0 = previewAudioCtx.currentTime + 0.01;
    const vol = Math.max(0.03, Math.min(0.14, volume * 0.16));
    for (const n of getVectorCompanionChime(id, combo)) {
      const osc = previewAudioCtx.createOscillator(), g = previewAudioCtx.createGain();
      const start = t0 + (n.delayMs ?? 0) / 1000, dur = (n.durationMs ?? 240) / 1000;
      osc.type = id === 'joi' ? 'sine' : 'triangle';
      osc.frequency.value = 440 * Math.pow(2, (n.midi - 69) / 12);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(vol * (n.vel ?? 0.5), start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(g); g.connect(previewAudioCtx.destination);
      osc.start(start); osc.stop(start + dur + 0.02);
    }
    setTimeout(() => { if (previewAudioCtx?.state === 'running') void previewAudioCtx.suspend().catch(() => {}); }, 650);
  } catch {}
}

function CompanionVisual({ id, mood, isDark, size, artUri, phase = 0 }: {
  id: VectorCompanionId; mood: VectorCompanionMood; isDark: boolean; size: number; artUri?: string; phase?: number;
}) {
  const layers = useMemo(() => (artUri ? renderVectorCompanionPhotoLayers(id, mood, isDark, phase) : null), [id, mood, isDark, phase, artUri]);
  const fallbackUri = useMemo(() => (layers ? '' : renderVectorCompanionDataUri(id, mood, isDark, undefined, phase)), [layers, id, mood, isDark, phase]);
  if (layers && artUri) {
    return (
      <span class="oasis-pet-composite" data-char={id} data-mood={mood} style={{ width: `${size}px`, height: `${size}px` }}>
        <img class="oasis-pet-layer back" src={layers.backUri} alt="" width={size} height={size} draggable={false} />
        <img class="oasis-pet-layer photo" src={artUri} alt="" width={size} height={size} draggable={false} />
        <img class="oasis-pet-layer front" src={layers.frontUri} alt="" width={size} height={size} draggable={false} />
      </span>
    );
  }
  return <img src={fallbackUri} alt="" width={size} height={size} draggable={false} />;
}

export function DesktopPetCard({ snapshot, isDark, onSensoryChange, onPetChange, t }: DesktopPetCardProps) {
  const pet = snapshot.desktopPet ?? DEFAULT_PET;
  const available = snapshot.desktopPetAvailable !== false;
  const character: VectorCompanionId = pet.character ?? 'pup';
  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  const isZh = locale === 'zh-CN' || locale === 'zh-TW';
  const subFor = (id: VectorCompanionId) => locale === 'zh-TW' ? ZH_TW_SUBS[id] : isZh ? VECTOR_COMPANION_META[id].zhSubtitle : VECTOR_COMPANION_META[id].subtitle;

  const [previewMood, setPreviewMood] = useState<VectorCompanionMood>('idle');
  const [tapCount, setTapCount] = useState(0);
  const [pokeFlash, setPokeFlash] = useState(false);
  const [hopping, setHopping] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(() => Boolean(available && pet.enabled));
  const hopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const focusRef = useRef<HTMLButtonElement>(null);

  useSearchTarget('oasis.pet.title', () => {
    focusRef.current?.focus?.({ preventScroll: true });
    cardRef.current?.scrollIntoView?.({ block: 'start' });
  });

  useEffect(() => () => {
    if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
  }, []);
  useEffect(() => { if (available && pet.enabled) setOptionsOpen(true); }, [available, pet.enabled]);

  const activeMeta = VECTOR_COMPANION_META[character];
  const displayMood: VectorCompanionMood = pokeFlash ? 'complete' : previewMood;
  const petArt = snapshot.desktopPetArt;
  const roster = useMemo(
    () => VECTOR_COMPANION_IDS.map((id) => ({ id, meta: VECTOR_COMPANION_META[id] })),
    [],
  );
  const isCombo = tapCount > 0 && tapCount % 5 === 0;
  const quip = isCombo
    ? getVectorCompanionComboQuip(character, locale)
    : getVectorCompanionQuip(character, pokeFlash ? 'poke' : previewMood, locale, tapCount);
  const stageTargetId = `vector:${character}`;
  const entityMode = snapshot.sensory?.entityMode ?? 'off';
  const activeStagePack = (entityMode === 'companion' || entityMode === 'hybrid') ? snapshot.sensory?.activeEntityPackId : null;
  const onStage = activeStagePack === stageTargetId;

  const handlePoke = () => {
    const nextTap = tapCount + 1;
    const combo = nextTap % 5 === 0;
    setTapCount(nextTap);
    setHopping(false);
    setPokeFlash(true);
    if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    hopTimerRef.current = setTimeout(() => {
      setHopping(true);
      hopTimerRef.current = setTimeout(() => { hopTimerRef.current = null; setHopping(false); }, 560);
    }, 16);
    flashTimerRef.current = setTimeout(() => { flashTimerRef.current = null; setPokeFlash(false); }, 720);
    if (pet.clickSound && !snapshot.muted && snapshot.voice !== 'off' && !snapshot.sensory?.screenMirrored) {
      playPreviewChime(character, combo, snapshot.sensory?.volume ?? 0.45);
    }
  };

  const toggleComposerStage = () => {
    if (onStage) {
      const fallbackMode: EntityMode = snapshot.scene === 'studio' ? 'instrument' : 'off';
      void onSensoryChange({ entityMode: fallbackMode, activeEntityPackId: null });
    } else {
      const nextMode: EntityMode = entityMode === 'hybrid' ? 'hybrid' : 'companion';
      void onSensoryChange({ entityMode: nextMode, activeEntityPackId: stageTargetId });
    }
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
        <div class="oasis-pet-quip" data-combo={isCombo ? '1' : '0'} aria-live="polite">{quip}</div>
        <button ref={focusRef} type="button" class="oasis-pet-specimen" data-hop={hopping ? character : '0'}
          data-mood={displayMood} aria-label={`${t(CHAR_KEYS[character])} · ${quip}`} onClick={handlePoke}>
          {hopping && <span key={tapCount} class="oasis-pet-emote" aria-hidden="true">{getVectorCompanionEmote(character)}</span>}
          <CompanionVisual id={character} mood={displayMood} isDark={isDark} size={78} artUri={petArt?.[character]} phase={tapCount} />
          <span class="oasis-pet-plinth" aria-hidden="true" />
        </button>
        <div class="oasis-pet-moods" role="group" aria-label={t('oasis.mode.details')}>
          {MOODS.map((mood) => (
            <button key={mood} type="button" data-active={String(previewMood === mood)} aria-pressed={previewMood === mood}
              onClick={() => { setPreviewMood(mood); setPokeFlash(false); setTapCount(0); }}>
              <span class="oasis-pet-dot" data-mood={mood} aria-hidden="true" />
              {moodLabel(mood, locale, t)}
            </button>
          ))}
        </div>
      </div>

      <div class="oasis-pet-roster" role="group" aria-label={t('oasis.pet.title')}>
        {roster.map(({ id, meta }) => {
          const selected = character === id;
          const mountedOnStage = activeStagePack === `vector:${id}`;
          return (
            <button key={id} type="button" class="oasis-preset-card oasis-pet-choice"
              data-active={String(selected)} data-staged={mountedOnStage ? '1' : '0'}
              aria-pressed={selected} style={{ '--pet-accent': meta.accentHex }}
              onClick={() => { setTapCount(0); setPokeFlash(false); void onPetChange({ character: id }); }}>
              <CompanionVisual id={id} mood="idle" isDark={isDark} size={44} artUri={petArt?.[id]} />
              <span class="oasis-pet-name">{t(CHAR_KEYS[id])}</span>
              <span class="oasis-pet-sub">{subFor(id)}</span>
            </button>
          );
        })}
      </div>

      <div class="oasis-pet-sync">
        <span class="oasis-pet-sync-meta">
          <strong>{t(CHAR_KEYS[character])}</strong>
          <span>{subFor(character)}</span>
        </span>
        <button type="button" class={onStage ? 'oasis-btn sm ok' : 'oasis-btn sm primary'}
          aria-pressed={onStage} data-active={String(onStage)} onClick={toggleComposerStage}>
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
          <summary>{`${t('oasis.pet.size')} · ${t('oasis.pet.anchor')}`}</summary>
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
