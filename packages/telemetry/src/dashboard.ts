import type {
  AnomalyTag,
  CurrencyCode,
  UsageBreakdownItem,
  UsageSeriesPoint,
  UsageSummary,
  UsageWindow,
} from '@agy-oasis/protocol';
import type { StoredRequestEvent, StoredUsageGroup } from '@agy-oasis/store';
import { isBufferedTailFlush, requestDuration } from './request-events.js';
import { classifyRequestAnomalies, isAuxiliaryRequest, modelIdentity } from './anomalies.js';
import { CURRENCY_META, DEFAULT_MODEL_RATES, estimateCost, type ModelRate } from './pricing.js';

export * from './anomalies.js';

const DAY_MS = 86_400_000;
const SEVEN_DAYS_MS = 7 * DAY_MS;

export interface DateRangeResult {
  start: number;
  end: number;
  resetTimeMs?: number | null;
}

export function dateRange(
  preset: UsageWindow | 'yesterday' | 'week' | 'month' | 'custom',
  now = Date.now(),
  custom: { start?: string; end?: string; oldestTimestamp?: number; weeklyResetTimeMs?: number | null } = {},
): DateRangeResult {
  if (preset === 'weeklyQuota') {
    const resetMs = custom.weeklyResetTimeMs;
    if (resetMs != null && Number.isFinite(resetMs) && resetMs > now) {
      return { start: resetMs - SEVEN_DAYS_MS, end: now, resetTimeMs: resetMs };
    }
    return { start: now - SEVEN_DAYS_MS, end: now, resetTimeMs: null };
  }
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (preset === 'today') return { start: +start, end: now };
  if (preset === '24h') return { start: now - DAY_MS, end: now };
  if (preset === '7d') return { start: now - SEVEN_DAYS_MS, end: now };
  if (preset === 'yesterday') {
    const until = +start;
    start.setDate(start.getDate() - 1);
    return { start: +start, end: until - 1 };
  }
  if (preset === 'week') { start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); return { start: +start, end: now }; }
  if (preset === 'month') { start.setDate(1); return { start: +start, end: now }; }
  if (preset === '30d') { start.setDate(start.getDate() - 29); return { start: +start, end: now }; }
  if (preset === 'custom' && custom.start && custom.end) {
    const a = Date.parse(`${custom.start}T00:00:00`);
    const b = Date.parse(`${custom.end}T00:00:00`);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      // Request queries use inclusive endpoints. Local days can span 23 or 25 hours.
      const next = new Date(Math.max(a, b));
      next.setDate(next.getDate() + 1);
      return { start: Math.min(a, b), end: +next - 1 };
    }
  }
  if (preset === 'all') return { start: Number.isFinite(custom.oldestTimestamp) ? (custom.oldestTimestamp as number) : 0, end: now };
  return { start: +start, end: now };
}

// The session header and the dashboard use the same samples. A mean needs no percentile sort.
export function averageRequestTtft(rows: readonly StoredRequestEvent[]): number {
  let sum = 0, count = 0, bufferedSum = 0, bufferedCount = 0;
  for (const row of rows) {
    const ttft = row.ttftMs;
    if (ttft == null || !Number.isFinite(ttft) || ttft <= 0 || isAuxiliaryRequest(row)) continue;
    if (isBufferedTailFlush(row.outputTokens, row.streamingMs, requestDuration(row), ttft)) {
      bufferedSum += ttft;
      bufferedCount++;
    } else {
      sum += ttft;
      count++;
    }
  }
  if (count) return Math.round(sum / count);
  return bufferedCount ? Math.round(bufferedSum / bufferedCount) : 0;
}

export interface SpeedSummary {
  output: number;
  duration: number;
  avgTps: number | null;
  peakTps: number | null;
}

export function summarizeRequestSpeed(rows: readonly StoredRequestEvent[]): SpeedSummary {
  const stream: { output: number; duration: number; streamingMs: number; tps: number; wholeTps: number | null }[] = [];
  const whole: { output: number; duration: number; streamingMs: number; tps: number; wholeTps: number | null }[] = [];

  for (const r of rows) {
    if (!r || isAuxiliaryRequest(r) || !Number.isFinite(r.outputTokens) || !(r.outputTokens > 0)) continue;
    const fullDur = requestDuration(r);
    const streamMode = r.tpsMode === 'stream' || (r.tpsMode == null && (r.streamingMs ?? 0) > 0 && r.tpsDurationMs === r.streamingMs);
    const bufferedTail = streamMode && isBufferedTailFlush(r.outputTokens, r.streamingMs, fullDur, r.ttftMs);
    const isStream = streamMode && !bufferedTail;
    const duration = bufferedTail
      ? fullDur
      : r.tpsDurationMs && r.tpsDurationMs > 0
        ? r.tpsDurationMs
        : isStream && r.streamingMs && r.streamingMs > 0
          ? r.streamingMs
          : fullDur;
    if (!duration || !Number.isFinite(duration) || duration <= 0) continue;
    const tps = (r.outputTokens * 1000) / duration;
    const wholeTps = fullDur && fullDur > 0 ? (r.outputTokens * 1000) / fullDur : null;
    (isStream ? stream : whole).push({ output: r.outputTokens, duration, streamingMs: r.streamingMs ?? 0, tps, wholeTps });
  }

  const sustained = stream.filter((s) => s.streamingMs >= 3000 && s.output >= 100);
  const reliableStream = stream.filter((s) => s.streamingMs >= 1000 && s.output >= 30);
  const reliableWhole = whole.filter((s) => s.duration >= 1000 && s.output >= 30);
  const pool = [sustained, reliableStream, reliableWhole, stream].find((samples) => samples.length) ?? whole;
  let accepted = pool;
  if (pool.length >= 5) {
    const sorted = pool.map((s) => s.tps).sort((a, b) => a - b);
    const q = (p: number): number => {
      const pos = (sorted.length - 1) * p;
      const lo = Math.floor(pos);
      const hi = Math.ceil(pos);
      return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
    };
    const q1 = q(0.25);
    const med = q(0.5);
    const q3 = q(0.75);
    const devs = sorted.map((v) => Math.abs(v - med)).sort((a, b) => a - b);
    const mad = devs[Math.floor(devs.length / 2)] ?? 0;
    const iqrFence = Math.max(q3 + 1.5 * (q3 - q1), q3 * 1.25);
    const madFence = Math.max(med * 8, med + 12 * mad);
    const fence = Math.min(iqrFence, madFence);
    const filtered = pool.filter((s) => s.tps <= fence || (s.wholeTps != null && s.wholeTps >= s.tps * 0.5));
    if (filtered.length) accepted = filtered;
  }

  let output = 0;
  let duration = 0;
  let peak = 0;
  for (const s of accepted) {
    output += s.output;
    duration += s.duration;
    if (s.tps > peak) peak = s.tps;
  }
  return {
    output,
    duration,
    avgTps: duration > 0 ? Number(((output * 1000) / duration).toFixed(1)) : null,
    peakTps: duration > 0 ? Number(peak.toFixed(1)) : null,
  };
}

export interface TtftSummary {
  avgTtftMs: number | null;
  p50TtftMs: number | null;
  p90TtftMs: number | null;
  lastTtftMs: number | null;
  ttftCount: number;
}

export function summarizeTtftValues(genuine: readonly number[], buffered: readonly number[], lastValue?: number): TtftSummary {
  const pool = genuine.length ? genuine : buffered;
  const sorted = [...pool].sort((a, b) => a - b);
  const pct = (p: number): number | null => {
    if (!sorted.length) return null;
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo));
  };
  return {
    avgTtftMs: pool.length ? Math.round(pool.reduce((s, v) => s + v, 0) / pool.length) : null,
    p50TtftMs: pct(0.5),
    p90TtftMs: pct(0.9),
    lastTtftMs: pool.length ? Math.round(lastValue ?? pool[pool.length - 1]) : null,
    ttftCount: pool.length,
  };
}

function addModelUsage(
  models: Map<string, UsageBreakdownItem>,
  row: StoredRequestEvent | StoredUsageGroup,
  costUsd: number | null,
): void {
  const key = modelIdentity(row.model).id || 'unknown';
  let item = models.get(key);
  if (!item) {
    item = { key, requests: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, costUsd: 0 };
    models.set(key, item);
  }
  const count = 'requests' in row ? row.requests : 1;
  item.requests += count;
  if (costUsd === null) item.unpricedRequests = (item.unpricedRequests ?? 0) + count;
  item.inputTokens += row.inputTokens;
  item.outputTokens += row.outputTokens;
  item.cacheReadTokens += row.cacheReadTokens;
  item.costUsd += costUsd ?? 0;
}

function rankModels(models: Map<string, UsageBreakdownItem>): UsageBreakdownItem[] {
  const tokens = (m: UsageBreakdownItem) => m.inputTokens + m.cacheReadTokens + m.outputTokens;
  return [...models.values()].sort((a, b) => tokens(b) - tokens(a) || a.key.localeCompare(b.key));
}

export function summarizeUsageGroups(rows: readonly StoredUsageGroup[]) {
  const models = new Map<string, UsageBreakdownItem>();
  let totalRequests = 0;
  let totalInputTokens = 0;
  let totalCacheReadTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;
  let unpricedRequests = 0;
  for (const row of rows) {
    const known = row.costUsd ?? estimateCost(row);
    if (known === null) unpricedRequests += row.requests;
    addModelUsage(models, row, known);
    totalRequests += row.requests;
    totalInputTokens += row.inputTokens;
    totalCacheReadTokens += row.cacheReadTokens;
    totalOutputTokens += row.outputTokens;
    totalCostUsd += known ?? 0;
  }
  return {
    totalRequests, totalInputTokens, totalCacheReadTokens, totalOutputTokens, unpricedRequests,
    totalCostUsd: Number(totalCostUsd.toFixed(6)), byModel: rankModels(models),
  };
}

/**
 * Produces the canonical protocol `UsageSummary` across App + CLI + ACP sources,
 * including per-source/per-model breakdown, daily series, TTFT, decode TPS, FX cost, and anomaly counts.
 */
export function buildUsageSummary(
  requests: readonly StoredRequestEvent[],
  options: {
    window?: UsageWindow;
    currency?: CurrencyCode;
    fxRate?: number;
    rates?: readonly ModelRate[];
    pricingMode?: 'promo' | 'standard';
    nowMs?: number;
    weeklyResetTimeMs?: number | null;
    accountSwitchTimesMs?: readonly number[];
  } = {},
): UsageSummary {
  const window = options.window ?? '7d';
  const currency: CurrencyCode = options.currency ?? 'USD';
  const fxRate = options.fxRate && options.fxRate > 0 ? options.fxRate : CURRENCY_META[currency]?.fallback ?? 1;
  const rates = options.rates ?? DEFAULT_MODEL_RATES;
  const nowMs = options.nowMs ?? Date.now();
  const range = dateRange(window, nowMs, { weeklyResetTimeMs: options.weeklyResetTimeMs });

  const selected = requests.filter((r) => Number.isFinite(r.timestampMs) && r.timestampMs >= range.start && r.timestampMs <= range.end);
  const anomaliesById = classifyRequestAnomalies(selected, options.accountSwitchTimesMs);

  const convIds = new Set<string>();
  const bySourceMap = new Map<string, UsageBreakdownItem>();
  const byModelMap = new Map<string, UsageBreakdownItem>();
  const dailyMap = new Map<string, UsageSeriesPoint>();
  const anomalyCounts: Partial<Record<AnomalyTag, number>> = {};

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheReadTokens = 0;
  let totalCostUsd = 0;
  let unpricedRequests = 0;

  for (const r of selected) {
    if (r.conversationId) convIds.add(r.conversationId);
    const known = r.costUsd ?? estimateCost(r, rates, { pricingMode: options.pricingMode });
    const costUsd = known ?? 0;
    totalInputTokens += r.inputTokens;
    totalOutputTokens += r.outputTokens;
    totalCacheReadTokens += r.cacheReadTokens;
    totalCostUsd += costUsd;

    const srcKey = r.source || 'app';
    let sItem = bySourceMap.get(srcKey);
    if (!sItem) { sItem = { key: srcKey, requests: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, costUsd: 0 }; bySourceMap.set(srcKey, sItem); }
    sItem.requests++; sItem.inputTokens += r.inputTokens; sItem.outputTokens += r.outputTokens; sItem.cacheReadTokens += r.cacheReadTokens; sItem.costUsd += costUsd;

    addModelUsage(byModelMap, r, known);

    const d = new Date(r.timestampMs);
    const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    let dPt = dailyMap.get(dayKey);
    if (!dPt) { dPt = { bucketKey: dayKey, requests: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, costUsd: 0 }; dailyMap.set(dayKey, dPt); }
    dPt.requests++; dPt.inputTokens += r.inputTokens; dPt.outputTokens += r.outputTokens; dPt.cacheReadTokens += r.cacheReadTokens; dPt.costUsd += costUsd;

    if (known === null) {
      unpricedRequests++;
      sItem.unpricedRequests = (sItem.unpricedRequests ?? 0) + 1;
      dPt.unpricedRequests = (dPt.unpricedRequests ?? 0) + 1;
    }
    for (const tag of anomaliesById.get(r.id) ?? []) anomalyCounts[tag] = (anomalyCounts[tag] ?? 0) + 1;
  }

  const speed = summarizeRequestSpeed(selected);
  const totalIn = totalInputTokens + totalCacheReadTokens;

  return {
    window, currency, fxRate,
    totalRequests: selected.length, unpricedRequests,
    totalConversations: convIds.size,
    totalInputTokens, totalOutputTokens, totalCacheReadTokens, totalCacheWriteTokens: 0,
    cacheHitRate: totalIn > 0 ? Number((totalCacheReadTokens / totalIn).toFixed(4)) : 0,
    avgDecodeTps: speed.avgTps ?? 0,
    avgTtftMs: averageRequestTtft(selected),
    totalCostUsd: Number(totalCostUsd.toFixed(6)),
    totalCostLocal: Number((totalCostUsd * fxRate).toFixed(6)),
    bySource: [...bySourceMap.values()].sort((a, b) => b.requests - a.requests),
    byModel: rankModels(byModelMap),
    dailySeries: [...dailyMap.values()].sort((a, b) => a.bucketKey.localeCompare(b.bucketKey)),
    anomalyCounts: anomalyCounts as Record<AnomalyTag, number>,
  };
}
