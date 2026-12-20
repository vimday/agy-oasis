import { formatDailyFocusRecapMarkdown, type UsageBreakdownItem } from '@agy-oasis/protocol/browser';
import type { StudioSnapshot } from '../types.js';

function dateKey(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

// Older sidecars only expose recent requests. Never include a previous day in a daily recap.
export function localDayUsage(snapshot: StudioSnapshot, date: string): NonNullable<StudioSnapshot['todayUsage']> {
  const models = new Map<string, UsageBreakdownItem>();
  const rows = snapshot.requests.filter((r) => dateKey(new Date(r.ts)) === date);
  let totalInputTokens = 0, totalCacheReadTokens = 0, totalOutputTokens = 0, totalCostUsd = 0;
  for (const r of rows) {
    const m = models.get(r.model) ?? { key: r.model, requests: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, costUsd: 0 };
    m.requests++;
    m.inputTokens += r.inputTokens;
    m.cacheReadTokens += r.cacheReadTokens;
    m.outputTokens += r.outputTokens;
    if (r.costKnown === false) m.unpricedRequests = (m.unpricedRequests ?? 0) + 1;
    else { m.costUsd += r.costUsd; totalCostUsd += r.costUsd; }
    models.set(r.model, m);
    totalInputTokens += r.inputTokens;
    totalCacheReadTokens += r.cacheReadTokens;
    totalOutputTokens += r.outputTokens;
  }
  return {
    totalInputTokens, totalCacheReadTokens, totalOutputTokens, totalCostUsd,
    totalRequests: rows.length, unpricedRequests: rows.filter((r) => r.costKnown === false).length, byModel: [...models.values()],
  };
}

export function studioRecap(snapshot: StudioSnapshot, now = new Date()): string {
  const date = dateKey(now);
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
