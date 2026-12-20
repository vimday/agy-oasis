import { computeFocusStreakDays, formatDateKey } from './focus-calendar.js';
import type { FocusJournalStats, TelemetryConfig, TerrariumTier } from '@agy-oasis/protocol';
import type { OasisDb, StoredFocusDaily, StoredRequestEvent } from '@agy-oasis/store';

const HEARTBEAT_WINDOW_SEC = 300; // 5-minute active coding focus window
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

function formatHourKey(date: Date): string {
  return `${formatDateKey(date)}-${String(date.getHours()).padStart(2, '0')}`;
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
    return this.db?.getFocusDaily(dateKey) ?? this.memoryDays.get(dateKey)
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

  /** Preserve the late-arrival window without reading the entire request history on each tick. */
  seedFromDatabase(sources?: Pick<TelemetryConfig, 'includeCli' | 'includeAcp'>): number {
    if (!this.db) return 0;
    const startMs = Math.max(0, this.getCursor().lastTsMs - SEED_OVERLAP_MS);
    return this.seedFromRequestEvents(this.db.queryRequestEvents({
      startMs, endMs: Date.now(), includeCli: sources?.includeCli, includeAcp: sources?.includeAcp,
    }));
  }

  /**
   * Idempotently seeds/ingests historical & newly aggregated `request_events` into `focus_daily`
   * using the 5-minute active focus window (25s credit per isolated turn), so Focus Chronometer
   * and Terrarium tiers immediately reflect real App + CLI + ACP activity from day one.
   */
  seedFromRequestEvents(events: readonly StoredRequestEvent[], options: { nowMs?: number } = {}): number {
    if (!events.length) return 0;
    return this.transaction(() => this.seedBatch(events, options.nowMs ?? Date.now()));
  }

  private seedBatch(events: readonly StoredRequestEvent[], nowMs: number): number {
    const cursor = this.getCursor();
    const seenIds = new Map(cursor.ids.map((id, i) => [id, cursor.times?.[i] ?? cursor.lastTsMs]));
    const fresh = events.filter((e) => {
      if (!Number.isFinite(e.timestampMs) || e.timestampMs <= 0 || e.timestampMs < cursor.lastTsMs - SEED_OVERLAP_MS || seenIds.has(e.id)) return false;
      seenIds.set(e.id, e.timestampMs);
      return true;
    }).sort((a, b) => a.timestampMs - b.timestampMs);
    if (!fresh.length) return 0;

    const touchedDays = new Map<string, StoredFocusDaily>();
    let prevTs: number | null = cursor.lastTsMs > 0 ? cursor.lastTsMs : null;
    let maxTs = cursor.lastTsMs;

    for (const e of fresh) {
      const ts = Math.floor(e.timestampMs);
      const d = new Date(ts);
      const dk = formatDateKey(d);
      const hk = formatHourKey(d);
      const day = touchedDays.get(dk) ?? this.readDay(dk, nowMs);
      const hour = (day.hourly[hk] ??= emptyBucket());

      let deltaSec = 25;
      if (prevTs != null) {
        const gapSec = (ts - prevTs) / 1000;
        deltaSec = gapSec <= 0 ? 0 : gapSec <= HEARTBEAT_WINDOW_SEC ? Math.round(gapSec) : 25;
      }
      prevTs = Math.max(ts, prevTs ?? 0);
      if (ts > maxTs) maxTs = ts;

      day.inputTokens += Math.max(0, e.inputTokens | 0);
      day.cacheTokens += Math.max(0, e.cacheReadTokens | 0);
      day.outputTokens += Math.max(0, e.outputTokens | 0);
      day.turns += 1;
      day.activeSeconds += deltaSec;
      day.updatedAtMs = nowMs;

      hour.inputTokens += Math.max(0, e.inputTokens | 0);
      hour.cacheTokens += Math.max(0, e.cacheReadTokens | 0);
      hour.outputTokens += Math.max(0, e.outputTokens | 0);
      hour.turns += 1;
      hour.activeSeconds += deltaSec;

      if (e.conversationId) this.sessionsToday.add(`${dk}:${e.conversationId}`);
      touchedDays.set(dk, day);
    }

    for (const day of touchedDays.values()) this.writeDay(day);
    // Keep exactly the overlap, including bursts larger than the old 4,000-ID cap.
    const next = { lastTsMs: maxTs, ids: [] as string[], times: [] as number[] };
    for (const [id, ts] of seenIds) {
      if (ts < maxTs - SEED_OVERLAP_MS) continue;
      next.ids.push(id);
      next.times.push(ts);
    }
    if (this.db) this.db.setSetting(SEED_CURSOR_KEY, next, nowMs);
    else this.memoryCursor = next;
    return fresh.length;
  }

  private recordActivity(nowMs: number, update: (bucket: FocusBucket) => void): void {
    const date = new Date(nowMs);
    const gap = this.lastActivityMs === null ? null : (nowMs - this.lastActivityMs) / 1000;
    const activeAdd = gap === null ? 12 : gap <= 0 ? 0 : gap <= HEARTBEAT_WINDOW_SEC ? Math.round(gap) : 10;
    this.transaction(() => {
      const day = this.readDay(formatDateKey(date), nowMs);
      const hour = (day.hourly[formatHourKey(date)] ??= emptyBucket());
      for (const bucket of [day, hour]) {
        bucket.activeSeconds += activeAdd;
        update(bucket);
      }
      day.updatedAtMs = nowMs;
      this.writeDay(day);
    });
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
    if (countTurn && params.stepKey) this.lastStepByConv.set(convKey, params.stepKey);
    if (params.conversationId) this.sessionsToday.add(`${dk}:${params.conversationId}`);
    if (params.toolExecuted) this.toolsByDay.set(dk, (this.toolsByDay.get(dk) ?? 0) + 1);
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
