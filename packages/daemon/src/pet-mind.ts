import type { DesktopPetCharacter, ScenePreset } from '@agy-oasis/protocol';
import type { DesktopPetMood, PetClickZone } from './desktop-pet-helpers.js';
import { getPetQuipPool, type PetQuipCategory } from './pet-quip-bank.js';

export type ToolFamily = 'test' | 'git' | 'web' | 'edit' | 'search' | 'shell';

export interface PetMindEventOut {
  readonly kind: 'poke' | 'tool' | 'done' | 'waiting' | 'error' | 'speech' | 'dance';
  readonly quip: string;
  readonly category: PetQuipCategory;
  readonly durationMs: number;
  readonly stageMood?: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle';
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
  readonly marketRegime?: 'marketUp' | 'marketDown' | 'marketCalm' | null;
  readonly marketBigMoveKey?: string | null;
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
}

export interface PetMindOptions {
  readonly nowMs?: () => number;
  readonly rng?: () => number;
}

function shuffledIndices(n: number, avoidFirst: number, rng: () => number): number[] {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  if (n > 1 && arr[0] === avoidFirst) {
    const swapIdx = 1 + Math.floor(rng() * (n - 1));
    [arr[0], arr[swapIdx]] = [arr[swapIdx]!, arr[0]!];
  }
  return arr;
}

export class QuipShuffleBag {
  private readonly bags = new Map<string, { order: number[]; cursor: number; lastIdx: number }>();
  constructor(private readonly rng: () => number = Math.random) {}

  next(key: string, poolSize: number): number {
    if (poolSize <= 1) return 0;
    let bag = this.bags.get(key);
    if (!bag || bag.order.length !== poolSize) {
      bag = { order: shuffledIndices(poolSize, -1, this.rng), cursor: 0, lastIdx: -1 };
      this.bags.set(key, bag);
    }
    if (bag.cursor >= bag.order.length) {
      bag.order = shuffledIndices(poolSize, bag.lastIdx, this.rng);
      bag.cursor = 0;
    }
    const idx = bag.order[bag.cursor++]!;
    bag.lastIdx = idx;
    return idx;
  }

  clear(): void { this.bags.clear(); }
}

const TEST_RE = /test|verify|check|typecheck|lint|pytest|vitest|jest|playwright|audit|validate|run_checks/i;
const GIT_RE = /\bgit\b|commit|push|pull_request|release|tag|merge|rebase|changelog/i;
const WEB_RE = /search_web|web_?search|fetch|browse|http|curl|docs|literature|openalex|arxiv|pubmed|research/i;
const EDIT_RE = /edit|write|create|patch|replace|apply_edits|refactor|insert|delete_file|rename/i;
const SEARCH_RE = /read|grep|glob|find|search|outline|slice|list|inspect|stat|scan|\bls\b/i;

export function classifyToolFamily(toolName: string): ToolFamily {
  const s = toolName.trim();
  if (!s) return 'shell';
  if (TEST_RE.test(s)) return 'test';
  if (GIT_RE.test(s)) return 'git';
  if (WEB_RE.test(s)) return 'web';
  if (EDIT_RE.test(s)) return 'edit';
  if (SEARCH_RE.test(s)) return 'search';
  return 'shell';
}

const TOOL_CATEGORY: Readonly<Record<ToolFamily, PetQuipCategory>> = {
  test: 'tool_test', git: 'tool_git', web: 'tool_web', edit: 'tool_edit', search: 'tool_search', shell: 'tool_shell',
};

function localDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export class PetMind {
  private readonly now: () => number;
  private readonly rng: () => number;
  private readonly bag: QuipShuffleBag;
  private readonly cooldowns = new Map<string, number>();
  private readonly hadErrorByConv = new Map<string, number>();
  private readonly highCtxArmed = new Map<string, number>(); // 0=unfired, 1=fired80, 2=fired92
  private lastSpeechAt = 0; private lastHookSpeechAt = 0; private nextSpontaneousAt = 0;
  private lastToolFamily: ToolFamily | null = null; private lastToolQuipAt = 0;
  private lastMorningDate = ''; private lastFocusGoalDate = ''; private idleSinceMs: number | null = null;
  private pokeStreak = 0; private lastPokeAt = 0; private completionStreak = 0; private lastCompletionAt = 0;
  private toolBurstTimes: number[] = []; private quotaLowArmed = true;

  constructor(opts: PetMindOptions = {}) {
    this.now = opts.nowMs ?? (() => Date.now());
    this.rng = opts.rng ?? Math.random;
    this.bag = new QuipShuffleBag(this.rng);
  }

  private pickLine(character: DesktopPetCharacter, category: PetQuipCategory, isZh: boolean): string {
    const pool = getPetQuipPool(character, category, isZh);
    return (pool[this.bag.next(`${character}:${isZh ? 'z' : 'e'}:${category}`, pool.length)] ?? pool[0] ?? '').slice(0, 64);
  }
  private canFire(key: string, _cooldownMs: number, nowMs: number): boolean { return nowMs >= (this.cooldowns.get(key) ?? 0); }
  private markFired(key: string, cooldownMs: number, nowMs: number, isHook = false): void {
    this.cooldowns.set(key, nowMs + cooldownMs); this.lastSpeechAt = nowMs;
    if (isHook) this.lastHookSpeechAt = nowMs;
    if (this.cooldowns.size > 128) { const k = this.cooldowns.keys().next().value; if (k !== undefined) this.cooldowns.delete(k); }
  }
  private emit(
    character: DesktopPetCharacter, isZh: boolean, category: PetQuipCategory, kind: PetMindEventOut['kind'],
    durationMs: number, cooldownKey: string, cooldownMs: number, stageMood?: PetMindEventOut['stageMood'], isHook = false,
  ): PetMindEventOut {
    this.markFired(cooldownKey, cooldownMs, this.now(), isHook);
    return { kind, category, quip: this.pickLine(character, category, isZh), durationMs, ...(stageMood ? { stageMood } : {}) };
  }

  onChat(character: DesktopPetCharacter, isZh: boolean, marketRegime?: 'marketUp' | 'marketDown' | 'marketCalm' | null): PetMindEventOut {
    const useMkt = Boolean(marketRegime && this.rng() < 0.25);
    const cat: PetQuipCategory = useMkt ? marketRegime! : 'spontaneous';
    return this.emit(character, isZh, cat, 'speech', 4800, 'chat', 0);
  }

  onPoke(character: DesktopPetCharacter, isZh: boolean, incomingStreak?: number, zone?: PetClickZone): PetMindEventOut {
    const nowMs = this.now();
    this.idleSinceMs = null;
    if (typeof incomingStreak === 'number' && Number.isFinite(incomingStreak) && incomingStreak >= 1) {
      this.pokeStreak = Math.round(incomingStreak);
    } else {
      this.pokeStreak = nowMs - this.lastPokeAt <= 3500 ? this.pokeStreak + 1 : 1;
    }
    this.lastPokeAt = nowMs;
    const cat: PetQuipCategory = this.pokeStreak >= 10 ? 'poke10' : this.pokeStreak >= 6 ? 'poke6'
      : this.pokeStreak >= 3 ? 'poke3' : zone === 'head' ? 'headPat' : zone === 'belly' ? 'bellyTickle' : 'poke1';
    const dur = cat === 'poke10' ? 3400 : cat === 'poke6' ? 3000 : cat === 'poke3' ? 2800 : 2400;
    return this.emit(character, isZh, cat, 'poke', dur, 'poke', 0, 'happy');
  }

  onBondUp(character: DesktopPetCharacter, isZh: boolean, level: number): PetMindEventOut {
    const line = this.pickLine(character, 'bondUp', isZh);
    const tagged = line.includes(`Lv.${level}`) ? line : `♥ Lv.${level} · ${line}`;
    this.markFired('bondUp', 0, this.now());
    return { kind: 'dance', category: 'bondUp', quip: tagged.slice(0, 64), durationMs: 3200, stageMood: 'happy' };
  }

  onHook(input: PetMindHookInput): PetMindEventOut | null {
    const nowMs = this.now();
    const { character, isZh, scene, conversationId, hookEventName, prevMood, nextMood, toolName, isDoneStop, tps } = input;
    const isZen = scene === 'zen';

    // 1. Error rising edge (always permitted, even in Zen)
    if (nextMood === 'error' && prevMood !== 'error') {
      this.completionStreak = 0;
      this.hadErrorByConv.set(conversationId, nowMs);
      if (this.hadErrorByConv.size > 64) {
        const k = this.hadErrorByConv.keys().next().value;
        if (k !== undefined) this.hadErrorByConv.delete(k);
      }
      if (this.canFire('error', 4000, nowMs)) {
        return this.emit(character, isZh, 'error', 'error', 2800, 'error', 4000, 'error');
      }
      return null;
    }

    // 2. Error -> Recovery celebration (always permitted)
    if (this.hadErrorByConv.has(conversationId) && (nextMood === 'happy' || isDoneStop || (hookEventName === 'PostToolUse' && nextMood !== 'error'))) {
      this.hadErrorByConv.delete(conversationId);
      if (this.canFire(`rec:${conversationId}`, 20_000, nowMs)) {
        return this.emit(character, isZh, 'errorRecovery', isZen ? 'done' : 'dance', 3000, `rec:${conversationId}`, 20_000, 'happy');
      }
    }

    // 3. Waiting approval gate (always permitted)
    if (nextMood === 'waiting' && prevMood !== 'waiting') {
      if (this.canFire('waiting', 8000, nowMs)) {
        return this.emit(character, isZh, 'waiting', 'waiting', 2800, 'waiting', 8000, 'awaiting');
      }
      return null;
    }

    // 4. Wake from >= 10m idle or first morning greeting on session start / prompt
    const isWakeHook = hookEventName === 'SessionStart' || hookEventName === 'PreInvocation' || hookEventName === 'PreToolUse';
    if (isWakeHook && !isZen) {
      const hr = new Date(nowMs).getHours();
      const today = localDateKey(nowMs);
      if (hr >= 5 && hr <= 10 && this.lastMorningDate !== today) {
        this.lastMorningDate = today;
        this.idleSinceMs = null;
        return this.emit(character, isZh, 'morning', 'speech', 3200, 'morning', 60_000);
      }
      if (this.idleSinceMs !== null && nowMs - this.idleSinceMs >= 600_000 && this.canFire('idleWake', 600_000, nowMs)) {
        this.idleSinceMs = null;
        return this.emit(character, isZh, 'idleWake', 'speech', 2600, 'idleWake', 600_000);
      }
      if ((hr >= 23 || hr <= 4) && hookEventName === 'SessionStart' && this.canFire('lateNight', 2_100_000, nowMs)) {
        this.idleSinceMs = null;
        return this.emit(character, isZh, 'lateNight', 'speech', 3000, 'lateNight', 2_100_000);
      }
    }
    if (nextMood !== 'idle') this.idleSinceMs = null;

    // 5. Done / streak / fast-speed triumph on completion
    if ((nextMood === 'happy' && prevMood !== 'happy') || isDoneStop) {
      this.completionStreak = nowMs - this.lastCompletionAt <= 180_000 ? this.completionStreak + 1 : 1;
      this.lastCompletionAt = nowMs;
      if (!isZen && (this.completionStreak === 3 || this.completionStreak === 5 || this.completionStreak % 5 === 0) && this.canFire('streak', 45_000, nowMs)) {
        return this.emit(character, isZh, 'streak', 'dance', 3200, 'streak', 45_000, 'happy');
      }
      if (!isZen && tps !== null && tps >= 100 && this.canFire('fastSpeed', 180_000, nowMs)) {
        return this.emit(character, isZh, 'fastSpeed', 'done', 2800, 'fastSpeed', 180_000, 'happy');
      }
      if (this.canFire('done', 4000, nowMs)) return this.emit(character, isZh, 'done', 'done', 2600, 'done', 4000, 'happy');
      return null;
    }

    // 6. Contextual tool family banter & rapid coding-flow excitement
    if (!isZen && hookEventName === 'PreToolUse' && toolName.trim()) {
      this.toolBurstTimes = this.toolBurstTimes.filter((t) => nowMs - t <= 12_000);
      this.toolBurstTimes.push(nowMs);
      if (this.toolBurstTimes.length >= 5 && this.canFire('codingFlow', 90_000, nowMs)) {
        this.toolBurstTimes = [];
        return this.emit(character, isZh, 'codingFlow', 'tool', 2400, 'codingFlow', 90_000, 'working');
      }
      const family = classifyToolFamily(toolName);
      const familyChanged = family !== this.lastToolFamily;
      const globalReady = nowMs - this.lastToolQuipAt >= 16_000;
      const famKey = `tool:${family}`;
      if ((familyChanged || globalReady) && this.canFire(famKey, 12_000, nowMs) && nowMs - this.lastToolQuipAt >= 6000) {
        this.lastToolFamily = family; this.lastToolQuipAt = nowMs;
        return this.emit(character, isZh, TOOL_CATEGORY[family], 'tool', 2400, famKey, 12_000, family === 'search' ? 'reading' : 'working', true);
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

    // High context pressure (>=80% and >=92%)
    if (input.conversationId && input.ctxPct !== null) {
      const tier = this.highCtxArmed.get(input.conversationId) ?? 0;
      if (input.ctxPct < 70 && tier > 0) this.highCtxArmed.set(input.conversationId, 0);
      else if ((input.ctxPct >= 92 && tier < 2) || (input.ctxPct >= 80 && tier < 1)) {
        if (this.canFire(`ctx:${input.conversationId}`, 600_000, nowMs)) {
          this.highCtxArmed.set(input.conversationId, input.ctxPct >= 92 ? 2 : 1);
          return this.emit(input.character, input.isZh, 'highCtx', 'speech', 3000, `ctx:${input.conversationId}`, 600_000);
        }
      }
    }

    // Quota low reminder (<= 20%)
    if (input.quota5hRemaining !== null) {
      if (input.quota5hRemaining > 0.3) this.quotaLowArmed = true;
      else if (input.quota5hRemaining <= 0.2 && this.quotaLowArmed && this.canFire('quotaLow', 1_800_000, nowMs)) {
        this.quotaLowArmed = false;
        return this.emit(input.character, input.isZh, 'quotaLow', 'speech', 3000, 'quotaLow', 1_800_000);
      }
    }

    // Blazing speed during active generation
    if (input.mood === 'working' && input.tps !== null && input.tps >= 100 && this.canFire('fastSpeed', 180_000, nowMs)) {
      return this.emit(input.character, input.isZh, 'fastSpeed', 'speech', 2600, 'fastSpeed', 180_000);
    }

    // Multi-subagent burst
    if (input.activeSubagents >= 2 && this.canFire('subagentBurst', 240_000, nowMs)) {
      return this.emit(input.character, input.isZh, 'subagentBurst', 'speech', 2600, 'subagentBurst', 240_000);
    }

    // Daily focus milestone achieved
    const today = localDateKey(nowMs);
    if (input.dailyGoalMinutes > 0 && input.todayFocusMinutes >= input.dailyGoalMinutes && this.lastFocusGoalDate !== today) {
      this.lastFocusGoalDate = today;
      return this.emit(input.character, input.isZh, 'focusMilestone', 'dance', 3200, 'focusGoal', 3_600_000, 'happy');
    }

    // Late-night caring reminder every ~35 min while actively working
    const hr = new Date(nowMs).getHours();
    if ((hr >= 23 || hr <= 4) && input.mood !== 'idle' && this.canFire('lateNight', 2_100_000, nowMs)) {
      return this.emit(input.character, input.isZh, 'lateNight', 'speech', 3000, 'lateNight', 2_100_000);
    }

    // Big market move fast-track (only when pet ticker enabled & live quotes moved meaningfully)
    if (input.marketRegime && input.marketBigMoveKey && nowMs - this.lastSpeechAt >= 45_000
      && this.canFire(`mkt:${input.marketBigMoveKey}`, 600_000, nowMs)) {
      return this.emit(input.character, input.isZh, input.marketRegime, 'speech', 5000, `mkt:${input.marketBigMoveKey}`, 600_000);
    }

    // Lively, deterministic spontaneous musings (first beat ~28-42s, then 55-95s idle / 75-120s active)
    if (input.mood === 'idle' || input.mood === 'working' || input.mood === 'reading') {
      const idle = input.mood === 'idle';
      if (this.nextSpontaneousAt === 0) {
        this.nextSpontaneousAt = nowMs + 28_000 + Math.floor(this.rng() * 14_000);
      }
      const hookQuietOk = nowMs - this.lastHookSpeechAt >= (idle ? 18_000 : 28_000);
      const speechQuietOk = nowMs - this.lastSpeechAt >= (idle ? 30_000 : 42_000);
      if (nowMs >= this.nextSpontaneousAt && hookQuietOk && speechQuietOk) {
        const useMkt = Boolean(input.marketRegime && this.canFire('marketQuip', 240_000, nowMs) && this.rng() < 0.32);
        const cat: PetQuipCategory = useMkt ? input.marketRegime! : 'spontaneous';
        const cdKey = useMkt ? 'marketQuip' : 'spontaneous';
        const nextGap = idle ? (55_000 + Math.floor(this.rng() * 40_000)) : (75_000 + Math.floor(this.rng() * 45_000));
        this.nextSpontaneousAt = nowMs + nextGap;
        return this.emit(input.character, input.isZh, cat, 'speech', 4800, cdKey, useMkt ? 240_000 : 45_000);
      }
    }

    return null;
  }

  reset(): void {
    this.cooldowns.clear(); this.hadErrorByConv.clear(); this.highCtxArmed.clear(); this.bag.clear();
    this.lastSpeechAt = 0; this.lastHookSpeechAt = 0; this.nextSpontaneousAt = 0; this.lastToolFamily = null; this.lastToolQuipAt = 0;
    this.idleSinceMs = null; this.pokeStreak = 0; this.completionStreak = 0; this.lastCompletionAt = 0; this.toolBurstTimes = [];
  }
}
