export { buildThemeConfigPatch, presetColorPatch, presetThemeParams } from './theme-patch.js';
export type {
  AccentTokens,
  AmbientWash,
  AnsiPaletteTokens,
  BeamOrbPalette,
  BorderTokens,
  CircadianPhase,
  CompileThemeOptions,
  ComposerFocusStyle,
  ContrastReport,
  CustomCssThemeMeta,
  CustomCssThemeResult,
  GeneratedThemeTokens,
  GlassMaterial,
  InkTokens,
  InteractionTokens,
  LinearRgbColor,
  OklchColor,
  OklchThemeParams,
  OklchThemeSeed,
  PianoChassisTokens,
  ProseAccent,
  RadiusTokens,
  RgbColor,
  StatusTokens,
  SurfaceElevationTokens,
  SurfaceStyle,
  SyntaxStyle,
  SyntaxTokens,
  ThemeConfig,
  ThemeMode,
  ThemePreset,
  ThemePresetId,
  ThemePresetMeta,
  ThemePresetPreviewSwatches,
  ThemeSchool,
  TypographyScaleTokens,
  UserBubbleStyle
} from './types.js';

export {
  apcaContrast,
  clamp,
  contrastRatio,
  generateThemeTokens,
  hexToOklch,
  isInSrgbGamut,
  linearToSrgbChannel,
  normalizeHue,
  oklchToHex,
  oklchToLinearRgb,
  oklchToRgb,
  oklchToRgba,
  parseHexColor,
  relativeLuminance,
  rgbToHex,
  rgbToOklch,
  solveApcaOklch,
  solveContrastOklch,
  solveDualContrastOklch,
  srgbChannelToLinear
} from './oklch.js';

export {
  PRESET_SEEDS,
  THEME_PRESETS,
  THEME_PRESET_IDS,
  THEME_PRESET_MAP,
  applyCircadianShift,
  computeCircadianWarmth,
  generatePresetTokens,
  getPresetMeta,
  getThemePreset,
  isThemePresetId,
  listThemePresets,
  resolvePresetSeedForMode,
  resolveSeedFromPreset,
  seedFromOklchParams
} from './presets.js';
export type { CircadianCurveOptions, CircadianWarmthSample } from './presets.js';

export { applySyntaxStyle, isFlatMaterialPreset, resolvePresetSyntax, resolveSurfaceStyle } from './preset-syntax.js';
export { buildEditorialHeadingsCss, buildProseAccentCss, solveProseAccentTokens } from './css-editorial.js';
export type { ProseAccentTokens } from './css-editorial.js';
export { buildSurfaceGrainDataUri } from './host-css-layers.js';
export {
  applyThemeToDocument,
  clearThemeFromDocument,
  compileFromThemeConfig,
  compileSeedToCss,
  compileThemeCss,
  hashCss
} from './css-compiler.js';
export type { AppliedThemeHandle, ThemeMountOptions } from './css-compiler.js';
export {
  applyTypographyToDocument,
  clearTypographyFromDocument,
  syncStandaloneTypography,
} from './dom-applier.js';
export type { AppliedTypographyHandle } from './dom-applier.js';

export {
  DEFAULT_ITALIC_FALLBACKS,
  DEFAULT_MONO_FALLBACKS,
  DEFAULT_UI_FALLBACKS,
  DEFAULT_UI_SERIF_FALLBACKS,
  EDITORIAL_CJK_HIRAGINO_FAMILY,
  EDITORIAL_CJK_PLEX_FAMILY,
  EDITORIAL_CJK_SANS_FAMILY,
  EDITORIAL_CJK_SERIF_FAMILY,
  EDITORIAL_CJK_WENKAI_FAMILY,
  TYPOGRAPHY_PRESETS,
  buildEditorialCjkFontFace,
  buildGhosttyCompositeFontFace,
  buildSafeFontStack,
  compileStandaloneTypographyCss,
  compileTypographyRules,
  hasCustomTypography,
  parseOpenTypeFeatures,
  resolveTypographyVars,
  sanitizeFontName,
  typographyOptionsFromParams,
} from './typography.js';
export type { TypographyOptions, TypographyPreset } from './typography.js';

export { detectNativeHostIsDark, parseColorIsDark } from './polarity.js';
export { exportThemeConfig } from './theme-export.js';
export type { ThemeExportFormat, ThemeExportMeta } from './theme-export.js';

export {
  BUILTIN_CSS_THEME_IDS,
  CUSTOM_CSS_MAX_BYTES,
  CUSTOM_CSS_THEMES_MAX_COUNT,
  CUSTOM_CSS_THEME_ID_RE,
  CUSTOM_CSS_THEME_NAME_MAX_CHARS,
  DEFAULT_CSS_THEME_ID,
  THEME_INDEX_MAX_BYTES,
  isBuiltinCssThemeId,
  isValidCustomCssThemeId,
  isValidStoredThemeName,
  isValidUserCustomCssThemeId,
  normalizeCustomCss,
  validateThemeName
} from './custom-css-validation.js';
