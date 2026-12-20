import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { OasisConfig, OasisPaths } from '@agy-oasis/protocol';
import type { OasisDb, PackManager, SettingsStore } from '@agy-oasis/store';
import { type PowerServices } from '@agy-oasis/power-services';
import { TargetManager, type RpcRegistry } from '@agy-oasis/host-bridge';
import {
  computeSparklineSeries,
  readConversationOverview,
  readGitWorkspaceState,
  type FocusChronometer,
  type OfficialQuotaService,
  type SafetyMonitor,
  type TelemetryAggregator,
} from '@agy-oasis/telemetry';
import { buildConversations } from './rpc/session-metrics.js';
import { isSessionActive } from './session-state.js';
import { loadThemeCss } from '@agy-oasis/theme-engine/node.js';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import type { HookReceiver } from './hook-receiver.js';
import { createWslRelayAdapter } from './power-adapter.js';
import {
  buildStageInjectionSource,
  buildStageSyncExpression,
  buildSwarmInjectionSource,
  type StageSyncPayload,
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
    const poses = packs.readEntityPackDataUris(id);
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
  paths: OasisPaths;
  db: OasisDb;
  settings: SettingsStore;
  packs: PackManager;
  aggregator: TelemetryAggregator;
  quotaService: OfficialQuotaService;
  focusChronometer: FocusChronometer;
  hookReceiver: HookReceiver;
  audioBridge: NativeAudioCompanionBridge;
  getWorkspaceRoots: () => string[];
}

export async function collectStageSyncPayload(
  deps: StagePayloadDeps,
  activeCascadeId?: string | null,
): Promise<StageSyncPayload> {
  const cfg = deps.settings.getConfig();
  const enabled = cfg.telemetry.enabled;
  const convs = buildConversations(deps, cfg.telemetry);
  const activeConv = activeCascadeId === null ? null : activeCascadeId
    ? convs.find((c) => c.conversationId === activeCascadeId) ?? null
    : convs.find((c) => c.isActive) ?? convs[0] ?? null;
  const activeId = enabled ? activeCascadeId === null ? null : activeCascadeId || activeConv?.conversationId || null : null;
  const wsRoot = enabled && (activeConv?.workspacePath || deps.getWorkspaceRoots()[0]);
  const git = wsRoot ? await readGitWorkspaceState(wsRoot).catch(() => null) : null;
  const customCss = resolveActiveCustomCss(cfg.theme, deps.paths);
  const entitySpriteUris = collectEntitySpriteMap(deps.packs, cfg.sensory.activeEntityPackId);

  const sidebarStates: Record<string, { state: 'running' | 'waiting' | 'idle'; createdAt?: number }> = {};
  for (const c of convs.slice(0, 60)) {
    sidebarStates[c.conversationId] = {
      state: c.isWaitingUser ? 'waiting' : c.isActive ? 'running' : 'idle',
      createdAt: c.createdAt || c.updatedAt,
    };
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
      hasError: Boolean(activeConv?.lastError),
      liveToolName: activeConv?.lastToolName ?? null,
      dataDirs: cfg.telemetry.includeCli ? [deps.paths.appDataDir, deps.paths.cliDataDir].filter(Boolean) : [deps.paths.appDataDir],
    });
    const seenIds = new Set(baseOverview.subagents.map((s) => s.id));
    const workerSubs = rawWorkers
      .filter((w) => !seenIds.has(w.workerId))
      .map((w) => ({
        id: w.workerId,
        name: w.label || w.backend,
        status: (w.status === 'running' ? 'running' : w.status === 'failed' ? 'error' : 'done') as 'running' | 'waiting' | 'done' | 'error',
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

  return {
    config: cfg,
    activeConversation: activeConv,
    quota: enabled ? deps.quotaService.getLatest() : null,
    git,
    overview,
    focus: enabled && cfg.telemetry.focusChronometer ? deps.focusChronometer.getJournalStats() : null,
    speedHistory,
    cacheHistory,
    sidebarStates,
    entitySpriteUris,
    externalWorkers,
    customCss,
    isScreenMirrored: deps.audioBridge.isScreenMirrored(),
  };
}

function resolveActiveCustomCss(theme: OasisConfig['theme'], paths: OasisPaths): string {
  const id = theme.customCssThemeId ?? theme.params.customCssThemeId;
  if (!theme.applyToHost || !id) return '';
  const loaded = loadThemeCss(paths.themePacksDir, id);
  return loaded.fallback ? '' : loaded.css;
}

export async function broadcastSwarmTheme(
  targetManager: TargetManager,
  settings: SettingsStore,
  paths: OasisPaths,
): Promise<void> {
  if (targetManager.getHealth().connectedSwarms <= 0) return;
  const cfg = settings.getConfig();
  const customCss = resolveActiveCustomCss(cfg.theme, paths);
  await targetManager.broadcastEvaluate(buildSwarmInjectionSource(cfg, customCss), 'swarm');
}

const stageSyncState = new WeakMap<TargetManager, { busy: boolean; dirty: boolean }>();
export async function dispatchStageSyncToHubs(
  targetManager: TargetManager, deps: StagePayloadDeps, hubActiveCascades: ReadonlyMap<string, string | null>,
): Promise<void> {
  const state = stageSyncState.get(targetManager) ?? { busy: false, dirty: false };
  stageSyncState.set(targetManager, state);
  if (state.busy) { state.dirty = true; return; }
  state.busy = true;
  try { do { state.dirty = false; await dispatchStageSyncOnce(targetManager, deps, hubActiveCascades); } while (state.dirty); }
  finally { state.busy = false; }
}
async function dispatchStageSyncOnce(
  targetManager: TargetManager, deps: StagePayloadDeps, hubActiveCascades: ReadonlyMap<string, string | null>,
): Promise<void> {
  void broadcastSwarmTheme(targetManager, deps.settings, deps.paths).catch(() => {});
  const hubIds = targetManager.getAttachedHubIds();
  if (!hubIds.length) return;
  if (hubActiveCascades.size === 0) {
    const payload = await collectStageSyncPayload(deps);
    await targetManager.broadcastEvaluate(buildStageSyncExpression(payload), 'hub');
    return;
  }
  const byCascade = new Map<string | null | undefined, string[]>();
  for (const id of hubIds) {
    const cid = hubActiveCascades.has(id) ? hubActiveCascades.get(id) : undefined;
    const list = byCascade.get(cid) ?? [];
    list.push(id);
    byCascade.set(cid, list);
  }
  await Promise.allSettled(
    [...byCascade.entries()].map(async ([cid, ids]) => {
      const expr = buildStageSyncExpression(await collectStageSyncPayload(deps, cid));
      await Promise.allSettled(ids.map((id) => targetManager.evaluateTarget(id, expr)));
    }),
  );
}

export interface BackgroundLoopDeps {
  settings: SettingsStore;
  power?: PowerServices;
  aggregator: TelemetryAggregator;
  focusChronometer: FocusChronometer;
  quotaService: OfficialQuotaService;
  safetyMonitor: SafetyMonitor;
  audioBridge: NativeAudioCompanionBridge;
  diagnostics?: DiagnosticsRing;
  onTick: () => void;
  onStageOnly: () => void;
}

export function startDaemonBackgroundLoops(deps: BackgroundLoopDeps): ReturnType<typeof setInterval> {
  let lastMirrored = deps.audioBridge.isScreenMirrored();
  let lastAutoSwitchAtMs = 0;
  if (deps.audioBridge.isAvailable()) {
    void deps.audioBridge
      .probe()
      .then((p) => {
        if (p.ok && p.soundBankAvailable && !deps.settings.getConfig().sensory.nativeAudioBridge) {
          deps.settings.updateConfig({ sensory: { nativeAudioBridge: true } });
          deps.audioBridge.setEnabled(true);
        }
        lastMirrored = deps.audioBridge.isScreenMirrored();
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
    if (refreshQuota) void deps.quotaService
      .refreshIfNeeded()
      .then((snap) => {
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
    if (telemetry.enabled && telemetry.trackSafetyLogs) void deps.safetyMonitor.readStats().catch(() => {});
    if (deps.audioBridge.isAvailable() && deps.settings.getConfig().sensory.autoMuteOnMirror) {
      void deps.audioBridge
        .queryScreenMirrorStatus()
        .then(() => {
          const mirrored = deps.audioBridge.isScreenMirrored();
          if (mirrored !== lastMirrored) {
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
  baseDir: string;
  paths: OasisPaths;
  rpcRegistry: RpcRegistry;
  power: PowerServices;
  settings: SettingsStore;
  diagnostics?: DiagnosticsRing;
  onHubAttached?: () => void;
  onTargetDetached?: (targetId: string) => void;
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
