import { QUOTA_STYLES } from './styles-quota.js';
import { SCENE_PICKER_STYLES } from './styles-scenes.js';
import { APPEARANCE_STYLES } from './styles-appearance.js';
import { SETTINGS_STYLES } from './styles-settings.js';
import { USAGE_STYLES } from './styles-usage.js';
import { STUDIO_CONTROL_STYLES, STUDIO_FOCUS_STYLES } from './styles-controls.js';
import { STUDIO_FULL_LAYOUT_STYLES } from './styles-full.js';
import { STUDIO_PAGE_STYLES } from './styles-pages.js';
import { PET_DYNAMIC_STYLES } from './styles-pet.js';
import { PET_STAGE_STYLES } from './styles-pet-stage.js';
import { STAGE_STYLES } from './styles-stage.js';
import { V24_STYLES } from './styles-v24.js';

const STUDIO_BASE_STYLES = `
:root,
:root[data-oasis-scheme="light"],
[data-oasis-scheme="light"] {
  color-scheme: light;
  --oasis-s0: var(--background, #f8f9fb);
  --oasis-s1: var(--card, #ffffff);
  --oasis-s3: var(--popover, var(--card, #ffffff));
  --oasis-rail-bg: var(--sidebar, #f3f4f6);
  --oasis-b1: var(--border, rgba(15, 23, 42, 0.08));
  --oasis-b2: color-mix(in srgb, var(--foreground, #111827) 14%, transparent);
  --oasis-fg: var(--foreground, #111827);
  --oasis-fg2: color-mix(in srgb, var(--foreground, #111827) 76%, transparent);
  --oasis-fg3: var(--muted-foreground, #5f6672);
  --oasis-s2: var(--secondary, color-mix(in srgb, var(--oasis-fg) 4.5%, var(--oasis-s1)));
  --oasis-s4: color-mix(in srgb, var(--oasis-fg) 8.5%, var(--oasis-s1));
  --oasis-accent: var(--primary, #2563eb);
  --oasis-accent-fg: var(--primary-foreground, #ffffff);
  --oasis-accent-soft: color-mix(in srgb, var(--oasis-accent) 10%, transparent);
  --oasis-ok: var(--success, #168052);
  --oasis-week: var(--oasis-theme-week, color-mix(in srgb, var(--oasis-accent) 62%, #6366f1));
  --oasis-warn: var(--warning, #a16207);
  --oasis-err: var(--error, #dc2626);
  --oasis-hi-edge: inset 0 1px 0 rgba(255, 255, 255, 0.78);
  --oasis-glass: color-mix(in srgb, var(--oasis-s3) 86%, transparent);
  --oasis-card-shadow: var(--oasis-theme-card-shadow, inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 1px 2px rgba(15, 23, 42, 0.04), 0 6px 16px -10px rgba(15, 23, 42, 0.08));
  --oasis-seg-thumb-bg: #ffffff;
  --oasis-seg-thumb-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 1px 2px rgba(15, 23, 42, 0.09), 0 0 0 0.5px rgba(15, 23, 42, 0.06);
  --oasis-input-shadow: none;
}

:root[data-oasis-scheme="dark"],
[data-oasis-scheme="dark"] {
  color-scheme: dark;
  --oasis-s0: var(--background, #14161b);
  --oasis-s1: var(--card, #1b1e25);
  --oasis-s3: var(--popover, color-mix(in srgb, var(--foreground, #e5e8f0) 8.5%, var(--background, #14161b)));
  --oasis-rail-bg: var(--sidebar, #181a21);
  --oasis-b1: var(--border, rgba(255, 255, 255, 0.07));
  --oasis-b2: color-mix(in srgb, var(--foreground, #e5e8f0) 14%, transparent);
  --oasis-fg: var(--foreground, #e5e8f0);
  --oasis-fg2: color-mix(in srgb, var(--foreground, #e5e8f0) 78%, transparent);
  --oasis-fg3: var(--muted-foreground, #8c95a6);
  --oasis-s2: var(--secondary, color-mix(in srgb, var(--oasis-fg) 5.5%, var(--oasis-s1)));
  --oasis-s4: color-mix(in srgb, var(--oasis-fg) 10%, var(--oasis-s1));
  --oasis-accent: var(--primary, #7aa2f7);
  --oasis-accent-fg: var(--primary-foreground, #111521);
  --oasis-accent-soft: color-mix(in srgb, var(--oasis-accent) 13%, transparent);
  --oasis-ok: var(--success, #4cc38a);
  --oasis-week: var(--oasis-theme-week, color-mix(in srgb, var(--oasis-accent) 62%, #b08df8));
  --oasis-warn: var(--warning, #e0a33b);
  --oasis-err: var(--error, #f07178);
  --oasis-hi-edge: inset 0 1px 0 rgba(255, 255, 255, 0.07);
  --oasis-glass: color-mix(in srgb, var(--oasis-s3) 86%, transparent);
  --oasis-card-shadow: var(--oasis-theme-card-shadow, inset 0 1px 0 rgba(255, 255, 255, 0.065), 0 2px 12px -4px rgba(0, 0, 0, 0.34));
  --oasis-seg-thumb-bg: color-mix(in srgb, var(--oasis-fg) 10%, var(--oasis-s1));
  --oasis-seg-thumb-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 1px 3px rgba(0, 0, 0, 0.28);
  --oasis-input-shadow: none;
}

/* Shared structural tokens: also apply inside Shadow DOM dark shells (where :root never matches). */
:root, :host, .oasis-shell {
  --oasis-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --oasis-dur-press: 120ms;
  --oasis-dur-panel: 210ms;
  --oasis-dur-theme: 360ms;
  --oasis-r-sm: var(--oasis-theme-r-sm, 7px);
  --oasis-r-md: var(--oasis-theme-r-md, 9px);
  --oasis-r-lg: var(--oasis-theme-r-lg, 12px);
  --oasis-r-xl: var(--oasis-theme-r-xl, 14px);
  --oasis-focus-ring: 0 0 0 1px var(--oasis-accent), 0 0 0 4px color-mix(in srgb, var(--oasis-accent) 18%, transparent);
  --oasis-font: var(--font-sans, "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Segoe UI", system-ui, sans-serif);
  --oasis-mono: var(--font-mono, "FiraCode Nerd Font Mono", "Fira Code", "Maple Mono NF CN", "JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace);
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0; height: 100%; min-height: 100%;
  background: var(--oasis-s0); color: var(--oasis-fg);
  font: 400 13px/1.45 var(--oasis-font);
  font-feature-settings: "cv02", "cv03", "cv04", "cv11";
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}
#root { height: 100%; }

.oasis-grid { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
.oasis-grid-2 { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.oasis-grid-2x2 { display: grid; gap: 8px 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.oasis-grid-3 { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(136px, 1fr)); }
.oasis-grid-3x2 { display: grid; gap: 6px; grid-template-columns: repeat(3, minmax(0, 1fr)); }

.oasis-card {
  background: var(--oasis-s1);
  border: 1px solid var(--oasis-card-border, var(--oasis-b1));
  border-radius: var(--oasis-r-xl);
  padding: 15px 16px;
  box-shadow: var(--oasis-card-shadow);
  display: flex; flex-direction: column; gap: 12px; min-width: 0;
  transition: border-color var(--oasis-dur-panel) var(--oasis-ease), box-shadow var(--oasis-dur-panel) var(--oasis-ease);
}
.oasis-card.elevated { background: var(--oasis-s3); }
.oasis-card-head {
  display: flex; align-items: center; justify-content: space-between;
  flex-wrap: wrap; gap: 6px; min-width: 0;
}
.oasis-card h3 {
  margin: 0; font-size: 13px; font-weight: 600; letter-spacing: -.015em; line-height: 1.3; color: var(--oasis-fg);
  display: inline-flex; align-items: center; gap: 6px;
}

.oasis-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.oasis-between { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
.oasis-col { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.oasis-list { display: flex; flex-direction: column; min-width: 0; }
.oasis-mono, .oasis-shell code, .oasis-shell pre { font-family: var(--oasis-mono); font-variant-numeric: tabular-nums; font-feature-settings: var(--oasis-code-features, "calt" 1, "liga" 1); font-variant-ligatures: var(--oasis-code-ligatures, contextual common-ligatures); letter-spacing: 0; }
.oasis-muted { color: var(--oasis-fg3); font-size: 12px; }
.oasis-kv-val { font: 600 22px/1.15 var(--oasis-font); letter-spacing: -0.024em; font-variant-numeric: tabular-nums; }
.oasis-kv-label { font-size: 11px; font-weight: 500; letter-spacing: 0.005em; color: var(--oasis-fg3); }
.oasis-truncate { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.oasis-field-label { display: block; font-size: 11px; font-weight: 500; color: var(--oasis-fg3); margin-bottom: 4px; }

.oasis-item {
  border-top: 1px solid var(--oasis-b1); padding: 8px 2px;
  display: flex; flex-direction: column; gap: 4px; min-width: 0;
}
.oasis-item:first-child { border-top: 0; padding-top: 2px; }
.oasis-item.box {
  border: 1px solid color-mix(in srgb, var(--oasis-b1) 75%, transparent); border-radius: var(--oasis-r-md);
  background: color-mix(in srgb, var(--oasis-fg) 2.4%, var(--oasis-s1)); padding: 8px 10px;
}
.oasis-subpanel {
  border-top: 1px solid var(--oasis-b1); padding-top: 11px;
  display: flex; flex-direction: column; gap: 8px; min-width: 0;
}
.oasis-subpanel.oasis-grid-2 { display: grid; gap: 10px 16px; }
.oasis-stat-grid {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1px; font-size: 11px;
  background: var(--oasis-b1); border: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-md); overflow: hidden;
}
.oasis-stat-cell {
  background: color-mix(in srgb, var(--oasis-fg) 2.5%, var(--oasis-s1));
  padding: 11px 13px; display: flex; flex-direction: column; gap: 4px; min-width: 0;
}
.oasis-stat-cell .oasis-muted { font: 500 11px/1.3 var(--oasis-font); letter-spacing: .005em; color: var(--oasis-fg3); }
.oasis-stat-cell strong { font-size: 13px; font-weight: 600; color: var(--oasis-fg); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.oasis-callout {
  display: flex; flex-direction: column; gap: 6px; padding: 8px 11px; min-width: 0;
  border-left: 2px solid var(--oasis-accent); border-radius: 0 var(--oasis-r-sm) var(--oasis-r-sm) 0;
  background: color-mix(in srgb, var(--oasis-fg) 2.8%, var(--oasis-s1));
}
.oasis-callout.err {
  border-left-color: var(--oasis-err);
  background: color-mix(in srgb, var(--oasis-err) 8%, var(--oasis-s1));
  color: var(--oasis-err);
}
.oasis-ver-pill {
  margin-left: auto; font-size: 11px; font-weight: 500; letter-spacing: 0.01em;
  cursor: pointer; padding: 1px 6px; border-radius: 5px;
  transition: background-color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease);
}
.oasis-ver-pill:not(.warn) {
  background: color-mix(in srgb, var(--oasis-fg) 4.5%, transparent);
  border-color: transparent; color: var(--oasis-fg3);
}
.oasis-ver-pill:hover { border-color: var(--oasis-b2); background: var(--oasis-s2); color: var(--oasis-fg); }
.oasis-item.interactive {
  cursor: pointer; border-radius: var(--oasis-r-sm); padding: 7px 8px;
  border: 1px solid transparent; border-top-color: var(--oasis-b1);
  transition: background-color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease);
}
.oasis-item.interactive:hover { background: var(--oasis-s2); border-color: var(--oasis-b1); }

.oasis-bar { height: 4px; width: 100%; border-radius: 999px; background: var(--oasis-b1); overflow: hidden; }
.oasis-bar > span { display: block; height: 100%; border-radius: 999px; background: var(--oasis-accent); transition: width var(--oasis-dur-panel) var(--oasis-ease); }

.oasis-preset-grid { display: grid; gap: 6px; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); }
.oasis-preset-card {
  display: flex; flex-direction: column; gap: 5px; padding: 7px; text-align: left;
  border-radius: var(--oasis-r-md); border: 1px solid var(--oasis-b1);
  background: var(--oasis-s0); color: var(--oasis-fg); cursor: pointer;
  transition: transform var(--oasis-dur-press) var(--oasis-ease), border-color var(--oasis-dur-press) var(--oasis-ease), box-shadow var(--oasis-dur-press) var(--oasis-ease), background-color var(--oasis-dur-press) var(--oasis-ease);
}
.oasis-preset-card:hover { transform: translateY(-1px); border-color: var(--oasis-b2); box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08); }
.oasis-preset-card[data-active="true"] {
  border-color: var(--oasis-accent); background: var(--oasis-accent-soft);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--oasis-accent) 32%, transparent);
}
.oasis-swatch-strip { display: grid; grid-template-columns: repeat(4, 1fr); height: 14px; border-radius: 4px; overflow: hidden; border: 1px solid rgba(128,128,128,0.2); }

.oasis-sprite-stage {
  display: inline-flex; align-items: center; justify-content: center; padding: 5px; border-radius: 50%;
  background: radial-gradient(circle, rgba(24, 30, 28, 0.06) 0%, transparent 74%);
}
[data-oasis-scheme="dark"] .oasis-sprite-stage {
  background: radial-gradient(circle, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.03) 68%, transparent 100%);
}

.oasis-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.oasis-table th { text-align: left; font-weight: 500; color: var(--oasis-fg3); padding: 5px 6px; border-bottom: 1px solid var(--oasis-b2); font-size: 11px; }
.oasis-table td { padding: 5px 6px; border-bottom: 1px solid var(--oasis-b1); font-family: var(--oasis-mono); font-variant-numeric: tabular-nums; }

.oasis-toast {
  padding: 6px 10px; border-radius: var(--oasis-r-sm); font-size: 11px;
  background: var(--oasis-s2); border: 1px solid var(--oasis-b2); color: var(--oasis-fg);
}

.oasis-recap-pre {
  margin: 0; padding: 8px 10px; border-radius: var(--oasis-r-md);
  background: var(--oasis-s0); border: 1px solid var(--oasis-b1);
  color: var(--oasis-fg2); font: 400 11px/1.45 var(--oasis-mono);
  white-space: pre-wrap; word-break: break-word; max-height: 180px; overflow: auto;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}

@container content (max-width: 440px) {
  .oasis-grid-2x2 { grid-template-columns: 1fr; }
  .oasis-grid-3x2, .oasis-stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .oasis-card { padding: 10px; }
}
`;

const STUDIO_FLAT_STYLES = `
.oasis-shell[data-flat="1"] :where(.oasis-rail, .oasis-header, .oasis-tuning, .oasis-settings-picker-bar, .oasis-craft-drawer, .oasis-item, .oasis-subpanel, .oasis-preview-diff, .oasis-preview-glass, .oasis-elevations, .oasis-typo-specimen, .oasis-typo-prose-specimen, .oasis-skel-card, .oasis-topbar-search kbd, .oasis-kpi-grid, .oasis-market-tile:not([data-pin="1"]), .oasis-pet-stage, .oasis-advisor-banner, .oasis-empty-box, .oasis-piano-stage, .oasis-pet-sync, .oasis-quick-combo-chip:not([aria-pressed="true"]), .oasis-scene-picker button[data-scene]:not([aria-pressed="true"])),
.oasis-shell[data-flat="1"][data-layout="sidecar"] :where(.oasis-rail, .oasis-header, .oasis-settings-picker-bar),
.oasis-shell[data-flat="1"] .oasis-card:hover { border-color: transparent; }
.oasis-shell[data-flat="1"] :is(.oasis-input, .oasis-select, .oasis-textarea):not(:focus) { border-color: transparent; }
.oasis-shell[data-flat="1"][data-oasis-scheme="light"] :is(.oasis-input, .oasis-select, .oasis-textarea):not(:focus) { background-color: color-mix(in srgb, #fff 84%, var(--oasis-s0)); border-color: color-mix(in srgb, var(--oasis-fg) 10%, transparent); box-shadow: inset 0 1px 0 rgba(255,255,255,.92); }
.oasis-shell[data-flat="1"][data-oasis-scheme="dark"] :is(.oasis-input, .oasis-select, .oasis-textarea):not(:focus) { background-color: color-mix(in srgb, var(--oasis-fg) 5.2%, var(--oasis-s0)); border-color: color-mix(in srgb, var(--oasis-fg) 9%, transparent); }
.oasis-shell[data-flat="1"] :where(.oasis-btn:not(.primary):not([data-active="true"]):not(.danger):not(.ok):not(:focus-visible), .oasis-compare-start:not(:focus-visible), .oasis-pill:not(.ok):not(.warn):not(.err):not(.accent)) { border-color: transparent; box-shadow: none; }
.oasis-shell[data-flat="1"] .oasis-color-choices .oasis-preset-card:not([aria-pressed="true"]):not([data-active="true"]),
.oasis-shell[data-flat="1"] .oasis-color-choices .oasis-palette-chip { border-color: transparent; }
.oasis-shell[data-flat="1"][data-oasis-scheme="dark"] .oasis-color-choices .oasis-palette-chip { border-color: color-mix(in srgb, var(--oasis-fg) 11%, transparent); }
.oasis-shell[data-flat="1"] .oasis-preset-group-label::after { opacity: 0; }
.oasis-shell[data-flat="1"] .oasis-workbench { border-color: transparent; box-shadow: none; }
.oasis-shell[data-flat="1"] .oasis-card { border-radius: var(--oasis-r-md); }
.oasis-shell[data-flat="1"] .oasis-rail-item[aria-current] { background: color-mix(in srgb, var(--oasis-accent) 10%, var(--oasis-s0)); border-radius: 0 6px 6px 0; box-shadow: inset 2px 0 0 var(--oasis-accent); }
.oasis-shell[data-flat="1"][data-layout="sidecar"] .oasis-rail-item[aria-current] { background: transparent; border-radius: 0; box-shadow: inset 0 -2px 0 var(--oasis-accent); }
.oasis-shell[data-flat="1"] .oasis-seg { background: transparent; border: 0; border-bottom: 1px solid var(--oasis-b1); border-radius: 0; box-shadow: none; padding: 0; }
.oasis-shell[data-flat="1"] .oasis-seg button[data-active="true"] { background: transparent; border-color: transparent; border-radius: 0; box-shadow: inset 0 -2px 0 var(--oasis-accent); }
.oasis-shell[data-surface="hairline"] .oasis-card { box-shadow: none; }
.oasis-shell[data-surface="framed"] :is(.oasis-rail, .oasis-header) { border-color: var(--oasis-b2); }
@container studio (max-width: 749px) {
  .oasis-shell[data-flat="1"] :is(.oasis-rail, .oasis-header, .oasis-settings-picker-bar) { border-color: transparent; }
  .oasis-shell[data-flat="1"] .oasis-rail-item[aria-current] { background: transparent; border-radius: 0; box-shadow: inset 0 -2px 0 var(--oasis-accent); }
}
`;

export const STUDIO_CORE_STYLES = STUDIO_BASE_STYLES + STUDIO_CONTROL_STYLES + STUDIO_FULL_LAYOUT_STYLES + STUDIO_PAGE_STYLES + QUOTA_STYLES + STAGE_STYLES
  + PET_STAGE_STYLES + PET_DYNAMIC_STYLES + APPEARANCE_STYLES + SETTINGS_STYLES + USAGE_STYLES + V24_STYLES;
export const STUDIO_STYLES = STUDIO_CORE_STYLES + SCENE_PICKER_STYLES + STUDIO_FLAT_STYLES + STUDIO_FOCUS_STYLES;
export const STUDIO_CSS = STUDIO_STYLES;
