export const MCP_APP_BASE_CSS = `
:root {
  color-scheme: light dark;
  --oa-bg: light-dark(#f6f7f9, #111318);
  --oa-bg2: light-dark(#ffffff, #171a21);
  --oa-bg3: light-dark(#eceff4, #1e222b);
  --oa-fg: light-dark(#15181e, #e8ecf4);
  --oa-fg2: light-dark(#525b69, #95a0b3);
  --oa-fg3: light-dark(#768091, #6b7688);
  --oa-border: light-dark(rgba(21,24,30,0.14), rgba(226,234,248,0.14));
  --oa-border2: light-dark(rgba(21,24,30,0.08), rgba(226,234,248,0.08));
  --oa-border-input: light-dark(rgba(21,24,30,0.24), rgba(226,234,248,0.22));
  --oa-accent: light-dark(#0f766e, #48bfb4);
  --oa-accent-soft: light-dark(rgba(15,118,110,0.10), rgba(72,191,180,0.14));
  --oa-warn: light-dark(#b4690e, #e3a74f);
  --oa-danger: light-dark(#be253c, #ea6a7c);
  --oa-danger-soft: light-dark(rgba(190,37,60,0.08), rgba(234,106,124,0.12));
  --oa-inv-bg: light-dark(#181c24, #edf1f7);
  --oa-inv-fg: light-dark(#ffffff, #111318);
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  background: var(--color-background-primary, var(--oa-bg));
  color: var(--color-text-primary, var(--oa-fg));
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", "Noto Sans TC", sans-serif);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.shell { padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; }
.pane-shell {
  container-type: inline-size;
  padding: 12px 14px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 960px;
  margin: 0 auto;
}
.card {
  border: 1px solid var(--color-border-primary, var(--oa-border));
  background: var(--color-background-secondary, var(--oa-bg2));
  border-radius: var(--border-radius-lg, 12px);
  padding: 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.row-start { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; min-width: 0; }
.title { font-weight: 620; font-size: 13.5px; letter-spacing: -0.012em; display: flex; align-items: center; gap: 7px; }
.brand-mark { color: var(--color-ring-primary, var(--oa-accent)); flex-shrink: 0; }
.sec-title {
  font-size: 10.5px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.065em;
  color: var(--color-text-secondary, var(--oa-fg2));
}
.dot { width: 7px; height: 7px; border-radius: 99px; background: var(--color-ring-primary, var(--oa-accent)); flex-shrink: 0; }
.dot.warn { background: var(--color-ring-warning, var(--oa-warn)); }
.dot.err { background: var(--color-ring-danger, var(--oa-danger)); }
.dot.idle { background: var(--color-text-tertiary, var(--oa-fg3)); opacity: 0.65; }
.pill {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 1.5px 7.5px; border-radius: 99px; font-size: 11px; font-weight: 520;
  border: 1px solid var(--color-border-secondary, var(--oa-border));
  color: var(--color-text-secondary, var(--oa-fg2));
  background: var(--color-background-primary, transparent);
  white-space: nowrap;
}
.pill-accent {
  border-color: color-mix(in srgb, var(--color-ring-primary, var(--oa-accent)) 40%, transparent);
  color: var(--color-text-primary, var(--oa-fg));
  background: var(--oa-accent-soft);
}
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(112px, 1fr)); gap: 7px; }
.metric {
  padding: 8px 10px; border-radius: var(--border-radius-md, 9px);
  background: var(--color-background-primary, var(--oa-bg));
  border: 1px solid var(--color-border-secondary, var(--oa-border2));
  display: flex; flex-direction: column; gap: 2px; min-width: 0;
}
.metric-label { font-size: 11px; color: var(--color-text-secondary, var(--oa-fg2)); }
.metric-val { font-size: 15.5px; font-weight: 650; font-variant-numeric: tabular-nums; letter-spacing: -0.015em; }
.bar-track {
  height: 4px; width: 100%; border-radius: 99px; overflow: hidden; margin-top: 5px;
  background: var(--color-border-secondary, var(--oa-border2));
}
.bar-fill { height: 100%; border-radius: 99px; background: var(--color-ring-primary, var(--oa-accent)); transition: width 180ms ease; }
.bar-fill.warn { background: var(--color-ring-warning, var(--oa-warn)); }
.bar-fill.danger { background: var(--color-ring-danger, var(--oa-danger)); }
.actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.seg {
  display: inline-flex; align-items: center; gap: 2px; padding: 2px; flex-wrap: wrap;
  border-radius: 9px;
  background: var(--color-background-tertiary, var(--oa-bg3));
  border: 1px solid var(--color-border-secondary, var(--oa-border2));
}
.seg button {
  border: 1px solid transparent; background: transparent;
  color: var(--color-text-secondary, var(--oa-fg2));
  padding: 4px 9px; border-radius: 6.5px; font-size: 11.5px; font-weight: 540;
}
.seg button:hover:not(:disabled) {
  color: var(--color-text-primary, var(--oa-fg));
  border-color: transparent;
}
.seg button.active {
  background: var(--color-background-inverse, var(--oa-inv-bg));
  color: var(--color-text-inverse, var(--oa-inv-fg));
  border-color: transparent;
  box-shadow: var(--shadow-hairline, 0 1px 2px rgba(0,0,0,0.16));
}
button {
  appearance: none; border-radius: 7.5px; padding: 5px 9.5px; font: inherit; font-size: 12px; font-weight: 520;
  border: 1px solid var(--color-border-primary, var(--oa-border));
  background: var(--color-background-primary, var(--oa-bg));
  color: var(--color-text-primary, var(--oa-fg));
  cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
  transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease, opacity 120ms ease;
}
button:hover:not(:disabled) { border-color: var(--color-ring-primary, var(--oa-accent)); }
button:focus-visible, input[type="search"]:focus-visible {
  outline: 2px solid var(--color-ring-primary, var(--oa-accent));
  outline-offset: 2px;
}
button:disabled { opacity: 0.48; cursor: not-allowed; }
button.chip.active {
  background: var(--oa-accent-soft);
  color: var(--color-text-primary, var(--oa-fg));
  border-color: var(--color-ring-primary, var(--oa-accent));
}
button.ghost { border-color: transparent; background: transparent; color: var(--color-text-secondary, var(--oa-fg2)); padding: 4px 8px; }
button.ghost:hover:not(:disabled) { color: var(--color-text-primary, var(--oa-fg)); background: var(--color-background-tertiary, var(--oa-bg3)); }
input[type="search"] {
  width: 100%; padding: 7px 10px; border-radius: 8px; font: inherit; font-size: 12.5px;
  border: 1px solid var(--color-border-primary, var(--oa-border-input));
  background: var(--color-background-primary, var(--oa-bg));
  color: var(--color-text-primary, var(--oa-fg));
  outline: none;
}
input[type="search"]:focus { border-color: var(--color-ring-primary, var(--oa-accent)); }
.list { display: flex; flex-direction: column; gap: 6px; }
.list-item {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  padding: 7.5px 10px; border-radius: 8.5px;
  background: var(--color-background-primary, var(--oa-bg));
  border: 1px solid var(--color-border-secondary, var(--oa-border2));
}
.trunc { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mono { font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace); font-size: 11.5px; }
.note { font-size: 11.5px; color: var(--color-text-secondary, var(--oa-fg2)); }
.note.error {
  color: var(--color-text-danger, var(--oa-danger));
  background: var(--color-background-danger, var(--oa-danger-soft));
  border: 1px solid color-mix(in srgb, var(--color-border-danger, var(--oa-danger)) 35%, transparent);
  padding: 6px 9px; border-radius: 8px;
}
.model-list { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; }
.model-row { display: flex; flex-direction: column; gap: 3px; }
.model-meta { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 11.5px; }
.craft-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.craft-label { font-size: 11.5px; color: var(--color-text-secondary, var(--oa-fg2)); flex-shrink: 0; }
.swatch-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(126px, 1fr)); gap: 7px; }
.swatch-card {
  text-align: left; padding: 8px 9px; border-radius: 9.5px;
  display: flex; flex-direction: column; align-items: stretch; gap: 5px; width: 100%;
  border: 1px solid var(--color-border-secondary, var(--oa-border));
  background: var(--color-background-primary, var(--oa-bg));
}
.swatch-card.selected {
  border-color: var(--color-ring-primary, var(--oa-accent));
  box-shadow: 0 0 0 1px var(--color-ring-primary, var(--oa-accent));
}
.swatch-bar {
  display: flex; height: 20px; width: 100%; border-radius: 5.5px; overflow: hidden;
  border: 1px solid rgba(127,127,127,0.22);
}
.swatch-name {
  font-size: 12px; font-weight: 600; width: 100%;
  display: flex; justify-content: space-between; gap: 4px; align-items: center;
}
.swatch-sub { font-size: 10.5px; color: var(--color-text-secondary, var(--oa-fg2)); width: 100%; }
.dual-dot {
  width: 10px; height: 10px; border-radius: 99px; flex-shrink: 0;
  border: 1px solid rgba(127,127,127,0.35);
}
.specimen {
  position: sticky; top: 6px; z-index: 4; overflow: hidden;
  border-radius: 11px; padding: 11px 13px; display: flex; flex-direction: column; gap: 7px;
  border: 1px solid rgba(127,127,127,0.22);
  box-shadow: var(--shadow-sm, 0 4px 14px rgba(0,0,0,0.14));
  transition: background-color 220ms ease, color 220ms ease, border-color 220ms ease;
}
.specimen-grain {
  position: absolute; inset: 0; pointer-events: none; mix-blend-mode: soft-light;
}
.specimen-content { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 7px; }
.specimen-bubble {
  align-self: flex-end; max-width: 86%; padding: 6px 10.5px; border-radius: 10px; font-size: 12px; line-height: 1.45;
}
.specimen-code {
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11px; padding: 1px 5px; border-radius: 4.5px;
}
.toggle-grid { display: flex; flex-wrap: wrap; gap: 6px; }
.skel {
  height: 14px; border-radius: 6px;
  background: var(--color-border-secondary, var(--oa-border2));
  animation: oa-pulse 1.4s ease-in-out infinite;
}
@keyframes oa-pulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.85; } }
@container (max-width: 420px) {
  .specimen { position: static; }
  .craft-row { flex-direction: column; align-items: stretch; gap: 5px; }
  .craft-row .seg { width: 100%; }
  .craft-row .seg button { flex: 1; justify-content: center; padding: 4px 6px; }
}
@media (max-height: 580px) {
  .specimen { position: static; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
}
`;
