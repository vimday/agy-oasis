import { resolveEffectiveLocale, toZhTw } from '@agy-oasis/i18n/studio';
import { isBuiltinDesktopPetCharacter, type DesktopPetCharacter, type DesktopPetConfig } from '@agy-oasis/protocol/browser';
import {
  VECTOR_COMPANION_META, getStyleIdsForCompanion, getVectorCompanionEmote, resolveCompanionPoseKey, resolvePetStyleLabel,
  type DesktopPetStyleId, type VectorCompanionId, type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget, useStudioApi } from '../studio-context.js';
import type { EntityMode, StudioSnapshot } from '../types.js';
import {
  PET_CHAR_KEYS, PET_DEFAULT_CFG, PET_MOODS,
  formatStudioPetMarketPreview, playPreviewChime, resolveStudioSpriteSheet, sendNativePetPlay,
  suspendPreviewAudio, useResolvedCustomRosterArt, useResolvedPetArt, useResolvedPetAtlas, useResolvedPetPoses,
} from './pet-card-helpers.js';
import { usePetLivingFx } from './pet-living-fx.js';
import { usePetMicroPlay } from './pet-micro-play.js';
import { classifyStudioPetZone, pickStudioMicroZoneQuip, stageHint } from './pet-quips-micro-studio.js';
import { hasStageRig, keyboardPortrait } from './pet-stage-motion.js';
import {
  PET_PLAY_LABELS, PET_ZH_TW_SUBS, detectLiveStudioContext, formatPetMoodLabel,
  formatSourceFormatLabel, pickStudioQuip, resolvePokeTierCategory,
} from './pet-quips-studio.js';
import { usePetSpeechCadence } from './pet-speech-hook.js';
import { usePetSurpriseMontage } from './pet-surprise-fx.js';
import { usePetSignatureTricks } from './pet-tricks-studio.js';
import { PetCustomAtlasPanel } from './PetCustomAtlasPanel.js';
import { PetOptionsPanel } from './PetOptionsPanel.js';
import { PetRosterStrip } from './PetRosterStrip.js';
import { PetSpecimenVisual } from './PetSpecimenVisual.js';

export interface DesktopPetCardProps {
  snapshot: StudioSnapshot;
  isDark: boolean;
  onSensoryChange: (patch: { entityMode?: EntityMode; activeEntityPackId?: string | null }) => void | Promise<void>;
  onPetChange: (patch: Partial<DesktopPetConfig>) => void | Promise<void>;
  t: TranslatorFn;
}

export function DesktopPetCard({ snapshot, isDark, onSensoryChange, onPetChange, t }: DesktopPetCardProps) {
  const api = useStudioApi();
  const pet = snapshot.desktopPet ?? PET_DEFAULT_CFG;
  const available = snapshot.desktopPetAvailable !== false;
  const rawChar: DesktopPetCharacter = pet.character ?? 'pup';
  const customEntry = useMemo(
    () => (snapshot.desktopPetCustom ?? []).find((c) => c.characterId === rawChar) ?? null,
    [snapshot.desktopPetCustom, rawChar],
  );
  const character: VectorCompanionId = isBuiltinDesktopPetCharacter(rawChar) ? rawChar : 'pup';
  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  const isZh = locale === 'zh-CN' || locale === 'zh-TW';
  const zh = (s: string) => (locale === 'zh-TW' ? toZhTw(s) : s);
  const quipOpts = { locale, custom: Boolean(customEntry), customQuips: customEntry?.quips };
  const subFor = (id: VectorCompanionId) => locale === 'zh-TW' ? PET_ZH_TW_SUBS[id] : isZh ? VECTOR_COMPANION_META[id].zhSubtitle : VECTOR_COMPANION_META[id].subtitle;
  const activeName = customEntry ? ((isZh && customEntry.zhName) ? zh(customEntry.zhName) : customEntry.name) : t(PET_CHAR_KEYS[character]);
  const activeSub = customEntry ? `${customEntry.cols}×${customEntry.rows} ${formatSourceFormatLabel(customEntry.sourceFormat, locale)}` : subFor(character);

  const [previewMood, setPreviewMood] = useState<VectorCompanionMood>('idle');
  const [hoverStyle, setHoverStyle] = useState<DesktopPetStyleId | null>(null);
  const [morphState, setMorphState] = useState<{ mode: 'none' | 'fade' | 'pop'; prevUrl?: string; key: number }>({ mode: 'none', key: 0 });
  const [tapCount, setTapCount] = useState(0);
  const [pokeFlash, setPokeFlash] = useState(false);
  const [hopping, setHopping] = useState(false);
  const [quipText, setRawQuipText] = useState(() => pickStudioQuip(character, 'idle', isZh, quipOpts));
  const [quipSeq, setQuipSeq] = useState(0);
  const setQuipText = useCallback((text: string) => { setRawQuipText(text); setQuipSeq((n) => n + 1); }, []);
  const [optionsOpen, setOptionsOpen] = useState(() => Boolean(available && pet.enabled));
  const hopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const morphTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapAtRef = useRef(0);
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
  const petArt = useResolvedPetArt(snapshot.desktopPetArt);
  const charPoses = useResolvedPetPoses(character, snapshot.desktopPetPoses);
  const activeAtlas = useResolvedPetAtlas(rawChar, snapshot.desktopPetAtlases, snapshot.desktopPetCustom);
  const customResolvedArt = useResolvedCustomRosterArt(snapshot.desktopPetCustom);
  const liveCtxCat = detectLiveStudioContext(snapshot);
  const canChime = Boolean(pet.clickSound && !snapshot.muted && snapshot.voice !== 'off' && !snapshot.sensory?.screenMirrored);
  const handleSpontaneousBeat = useCallback(() => {
    const cat = previewMood === 'idle' ? (liveCtxCat && Math.random() < 0.35 ? liveCtxCat : 'spontaneous') : previewMood;
    setQuipText(pickStudioQuip(character, cat, isZh, { locale, custom: Boolean(customEntry), customQuips: customEntry?.quips }));
  }, [character, customEntry, previewMood, liveCtxCat, isZh, locale]);
  const handleRubBeat = useCallback(() => {
    setQuipText(pickStudioQuip(character, 'rub', isZh, { locale, custom: Boolean(customEntry), customQuips: customEntry?.quips }));
    if (canChime) playPreviewChime(character, false, (snapshot.sensory?.volume ?? 0.45) * 0.72);
  }, [character, customEntry, isZh, locale, canChime, snapshot.sensory?.volume]);
  const livingFx = usePetLivingFx({ character, mood: previewMood, specimenRef: focusRef, onSpontaneousBeat: handleSpontaneousBeat, onRubBeat: handleRubBeat });
  const clearPokeTimers = useCallback(() => {
    setHopping(false); setPokeFlash(false);
    for (const r of [hopTimerRef, flashTimerRef]) { if (r.current) { clearTimeout(r.current); r.current = null; } }
  }, []);
  useEffect(() => { clearPokeTimers(); if (morphTimerRef.current) { clearTimeout(morphTimerRef.current); morphTimerRef.current = null; } }, [rawChar, clearPokeTimers]);
  const nativeLive = Boolean(available && pet.enabled);
  const tricks = usePetSignatureTricks({
    character, rawChar, customQuips: customEntry?.quips, isZh, locale, nativeLive, canChime, volume: snapshot.sensory?.volume ?? 0.45,
    serverBond: snapshot.desktopPetBond, setQuipText, showCameo: livingFx.showCameo,
    spawnBurst: livingFx.spawnBurst, triggerSpin: livingFx.triggerSpin, triggerTreat: livingFx.triggerTreat, clearPokeTimers,
  });
  const displayMood: VectorCompanionMood = tricks.isRockyChallenge ? 'waiting' : pokeFlash ? 'complete' : previewMood;
  const handleQuickPlay = () => tricks.triggerSignatureTrick();
  const handleDance = () => tricks.triggerDance();
  const runNavPlay = (kind: 'stroll' | 'chase') => {
    clearPokeTimers(); livingFx.triggerStroll(); setQuipText(pickStudioQuip(character, kind, isZh, quipOpts));
    if (canChime) playPreviewChime(character, kind === 'chase', (snapshot.sensory?.volume ?? 0.45) * (kind === 'chase' ? 0.85 : 0.78));
    sendNativePetPlay(api, nativeLive, kind);
  };
  const handleChat = () => {
    clearPokeTimers(); const line = pickStudioQuip(character, 'spontaneous', isZh, quipOpts); setQuipText(line);
    livingFx.spawnBurst(2, character, character === 'joi');
    if (canChime) playPreviewChime(character, false, (snapshot.sensory?.volume ?? 0.45) * 0.7);
    sendNativePetPlay(api, nativeLive, 'chat', { quip: line, durationMs: 4600 });
  };
  const surprise = usePetSurpriseMontage({
    character, currentStyle: (pet.style ?? 'auto') as DesktopPetStyleId,
    onCommitStyle: (st) => void onPetChange({ style: st }),
    onPlayChime: (combo) => { if (canChime) playPreviewChime(character, combo, snapshot.sensory?.volume ?? 0.45); },
  });
  const marketPreview = useMemo(
    () => (pet.showMarketTicker ? formatStudioPetMarketPreview(snapshot.market?.items, locale, Boolean(pet.marketPriceOnly)) : []),
    [pet.showMarketTicker, pet.marketPriceOnly, snapshot.market?.items, locale],
  );
  const activeStyle: DesktopPetStyleId = surprise.montageStyle ?? hoverStyle ?? livingFx.cameoStyle ?? pet.style ?? 'auto';
  const activeSpriteSheet = useMemo(
    () => ((customEntry || activeStyle === 'auto') ? resolveStudioSpriteSheet(activeAtlas, displayMood, livingFx.strolling, tricks.activeTrick === 'dance') : null),
    [customEntry, activeStyle, activeAtlas, displayMood, livingFx.strolling, tricks.activeTrick],
  );
  const working = displayMood === 'working' && activeStyle === 'auto' && !customEntry && !activeSpriteSheet && !livingFx.strolling && tricks.activeTrick === 'none' && charPoses?.working_b
    ? keyboardPortrait(character, snapshot.desktopPetPoses?.[character]) : 'none';
  const typing = working === 'animated';
  const activePoseKey = resolveCompanionPoseKey(character, displayMood, activeStyle, working !== 'none');
  const rigEnabled = !customEntry && !activeSpriteSheet && displayMood !== 'sleep' &&
    hasStageRig(character, snapshot.desktopPetPoses?.[character]?.[activePoseKey]);
  const hint = rigEnabled ? stageHint(character, isZh, locale) : isZh ? zh('轻点互动，长按抱抱') : 'Tap to play or hold to cuddle';
  const standbyJoiKey = character === 'joi' && displayMood === 'sleep'
    ? (activeStyle !== 'auto' && getStyleIdsForCompanion('joi').includes(activeStyle) ? (activeStyle === 'glitch' ? 'error' : activeStyle) : 'coat') : '';
  const activeArtUri = customEntry ? (activeAtlas?.previewUri ?? customResolvedArt[rawChar]?.preview ?? customEntry.previewUrl)
    : activePoseKey ? (charPoses?.[activePoseKey] ?? petArt?.[character]) : (standbyJoiKey ? (charPoses?.[standbyJoiKey] ?? petArt?.joi) : undefined);
  const { speech, showTalk } = usePetSpeechCadence(quipText, quipSeq, character, activePoseKey);
  const microPlay = usePetMicroPlay({
    character, displayMood, custom: Boolean(customEntry), hasSpriteSheet: Boolean(activeSpriteSheet),
    hasBlinkArt: Boolean(charPoses?.blink && (activePoseKey === (character === 'joi' ? 'coat' : 'idle'))),
    rubbing: livingFx.rubbing, isZh, locale, canChime, volume: snapshot.sensory?.volume ?? 0.45,
    specimenRef: focusRef, setQuipText, spawnBurst: livingFx.spawnBurst,
    stepTarsHumor: tricks.stepTarsHumor, recordPokeXp: tricks.recordPokeXp,
  });
  useEffect(() => {
    const prev = lastPoseRef.current;
    if (prev.char === character && prev.pose && prev.pose !== activePoseKey && !typing && activeArtUri && prev.url && prev.url !== activeArtUri) {
      const mode = character === 'joi' ? 'fade' : 'pop';
      setMorphState((s) => ({ mode, prevUrl: prev.url, key: s.key + 1 }));
      if (morphTimerRef.current) clearTimeout(morphTimerRef.current);
      morphTimerRef.current = setTimeout(() => { morphTimerRef.current = null; setMorphState((s) => ({ ...s, mode: 'none', prevUrl: undefined })); }, mode === 'fade' ? 320 : 270);
    } else if (prev.char !== character) {
      setMorphState((s) => ({ ...s, mode: 'none', prevUrl: undefined }));
      setHoverStyle(null);
    }
    lastPoseRef.current = { char: character, pose: activePoseKey, url: activeArtUri };
  }, [character, activePoseKey, activeArtUri, typing]);

  const customId = customEntry?.characterId ?? '';
  useEffect(() => {
    const cat = previewMood === 'idle' && liveCtxCat && Math.random() < 0.45 ? liveCtxCat : previewMood;
    setQuipText(pickStudioQuip(character, cat, isZh, { locale, custom: Boolean(customId), customQuips: customEntry?.quips }));
  }, [rawChar, character, customId, previewMood, isZh, locale]);

  const isCombo = tapCount >= 3 && (tapCount === 3 || tapCount === 6 || tapCount >= 10 || tapCount % 3 === 0);
  const quip = quipText;
  const stageTargetId = `vector:${character}`;
  const entityMode = snapshot.sensory?.entityMode ?? 'off';
  const activeStagePack = (entityMode === 'companion' || entityMode === 'hybrid') ? snapshot.sensory?.activeEntityPackId : null;
  const onStage = activeStagePack === stageTargetId;

  const handlePoke = (e?: MouseEvent) => {
    if (microPlay.consumeSuppressClick() || tricks.catchRockyBump()) return;
    const now = Date.now(), nextTap = now - lastTapAtRef.current <= 3500 ? tapCount + 1 : 1;
    lastTapAtRef.current = now;
    if (nextTap >= 5) { setTapCount(0); tricks.triggerSignatureTrick(); return; }
    const combo = nextTap >= 3;
    const { u, v } = microPlay.getClickCoords(e);
    const hitZone = !customEntry && nextTap < 3 ? classifyStudioPetZone(character, u, v, rigEnabled) : 'body';
    const microQuip = !customEntry && nextTap < 3 ? pickStudioMicroZoneQuip(character, hitZone, isZh, locale, tricks.tarsHumorPct) : null;
    const zoneCat = nextTap >= 3 ? resolvePokeTierCategory(nextTap) : hitZone === 'head' ? 'headPat' : hitZone === 'belly' ? 'bellyTickle' : 'poke1';
    tricks.recordPokeXp(zoneCat === 'bellyTickle' ? 3 : 2);
    setTapCount(nextTap); setQuipText(microQuip ?? pickStudioQuip(character, zoneCat, isZh, quipOpts));
    livingFx.triggerPokeFx(nextTap, { u, v });
    let ranZoneMicro = false;
    if (!combo) {
      if (hitZone === 'earL' || hitZone === 'earR' || hitZone === 'slabL' || hitZone === 'slabR') { microPlay.triggerMicroReaction('earFlick', 380); ranZoneMicro = true; }
      else if (hitZone === 'tail') { microPlay.triggerMicroReaction('tailWag', 440); ranZoneMicro = true; }
      else if (hitZone === 'paw') { microPlay.triggerMicroReaction('highFive', 460); ranZoneMicro = true; }
      else if (hitZone === 'claw' || hitZone === 'carapace') { microPlay.triggerMicroReaction('clawTap', 380); ranZoneMicro = true; }
      else if (hitZone === 'hem') { microPlay.triggerMicroReaction('hemSwish', 460); ranZoneMicro = true; }
      else if (hitZone === 'noseBoop' || hitZone === 'plushie' || hitZone === 'ahoge' || hitZone === 'oled') { microPlay.triggerMicroReaction('boop', 340); ranZoneMicro = true; }
    }
    if (combo || hitZone === 'head' || hitZone === 'noseBoop' || hitZone === 'plushie') microPlay.triggerWarmSquint(1550);
    setHopping(false); setPokeFlash(combo);
    if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    if (combo || !ranZoneMicro) hopTimerRef.current = setTimeout(() => { setHopping(true); hopTimerRef.current = setTimeout(() => { hopTimerRef.current = null; setHopping(false); }, 560); }, 16);
    if (combo) flashTimerRef.current = setTimeout(() => { flashTimerRef.current = null; setPokeFlash(false); }, 720);
    if (canChime) playPreviewChime(character, combo, snapshot.sensory?.volume ?? 0.45, combo ? 0 : Math.min(7, (nextTap - 1) * 2));
  };

  const toggleComposerStage = () => {
    if (onStage) void onSensoryChange({ entityMode: snapshot.scene === 'studio' ? 'instrument' : 'off', activeEntityPackId: null });
    else void onSensoryChange({ entityMode: entityMode === 'hybrid' ? 'hybrid' : 'companion', activeEntityPackId: stageTargetId });
  };

  return (
    <section ref={cardRef} class="oasis-card oasis-pet-card" data-character={character}>
      <div class="oasis-card-head">
        <h3>
          {t('oasis.pet.title')}
          <span class="oasis-pet-bond-pill" data-lv={tricks.bondLevel} data-lv-up={tricks.bondLevelUp ? '1' : undefined}
            title={snapshot.desktopPetBond?.activeDays ? `${snapshot.desktopPetBond.activeDays}${isZh ? '天' : 'd'}` : undefined}>
            {`♥ Lv.${tricks.bondLevel}`}{!customEntry && character === 'tars' ? ` · ${tricks.tarsHumorPct}%` : ''}
          </span>
        </h3>
        <label class="oasis-switch oasis-pet-float-toggle">
          <input type="checkbox" role="switch" checked={Boolean(available && pet.enabled)} disabled={!available}
            aria-label={t('oasis.pet.float')}
            onChange={(e) => { const next = e.currentTarget.checked; if (next) setOptionsOpen(true); void onPetChange({ enabled: next }); }} />
          <span class="oasis-switch-track" aria-hidden="true" />
          <span>{t('oasis.pet.float')}</span>
        </label>
      </div>

      {!available && <p class="oasis-pet-hint">{t('oasis.pet.macOnlyHint')}</p>}

      <div class="oasis-pet-stage" style={{ '--pet-accent': activeMeta.accentHex }}>
        <button type="button" class="oasis-pet-quip" data-combo={isCombo ? '1' : '0'} aria-live="polite" onClick={handleChat}>{quip}</button>
        <button ref={focusRef} type="button" class="oasis-pet-specimen" data-hop={hopping ? character : '0'}
          data-typing={typing ? '1' : undefined}
          data-curiosity={livingFx.curiosity} data-mood={displayMood} data-rub={livingFx.rubbing ? '1' : '0'}
          data-spin={livingFx.spinning ? '1' : '0'} data-treat={livingFx.treatActive ? '1' : '0'} data-stroll={livingFx.strolling ? '1' : '0'}
          data-trick={tricks.activeTrick} data-dance={tricks.activeTrick === 'dance' ? character : '0'}
          data-speaking={speech.active ? character : '0'}
          data-micro={microPlay.microReaction !== 'none' ? microPlay.microReaction : undefined}
          aria-label={`${activeName} · ${quip} · ${hint}`}
          onPointerEnter={(e) => { microPlay.onPointerEnter(); livingFx.onPointerMove(e); }}
          onPointerDown={microPlay.onPointerDown}
          onPointerMove={(e) => { livingFx.onPointerMove(e, microPlay.isPointerDown()); microPlay.onPointerMoveHold(e); }}
          onPointerUp={microPlay.onPointerUp} onPointerCancel={() => { livingFx.onPointerLeave(); microPlay.onPointerCancel(); }}
          onPointerLeave={() => { livingFx.onPointerLeave(); microPlay.onPointerCancel(); }}
          onWheel={microPlay.onWheel} onClick={handlePoke} onDblClick={handleQuickPlay}>
          {hopping && <span key={tapCount} class="oasis-pet-emote" aria-hidden="true">{getVectorCompanionEmote(character)}</span>}
          <PetSpecimenVisual id={character} mood={displayMood} isDark={isDark} size={!customEntry && character === 'joi' ? 162 : !customEntry && character === 'whale' ? 146 : 124} artUri={activeArtUri}
            spriteSheet={activeSpriteSheet} blinkArtUri={charPoses?.blink} showBlink={microPlay.showBlink}
            motion={rigEnabled || typing ? { typing, pointer: livingFx.pointer, reaction: microPlay.microReaction, reactionSeq: microPlay.reactionSeq, side: microPlay.side,
              strolling: livingFx.strolling, trick: tricks.activeTrick, speechAmp: speech.active ? speech.amplitude : 0 } : undefined}
            talkArtUri={charPoses?.talk} showTalk={showTalk} speech={speech} dizzyActive={microPlay.dizzyActive}
            prevArtUri={morphState.prevUrl} morph={typing ? 'none' : morphState.mode} morphKey={morphState.key} poseKey={activePoseKey}
            phase={displayMood === 'working' || displayMood === 'reading' ? tapCount : 0}
            particles={livingFx.particles} surpriseHalo={livingFx.surpriseHalo} treatActive={livingFx.treatActive}
            activeTrick={tricks.activeTrick} tarsHumorPct={tricks.tarsHumorPct} />
          <span class="oasis-pet-plinth" aria-hidden="true" />
        </button>
        <span class="oasis-pet-gesture-hint">{hint}</span>
        {marketPreview.length > 0 && (
          <div class="oasis-pet-market-pill" data-cn={isZh ? '1' : '0'} data-dir={marketPreview[0]!.dir}>
            <span class="oasis-pet-market-dot" aria-hidden="true" />
            {marketPreview.map((item, idx) => (
              <span key={idx} class="oasis-pet-market-item" data-dir={item.dir}>
                {idx > 0 && <span class="oasis-pet-market-sep">·</span>}
                {item.label && <span class="oasis-pet-market-lbl">{item.label}</span>}
                <span>{item.price}</span>
                {item.delta && <span class="oasis-pet-market-delta">{item.delta}</span>}
              </span>
            ))}
          </div>
        )}
        <div class="oasis-pet-moods" role="group" aria-label={t('oasis.mode.details')}>
          {PET_MOODS.map((mood) => (
            <button key={mood} type="button" data-active={String(previewMood === mood)} aria-pressed={previewMood === mood}
              onClick={() => { setPreviewMood(mood); setPokeFlash(false); setTapCount(0); }}>
              <span class="oasis-pet-dot" data-mood={mood} aria-hidden="true" />
              {formatPetMoodLabel(mood, locale, t)}
            </button>
          ))}
        </div>
        {!customEntry && (
          <div class="oasis-pet-styles" role="group" aria-label={activeName} onMouseLeave={() => setHoverStyle(null)}>
            {getStyleIdsForCompanion(character).map((st) => {
              const styleIds = getStyleIdsForCompanion(character), curStyle = (pet.style ?? 'auto') as DesktopPetStyleId;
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
            <button type="button" class="oasis-pet-surprise-btn" data-rolling={surprise.rolling ? '1' : '0'} onClick={surprise.triggerSurprise}>
              {isZh ? zh('✦ 随机盲盒') : '✦ Surprise'}
            </button>
          </div>
        )}
        <div class="oasis-pet-actions" role="group" aria-label={isZh ? zh('伴侣互动') : 'Companion actions'}>
          <button type="button" class="oasis-pet-action-btn" onClick={handleQuickPlay}>{customEntry ? (isZh ? zh('✦ 互动') : '✦ Play') : (isZh ? zh(PET_PLAY_LABELS[character][1]) : PET_PLAY_LABELS[character][0])}</button>
          <button type="button" class="oasis-pet-action-btn" onClick={handleChat}>{isZh ? zh('💬 聊一句') : '💬 Chat'}</button>
          <button type="button" class="oasis-pet-action-btn" onClick={handleDance}>{isZh ? zh('♪ 欢庆舞') : '♪ Dance'}</button>
          <button type="button" class="oasis-pet-action-btn" onClick={() => runNavPlay('stroll')}>{isZh ? zh('🐾 巡逻') : '🐾 Stroll'}</button>
          {nativeLive && <button type="button" class="oasis-pet-action-btn" onClick={() => runNavPlay('chase')}>{isZh ? zh('🎯 追光标') : '🎯 Chase'}</button>}
        </div>
      </div>

      <PetRosterStrip selectedCharacter={rawChar} activeStagePack={activeStagePack} isDark={isDark} isZh={isZh} locale={locale}
        petArt={petArt} customPets={snapshot.desktopPetCustom} customResolvedArt={customResolvedArt} subFor={subFor}
        onSelect={(nextChar) => { setTapCount(0); setPokeFlash(false); void onPetChange({ character: nextChar }); }}
        onDeleteCustom={typeof api.deleteCustomPet === 'function' ? (slug) => { void api.deleteCustomPet!(slug).catch(() => {}); } : undefined}
        t={t} />

      <PetCustomAtlasPanel isZh={isZh} locale={locale} onImported={(charId) => { void onPetChange({ character: charId }); }} />

      <div class="oasis-pet-sync">
        <span class="oasis-pet-sync-meta"><strong>{activeName}</strong><span>{activeSub}</span></span>
        {!customEntry && (
          <button type="button" class={onStage ? 'oasis-btn sm ok' : 'oasis-btn sm primary'} aria-pressed={onStage} data-active={String(onStage)} onClick={toggleComposerStage}>
            {onStage && <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8.5 3.2 3.2L13 4.5" /></svg>}
            {t(onStage ? 'oasis.pet.inAppActive' : 'oasis.pet.inApp')}
          </button>
        )}
      </div>

      {available && <PetOptionsPanel pet={pet} locale={locale} open={optionsOpen} onToggle={setOptionsOpen} onPetChange={onPetChange} t={t} />}
    </section>
  );
}
