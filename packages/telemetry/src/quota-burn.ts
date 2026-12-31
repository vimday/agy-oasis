import type { QuotaBucket, QuotaSnapshot } from '@agy-oasis/protocol';
import type { OasisDb, StoredQuotaSample } from '@agy-oasis/store';
import { appendBurnCurvePoint, sanitizeCurvePoints, type BurnCurvePoint } from './burn-curve.js';

export * from './burn-curve.js';

const DAY_MS = 86_400_000;
const SEVEN_DAYS_MS = 7 * DAY_MS;
const EARLY_MS = 6 * 3_600_000;
const MIN_BURN_SPAN_MS = 3 * 60_000;
const MIN_BURN_DELTA = 0.005;
const EPS = 1e-9;

export interface BurnRateEta {
  readonly burnPctPerHour: number;
  readonly etaMinutes: number | null;
  readonly willLastUntilReset: boolean;
}

/**
 * Estimates quota burn slope (percentage points / hour) and projected exhaustion ETA
 * from recent monotonically observed samples within the current reset cycle.
 */
export function computeBurnRateEta(
  rawPoints: readonly Partial<BurnCurvePoint>[],
  remainingFraction: number,
  resetTimeMs?: number | null,
  nowMs = Date.now(),
  lookbackMs = 90 * 60_000,
): BurnRateEta | null {
  if (!Number.isFinite(remainingFraction) || remainingFraction < 0 || remainingFraction > 1 || !Number.isFinite(nowMs)) {
    return null;
  }
  const clean = sanitizeCurvePoints(rawPoints).filter((pt) => pt.atMs <= nowMs + 60_000);
  if (clean.length < 2) return null;
  // Detect a quota window refill (remaining fraction jumped up by >= 15pp) and slice to current cycle
  let cycleStart = 0;
  for (let i = 1; i < clean.length; i++) {
    if (clean[i]!.fraction - clean[i - 1]!.fraction >= 0.15) cycleStart = i;
  }
  const cycle = cycleStart > 0 ? clean.slice(cycleStart) : clean;
  if (cycle.length < 2) return null;

  const latest = cycle[cycle.length - 1]!;
  const windowCutoff = latest.atMs - Math.max(MIN_BURN_SPAN_MS, lookbackMs);
  const recent = cycle.filter((pt) => pt.atMs >= windowCutoff);
  const first = recent.length >= 2 && latest.atMs - recent[0]!.atMs >= MIN_BURN_SPAN_MS ? recent[0]! : cycle[0]!;
  const spanMs = latest.atMs - first.atMs;
  if (spanMs < MIN_BURN_SPAN_MS) return null;

  const consumed = first.fraction - latest.fraction;
  if (consumed < MIN_BURN_DELTA) return null;

  const hours = spanMs / 3_600_000;
  const burnPctPerHour = Number(Math.min(1000, (consumed * 100) / hours).toFixed(1));
  if (!Number.isFinite(burnPctPerHour) || burnPctPerHour <= 0) return null;

  const etaMinutes = remainingFraction <= 0
    ? 0
    : Math.min(100_000, Math.round(((remainingFraction * 100) / burnPctPerHour) * 60));
  const hasFutureReset = typeof resetTimeMs === 'number' && Number.isFinite(resetTimeMs) && resetTimeMs > nowMs;
  const willLastUntilReset = hasFutureReset ? etaMinutes * 60_000 >= (resetTimeMs - nowMs) - 60_000 : true;
  return { burnPctPerHour, etaMinutes, willLastUntilReset };
}

/** Observes primary 5h/7d buckets into `QuotaBurnTracker` and attaches live burn-rate ETA in-place. */
export function annotateSnapshotBurnRates(
  snapshot: QuotaSnapshot,
  tracker: QuotaBurnTracker,
  accountEmail = '__official__',
  nowMs = Date.now(),
): QuotaSnapshot {
  const applyBucket = (bucket: QuotaBucket | null | undefined, win: '5h' | 'weekly'): void => {
    if (!bucket || !Number.isFinite(bucket.remainingFraction)) return;
    const resetMs = bucket.resetTime ? Date.parse(bucket.resetTime) : NaN;
    const validReset = Number.isFinite(resetMs) ? resetMs : null;
    const curve = tracker.observeBucket({
      accountEmail,
      bucketId: bucket.id,
      window: win,
      remainingFraction: bucket.remainingFraction,
      resetTimeMs: validReset,
      nowMs,
    });
    const eta = computeBurnRateEta(curve, bucket.remainingFraction, validReset, nowMs, win === 'weekly' ? 24 * 3_600_000 : 90 * 60_000);
    if (!eta) return;
    bucket.burnPctPerHour = eta.burnPctPerHour;
    bucket.etaMinutes = eta.etaMinutes;
    bucket.willLastUntilReset = eta.willLastUntilReset;
    for (const grp of snapshot.groups) {
      for (const b of grp.buckets) {
        if (b.id === bucket.id && b.window === bucket.window) {
          b.burnPctPerHour = eta.burnPctPerHour;
          b.etaMinutes = eta.etaMinutes;
          b.willLastUntilReset = eta.willLastUntilReset;
        }
      }
    }
  };
  applyBucket(snapshot.primary5h, '5h');
  applyBucket(snapshot.primary7d, 'weekly');
  return snapshot;
}

export interface WeeklyPaceInput {
  bucketId?: string;
  id?: string;
  window?: string;
  isWeekly?: boolean;
  remainingFraction?: number | null;
  effectiveFraction?: number | null;
  fraction?: number | null;
  resetTimeMs?: number | null;
  cycleStartMs?: number | null;
  description?: string;
}

export interface WeeklyPaceSummary {
  cycleStartMs: number;
  resetTimeMs: number;
  cycleDurationMs: number;
  elapsedMs: number;
  remainingMs: number;
  elapsedDays: number;
  totalDays: number;
  remainingDays: number;
  dayIndex: number;
  totalCycleDays: number;
  remainingFraction: number;
  usedFraction: number;
  expectedRemainingFraction: number;
  deltaFraction: number;
  status: 'untouched' | 'early' | 'fast' | 'steady' | 'surplus';
  dailyBudgetFraction: number;
  isFinalDay: boolean;
  projectedDaysLeft: number | null;
  willLastUntilReset: boolean;
}

/**
 * Computes the 7-day uniform pace marker, burn rate projection, and daily budget
 * for any weekly quota bucket.
 */
export function weeklyPaceSummary(bucket: WeeklyPaceInput | null | undefined, now = Date.now()): WeeklyPaceSummary | null {
  if (!bucket || typeof bucket !== 'object' || !Number.isFinite(now)) return null;
  const isWeekly =
    bucket.isWeekly === true ||
    (bucket.isWeekly !== false &&
      (bucket.window === 'weekly' || /weekly|7d/i.test(String(bucket.bucketId || bucket.id || ''))));
  if (!isWeekly) return null;

  const rawFraction =
    typeof bucket.remainingFraction === 'number'
      ? bucket.remainingFraction
      : typeof bucket.effectiveFraction === 'number'
        ? bucket.effectiveFraction
        : bucket.fraction;
  if (typeof rawFraction !== 'number' || !Number.isFinite(rawFraction) || rawFraction < 0 || rawFraction > 1) {
    return null;
  }

  const rawResetMs = typeof bucket.resetTimeMs === 'number' && Number.isFinite(bucket.resetTimeMs) ? bucket.resetTimeMs : null;
  const resetTimeMs = rawFraction >= 1 && bucket.description === '' ? null : rawResetMs;
  if (resetTimeMs == null || resetTimeMs <= now) return null;

  const cycleStartMs =
    typeof bucket.cycleStartMs === 'number' &&
    Number.isFinite(bucket.cycleStartMs) &&
    bucket.cycleStartMs > 0 &&
    bucket.cycleStartMs < resetTimeMs
      ? bucket.cycleStartMs
      : resetTimeMs - SEVEN_DAYS_MS;

  const cycleDurationMs = Math.max(DAY_MS, resetTimeMs - cycleStartMs);
  const elapsedMs = Math.max(0, Math.min(cycleDurationMs, now - cycleStartMs));
  const remainingMs = Math.max(0, resetTimeMs - now);
  const elapsedDays = elapsedMs / DAY_MS;
  const totalDays = cycleDurationMs / DAY_MS;
  const remainingDays = remainingMs / DAY_MS;
  const totalCycleDays = Math.max(1, Math.round(totalDays));
  const dayIndex = Math.min(totalCycleDays, Math.max(1, Math.floor(elapsedDays) + 1));
  const expectedRemainingFraction = Math.max(0, Math.min(1, remainingMs / cycleDurationMs));
  const remainingFraction = rawFraction;
  const usedFraction = Math.max(0, Math.min(1, 1 - remainingFraction));
  const deltaFraction = remainingFraction - expectedRemainingFraction;

  let status: WeeklyPaceSummary['status'] = 'steady';
  if (remainingFraction >= 0.999) status = 'untouched';
  else if (elapsedMs < EARLY_MS) status = 'early';
  else if (deltaFraction <= -0.1 + EPS) status = 'fast';
  else if (deltaFraction >= 0.05 - EPS) status = 'surplus';

  const isFinalDay = remainingDays > 0 && remainingDays < 1;
  const dailyBudgetFraction =
    remainingDays >= 1 ? remainingFraction / remainingDays : remainingDays > 0 ? remainingFraction : 0;

  let projectedDaysLeft: number | null = null;
  if (elapsedMs >= EARLY_MS && usedFraction >= 0.02 - EPS && elapsedDays > 0) {
    const usedRatePerDay = usedFraction / elapsedDays;
    if (usedRatePerDay > 0) projectedDaysLeft = Math.min(99, remainingFraction / usedRatePerDay);
  }
  const willLastUntilReset = projectedDaysLeft != null && projectedDaysLeft >= remainingDays - EPS;

  return {
    cycleStartMs, resetTimeMs, cycleDurationMs, elapsedMs, remainingMs, elapsedDays, totalDays,
    remainingDays, dayIndex, totalCycleDays, remainingFraction, usedFraction,
    expectedRemainingFraction, deltaFraction, status, dailyBudgetFraction,
    isFinalDay, projectedDaysLeft, willLastUntilReset,
  };
}

/** Tracks quota burn curves & account switching timelines backed by `oasis.db`. */
export class QuotaBurnTracker {
  private readonly db: OasisDb | null;
  private readonly memorySamples = new Map<string, StoredQuotaSample>();

  constructor(db?: OasisDb | null) {
    this.db = db ?? null;
  }

  recordAccountSwitch(email: string, nowMs = Date.now()): void {
    const clean = email.trim().toLowerCase();
    if (clean && this.db) this.db.appendAccountTimeline(clean, nowMs);
  }

  observeBucket(params: {
    accountEmail?: string;
    bucketId: string;
    window?: '5h' | 'weekly';
    remainingFraction: number;
    resetTimeMs?: number | null;
    nowMs?: number;
  }): BurnCurvePoint[] {
    const nowMs = params.nowMs ?? Date.now();
    const email = (params.accountEmail ?? '').trim().toLowerCase();
    const win = params.window ?? (/weekly|7d/i.test(params.bucketId) ? 'weekly' : '5h');
    const hasConcreteReset = params.resetTimeMs != null && Number.isFinite(params.resetTimeMs);
    let resetMs = hasConcreteReset
      ? Math.floor(params.resetTimeMs!)
      : Math.floor(nowMs + (win === 'weekly' ? SEVEN_DAYS_MS : 5 * 3_600_000));
    const sampleId = email ? `${email}::${params.bucketId}` : params.bucketId;

    const candidates = (this.db
      ? this.db.listQuotaSamples(nowMs - SEVEN_DAYS_MS)
      : [...this.memorySamples.values()]
    ).filter((s) => s.id === sampleId && s.active);
    // Match exact or jittered resetTime (±120s), or carry forward a recent 100%-full synthetic anchor once resetTime appears.
    const jitterMatch = candidates
      .filter((s) => Math.abs(s.resetTimeMs - resetMs) <= 120_000)
      .sort((a, b) => b.lastAtMs - a.lastAtMs)[0];
    const fullAnchor = !jitterMatch
      ? candidates
        .filter((s) => s.resetTimeMs > nowMs && nowMs - s.lastAtMs <= 3_600_000 && (Number(s.data.latestFraction) >= 0.999 || !hasConcreteReset))
        .sort((a, b) => b.lastAtMs - a.lastAtMs)[0]
      : undefined;
    const matched = jitterMatch ?? fullAnchor;
    if (jitterMatch) resetMs = jitterMatch.resetTimeMs;
    else if (fullAnchor && !hasConcreteReset) resetMs = fullAnchor.resetTimeMs;
    const existingPoints: BurnCurvePoint[] = matched && Array.isArray(matched.data.curve) ? (matched.data.curve as BurnCurvePoint[]) : [];
    const key = `${sampleId}#${resetMs}`;

    const nextCurve = appendBurnCurvePoint(existingPoints, nowMs, params.remainingFraction);
    const sample: StoredQuotaSample = {
      id: sampleId, resetTimeMs: resetMs, accountEmail: email, bucketId: params.bucketId,
      window: win, active: true, lastAtMs: nowMs, data: { curve: nextCurve, latestFraction: params.remainingFraction },
    };

    if (this.db) {
      if (fullAnchor && hasConcreteReset && fullAnchor.resetTimeMs !== resetMs) {
        this.db.upsertQuotaSample({ ...fullAnchor, active: false, data: { ...fullAnchor.data, latestFraction: 0 } });
      }
      this.db.upsertQuotaSample(sample);
      this.db.pruneQuotaSamplesBefore(nowMs - SEVEN_DAYS_MS);
    } else {
      if (fullAnchor && hasConcreteReset && fullAnchor.resetTimeMs !== resetMs) {
        this.memorySamples.delete(`${sampleId}#${fullAnchor.resetTimeMs}`);
      }
      this.memorySamples.set(key, sample);
    }
    return nextCurve;
  }

  getBurnHistory(
    accountEmail = '',
    nowMs = Date.now(),
  ): Record<string, { bucketId: string; window: '5h' | 'weekly'; resetTimeMs: number; points: BurnCurvePoint[] }> {
    const email = accountEmail.trim().toLowerCase();
    const all = this.db
      ? this.db.listQuotaSamples(nowMs - SEVEN_DAYS_MS)
      : [...this.memorySamples.values()].filter((s) => s.resetTimeMs >= nowMs - SEVEN_DAYS_MS);

    const out: Record<string, { bucketId: string; window: '5h' | 'weekly'; resetTimeMs: number; points: BurnCurvePoint[] }> = {};
    const bestLastAt: Record<string, number> = {};
    for (const s of all) {
      if (!s.active) continue;
      if (email && s.accountEmail && s.accountEmail !== email) continue;
      if (!out[s.bucketId] || s.lastAtMs >= (bestLastAt[s.bucketId] ?? -1)) {
        bestLastAt[s.bucketId] = s.lastAtMs;
        out[s.bucketId] = {
          bucketId: s.bucketId,
          window: s.window,
          resetTimeMs: s.resetTimeMs,
          points: sanitizeCurvePoints(Array.isArray(s.data.curve) ? (s.data.curve as BurnCurvePoint[]) : []),
        };
      }
    }
    return out;
  }
}
