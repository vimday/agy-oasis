import type { OasisConfig, ScenePreset } from '@agy-oasis/protocol';
import type { VisualizerPulseEvent } from '@agy-oasis/sensory-engine';
import { createCommandPaletteModule } from './modules/command-palette.js';
import { createComposerStageModule } from './modules/composer-stage.js';
import { createComposerWorkspaceModule } from './modules/composer-workspace.js';
import { createFooterHudModule } from './modules/footer-hud.js';
import { createNativePageModule } from './modules/native-page.js';
import { createOverviewPanelModule } from './modules/overview-panel.js';
import { createScenePopoverModule } from './modules/scene-popover.js';
import { createSidebarNavModule } from './modules/sidebar-nav.js';
import { createSidebarSessionOpsModule } from './modules/sidebar-session-ops.js';
import { StageRuntime, type StageDiagnostics } from './runtime.js';
import type { StageBridge, StageState } from './types.js';

export interface OasisStagePublicHandle {
  readonly runtime: StageRuntime;
  sync: (state: Partial<StageState>) => void;
  setScene: (scene: ScenePreset) => void;
  triggerCompact: () => void;
  openNativePage: (section?: string) => void;
  dispatchPulse: (evt: VisualizerPulseEvent) => void;
  dispatchHookMood: (
    mood: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle',
    caption?: string,
  ) => void;
  getDiagnostics: () => StageDiagnostics;
  teardownAll: () => void;
}

export function createMinimalDefaultConfig(): OasisConfig {
  return {
    version: 2,
    scene: 'studio',
    locale: { locale: 'auto', translateHostUi: false, customI18nEnabled: true },
    theme: {
      enabled: false,
      applyToHost: false,
      preset: 'mist',
      params: {
        mode: 'auto', surfaceHue: 86, surfaceChroma: 0.011, baseL: 0.958, stepDeltaL: 0.026,
        accentHue: 186, accentChroma: 0.095, warmth: 0.14, contrast: 1.0, radiusScale: 1.0,
        fontWeightScale: 1.0, circadianWarmth: false, compactLayout: false, userBubbleTint: true,
        fontFamily: '', customCssThemeId: null,
      },
      borderBeamEnabled: false,
      borderBeamPalette: 'oasis',
      borderBeamSpeed: 1.0,
      sidebarBeamStyle: 'sweep',
      perimeterRingEnabled: true,
      customCssThemeId: null,
    },
    sensory: {
      entityMode: 'instrument', instrumentArchetype: 'progress-orb', origamiForm: 'cat', activeEntityPackId: null,
      spriteTier: 'pixel32', pianoMode: 'band', pianoTypingMode: 'melody', pianoMelodyTrack: 'clair-de-lune',
      pianoMelodyLoop: 'repeat', acousticEngine: 'felt', harmonicScale: 'Dmaj9',
      volume: 0.45, muted: false, fpsCap: 0, nativeAudioBridge: false, desktopRelay: false,
      autoMuteOnMirror: true, socialTheater: false, terrariumProps: false, crowns: false,
      activeSoundPackId: null,
    },
    telemetry: {
      enabled: true, currency: 'USD', includeCli: true, includeAcp: true, extraAcpDirs: [],
      quotaRefreshIntervalSec: 120, trackSafetyLogs: true, focusChronometer: true,
      dailyGoalMinutes: 120, hudShowCtx: true, hudShowCache: true, hudShowQuota: true, hudShowSpeed: true,
      hudShowGitBar: false, hudShowCompactButton: false, hudShowExportMd: false, sidebarShowCreationDate: false,
      overviewEnhancement: true,
    },
    composer: {
      largeFileDropEnabled: true, maxDropBytes: 20 * 1024 * 1024, sidebarFolderDrop: true,
      autoAllowGuard: false, intentPredictor: false, promptEnhancerHotkey: 'Alt+Shift+E',
      sessionForkButtons: true, officePreviewModal: true,
      showSidebarNavEntry: true, pinOverviewPanel: false, showOverviewQuota: true,
    },
    accounts: { autoSwitchEnabled: false, autoSwitchThresholdPct: 10, cooldownSec: 120, activeAccountId: null },
    proxy: {
      mode: 'system', host: '', port: 0, username: '', bypassList: 'localhost,127.0.0.1,::1',
      disableHttp2: false, chromiumArgsEnabled: false,
    },
    sync: {
      webdavEnabled: false, webdavUrl: '', webdavUsername: '', webdavRemotePath: '/agy-oasis/sync.json.gz',
      usageSyncEnabled: false, usageSyncMode: 'folder', usageSyncTarget: '', sshHosts: [],
    },
    ai: {
      providers: [], defaultProviderId: null, thinkingTranslatorEnabled: false,
      thinkingTranslatorMode: 'free-gtx', titleTranslatorEnabled: false, intentPredictorEnabled: false,
      promptEnhancerEnabled: false, targetLocale: 'en',
    },
    externalAgents: {
      enabled: true, codexEnabled: true, claudeEnabled: true, customApiEnabled: false,
      companionAdaptersEnabled: true, wakeupEnabled: true, maxConcurrentWorkers: 4,
    },
    packs: { activeScenePackId: null, enabledRulePackIds: [], hotReload: true },
    enabledPackIds: {},
  };
}

/**
 * Mounts the complete Oasis Host Stage overlay (`stage-ui`) onto the Antigravity renderer.
 * Calling `mountOasisStage` again cleanly tears down any previous instance first.
 */
export function mountOasisStage(
  initialState?: Partial<StageState>,
  bridge: StageBridge = {},
  doc: Document = document,
  win: Window = window,
): OasisStagePublicHandle {
  const g = win as Window & { __OasisStage?: OasisStagePublicHandle };
  g.__OasisStage?.teardownAll();

  const fullState: StageState = {
    config: initialState?.config ?? createMinimalDefaultConfig(),
    ...initialState,
  };

  const runtime = new StageRuntime(fullState, bridge, doc, win);
  runtime.register(createScenePopoverModule((ctrl) => runtime.registerPopoverController(ctrl)));
  runtime.register(createCommandPaletteModule((ctrl) => runtime.registerCommandPaletteController(ctrl)));
  runtime.register(createNativePageModule((ctrl) => runtime.registerNativePageController(ctrl)));
  runtime.register(createSidebarNavModule());
  runtime.register(createComposerStageModule((ctrl) => runtime.registerMelodyPreviewer(ctrl)));
  runtime.register(createFooterHudModule());
  runtime.register(createComposerWorkspaceModule((fn) => runtime.registerPromptEnhanceHandler(fn)));
  runtime.register(createOverviewPanelModule());
  runtime.register(createSidebarSessionOpsModule());

  runtime.sync(fullState);

  const handle: OasisStagePublicHandle = {
    runtime,
    sync: (next) => runtime.sync(next),
    setScene: (scene) => runtime.setScene(scene),
    triggerCompact: () => runtime.triggerCompact(),
    openNativePage: (section) => runtime.openNativePage(section),
    dispatchPulse: (evt) => runtime.dispatchPulse(evt),
    dispatchHookMood: (mood, caption) => runtime.dispatchHookMood(mood, caption),
    getDiagnostics: () => runtime.getDiagnostics(),
    teardownAll: () => {
      runtime.teardownAll();
      if (g.__OasisStage === handle) delete g.__OasisStage;
    },
  };

  g.__OasisStage = handle;
  return handle;
}

export * from './index.js';
