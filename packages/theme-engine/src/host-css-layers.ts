import type { AmbientWash, GeneratedThemeTokens, GlassMaterial } from './types.js';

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
): string {
  const strongRule = isDark
    ? `${rootSel} :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(strong,b){color:color-mix(in srgb,var(--foreground) 96%,#fff 4%)}`
    : '';
  if (wash === 'off') return strongRule;
  if (!isDark) {
    if (wash === 'luminous') {
      return `${rootSel} :is(.agy-sheet,[data-testid="conversation-view"]:not(.agy-sheet *)):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-image:radial-gradient(ellipse 75% 180px at 50% -40px,color-mix(in srgb,var(--primary) 4.8%,transparent),transparent 72%)}`;
    }
    return '';
  }
  const pct = wash === 'luminous' ? '9.5%' : '3.8%';
  const washRule = `${rootSel} :is(.agy-sheet,[data-testid="conversation-view"]:not(.agy-sheet *)):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-image:radial-gradient(ellipse 75% 180px at 50% -40px,color-mix(in srgb,var(--primary) ${pct},transparent),transparent 72%)}`;
  return `${washRule}\n${strongRule}`;
}

export function buildVscodeExtraEntries(tokens: GeneratedThemeTokens): ReadonlyArray<readonly [string, string]> {
  const a = tokens.ansi;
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
    ['terminal-ansiBlack', a.black],
    ['terminal-ansiRed', a.red],
    ['terminal-ansiGreen', a.green],
    ['terminal-ansiYellow', a.yellow],
    ['terminal-ansiBlue', a.blue],
    ['terminal-ansiMagenta', a.magenta],
    ['terminal-ansiCyan', a.cyan],
    ['terminal-ansiWhite', a.white],
    ['terminal-ansiBrightBlack', a.brightBlack],
    ['terminal-ansiBrightRed', a.brightRed],
    ['terminal-ansiBrightGreen', a.brightGreen],
    ['terminal-ansiBrightYellow', a.brightYellow],
    ['terminal-ansiBrightBlue', a.brightBlue],
    ['terminal-ansiBrightMagenta', a.brightMagenta],
    ['terminal-ansiBrightCyan', a.brightCyan],
    ['terminal-ansiBrightWhite', a.brightWhite],
  ];
}

export const THEME_DIFF_AND_DIALOG_CSS = `
__R__{accent-color:var(--primary)}
__R__ pre{line-height:1.6;tab-size:2}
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
`;
