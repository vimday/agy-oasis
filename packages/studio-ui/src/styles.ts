import { STUDIO_FULL_LAYOUT_STYLES } from './styles-full.js';
import { STUDIO_REFINEMENT_STYLES } from './styles-refinement.js';

const STUDIO_BASE_STYLES = `
:root,
:root[data-oasis-scheme="light"],
[data-oasis-scheme="light"] {
  color-scheme: light;
  --oasis-s0: var(--background, #f8f8f6);
  --oasis-s1: var(--card, #ffffff);
  --oasis-s3: var(--popover, #ffffff);
  --oasis-b1: var(--border, rgba(20, 24, 22, 0.09));
  --oasis-b2: color-mix(in srgb, var(--foreground, #181a19) 16%, transparent);
  --oasis-fg: var(--foreground, #181a19);
  --oasis-fg2: color-mix(in srgb, var(--foreground, #181a19) 76%, transparent);
  --oasis-fg3: var(--muted-foreground, #6b6e6c);
  --oasis-s2: color-mix(in srgb, var(--oasis-fg) 6%, var(--oasis-s1));
  --oasis-s4: color-mix(in srgb, var(--oasis-fg) 11%, var(--oasis-s1));
  --oasis-accent: var(--primary, #2e7d6f);
  --oasis-accent-fg: var(--primary-foreground, #ffffff);
  --oasis-accent-soft: color-mix(in srgb, var(--oasis-accent) 13%, transparent);
  --oasis-ok: var(--success, #1b7a4e);
  --oasis-warn: var(--warning, #8a5a12);
  --oasis-err: var(--error, #b42318);
  --oasis-card-shadow: var(--oasis-theme-card-shadow, 0 1px 2px rgba(15, 23, 20, 0.045), 0 0 0 0.5px rgba(15, 23, 20, 0.03));
  --oasis-seg-thumb-bg: #ffffff;
  --oasis-seg-thumb-shadow: 0 1px 2px rgba(15, 23, 20, 0.1), 0 0 0 0.5px rgba(15, 23, 20, 0.06);
  --oasis-input-shadow: inset 0 1px 2px rgba(15, 23, 20, 0.05);
}

:root[data-oasis-scheme="dark"],
[data-oasis-scheme="dark"] {
  color-scheme: dark;
  --oasis-s0: var(--background, #151618);
  --oasis-s1: var(--card, #1b1d20);
  --oasis-s3: var(--popover, #26292e);
  --oasis-b1: var(--border, rgba(255, 255, 255, 0.08));
  --oasis-b2: color-mix(in srgb, var(--foreground, #eceef2) 17%, transparent);
  --oasis-fg: var(--foreground, #eceef2);
  --oasis-fg2: color-mix(in srgb, var(--foreground, #eceef2) 78%, transparent);
  --oasis-fg3: var(--muted-foreground, #8e949f);
  --oasis-s2: color-mix(in srgb, var(--oasis-fg) 8%, var(--oasis-s1));
  --oasis-s4: color-mix(in srgb, var(--oasis-fg) 14%, var(--oasis-s1));
  --oasis-accent: var(--primary, #7aa2f7);
  --oasis-accent-fg: var(--primary-foreground, #111317);
  --oasis-accent-soft: color-mix(in srgb, var(--oasis-accent) 16%, transparent);
  --oasis-ok: var(--success, #4ec98c);
  --oasis-warn: var(--warning, #e0a742);
  --oasis-err: var(--error, #e56464);
  --oasis-card-shadow: var(--oasis-theme-card-shadow, inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 1px 3px rgba(0, 0, 0, 0.28));
  --oasis-seg-thumb-bg: color-mix(in srgb, var(--oasis-fg) 12%, var(--oasis-s1));
  --oasis-seg-thumb-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 1px 2px rgba(0, 0, 0, 0.36);
  --oasis-input-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.28);
}

@media (prefers-color-scheme: dark) {
  :root:not([data-oasis-scheme="light"]) {
    color-scheme: dark;
    --oasis-s0: var(--background, #151618);
    --oasis-s1: var(--card, #1b1d20);
    --oasis-s3: var(--popover, #26292e);
    --oasis-b1: var(--border, rgba(255, 255, 255, 0.08));
    --oasis-b2: color-mix(in srgb, var(--foreground, #eceef2) 17%, transparent);
    --oasis-fg: var(--foreground, #eceef2);
    --oasis-fg2: color-mix(in srgb, var(--foreground, #eceef2) 78%, transparent);
    --oasis-fg3: var(--muted-foreground, #8e949f);
    --oasis-s2: color-mix(in srgb, var(--oasis-fg) 8%, var(--oasis-s1));
    --oasis-s4: color-mix(in srgb, var(--oasis-fg) 14%, var(--oasis-s1));
    --oasis-accent: var(--primary, #7aa2f7);
    --oasis-accent-fg: var(--primary-foreground, #111317);
    --oasis-accent-soft: color-mix(in srgb, var(--oasis-accent) 16%, transparent);
    --oasis-ok: var(--success, #4ec98c);
    --oasis-warn: var(--warning, #e0a742);
    --oasis-err: var(--error, #e56464);
    --oasis-card-shadow: var(--oasis-theme-card-shadow, inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 1px 3px rgba(0, 0, 0, 0.28));
    --oasis-seg-thumb-bg: color-mix(in srgb, var(--oasis-fg) 12%, var(--oasis-s1));
    --oasis-seg-thumb-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 1px 2px rgba(0, 0, 0, 0.36);
    --oasis-input-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.28);
  }
}

/* Shared structural tokens: also apply inside Shadow DOM dark shells (where :root never matches). */
:root, :host, .oasis-shell {
  --oasis-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --oasis-r-sm: var(--oasis-theme-r-sm, 6px);
  --oasis-r-md: var(--oasis-theme-r-md, 8px);
  --oasis-r-lg: var(--oasis-theme-r-lg, 10px);
  --oasis-r-xl: var(--oasis-theme-r-xl, 14px);
  --oasis-focus-ring: 0 0 0 2px color-mix(in srgb, var(--oasis-accent) 44%, transparent);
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

.oasis-shell {
  container-type: inline-size;
  display: flex; flex-direction: column; min-height: 100vh;
  max-width: 100%; overflow-x: hidden;
  background: var(--oasis-s0); color: var(--oasis-fg);
}

.oasis-header {
  position: sticky; top: 0; z-index: 20;
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
  gap: 6px; min-height: 36px; min-width: 0; padding: 6px 12px;
  background: color-mix(in srgb, var(--oasis-s0) 84%, transparent);
  backdrop-filter: blur(12px) saturate(1.25);
  border-bottom: 1px solid var(--oasis-b1);
}
.oasis-brand { display: flex; align-items: center; gap: 7px; font-weight: 600; font-size: 12.5px; letter-spacing: -0.01em; min-width: 0; }

.oasis-nav {
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 2px;
  padding: 4px 8px; background: var(--oasis-s0); border-bottom: 1px solid var(--oasis-b1);
}
.oasis-tab {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: 1px solid transparent; background: transparent; color: var(--oasis-fg3);
  padding: 5px 6px; border-radius: var(--oasis-r-sm); cursor: pointer;
  font: 520 11.5px/1.1 var(--oasis-font); min-width: 0;
  transition: background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-tab:hover { background: var(--oasis-s2); color: var(--oasis-fg); }
.oasis-tab[data-active="true"] {
  background: var(--oasis-seg-thumb-bg); color: var(--oasis-fg);
  border-color: var(--oasis-b1); box-shadow: var(--oasis-seg-thumb-shadow);
}

.oasis-main {
  flex: 1; padding: 10px 12px 16px; width: 100%; max-width: 1080px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 10px; min-width: 0;
}

.oasis-grid { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.oasis-grid-2 { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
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
.oasis-card.elevated { background: var(--oasis-s1); }
.oasis-card-head {
  display: flex; align-items: center; justify-content: space-between;
  flex-wrap: wrap; gap: 6px; min-width: 0;
}
.oasis-card h3 {
  margin: 0; font-size: 10.5px; font-weight: 620; text-transform: uppercase;
  letter-spacing: 0.065em; color: var(--oasis-fg3);
  display: inline-flex; align-items: center; gap: 5px;
}

.oasis-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.oasis-between { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
.oasis-col { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.oasis-mono { font-family: var(--oasis-mono); font-variant-numeric: tabular-nums; }
.oasis-muted { color: var(--oasis-fg3); font-size: 11px; }
.oasis-kv-val { font: 600 17px/1.1 var(--oasis-mono); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.oasis-kv-label { font-size: 10px; font-weight: 560; color: var(--oasis-fg3); text-transform: uppercase; letter-spacing: 0.06em; }
.oasis-truncate { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.oasis-field-label { display: block; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--oasis-fg3); margin-bottom: 4px; }

.oasis-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: 1px solid var(--oasis-b1); background: var(--oasis-s2); color: var(--oasis-fg);
  padding: 5px 10px; border-radius: var(--oasis-r-sm); cursor: pointer;
  font: 520 11.5px/1.2 var(--oasis-font); white-space: nowrap;
  transition: background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease), transform 90ms var(--oasis-ease);
}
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
.oasis-btn.ghost { background: transparent; border-color: transparent; color: var(--oasis-fg2); }
.oasis-btn.ghost:hover { background: var(--oasis-s2); color: var(--oasis-fg); }
.oasis-btn.sm { padding: 3px 7px; font-size: 11px; }

.oasis-seg {
  display: inline-flex; padding: 2px; gap: 2px; max-width: 100%;
  background: var(--oasis-s0); border: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-sm);
  box-shadow: var(--oasis-input-shadow);
}
.oasis-seg button {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  border: 1px solid transparent; background: transparent; color: var(--oasis-fg3);
  padding: 4px 8px; border-radius: 4px; cursor: pointer; font: 520 11px/1.1 var(--oasis-font);
  transition: background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease), transform 90ms var(--oasis-ease);
}
.oasis-seg button:hover { color: var(--oasis-fg); }
.oasis-seg button:active:not(:disabled) { transform: scale(0.98); }
.oasis-seg button[data-active="true"] {
  background: var(--oasis-seg-thumb-bg);
  color: var(--oasis-fg);
  border-color: var(--oasis-b1);
  box-shadow: var(--oasis-seg-thumb-shadow);
}

.oasis-pill {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 1.5px 7px; border-radius: 999px;
  font: 520 10.5px/1.4 var(--oasis-mono);
  font-variant-numeric: tabular-nums;
  background: var(--oasis-s2); color: var(--oasis-fg2); border: 1px solid var(--oasis-b1);
}
.oasis-pill.ok { color: var(--oasis-ok); border-color: color-mix(in srgb, var(--oasis-ok) 32%, transparent); background: color-mix(in srgb, var(--oasis-ok) 10%, transparent); }
.oasis-pill.warn { color: var(--oasis-warn); border-color: color-mix(in srgb, var(--oasis-warn) 34%, transparent); background: color-mix(in srgb, var(--oasis-warn) 10%, transparent); }
.oasis-pill.err { color: var(--oasis-err); border-color: color-mix(in srgb, var(--oasis-err) 34%, transparent); background: color-mix(in srgb, var(--oasis-err) 10%, transparent); }
.oasis-pill.accent { color: var(--oasis-accent); border-color: color-mix(in srgb, var(--oasis-accent) 34%, transparent); background: var(--oasis-accent-soft); }
.oasis-led { width: 6px; height: 6px; border-radius: 50%; background: currentColor; display: inline-block; }

.oasis-input, .oasis-select, .oasis-textarea {
  width: 100%; background: var(--oasis-s0); color: var(--oasis-fg);
  border: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-sm);
  box-shadow: var(--oasis-input-shadow);
  padding: 5px 8px; font: 12px/1.4 var(--oasis-font); outline: none; min-width: 0;
  transition: border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-input:hover, .oasis-select:hover, .oasis-textarea:hover { border-color: var(--oasis-b2); }
.oasis-input:focus, .oasis-select:focus, .oasis-textarea:focus { border-color: var(--oasis-accent); box-shadow: var(--oasis-focus-ring); }
.oasis-textarea { min-height: 86px; font-family: var(--oasis-mono); font-size: 11px; resize: vertical; }

.oasis-slider { display: grid; grid-template-columns: 76px 1fr 44px; align-items: center; gap: 8px; font-size: 11px; }
.oasis-slider input[type="range"] { accent-color: var(--oasis-accent); width: 100%; cursor: pointer; }

.oasis-item {
  border-top: 1px solid var(--oasis-b1); padding: 8px 2px;
  display: flex; flex-direction: column; gap: 4px; min-width: 0;
}
.oasis-item:first-child { border-top: 0; padding-top: 2px; }
.oasis-item.box {
  border: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-md);
  background: var(--oasis-s0); padding: 8px 10px;
}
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

.oasis-heatmap { display: grid; grid-template-columns: repeat(auto-fill, minmax(22px, 28px)); gap: 4px; justify-content: start; }
.oasis-heat-cell {
  width: 100%; max-width: 28px; aspect-ratio: 1; border-radius: 4px; background: var(--oasis-b1);
  transition: transform 120ms var(--oasis-ease), filter 120ms var(--oasis-ease);
}
.oasis-heat-cell:hover { transform: scale(1.14); filter: brightness(1.08); }
[data-oasis-scheme="dark"] .oasis-heat-cell[data-level="0"] { background: var(--oasis-s2); }
.oasis-heat-cell[data-level="1"] { background: color-mix(in srgb, var(--oasis-accent) 26%, var(--oasis-s2)); }
.oasis-heat-cell[data-level="2"] { background: color-mix(in srgb, var(--oasis-accent) 50%, var(--oasis-s2)); }
.oasis-heat-cell[data-level="3"] { background: color-mix(in srgb, var(--oasis-accent) 76%, var(--oasis-s2)); }
.oasis-heat-cell[data-level="4"] { background: var(--oasis-accent); }
.oasis-heat-legend { display: flex; align-items: center; justify-content: flex-end; gap: 4px; font-size: 10px; color: var(--oasis-fg3); }
.oasis-heat-legend i { width: 9px; height: 9px; border-radius: 2px; display: inline-block; }

.oasis-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.oasis-table th { text-align: left; font-weight: 600; color: var(--oasis-fg3); padding: 5px 6px; border-bottom: 1px solid var(--oasis-b2); font-size: 10px; text-transform: uppercase; }
.oasis-table td { padding: 5px 6px; border-bottom: 1px solid var(--oasis-b1); font-family: var(--oasis-mono); font-variant-numeric: tabular-nums; }

.oasis-toast {
  padding: 6px 10px; border-radius: var(--oasis-r-sm); font-size: 11px;
  background: var(--oasis-s2); border: 1px solid var(--oasis-b2); color: var(--oasis-fg);
}

.oasis-btn:focus-visible, .oasis-tab:focus-visible, .oasis-seg button:focus-visible,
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
  *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
}

@container (max-width: 440px) {
  .oasis-tab { flex-direction: column; gap: 2px; padding: 5px 2px; font-size: 10px; }
  .oasis-grid-2x2 { grid-template-columns: 1fr; }
  .oasis-grid-3x2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .oasis-main { padding: 8px 10px 14px; }
  .oasis-card { padding: 10px; }
}
`;

export const STUDIO_STYLES = STUDIO_BASE_STYLES + STUDIO_FULL_LAYOUT_STYLES + STUDIO_REFINEMENT_STYLES;
export const STUDIO_CSS = STUDIO_STYLES;
