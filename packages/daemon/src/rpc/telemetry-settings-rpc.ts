import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OASIS_PROTOCOL_VERSION,
  type ConversationMetrics,
  type DataSourceKind,
  type OverviewTaskState,
  type QuotaSnapshot,
  type TelemetrySnapshot,
  type TurnRecord,
} from '@agy-oasis/protocol';
import {
  buildUsageSummary,
  classifyRequestAnomalies,
  isSummarySubagent,
  listWorkspaceBranches,
  readChildSubagentsForParent,
  readConversationOverview,
  readConversationSummaries,
  readGitWorkspaceState,
  switchWorkspaceBranch,
} from '@agy-oasis/telemetry';
import { scheduleRelaunch, type RpcRegistry } from '@agy-oasis/host-bridge';
import { registerTypedRpc, type DaemonRpcDeps } from './types.js';

const ALLOWED_APPEARANCE_VARS = new Set([
  '--background', '--foreground', '--card', '--sidebar', '--secondary',
  '--muted-foreground', '--border', '--primary', '--primary-foreground', '--popover', '--accent',
]);
const UNSAFE_CSS_VALUE_RE = /[;{}<>]|url\s*\(|expression\s*\(/i;

const EMPTY_QUOTA = (): QuotaSnapshot => ({
  fetchedAt: Date.now(),
  source: 'unavailable',
  accountPlan: 'unknown',
  isInformational: false,
  summaryText: null,
  groups: [],
  primary5h: null,
  primary7d: null,
});

export function buildConversations(deps: DaemonRpcDeps): ConversationMetrics[] {
  const liveMap = new Map(deps.hookReceiver.getLiveSessions().map((s) => [s.conversationId, s]));
  const base = deps.aggregator.toConversationMetricsList();
  const seen = new Set<string>();
  const out: ConversationMetrics[] = base.map((c) => {
    seen.add(c.conversationId);
    const live = liveMap.get(c.conversationId);
    if (!live) return c;
    return {
      ...c,
      model: live.model || c.model,
      updatedAt: Math.max(c.updatedAt, live.updatedAt),
      isActive: live.orbMode !== 'idle',
      isWaitingUser: live.orbMode === 'breathing',
      orbMode: live.orbMode,
      lastToolName: live.lastToolName ?? c.lastToolName,
      lastError: live.lastError ?? c.lastError,
    };
  });

  for (const live of liveMap.values()) {
    if (seen.has(live.conversationId)) continue;
    if (deps.aggregator.isSubagent(live.conversationId)) continue;
    out.push({
      conversationId: live.conversationId,
      title: live.conversationId.slice(0, 28),
      source: live.source,
      workspacePath: '',
      model: live.model,
      createdAt: live.updatedAt,
      updatedAt: live.updatedAt,
      isActive: live.orbMode !== 'idle',
      isWaitingUser: live.orbMode === 'breathing',
      orbMode: live.orbMode,
      turnCount: live.stepCount,
      subagentCount: 0,
      unreadCount: 0,
      context: {
        systemTokens: 0, rulesTokens: 0, skillsTokens: 0, historyTokens: 0,
        toolsTokens: 0, attachmentsTokens: 0, totalTokens: 0, maxTokens: 1_000_000,
        usagePct: 0, compactionCount: 0, lastCompactionAt: null, reconciled: false,
      },
      totalInputTokens: 0, totalOutputTokens: 0, totalCacheReadTokens: 0,
      cacheHitRate: 0, avgDecodeTps: 0, avgTtftMs: 0, estimatedCostUsd: 0,
      lastToolName: live.lastToolName, lastError: live.lastError,
    });
  }

  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

function countActiveSubagents(deps: DaemonRpcDeps): number {
  const activeIds = new Set<string>();
  for (const w of deps.db.listExternalWorkers()) {
    if (w.status === 'running') activeIds.add(w.workerId);
  }
  const dataDirs = [deps.paths.appDataDir, deps.paths.cliDataDir].filter(Boolean);
  const summaries = readConversationSummaries(dataDirs);
  const parentIds = new Set<string>();
  for (const row of summaries.values()) {
    if (isSummarySubagent(row) && row.parentConversationId) parentIds.add(row.parentConversationId);
  }
  for (const pid of parentIds) {
    for (const child of readChildSubagentsForParent(dataDirs, pid)) {
      if (child.status === 'running' || child.status === 'waiting') activeIds.add(child.id);
    }
  }
  for (const live of deps.hookReceiver.getLiveSessions()) {
    if (
      deps.aggregator.isSubagent(live.conversationId) &&
      live.orbMode !== 'idle' &&
      live.orbMode !== 'done' &&
      live.orbMode !== 'error' &&
      !summaries.has(live.conversationId)
    ) {
      activeIds.add(live.conversationId);
    }
  }
  return activeIds.size;
}

export function registerTelemetrySettingsGitRuntimeRpcs(registry: RpcRegistry, deps: DaemonRpcDeps): void {
  // 1. Telemetry (7 RPCs)
  registerTypedRpc(registry, 'telemetry.getSnapshot', async ({ conversationId }): Promise<TelemetrySnapshot> => {
    const convs = buildConversations(deps);
    const active = (conversationId ? convs.find((c) => c.conversationId === conversationId) : convs[0]) ?? null;
    const cfg = deps.settings.getConfig();
    const usageReqs = deps.db.queryRequestEvents({ startMs: Date.now() - 7 * 86_400_000 });
    const usage = buildUsageSummary(usageReqs, { window: '7d', currency: cfg.telemetry.currency });
    const heatmap = deps.db.listFocusDaily().slice(-35).map((r) => ({
      date: r.dateKey,
      turns: r.turns,
      focusMinutes: Math.round(r.activeSeconds / 60),
      level: Math.min(4, Math.ceil(r.turns / 10)),
    }));
    const safety = await deps.safetyMonitor.readStats().catch(() => ({
      totalSafetyBlocks: 0,
      rateLimit429Count: 0,
      last429At: null,
      lastSafetyBlockAt: null,
      recentEvents: [],
    }));
    return {
      tsMs: Date.now(),
      activeConversationId: active?.conversationId ?? null,
      conversations: convs.slice(0, 40),
      quota: deps.quotaService.getLatest() ?? EMPTY_QUOTA(),
      safety,
      focus: deps.focusChronometer.getJournalStats(),
      usage,
      heatmap,
      activeSubagentCount: countActiveSubagents(deps),
    };
  });

  registerTypedRpc(registry, 'telemetry.getUsageSummary', ({ window }) => {
    const cfg = deps.settings.getConfig();
    const days = window === 'today' || window === '24h' ? 1 : window === '30d' ? 30 : window === 'all' ? 365 : 7;
    const reqs = deps.db.queryRequestEvents({ startMs: Date.now() - days * 86_400_000 });
    return buildUsageSummary(reqs, { window, currency: cfg.telemetry.currency });
  });

  registerTypedRpc(registry, 'telemetry.getQuota', async ({ forceRefresh }) => {
    const snap = await deps.quotaService.refreshIfNeeded({ force: Boolean(forceRefresh) });
    if (forceRefresh) {
      deps.onStateChanged();
      deps.onBroadcastStage();
    }
    return snap ?? EMPTY_QUOTA();
  });

  registerTypedRpc(registry, 'telemetry.getRequests', ({ conversationId, limit, offset }) => {
    const all = deps.db.queryRequestEvents({ conversationId });
    const slice = all.slice(offset, offset + limit);
    const anomalyMap = classifyRequestAnomalies(slice);
    const items: TurnRecord[] = slice.map((r, i) => ({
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
      costUsd: r.costUsd ?? 0,
      anomalies: anomalyMap.get(r.id) ?? [],
      toolNames: [],
      isSubagent: r.role === 'subagent',
    }));
    return { items, total: all.length };
  });

  registerTypedRpc(registry, 'telemetry.getSafety', () => deps.safetyMonitor.readStats());
  registerTypedRpc(registry, 'telemetry.getFocusJournal', ({ date }) => deps.focusChronometer.getJournalStats(date));
  registerTypedRpc(registry, 'telemetry.getOverview', ({ conversationId }): OverviewTaskState => {
    const live = deps.hookReceiver.getLiveSessions().find((s) => s.conversationId === conversationId);
    const baseOverview = readConversationOverview(deps.paths.appDataDir, conversationId, {
      isRunning: Boolean(live && live.orbMode !== 'idle' && live.orbMode !== 'breathing'),
      isWaitingUser: live?.orbMode === 'breathing',
      hasError: Boolean(live?.lastError),
      liveToolName: live?.lastToolName ?? null,
      dataDirs: [deps.paths.appDataDir, deps.paths.cliDataDir].filter(Boolean),
    });
    const seen = new Set(baseOverview.subagents.map((s) => s.id));
    const workerSubs = deps.db
      .listExternalWorkers(conversationId)
      .filter((w) => !seen.has(w.workerId))
      .map((w) => ({
        id: w.workerId,
        name: w.label || w.backend,
        status: (w.status === 'running' ? 'running' : w.status === 'failed' ? 'error' : 'done') as 'running' | 'waiting' | 'done' | 'error',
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
    deps.audioBridge.setEnabled(next.sensory.nativeAudioBridge);
    deps.onStateChanged();
    deps.onBroadcastStage();
    return next;
  });
  registerTypedRpc(registry, 'settings.setScene', ({ scene }) => {
    const next = deps.settings.applyScenePreset(scene);
    deps.audioBridge.setEnabled(next.sensory.nativeAudioBridge);
    deps.onStateChanged();
    deps.onBroadcastStage();
    return next;
  });
  registerTypedRpc(registry, 'settings.reset', ({ section }) => {
    const next = section ? deps.settings.resetSection(section as never) : deps.settings.resetAll();
    deps.onStateChanged();
    deps.onBroadcastStage();
    return next;
  });
  registerTypedRpc(registry, 'settings.export', () => ({ json: JSON.stringify(deps.settings.exportConfig(), null, 2) }));
  registerTypedRpc(registry, 'settings.import', ({ json }) => {
    const next = deps.settings.importConfig(JSON.parse(json));
    deps.onStateChanged();
    deps.onBroadcastStage();
    return next;
  });

  // 13. Git (3 RPCs)
  registerTypedRpc(registry, 'git.getState', ({ workspacePath, includeBranches }) =>
    readGitWorkspaceState(workspacePath, { includeBranches: includeBranches ?? true }),
  );
  registerTypedRpc(registry, 'git.switchBranch', async ({ workspacePath, branch }) => {
    const res = await switchWorkspaceBranch(workspacePath, branch);
    if (res.ok) deps.onBroadcastStage();
    return { ok: res.ok };
  });
  registerTypedRpc(registry, 'git.listWorktrees', async ({ workspacePath }) => {
    const res = await listWorkspaceBranches(workspacePath);
    return { worktrees: res.worktrees };
  });

  // 14. Host & Runtime (9 RPCs)
  registerTypedRpc(registry, 'host.bridgeScope', async ({ force }, ctx) => {
    const tm = deps.getTargetManager();
    if (!tm) return { ok: false, mode: 'degraded-sidecar-only', exportedCount: 0 };
    const targetId = ctx.targetId && ctx.targetId !== 'studio-http' ? ctx.targetId : undefined;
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
    const hasNative = existsSync(join(baseDir, '../../../bin', process.platform === 'win32' ? 'agy-oasis-hook.exe' : 'agy-oasis-hook'));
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
  registerTypedRpc(registry, 'runtime.relaunchHost', ({ withProxy }) => {
    const cfg = deps.settings.getConfig();
    const proxyUrl =
      withProxy && cfg.proxy.host && cfg.proxy.port
        ? `${cfg.proxy.mode}://${cfg.proxy.host}:${cfg.proxy.port}`
        : undefined;
    const res = scheduleRelaunch({
      dataDir: deps.paths.pluginDataDir,
      proxyUrl,
      proxyBypassList: cfg.proxy.bypassList,
      disableHttp2: cfg.proxy.disableHttp2,
    });
    return { ok: res.scheduled };
  });
  registerTypedRpc(registry, 'runtime.checkUpdate', () => ({ available: false, version: OASIS_PROTOCOL_VERSION }));
  registerTypedRpc(registry, 'runtime.applyUpdate', () => ({ ok: false }));
  registerTypedRpc(registry, 'runtime.ingestHook', (envelope) => {
    const rec = deps.hookReceiver.ingestObject(envelope);
    return { ok: Boolean(rec) };
  });
}
