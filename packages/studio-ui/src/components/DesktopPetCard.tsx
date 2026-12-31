import { resolveEffectiveLocale, toZhTw } from '@agy-oasis/i18n/studio';
import { isBuiltinDesktopPetCharacter, type DesktopPetCharacter, type DesktopPetConfig } from '@agy-oasis/protocol/browser';
import { VECTOR_COMPANION_META, getStyleIdsForCompanion, getVectorCompanionEmote, resolveCompanionPoseKey, resolvePetStyleLabel, type DesktopPetStyleId, type VectorCompanionId, type VectorCompanionMood } from '@agy-oasis/sensory-engine';
import { memo } from 'preact/compat';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget, useStudioApi } from '../studio-context.js';
import type { EntityMode, StudioSnapshot } from '../types.js';
import { PET_CHAR_KEYS, PET_DEFAULT_CFG, formatStudioPetMarketPreview, playPreviewChime, resolveStudioSpriteSheet, sendNativePetPlay, suspendPreviewAudio, useResolvedCustomRosterArt, useResolvedPetArt, useResolvedPetAtlas, useResolvedPetPoses } from './pet-card-helpers.js';
import { usePetLivingFx } from './pet-living-fx.js';
import { usePetMicroPlay } from './pet-micro-play.js';
import { classifyStudioPetZone, pickStudioMicroZoneQuip, stageHint } from './pet-quips-micro-studio.js';
import { keyboardPortrait, usesOriginalDog, usesOriginalJoiEyes } from './pet-stage-motion.js';
import { useStageWalk } from './pet-stage-walk.js';
import { useWalkSheet } from './pet-stage-sheet.js';
import { usePetPreview, usePortraitFade } from './pet-preview.js';
import { PetMarketPreview } from './PetMarketPreview.js';
import { useJoiProjection } from './JoiProjection.js';
import { PetMoodPicker } from './PetMoodPicker.js';
import { PetActionClip } from './PetWake.js';
import { greetingArt, joiSleepBlink, poseExprArt, poseWalkArt, useGreeting } from './pet-greeting.js';
import { PetWalkStage, useWalkPatrol } from './PetWalkStage.js';
import { PET_PLAY_LABELS, PET_ZH_TW_SUBS, detectLiveStudioContext, formatSourceFormatLabel, pickStudioQuip, resolvePokeTierCategory } from './pet-quips-studio.js';
import { usePetSpeechCadence } from './pet-speech-hook.js';
import { usePetSurpriseMontage } from './pet-surprise-fx.js';
import { usePetSignatureTricks } from './pet-tricks-studio.js';
import { PetCustomAtlasPanel } from './PetCustomAtlasPanel.js';
import { PetOptionsPanel } from './PetOptionsPanel.js';
import { PetRosterStrip } from './PetRosterStrip.js';
import { PetSpecimenVisual } from './PetSpecimenVisual.js';

export interface DesktopPetCardProps {
  snapshot: StudioSnapshot; isDark: boolean;
  onSensoryChange: (patch: { entityMode?: EntityMode; activeEntityPackId?: string | null }) => void | Promise<void>;
  onPetChange: (patch: Partial<DesktopPetConfig>) => void | Promise<void>; t: TranslatorFn;
}

function DesktopPetCardImpl({ snapshot, isDark, onSensoryChange, onPetChange, t }: DesktopPetCardProps) {
  const api = useStudioApi();
  const pet = snapshot.desktopPet ?? PET_DEFAULT_CFG;
  const available = snapshot.desktopPetAvailable !== false;
  const rawChar: DesktopPetCharacter = pet.character ?? 'pup';
  const customEntry = snapshot.desktopPetCustom?.find(c => c.characterId === rawChar) ?? null;
  const character: VectorCompanionId = isBuiltinDesktopPetCharacter(rawChar) ? rawChar : 'pup';
  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  const isZh = locale === 'zh-CN' || locale === 'zh-TW';
  const zh = (s: string) => (locale === 'zh-TW' ? toZhTw(s) : s);
  const bundledQuips = customEntry?.quips ?? snapshot.desktopPetQuips?.[character];
  const quipOpts = { locale, custom: Boolean(customEntry), customQuips: bundledQuips };
  const subFor = (id: VectorCompanionId) => locale === 'zh-TW' ? PET_ZH_TW_SUBS[id] : isZh ? VECTOR_COMPANION_META[id].zhSubtitle : VECTOR_COMPANION_META[id].subtitle;
  const activeName = customEntry ? ((isZh && customEntry.zhName) ? zh(customEntry.zhName) : customEntry.name)
    : PET_CHAR_KEYS[character] ? t(PET_CHAR_KEYS[character]!) : (isZh ? zh(VECTOR_COMPANION_META[character].zhName) : VECTOR_COMPANION_META[character].name);
  const activeSub = customEntry ? `${customEntry.cols}×${customEntry.rows} ${formatSourceFormatLabel(customEntry.sourceFormat, locale)}` : subFor(character);

  const preview = usePetPreview(rawChar, snapshot.desktopPetMood ?? snapshot.activeOrbState);
  const { mood: previewMood, resting, wake } = preview;
  const [hoverStyle, setHoverStyle] = useState<DesktopPetStyleId | null>(null);
  const [tapCount, setTapCount] = useState(0);
  const [pokeFlash, setPokeFlash] = useState(false);
  const [hopping, setHopping] = useState(false);
  const [quipText, setRawQuipText] = useState(() => pickStudioQuip(character, 'idle', isZh, quipOpts));
  const [quipSeq, setQuipSeq] = useState(0);
  const setQuipText = useCallback((text: string) => { setRawQuipText(text); setQuipSeq((n) => n + 1); }, []);
  const [optionsOpen, setOptionsOpen] = useState(() => Boolean(available && pet.enabled));
  const hopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapAtRef = useRef(0);
  const cardRef = useRef<HTMLElement>(null);
  const focusRef = useRef<HTMLButtonElement>(null);

  useSearchTarget('oasis.pet.title', () => { focusRef.current?.focus?.({ preventScroll: true }); cardRef.current?.scrollIntoView?.({ block: 'start' }); });
  useEffect(() => () => { for (const r of [hopTimerRef, flashTimerRef]) if (r.current) clearTimeout(r.current); suspendPreviewAudio(); }, []);
  useEffect(() => { if (available && pet.enabled) setOptionsOpen(true); }, [available, pet.enabled]);

  const petArt = useResolvedPetArt(snapshot.desktopPetArt);
  const tokens = snapshot.desktopPetPoses?.[character];
  const charPoses = useResolvedPetPoses(character, snapshot.desktopPetPoses);
  const activeAtlas = useResolvedPetAtlas(rawChar, snapshot.desktopPetAtlases, snapshot.desktopPetCustom);
  const customResolvedArt = useResolvedCustomRosterArt(snapshot.desktopPetCustom);
  const liveCtxCat = detectLiveStudioContext(snapshot);
  const canChime = Boolean(pet.clickSound && !snapshot.muted && snapshot.voice !== 'off' && !snapshot.sensory?.screenMirrored);
  const handleSpontaneousBeat = useCallback(() => {
    const cat = previewMood === 'idle' ? (liveCtxCat && Math.random() < 0.35 ? liveCtxCat : 'spontaneous') : previewMood;
    setQuipText(pickStudioQuip(character, cat, isZh, { locale, custom: Boolean(customEntry), customQuips: bundledQuips }));
  }, [character, customEntry, bundledQuips, previewMood, liveCtxCat, isZh, locale]);
  const handleRubBeat = useCallback(() => {
    setQuipText(pickStudioQuip(character, 'rub', isZh, { locale, custom: Boolean(customEntry), customQuips: bundledQuips }));
    if (canChime) playPreviewChime(character, false, (snapshot.sensory?.volume ?? 0.45) * 0.72);
  }, [character, customEntry, bundledQuips, isZh, locale, canChime, snapshot.sensory?.volume]);
  const livingFx = usePetLivingFx({ character, mood: resting ? 'sleep' : previewMood, specimenRef: focusRef, onSpontaneousBeat: handleSpontaneousBeat, onRubBeat: handleRubBeat });
  const clearPokeTimers = useCallback(() => {
    setHopping(false); setPokeFlash(false);
    for (const r of [hopTimerRef, flashTimerRef]) if (r.current) { clearTimeout(r.current); r.current = null; }
  }, []);
  useLayoutEffect(() => { clearPokeTimers(); setHoverStyle(null); setTapCount(0); lastTapAtRef.current = 0; }, [rawChar, clearPokeTimers]);
  const nativeLive = Boolean(available && pet.enabled);
  const tricks = usePetSignatureTricks({
    character, rawChar, resting, customQuips: bundledQuips, isZh, locale, nativeLive, canChime, volume: snapshot.sensory?.volume ?? 0.45,
    serverBond: snapshot.desktopPetBond, setQuipText, showCameo: livingFx.showCameo,
    spawnBurst: livingFx.spawnBurst, triggerSpin: livingFx.triggerSpin, triggerTreat: livingFx.triggerTreat, clearPokeTimers,
  });
  const displayMood: VectorCompanionMood = resting ? previewMood : tricks.isRockyChallenge ? 'waiting' : pokeFlash ? 'complete' : previewMood;
  const { patrol: walkingLoop, change: setWalkingLoop, toggle: toggleWalk } = useWalkPatrol(
    resting || preview.reduced ? '' : rawChar + '/' + (pet.style ?? 'auto'), nativeLive ? api : undefined);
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
  const quotes = pet.showMarketTicker ? snapshot.market?.items : undefined;
  const marketPreview = useMemo(() => formatStudioPetMarketPreview(quotes, locale, !!pet.marketPriceOnly), [quotes, locale, pet.marketPriceOnly]);
  const styleIds = getStyleIdsForCompanion(character);
  const selectedStyle = pet.style && styleIds.includes(pet.style) ? pet.style : 'auto';
  const pinned = (character === 'joi' && selectedStyle !== 'auto') || selectedStyle === 'chibi';
  const activeStyle: DesktopPetStyleId = wake?.clip ? 'auto' : resting ? selectedStyle : surprise.montageStyle ?? hoverStyle ?? (pinned ? selectedStyle : livingFx.cameoStyle ?? selectedStyle);
  const atlasPointer = customEntry && !resting && !preview.reduced && tricks.activeTrick === 'none' ? livingFx.pointer : undefined;
  const activeSpriteSheet = useMemo(() => (customEntry || activeStyle === 'auto') ? resolveStudioSpriteSheet(activeAtlas, displayMood, livingFx.strolling, tricks.activeTrick === 'dance', atlasPointer) : null,
    [customEntry, activeStyle, activeAtlas, displayMood, livingFx.strolling, tricks.activeTrick, atlasPointer]);
  const working = displayMood === 'working' && activeStyle === 'auto' && !customEntry && !activeSpriteSheet && !livingFx.strolling && tricks.activeTrick === 'none' && charPoses?.working_b
    ? keyboardPortrait(character, tokens) : 'none';
  const typing = working === 'animated';
  const fixed = character === 'joi' && activeStyle !== 'auto' && styleIds.includes(activeStyle);
  const joi = character === 'joi' && !customEntry, hologram = joi && activeStyle === 'hologram';
  const projected = hologram && !!charPoses?.hologram;
  const sleepPose = resolveCompanionPoseKey(character, 'idle', activeStyle, false);
  const sleepBlink = !projected && character === 'joi' && resting ? joiSleepBlink(sleepPose, usesOriginalJoiEyes(snapshot.desktopPetPoses?.joi), charPoses) : undefined;
  const restingPose = projected ? 'hologram' : sleepBlink ? sleepPose : resolveCompanionPoseKey(character, fixed ? 'idle' : displayMood, activeStyle, working !== 'none');
  const sheet = useWalkSheet(character, customEntry ? undefined : poseWalkArt(character, restingPose, charPoses, tokens), restingPose);
  const { walk, activePoseKey: basePose, rigEnabled, stageEnabled: enabledWalk } = useStageWalk(character, restingPose,
    !customEntry && !activeSpriteSheet && !resting, tokens, charPoses, sheet);
  const poseBlink = poseExprArt(character, basePose, 'blink', charPoses), poseTalk = poseExprArt(character, basePose, 'talk', charPoses);
  const microPlay = usePetMicroPlay({
    character, displayMood: resting ? 'sleep' : displayMood, custom: Boolean(customEntry), customQuips: bundledQuips, hasSpriteSheet: Boolean(activeSpriteSheet),
    hasBlinkArt: Boolean(poseBlink),
    rubbing: livingFx.rubbing, isZh, locale, canChime, volume: snapshot.sensory?.volume ?? 0.45,
    specimenRef: focusRef, setQuipText, spawnBurst: livingFx.spawnBurst,
    stepTarsHumor: tricks.stepTarsHumor, recordPokeXp: tricks.recordPokeXp,
  });
  const canGreet = displayMood === 'idle' && !resting && !preview.reduced && !customEntry && !activeSpriteSheet && !livingFx.rubbing && !livingFx.strolling && tricks.activeTrick === 'none';
  const greet = useGreeting(walk, preview, canGreet ? greetingArt(character, basePose, charPoses, tokens) : undefined);
  const projection = useJoiProjection({
    active: hologram && !resting, walking: walk.moving, isZh, locale, reduced: preview.reduced,
    volume: pet.clickSound && !snapshot.muted && !snapshot.sensory?.screenMirrored ? snapshot.sensory?.volume ?? 0.45 : 0,
    selected: joi && (selectedStyle === 'hologram' || selectedStyle === 'auto') && selectedStyle, pressing: microPlay.awaitingHold(),
    autoMood: joi && selectedStyle === 'auto' && snapshot.scene !== 'zen' && !resting && !activeSpriteSheet && charPoses?.hologram ? previewMood : undefined,
    busy: !!greet.take || activeStyle !== 'auto' || hopping || pokeFlash || livingFx.rubbing || livingFx.strolling || tricks.activeTrick !== 'none',
    pointer: livingFx.pointer, onCaption: setQuipText, onSparkle: () => livingFx.spawnBurst(5, 'joi', true),
  });
  const activePoseKey = projection.automatic ? 'hologram' : basePose;
  const inHologram = !walk.moving && (hologram || projection.cutout);
  const stageEnabled = enabledWalk && !preview.reduced;
  const canWalk = stageEnabled && walk.canWalk;
  const canNavigate = !resting && !preview.reduced && (customEntry || canWalk || inHologram);
  const exitHologram = (nextStyle: DesktopPetStyleId) => {
    projection.dismiss(true); setHoverStyle(null);
    if (selectedStyle === 'hologram') void onPetChange({ style: nextStyle });
  };
  const runNavPlay = (kind: 'stroll' | 'chase') => {
    clearPokeTimers();
    if (kind === 'stroll' && !customEntry) {
      if (!canWalk) return;
      toggleWalk();
      if (!walkingLoop) setQuipText(pickStudioQuip(character, kind, isZh, quipOpts));
    } else {
      livingFx.triggerStroll(); setQuipText(pickStudioQuip(character, kind, isZh, quipOpts));
      sendNativePetPlay(api, nativeLive, kind);
    }
    if (canChime) playPreviewChime(character, kind === 'chase', (snapshot.sensory?.volume ?? 0.45) * (kind === 'chase' ? 0.85 : 0.78));
  };
  const hint = wake ? (isZh ? zh('正在慢慢醒来…') : 'Waking up…') : resting ? (isZh ? zh('轻点唤醒') : 'Tap to wake')
    : projection.blocked ? (isZh ? zh('静态投影') : 'Still projection') : projection.cutout ? (isZh ? zh('轻点听她说话') : 'Tap to hear her speak')
    : projection.available ? (isZh ? zh('轻点播放投影') : 'Tap to play projection') : rigEnabled ? stageHint(character, isZh, locale) : isZh ? zh('轻点互动，长按抱抱') : 'Tap to play or hold to cuddle';
  const activeArtUri = customEntry ? (activeAtlas?.previewUri ?? customResolvedArt[rawChar]?.preview ?? customEntry.previewUrl)
    : sleepBlink && !wake ? sleepBlink : charPoses?.[activePoseKey] ?? petArt?.[character];
  const portrait = usePortraitFade(rawChar, activeArtUri, preview.reduced || !!wake || !!activeSpriteSheet);
  const { speech, showTalk } = usePetSpeechCadence(quipText, resting ? 0 : quipSeq, character, activePoseKey);
  const resetPreview = () => { clearPokeTimers(); setTapCount(0); setHoverStyle(null); surprise.cancelMontage(); };
  if (displayMood === 'sleep') preview.sequence.current = {
    sleep: activeSpriteSheet ? undefined : activeArtUri,
    clip: !customEntry && !activeSpriteSheet && usesOriginalDog(character, tokens) ? charPoses?.wake : undefined,
  };
  const wakeFirst = () => { if (!resting) return false; if (!wake) resetPreview(); return preview.awaken(); };
  const customId = customEntry?.characterId ?? '';
  useEffect(() => {
    const cat = previewMood === 'idle' && liveCtxCat && Math.random() < 0.45 ? liveCtxCat : previewMood;
    setQuipText(pickStudioQuip(character, cat, isZh, { locale, custom: Boolean(customId), customQuips: bundledQuips }));
  }, [rawChar, character, customId, bundledQuips, previewMood, isZh, locale]);
  const isCombo = tapCount >= 3 && (tapCount === 3 || tapCount === 6 || tapCount >= 10 || tapCount % 3 === 0);
  const quip = wake ? (isZh ? zh('唔…让我伸个懒腰。') : 'Just a moment to stretch…') : quipText;
  const stageTargetId = `vector:${character}`, entityMode = snapshot.sensory?.entityMode ?? 'off';
  const activeStagePack = (entityMode === 'companion' || entityMode === 'hybrid') ? snapshot.sensory?.activeEntityPackId : null;
  const onStage = activeStagePack === stageTargetId;

  const handlePoke = (e?: MouseEvent) => {
    if (wakeFirst() || microPlay.consumeSuppressClick() || tricks.catchRockyBump()) return;
    const now = Date.now(), nextTap = now - lastTapAtRef.current <= 3500 ? tapCount + 1 : 1;
    lastTapAtRef.current = now;
    if (inHologram && nextTap >= 4) { setTapCount(0); exitHologram('rain'); tricks.triggerSignatureTrick(); return; }
    if (projection.play()) { setTapCount(nextTap); return; }
    if (nextTap >= 5) { setTapCount(0); tricks.triggerSignatureTrick(); return; }
    const combo = nextTap >= 3;
    const { u, v, hasPointer } = microPlay.getClickCoords(e);
    const hitZone = !customEntry && nextTap < 3 && hasPointer ? classifyStudioPetZone(character, u, v, rigEnabled, activePoseKey) : 'body';
    const microQuip = !customEntry && nextTap < 3 ? pickStudioMicroZoneQuip(character, hitZone, isZh, locale, tricks.tarsHumorPct) : null;
    const zoneCat = nextTap >= 3 ? resolvePokeTierCategory(nextTap) : hitZone === 'head' ? 'headPat' : hitZone === 'belly' ? 'bellyTickle' : 'poke1';
    tricks.recordPokeXp(zoneCat === 'bellyTickle' ? 3 : 2);
    setTapCount(nextTap); setQuipText(microQuip ?? pickStudioQuip(character, zoneCat, isZh, quipOpts));
    if (!combo && greet.tryStart(hitZone, nextTap)) { clearPokeTimers(); if (canChime) playPreviewChime(character, false, snapshot.sensory?.volume ?? 0.45); return; }
    greet.stop(); livingFx.triggerPokeFx(nextTap, { u, v });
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
    <section ref={cardRef} class="oasis-card oasis-pet-card" data-character={character} data-projection={inHologram ? projected || projection.cutout ? 'film' : 'tint' : undefined}>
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

      <div class="oasis-pet-stage" style={{ '--pet-accent': VECTOR_COMPANION_META[character].accentHex, '--projection-size': `calc(${walk.size}px * var(--pet-scale, 1))` }}>
        <button type="button" class="oasis-pet-quip" data-combo={isCombo ? '1' : '0'} aria-live="polite" onClick={resting ? wakeFirst : handleChat}>{quip}</button>
        <PetWalkStage walk={walk} enabled={stageEnabled} patrol={walkingLoop} hint={hint} locale={locale} onLoopChange={setWalkingLoop} onWalkDrag={() => {
          if (!microPlay.claimWalk()) return false;
          setWalkingLoop(false, true); projection.stop(); greet.stop(); livingFx.onPointerLeave(); return true;
        }}>
          <button ref={focusRef} type="button" class="oasis-pet-specimen" data-hop={hopping && !resting ? character : '0'} data-resting={resting ? '1' : '0'}
            data-typing={typing && portrait.morph === 'none' ? '1' : undefined}
            data-curiosity={livingFx.curiosity} data-mood={displayMood} data-rub={livingFx.rubbing ? '1' : '0'}
            data-spin={livingFx.spinning ? '1' : '0'} data-treat={livingFx.treatActive ? '1' : '0'} data-stroll={canNavigate && livingFx.strolling ? '1' : '0'}
            data-trick={tricks.activeTrick} data-dance={tricks.activeTrick === 'dance' ? character : '0'}
            data-speaking={speech.active ? character : '0'}
            data-micro={microPlay.microReaction !== 'none' ? microPlay.microReaction : undefined}
            aria-label={`${activeName} · ${quip} · ${hint}`}
            onPointerEnter={(e) => { if (resting) return; microPlay.onPointerEnter(); livingFx.onPointerMove(e); }}
            onPointerDown={resting ? undefined : microPlay.onPointerDown}
            onPointerMove={(e) => { if (resting || walk.dragging) return; livingFx.onPointerMove(e, microPlay.awaitingHold()); microPlay.onPointerMoveHold(e); }}
            onPointerUp={microPlay.onPointerUp} onPointerCancel={() => { livingFx.onPointerLeave(); microPlay.onPointerCancel(); }}
            onPointerLeave={() => { livingFx.onPointerLeave(); microPlay.onPointerCancel(); }}
            onWheel={resting ? undefined : (e) => { if (projection.available && projection.glitch()) { e.preventDefault(); return; } microPlay.onWheel(e); }} onClick={handlePoke} onDblClick={resting ? undefined : () => { if (inHologram) { exitHologram('coat'); return; } tricks.triggerSignatureTrick(); }}>
            {hopping && <span key={tapCount} class="oasis-pet-emote" aria-hidden="true">{getVectorCompanionEmote(character)}</span>}
            {projection.film}
            {greet.take && <PetActionClip greeting sequence={greet.take} done={greet.stop} size={walk.size} />}
            {wake && <PetActionClip sequence={wake} done={preview.endWake} size={customEntry ? 124 : walk.size} />}
            <PetSpecimenVisual id={character} mood={displayMood} isDark={isDark} size={customEntry ? 124 : walk.size} {...portrait}
              spriteSheet={activeSpriteSheet} blinkArtUri={poseBlink} showBlink={!projected && !projection.cutout && microPlay.showBlink}
              motion={!projection.cutout && !greet.take && !wake && (rigEnabled || typing) ? { typing, walk: rigEnabled || walk.sheet ? walk : undefined, pointer: livingFx.pointer, reaction: microPlay.microReaction, reactionSeq: microPlay.reactionSeq, side: microPlay.side, hitHigh: microPlay.hitHigh,
                quiet: !!wake || previewMood === 'idle' && preview.justWoke, strolling: livingFx.strolling, trick: tricks.activeTrick, speechAmp: speech.active ? speech.amplitude : 0 } : undefined}
              talkArtUri={poseTalk} showTalk={!projected && !projection.cutout && showTalk} speech={speech} dizzyActive={microPlay.dizzyActive}
              poseKey={activePoseKey}
              phase={displayMood === 'working' || displayMood === 'reading' ? tapCount : 0}
              particles={livingFx.particles} surpriseHalo={livingFx.surpriseHalo} treatActive={livingFx.treatActive}
              activeTrick={tricks.activeTrick} tarsHumorPct={tricks.tarsHumorPct} />
            <span class="oasis-pet-plinth" aria-hidden="true" />
          </button>
        </PetWalkStage>
        {marketPreview.length > 0 && <PetMarketPreview marketPreview={marketPreview} isZh={isZh} />}
        {projection.controls}
        <PetMoodPicker preview={preview} locale={locale} t={t} reset={resetPreview} />
        {!customEntry && styleIds.length > 1 && (
          <div class="oasis-pet-styles" role="group" aria-label={activeName} onMouseLeave={() => setHoverStyle(null)}>
            {styleIds.map((st) => (
              <button key={st} type="button" disabled={!!wake} data-active={String(selectedStyle === st)} aria-pressed={selectedStyle === st}
                onMouseEnter={() => { if (!resting && !walk.moving) setHoverStyle(st); }}
                onClick={() => { projection.dismiss(st === 'auto'); surprise.cancelMontage(); clearPokeTimers(); setTapCount(0); setHoverStyle(null); void onPetChange({ style: st }); }}>
                <span class="oasis-pet-style-dot" data-style={st} aria-hidden="true" />{resolvePetStyleLabel(st, locale)}
              </button>
            ))}
            <button type="button" disabled={!!wake} class="oasis-pet-surprise-btn" data-rolling={surprise.rolling ? '1' : '0'} onClick={() => { if (resting) { wakeFirst(); return; } if (inHologram) projection.dismiss(true); surprise.triggerSurprise(); }}>
              {isZh ? zh('✦ 随机盲盒') : '✦ Surprise'}
            </button>
          </div>
        )}
        <div class="oasis-pet-actions" role="group" aria-label={isZh ? zh('伴侣互动') : 'Companion actions'}>
          <button type="button" class="oasis-pet-action-btn" onClick={() => { if (resting) { wakeFirst(); return; } setWalkingLoop(false); if (inHologram) exitHologram('rain'); tricks.triggerSignatureTrick(); }}>{customEntry ? (isZh ? zh('✦ 互动') : '✦ Play') : (isZh ? zh(PET_PLAY_LABELS[character][1]) : PET_PLAY_LABELS[character][0])}</button>
          <button type="button" class="oasis-pet-action-btn" onClick={resting ? wakeFirst : handleChat}>{isZh ? zh('💬 聊一句') : '💬 Chat'}</button>
          <button type="button" class="oasis-pet-action-btn" onClick={() => { if (resting) { wakeFirst(); return; } setWalkingLoop(false); if (inHologram) exitHologram('coat'); tricks.triggerDance(); }}>{isZh ? zh('♪ 欢庆舞') : '♪ Dance'}</button>
          {canNavigate && <button type="button" class="oasis-pet-action-btn" disabled={!customEntry && !canWalk}
            data-active={walkingLoop ? '1' : '0'} aria-pressed={walkingLoop} onClick={() => runNavPlay('stroll')}>
            {walkingLoop ? (isZh ? zh('⏹ 停止步行') : '⏹ Stop Walk') : (isZh ? zh('🐾 持续步行') : '🐾 Walk')}</button>}
          {canNavigate && nativeLive && (customEntry || !walk.forward) && <button type="button" class="oasis-pet-action-btn" onClick={() => runNavPlay('chase')}>{isZh ? zh('🎯 追光标') : '🎯 Chase'}</button>}
        </div>
      </div>

      <PetRosterStrip selectedCharacter={rawChar} activeStagePack={activeStagePack} isDark={isDark} isZh={isZh} locale={locale}
        petArt={petArt} customPets={snapshot.desktopPetCustom} customResolvedArt={customResolvedArt} subFor={subFor}
        onSelect={(nextChar) => { setTapCount(0); setPokeFlash(false); void onPetChange({ character: nextChar }); }}
        onDeleteCustom={typeof api.deleteCustomPet === 'function' ? (slug) => { void api.deleteCustomPet!(slug).then((r) => { if (r && typeof r === 'object' && 'ok' in r && !r.ok) setQuipText((r as { error?: string }).error || (isZh ? zh('删除自定义伴侣失败') : 'Failed to remove companion')); }).catch(() => setQuipText(isZh ? zh('删除自定义伴侣失败') : 'Failed to remove companion')); } : undefined}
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
const arePetCardPropsEqual = (a: DesktopPetCardProps, b: DesktopPetCardProps): boolean => a.isDark === b.isDark && a.snapshot === b.snapshot;
export const DesktopPetCard = memo(DesktopPetCardImpl, arePetCardPropsEqual);
