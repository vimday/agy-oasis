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

function buildSwatchPreview(seed: OklchThemeSeed) {
  const tokens = generateThemeTokens(seed);
  return {
    tokens,
    preview: Object.freeze({
      s0: tokens.surfaces.s0, s1: tokens.surfaces.s1, s2: tokens.surfaces.s2, s3: tokens.surfaces.s3, s4: tokens.surfaces.s4,
      foreground: tokens.inks.foreground, mutedForeground: tokens.inks.mutedForeground,
      primary: tokens.accent.primary, border: tokens.borders.b2,
    }),
  };
}

function buildPresetMetaCache(): readonly ThemePresetMeta[] {
  if (cachedPresetMetaList) return cachedPresetMetaList;
  const list = Object.freeze(
    THEME_PRESETS.map((preset) => {
      const { tokens, preview } = buildSwatchPreview(preset.seed);
      const previewDark = preset.seeds?.dark ? buildSwatchPreview(preset.seeds.dark).preview : undefined;
      return Object.freeze({
        id: preset.id,
        name: preset.name,
        zhName: preset.zhName,
        description: preset.description,
        mode: preset.mode,
        ...(preset.adaptive ? { adaptive: true } : {}),
        ...(preset.flat ? { flat: true } : {}),
        ...(preset.school ? { school: preset.school } : {}),
        beamPaletteId: preset.beamPaletteId,
        seed: preset.seed,
        preview,
        ...(previewDark ? { previewDark } : {}),
        contrastReport: Object.freeze({ ...tokens.contrastReport }),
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
  return isThemePresetId(id) ? map[id] : map.atelier;
}

export function resolvePresetSeedForMode(
  presetId: ThemePresetId | string,
  mode: ThemeMode,
): OklchThemeSeed {
  const preset = getThemePreset(presetId);
  const picked = preset.seeds?.[mode] ?? preset.seed;
  return { ...picked };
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
    ...(overrides.accentL !== undefined || base.accentL !== undefined ? { accentL: overrides.accentL ?? base.accentL } : {}),
    warmth: overrides.warmth ?? base.warmth,
    ...(overrides.inkWarmth !== undefined || base.inkWarmth !== undefined ? { inkWarmth: overrides.inkWarmth ?? base.inkWarmth } : {}),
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

type LegacySeedSnap = Readonly<{
  surfaceHue: number; surfaceChroma: number; baseL: number; stepDeltaL: number;
  accentHue: number; accentChroma: number; warmth: number; contrast: number; inkWarmth?: number;
}>;

/** Exact historical preset snapshots before v2.31.x upgrades so unmodified cached configs upgrade cleanly without false slider-delta drift. */
const LEGACY_PRESET_SEEDS: Readonly<Record<string, readonly LegacySeedSnap[]>> = {
  prism: [
    { surfaceHue: 258, surfaceChroma: 0.0045, baseL: 0.976, stepDeltaL: 0.017, accentHue: 263, accentChroma: 0.21, warmth: -0.02, contrast: 1.04, inkWarmth: 0 },
    { surfaceHue: 264, surfaceChroma: 0.0145, baseL: 0.169, stepDeltaL: 0.019, accentHue: 236, accentChroma: 0.122, warmth: -0.02, contrast: 1.04, inkWarmth: 0 },
    { surfaceHue: 256, surfaceChroma: 0.009, baseL: 0.195, stepDeltaL: 0.019, accentHue: 234, accentChroma: 0.078, warmth: 0, contrast: 1.04, inkWarmth: 0.14 },
  ],
  flexoki: [
    { surfaceHue: 96, surfaceChroma: 0.014, baseL: 0.982, stepDeltaL: 0.02, accentHue: 192, accentChroma: 0.095, warmth: 0.12, contrast: 1.04, inkWarmth: 0 },
    { surfaceHue: 70, surfaceChroma: 0.0038, baseL: 0.166, stepDeltaL: 0.02, accentHue: 186, accentChroma: 0.076, warmth: 0.06, contrast: 1.04, inkWarmth: 0 },
  ],
  nocturne: [
    { surfaceHue: 278, surfaceChroma: 0.0105, baseL: 0.967, stepDeltaL: 0.021, accentHue: 294, accentChroma: 0.132, warmth: -0.02, contrast: 1.04, inkWarmth: 0 },
    { surfaceHue: 274, surfaceChroma: 0.0145, baseL: 0.172, stepDeltaL: 0.021, accentHue: 296, accentChroma: 0.104, warmth: -0.04, contrast: 1.04, inkWarmth: 0 },
  ],
  aperture: [
    { surfaceHue: 258, surfaceChroma: 0.0032, baseL: 0.181, stepDeltaL: 0.019, accentHue: 27, accentChroma: 0.185, warmth: 0, contrast: 1.05, inkWarmth: 0 },
  ],
};

const LEGACY_FLIP_ONLY_SEEDS: Readonly<Record<string, readonly LegacySeedSnap[]>> = {
  atelier: [
    { surfaceHue: 80, surfaceChroma: 0.0045, baseL: 0.964, stepDeltaL: 0.022, accentHue: 266, accentChroma: 0.105, warmth: 0.03, contrast: 1.03, inkWarmth: 0 },
  ],
};

function matchesLegacySeed(params: OklchThemeParams, snaps: readonly LegacySeedSnap[] | undefined): boolean {
  if (!snaps?.length) return false;
  const near = (a: number, b: number, eps = 0.0006) => Math.abs(a - b) <= eps;
  const iw = params.inkWarmth ?? 0;
  return snaps.some((s) =>
    near(params.surfaceHue, s.surfaceHue, 0.05) &&
    near(params.surfaceChroma, s.surfaceChroma) &&
    near(params.baseL, s.baseL) &&
    near(params.stepDeltaL, s.stepDeltaL) &&
    near(params.accentHue, s.accentHue, 0.05) &&
    near(params.accentChroma, s.accentChroma) &&
    near(params.warmth, s.warmth, 0.002) &&
    near(params.contrast, s.contrast, 0.002) &&
    near(iw, s.inkWarmth ?? 0, 0.005)
  );
}

/**
 * Converts `@agy-oasis/protocol` `OklchThemeParams` into a concrete `OklchThemeSeed`,
 * resolving `mode: 'auto'` (preferring live `systemMode`), honoring hand-tuned dual-polarity
 * seeds for adaptive presets while preserving user slider deltas, transparently upgrading
 * unmodified historical preset snapshots, and guarding light-to-dark inversions against muddy dark surfaces.
 */
export function seedFromOklchParams(
  params: OklchThemeParams,
  options: { presetId?: ThemePresetId; systemMode?: ThemeMode; dateOrHour?: Date | number } = {}
): OklchThemeSeed {
  const preset = options.presetId ? getThemePreset(options.presetId) : null;
  const autoFallback: ThemeMode = options.systemMode ?? (preset ? preset.mode : 'light');
  const resolvedMode: ThemeMode =
    params.mode === 'light' || params.mode === 'dark' ? params.mode : autoFallback;

  const paramsLooksDark = params.baseL < 0.5;
  const polarityFlipped = (resolvedMode === 'dark') !== paramsLooksDark;

  let baseSeed: OklchThemeSeed;
  const legacyDirect = Boolean(preset?.seeds && matchesLegacySeed(params, LEGACY_PRESET_SEEDS[preset.id]));
  const legacyFlipOnly = Boolean(preset?.seeds && polarityFlipped && matchesLegacySeed(params, LEGACY_FLIP_ONLY_SEEDS[preset.id]));
  if (preset?.seeds && (legacyDirect || legacyFlipOnly)) {
    const dstSeed = preset.seeds[resolvedMode];
    baseSeed = { ...dstSeed, radiusScale: params.radiusScale, fontWeightScale: params.fontWeightScale };
  } else if (preset?.seeds && polarityFlipped) {
    const srcSeed = paramsLooksDark ? preset.seeds.dark : preset.seeds.light;
    const dstSeed = preset.seeds[resolvedMode];
    const dAccentH = ((params.accentHue - srcSeed.accentHue + 540) % 360) - 180;
    const dAccentC = params.accentChroma - srcSeed.accentChroma;
    const dSurfC = params.surfaceChroma - srcSeed.surfaceChroma;
    const dContrast = params.contrast - srcSeed.contrast;
    const dWarmth = params.warmth - srcSeed.warmth;
    baseSeed = {
      mode: resolvedMode,
      surfaceHue: dstSeed.surfaceHue,
      surfaceChroma: Number(clamp(dstSeed.surfaceChroma + dSurfC, 0, 0.06).toFixed(4)),
      baseL: dstSeed.baseL,
      stepDeltaL: dstSeed.stepDeltaL,
      accentHue: (((dstSeed.accentHue + dAccentH) % 360) + 360) % 360,
      accentChroma: Number(clamp(dstSeed.accentChroma + dAccentC, 0.04, 0.24).toFixed(4)),
      ...(dstSeed.accentL !== undefined ? { accentL: dstSeed.accentL } : {}),
      warmth: Number(clamp(dstSeed.warmth + dWarmth, -1, 1).toFixed(3)),
      ...(dstSeed.inkWarmth !== undefined || (params.inkWarmth ?? 0) !== 0
        ? { inkWarmth: Number(clamp((dstSeed.inkWarmth ?? 0) + ((params.inkWarmth ?? 0) - (srcSeed.inkWarmth ?? 0)), -0.5, 1).toFixed(3)) }
        : {}),
      contrast: Number(clamp(dstSeed.contrast + dContrast, 0.7, 1.4).toFixed(3)),
      radiusScale: params.radiusScale,
      fontWeightScale: params.fontWeightScale,
    };
  } else {
    let adaptedBaseL = params.baseL;
    let adaptedSurfC = params.surfaceChroma;
    let adaptedStep = params.stepDeltaL;
    if (resolvedMode === 'dark' && adaptedBaseL > 0.45) {
      adaptedBaseL = Number(clamp(0.185 + (1 - clamp(adaptedBaseL, 0.85, 0.99)) * 0.4, 0.14, 0.24).toFixed(4));
      if (params.surfaceHue >= 68 && params.surfaceHue <= 118 && adaptedSurfC > 0.0055) adaptedSurfC = 0.0055;
      adaptedStep = Math.max(adaptedStep, 0.030);
    } else if (resolvedMode === 'light' && adaptedBaseL < 0.55) {
      adaptedBaseL = Number(clamp(0.955 + (0.2 - clamp(adaptedBaseL, 0.1, 0.3)) * 0.15, 0.92, 0.975).toFixed(4));
    }
    const rawPresetSeed = preset?.seeds?.[resolvedMode] ?? preset?.seed;
    const presetSeed = rawPresetSeed && rawPresetSeed.mode === resolvedMode ? rawPresetSeed : undefined;
    baseSeed = {
      mode: resolvedMode,
      surfaceHue: params.surfaceHue,
      surfaceChroma: adaptedSurfC,
      baseL: adaptedBaseL,
      stepDeltaL: adaptedStep,
      accentHue: params.accentHue,
      accentChroma: params.accentChroma,
      ...(presetSeed?.accentL !== undefined ? { accentL: presetSeed.accentL } : {}),
      warmth: params.warmth,
      ...(presetSeed?.inkWarmth !== undefined || (params.inkWarmth ?? 0) !== 0
        ? { inkWarmth: (params.inkWarmth ?? 0) !== 0 ? params.inkWarmth : presetSeed?.inkWarmth }
        : {}),
      contrast: params.contrast,
      radiusScale: params.radiusScale,
      fontWeightScale: params.fontWeightScale,
    };
  }

  return params.circadianWarmth
    ? applyCircadianShift(baseSeed, options.dateOrHour ?? new Date(), 0.55)
    : baseSeed;
}
