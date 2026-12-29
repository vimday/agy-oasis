import { clamp, hexToOklch, solveDualContrastOklch } from './oklch.js';
import type { SurfaceStyle, SyntaxStyle, SyntaxTokens } from './types.js';

function syn(spec: string): SyntaxTokens {
  const [comment, keyword, string, number, fn, type, property, punct] = spec.split(',').map((h) => `#${h}`);
  return { comment: comment!, keyword: keyword!, string: string!, number: number!, fn: fn!, type: type!, property: property!, punct: punct! };
}

/** Soft-pastel Material-inspired syntax harmony (lilac keywords, ice-cyan ops, sky fns, sage strings, coral nums, honey types). */
export const MATERIAL_SYN_DARK = syn('7d95a3,c792ea,c3e88d,f78c6c,82aaff,ffcb6b,f07178,89ddff');
export const MATERIAL_SYN_LIGHT = syn('5b6e78,7c4dff,4d7c22,ba4219,2e5be0,9e5c00,c42b47,007c8a');

const CURATED_DARK: Readonly<Record<string, SyntaxTokens>> = {
  atelier: syn('8690a6,a6b7e8,8ec9ad,deb585,80c3dc,c5a8e6,d999ae,929cb0'),
  folio: syn('968d80,c89b6a,97bd96,d99a74,9eb8cc,c7a7c8,cfa18c,a0978c'),
  inkslate: syn('7e92ab,c084fc,6ee7b7,ffb454,22d3ee,7dd3fc,ff6b9d,90a0b3'),
  nocturne: syn('8794b5,f284a2,7cd8b2,e5be7a,68d6ec,c29df7,92b4f8,95a6c7'),
  monolith: syn('8891a0,a5b8e8,98c9b8,d8b894,d8e2f2,c4b5e6,bac4d8,949eae'),
  kanso: syn('949087,8ac4a8,c4ba84,d69974,9bb8ce,c2a6c8,d4a59a,a39e95'),
  flexoki: syn('878580,879a39,3aa99f,8b7ec8,da702c,d0a215,4385be,9c9a92'),
  kanagawa: syn('9392a8,957fb8,98bb6c,d27e99,7e9cd8,7aa89f,e6c384,9cabca'),
  rams: syn('8d9096,f27c4e,8ec49c,e6b86a,9cb4d4,c9a8d8,d8d6cf,9fa3aa'),
  velvet: syn('7c818c,bfa8e2,8ec4ab,dda780,8bb5dc,dec28c,d994a4,95a6b4'),
  onyx: syn('8a8d96,d8b779,8ec5aa,df9d78,b6cbe6,c6b2df,e5e1d8,979aa3'),
  moss: syn('7d9689,7fd1a8,b7d98b,e5b878,7ec7d9,c4a7e3,e098a8,8ea89b'),
  obsidian: syn('8b8698,b89cf2,89ccab,e3b07c,89bef0,d4a6e8,e09ab0,9c96aa'),
  vesper: syn('969696,ffc799,99ffe4,ffc799,ffd6b3,a6d8ff,e6e6e6,a6a6a6'),
  spacewalk: syn('7c8da8,76d7ff,7ee3b8,ffbe76,9ab8ff,d0a2ff,ff88b2,8ea4c4'),
  cyberpunk: syn('8e82a6,ff6ac1,6fffe9,ffd166,72b8ff,c792ff,ff7a90,a496bf'),
  dracula: syn('848fb8,cf9cf7,7ee098,f2b37c,78d8ee,f0e496,f28cc2,9aa5c4'),
  tokyonight: syn('7885ad,bb9af7,9ece6a,ff9e64,7aa2f7,2ac3de,7dcfff,89ddff'),
  nord: syn('8593ad,81a1c1,a3be8c,d08770,88c0d0,ebcb8b,b48ead,8fbcbb'),
  catppuccin: syn('888da6,cba6f7,a6e3a1,fab387,89b4fa,f9e2af,f38ba8,94e2d5'),
  gruvbox: syn('9c8f80,fb8272,b8bb66,fe9b5a,8ec07c,fabd5f,d3869b,a89984'),
  rosepine: syn('8a85a1,c4a7e7,9ccfd8,f6c177,ebbcba,68b4c2,eb6f92,9894b3'),
  carbon: syn('8b8e94,ff8a5b,8cc9a6,f0be74,89bce6,c9a8e3,e8929c,9da1a8'),
  verdigris: syn('7c969c,e0a26e,89ccb4,e6bc78,7ec7d8,bfa5de,d996a4,8fa9af'),
  bordeaux: syn('9e878b,e3c284,99c9a8,e6a27e,96bee0,cfa8dc,e894a8,ad9498'),
  titanium: syn('8a9099,b8c4d4,94c2b2,d4b68c,cbd6e6,bcb2d8,cfd6e0,9aa1ab'),
};
const CURATED_LIGHT: Readonly<Record<string, SyntaxTokens>> = {
  atelier: syn('646e80,415b99,287052,9c5718,1d6a85,6b46a8,a8385c,586375'),
  folio: syn('73695d,7e531f,346b48,9e4c1e,2b5e7a,6b4482,943c3c,645b50'),
  inkslate: syn('607085,7c3aed,047857,b45309,0e7490,0369a1,be185d,475569'),
  nocturne: syn('596482,b52f58,177554,855209,0c6b8a,663eb8,2e52ad,52607d'),
  monolith: syn('666e7d,354c8c,246652,8f5720,1e2430,5e4699,42526b,586170'),
  kanso: syn('6e6b63,2d6650,5e6b2e,9c4e24,2e5675,6e4878,8f483e,5a5750'),
  flexoki: syn('6f6e69,5d7509,24837b,5e409d,bc5215,8c6800,205ea6,575653'),
  kanagawa: syn('6e6b5e,624c83,4d6e34,9e4463,4d699b,2f6e85,875b0a,545464'),
  rams: syn('5d6066,c94418,2b6e4e,96610c,2b558a,6c488f,383b40,595d63'),
  velvet: syn('6a6561,6d4a9e,297056,9c5326,2b5d96,875e12,a63a52,586470'),
  mist: syn('62706f,1b6b73,2d704e,9e5a1c,295a8f,6d4899,a3405c,536362'),
  alabaster: syn('6e6e6e,325cc0,2e7535,7a3e9d,325cc0,2f6c78,222222,5c5c5c'),
  latte: syn('62667a,8839ef,2e7d1e,b84200,1e66f5,8a5500,d20f39,0f747a'),
  solarized: syn('5f737a,5c6b00,157069,b84212,2074b5,856200,bf2c72,52656b'),
  sakura: syn('78646a,b52a54,2c7054,9e531e,315d96,764599,9e364f,665459'),
  porcelain: syn('626b7d,2c4ec2,227056,9c5716,1a6885,6844ab,a8385c,525c6e'),
  matcha: syn('606e64,236e43,4b6e24,99571c,255f7a,6c488f,9c3e52,516155'),
  washi: syn('6e6862,b5331d,2b6e4e,9c5914,2a588a,6e468f,8f3932,5c5752'),
  travertine: syn('69655c,8c5812,356b46,a14a1e,2d5c78,6b4682,993d4a,59554d'),
};

const MATERIAL_SYN_IDS = new Set(['ocean', 'palenight', 'oceanic', 'darker']);
const FLAT_DEFAULT_IDS = new Set(['ocean', 'palenight', 'oceanic', 'darker', 'monolith', 'kanso', 'flexoki', 'kanagawa', 'rams', 'velvet', 'onyx']);

export function isFlatMaterialPreset(themeId?: string): boolean {
  return Boolean(themeId && FLAT_DEFAULT_IDS.has(themeId));
}

export function resolveSurfaceStyle(
  surfaceStyle: SurfaceStyle | undefined,
  flatBorderless: boolean | undefined,
  themeId?: string,
): SurfaceStyle {
  if (surfaceStyle === 'hairline' || surfaceStyle === 'framed') return surfaceStyle;
  if (typeof flatBorderless === 'boolean') return flatBorderless ? 'flat' : 'layered';
  if (surfaceStyle) return surfaceStyle;
  return isFlatMaterialPreset(themeId) ? 'flat' : 'layered';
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

export function applySyntaxStyle(
  synTokens: SyntaxTokens,
  style: SyntaxStyle | undefined,
  codeBgHex: string,
  fgHex: string,
  mutedHex: string,
  primaryHex: string,
  isDark: boolean,
): SyntaxTokens {
  const pref: 'lighter' | 'darker' = isDark ? 'lighter' : 'darker';
  const guard = (hex: string, minWcag = 4.5, minLc = isDark ? 52 : 58): string => {
    const ok = hexToOklch(hex);
    return solveDualContrastOklch(codeBgHex, ok, minWcag, minLc, pref);
  };
  if (style === 'mono') {
    return {
      comment: guard(mutedHex, 3.8, isDark ? 44 : 54),
      keyword: guard(primaryHex, 4.6, isDark ? 54 : 60),
      string: guard(synTokens.string, 4.5, isDark ? 52 : 58),
      number: fgHex,
      fn: fgHex,
      type: fgHex,
      property: fgHex,
      punct: guard(mutedHex, 4.2, isDark ? 48 : 56),
    };
  }
  if (style === 'calm') {
    const soften = (hex: string): string => {
      const ok = hexToOklch(hex);
      return solveDualContrastOklch(codeBgHex, { l: ok.l, c: clamp(ok.c * 0.62, 0.015, 0.11), h: ok.h }, 4.5, isDark ? 52 : 58, pref);
    };
    return {
      comment: guard(synTokens.comment, 3.8, isDark ? 44 : 54),
      keyword: soften(synTokens.keyword),
      string: soften(synTokens.string),
      number: soften(synTokens.number),
      fn: soften(synTokens.fn),
      type: soften(synTokens.type),
      property: fgHex,
      punct: guard(synTokens.punct, 4.2, isDark ? 48 : 56),
    };
  }
  return synTokens;
}

/**
 * Editorial Markdown & Agentic Cognitive Depth layer for long-form Antigravity reading:
 * refined heading rhythm, Swiss vertical-borderless tables, magazine blockquotes, tinted inline code chips, kbd keys & list markers.
 */
export const THEME_EDITORIAL_CSS = `
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]){font-optical-sizing:auto;line-break:strict;text-autospace:normal}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(p,li){line-height:1.72;text-wrap:pretty}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(h1,h2,h3,h4){letter-spacing:-0.02em;line-height:1.32;font-weight:600;color:var(--foreground);text-wrap:balance}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) h1{letter-spacing:-0.025em}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) h3{letter-spacing:-0.015em}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(h1,h2){border-bottom:1px solid color-mix(in srgb,var(--oasis-b1) 70%,transparent);padding-bottom:.28em;margin-top:1.3em}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"])>:is(h1,h2):first-child{margin-top:0}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :is(strong,b){font-weight:600;color:var(--foreground)}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) li::marker{color:color-mix(in srgb,var(--primary) 58%,var(--muted-foreground))}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) a{color:var(--link)!important;text-decoration-color:color-mix(in srgb,var(--link) 36%,transparent);text-underline-offset:.22em;text-decoration-thickness:.08em;text-decoration-skip-ink:auto}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) blockquote{border-left:2px solid color-mix(in srgb,var(--primary) 52%,var(--oasis-b2))!important;background-color:color-mix(in srgb,var(--primary) 3%,transparent)!important;padding:7px 13px!important;border-radius:0 7px 7px 0!important;color:var(--secondary-foreground)!important}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) hr{border-color:var(--oasis-b1)!important}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"],.markdown-body,.prose) kbd{font-family:var(--oasis-mono);font-size:.82em;padding:1.5px 5px;border-radius:5px;background-color:var(--oasis-s2);color:var(--foreground);border:1px solid var(--oasis-b2);box-shadow:inset 0 -1px 0 var(--oasis-b2)}
__R__ :is(.agy-md-table,.md-table-host) :is(th,td){border-left:0!important;border-right:0!important;border-bottom:1px solid color-mix(in srgb,var(--oasis-b1) 82%,transparent)!important}
__R__ :is(.agy-md-table,.md-table-host) th{background-color:color-mix(in srgb,var(--foreground) 3.4%,transparent)!important;color:var(--secondary-foreground);font-weight:600;letter-spacing:.015em}
__R__ :is(.agy-md-table,.md-table-host) tbody tr:hover td{background-color:color-mix(in srgb,var(--foreground) 2.5%,transparent)!important}
__R__ :is(.agy-md-table,.md-table-host) tbody tr:last-child td{border-bottom:0!important}
__R__ :is(.agy-md-table,.md-table-host) td{font-variant-numeric:tabular-nums}
__R__ :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"],[data-testid="user-message-bubble"],.markdown-body,.prose) :not(pre):not(.shiki):not(.hljs):not([data-language])>code:not(pre code){background-color:color-mix(in srgb,var(--primary) 5%,var(--oasis-pill-bg))!important;color:var(--foreground)!important;border:1px solid var(--oasis-b1)!important;border-radius:5px!important;padding:1.5px 5.5px!important;font-size:.855em}
`;

/**
 * Monolithic Flat Borderless UI layer inspired by classic Material & architectural workspaces:
 * unifies sidebar, titlebar, tab bar, canvas, overview panel, terminal and Monaco chrome
 * onto one seamless S1 plane with whisper-light micro-tonal surfaces and surgical accent hairlines.
 */
export const THEME_FLAT_CSS = `
__R__,__R__>body,__R__ .monaco-workbench{--oasis-chrome-b1:transparent!important;--oasis-hi:0 0 0 0 transparent!important;--oasis-card-shadow:none!important;--surface-0:var(--oasis-s1)!important;--sidebar:var(--oasis-s1)!important;--color-sidebar:var(--oasis-s1)!important;--shell-canvas:var(--oasis-s1)!important;--bg-secondary:var(--oasis-s1)!important;--secondary:color-mix(in srgb,var(--foreground) 3.4%,var(--oasis-s1))!important;--muted:color-mix(in srgb,var(--foreground) 2.6%,var(--oasis-s1))!important;--onyx-frame:var(--oasis-s1)!important;--sdk-color-canvas:var(--oasis-s1)!important;--sdk-toolbar-bg:var(--oasis-s1)!important;--sdk-sidebar-bg:var(--oasis-s1)!important;--border:transparent!important;--color-border:transparent!important;--border-default:transparent!important;--border-subtle:transparent!important;--border-primary:transparent!important;--border-secondary:transparent!important;--border-weak:transparent!important;--border-strong:transparent!important;--divider:transparent!important;--color-divider:transparent!important;--separator:transparent!important;--color-separator:transparent!important;--sidebar-border:transparent!important;--color-sidebar-border:transparent!important;--card-border:transparent!important;--color-card-border:transparent!important;--glass-border:transparent!important;--sdk-border:transparent!important;--oasis-bubble-border:transparent!important;--onyx-border:transparent!important;--input:transparent!important;--color-input:transparent!important;--card-edge:transparent!important;--sash-line:transparent!important;--tw-ring-color:transparent!important;--vscode-sideBar-background:var(--oasis-s1)!important;--vscode-sideBarSectionHeader-background:var(--oasis-s1)!important;--vscode-activityBar-background:var(--oasis-s1)!important;--vscode-editorGroupHeader-tabsBackground:var(--oasis-s1)!important;--vscode-tab-inactiveBackground:var(--oasis-s1)!important;--vscode-statusBar-background:var(--oasis-s1)!important;--vscode-terminal-background:var(--oasis-s1)!important;--vscode-titleBar-activeBackground:var(--oasis-s1)!important;--vscode-sideBar-border:transparent!important;--vscode-activityBar-border:transparent!important;--vscode-editorGroupHeader-tabsBorder:transparent!important;--vscode-tab-border:transparent!important;--vscode-statusBar-border:transparent!important;--vscode-panel-border:transparent!important;--vscode-titleBar-border:transparent!important}
__R__[data-oasis-theme]:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor),__R__[data-oasis-theme]>body:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor),__R__[data-oasis-theme] :is(.agy-shell,.agy-sheet,.agy-inset-shell,[data-testid="sidebar-split"],[data-testid="aux-pane-split"],[data-testid="conversation-view"],[data-testid="overview-panel"],[data-testid="overview-panel-host-sibling"],header,[data-testid="pane-titlebar-toolbar"],[data-testid="aux-pane-tab-bar"],[data-testid="side-panel-header"],[data-testid="aux-pane-header"],[data-testid="conversation-header"],.agy-titlebar,[data-testid="bottom-terminal-panel"],aside,.bg-sidebar):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-color:var(--oasis-s1)!important;border-color:transparent!important;--shell-canvas:var(--oasis-s1)!important}
__R__[data-oasis-theme] :is([data-testid="side-panel-body"],[data-testid="aux-pane"]):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor):not(:has([data-has-browser-hole="true"],iframe,webview)){background-color:var(--oasis-s1)!important;border-color:transparent!important;--shell-canvas:var(--oasis-s1)!important}
__R__[data-oasis-theme] :is(.agy-shell,.agy-sheet,.agy-inset-shell,main,[data-testid="conversation-view"],[data-testid="overview-panel"],[data-testid="overview-panel-host-sibling"],[data-testid="aux-pane"],[data-testid="side-panel"],[data-testid="side-panel-body"],[data-testid="aux-pane-tab-bar"],[data-testid="aux-pane-header"],[data-testid="side-panel-header"],[data-testid="pane-titlebar-toolbar"],[data-testid="conversation-header"],[data-testid="sidebar-split"],[data-testid="aux-pane-split"],[data-panel],[data-panel-id],[data-panel-group],div:has(>[data-testid="conversation-view"]),div:has(>.agy-sheet),div:has(>.agy-inset-shell),div:has(>[data-testid="side-panel-body"]),div:has(>main),:is(.surface-opaque,.surface-glass):has([data-testid="conversation-view"],[data-testid="side-panel-body"],[data-testid="agent-input-box"])){border:0!important;border-color:transparent!important;border-image:none!important;border-radius:0!important;box-shadow:none!important;outline:0!important}
__R__[data-oasis-theme] :where([data-testid="sidebar-split"]>*,[data-testid="aux-pane-split"]>*,[data-panel]>*,[data-panel-group]>*,[data-testid="aux-pane"]>*,[data-testid="side-panel"]>*):where(:not([role="menu"]):not([role="dialog"]):not([data-radix-popper-content-wrapper]):not([data-oasis-root])){border:0!important;border-color:transparent!important;border-radius:0!important;box-shadow:none!important;outline:0!important}
__R__[data-oasis-theme] :is(.agy-shell,.agy-sheet,.agy-inset-shell,main,[data-testid="sidebar-split"],[data-testid="aux-pane-split"],[data-testid="conversation-view"],[data-testid="overview-panel"],[data-testid="aux-pane"],[data-testid="side-panel"],[data-testid="side-panel-body"],[data-panel],[data-panel-id],[data-panel-group],div:has(>[data-testid="conversation-view"]),div:has(>.agy-sheet),div:has(>.agy-inset-shell),div:has(>[data-testid="side-panel-body"]),div:has(>main))::before,__R__[data-oasis-theme] :is(.agy-shell,.agy-sheet,.agy-inset-shell,main,[data-testid="sidebar-split"],[data-testid="aux-pane-split"],[data-testid="conversation-view"],[data-testid="overview-panel"],[data-testid="aux-pane"],[data-testid="side-panel"],[data-testid="side-panel-body"],[data-panel],[data-panel-id],[data-panel-group],div:has(>[data-testid="conversation-view"]),div:has(>.agy-sheet),div:has(>.agy-inset-shell),div:has(>[data-testid="side-panel-body"]),div:has(>main))::after{border:0!important;border-color:transparent!important;border-radius:0!important;box-shadow:none!important;outline:0!important;background-image:none!important}
__R__[data-oasis-theme] :is(.agy-shell,.agy-sheet,.agy-inset-shell,main,[data-testid="sidebar-split"],[data-testid="aux-pane-split"],[data-panel],[data-panel-group])>*::before,__R__[data-oasis-theme] :is(.agy-shell,.agy-sheet,.agy-inset-shell,main,[data-testid="sidebar-split"],[data-testid="aux-pane-split"],[data-panel],[data-panel-group])>*::after{border:0!important;border-color:transparent!important;border-radius:0!important;box-shadow:none!important;outline:0!important;background-image:none!important}
__R__[data-oasis-theme]>body :where(*):where(:not([role="menu"]):not([role="menu"] *):not([role="listbox"]):not([role="listbox"] *):not([role="dialog"]):not([role="dialog"] *):not([role="alertdialog"]):not([role="alertdialog"] *):not(dialog):not(dialog *):not([role="tooltip"]):not([data-radix-popper-content-wrapper]):not([data-radix-popper-content-wrapper] *):not(.agy-toast):not(.agy-toast *):not(.surface-glass):not(.surface-glass *):not(.surface-opaque):not(.surface-opaque *):not(.agy-overlay):not(.agy-overlay *):not(.agy-fastpick):not(.agy-fastpick *):not([data-testid="side-question-panel"]):not([data-testid="side-question-panel"] *):not(.monaco-hover):not(.monaco-hover *):not(.suggest-widget):not(.suggest-widget *):not(.find-widget):not(.find-widget *):not(.quick-input-widget):not(.quick-input-widget *):not([data-testid="slash-command-menu"]):not([data-testid="slash-command-menu"] *):not([data-testid="model-selector-menu"]):not([data-testid="model-selector-menu"] *):not([data-testid="permissions-menu"]):not([data-testid="permissions-menu"] *):not([data-testid="context-menu-popup"]):not([data-testid="context-menu-popup"] *):not([data-selected="true"]):not([aria-selected="true"]):not([data-testid="user-message-bubble"]):not(.agy-user-bubble):not(blockquote):not(kbd):not(th):not(td):not(tr):not(hr):not(input[type="checkbox"]):not(input[type="radio"]):not([role="checkbox"]):not([role="radio"]):not([role="switch"]):not(.animate-spin):not(:focus-visible):not([data-oasis-root]):not([data-oasis-root] *)){border-color:transparent!important;--tw-ring-color:transparent!important;outline-color:transparent!important}
__R__[data-oasis-theme]>body :where(div,section,main,aside,header,nav,article,button,a):where(:not([role="menu"]):not([role="menu"] *):not([role="listbox"]):not([role="listbox"] *):not([role="dialog"]):not([role="dialog"] *):not([role="alertdialog"]):not([role="alertdialog"] *):not(dialog):not(dialog *):not([role="tooltip"]):not([data-radix-popper-content-wrapper]):not([data-radix-popper-content-wrapper] *):not(.agy-toast):not(.agy-toast *):not(.surface-glass):not(.surface-glass *):not(.surface-opaque):not(.surface-opaque *):not(.agy-overlay):not(.agy-overlay *):not(.agy-fastpick):not(.agy-fastpick *):not([data-testid="side-question-panel"]):not([data-testid="side-question-panel"] *):not(.monaco-hover):not(.monaco-hover *):not(.suggest-widget):not(.suggest-widget *):not(.find-widget):not(.find-widget *):not(.quick-input-widget):not(.quick-input-widget *):not([data-testid="slash-command-menu"]):not([data-testid="slash-command-menu"] *):not([data-testid="model-selector-menu"]):not([data-testid="model-selector-menu"] *):not([data-testid="permissions-menu"]):not([data-testid="permissions-menu"] *):not([data-testid="context-menu-popup"]):not([data-testid="context-menu-popup"] *):not([data-selected="true"]):not([aria-selected="true"]):not([data-testid="user-message-bubble"]):not(.agy-user-bubble):not([data-diff-line]):not(.diff-add):not(.diff-del):not(.diff-line-add):not(.diff-line-del):not(.token.inserted):not(.token.deleted):not(.hljs-addition):not(.hljs-deletion):not([role="checkbox"]):not([role="radio"]):not([role="switch"]):not(:focus-visible):not([data-oasis-root]):not([data-oasis-root] *)){box-shadow:none!important}
__R__[data-oasis-theme]>body :where(.h-px,.w-px,.bg-border,[role="separator"],[data-panel-resize-handle-id],[data-testid*="sash"],[data-testid*="divider"]):where(:not([role="menu"] *):not([role="dialog"] *):not([data-oasis-root] *)){background-color:transparent!important}
__R__[data-oasis-theme] [data-testid="overview-panel"] :is(.bg-card,.bg-muted,.bg-secondary,[data-testid^="overview-panel-row-"],[data-testid="subagent-group-collapsible"]):not([data-oasis-root]):not([data-oasis-root] *){background-color:color-mix(in srgb,var(--foreground) 2.4%,var(--oasis-s1))!important;border-color:transparent!important;box-shadow:none!important}
__R__[data-oasis-theme] [data-testid="overview-panel"] :is([data-testid^="overview-panel-row-"],[data-testid="subagent-group-collapsible"]):hover{background-color:color-mix(in srgb,var(--foreground) 4.4%,var(--oasis-s1))!important}
__R__[data-oasis-theme] :is([data-testid="sidebar-split"],[data-testid="aux-pane-split"])>:is([role="separator"],[data-panel-resize-handle-id]):hover{background-color:color-mix(in srgb,var(--primary) 42%,transparent)!important;transition:background-color 140ms ease}
__R__[data-oasis-theme] :is([data-testid="aux-pane-tab-bar"],.agy-tab-bar) :is([role="tab"][aria-selected="true"],button[data-active="true"],button[aria-current="page"]){background-color:transparent!important;border-color:transparent!important;border-radius:0!important;box-shadow:inset 0 -2px 0 var(--primary)!important;color:var(--foreground)!important}
__R__[data-oasis-theme] :is([data-testid="aux-pane-tab-bar"],.agy-tab-bar) [role="tab"][aria-selected="true"]:focus-visible{outline:2px solid var(--primary)!important;outline-offset:-2px!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row,[data-testid="conversation-row-history"]){--oasis-row-bg:var(--oasis-s1)!important;border:0!important;border-color:transparent!important;border-radius:6px!important;box-shadow:none!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row):hover:not([data-selected="true"]){--oasis-row-bg:color-mix(in srgb,var(--foreground) 3.6%,var(--oasis-s1))!important;background-color:var(--oasis-row-bg)!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]{--oasis-row-bg:color-mix(in srgb,var(--primary) 10%,var(--oasis-s1))!important;background-color:var(--oasis-row-bg)!important;border:0!important;border-color:transparent!important;border-radius:0 6px 6px 0!important;box-shadow:inset 2px 0 0 var(--primary)!important}
__R__[data-oasis-cards="1"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]:focus-visible{outline:2px solid var(--primary)!important;outline-offset:-2px!important}
__R__[data-oasis-theme] :is([data-testid="step-plan"],[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],[data-testid="diff-summary-bar"],.agy-changes-bar){background-color:color-mix(in srgb,var(--foreground) 2.6%,var(--oasis-s1))!important;border-color:transparent!important;border-radius:8px!important;box-shadow:none!important}
__R__[data-oasis-theme] :is(.agy-md-table.md-table-frame,.md-table-host>.md-table-scroll){background-color:transparent!important;border-color:transparent!important;box-shadow:none!important}
__R__[data-oasis-theme] :is(pre,pre>div:is(.border,.bg-muted)){background-color:color-mix(in srgb,var(--oasis-s0) 64%,var(--oasis-s1))!important;border-color:transparent!important;border-radius:6px!important;box-shadow:none!important}
__R__[data-oasis-theme] :is([data-testid="user-message-bubble"],.agy-user-bubble){background-color:color-mix(in srgb,var(--primary) 5%,color-mix(in srgb,var(--foreground) 2%,var(--oasis-s1)))!important;border-color:transparent!important;border-radius:0 8px 8px 0!important;box-shadow:inset 2px 0 0 color-mix(in srgb,var(--primary) 56%,transparent)!important}
__R__[data-oasis-theme] :is(.surface-composer-card,[data-testid="agent-input-box"]){border:0!important;border-color:transparent!important;box-shadow:none!important}
__R__[data-oasis-theme] .surface-composer-card{background-color:color-mix(in srgb,var(--foreground) 3.2%,var(--oasis-s1))!important;border-radius:8px!important;background-image:linear-gradient(90deg,transparent 8px,color-mix(in srgb,var(--foreground) 7%,transparent) 8px,color-mix(in srgb,var(--foreground) 7%,transparent) calc(100% - 8px),transparent calc(100% - 8px))!important;background-size:100% 1px!important;background-position:bottom center!important;background-repeat:no-repeat!important}
__R__[data-oasis-theme] .surface-composer-card:focus-within{border-color:transparent!important;box-shadow:none!important;background-image:linear-gradient(90deg,transparent 8px,var(--primary) 8px,var(--primary) calc(100% - 8px),transparent calc(100% - 8px))!important;background-size:100% 2px!important;background-position:bottom center!important;background-repeat:no-repeat!important}
__R__[data-oasis-theme][data-oasis-ring] .surface-composer-card,__R__[data-oasis-theme][data-oasis-ring] .surface-composer-card:focus-within{background-image:none!important}
__R__[data-oasis-theme] :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"],[data-testid="user-message-bubble"],.markdown-body,.prose) :not(pre):not(.shiki):not(.hljs):not([data-language])>code:not(pre code){background-color:color-mix(in srgb,var(--primary) 4.5%,color-mix(in srgb,var(--foreground) 4.8%,var(--oasis-s1)))!important;border-color:transparent!important;border-radius:5px!important}
`;

export const THEME_HAIRLINE_CSS = `
__R__,__R__>body,__R__ .monaco-workbench{--oasis-hi:0 0 0 0 transparent!important;--oasis-card-shadow:none!important}
__R__[data-oasis-theme] :is(.agy-sheet,.agy-inset-shell){box-shadow:none!important}
__R__[data-oasis-theme] :is([data-testid="step-plan"],[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],[data-testid="diff-summary-bar"],.agy-changes-bar){background-color:color-mix(in srgb,var(--foreground) 2.2%,var(--oasis-s1))!important;border:1px solid var(--oasis-b1)!important;box-shadow:none!important}
__R__[data-oasis-theme] :is([data-testid="user-message-bubble"],.agy-user-bubble){background-color:color-mix(in srgb,var(--primary) 4.5%,var(--oasis-s1))!important;border:1px solid var(--oasis-b1)!important;box-shadow:none!important}
__R__[data-oasis-theme] .surface-composer-card{background-color:var(--oasis-s2)!important;border:1px solid var(--oasis-b2)!important;box-shadow:none!important}
__R__[data-oasis-theme] .surface-composer-card:focus-within{border-color:color-mix(in srgb,var(--primary) 52%,var(--oasis-b2))!important;box-shadow:0 0 0 1px color-mix(in srgb,var(--primary) 22%,transparent)!important}
__R__[data-oasis-theme][data-oasis-ring="1"] .surface-composer-card:focus-within{border-color:var(--oasis-b2)!important;box-shadow:none!important}
`;

export const THEME_FRAMED_CSS = `
__R__[data-oasis-theme] :is(.agy-sheet,.agy-inset-shell,[data-testid="overview-panel"]){border:1px solid var(--oasis-b2)!important}
__R__[data-oasis-theme] :is([data-testid="sidebar-split"],[data-testid="aux-pane-split"])>:is([role="separator"],[data-panel-resize-handle-id]){background-color:var(--oasis-b2)!important}
__R__[data-oasis-theme] :is([data-testid="step-plan"],[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],pre,.agy-md-table.md-table-frame,.md-table-host>.md-table-scroll){border:1px solid var(--oasis-b2)!important}
`;
