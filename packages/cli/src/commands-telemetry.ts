import {
  formatCompactTokens, formatCurrency, formatDailyFocusRecapMarkdown, formatDurationMinutes, OASIS_PROTOCOL_VERSION,
} from '@agy-oasis/protocol';
import { buildUsageSummary, ExchangeRateCache } from '@agy-oasis/telemetry';
import {
  localDateKey, notifySettingsChange, openCliContext, readMonitor, resolveQuotaSnapshot, setMuted,
  syncTelemetryAndFocus, type CliIo,
} from './cli-context.js';
import { runLiveTui } from './tui.js';

export type { CliIo } from './cli-context.js';

export async function cmdStatus(flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const ctx = openCliContext(env);
  try {
    const { state, muted, daemonPort, streakDays, terrariumTier } = await readMonitor(ctx, env);
    const payload = {
      version: OASIS_PROTOCOL_VERSION, scene: state.scene, muted, soundEnabled: !state.muted,
      daemonAlive: state.daemonAlive, daemonPort, state: state.recentEvents[0]?.event ?? 'idle',
      ctxPct: Math.round(state.ctxPct ?? 0),
      quota5hPct: state.quota5hPct, quota7dPct: state.quota7dPct,
      focusMinutes: state.focusMinutes, terrariumTier, streakDays, packs: ctx.packs.listSummaries().length,
    };

    if (flags.has('--json')) {
      io.stdout(JSON.stringify(payload) + '\n');
    } else {
      const icon = state.daemonAlive ? '●' : '○';
      const muteStr = state.muted ? ' muted' : '';
      const qStr = payload.quota5hPct !== null ? ` 5h:${payload.quota5hPct}%` : '';
      const cStr = payload.ctxPct > 0 ? ` ctx:${payload.ctxPct}%` : '';
      io.stdout(`${icon} oasis:${state.scene}${muteStr}${qStr}${cStr} ${state.orbState} ${formatDurationMinutes(state.focusMinutes)}\n`);
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdUsage(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const daysIdx = args.indexOf('--days');
  const days = daysIdx >= 0 ? Math.max(1, Number(args[daysIdx + 1]) || 7) : 7;
  const ctx = openCliContext(env);
  try {
    syncTelemetryAndFocus(ctx);
    const cfg = ctx.settings.getConfig();
    const quotaSnap = await resolveQuotaSnapshot(ctx.quotaService, env);
    const reqs = ctx.db.queryRequestEvents({ startMs: Date.now() - days * 86_400_000 });
    const fxRates = new ExchangeRateCache({ db: ctx.db }).getRates();
    const currency = cfg.telemetry.currency;
    const usage = buildUsageSummary(reqs, { window: 'all', currency, fxRate: fxRates[currency] });
    const bySource: Record<string, number> = {};
    for (const s of usage.bySource) bySource[s.key] = s.requests;

    const summary = {
      days, requests: usage.totalRequests, conversations: usage.totalConversations,
      inputTokens: usage.totalInputTokens, cacheReadTokens: usage.totalCacheReadTokens,
      outputTokens: usage.totalOutputTokens,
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
      if (!summary.requests) {
        io.stdout(`No requests recorded in the last ${days}d. Start a chat or run "agy-oasis doctor".\n`);
        return 0;
      }
      const totalTok = summary.inputTokens + summary.cacheReadTokens + summary.outputTokens;
      const tpsPart = summary.avgDecodeTps > 0 ? ` · ${summary.avgDecodeTps} t/s` : '';
      const qPart = summary.quota?.fiveHourPct != null ? ` · 5h:${summary.quota.fiveHourPct}%` : '';
      const costText = formatCurrency(usage.totalCostUsd, currency, fxRates);
      io.stdout(
        `Oasis Usage (${days}d): ${summary.requests} reqs · ${formatCompactTokens(totalTok)} tok · cache ${summary.cacheHitPct}%${tpsPart} · ${costText}${qPart}\n`,
      );
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdJournal(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const daysIdx = args.indexOf('--days');
  const days = daysIdx >= 0 ? Math.max(1, Number(args[daysIdx + 1]) || 7) : 7;
  const ctx = openCliContext(env);
  try {
    syncTelemetryAndFocus(ctx);
    const start = new Date();
    const today = localDateKey(start);
    start.setDate(start.getDate() - (days - 1));
    const rows = ctx.db.listFocusDaily(localDateKey(start)).filter((row) =>
      row.dateKey <= today && (row.activeSeconds > 0 || row.turns > 0 || row.keystrokes > 0 || row.typedChars > 0),
    );
    const stats = ctx.chronometer.getJournalStats(today);
    const totalMin = Math.round(rows.reduce((s, r) => s + r.activeSeconds, 0) / 60);
    const totalTurns = rows.reduce((s, r) => s + r.turns, 0);
    const payload = {
      days, activeDays: rows.length, todayMinutes: Math.round(stats.activeMinutes),
      streakDays: stats.streakDays, terrariumTier: stats.terrariumTier,
      totalMinutes: totalMin, totalTurns, entries: rows,
    };
    if (flags.has('--json')) {
      io.stdout(JSON.stringify(payload, null, 2) + '\n');
    } else if (!rows.length) {
      io.stdout(`No focus sessions recorded in the last ${days}d. Start a chat in Antigravity or agy.\n`);
    } else {
      io.stdout(
        `Oasis Focus Journal (${days}d): ${formatDurationMinutes(totalMin)} across ${rows.length} active ${rows.length === 1 ? 'day' : 'days'}, ${totalTurns} turns · today ${formatDurationMinutes(payload.todayMinutes)} · ${stats.streakDays}d streak · ${stats.terrariumTier}\n`,
      );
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
    const today = localDateKey();
    const journal = ctx.chronometer.getJournalStats(today);
    const quotaSnap = await resolveQuotaSnapshot(ctx.quotaService, env);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const reqs = ctx.db.queryRequestEvents({ startMs: startOfDay.getTime() });
    const currency = cfg.telemetry.currency;
    const fxRate = new ExchangeRateCache({ db: ctx.db }).getRate(currency);
    const usage = buildUsageSummary(reqs, { window: 'today', currency, fxRate });
    const totalTok = usage.totalInputTokens + usage.totalCacheReadTokens + usage.totalOutputTokens;
    const goalPct = Math.min(100, Math.round((journal.activeMinutes / Math.max(1, cfg.telemetry.dailyGoalMinutes)) * 100));
    const sessions = ctx.aggregator.toConversationMetricsList().filter((s) => s.isActive).slice(0, 6);
    const markdown = formatDailyFocusRecapMarkdown({
      date: today,
      scene: cfg.scene,
      focusMinutes: Math.round(journal.activeMinutes),
      goalMinutes: cfg.telemetry.dailyGoalMinutes,
      streakDays: journal.streakDays,
      terrariumTier: journal.terrariumTier,
      turnsCompleted: journal.turnsCompleted,
      totalRequests: usage.totalRequests,
      totalTokens: totalTok,
      inputTokens: usage.totalInputTokens,
      outputTokens: usage.totalOutputTokens,
      cacheReadTokens: usage.totalCacheReadTokens,
      cacheHitRate: usage.cacheHitRate,
      costUsd: usage.totalCostUsd,
      costLocal: usage.totalCostLocal,
      currency: cfg.telemetry.currency,
      quota5hRemainingPct: quotaSnap?.primary5h ? Math.round(quotaSnap.primary5h.remainingFraction * 100) : null,
      quota7dRemainingPct: quotaSnap?.primary7d ? Math.round(quotaSnap.primary7d.remainingFraction * 100) : null,
      quotaSummary: quotaSnap?.summaryText ?? null,
      topModels: usage.byModel.slice(0, 5).map((m) => ({
        model: m.key, requests: m.requests, tokens: m.inputTokens + m.cacheReadTokens + m.outputTokens, costUsd: m.costUsd,
      })),
      activeSessions: sessions.map((s) => ({
        title: s.title, source: s.source.toUpperCase(), model: s.model, ctxPct: s.context.usagePct,
      })),
    });
    const costRounded = Number(usage.totalCostUsd.toFixed(4));
    const payload = {
      date: today, scene: cfg.scene, focusMinutes: Math.round(journal.activeMinutes),
      dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes, goalPct,
      streakDays: journal.streakDays, terrariumTier: journal.terrariumTier,
      turnsCompleted: journal.turnsCompleted,
      requestsToday: usage.totalRequests,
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
      io.stdout(markdown);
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
      color: !flags.has('--no-color') && !env.NO_COLOR && env.TERM !== 'dumb',
      stdout: io.terminal ?? {
        write: (text: string) => { io.stdout(text); return true; },
        isTTY: false, columns: Number(env.COLUMNS) || undefined,
      },
      loadState: async () => (await readMonitor(ctx, env)).state,
      onScene: async (scene) => {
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
