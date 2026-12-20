import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getOasisPaths, OASIS_PROTOCOL_VERSION, type OasisPathEnv, type RulesPack, type ServerInfo,
} from '@agy-oasis/protocol';
import { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import type { RpcRegistry, TargetManager } from '@agy-oasis/host-bridge';
import { createPowerServices, type CredentialVault } from '@agy-oasis/power-services';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import { FocusChronometer, OfficialQuotaService, SafetyMonitor, TelemetryAggregator } from '@agy-oasis/telemetry';
import { renderStudioShellHtml, type StudioSnapshot } from '@agy-oasis/studio-ui';
import { NativeAudioCompanionBridge } from './audio-bridge.js';
import { buildDaemonDiagnosticsGauges, DiagnosticsRing } from './diagnostics-ring.js';
import { isSessionActive } from './session-state.js';
import { HookReceiver, moodForOrbMode } from './hook-receiver.js';
import { LocalHtmlPreviewJail } from './local-html-jail.js';
import { OasisToolExecutor, type ExternalAgentAdapter } from './mcp-tools.js';
import {
  createExternalAgentAdapter, createOfficeHttpHandler, filterSafeWorkspaceRoots, proxyConfigFingerprint, uriToFsPath,
} from './power-adapter.js';
import { createFullRpcRegistry, type HostAppearanceReport, type OfficePreviewHandle } from './rpc/index.js';
import { syncPowerProxy } from './rpc/accounts-proxy-sync-rpc.js';
import { removeServerInfo, writeServerInfo } from './server-info.js';
import {
  createCdpTargetManager, dispatchStageSyncToHubs, openNativeOasisPage, readOptionalFile,
  servePublicStudioAsset, startDaemonBackgroundLoops,
} from './sidecar-lifecycle.js';
import { handleAuthenticatedRoute, sendJson } from './sidecar-routes.js';
import { SidecarSseHub } from './sidecar-sse-hub.js';
import { buildStudioSnapshot } from './snapshot-builder.js';
import { buildHookMoodExpression } from './stage-injector.js';

export interface SidecarServerOptions {
  port?: number;
  token?: string;
  env?: OasisPathEnv & NodeJS.ProcessEnv;
  enableCdp?: boolean;
  enableUdp?: boolean;
  enableTelemetryScan?: boolean;
  enableBackgroundTimers?: boolean;
  studioBundlePath?: string;
  workspaceRoots?: string[];
  officeRequestHandler?: (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<boolean> | boolean;
  externalAdapter?: ExternalAgentAdapter;
  vault?: CredentialVault;
  proxyProbe?: (url: string) => Promise<{ ok: boolean; latencyMs?: number; error?: string }>;
}

export interface RunningSidecarDaemon {
  server: Server;
  info: ServerInfo;
  db: OasisDb;
  settings: SettingsStore;
  packs: PackManager;
  rulesEngine: RulesEngine;
  rpcRegistry: RpcRegistry;
  hookReceiver: HookReceiver;
  toolExecutor: OasisToolExecutor;
  audioBridge: NativeAudioCompanionBridge;
  diagnostics: DiagnosticsRing;
  buildSnapshot: () => StudioSnapshot;
  broadcastDiff: (patch: Partial<StudioSnapshot>) => void;
  close: () => Promise<void>;
}

export function verifySidecarToken(provided: string, expected: string): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Starts the Single Owner Oasis Sidecar Daemon strictly on `127.0.0.1` (<50ms ready).
 */
export async function startSidecarDaemon(opts: SidecarServerOptions = {}): Promise<RunningSidecarDaemon> {
  const env = opts.env ?? process.env;
  const paths = getOasisPaths(env, 'app');
  const token = (opts.token ?? env.ANTIGRAVITY_SIDECAR_UI_TOKEN ?? '').trim() || randomBytes(24).toString('hex');
  const desiredPort = opts.port !== undefined ? opts.port : Number(env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0) || 0;

  const db = new OasisDb({ dbPath: paths.dbPath });
  const settings = new SettingsStore({ db, configPath: paths.configPath });
  const packs = new PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
  const rulesEngine = new RulesEngine();
  rulesEngine.setPacks(packs.getValidPacks<RulesPack>('rules').filter((p) => packs.isPackEnabled(p.meta.id)));

  const baseDir = dirname(fileURLToPath(import.meta.url));
  const sshWorkerCode = readOptionalFile([
    join(baseDir, '../../dist/ssh-remote-worker.mjs'),
    join(baseDir, '../dist/ssh-remote-worker.mjs'),
    join(baseDir, '../../../dist/plugin/dist/ssh-remote-worker.mjs'),
  ]);

  const power = createPowerServices({
    db, paths, env, vault: opts.vault,
    workerBundleCode: sshWorkerCode || undefined,
    startWakeupReconciler: opts.enableBackgroundTimers === true,
    discoverCompanionMods: true,
  });
  power.externalAgents.orchestrator.syncApiProviders(settings.getConfig().ai.providers);
  syncPowerProxy({ power, settings });
  const startupProxyKey = proxyConfigFingerprint(settings.getConfig().proxy);
  let hasWebdavPassword = false;
  void power.remoteSync.webdav.hasPassword().then((h) => { hasWebdavPassword = h; }).catch(() => {});
  const quotaService = new OfficialQuotaService({ db });
  const aggregator = new TelemetryAggregator({ db, env });
  const safetyMonitor = new SafetyMonitor({ env });
  const focusChronometer = new FocusChronometer({ db, dailyGoalMinutes: settings.getConfig().telemetry.dailyGoalMinutes });

  const startedAtMs = Date.now();
  const diagnostics = new DiagnosticsRing(50, startedAtMs);
  const companionBin = [join(baseDir, '../../bin/OasisAudioCompanion'), join(baseDir, '../../../native/audio-macos/dist/OasisAudioCompanion')].find((p) => existsSync(p));
  const audioBridge = new NativeAudioCompanionBridge({
    binaryPath: companionBin, enabled: settings.getConfig().sensory.nativeAudioBridge,
    onDiagnostic: (lvl, code, msg) => diagnostics.record(lvl, 'audio', code, msg),
  });
  settings.onChange(({ sensory, telemetry }) => {
    focusChronometer.setDailyGoalMinutes(telemetry.dailyGoalMinutes);
    if (audioBridge.isEnabled() !== sensory.nativeAudioBridge) audioBridge.setEnabled(sensory.nativeAudioBridge);
  });
  const htmlJail = new LocalHtmlPreviewJail();
  const officeHandles = new Map<string, OfficePreviewHandle>();
  const hubActiveCascades = new Map<string, string | null>();
  let hostAppearance: HostAppearanceReport | null = null;
  let hostAppearanceKey = '';
  let clientWorkspaceRoots: string[] = [];
  let recentOfficeFiles: string[] = [];
  let currentMood = 'idle';
  let serverInfo: ServerInfo | null = null;
  let targetManager: TargetManager | null = null;
  let stageTimer: ReturnType<typeof setTimeout> | null = null;
  let initScanTimer: ReturnType<typeof setTimeout> | null = null;
  let bgTimer: ReturnType<typeof setInterval> | null = null;
  let walTimer: ReturnType<typeof setInterval> | null = null;
  let closing = false;

  const preloadJs = readOptionalFile([
    env.ANTIGRAVITY_APP_DATA_DIR && join(env.ANTIGRAVITY_APP_DATA_DIR, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
    join(homedir(), '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
  ]);

  const getWorkspaceRoots = (): string[] =>
    filterSafeWorkspaceRoots(
      opts.workspaceRoots?.length
        ? opts.workspaceRoots
        : clientWorkspaceRoots.length
          ? clientWorkspaceRoots
          : aggregator.listConversations().map((c) => c.workspacePath),
    );

  const buildSnapshot = (): StudioSnapshot =>
    buildStudioSnapshot({
      paths, db, settings, packs, rulesEngine, hookReceiver, aggregator, focusChronometer, power, audioBridge,
      getTargetManager: () => targetManager, getQuotaSnapshot: () => quotaService.getLatest(),
      getHostAppearance: () => hostAppearance, getWorkspaceRoots,
      getProxyPendingRelaunch: () => proxyConfigFingerprint(settings.getConfig().proxy) !== startupProxyKey,
      getHasWebdavPassword: () => hasWebdavPassword,
      recentOfficeFiles, startedAtMs, baseDir,
    });

  const sseHub = new SidecarSseHub(buildSnapshot, (lvl, code, msg, meta) => diagnostics.record(lvl, 'sse', code, msg, { meta }));
  const broadcastDiff = (patch: Partial<StudioSnapshot>): void => sseHub.broadcastDiff(patch);
  const scheduleBroadcastDiff = (): void => { if (!closing) sseHub.scheduleDiff(); };

  const flushStageSync = (): void => {
    if (closing || !targetManager) return;
    void dispatchStageSyncToHubs(targetManager, { paths, db, settings, packs, aggregator, quotaService, focusChronometer, hookReceiver, audioBridge, getWorkspaceRoots }, hubActiveCascades);
  };

  const scheduleBroadcastStage = (immediate = false): void => {
    if (closing || !targetManager) return;
    if (immediate) { if (stageTimer !== null) { clearTimeout(stageTimer); stageTimer = null; } flushStageSync(); return; }
    if (stageTimer !== null) return;
    stageTimer = setTimeout(() => { stageTimer = null; flushStageSync(); }, 150);
    stageTimer.unref?.();
  };

  const dispatchMood = (mood: string, caption?: string): void => {
    currentMood = mood;
    if (targetManager) void targetManager.broadcastEvaluate(buildHookMoodExpression(mood, caption), 'hub');
  };

  const hookReceiver = new HookReceiver({
    paths, db, settings, rulesEngine, audioBridge,
    onDiagnostic: (lvl, code, msg) => diagnostics.record(lvl, 'hook', code, msg),
    onEvent: (rec) => {
      if (settings.getConfig().telemetry.focusChronometer) focusChronometer.recordHookActivity({ conversationId: rec.session.conversationId, toolExecuted: rec.envelope.hookEventName === 'PostToolUse', nowMs: rec.envelope.tsMs });
      dispatchMood(moodForOrbMode(rec.session.orbMode), rec.session.lastToolName ?? undefined);
      scheduleBroadcastDiff();
      scheduleBroadcastStage();
    },
    onBatchDrained: (_count, last) => {
      if (last && settings.getConfig().telemetry.enabled) dispatchMood(moodForOrbMode(last.session.orbMode), last.session.lastToolName ?? undefined);
      scheduleBroadcastDiff();
      scheduleBroadcastStage();
    },
  });

  const getDiagnosticsGauges = () => buildDaemonDiagnosticsGauges({
    getCdpHealth: () => targetManager?.getHealth(), getSseClients: () => sseHub.size,
    getHookStats: () => hookReceiver.getStats(), getSpoolPending: () => hookReceiver.getSpoolPendingCount(),
    getAudioState: () => audioBridge.getState(),
  });

  const rpcRegistry = createFullRpcRegistry({
    paths, db, settings, packs, rulesEngine, power, aggregator, quotaService, safetyMonitor,
    focusChronometer, audioBridge, hookReceiver, htmlJail, diagnostics, getDiagnosticsGauges, officeHandles,
    startedAtMs, buildSnapshot: () => buildSnapshot() as unknown as Record<string, unknown>,
    setHasWebdavPassword: (h) => { hasWebdavPassword = h; },
    getTargetManager: () => targetManager, getServerInfo: () => serverInfo, getWorkspaceRoots,
    getCurrentMood: () => currentMood, setCurrentMood: (m) => { currentMood = m; },
    onStateChanged: scheduleBroadcastDiff, onBroadcastStage: () => scheduleBroadcastStage(), onDispatchMood: dispatchMood,
    setHubActiveCascade: (targetId, cid) => { hubActiveCascades.set(targetId, cid); },
    setHostAppearance: (next) => {
      const key = JSON.stringify(next);
      if (key === hostAppearanceKey) return;
      hostAppearanceKey = key; hostAppearance = next; scheduleBroadcastDiff();
    },
    onStudioOpen: (targetId, route, section) => openNativeOasisPage(targetManager, targetId, route, hubActiveCascades, section, diagnostics),
  });

  const toolExecutor = new OasisToolExecutor({
    db, settings, packs, rulesEngine,
    getOwnerMode: () => 'sidecar',
    getLiveSessionCount: () => hookReceiver.getLiveSessions().filter((s) => isSessionActive(s.orbMode) && !aggregator.isSubagent(s.conversationId)).length,
    getQuotaSnapshot: () => quotaService.getLatest(),
    getFocusStats: () => focusChronometer.getJournalStats(),
    onConfigChanged: () => { scheduleBroadcastDiff(); scheduleBroadcastStage(); },
    externalAdapter: opts.externalAdapter ?? createExternalAgentAdapter(power, db, settings),
  });

  const officeHandler = opts.officeRequestHandler ?? createOfficeHttpHandler(power, getWorkspaceRoots, (files) => {
    recentOfficeFiles = [...new Set([...files, ...recentOfficeFiles])].slice(0, 12);
  });
  const proxyProbe = opts.proxyProbe ?? (async (url: string) => {
    const { ok, latencyMs, error } = await power.proxy.probeProxyConnectivity(url);
    return { ok, latencyMs, error };
  });

  const isAuthorized = (req: IncomingMessage, url: URL): boolean => {
    const raw = req.headers['x-sidecar-token'];
    const header = ((Array.isArray(raw) ? raw[0] : raw) ?? '').trim();
    // Query-string tokens are accepted only for read-only GET/HEAD requests (EventSource / <img> assets).
    const query = req.method === 'GET' || req.method === 'HEAD' ? (url.searchParams.get('token') ?? '').trim() : '';
    return verifySidecarToken(header || query, token);
  };

  const close = async (): Promise<void> => {
    if (closing) return;
    closing = true;
    for (const t of [stageTimer, initScanTimer]) if (t) clearTimeout(t);
    stageTimer = initScanTimer = null;
    if (bgTimer) { clearInterval(bgTimer); bgTimer = null; }
    if (walTimer) { clearInterval(walTimer); walTimer = null; }
    sseHub.close();
    if (targetManager) { await targetManager.teardownAll(); targetManager = null; }
    await hookReceiver.close();
    audioBridge.close();
    await power.dispose().catch(() => {});
    removeServerInfo(paths, process.pid);
    db.checkpoint(); db.close();
    server.closeIdleConnections?.(); server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };

  const server = createServer(async (req, res) => {
    if (htmlJail.handleRequest(req, res, () => true)) return;
    const port = (server.address() as { port?: number } | null)?.port ?? desiredPort;
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);

    if (
      servePublicStudioAsset(req.method, url.pathname, res, {
        baseDir, studioBundlePath: opts.studioBundlePath, preloadJs,
        language: resolveEffectiveLocale(settings.getConfig().locale.locale, hostAppearance?.lang ?? 'en'),
        renderShellHtml: renderStudioShellHtml,
      })
    ) return;

    if (!isAuthorized(req, url)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    if (url.pathname.startsWith('/office/')) {
      if (await officeHandler(req, res, url)) return;
      return sendJson(res, 404, { ok: false, error: 'not found' });
    }

    try {
      await handleAuthenticatedRoute(req, res, url, {
        env, paths, db, settings, packs, rulesEngine, power, rpcRegistry, audioBridge, hookReceiver,
        toolExecutor, htmlJail, diagnostics, getDiagnosticsGauges, getServerInfo: () => serverInfo, getWorkspaceRoots, startedAtMs,
        attachSseClient: (r, w) => sseHub.attach(r, w),
        buildSnapshot, scheduleBroadcastDiff, broadcastStage: () => scheduleBroadcastStage(),
        setClientWorkspaces: (uris) => { clientWorkspaceRoots = uris.map(uriToFsPath).filter((p) => Boolean(p && existsSync(p))); },
        close, proxyProbe,
      });
    } catch (err) {
      const rawStatus = (err as { status?: unknown })?.status;
      const status = typeof rawStatus === 'number' ? rawStatus : (err as { name?: string })?.name === 'ZodError' ? 400 : 500;
      sendJson(res, status, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 1. Bind loopback HTTP server immediately
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(desiredPort, '127.0.0.1', () => resolve());
  });

  // 2. Start hooks.sock + udp.port + atomic batch spool drain (<10ms even on 244KB spool)
  if (opts.enableUdp !== false) await hookReceiver.start();
  else hookReceiver.drainSpool();

  // 3. Publish 0600 server_info.json IMMEDIATELY so doctor/CLI/MCP see live sidecar (<50ms)
  const boundPort = (server.address() as { port: number }).port;
  serverInfo = writeServerInfo(paths, {
    host: '127.0.0.1', port: boundPort, pid: process.pid, token, owner: 'sidecar',
    version: OASIS_PROTOCOL_VERSION, startedAt: new Date(startedAtMs).toISOString(),
    ...(hookReceiver.getSocketPath() && process.platform !== 'win32' ? { udsPath: hookReceiver.getSocketPath()! } : {}),
    ...(hookReceiver.getUdpPort() ? { udpPort: hookReceiver.getUdpPort() } : {}),
    webUiUrl: `http://127.0.0.1:${boundPort}/`,
  });

  // 4. Attach CDP Hub + Swarm targets with immediate full-state sync on Hub attach
  if (opts.enableCdp) {
    targetManager = createCdpTargetManager({ baseDir, paths, rpcRegistry, power, settings, diagnostics, onHubAttached: () => scheduleBroadcastStage(true), onTargetDetached: (id) => { hubActiveCascades.delete(id); } });
  }
  if (opts.enableTelemetryScan) {
    initScanTimer = setTimeout(() => {
      initScanTimer = null;
      const telemetry = settings.getConfig().telemetry;
      if (closing || !telemetry.enabled) return;
      try { aggregator.scanIncremental({ sources: telemetry }); if (telemetry.focusChronometer) focusChronometer.seedFromDatabase(telemetry); } catch {}
      void quotaService.refreshIfNeeded().then(() => { scheduleBroadcastDiff(); scheduleBroadcastStage(); }).catch(() => {});
      scheduleBroadcastDiff();
      scheduleBroadcastStage();
    }, 250);
    initScanTimer.unref?.();
  }
  if (opts.enableBackgroundTimers) {
    bgTimer = startDaemonBackgroundLoops({ settings, power, aggregator, focusChronometer, quotaService, safetyMonitor, audioBridge, diagnostics, onTick: () => { scheduleBroadcastDiff(); scheduleBroadcastStage(); }, onStageOnly: () => scheduleBroadcastStage() });
    walTimer = setInterval(() => { if (!closing) { try { db.checkpoint(); } catch {} } }, 10 * 60_000);
    walTimer.unref?.();
  }
  diagnostics.record('info', 'daemon', 'DAEMON_READY', `Sidecar listening on 127.0.0.1:${boundPort}`);

  return { server, info: serverInfo, db, settings, packs, rulesEngine, rpcRegistry, hookReceiver, toolExecutor, audioBridge, diagnostics, buildSnapshot, broadcastDiff, close };
}
