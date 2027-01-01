import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import {
  OASIS_PROTOCOL_VERSION,
  FocusJournalStatsSchema, OverviewTaskStateSchema,
  type DataSourceKind,
  type OverviewTaskState,
  type QuotaSnapshot,
  type TelemetrySnapshot,
  type TurnRecord,
} from '@agy-oasis/protocol';
import {
  buildFocusHeatmap, buildUsageSummary, dateRange, ExchangeRateCache,
  classifyRequestAnomalies,
  estimateCost,
  listWorkspaceBranches,
  readConversationOverview,
  readConversationSummaries,
  readGitWorkspaceState,
  switchWorkspaceBranch,
} from '@agy-oasis/telemetry';
import type { RpcRegistry } from '@agy-oasis/host-bridge';
import { syncPowerProxyWithPassword } from './proxy-helper.js';
import { refreshExportedTheme } from '../cli-theme.js';
import { executeHostRelaunch } from '../daemon-relaunch.js';
import { formatLocalDateKey } from '../mcp-focus-recap.js';
import { resolveHubTargetId } from '../open-studio.js';
import { liveChildStates, sessionDataDirs, sessionState, workerStatus } from '../session-state.js';
import { buildConversations, countActiveSubagents } from './session-metrics.js';
import { registerTypedRpc, resolveConfinedWorkspaceDir, type DaemonRpcDeps } from './types.js';

const ALLOWED_APPEARANCE_VARS = new Set([
  '--background', '--foreground', '--card', '--sidebar', '--secondary',
  '--muted-foreground', '--border', '--primary', '--primary-foreground', '--popover', '--popover-foreground',
  '--accent', '--success', '--warning', '--error', '--font-sans', '--font-mono', '--radius',
]);
const UNSAFE_CSS_VALUE_RE = /[;{}<>]|url\s*\(|expression\s*\(/i;

const EMPTY_QUOTA = (): QuotaSnapshot => ({
  fetchedAt: 0,
  source: 'unavailable',
  accountPlan: 'unknown',
  isInformational: false,
  summaryText: null,
  groups: [],
  primary5h: null,
  primary7d: null,
});

export { buildConversations };

export function registerTelemetrySettingsGitRuntimeRpcs(registry: RpcRegistry, deps: DaemonRpcDeps): void {
  const emptySafety = { totalSafetyBlocks: 0, rateLimit429Count: 0, last429At: null, lastSafetyBlockAt: null, recentEvents: [] };
  const emptyFocus = (goalMinutes: number, date?: string) =>
    FocusJournalStatsSchema.parse({ goalMinutes, date: date ?? formatLocalDateKey() });
  const getFxRate = (currency: string) => (deps.fxCache ?? new ExchangeRateCache({ db: deps.db })).getRate(currency);
  // 1. Telemetry (7 RPCs)
  registerTypedRpc(registry, 'telemetry.getSnapshot', async ({ conversationId }): Promise<TelemetrySnapshot> => {
    const cfg = deps.settings.getConfig();
    const { enabled, focusChronometer, includeCli, includeAcp, trackSafetyLogs } = cfg.telemetry;
    const convs = enabled ? buildConversations(deps, cfg.telemetry) : [];
    const active = (conversationId ? convs.find((c) => c.conversationId === conversationId) : convs.find((c) => c.isActive) ?? convs[0]) ?? null;
    const now = new Date();
    const usageReqs = enabled ? deps.db.queryRequestEvents({ startMs: +now - 7 * 86_400_000, endMs: +now, includeCli, includeAcp }) : [];
    const usage = buildUsageSummary(usageReqs, {
      window: '7d', nowMs: +now, currency: cfg.telemetry.currency, fxRate: getFxRate(cfg.telemetry.currency),
    });
    const rows = enabled && focusChronometer ? deps.db.listFocusDaily() : [];
    const heatmap = rows.length ? buildFocusHeatmap(rows, now) : [];
    const safety = enabled && trackSafetyLogs ? await deps.safetyMonitor.readStats({ includeCli }).catch(() => emptySafety) : emptySafety;
    return {
      tsMs: Date.now(),
      activeConversationId: active?.conversationId ?? null,
      conversations: convs.slice(0, 40),
      quota: (enabled && deps.quotaService.getLatest()) || EMPTY_QUOTA(),
      safety,
      focus: enabled && focusChronometer ? deps.focusChronometer.getJournalStats(undefined, now, rows) : emptyFocus(cfg.telemetry.dailyGoalMinutes),
      usage,
      heatmap,
      activeSubagentCount: enabled ? countActiveSubagents(deps, includeCli) : 0,
    };
  });

  registerTypedRpc(registry, 'telemetry.getUsageSummary', ({ window }) => {
    const cfg = deps.settings.getConfig();
    const { start, end } = dateRange(window);
    const { enabled, includeCli, includeAcp } = cfg.telemetry;
    const reqs = enabled ? deps.db.queryRequestEvents({ startMs: start, endMs: end, includeCli, includeAcp }) : [];
    const fxRate = getFxRate(cfg.telemetry.currency);
    return buildUsageSummary(reqs, { window, currency: cfg.telemetry.currency, fxRate, nowMs: end });
  });

  registerTypedRpc(registry, 'telemetry.getQuota', async ({ forceRefresh }) => {
    if (!deps.settings.getConfig().telemetry.enabled) return EMPTY_QUOTA();
    const snap = await deps.quotaService.refreshIfNeeded({ force: Boolean(forceRefresh) });
    if (forceRefresh) {
      deps.onStateChanged();
      deps.onBroadcastStage();
    }
    return snap ?? EMPTY_QUOTA();
  });

  registerTypedRpc(registry, 'telemetry.getMarket', async ({ forceRefresh }) => {
    const cfg = deps.settings.getConfig();
    const needMarket = (cfg.telemetry.enabled && cfg.telemetry.marketTickerEnabled) || cfg.desktopPet.showMarketTicker;
    if (!needMarket || !deps.marketBridge) return { updatedAt: 0, items: [] };
    const snap = forceRefresh ? await deps.marketBridge.refreshIfNeeded(true) : deps.marketBridge.getLatest();
    if (forceRefresh) {
      deps.onStateChanged();
      deps.onBroadcastStage();
    }
    return snap;
  });

  registerTypedRpc(registry, 'telemetry.getRequests', ({ conversationId, limit, offset }) => {
    const { enabled, includeCli, includeAcp } = deps.settings.getConfig().telemetry;
    if (!enabled) return { items: [], total: 0 };
    const filter = { conversationId, endMs: Date.now(), includeCli, includeAcp };
    const slice = deps.db.queryRequestEvents({ ...filter, limit, offset });
    const anomalyMap = classifyRequestAnomalies(slice);
    const items: TurnRecord[] = slice.map((r, i) => {
      const cost = r.costUsd ?? estimateCost(r);
      return {
        id: r.id,
        conversationId: r.conversationId,
        stepIdx: r.stepIndex ?? offset + i,
        source: (r.source === 'cli' || r.source === 't3' || r.source === 'orca' || r.source === 'acp' || r.source === 'ssh' ? r.source : 'app') as DataSourceKind,
        model: r.model || 'unknown',
        startedAt: r.timestampMs,
        completedAt: r.durationMs ? r.timestampMs + r.durationMs : null,
        ttftMs: r.ttftMs ?? null,
        durationMs: r.durationMs ?? 0,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        cacheReadTokens: r.cacheReadTokens,
        cacheWriteTokens: 0,
        reasoningTokens: r.thinkingTokens,
        decodeTps: r.tps ?? 0,
        costUsd: cost ?? 0, costKnown: cost !== null,
        anomalies: anomalyMap.get(r.id) ?? [],
        toolNames: [],
        isSubagent: r.role === 'subagent',
      };
    });
    return { items, total: deps.db.countRequestEvents(filter) };
  });

  registerTypedRpc(registry, 'telemetry.getSafety', () => {
    const { enabled, trackSafetyLogs, includeCli } = deps.settings.getConfig().telemetry;
    return enabled && trackSafetyLogs ? deps.safetyMonitor.readStats({ includeCli }) : emptySafety;
  });
  registerTypedRpc(registry, 'telemetry.getFocusJournal', ({ date }) => {
    const cfg = deps.settings.getConfig().telemetry;
    return cfg.enabled && cfg.focusChronometer ? deps.focusChronometer.getJournalStats(date) : emptyFocus(cfg.dailyGoalMinutes, date);
  });
  registerTypedRpc(registry, 'telemetry.getOverview', ({ conversationId }): OverviewTaskState => {
    const cfg = deps.settings.getConfig().telemetry;
    if (!cfg.enabled) return OverviewTaskStateSchema.parse({ conversationId });
    const sessions = deps.hookReceiver.getLiveSessions(cfg);
    const live = sessions.find((s) => s.conversationId === conversationId);
    const dataDirs = sessionDataDirs(deps.paths, deps.aggregator, cfg);
    const summary = readConversationSummaries(dataDirs).get(conversationId);
    const { orbMode, isActive, isWaitingUser } = sessionState(live, undefined, summary, Date.now());
    const baseOverview = readConversationOverview(deps.paths.appDataDir, conversationId, {
      isRunning: isActive && !isWaitingUser,
      isWaitingUser,
      liveChildren: liveChildStates(sessions),
      hasError: Boolean(live?.lastError) || orbMode === 'error',
      liveToolName: live?.lastToolName ?? null,
      dataDirs,
    });
    const seen = new Set(baseOverview.subagents.map((s) => s.id));
    const workerSubs = deps.db
      .listExternalWorkers(conversationId)
      .filter((w) => !seen.has(w.workerId))
      .map((w) => ({
        id: w.workerId,
        name: w.label || w.backend,
        status: workerStatus(w.status),
        tokens: 0,
      }));
    return workerSubs.length ? { ...baseOverview, subagents: [...baseOverview.subagents, ...workerSubs] } : baseOverview;
  });

  registerTypedRpc(registry, 'telemetry.getDiagnostics', ({ limit, category }) => {
    if (!deps.diagnostics) {
      return { tsMs: Date.now(), uptimeSec: 0, capacity: 50, totalRecorded: 0, counters: {}, gauges: {}, events: [] };
    }
    return deps.diagnostics.snapshot(deps.getDiagnosticsGauges?.() ?? {}, { limit, category });
  });

  // 2. Settings (6 RPCs)
  registerTypedRpc(registry, 'settings.get', () => deps.settings.getConfig());
  registerTypedRpc(registry, 'settings.patch', (patch) => {
    const unified = { ...patch };
    if (typeof patch.composer?.intentPredictor === 'boolean' && patch.ai?.intentPredictorEnabled === undefined) {
      unified.ai = { ...patch.ai, intentPredictorEnabled: patch.composer.intentPredictor };
    } else if (typeof patch.ai?.intentPredictorEnabled === 'boolean' && patch.composer?.intentPredictor === undefined) {
      unified.composer = { ...patch.composer, intentPredictor: patch.ai.intentPredictorEnabled };
    }
    const next = deps.settings.updateConfig(unified);
    if (patch.theme?.preset || patch.theme?.params || patch.theme?.resetToNative) {
      refreshExportedTheme(deps.paths.cliDataDir, next.theme);
    }
    deps.onStateChanged();
    deps.onBroadcastStage();
    return next;
  });
  registerTypedRpc(registry, 'settings.setScene', ({ scene }) => {
    const next = deps.settings.applyScenePreset(scene);
    deps.onStateChanged();
    deps.onBroadcastStage();
    return next;
  });
  registerTypedRpc(registry, 'settings.reset', ({ section }) => {
    const next = section ? deps.settings.resetSection(section as never) : deps.settings.resetAll();
    if (!section || section === 'theme') refreshExportedTheme(deps.paths.cliDataDir, next.theme);
    deps.power.externalAgents.orchestrator.syncApiProviders(next.ai.providers);
    syncPowerProxyWithPassword(deps.power, deps.settings);
    deps.onStateChanged();
    deps.onBroadcastStage();
    return next;
  });
  registerTypedRpc(registry, 'settings.export', () => ({ json: JSON.stringify(deps.settings.exportConfig(), null, 2) }));
  registerTypedRpc(registry, 'settings.import', ({ json }) => {
    const next = deps.settings.importConfig(JSON.parse(json));
    refreshExportedTheme(deps.paths.cliDataDir, next.theme);
    deps.power.externalAgents.orchestrator.syncApiProviders(next.ai.providers);
    syncPowerProxyWithPassword(deps.power, deps.settings);
    deps.onStateChanged();
    deps.onBroadcastStage();
    return next;
  });

  // 13. Git (3 RPCs)
  registerTypedRpc(registry, 'git.getState', ({ workspacePath, includeBranches }) =>
    readGitWorkspaceState(resolveConfinedWorkspaceDir(workspacePath, deps.getWorkspaceRoots()), { includeBranches: includeBranches ?? true }),
  );
  registerTypedRpc(registry, 'git.switchBranch', async ({ workspacePath, branch }) => {
    const res = await switchWorkspaceBranch(resolveConfinedWorkspaceDir(workspacePath, deps.getWorkspaceRoots()), branch);
    if (res.ok) deps.onBroadcastStage();
    return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
  });
  registerTypedRpc(registry, 'git.listWorktrees', async ({ workspacePath }) => {
    const res = await listWorkspaceBranches(resolveConfinedWorkspaceDir(workspacePath, deps.getWorkspaceRoots()));
    return { worktrees: res.worktrees };
  });

  // 14. Host & Runtime (9 RPCs)
  registerTypedRpc(registry, 'host.bridgeScope', async ({ force }, ctx) => {
    const tm = deps.getTargetManager();
    if (!tm) return { ok: false, mode: 'degraded-sidecar-only', exportedCount: 0 };
    const targetId = resolveHubTargetId(tm, ctx.targetId, undefined, deps.hubActiveCascades) ?? undefined;
    const res = await tm.bridgeScope(targetId, Boolean(force));
    if (!res) return { ok: false, mode: 'degraded-sidecar-only', exportedCount: 0 };
    return { ok: res.ok, mode: res.mode, exportedCount: res.exported };
  });
  registerTypedRpc(registry, 'host.reportAppearance', ({ isDark, vars, lang }) => {
    const cleanVars: Record<string, string> = {};
    for (const [k, v] of Object.entries(vars ?? {})) {
      const trimmed = typeof v === 'string' ? v.trim() : '';
      if (ALLOWED_APPEARANCE_VARS.has(k) && trimmed && trimmed.length <= 120 && !UNSAFE_CSS_VALUE_RE.test(trimmed)) {
        cleanVars[k] = trimmed;
      }
    }
    const cleanLang = typeof lang === 'string' && lang.trim() ? lang.trim() : undefined;
    deps.setHostAppearance?.({ isDark: Boolean(isDark), vars: cleanVars, ...(cleanLang ? { lang: cleanLang } : {}) });
    return { ok: true };
  });
  registerTypedRpc(registry, 'runtime.ping', () => ({
    ok: true as const,
    version: OASIS_PROTOCOL_VERSION,
    tsMs: Date.now(),
  }));
  registerTypedRpc(registry, 'runtime.getStatus', () => {
    const baseDir = dirname(fileURLToPath(import.meta.url));
    const binName = process.platform === 'win32' ? 'agy-oasis-hook.exe' : 'agy-oasis-hook';
    const hasNative = existsSync(join(baseDir, '../../bin', binName)) || existsSync(join(baseDir, '../../../bin', binName));
    const info = deps.getServerInfo();
    const server = info && {
      host: info.host, port: info.port, pid: info.pid, owner: info.owner, version: info.version, startedAt: info.startedAt,
      ...(info.udsPath ? { udsPath: info.udsPath } : {}), ...(info.udpPort ? { udpPort: info.udpPort } : {}),
      ...(info.namedPipePath ? { namedPipePath: info.namedPipePath } : {}), ...(info.webUiUrl ? { webUiUrl: info.webUiUrl } : {}),
    };
    const cdp = deps.getTargetManager()?.getHealth();
    return { server: server || null, cdpConnected: Boolean(cdp?.connectedHubs), hookProbeMode: hasNative ? 'native-c' : 'js-fallback' };
  });
  registerTypedRpc(registry, 'runtime.getDoctor', () => ({
    checks: [
      { name: 'sqlite', ok: deps.db.getMigrationVersion() >= 1, version: deps.db.getMigrationVersion() },
      { name: 'cdp', ok: Boolean(deps.getTargetManager()?.getHealth().connectedHubs) },
      { name: 'audioCompanion', ok: deps.audioBridge.isAvailable(), soundBank: deps.audioBridge.isSoundBankAvailable() },
      { name: 'packs', ok: true, count: deps.packs.listSummaries().length },
    ],
  }));
  registerTypedRpc(registry, 'runtime.relaunchHost', async ({ withProxy }) => {
    const { result } = await executeHostRelaunch(deps, { withProxy: Boolean(withProxy) });
    return { ok: result.scheduled };
  });
  registerTypedRpc(registry, 'runtime.checkUpdate', async ({ force, channel }) => {
    const cfg = deps.settings.getConfig();
    const useChannel = channel ?? cfg.updates.channel;
    if (!deps.updateService) return { available: false, version: OASIS_PROTOCOL_VERSION, currentVersion: OASIS_PROTOCOL_VERSION, channel: useChannel };
    const effectiveLang = resolveEffectiveLocale(cfg.locale.locale, process.env.LC_ALL || process.env.LANG || 'en');
    const st = await deps.updateService.check({ force: force !== false, channel: useChannel, language: effectiveLang });
    return {
      available: st.updateAvailable,
      version: st.latestVersion ?? OASIS_PROTOCOL_VERSION,
      currentVersion: st.currentVersion,
      channel: st.channel,
      canAutoUpdate: st.canAutoUpdate,
      releaseUrl: st.releaseUrl,
      releaseNotes: st.releaseNotes,
      ...(st.error ? { error: st.error } : {}),
    };
  }, { timeoutMs: 20_000 });
  registerTypedRpc(registry, 'runtime.applyUpdate', async ({ version, bundleUrl, tarballUrl, sha256 }) => {
    if (!deps.applyUpdate) return { ok: false, error: 'Self-update is not available in this context' };
    if (bundleUrl !== undefined || tarballUrl !== undefined || sha256 !== undefined) {
      return { ok: false, status: 'failed', error: 'Custom update bundleUrl/sha256 overrides are not permitted; updates are pinned to verified GitHub Releases.' };
    }
    return deps.applyUpdate({ version });
  }, { timeoutMs: 120_000 });
  registerTypedRpc(registry, 'runtime.ingestHook', (envelope) => {
    const rec = deps.hookReceiver.ingestObject(envelope);
    return { ok: Boolean(rec) };
  });
}
