export interface TypographyPreset {
  readonly id:
    | 'native'
    | 'fira-maple'
    | 'ibm-plex-cn'
    | 'wenkai-studio'
    | 'hiragino-editorial'
    | 'swiss-workbench'
    | 'editorial-book'
    | 'apple-studio'
    | 'maple-cn'
    | 'jetbrains-mono'
    | 'monaspace'
    | 'iosevka';
  readonly name: string;
  readonly zhName: string;
  readonly description: string;
  readonly uiFontFamily?: string;
  readonly monoFontFamily: string;
  readonly italicFontFamily: string;
  readonly fontFeatures: string;
  readonly ligatures: boolean;
  readonly italicComments: boolean;
  readonly italicKeywords: boolean;
  readonly fontThicken: boolean;
  readonly editorialHeadings?: boolean;
}

export const EDITORIAL_CJK_SANS_FAMILY = 'OasisEditorialCJK';
export const EDITORIAL_CJK_SERIF_FAMILY = 'OasisEditorialCJKSerif';
export const EDITORIAL_CJK_PLEX_FAMILY = 'OasisPlexCJK';
export const EDITORIAL_CJK_WENKAI_FAMILY = 'OasisWenKaiCJK';
export const EDITORIAL_CJK_HIRAGINO_FAMILY = 'OasisHiraginoCJK';

export const DEFAULT_MONO_FALLBACKS: readonly string[] = Object.freeze([
  'FiraCode Nerd Font Mono', 'Fira Code', 'Maple Mono NF CN', 'Maple Mono', 'JetBrainsMono Nerd Font', 'JetBrains Mono',
  'SF Mono', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'ui-monospace', 'monospace',
]);

export const DEFAULT_ITALIC_FALLBACKS: readonly string[] = Object.freeze([
  'Maple Mono NF CN', 'Maple Mono', 'JetBrains Mono', 'Cascadia Code', 'Cascadia Mono', 'SF Mono', 'Menlo', 'Consolas', 'ui-monospace', 'monospace',
]);

export const DEFAULT_UI_FALLBACKS: readonly string[] = Object.freeze([
  'Inter', EDITORIAL_CJK_SANS_FAMILY, '-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'PingFang SC', 'sans-serif',
]);

export const DEFAULT_UI_SERIF_FALLBACKS: readonly string[] = Object.freeze([
  EDITORIAL_CJK_SERIF_FAMILY, 'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', 'Georgia', 'ui-serif', 'serif',
]);

export const TYPOGRAPHY_PRESETS: readonly TypographyPreset[] = Object.freeze([
  {
    id: 'native', name: 'Host Native', zhName: '原生默认',
    description: 'Preserve Antigravity default fonts without overrides.',
    monoFontFamily: '', italicFontFamily: '', fontFeatures: 'calt, liga',
    ligatures: true, italicComments: false, italicKeywords: false, fontThicken: false,
  },
  {
    id: 'fira-maple', name: 'FiraCode + Maple Cursive', zhName: 'FiraCode + Maple 连笔',
    description: 'Ghostty / Neovim pairing: crisp FiraCode ligatures with Maple Mono NF CN cursive italics & CJK.',
    monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: true, fontThicken: true,
  },
  {
    id: 'ibm-plex-cn', name: 'IBM Plex SC + FiraCode', zhName: '棱镜精密黑',
    description: 'Architectural Inter + IBM Plex Sans SC optical CJK paired with FiraCode ligatures and Maple cursive status.',
    uiFontFamily: `Inter, ${EDITORIAL_CJK_PLEX_FAMILY}, IBM Plex Sans SC, ${EDITORIAL_CJK_SANS_FAMILY}, -apple-system, PingFang SC, sans-serif`,
    monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: true, fontThicken: false,
  },
  {
    id: 'wenkai-studio', name: 'LXGW WenKai Studio', zhName: '霞鹜书房楷',
    description: 'Warm calligraphic LXGW WenKai CJK + Inter prose paired with Maple Mono cursive code (graceful Hiragino fallback).',
    uiFontFamily: `Inter, ${EDITORIAL_CJK_WENKAI_FAMILY}, LXGW WenKai, Hiragino Sans GB, ${EDITORIAL_CJK_SANS_FAMILY}, PingFang SC, sans-serif`,
    monoFontFamily: 'Maple Mono NF CN, Maple Mono',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false,
  },
  {
    id: 'hiragino-editorial', name: 'Hiragino Editorial', zhName: '冬青人文黑',
    description: 'Zero-install macOS humanist Hiragino Sans GB + SF Pro prose paired with FiraCode & Maple cursive italics.',
    uiFontFamily: `SF Pro Text, ${EDITORIAL_CJK_HIRAGINO_FAMILY}, Hiragino Sans GB, ${EDITORIAL_CJK_SANS_FAMILY}, -apple-system, PingFang SC, sans-serif`,
    monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: true, fontThicken: false,
  },
  {
    id: 'swiss-workbench', name: 'Swiss Workbench', zhName: '瑞士工程工作台',
    description: 'Inter + optically aligned local CJK sans paired with FiraCode ligatures and Maple cursive status.',
    uiFontFamily: `Inter, ${EDITORIAL_CJK_SANS_FAMILY}, -apple-system, SF Pro Text`,
    monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: true, fontThicken: false,
  },
  {
    id: 'editorial-book', name: 'Editorial Book', zhName: '书房排印长文',
    description: 'Magazine-grade serif prose (Newsreader / New York / Charter / Songti) paired with Maple Mono cursive code.',
    uiFontFamily: `Newsreader, ui-serif, Charter, ${EDITORIAL_CJK_SERIF_FAMILY}, Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, Georgia, serif`,
    monoFontFamily: 'Maple Mono NF CN, Maple Mono',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false, editorialHeadings: true,
  },
  {
    id: 'apple-studio', name: 'Apple Native Studio', zhName: 'Apple 原生精工',
    description: 'SF Pro Text + calibrated PingFang SC paired with SF Mono and Maple cursive accents.',
    uiFontFamily: `SF Pro Text, ${EDITORIAL_CJK_SANS_FAMILY}, -apple-system, BlinkMacSystemFont`,
    monoFontFamily: 'SF Mono, Maple Mono NF CN',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false,
  },
  {
    id: 'maple-cn', name: 'Maple Mono NF CN', zhName: 'Maple Mono 连笔中文',
    description: 'Rounded cursive programming ligatures with aligned 2:1 CJK glyphs.',
    monoFontFamily: 'Maple Mono NF CN, Maple Mono',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga, ss01',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: true,
  },
  {
    id: 'jetbrains-mono', name: 'JetBrains Mono', zhName: 'JetBrains Mono 经典',
    description: 'High x-height technical legibility with clean operator ligatures.',
    monoFontFamily: 'JetBrains Mono, JetBrainsMono Nerd Font, Maple Mono NF CN',
    italicFontFamily: 'JetBrains Mono, Maple Mono NF CN',
    fontFeatures: 'calt, liga, zero',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false,
  },
  {
    id: 'monaspace', name: 'Monaspace Neon + Radon', zhName: 'Monaspace 手写斜体',
    description: 'GitHub Monaspace texture healing with handwritten Radon comment italics.',
    monoFontFamily: 'Monaspace Neon, Monaspace Neon Var',
    italicFontFamily: 'Monaspace Radon, Monaspace Radon Var',
    fontFeatures: 'calt, liga, ss01, ss02, ss03',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false,
  },
  {
    id: 'iosevka', name: 'Iosevka Precision', zhName: 'Iosevka 精密窄体',
    description: 'Slender editorial monospace built for dense side-by-side diffs.',
    monoFontFamily: 'Iosevka Nerd Font Mono, Iosevka',
    italicFontFamily: 'Iosevka Nerd Font Mono, Iosevka',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false,
  },
]);

const CJK_RANGE = 'U+3000-30FF,U+3400-4DBF,U+4E00-9FFF,U+F900-FAFF,U+FF00-FFEF';

/**
 * Emits zero-FOUT local-only `@font-face` metric-override wrappers for CJK sans & serif so
 * Chinese punctuation & ideographs align cleanly to Latin cap-height & baseline with zero network I/O.
 */
export function buildEditorialCjkFontFace(): string {
  const sansMetrics = `unicode-range:${CJK_RANGE};size-adjust:95%;ascent-override:88%;descent-override:12%;line-gap-override:0%`;
  const plexMetrics = `unicode-range:${CJK_RANGE};size-adjust:96%;ascent-override:88%;descent-override:12%;line-gap-override:0%`;
  const wenkaiMetrics = `unicode-range:${CJK_RANGE};size-adjust:98%;ascent-override:88%;descent-override:12%;line-gap-override:0%`;
  const serifMetrics = `unicode-range:${CJK_RANGE};size-adjust:97%;ascent-override:88%;descent-override:12%;line-gap-override:0%`;
  return [
    `@font-face{font-family:'${EDITORIAL_CJK_SANS_FAMILY}';font-style:normal;font-weight:300 400;${sansMetrics};src:local('IBMPlexSansSC'),local('IBM Plex Sans SC'),local('PingFang SC Regular'),local('PingFangSC-Regular'),local('PingFang SC'),local('HarmonyOS Sans SC'),local('Noto Sans CJK SC Regular'),local('Source Han Sans SC'),local('Microsoft YaHei UI'),local('Microsoft YaHei')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_SANS_FAMILY}';font-style:normal;font-weight:500;${sansMetrics};src:local('IBMPlexSansSC-Medm'),local('IBM Plex Sans SC Medm'),local('IBM Plex Sans SC Medium'),local('PingFang SC Medium'),local('PingFangSC-Medium'),local('PingFang SC'),local('HarmonyOS Sans SC Medium'),local('Noto Sans CJK SC Medium'),local('Microsoft YaHei UI'),local('Microsoft YaHei')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_SANS_FAMILY}';font-style:normal;font-weight:600 700;${sansMetrics};src:local('IBMPlexSansSC-SmBld'),local('IBM Plex Sans SC SmBld'),local('IBM Plex Sans SC SemiBold'),local('PingFang SC Semibold'),local('PingFangSC-Semibold'),local('HarmonyOS Sans SC Bold'),local('Noto Sans CJK SC Bold'),local('Microsoft YaHei UI Bold'),local('Microsoft YaHei Bold')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_PLEX_FAMILY}';font-style:normal;font-weight:300 400;${plexMetrics};src:local('IBMPlexSansSC'),local('IBM Plex Sans SC'),local('IBMPlexSansSC-Regular')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_PLEX_FAMILY}';font-style:normal;font-weight:500;${plexMetrics};src:local('IBMPlexSansSC-Medm'),local('IBM Plex Sans SC Medm'),local('IBM Plex Sans SC Medium')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_PLEX_FAMILY}';font-style:normal;font-weight:600 700;${plexMetrics};src:local('IBMPlexSansSC-SmBld'),local('IBM Plex Sans SC SmBld'),local('IBMPlexSansSC-Bold'),local('IBM Plex Sans SC SemiBold')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_WENKAI_FAMILY}';font-style:normal;font-weight:300;${wenkaiMetrics};src:local('LXGWWenKai-Light'),local('LXGW WenKai Light')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_WENKAI_FAMILY}';font-style:normal;font-weight:400;${wenkaiMetrics};src:local('LXGWWenKai-Regular'),local('LXGW WenKai'),local('LXGW WenKai Screen')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_WENKAI_FAMILY}';font-style:normal;font-weight:500 700;${wenkaiMetrics};src:local('LXGWWenKai-Medium'),local('LXGW WenKai Medium'),local('LXGWWenKai-Bold')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_HIRAGINO_FAMILY}';font-style:normal;font-weight:300 400;${sansMetrics};src:local('HiraginoSansGB-W3'),local('Hiragino Sans GB W3'),local('Hiragino Sans GB')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_HIRAGINO_FAMILY}';font-style:normal;font-weight:500 700;${sansMetrics};src:local('HiraginoSansGB-W6'),local('Hiragino Sans GB W6'),local('PingFangSC-Medium')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_SANS_FAMILY}';font-style:italic;font-weight:300 400;${sansMetrics};src:local('IBMPlexSansSC'),local('IBM Plex Sans SC'),local('PingFang SC Regular'),local('PingFangSC-Regular'),local('PingFang SC'),local('HarmonyOS Sans SC'),local('Noto Sans CJK SC Regular'),local('Source Han Sans SC'),local('Microsoft YaHei UI'),local('Microsoft YaHei')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_SANS_FAMILY}';font-style:italic;font-weight:500 700;${sansMetrics};src:local('IBMPlexSansSC-SmBld'),local('IBM Plex Sans SC SmBld'),local('IBM Plex Sans SC Medium'),local('PingFang SC Semibold'),local('PingFangSC-Semibold'),local('HarmonyOS Sans SC Bold'),local('Noto Sans CJK SC Bold'),local('Microsoft YaHei UI Bold'),local('Microsoft YaHei Bold')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_PLEX_FAMILY}';font-style:italic;font-weight:300 400;${plexMetrics};src:local('IBMPlexSansSC'),local('IBM Plex Sans SC'),local('IBMPlexSansSC-Regular')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_PLEX_FAMILY}';font-style:italic;font-weight:500 700;${plexMetrics};src:local('IBMPlexSansSC-SmBld'),local('IBM Plex Sans SC SmBld'),local('IBMPlexSansSC-Bold'),local('IBM Plex Sans SC Medium')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_WENKAI_FAMILY}';font-style:italic;font-weight:300 400;${wenkaiMetrics};src:local('LXGWWenKai-Regular'),local('LXGW WenKai'),local('LXGW WenKai Screen')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_WENKAI_FAMILY}';font-style:italic;font-weight:500 700;${wenkaiMetrics};src:local('LXGWWenKai-Medium'),local('LXGW WenKai Medium'),local('LXGWWenKai-Bold')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_HIRAGINO_FAMILY}';font-style:italic;font-weight:300 400;${sansMetrics};src:local('HiraginoSansGB-W3'),local('Hiragino Sans GB W3'),local('Hiragino Sans GB')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_HIRAGINO_FAMILY}';font-style:italic;font-weight:500 700;${sansMetrics};src:local('HiraginoSansGB-W6'),local('Hiragino Sans GB W6'),local('PingFangSC-Medium')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_SERIF_FAMILY}';font-style:normal;font-weight:300 500;${serifMetrics};src:local('STSongti-SC-Regular'),local('Songti SC Regular'),local('Songti SC'),local('STSong'),local('HiraMinProN-W3'),local('Noto Serif CJK SC'),local('Source Han Serif SC'),local('SimSun')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_SERIF_FAMILY}';font-style:italic;font-weight:300 400;${serifMetrics};src:local('STSongti-SC-Regular'),local('Songti SC Regular'),local('Songti SC'),local('STSong'),local('HiraMinProN-W3'),local('Noto Serif CJK SC'),local('Source Han Serif SC'),local('SimSun')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_SERIF_FAMILY}';font-style:italic;font-weight:500 700;${serifMetrics};src:local('STSongti-SC-Bold'),local('Songti SC Bold'),local('HiraMinProN-W6'),local('Noto Serif CJK SC Bold'),local('Source Han Serif SC Bold'),local('SimSun')}`,
    `@font-face{font-family:'${EDITORIAL_CJK_SERIF_FAMILY}';font-style:normal;font-weight:600 700;${serifMetrics};src:local('STSongti-SC-Bold'),local('Songti SC Bold'),local('HiraMinProN-W6'),local('Noto Serif CJK SC Bold'),local('Source Han Serif SC Bold'),local('SimSun')}`,
  ].join('\n');
}
