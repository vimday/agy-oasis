import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getOasisPaths, OASIS_PROTOCOL_VERSION, type OasisConfig, type OasisPathEnv, type RulesPack, type ServerInfo,
} from '@agy-oasis/protocol';
import { OasisDb, PackManager, RulesEngine, SettingsStore, TELEMETRY_RETENTION_DAYS } from '@agy-oasis/store';
import type { RpcRegistry, TargetManager } from '@agy-oasis/host-bridge';
import { createPowerServices, type CredentialVault } from '@agy-oasis/power-services';
import { ExchangeRateCache, FocusChronometer, OfficialQuotaService, SafetyMonitor, TelemetryAggregator } from '@agy-oasis/telemetry';
import type { StudioSnapshot } from '@agy-oasis/studio-ui';
import { NativeAudioCompanionBridge } from './audio-bridge.js';
import { focusHostConversation } from './desktop-pet-helpers.js';
import { registerBundledPetAssetRoot } from './pet-catalog.js'; import { createDesktopPetSync, type DesktopPetSync } from './desktop-pet-sync.js';
import { buildDaemonDiagnosticsGauges, DiagnosticsRing } from './diagnostics-ring.js';
import { isSessionActive } from './session-state.js';
import { HookReceiver, moodForOrbMode } from './hook-receiver.js';
import { LocalHtmlPreviewJail } from './local-html-jail.js';
import { createMarketBridge } from './market-bridge.js';
import { OasisToolExecutor, type ExternalAgentAdapter } from './mcp-tools.js';
import {
  createExternalAgentAdapter, createOfficeHttpHandler, filterSafeWorkspaceRoots, proxyConfigFingerprint, uriToFsPath,
} from './power-adapter.js';
import { createFullRpcRegistry, type HostAppearanceReport, type OfficePreviewHandle } from './rpc/index.js';
import { runUsageFolderSync, syncPowerProxy } from './rpc/accounts-proxy-sync-rpc.js';
import { createProxyUpdateFetch, getProxyPasswordVersion, loadVaultProxyPassword, syncPowerProxyWithPassword } from './rpc/proxy-helper.js';
import { evictPreviousSidecar, isCurrentServerOwner, removeServerInfo, writeServerInfo } from './server-info.js';
import { createSidecarHttpServer, listenLoopbackServer, verifySidecarToken } from './sidecar-http.js';
import {
  createCdpTargetManager, dispatchStageSyncToHubs, ensureHubStudioInjected, openNativeOasisPage, readOptionalFile,
  startDaemonBackgroundLoops,
} from './sidecar-lifecycle.js';
import { scheduleInitialTelemetryScan, startDaemonMaintenanceLoop } from './daemon-loops.js';
import { SidecarSseHub } from './sidecar-sse-hub.js';
import { hostAutoRelaunchEnabled, markHostBootstrapReady, scheduleHostColdStartBootstrap } from './host-bootstrap.js';
import {
  buildDaemonHealth, buildStudioModePatch, buildStudioSnapshot, buildStudioThemePatch,
} from './snapshot-builder.js';
import { buildHookMoodExpression } from './stage-injector.js';
import { OasisUpdateService } from './update-checker.js';
import { applyPluginUpdate } from './update-installer.js';

export { verifySidecarToken };

export interface SidecarServerOptions {
  port?: number; token?: string; env?: OasisPathEnv & NodeJS.ProcessEnv;
  enableCdp?: boolean; enableUdp?: boolean; enableTelemetryScan?: boolean; enableBackgroundTimers?: boolean;
  enableAutoBootstrap?: boolean; enforceSingleton?: boolean; onSuperseded?: () => void; onRestartRequested?: () => void;
  studioBundlePath?: string; workspaceRoots?: string[];
  officeRequestHandler?: (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<boolean> | boolean;
  externalAdapter?: ExternalAgentAdapter; vault?: CredentialVault;
  proxyProbe?: (url: string) => Promise<{ ok: boolean; latencyMs?: number; error?: string }>;
}

export interface RunningSidecarDaemon {
  server: Server; info: ServerInfo; db: OasisDb; settings: SettingsStore; packs: PackManager;
  rulesEngine: RulesEngine; rpcRegistry: RpcRegistry; hookReceiver: HookReceiver; toolExecutor: OasisToolExecutor;
  audioBridge: NativeAudioCompanionBridge; diagnostics: DiagnosticsRing;
  buildSnapshot: () => StudioSnapshot; broadcastDiff: (patch: Partial<StudioSnapshot>) => void; close: () => Promise<void>;
}

/**
 * Starts the Single Owner Oasis Sidecar Daemon strictly on `127.0.0.1` (<50ms ready).
 */
export async function startSidecarDaemon(opts: SidecarServerOptions = {}): Promise<RunningSidecarDaemon> {
  const env = opts.env ?? process.env;
  const paths = getOasisPaths(env, 'app');
  if (opts.enforceSingleton) await evictPreviousSidecar(paths, process.pid);
  const token = (opts.token ?? env.ANTIGRAVITY_SIDECAR_UI_TOKEN ?? '').trim() || randomBytes(24).toString('hex');
  const desiredPort = opts.port !== undefined ? opts.port : Number(env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0) || 0;
  const db = new OasisDb({ dbPath: paths.dbPath, retentionDays: TELEMETRY_RETENTION_DAYS });
  const settings = new SettingsStore({ db, configPath: paths.configPath });
  const packs = new PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
  const rulesEngine = new RulesEngine();
  rulesEngine.setPacks(packs.getValidPacks<RulesPack>('rules').filter((p) => packs.isPackEnabled(p.meta.id)));
  const baseDir = dirname(fileURLToPath(import.meta.url)); registerBundledPetAssetRoot(baseDir);
  const sshWorkerCode = readOptionalFile([
    join(baseDir, '../../dist/ssh-remote-worker.mjs'), join(baseDir, '../dist/ssh-remote-worker.mjs'),
    join(baseDir, '../../../dist/plugin/dist/ssh-remote-worker.mjs'),
  ]);
  const power = createPowerServices({
    db, paths, env, vault: opts.vault, workerBundleCode: sshWorkerCode || undefined,
    startWakeupReconciler: opts.enableBackgroundTimers === true, discoverCompanionMods: true,
  });
  power.externalAgents.orchestrator.syncApiProviders(settings.getConfig().ai.providers);
  syncPowerProxy({ power, settings });
  const startupProxyKey = proxyConfigFingerprint(settings.getConfig().proxy, getProxyPasswordVersion(power));
  let hasWebdavPassword = false, hasProxyPassword = false;
  void power.remoteSync.webdav.hasPassword().then((h) => { hasWebdavPassword = h; scheduleBroadcastDiff(); }).catch(() => {});
  void loadVaultProxyPassword(power).then((pw) => { hasProxyPassword = Boolean(pw); if (pw) syncPowerProxyWithPassword(power, settings, pw); scheduleBroadcastDiff(); }).catch(() => {});
  const quotaService = new OfficialQuotaService({ db, env }), aggregator = new TelemetryAggregator({ db, env }), safetyMonitor = new SafetyMonitor({ env });
  const fxCache = new ExchangeRateCache({ db, fetcher: power.proxy.fetch as unknown as typeof fetch }), marketBridge = createMarketBridge({ db, settings, power });
  const focusChronometer = new FocusChronometer({ db, dailyGoalMinutes: settings.getConfig().telemetry.dailyGoalMinutes });
  const startedAtMs = Date.now(), diagnostics = new DiagnosticsRing(50, startedAtMs);
  const companionBin = [join(baseDir, '../../bin/OasisAudioCompanion'), join(baseDir, '../../../native/audio-macos/dist/OasisAudioCompanion')].find((p) => existsSync(p));
  let desktopPetSync: DesktopPetSync | null = null;
  const audioBridge = new NativeAudioCompanionBridge({
    binaryPath: companionBin,
    onEvent: (evt) => desktopPetSync?.handleAction(evt),
    onChildExit: () => desktopPetSync?.resetAndResync(),
    onDiagnostic: (lvl, code, msg) => diagnostics.record(lvl, 'audio', code, msg),
  });
  const initCfg = settings.getConfig();
  audioBridge.syncPlayback(initCfg.sensory); audioBridge.setPetEnabled(initCfg.desktopPet.enabled);
  const htmlJail = new LocalHtmlPreviewJail(), officeHandles = new Map<string, OfficePreviewHandle>(), hubActiveCascades = new Map<string, string | null>();
  let hostAppearance: HostAppearanceReport | null = null, hostAppearanceKey = '', currentMood = 'idle', closing = false;
  let clientWorkspaceRoots: string[] = [], recentOfficeFiles: string[] = [];
  let serverInfo: ServerInfo | null = null, targetManager: TargetManager | null = null;
  let stageTimer: ReturnType<typeof setTimeout> | null = null, initScanTimer: ReturnType<typeof setTimeout> | null = null, bootstrapTimer: ReturnType<typeof setTimeout> | null = null, restartTimer: ReturnType<typeof setTimeout> | null = null;
  let bgTimer: ReturnType<typeof setInterval> | null = null, walTimer: ReturnType<typeof setInterval> | null = null;

  const preloadJsPaths = [env.ANTIGRAVITY_APP_DATA_DIR && join(env.ANTIGRAVITY_APP_DATA_DIR, 'lib/node_modules/sidecar_sdk/preload.js'), join(homedir(), '.gemini/antigravity/lib/node_modules/sidecar_sdk/preload.js')];
  const preloadJs = readOptionalFile(preloadJsPaths);

  const getWorkspaceRoots = (): string[] => filterSafeWorkspaceRoots(
    opts.workspaceRoots?.length ? opts.workspaceRoots : clientWorkspaceRoots.length ? clientWorkspaceRoots : aggregator.listConversations().map((c) => c.workspacePath),
  );

  const buildHealth = () => buildDaemonHealth({ paths, hookReceiver, getTargetManager: () => targetManager, startedAtMs, baseDir, settings, getUpdateState: () => updateService.getState() });
  const buildSnapshot = (): StudioSnapshot =>
    buildStudioSnapshot({
      paths, db, settings, packs, rulesEngine, hookReceiver, aggregator, focusChronometer, fxCache, power, audioBridge, env,
      getTargetManager: () => targetManager, getQuotaSnapshot: () => quotaService.getLatest(),
      getMarketSnapshot: (c?: OasisConfig) => marketBridge.getLatest(c?.telemetry, c?.desktopPet), getHostAppearance: () => hostAppearance, getWorkspaceRoots,
      getProxyPendingRelaunch: (c?: OasisConfig) => proxyConfigFingerprint((c ?? settings.getConfig()).proxy, getProxyPasswordVersion(power)) !== startupProxyKey,
      getHasWebdavPassword: () => hasWebdavPassword, getHasProxyPassword: () => hasProxyPassword,
      getUpdateState: () => updateService.getState(), getPetBond: (c?: OasisConfig) => desktopPetSync?.getBondSummary(c?.desktopPet.character), recentOfficeFiles, startedAtMs, baseDir,
    });

  const sseHub = new SidecarSseHub(buildSnapshot, (lvl, code, msg, meta) => diagnostics.record(lvl, 'sse', code, msg, { meta }));
  const broadcastDiff = (patch: Partial<StudioSnapshot>): void => sseHub.broadcastDiff(patch);
  const scheduleBroadcastDiff = (): void => { if (!closing) sseHub.scheduleDiff(); };
  const updateFetch = createProxyUpdateFetch(power);
  const updateService = new OasisUpdateService({ db, env, fetchFn: updateFetch, onChange: () => scheduleBroadcastDiff() });
  const applyUpdate = (uOpts: { version?: string } = {}) => applyPluginUpdate({
    paths, env, updateService, fetchFn: updateFetch, expectedVersion: uOpts.version,
    scheduleRestart: () => { restartTimer = setTimeout(() => { restartTimer = null; void close().finally(() => process.exit(75)); }, 650); restartTimer.unref?.(); },
  });

  let supersededHandled = false;
  const checkStillOwner = (): boolean => {
    if (closing || !opts.enforceSingleton || !serverInfo) return !closing;
    if (isCurrentServerOwner(paths, process.pid)) return true;
    if (!supersededHandled) {
      supersededHandled = true;
      diagnostics.record('warn', 'daemon', 'DAEMON_SUPERSEDED', 'Newer Oasis Sidecar detected; detaching CDP and stepping down');
      void close().finally(() => opts.onSuperseded?.());
    }
    return false;
  };

  const flushStageSync = (): void => {
    if (closing || !targetManager || !checkStillOwner()) return;
    void dispatchStageSyncToHubs(targetManager, {
      paths, db, settings, packs, aggregator, quotaService, marketBridge, focusChronometer, hookReceiver, audioBridge, getWorkspaceRoots, getHostSystemMode: () => (hostAppearance?.isDark ? 'dark' : 'light'),
    }, hubActiveCascades).catch((err) => {
      if (!closing) diagnostics.record('warn', 'daemon', 'STAGE_SYNC_ERROR', err instanceof Error ? err.message : String(err));
    });
  };

  const scheduleBroadcastStage = (priority: 'background' | 'settings' | 'attach' = 'background'): void => {
    if (closing || !targetManager) return;
    if (stageTimer !== null) {
      if (priority === 'background') return;
      clearTimeout(stageTimer);
      stageTimer = null;
    }
    if (priority === 'attach') { flushStageSync(); return; }
    stageTimer = setTimeout(() => { stageTimer = null; flushStageSync(); }, priority === 'settings' ? 0 : 150);
    stageTimer.unref?.();
  };

  settings.onChange((cfg) => {
    if (closing) return;
    focusChronometer.setDailyGoalMinutes(cfg.telemetry.dailyGoalMinutes);
    audioBridge.syncPlayback(cfg.sensory); audioBridge.setPetEnabled(cfg.desktopPet.enabled);
    if (sseHub.size) broadcastDiff({ ...buildStudioModePatch(cfg, audioBridge), ...buildStudioThemePatch(cfg, paths) });
    if (((cfg.telemetry.enabled && cfg.telemetry.marketTickerEnabled) || cfg.desktopPet.showMarketTicker) && marketBridge.getLatest(cfg.telemetry, cfg.desktopPet).items.length === 0) void marketBridge.refreshIfNeeded(false, cfg.telemetry, cfg.desktopPet).then(() => { scheduleBroadcastDiff(); scheduleBroadcastStage(); desktopPetSync?.sync('telemetry'); }).catch(() => {});
    scheduleBroadcastStage('settings'); desktopPetSync?.sync('settings');
  });

  const dispatchMood = (mood: string, caption?: string): void => { currentMood = mood; if (targetManager) void targetManager.broadcastEvaluate(buildHookMoodExpression(mood, caption), 'hub'); };

  const hookReceiver = new HookReceiver({
    paths, db, settings, rulesEngine, audioBridge,
    getSessionContextPct: (cid) => aggregator.toConversationMetricsList().find((c) => c.conversationId === cid)?.context.usagePct ?? null,
    onDiagnostic: (lvl, code, msg) => diagnostics.record(lvl, 'hook', code, msg),
    onEvent: (rec) => {
      if (settings.getConfig().telemetry.focusChronometer) focusChronometer.recordHookActivity({ conversationId: rec.session.conversationId, toolExecuted: rec.envelope.hookEventName === 'PostToolUse', nowMs: rec.envelope.tsMs });
      dispatchMood(moodForOrbMode(rec.session.orbMode), rec.session.lastToolName ?? undefined);
      desktopPetSync?.onHookEvent(rec); scheduleBroadcastDiff(); scheduleBroadcastStage();
    },
    onBatchDrained: (_count, last, accepted) => {
      const tel = settings.getConfig().telemetry;
      if (tel.focusChronometer && accepted?.length) for (const rec of accepted) focusChronometer.recordHookActivity({ conversationId: rec.session.conversationId, toolExecuted: rec.envelope.hookEventName === 'PostToolUse', nowMs: rec.envelope.tsMs });
      if (last && tel.enabled) dispatchMood(moodForOrbMode(last.session.orbMode), last.session.lastToolName ?? undefined);
      if (last) desktopPetSync?.onHookEvent(last);
      scheduleBroadcastDiff(); scheduleBroadcastStage();
    },
  });
  desktopPetSync = createDesktopPetSync({
    settings, db, paths, audioBridge, hookReceiver, aggregator, focusChronometer, getWorkspaceRoots,
    getExternalWorkers: () => power.externalAgents.orchestrator.listWorkers({ status: 'running' }), getQuotaRemaining5h: () => quotaService.getLatest()?.primary5h?.remainingFraction ?? null,
    getMarketSnapshot: () => { const c = settings.getConfig(); return marketBridge.getLatest(c.telemetry, c.desktopPet); }, getHostAppearance: () => hostAppearance, onBondChanged: () => scheduleBroadcastDiff(), env,
    onFocusHost: (cid) => { sseHub.broadcastEvent('host.focus', { conversationId: cid ?? null }); void focusHostConversation(targetManager, hubActiveCascades, cid, diagnostics); },
    onDiagnostics: (lvl, code, msg) => diagnostics.record(lvl, 'audio', code, msg),
  });

  const getDiagnosticsGauges = () => buildDaemonDiagnosticsGauges({
    getCdpHealth: () => targetManager?.getHealth(), getSseClients: () => sseHub.size,
    getHookStats: () => hookReceiver.getStats(), getSpoolPending: () => hookReceiver.getSpoolPendingCount(),
    getAudioState: () => audioBridge.getState(),
  });

  const rpcRegistry = createFullRpcRegistry({
    paths, baseDir, db, settings, packs, rulesEngine, power, aggregator, quotaService, fxCache, marketBridge, safetyMonitor,
    focusChronometer, audioBridge, hookReceiver, htmlJail, updateService, applyUpdate, diagnostics, getDiagnosticsGauges, officeHandles,
    startedAtMs, buildSnapshot: () => buildSnapshot() as unknown as Record<string, unknown>,
    setHasWebdavPassword: (h) => { hasWebdavPassword = h; },
    setHasProxyPassword: (h) => { hasProxyPassword = h; },
    getTargetManager: () => targetManager, getServerInfo: () => serverInfo, getWorkspaceRoots,
    getCurrentMood: () => currentMood, setCurrentMood: (m) => { currentMood = m; },
    onStateChanged: scheduleBroadcastDiff, onBroadcastStage: () => scheduleBroadcastStage(), onDispatchMood: dispatchMood,
    onPetPlayEvent: (k, h) => { desktopPetSync?.recordPlayEvent(k, h); }, onTypingCadence: (n) => { desktopPetSync?.recordTypingCadence(n); }, onCustomPetDeleted: (c) => { desktopPetSync?.pruneBondCharacter(c); }, pickPetChatQuip: () => desktopPetSync?.pickChatQuip() ?? '', getHostLang: () => hostAppearance?.lang ?? null,
    hubActiveCascades, setHubActiveCascade: (targetId, cid) => { hubActiveCascades.set(targetId, cid); },
    setHostAppearance: (next) => {
      const key = JSON.stringify(next);
      if (key === hostAppearanceKey) return;
      const prevDark = hostAppearance?.isDark; hostAppearanceKey = key; hostAppearance = next;
      scheduleBroadcastDiff(); desktopPetSync?.sync('appearance'); if (prevDark !== next.isDark) scheduleBroadcastStage();
    },
    onStudioOpen: (targetId, route, section) => openNativeOasisPage(targetManager, targetId, route, hubActiveCascades, section, diagnostics, baseDir, opts.studioBundlePath),
    onLoadNativeStudio: (targetId) => ensureHubStudioInjected(targetManager, targetId, baseDir, opts.studioBundlePath, diagnostics),
  });

  const toolExecutor = new OasisToolExecutor({
    db, settings, packs, rulesEngine, paths, fxCache,
    getOwnerMode: () => 'sidecar',
    getLiveSessionCount: () => hookReceiver.getLiveSessions().filter((s) => isSessionActive(s.orbMode) && !aggregator.isSubagent(s.conversationId)).length, getLiveSessions: () => hookReceiver.getLiveSessions(),
    getQuotaSnapshot: () => quotaService.getLatest(),
    getFocusStats: () => focusChronometer.getJournalStats(),
    onConfigChanged: () => { scheduleBroadcastDiff(); scheduleBroadcastStage(); },
    externalAdapter: opts.externalAdapter ?? createExternalAgentAdapter(power, db, settings, getWorkspaceRoots),
  });

  const officeHandler = opts.officeRequestHandler ?? createOfficeHttpHandler(power, getWorkspaceRoots, (files) => {
    recentOfficeFiles = [...new Set([...files, ...recentOfficeFiles])].slice(0, 12);
  });
  const proxyProbe = opts.proxyProbe ?? (async (url: string) => power.proxy.probeProxyConnectivity(url));

  // Signals, HTTP shutdown and a successor can all request the same close.
  let closeTask: Promise<void> | undefined;
  const close = (): Promise<void> => closeTask ??= (async () => {
    closing = true;
    for (const t of [stageTimer, initScanTimer, bootstrapTimer, restartTimer]) if (t) clearTimeout(t);
    stageTimer = initScanTimer = bootstrapTimer = restartTimer = null;
    if (bgTimer) { clearInterval(bgTimer); bgTimer = null; }
    if (walTimer) { clearInterval(walTimer); walTimer = null; }
    officeHandles.clear(); sseHub.close();
    const stopped = new Promise<void>((resolve) => { const t = setTimeout(() => server.closeAllConnections?.(), 350); t.unref(); server.close(() => { clearTimeout(t); resolve(); }); });
    const tm = targetManager; targetManager = null;
    await Promise.allSettled([hookReceiver.close(), tm?.teardownAll({ timeoutMs: 900 }), stopped]);
    desktopPetSync?.close(); audioBridge.close(); await power.dispose().catch(() => {});
    try { db.checkpoint('TRUNCATE'); } finally { try { db.close(); } finally { if (serverInfo) removeServerInfo(paths, process.pid, serverInfo); } }
  })();

  const server = createSidecarHttpServer({
    token, desiredPort, baseDir, studioBundlePath: opts.studioBundlePath, preloadJs, preloadJsPaths,
    settings, htmlJail, getHostAppearance: () => hostAppearance, officeHandler,
    routeContext: {
      env, paths, db, settings, packs, rulesEngine, power, rpcRegistry, audioBridge, hookReceiver, marketBridge, baseDir,
      toolExecutor, htmlJail, updateService, applyUpdate, diagnostics, getDiagnosticsGauges, getServerInfo: () => serverInfo, getWorkspaceRoots, startedAtMs,
      setHasProxyPassword: (h) => { hasProxyPassword = h; },
      attachSseClient: (r, w) => sseHub.attach(r, w),
      buildSnapshot, buildHealth, scheduleBroadcastDiff, broadcastStage: () => scheduleBroadcastStage(), onPetPlayEvent: (k, h) => { desktopPetSync?.recordPlayEvent(k, h); }, onCustomPetDeleted: (c) => { desktopPetSync?.pruneBondCharacter(c); }, pickPetChatQuip: () => desktopPetSync?.pickChatQuip() ?? '', getHostLang: () => hostAppearance?.lang ?? null,
      setClientWorkspaces: (uris) => { clientWorkspaceRoots = uris.map(uriToFsPath).filter((p) => Boolean(p && existsSync(p))); },
      close, requestRestart: () => { void close().finally(() => opts.onRestartRequested?.()); }, proxyProbe,
    },
  });

  // Only publish the registration once the HTTP server and hook receiver are ready.
  try {
    const boundPort = await listenLoopbackServer(server, desiredPort);
    if (env.ANTIGRAVITY_SIDECAR_WEB_PORT) console.log(`[sidecar] listening on 127.0.0.1:${boundPort}`);
    if (opts.enableUdp !== false) await hookReceiver.start();
    else hookReceiver.drainSpool();
    serverInfo = writeServerInfo(paths, {
      host: '127.0.0.1', port: boundPort, pid: process.pid, token, owner: 'sidecar',
      version: OASIS_PROTOCOL_VERSION, startedAt: new Date(startedAtMs).toISOString(),
      ...(hookReceiver.getSocketPath() ? (process.platform === 'win32' ? { namedPipePath: hookReceiver.getSocketPath()! } : { udsPath: hookReceiver.getSocketPath()! }) : {}),
      ...(hookReceiver.getUdpPort() ? { udpPort: hookReceiver.getUdpPort() } : {}),
      webUiUrl: `http://127.0.0.1:${boundPort}/`,
    });
  } catch (err) {
    await close();
    throw err;
  }

  // Attach CDP Hub + Swarm targets with immediate full-state sync on Hub attach
  if (opts.enableCdp) {
    targetManager = createCdpTargetManager({
      baseDir, paths, rpcRegistry, power, settings, diagnostics, getHostSystemMode: () => (hostAppearance?.isDark ? 'dark' : 'light'), getInitialPayload: () => ({ quota: quotaService.getLatest(), market: marketBridge.getLatest(settings.getConfig().telemetry) }),
      onHubAttached: () => {
        markHostBootstrapReady({ paths, settings, env, cdpReady: true });
        scheduleBroadcastStage('attach');
      },
      onTargetDetached: (id) => {
        hubActiveCascades.delete(id); diagnostics.setStageYielded(id, false);
        if (targetManager && targetManager.getAttachedHubIds().length === 0) { hostAppearance = null; hostAppearanceKey = ''; }
      },
    });
    if (opts.enableAutoBootstrap ?? hostAutoRelaunchEnabled(env, settings.getConfig().updates.autoRelaunchHost)) {
      bootstrapTimer = scheduleHostColdStartBootstrap({
        paths, settings, power, env, getTargetManager: () => targetManager, diagnostics, isClosing: () => closing,
      });
    }
  }
  if (opts.enableTelemetryScan) {
    initScanTimer = scheduleInitialTelemetryScan({
      settings, aggregator, focusChronometer, quotaService, fxCache, marketBridge, diagnostics,
      isClosing: () => closing, onDiff: scheduleBroadcastDiff, onStage: () => scheduleBroadcastStage(),
    });
  }
  if (opts.enableBackgroundTimers) {
    bgTimer = startDaemonBackgroundLoops({
      settings, power, aggregator, focusChronometer, quotaService, fxCache, marketBridge, safetyMonitor, audioBridge, diagnostics,
      isClosing: () => closing, checkStillOwner, onUsageSync: () => runUsageFolderSync({ db, paths, power, settings }).records > 0,
      hasExpiredUsage: (range) => sseHub.size > 0 && db.countRequestEvents(range) > 0,
      onPetTick: () => { desktopPetSync?.sync('telemetry'); desktopPetSync?.tickAmbient(); },
      onTick: () => { if (checkStillOwner()) { scheduleBroadcastDiff(); scheduleBroadcastStage(); desktopPetSync?.sync('telemetry'); } },
      onStageOnly: () => { if (checkStillOwner()) scheduleBroadcastStage(); },
      onMirrorChange: () => { if (checkStillOwner()) desktopPetSync?.sync('mirror'); },
    });
    walTimer = startDaemonMaintenanceLoop({
      db, env, baseDir, settings, updateService, diagnostics, isClosing: () => closing,
      onRestartForUpgrade: () => { void close().finally(() => process.exit(75)); },
    });
  }
  if (settings.getConfig().desktopPet.enabled) desktopPetSync.sync('settings');
  diagnostics.record('info', 'daemon', 'DAEMON_READY', `Sidecar listening on 127.0.0.1:${serverInfo.port}`);
  return { server, info: serverInfo, db, settings, packs, rulesEngine, rpcRegistry, hookReceiver, toolExecutor, audioBridge, diagnostics, buildSnapshot, broadcastDiff, close };
}
