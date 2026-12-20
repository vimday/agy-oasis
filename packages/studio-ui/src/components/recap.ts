import { formatDailyFocusRecapMarkdown, type UsageBreakdownItem } from '@agy-oasis/protocol/browser';
import type { StudioSnapshot } from '../types.js';
import { localDateKey, requestCost } from './usage-data.js';

// Older sidecars only expose recent requests. Never include a previous day in a daily recap.
export function localDayUsage(snapshot: StudioSnapshot, date: string): NonNullable<StudioSnapshot['todayUsage']> {
  const models = new Map<string, UsageBreakdownItem>();
  const rows = snapshot.requests.filter((r) => localDateKey(new Date(r.ts)) === date);
  let unpricedRequests = 0, totalInputTokens = 0, totalCacheReadTokens = 0, totalOutputTokens = 0, totalCostUsd = 0;
  for (const r of rows) {
    const key = r.modelId ?? r.model;
    const m = models.get(key) ?? { key, requests: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, costUsd: 0 };
    m.requests++;
    m.inputTokens += r.inputTokens;
    m.cacheReadTokens += r.cacheReadTokens;
    m.outputTokens += r.outputTokens;
    const price = requestCost(r);
    if (price === null) {
      m.unpricedRequests = (m.unpricedRequests ?? 0) + 1;
      unpricedRequests++;
    } else { m.costUsd += price; totalCostUsd += price; }
    models.set(key, m);
    totalInputTokens += r.inputTokens;
    totalCacheReadTokens += r.cacheReadTokens;
    totalOutputTokens += r.outputTokens;
  }
  return {
    totalInputTokens, totalCacheReadTokens, totalOutputTokens, totalCostUsd,
    totalRequests: rows.length, unpricedRequests, byModel: [...models.values()],
  };
}

export function studioRecap(snapshot: StudioSnapshot, now = new Date()): string {
  const date = localDateKey(now);
  const usage = snapshot.todayUsage ?? localDayUsage(snapshot, date);
  const totalIn = usage.totalInputTokens + usage.totalCacheReadTokens;
  const { chronometer: focus, quota, currency } = snapshot;
  const fx = snapshot.fxRates[currency];
  return formatDailyFocusRecapMarkdown({
    date, scene: snapshot.scene,
    focusMinutes: focus.todayMinutes, goalMinutes: focus.dailyGoalMinutes,
    streakDays: focus.streakDays, terrariumTier: focus.terrariumLabel, turnsCompleted: focus.completedTasks,
    totalRequests: usage.totalRequests, unpricedRequests: usage.unpricedRequests,
    inputTokens: usage.totalInputTokens, cacheReadTokens: usage.totalCacheReadTokens, outputTokens: usage.totalOutputTokens,
    cacheHitRate: totalIn ? usage.totalCacheReadTokens / totalIn : undefined,
    costUsd: usage.totalCostUsd, costLocal: fx ? usage.totalCostUsd * fx : undefined, currency,
    quota5hRemainingPct: quota.fiveHourRemaining === null ? null : quota.fiveHourRemaining * 100,
    quota7dRemainingPct: quota.sevenDayRemaining === null ? null : quota.sevenDayRemaining * 100,
    topModels: usage.byModel.map((m) => ({
      model: m.key, requests: m.requests, tokens: m.inputTokens + m.cacheReadTokens + m.outputTokens, costUsd: m.costUsd,
      unpricedRequests: m.unpricedRequests,
    })).sort((a, b) => b.tokens - a.tokens).slice(0, 5),
    activeSessions: snapshot.sessions.filter((s) => s.orbState !== 'idle').slice(0, 6).map((s) => ({
      title: s.title, source: s.source.toUpperCase(), model: s.model, ctxPct: s.contextKnown === false ? undefined : s.ctxPercent,
    })),
  });
}
