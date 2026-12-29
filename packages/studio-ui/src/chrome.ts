/**
 * Ultra-lightweight shared Studio chrome & types for `stage-ui` (~18 KB).
 * Deliberately excludes `OasisApp` and `STUDIO_CSS` (~400 KB), which `native-page.tsx`
 * lazily loads via CDP on first `/oasis` open to keep `stage-ui.js` lean.
 */
export { PIANO_MODES } from './components/piano-playground-meta.js';
export { sceneArt } from './components/scene-art.js';
export { ScenePicker, modeAdjusted } from './components/ScenePicker.js';
export { SCENE_PICKER_STYLES } from './styles-scenes.js';
export { OasisMark, IconChart, IconPalette, IconSpark, IconPane, IconVolume, IconMute } from './components/Icons.js';
export { icons as STUDIO_PAGE_ICONS } from './components/nav-icons.js';
export { STUDIO_DESTINATIONS, normalizeStudioSection } from './navigation.js';
export { CURRENCIES, createDefaultSnapshot } from './default-snapshot.js';
export type { OasisAppProps, TranslatorFn } from './App.js';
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
