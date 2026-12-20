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
    telemetryEnabled: cfg.telemetry.enabled,
    focusEnabled: cfg.telemetry.enabled && cfg.telemetry.focusChronometer,
    muted: sensory.muted,
    voice: sensory.acousticEngine === 'native-grand' ? 'grand' : sensory.acousticEngine,
    sensory: {
      volume: sensory.volume, scale: sensory.harmonicScale, pianoMode: sensory.pianoMode,
      pianoTypingMode: sensory.pianoTypingMode, pianoMelodyLoop: sensory.pianoMelodyLoop,
      pianoMelodyTrack: sensory.pianoMelodyTrack, entityMode: sensory.entityMode,
      instrumentArchetype: sensory.instrumentArchetype, origamiForm: sensory.origamiForm,
      activeEntityPackId: sensory.activeEntityPackId, desktopRelay: sensory.desktopRelay,
      borderBeam: cfg.theme.borderBeamEnabled, perimeterRing: cfg.theme.perimeterRingEnabled,
      screenMirrored: Boolean(sensory.autoMuteOnMirror && isScreenMirrored), nativeAudioAvailable: false,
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

// A host privacy or mirroring change takes effect before the next successful RPC.
export function resolveNativeSnapshot(
  ctx: StageRuntimeContext, base: StudioSnapshot, isDark: boolean, previous: StudioSnapshot | null,
): StudioSnapshot {
  const { config: { telemetry, sensory }, isScreenMirrored } = ctx.getState();
  const telemetryEnabled = telemetry.enabled && base.telemetryEnabled !== false;
  const focusEnabled = telemetryEnabled && telemetry.focusChronometer && base.focusEnabled !== false;
  const screenMirrored = Boolean(sensory.autoMuteOnMirror && (isScreenMirrored ?? base.sensory?.screenMirrored));
  if (previous && previous.hostAppearance?.isDark === isDark &&
      previous.telemetryEnabled === telemetryEnabled && previous.focusEnabled === focusEnabled &&
      Boolean(previous.sensory?.screenMirrored) === screenMirrored) return previous;
  const blank = !focusEnabled ? createDefaultSnapshot() : null;
  return {
    ...base, telemetryEnabled, focusEnabled,
    ...(!telemetryEnabled && blank && {
      sessions: [], requests: [], quota: blank.quota, todayUsage: undefined, activeOrbState: blank.activeOrbState,
    }),
    ...(blank && { chronometer: blank.chronometer, heatmap: [] }),
    sensory: base.sensory && { ...base.sensory, screenMirrored },
    hostAppearance: { ...base.hostAppearance, isDark, vars: base.hostAppearance?.vars ?? {} },
  };
}
