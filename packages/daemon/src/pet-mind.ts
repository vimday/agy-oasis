import type { DesktopPetCharacter, DesktopPetTemperament, OasisPetQuips, ScenePreset } from '@agy-oasis/protocol';
import type { DesktopPetMood, PetClickZone, PetFoleyKind } from './desktop-pet-helpers.js';
import {
  FlowCadenceTracker, GitBranchCache, QuipShuffleBag, TOOL_CATEGORY, cameoStyleFor, classifyToolFamily,
  interpolateContextQuip, localDateKey, type PetQuipContext, type ToolFamily,
} from './pet-mind-helpers.js';
import { getPetQuipPool, type PetQuipCategory } from './pet-quip-bank.js';

export { FlowCadenceTracker, GitBranchCache, QuipShuffleBag, classifyToolFamily, interpolateContextQuip, type PetQuipContext, type ToolFamily };

export interface PetMindEventOut {
  readonly kind: 'poke' | 'tool' | 'done' | 'waiting' | 'error' | 'speech' | 'dance';
  readonly quip: string;
  readonly category: PetQuipCategory;
  readonly durationMs: number;
  readonly stageMood?: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle';
  readonly passive?: boolean;
  readonly urgent?: boolean;
  readonly taskDurationSec?: number;
  readonly cameo?: string;
  readonly challenge?: 'fistBump';
  readonly hop?: boolean;
  readonly cadence?: number;
  readonly foley?: PetFoleyKind;
}

export interface PetMindTelemetryInput {
  readonly character: DesktopPetCharacter;
  readonly isZh: boolean;
  readonly scene: ScenePreset;
  readonly visible: boolean;
  readonly conversationId: string | null;
  readonly mood: DesktopPetMood;
  readonly tps: number | null;
  readonly ctxPct: number | null;
  readonly quota5hRemaining: number | null;
  readonly activeSubagents: number;
  readonly todayFocusMinutes: number;
  readonly dailyGoalMinutes: number;
  readonly humorPct?: number;
  readonly temperament?: DesktopPetTemperament;
  readonly marketRegime?: 'marketUp' | 'marketDown' | 'marketCalm' | null;
  readonly marketBigMoveKey?: string | null;
  readonly context?: PetQuipContext;
  readonly customQuips?: OasisPetQuips;
}

export interface PetMindHookInput {
  readonly character: DesktopPetCharacter;
  readonly isZh: boolean;
  readonly scene: ScenePreset;
  readonly conversationId: string;
  readonly hookEventName: string;
  readonly prevMood: DesktopPetMood;
  readonly nextMood: DesktopPetMood;
  readonly toolName: string;
  readonly isDoneStop: boolean;
  readonly tps: number | null;
  readonly humorPct?: number;
  readonly temperament?: DesktopPetTemperament;
  readonly context?: PetQuipContext;
  readonly customQuips?: OasisPetQuips;
}

export interface PetMindOptions {
  readonly nowMs?: () => number;
  readonly rng?: () => number;
}

export class PetMind {
  private readonly now: () => number;
  private readonly rng: () => number;
  private readonly bag: QuipShuffleBag;
  private readonly cooldowns = new Map<string, number>();
  private readonly hadErrorByConv = new Map<string, number>();
  private readonly taskStartedAtByConv = new Map<string, number>();
  private readonly highCtxArmed = new Map<string, number>(); // 0=unfired, 1=fired80, 2=fired92
  private readonly cadence = new FlowCadenceTracker(2000);
  private lastSpeechAt = 0; private lastHookSpeechAt = 0; private nextSpontaneousAt = 0;
  private lastToolFamily: ToolFamily | null = null; private lastToolQuipAt = 0;
  private lastMorningDate = ''; private lastFocusGoalDate = ''; private lastHydrationKey = '';
  private idleSinceMs: number | null = null;
  private pokeStreak = 0; private lastPokeAt = 0; private completionStreak = 0; private lastCompletionAt = 0;
  private toolBurstTimes: number[] = []; private quotaLowArmed = true;

  constructor(opts: PetMindOptions = {}) {
    this.now = opts.nowMs ?? (() => Date.now());
    this.rng = opts.rng ?? Math.random;
    this.bag = new QuipShuffleBag(this.rng);
  }

  private pickLine(
    character: DesktopPetCharacter, category: PetQuipCategory, isZh: boolean, humorPct = 75,
    ctx?: PetQuipContext, customQuips?: OasisPetQuips,
  ): string {
    const pool = getPetQuipPool(character, category, isZh, humorPct, customQuips);
    const tierTag = character === 'tars' ? `:${humorPct}` : '';
    const base = pool[this.bag.next(`${character}${tierTag}:${isZh ? 'z' : 'e'}:${category}`, pool.length)] ?? pool[0] ?? '';
    return interpolateContextQuip(base, category, isZh, ctx, this.rng);
  }
  private canFire(key: string, _cooldownMs: number, nowMs: number): boolean { return nowMs >= (this.cooldowns.get(key) ?? 0); }
  private markFired(key: string, cooldownMs: number, nowMs: number, isHook = false): void {
    this.cooldowns.set(key, nowMs + cooldownMs); this.lastSpeechAt = nowMs;
    if (isHook) this.lastHookSpeechAt = nowMs;
    if (this.cooldowns.size > 128) { const k = this.cooldowns.keys().next().value; if (k !== undefined) this.cooldowns.delete(k); }
  }
  private emit(
    character: DesktopPetCharacter, isZh: boolean, category: PetQuipCategory, kind: PetMindEventOut['kind'],
    durationMs: number, cooldownKey: string, cooldownMs: number, stageMood?: PetMindEventOut['stageMood'],
    isHook = false, passive = false, humorPct = 75, extra?: Partial<PetMindEventOut>,
    ctx?: PetQuipContext, customQuips?: OasisPetQuips,
  ): PetMindEventOut {
    this.markFired(cooldownKey, cooldownMs, this.now(), isHook);
    return {
      kind, category, quip: this.pickLine(character, category, isZh, humorPct, ctx, customQuips), durationMs,
      ...(stageMood ? { stageMood } : {}), ...(passive ? { passive: true } : {}), ...extra,
    };
  }
  private measureTaskSec(conversationId: string, nowMs: number, clear: boolean): number {
    const started = this.taskStartedAtByConv.get(conversationId);
    if (clear) this.taskStartedAtByConv.delete(conversationId);
    return typeof started === 'number' ? Math.max(0, Math.round((nowMs - started) / 1000)) : 0;
  }

  onChat(character: DesktopPetCharacter, isZh: boolean, marketRegime?: 'marketUp' | 'marketDown' | 'marketCalm' | null, humorPct = 75, ctx?: PetQuipContext, customQuips?: OasisPetQuips): PetMindEventOut {
    const useMkt = Boolean(marketRegime && this.rng() < 0.25);
    return this.emit(character, isZh, useMkt ? marketRegime! : 'spontaneous', 'speech', 4800, 'chat', 0, undefined, false, false, humorPct, undefined, ctx, customQuips);
  }

  onPoke(character: DesktopPetCharacter, isZh: boolean, incomingStreak?: number, zone?: PetClickZone, humorPct = 75, customQuips?: OasisPetQuips): PetMindEventOut {
    const nowMs = this.now();
    this.idleSinceMs = null;
    this.pokeStreak = typeof incomingStreak === 'number' && Number.isFinite(incomingStreak) && incomingStreak >= 1
      ? Math.round(incomingStreak) : (nowMs - this.lastPokeAt <= 3500 ? this.pokeStreak + 1 : 1);
    this.lastPokeAt = nowMs;
    const zoneCat: PetQuipCategory = zone === 'head' ? 'headPat' : zone === 'belly' ? 'bellyTickle'
      : (zone && zone !== 'body') ? zone : 'poke1';
    const cat: PetQuipCategory = this.pokeStreak >= 10 ? 'poke10' : this.pokeStreak >= 6 ? 'poke6'
      : this.pokeStreak >= 3 ? 'poke3' : zoneCat;
    const dur = cat === 'poke10' ? 3400 : cat === 'poke6' ? 3000 : cat === 'poke3' ? 2800 : 2400;
    return this.emit(character, isZh, cat, 'poke', dur, 'poke', 0, 'happy', false, false, humorPct, undefined, undefined, customQuips);
  }

  onBondUp(character: DesktopPetCharacter, isZh: boolean, level: number, humorPct = 75, customQuips?: OasisPetQuips): PetMindEventOut {
    const line = this.pickLine(character, 'bondUp', isZh, humorPct, undefined, customQuips);
    const tagged = line.includes(`Lv.${level}`) ? line : `♥ Lv.${level} · ${line}`;
    this.markFired('bondUp', 0, this.now());
    return { kind: 'dance', category: 'bondUp', quip: tagged.slice(0, 64), durationMs: 3200, stageMood: 'happy', urgent: true, foley: 'done' };
  }

  onHook(input: PetMindHookInput): PetMindEventOut | null {
    const nowMs = this.now();
    const { character, isZh, scene, conversationId, hookEventName, prevMood, nextMood, toolName, isDoneStop, tps, context, customQuips } = input;
    const humorPct = input.humorPct ?? 75, isZen = scene === 'zen';
    const emitH = (cat: PetQuipCategory, k: PetMindEventOut['kind'], dur: number, cKey: string, cMs: number, sm?: PetMindEventOut['stageMood'], isH = false, extra?: Partial<PetMindEventOut>) =>
      this.emit(character, isZh, cat, k, dur, cKey, cMs, sm, isH, false, humorPct, extra, context, customQuips);

    if (hookEventName === 'PreInvocation' || ((nextMood === 'working' || nextMood === 'reading') && (prevMood === 'idle' || prevMood === 'happy' || prevMood === 'error'))) {
      if (!this.taskStartedAtByConv.has(conversationId) || hookEventName === 'PreInvocation') {
        this.taskStartedAtByConv.set(conversationId, nowMs);
        if (this.taskStartedAtByConv.size > 64) { const k = this.taskStartedAtByConv.keys().next().value; if (k !== undefined) this.taskStartedAtByConv.delete(k); }
      }
    }

    // 1. Error rising edge (always permitted, even in Zen)
    if (nextMood === 'error' && prevMood !== 'error') {
      const taskDurationSec = this.measureTaskSec(conversationId, nowMs, true);
      this.completionStreak = 0;
      this.hadErrorByConv.set(conversationId, nowMs);
      if (this.hadErrorByConv.size > 64) { const k = this.hadErrorByConv.keys().next().value; if (k !== undefined) this.hadErrorByConv.delete(k); }
      if (this.canFire('error', 4000, nowMs)) return emitH('error', 'error', 2800, 'error', 4000, 'error', false, { urgent: true, taskDurationSec, foley: 'error' });
      return null;
    }

    // 2. Error -> Recovery celebration (always permitted; Rocky auto-offers Fist-My-Bump)
    if (this.hadErrorByConv.has(conversationId) && (nextMood === 'happy' || isDoneStop || (hookEventName === 'PostToolUse' && nextMood !== 'error'))) {
      const taskDurationSec = this.measureTaskSec(conversationId, nowMs, nextMood === 'happy' || isDoneStop);
      this.hadErrorByConv.delete(conversationId);
      if (this.canFire(`rec:${conversationId}`, 20_000, nowMs)) {
        const rockyOffer = character === 'rocky' && !isZen;
        return emitH('errorRecovery', isZen ? 'done' : 'dance', 3000, `rec:${conversationId}`, 20_000, 'happy', false, {
          ...(taskDurationSec >= 20 ? { urgent: true, taskDurationSec } : { taskDurationSec }),
          ...(rockyOffer ? { challenge: 'fistBump', foley: 'bumpOffer' } : { foley: 'done' }),
        });
      }
    }

    // 3. Waiting approval gate (always permitted, urgent Edge Peek 2.0 step-out)
    if (nextMood === 'waiting' && prevMood !== 'waiting') {
      const taskDurationSec = this.measureTaskSec(conversationId, nowMs, false);
      if (this.canFire('waiting', 8000, nowMs)) return emitH('waiting', 'waiting', 2800, 'waiting', 8000, 'awaiting', false, { urgent: true, taskDurationSec, foley: 'waiting' });
      return null;
    }

    // 4. Wake from >= 10m idle, morning greeting, or PreInvocation Enter-hop
    const isWakeHook = hookEventName === 'SessionStart' || hookEventName === 'PreInvocation' || hookEventName === 'PreToolUse';
    const invSample = hookEventName === 'PreInvocation' ? this.cadence.record(nowMs) : null;
    if (isWakeHook && !isZen && input.temperament !== 'quiet') {
      const hr = new Date(nowMs).getHours(), today = localDateKey(nowMs);
      if (hr >= 5 && hr <= 10 && this.lastMorningDate !== today) {
        this.lastMorningDate = today; this.idleSinceMs = null;
        return emitH('morning', 'speech', 3200, 'morning', 60_000, undefined, false, invSample ? { hop: true, cadence: invSample.cadence } : undefined);
      }
      if (this.idleSinceMs !== null && nowMs - this.idleSinceMs >= 600_000 && this.canFire('idleWake', 600_000, nowMs)) {
        this.idleSinceMs = null;
        return emitH('idleWake', 'speech', 2600, 'idleWake', 600_000, undefined, false, invSample ? { hop: true, cadence: invSample.cadence } : undefined);
      }
      if ((hr >= 23 || hr <= 4) && hookEventName === 'SessionStart' && this.canFire('lateNight', 2_100_000, nowMs)) {
        this.idleSinceMs = null; return emitH('lateNight', 'speech', 3000, 'lateNight', 2_100_000);
      }
      if (invSample) { this.idleSinceMs = null; return { kind: 'tool', category: 'codingFlow', quip: '', durationMs: 900, hop: true, cadence: invSample.cadence }; }
    }
    if (nextMood !== 'idle') this.idleSinceMs = null;

    // 5. Done / streak / cameo / fast-speed triumph on completion
    if ((nextMood === 'happy' && prevMood !== 'happy') || isDoneStop) {
      const taskDurationSec = this.measureTaskSec(conversationId, nowMs, true);
      const urgentMeta = taskDurationSec >= 20 ? { urgent: true, taskDurationSec } : { taskDurationSec };
      this.completionStreak = nowMs - this.lastCompletionAt <= 180_000 ? this.completionStreak + 1 : 1;
      this.lastCompletionAt = nowMs;
      if (!isZen && (this.completionStreak === 3 || this.completionStreak === 5 || this.completionStreak % 5 === 0) && this.canFire('streak', 45_000, nowMs)) {
        const cameo = this.completionStreak % 5 === 0 && this.canFire('cameo', 3_600_000, nowMs) ? cameoStyleFor(character) : undefined;
        if (cameo) this.cooldowns.set('cameo', nowMs + 3_600_000);
        const rockyOffer = character === 'rocky';
        return emitH('streak', 'dance', 3200, 'streak', 45_000, 'happy', false, {
          ...urgentMeta, ...(cameo ? { cameo } : {}), ...(rockyOffer ? { challenge: 'fistBump', foley: 'bumpOffer' } : { foley: cameo ? 'cameo' : 'done' }),
        });
      }
      if (!isZen && tps !== null && tps >= 100 && this.canFire('fastSpeed', 180_000, nowMs)) return emitH('fastSpeed', 'done', 2800, 'fastSpeed', 180_000, 'happy', false, { ...urgentMeta, foley: 'done' });
      if (this.canFire('done', 4000, nowMs)) return emitH('done', 'done', 2600, 'done', 4000, 'happy', false, { ...urgentMeta, foley: 'done' });
      return null;
    }

    // 6. Contextual tool family banter & Flow Cadence resonance (quiet temperament suppresses passive banter)
    if (!isZen && input.temperament !== 'quiet' && hookEventName === 'PreToolUse' && toolName.trim()) {
      const flow = this.cadence.record(nowMs);
      this.toolBurstTimes = this.toolBurstTimes.filter((t) => nowMs - t <= 12_000);
      this.toolBurstTimes.push(nowMs);
      if (this.toolBurstTimes.length >= 5 && this.canFire('codingFlow', 90_000, nowMs)) {
        this.toolBurstTimes = []; return emitH('codingFlow', 'tool', 2400, 'codingFlow', 90_000, 'working', false, { cadence: flow.cadence });
      }
      const family = classifyToolFamily(toolName), familyChanged = family !== this.lastToolFamily;
      const globalReady = nowMs - this.lastToolQuipAt >= 16_000, famKey = `tool:${family}`;
      if ((familyChanged || globalReady) && this.canFire(famKey, 12_000, nowMs) && nowMs - this.lastToolQuipAt >= 6000) {
        this.lastToolFamily = family; this.lastToolQuipAt = nowMs;
        return emitH(TOOL_CATEGORY[family], 'tool', 2400, famKey, 12_000, family === 'search' ? 'reading' : 'working', true, { cadence: flow.cadence });
      }
    }
    return null;
  }

  onTelemetryTick(input: PetMindTelemetryInput): PetMindEventOut | null {
    const nowMs = this.now();
    if (!input.visible) return null;
    if (input.mood === 'idle') { if (this.idleSinceMs === null) this.idleSinceMs = nowMs; }
    else this.idleSinceMs = null;
    if (input.scene === 'zen') return null;
    const humorPct = input.humorPct ?? 75;
    const emitT = (cat: PetQuipCategory, k: PetMindEventOut['kind'], dur: number, cKey: string, cMs: number, sm?: PetMindEventOut['stageMood'], passive = false, extra?: Partial<PetMindEventOut>) =>
      this.emit(input.character, input.isZh, cat, k, dur, cKey, cMs, sm, false, passive, humorPct, extra, input.context, input.customQuips);

    // High context pressure (>=80% and >=92%)
    if (input.conversationId && input.ctxPct !== null) {
      const tier = this.highCtxArmed.get(input.conversationId) ?? 0;
      if (input.ctxPct < 70 && tier > 0) this.highCtxArmed.set(input.conversationId, 0);
      else if ((input.ctxPct >= 92 && tier < 2) || (input.ctxPct >= 80 && tier < 1)) {
        if (this.canFire(`ctx:${input.conversationId}`, 600_000, nowMs)) {
          this.highCtxArmed.set(input.conversationId, input.ctxPct >= 92 ? 2 : 1);
          if (this.highCtxArmed.size > 64) { const k = this.highCtxArmed.keys().next().value; if (k !== undefined) this.highCtxArmed.delete(k); }
          return emitT('highCtx', 'speech', 3000, `ctx:${input.conversationId}`, 600_000);
        }
      }
    }

    // Quota low reminder (<= 20%)
    if (input.quota5hRemaining !== null) {
      if (input.quota5hRemaining > 0.3) this.quotaLowArmed = true;
      else if (input.quota5hRemaining <= 0.2 && this.quotaLowArmed && this.canFire('quotaLow', 1_800_000, nowMs)) {
        this.quotaLowArmed = false; return emitT('quotaLow', 'speech', 3000, 'quotaLow', 1_800_000);
      }
    }

    if (input.mood === 'working' && input.tps !== null && input.tps >= 100 && this.canFire('fastSpeed', 180_000, nowMs)) return emitT('fastSpeed', 'speech', 2600, 'fastSpeed', 180_000);
    if (input.activeSubagents >= 2 && this.canFire('subagentBurst', 240_000, nowMs)) return emitT('subagentBurst', 'speech', 2600, 'subagentBurst', 240_000);

    const today = localDateKey(nowMs);
    if (input.dailyGoalMinutes > 0 && input.todayFocusMinutes >= input.dailyGoalMinutes && this.lastFocusGoalDate !== today) {
      this.lastFocusGoalDate = today;
      return emitT('focusMilestone', 'dance', 3200, 'focusGoal', 3_600_000, 'happy', false, { cameo: cameoStyleFor(input.character), foley: 'cameo' });
    }

    const hr = new Date(nowMs).getHours();
    if ((hr >= 23 || hr <= 4) && input.mood !== 'idle' && this.canFire('lateNight', 2_100_000, nowMs)) return emitT('lateNight', 'speech', 3000, 'lateNight', 2_100_000);

    if (input.character === 'golden' && input.todayFocusMinutes >= 50) {
      const hKey = `${today}:${Math.floor(input.todayFocusMinutes / 50)}`;
      if (this.lastHydrationKey !== hKey && this.canFire('hydration', 2_400_000, nowMs)) {
        this.lastHydrationKey = hKey; return emitT('hydration', 'speech', 4200, 'hydration', 2_400_000, undefined, false, { foley: 'hydration' });
      }
    }

    if (input.temperament === 'quiet') return null;

    if (input.marketRegime && input.marketBigMoveKey && nowMs - this.lastSpeechAt >= 45_000 && this.canFire(`mkt:${input.marketBigMoveKey}`, 600_000, nowMs)) {
      return emitT(input.marketRegime, 'speech', 5000, `mkt:${input.marketBigMoveKey}`, 600_000, undefined, true);
    }

    if (input.mood === 'idle' || input.mood === 'working' || input.mood === 'reading') {
      const idle = input.mood === 'idle', paceMul = input.temperament === 'playful' ? 0.72 : 1.0;
      if (this.nextSpontaneousAt === 0) this.nextSpontaneousAt = nowMs + Math.round((28_000 + Math.floor(this.rng() * 14_000)) * paceMul);
      const hookQuietOk = nowMs - this.lastHookSpeechAt >= Math.round((idle ? 18_000 : 28_000) * paceMul);
      const speechQuietOk = nowMs - this.lastSpeechAt >= Math.round((idle ? 30_000 : 42_000) * paceMul);
      if (nowMs >= this.nextSpontaneousAt && hookQuietOk && speechQuietOk) {
        const useMkt = Boolean(input.marketRegime && this.canFire('marketQuip', 240_000, nowMs) && this.rng() < 0.32);
        const cat: PetQuipCategory = useMkt ? input.marketRegime! : 'spontaneous';
        this.nextSpontaneousAt = nowMs + Math.round((idle ? 55_000 + Math.floor(this.rng() * 40_000) : 75_000 + Math.floor(this.rng() * 45_000)) * paceMul);
        return emitT(cat, 'speech', 4800, useMkt ? 'marketQuip' : 'spontaneous', useMkt ? 240_000 : 45_000, undefined, true);
      }
    }
    return null;
  }

  reset(): void {
    this.cooldowns.clear(); this.hadErrorByConv.clear(); this.taskStartedAtByConv.clear(); this.highCtxArmed.clear(); this.bag.clear(); this.cadence.reset();
    this.lastSpeechAt = 0; this.lastHookSpeechAt = 0; this.nextSpontaneousAt = 0; this.lastToolFamily = null; this.lastToolQuipAt = 0;
    this.lastHydrationKey = ''; this.lastMorningDate = ''; this.lastFocusGoalDate = ''; this.idleSinceMs = null;
    this.pokeStreak = 0; this.lastPokeAt = 0; this.completionStreak = 0; this.lastCompletionAt = 0; this.toolBurstTimes = []; this.quotaLowArmed = true;
  }
}
