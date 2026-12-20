import { createDefaultSnapshot, type StudioSnapshot } from '@agy-oasis/studio-ui';
import { detectNativeHostLang } from '../shadow-theme.js';
import type { StageRuntimeContext } from '../types.js';

export function canDismissNativePage(event: KeyboardEvent): boolean {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return false;
  const origin = (event.composedPath?.()[0] ?? event.target) as HTMLElement | null;
  return !origin?.isContentEditable && !origin?.closest?.('input,textarea,select,[role="combobox"],[role="dialog"]');
}

export function buildFallbackSnapshot(ctx: StageRuntimeContext): StudioSnapshot {
  const base = createDefaultSnapshot();
  const { config: cfg, isScreenMirrored } = ctx.getState();
  const { sensory } = cfg;
  const p = cfg.theme.params;
  return {
    ...base,
    scene: cfg.scene,
    muted: sensory.muted,
    voice: sensory.acousticEngine === 'native-grand' ? 'grand' : sensory.acousticEngine,
    sensory: {
      volume: sensory.volume, scale: sensory.harmonicScale, pianoMode: sensory.pianoMode,
      pianoTypingMode: sensory.pianoTypingMode, pianoMelodyLoop: sensory.pianoMelodyLoop,
      pianoMelodyTrack: sensory.pianoMelodyTrack, entityMode: sensory.entityMode,
      instrumentArchetype: sensory.instrumentArchetype, origamiForm: sensory.origamiForm,
      activeEntityPackId: sensory.activeEntityPackId, desktopRelay: sensory.desktopRelay,
      borderBeam: cfg.theme.borderBeamEnabled, perimeterRing: cfg.theme.perimeterRingEnabled,
      screenMirrored: Boolean(isScreenMirrored), nativeAudioAvailable: false,
    },
    currency: cfg.telemetry.currency,
    language: cfg.locale.locale,
    translateHostUi: cfg.locale.translateHostUi,
    hudShowExportMd: cfg.telemetry.hudShowExportMd,
    hudShowCompactButton: cfg.telemetry.hudShowCompactButton,
    theme: {
      ...base.theme, customCssTheme: cfg.theme.customCssThemeId ?? 'default',
      applyToHost: cfg.theme.applyToHost, enabled: cfg.theme.enabled, mode: p.mode, preset: cfg.theme.preset,
      stepDeltaL: p.stepDeltaL, circadianWarmth: p.circadianWarmth,
      hue: p.accentHue, chroma: p.accentChroma, lightness: p.baseL, contrast: p.contrast,
      surfaceHue: p.surfaceHue, surfaceChroma: p.surfaceChroma, warmth: p.warmth, radiusScale: p.radiusScale,
    },
    hostAppearance: { isDark: ctx.isDark(), vars: {}, lang: detectNativeHostLang(ctx.doc) },
  };
}
