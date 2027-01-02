import { applyThemeToDocument, clearThemeFromDocument, hashCss } from './dom-applier.js';
import type { AppliedThemeHandle, ThemeMountOptions } from './dom-applier.js';
import { buildEditorialHeadingsCss, buildProseAccentCss, buildUserBubbleCss, solveProseAccentTokens } from './css-editorial.js';
import {
  buildAmbientWashCss, buildSpatialGlassCss, buildVscodeExtraEntries, resolveGlassMaterial, THEME_DIFF_AND_DIALOG_CSS,
} from './host-css-layers.js';
import { clamp, generateThemeTokens, hexToOklch, normalizeHue, oklchToHex, parseHexColor, rgbToHex, solveContrastOklch } from './oklch.js';
import {
  applySyntaxStyle, resolvePresetSyntax, resolveSurfaceStyle,
  THEME_EDITORIAL_CSS, THEME_FLAT_CSS, THEME_FRAMED_CSS, THEME_HAIRLINE_CSS,
} from './preset-syntax.js';
import { seedFromOklchParams } from './presets.js';
import {
  buildSafeFontStack, compileTypographyRules, DEFAULT_MONO_FALLBACKS,
  DEFAULT_UI_FALLBACKS, DEFAULT_UI_SERIF_FALLBACKS, typographyOptionsFromParams,
} from './typography.js';
import type {
  CompileThemeOptions,
  GeneratedThemeTokens,
  OklchThemeSeed,
  ThemeConfig,
  ThemeMode
} from './types.js';

export { applyThemeToDocument, clearThemeFromDocument, hashCss };
export type { AppliedThemeHandle, ThemeMountOptions };

function sanitizeCssValue(raw: string): string {
  return raw.replace(/[\r\n{};<>]/g, '').trim();
}

function sanitizeCustomCssBlock(raw: string): string {
  return raw.replace(/<\/style/gi, '<\\/style').replaceAll('\r\n', '\n').trim();
}

function resolveBubbleBackground(tokens: GeneratedThemeTokens, tint?: string | number): string {
  if (typeof tint === 'string' && tint.trim()) {
    try {
      parseHexColor(tint.trim());
      return tint.trim();
    } catch {
      return tokens.interactions.bubbleBg;
    }
  }
  if (typeof tint === 'number' && Number.isFinite(tint) && tint > 0) {
    const strength = clamp(tint, 0, 1);
    const base = hexToOklch(tokens.interactions.bubbleBg);
    const accent = hexToOklch(tokens.accent.primary);
    const radB = (base.h * Math.PI) / 180;
    const radA = (accent.h * Math.PI) / 180;
    const aMix = base.c * Math.cos(radB) * (1 - strength * 0.55) + accent.c * Math.cos(radA) * strength * 0.42;
    const bMix = base.c * Math.sin(radB) * (1 - strength * 0.55) + accent.c * Math.sin(radA) * strength * 0.42;
    return oklchToHex({
      l: base.l + (accent.l - base.l) * strength * 0.18,
      c: clamp(Math.hypot(aMix, bMix), 0, 0.12),
      h: normalizeHue((Math.atan2(bMix, aMix) * 180) / Math.PI),
    });
  }
  return tokens.interactions.bubbleBg;
}

function buildTokenDeclarations(tokens: GeneratedThemeTokens, options: CompileThemeOptions): string[] {
  const { surfaces: s, borders: b, interactions: i, inks, accent, status, radii, typography, piano, beamOrb } = tokens;
  const bubbleBg = resolveBubbleBackground(tokens, options.userBubbleTint);
  const monoFont = buildSafeFontStack(options.monoFontFamily, DEFAULT_MONO_FALLBACKS);
  const weightScale = options.fontWeightScale ? clamp(options.fontWeightScale, 0.85, 1.25) : 1;
  const baseWeight = clamp(Math.round((typography.baseWeight * weightScale) / 50) * 50, 300, 800);
  const mediumWeight = clamp(Math.round((typography.mediumWeight * weightScale) / 50) * 50, 300, 800);

  const isDark = tokens.mode === 'dark';
  const mixHex = (aH: string, w: number, bH: string) => { const a = parseHexColor(aH), c = parseHexColor(bH); return rgbToHex({ r: Math.round(a.r * w + c.r * (1 - w)), g: Math.round(a.g * w + c.g * (1 - w)), b: Math.round(a.b * w + c.b * (1 - w)) }); };
  const codeBg = isDark ? `color-mix(in srgb, ${s.s2} 84%, ${s.s1})` : `color-mix(in srgb, ${s.s0} 52%, ${s.s2})`;
  const codeBgHex = isDark ? mixHex(s.s2, 0.84, s.s1) : mixHex(s.s0, 0.52, s.s2);
  const { glassBg, glassFilter, glassHi } = resolveGlassMaterial(s.s4, isDark, options.glassMaterial);
  const rawSyn = resolvePresetSyntax(options.themeId, isDark, tokens.syntax);
  const syn = applySyntaxStyle(rawSyn, options.syntaxStyle, codeBgHex, inks.foreground, inks.mutedForeground, accent.primary, isDark);
  const primaryOklch = hexToOklch(accent.primary);
  const weekColor = solveContrastOklch(
    isDark ? s.s2 : s.s1,
    { l: isDark ? 0.74 : 0.48, c: clamp(primaryOklch.c * 0.92, 0.06, 0.17), h: normalizeHue(primaryOklch.h - 36) },
    4.65,
    isDark ? 'lighter' : 'darker',
  );
  const proseTok = solveProseAccentTokens(tokens, syn, weekColor, options.proseAccent ?? 'balanced');

  const pfx = <T extends string | number>(prefix: string, entries: ReadonlyArray<readonly [string, T]>): Array<[string, T]> =>
    entries.map(([k, v]) => [`${prefix}${k}`, v]);
  const plain: ReadonlyArray<readonly [string, string | number]> = pfx<string | number>('--oasis-', [
    ['s0', s.s0], ['s1', s.s1], ['s2', s.s2], ['s3', s.s3], ['s4', s.s4],
    ['b1', b.b1], ['chrome-b1', 'var(--oasis-b1)'], ['b2', b.b2], ['hi', b.hi], ['theme-week', weekColor],
    ['hover', i.hover], ['hover-solid', i.hoverSolid], ['menu-hover', i.menuHover],
    ['pill-bg', i.pillBg], ['bubble-bg', bubbleBg], ['bubble-border', i.bubbleBorder],
    ['card-shadow', i.cardShadow], ['shadow-float', i.floatShadow],
    ['glass-bg', glassBg], ['glass-hi', glassHi], ['glass-filter', glassFilter], ['code-bg', codeBg],
    ['code-ink', proseTok.codeInk], ['thought-ink', proseTok.thoughtInk], ['heading-tint', proseTok.headingTint],
    ['marker-ink', proseTok.markerInk], ['rail-end', proseTok.railEnd],
    ['syn-comment', syn.comment], ['syn-keyword', syn.keyword], ['syn-string', syn.string],
    ['syn-number', syn.number], ['syn-fn', syn.fn], ['syn-type', syn.type],
    ['syn-property', syn.property], ['syn-punct', syn.punct],
    ['scroll', i.scroll], ['scroll-hover', i.scrollHover],
    ['r-sm', radii.sm], ['r-md', radii.md], ['r-lg', radii.lg], ['r-xl', radii.xl],
    ['theme-r-sm', radii.sm], ['theme-r-md', radii.md], ['theme-r-lg', radii.lg], ['theme-r-xl', radii.xl],
    ['theme-card-shadow', i.cardShadow], ['mono', monoFont],
    ['dur-press', '120ms'], ['dur-panel', '210ms'], ['dur-theme', '360ms'], ['ease', 'cubic-bezier(0.22, 1, 0.36, 1)'],
    ['weight-base', baseWeight], ['weight-medium', mediumWeight],
    ['piano-wood', piano.woodFrame], ['piano-bevel', piano.woodBevel], ['piano-felt', piano.feltCrimson],
    ['piano-white', piano.whiteKeyTop], ['piano-black', piano.blackKeyTop], ['piano-brass', piano.brassPin],
    ['piano-glow', piano.activeGlow], ['beam-0', beamOrb.stops[0]], ['beam-1', beamOrb.stops[1]],
    ['beam-2', beamOrb.stops[2]], ['beam-3', beamOrb.stops[3]], ['beam-glow', beamOrb.glow],
    ['orb-core', beamOrb.orbCore], ['orb-halo', beamOrb.orbHalo], ['waiting-amber', beamOrb.waitingAmber],
  ]);
  const V = (k: string) => `var(--${k})`;
  const os0 = V('oasis-s0'), os1 = V('oasis-s1'), os2 = V('oasis-s2'), os3 = V('oasis-s3'), os4 = V('oasis-s4');
  const ob1 = V('oasis-b1'), ob2 = V('oasis-b2'), fg = V('foreground'), sfg = V('sidebar-foreground');
  const imp: ReadonlyArray<readonly [string, string]> = [
    ['color-scheme', tokens.mode],
    ['--nux-radius-md', radii.md], ['--nux-radius-lg', radii.lg], ['--nux-radius-xl', radii.xl], ['--nux-radius-2xl', radii.xxl],
    ['--sidebar', os0], ['--sidebar-foreground', inks.sidebarForeground], ['--sidebar-muted', V('oasis-hover')],
    ['--sidebar-secondary', os2], ['--sidebar-accent', accent.accent], ['--sidebar-accent-foreground', accent.accentForeground],
    ['--sidebar-primary', accent.primary], ['--sidebar-primary-foreground', accent.primaryForeground],
    ['--sidebar-border', ob1], ['--sidebar-ring', accent.ring],
    ['--background', os1], ['--content', os1], ['--shell', os1], ['--body-background', os1],
    ['--bg-primary', os1], ['--bg-secondary', os0], ['--bg-tertiary', os2],
    ['--surface-0', os0], ['--surface-1', os1], ['--surface-2', os2], ['--surface-3', os3], ['--surface-4', os4],
    ['--foreground', inks.foreground], ['--secondary-foreground', inks.secondaryForeground],
    ['--muted-foreground', inks.mutedForeground], ['--placeholder', inks.placeholder],
    ['--text-primary', fg], ['--text-secondary', V('secondary-foreground')], ['--text-muted', V('muted-foreground')],
    ['--card', os2], ['--card-foreground', fg], ['--card-border', ob2],
    ['--popover', os4], ['--popover-foreground', fg], ['--border', ob1], ['--input', ob2],
    ['--border-subtle', ob1], ['--border-default', ob2],
    ['--primary', accent.primary], ['--primary-foreground', accent.primaryForeground], ['--link', accent.link],
    ['--ring', accent.ring], ['--accent', accent.accent], ['--accent-foreground', accent.accentForeground],
    ['--secondary', accent.secondary], ['--muted', accent.muted],
    ['--destructive', status.error], ['--destructive-foreground', accent.destructiveForeground],
    ['--error', status.error], ['--warning', status.warning], ['--success', status.success],
    ...pfx('--color-', [
      ['background', os1], ['foreground', fg], ['sidebar', os0], ['sidebar-foreground', sfg],
      ['sidebar-muted', V('oasis-hover')], ['sidebar-secondary', os2], ['sidebar-accent', V('accent')],
      ['sidebar-border', ob1], ['sidebar-primary', V('primary')], ['card', os2], ['card-foreground', fg],
      ['card-border', ob2], ['popover', os4], ['popover-foreground', fg], ['border', ob1], ['input', ob2],
      ['ring', V('ring')], ['destructive', V('error')], ['muted', V('muted')], ['muted-foreground', V('muted-foreground')],
      ['secondary', V('secondary')], ['secondary-foreground', V('secondary-foreground')],
      ['accent', V('accent')], ['accent-foreground', V('accent-foreground')], ['primary', V('primary')], ['primary-foreground', V('primary-foreground')],
    ]),
    ['--glass', os4], ['--glass-border', ob2], ['--onyx-frame', os0], ['--onyx-well', os1],
    ['--onyx-raised', os2], ['--onyx-selected', os2], ['--onyx-hover', V('oasis-hover')], ['--onyx-key', os2],
    ['--shell-canvas', os0], ['--card-edge', ob2], ['--sash-line', ob1], ['--rt-color-dark', os4], ['--rt-color-white', fg],
    ['--shiki-foreground', fg], ['--shiki-background', V('oasis-code-bg')],
    ['--shiki-token-comment', syn.comment], ['--shiki-token-keyword', syn.keyword],
    ['--shiki-token-string', syn.string], ['--shiki-token-string-expression', syn.string],
    ['--shiki-token-constant', syn.number], ['--shiki-token-function', syn.fn],
    ['--shiki-token-parameter', syn.property], ['--shiki-token-punctuation', syn.punct],
    ...pfx('--sdk-', [['color-surface', os2], ['color-canvas', os0], ['toolbar-bg', os0], ['sidebar-bg', os0], ['primary', V('primary')], ['border', ob1]]),
    ...pfx('--vscode-', [
      ['foreground', fg], ['focusBorder', V('primary')], ['editor-background', os1], ['editor-foreground', fg],
      ['editorGutter-background', os1], ['sideBar-background', os0], ['sideBar-foreground', sfg], ['sideBar-border', ob1],
      ['sideBarSectionHeader-background', os0], ['activityBar-background', os0], ['activityBar-foreground', fg], ['activityBar-border', ob1],
      ['editorGroupHeader-tabsBackground', os0], ['editorGroupHeader-tabsBorder', ob1],
      ['tab-activeBackground', os1], ['tab-inactiveBackground', os0], ['tab-activeForeground', fg], ['tab-inactiveForeground', V('muted-foreground')], ['tab-border', ob1],
      ['statusBar-background', os0], ['statusBar-foreground', V('secondary-foreground')], ['statusBar-border', ob1],
      ['panel-background', os1], ['panel-border', ob1], ['panelTitle-activeBorder', V('primary')],
      ['terminal-background', os0], ['terminal-foreground', fg], ['titleBar-activeBackground', os0], ['titleBar-activeForeground', fg], ['titleBar-border', ob1],
      ['list-hoverBackground', V('oasis-hover')], ['list-activeSelectionBackground', 'color-mix(in srgb,var(--primary) 14%,var(--oasis-s2))'], ['list-activeSelectionForeground', fg],
      ['button-background', V('primary')], ['button-foreground', V('primary-foreground')],
      ['editorWidget-background', os4], ['editorWidget-foreground', fg], ['editorWidget-border', ob2],
      ['editorHoverWidget-background', os4], ['editorHoverWidget-foreground', fg], ['editorHoverWidget-border', ob2],
      ['menu-background', os4], ['menu-foreground', fg], ['menu-selectionBackground', V('oasis-menu-hover')], ['menu-selectionForeground', V('accent-foreground')], ['menu-border', ob2],
      ['quickInput-background', os4], ['quickInput-foreground', fg], ['dropdown-background', os4], ['dropdown-foreground', fg], ['dropdown-border', ob2],
      ['input-background', os3], ['input-foreground', fg], ['input-placeholderForeground', V('placeholder')],
      ['diffEditor-insertedTextBackground', 'color-mix(in srgb,var(--success) 24%,transparent)'],
      ['diffEditor-removedTextBackground', 'color-mix(in srgb,var(--error) 24%,transparent)'],
      ...buildVscodeExtraEntries(tokens),
    ]),
  ];
  return [...plain.map(([k, v]) => `${k}:${v};`), ...imp.map(([k, v]) => `${k}:${v}!important;`)];
}

const THEME_BASE_CSS = `
__R__:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor),__R__ .agy-shell:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-color:var(--oasis-s0)!important;color:var(--foreground)!important;--shell-canvas:var(--oasis-s0)!important}
__R__ :is(.agy-sheet,.agy-inset-shell,[data-testid="overview-panel"]):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-color:var(--oasis-s1)!important;color:var(--foreground)!important;border-color:var(--oasis-chrome-b1)!important;--shell-canvas:var(--oasis-s0)!important}
__R__ :is([data-testid="side-panel-body"],[data-testid="aux-pane"]):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor):not(:has([data-has-browser-hole="true"],iframe,webview)){background-color:var(--oasis-s1)!important;color:var(--foreground)!important;border-color:var(--oasis-chrome-b1)!important;--shell-canvas:var(--oasis-s0)!important}
__R__ :is(header,[data-testid="pane-titlebar-toolbar"],[data-testid="aux-pane-tab-bar"],[data-testid="side-panel-header"],[data-testid="aux-pane-header"],[data-testid="conversation-header"],.agy-titlebar):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-color:var(--oasis-s0)!important;color:var(--foreground)!important;border-color:var(--oasis-chrome-b1)!important}
__R__ :is([data-testid="aux-pane-tab-bar"],.agy-tab-bar) [role="tab"][aria-selected="true"]{background-color:var(--oasis-s2)!important;color:var(--foreground)!important;border-color:var(--oasis-b2)!important}
__R__ .agy-shell :is(aside,div).bg-sidebar{background-color:var(--oasis-s0)!important;color:var(--sidebar-foreground)!important;border-color:var(--oasis-chrome-b1)!important}
__R__ :is([data-testid="sidebar-split"],[data-testid="aux-pane-split"])>:is([role="separator"],[data-panel-resize-handle-id]){background-color:var(--oasis-chrome-b1)!important}
__R__ [data-testid="bottom-terminal-panel"]{background:var(--oasis-s0)!important;border-top:1px solid var(--oasis-chrome-b1)!important}
__R__ .bg-background:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-color:var(--oasis-s1)!important;color:var(--foreground)!important}
__R__ .bg-card{background-color:var(--oasis-s2)!important;color:var(--foreground)!important}
__R__ .bg-popover{background-color:var(--oasis-s4)!important;color:var(--foreground)!important}
__R__ .bg-muted{background-color:var(--muted)!important}
__R__ .bg-secondary{background-color:var(--secondary)!important}
__R__ .bg-input{background-color:var(--oasis-s3)!important}
__R__ :is(.border-border,.border-input,.divide-border){border-color:var(--oasis-chrome-b1)!important}
__R__ :is([data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],[data-testid="diff-summary-bar"],.agy-changes-bar){background-color:var(--oasis-s2)!important;color:var(--foreground)!important;border-color:var(--oasis-b2)!important;box-shadow:var(--oasis-hi)!important}
__R__ :is(.agy-selection-pill,[data-testid*="selection-pill"],.surface-glass,.surface-opaque,.agy-overlay,.agy-fastpick,[data-testid="fastpick"],[data-testid="slash-command-menu"],[data-lexical-typeahead-menu]:not(:has([role="menu"],[role="listbox"])),[role="menu"],[role="listbox"],[data-radix-popper-content-wrapper]>*:not(:has([role="menu"],[role="listbox"],[role="dialog"],[role="alertdialog"])),[data-floating-ui-portal]>*:not([data-floating-ui-overlay]):not(:has([role="menu"],[role="listbox"],[role="dialog"],[role="alertdialog"])),[popover]:popover-open:not(:has([role="menu"],[role="listbox"],[role="dialog"],[role="alertdialog"])),[data-testid="permissions-menu"],[data-testid="context-menu-popup"],[data-testid="model-selector-menu"],[data-testid="side-question-panel"],[role="tooltip"],.agy-toast):not(:empty):not(.agy-shell):not(.agy-sheet):not(.agy-inset-shell):not(.bg-sidebar):not(aside):not(main):not([data-panel]):not([data-testid="conversation-view"]):not([data-testid="aux-pane"]):not([data-testid="side-panel"]):not([data-testid="side-panel-body"]):not([data-testid="overview-panel"]):not(:has([data-testid="conversation-view"],[data-testid="side-panel-body"],[data-testid="agent-input-box"])):not([data-testid="agent-input-box"]):not(.surface-composer-card):not([data-testid="agent-input-box"] *):not(.surface-composer-card *):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor):not([data-oasis-root]):not([data-oasis-root] *){background-color:var(--oasis-glass-bg)!important;backdrop-filter:__GLASS_FILTER__!important;-webkit-backdrop-filter:__GLASS_FILTER__!important;color:var(--foreground)!important;border:1px solid color-mix(in srgb,var(--foreground) 11%,transparent)!important;box-shadow:var(--oasis-glass-hi),var(--oasis-shadow-float)!important}
__R__ :is([role="menu"] [role="menuitem"],[role="listbox"] [role="option"],.agy-overlay-item,[data-testid="ask-question-option"],[data-lexical-typeahead-menu] :is(ul>li,li>button,[role="option"]),[data-testid="slash-command-menu"] :is(ul>li,li>button,[role="option"]),[data-testid="fastpick"] :is(ul>li,li>button,[role="option"])):hover:not([aria-selected="true"]):not([data-highlighted]):not([data-selected="true"]):not([data-active="true"]){background-color:var(--oasis-menu-hover)!important;color:var(--accent-foreground)!important;--muted-foreground:var(--secondary-foreground)}
__R__ :is([role="menu"] [role="menuitem"],[role="listbox"] [role="option"],.agy-overlay-item,[data-testid="ask-question-option"],[data-lexical-typeahead-menu] :is(ul>li,li>button,[role="option"]),[data-testid="slash-command-menu"] :is(ul>li,li>button,[role="option"]),[data-testid="fastpick"] :is(ul>li,li>button,[role="option"])):is([aria-selected="true"],[data-highlighted],[data-selected="true"],[data-active="true"]){background-color:color-mix(in srgb,var(--primary) 13%,var(--oasis-s4))!important;color:var(--foreground)!important;--muted-foreground:var(--secondary-foreground);box-shadow:inset 2px 0 0 var(--primary),inset 0 0 0 1px color-mix(in srgb,var(--primary) 28%,transparent)!important;border-radius:var(--oasis-r-sm,6px)!important}
__R__ [data-testid="user-input-step"]{--card:var(--oasis-bubble-bg)!important;--color-card:var(--oasis-bubble-bg)!important;--card-border:transparent!important;--color-card-border:transparent!important}
__R__ .agy-user-bubble-frame{background:transparent!important;border:0!important;padding:0!important;box-shadow:none!important;border-radius:var(--oasis-r-lg)!important}
__R__ :is([data-testid="user-message-bubble"],.agy-user-bubble){border-radius:var(--oasis-r-lg)!important;padding:10px 15px!important;background-color:var(--oasis-bubble-bg)!important;color:var(--foreground)!important;border:1px solid var(--oasis-bubble-border)!important;box-shadow:var(--oasis-hi),var(--oasis-card-shadow)!important}
__R__ .surface-composer-card{border-radius:var(--oasis-r-xl)!important;border:1px solid var(--oasis-b2)!important;background-color:var(--oasis-s3)!important;color:var(--foreground)!important;box-shadow:var(--oasis-hi),var(--oasis-card-shadow)!important;transition:border-color var(--oasis-dur-panel,210ms) var(--oasis-ease),box-shadow var(--oasis-dur-panel,210ms) var(--oasis-ease),background-size var(--oasis-dur-panel,210ms) var(--oasis-ease)}
__R__ .surface-composer-card:focus-within{border-color:color-mix(in srgb,var(--primary) 36%,var(--oasis-b2))!important;box-shadow:var(--oasis-hi),0 0 0 1.5px color-mix(in srgb,var(--primary) 11%,transparent),var(--oasis-card-shadow)!important}
__R__[data-oasis-theme][data-oasis-ring="1"] .surface-composer-card:focus-within{border-color:var(--oasis-b2)!important;box-shadow:var(--oasis-hi),var(--oasis-card-shadow)!important}
__R__ pre{border-radius:var(--oasis-r-md)!important;border:1px solid var(--oasis-b1)!important;background-color:var(--oasis-code-bg,var(--oasis-s2))!important;box-shadow:var(--oasis-hi)!important}
__R__ pre>div:is(.border,.bg-muted){background-color:transparent!important;border:0!important;box-shadow:none!important}
__R__ :is(.agy-md-table.md-table-frame,.md-table-host>.md-table-scroll){border-radius:var(--oasis-r-md)!important;border:1px solid var(--oasis-b1)!important;background-color:var(--oasis-s2)!important;box-shadow:var(--oasis-hi)!important}
__R__ ::-webkit-scrollbar{width:6px;height:6px}
__R__ ::-webkit-scrollbar-track,__R__ ::-webkit-scrollbar-corner{background:transparent}
__R__ ::-webkit-scrollbar-thumb{background:var(--oasis-scroll);border-radius:999px}
__R__ ::-webkit-scrollbar-thumb:hover{background:var(--oasis-scroll-hover)}
__R__ ::selection{background:color-mix(in srgb,var(--primary) 24%,transparent)}
`;

const THEME_CARDS_CSS = `
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row,[data-testid="conversation-row-history"]){--oasis-row-bg:var(--oasis-s0);border:0!important;border-radius:var(--oasis-r-sm)!important;color:var(--muted-foreground)!important;transition:background-color var(--oasis-dur-press,120ms) var(--oasis-ease),color var(--oasis-dur-press,120ms) var(--oasis-ease)}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row):hover:not([data-selected="true"]):not([aria-selected="true"]):not([aria-current="page"]):not([data-active="true"]){--oasis-row-bg:var(--oasis-hover-solid);background-color:var(--oasis-hover)!important;color:var(--foreground)!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row):is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]){--oasis-row-bg:color-mix(in srgb,var(--primary) 13%,var(--oasis-s2));background-color:var(--oasis-row-bg)!important;border-radius:var(--oasis-r-sm)!important;box-shadow:inset 3px 0 0 var(--primary),inset 0 0 0 1px color-mix(in srgb,var(--primary) 24%,transparent)!important;color:var(--foreground)!important;font-weight:var(--oasis-weight-medium)!important}
__R__[data-oasis-cards="1"] :is(aside,.bg-sidebar) :is(h2,h3,[role="heading"]){letter-spacing:.04em;opacity:.76}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row) .agy-row-actions{background:linear-gradient(90deg,transparent,var(--oasis-row-bg,var(--oasis-s0)) 32%,var(--oasis-row-bg,var(--oasis-s0)))!important}
__R__[data-oasis-cards="1"] :is([data-testid="step-plan"],[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"]){background-color:color-mix(in srgb,var(--foreground) 2.4%,var(--oasis-s1))!important;border:1px solid var(--oasis-b1)!important;border-radius:var(--oasis-r-lg)!important;box-shadow:none!important;transition:border-color var(--oasis-dur-panel,210ms) var(--oasis-ease),background-color var(--oasis-dur-panel,210ms) var(--oasis-ease)}
`;

const THEME_SYNTAX_CSS = `
__R__ :is(pre,.shiki,.hljs,[data-language]) code{background:transparent!important;background-color:transparent!important;border:0!important;border-radius:0!important;padding:0!important;font-size:inherit}
__R__ :is(.hljs-comment,.hljs-doctag,.token.comment,.cm-comment){color:var(--oasis-syn-comment)!important}
__R__ :is(.hljs-keyword,.hljs-selector-tag,.token.keyword,.cm-keyword){color:var(--oasis-syn-keyword)!important}
__R__ :is(.hljs-string,.hljs-regexp,.token.string,.cm-string){color:var(--oasis-syn-string)!important}
__R__ :is(.hljs-number,.hljs-literal,.hljs-built_in,.token.number,.token.boolean,.cm-number){color:var(--oasis-syn-number)!important}
__R__ :is(.hljs-title.function_,.hljs-function,.token.function,.cm-def){color:var(--oasis-syn-fn)!important}
__R__ :is(.hljs-type,.hljs-title.class_,.token.class-name,.cm-type){color:var(--oasis-syn-type)!important}
__R__ :is(.hljs-attr,.hljs-variable,.hljs-params,.hljs-property,.token.attr-name,.token.property,.token.parameter,.cm-property){color:var(--oasis-syn-property)!important}
__R__ :is(.hljs-operator,.hljs-punctuation,.token.operator,.token.punctuation){color:var(--oasis-syn-punct)!important}
`;

export function compileThemeCss(tokens: GeneratedThemeTokens, options: CompileThemeOptions = {}): string {
  const safeId = options.themeId ? sanitizeCssValue(options.themeId).replace(/"/g, '') : '';
  const rootSel = safeId ? `html[data-oasis-theme="${safeId}"]` : 'html[data-oasis-theme]';
  const tokenLines = buildTokenDeclarations(tokens, options).join('\n');
  const fontRules: string[] = [];

  if (options.fontFamily) {
    const fam = buildSafeFontStack(options.fontFamily, /(?:^|,)\s*(?:ui-serif|serif)\s*(?:,|$)/i.test(options.fontFamily) ? DEFAULT_UI_SERIF_FALLBACKS : DEFAULT_UI_FALLBACKS);
    if (fam) fontRules.push(`  font-family: ${fam} !important;`);
  }
  if (typeof options.fontSizePx === 'number' && Number.isFinite(options.fontSizePx)) {
    fontRules.push(`  font-size: ${clamp(Math.round(options.fontSizePx), 11, 20)}px !important;`);
  }
  if (tokens.typography.baseWeight !== 400 || (options.fontWeightScale && options.fontWeightScale !== 1)) {
    fontRules.push(`  font-weight: var(--oasis-weight-base);`);
  }

  const R = rootSel;
  const { glassFilter } = resolveGlassMaterial(tokens.surfaces.s4, tokens.mode === 'dark', options.glassMaterial);
  const surfaceStyle = resolveSurfaceStyle(options.surfaceStyle, options.flatBorderless, options.themeId);
  const surfaceCss = surfaceStyle === 'flat' ? THEME_FLAT_CSS
    : surfaceStyle === 'hairline' ? THEME_HAIRLINE_CSS
      : surfaceStyle === 'framed' ? THEME_FRAMED_CSS : '';
  const focusStyle = options.composerFocusStyle ?? 'auto';
  const lightFlatPorcelain = surfaceStyle === 'flat' && tokens.mode === 'light' && options.glassMaterial !== 'opaque';
  const restShadow = lightFlatPorcelain ? 'inset 0 1px 0 rgba(255,255,255,.92),0 6px 20px -12px rgba(15,23,42,.09)' : (surfaceStyle === 'flat' || surfaceStyle === 'hairline' ? 'none' : 'var(--oasis-hi),var(--oasis-card-shadow)');
  const pRest = 'linear-gradient(90deg,transparent var(--oasis-r-xl,16px),color-mix(in srgb,var(--oasis-beam-0) 48%,transparent) 16%,color-mix(in srgb,var(--oasis-beam-1) 54%,transparent) 42%,color-mix(in srgb,var(--oasis-beam-2) 54%,transparent) 68%,color-mix(in srgb,var(--oasis-beam-3) 48%,transparent) 86%,transparent calc(100% - var(--oasis-r-xl,16px)))';
  const pFocus = 'linear-gradient(90deg,transparent var(--oasis-r-xl,16px),var(--oasis-beam-0) 14%,var(--oasis-beam-1) 38%,var(--oasis-beam-2) 66%,var(--oasis-beam-3) 86%,transparent calc(100% - var(--oasis-r-xl,16px)))';
  const fLineBase = surfaceStyle === 'flat' ? `border-color:transparent!important${lightFlatPorcelain ? `;box-shadow:${restShadow}!important` : ''}` : `border-color:var(--oasis-b2)!important;box-shadow:${restShadow}!important`;
  const lightFlatSheen = lightFlatPorcelain ? `,${restShadow}` : '';
  const focusCss = focusStyle === 'none'
    ? surfaceStyle === 'flat'
      ? `${R}[data-oasis-theme] .surface-composer-card,${R}[data-oasis-theme] .surface-composer-card:focus-within{background-image:none!important;box-shadow:${restShadow}!important}`
      : `${R}[data-oasis-theme] .surface-composer-card:focus-within{background-image:none!important;border-color:var(--oasis-b2)!important;box-shadow:${restShadow}!important}`
    : focusStyle === 'ring'
      ? `${R}[data-oasis-theme] .surface-composer-card,${R}[data-oasis-theme] .surface-composer-card:focus-within{background-image:none!important}\n`
        + `${R}[data-oasis-theme][data-oasis-ring] .surface-composer-card:focus-within{box-shadow:${restShadow}!important}\n`
        + (surfaceStyle === 'flat' ? `${R}[data-oasis-theme]:not([data-oasis-ring]) .surface-composer-card:focus-within{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--primary) 52%,transparent)${lightFlatSheen}!important}` : '')
      : `${R}[data-oasis-theme]:not([data-oasis-ring]) .surface-composer-card{background-image:${pRest}!important;background-size:100% 1.5px!important;background-position:bottom center!important;background-repeat:no-repeat!important}\n`
        + `${R}[data-oasis-theme]:not([data-oasis-ring]) .surface-composer-card:focus-within{${fLineBase};background-image:${pFocus}!important;background-size:100% 2px!important;background-position:bottom center!important;background-repeat:no-repeat!important}\n`
        + `${R}[data-oasis-theme][data-oasis-ring] .surface-composer-card,${R}[data-oasis-theme][data-oasis-ring] .surface-composer-card:focus-within{background-image:none!important}`
        + (lightFlatPorcelain ? `\n${R}[data-oasis-theme][data-oasis-ring] .surface-composer-card:focus-within{box-shadow:${restShadow}!important}` : '');
  const sections: string[] = [
    `${R},${R}>body,${R} .monaco-workbench{\n${tokenLines}\n}`,
    `${R}>body:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-color:var(--oasis-s0)!important;color:var(--foreground)!important;${fontRules.join('')}}`,
    THEME_BASE_CSS.replaceAll('__R__', R).replaceAll('__GLASS_FILTER__', glassFilter),
    THEME_EDITORIAL_CSS.replaceAll('__R__', R),
    buildAmbientWashCss(R, tokens.mode === 'dark', options.ambientWash, options.themeId, Boolean(options.surfaceGrain)),
    compileTypographyRules(R, {
      fontFamily: options.fontFamily, monoFontFamily: options.monoFontFamily, italicFontFamily: options.italicFontFamily,
      codeFontSizePx: options.codeFontSizePx, ligatures: options.ligatures, fontFeatures: options.fontFeatures,
      italicComments: options.italicComments, italicKeywords: options.italicKeywords,
      fontThicken: options.fontThicken, applyMonoToUi: options.applyMonoToUi,
    }),
    options.deepCards === false ? '' : THEME_CARDS_CSS.replaceAll('__R__', R),
    surfaceCss ? surfaceCss.replaceAll('__R__', R) : '',
    buildSpatialGlassCss(R, tokens.mode === 'dark', options.glassMaterial, surfaceStyle),
    buildUserBubbleCss(R, tokens.mode === 'dark', options.userBubbleStyle ?? 'editorial', surfaceStyle, options.userBubbleTint !== 0, typeof options.userBubbleTint === 'string' && options.userBubbleTint.trim().length > 0),
    buildProseAccentCss(R, tokens.mode === 'dark', options.proseAccent ?? 'balanced'),
    buildEditorialHeadingsCss(R, options.editorialHeadings, options.fontFamily),
    focusCss,
    THEME_SYNTAX_CSS.replaceAll('__R__', R),
    THEME_DIFF_AND_DIALOG_CSS.replaceAll('__R__', R).replaceAll('__GLASS_FILTER__', glassFilter),
    options.compactLayout
      ? `${R}[data-oasis-compact="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row){padding-top:4px!important;padding-bottom:4px!important}\n${R}[data-oasis-compact="1"] :is([data-testid="user-message-bubble"],.agy-user-bubble){padding:7px 12px!important}\n${R}[data-oasis-compact="1"] :is([data-testid="planner-response-text"],[data-testid="agent-response"]) :is(p,li){line-height:1.54}`
      : '',
  ];

  if (options.customCss && options.customCss.trim()) {
    sections.push(`/* User Custom CSS */\n${sanitizeCustomCssBlock(options.customCss)}`);
  }

  sections.push(`${R}[data-has-browser-hole="true"],${R}.browser-hole-ancestor,${R} [data-has-browser-hole="true"],${R} .browser-hole-ancestor,${R} .browser-hole-ancestor[data-has-browser-hole="true"]{background: transparent !important;background-color:transparent!important;background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}`);

  return sections.filter(Boolean).join('\n') + '\n';
}

export function compileSeedToCss(
  seed: OklchThemeSeed,
  options: CompileThemeOptions = {}
): { css: string; hash: string; tokens: GeneratedThemeTokens } {
  const tokens = generateThemeTokens(seed);
  const css = compileThemeCss(tokens, options);
  return { css, hash: hashCss(css), tokens };
}

export function compileFromThemeConfig(
  config: ThemeConfig,
  options: { systemMode?: ThemeMode; dateOrHour?: Date | number; customCss?: string; deepCards?: boolean } = {}
): { css: string; hash: string; tokens: GeneratedThemeTokens; seed: OklchThemeSeed } {
  const seed = seedFromOklchParams(config.params, {
    presetId: config.preset,
    systemMode: options.systemMode,
    dateOrHour: options.dateOrHour
  });
  const compiled = compileSeedToCss(seed, {
    themeId: config.preset,
    deepCards: options.deepCards ?? true,
    compactLayout: config.params.compactLayout,
    flatBorderless: config.params.flatBorderless,
    surfaceStyle: config.params.surfaceStyle,
    glassMaterial: config.params.glassMaterial,
    ambientWash: config.params.ambientWash,
    syntaxStyle: config.params.syntaxStyle,
    composerFocusStyle: config.params.composerFocusStyle,
    proseAccent: config.params.proseAccent,
    userBubbleStyle: config.params.userBubbleStyle ?? 'editorial',
    surfaceGrain: config.params.surfaceGrain,
    editorialHeadings: config.params.editorialHeadings,
    userBubbleTint: config.params.userBubbleTint ? 0.28 : 0,
    ...typographyOptionsFromParams(config.params),
    customCss: options.customCss
  });
  return { ...compiled, seed };
}
