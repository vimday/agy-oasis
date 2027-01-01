import type {
  AmbientWash, ComposerFocusStyle, GlassMaterial, OklchThemeParams, ProseAccent, SurfaceStyle, SyntaxStyle, ThemeConfig, ThemePresetId, UserBubbleStyle,
} from '@agy-oasis/protocol';

export type {
  AmbientWash, ComposerFocusStyle, GlassMaterial, OklchThemeParams, ProseAccent, SurfaceStyle, SyntaxStyle, ThemeConfig, ThemePresetId, UserBubbleStyle,
};

export type ThemeMode = 'light' | 'dark';

export type CircadianPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface OklchColor {
  /** Perceptual lightness in [0, 1]. */
  l: number;
  /** Perceptual chroma in [0, ~0.4]. */
  c: number;
  /** Hue angle in degrees [0, 360). */
  h: number;
  /** Optional opacity in [0, 1]. */
  alpha?: number;
}

export interface RgbColor {
  /** 0..255 integer channel. */
  r: number;
  /** 0..255 integer channel. */
  g: number;
  /** 0..255 integer channel. */
  b: number;
}

export interface LinearRgbColor {
  r: number;
  g: number;
  b: number;
}

export interface OklchThemeSeed {
  mode: ThemeMode;
  surfaceHue: number;
  surfaceChroma: number;
  baseL: number;
  stepDeltaL: number;
  accentHue: number;
  accentChroma: number;
  /** Optional target lightness for primary accent (defaults to 0.72 dark / 0.48 light). */
  accentL?: number;
  /** Warmth shift in [-1, 1] (negative = cooler, positive = warmer). */
  warmth: number;
  /** Optional independent ink warmth in [-0.5, 1] (e.g. warm Fuji paper ink on dark navy). */
  inkWarmth?: number;
  /** Contrast multiplier in [0.7, 1.4] (1.0 = balanced default). */
  contrast: number;
  /** Border radius multiplier in [0.5, 1.5] (1.0 = default). */
  radiusScale: number;
  /** Typography weight multiplier in [0.85, 1.25] (1.0 = default). */
  fontWeightScale: number;
}

export interface SurfaceElevationTokens {
  /** Outer frame & left conversation sidebar. */
  s0: string;
  /** Serene main reading sheet (borderless AI prose). */
  s1: string;
  /** Half-step inlaid cards, code blocks, tables, active sidebar row. */
  s2: string;
  /** Focal composer surface & tactile user bubble. */
  s3: string;
  /** Floating popovers, menus, tooltips, selection pills. */
  s4: string;
}

export interface BorderTokens {
  b1: string;
  b2: string;
  hi: string;
}

export interface InteractionTokens {
  hover: string;
  hoverSolid: string;
  menuHover: string;
  pillBg: string;
  bubbleBg: string;
  bubbleBorder: string;
  cardShadow: string;
  floatShadow: string;
  scroll: string;
  scrollHover: string;
}

export interface InkTokens {
  foreground: string;
  secondaryForeground: string;
  mutedForeground: string;
  placeholder: string;
  sidebarForeground: string;
}

export interface AccentTokens {
  primary: string;
  primaryForeground: string;
  destructiveForeground: string;
  link: string;
  accent: string;
  accentForeground: string;
  secondary: string;
  muted: string;
  ring: string;
}

export interface AnsiPaletteTokens {
  black: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  white: string;
  brightBlack: string;
  brightRed: string;
  brightGreen: string;
  brightYellow: string;
  brightBlue: string;
  brightMagenta: string;
  brightCyan: string;
  brightWhite: string;
  cursor: string;
  selectionBg: string;
}

export interface StatusTokens {
  error: string;
  warning: string;
  success: string;
}

export interface RadiusTokens {
  sm: string;
  md: string;
  lg: string;
  xl: string;
  xxl: string;
}

export interface TypographyScaleTokens {
  baseWeight: number;
  mediumWeight: number;
  semiboldWeight: number;
}

export interface PianoChassisTokens {
  woodFrame: string;
  woodBevel: string;
  feltCrimson: string;
  whiteKeyTop: string;
  whiteKeyFace: string;
  whiteKeyEdge: string;
  blackKeyTop: string;
  blackKeySide: string;
  blackKeyShadow: string;
  brassPin: string;
  activeGlow: string;
}

export interface BeamOrbPalette {
  id: string;
  stops: readonly [string, string, string, string];
  glow: string;
  orbCore: string;
  orbHalo: string;
  orbAccent: string;
  waitingAmber: string;
}

export interface ContrastReport {
  foregroundOnS1: number;
  foregroundOnS2: number;
  foregroundOnS3: number;
  secondaryOnS1: number;
  mutedOnS1: number;
  sidebarOnS0: number;
  primaryOnS1: number;
  primaryForegroundOnPrimary: number;
  foregroundOnS1Lc: number;
  mutedOnS1Lc: number;
  primaryOnS1Lc: number;
  primaryForegroundOnPrimaryLc: number;
}

export interface SyntaxTokens {
  comment: string;
  keyword: string;
  string: string;
  number: string;
  fn: string;
  type: string;
  property: string;
  punct: string;
}

export interface GeneratedThemeTokens {
  mode: ThemeMode;
  surfaces: SurfaceElevationTokens;
  borders: BorderTokens;
  interactions: InteractionTokens;
  inks: InkTokens;
  accent: AccentTokens;
  status: StatusTokens;
  syntax: SyntaxTokens;
  ansi: AnsiPaletteTokens;
  radii: RadiusTokens;
  typography: TypographyScaleTokens;
  piano: PianoChassisTokens;
  beamOrb: BeamOrbPalette;
  contrastReport: ContrastReport;
}

export type ThemeSchool = 'flagship' | 'light' | 'flatDark' | 'classicDark';

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  zhName: string;
  description: string;
  mode: ThemeMode;
  adaptive?: boolean;
  flat?: boolean;
  school?: ThemeSchool;
  beamPaletteId: string;
  seed: OklchThemeSeed;
  seeds?: Readonly<{ light: Readonly<OklchThemeSeed>; dark: Readonly<OklchThemeSeed> }>;
}

export interface ThemePresetPreviewSwatches {
  readonly s0: string;
  readonly s1: string;
  readonly s2: string;
  readonly s3: string;
  readonly s4: string;
  readonly foreground: string;
  readonly mutedForeground: string;
  readonly primary: string;
  readonly border: string;
}

export interface ThemePresetMeta {
  readonly id: ThemePresetId;
  readonly name: string;
  readonly zhName: string;
  readonly description: string;
  readonly mode: ThemeMode;
  readonly adaptive?: boolean;
  readonly flat?: boolean;
  readonly school?: ThemeSchool;
  readonly beamPaletteId: string;
  readonly seed: Readonly<OklchThemeSeed>;
  readonly preview: ThemePresetPreviewSwatches;
  readonly previewDark?: ThemePresetPreviewSwatches;
  readonly contrastReport: Readonly<ContrastReport>;
}

export interface CompileThemeOptions {
  /** Attribute value written to `html[data-oasis-theme="..."]`. */
  themeId?: string;
  /** Enable deep cohesion styling for native sidebar rows & stream cards. */
  deepCards?: boolean;
  /** Enable compact spacing density overrides. */
  compactLayout?: boolean;
  /** Seamless flat borderless UI mode (removes structural dividers, drop shadows and bevels). */
  flatBorderless?: boolean;
  /** Surface architecture style: layered | hairline | framed | flat. */
  surfaceStyle?: SurfaceStyle;
  /** Overlay glass material: opaque | subtle | liquid. */
  glassMaterial?: GlassMaterial;
  /** Top canvas ambient wash: off | subtle | luminous. */
  ambientWash?: AmbientWash;
  /** Syntax emphasis style: preset | calm | mono. */
  syntaxStyle?: SyntaxStyle;
  /** Composer focus indicator style: auto | ring | line | none. */
  composerFocusStyle?: ComposerFocusStyle;
  /** Editorial dual-tone prose accent level: minimal | balanced | editorial. */
  proseAccent?: ProseAccent;
  /** Subtle static 0-fps matte surface grain texture on the main canvas. */
  surfaceGrain?: boolean;
  /** Contrasting display heading typography (serif display over sans prose or tight display sans over serif prose). */
  editorialHeadings?: boolean;
  /** Optional user bubble tint: hex color or numeric blend strength in [0, 1]. */
  userBubbleTint?: string | number;
  /** User chat bubble surface style: prism (diagonal corner sheen) | spine (right-edge dual rail) | matte (quiet borderless). */
  userBubbleStyle?: UserBubbleStyle;
  /** Optional UI font stack override. */
  fontFamily?: string;
  /** Optional monospace font stack override. */
  monoFontFamily?: string;
  /** Optional cursive/italic font stack override for comments & keywords (Ghostty/Neovim style). */
  italicFontFamily?: string;
  /** Optional code block font size in pixels (10..24). */
  codeFontSizePx?: number;
  /** Enable programming ligatures (`calt`/`liga`). Defaults to true. */
  ligatures?: boolean;
  /** OpenType feature tag list (e.g. `calt, liga, ss01`). */
  fontFeatures?: string;
  /** Render syntax comments & docstrings in cursive italic font. */
  italicComments?: boolean;
  /** Render syntax keywords in cursive italic font (Neovim ChadRC style). */
  italicKeywords?: boolean;
  /** Optical stroke thickening for macOS Retina monospace clarity (Ghostty `font-thicken`). */
  fontThicken?: boolean;
  /** Apply the configured ligature/cursive coding font stack across Antigravity chat & UI prose as well. */
  applyMonoToUi?: boolean;
  /** Optional base font size in pixels (11..20). */
  fontSizePx?: number;
  /** Optional font weight multiplier override (0.85..1.25). */
  fontWeightScale?: number;
  /** Optional custom CSS appended after generated tokens (browser-hole guard always wins). */
  customCss?: string;
}

export interface CustomCssThemeMeta {
  id: string;
  name: string;
  builtin: boolean;
  isDefault: boolean;
  path: string;
  modified: boolean;
  mtimeMs: number;
  bytes: number;
}

export interface CustomCssThemeResult {
  ok: true;
  themeId: string;
  theme: CustomCssThemeMeta;
  css: string;
  path: string;
  bytes: number;
  maxBytes: number;
  modified: boolean;
  builtin: boolean;
  builtinCss: string;
  fallback?: boolean;
  themes: CustomCssThemeMeta[];
}
