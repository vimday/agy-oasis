import { existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { OASIS_PROTOCOL_VERSION, type EntityPack, type MarketSnapshot, type OasisConfig, type OasisPaths, type QuotaSnapshot } from '@agy-oasis/protocol';
import { readFileNoFollow, type OasisDb, type PackManager, type RulesEngine, type SettingsStore } from '@agy-oasis/store';
import {
  buildFocusHeatmap, classifyRequestAnomalies, computeFocusStreakDays, dateRange, estimateCost, modelIdentity,
  ExchangeRateCache, summarizeUsageGroups, type FocusChronometer, type TelemetryAggregator,
} from '@agy-oasis/telemetry';
import { doesEnvMatchProxySpec, formatProxyLaunchCommand, type PowerServices } from '@agy-oasis/power-services';
import type { TargetManager } from '@agy-oasis/host-bridge';
import { listCustomCssThemes } from '@agy-oasis/theme-engine/node.js';
import type { AcousticVoice, HostAppearanceState, StudioSnapshot } from '@agy-oasis/studio-ui';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import type { HookReceiver } from './hook-receiver.js';
import { listStudioRules } from './rpc/rules-helper.js';
import { buildStudioSessions, mapOrbState } from './snapshot-sessions.js';
import type { UpdateServiceState } from './update-checker.js';

export interface SnapshotBuilderDeps {
  paths: OasisPaths; db: OasisDb; settings: SettingsStore; packs: PackManager;
  rulesEngine: RulesEngine; hookReceiver: HookReceiver;
  aggregator?: TelemetryAggregator; focusChronometer?: FocusChronometer; fxCache?: ExchangeRateCache;
  power?: PowerServices; audioBridge?: NativeAudioCompanionBridge; env?: NodeJS.ProcessEnv;
  getTargetManager: () => TargetManager | null;
  getQuotaSnapshot?: () => QuotaSnapshot | null; getMarketSnapshot?: () => MarketSnapshot | null;
  getHostAppearance?: () => HostAppearanceState | null; getWorkspaceRoots?: () => string[];
  getProxyPendingRelaunch?: () => boolean; getHasWebdavPassword?: () => boolean; getHasProxyPassword?: () => boolean;
  getUpdateState?: () => UpdateServiceState | null;
  recentOfficeFiles?: readonly string[]; startedAtMs: number; baseDir: string;
}

const TERRARIUM_LABELS = ['Sprouting Moss', 'Fern Alcove', 'Lantern Terrarium', 'Glass Conservatory', 'Radiant Oasis'];
const PREVIEW_MIME: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const previewDataUriCache = new Map<string, { mtimeMs: number; dataUri: string }>();

function resolvePackPreviewDataUri(packs: PackManager, rootDir: string, relPath: string): string | null {
  try {
    const filePath = packs.resolveAssetInRoot(rootDir, relPath);
    if (!filePath) return null;
    const mime = PREVIEW_MIME[extname(filePath).toLowerCase()];
    if (!mime) return null;
    const st = statSync(filePath);
    if (!st.isFile() || st.size <= 0 || st.size > 65_536) return null;
    const cached = previewDataUriCache.get(filePath);
    if (cached && cached.mtimeMs === st.mtimeMs) return cached.dataUri;
    const bytes = readFileNoFollow(filePath, { maxBytes: 65_536 });
    const dataUri = `data:${mime};base64,${bytes.toString('base64')}`;
    if (previewDataUriCache.size >= 64) {
      const oldest = previewDataUriCache.keys().next().value;
      if (oldest) previewDataUriCache.delete(oldest);
    }
    previewDataUriCache.set(filePath, { mtimeMs: st.mtimeMs, dataUri });
    return dataUri;
  } catch { return null; }
}

export function buildDaemonHealth(
  deps: Pick<SnapshotBuilderDeps, 'paths' | 'hookReceiver' | 'getTargetManager' | 'startedAtMs' | 'baseDir' | 'getUpdateState'> & { settings?: SettingsStore },
): StudioSnapshot['health'] {
  const cdpHealth = deps.getTargetManager()?.getHealth();
  let dbSizeKb = 0;
  try { dbSizeKb = Math.round(statSync(deps.paths.dbPath).size / 1024); } catch {}
  const upd = deps.getUpdateState?.();
  return {
    version: OASIS_PROTOCOL_VERSION,
    daemonPid: process.pid,
    uptimeSec: Math.round((Date.now() - deps.startedAtMs) / 1000),
    cdpConnected: Boolean(cdpHealth?.connectedHubs),
    cdpHubs: cdpHealth?.connectedHubs ?? 0,
    scopeMode: cdpHealth?.scopeMode ?? 'degraded-sidecar-only',
    nativeHookAvailable: existsSync(join(deps.baseDir, '../../bin', process.platform === 'win32' ? 'agy-oasis-hook.exe' : 'agy-oasis-hook')),
    dbSizeKb, spoolPending: deps.hookReceiver.getSpoolPendingCount(),
    autoRelaunchHost: Boolean(deps.settings?.getConfig().updates.autoRelaunchHost),
    updateChannel: deps.settings?.getConfig().updates.channel ?? upd?.channel ?? 'stable',
    ...(upd?.updateAvailable && upd.latestVersion ? { updateAvailable: upd.latestVersion } : {}),
    ...(upd ? {
      updateStatus: upd.updateStatus,
      canAutoUpdate: upd.canAutoUpdate,
      releaseUrl: upd.releaseUrl,
      ...(upd.releaseNotes ? { releaseNotes: upd.releaseNotes } : {}),
      ...(upd.updateError ? { updateError: upd.updateError } : {}),
      ...(upd.checkedAt ? { updateCheckedAt: upd.checkedAt } : {}),
    } : {}),
  };
}

export function mapVoice(engine: string): AcousticVoice {
  if (engine === 'off') return 'off';
  if (engine === 'kalimba' || engine === 'tactile' || engine === 'rain') return engine;
  if (engine === 'native-grand') return 'grand';
  return 'felt';
}

// Send a committed mode and its sound/effect settings together without reading usage tables.
export function buildStudioModePatch(
  cfg: OasisConfig, audioBridge?: NativeAudioCompanionBridge,
): Pick<StudioSnapshot, 'scene' | 'muted' | 'voice' | 'sensory'> {
  return {
    scene: cfg.scene,
    muted: cfg.sensory.muted,
    voice: mapVoice(cfg.sensory.acousticEngine),
    sensory: {
      volume: cfg.sensory.volume,
      scale: cfg.sensory.harmonicScale,
      pianoMode: cfg.sensory.pianoMode,
      pianoTypingMode: cfg.sensory.pianoTypingMode,
      pianoMelodyTrack: cfg.sensory.pianoMelodyTrack,
      pianoMelodyLoop: cfg.sensory.pianoMelodyLoop,
      entityMode: cfg.sensory.entityMode,
      instrumentArchetype: cfg.sensory.instrumentArchetype,
      origamiForm: cfg.sensory.origamiForm ?? 'cat',
      activeEntityPackId: cfg.sensory.activeEntityPackId,
      borderBeam: cfg.theme.borderBeamEnabled,
      perimeterRing: cfg.theme.perimeterRingEnabled,
      desktopRelay: cfg.sensory.desktopRelay,
      nativeAudioAvailable: Boolean(audioBridge?.isAvailable() && audioBridge?.isSoundBankAvailable()),
      screenMirrored: Boolean(cfg.sensory.autoMuteOnMirror && audioBridge?.isScreenMirrored()),
    },
  };
}

export function buildStudioThemePatch(
  cfg: OasisConfig,
  paths?: Pick<OasisPaths, 'themePacksDir'>,
): Pick<StudioSnapshot, 'theme'> {
  let customCssThemes = ['default'];
  if (paths) {
    try { customCssThemes = listCustomCssThemes(paths.themePacksDir).map((t) => t.id); } catch {}
  }
  const p = cfg.theme.params;
  return {
    theme: {
      applyToHost: cfg.theme.applyToHost, enabled: cfg.theme.enabled, mode: p.mode, preset: cfg.theme.preset,
      stepDeltaL: p.stepDeltaL, circadianWarmth: p.circadianWarmth, hue: p.accentHue, chroma: p.accentChroma,
      lightness: p.baseL, contrast: p.contrast, surfaceHue: p.surfaceHue, surfaceChroma: p.surfaceChroma,
      warmth: p.warmth, radiusScale: p.radiusScale,
      customCssTheme: cfg.theme.customCssThemeId ?? p.customCssThemeId ?? 'default',
      customCssThemes,
    },
  };
}

function mapAnomalyTag(tag: string): 'cache-drop' | 'model-switch' | 'compaction' | '429-retry' | null {
  if (tag === 'cache_drop') return 'cache-drop';
  if (tag === 'model_switch') return 'model-switch';
  if (tag === 'compaction') return 'compaction';
  if (tag === 'rate_limit' || tag === 'retry_loop') return '429-retry';
  return null;
}

export function buildStudioSnapshot(deps: SnapshotBuilderDeps): StudioSnapshot {
  const cfg = deps.settings.getConfig();
  const { enabled: telemetryEnabled, includeCli, includeAcp } = cfg.telemetry;
  const focusEnabled = telemetryEnabled && cfg.telemetry.focusChronometer;
  const liveSessions = telemetryEnabled ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : [];

  const focusRows = focusEnabled ? deps.db.listFocusDaily() : [];
  const now = new Date();
  const journal = focusEnabled ? deps.focusChronometer?.getJournalStats(undefined, now, focusRows) : undefined;
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayRow = focusRows.find((r) => r.dateKey === todayKey);
  const todayMinutes = journal ? Math.round(journal.activeMinutes) : Math.round((todayRow?.activeSeconds ?? 0) / 60);
  const tierIndexMap: Record<string, number> = { seed: 1, sprout: 2, grove: 3, canopy: 4, sanctuary: 5 };
  const terrariumStage = journal
    ? (tierIndexMap[journal.terrariumTier] ?? 1)
    : Math.min(5, Math.max(1, Math.floor(todayMinutes / 30) + 1));

  const { start, end } = dateRange('today', +now);
  const todayUsage = summarizeUsageGroups(telemetryEnabled ? deps.db.queryUsageGroups(start, end, cfg.telemetry) : []);
  const rawReqs = telemetryEnabled ? deps.db.queryRequestEvents({ limit: 150, order: 'desc', endMs: end, includeCli, includeAcp }) : [];
  const anomalyMap = classifyRequestAnomalies(rawReqs);
  const cdpHealth = deps.getTargetManager()?.getHealth();
  const quotaSnap = telemetryEnabled ? deps.getQuotaSnapshot?.() ?? null : null;
  const metricsList = telemetryEnabled ? deps.aggregator?.toConversationMetricsList() ?? [] : [];
  const allWorkers = telemetryEnabled ? deps.db.listExternalWorkers() : [];
  const recentOfficeFiles = deps.recentOfficeFiles ? [...deps.recentOfficeFiles].slice(0, 12) : [];

  const { primaryMode, sessions } = buildStudioSessions({
    paths: deps.paths,
    liveSessions,
    metricsList,
    allWorkers,
    aggregator: deps.aggregator, includeCli, includeAcp,
  });

  const proxyConfigured = cfg.proxy.mode !== 'direct' && cfg.proxy.mode !== 'system' && Boolean(cfg.proxy.host && cfg.proxy.port);

  return {
    ...buildStudioModePatch(cfg, deps.audioBridge),
    telemetryEnabled, focusEnabled,
    currency: cfg.telemetry.currency,
    fxRates: (deps.fxCache ?? new ExchangeRateCache({ db: deps.db })).getRates(),
    language: cfg.locale.locale,
    translateHostUi: cfg.locale.translateHostUi,
    hudShowCache: cfg.telemetry.hudShowCache !== false,
    hudShowExportMd: Boolean(cfg.telemetry.hudShowExportMd),
    hudShowCompactButton: Boolean(cfg.telemetry.hudShowCompactButton),
    marketTickerEnabled: cfg.telemetry.marketTickerEnabled !== false,
    hudShowMarketTicker: cfg.telemetry.hudShowMarketTicker !== false,
    marketTickerSymbols: [...cfg.telemetry.marketTickerSymbols],
    market: telemetryEnabled && cfg.telemetry.marketTickerEnabled ? deps.getMarketSnapshot?.() ?? { updatedAt: 0, items: [] } : { updatedAt: 0, items: [] },
    activeOrbState: mapOrbState(primaryMode),
    prismpetDefaultDir: null,
    sessions,
    quota: {
      accountLabel:
        (telemetryEnabled && cfg.accounts.activeAccountId) ||
        (quotaSnap?.accountPlan && quotaSnap.accountPlan !== 'unknown' ? quotaSnap.accountPlan : null) ||
        (quotaSnap?.isInformational ? 'Team Plan' : quotaSnap?.groups[0]?.label ? `${quotaSnap.groups[0].label} Plan` : 'unknown'),
      planKind: !quotaSnap || quotaSnap.source === 'unavailable' ? 'unknown' : quotaSnap.isInformational ? 'team' : 'consumer',
      fiveHourRemaining: quotaSnap?.primary5h?.remainingFraction ?? null,
      sevenDayRemaining: quotaSnap?.primary7d?.remainingFraction ?? null,
      sevenDayPaceExpected: quotaSnap?.primary7d?.paceExpectedFraction ?? null,
      buckets:
        quotaSnap?.groups.flatMap((g) =>
          g.buckets.map((b) => ({
            id: b.id,
            group: g.label,
            window: b.window === 'weekly' ? '7d' : b.window,
            remainingFraction: b.remainingFraction,
            resetTime: b.resetTime ?? undefined,
          })),
        ) ?? [],
      updatedAt: quotaSnap?.source === 'unavailable' ? 0 : quotaSnap?.fetchedAt ?? 0,
    },
    todayUsage,
    requests: rawReqs.map((r) => {
      const cost = r.costUsd ?? estimateCost(r);
      return {
        id: r.id, conversationId: r.conversationId, ts: r.timestampMs,
        source: r.source === 'cli' ? 'cli' : r.source === 'app' ? 'app' : 'acp',
        model: r.model || 'unknown', modelId: modelIdentity(r.model).id || 'unknown',
        inputTokens: r.inputTokens, cacheReadTokens: r.cacheReadTokens, outputTokens: r.outputTokens,
        tps: r.tps ?? 0, ttftMs: r.ttftMs ?? 0,
        costUsd: cost ?? 0, costKnown: cost !== null,
        anomalies: [...new Set((anomalyMap.get(r.id) ?? [])
          .map(mapAnomalyTag)
          .filter((t): t is 'cache-drop' | 'model-switch' | 'compaction' | '429-retry' => t !== null))],
      };
    }),
    heatmap: focusRows.length ? buildFocusHeatmap(focusRows, now) : [],
    chronometer: {
      todayMinutes,
      dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes,
      streakDays: journal?.streakDays ?? computeFocusStreakDays(new Map(focusRows.map((r) => [r.dateKey, r])), now),
      terrariumStage,
      terrariumLabel: TERRARIUM_LABELS[terrariumStage - 1] ?? 'Oasis',
      completedTasks: journal?.turnsCompleted ?? todayRow?.turns ?? 0,
    },
    ...buildStudioThemePatch(cfg, deps.paths),
    hostAppearance: deps.getHostAppearance?.() ?? null,
    packs: deps.packs.listLoadedEntries().map(({ summary: p, pack, rootDir }) => {
      let previewAssetUrl: string | undefined;
      let description: string | undefined;
      if (p.kind === 'entity' && pack) {
        const ep = pack as EntityPack;
        description = ep.meta.description;
        const sprite = ep.states?.idle?.sprite ?? Object.values(ep.states ?? {})[0]?.sprite;
        if (sprite) {
          previewAssetUrl =
            resolvePackPreviewDataUri(deps.packs, rootDir, sprite) ??
            `/api/packs/assets/${encodeURIComponent(p.id)}/${sprite}`;
        }
      }
      return {
        id: p.id, kind: p.kind, name: p.name, version: p.version, enabled: deps.packs.isPackEnabled(p.id),
        ...(description ? { description } : {}), ...(previewAssetUrl ? { previewAssetUrl } : {}),
      };
    }),
    rules: listStudioRules(deps.packs),
    accounts: deps.db.listAccountsMeta().map((a) => ({
      id: a.id,
      label: a.alias || a.email || a.id,
      email: a.email,
      scope: a.scope.startsWith('ssh:') || a.scope === 'ssh' ? 'ssh' : 'local',
      active: cfg.accounts.activeAccountId === a.id,
    })),
    accountsAutoSwitch: {
      enabled: cfg.accounts.autoSwitchEnabled,
      thresholdPct: cfg.accounts.autoSwitchThresholdPct,
      cooldownMinutes: Math.max(1, Math.round(cfg.accounts.cooldownSec / 60)),
    },
    proxy: (() => {
      const hostEnvApplied = proxyConfigured && doesEnvMatchProxySpec(deps.env ?? process.env, cfg.proxy);
      const url = proxyConfigured ? `${cfg.proxy.mode}://${cfg.proxy.host}:${cfg.proxy.port}` : '';
      return {
        enabled: proxyConfigured, mode: cfg.proxy.mode, host: cfg.proxy.host, port: cfg.proxy.port,
        username: cfg.proxy.username || undefined, hasPassword: Boolean(deps.getHasProxyPassword?.()),
        url, bypassList: cfg.proxy.bypassList, disableHttp2: cfg.proxy.disableHttp2,
        chromiumArgsEnabled: cfg.proxy.chromiumArgsEnabled, daemonProxyActive: proxyConfigured, hostEnvApplied,
        relaunchCommand: proxyConfigured
          ? formatProxyLaunchCommand({ proxyUrl: url, proxyBypassList: cfg.proxy.bypassList, disableHttp2: cfg.proxy.disableHttp2 })
          : undefined,
        runtimeStatus: !proxyConfigured ? 'direct' : deps.getProxyPendingRelaunch?.() || !hostEnvApplied ? 'pending-relaunch' : 'active',
      };
    })(),
    sync: {
      sshHosts: cfg.sync.sshHosts,
      wslBridgeActive: Boolean(cdpHealth?.usingWslRelay),
      webdavEnabled: cfg.sync.webdavEnabled,
      webdavUrl: cfg.sync.webdavUrl,
      webdavUsername: cfg.sync.webdavUsername,
      hasWebdavPassword: Boolean(deps.getHasWebdavPassword?.()),
      usageSyncEnabled: cfg.sync.usageSyncEnabled,
      usageSyncTarget: cfg.sync.usageSyncTarget,
    },
    ai: {
      defaultProviderId: cfg.ai.defaultProviderId,
      thinkingTranslatorMode: cfg.ai.thinkingTranslatorMode === 'llm' ? 'llm' : 'free',
    },
    aiProviders: cfg.ai.providers.map((p) => ({
      id: p.id,
      name: p.name,
      protocol: p.protocol,
      baseUrl: p.baseUrl,
      defaultModel: p.model,
      hasApiKey: p.hasApiKey,
      enabled: true,
    })),
    externalWorkers: allWorkers.slice(0, 12).map((w) => ({
      id: w.workerId,
      target: w.label || w.backend,
      kind: w.backend === 'codex' || w.backend === 'claude' || w.backend === 'companion' ? w.backend : 'api',
      available: true,
      activeCount: w.status === 'running' ? 1 : 0,
      status: w.status,
      summary: typeof w.result === 'string'
        ? w.result
        : w.result && typeof w.result === 'object' && 'summary' in w.result
          ? String((w.result as { summary?: unknown }).summary ?? '')
          : undefined,
      error: w.result && typeof w.result === 'object' && 'error' in w.result && (w.result as { error?: unknown }).error
        ? String((w.result as { error?: unknown }).error)
        : undefined,
    })),
    translators: {
      thinkingEnabled: cfg.ai.thinkingTranslatorEnabled,
      titleEnabled: cfg.ai.titleTranslatorEnabled,
      intentPredictEnabled: cfg.ai.intentPredictorEnabled,
      promptEnhanceEnabled: cfg.ai.promptEnhancerEnabled,
    },
    preview: {
      officeEnabled: cfg.composer.officePreviewModal,
      localHtmlEnabled: true,
      recentFiles: recentOfficeFiles,
    },
    health: buildDaemonHealth(deps),
  };
}
