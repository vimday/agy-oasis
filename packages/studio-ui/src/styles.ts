import { QUOTA_STYLES } from './styles-quota.js';
import { SCENE_PICKER_STYLES } from './styles-scenes.js';
import { APPEARANCE_STYLES } from './styles-appearance.js';
import { SETTINGS_STYLES } from './styles-settings.js';
import { USAGE_STYLES } from './styles-usage.js';
import { STUDIO_FULL_LAYOUT_STYLES } from './styles-full.js';
import { STUDIO_PAGE_STYLES } from './styles-pages.js';
import { STAGE_STYLES } from './styles-stage.js';

const STUDIO_BASE_STYLES = `
:root,
:root[data-oasis-scheme="light"],
[data-oasis-scheme="light"] {
  color-scheme: light;
  --oasis-s0: var(--background, #f6f6f4);
  --oasis-s1: var(--card, #ffffff);
  --oasis-s3: var(--popover, #ffffff);
  --oasis-rail-bg: var(--sidebar, #efefec);
  --oasis-b1: var(--border, rgba(22, 23, 22, 0.085));
  --oasis-b2: color-mix(in srgb, var(--foreground, #161716) 15%, transparent);
  --oasis-fg: var(--foreground, #161716);
  --oasis-fg2: color-mix(in srgb, var(--foreground, #161716) 76%, transparent);
  --oasis-fg3: var(--muted-foreground, #5e6260);
  --oasis-s2: color-mix(in srgb, var(--oasis-fg) 4.5%, var(--oasis-s1));
  --oasis-s4: color-mix(in srgb, var(--oasis-fg) 9%, var(--oasis-s1));
  --oasis-accent: var(--primary, #0d6e5b);
  --oasis-accent-fg: var(--primary-foreground, #ffffff);
  --oasis-accent-soft: color-mix(in srgb, var(--oasis-accent) 11%, transparent);
  --oasis-ok: var(--success, #18794e);
  --oasis-week: var(--oasis-theme-week, #5b6fc2);
  --oasis-warn: var(--warning, #9a5b13);
  --oasis-err: var(--error, #b91c1c);
  --oasis-card-shadow: var(--oasis-theme-card-shadow, inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 1px 2px rgba(15, 18, 16, 0.05), 0 4px 12px -6px rgba(15, 18, 16, 0.06));
  --oasis-seg-thumb-bg: #ffffff;
  --oasis-seg-thumb-shadow: 0 1px 2px rgba(22, 23, 22, 0.08), 0 0 0 0.5px rgba(22, 23, 22, 0.05);
  --oasis-input-shadow: inset 0 1px 1px rgba(22, 23, 22, 0.04);
}

:root[data-oasis-scheme="dark"],
[data-oasis-scheme="dark"] {
  color-scheme: dark;
  --oasis-s0: var(--background, #111214);
  --oasis-s1: var(--card, #17191c);
  --oasis-s3: var(--popover, #1d2024);
  --oasis-rail-bg: var(--sidebar, #0d0e10);
  --oasis-b1: var(--border, rgba(255, 255, 255, 0.08));
  --oasis-b2: color-mix(in srgb, var(--foreground, #eeeeef) 14%, transparent);
  --oasis-fg: var(--foreground, #eeeeef);
  --oasis-fg2: color-mix(in srgb, var(--foreground, #eeeeef) 78%, transparent);
  --oasis-fg3: var(--muted-foreground, #8d9299);
  --oasis-s2: color-mix(in srgb, var(--oasis-fg) 5%, var(--oasis-s1));
  --oasis-s4: color-mix(in srgb, var(--oasis-fg) 10%, var(--oasis-s1));
  --oasis-accent: var(--primary, #6fd8b6);
  --oasis-accent-fg: var(--primary-foreground, #0b1412);
  --oasis-accent-soft: color-mix(in srgb, var(--oasis-accent) 13%, transparent);
  --oasis-ok: var(--success, #4cc38a);
  --oasis-week: var(--oasis-theme-week, #96a8eb);
  --oasis-warn: var(--warning, #e0a33b);
  --oasis-err: var(--error, #e56b6f);
  --oasis-card-shadow: var(--oasis-theme-card-shadow, inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 1px 3px rgba(0, 0, 0, 0.36));
  --oasis-seg-thumb-bg: color-mix(in srgb, var(--oasis-fg) 9%, var(--oasis-s1));
  --oasis-seg-thumb-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 1px 2px rgba(0, 0, 0, 0.32);
  --oasis-input-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.28);
}

/* Shared structural tokens: also apply inside Shadow DOM dark shells (where :root never matches). */
:root, :host, .oasis-shell {
  --oasis-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --oasis-r-sm: var(--oasis-theme-r-sm, 6px);
  --oasis-r-md: var(--oasis-theme-r-md, 7px);
  --oasis-r-lg: var(--oasis-theme-r-lg, 9px);
  --oasis-r-xl: var(--oasis-theme-r-xl, 12px);
  --oasis-focus-ring: 0 0 0 1px var(--oasis-accent), 0 0 0 4px color-mix(in srgb, var(--oasis-accent) 16%, transparent);
  --oasis-font: var(--font-sans, "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif);
  --oasis-mono: var(--font-mono, "JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace);
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0; min-height: 100%;
  background: var(--oasis-s0); color: var(--oasis-fg);
  font: 12.5px/1.45 var(--oasis-font);
  font-feature-settings: "cv02", "cv03", "cv04", "cv11";
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}

.oasis-grid { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
.oasis-grid-2 { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.oasis-grid-2x2 { display: grid; gap: 8px 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.oasis-grid-3 { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(136px, 1fr)); }
.oasis-grid-3x2 { display: grid; gap: 6px; grid-template-columns: repeat(3, minmax(0, 1fr)); }

.oasis-card {
  background: var(--oasis-s1);
  border: 1px solid var(--oasis-b1);
  border-radius: var(--oasis-r-xl);
  padding: 11px 12px;
  box-shadow: var(--oasis-card-shadow);
  display: flex; flex-direction: column; gap: 9px; min-width: 0;
  transition: border-color 140ms var(--oasis-ease);
}
.oasis-card.elevated { background: var(--oasis-s3); }
.oasis-card-head {
  display: flex; align-items: center; justify-content: space-between;
  flex-wrap: wrap; gap: 6px; min-width: 0;
}
.oasis-card h3 {
  margin: 0; font-size: 13.5px; font-weight: 620; letter-spacing: -.015em; line-height: 1.3; color: var(--oasis-fg);
  display: inline-flex; align-items: center; gap: 6px;
}

.oasis-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.oasis-between { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
.oasis-col { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.oasis-mono { font-family: var(--oasis-mono); font-variant-numeric: tabular-nums; }
.oasis-muted { color: var(--oasis-fg3); font-size: 11.5px; }
.oasis-kv-val { font: 640 21px/1.18 var(--oasis-font); letter-spacing: -0.024em; font-variant-numeric: tabular-nums; }
.oasis-kv-label { font-size: 11.5px; font-weight: 540; letter-spacing: 0.005em; color: var(--oasis-fg3); }
.oasis-truncate { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.oasis-field-label { display: block; font-size: 11.5px; font-weight: 550; color: var(--oasis-fg3); margin-bottom: 4px; }

.oasis-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: 1px solid var(--oasis-b1); background: var(--oasis-s2); color: var(--oasis-fg);
  padding: 5px 11px; border-radius: var(--oasis-r-sm); cursor: pointer;
  font: 520 12px/1.3 var(--oasis-font); min-height: 32px;
  box-shadow: inset 0 1px 0 color-mix(in srgb, #ffffff 55%, transparent);
  white-space: nowrap; overflow-wrap: normal;
  transition: background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease), transform 90ms var(--oasis-ease);
}
[data-oasis-scheme="dark"] .oasis-btn { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06); }
.oasis-btn:hover { background: var(--oasis-s4); color: var(--oasis-fg); border-color: var(--oasis-b2); }
.oasis-btn:active:not(:disabled) { transform: scale(0.98); }
.oasis-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.oasis-btn[data-active="true"] {
  background: color-mix(in srgb, var(--oasis-accent) 16%, transparent);
  color: var(--oasis-accent);
  border-color: color-mix(in srgb, var(--oasis-accent) 36%, transparent);
}
.oasis-btn.primary {
  background: var(--oasis-accent); color: var(--oasis-accent-fg); border-color: transparent;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 1px 2px rgba(0, 0, 0, 0.14);
}
.oasis-btn.primary:hover { background: var(--oasis-accent); color: var(--oasis-accent-fg); filter: brightness(1.06); }
.oasis-btn.ok {
  background: color-mix(in srgb, var(--oasis-ok) 14%, transparent);
  color: var(--oasis-ok);
  border-color: color-mix(in srgb, var(--oasis-ok) 38%, transparent);
}
.oasis-btn.danger { background: var(--oasis-s2); color: var(--oasis-err); border-color: color-mix(in srgb, var(--oasis-err) 35%, transparent); }
.oasis-btn.danger:hover {
  background: color-mix(in srgb, var(--oasis-err) 12%, transparent);
  border-color: color-mix(in srgb, var(--oasis-err) 52%, transparent); color: var(--oasis-err);
}
.oasis-btn.ghost { background: transparent; border-color: transparent; color: var(--oasis-fg2); box-shadow: none; }
.oasis-btn.ghost:hover { background: var(--oasis-s2); color: var(--oasis-fg); }
.oasis-btn.sm { padding: 4px 9px; min-height: 28px; font-size: 11.5px; }

.oasis-seg {
  display: inline-flex; flex-wrap: wrap; padding: 2px; gap: 2px; max-width: 100%;
  background: var(--oasis-s0); border: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-md);
  box-shadow: var(--oasis-input-shadow);
}
.oasis-seg button {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  border: 1px solid transparent; background: transparent; color: var(--oasis-fg3);
  padding: 4px 10px; border-radius: calc(var(--oasis-r-md) - 2px); cursor: pointer; font: 520 12px/1.2 var(--oasis-font); min-height: 26px;
  white-space: nowrap; overflow-wrap: normal;
  transition: background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease), transform 90ms var(--oasis-ease);
}
.oasis-seg button:hover { color: var(--oasis-fg); }
.oasis-seg button:active:not(:disabled) { transform: scale(0.98); }
.oasis-seg button[data-active="true"] {
  background: var(--oasis-seg-thumb-bg);
  color: var(--oasis-fg); font-weight: 580;
  border-color: var(--oasis-b1);
  box-shadow: var(--oasis-seg-thumb-shadow);
}

.oasis-pill {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 1.5px 7px; border-radius: 999px;
  font: 520 11px/1.4 var(--oasis-font);
  font-variant-numeric: tabular-nums;
  white-space: nowrap; overflow-wrap: normal;
  background: var(--oasis-s2); color: var(--oasis-fg2); border: 1px solid var(--oasis-b1);
}
.oasis-pill.ok { color: var(--oasis-ok); border-color: color-mix(in srgb, var(--oasis-ok) 32%, transparent); background: color-mix(in srgb, var(--oasis-ok) 10%, transparent); }
.oasis-pill.warn { color: var(--oasis-warn); border-color: color-mix(in srgb, var(--oasis-warn) 34%, transparent); background: color-mix(in srgb, var(--oasis-warn) 10%, transparent); }
.oasis-pill.err { color: var(--oasis-err); border-color: color-mix(in srgb, var(--oasis-err) 34%, transparent); background: color-mix(in srgb, var(--oasis-err) 10%, transparent); }
.oasis-pill.accent { color: var(--oasis-accent); border-color: color-mix(in srgb, var(--oasis-accent) 34%, transparent); background: var(--oasis-accent-soft); }
.oasis-led { width: 6px; height: 6px; border-radius: 50%; background: currentColor; display: inline-block; }

.oasis-input, .oasis-select, .oasis-textarea {
  width: 100%; max-width: 100%; min-height: 32px; background: var(--oasis-s0); color: var(--oasis-fg);
  border: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-sm);
  box-shadow: var(--oasis-input-shadow);
  padding: 5px 10px; font: 12.5px/1.4 var(--oasis-font); outline: none; min-width: 0;
  transition: border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease);
}
.oasis-select {
  -webkit-appearance: none; -moz-appearance: none; appearance: none;
  padding: 5px 30px 5px 10px; cursor: pointer; text-overflow: ellipsis;
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%235e6260' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 9px center; background-size: 12px 12px;
}
[data-oasis-scheme="dark"] .oasis-select {
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%239aa0a8' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E");
}
.oasis-select::-ms-expand { display: none; }
.oasis-select option, .oasis-select optgroup { background: var(--oasis-s3); color: var(--oasis-fg); }
.oasis-select:disabled { opacity: 0.48; cursor: not-allowed; }
.oasis-input:hover, .oasis-select:hover:not(:disabled), .oasis-textarea:hover { border-color: var(--oasis-b2); }
.oasis-input:focus, .oasis-select:focus, .oasis-textarea:focus { border-color: var(--oasis-accent); box-shadow: var(--oasis-focus-ring); }
.oasis-textarea { min-height: 86px; font-family: var(--oasis-mono); font-size: 11px; resize: vertical; }

.oasis-slider { display: grid; grid-template-columns: minmax(58px, auto) minmax(0, 1fr) 44px; align-items: center; gap: 8px; font-size: 11px; }
.oasis-slider input[type="range"] { accent-color: var(--oasis-accent); width: 100%; cursor: pointer; }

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
  background: color-mix(in srgb, var(--oasis-fg) 1.8%, var(--oasis-s1));
  padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; min-width: 0;
}
.oasis-stat-cell .oasis-muted { font: 600 10px/1.25 var(--oasis-font); letter-spacing: .055em; text-transform: uppercase; color: var(--oasis-fg3); }
.oasis-stat-cell strong { font-size: 12.5px; font-weight: 600; color: var(--oasis-fg); font-variant-numeric: tabular-nums; }
.oasis-callout {
  display: flex; flex-direction: column; gap: 6px; padding: 8px 11px; min-width: 0;
  border-left: 2px solid var(--oasis-accent); border-radius: 0 var(--oasis-r-sm) var(--oasis-r-sm) 0;
  background: color-mix(in srgb, var(--oasis-fg) 2.8%, var(--oasis-s1));
}
.oasis-ver-pill {
  margin-left: auto; font-size: 10px; font-weight: 520; letter-spacing: 0.01em;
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
.oasis-bar > span { display: block; height: 100%; border-radius: 999px; background: var(--oasis-accent); transition: width 220ms var(--oasis-ease); }

.oasis-preset-grid { display: grid; gap: 6px; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); }
.oasis-preset-card {
  display: flex; flex-direction: column; gap: 5px; padding: 7px; text-align: left;
  border-radius: var(--oasis-r-md); border: 1px solid var(--oasis-b1);
  background: var(--oasis-s0); color: var(--oasis-fg); cursor: pointer;
  transition: transform 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease);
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
.oasis-table th { text-align: left; font-weight: 600; color: var(--oasis-fg3); padding: 5px 6px; border-bottom: 1px solid var(--oasis-b2); font-size: 10px; text-transform: uppercase; }
.oasis-table td { padding: 5px 6px; border-bottom: 1px solid var(--oasis-b1); font-family: var(--oasis-mono); font-variant-numeric: tabular-nums; }

.oasis-toast {
  padding: 6px 10px; border-radius: var(--oasis-r-sm); font-size: 11px;
  background: var(--oasis-s2); border: 1px solid var(--oasis-b2); color: var(--oasis-fg);
}

.oasis-btn:focus-visible, .oasis-icon-btn:focus-visible, .oasis-seg button:focus-visible,
.oasis-preset-card:focus-visible, .oasis-item.interactive:focus-visible,
.oasis-rail-item:focus-visible, .oasis-search-clear:focus-visible, .oasis-switch input:focus-visible + .oasis-switch-track,
.oasis-input:focus-visible, .oasis-select:focus-visible, .oasis-textarea:focus-visible {
  outline: none; box-shadow: var(--oasis-focus-ring); border-color: var(--oasis-accent);
}

.oasis-recap-pre {
  margin: 0; padding: 8px 10px; border-radius: var(--oasis-r-md);
  background: var(--oasis-s0); border: 1px solid var(--oasis-b1);
  color: var(--oasis-fg2); font: 11px/1.45 var(--oasis-mono);
  white-space: pre-wrap; word-break: break-word; max-height: 180px; overflow: auto;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}

@container (max-width: 440px) {
  .oasis-grid-2x2 { grid-template-columns: 1fr; }
  .oasis-grid-3x2, .oasis-stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .oasis-card { padding: 10px; }
}
`;

export const STUDIO_STYLES = STUDIO_BASE_STYLES + STUDIO_FULL_LAYOUT_STYLES + STUDIO_PAGE_STYLES + QUOTA_STYLES + STAGE_STYLES
  + APPEARANCE_STYLES + SETTINGS_STYLES + USAGE_STYLES + SCENE_PICKER_STYLES;
export const STUDIO_CSS = STUDIO_STYLES;
