export const MCP_APP_BASE_CSS = `
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  background: var(--color-background-primary, #111318);
  color: var(--color-text-primary, #e6eaf2);
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", sans-serif);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.shell { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.pane-shell { padding: 14px 16px 24px; display: flex; flex-direction: column; gap: 14px; max-width: 960px; margin: 0 auto; }
.card {
  border: 1px solid var(--color-border-primary, rgba(130,145,170,0.22));
  background: var(--color-background-secondary, rgba(130,145,170,0.06));
  border-radius: 12px;
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.row-start { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.title { font-weight: 600; font-size: 14px; letter-spacing: -0.01em; display: flex; align-items: center; gap: 8px; }
.sec-title { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-text-secondary, #8d97a8); }
.dot { width: 8px; height: 8px; border-radius: 99px; background: var(--color-ring-primary, #38a89d); flex-shrink: 0; }
.dot.warn { background: var(--color-ring-warning, #e0a347); }
.dot.err { background: var(--color-ring-danger, #e05d6f); }
.dot.idle { background: var(--color-text-tertiary, #6c7686); opacity: 0.55; }
.pill {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 2px 8px; border-radius: 99px; font-size: 11px; font-weight: 500;
  border: 1px solid var(--color-border-secondary, rgba(130,145,170,0.22));
  color: var(--color-text-secondary, #9aa4b4);
  background: var(--color-background-primary, transparent);
}
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 8px; }
.metric {
  padding: 9px 10px; border-radius: 9px;
  background: var(--color-background-primary, rgba(255,255,255,0.02));
  border: 1px solid var(--color-border-secondary, rgba(130,145,170,0.16));
  display: flex; flex-direction: column; gap: 2px;
}
.metric-label { font-size: 11px; color: var(--color-text-secondary, #8d97a8); }
.metric-val { font-size: 16px; font-weight: 650; font-variant-numeric: tabular-nums; letter-spacing: -0.015em; }
.bar-track {
  height: 5px; width: 100%; border-radius: 99px; overflow: hidden; margin-top: 5px;
  background: var(--color-border-secondary, rgba(130,145,170,0.18));
}
.bar-fill { height: 100%; border-radius: 99px; background: var(--color-ring-primary, #38a89d); transition: width 180ms ease; }
.bar-fill.warn { background: var(--color-ring-warning, #e0a347); }
.bar-fill.danger { background: var(--color-ring-danger, #e05d6f); }
.actions { display: flex; flex-wrap: wrap; gap: 6px; }
button {
  appearance: none; border-radius: 7px; padding: 5px 10px; font: inherit; font-size: 12px; font-weight: 500;
  border: 1px solid var(--color-border-primary, rgba(130,145,170,0.28));
  background: var(--color-background-primary, transparent);
  color: var(--color-text-primary, inherit);
  cursor: pointer; transition: border-color 120ms ease, background-color 120ms ease, opacity 120ms ease;
}
button:hover:not(:disabled) { border-color: var(--color-ring-primary, #38a89d); }
button:disabled { opacity: 0.45; cursor: not-allowed; }
button.active {
  background: var(--color-ring-primary, #38a89d);
  color: var(--color-text-inverse, #ffffff);
  border-color: transparent;
}
button.ghost { border-color: transparent; background: transparent; color: var(--color-text-secondary, #8d97a8); padding: 4px 8px; }
button.ghost:hover:not(:disabled) { color: var(--color-text-primary, inherit); background: var(--color-background-secondary, rgba(130,145,170,0.08)); }
input[type="search"] {
  width: 100%; padding: 7px 10px; border-radius: 8px; font: inherit; font-size: 12.5px;
  border: 1px solid var(--color-border-primary, rgba(130,145,170,0.28));
  background: var(--color-background-primary, transparent);
  color: var(--color-text-primary, inherit);
  outline: none;
}
input[type="search"]:focus { border-color: var(--color-ring-primary, #38a89d); }
.list { display: flex; flex-direction: column; gap: 6px; }
.list-item {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 10px; border-radius: 8px;
  background: var(--color-background-primary, rgba(255,255,255,0.02));
  border: 1px solid var(--color-border-secondary, rgba(130,145,170,0.16));
}
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11.5px; }
.note { font-size: 11.5px; color: var(--color-text-secondary, #8d97a8); }
.swatch-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 8px; }
.swatch-card {
  text-align: left; padding: 9px 10px; border-radius: 10px;
  display: flex; flex-direction: column; gap: 6px;
  border: 1px solid var(--color-border-secondary, rgba(130,145,170,0.2));
  background: var(--color-background-primary, rgba(255,255,255,0.02));
}
.swatch-card.selected {
  border-color: var(--color-ring-primary, #38a89d);
  box-shadow: 0 0 0 1px var(--color-ring-primary, #38a89d);
}
.swatch-bar {
  display: flex; height: 22px; border-radius: 6px; overflow: hidden;
  border: 1px solid rgba(127,127,127,0.22);
}
.swatch-seg { flex: 1; }
.swatch-name { font-size: 12.5px; font-weight: 600; display: flex; justify-content: space-between; gap: 4px; align-items: baseline; }
.swatch-sub { font-size: 11px; color: var(--color-text-secondary, #8d97a8); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.specimen {
  border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;
  border: 1px solid rgba(127,127,127,0.22); transition: background-color 220ms ease, color 220ms ease;
}
.specimen-bubble {
  align-self: flex-end; max-width: 82%; padding: 6px 11px; border-radius: 10px; font-size: 12px;
}
.toggle-grid { display: flex; flex-wrap: wrap; gap: 6px; }
`;
