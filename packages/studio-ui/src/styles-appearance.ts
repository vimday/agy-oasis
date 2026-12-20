export const APPEARANCE_STYLES = `
.oasis-workbench {
  margin: 0; display: grid; grid-template-columns: 24% minmax(0,1fr);
  border: 1px solid; border-radius: var(--oasis-r-lg); overflow: hidden;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 8px 24px -10px rgba(0,0,0,.22);
  transition: background-color 180ms var(--oasis-ease), color 180ms var(--oasis-ease), border-color 180ms var(--oasis-ease);
}
.oasis-preview-rail { border-right: 1px solid var(--preview-line); padding: 14px 14px 18px; transition: background-color 180ms var(--oasis-ease); }
.oasis-preview-dots { display: flex; align-items: center; gap: 5px; margin-bottom: 12px; }
.oasis-preview-dots i { display: block; width: 7px; height: 7px; border-radius: 50%; opacity: .82; }
.oasis-preview-rail > span { display: flex; align-items: center; gap: 7px; font-size: 15px; font-weight: 600; }
.oasis-preview-active { padding: 7px 10px; border-radius: 7px; margin: 14px 0; font-weight: 550; border: 1px solid; }
.oasis-preview-rail > i { display: block; width: 58%; margin: 12px 9px; border-radius: 3px; height: 5px; background: var(--preview-line); }
.oasis-preview-rail > i:nth-last-child(2) { width: 75%; }
.oasis-preview-rail > i:last-child { width: 39%; }
.oasis-workbench figcaption { padding: 16px clamp(12px, 3cqi, 36px) 20px; }
.oasis-preview-head { display: flex; align-items: center; justify-content: space-between; gap: 6px;
  flex-wrap: wrap; color: var(--preview-muted); font-size: 11px; }
.oasis-preview-badge { padding: 2px 8px; border-radius: 999px; border: 1px solid; font-family: var(--oasis-mono); font-size: 10.5px; }
.oasis-preview-thread { margin: 18px auto; max-width: 500px; display: grid; gap: 12px; }
.oasis-preview-thread > span { justify-self: end; font-weight: 560; padding: 5px 14px; border-radius: 14px 14px 3px 14px; border: 1px solid; }
.oasis-preview-thread > div { display: flex; align-items: center; gap: 8px; }
.oasis-preview-thread code { padding: 9px 12px; border: 1px solid; border-radius: 8px; font: 12px/1.5 var(--oasis-mono); }
.oasis-preview-composer { margin: auto; max-width: 500px; display: flex; align-items: center; padding: 7px 8px 7px 12px; gap: 10px;
  font-size: 11px; border: 1px solid; border-radius: 12px; }
.oasis-elevations { display: flex; width: 94px; height: 17px; border-radius: 5px; overflow: hidden; border: 1px solid; }
.oasis-elevations i { flex: 1; }
.oasis-preview-composer > span:last-child { display: grid; place-items: center; width: 25px; height: 25px; margin-left: auto;
  font: 600 15px/1 var(--oasis-font); border-radius: 50%; flex-shrink: 0; }
.oasis-preset-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.oasis-seg-count { font-size: 10.5px; font-variant-numeric: tabular-nums; opacity: .72; }
.oasis-color-choices { grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 9px; }
.oasis-color-choices .oasis-palette-chip { width: 100%; height: clamp(44px,6.5cqi,58px); border-radius: 6px; border: 1px solid rgba(128,128,128,.18); }
.oasis-color-choices .oasis-preset-card {
  gap: 7px; padding: 7px; font-size: 12px; border-radius: var(--oasis-r-md);
  transition: transform 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease);
}
.oasis-color-choices .oasis-preset-card:hover { transform: translateY(-1px); border-color: var(--oasis-b2); }
.oasis-color-choices .oasis-preset-card[aria-pressed="true"] {
  border-color: var(--oasis-accent);
  box-shadow: 0 0 0 1px var(--oasis-accent), 0 6px 16px -8px color-mix(in srgb, var(--oasis-accent) 45%, transparent);
}
.oasis-preset-label { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 6px; padding: 0 2px; min-width: 0; }
.oasis-preset-meta { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; }
.oasis-preset-mode {
  display: inline-grid; place-items: center; min-width: 15px; height: 15px; padding: 0 3px;
  border-radius: 4px; font: 600 9.5px/1 var(--oasis-mono); letter-spacing: .02em;
  color: var(--oasis-fg3); background: var(--oasis-s2); border: 1px solid var(--oasis-b1);
}
.oasis-preset-card[data-mode="light"] .oasis-preset-mode { color: var(--oasis-warn); }
.oasis-preset-card[data-mode="dark"] .oasis-preset-mode { color: var(--oasis-fg2); }
.oasis-preset-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; box-shadow: 0 0 0 1px rgba(128,128,128,.25); }
.oasis-color-choices .oasis-preset-card[aria-pressed="true"] .oasis-preset-label > span { font-weight: 650; color: var(--oasis-accent); }
.oasis-custom-css summary .oasis-pill { margin-inline-start: 10px; }
.oasis-css-editor { display: grid; gap: 10px; }
.oasis-css-fields { display: grid; gap: 8px; grid-template-columns: repeat(2, minmax(0,1fr)); }
.oasis-css-editor .oasis-textarea { font: 12px/1.65 var(--oasis-mono); padding: 12px; tab-size: 2; resize: vertical; }
.oasis-css-editor [aria-invalid="true"] { border-color: var(--oasis-err); }
@container content (max-width: 620px) {
  .oasis-workbench { grid-template-columns: minmax(0,1fr); }
  .oasis-preview-rail { display: none; }
  .oasis-workbench figcaption { padding: 10px; }
  .oasis-preview-thread { margin: 11px auto; gap: 8px; }
  .oasis-preview-thread code { font-size: 11px; padding: 6px 8px; }
}
@container content (max-width: 390px) {
  .oasis-css-fields { grid-template-columns: 1fr; }
  .oasis-preview-thread svg { width: 20px; }
  .oasis-color-choices .oasis-preset-card { padding: 5px; font-size: 11px; }
}
`;
