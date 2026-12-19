import { existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { OASIS_PROTOCOL_VERSION, type EntityPack, type OasisPaths, type QuotaSnapshot } from '@agy-oasis/protocol';
import { detectDefaultPrismPetAssetsDir, readFileNoFollow, type OasisDb, type PackManager, type RulesEngine, type SettingsStore } from '@agy-oasis/store';
import { classifyRequestAnomalies, estimateCost, type FocusChronometer, type TelemetryAggregator } from '@agy-oasis/telemetry';
import type { PowerServices } from '@agy-oasis/power-services';
import type { TargetManager } from '@agy-oasis/host-bridge';
import { listCustomCssThemes } from '@agy-oasis/theme-engine/node.js';
import type { AcousticVoice, HostAppearanceState, StudioSnapshot } from '@agy-oasis/studio-ui';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import type { HookReceiver } from './hook-receiver.js';
import { buildStudioSessions, mapOrbState } from './snapshot-sessions.js';

export interface SnapshotBuilderDeps {
  paths: OasisPaths;
  db: OasisDb;
  settings: SettingsStore;
  packs: PackManager;
  rulesEngine: RulesEngine;
  hookReceiver: HookReceiver;
  aggregator?: TelemetryAggregator;
  focusChronometer?: FocusChronometer;
  power?: PowerServices;
  audioBridge?: NativeAudioCompanionBridge;
  getTargetManager: () => TargetManager | null;
  getQuotaSnapshot?: () => QuotaSnapshot | null;
  getHostAppearance?: () => HostAppearanceState | null;
  getWorkspaceRoots?: () => string[];
  getProxyPendingRelaunch?: () => boolean;
  getHasWebdavPassword?: () => boolean;
  recentOfficeFiles?: readonly string[];
  startedAtMs: number;
  baseDir: string;
}

const DEFAULT_FX_RATES: Record<string, number> = {
  USD: 1, CNY: 7.24, EUR: 0.92, GBP: 0.79, JPY: 154, KRW: 1380, TWD: 32.3, HKD: 7.81,
  SGD: 1.34, AUD: 1.53, CAD: 1.39, CHF: 0.88, INR: 84.1, BRL: 5.78, RUB: 96.5, VND: 25300,
};

const TERRARIUM_LABELS = ['Sprouting Moss', 'Fern Alcove', 'Lantern Terrarium', 'Glass Conservatory', 'Radiant Oasis'];
const PREVIEW_MIME: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const previewDataUriCache = new Map<string, { mtimeMs: number; dataUri: string }>();

function resolvePackPreviewDataUri(packs: PackManager, packId: string, relPath: string): string | null {
  try {
    const filePath = packs.resolvePackAssetFile(packId, relPath);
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

export function mapVoice(engine: string): AcousticVoice {
  if (engine === 'off') return 'off';
  if (engine === 'kalimba' || engine === 'tactile' || engine === 'rain') return engine;
  if (engine === 'native-grand') return 'grand';
  return 'felt';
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
  const liveSessions = deps.hookReceiver.getLiveSessions();

  const focusRows = deps.db.listFocusDaily();
  const journal = deps.focusChronometer?.getJournalStats();
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayRow = focusRows.find((r) => r.dateKey === todayKey);
  const todayMinutes = journal ? Math.round(journal.activeMinutes) : Math.round((todayRow?.activeSeconds ?? 0) / 60);
  const tierIndexMap: Record<string, number> = { seed: 1, sprout: 2, grove: 3, canopy: 4, sanctuary: 5 };
  const terrariumStage = journal
    ? (tierIndexMap[journal.terrariumTier] ?? 1)
    : Math.min(5, Math.max(1, Math.floor(todayMinutes / 30) + 1));

  const rawReqs = deps.db.queryRequestEvents({ limit: 150 });
  const anomalyMap = classifyRequestAnomalies(rawReqs);
  const cdpHealth = deps.getTargetManager()?.getHealth();
  const quotaSnap = deps.getQuotaSnapshot?.() ?? null;
  const metricsList = deps.aggregator?.toConversationMetricsList() ?? [];
  const allWorkers = deps.db.listExternalWorkers();

  let dbSizeKb = 0;
  try { dbSizeKb = Math.round(statSync(deps.paths.dbPath).size / 1024); } catch {}

  let customCssThemes = ['default'];
  try { customCssThemes = listCustomCssThemes(deps.paths.themePacksDir).map((t) => t.id); } catch {}

  const recentOfficeFiles = deps.recentOfficeFiles ? [...deps.recentOfficeFiles].slice(0, 12) : [];

  const { primaryMode, sessions } = buildStudioSessions({
    paths: deps.paths,
    liveSessions,
    metricsList,
    allWorkers,
    aggregator: deps.aggregator,
  });

  const proxyConfigured = cfg.proxy.mode !== 'direct' && cfg.proxy.mode !== 'system' && Boolean(cfg.proxy.host && cfg.proxy.port);

  return {
    scene: cfg.scene,
    muted: cfg.sensory.muted,
    voice: mapVoice(cfg.sensory.acousticEngine),
    currency: cfg.telemetry.currency,
    fxRates: DEFAULT_FX_RATES,
    language: cfg.locale.locale,
    translateHostUi: cfg.locale.translateHostUi,
    hudShowExportMd: Boolean(cfg.telemetry.hudShowExportMd),
    hudShowCompactButton: Boolean(cfg.telemetry.hudShowCompactButton),
    activeOrbState: mapOrbState(primaryMode),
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
      nativeAudioAvailable: Boolean(deps.audioBridge?.isAvailable() && deps.audioBridge?.isSoundBankAvailable()),
      screenMirrored: Boolean(deps.audioBridge?.isScreenMirrored()),
    },
    prismpetDefaultDir: detectDefaultPrismPetAssetsDir(),
    sessions,
    quota: {
      accountLabel:
        cfg.accounts.activeAccountId ||
        (quotaSnap?.accountPlan && quotaSnap.accountPlan !== 'unknown' ? quotaSnap.accountPlan : null) ||
        (quotaSnap?.isInformational ? 'Team Plan' : quotaSnap?.groups[0]?.label ? `${quotaSnap.groups[0].label} Plan` : 'Active Plan'),
      planKind: quotaSnap?.isInformational ? 'team' : 'consumer',
      fiveHourRemaining: quotaSnap?.primary5h?.remainingFraction ?? (quotaSnap?.isInformational ? null : 1.0),
      sevenDayRemaining: quotaSnap?.primary7d?.remainingFraction ?? (quotaSnap?.isInformational ? null : 1.0),
      sevenDayPaceExpected: quotaSnap?.primary7d?.paceExpectedFraction ?? null,
      buckets:
        quotaSnap?.groups.flatMap((g) =>
          g.buckets.map((b) => ({
            id: b.id,
            group: g.label,
            window: b.window,
            remainingFraction: b.remainingFraction,
            resetTime: b.resetTime ?? undefined,
          })),
        ) ?? [],
      updatedAt: quotaSnap?.fetchedAt ?? Date.now(),
    },
    requests: rawReqs.map((r) => ({
      id: r.id,
      ts: r.timestampMs,
      source: r.source === 'cli' ? 'cli' : r.source === 'app' ? 'app' : 'acp',
      model: r.model || 'unknown',
      inputTokens: r.inputTokens,
      cacheReadTokens: r.cacheReadTokens,
      outputTokens: r.outputTokens,
      tps: r.tps ?? 0,
      ttftMs: r.ttftMs ?? 0,
      costUsd: r.costUsd ?? estimateCost(r) ?? 0,
      anomalies: (anomalyMap.get(r.id) ?? [])
        .map(mapAnomalyTag)
        .filter((t): t is 'cache-drop' | 'model-switch' | 'compaction' | '429-retry' => t !== null),
    })),
    heatmap: focusRows.slice(-35).map((r) => ({
      date: r.dateKey,
      turns: r.turns,
      focusMinutes: Math.round(r.activeSeconds / 60),
      level: Math.min(4, Math.ceil(r.turns / 10)) as 0 | 1 | 2 | 3 | 4,
    })),
    chronometer: {
      todayMinutes,
      dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes,
      streakDays: journal?.streakDays ?? Math.max(1, focusRows.length),
      terrariumStage,
      terrariumLabel: TERRARIUM_LABELS[terrariumStage - 1] ?? 'Oasis',
      completedTasks: journal?.turnsCompleted ?? todayRow?.turns ?? 0,
    },
    theme: {
      applyToHost: cfg.theme.applyToHost,
      enabled: cfg.theme.enabled,
      mode: cfg.theme.params.mode,
      preset: cfg.theme.preset,
      hue: cfg.theme.params.accentHue,
      chroma: cfg.theme.params.accentChroma,
      lightness: cfg.theme.params.baseL,
      contrast: cfg.theme.params.contrast,
      surfaceHue: cfg.theme.params.surfaceHue,
      surfaceChroma: cfg.theme.params.surfaceChroma,
      warmth: cfg.theme.params.warmth,
      radiusScale: cfg.theme.params.radiusScale,
      customCssTheme: cfg.theme.customCssThemeId ?? cfg.theme.params.customCssThemeId ?? 'default',
      customCssThemes,
    },
    hostAppearance: deps.getHostAppearance?.() ?? null,
    packs: deps.packs.listSummaries().map((p) => {
      let previewAssetUrl: string | undefined;
      let description: string | undefined;
      if (p.kind === 'entity') {
        const loaded = deps.packs.getPack<EntityPack>('entity', p.id);
        description = loaded?.pack.meta.description;
        const sprite = loaded?.pack.states?.idle?.sprite ?? Object.values(loaded?.pack.states ?? {})[0]?.sprite;
        if (sprite) {
          previewAssetUrl =
            resolvePackPreviewDataUri(deps.packs, p.id, sprite) ??
            `/api/packs/assets/${encodeURIComponent(p.id)}/${sprite}`;
        }
      }
      return {
        id: p.id,
        kind: p.kind,
        name: p.name,
        version: p.version,
        enabled: deps.packs.isPackEnabled(p.id),
        ...(description ? { description } : {}),
        ...(previewAssetUrl ? { previewAssetUrl } : {}),
      };
    }),
    rules: deps.rulesEngine.getPacks().flatMap((pack) =>
      pack.rules.map((r) => {
        const firstType = r.then[0]?.type;
        const action = firstType === 'notify' ? 'notify' : firstType === 'switchScene' ? 'scene' : 'chime';
        return {
          id: r.id,
          event: r.when.event === '*' ? 'Stop' : r.when.event,
          matchTool: r.when.toolNamePattern,
          action,
          value: r.name,
          enabled: r.enabled,
        };
      }),
    ),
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
    proxy: {
      enabled: proxyConfigured,
      mode: cfg.proxy.mode,
      host: cfg.proxy.host,
      port: cfg.proxy.port,
      url: proxyConfigured ? `${cfg.proxy.mode}://${cfg.proxy.host}:${cfg.proxy.port}` : '',
      bypassList: cfg.proxy.bypassList,
      disableHttp2: cfg.proxy.disableHttp2,
      chromiumArgsEnabled: cfg.proxy.chromiumArgsEnabled,
      runtimeStatus: deps.getProxyPendingRelaunch?.()
        ? 'pending-relaunch'
        : proxyConfigured
          ? 'active'
          : 'direct',
    },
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
    health: {
      version: OASIS_PROTOCOL_VERSION,
      daemonPid: process.pid,
      uptimeSec: Math.round((Date.now() - deps.startedAtMs) / 1000),
      cdpConnected: Boolean(cdpHealth?.connectedHubs),
      cdpHubs: cdpHealth?.connectedHubs ?? 0,
      scopeMode: cdpHealth?.scopeMode ?? 'degraded-sidecar-only',
      nativeHookAvailable: existsSync(join(deps.baseDir, '../../bin', process.platform === 'win32' ? 'agy-oasis-hook.exe' : 'agy-oasis-hook')),
      dbSizeKb,
      spoolPending: deps.hookReceiver.getSpoolPendingCount(),
    },
  };
}
