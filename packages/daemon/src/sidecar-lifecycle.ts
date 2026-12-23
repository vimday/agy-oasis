import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import type { OasisConfig, OasisPaths } from '@agy-oasis/protocol';
import type { OasisDb, PackManager, SettingsStore } from '@agy-oasis/store';
import { type PowerServices } from '@agy-oasis/power-services';
import { TargetManager, type RpcRegistry } from '@agy-oasis/host-bridge';
import {
  computeSparklineSeries, readConversationOverview, readGitWorkspaceState,
  type ExchangeRateCache, type FocusChronometer, type OfficialQuotaService, type SafetyMonitor, type TelemetryAggregator,
} from '@agy-oasis/telemetry';
import { beginStageGitBatch } from './stage-git.js';
import { buildConversations } from './rpc/session-metrics.js';
import { isSessionActive, liveChildStates, sessionDataDirs, workerStatus } from './session-state.js';
import { loadThemeCss } from '@agy-oasis/theme-engine/node.js';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import type { HookReceiver } from './hook-receiver.js';
import type { MarketBridge } from './market-bridge.js';
import { createWslRelayAdapter } from './power-adapter.js';
import {
  buildStageInjectionSource, buildStageSyncExpression, buildSwarmInjectionSource, type StageSyncPayload,
} from './stage-injector.js';
import { readMtimeCachedFile } from './studio-asset-server.js';

export function readOptionalFile(candidates: Array<string | undefined>): string {
  return readMtimeCachedFile(candidates).content;
}

export { openNativeOasisPage, type OpenStudioResult } from './open-studio.js';
export { readMtimeCachedFile, servePublicStudioAsset } from './studio-asset-server.js';

let spriteMapCache: { stamp: string; map: Record<string, Record<string, string>> | null } | null = null;

function collectEntitySpriteMap(
  packs: PackManager,
  activePackId: string | null,
): Record<string, Record<string, string>> | null {
  const summaries = packs.listSummaries('entity').filter((p) => p.valid && packs.isPackEnabled(p.id));
  const selectedIds = new Set<string>();
  if (activePackId && summaries.some((p) => p.id === activePackId)) selectedIds.add(activePackId);
  for (const p of summaries) {
    if (p.id.startsWith('prismpet-')) selectedIds.add(p.id);
  }
  if (!selectedIds.size) return null;

  const stamp = [...selectedIds]
    .sort()
    .map((id) => `${id}:${summaries.find((s) => s.id === id)?.mtimeMs ?? 0}`)
    .join('|');
  if (spriteMapCache && spriteMapCache.stamp === stamp) return spriteMapCache.map;

  const out: Record<string, Record<string, string>> = {};
  for (const id of selectedIds) {
    const poses = packs.readEntityPackDataUris(id, { skipReload: true });
    if (!poses.idle) continue;
    const speciesKey = id.startsWith('prismpet-') ? id.slice('prismpet-'.length) : id;
    out[speciesKey] = poses;
    if (id === activePackId && !id.startsWith('prismpet-') && !out.nyx) {
      out.nyx = poses;
    }
  }
  const map = Object.keys(out).length ? out : null;
  spriteMapCache = { stamp, map };
  return map;
}

export interface StagePayloadDeps {
  paths: OasisPaths; db: OasisDb; settings: SettingsStore; packs: PackManager;
  aggregator: TelemetryAggregator; quotaService: OfficialQuotaService; marketBridge?: MarketBridge;
  focusChronometer: FocusChronometer; hookReceiver: HookReceiver; audioBridge: NativeAudioCompanionBridge;
  getWorkspaceRoots: () => string[];
}

export async function collectStageSyncPayload(
  deps: StagePayloadDeps,
  activeCascadeId?: string | null,
): Promise<StageSyncPayload> {
  const cfg = deps.settings.getConfig();
  const project = (config: OasisConfig) => projectStage(deps, config, buildConversations(deps, config.telemetry), activeCascadeId);
  const frame = project(cfg);
  const git = frame.wsRoot ? await readGitWorkspaceState(frame.wsRoot).catch(() => null) : null;
  const latest = frame.wsRoot ? deps.settings.getConfig() : cfg;
  const current = isDeepStrictEqual(cfg, latest) ? frame : project(latest);
  return { ...current.payload, git: frame.wsRoot === current.wsRoot ? git : null };
}

function projectStage(
  deps: StagePayloadDeps, cfg: OasisConfig, convs: ReturnType<typeof buildConversations>, activeCascadeId?: string | null,
) {
  const enabled = cfg.telemetry.enabled;
  const activeConv = activeCascadeId === null ? null : activeCascadeId
    ? convs.find((c) => c.conversationId === activeCascadeId) ?? null
    : convs.find((c) => c.isActive) ?? convs[0] ?? null;
  const activeId = enabled ? activeCascadeId === null ? null : activeCascadeId || activeConv?.conversationId || null : null;
  const wsRoot = enabled && (activeConv?.workspacePath || deps.getWorkspaceRoots()[0]);
  const customCss = resolveActiveCustomCss(cfg.theme, deps.paths);
  const entitySpriteUris = collectEntitySpriteMap(deps.packs, cfg.sensory.activeEntityPackId);

  const sidebarStates: Record<string, { state: 'running' | 'waiting' | 'idle'; createdAt?: number; updatedAt?: number }> = {};
  const appConvs = convs.filter((c) => c.source === 'app');
  const seenSb = new Set<string>();
  for (const c of [...appConvs.filter((x) => x.isActive || x.isWaitingUser), ...appConvs]) {
    if (seenSb.has(c.conversationId)) continue;
    if (seenSb.size >= 80 && !c.isActive && !c.isWaitingUser) break;
    seenSb.add(c.conversationId);
    sidebarStates[c.conversationId] = { state: c.isWaitingUser ? 'waiting' : c.isActive ? 'running' : 'idle', createdAt: c.createdAt || c.updatedAt, updatedAt: c.updatedAt };
  }
  const rawWorkers = activeId ? deps.db.listExternalWorkers(activeId) : [];
  const externalWorkers = rawWorkers.map((w) => ({
    id: w.workerId,
    backend: w.backend,
    status: w.status,
    label: w.label || undefined,
    prompt: typeof w.meta?.prompt === 'string' ? w.meta.prompt : undefined,
  }));

  let overview: unknown = null;
  if (activeId) {
    const baseOverview = readConversationOverview(deps.paths.appDataDir, activeId, {
      isRunning: Boolean(activeConv && isSessionActive(activeConv.orbMode) && activeConv.orbMode !== 'breathing'),
      isWaitingUser: activeConv?.orbMode === 'breathing',
      hasError: activeConv?.orbMode === 'error',
      liveToolName: activeConv?.lastToolName ?? null,
      liveChildren: liveChildStates(deps.hookReceiver.getLiveSessions(cfg.telemetry)),
      dataDirs: sessionDataDirs(deps.paths, deps.aggregator, cfg.telemetry),
    });
    const seenIds = new Set(baseOverview.subagents.map((s) => s.id));
    const workerSubs = rawWorkers
      .filter((w) => !seenIds.has(w.workerId))
      .map((w) => ({
        id: w.workerId,
        name: w.label || w.backend,
        status: workerStatus(w.status),
        tokens: 0,
      }));
    overview = { ...baseOverview, subagents: [...baseOverview.subagents, ...workerSubs] };
  }

  // A new session has no history yet. Never fill its charts with another conversation's data.
  const { speedHistory, cacheHistory } = activeId
    ? computeSparklineSeries(deps.db.queryRequestEvents({
        conversationId: activeId, limit: 96, order: 'desc', endMs: Date.now(),
        includeCli: cfg.telemetry.includeCli, includeAcp: cfg.telemetry.includeAcp,
      }), { limit: 24 })
    : { speedHistory: [], cacheHistory: [] };

  const payload: StageSyncPayload = {
    config: cfg,
    activeConversation: activeConv,
    quota: enabled ? deps.quotaService.getLatest() : null,
    market: enabled && cfg.telemetry.marketTickerEnabled ? deps.marketBridge?.getLatest() ?? null : null,
    overview,
    focus: enabled && cfg.telemetry.focusChronometer ? deps.focusChronometer.getJournalStats() : null,
    speedHistory,
    cacheHistory,
    sidebarStates,
    entitySpriteUris,
    externalWorkers,
    customCss,
    isScreenMirrored: cfg.sensory.autoMuteOnMirror && deps.audioBridge.isScreenMirrored(),
  };
  return { payload, wsRoot };
}

function resolveActiveCustomCss(theme: OasisConfig['theme'], paths: OasisPaths): string {
  const id = theme.customCssThemeId ?? theme.params.customCssThemeId;
  if (!theme.applyToHost || !id) return '';
  const loaded = loadThemeCss(paths.themePacksDir, id);
  return loaded.fallback ? '' : loaded.css;
}

const lastSwarmThemeByTm = new WeakMap<TargetManager, string>();

export async function broadcastSwarmTheme(
  targetManager: TargetManager,
  settings: SettingsStore,
  paths: OasisPaths,
): Promise<void> {
  const connected = targetManager.getHealth().connectedSwarms;
  if (connected <= 0) return;
  const cfg = settings.getConfig();
  const customCss = resolveActiveCustomCss(cfg.theme, paths);
  const key = `${connected}|${JSON.stringify(cfg.theme)}|${customCss}`;
  if (lastSwarmThemeByTm.get(targetManager) === key) return;
  lastSwarmThemeByTm.set(targetManager, key);
  await targetManager.broadcastEvaluate(buildSwarmInjectionSource(cfg, customCss), 'swarm');
}

type SyncJob = () => Promise<void>;
const stageSyncState = new WeakMap<TargetManager, { next?: SyncJob }>();
export async function dispatchStageSyncToHubs(
  targetManager: TargetManager, deps: StagePayloadDeps, hubActiveCascades: ReadonlyMap<string, string | null>,
): Promise<void> {
  const job = () => dispatchStageSyncOnce(targetManager, deps, hubActiveCascades);
  const pending = stageSyncState.get(targetManager);
  if (pending) { pending.next = job; return; }
  const state: { next?: SyncJob } = { next: job };
  stageSyncState.set(targetManager, state);
  try {
    while (state.next) {
      const run = state.next;
      state.next = undefined;
      await run();
    }
  } finally { stageSyncState.delete(targetManager); }
}
async function dispatchStageSyncOnce(
  targetManager: TargetManager, deps: StagePayloadDeps, hubActiveCascades: ReadonlyMap<string, string | null>,
): Promise<void> {
  void broadcastSwarmTheme(targetManager, deps.settings, deps.paths).catch(() => {});
  const hubIds = targetManager.getAttachedHubIds();
  const git = beginStageGitBatch(targetManager, deps.settings, hubActiveCascades);
  if (!hubIds.length) return;
  const cfg = deps.settings.getConfig();
  const convs = buildConversations(deps, cfg.telemetry);
  const byCascade = new Map<string | null | undefined, string[]>();
  for (const id of hubIds) {
    const cid = hubActiveCascades.get(id);
    const list = byCascade.get(cid) ?? [];
    list.push(id);
    byCascade.set(cid, list);
  }
  await Promise.allSettled([...byCascade.entries()].map(async ([cid, ids]) => {
    const { payload, wsRoot } = projectStage(deps, cfg, convs, cid);
    payload.git = wsRoot ? git(wsRoot, ids, cid) : null;
    const expr = buildStageSyncExpression(payload);
    if (!hubActiveCascades.size) return targetManager.broadcastEvaluate(expr, 'hub');
    await Promise.allSettled(ids.map((id) => targetManager.evaluateTarget(id, expr)));
  }));
}

export interface BackgroundLoopDeps {
  settings: SettingsStore; power?: PowerServices; aggregator: TelemetryAggregator;
  focusChronometer: FocusChronometer; quotaService: OfficialQuotaService; fxCache?: ExchangeRateCache;
  marketBridge?: MarketBridge; safetyMonitor: SafetyMonitor; audioBridge: NativeAudioCompanionBridge;
  diagnostics?: DiagnosticsRing; onTick: () => void; onStageOnly: () => void; onUsageSync?: () => void; isClosing?: () => boolean;
}

export function startDaemonBackgroundLoops(deps: BackgroundLoopDeps): ReturnType<typeof setInterval> {
  let lastMirrored = deps.audioBridge.isScreenMirrored();
  let lastAutoSwitchAtMs = 0, lastUsageSyncAtMs = 0;
  if (deps.audioBridge.isAvailable()) {
    void deps.audioBridge
      .probe()
      .then((p) => {
        if (deps.isClosing?.() || !p.ok) return;
        // The voice picker opts into native audio. Probing only updates availability.
        lastMirrored = deps.audioBridge.isScreenMirrored();
        deps.onTick();
      })
      .catch((err) => {
        deps.diagnostics?.record('warn', 'audio', 'AUDIO_PROBE_ERROR', err instanceof Error ? err.message : String(err));
      });
  }
  const timer = setInterval(() => {
    const { telemetry, accounts } = deps.settings.getConfig();
    if (telemetry.enabled) {
      try {
        deps.aggregator.scanIncremental({ sources: telemetry });
        if (telemetry.focusChronometer) deps.focusChronometer.seedFromDatabase(telemetry);
      } catch (err) {
        deps.diagnostics?.record('warn', 'daemon', 'TELEMETRY_SCAN_ERROR', err instanceof Error ? err.message : String(err));
      }
    }
    const refreshQuota = telemetry.enabled || accounts.autoSwitchEnabled;
    const previousQuotaTime = refreshQuota ? deps.quotaService.getLatest()?.fetchedAt : undefined;
    if (refreshQuota) void deps.quotaService.refreshIfNeeded()
      .then((snap) => {
        if (deps.isClosing?.()) return;
        if (snap?.fetchedAt !== previousQuotaTime) deps.onTick();
        const acctCfg = deps.settings.getConfig().accounts;
        const frac = snap?.primary5h?.remainingFraction;
        if (
          deps.power &&
          acctCfg.autoSwitchEnabled &&
          typeof frac === 'number' &&
          frac * 100 <= acctCfg.autoSwitchThresholdPct
        ) {
          const repo = deps.power.getAccountRepository('local');
          const cand = repo.chooseAutoSwitchCandidate('', {
            cooldownMs: acctCfg.cooldownSec * 1000,
            lastSwitchAtMs: lastAutoSwitchAtMs,
          });
          if (cand) {
            lastAutoSwitchAtMs = Date.now();
            repo.requestDeferredSwitch(cand.id, 'auto-quota');
            deps.settings.updateConfig({ accounts: { activeAccountId: cand.id } });
            deps.diagnostics?.record('info', 'daemon', 'ACCOUNT_AUTO_SWITCH_QUEUED', `Queued auto-switch to ${cand.alias || cand.email || cand.id} at ${Math.round(frac * 100)}% 5h quota`);
            deps.onTick();
          }
        }
      })
      .catch(() => {});
    if (telemetry.enabled && telemetry.trackSafetyLogs) void deps.safetyMonitor.readStats({ includeCli: telemetry.includeCli }).catch(() => {});
    if (telemetry.enabled && deps.fxCache?.isStale()) void deps.fxCache.refresh().catch(() => {});
    if (telemetry.enabled && telemetry.marketTickerEnabled && deps.marketBridge) {
      const prevMarketAt = deps.marketBridge.getLatest().updatedAt;
      void deps.marketBridge.refreshIfNeeded().then((m) => { if (!deps.isClosing?.() && m.updatedAt !== prevMarketAt) deps.onTick(); }).catch(() => {});
    }
    const syncCfg = deps.settings.getConfig().sync;
    if (deps.onUsageSync && syncCfg.usageSyncEnabled && syncCfg.usageSyncTarget && Date.now() - lastUsageSyncAtMs >= 300_000) {
      lastUsageSyncAtMs = Date.now(); try { deps.onUsageSync(); } catch {}
    }
    if (deps.audioBridge.isAvailable() && deps.settings.getConfig().sensory.autoMuteOnMirror) {
      void deps.audioBridge
        .queryScreenMirrorStatus()
        .then(() => {
          const mirrored = deps.audioBridge.isScreenMirrored();
          if (mirrored !== lastMirrored && !deps.isClosing?.()) {
            lastMirrored = mirrored;
            deps.onStageOnly();
          }
        })
        .catch((err) => {
          deps.diagnostics?.record('warn', 'audio', 'MIRROR_CHECK_ERROR', err instanceof Error ? err.message : String(err));
        });
    }
    deps.onTick();
  }, 15_000);
  timer.unref?.();
  return timer;
}

export function createCdpTargetManager(opts: {
  baseDir: string; paths: OasisPaths; rpcRegistry: RpcRegistry; power: PowerServices; settings: SettingsStore;
  diagnostics?: DiagnosticsRing; onHubAttached?: () => void; onTargetDetached?: (targetId: string) => void;
}): TargetManager {
  const stageCandidates = [
    join(opts.baseDir, '../../dist/stage-ui.js'),
    join(opts.baseDir, '../../../dist/plugin/dist/stage-ui.js'),
  ];
  const tm = new TargetManager({
    rpcRegistry: opts.rpcRegistry,
    wslRelay: createWslRelayAdapter(opts.power),
    buildHubInjectionSource: () =>
      buildStageInjectionSource(readMtimeCachedFile(stageCandidates).content, { config: opts.settings.getConfig() }),
    buildSwarmInjectionSource: () => {
      const cfg = opts.settings.getConfig();
      const css = resolveActiveCustomCss(cfg.theme, opts.paths);
      return buildSwarmInjectionSource(cfg, css);
    },
    onDiagnostic: opts.diagnostics
      ? (evt) => opts.diagnostics!.record(evt.level, 'cdp', evt.code, evt.message, { meta: evt.meta })
      : undefined,
    onTargetAttached: (entry) => { if (entry.kind === 'hub') opts.onHubAttached?.(); },
    onTargetDetached: opts.onTargetDetached,
  });
  tm.start();
  return tm;
}
