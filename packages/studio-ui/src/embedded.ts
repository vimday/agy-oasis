/**
 * Lightweight embedded Studio exports for `stage-ui` (excludes Sidecar HTTP client,
 * SSE/polling stream, and document host-sync hooks to keep `stage-ui.js` lean).
 */
export { PIANO_MODES } from './components/piano-playground-meta.js';
export { sceneArt } from './components/scene-art.js';
export { ScenePicker, modeAdjusted } from './components/ScenePicker.js';
export { SCENE_PICKER_STYLES } from './styles-scenes.js';
export { OasisMark, IconChart, IconPalette, IconSpark, IconPane, IconVolume, IconMute } from './components/Icons.js';
export { icons as STUDIO_PAGE_ICONS } from './components/StudioNavigation.js';
export { STUDIO_DESTINATIONS, normalizeStudioSection } from './navigation.js';
export { OasisEmbeddedApp as OasisApp, type OasisAppProps, type TranslatorFn } from './App.js';
export { STUDIO_CSS, STUDIO_STYLES } from './styles.js';
export { CURRENCIES, createDefaultSnapshot } from './default-snapshot.js';
export type {
  OasisFeatureId,
  SpreadsheetPreviewOpts,
  SpreadsheetPreviewResult,
  StudioHostActions,
  StudioPetEventPayload,
  StudioSensoryPatch,
  StudioTransport,
  StudioVersionInfo,
} from './transport.js';
export type {
  RuleEntry,
  StudioSectionId,
  StudioSnapshot,
  ThemeParams,
} from './types.js';
