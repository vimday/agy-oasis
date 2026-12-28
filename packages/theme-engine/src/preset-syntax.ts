import type { SyntaxTokens } from './types.js';

const INKSLATE_SYN_DARK: SyntaxTokens = {
  comment: '#70849c', keyword: '#c084fc', string: '#6ee7b7', number: '#ffb454',
  fn: '#22d3ee', type: '#7dd3fc', property: '#ff6b9d', punct: '#8796a8',
};
const INKSLATE_SYN_LIGHT: SyntaxTokens = {
  comment: '#64748b', keyword: '#7c3aed', string: '#059669', number: '#b45309',
  fn: '#0e7490', type: '#0284c7', property: '#be185d', punct: '#475569',
};
const NOCTURNE_SYN_DARK: SyntaxTokens = {
  comment: '#7b88a8', keyword: '#f284a2', string: '#7cd8b2', number: '#e5be7a',
  fn: '#68d6ec', type: '#c29df7', property: '#92b4f8', punct: '#8e9fc0',
};
const NOCTURNE_SYN_LIGHT: SyntaxTokens = {
  comment: '#596482', keyword: '#b52f58', string: '#177554', number: '#855209',
  fn: '#0c6b8a', type: '#663eb8', property: '#2e52ad', punct: '#52607d',
};
const ONYX_SYN_DARK: SyntaxTokens = {
  comment: '#6e717a', keyword: '#d8b779', string: '#8ec5aa', number: '#df9d78',
  fn: '#b6cbe6', type: '#c6b2df', property: '#e5e1d8', punct: '#888b94',
};
/** Soft-pastel Material-inspired syntax harmony (lilac keywords, ice-cyan ops, sky fns, sage strings, coral nums, honey types). */
export const MATERIAL_SYN_DARK: SyntaxTokens = {
  comment: '#7d95a3', keyword: '#c792ea', string: '#c3e88d', number: '#f78c6c',
  fn: '#82aaff', type: '#ffcb6b', property: '#f07178', punct: '#89ddff',
};
export const MATERIAL_SYN_LIGHT: SyntaxTokens = {
  comment: '#5b6e78', keyword: '#7c4dff', string: '#4d7c22', number: '#ba4219',
  fn: '#2e5be0', type: '#9e5c00', property: '#c42b47', punct: '#007c8a',
};

const MATERIAL_FLAT_IDS = new Set(['ocean', 'palenight', 'oceanic', 'darker']);

export function isFlatMaterialPreset(themeId?: string): boolean {
  return Boolean(themeId && MATERIAL_FLAT_IDS.has(themeId));
}

export function resolvePresetSyntax(
  themeId: string | undefined,
  isDark: boolean,
  fallback: SyntaxTokens,
): SyntaxTokens {
  if (themeId === 'inkslate') return isDark ? INKSLATE_SYN_DARK : INKSLATE_SYN_LIGHT;
  if (themeId === 'nocturne') return isDark ? NOCTURNE_SYN_DARK : NOCTURNE_SYN_LIGHT;
  if (themeId === 'onyx' && isDark) return ONYX_SYN_DARK;
  if (themeId && MATERIAL_FLAT_IDS.has(themeId)) return isDark ? MATERIAL_SYN_DARK : MATERIAL_SYN_LIGHT;
  return fallback;
}

/**
 * Seamless Flat Borderless UI layer inspired by classic flat editorial workspaces:
 * removes structural grid dividers, drop shadows and top bevel glare while emphasizing
 * active tabs, selected sidebar rows and focused inputs with crisp accent hairlines.
 */
export const THEME_FLAT_CSS = `
__R__,__R__>body,__R__ .monaco-workbench{--oasis-hi:0 0 0 0 transparent!important;--oasis-card-shadow:none!important;--sidebar-border:transparent!important;--border-subtle:transparent!important;--card-border:transparent!important}
__R__[data-oasis-theme] :is(.agy-sheet,.agy-inset-shell,[data-testid="overview-panel"],[data-testid="side-panel-body"],[data-testid="aux-pane"],header,[data-testid="pane-titlebar-toolbar"],[data-testid="aux-pane-tab-bar"],[data-testid="side-panel-header"],[data-testid="aux-pane-header"],[data-testid="conversation-header"],.agy-titlebar,[data-testid="bottom-terminal-panel"],.agy-shell :is(aside,div).bg-sidebar):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){border-color:transparent!important}
__R__[data-oasis-theme] :is([data-testid="sidebar-split"],[data-testid="aux-pane-split"])>:is([role="separator"],[data-panel-resize-handle-id]){background-color:transparent!important;transition:background-color 140ms ease}
__R__[data-oasis-theme] :is([data-testid="sidebar-split"],[data-testid="aux-pane-split"])>:is([role="separator"],[data-panel-resize-handle-id]):hover{background-color:color-mix(in srgb,var(--primary) 44%,transparent)!important}
__R__[data-oasis-theme] :is([data-testid="aux-pane-tab-bar"],.agy-tab-bar) [role="tab"][aria-selected="true"]{background-color:transparent!important;border-color:transparent!important;border-radius:0!important;box-shadow:inset 0 -2px 0 var(--primary)!important;color:var(--foreground)!important}
__R__[data-oasis-theme] :is([data-testid="aux-pane-tab-bar"],.agy-tab-bar) [role="tab"][aria-selected="true"]:focus-visible{outline:2px solid var(--primary)!important;outline-offset:-2px!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]{--oasis-row-bg:color-mix(in srgb,var(--primary) 11%,var(--oasis-s0))!important;background-color:var(--oasis-row-bg)!important;border-radius:0 var(--oasis-r-sm) var(--oasis-r-sm) 0!important;box-shadow:inset 2px 0 0 var(--primary)!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]:focus-visible{outline:2px solid var(--primary)!important;outline-offset:-2px!important}
__R__[data-oasis-theme] :is([data-testid="step-plan"],[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],[data-testid="diff-summary-bar"],.agy-changes-bar,pre,pre>div:is(.border,.bg-muted)){border-color:transparent!important;box-shadow:none!important}
__R__[data-oasis-theme] pre{background-color:color-mix(in srgb,var(--oasis-s0) 84%,var(--oasis-code-bg))!important}
__R__[data-oasis-theme] :is([data-testid="user-message-bubble"],.agy-user-bubble){background-color:color-mix(in srgb,var(--foreground) 4.5%,var(--oasis-s2))!important;border-color:transparent!important;box-shadow:none!important}
__R__[data-oasis-theme] .surface-composer-card{background-color:color-mix(in srgb,var(--foreground) 3%,var(--oasis-s2))!important;border-color:transparent!important;box-shadow:none!important}
__R__[data-oasis-theme] .surface-composer-card:focus-within{border-color:transparent!important;box-shadow:none!important;background-image:linear-gradient(90deg,transparent 12px,color-mix(in srgb,var(--primary) 82%,transparent) 12px,color-mix(in srgb,var(--primary) 82%,transparent) calc(100% - 12px),transparent calc(100% - 12px))!important;background-size:100% 2px!important;background-position:bottom center!important;background-repeat:no-repeat!important}
__R__[data-oasis-theme] :not(pre)>code{border-color:transparent!important}
`;
