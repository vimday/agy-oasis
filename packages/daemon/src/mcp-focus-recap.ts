import {
  formatDailyFocusRecapMarkdown,
  formatUsageCost,
  type FocusJournalStats,
  type OasisConfig,
  type QuotaSnapshot,
} from '@agy-oasis/protocol';
import type { OasisDb, PackManager } from '@agy-oasis/store';
import { ExchangeRateCache, FocusChronometer, OfficialQuotaService, summarizeUsageGroups } from '@agy-oasis/telemetry';
import type { McpToolCallResult } from './mcp-tool-defs.js';

export function formatLocalDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function resolveQuotaHeadroom(
  db: OasisDb,
  getQuotaSnapshot?: () => QuotaSnapshot | null,
): { quota5hRemainingPct: number | null; quota7dRemainingPct: number | null; quotaSummary: string | null } {
  const quota = getQuotaSnapshot ? getQuotaSnapshot() : new OfficialQuotaService({ db, binaryPath: null }).getLatest();
  return {
    quota5hRemainingPct: quota?.primary5h ? Math.round(quota.primary5h.remainingFraction * 100) : null,
    quota7dRemainingPct: quota?.primary7d ? Math.round(quota.primary7d.remainingFraction * 100) : null,
    quotaSummary: quota?.summaryText ?? null,
  };
}

export function buildMcpFocusRecapResult(opts: {
  args: Record<string, unknown>;
  db: OasisDb;
  packs: PackManager;
  cfg: OasisConfig;
  fxCache?: ExchangeRateCache;
  getOwnerMode?: () => 'sidecar' | 'cli';
  getLiveSessionCount?: () => number;
  getQuotaSnapshot?: () => QuotaSnapshot | null;
  getFocusStats?: () => FocusJournalStats;
}): McpToolCallResult {
  const { args, db, packs, cfg } = opts;
  const owner = opts.getOwnerMode?.() ?? 'cli';
  if (!cfg.telemetry.enabled || !cfg.telemetry.focusChronometer) {
    const summary = cfg.telemetry.enabled ? 'Focus tracking is off.' : 'Telemetry is off.';
    return {
      content: [{ type: 'text', text: summary }],
      structuredContent: {
        title: 'Oasis Focus Recap', owner, scene: cfg.scene, locale: cfg.locale.locale,
        activeSessions: cfg.telemetry.enabled ? opts.getLiveSessionCount?.() ?? 0 : 0,
        packCount: packs.listSummaries().length,
        telemetryEnabled: cfg.telemetry.enabled, focusEnabled: false, summary,
      },
    };
  }
  const days = typeof args.days === 'number' && args.days >= 1 ? Math.min(90, Math.floor(args.days)) : 1;
  const startDay = new Date();
  startDay.setHours(0, 0, 0, 0);
  startDay.setDate(startDay.getDate() - (days - 1));
  const since = formatLocalDateKey(startDay);
  const todayKey = formatLocalDateKey();
  const rows = db.listFocusDaily(since).filter((r) => r.dateKey <= todayKey);
  const groups = db.queryUsageGroups(startDay.getTime(), Date.now(), {
    includeCli: cfg.telemetry.includeCli, includeAcp: cfg.telemetry.includeAcp,
  });
  const fxRate = (opts.fxCache ?? new ExchangeRateCache({ db })).getRate(cfg.telemetry.currency);
  const usage = summarizeUsageGroups(groups);
  const totalIn = usage.totalInputTokens + usage.totalCacheReadTokens;
  const cacheHitRate = totalIn > 0 ? Number((usage.totalCacheReadTokens / totalIn).toFixed(4)) : 0;
  const totalCostLocal = Number((usage.totalCostUsd * fxRate).toFixed(6));
  const totalSeconds = rows.reduce((s, r) => s + r.activeSeconds, 0);
  const totalTurns = rows.reduce((s, r) => s + r.turns, 0);
  const totalTokens = totalIn + usage.totalOutputTokens;
  const focusStats = opts.getFocusStats?.() ?? new FocusChronometer({ db }).getJournalStats();
  const focusMinutes = Math.round(focusStats.activeMinutes);
  const terrariumStage = { seed: 1, sprout: 2, grove: 3, canopy: 4, sanctuary: 5 }[focusStats.terrariumTier];
  const quota = resolveQuotaHeadroom(db, opts.getQuotaSnapshot);

  const markdown = formatDailyFocusRecapMarkdown({
    date: days === 1 ? todayKey : `${since} – ${todayKey}`,
    scene: cfg.scene,
    focusMinutes: days === 1 ? focusMinutes : Math.round(totalSeconds / 60),
    goalMinutes: cfg.telemetry.dailyGoalMinutes * days,
    streakDays: focusStats.streakDays,
    terrariumTier: days === 1 ? focusStats.terrariumTier : undefined,
    turnsCompleted: days === 1 ? focusStats.turnsCompleted : totalTurns,
    totalRequests: usage.totalRequests, unpricedRequests: usage.unpricedRequests,
    totalTokens,
    inputTokens: usage.totalInputTokens,
    outputTokens: usage.totalOutputTokens,
    cacheReadTokens: usage.totalCacheReadTokens,
    cacheHitRate: totalIn > 0 ? cacheHitRate : undefined,
    costUsd: usage.totalCostUsd,
    costLocal: totalCostLocal,
    currency: cfg.telemetry.currency,
    quota5hRemainingPct: quota.quota5hRemainingPct,
    quota7dRemainingPct: quota.quota7dRemainingPct,
    quotaSummary: quota.quotaSummary,
    topModels: usage.byModel.slice(0, 5).map((m) => ({
      model: m.key,
      requests: m.requests,
      tokens: m.inputTokens + m.cacheReadTokens + m.outputTokens,
      costUsd: m.costUsd, unpricedRequests: m.unpricedRequests,
    })),
  });

  const cost = formatUsageCost('$' + usage.totalCostUsd.toFixed(3), usage.totalRequests, usage.unpricedRequests);
  const payload = {
    title: 'Oasis Focus Recap',
    owner,
    locale: cfg.locale.locale,
    scene: cfg.scene,
    days,
    sinceDate: since,
    focusMinutes,
    totalMinutes: Math.round(totalSeconds / 60),
    totalTurns,
    totalRequests: usage.totalRequests, unpricedRequests: usage.unpricedRequests,
    totalInputTokens: usage.totalInputTokens,
    totalOutputTokens: usage.totalOutputTokens,
    totalCacheReadTokens: usage.totalCacheReadTokens,
    totalTokens,
    cacheHitRate,
    cacheHitPct: Number((cacheHitRate * 100).toFixed(1)),
    totalCostUsd: Number(usage.totalCostUsd.toFixed(4)),
    quota5hRemainingPct: quota.quota5hRemainingPct,
    quota7dRemainingPct: quota.quota7dRemainingPct,
    terrariumStage,
    packCount: packs.listSummaries().length,
    activeSessions: opts.getLiveSessionCount?.() ?? 0,
    markdown,
    summary: `Last ${days}d: ${Math.round(totalSeconds / 60)}m focus (${focusMinutes}m today, Terrarium Stage ${terrariumStage}), ${usage.totalRequests} requests, ${totalTokens.toLocaleString()} tokens (${(cacheHitRate * 100).toFixed(1)}% cache), ${cost}.`,
  };
  return { content: [{ type: 'text', text: markdown }], structuredContent: payload };
}
