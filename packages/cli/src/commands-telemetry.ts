import {
  formatCompactTokens, formatCurrency, formatUsageCost, formatDailyFocusRecapMarkdown, formatDurationMinutes, OASIS_PROTOCOL_VERSION,
} from '@agy-oasis/protocol';
import { TELEMETRY_RETENTION_DAYS } from '@agy-oasis/store';
import { buildUsageSummary, dateRange, ExchangeRateCache, summarizeUsageGroups } from '@agy-oasis/telemetry';
import {
  localDateKey, notifySettingsChange, openCliContext, readMonitor, resolveQuotaSnapshot, setMuted,
  syncTelemetryAndFocus, visibleSource, type CliIo,
} from './cli-context.js';
import { foldMetrics, rankUsage, renderUsageBreakdown, wrapMessage } from './usage-report.js';
import { compareUsage, previousPeriod, renderUsageComparison } from './usage-comparison.js';
import { runLiveTui } from './tui.js';

export type { CliIo } from './cli-context.js';

export function parseDaysOption(raw: string | undefined, fallback = 7, max = 3650): number {
  if (raw == null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const truncated = Math.trunc(n);
  if (truncated < 1) return fallback;
  return Math.min(max, truncated);
}

export async function cmdStatus(flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const ctx = openCliContext(env);
  try {
    const { state, muted, daemonPort, streakDays, terrariumTier } = await readMonitor(ctx, env);
    const payload = {
      version: OASIS_PROTOCOL_VERSION, scene: state.scene, muted, soundEnabled: !state.muted,
      daemonAlive: state.daemonAlive, daemonPort, state: state.recentEvents[0]?.event ?? 'idle',
      ctxPct: state.ctxPct == null ? null : Math.round(state.ctxPct),
      orbState: state.orbState, activeSessions: state.activeSessions,
      telemetryEnabled: state.telemetryEnabled, focusEnabled: state.focusEnabled,
      quota5hPct: state.quota5hPct, quota7dPct: state.quota7dPct,
      focusMinutes: state.focusMinutes, terrariumTier, streakDays, packs: ctx.packs.listSummaries().length,
    };

    if (flags.has('--json')) {
      io.stdout(JSON.stringify(payload) + '\n');
    } else {
      const icon = state.daemonAlive ? '●' : '○';
      const muteStr = state.muted ? ' muted' : '';
      const qStr = (payload.quota5hPct !== null ? ` 5h:${payload.quota5hPct}%` : '') +
        (payload.quota7dPct !== null ? ` 7d:${payload.quota7dPct}%` : '');
      const cStr = payload.ctxPct !== null ? ` ctx:${payload.ctxPct}%` : '';
      const activity = state.telemetryEnabled === false ? 'telemetry off' :
        [state.orbState, state.focusEnabled ? formatDurationMinutes(state.focusMinutes) : 'focus off'].join(' ');
      io.stdout(`${icon} oasis:${state.scene}${muteStr}${qStr}${cStr} ${activity}\n`);
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdUsage(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const width = io.terminal?.columns || Number(env.COLUMNS) || 80;
  const option = (key: string) => args.includes(key) ? args[args.indexOf(key) + 1] : undefined;
  const today = flags.has('--today');
  const days = today ? 1 : parseDaysOption(option('--days'));
  const effectiveDays = Math.min(days, TELEMETRY_RETENTION_DAYS);
  const source = option('--source');
  const by = option('--by');
  const period = today ? 'today' : `last ${effectiveDays}d`;
  const ctx = openCliContext(env);
  try {
    syncTelemetryAndFocus(ctx);
    const cfg = ctx.settings.getConfig();
    const quotaSnap = cfg.telemetry.enabled ? await resolveQuotaSnapshot(ctx.quotaService, env) : null;
    const endMs = Date.now();
    const startMs = today ? dateRange('today', endMs).start : endMs - effectiveDays * 86_400_000;
    const { enabled, includeCli, includeAcp } = cfg.telemetry;
    const visible = enabled && (!source || visibleSource(source, cfg.telemetry));
    const fxRates = new ExchangeRateCache({ db: ctx.db }).getRates();
    const currency = cfg.telemetry.currency;
    const summarize = (period: { startMs: number; endMs: number }) => {
      const rows = visible ? ctx.db.queryRequestEvents({ ...period, source, includeCli, includeAcp }) : [];
      return buildUsageSummary(rows, { window: 'all', nowMs: period.endMs, currency, fxRate: fxRates[currency] });
    };
    const usage = summarize({ startMs, endMs });
    const prior = flags.has('--compare') && visible ? previousPeriod({ startMs, endMs }, today) : null;
    const comparisonLimited = prior !== null && !today && 2 * days > TELEMETRY_RETENTION_DAYS;
    const comparison = prior && !comparisonLimited ? compareUsage(usage, summarize(prior), prior, by) : null;
    const bySource: Record<string, number> = {};
    for (const s of usage.bySource) bySource[s.key] = s.requests;

    const breakdown = by ? rankUsage(by === 'model' ? usage.byModel : usage.bySource) : undefined;
    const summary = {
      startMs, endMs, source, by, breakdown, byModel: usage.byModel, telemetryEnabled: enabled,
      ...(flags.has('--compare') && { comparison }),
      ...(comparisonLimited && { comparisonUnavailable: 'retention' }),
      ...((comparisonLimited || days > effectiveDays) && { retentionDays: TELEMETRY_RETENTION_DAYS, effectiveDays }),
      days, requests: usage.totalRequests, conversations: usage.totalConversations,
      inputTokens: usage.totalInputTokens, cacheReadTokens: usage.totalCacheReadTokens,
      outputTokens: usage.totalOutputTokens, unpricedRequests: usage.unpricedRequests,
      cacheHitPct: Number((usage.cacheHitRate * 100).toFixed(1)),
      avgDecodeTps: usage.avgDecodeTps, avgTtftMs: usage.avgTtftMs,
      costUsd: Number(usage.totalCostUsd.toFixed(4)), currency, costLocal: usage.totalCostLocal,
      bySource, bySourceDetailed: usage.bySource,
      quota: quotaSnap ? {
        fiveHourPct: quotaSnap.primary5h ? Math.round(quotaSnap.primary5h.remainingFraction * 100) : null,
        sevenDayPct: quotaSnap.primary7d ? Math.round(quotaSnap.primary7d.remainingFraction * 100) : null,
        plan: quotaSnap.accountPlan,
      } : null,
    };
    if (flags.has('--json')) {
      io.stdout(JSON.stringify(summary, null, 2) + '\n');
    } else {
      if (!visible) {
        io.stdout(wrapMessage(!enabled ? 'Telemetry is turned off.' : `Telemetry for ${source} is turned off.`, width));
        return 0;
      }
      if (days > effectiveDays || comparisonLimited) {
        const advice = comparisonLimited ? ` Comparison unavailable. Use --days ${Math.floor(TELEMETRY_RETENTION_DAYS / 2)} or less to compare.` : '';
        io.stdout(wrapMessage(`Only the last ${TELEMETRY_RETENTION_DAYS} days of requests are retained.${advice}`, width));
      }
      if (!summary.requests && !comparison?.previous.requests) {
        const label = source ? ` from ${source}` : '';
        io.stdout(wrapMessage(`No requests${label} recorded ${today ? period : 'in the ' + period}. Start a chat or run "agy-oasis doctor".`, width));
        return 0;
      }
      const totalTok = summary.inputTokens + summary.cacheReadTokens + summary.outputTokens;
      const amount = formatCurrency(usage.totalCostUsd, currency, fxRates);
      const heading = foldMetrics(['Oasis Usage', today ? 'today' : `${effectiveDays}d`, source ?? ''], width);
      const cache = usage.totalInputTokens + usage.totalCacheReadTokens ? summary.cacheHitPct + '%' : '—';
      const metrics = foldMetrics([
        ...(comparison ? [] : [
          formatUsageCost(amount, summary.requests, summary.unpricedRequests),
          summary.requests + (summary.requests === 1 ? ' req' : ' reqs'),
          formatCompactTokens(totalTok) + ' tok', 'cache ' + cache,
        ]),
        summary.unpricedRequests ? `${summary.unpricedRequests} unpriced` : '',
        summary.avgDecodeTps > 0 ? `${summary.avgDecodeTps} t/s` : '',
        summary.quota?.fiveHourPct != null ? `5h left ${summary.quota.fiveHourPct}%` : '',
      ], width);
      io.stdout(heading + '\n');
      if (comparison) io.stdout(renderUsageComparison(usage, comparison, today, days, fxRates, width));
      if (metrics) io.stdout(metrics + '\n');
      if (by && breakdown?.length && !(source && by === 'source')) {
        io.stdout('\n' + renderUsageBreakdown(by, breakdown, currency, fxRates, width));
      }
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdJournal(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const width = io.terminal?.columns || Number(env.COLUMNS) || 80;
  const daysIdx = args.indexOf('--days');
  const days = parseDaysOption(daysIdx >= 0 ? args[daysIdx + 1] : undefined);
  const ctx = openCliContext(env);
  try {
    syncTelemetryAndFocus(ctx);
    const now = new Date();
    const today = localDateKey(now);
    const start = new Date(now);
    start.setDate(start.getDate() - (days - 1));
    const since = localDateKey(start);
    const { telemetry } = ctx.settings.getConfig();
    const focusEnabled = telemetry.enabled && telemetry.focusChronometer;
    const allRows = focusEnabled ? ctx.db.listFocusDaily() : [];
    const rows = allRows.filter((row) =>
      row.dateKey >= since && row.dateKey <= today && (row.activeSeconds > 0 || row.turns > 0 || row.keystrokes > 0 || row.typedChars > 0),
    );
    const stats = ctx.chronometer.getJournalStats(today, now, allRows);
    const totalMin = Math.round(rows.reduce((s, r) => s + r.activeSeconds, 0) / 60);
    const totalTurns = rows.reduce((s, r) => s + r.turns, 0);
    const payload = {
      days, focusEnabled, activeDays: rows.length, todayMinutes: Math.round(stats.activeMinutes),
      streakDays: stats.streakDays, terrariumTier: stats.terrariumTier,
      totalMinutes: totalMin, totalTurns, entries: rows,
    };
    if (flags.has('--json')) {
      io.stdout(JSON.stringify(payload, null, 2) + '\n');
    } else if (!focusEnabled) {
      io.stdout(wrapMessage('Focus tracking is turned off.', width));
    } else if (!rows.length) {
      io.stdout(wrapMessage(`No focus sessions recorded in the last ${days}d. Start a chat in Antigravity or agy.`, width));
    } else {
      const heading = foldMetrics(['Oasis Focus Journal', days === 1 ? 'today' : days + 'd'], width);
      const metrics = foldMetrics([
        formatDurationMinutes(totalMin),
        days > 1 ? rows.length + (rows.length === 1 ? ' active day' : ' active days') : '',
        totalTurns + (totalTurns === 1 ? ' turn' : ' turns'),
        days > 1 ? 'today ' + formatDurationMinutes(payload.todayMinutes) : '',
        stats.streakDays + 'd streak', stats.terrariumTier,
      ], width);
      io.stdout(heading + '\n' + metrics + '\n');
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdRecap(flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const ctx = openCliContext(env);
  try {
    syncTelemetryAndFocus(ctx);
    const cfg = ctx.settings.getConfig();
    const quotaSnap = cfg.telemetry.enabled ? await resolveQuotaSnapshot(ctx.quotaService, env) : null;
    const now = new Date();
    const today = localDateKey(now);
    const focusEnabled = cfg.telemetry.enabled && cfg.telemetry.focusChronometer;
    const journal = ctx.chronometer.getJournalStats(today, now, focusEnabled ? undefined : []);
    const { start, end } = dateRange('today', +now);
    const currency = cfg.telemetry.currency;
    const fxRate = new ExchangeRateCache({ db: ctx.db }).getRate(currency);
    const daily = summarizeUsageGroups(cfg.telemetry.enabled ? ctx.db.queryUsageGroups(start, end, cfg.telemetry) : []);
    const totalIn = daily.totalInputTokens + daily.totalCacheReadTokens;
    const usage = {
      ...daily,
      cacheHitRate: totalIn ? daily.totalCacheReadTokens / totalIn : 0,
      totalCostLocal: Number((daily.totalCostUsd * fxRate).toFixed(6)),
    };
    const totalTok = usage.totalInputTokens + usage.totalCacheReadTokens + usage.totalOutputTokens;
    const goalPct = Math.min(100, Math.round((journal.activeMinutes / Math.max(1, cfg.telemetry.dailyGoalMinutes)) * 100));
    const sessions = cfg.telemetry.enabled ? ctx.aggregator.toConversationMetricsList()
      .filter((s) => s.isActive && visibleSource(s.source, cfg.telemetry)).slice(0, 6) : [];
    const markdown = formatDailyFocusRecapMarkdown({
      date: today,
      scene: cfg.scene,
      focusMinutes: Math.round(journal.activeMinutes),
      goalMinutes: cfg.telemetry.dailyGoalMinutes,
      streakDays: journal.streakDays,
      terrariumTier: journal.terrariumTier,
      turnsCompleted: journal.turnsCompleted,
      totalRequests: usage.totalRequests, unpricedRequests: usage.unpricedRequests,
      totalTokens: totalTok,
      inputTokens: usage.totalInputTokens,
      outputTokens: usage.totalOutputTokens,
      cacheReadTokens: usage.totalCacheReadTokens,
      cacheHitRate: totalIn ? usage.cacheHitRate : undefined,
      costUsd: usage.totalCostUsd,
      costLocal: usage.totalCostLocal,
      currency: cfg.telemetry.currency,
      quota5hRemainingPct: quotaSnap?.primary5h ? Math.round(quotaSnap.primary5h.remainingFraction * 100) : null,
      quota7dRemainingPct: quotaSnap?.primary7d ? Math.round(quotaSnap.primary7d.remainingFraction * 100) : null,
      quotaSummary: quotaSnap?.summaryText ?? null,
      topModels: usage.byModel.slice(0, 5).map((m) => ({
        model: m.key, requests: m.requests, tokens: m.inputTokens + m.cacheReadTokens + m.outputTokens, costUsd: m.costUsd,
        unpricedRequests: m.unpricedRequests,
      })),
      activeSessions: sessions.map((s) => ({
        title: s.title, source: s.source.toUpperCase(), model: s.model, ctxPct: s.context.totalTokens ? s.context.usagePct : undefined,
      })),
    });
    const costRounded = Number(usage.totalCostUsd.toFixed(4));
    const payload = {
      telemetryEnabled: cfg.telemetry.enabled, focusEnabled,
      date: today, scene: cfg.scene, focusMinutes: Math.round(journal.activeMinutes),
      dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes, goalPct,
      streakDays: journal.streakDays, terrariumTier: journal.terrariumTier,
      turnsCompleted: journal.turnsCompleted,
      requestsToday: usage.totalRequests, unpricedRequests: usage.unpricedRequests,
      tokensToday: totalTok,
      cacheHitPct: Number((usage.cacheHitRate * 100).toFixed(1)),
      costUsdToday: costRounded, currency, costLocalToday: usage.totalCostLocal,
      // Backward-compatible aliases for existing CLI JSON consumers
      requests24h: usage.totalRequests,
      tokens24h: totalTok,
      costUsd24h: costRounded,
      markdown,
    };
    if (flags.has('--json')) {
      io.stdout(JSON.stringify(payload, null, 2) + '\n');
    } else {
      io.stdout(cfg.telemetry.enabled ? markdown : 'Telemetry is turned off.\n');
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdTui(flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const ctx = openCliContext(env);
  try {
    await runLiveTui({
      once: flags.has('--once'),
      env, color: !flags.has('--no-color'),
      stdout: io.terminal ?? {
        write: (text: string) => { io.stdout(text); return true; },
        isTTY: false, columns: Number(env.COLUMNS) || undefined,
      },
      loadState: async () => (await readMonitor(ctx, env, true)).state,
      onScene: async (scene) => {
        if (ctx.settings.getConfig().scene === scene) return;
        ctx.settings.applyScenePreset(scene);
        await notifySettingsChange({ env }, '/api/scene', { scene });
      },
      onToggleMute: async () => {
        await setMuted(ctx.settings, { env });
      },
    });
    return 0;
  } finally {
    ctx.db.close();
  }
}
