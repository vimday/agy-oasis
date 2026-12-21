import { createDefaultOasisConfig, type OasisConfig, type ScenePreset } from '@agy-oasis/protocol';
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
  const config = createDefaultOasisConfig();
  // A standalone overlay has no host permissions to manage.
  config.composer.autoAllowGuard = false;
  return config;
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
