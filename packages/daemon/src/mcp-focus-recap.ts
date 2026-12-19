import {
  formatDailyFocusRecapMarkdown,
  type FocusJournalStats,
  type OasisConfig,
  type QuotaSnapshot,
} from '@agy-oasis/protocol';
import type { OasisDb, PackManager } from '@agy-oasis/store';
import { buildUsageSummary } from '@agy-oasis/telemetry';
import type { McpToolCallResult } from './mcp-tool-defs.js';

export function formatLocalDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function resolveQuotaHeadroom(
  db: OasisDb,
  getQuotaSnapshot?: () => QuotaSnapshot | null,
): { quota5hRemainingPct: number | null; quota7dRemainingPct: number | null; quotaSummary: string | null } {
  const live = getQuotaSnapshot?.();
  if (live) {
    return {
      quota5hRemainingPct: live.primary5h ? Math.round(live.primary5h.remainingFraction * 100) : null,
      quota7dRemainingPct: live.primary7d ? Math.round(live.primary7d.remainingFraction * 100) : null,
      quotaSummary: live.summaryText ?? null,
    };
  }
  const stored = db.listQuotaSnapshots()[0];
  if (!stored) return { quota5hRemainingPct: null, quota7dRemainingPct: null, quotaSummary: null };
  const buckets = Array.isArray(stored.buckets)
    ? (stored.buckets as Array<{ window?: string; remainingFraction?: number }>)
    : [];
  const b5 = buckets.find((b) => b.window === '5h' && typeof b.remainingFraction === 'number');
  const b7 = buckets.find((b) => (b.window === '7d' || b.window === 'weekly') && typeof b.remainingFraction === 'number');
  return {
    quota5hRemainingPct: b5 && typeof b5.remainingFraction === 'number' ? Math.round(b5.remainingFraction * 100) : null,
    quota7dRemainingPct: b7 && typeof b7.remainingFraction === 'number' ? Math.round(b7.remainingFraction * 100) : null,
    quotaSummary: null,
  };
}

export function buildMcpFocusRecapResult(opts: {
  args: Record<string, unknown>;
  db: OasisDb;
  packs: PackManager;
  cfg: OasisConfig;
  getLiveSessionCount?: () => number;
  getQuotaSnapshot?: () => QuotaSnapshot | null;
  getFocusStats?: () => FocusJournalStats;
}): McpToolCallResult {
  const { args, db, packs, cfg } = opts;
  const days = typeof args.days === 'number' && args.days > 0 ? Math.min(90, Math.floor(args.days)) : 7;
  const startDay = new Date();
  startDay.setHours(0, 0, 0, 0);
  startDay.setDate(startDay.getDate() - (days - 1));
  const since = formatLocalDateKey(startDay);
  const rows = db.listFocusDaily(since);
  const requests = db.queryRequestEvents({ startMs: startDay.getTime() });
  const usageWindow = days === 1 ? 'today' : days === 7 ? '7d' : days === 30 ? '30d' : 'all';
  const usage = buildUsageSummary(requests, { window: usageWindow, currency: cfg.telemetry.currency });
  const totalSeconds = rows.reduce((s, r) => s + r.activeSeconds, 0);
  const totalTurns = rows.reduce((s, r) => s + r.turns, 0);
  const totalTokens = usage.totalInputTokens + usage.totalOutputTokens + usage.totalCacheReadTokens;
  const todayKey = formatLocalDateKey();
  const today = rows.find((r) => r.dateKey === todayKey);
  const focusStats = opts.getFocusStats?.();
  const focusMinutes = focusStats ? Math.round(focusStats.activeMinutes) : Math.round((today?.activeSeconds ?? 0) / 60);
  const terrariumStage = Math.min(5, Math.max(1, Math.floor(focusMinutes / 30) + 1));
  const quota = resolveQuotaHeadroom(db, opts.getQuotaSnapshot);

  const markdown = formatDailyFocusRecapMarkdown({
    date: todayKey,
    scene: cfg.scene,
    focusMinutes,
    goalMinutes: cfg.telemetry.dailyGoalMinutes,
    streakDays: focusStats?.streakDays ?? Math.max(1, rows.length),
    terrariumTier: focusStats?.terrariumTier,
    turnsCompleted: focusStats?.turnsCompleted ?? today?.turns ?? totalTurns,
    totalRequests: usage.totalRequests,
    totalTokens,
    inputTokens: usage.totalInputTokens,
    outputTokens: usage.totalOutputTokens,
    cacheReadTokens: usage.totalCacheReadTokens,
    cacheHitRate: usage.cacheHitRate,
    costUsd: usage.totalCostUsd,
    costLocal: usage.totalCostLocal,
    currency: cfg.telemetry.currency,
    quota5hRemainingPct: quota.quota5hRemainingPct,
    quota7dRemainingPct: quota.quota7dRemainingPct,
    quotaSummary: quota.quotaSummary,
    topModels: usage.byModel.slice(0, 5).map((m) => ({
      model: m.key,
      requests: m.requests,
      tokens: m.inputTokens + m.cacheReadTokens + m.outputTokens,
      costUsd: m.costUsd,
    })),
  });

  const payload = {
    title: 'Oasis Focus Recap',
    scene: cfg.scene,
    days,
    sinceDate: since,
    focusMinutes,
    totalMinutes: Math.round(totalSeconds / 60),
    totalTurns,
    totalRequests: usage.totalRequests,
    totalInputTokens: usage.totalInputTokens,
    totalOutputTokens: usage.totalOutputTokens,
    totalCacheReadTokens: usage.totalCacheReadTokens,
    totalTokens,
    cacheHitRate: usage.cacheHitRate,
    cacheHitPct: Number((usage.cacheHitRate * 100).toFixed(1)),
    totalCostUsd: Number(usage.totalCostUsd.toFixed(4)),
    quota5hRemainingPct: quota.quota5hRemainingPct,
    quota7dRemainingPct: quota.quota7dRemainingPct,
    terrariumStage,
    packCount: packs.listSummaries().length,
    activeSessions: opts.getLiveSessionCount?.() ?? 0,
    markdown,
    summary: `Last ${days}d: ${Math.round(totalSeconds / 60)}m focus (${focusMinutes}m today, Terrarium Stage ${terrariumStage}), ${usage.totalRequests} requests, ${totalTokens.toLocaleString()} tokens (${(usage.cacheHitRate * 100).toFixed(1)}% cache), $${usage.totalCostUsd.toFixed(3)}.`,
  };
  return { content: [{ type: 'text', text: markdown }], structuredContent: payload };
}
