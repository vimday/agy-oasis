import { isDeepStrictEqual } from 'node:util';
import { basename, dirname, join, resolve } from 'node:path';
import type { OasisConfig, OasisPaths } from '@agy-oasis/protocol';
import type { OasisDb, PackManager, SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import { TargetManager, type RpcRegistry } from '@agy-oasis/host-bridge';
import {
  computeSparklineSeries, readConversationOverview, readConversationSummaries, readGitWorkspaceState,
  type FocusChronometer, type OfficialQuotaService, type TelemetryAggregator,
} from '@agy-oasis/telemetry';
import { listCustomCssThemeIds, loadThemeCss, themeCssFileStamp } from '@agy-oasis/theme-engine/node.js';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import type { HookReceiver } from './hook-receiver.js';
import type { MarketBridge } from './market-bridge.js';
import { isDesktopPetCharacterId, loadDesktopPetArtUris, loadDesktopPetCharPoseUris } from './pet-assets.js';
import { resolvePluginDir } from './plugin-location.js';
import { createWslRelayAdapter } from './power-adapter.js';
import { buildConversations } from './rpc/session-metrics.js';
import { resolveSessionLiveSpeed, type SessionLiveSpeed } from './session-speed.js';
import { isSessionActive, liveChildStates, sessionDataDirs, sessionVisible, workerStatus } from './session-state.js';
import { beginStageGitBatch } from './stage-git.js';
import {
  buildStageInjectionSource, buildStageSyncExpression, buildSwarmInjectionSource, type StageSyncPayload,
} from './stage-injector.js';
import { readMtimeCachedFile } from './studio-asset-server.js';

const spriteMapByPackManager = new WeakMap<PackManager, { stamp: string; map: Record<string, Record<string, string>> | null }>();
const activeCustomCssCache = new Map<string, { stamp: string; css: string }>();
const lastSwarmThemeByTm = new WeakMap<TargetManager, string>();
const baseDirByTm = new WeakMap<TargetManager, string>();
const sentVectorPoseByTm = new WeakMap<TargetManager, Map<string, string>>();
const lastStageExprByTm = new WeakMap<TargetManager, Map<string, string>>();
const hubReloadEpochByTm = new WeakMap<TargetManager, Map<string, number>>();
function getTmMap<V>(wm: WeakMap<TargetManager, Map<string, V>>, tm: TargetManager): Map<string, V> {
  let map = wm.get(tm);
  if (!map) { map = new Map(); wm.set(tm, map); }
  return map;
}
const getEpochMap = (tm: TargetManager) => getTmMap(hubReloadEpochByTm, tm);
const getSentPoseMap = (tm: TargetManager) => getTmMap(sentVectorPoseByTm, tm);
const getLastExprMap = (tm: TargetManager) => getTmMap(lastStageExprByTm, tm);

function loadActiveVectorPoses(cfg: OasisConfig, baseDir: string | undefined, paths: OasisPaths): Readonly<Record<string, Readonly<Record<string, string>>>> | null {
  if (!baseDir) return null;
  const packId = cfg.sensory.activeEntityPackId ?? '';
  if (!packId.startsWith('vector:')) return null;
  const ch = packId.slice(7);
  if (!isDesktopPetCharacterId(ch)) return null;
  const poses = loadDesktopPetCharPoseUris(ch, baseDir, paths, false);
  return Object.keys(poses).length ? { [ch]: poses } : null;
}

type SyncJob = () => Promise<void>;
const stageSyncState = new WeakMap<TargetManager, { next?: SyncJob }>();

export function resolveActiveCustomCss(theme: OasisConfig['theme'], paths: OasisPaths): string {
  const id = theme.customCssThemeId ?? theme.params.customCssThemeId;
  if (!theme.applyToHost || !id) return '';
  const ids = listCustomCssThemeIds(paths.themePacksDir);
  if (!ids.includes(id)) return '';
  const cacheKey = `${paths.themePacksDir}\0${id}`;
  const stamp = themeCssFileStamp(paths.themePacksDir, id);
  const cached = activeCustomCssCache.get(cacheKey);
  if (cached && cached.stamp === stamp) return cached.css;
  const loaded = loadThemeCss(paths.themePacksDir, id);
  const css = loaded.fallback ? '' : loaded.css;
  if (activeCustomCssCache.size >= 64) {
    const oldest = activeCustomCssCache.keys().next().value;
    if (oldest !== undefined) activeCustomCssCache.delete(oldest);
  }
  activeCustomCssCache.set(cacheKey, { stamp, css });
  return css;
}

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
  const cached = spriteMapByPackManager.get(packs);
  if (cached && cached.stamp === stamp) return cached.map;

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
  spriteMapByPackManager.set(packs, { stamp, map });
  return map;
}

export interface StagePayloadDeps {
  paths: OasisPaths; db: OasisDb; settings: SettingsStore; packs: PackManager;
  aggregator: TelemetryAggregator; quotaService: OfficialQuotaService; marketBridge?: MarketBridge;
  focusChronometer: FocusChronometer; hookReceiver: HookReceiver; audioBridge: NativeAudioCompanionBridge;
  getWorkspaceRoots: () => string[];
  getHostSystemMode?: () => 'dark' | 'light';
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
  const resolveConv = (cid: string): (typeof convs)[number] | null => {
    const direct = convs.find((c) => c.conversationId === cid);
    if (direct) return direct;
    if (!deps.aggregator.isSubagent(cid)) return null;
    const subWs = deps.aggregator.listConversations({ includeSubagents: true }).find((s) => s.conversationId === cid)?.workspacePath;
    return (subWs ? convs.find((c) => c.workspacePath === subWs) : undefined) ?? convs.find((c) => c.isActive) ?? convs[0] ?? null;
  };
  const activeConv = activeCascadeId === null ? null : activeCascadeId
    ? resolveConv(activeCascadeId)
    : convs.find((c) => c.isActive) ?? convs[0] ?? null;
  const activeId = enabled ? activeCascadeId === null ? null : activeConv?.conversationId || activeCascadeId || null : null;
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

  let overview: unknown = null, liveSpeed: SessionLiveSpeed | null = null;
  const dataDirs = activeId ? sessionDataDirs(deps.paths, deps.aggregator, cfg.telemetry) : [];
  const liveSessions = activeId ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : [];
  let overviewSubagents: ReturnType<typeof readConversationOverview>['subagents'] = [];
  if (activeId) {
    const baseOverview = readConversationOverview(deps.paths.appDataDir, activeId, {
      isRunning: Boolean(activeConv && isSessionActive(activeConv.orbMode) && activeConv.orbMode !== 'breathing'),
      isWaitingUser: activeConv?.orbMode === 'breathing', hasError: activeConv?.orbMode === 'error',
      liveToolName: activeConv?.lastToolName ?? null, liveChildren: liveChildStates(liveSessions), dataDirs,
    });
    overviewSubagents = baseOverview.subagents;
    const seenIds = new Set(baseOverview.subagents.map((s) => s.id));
    const workerSubs = rawWorkers.filter((w) => !seenIds.has(w.workerId))
      .map((w) => ({ id: w.workerId, name: w.label || w.backend, status: workerStatus(w.status), tokens: 0 }));
    overview = { ...baseOverview, subagents: [...baseOverview.subagents, ...workerSubs] };
  }

  // A new session has no history yet. Never fill its charts with another conversation's data.
  const { speedHistory, cacheHistory } = activeId
    ? computeSparklineSeries(deps.db.queryRequestEvents({
        conversationId: activeId, limit: 96, order: 'desc', endMs: Date.now(),
        includeCli: cfg.telemetry.includeCli, includeAcp: cfg.telemetry.includeAcp,
      }), { limit: 24 })
    : { speedHistory: [], cacheHistory: [] };
  if (activeId) liveSpeed = resolveSessionLiveSpeed({
    activeId, activeConv, parentLatestTps: speedHistory[speedHistory.length - 1] ?? 0, overviewSubagents,
    summaries: readConversationSummaries(dataDirs), liveSessions,
    aggregated: deps.aggregator.listConversations({ includeSubagents: true }).filter((c) => sessionVisible(c.source, cfg.telemetry)),
  });

  const payload: StageSyncPayload = {
    config: cfg, activeConversation: activeConv,
    quota: enabled ? deps.quotaService.getLatest() : null,
    market: enabled && cfg.telemetry.marketTickerEnabled ? deps.marketBridge?.getLatest(cfg.telemetry) ?? null : null,
    overview, focus: enabled && cfg.telemetry.focusChronometer ? deps.focusChronometer.getJournalStats() : null,
    speedHistory, cacheHistory, liveSpeed, sidebarStates, entitySpriteUris, externalWorkers, customCss,
    isScreenMirrored: cfg.sensory.autoMuteOnMirror && deps.audioBridge.isScreenMirrored(),
  };
  return { payload, wsRoot };
}

export async function broadcastSwarmTheme(
  targetManager: TargetManager,
  settings: SettingsStore,
  paths: OasisPaths,
  configOverride?: OasisConfig,
  systemMode: 'dark' | 'light' = 'dark',
): Promise<void> {
  const connected = targetManager.getHealth().connectedSwarms;
  if (connected <= 0) return;
  const cfg = configOverride ?? settings.getConfig();
  const customCss = resolveActiveCustomCss(cfg.theme, paths);
  const key = `${connected}|${systemMode}|${JSON.stringify(cfg.theme)}|${customCss}`;
  if (lastSwarmThemeByTm.get(targetManager) === key) return;
  await targetManager.broadcastEvaluate(buildSwarmInjectionSource(cfg, customCss, systemMode), 'swarm');
  lastSwarmThemeByTm.set(targetManager, key);
}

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
  const cfg = deps.settings.getConfig();
  const sysMode = deps.getHostSystemMode?.() ?? 'dark';
  void broadcastSwarmTheme(targetManager, deps.settings, deps.paths, cfg, sysMode).catch(() => {});
  const hubIds = targetManager.getAttachedHubIds();
  const git = beginStageGitBatch(targetManager, deps.settings, hubActiveCascades);
  if (!hubIds.length) return;
  const convs = buildConversations(deps, cfg.telemetry);
  const byCascade = new Map<string | null | undefined, string[]>();
  for (const id of hubIds) {
    const cid = hubActiveCascades.get(id);
    const list = byCascade.get(cid) ?? [];
    list.push(id);
    byCascade.set(cid, list);
  }
  const sentPoseMap = getSentPoseMap(targetManager), lastExprMap = getLastExprMap(targetManager), epochMap = getEpochMap(targetManager);
  const vecChar = cfg.sensory.activeEntityPackId?.startsWith('vector:') ? cfg.sensory.activeEntityPackId.slice(7) : '';
  const validVecChar = vecChar && isDesktopPetCharacterId(vecChar) ? vecChar : '';
  if (!validVecChar) sentPoseMap.clear();
  const needsPoses = Boolean(validVecChar && hubIds.some((id) => sentPoseMap.get(id) !== validVecChar));
  const vectorPoses = needsPoses ? loadActiveVectorPoses(cfg, baseDirByTm.get(targetManager), deps.paths) : null;
  const liveHubSet = new Set(hubIds);
  for (const k of lastExprMap.keys()) if (!liveHubSet.has(k)) lastExprMap.delete(k);
  for (const k of sentPoseMap.keys()) if (!liveHubSet.has(k)) sentPoseMap.delete(k);
  await Promise.allSettled([...byCascade.entries()].map(async ([cid, ids]) => {
    const { payload, wsRoot } = projectStage(deps, cfg, convs, cid);
    payload.git = wsRoot ? git(wsRoot, ids, cid) : null;
    const groupNeedsPoses = Boolean(vectorPoses && ids.some((id) => sentPoseMap.get(id) !== validVecChar));
    if (groupNeedsPoses && vectorPoses) payload.desktopPetPoses = vectorPoses;
    const expr = buildStageSyncExpression(payload);
    const staleIds = groupNeedsPoses ? ids : ids.filter((id) => lastExprMap.get(id) !== expr);
    if (!staleIds.length) return;
    const epochsBefore = new Map(staleIds.map((id) => [id, epochMap.get(id) ?? 0]));
    if (!groupNeedsPoses && byCascade.size === 1 && ids.length > 1 && staleIds.length === ids.length) {
      const okIds = await targetManager.broadcastEvaluate(expr, 'hub');
      if (Array.isArray(okIds)) {
        for (const id of okIds) if ((epochMap.get(id) ?? 0) === epochsBefore.get(id)) lastExprMap.set(id, expr);
      }
      return;
    }
    const results = await Promise.allSettled(staleIds.map((id) => targetManager.evaluateTarget(id, expr)));
    for (let i = 0; i < staleIds.length; i++) {
      const id = staleIds[i]!, r = results[i];
      if (r && r.status === 'fulfilled' && r.value !== false && r.value !== null && (epochMap.get(id) ?? 0) === epochsBefore.get(id)) {
        lastExprMap.set(id, expr);
        if (groupNeedsPoses && validVecChar) sentPoseMap.set(id, validVecChar);
      }
    }
  }));
}

export function createCdpTargetManager(opts: {
  baseDir: string; paths: OasisPaths; rpcRegistry: RpcRegistry; power: PowerServices; settings: SettingsStore;
  diagnostics?: DiagnosticsRing; onHubAttached?: () => void; onTargetDetached?: (targetId: string) => void;
  getHostSystemMode?: () => 'dark' | 'light'; getInitialPayload?: () => Partial<StageSyncPayload>;
}): TargetManager {
  const stageCandidates = [
    join(opts.baseDir, '../../dist/stage-ui.js'),
    join(opts.baseDir, '../../../dist/plugin/dist/stage-ui.js'),
  ];
  const tm: TargetManager = new TargetManager({
    rpcRegistry: opts.rpcRegistry,
    wslRelay: createWslRelayAdapter(opts.power),
    buildHubInjectionSource: ({ target }): string => {
      const cfg = opts.settings.getConfig();
      opts.diagnostics?.setStageYielded(target.id, false);
      const desktopPetPoses = loadActiveVectorPoses(cfg, opts.baseDir, opts.paths);
      const sentMap = getSentPoseMap(tm), epMap = getEpochMap(tm);
      epMap.set(target.id, (epMap.get(target.id) ?? 0) + 1);
      lastStageExprByTm.get(tm)?.delete(target.id);
      if (desktopPetPoses) sentMap.set(target.id, Object.keys(desktopPetPoses)[0]!);
      else sentMap.delete(target.id);
      const initial = cfg.telemetry.enabled ? (opts.getInitialPayload?.() ?? {}) : {};
      const fromBase = resolve(opts.baseDir, '../..'), fallbackDir = resolvePluginDir();
      const pluginDirName = basename(dirname(fromBase)).toLowerCase() === 'plugins' ? basename(fromBase)
        : basename(dirname(fallbackDir)).toLowerCase() === 'plugins' ? basename(fallbackDir) : 'agy-oasis';
      return buildStageInjectionSource(readMtimeCachedFile(stageCandidates).content, {
        ...initial, config: cfg, desktopPetArt: loadDesktopPetArtUris(opts.baseDir, opts.paths),
        ...(desktopPetPoses ? { desktopPetPoses } : {}),
      }, tm.getStageToken(), pluginDirName || 'agy-oasis');
    },
    buildSwarmInjectionSource: () => {
      const cfg = opts.settings.getConfig();
      const css = resolveActiveCustomCss(cfg.theme, opts.paths);
      return buildSwarmInjectionSource(cfg, css, opts.getHostSystemMode?.() ?? 'dark');
    },
    onDiagnostic: opts.diagnostics
      ? (evt) => opts.diagnostics!.record(evt.level, 'cdp', evt.code, evt.message, { meta: evt.meta })
      : undefined,
    onTargetAttached: (entry) => { if (entry.kind === 'hub') opts.onHubAttached?.(); },
    onTargetDetached: (id) => {
      sentVectorPoseByTm.get(tm)?.delete(id);
      lastStageExprByTm.get(tm)?.delete(id);
      hubReloadEpochByTm.get(tm)?.delete(id);
      opts.onTargetDetached?.(id);
    },
  });
  baseDirByTm.set(tm, opts.baseDir);
  tm.start();
  return tm;
}
