import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { DesktopPetAnchor, DesktopPetConfig, DesktopPetSize } from '@agy-oasis/protocol/browser';
import {
  VECTOR_COMPANION_IDS,
  VECTOR_COMPANION_META,
  getStyleIdsForCompanion,
  getVectorCompanionEmote,
  resolveCompanionPoseKey,
  resolvePetStyleLabel,
  type DesktopPetStyleId,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget } from '../studio-context.js';
import type { EntityMode, StudioSnapshot } from '../types.js';
import { playPreviewChime, suspendPreviewAudio, useResolvedPetArt, useResolvedPetPoses } from './pet-card-helpers.js';
import { usePetLivingFx } from './pet-living-fx.js';
import {
  PET_PLAY_LABELS, PET_ZH_TW_SUBS, detectLiveStudioContext, formatPetMoodLabel,
  pickStudioQuip, resolvePokeTierCategory,
} from './pet-quips-studio.js';
import { usePetSurpriseMontage } from './pet-surprise-fx.js';
import { PetSpecimenVisual } from './PetSpecimenVisual.js';

export interface DesktopPetCardProps {
  snapshot: StudioSnapshot;
  isDark: boolean;
  onSensoryChange: (patch: { entityMode?: EntityMode; activeEntityPackId?: string | null }) => void | Promise<void>;
  onPetChange: (patch: Partial<DesktopPetConfig>) => void | Promise<void>;
  t: TranslatorFn;
}

const DEFAULT_PET: DesktopPetConfig = {
  enabled: false, character: 'pup', style: 'auto', size: 'md', anchor: 'bottomRight',
  x: null, y: null, alwaysOnTop: true, autoHideOnMirror: true,
  showSpeechBubble: true, clickSound: true,
};

const CHAR_KEYS: Readonly<Record<VectorCompanionId, OasisMessageKey>> = { pup: 'oasis.pet.pup', golden: 'oasis.pet.golden', rocky: 'oasis.pet.rocky', joi: 'oasis.pet.joi' };
const MOODS: readonly VectorCompanionMood[] = ['idle', 'working', 'reading', 'waiting', 'complete', 'error', 'sleep'];
const SIZES: ReadonlyArray<{ id: DesktopPetSize; key: OasisMessageKey }> = [{ id: 'sm', key: 'oasis.pet.sizeSm' }, { id: 'md', key: 'oasis.pet.sizeMd' }, { id: 'lg', key: 'oasis.pet.sizeLg' }];
const ANCHORS: ReadonlyArray<{ id: Exclude<DesktopPetAnchor, 'custom'>; key: OasisMessageKey }> = [
  { id: 'bottomRight', key: 'oasis.pet.anchorBR' }, { id: 'bottomLeft', key: 'oasis.pet.anchorBL' }, { id: 'topRight', key: 'oasis.pet.anchorTR' },
];
const PET_SWITCHES: ReadonlyArray<readonly ['alwaysOnTop' | 'showSpeechBubble' | 'clickSound', OasisMessageKey]> = [
  ['alwaysOnTop', 'oasis.pet.alwaysOnTop'], ['showSpeechBubble', 'oasis.pet.speechBubble'], ['clickSound', 'oasis.pet.clickSound'],
];

export function DesktopPetCard({ snapshot, isDark, onSensoryChange, onPetChange, t }: DesktopPetCardProps) {
  const pet = snapshot.desktopPet ?? DEFAULT_PET;
  const available = snapshot.desktopPetAvailable !== false;
  const character: VectorCompanionId = pet.character ?? 'pup';
  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  const isZh = locale === 'zh-CN' || locale === 'zh-TW';
  const subFor = (id: VectorCompanionId) => locale === 'zh-TW' ? PET_ZH_TW_SUBS[id] : isZh ? VECTOR_COMPANION_META[id].zhSubtitle : VECTOR_COMPANION_META[id].subtitle;

  const [previewMood, setPreviewMood] = useState<VectorCompanionMood>('idle');
  const [hoverStyle, setHoverStyle] = useState<DesktopPetStyleId | null>(null);
  const [altFrame, setAltFrame] = useState(false);
  const [morphState, setMorphState] = useState<{ mode: 'none' | 'scan' | 'pop'; prevUrl?: string; key: number }>({ mode: 'none', key: 0 });
  const [tapCount, setTapCount] = useState(0);
  const [pokeFlash, setPokeFlash] = useState(false);
  const [hopping, setHopping] = useState(false);
  const [quipText, setQuipText] = useState(() => pickStudioQuip(character, 'idle', isZh));
  const [optionsOpen, setOptionsOpen] = useState(() => Boolean(available && pet.enabled));
  const hopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const morphTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapAtRef = useRef(0);
  const playAltRef = useRef(false);
  const lastPoseRef = useRef<{ char: VectorCompanionId; pose: string; url?: string }>({ char: character, pose: '' });
  const cardRef = useRef<HTMLElement>(null);
  const focusRef = useRef<HTMLButtonElement>(null);

  useSearchTarget('oasis.pet.title', () => {
    focusRef.current?.focus?.({ preventScroll: true });
    cardRef.current?.scrollIntoView?.({ block: 'start' });
  });

  useEffect(() => () => {
    for (const r of [hopTimerRef, flashTimerRef, morphTimerRef]) { if (r.current) clearTimeout(r.current); }
    suspendPreviewAudio();
  }, []);
  useEffect(() => { if (available && pet.enabled) setOptionsOpen(true); }, [available, pet.enabled]);

  const activeMeta = VECTOR_COMPANION_META[character];
  const displayMood: VectorCompanionMood = pokeFlash ? 'complete' : previewMood;
  const petArt = useResolvedPetArt(snapshot.desktopPetArt);
  const charPoses = useResolvedPetPoses(character, snapshot.desktopPetPoses);
  const liveCtxCat = detectLiveStudioContext(snapshot);
  const canChime = Boolean(pet.clickSound && !snapshot.muted && snapshot.voice !== 'off' && !snapshot.sensory?.screenMirrored);
  const handleSpontaneousBeat = useCallback(() => {
    setQuipText(pickStudioQuip(character, previewMood === 'idle' && liveCtxCat ? liveCtxCat : previewMood, isZh));
  }, [character, previewMood, liveCtxCat, isZh]);
  const handleRubBeat = useCallback(() => {
    setQuipText(pickStudioQuip(character, 'rub', isZh));
    if (canChime) playPreviewChime(character, false, (snapshot.sensory?.volume ?? 0.45) * 0.72);
  }, [character, isZh, canChime, snapshot.sensory?.volume]);
  const livingFx = usePetLivingFx({ character, mood: previewMood, specimenRef: focusRef, onSpontaneousBeat: handleSpontaneousBeat, onRubBeat: handleRubBeat });
  useEffect(() => {
    playAltRef.current = false; setHopping(false); setPokeFlash(false);
    for (const r of [hopTimerRef, flashTimerRef, morphTimerRef]) { if (r.current) { clearTimeout(r.current); r.current = null; } }
  }, [character]);
  const handleQuickPlay = () => {
    playAltRef.current = !playAltRef.current;
    const doSpin = character === 'joi' ? playAltRef.current : !playAltRef.current;
    if (doSpin) { livingFx.triggerSpin(); setQuipText(pickStudioQuip(character, 'spin', isZh)); }
    else { livingFx.triggerTreat(); setQuipText(pickStudioQuip(character, 'treat', isZh)); }
    if (canChime) playPreviewChime(character, doSpin, snapshot.sensory?.volume ?? 0.45);
  };
  const surprise = usePetSurpriseMontage({
    character, currentStyle: (pet.style ?? 'auto') as DesktopPetStyleId,
    onCommitStyle: (st) => void onPetChange({ style: st }),
    onPlayChime: (combo) => { if (canChime) playPreviewChime(character, combo, snapshot.sensory?.volume ?? 0.45); },
    onRockyPlay: () => {
      setTapCount(10); setQuipText(pickStudioQuip('rocky', 'poke10', isZh)); livingFx.triggerPokeFx(10);
      setHopping(true);
      if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
      hopTimerRef.current = setTimeout(() => { hopTimerRef.current = null; setHopping(false); }, 560);
      if (canChime) playPreviewChime('rocky', true, snapshot.sensory?.volume ?? 0.45);
    },
  });
  const activeStyle: DesktopPetStyleId = surprise.montageStyle ?? hoverStyle ?? livingFx.cameoStyle ?? pet.style ?? 'auto';
  const hasWorkingAlt = Boolean(charPoses?.working_b);
  useEffect(() => {
    if (displayMood !== 'working' || !hasWorkingAlt) { setAltFrame(false); return; }
    const iv = setInterval(() => setAltFrame((v) => !v), 360);
    return () => clearInterval(iv);
  }, [displayMood, hasWorkingAlt]);

  const activePoseKey = resolveCompanionPoseKey(character, displayMood, activeStyle, altFrame);
  const standbyJoiKey = character === 'joi' && displayMood === 'sleep'
    ? (activeStyle !== 'auto' && getStyleIdsForCompanion('joi').includes(activeStyle) ? (activeStyle === 'glitch' ? 'error' : activeStyle) : 'billboard') : '';
  const activeArtUri = activePoseKey ? (charPoses?.[activePoseKey] ?? petArt?.[character]) : (standbyJoiKey ? (charPoses?.[standbyJoiKey] ?? petArt?.joi) : undefined);
  useEffect(() => {
    const prev = lastPoseRef.current;
    const isPawSwap = (prev.pose === 'working' && activePoseKey === 'working_b') || (prev.pose === 'working_b' && activePoseKey === 'working');
    if (prev.char === character && prev.pose && prev.pose !== activePoseKey && !isPawSwap && activeArtUri && prev.url && prev.url !== activeArtUri) {
      const mode = character === 'joi' ? 'scan' : 'pop';
      setMorphState((s) => ({ mode, prevUrl: prev.url, key: s.key + 1 }));
      if (morphTimerRef.current) clearTimeout(morphTimerRef.current);
      morphTimerRef.current = setTimeout(() => { morphTimerRef.current = null; setMorphState((s) => ({ ...s, mode: 'none', prevUrl: undefined })); }, mode === 'scan' ? 430 : 270);
    } else if (prev.char !== character) {
      setMorphState((s) => ({ ...s, mode: 'none', prevUrl: undefined }));
      setHoverStyle(null);
    }
    lastPoseRef.current = { char: character, pose: activePoseKey, url: activeArtUri };
  }, [character, activePoseKey, activeArtUri]);
  const roster = useMemo(() => VECTOR_COMPANION_IDS.map((id) => ({ id, meta: VECTOR_COMPANION_META[id] })), []);

  useEffect(() => {
    const cat = previewMood === 'idle' && liveCtxCat && Math.random() < 0.45 ? liveCtxCat : previewMood;
    setQuipText(pickStudioQuip(character, cat, isZh));
  }, [character, previewMood, isZh]);

  const isCombo = tapCount >= 3 && (tapCount === 3 || tapCount === 6 || tapCount >= 10 || tapCount % 3 === 0);
  const quip = quipText;
  const stageTargetId = `vector:${character}`;
  const entityMode = snapshot.sensory?.entityMode ?? 'off';
  const activeStagePack = (entityMode === 'companion' || entityMode === 'hybrid') ? snapshot.sensory?.activeEntityPackId : null;
  const onStage = activeStagePack === stageTargetId;

  const handlePoke = () => {
    const now = Date.now();
    const nextTap = now - lastTapAtRef.current <= 3500 ? tapCount + 1 : 1;
    lastTapAtRef.current = now;
    const combo = nextTap >= 3 && (nextTap === 3 || nextTap === 6 || nextTap >= 10 || nextTap % 3 === 0);
    setTapCount(nextTap);
    setQuipText(pickStudioQuip(character, resolvePokeTierCategory(nextTap), isZh));
    livingFx.triggerPokeFx(nextTap);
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
          data-curiosity={livingFx.curiosity} data-mood={displayMood} data-rub={livingFx.rubbing ? '1' : '0'}
          data-spin={livingFx.spinning ? '1' : '0'} data-treat={livingFx.treatActive ? '1' : '0'}
          aria-label={`${t(CHAR_KEYS[character])} · ${quip}`}
          onPointerMove={livingFx.onPointerMove} onPointerLeave={livingFx.onPointerLeave} onClick={handlePoke}>
          {hopping && <span key={tapCount} class="oasis-pet-emote" aria-hidden="true">{getVectorCompanionEmote(character)}</span>}
          <PetSpecimenVisual id={character} mood={displayMood} isDark={isDark} size={124} artUri={activeArtUri}
            prevArtUri={morphState.prevUrl} morph={morphState.mode} morphKey={morphState.key} poseKey={activePoseKey}
            phase={displayMood === 'working' || displayMood === 'reading' ? tapCount : 0}
            particles={livingFx.particles} surpriseHalo={livingFx.surpriseHalo} treatActive={livingFx.treatActive} />
          <span class="oasis-pet-plinth" aria-hidden="true" />
        </button>
        <div class="oasis-pet-moods" role="group" aria-label={t('oasis.mode.details')}>
          {MOODS.map((mood) => (
            <button key={mood} type="button" data-active={String(previewMood === mood)} aria-pressed={previewMood === mood}
              onClick={() => { setPreviewMood(mood); setPokeFlash(false); setTapCount(0); }}>
              <span class="oasis-pet-dot" data-mood={mood} aria-hidden="true" />
              {formatPetMoodLabel(mood, locale, t)}
            </button>
          ))}
        </div>
        <div class="oasis-pet-styles" role="group"
          aria-label={character === 'joi' ? (isZh ? 'Joi 全息形象' : 'Joi Hologram Persona') : character === 'rocky' ? 'Rocky' : (isZh ? '线条小狗官方造型' : 'Moonlab Official Look')}
          onMouseLeave={() => setHoverStyle(null)}>
          {getStyleIdsForCompanion(character).map((st) => {
            const styleIds = getStyleIdsForCompanion(character);
            const curStyle = (pet.style ?? 'auto') as DesktopPetStyleId;
            const selected = curStyle === st || (st === 'auto' && !styleIds.includes(curStyle));
            return (
              <button key={st} type="button" data-active={String(selected)} aria-pressed={selected}
                onMouseEnter={() => setHoverStyle(st)}
                onClick={() => { surprise.cancelMontage(); setHoverStyle(null); void onPetChange({ style: st }); }}>
                <span class="oasis-pet-style-dot" data-style={st} aria-hidden="true" />
                {resolvePetStyleLabel(st, locale)}
              </button>
            );
          })}
          <button type="button" class="oasis-pet-surprise-btn" data-rolling={surprise.rolling ? '1' : '0'}
            onClick={surprise.triggerSurprise}>
            {character === 'rocky' ? (isZh ? '♪ 绝妙和弦' : '♪ Amaze!') : (isZh ? '✦ 随机盲盒' : '✦ Surprise')}
          </button>
          <button type="button" class="oasis-pet-surprise-btn" onClick={handleQuickPlay}>
            {PET_PLAY_LABELS[character][isZh ? 1 : 0]}
          </button>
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
              <PetSpecimenVisual id={id} mood="idle" isDark={isDark} size={64} artUri={petArt?.[id]} rosterClean />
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
