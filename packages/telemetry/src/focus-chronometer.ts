import { computeFocusStreakDays, formatDateKey } from './focus-calendar.js';
import type { FocusJournalStats, TelemetryConfig, TerrariumTier } from '@agy-oasis/protocol';
import { creditActivity, focusHour } from './focus-activity.js';
import { tokenCount, type FocusRequest, type OasisDb, type StoredFocusDaily, type StoredRequestEvent } from '@agy-oasis/store';

const SEED_CURSOR_KEY = 'focus_seed_cursor_v1';
const SEED_OVERLAP_MS = 60_000;
type SeedCursor = { lastTsMs: number; ids: string[]; times?: number[] };

export interface FocusBucket {
  keystrokes: number;
  typedChars: number;
  inputTokens: number;
  cacheTokens: number;
  outputTokens: number;
  activeSeconds: number;
  turns: number;
}

export interface TerrariumMilestone {
  tier: TerrariumTier;
  accessoryId: 'clover' | 'ribbon' | 'note' | 'bloom' | 'crown';
  label: string;
  unlocked: boolean;
  progressPct: number;
}

export interface TerrariumProgressionResult {
  terrariumTier: TerrariumTier;
  crownTier: 0 | 1 | 2 | 3;
  dailyAutoAccessory: 'clover' | 'ribbon' | 'note' | 'bloom' | 'crown' | 'moon';
  unlockedAccessories: string[];
  milestones: TerrariumMilestone[];
}

function emptyBucket(): FocusBucket {
  return { keystrokes: 0, typedChars: 0, inputTokens: 0, cacheTokens: 0, outputTokens: 0, activeSeconds: 0, turns: 0 };
}

/**
 * Computes the 5 balanced Terrarium tiers + 0..3 crown tier using the AND rule:
 * active focus time is REQUIRED, plus EITHER keystrokes OR dialogue turns.
 */
export function calculateTerrariumMilestones(
  today: FocusBucket,
  options: { now?: Date; hasLateNightActivity?: boolean } = {},
): TerrariumProgressionResult {
  const now = options.now ?? new Date();
  const hr = now.getHours();
  const isLateNightNow = hr >= 23 || hr <= 4;
  const pctOf = (cur: number, req: number): number => Math.min(100, Math.floor((cur * 100) / Math.max(1, req)));

  const sproutUnlocked = today.activeSeconds >= 900 && (today.keystrokes >= 150 || today.turns >= 6);
  const groveUnlocked = today.activeSeconds >= 3600 && (today.keystrokes >= 500 || today.turns >= 18);
  const canopyUnlocked = today.activeSeconds >= 7200 && (today.keystrokes >= 1200 || today.turns >= 32);
  const sanctuaryUnlocked = today.activeSeconds >= 12600 && (today.keystrokes >= 2200 || today.turns >= 50);
  const moonUnlocked = Boolean(options.hasLateNightActivity || isLateNightNow || today.activeSeconds >= 10800);

  const milestones: TerrariumMilestone[] = [
    { tier: 'seed', accessoryId: 'clover', label: 'Seed', unlocked: true, progressPct: 100 },
    { tier: 'sprout', accessoryId: 'ribbon', label: 'Sprout', unlocked: sproutUnlocked, progressPct: Math.min(pctOf(today.activeSeconds, 900), Math.max(pctOf(today.keystrokes, 150), pctOf(today.turns, 6))) },
    { tier: 'grove', accessoryId: 'note', label: 'Grove', unlocked: groveUnlocked, progressPct: Math.min(pctOf(today.activeSeconds, 3600), Math.max(pctOf(today.keystrokes, 500), pctOf(today.turns, 18))) },
    { tier: 'canopy', accessoryId: 'bloom', label: 'Canopy', unlocked: canopyUnlocked, progressPct: Math.min(pctOf(today.activeSeconds, 7200), Math.max(pctOf(today.keystrokes, 1200), pctOf(today.turns, 32))) },
    { tier: 'sanctuary', accessoryId: 'crown', label: 'Sanctuary', unlocked: sanctuaryUnlocked, progressPct: Math.min(pctOf(today.activeSeconds, 12600), Math.max(pctOf(today.keystrokes, 2200), pctOf(today.turns, 50))) },
  ];

  const unlockedAccessories: string[] = ['clover'];
  if (sproutUnlocked) unlockedAccessories.push('ribbon');
  if (groveUnlocked) unlockedAccessories.push('note');
  if (canopyUnlocked) unlockedAccessories.push('bloom');
  if (sanctuaryUnlocked) unlockedAccessories.push('crown');
  if (moonUnlocked) unlockedAccessories.push('moon');

  let terrariumTier: TerrariumTier = 'seed';
  let crownTier: 0 | 1 | 2 | 3 = 0;
  if (sanctuaryUnlocked) { terrariumTier = 'sanctuary'; crownTier = 3; }
  else if (canopyUnlocked) { terrariumTier = 'canopy'; crownTier = 2; }
  else if (groveUnlocked) { terrariumTier = 'grove'; crownTier = 1; }
  else if (sproutUnlocked) { terrariumTier = 'sprout'; crownTier = 0; }

  const dailyAutoAccessory: TerrariumProgressionResult['dailyAutoAccessory'] = isLateNightNow
    ? 'moon'
    : sanctuaryUnlocked ? 'crown' : canopyUnlocked ? 'bloom' : groveUnlocked ? 'note' : sproutUnlocked ? 'ribbon' : 'clover';

  return { terrariumTier, crownTier, dailyAutoAccessory, unlockedAccessories, milestones };
}

/**
 * Local privacy-first Focus Chronometer (zero text read, 5-minute active heartbeat,
 * idempotent historical seeding from `request_events`, zero background timers) backed by `oasis.db`.
 */
export class FocusChronometer {
  private readonly db: OasisDb | null;
  private readonly memoryDays = new Map<string, StoredFocusDaily>();
  private memoryCursor: SeedCursor = { lastTsMs: 0, ids: [] };
  private readonly lastStepByConv = new Map<string, string>();
  private readonly sessionsToday = new Set<string>();
  private readonly toolsByDay = new Map<string, number>();
  private lastActivityMs: number | null = null;
  private dailyGoalMinutes: number;

  constructor(options: { db?: OasisDb | null; dailyGoalMinutes?: number } = {}) {
    this.db = options.db ?? null;
    this.dailyGoalMinutes = options.dailyGoalMinutes ?? 120;
  }

  setDailyGoalMinutes(minutes: number): void {
    if (Number.isFinite(minutes) && minutes >= 15) this.dailyGoalMinutes = Math.round(minutes);
  }

  private readDay(dateKey: string, nowMs: number): StoredFocusDaily {
    return this.db?.getFocusDaily(dateKey, true) ?? this.memoryDays.get(dateKey)
      ?? { dateKey, ...emptyBucket(), hourly: {}, updatedAtMs: nowMs };
  }

  private writeDay(day: StoredFocusDaily): void {
    if (this.db) this.db.upsertFocusDaily(day);
    else this.memoryDays.set(day.dateKey, day);
  }

  private transaction<T>(fn: () => T): T {
    return this.db ? this.db.transaction(fn) : fn();
  }

  private getCursor(): SeedCursor {
    return this.db?.getSetting<SeedCursor>(SEED_CURSOR_KEY) ?? this.memoryCursor;
  }

  /** The pending index includes late imports even when their event times predate the cursor. */
  seedFromDatabase(sources?: Pick<TelemetryConfig, 'includeCli' | 'includeAcp'>): number {
    const db = this.db, nowMs = Date.now();
    if (!db || !db.pendingFocusRequests(nowMs, sources, 1).length) return 0;
    let total = 0;
    // Re-read under the write lock in case another client seeded the same batch.
    for (;;) {
      const batch = db.transaction(() => {
        const events = db.pendingFocusRequests(nowMs, sources);
        if (!events.length) return null;
        db.markFocusSeeded(events.map((e) => e.id));
        return this.seedBatch(events, nowMs, true);
      });
      if (!batch) return total;
      total += this.noteSessions(batch);
    }
  }

  private updateDays(nowMs: number, apply: (get: (key: string) => StoredFocusDaily) => void): void {
    const touched = new Map<string, StoredFocusDaily>();
    apply((key) => {
      let day = touched.get(key);
      if (!day) {
        day = this.readDay(key, nowMs);
        day.updatedAtMs = nowMs;
        touched.set(key, day);
      }
      return day;
    });
    for (const day of touched.values()) this.writeDay(day);
  }

  /**
   * Idempotently seeds/ingests historical & newly aggregated `request_events` into `focus_daily`
   * using the 5-minute active focus window (25s credit per isolated turn), so Focus Chronometer
   * and Terrarium tiers immediately reflect real App + CLI + ACP activity from day one.
   */
  seedFromRequestEvents(events: readonly StoredRequestEvent[], options: { nowMs?: number } = {}): number {
    if (!events.length) return 0;
    return this.noteSessions(this.transaction(() => this.seedBatch(events, options.nowMs ?? Date.now())));
  }

  private pruneInMemory(nowMs: number): void {
    const cutoffKey = formatDateKey(new Date(nowMs - 2 * 86_400_000));
    if (this.sessionsToday.size > 64) {
      for (const k of this.sessionsToday) if (k.slice(0, 10) < cutoffKey) this.sessionsToday.delete(k);
    }
    if (this.toolsByDay.size > 7) {
      for (const dk of this.toolsByDay.keys()) if (dk < cutoffKey) this.toolsByDay.delete(dk);
    }
    while (this.lastStepByConv.size > 2_000) {
      const oldest = this.lastStepByConv.keys().next().value;
      if (oldest === undefined) break;
      this.lastStepByConv.delete(oldest);
    }
  }

  // Publish in-memory session activity only after the journal commit succeeds.
  private noteSessions(events: readonly FocusRequest[]): number {
    for (const e of events) {
      if (e.conversationId) this.sessionsToday.add(`${formatDateKey(new Date(e.timestampMs))}:${e.conversationId}`);
    }
    this.pruneInMemory(Date.now());
    return events.length;
  }

  private seedBatch(events: readonly FocusRequest[], nowMs: number, pending = false): FocusRequest[] {
    const cursor = this.getCursor();
    const seenIds = new Map(cursor.ids.map((id, i) => [id, cursor.times?.[i] ?? cursor.lastTsMs]));
    const fresh = events.filter((e) => {
      if (!Number.isFinite(e.timestampMs) || e.timestampMs <= 0 || (!pending && e.timestampMs < cursor.lastTsMs - SEED_OVERLAP_MS) || seenIds.has(e.id)) return false;
      seenIds.set(e.id, e.timestampMs);
      return true;
    }).sort((a, b) => a.timestampMs - b.timestampMs);
    if (!fresh.length) return fresh;

    if (!pending && this.db) this.db.markFocusSeeded(fresh.map((e) => e.id));
    let prevTs: number | null = null;
    let maxTs = cursor.lastTsMs;
    this.updateDays(nowMs, (get) => {
      for (const e of fresh) {
        const ts = Math.floor(e.timestampMs);
        const d = new Date(ts);
        const dk = formatDateKey(d);
        const day = get(dk);
        // Respect the old cursor for the last minute of legacy journals without stored intervals,
        // without clobbering prevTs or dropping active intervals for backfilled events (ts < maxTs).
        const isLegacyOverlap =
          prevTs === null &&
          ts >= maxTs - SEED_OVERLAP_MS &&
          day.activeSeconds > 0 &&
          !Object.values(day.hourly).some((h) => Boolean(h?.activeSpans?.length));
        if (maxTs > 0 && (ts >= maxTs || isLegacyOverlap)) prevTs = maxTs;
        creditActivity(get, ts, prevTs, 25);
        prevTs = ts;
        maxTs = Math.max(ts, maxTs);
        for (const bucket of [day, focusHour(day, d)]) {
          bucket.inputTokens += tokenCount(e.inputTokens);
          bucket.cacheTokens += tokenCount(e.cacheReadTokens);
          bucket.outputTokens += tokenCount(e.outputTokens);
          bucket.turns += 1;
        }
      }
    });
    // Keep exactly the overlap, including bursts larger than the old 4,000-ID cap.
    const next = { lastTsMs: maxTs, ids: [] as string[], times: [] as number[] };
    for (const [id, ts] of seenIds) {
      if (ts < maxTs - SEED_OVERLAP_MS) continue;
      next.ids.push(id);
      next.times.push(ts);
    }
    if (this.db) this.db.setSetting(SEED_CURSOR_KEY, next, nowMs);
    else this.memoryCursor = next;
    return fresh;
  }

  private recordActivity(nowMs: number, update: (bucket: FocusBucket) => void): void {
    const date = new Date(nowMs);
    this.transaction(() => this.updateDays(nowMs, (get) => {
      creditActivity(get, nowMs, this.lastActivityMs, this.lastActivityMs === null ? 12 : 10);
      const day = get(formatDateKey(date));
      update(day);
      update(focusHour(day, date));
    }));
    this.lastActivityMs = Math.max(nowMs, this.lastActivityMs ?? 0);
  }

  recordTypingBatch(keystrokes: number, typedChars: number, nowMs = Date.now()): void {
    if (keystrokes <= 0 && typedChars <= 0) return;
    this.recordActivity(nowMs, (bucket) => {
      bucket.keystrokes += Math.max(0, Math.floor(keystrokes));
      bucket.typedChars += Math.max(0, Math.floor(typedChars));
    });
  }

  recordHookActivity(params: {
    conversationId?: string;
    stepKey?: string | null;
    inputTokens?: number;
    cacheTokens?: number;
    outputTokens?: number;
    toolExecuted?: boolean;
    nowMs?: number;
  }): void {
    const nowMs = params.nowMs ?? Date.now();
    const dk = formatDateKey(new Date(nowMs));
    const inp = Math.max(0, Math.floor(params.inputTokens ?? 0));
    const cache = Math.max(0, Math.floor(params.cacheTokens ?? 0));
    const out = Math.max(0, Math.floor(params.outputTokens ?? 0));
    const convKey = params.stepKey?.split('#')[0] || params.conversationId || '__default__';
    const countTurn = params.stepKey && (inp > 0 || out > 0) && this.lastStepByConv.get(convKey) !== params.stepKey;
    this.recordActivity(nowMs, (bucket) => {
      if (countTurn) {
        bucket.inputTokens += inp;
        bucket.cacheTokens += cache;
        bucket.outputTokens += out;
        bucket.turns += 1;
      }
    });
    if (countTurn && params.stepKey) {
      this.lastStepByConv.delete(convKey);
      this.lastStepByConv.set(convKey, params.stepKey);
    }
    if (params.conversationId) this.sessionsToday.add(`${dk}:${params.conversationId}`);
    if (params.toolExecuted) this.toolsByDay.set(dk, (this.toolsByDay.get(dk) ?? 0) + 1);
    this.pruneInMemory(nowMs);
  }

  private days(rows = this.db?.listFocusDaily()): ReadonlyMap<string, StoredFocusDaily> {
    return rows ? new Map(rows.map((row) => [row.dateKey, row])) : this.memoryDays;
  }

  computeStreakDays(now = new Date()): number {
    return computeFocusStreakDays(this.days(), now);
  }

  getJournalStats(dateOverride?: string, now = new Date(), rows?: StoredFocusDaily[]): FocusJournalStats {
    const dateKey = dateOverride && /^\d{4}-\d{2}-\d{2}$/.test(dateOverride) ? dateOverride : formatDateKey(now);
    const days = this.days(rows);
    const day = days.get(dateKey) ?? { dateKey, ...emptyBucket(), hourly: {}, updatedAtMs: +now };

    const hourlyMinutes: number[] = [];
    let hasLateNight = false;
    for (let hr = 0; hr < 24; hr++) {
      const hk = `${dateKey}-${String(hr).padStart(2, '0')}`;
      const hb = day.hourly[hk];
      hourlyMinutes.push(hb ? Number((hb.activeSeconds / 60).toFixed(1)) : 0);
      if ((hr <= 4 || hr >= 23) && hb && (hb.turns > 0 || hb.keystrokes > 0)) hasLateNight = true;
    }

    const progression = calculateTerrariumMilestones(day, { now, hasLateNightActivity: hasLateNight });
    let sessionsCount = 0;
    for (const key of this.sessionsToday) {
      if (key.startsWith(`${dateKey}:`)) sessionsCount++;
    }

    return {
      date: dateKey,
      activeMinutes: Number((day.activeSeconds / 60).toFixed(1)),
      goalMinutes: this.dailyGoalMinutes,
      sessionsCount: Math.max(sessionsCount, day.turns > 0 ? 1 : 0),
      turnsCompleted: day.turns,
      toolsExecuted: this.toolsByDay.get(dateKey) ?? 0,
      streakDays: computeFocusStreakDays(days, dateOverride ? new Date(dateKey + 'T12:00:00') : now),
      terrariumTier: progression.terrariumTier,
      crownTier: progression.crownTier,
      hourlyMinutes,
    };
  }
}
