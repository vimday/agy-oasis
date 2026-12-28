import type { SyntaxTokens } from './types.js';

function syn(spec: string): SyntaxTokens {
  const [comment, keyword, string, number, fn, type, property, punct] = spec.split(',').map((h) => `#${h}`);
  return { comment: comment!, keyword: keyword!, string: string!, number: number!, fn: fn!, type: type!, property: property!, punct: punct! };
}

/** Soft-pastel Material-inspired syntax harmony (lilac keywords, ice-cyan ops, sky fns, sage strings, coral nums, honey types). */
export const MATERIAL_SYN_DARK = syn('7d95a3,c792ea,c3e88d,f78c6c,82aaff,ffcb6b,f07178,89ddff');
export const MATERIAL_SYN_LIGHT = syn('5b6e78,7c4dff,4d7c22,ba4219,2e5be0,9e5c00,c42b47,007c8a');

const CURATED_DARK: Readonly<Record<string, SyntaxTokens>> = {
  atelier: syn('798296,a6b7e8,8ec9ad,deb585,80c3dc,c5a8e6,d999ae,8c95a8'),
  folio: syn('8a8175,c89b6a,97bd96,d99a74,9eb8cc,c7a7c8,cfa18c,968d82'),
  inkslate: syn('70849c,c084fc,6ee7b7,ffb454,22d3ee,7dd3fc,ff6b9d,8796a8'),
  nocturne: syn('7b88a8,f284a2,7cd8b2,e5be7a,68d6ec,c29df7,92b4f8,8e9fc0'),
  monolith: syn('6f7785,a5b8e8,98c9b8,d8b894,d8e2f2,c4b5e6,bac4d8,848d9e'),
  kanso: syn('7d7a72,8ac4a8,c4ba84,d69974,9bb8ce,c2a6c8,d4a59a,949087'),
  onyx: syn('6e717a,d8b779,8ec5aa,df9d78,b6cbe6,c6b2df,e5e1d8,888b94'),
  tokyonight: syn('6e7aa1,bb9af7,9ece6a,ff9e64,7aa2f7,2ac3de,7dcfff,89ddff'),
  catppuccin: syn('7f849c,cba6f7,a6e3a1,fab387,89b4fa,f9e2af,f38ba8,94e2d5'),
  nord: syn('7b88a1,81a1c1,a3be8c,d08770,88c0d0,ebcb8b,b48ead,8fbcbb'),
  rosepine: syn('7e7994,c4a7e7,9ccfd8,f6c177,ebbcba,31748f,eb6f92,908caa'),
  dracula: syn('7c86ad,cf9cf7,7ee098,f2b37c,78d8ee,f0e496,f28cc2,9aa5c4'),
  gruvbox: syn('928374,fb8272,b8bb66,fe9b5a,8ec07c,fabd5f,d3869b,a89984'),
};
const CURATED_LIGHT: Readonly<Record<string, SyntaxTokens>> = {
  atelier: syn('646e80,415b99,287052,9c5718,1d6a85,6b46a8,a8385c,586375'),
  folio: syn('73695d,7e531f,346b48,9e4c1e,2b5e7a,6b4482,943c3c,645b50'),
  inkslate: syn('64748b,7c3aed,059669,b45309,0e7490,0284c7,be185d,475569'),
  nocturne: syn('596482,b52f58,177554,855209,0c6b8a,663eb8,2e52ad,52607d'),
  monolith: syn('6b7280,354c8c,246652,8f5720,1e2430,5e4699,42526b,5d6675'),
  kanso: syn('737068,2d6650,5e6b2e,9c4e24,2e5675,6e4878,8f483e,5f5c55'),
  latte: syn('6c6f85,8839ef,40a02b,fe640b,1e66f5,df8e1d,d20f39,179299'),
  solarized: syn('657b83,859900,2aa198,cb4b16,268bd2,b58900,d33682,586e75'),
};

const MATERIAL_SYN_IDS = new Set(['ocean', 'palenight', 'oceanic', 'darker']);
const FLAT_DEFAULT_IDS = new Set(['ocean', 'palenight', 'oceanic', 'darker', 'monolith', 'kanso']);

export function isFlatMaterialPreset(themeId?: string): boolean {
  return Boolean(themeId && FLAT_DEFAULT_IDS.has(themeId));
}

export function resolvePresetSyntax(
  themeId: string | undefined,
  isDark: boolean,
  fallback: SyntaxTokens,
): SyntaxTokens {
  if (!themeId) return fallback;
  if (MATERIAL_SYN_IDS.has(themeId)) return isDark ? MATERIAL_SYN_DARK : MATERIAL_SYN_LIGHT;
  const map = isDark ? CURATED_DARK : CURATED_LIGHT;
  return map[themeId] ?? fallback;
}

/**
 * Editorial Markdown & Agentic Cognitive Depth layer for long-form Antigravity reading:
 * refined heading rhythm, Swiss vertical-borderless tables, magazine blockquotes, tinted inline code chips & list markers.
 */
export const THEME_EDITORIAL_CSS = `
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(p,li){line-height:1.72}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(h1,h2,h3,h4){letter-spacing:-0.02em;line-height:1.32;font-weight:600;color:var(--foreground)}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(h1,h2){border-bottom:1px solid color-mix(in srgb,var(--oasis-b1) 70%,transparent);padding-bottom:.28em;margin-top:1.3em}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"])>:is(h1,h2):first-child{margin-top:0}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(strong,b){font-weight:600;color:var(--foreground)}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) li::marker{color:color-mix(in srgb,var(--primary) 58%,var(--muted-foreground))}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) a{color:var(--link)!important;text-decoration-color:color-mix(in srgb,var(--link) 36%,transparent)}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) blockquote{border-left:2px solid color-mix(in srgb,var(--primary) 52%,var(--oasis-b2))!important;background-color:color-mix(in srgb,var(--primary) 3%,transparent)!important;padding:7px 13px!important;border-radius:0 7px 7px 0!important;color:var(--secondary-foreground)!important}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) hr{border-color:var(--oasis-b1)!important}
__R__ :is(.agy-md-table,.md-table-host) :is(th,td){border-left:0!important;border-right:0!important;border-bottom:1px solid color-mix(in srgb,var(--oasis-b1) 82%,transparent)!important}
__R__ :is(.agy-md-table,.md-table-host) th{background-color:color-mix(in srgb,var(--foreground) 3.4%,transparent)!important;color:var(--secondary-foreground);font-weight:600;letter-spacing:.015em}
__R__ :is(.agy-md-table,.md-table-host) tbody tr:hover td{background-color:color-mix(in srgb,var(--foreground) 2.5%,transparent)!important}
__R__ :is(.agy-md-table,.md-table-host) tbody tr:last-child td{border-bottom:0!important}
__R__ :is(.agy-md-table,.md-table-host) td{font-variant-numeric:tabular-nums}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"],[data-testid="user-message-bubble"],.markdown-body,.prose) :not(pre):not(.shiki):not(.hljs):not([data-language])>code:not(pre code){background-color:color-mix(in srgb,var(--primary) 5%,var(--oasis-pill-bg))!important;color:var(--foreground)!important;border:1px solid var(--oasis-b1)!important;border-radius:5px!important;padding:1.5px 5.5px!important;font-size:.9em}
`;

/**
 * Monolithic Flat Borderless UI layer inspired by classic Material & architectural workspaces:
 * unifies sidebar, titlebar, tab bar, canvas, overview panel, terminal and Monaco chrome
 * onto one seamless S1 plane with whisper-light micro-tonal surfaces and surgical accent hairlines.
 */
export const THEME_FLAT_CSS = `
__R__,__R__>body,__R__ .monaco-workbench{--oasis-hi:0 0 0 0 transparent!important;--oasis-card-shadow:none!important;--sidebar:var(--oasis-s1)!important;--color-sidebar:var(--oasis-s1)!important;--shell-canvas:var(--oasis-s1)!important;--bg-secondary:var(--oasis-s1)!important;--onyx-frame:var(--oasis-s1)!important;--sdk-color-canvas:var(--oasis-s1)!important;--sdk-toolbar-bg:var(--oasis-s1)!important;--sdk-sidebar-bg:var(--oasis-s1)!important;--sidebar-border:transparent!important;--border-subtle:transparent!important;--card-border:transparent!important;--vscode-sideBar-background:var(--oasis-s1)!important;--vscode-sideBarSectionHeader-background:var(--oasis-s1)!important;--vscode-activityBar-background:var(--oasis-s1)!important;--vscode-editorGroupHeader-tabsBackground:var(--oasis-s1)!important;--vscode-tab-inactiveBackground:var(--oasis-s1)!important;--vscode-statusBar-background:var(--oasis-s1)!important;--vscode-terminal-background:var(--oasis-s1)!important;--vscode-titleBar-activeBackground:var(--oasis-s1)!important;--vscode-sideBar-border:transparent!important;--vscode-activityBar-border:transparent!important;--vscode-editorGroupHeader-tabsBorder:transparent!important;--vscode-tab-border:transparent!important;--vscode-statusBar-border:transparent!important;--vscode-panel-border:transparent!important;--vscode-titleBar-border:transparent!important}
__R__[data-oasis-theme]:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor),__R__[data-oasis-theme]>body:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor),__R__[data-oasis-theme] .agy-shell:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor),__R__[data-oasis-theme] :is(.agy-sheet,.agy-inset-shell,[data-testid="overview-panel"],header,[data-testid="pane-titlebar-toolbar"],[data-testid="aux-pane-tab-bar"],[data-testid="side-panel-header"],[data-testid="aux-pane-header"],[data-testid="conversation-header"],.agy-titlebar,[data-testid="bottom-terminal-panel"],.agy-shell :is(aside,div).bg-sidebar):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-color:var(--oasis-s1)!important;border-color:transparent!important;--shell-canvas:var(--oasis-s1)!important}
__R__[data-oasis-theme] :is([data-testid="side-panel-body"],[data-testid="aux-pane"]):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor):not(:has([data-has-browser-hole="true"],iframe,webview)){background-color:var(--oasis-s1)!important;border-color:transparent!important;--shell-canvas:var(--oasis-s1)!important}
__R__[data-oasis-theme] :is(.agy-sheet,.agy-inset-shell){border-radius:0!important;box-shadow:none!important}
__R__[data-oasis-theme] :is([data-testid="sidebar-split"],[data-testid="aux-pane-split"])>:is([role="separator"],[data-panel-resize-handle-id]){background-color:transparent!important;transition:background-color 140ms ease}
__R__[data-oasis-theme] :is([data-testid="sidebar-split"],[data-testid="aux-pane-split"])>:is([role="separator"],[data-panel-resize-handle-id]):hover{background-color:color-mix(in srgb,var(--primary) 46%,transparent)!important}
__R__[data-oasis-theme] :is([data-testid="aux-pane-tab-bar"],.agy-tab-bar) [role="tab"][aria-selected="true"]{background-color:transparent!important;border-color:transparent!important;border-radius:0!important;box-shadow:inset 0 -2px 0 var(--primary)!important;color:var(--foreground)!important}
__R__[data-oasis-theme] :is([data-testid="aux-pane-tab-bar"],.agy-tab-bar) [role="tab"][aria-selected="true"]:focus-visible{outline:2px solid var(--primary)!important;outline-offset:-2px!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row,[data-testid="conversation-row-history"]){--oasis-row-bg:var(--oasis-s1)!important;border-radius:6px!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row):hover:not([data-selected="true"]){--oasis-row-bg:color-mix(in srgb,var(--foreground) 4.2%,var(--oasis-s1))!important;background-color:var(--oasis-row-bg)!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]{--oasis-row-bg:color-mix(in srgb,var(--primary) 10%,var(--oasis-s1))!important;background-color:var(--oasis-row-bg)!important;border-radius:0 6px 6px 0!important;box-shadow:inset 2px 0 0 var(--primary)!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]:focus-visible{outline:2px solid var(--primary)!important;outline-offset:-2px!important}
__R__[data-oasis-theme] :is([data-testid="step-plan"],[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],[data-testid="diff-summary-bar"],.agy-changes-bar){background-color:color-mix(in srgb,var(--foreground) 2.8%,var(--oasis-s1))!important;border-color:transparent!important;border-radius:8px!important;box-shadow:none!important}
__R__[data-oasis-theme] :is(.agy-md-table.md-table-frame,.md-table-host>.md-table-scroll){background-color:transparent!important;border-color:transparent!important;box-shadow:none!important}
__R__[data-oasis-theme] :is(pre,pre>div:is(.border,.bg-muted)){background-color:color-mix(in srgb,var(--oasis-s0) 64%,var(--oasis-s1))!important;border-color:transparent!important;border-radius:6px!important;box-shadow:none!important}
__R__[data-oasis-theme] :is([data-testid="user-message-bubble"],.agy-user-bubble){background-color:color-mix(in srgb,var(--primary) 5.5%,color-mix(in srgb,var(--foreground) 2.2%,var(--oasis-s1)))!important;border-color:transparent!important;border-radius:0 8px 8px 0!important;box-shadow:inset 2px 0 0 color-mix(in srgb,var(--primary) 62%,transparent)!important}
__R__[data-oasis-theme] .surface-composer-card{background-color:color-mix(in srgb,var(--foreground) 3.8%,var(--oasis-s1))!important;border-color:transparent!important;border-radius:8px!important;box-shadow:none!important;background-image:linear-gradient(90deg,transparent 8px,color-mix(in srgb,var(--foreground) 12%,transparent) 8px,color-mix(in srgb,var(--foreground) 12%,transparent) calc(100% - 8px),transparent calc(100% - 8px))!important;background-size:100% 1px!important;background-position:bottom center!important;background-repeat:no-repeat!important}
__R__[data-oasis-theme] .surface-composer-card:focus-within{border-color:transparent!important;box-shadow:none!important;background-image:linear-gradient(90deg,transparent 8px,var(--primary) 8px,var(--primary) calc(100% - 8px),transparent calc(100% - 8px))!important;background-size:100% 2px!important;background-position:bottom center!important;background-repeat:no-repeat!important}
__R__[data-oasis-theme] :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"],[data-testid="user-message-bubble"],.markdown-body,.prose) :not(pre):not(.shiki):not(.hljs):not([data-language])>code:not(pre code){background-color:color-mix(in srgb,var(--primary) 5%,color-mix(in srgb,var(--foreground) 5.5%,var(--oasis-s1)))!important;border-color:transparent!important;border-radius:5px!important}
`;
