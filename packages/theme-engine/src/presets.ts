import { clamp, generateThemeTokens } from './oklch.js';
import {
  PRESET_SEEDS,
  THEME_PRESETS,
  THEME_PRESET_IDS,
  THEME_PRESET_MAP,
  getThemePreset,
  isThemePresetId,
  listThemePresets
} from './presets-meta.js';
import type {
  CircadianPhase,
  GeneratedThemeTokens,
  OklchThemeParams,
  OklchThemeSeed,
  ThemeMode,
  ThemePresetId,
  ThemePresetMeta
} from './types.js';

export {
  PRESET_SEEDS,
  THEME_PRESETS,
  THEME_PRESET_IDS,
  THEME_PRESET_MAP,
  getThemePreset,
  isThemePresetId,
  listThemePresets
};

let cachedPresetMetaList: readonly ThemePresetMeta[] | null = null;
let cachedPresetMetaMap: Readonly<Record<ThemePresetId, ThemePresetMeta>> | null = null;

function buildPresetMetaCache(): readonly ThemePresetMeta[] {
  if (cachedPresetMetaList) return cachedPresetMetaList;
  const list = Object.freeze(
    THEME_PRESETS.map((preset) => {
      const tokens = generateThemeTokens(preset.seed);
      return Object.freeze({
        id: preset.id,
        name: preset.name,
        zhName: preset.zhName,
        description: preset.description,
        mode: preset.mode,
        beamPaletteId: preset.beamPaletteId,
        seed: preset.seed,
        preview: Object.freeze({
          s0: tokens.surfaces.s0,
          s1: tokens.surfaces.s1,
          s2: tokens.surfaces.s2,
          s3: tokens.surfaces.s3,
          s4: tokens.surfaces.s4,
          foreground: tokens.inks.foreground,
          mutedForeground: tokens.inks.mutedForeground,
          primary: tokens.accent.primary,
          border: tokens.borders.b2
        }),
        contrastReport: Object.freeze({ ...tokens.contrastReport })
      });
    })
  );
  cachedPresetMetaList = list;
  cachedPresetMetaMap = Object.freeze(
    Object.fromEntries(list.map((meta) => [meta.id, meta])) as Record<ThemePresetId, ThemePresetMeta>
  );
  return list;
}

export function getPresetMeta(): readonly ThemePresetMeta[];
export function getPresetMeta(id: ThemePresetId | string): ThemePresetMeta;
export function getPresetMeta(
  id?: ThemePresetId | string
): ThemePresetMeta | readonly ThemePresetMeta[] {
  const list = buildPresetMetaCache();
  if (id === undefined) return list;
  const map = cachedPresetMetaMap!;
  return isThemePresetId(id) ? map[id] : map.mist;
}

export function resolveSeedFromPreset(
  presetId: ThemePresetId | string,
  overrides?: Partial<OklchThemeSeed>
): OklchThemeSeed {
  const base = getThemePreset(presetId).seed;
  if (!overrides) return { ...base };
  return {
    mode: overrides.mode === 'light' || overrides.mode === 'dark' ? overrides.mode : base.mode,
    surfaceHue: overrides.surfaceHue ?? base.surfaceHue,
    surfaceChroma: overrides.surfaceChroma ?? base.surfaceChroma,
    baseL: overrides.baseL ?? base.baseL,
    stepDeltaL: overrides.stepDeltaL ?? base.stepDeltaL,
    accentHue: overrides.accentHue ?? base.accentHue,
    accentChroma: overrides.accentChroma ?? base.accentChroma,
    warmth: overrides.warmth ?? base.warmth,
    contrast: overrides.contrast ?? base.contrast,
    radiusScale: overrides.radiusScale ?? base.radiusScale,
    fontWeightScale: overrides.fontWeightScale ?? base.fontWeightScale
  };
}

export function generatePresetTokens(
  presetId: ThemePresetId | string,
  overrides?: Partial<OklchThemeSeed>
): GeneratedThemeTokens {
  return generateThemeTokens(resolveSeedFromPreset(presetId, overrides));
}

export interface CircadianCurveOptions {
  /** Minimum warmth (coolest midday point), default -0.2. */
  minWarmth?: number;
  /** Maximum warmth (warmest night point), default 0.65. */
  maxWarmth?: number;
  /** Hour (0..24) with coolest daylight temperature, default 13.0 (1 PM). */
  peakCoolHour?: number;
  /** Daylight start hour for suggested light mode, default 6.5. */
  sunriseHour?: number;
  /** Daylight end hour for suggested dark mode, default 19.0. */
  sunsetHour?: number;
}

export interface CircadianWarmthSample {
  hour: number;
  warmth: number;
  phase: CircadianPhase;
  suggestedMode: ThemeMode;
  suggestedPresetId: ThemePresetId;
}

/**
 * Computes a smooth cosine circadian warmth shift across the 24-hour solar cycle.
 * Coolest near solar noon (~13:00), warmest late at night (~01:00).
 */
export function computeCircadianWarmth(
  dateOrHour: Date | number = new Date(),
  options: CircadianCurveOptions = {}
): CircadianWarmthSample {
  const rawHour =
    dateOrHour instanceof Date
      ? dateOrHour.getHours() + dateOrHour.getMinutes() / 60
      : Number(dateOrHour);
  const hour = Number.isFinite(rawHour) ? ((rawHour % 24) + 24) % 24 : 12;

  const minWarmth = clamp(options.minWarmth ?? -0.2, -1, 1);
  const maxWarmth = clamp(options.maxWarmth ?? 0.65, -1, 1);
  const peakCoolHour = options.peakCoolHour ?? 13;
  const sunriseHour = options.sunriseHour ?? 6.5;
  const sunsetHour = options.sunsetHour ?? 19;

  // 0 at peakCoolHour, 1 twelve hours opposite peakCoolHour.
  const angle = ((hour - peakCoolHour) / 24) * Math.PI * 2;
  const nightFactor = (1 - Math.cos(angle)) * 0.5;
  const warmth = Number(clamp(minWarmth + (maxWarmth - minWarmth) * nightFactor, -1, 1).toFixed(3));

  let phase: CircadianPhase;
  if (hour >= 5 && hour < 8.5) phase = 'dawn';
  else if (hour >= 8.5 && hour < 17.5) phase = 'day';
  else if (hour >= 17.5 && hour < 21) phase = 'dusk';
  else phase = 'night';

  const suggestedMode: ThemeMode = hour >= sunriseHour && hour < sunsetHour ? 'light' : 'dark';
  const suggestedPresetId: ThemePresetId =
    phase === 'dawn' ? 'mist'
      : phase === 'day' ? 'alabaster'
        : phase === 'dusk' ? 'vesper'
          : 'obsidian';

  return { hour, warmth, phase, suggestedMode, suggestedPresetId };
}

export function applyCircadianShift(
  seed: OklchThemeSeed,
  dateOrHour: Date | number = new Date(),
  strength = 0.5,
  options?: CircadianCurveOptions
): OklchThemeSeed {
  const blend = clamp(strength, 0, 1);
  if (blend === 0) return { ...seed };
  const sample = computeCircadianWarmth(dateOrHour, options);
  const nextWarmth = clamp(seed.warmth + (sample.warmth - seed.warmth) * blend, -1, 1);
  return { ...seed, warmth: Number(nextWarmth.toFixed(3)) };
}

/**
 * Converts `@agy-oasis/protocol` `OklchThemeParams` into a concrete `OklchThemeSeed`,
 * resolving `mode: 'auto'` (preferring live `systemMode`) and adapting `baseL` to the target polarity.
 */
export function seedFromOklchParams(
  params: OklchThemeParams,
  options: { presetId?: ThemePresetId; systemMode?: ThemeMode; dateOrHour?: Date | number } = {}
): OklchThemeSeed {
  const autoFallback: ThemeMode =
    options.systemMode ?? (options.presetId ? getThemePreset(options.presetId).mode : 'light');
  const resolvedMode: ThemeMode =
    params.mode === 'light' || params.mode === 'dark' ? params.mode : autoFallback;

  let adaptedBaseL = params.baseL;
  if (resolvedMode === 'dark' && adaptedBaseL > 0.45) {
    adaptedBaseL = Number(clamp(0.185 + (1 - clamp(adaptedBaseL, 0.85, 0.99)) * 0.4, 0.14, 0.24).toFixed(4));
  } else if (resolvedMode === 'light' && adaptedBaseL < 0.55) {
    adaptedBaseL = Number(clamp(0.955 + (0.2 - clamp(adaptedBaseL, 0.1, 0.3)) * 0.15, 0.92, 0.975).toFixed(4));
  }

  const baseSeed: OklchThemeSeed = {
    mode: resolvedMode,
    surfaceHue: params.surfaceHue,
    surfaceChroma: params.surfaceChroma,
    baseL: adaptedBaseL,
    stepDeltaL: params.stepDeltaL,
    accentHue: params.accentHue,
    accentChroma: params.accentChroma,
    warmth: params.warmth,
    contrast: params.contrast,
    radiusScale: params.radiusScale,
    fontWeightScale: params.fontWeightScale
  };

  return params.circadianWarmth
    ? applyCircadianShift(baseSeed, options.dateOrHour ?? new Date(), 0.55)
    : baseSeed;
}
