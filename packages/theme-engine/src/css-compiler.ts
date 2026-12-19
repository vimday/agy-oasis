import { applyThemeToDocument, clearThemeFromDocument, hashCss } from './dom-applier.js';
import type { AppliedThemeHandle, ThemeMountOptions } from './dom-applier.js';
import { clamp, generateThemeTokens, hexToOklch, oklchToHex, parseHexColor } from './oklch.js';
import { seedFromOklchParams } from './presets.js';
import type {
  CompileThemeOptions,
  GeneratedThemeTokens,
  OklchThemeSeed,
  ThemeConfig,
  ThemeMode
} from './types.js';

export { applyThemeToDocument, clearThemeFromDocument, hashCss };
export type { AppliedThemeHandle, ThemeMountOptions };

const DEFAULT_MONO_STACK =
  "'JetBrains Mono', 'SF Mono', SFMono-Regular, Menlo, Monaco, Consolas, ui-monospace, monospace";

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
    return oklchToHex({
      l: base.l + (accent.l - base.l) * strength * 0.22,
      c: clamp(base.c + accent.c * strength * 0.42, 0, 0.14),
      h: accent.h
    });
  }
  return tokens.interactions.bubbleBg;
}

function buildTokenDeclarations(tokens: GeneratedThemeTokens, options: CompileThemeOptions): string[] {
  const { surfaces: s, borders: b, interactions: i, inks, accent, status, radii, typography, piano, beamOrb } = tokens;
  const bubbleBg = resolveBubbleBackground(tokens, options.userBubbleTint);
  const monoFont = options.monoFontFamily ? sanitizeCssValue(options.monoFontFamily) : DEFAULT_MONO_STACK;
  const weightScale = options.fontWeightScale ? clamp(options.fontWeightScale, 0.85, 1.25) : 1;
  const baseWeight = clamp(Math.round((typography.baseWeight * weightScale) / 50) * 50, 300, 800);
  const mediumWeight = clamp(Math.round((typography.mediumWeight * weightScale) / 50) * 50, 300, 800);

  return [
    `  color-scheme: ${tokens.mode} !important;`,
    /* Oasis 5-tier elevation & craft tokens */
    `  --oasis-s0: ${s.s0};`,
    `  --oasis-s1: ${s.s1};`,
    `  --oasis-s2: ${s.s2};`,
    `  --oasis-s3: ${s.s3};`,
    `  --oasis-s4: ${s.s4};`,
    `  --oasis-b1: ${b.b1};`,
    `  --oasis-b2: ${b.b2};`,
    `  --oasis-hi: ${b.hi};`,
    `  --oasis-hover: ${i.hover};`,
    `  --oasis-hover-solid: ${i.hoverSolid};`,
    `  --oasis-menu-hover: ${i.menuHover};`,
    `  --oasis-pill-bg: ${i.pillBg};`,
    `  --oasis-bubble-bg: ${bubbleBg};`,
    `  --oasis-bubble-border: ${i.bubbleBorder};`,
    `  --oasis-card-shadow: ${i.cardShadow};`,
    `  --oasis-shadow-float: ${i.floatShadow};`,
    `  --oasis-scroll: ${i.scroll};`,
    `  --oasis-scroll-hover: ${i.scrollHover};`,
    `  --oasis-r-sm: ${radii.sm};`,
    `  --oasis-r-md: ${radii.md};`,
    `  --oasis-r-lg: ${radii.lg};`,
    `  --oasis-r-xl: ${radii.xl};`,
    `  --oasis-theme-r-sm: ${radii.sm};`,
    `  --oasis-theme-r-md: ${radii.md};`,
    `  --oasis-theme-r-lg: ${radii.lg};`,
    `  --oasis-theme-r-xl: ${radii.xl};`,
    `  --oasis-theme-card-shadow: ${i.cardShadow};`,
    `  --oasis-mono: ${monoFont};`,
    `  --oasis-weight-base: ${baseWeight};`,
    `  --oasis-weight-medium: ${mediumWeight};`,
    /* Piano & Beam/Orb palettes */
    `  --oasis-piano-wood: ${piano.woodFrame};`,
    `  --oasis-piano-bevel: ${piano.woodBevel};`,
    `  --oasis-piano-felt: ${piano.feltCrimson};`,
    `  --oasis-piano-white: ${piano.whiteKeyTop};`,
    `  --oasis-piano-black: ${piano.blackKeyTop};`,
    `  --oasis-piano-brass: ${piano.brassPin};`,
    `  --oasis-piano-glow: ${piano.activeGlow};`,
    `  --oasis-beam-0: ${beamOrb.stops[0]};`,
    `  --oasis-beam-1: ${beamOrb.stops[1]};`,
    `  --oasis-beam-2: ${beamOrb.stops[2]};`,
    `  --oasis-beam-3: ${beamOrb.stops[3]};`,
    `  --oasis-beam-glow: ${beamOrb.glow};`,
    `  --oasis-orb-core: ${beamOrb.orbCore};`,
    `  --oasis-orb-halo: ${beamOrb.orbHalo};`,
    `  --oasis-waiting-amber: ${beamOrb.waitingAmber};`,
    /* Family 1: Host / shadcn */
    `  --nux-radius-md: ${radii.md} !important;`,
    `  --nux-radius-lg: ${radii.lg} !important;`,
    `  --nux-radius-xl: ${radii.xl} !important;`,
    `  --nux-radius-2xl: ${radii.xxl} !important;`,
    `  --sidebar: var(--oasis-s0) !important;`,
    `  --sidebar-foreground: ${inks.sidebarForeground} !important;`,
    `  --sidebar-muted: var(--oasis-hover) !important;`,
    `  --sidebar-secondary: var(--oasis-s2) !important;`,
    `  --sidebar-accent: ${accent.accent} !important;`,
    `  --sidebar-border: var(--oasis-b1) !important;`,
    `  --background: var(--oasis-s1) !important;`,
    `  --content: var(--oasis-s1) !important;`,
    `  --shell: var(--oasis-s1) !important;`,
    `  --body-background: var(--oasis-s1) !important;`,
    `  --foreground: ${inks.foreground} !important;`,
    `  --secondary-foreground: ${inks.secondaryForeground} !important;`,
    `  --muted-foreground: ${inks.mutedForeground} !important;`,
    `  --placeholder: ${inks.placeholder} !important;`,
    `  --card: var(--oasis-s3) !important;`,
    `  --card-foreground: var(--foreground) !important;`,
    `  --card-border: var(--oasis-b2) !important;`,
    `  --popover: var(--oasis-s4) !important;`,
    `  --popover-foreground: var(--foreground) !important;`,
    `  --border: var(--oasis-b1) !important;`,
    `  --input: var(--oasis-b2) !important;`,
    `  --primary: ${accent.primary} !important;`,
    `  --primary-foreground: ${accent.primaryForeground} !important;`,
    `  --link: ${accent.link} !important;`,
    `  --ring: ${accent.ring} !important;`,
    `  --accent: ${accent.accent} !important;`,
    `  --accent-foreground: ${accent.accentForeground} !important;`,
    `  --secondary: ${accent.secondary} !important;`,
    `  --muted: ${accent.muted} !important;`,
    `  --error: ${status.error} !important;`,
    `  --warning: ${status.warning} !important;`,
    `  --success: ${status.success} !important;`,
    /* Family 2: Tailwind v4 --color-* aliases */
    `  --color-background: var(--oasis-s1) !important;`,
    `  --color-foreground: var(--foreground) !important;`,
    `  --color-sidebar: var(--oasis-s0) !important;`,
    `  --color-sidebar-foreground: var(--sidebar-foreground) !important;`,
    `  --color-sidebar-muted: var(--oasis-hover) !important;`,
    `  --color-sidebar-secondary: var(--oasis-s2) !important;`,
    `  --color-card: var(--oasis-s2) !important;`,
    `  --color-card-foreground: var(--foreground) !important;`,
    `  --color-card-border: var(--oasis-b2) !important;`,
    `  --color-popover: var(--oasis-s4) !important;`,
    `  --color-popover-foreground: var(--foreground) !important;`,
    `  --color-border: var(--oasis-b1) !important;`,
    `  --color-muted: var(--muted) !important;`,
    `  --color-muted-foreground: var(--muted-foreground) !important;`,
    `  --color-secondary: var(--secondary) !important;`,
    `  --color-secondary-foreground: var(--secondary-foreground) !important;`,
    `  --color-accent: var(--accent) !important;`,
    `  --color-accent-foreground: var(--accent-foreground) !important;`,
    `  --color-primary: var(--primary) !important;`,
    `  --color-primary-foreground: var(--primary-foreground) !important;`,
    /* Family 3: Onyx / SDK */
    `  --glass: var(--oasis-s4) !important;`,
    `  --glass-border: var(--oasis-b2) !important;`,
    `  --onyx-frame: var(--oasis-s0) !important;`,
    `  --onyx-well: var(--oasis-s1) !important;`,
    `  --onyx-raised: var(--oasis-s2) !important;`,
    `  --onyx-selected: var(--oasis-s2) !important;`,
    `  --onyx-hover: var(--oasis-hover) !important;`,
    `  --onyx-key: var(--oasis-s2) !important;`,
    `  --shell-canvas: var(--oasis-s0) !important;`,
    `  --card-edge: var(--oasis-b2) !important;`,
    `  --sash-line: var(--oasis-b1) !important;`,
    `  --rt-color-dark: var(--oasis-s4) !important;`,
    `  --rt-color-white: var(--foreground) !important;`,
    `  --sdk-color-surface: var(--oasis-s2) !important;`,
    `  --sdk-color-canvas: var(--oasis-s0) !important;`,
    `  --sdk-toolbar-bg: var(--oasis-s2) !important;`,
    `  --sdk-sidebar-bg: var(--oasis-s0) !important;`,
    `  --sdk-primary: var(--primary) !important;`,
    `  --sdk-border: var(--oasis-b1) !important;`,
    /* Family 4: VSCode / Monaco */
    `  --vscode-foreground: var(--foreground) !important;`,
    `  --vscode-editor-background: var(--oasis-s1) !important;`,
    `  --vscode-editor-foreground: var(--foreground) !important;`,
    `  --vscode-editorGutter-background: var(--oasis-s1) !important;`,
    `  --vscode-sideBar-background: var(--oasis-s0) !important;`,
    `  --vscode-sideBar-foreground: var(--sidebar-foreground) !important;`,
    `  --vscode-panel-background: var(--oasis-s1) !important;`,
    `  --vscode-titleBar-activeBackground: var(--oasis-s0) !important;`,
    `  --vscode-titleBar-activeForeground: var(--foreground) !important;`,
    `  --vscode-editorWidget-background: var(--oasis-s4) !important;`,
    `  --vscode-editorWidget-foreground: var(--foreground) !important;`,
    `  --vscode-editorWidget-border: var(--oasis-b2) !important;`,
    `  --vscode-editorHoverWidget-background: var(--oasis-s4) !important;`,
    `  --vscode-editorHoverWidget-foreground: var(--foreground) !important;`,
    `  --vscode-editorHoverWidget-border: var(--oasis-b2) !important;`,
    `  --vscode-menu-background: var(--oasis-s4) !important;`,
    `  --vscode-menu-foreground: var(--foreground) !important;`,
    `  --vscode-menu-selectionBackground: var(--oasis-menu-hover) !important;`,
    `  --vscode-menu-selectionForeground: var(--accent-foreground) !important;`,
    `  --vscode-menu-border: var(--oasis-b2) !important;`,
    `  --vscode-quickInput-background: var(--oasis-s4) !important;`,
    `  --vscode-quickInput-foreground: var(--foreground) !important;`,
    `  --vscode-dropdown-background: var(--oasis-s4) !important;`,
    `  --vscode-dropdown-foreground: var(--foreground) !important;`,
    `  --vscode-dropdown-border: var(--oasis-b2) !important;`,
    `  --vscode-input-background: var(--oasis-s3) !important;`,
    `  --vscode-input-foreground: var(--foreground) !important;`,
    `  --vscode-input-placeholderForeground: var(--placeholder) !important;`
  ];
}

export function compileThemeCss(tokens: GeneratedThemeTokens, options: CompileThemeOptions = {}): string {
  const safeId = options.themeId ? sanitizeCssValue(options.themeId).replace(/"/g, '') : '';
  const rootSel = safeId ? `html[data-oasis-theme="${safeId}"]` : 'html[data-oasis-theme]';
  const tokenLines = buildTokenDeclarations(tokens, options).join('\n');
  const fontRules: string[] = [];

  if (options.fontFamily) {
    const fam = sanitizeCssValue(options.fontFamily);
    if (fam) fontRules.push(`  font-family: ${fam} !important;`);
  }
  if (typeof options.fontSizePx === 'number' && Number.isFinite(options.fontSizePx)) {
    fontRules.push(`  font-size: ${clamp(Math.round(options.fontSizePx), 11, 20)}px !important;`);
  }
  if (options.fontWeightScale && options.fontWeightScale !== 1) {
    fontRules.push(`  font-weight: var(--oasis-weight-base);`);
  }

  const sections: string[] = [
    `/* Oasis OKLCH 5-Tier Holistic Theme (${tokens.mode}) */`,
    `${rootSel},\n${rootSel} > body,\n${rootSel} .monaco-workbench {\n${tokenLines}\n}`,
    /* Core Shells & Splitters with MANDATORY Browser Hole Exclusion */
    `${rootSel} > body:not([data-has-browser-hole="true"]) {\n  background: var(--oasis-s1) !important;\n  color: var(--foreground) !important;\n${fontRules.join('\n')}\n}`,
    `${rootSel} :is(.agy-sheet, .agy-shell, .agy-inset-shell):not([data-has-browser-hole="true"]) {\n  background: var(--oasis-s1) !important;\n  color: var(--foreground) !important;\n  border-color: var(--oasis-b1) !important;\n  --shell-canvas: var(--oasis-s0) !important;\n}`,
    `${rootSel} .agy-shell :is(aside, div).bg-sidebar {\n  background-color: var(--oasis-s0) !important;\n  color: var(--sidebar-foreground) !important;\n}`,
    `${rootSel} [data-testid="sidebar-split"] > div:nth-child(2):not([data-sash-handle]),\n${rootSel} [data-testid="aux-pane-split"] > div:nth-child(2):not([data-sash-handle]) {\n  background: var(--oasis-b1) !important;\n  width: 1px !important;\n}`,
    `${rootSel} [data-testid="bottom-terminal-panel"] {\n  background: var(--oasis-s0) !important;\n  border-top: 1px solid var(--oasis-b1) !important;\n}`,
    /* Semantic surface classes */
    `${rootSel} .bg-background { background-color: var(--oasis-s1) !important; color: var(--foreground) !important; }`,
    `${rootSel} .bg-card { background-color: var(--oasis-s2) !important; color: var(--foreground) !important; }`,
    `${rootSel} .bg-popover { background-color: var(--oasis-s4) !important; color: var(--foreground) !important; }`,
    /* S4 Floating Popovers, Menus & Tooltips (guarded against empty nodes & composer descendants) */
    `${rootSel} :is(.agy-selection-pill, [data-testid*="selection-pill"], .surface-glass, .surface-opaque, .agy-overlay, .agy-fastpick, [data-testid="fastpick"], [data-testid="slash-command-menu"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper] > *, [data-testid="permissions-menu"], [data-testid="context-menu-popup"], [data-testid="model-selector-menu"], [data-testid="side-question-panel"], [role="tooltip"], .agy-toast):not(:empty):not([data-testid="agent-input-box"]):not(.surface-composer-card):not([data-testid="agent-input-box"] *):not(.surface-composer-card *) {\n  background-color: var(--oasis-s4) !important;\n  color: var(--foreground) !important;\n  border: 1px solid var(--oasis-b2) !important;\n  box-shadow: var(--oasis-hi), var(--oasis-shadow-float) !important;\n}`,
    `${rootSel} :is([role="menuitem"], [role="option"], .agy-overlay-item, [data-testid="ask-question-option"]):is(:hover, [data-highlighted], [aria-selected="true"]) {\n  background-color: var(--oasis-menu-hover) !important;\n  color: var(--accent-foreground) !important;\n}`,
    /* S3 Focal Layer: Unified User Bubble Frame Reset & Composer Card */
    `${rootSel} [data-testid="user-input-step"] {\n  --card: var(--oasis-bubble-bg) !important;\n  --color-card: var(--oasis-bubble-bg) !important;\n  --card-border: transparent !important;\n  --color-card-border: transparent !important;\n}`,
    `${rootSel} .agy-user-bubble-frame {\n  background: transparent !important;\n  border: 0 !important;\n  padding: 0 !important;\n  box-shadow: none !important;\n  border-radius: var(--oasis-r-lg) !important;\n}`,
    `${rootSel} :is([data-testid="user-message-bubble"], .agy-user-bubble) {\n  border-radius: var(--oasis-r-lg) !important;\n  padding: 10px 15px !important;\n  background-color: var(--oasis-bubble-bg) !important;\n  color: var(--foreground) !important;\n  border: 1px solid var(--oasis-bubble-border) !important;\n  box-shadow: var(--oasis-hi), var(--oasis-card-shadow) !important;\n}`,
    `${rootSel} .surface-composer-card {\n  border-radius: var(--oasis-r-xl) !important;\n  border: 1px solid var(--oasis-b2) !important;\n  background-color: var(--oasis-s3) !important;\n  color: var(--foreground) !important;\n  box-shadow: var(--oasis-hi), var(--oasis-card-shadow) !important;\n}`,
    /* S1 & S2 Reading Flow: Borderless AI Prose + Inlaid Code/Table Cards */
    `${rootSel} :is([data-testid="planner-response-text"], [data-testid="agent-response"], [data-testid="artifact-view"]) :is(p, li) {\n  line-height: 1.7;\n  letter-spacing: 0.004em;\n}`,
    `${rootSel} :is(pre, code, .code-block) { font-family: var(--oasis-mono) !important; }`,
    `${rootSel} :is(pre, pre > div:is(.border, .bg-muted), .agy-md-table.md-table-frame, .md-table-host > .md-table-scroll) {\n  border-radius: var(--oasis-r-md) !important;\n  border: 1px solid var(--oasis-b1) !important;\n  background-color: var(--oasis-s2) !important;\n  box-shadow: var(--oasis-hi) !important;\n}`,
    `${rootSel} :not(pre) > code {\n  background-color: var(--oasis-pill-bg) !important;\n  color: var(--foreground) !important;\n  border: 1px solid var(--oasis-b1) !important;\n  border-radius: var(--oasis-r-sm) !important;\n  padding: 1px 5px !important;\n}`,
    /* Deep Cohesion Layer (Sidebar Rows & Stream Cards) */
    options.deepCards === false
      ? ''
      : [
          `${rootSel}[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"], .agy-sidebar-row, [data-testid="conversation-row-history"]) {\n  --oasis-row-bg: var(--oasis-s0);\n  border-radius: var(--oasis-r-md) !important;\n  color: var(--muted-foreground) !important;\n}`,
          `${rootSel}[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"], .agy-sidebar-row)[data-selected="true"] {\n  --oasis-row-bg: var(--oasis-s2);\n  background-color: var(--oasis-s2) !important;\n  box-shadow: var(--oasis-hi), inset 0 0 0 1px var(--oasis-b2), var(--oasis-card-shadow) !important;\n  color: var(--foreground) !important;\n  font-weight: var(--oasis-weight-medium) !important;\n}`,
          `${rootSel}[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"], .agy-sidebar-row) .agy-row-actions {\n  background: linear-gradient(90deg, transparent, var(--oasis-row-bg, var(--oasis-s0)) 32%, var(--oasis-row-bg, var(--oasis-s0))) !important;\n}`,
          `${rootSel}[data-oasis-cards="1"] :is([data-testid="step-plan"], [data-testid="artifact-card"], [data-testid="bubble-artifact-card"], .artifact-card, [data-testid="queued-messages-card"], [data-testid="interaction-takeover-card"]) {\n  background-color: var(--oasis-s2) !important;\n  border: 1px solid var(--oasis-b2) !important;\n  border-radius: var(--oasis-r-lg) !important;\n  box-shadow: var(--oasis-hi), var(--oasis-card-shadow) !important;\n}`
        ].join('\n'),
    /* Compact Layout Density */
    options.compactLayout
      ? `${rootSel}[data-oasis-compact="1"] :is([data-testid="conversation-row-sidebar"], .agy-sidebar-row) { padding-top: 4px !important; padding-bottom: 4px !important; }\n${rootSel}[data-oasis-compact="1"] :is([data-testid="user-message-bubble"], .agy-user-bubble) { padding: 7px 12px !important; }\n${rootSel}[data-oasis-compact="1"] :is([data-testid="planner-response-text"], [data-testid="agent-response"]) :is(p, li) { line-height: 1.54; }`
      : '',
    /* Subtle Scrollbars & Selection */
    `${rootSel} ::-webkit-scrollbar { width: 6px; height: 6px; }\n${rootSel} ::-webkit-scrollbar-track { background: transparent; }\n${rootSel} ::-webkit-scrollbar-thumb { background: var(--oasis-scroll); border-radius: 999px; }\n${rootSel} ::-webkit-scrollbar-thumb:hover { background: var(--oasis-scroll-hover); }\n${rootSel} ::selection { background: color-mix(in srgb, var(--primary) 24%, transparent); }`
  ];

  if (options.customCss && options.customCss.trim()) {
    sections.push(`/* User Custom CSS */\n${sanitizeCustomCssBlock(options.customCss)}`);
  }

  /* Final Mandatory Browser Hole Guard (cannot be overridden by user CSS) */
  sections.push(
    `${rootSel} [data-has-browser-hole="true"],\n${rootSel} .browser-hole-ancestor[data-has-browser-hole="true"] {\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n}`
  );

  return sections.filter(Boolean).join('\n\n') + '\n';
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
    userBubbleTint: config.params.userBubbleTint ? 0.28 : 0,
    fontFamily: config.params.fontFamily || undefined,
    fontWeightScale: config.params.fontWeightScale,
    customCss: options.customCss
  });
  return { ...compiled, seed };
}
