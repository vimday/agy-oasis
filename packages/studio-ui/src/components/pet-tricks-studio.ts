import { toZhTw } from '@agy-oasis/i18n/studio';
import type { DesktopPetCharacter, OasisPetQuips } from '@agy-oasis/protocol/browser';
import type { DesktopPetStyleId, VectorCompanionId } from '@agy-oasis/sensory-engine';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { useStudioApi } from '../studio-context.js';
import type { DesktopPetBondState } from '../types.js';
import { playSignatureSound, sendNativePetPlay } from './pet-card-helpers.js';
import { pickStudioQuip } from './pet-quips-studio.js';

export type StudioPetTrickKind =
  | 'none'
  | 'tars-dial'
  | 'rocky-challenge'
  | 'rocky-bump'
  | 'whale-feast'
  | 'joi-rain'
  | 'pup-fetch'
  | 'golden-catch'
  | 'ai-claude-audit'
  | 'ai-gemini-prism'
  | 'ai-chatgpt-plan'
  | 'ai-grok-roast'
  | 'dance';

const TARS_HUMOR_STEPS = [0, 60, 75, 90, 100] as const;
const BOND_LEVELS = [0, 12, 30, 60, 100] as const;

const TARS_QUIPS: Readonly<Record<number, readonly [string, string]>> = {
  0: ['Humor 0%: Honesty 90%. All telemetry.', '幽默度 0%：诚实度 90%，绝对冷静。'],
  60: ['Humor 60%: Knock, knock, Cooper.', '幽默度 60%：笃笃，库珀。冷笑话待机。'],
  75: ['Humor 75%: I have a cue light ◈', '幽默度 75%：我有笑话提示灯 ◈'],
  90: ['Humor 90%: 67 RPM? Necessary ◈', '幽默度 90%：67 RPM 对接？必须的 ◈'],
  100: ['Humor 100%! Miller’s Planet pinwheel! ◈', '幽默度 100%！米勒星风车滚翻全开！◈'],
};

export function tarsHumorQuip(pct: number, isZh: boolean, locale?: string): string {
  const line = (TARS_QUIPS[pct] ?? TARS_QUIPS[100]!)[isZh ? 1 : 0];
  return locale === 'zh-TW' ? toZhTw(line) : line;
}

export function resolveBondLevel(xp: number): number {
  let lv = 1;
  for (let i = 1; i < BOND_LEVELS.length; i += 1) if (xp >= BOND_LEVELS[i]!) lv = i + 1;
  return lv;
}

export function usePetSignatureTricks(opts: {
  resting?: boolean;
  character: VectorCompanionId;
  rawChar?: DesktopPetCharacter;
  customQuips?: OasisPetQuips;
  isZh: boolean;
  locale?: string;
  nativeLive: boolean;
  canChime: boolean;
  volume: number;
  serverBond?: DesktopPetBondState;
  setQuipText: (text: string) => void;
  showCameo: (style: DesktopPetStyleId, durationMs?: number) => void;
  spawnBurst: (count: number, charId: VectorCompanionId, prism?: boolean) => void;
  triggerSpin: () => void;
  triggerTreat: () => void;
  clearPokeTimers: () => void;
}) {
  const {
    character, rawChar = character, customQuips, isZh, locale = isZh ? 'zh-CN' : 'en', nativeLive, canChime, volume, serverBond,
    setQuipText, showCameo, spawnBurst, triggerSpin, triggerTreat, clearPokeTimers,
  } = opts;
  const isCustom = String(rawChar).startsWith('custom:');
  const fmtZh = useCallback((s: string) => (locale === 'zh-TW' ? toZhTw(s) : s), [locale]);
  const api = useStudioApi();
  const [activeTrick, setActiveTrick] = useState<StudioPetTrickKind>('none');
  const [tarsHumorPct, setTarsHumorPct] = useState<number>(() => serverBond?.humorPct ?? 75);
  const [localDeltaMap, setLocalDeltaMap] = useState<Partial<Record<string, number>>>({});
  const [bondLevelUp, setBondLevelUp] = useState(false);
  const trickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const joiStepRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lvUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevServerXpRef = useRef<Partial<Record<string, number>>>({});
  const prevBondRef = useRef<{ char: string; lv: number }>({ char: String(rawChar), lv: 1 });
  const pupCountRef = useRef(0);
  const whaleCountRef = useRef(0);

  const clearTrickTimers = useCallback(() => {
    if (trickTimerRef.current) { clearTimeout(trickTimerRef.current); trickTimerRef.current = null; }
    if (joiStepRef.current) { clearTimeout(joiStepRef.current); joiStepRef.current = null; }
  }, []);

  const clearTimers = useCallback(() => {
    clearTrickTimers();
    if (lvUpTimerRef.current) { clearTimeout(lvUpTimerRef.current); lvUpTimerRef.current = null; }
  }, [clearTrickTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);
  useEffect(() => { clearTimers(); setActiveTrick('none'); setBondLevelUp(false); }, [rawChar, clearTimers, opts.resting]);
  useEffect(() => {
    if (typeof serverBond?.humorPct === 'number') setTarsHumorPct(serverBond.humorPct);
  }, [serverBond?.humorPct]);

  const serverXp = serverBond?.byCharacter?.[rawChar]?.xp ?? 0;
  useEffect(() => {
    const prev = prevServerXpRef.current[rawChar] ?? 0;
    if (serverXp !== prev) {
      prevServerXpRef.current[rawChar] = serverXp;
      if (serverXp > prev) {
        setLocalDeltaMap((m) => (m[rawChar] ? { ...m, [rawChar]: 0 } : m));
      }
    }
  }, [rawChar, serverXp]);

  const addLocalXp = useCallback((delta: number) => {
    setLocalDeltaMap((prev) => ({ ...prev, [rawChar]: (prev[rawChar] ?? 0) + delta }));
  }, [rawChar]);

  const setTimedTrick = useCallback((kind: StudioPetTrickKind, ms: number) => {
    clearTrickTimers();
    setActiveTrick(kind);
    trickTimerRef.current = setTimeout(() => { trickTimerRef.current = null; setActiveTrick('none'); }, ms);
    (trickTimerRef.current as unknown as { unref?: () => void }).unref?.();
  }, [clearTrickTimers]);

  const triggerSignatureTrick = useCallback(() => {
    clearPokeTimers();
    addLocalXp(5);
    let burst = 5, prism = true, soundKind: 'trick' | 'dance' = 'trick';
    let payload: { humorPct?: number } | undefined;
    if (isCustom) {
      setTimedTrick('dance', 1800);
      setQuipText(pickStudioQuip(character, 'complete', isZh, { locale, custom: true, customQuips }));
      burst = 5;
    } else if (character === 'tars') {
      const idx = TARS_HUMOR_STEPS.indexOf(tarsHumorPct as (typeof TARS_HUMOR_STEPS)[number]);
      const nextPct = TARS_HUMOR_STEPS[((idx >= 0 ? idx : 2) + 1) % TARS_HUMOR_STEPS.length]!;
      setTarsHumorPct(nextPct);
      setTimedTrick('tars-dial', 2200);
      setQuipText(tarsHumorQuip(nextPct, isZh, locale));
      if (nextPct === 100) { triggerSpin(); showCameo('endurance', 1500); soundKind = 'dance'; }
      burst = nextPct === 100 ? 6 : 3; prism = nextPct >= 90; payload = { humorPct: nextPct };
    } else if (character === 'rocky') {
      setTimedTrick('rocky-challenge', 3500);
      setQuipText(isZh ? fmtZh('碰个拳！快点我！👊') : 'Fist my bump! Tap me! 👊');
      burst = 4; prism = false;
    } else if (character === 'whale') {
      whaleCountRef.current += 1;
      setTimedTrick('whale-feast', 2400); triggerTreat();
      showCameo(whaleCountRef.current % 2 === 0 ? 'r1' : 'plush', 1650);
      setQuipText(isZh ? fmtZh('泡泡喷泉！开吃热腾腾白米饭！🫧🍚') : 'Bubble fountain & steaming rice! 🫧🍚');
      burst = 6;
    } else if (character === 'joi') {
      setTimedTrick('joi-rain', 2400); showCameo('rain', 1050);
      const curated: readonly DesktopPetStyleId[] = ['cyber', 'noir', 'sync', 'coat'];
      const pick = curated[Math.floor(Math.random() * curated.length)]!;
      joiStepRef.current = setTimeout(() => { joiStepRef.current = null; showCameo(pick, 1250); }, 1050);
      (joiStepRef.current as unknown as { unref?: () => void }).unref?.();
      setQuipText(isZh ? fmtZh('雨夜同行——为你换一身装束 ✦') : 'Evening rain walk—soft wardrobe change ✦');
      burst = 6;
    } else if (character === 'golden') {
      setTimedTrick('golden-catch', 2100); triggerTreat(); showCameo('duo', 1800);
      setQuipText(isZh ? fmtZh('稳稳接住网球！双狗贴贴！🎾★') : 'Tennis catch! Besties huddle! 🎾★');
      burst = 6;
    } else if (character === 'claude' || character === 'gemini' || character === 'chatgpt' || character === 'grok') {
      const aiTrick: StudioPetTrickKind = character === 'claude' ? 'ai-claude-audit'
        : character === 'gemini' ? 'ai-gemini-prism'
        : character === 'chatgpt' ? 'ai-chatgpt-plan' : 'ai-grok-roast';
      setTimedTrick(aiTrick, 1900);
      setQuipText(pickStudioQuip(character, 'trick', isZh, { locale, customQuips }));
      burst = 6;
    } else {
      pupCountRef.current += 1;
      const duo = pupCountRef.current % 3 === 0;
      setTimedTrick('pup-fetch', 1950); triggerTreat();
      if (duo) showCameo('duo', 1600);
      setQuipText(duo
        ? (isZh ? fmtZh('叼回骨头啦！和小金毛贴贴！🦴♥') : 'Bone fetched! Besties cameo! 🦴♥')
        : (isZh ? fmtZh('咻——叼住小骨头冲刺回来！🦴♥') : 'Zoomie biscuit fetch! Got it! 🦴♥'));
    }
    spawnBurst(burst, character, prism);
    if (canChime) playSignatureSound(character, soundKind, volume);
    sendNativePetPlay(api, nativeLive, 'trick', payload);
  }, [
    addLocalXp, api, canChime, character, clearPokeTimers, customQuips, fmtZh, isCustom, isZh, locale, nativeLive,
    setQuipText, setTimedTrick, showCameo, spawnBurst, tarsHumorPct, triggerSpin, triggerTreat, volume,
  ]);

  const catchRockyBump = useCallback((): boolean => {
    if (isCustom || character !== 'rocky' || activeTrick !== 'rocky-challenge') return false;
    clearPokeTimers();
    addLocalXp(6);
    setTimedTrick('rocky-bump', 1200);
    showCameo('xenonite', 1500);
    const line = isZh ? fmtZh('超绝碰拳！太棒了！♬👊') : 'Fist my bump! AMAZE! ♬👊';
    setQuipText(line);
    spawnBurst(8, 'rocky', true);
    if (canChime) playSignatureSound('rocky', 'bump', volume);
    sendNativePetPlay(api, nativeLive, 'poke', { quip: line });
    return true;
  }, [activeTrick, addLocalXp, api, canChime, character, clearPokeTimers, fmtZh, isCustom, isZh, nativeLive, setQuipText, setTimedTrick, showCameo, spawnBurst, volume]);

  const triggerDance = useCallback(() => {
    clearPokeTimers();
    addLocalXp(5);
    setTimedTrick('dance', 1750);
    setQuipText(pickStudioQuip(character, 'dance', isZh, { locale, custom: isCustom, customQuips }));
    spawnBurst(6, character, true);
    if (canChime) playSignatureSound(character, 'dance', volume);
    sendNativePetPlay(api, nativeLive, 'dance');
  }, [addLocalXp, api, canChime, character, clearPokeTimers, customQuips, isCustom, isZh, locale, nativeLive, setQuipText, setTimedTrick, spawnBurst, volume]);

  const stepTarsHumor = useCallback((delta: 1 | -1) => {
    if (isCustom || character !== 'tars') return;
    clearPokeTimers();
    const curIdx = TARS_HUMOR_STEPS.indexOf(tarsHumorPct as (typeof TARS_HUMOR_STEPS)[number]);
    const nextIdx = Math.max(0, Math.min(TARS_HUMOR_STEPS.length - 1, (curIdx >= 0 ? curIdx : 2) + delta));
    const nextPct = TARS_HUMOR_STEPS[nextIdx]!;
    const quip = tarsHumorQuip(nextPct, isZh, locale);
    setTarsHumorPct(nextPct);
    addLocalXp(1);
    setTimedTrick('tars-dial', 2200);
    setQuipText(quip);
    if (nextPct === 100) { triggerSpin(); showCameo('endurance', 1400); }
    spawnBurst(nextPct === 100 ? 5 : 2, 'tars', nextPct >= 90);
    if (canChime) playSignatureSound('tars', nextPct === 100 ? 'dance' : 'trick', volume);
    sendNativePetPlay(api, nativeLive, 'trick', { humorPct: nextPct, quip });
  }, [addLocalXp, api, canChime, character, clearPokeTimers, isCustom, isZh, locale, nativeLive, setQuipText, setTimedTrick, showCameo, spawnBurst, tarsHumorPct, triggerSpin, volume]);

  const totalXp = serverXp + (localDeltaMap[rawChar] ?? 0);
  const bondLevel = Math.max(serverBond?.byCharacter?.[rawChar]?.level ?? 1, resolveBondLevel(totalXp));
  useEffect(() => {
    const prev = prevBondRef.current;
    if (prev.char === String(rawChar) && bondLevel > prev.lv) {
      setBondLevelUp(true);
      if (lvUpTimerRef.current) clearTimeout(lvUpTimerRef.current);
      lvUpTimerRef.current = setTimeout(() => { lvUpTimerRef.current = null; setBondLevelUp(false); }, 1400);
      (lvUpTimerRef.current as unknown as { unref?: () => void }).unref?.();
    }
    prevBondRef.current = { char: String(rawChar), lv: bondLevel };
  }, [rawChar, bondLevel]);

  return {
    activeTrick,
    tarsHumorPct,
    bondLevel,
    bondLevelUp,
    isRockyChallenge: character === 'rocky' && activeTrick === 'rocky-challenge',
    triggerSignatureTrick,
    catchRockyBump,
    triggerDance,
    stepTarsHumor,
    recordPokeXp: (delta = 2) => addLocalXp(delta),
  };
}
