import type { OklchThemeSeed, ThemePreset, ThemePresetId } from './types.js';

export const THEME_PRESET_IDS: readonly ThemePresetId[] = Object.freeze([
  'mist',
  'alabaster',
  'moss',
  'obsidian',
  'vesper',
  'spacewalk',
  'cyberpunk'
]);

export const THEME_PRESETS: readonly ThemePreset[] = Object.freeze([
  Object.freeze({
    id: 'mist',
    name: 'Mist',
    zhName: '宣纸晨雾',
    description: 'Soft xuan-paper morning mist with quiet celadon ink accents.',
    mode: 'light',
    beamPaletteId: 'celadon-mist',
    seed: Object.freeze({
      mode: 'light',
      surfaceHue: 86,
      surfaceChroma: 0.011,
      baseL: 0.958,
      stepDeltaL: 0.026,
      accentHue: 186,
      accentChroma: 0.095,
      warmth: 0.14,
      contrast: 1.0,
      radiusScale: 1.0,
      fontWeightScale: 1.0
    })
  }),
  Object.freeze({
    id: 'alabaster',
    name: 'Alabaster',
    zhName: '暖白陶瓷',
    description: 'Warm ceramic studio paper with kiln-terracotta focal accents.',
    mode: 'light',
    beamPaletteId: 'terracotta-warm',
    seed: Object.freeze({
      mode: 'light',
      surfaceHue: 74,
      surfaceChroma: 0.015,
      baseL: 0.962,
      stepDeltaL: 0.028,
      accentHue: 40,
      accentChroma: 0.125,
      warmth: 0.28,
      contrast: 1.0,
      radiusScale: 1.0,
      fontWeightScale: 1.0
    })
  }),
  Object.freeze({
    id: 'moss',
    name: 'Moss',
    zhName: '松针暗绿',
    description: 'Deep pine-needle botanical dark surfaces with serene jade highlights.',
    mode: 'dark',
    beamPaletteId: 'forest-jade',
    seed: Object.freeze({
      mode: 'dark',
      surfaceHue: 158,
      surfaceChroma: 0.018,
      baseL: 0.196,
      stepDeltaL: 0.032,
      accentHue: 154,
      accentChroma: 0.125,
      warmth: 0.0,
      contrast: 1.0,
      radiusScale: 1.0,
      fontWeightScale: 1.0
    })
  }),
  Object.freeze({
    id: 'obsidian',
    name: 'Obsidian',
    zhName: '曜石暗夜',
    description: 'Warm volcanic stone charcoal with restrained iris illumination.',
    mode: 'dark',
    beamPaletteId: 'obsidian-iris',
    seed: Object.freeze({
      mode: 'dark',
      surfaceHue: 68,
      surfaceChroma: 0.008,
      baseL: 0.188,
      stepDeltaL: 0.03,
      accentHue: 278,
      accentChroma: 0.132,
      warmth: 0.12,
      contrast: 1.0,
      radiusScale: 1.0,
      fontWeightScale: 1.0
    })
  }),
  Object.freeze({
    id: 'vesper',
    name: 'Vesper',
    zhName: '暮蓝夜曲',
    description: 'Dusk indigo nocturne with clear twilight cobalt-periwinkle accents.',
    mode: 'dark',
    beamPaletteId: 'vesper-cobalt',
    seed: Object.freeze({
      mode: 'dark',
      surfaceHue: 252,
      surfaceChroma: 0.018,
      baseL: 0.194,
      stepDeltaL: 0.032,
      accentHue: 238,
      accentChroma: 0.135,
      warmth: -0.15,
      contrast: 1.0,
      radiusScale: 1.0,
      fontWeightScale: 1.0
    })
  }),
  Object.freeze({
    id: 'spacewalk',
    name: 'Spacewalk',
    zhName: '太空漫步',
    description: 'Deep orbital midnight-indigo surfaces with luminous cyan-starlight accents.',
    mode: 'dark',
    beamPaletteId: 'spacewalk-orbital',
    seed: Object.freeze({
      mode: 'dark',
      surfaceHue: 252,
      surfaceChroma: 0.022,
      baseL: 0.145,
      stepDeltaL: 0.032,
      accentHue: 205,
      accentChroma: 0.145,
      warmth: -0.2,
      contrast: 1.05,
      radiusScale: 1.0,
      fontWeightScale: 1.0
    })
  }),
  Object.freeze({
    id: 'cyberpunk',
    name: 'Cyberpunk',
    zhName: '赛博朋克',
    description: 'Deep neon-noir obsidian-violet surfaces with electric magenta-rose accents.',
    mode: 'dark',
    beamPaletteId: 'cyberpunk-neon',
    seed: Object.freeze({
      mode: 'dark',
      surfaceHue: 288,
      surfaceChroma: 0.026,
      baseL: 0.13,
      stepDeltaL: 0.032,
      accentHue: 332,
      accentChroma: 0.19,
      warmth: -0.15,
      contrast: 1.1,
      radiusScale: 1.0,
      fontWeightScale: 1.0
    })
  })
]);

export const THEME_PRESET_MAP: Readonly<Record<ThemePresetId, ThemePreset>> = Object.freeze(
  Object.fromEntries(THEME_PRESETS.map((preset) => [preset.id, preset])) as Record<ThemePresetId, ThemePreset>
);

export function isThemePresetId(id: unknown): id is ThemePresetId {
  return typeof id === 'string' && Object.hasOwn(THEME_PRESET_MAP, id);
}

export function getThemePreset(id: ThemePresetId | string): ThemePreset {
  if (isThemePresetId(id)) {
    return THEME_PRESET_MAP[id];
  }
  return THEME_PRESET_MAP.mist;
}

export function listThemePresets(): readonly ThemePreset[] {
  return THEME_PRESETS;
}

export const PRESET_SEEDS: Readonly<Record<ThemePresetId, Readonly<OklchThemeSeed>>> = Object.freeze(
  Object.fromEntries(THEME_PRESETS.map((preset) => [preset.id, preset.seed])) as Record<
    ThemePresetId,
    Readonly<OklchThemeSeed>
  >
);
