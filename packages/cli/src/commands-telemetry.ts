import {
  formatCompactTokens, formatCurrency, formatDailyFocusRecapMarkdown, formatDurationMinutes,
  getOasisPaths, OASIS_PROTOCOL_VERSION,
  type OasisPathEnv, type QuotaSnapshot, type RulesPack, type ScenePreset,
} from '@agy-oasis/protocol';
import { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import { buildUsageSummary, FocusChronometer, OfficialQuotaService, TelemetryAggregator } from '@agy-oasis/telemetry';
import { HookReceiver, readLiveServerInfo } from '@agy-oasis/daemon';
import { runLiveTui, type TuiState } from './tui.js';

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  env?: OasisPathEnv & NodeJS.ProcessEnv;
}

const TERRARIUM_STAGE: Record<string, number> = { seed: 1, sprout: 2, grove: 3, canopy: 4, sanctuary: 5 };

export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function openCliContext(env: OasisPathEnv & NodeJS.ProcessEnv) {
  const paths = getOasisPaths(env, 'cli');
  const db = new OasisDb({ dbPath: paths.dbPath });
  const settings = new SettingsStore({ db, configPath: paths.configPath });
  const packs = new PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
  const rulesEngine = new RulesEngine();
  rulesEngine.setPacks(packs.getValidPacks<RulesPack>('rules'));
  // Drain pure-CLI spool seamlessly before reading telemetry
  const receiver = new HookReceiver({ paths, db, settings, rulesEngine, enableSocket: false });
  receiver.drainSpool();
  const aggregator = new TelemetryAggregator({ db, env });
  const quotaService = new OfficialQuotaService({ db });
  const chronometer = new FocusChronometer({ db, dailyGoalMinutes: settings.getConfig().telemetry.dailyGoalMinutes });
  return { paths, db, settings, packs, aggregator, quotaService, chronometer };
}

export function syncTelemetryAndFocus(ctx: ReturnType<typeof openCliContext>): void {
  try {
    ctx.aggregator.scanIncremental();
    ctx.chronometer.seedFromRequestEvents(ctx.aggregator.getRequestEvents());
  } catch {}
}

export async function postLiveSidecar(
  env: OasisPathEnv & NodeJS.ProcessEnv,
  pathname: string,
  body: Record<string, unknown>,
): Promise<boolean> {
  const live = readLiveServerInfo(env);
  if (!live) return false;
  try {
    const res = await fetch(`http://${live.host}:${live.port}${pathname}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': live.token },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(1500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchLiveSidecarSnapshot(env: OasisPathEnv & NodeJS.ProcessEnv): Promise<Record<string, unknown> | null> {
  const live = readLiveServerInfo(env);
  if (!live) return null;
  try {
    const res = await fetch(`http://${live.host}:${live.port}/api/snapshot`, {
      headers: { 'X-Sidecar-Token': live.token },
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function resolveQuotaSnapshot(
  quotaService: OfficialQuotaService,
  env: OasisPathEnv & NodeJS.ProcessEnv,
): Promise<QuotaSnapshot | null> {
  const cached = quotaService.getLatest();
  if (cached) return cached;
  if (env.AGY_OASIS_SKIP_QUOTA_EXEC === '1') return null;
  return quotaService.refreshIfNeeded().catch(() => null);
}

export async function cmdStatus(flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const ctx = openCliContext(env);
  try {
    const cfg = ctx.settings.getConfig();
    const live = readLiveServerInfo(env);
    const liveSnap = await fetchLiveSidecarSnapshot(env);
    if (!liveSnap) syncTelemetryAndFocus(ctx);
    const quotaSnap = await resolveQuotaSnapshot(ctx.quotaService, env);
    const journal = ctx.chronometer.getJournalStats(localDateKey());
    const recentHooks = ctx.db.listHookEvents(5);
    const focusMin = Math.round(journal.activeMinutes);
    const state = recentHooks[0] ? recentHooks[0].eventName : 'idle';
    const liveQuota = liveSnap?.quota as { fiveHourRemaining?: number | null; sevenDayRemaining?: number | null } | undefined;
    const fiveHourRem = liveQuota?.fiveHourRemaining ?? quotaSnap?.primary5h?.remainingFraction ?? null;
    const sevenDayRem = liveQuota?.sevenDayRemaining ?? quotaSnap?.primary7d?.remainingFraction ?? null;
    const liveSessions = Array.isArray(liveSnap?.sessions) ? (liveSnap.sessions as Array<{ ctxPercent?: number }>) : [];
    const scannedConvs = liveSessions.length > 0 ? [] : ctx.aggregator.toConversationMetricsList();
    const ctxPct = liveSessions[0]?.ctxPercent ?? scannedConvs[0]?.context.usagePct ?? 0;

    const payload = {
      version: OASIS_PROTOCOL_VERSION, scene: cfg.scene, muted: cfg.sensory.muted,
      daemonAlive: Boolean(live), daemonPort: live?.port ?? null, state,
      ctxPct: Math.round(ctxPct),
      quota5hPct: fiveHourRem !== null ? Math.round(fiveHourRem * 100) : null,
      quota7dPct: sevenDayRem !== null ? Math.round(sevenDayRem * 100) : null,
      focusMinutes: focusMin, terrariumTier: journal.terrariumTier,
      streakDays: journal.streakDays, packs: ctx.packs.listSummaries().length,
    };

    if (flags.has('--json')) {
      io.stdout(JSON.stringify(payload) + '\n');
    } else {
      const icon = live ? '●' : '○';
      const muteStr = cfg.sensory.muted ? ' muted' : '';
      const qStr = payload.quota5hPct !== null ? ` 5h:${payload.quota5hPct}%` : '';
      const cStr = payload.ctxPct > 0 ? ` ctx:${payload.ctxPct}%` : '';
      io.stdout(`${icon} oasis:${cfg.scene}${muteStr}${qStr}${cStr} ${state} ${formatDurationMinutes(focusMin)}\n`);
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
    const usage = buildUsageSummary(reqs, { window: 'all', currency: cfg.telemetry.currency });
    const bySource: Record<string, number> = {};
    for (const s of usage.bySource) bySource[s.key] = s.requests;

    const summary = {
      days, requests: usage.totalRequests, conversations: usage.totalConversations,
      inputTokens: usage.totalInputTokens, cacheReadTokens: usage.totalCacheReadTokens,
      outputTokens: usage.totalOutputTokens,
      cacheHitPct: Number((usage.cacheHitRate * 100).toFixed(1)),
      avgDecodeTps: usage.avgDecodeTps, avgTtftMs: usage.avgTtftMs,
      costUsd: Number(usage.totalCostUsd.toFixed(4)),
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
      const totalTok = summary.inputTokens + summary.cacheReadTokens + summary.outputTokens;
      const tpsPart = summary.avgDecodeTps > 0 ? ` · ${summary.avgDecodeTps} t/s` : '';
      const qPart = summary.quota?.fiveHourPct != null ? ` · 5h:${summary.quota.fiveHourPct}%` : '';
      const costText = formatCurrency(summary.costUsd, cfg.telemetry.currency);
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
    const since = localDateKey(new Date(Date.now() - days * 86_400_000));
    const rows = ctx.db.listFocusDaily(since);
    const stats = ctx.chronometer.getJournalStats(localDateKey());
    const totalMin = Math.round(rows.reduce((s, r) => s + r.activeSeconds, 0) / 60);
    const totalTurns = rows.reduce((s, r) => s + r.turns, 0);
    const payload = {
      days, activeDays: rows.length, todayMinutes: Math.round(stats.activeMinutes),
      streakDays: stats.streakDays, terrariumTier: stats.terrariumTier,
      totalMinutes: totalMin, totalTurns, entries: rows,
    };
    if (flags.has('--json')) {
      io.stdout(JSON.stringify(payload, null, 2) + '\n');
    } else {
      io.stdout(
        `Oasis Focus Journal (${days}d): ${formatDurationMinutes(totalMin)} across ${rows.length} active day(s), ${totalTurns} turns · today ${formatDurationMinutes(payload.todayMinutes)} · ${stats.streakDays}d streak · ${stats.terrariumTier}\n`,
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
    const usage = buildUsageSummary(reqs, { window: 'today', currency: cfg.telemetry.currency });
    const totalTok = usage.totalInputTokens + usage.totalCacheReadTokens + usage.totalOutputTokens;
    const goalPct = Math.min(100, Math.round((journal.activeMinutes / Math.max(1, cfg.telemetry.dailyGoalMinutes)) * 100));
    const sessions = ctx.aggregator.toConversationMetricsList().slice(0, 6);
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
      costUsdToday: costRounded,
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
    syncTelemetryAndFocus(ctx);
    const quotaSnap = await resolveQuotaSnapshot(ctx.quotaService, env);

    const loadState = async (): Promise<TuiState> => {
      const cfg = ctx.settings.getConfig();
      const live = readLiveServerInfo(env);
      const liveSnap = await fetchLiveSidecarSnapshot(env);
      const journal = ctx.chronometer.getJournalStats(localDateKey());
      const hooks = ctx.db.listHookEvents(6);
      const focusMin = Math.round(journal.activeMinutes);
      const liveQuota = liveSnap?.quota as { fiveHourRemaining?: number | null; sevenDayRemaining?: number | null } | undefined;
      const q5 = liveQuota?.fiveHourRemaining ?? quotaSnap?.primary5h?.remainingFraction ?? null;
      const q7 = liveQuota?.sevenDayRemaining ?? quotaSnap?.primary7d?.remainingFraction ?? null;
      const liveSessions = Array.isArray(liveSnap?.sessions) ? (liveSnap.sessions as Array<{ ctxPercent?: number }>) : [];
      const scannedConvs = liveSessions.length > 0 ? [] : ctx.aggregator.toConversationMetricsList();
      const ctxPct = liveSessions[0]?.ctxPercent ?? scannedConvs[0]?.context.usagePct ?? 0;
      const activeSessions = liveSessions.length || scannedConvs.length || new Set(hooks.map((h) => h.conversationId).filter(Boolean)).size;

      return {
        scene: cfg.scene, muted: cfg.sensory.muted, daemonAlive: Boolean(live),
        orbState: hooks[0] ? (hooks[0].eventName === 'Stop' ? 'idle' : 'working') : 'idle',
        ctxPct,
        quota5hPct: q5 !== null ? Math.round(q5 * 100) : null,
        quota7dPct: q7 !== null ? Math.round(q7 * 100) : null,
        activeSessions, focusMinutes: focusMin, dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes,
        terrariumStage: TERRARIUM_STAGE[journal.terrariumTier] ?? Math.min(5, Math.max(1, Math.floor(focusMin / 30) + 1)),
        recentEvents: hooks.map((h) => ({ event: h.eventName, tool: h.toolName || undefined, ts: h.tsMs })),
      };
    };

    await runLiveTui({
      once: flags.has('--once'),
      loadState,
      onScene: async (scene: ScenePreset) => {
        ctx.settings.applyScenePreset(scene);
        await postLiveSidecar(env, '/api/scene', { scene });
      },
      onToggleMute: async () => {
        const nextMuted = !ctx.settings.getConfig().sensory.muted;
        ctx.settings.updateConfig({ sensory: { muted: nextMuted } });
        await postLiveSidecar(env, '/api/settings', { muted: nextMuted });
      },
    });
    return 0;
  } finally {
    ctx.db.close();
  }
}
