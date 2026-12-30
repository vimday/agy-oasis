import { THEME_SPATIAL_FLAT_CSS, THEME_SPATIAL_GLASS_CSS } from './preset-syntax.js';
import type { AmbientWash, GeneratedThemeTokens, GlassMaterial, SurfaceStyle } from './types.js';

export function resolveGlassMaterial(
  s4: string,
  isDark: boolean,
  material: GlassMaterial = 'liquid',
): { glassBg: string; glassFilter: string; glassHi: string } {
  if (material === 'opaque') {
    return {
      glassBg: s4,
      glassFilter: 'none',
      glassHi: isDark
        ? 'inset 0 1px 0 color-mix(in srgb, #fff 7%, transparent)'
        : 'inset 0 1px 0 rgba(255,255,255,0.9)',
    };
  }
  if (material === 'subtle') {
    return {
      glassBg: isDark ? `color-mix(in srgb, ${s4} 91%, transparent)` : `color-mix(in srgb, ${s4} 94%, transparent)`,
      glassFilter: 'blur(10px) saturate(120%)',
      glassHi: isDark
        ? 'inset 0 1px 0 color-mix(in srgb, #fff 8%, transparent)'
        : 'inset 0 1px 0 rgba(255,255,255,0.86)',
    };
  }
  return {
    glassBg: isDark ? `color-mix(in srgb, ${s4} 82%, transparent)` : `color-mix(in srgb, ${s4} 88%, transparent)`,
    glassFilter: 'blur(20px) saturate(145%)',
    glassHi: isDark
      ? 'inset 0 1px 0 color-mix(in srgb, #fff 10%, transparent), inset 1px 0 0 color-mix(in srgb, #fff 4%, transparent)'
      : 'inset 0 1px 0 rgba(255,255,255,0.88), inset 1px 0 0 rgba(255,255,255,0.52)',
  };
}

export function buildAmbientWashCss(
  rootSel: string,
  isDark: boolean,
  wash: AmbientWash = 'subtle',
  themeId?: string,
): string {
  const strongRule = isDark
    ? `${rootSel} :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(strong,b){font-weight:600;color:color-mix(in srgb,var(--foreground) 94%,#fff 6%)}`
    : '';
  if (wash === 'off') return strongRule;
  const [p1, p2] = isDark
    ? (wash === 'luminous' ? ['10.5%', '7.4%'] : ['6.2%', '4.4%'])
    : (wash === 'luminous' ? ['7.6%', '5.6%'] : ['4.2%', '3.2%']);
  const p3 = isDark ? (wash === 'luminous' ? '7.2%' : '4.8%') : (wash === 'luminous' ? '4.8%' : '3.2%');
  const prismLobe = themeId === 'prism'
    ? `,radial-gradient(ellipse 46% 180px at 78% -18px,color-mix(in srgb,var(--oasis-syn-keyword) ${p3},transparent),transparent 72%)`
    : '';
  const washRule = `${rootSel} :is(.agy-sheet,[data-testid="conversation-view"]:not(.agy-sheet *)):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-image:radial-gradient(ellipse 68% 220px at 26% -30px,color-mix(in srgb,var(--primary) ${p1},transparent),transparent 72%),radial-gradient(ellipse 58% 240px at 82% 96%,color-mix(in srgb,var(--oasis-theme-week) ${p2},transparent),transparent 74%)${prismLobe}}`;
  return strongRule ? `${washRule}\n${strongRule}` : washRule;
}

/**
 * In-App Spatial Depth layer ("Borderless with Optical Depth"):
 * native CSS mask-image top/bottom scroll feathering on the message viewport (works on
 * Flex-sibling headers with zero dirty shadows), solid architectural matte composer in Dark
 * mode (zero fake transparency or colliding white top hairlines), and tactile porcelain lift
 * + micro-porcelain highlight strictly in Light mode.
 */
export function buildSpatialGlassCss(
  rootSel: string,
  isDark: boolean,
  material: GlassMaterial = 'liquid',
  surfaceStyle: SurfaceStyle = 'layered',
): string {
  if (material === 'opaque') return '';
  const isLiq = material === 'liquid';
  const base = THEME_SPATIAL_GLASS_CSS.replaceAll('__R__', rootSel);
  if (isDark) {
    // Dark mode stays solid matte with real +8..+10 RGB architectural weight (never diluted or white-lined)
    return surfaceStyle === 'flat'
      ? `${base}\n${rootSel}[data-oasis-theme] .surface-composer-card{background-color:var(--oasis-s3)!important}`
      : base;
  }
  const dockBg = isLiq ? 'color-mix(in srgb,#fff 82%,var(--oasis-s1))' : 'color-mix(in srgb,#fff 88%,var(--oasis-s1))';
  const dockShadow = surfaceStyle === 'flat' ? ';box-shadow:inset 0 1px 0 rgba(255,255,255,.92),0 6px 20px -12px rgba(15,23,42,.09)!important' : '';
  const lightDock = `${rootSel}[data-oasis-theme] .surface-composer-card{background-color:${dockBg}!important${dockShadow}}`;
  if (surfaceStyle !== 'flat') return `${base}\n${lightDock}`;
  return `${base}\n${lightDock}${THEME_SPATIAL_FLAT_CSS
    .replaceAll('__R__', rootSel)
    .replaceAll('__SHEEN__', 'inset 0 1px 0 rgba(255,255,255,.80)')
    .replaceAll('__CARD_BG__', 'color-mix(in srgb,#fff 66%,var(--oasis-s1))')}`;
}

export function buildVscodeExtraEntries(tokens: GeneratedThemeTokens): ReadonlyArray<readonly [string, string]> {
  const a = tokens.ansi;
  const ansiKeys = ['Black', 'Red', 'Green', 'Yellow', 'Blue', 'Magenta', 'Cyan', 'White'] as const;
  return [
    ['editor-lineHighlightBackground', 'var(--oasis-hover)'],
    ['editor-selectionBackground', a.selectionBg],
    ['editor-findMatchHighlightBackground', 'color-mix(in srgb,var(--warning) 24%,transparent)'],
    ['editorCursor-foreground', a.cursor],
    ['editorLineNumber-foreground', 'var(--muted-foreground)'],
    ['editorLineNumber-activeForeground', 'var(--foreground)'],
    ['editorIndentGuide-background1', 'var(--oasis-b1)'],
    ['editorIndentGuide-activeBackground1', 'var(--oasis-b2)'],
    ['editorStickyScroll-background', 'var(--oasis-s0)'],
    ['scrollbarSlider-background', 'var(--oasis-scroll)'],
    ['scrollbarSlider-hoverBackground', 'var(--oasis-scroll-hover)'],
    ['diffEditor-insertedLineBackground', 'color-mix(in srgb,var(--success) 9%,transparent)'],
    ['diffEditor-removedLineBackground', 'color-mix(in srgb,var(--error) 9%,transparent)'],
    ['diffEditor-diagonalFill', 'var(--oasis-b1)'],
    ['editorGutter-addedBackground', 'var(--success)'],
    ['editorGutter-modifiedBackground', 'var(--warning)'],
    ['editorGutter-deletedBackground', 'var(--error)'],
    ['gitDecoration-addedResourceForeground', 'var(--success)'],
    ['gitDecoration-modifiedResourceForeground', 'var(--warning)'],
    ['gitDecoration-deletedResourceForeground', 'var(--error)'],
    ['terminalCursor-foreground', a.cursor],
    ['terminal-selectionBackground', a.selectionBg],
    ...ansiKeys.map((k): readonly [string, string] => [`terminal-ansi${k}`, a[k.toLowerCase() as keyof typeof a]]),
    ...ansiKeys.map((k): readonly [string, string] => [`terminal-ansiBright${k}`, a[`bright${k}` as keyof typeof a]]),
  ];
}

export const THEME_DIFF_AND_DIALOG_CSS = `
__R__{accent-color:var(--primary)}
__R__ :is([role="menuitem"],[role="option"],.agy-overlay-item,[data-testid="ask-question-option"],a){transition:background-color var(--oasis-dur-press,120ms) var(--oasis-ease),color var(--oasis-dur-press,120ms) var(--oasis-ease)}
__R__ pre{line-height:1.62;tab-size:2}
__R__ :is([role="dialog"],[role="alertdialog"],dialog):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor):not([data-oasis-root]):not([data-oasis-root] *){background-color:var(--oasis-glass-bg)!important;backdrop-filter:__GLASS_FILTER__!important;-webkit-backdrop-filter:__GLASS_FILTER__!important;color:var(--foreground)!important;border:1px solid color-mix(in srgb,var(--foreground) 12%,transparent)!important;box-shadow:var(--oasis-glass-hi),var(--oasis-shadow-float)!important}
__R__[data-oasis-theme] :is(.hljs-addition,.token.inserted,[data-diff-line="added"],.diff-add,.diff-line-add){background-color:color-mix(in srgb,var(--success) 13%,transparent)!important;color:color-mix(in srgb,var(--success) 34%,var(--foreground))!important;box-shadow:inset 2px 0 0 color-mix(in srgb,var(--success) 75%,transparent)!important}
__R__[data-oasis-theme] :is(.hljs-deletion,.token.deleted,[data-diff-line="removed"],.diff-del,.diff-line-del){background-color:color-mix(in srgb,var(--error) 13%,transparent)!important;color:color-mix(in srgb,var(--error) 34%,var(--foreground))!important;box-shadow:inset 2px 0 0 color-mix(in srgb,var(--error) 75%,transparent)!important}
__R__ :is([data-oasis-syn="comment"],.tok-comment){color:var(--oasis-syn-comment)!important}
__R__ :is([data-oasis-syn="keyword"],.tok-keyword,.tok-controlKeyword){color:var(--oasis-syn-keyword)!important}
__R__ :is([data-oasis-syn="string"],.tok-string,.tok-string2){color:var(--oasis-syn-string)!important}
__R__ :is([data-oasis-syn="number"],.tok-number,.tok-bool,.tok-atom){color:var(--oasis-syn-number)!important}
__R__ :is([data-oasis-syn="fn"],.tok-function,.tok-variableName.tok-definition){color:var(--oasis-syn-fn)!important}
__R__ :is([data-oasis-syn="type"],.tok-typeName,.tok-className){color:var(--oasis-syn-type)!important}
__R__ :is([data-oasis-syn="property"],.tok-propertyName,.tok-variableName){color:var(--oasis-syn-property)!important}
__R__ :is([data-oasis-syn="punct"],.tok-operator,.tok-punctuation){color:var(--oasis-syn-punct)!important}
@media (prefers-reduced-motion:reduce){__R__ *{transition-duration:.01ms!important}}
`;
