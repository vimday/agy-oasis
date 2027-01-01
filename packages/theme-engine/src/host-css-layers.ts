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

const GRAIN_TILE_PX = 160;

/**
 * Generates an invariant 0-FPS static `feTurbulence` matte micro-grain SVG tile data-URI
 * with explicit `filterUnits="userSpaceOnUse"` bounds (zero stitch seams, desaturated so
 * OKLCH hues stay pure, percent-encoded so Blink serialization is invariant for flat-shell-seam).
 */
export function buildSurfaceGrainDataUri(isDark: boolean): string {
  const op = isDark ? '0.020' : '0.014';
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${GRAIN_TILE_PX}' height='${GRAIN_TILE_PX}'>` +
    `<filter id='oasis-grain' x='0' y='0' width='${GRAIN_TILE_PX}' height='${GRAIN_TILE_PX}' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/>` +
    `<feColorMatrix type='saturate' values='0'/>` +
    `</filter>` +
    `<rect width='${GRAIN_TILE_PX}' height='${GRAIN_TILE_PX}' filter='url(#oasis-grain)' opacity='${op}'/>` +
    `</svg>`;
  const encoded = svg
    .replaceAll('%', '%25').replaceAll('#', '%23').replaceAll('<', '%3C').replaceAll('>', '%3E')
    .replaceAll("'", '%27').replaceAll('(', '%28').replaceAll(')', '%29').replaceAll(' ', '%20');
  return `url("data:image/svg+xml,${encoded}")`;
}

export function buildAmbientWashCss(
  rootSel: string,
  isDark: boolean,
  wash: AmbientWash = 'subtle',
  themeId?: string,
  surfaceGrain = false,
): string {
  const strongRule = isDark
    ? `${rootSel} :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(strong,b){font-weight:600;color:color-mix(in srgb,var(--foreground) 94%,#fff 6%)}`
    : '';
  const layers: string[] = [];
  if (surfaceGrain) layers.push(buildSurfaceGrainDataUri(isDark));
  if (wash !== 'off') {
    const lum = wash === 'luminous';
    const [p1, p1m, p2, p2m, w1, w1m, w2, w2m, p3, p3m] = isDark
      ? (lum
        ? ['10.5%', '3.8%', '7.4%', '2.6%', '4.2%', '1.5%', '4.8%', '1.7%', '7.2%', '2.6%']
        : ['6.2%', '2.2%', '4.4%', '1.6%', '2.6%', '0.9%', '3.0%', '1.1%', '4.8%', '1.7%'])
      : (lum
        ? ['7.6%', '2.7%', '5.6%', '2.0%', '3.2%', '1.1%', '3.6%', '1.3%', '4.8%', '1.7%']
        : ['4.2%', '1.5%', '3.2%', '1.1%', '1.9%', '0.7%', '2.2%', '0.8%', '3.2%', '1.1%']);
    layers.push(
      `radial-gradient(ellipse 68% 220px at 26% -30px,color-mix(in srgb,var(--primary) ${p1},transparent),color-mix(in srgb,var(--primary) ${p1m},transparent) 42%,transparent 78%)`,
      `radial-gradient(ellipse 58% 240px at 82% 96%,color-mix(in srgb,var(--oasis-theme-week) ${p2},transparent),color-mix(in srgb,var(--oasis-theme-week) ${p2m},transparent) 44%,transparent 80%)`,
      `radial-gradient(ellipse 74% 52% at 86% 12%,color-mix(in srgb,var(--oasis-theme-week) ${w1},transparent),color-mix(in srgb,var(--oasis-theme-week) ${w1m},transparent) 46%,transparent 82%)`,
      `radial-gradient(ellipse 72% 54% at 14% 84%,color-mix(in srgb,var(--primary) ${w2},transparent),color-mix(in srgb,var(--primary) ${w2m},transparent) 46%,transparent 82%)`,
    );
    if (themeId === 'prism') {
      layers.push(`radial-gradient(ellipse 46% 180px at 78% -18px,color-mix(in srgb,var(--oasis-syn-keyword) ${p3},transparent),color-mix(in srgb,var(--oasis-syn-keyword) ${p3m},transparent) 42%,transparent 78%)`);
    }
  }
  if (layers.length === 0) return strongRule;
  const gradCount = layers.length - (surfaceGrain ? 1 : 0);
  const bgSizing = surfaceGrain
    ? `;background-repeat:repeat${',no-repeat'.repeat(gradCount)};background-size:${GRAIN_TILE_PX}px ${GRAIN_TILE_PX}px${',100% 100%'.repeat(gradCount)}`
    : '';
  const washRule = `${rootSel} :is(.agy-sheet,[data-testid="conversation-view"]:not(.agy-sheet *)):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-image:${layers.join(',')}${bgSizing}}`;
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
    ['list-inactiveSelectionBackground', 'color-mix(in srgb,var(--primary) 9%,var(--oasis-s2))'],
    ['quickInputList-focusBackground', 'color-mix(in srgb,var(--primary) 14%,var(--oasis-s4))'],
    ['quickInputList-focusForeground', 'var(--foreground)'],
    ['editorSuggestWidget-selectedBackground', 'color-mix(in srgb,var(--primary) 14%,var(--oasis-s4))'],
    ['editorSuggestWidget-selectedForeground', 'var(--foreground)'],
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
    ['diffEditor-insertedLineBackground', 'color-mix(in srgb,var(--success) 10%,transparent)'],
    ['diffEditor-removedLineBackground', 'color-mix(in srgb,var(--error) 10%,transparent)'],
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
__R__ :is(button,a,[role="button"],[role="tab"],[role="menuitem"],[role="option"],input,textarea,select):focus-visible:not([data-oasis-root]):not([data-oasis-root] *){outline:2px solid color-mix(in srgb,var(--primary) 72%,transparent)!important;outline-offset:1.5px!important}
__R__ pre button{border-radius:5px;transition:background-color 120ms var(--oasis-ease),color 120ms var(--oasis-ease)}
__R__ pre button:hover{background-color:color-mix(in srgb,var(--foreground) 8%,transparent)!important;color:var(--foreground)!important}
__R__[data-oasis-theme] :is([data-diff-hunk],.diff-hunk-header){background-color:color-mix(in srgb,var(--primary) 7%,transparent)!important;color:var(--secondary-foreground)!important}
__R__ :is([role="menuitem"],[role="option"],.agy-overlay-item,[data-testid="ask-question-option"],a){transition:background-color var(--oasis-dur-press,120ms) var(--oasis-ease),color var(--oasis-dur-press,120ms) var(--oasis-ease)}
__R__ pre{line-height:1.62;tab-size:2}
__R__ :is([role="dialog"],[role="alertdialog"],dialog):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor):not([data-oasis-root]):not([data-oasis-root] *){background-color:var(--oasis-glass-bg)!important;backdrop-filter:__GLASS_FILTER__!important;-webkit-backdrop-filter:__GLASS_FILTER__!important;color:var(--foreground)!important;border:1px solid color-mix(in srgb,var(--foreground) 12%,transparent)!important;box-shadow:var(--oasis-glass-hi),var(--oasis-shadow-float)!important}
__R__[data-oasis-theme] :is(.hljs-addition,.token.inserted,[data-diff-line="added"],.diff-add,.diff-line-add){background-color:color-mix(in srgb,var(--success) 13%,transparent)!important;box-shadow:inset 2px 0 0 color-mix(in srgb,var(--success) 75%,transparent)!important}
__R__[data-oasis-theme] :is(.hljs-deletion,.token.deleted,[data-diff-line="removed"],.diff-del,.diff-line-del){background-color:color-mix(in srgb,var(--error) 13%,transparent)!important;box-shadow:inset 2px 0 0 color-mix(in srgb,var(--error) 75%,transparent)!important}
__R__[data-oasis-theme] :is(.hljs-addition,.token.inserted):not(:has(*)){color:color-mix(in srgb,var(--success) 34%,var(--foreground))!important}
__R__[data-oasis-theme] :is(.hljs-deletion,.token.deleted):not(:has(*)){color:color-mix(in srgb,var(--error) 34%,var(--foreground))!important}
__R__ :is([data-oasis-syn="comment"],.tok-comment){color:var(--oasis-syn-comment)!important}
__R__ :is([data-oasis-syn="keyword"],.tok-keyword,.tok-controlKeyword){color:var(--oasis-syn-keyword)!important}
__R__ :is([data-oasis-syn="string"],.tok-string,.tok-string2){color:var(--oasis-syn-string)!important}
__R__ :is([data-oasis-syn="number"],.tok-number,.tok-bool,.tok-atom){color:var(--oasis-syn-number)!important}
__R__ :is([data-oasis-syn="fn"],.tok-function,.tok-variableName.tok-definition){color:var(--oasis-syn-fn)!important}
__R__ :is([data-oasis-syn="type"],.tok-typeName,.tok-className){color:var(--oasis-syn-type)!important}
__R__ :is([data-oasis-syn="property"],.tok-propertyName,.tok-variableName){color:var(--oasis-syn-property)!important}
__R__ :is([data-oasis-syn="punct"],.tok-operator,.tok-punctuation){color:var(--oasis-syn-punct)!important}
@media (prefers-reduced-motion:reduce){__R__ *,__R__ *::before,__R__ *::after{transition-duration:.01ms!important;animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important}}
`;
