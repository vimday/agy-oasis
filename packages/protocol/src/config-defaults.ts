import type {
  OasisConfig,
  OasisConfigPatch,
  OklchThemeParams,
  SensoryConfig,
} from './config.js';
import type { ScenePreset } from './config-values.js';

export function createDefaultOklchThemeParams(): OklchThemeParams {
  return {
    mode: 'auto',
    surfaceHue: 80,
    surfaceChroma: 0.0045,
    baseL: 0.964,
    stepDeltaL: 0.022,
    accentHue: 266,
    accentChroma: 0.105,
    warmth: 0.03,
    contrast: 1.03,
    radiusScale: 1.0,
    fontWeightScale: 1.0,
    circadianWarmth: false,
    compactLayout: false,
    flatBorderless: false,
    userBubbleTint: true,
    fontFamily: '',
    monoFontFamily: '',
    italicFontFamily: '',
    codeFontSizePx: 0,
    ligatures: true,
    fontFeatures: 'calt, liga',
    italicComments: true,
    italicKeywords: false,
    fontThicken: false,
    applyMonoToUi: false,
    customCssThemeId: null,
  };
}

export function isAudioSuppressed(sensory: SensoryConfig, mirrored = false): boolean {
  return (
    sensory.muted ||
    sensory.acousticEngine === 'off' ||
    sensory.volume === 0 ||
    (sensory.autoMuteOnMirror && mirrored)
  );
}

export const SCENE_PRESET_PATCHES: Record<ScenePreset, OasisConfigPatch> = {
  zen: {
    scene: 'zen',
    theme: { borderBeamEnabled: false, sidebarBeamStyle: 'off', perimeterRingEnabled: false },
    sensory: {
      entityMode: 'off',
      pianoMode: 'off',
      acousticEngine: 'off',
      muted: true,
      socialTheater: false,
      terrariumProps: false,
      crowns: false,
    },
    telemetry: { hudShowSpeed: false, hudShowCache: false, hudShowGitBar: false },
  },
  studio: {
    scene: 'studio',
    theme: { borderBeamEnabled: false, sidebarBeamStyle: 'sweep', perimeterRingEnabled: true },
    sensory: {
      entityMode: 'instrument',
      instrumentArchetype: 'progress-orb',
      pianoMode: 'band',
      acousticEngine: 'felt',
      muted: true,
      socialTheater: false,
      terrariumProps: false,
      crowns: false,
    },
    telemetry: { hudShowSpeed: true, hudShowCache: true, hudShowGitBar: false },
  },
  stage: {
    scene: 'stage',
    theme: { borderBeamEnabled: true, sidebarBeamStyle: 'pulse-outside', perimeterRingEnabled: true },
    sensory: {
      entityMode: 'companion',
      instrumentArchetype: 'progress-orb',
      pianoMode: 'piano',
      acousticEngine: 'felt',
      muted: false,
      socialTheater: true,
      terrariumProps: true,
      crowns: false,
    },
    telemetry: { hudShowSpeed: true, hudShowCache: true, hudShowGitBar: true },
  },
};

function createBaseOasisConfig(): OasisConfig {
  return {
    version: 2,
    scene: 'studio',
    locale: {
      locale: 'auto',
      translateHostUi: false,
      customI18nEnabled: true,
    },
    theme: {
      enabled: false,
      applyToHost: false,
      applyTypographyToHost: false,
      preset: 'atelier',
      params: createDefaultOklchThemeParams(),
      borderBeamEnabled: false,
      borderBeamPalette: 'oasis',
      borderBeamSpeed: 1.0,
      sidebarBeamStyle: 'sweep',
      perimeterRingEnabled: true,
      customCssThemeId: null,
    },
    sensory: {
      entityMode: 'instrument',
      instrumentArchetype: 'progress-orb',
      origamiForm: 'cat',
      activeEntityPackId: null,
      spriteTier: 'pixel32',
      pianoMode: 'band',
      pianoTypingMode: 'melody',
      pianoMelodyTrack: 'clair-de-lune',
      pianoMelodyLoop: 'repeat',
      acousticEngine: 'felt',
      harmonicScale: 'Dmaj9',
      volume: 0.45,
      muted: true,
      fpsCap: 0,
      nativeAudioBridge: false,
      desktopRelay: false,
      autoMuteOnMirror: true,
      socialTheater: false,
      terrariumProps: false,
      crowns: false,
      activeSoundPackId: null,
    },
    telemetry: {
      enabled: true,
      currency: 'USD',
      includeCli: true,
      includeAcp: true,
      extraAcpDirs: [],
      quotaRefreshIntervalSec: 120,
      trackSafetyLogs: true,
      focusChronometer: true,
      dailyGoalMinutes: 120,
      hudShowCtx: true,
      hudShowCache: true,
      hudShowQuota: true,
      hudShowSpeed: true,
      hudShowGitBar: false,
      hudShowCompactButton: false,
      hudShowExportMd: false,
      marketTickerEnabled: true,
      hudShowMarketTicker: true,
      marketTickerSymbols: ['SSE', 'BTC'],
      sidebarShowCreationDate: false,
      overviewEnhancement: true,
    },
    composer: {
      largeFileDropEnabled: true,
      maxDropBytes: 20 * 1024 * 1024,
      sidebarFolderDrop: true,
      autoAllowGuard: true,
      intentPredictor: false,
      promptEnhancerHotkey: 'Alt+Shift+E',
      sessionForkButtons: true,
      officePreviewModal: true,
      showSidebarNavEntry: true,
      pinOverviewPanel: false,
      showOverviewQuota: true,
    },
    accounts: {
      autoSwitchEnabled: false,
      autoSwitchThresholdPct: 10,
      cooldownSec: 120,
      activeAccountId: null,
    },
    proxy: {
      mode: 'system',
      host: '',
      port: 0,
      username: '',
      bypassList: 'localhost,127.0.0.1,::1',
      disableHttp2: false,
      chromiumArgsEnabled: false,
    },
    sync: {
      webdavEnabled: false,
      webdavUrl: '',
      webdavUsername: '',
      webdavRemotePath: '/agy-oasis/sync.json.gz',
      usageSyncEnabled: false,
      usageSyncMode: 'folder',
      usageSyncTarget: '',
      sshHosts: [],
    },
    ai: {
      providers: [],
      defaultProviderId: null,
      thinkingTranslatorEnabled: false,
      thinkingTranslatorMode: 'free-gtx',
      titleTranslatorEnabled: false,
      intentPredictorEnabled: false,
      promptEnhancerEnabled: false,
      targetLocale: 'en',
    },
    externalAgents: {
      enabled: true,
      codexEnabled: true,
      claudeEnabled: true,
      customApiEnabled: false,
      companionAdaptersEnabled: true,
      wakeupEnabled: true,
      maxConcurrentWorkers: 4,
    },
    packs: {
      activeScenePackId: null,
      enabledRulePackIds: [],
      hotReload: true,
    },
    updates: {
      channel: 'stable',
      autoCheck: true,
      autoRelaunchHost: false,
    },
    desktopPet: {
      enabled: false,
      character: 'pup',
      style: 'auto',
      size: 'md',
      anchor: 'bottomRight',
      x: null,
      y: null,
      alwaysOnTop: true,
      autoHideOnMirror: true,
      showSpeechBubble: true,
      clickSound: true,
      showMarketTicker: false,
      marketPriceOnly: false,
      autonomousRoam: false,
      smartPresence: false,
      temperament: 'calm',
    },
    enabledPackIds: {},
  };
}

export function applyScenePreset(config: OasisConfig, scene: ScenePreset): OasisConfig {
  const patch = SCENE_PRESET_PATCHES[scene];
  const { params: themeParamsPatch, resetToNative: _reset, ...themeRest } = patch.theme ?? {};
  return {
    ...config,
    scene,
    locale: { ...config.locale },
    theme: {
      ...config.theme,
      ...themeRest,
      params: { ...config.theme.params, ...themeParamsPatch },
    },
    sensory: { ...config.sensory, ...patch.sensory },
    desktopPet: { ...config.desktopPet },
    telemetry: {
      ...config.telemetry,
      ...patch.telemetry,
      extraAcpDirs: [...(patch.telemetry?.extraAcpDirs ?? config.telemetry.extraAcpDirs)],
      marketTickerSymbols: [...(patch.telemetry?.marketTickerSymbols ?? config.telemetry.marketTickerSymbols)],
    },
    composer: { ...config.composer },
    accounts: { ...config.accounts },
    proxy: { ...config.proxy },
    sync: { ...config.sync, sshHosts: [...config.sync.sshHosts] },
    ai: { ...config.ai, providers: config.ai.providers.map((p) => ({ ...p })) },
    externalAgents: { ...config.externalAgents },
    packs: { ...config.packs, enabledRulePackIds: [...config.packs.enabledRulePackIds] },
    updates: { ...config.updates },
    enabledPackIds: { ...config.enabledPackIds },
  };
}

export function createDefaultOasisConfig(scene: ScenePreset = 'studio'): OasisConfig {
  return applyScenePreset(createBaseOasisConfig(), scene);
}
