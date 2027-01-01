import type { AmbientWash, ComposerFocusStyle, GlassMaterial, ProseAccent, SurfaceStyle, SyntaxStyle, ThemePresetId, UserBubbleStyle } from '@agy-oasis/protocol/browser';

export interface ThemeParams {
  applyToHost?: boolean;
  applyTypographyToHost?: boolean;
  enabled?: boolean;
  mode?: 'auto' | 'light' | 'dark';
  preset: ThemePresetId;
  hue: number;
  chroma: number;
  lightness: number;
  stepDeltaL?: number;
  circadianWarmth?: boolean;
  compactLayout?: boolean;
  contrast: number;
  surfaceHue?: number;
  surfaceChroma?: number;
  warmth?: number;
  inkWarmth?: number;
  radiusScale?: number;
  fontWeightScale?: number;
  flatBorderless?: boolean;
  surfaceStyle?: SurfaceStyle;
  glassMaterial?: GlassMaterial;
  ambientWash?: AmbientWash;
  syntaxStyle?: SyntaxStyle;
  composerFocusStyle?: ComposerFocusStyle;
  proseAccent?: ProseAccent;
  surfaceGrain?: boolean;
  editorialHeadings?: boolean;
  userBubbleTint?: boolean;
  userBubbleStyle?: UserBubbleStyle;
  fontFamily?: string;
  monoFontFamily?: string;
  italicFontFamily?: string;
  codeFontSizePx?: number;
  ligatures?: boolean;
  fontFeatures?: string;
  italicComments?: boolean;
  italicKeywords?: boolean;
  fontThicken?: boolean;
  applyMonoToUi?: boolean;
  customCssTheme: string;
  customCssThemes: string[];
}

export interface FontDiscoverySnapshot {
  ok?: boolean;
  ghostty?: {
    found: boolean;
    path: string | null;
    families: string[];
    italicFamily: string | null;
    features: string[];
    fontThicken: boolean;
    fontSizePx: number | null;
  };
  nvim?: {
    found: boolean;
    paths: string[];
    guifont: string | null;
    italicComments: boolean;
    italicKeywords: boolean;
  };
  recommended?: {
    source: 'ghostty' | 'nvim' | 'ghostty+nvim' | 'kitty' | 'wezterm' | 'alacritty' | 'windows-terminal' | 'vscode';
    monoFontFamily: string;
    italicFontFamily: string;
    fontFeatures: string;
    ligatures: boolean;
    italicComments: boolean;
    italicKeywords: boolean;
    fontThicken: boolean;
    fontSizePx?: number;
    configPaths: string[];
  } | null;
  installedCodingFonts?: string[];
  installedUiFonts?: string[];
  platform?: string;
}
