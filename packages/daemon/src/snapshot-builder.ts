import { AI_PERSONA_PET_CHARACTERS, normalizeUserBubbleStyle, type MarketSnapshot, type OasisConfig, type OasisPaths, type QuotaSnapshot } from '@agy-oasis/protocol';
import type { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import {
  buildFocusHeatmap, classifyRequestAnomalies, computeFocusStreakDays, dateRange,
  ExchangeRateCache, summarizeUsageGroups, type FocusChronometer, type TelemetryAggregator,
} from '@agy-oasis/telemetry';
import type { PowerServices } from '@agy-oasis/power-services';
import type { TargetManager } from '@agy-oasis/host-bridge';
import { listCustomCssThemeIds } from '@agy-oasis/theme-engine/node.js';
import type { AcousticVoice, DesktopPetBondState, HostAppearanceState, StudioSnapshot } from '@agy-oasis/studio-ui';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import { pickLiveSession, resolveDesktopPetMood } from './desktop-pet-helpers.js';
import type { HookReceiver } from './hook-receiver.js';
import { formatLocalDateKey } from './mcp-focus-recap.js';
import {
  loadBuiltinPetAtlases, loadCustomDesktopPetSummaries, loadDesktopPetArtUrls, loadDesktopPetPoseManifest,
} from './pet-assets.js';
import { loadAllBundledCompanionQuips, registerBundledPetAssetRoot } from './pet-catalog.js';
import { listStudioRules } from './rpc/rules-helper.js';
import {
  buildDaemonHealth, buildSnapshotPacks, buildSnapshotProxy, buildSnapshotQuota,
  buildSnapshotRequests, buildSnapshotWorkers,
} from './snapshot-sections.js';
import { buildStudioSessions, mapOrbState } from './snapshot-sessions.js';
import type { UpdateServiceState } from './update-checker.js';

export { buildDaemonHealth };

export interface SnapshotBuilderDeps {
  paths: OasisPaths; db: OasisDb; settings: SettingsStore; packs: PackManager;
  rulesEngine: RulesEngine; hookReceiver: HookReceiver;
  aggregator?: TelemetryAggregator; focusChronometer?: FocusChronometer; fxCache?: ExchangeRateCache;
  power?: PowerServices; audioBridge?: NativeAudioCompanionBridge; env?: NodeJS.ProcessEnv;
  getTargetManager: () => TargetManager | null;
  getQuotaSnapshot?: () => QuotaSnapshot | null; getMarketSnapshot?: (cfg?: OasisConfig) => MarketSnapshot | null;
  getHostAppearance?: () => HostAppearanceState | null; getWorkspaceRoots?: () => string[];
  getProxyPendingRelaunch?: (cfg?: OasisConfig) => boolean;
  getHasWebdavPassword?: () => boolean; getHasProxyPassword?: () => boolean;
  getUpdateState?: () => UpdateServiceState | null;
  getPetBond?: (cfg?: OasisConfig) => DesktopPetBondState | undefined;
  recentOfficeFiles?: readonly string[]; startedAtMs: number; baseDir: string;
}

const TERRARIUM_LABELS = ['Sprouting Moss', 'Fern Alcove', 'Lantern Terrarium', 'Glass Conservatory', 'Radiant Oasis'];

export function mapVoice(engine: string): AcousticVoice {
  if (engine === 'off') return 'off';
  if (engine === 'kalimba' || engine === 'tactile' || engine === 'rain') return engine;
  if (engine === 'native-grand') return 'grand';
  return 'felt';
}

// Send a committed mode and its sound/effect settings together without reading usage tables.
export function buildStudioModePatch(
  cfg: OasisConfig, audioBridge?: NativeAudioCompanionBridge,
): Pick<StudioSnapshot, 'scene' | 'muted' | 'voice' | 'hudShowCache' | 'sensory' | 'desktopPet' | 'desktopPetAvailable'> {
  return {
    scene: cfg.scene,
    muted: cfg.sensory.muted,
    voice: mapVoice(cfg.sensory.acousticEngine),
    hudShowCache: cfg.telemetry.hudShowCache,
    desktopPet: cfg.desktopPet,
    desktopPetAvailable: Boolean(audioBridge?.isAvailable()),
    sensory: {
      volume: cfg.sensory.volume,
      ambientSoundscape: cfg.sensory.ambientSoundscape ?? 'off',
      ambientVolume: cfg.sensory.ambientVolume ?? 0.28,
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
    try { customCssThemes = listCustomCssThemeIds(paths.themePacksDir); } catch {}
  }
  const p = cfg.theme.params;
  return {
    theme: {
      applyToHost: cfg.theme.applyToHost,
      applyTypographyToHost: Boolean(cfg.theme.applyTypographyToHost),
      enabled: cfg.theme.enabled, mode: p.mode, preset: cfg.theme.preset,
      stepDeltaL: p.stepDeltaL, circadianWarmth: p.circadianWarmth, hue: p.accentHue, chroma: p.accentChroma,
      lightness: p.baseL, contrast: p.contrast, surfaceHue: p.surfaceHue, surfaceChroma: p.surfaceChroma,
      warmth: p.warmth, inkWarmth: p.inkWarmth ?? 0, radiusScale: p.radiusScale, fontWeightScale: p.fontWeightScale,
      flatBorderless: Boolean(p.flatBorderless), surfaceStyle: p.surfaceStyle, glassMaterial: p.glassMaterial,
      ambientWash: p.ambientWash, syntaxStyle: p.syntaxStyle, composerFocusStyle: p.composerFocusStyle ?? 'auto', proseAccent: p.proseAccent ?? 'balanced', surfaceGrain: Boolean(p.surfaceGrain), editorialHeadings: Boolean(p.editorialHeadings), userBubbleTint: p.userBubbleTint !== false, userBubbleStyle: normalizeUserBubbleStyle(p.userBubbleStyle) ?? 'editorial', compactLayout: Boolean(p.compactLayout),
      fontFamily: p.fontFamily ?? '',
      monoFontFamily: p.monoFontFamily ?? '',
      italicFontFamily: p.italicFontFamily ?? '',
      codeFontSizePx: p.codeFontSizePx ?? 0,
      ligatures: p.ligatures !== false,
      fontFeatures: p.fontFeatures ?? 'calt, liga',
      italicComments: p.italicComments !== false,
      italicKeywords: Boolean(p.italicKeywords),
      fontThicken: Boolean(p.fontThicken),
      applyMonoToUi: Boolean(p.applyMonoToUi),
      customCssTheme: cfg.theme.customCssThemeId ?? p.customCssThemeId ?? 'default',
      customCssThemes,
    },
  };
}

export function buildStudioSnapshot(deps: SnapshotBuilderDeps): StudioSnapshot {
  const cfg = deps.settings.getConfig();
  const { enabled: telemetryEnabled, includeCli, includeAcp } = cfg.telemetry;
  const focusEnabled = telemetryEnabled && cfg.telemetry.focusChronometer;
  const liveSessions = telemetryEnabled ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : [];

  const now = new Date();
  const focusSince = formatLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 400));
  const focusRows = focusEnabled ? deps.db.listFocusDaily(focusSince) : [];
  const journal = focusEnabled ? deps.focusChronometer?.getJournalStats(undefined, now, focusRows) : undefined;
  const todayKey = formatLocalDateKey(now);
  const todayRow = focusRows.find((r) => r.dateKey === todayKey);
  const todayMinutes = journal ? Math.round(journal.activeMinutes) : Math.round((todayRow?.activeSeconds ?? 0) / 60);
  const tierIndexMap: Record<string, number> = { seed: 1, sprout: 2, grove: 3, canopy: 4, sanctuary: 5 };
  const terrariumStage = journal
    ? (tierIndexMap[journal.terrariumTier] ?? 1)
    : Math.min(5, Math.max(1, Math.floor(todayMinutes / 30) + 1));

  const { start, end } = dateRange('today', +now);
  const r7 = dateRange('7d', +now);
  const r30 = dateRange('30d', +now);
  const groups = telemetryEnabled ? deps.db.queryUsageGroups(r30.start, end, cfg.telemetry, [r7.start, start]) : [];
  const todayUsage = summarizeUsageGroups(groups.filter((g) => g.timestampMs >= start));
  const days7Usage = summarizeUsageGroups(groups.filter((g) => g.timestampMs >= r7.start));
  const days30Usage = summarizeUsageGroups(groups);
  const rawReqs = telemetryEnabled ? deps.db.queryRequestEvents({ limit: 150, order: 'desc', endMs: end, includeCli, includeAcp }) : [];
  const anomalyMap = classifyRequestAnomalies(rawReqs);
  const cdpHealth = deps.getTargetManager()?.getHealth();
  const quotaSnap = telemetryEnabled ? deps.getQuotaSnapshot?.() ?? null : null;
  const metricsList = telemetryEnabled ? deps.aggregator?.toConversationMetricsList() ?? [] : [];
  const allWorkers = telemetryEnabled ? deps.db.listExternalWorkers() : [];
  const recentOfficeFiles = deps.recentOfficeFiles ? [...deps.recentOfficeFiles].slice(0, 12) : [];

  const petSession = pickLiveSession(liveSessions, deps.aggregator);
  const { primaryMode, sessions } = buildStudioSessions({
    paths: deps.paths,
    liveSessions,
    metricsList,
    allWorkers,
    aggregator: deps.aggregator, includeCli, includeAcp,
  });

  const packs = buildSnapshotPacks(deps.packs);
  const petBond = deps.getPetBond?.(cfg);
  const accountRows = deps.db.listAccountsMeta().map((a) => ({
    id: a.id,
    label: a.alias || a.email || a.id,
    email: a.email,
    scope: (a.scope.startsWith('ssh:') || a.scope === 'ssh' ? 'ssh' : 'local') as 'local' | 'ssh',
    active: cfg.accounts.activeAccountId === a.id,
  }));
  const pendingSwitchId = deps.power?.getAccountRepository('local').getPendingSwitchAccountId() ?? null;
  const pendingSwitchLabel = pendingSwitchId ? (accountRows.find((a) => a.id === pendingSwitchId)?.label ?? pendingSwitchId) : null;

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
    autoAllowGuard: Boolean(cfg.composer.autoAllowGuard),
    marketTickerEnabled: cfg.telemetry.marketTickerEnabled !== false,
    hudShowMarketTicker: cfg.telemetry.hudShowMarketTicker !== false,
    marketTickerSymbols: [...cfg.telemetry.marketTickerSymbols],
    market: ((telemetryEnabled && cfg.telemetry.marketTickerEnabled) || cfg.desktopPet.showMarketTicker)
      ? deps.getMarketSnapshot?.(cfg) ?? { updatedAt: 0, items: [] }
      : { updatedAt: 0, items: [] },
    activeOrbState: mapOrbState(primaryMode),
    desktopPetMood: resolveDesktopPetMood(petSession?.orbMode, petSession?.updatedAt),
    desktopPetArt: loadDesktopPetArtUrls(deps.baseDir, deps.paths),
    desktopPetPoses: loadDesktopPetPoseManifest(deps.baseDir, deps.paths),
    desktopPetAtlases: loadBuiltinPetAtlases(deps.baseDir, deps.paths),
    desktopPetQuips: (registerBundledPetAssetRoot(deps.baseDir), loadAllBundledCompanionQuips(AI_PERSONA_PET_CHARACTERS, deps.baseDir)),
    desktopPetCustom: loadCustomDesktopPetSummaries(deps.paths),
    ...(petBond ? { desktopPetBond: petBond } : {}),
    prismpetDefaultDir: null,
    sessions,
    quota: buildSnapshotQuota(cfg, telemetryEnabled, quotaSnap),
    todayUsage,
    usageWindows: { today: todayUsage, days7: days7Usage, days30: days30Usage },
    requests: buildSnapshotRequests(rawReqs, anomalyMap),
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
    packs,
    rules: listStudioRules(deps.packs, { skipReload: true }),
    accounts: accountRows,
    accountsAutoSwitch: {
      enabled: cfg.accounts.autoSwitchEnabled,
      thresholdPct: cfg.accounts.autoSwitchThresholdPct,
      cooldownMinutes: Math.max(1, Math.round(cfg.accounts.cooldownSec / 60)),
      pendingSwitchAccountId: pendingSwitchId,
      pendingSwitchLabel,
    },
    proxy: buildSnapshotProxy(cfg, deps.env ?? process.env, deps.getHasProxyPassword, deps.getProxyPendingRelaunch),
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
      thinkingTranslatorMode: cfg.ai.thinkingTranslatorMode === 'llm' ? 'llm' : cfg.ai.thinkingTranslatorMode === 'free-edge' ? 'free-edge' : 'free',
    },
    aiProviders: cfg.ai.providers.map((p) => ({
      id: p.id, name: p.name, protocol: p.protocol, baseUrl: p.baseUrl,
      defaultModel: p.model, hasApiKey: p.hasApiKey, enabled: true,
    })),
    externalWorkers: buildSnapshotWorkers(allWorkers),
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
    health: buildDaemonHealth(deps, cfg),
  };
}
