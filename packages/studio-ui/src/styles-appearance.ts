export const APPEARANCE_STYLES = `
.oasis-theme-grid, .oasis-theme-browser, .oasis-tuning { display: grid; align-content: start; gap: 12px; grid-template-columns: minmax(0,1fr); }
.oasis-theme-choices { display: contents; }
.oasis-appearance .oasis-switch { font-size: 12px; min-height: 30px; }
.oasis-appearance .oasis-switch > span:last-child { overflow-wrap: break-word; text-wrap: pretty; }
.oasis-appearance .oasis-switch-track { flex: none; }
.oasis-preview-hint {
  display: inline-flex; align-items: center; gap: 6px; align-self: flex-start;
  padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 500;
  color: var(--oasis-fg3); background: var(--oasis-s0); border: 1px solid var(--oasis-b1);
}
.oasis-preview-hint .oasis-led { color: var(--oasis-fg3); opacity: .7; }
.oasis-quick-combos { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.oasis-quick-combos-label { font-size: 11px; font-weight: 500; color: var(--oasis-fg3); margin-inline-end: 2px; }
.oasis-quick-combo-chip {
  appearance: none; display: inline-flex; align-items: center; gap: 5px;
  padding: 4px 10px; border-radius: 999px; font: 500 11.5px/1.3 var(--oasis-font);
  border: 1px solid var(--oasis-b1); background: var(--oasis-s0); color: var(--oasis-fg2);
  cursor: pointer; transition: border-color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease);
}
.oasis-quick-combo-chip:hover { border-color: var(--oasis-b2); color: var(--oasis-fg); background: var(--oasis-s2); }
.oasis-quick-combo-chip[aria-pressed="true"] {
  border-color: var(--oasis-accent); background: var(--oasis-accent-soft); color: var(--oasis-accent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--oasis-accent) 24%, transparent);
}
.oasis-tuning { border-top: 1px solid var(--oasis-b1); padding-top: 12px; }
.oasis-workbench {
  margin: 0; display: grid; grid-template-columns: 24% minmax(0,1fr);
  border: 1px solid; border-radius: var(--oasis-r-xl); overflow: hidden;
  align-content: stretch; box-shadow: var(--oasis-card-shadow, 0 6px 20px -12px rgba(0,0,0,.16));
}
.oasis-preview-rail {
  border-right: 1px solid var(--preview-line); padding: 12px 11px 14px;
  display: flex; flex-direction: column; gap: 10px;
}
.oasis-preview-chrome { display: flex; align-items: center; gap: 4.5px; padding: 0 2px 2px; }
.oasis-preview-chrome i { width: 6px; height: 6px; border-radius: 50%; background: var(--preview-muted); opacity: .28; }
.oasis-preview-rail > span { display: flex; align-items: center; gap: 6px; font-size: 13.5px; font-weight: 600; letter-spacing: -.02em; }
.oasis-preview-nav { display: flex; flex-direction: column; gap: 4px; padding-top: 8px; border-top: 1px solid var(--preview-line); }
.oasis-preview-active, .oasis-preview-slot {
  display: flex; align-items: center; gap: 7px; padding: 6px 8px; border-radius: 7px;
}
.oasis-preview-active { border: 0; }
.oasis-preview-active b, .oasis-preview-slot b { width: 5px; height: 5px; border-radius: 50%; flex: none; }
.oasis-preview-active i { display: block; width: 62%; height: 4px; border-radius: 2px; opacity: .78; }
.oasis-preview-slot i { display: block; width: 52%; height: 3.5px; border-radius: 2px; background: var(--preview-line); }
.oasis-preview-slot:nth-child(3) i { width: 66%; }
.oasis-preview-slot:nth-child(4) i { width: 42%; }
.oasis-preview-meter { margin-top: auto; padding-top: 8px; border-top: 1px solid var(--preview-line); }
.oasis-preview-meter > span { display: block; height: 3px; border-radius: 999px; overflow: hidden; }
.oasis-preview-meter i { display: block; height: 100%; border-radius: 999px; }
.oasis-workbench figcaption { padding: 16px; display: grid; align-content: space-between; grid-template-columns: minmax(0,1fr); }
.oasis-preview-head { display: flex; align-items: center; justify-content: space-between; gap: 6px;
  flex-wrap: wrap; color: var(--preview-muted); font-size: 11px; }
.oasis-preview-badge { padding: 2px 9px; border-radius: 999px; border: 0; font-family: var(--oasis-mono); font-size: 11px; }
.oasis-preview-thread { width: 100%; margin: 18px auto; max-width: 500px; display: grid; grid-template-columns: minmax(0,1fr); gap: 12px; overflow-wrap: break-word; }
.oasis-preview-thread > span { justify-self: end; font-weight: 500; padding: 6px 14px; border-radius: 14px 14px 4px 14px; border: 1px solid; }
.oasis-preview-thread > .oasis-mono { font-size: 11px; }
.oasis-specimen { display: grid; grid-template-columns: minmax(0,1fr); gap: 5px; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.oasis-specimen > span { font-size: 11px; }
.oasis-specimen code { padding: 7px 9px; border: 1px solid; border-radius: var(--oasis-r-md); font: 400 11.5px/1.55 var(--oasis-mono); font-feature-settings: var(--oasis-code-features); font-variant-ligatures: var(--oasis-code-ligatures); }
.oasis-preview-diff { display: flex; gap: 8px; margin-top: 5px; padding-top: 4px; border-top: 1px solid var(--preview-line); font-size: 10.5px; }
.oasis-preview-diff span { padding: 0 5px; border-radius: 3px; }
.oasis-preview-glass {
  display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 999px;
  font-size: 10.5px; border: 1px solid var(--preview-line); align-self: flex-start;
}
.oasis-preview-desc { font-size: 11px; color: var(--preview-muted); line-height: 1.4; margin: 2px 0 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.oasis-preview-composer { width: 100%; margin-inline: auto; max-width: 500px; display: flex; align-items: center; padding: 7px 8px 7px 12px; gap: 10px;
  font-size: 11px; border: 1px solid; border-radius: 999px; }
.oasis-elevations { display: flex; width: 94px; height: 17px; border-radius: 5px; overflow: hidden; border: 1px solid; }
.oasis-elevations i { flex: 1; }
.oasis-preview-composer > span:last-child { display: grid; place-items: center; width: 25px; height: 25px; margin-left: auto;
  font: 600 15px/1 var(--oasis-font); border-radius: 50%; flex-shrink: 0; }
.oasis-compare-start {
  display: inline-flex; align-items: center; gap: 5px; font: 500 12px/1.3 var(--oasis-font); border-radius: 7px;
  padding: 4px 8px; border: 1px solid var(--preview-line); background: transparent; color: inherit; cursor: pointer;
}
.oasis-compare-start:hover { background: var(--preview-line); }
.oasis-compare-start:disabled { cursor: wait; }
.oasis-appearance[data-comparing="true"] .oasis-switch { cursor: default; opacity: .65; }
.oasis-comparison {
  display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); background: var(--oasis-s1);
  border: 1px solid var(--oasis-b2); border-radius: var(--oasis-r-lg); overflow: hidden;
  box-shadow: 0 6px 20px -12px rgba(0,0,0,.25);
}
.oasis-compare-card {
  margin: 0; padding: 14px; display: grid; gap: 8px; grid-template-columns: minmax(0,1fr);
  grid-template-rows: auto 1fr auto auto auto; container: compare-card / inline-size;
}
.oasis-compare-card:first-child { border-inline-end: 1px solid var(--oasis-b2); }
.oasis-compare-card figcaption { display: grid; grid-template-columns: minmax(0,1fr); gap: 3px; }
.oasis-compare-card figcaption > span { font-size: 11px; color: var(--preview-muted); overflow-wrap: break-word; }
.oasis-compare-card strong { font-size: 15px; font-weight: 600; letter-spacing: -.02em; }
.oasis-compare-card .oasis-elevations { width: 100%; height: 20px; }
.oasis-compare-accent { font-size: 11px; text-align: center; padding: 5px; border-radius: 5px; }
.oasis-compare-actions {
  grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between;
  gap: 4px; padding: 6px; border-top: 1px solid var(--oasis-b1);
}
.oasis-compare-actions .primary { min-width: 0; }
@container compare-card (max-width: 128px) {
  .oasis-specimen code { padding: 4px; font-size: 10.5px; }
  .oasis-specimen { font-size: 11px; gap: 3px; }
  .oasis-compare-card strong { font-size: 12px; }
}
@container content (max-width: 480px) {
  .oasis-compare-card { padding: 8px; gap: 5px; }
  .oasis-compare-card .oasis-elevations { height: 13px; }
  .oasis-compare-accent { padding: 3px; }
  .oasis-compare-actions { padding: 4px; }
}
.oasis-theme-browser-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.oasis-theme-browser .oasis-seg { justify-self: start; }
.oasis-preset-search { flex: 1 1 130px; max-width: 210px; min-height: 30px; font-size: 12px; }
.oasis-craft-drawer { border-top: 1px solid var(--oasis-b1); padding-top: 10px; }
.oasis-craft-toggle {
  width: 100%; border: 0; background: transparent; padding: 4px 6px; margin: -4px -6px; border-radius: var(--oasis-r-sm); font: inherit;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 12px; font-weight: 500; color: var(--oasis-fg2); user-select: none; cursor: pointer;
}
.oasis-craft-toggle:hover { color: var(--oasis-fg); }
.oasis-craft-drawer[data-open="true"] .oasis-craft-toggle { color: var(--oasis-fg); }
.oasis-craft-body { display: grid; gap: 12px; padding-top: 12px; }
.oasis-craft-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.oasis-craft-row > span { font-size: 12px; color: var(--oasis-fg2); }
.oasis-craft-share { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.oasis-craft-share .oasis-input { flex: 1 1 140px; min-height: 28px; font-size: 11px; }
.oasis-seg-count { font-size: 11px; opacity: .8; }
.oasis-color-choices { grid-template-columns: repeat(4, minmax(0,1fr)); gap: 8px; }
.oasis-preset-group-label {
  grid-column: 1 / -1; display: flex; align-items: center; gap: 6px;
  font-size: 11px; font-weight: 500; color: var(--oasis-fg3); padding-top: 4px;
}
.oasis-preset-group-label:first-child { padding-top: 0; }
.oasis-preset-group-label::after { content: ""; flex: 1; height: 1px; background: var(--oasis-b1); }
.oasis-color-choices .oasis-palette-chip {
  width: 100%; aspect-ratio: 2.4; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--oasis-b1) 80%, transparent);
}
.oasis-color-choices .oasis-preset-card {
  position: relative; min-width: 0; gap: 6px; padding: 7px; font: 500 12px/1.3 var(--oasis-font);
  border-radius: 11px; background: color-mix(in srgb, var(--oasis-fg) 1.6%, var(--oasis-s0));
  transition: transform 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-color-choices .oasis-preset-card:hover {
  transform: translateY(-1px); border-color: var(--oasis-b2); background: var(--oasis-s2);
  box-shadow: 0 3px 10px -5px rgba(0, 0, 0, 0.14);
}
.oasis-color-choices .oasis-preset-card[aria-pressed="true"] {
  border-color: var(--oasis-accent); background: var(--oasis-accent-soft); color: var(--oasis-accent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--oasis-accent) 28%, transparent);
}
.oasis-preset-label { margin: auto 0; width: 100%; text-align: center; overflow-wrap: break-word; text-wrap: balance; }
.oasis-appearance .oasis-theme-sliders { gap: 14px 18px; grid-template-columns: repeat(2,minmax(0,1fr)); }
.oasis-theme-sliders .oasis-slider {
  grid-template-columns: minmax(0,1fr) auto; gap: 6px; font-size: 12px; overflow-wrap: break-word;
}
.oasis-theme-sliders .oasis-mono { color: var(--oasis-fg2); font-size: 11px; }
.oasis-theme-sliders input[type="range"] { grid-area: 2 / 1 / 3 / -1; min-width: 0; margin: 4px 0; }
@container content (max-width: 420px) {
  .oasis-appearance .oasis-theme-sliders { grid-template-columns: minmax(0,1fr); }
  .oasis-craft-row .oasis-seg { width: 100%; display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); }
  .oasis-craft-row .oasis-seg button { padding-inline: 6px; overflow: hidden; text-overflow: ellipsis; }
}
@container content (min-width: 780px) {
  .oasis-theme-grid {
    grid-template-columns: minmax(0, .95fr) minmax(0, 1.05fr); gap: 16px 22px;
    grid-template-rows: auto 1fr; align-items: start;
  }
  .oasis-theme-browser { grid-column: 2; grid-row: 1 / 3; }
  .oasis-workbench { grid-template-columns: 22% minmax(0, 1fr); }
  .oasis-preview-rail { display: flex; }
}
@container content (min-width: 1030px) {
  .oasis-workbench { grid-template-columns: 25% minmax(0, 1fr); }
  .oasis-preview-rail { display: flex; }
}
@container content (min-width: 780px) and (max-width: 915px) {
  .oasis-color-choices { grid-template-columns: repeat(3,minmax(0,1fr)); }
}
@container content (min-width: 621px) and (max-width: 779px) {
  .oasis-color-choices { grid-template-columns: repeat(5,minmax(0,1fr)); }
}
@container content (max-width: 480px) {
  .oasis-color-choices { grid-template-columns: repeat(3, minmax(0,1fr)); gap: 6px; }
  .oasis-preset-search { max-width: none; flex-basis: 100%; }
  .oasis-theme-browser .oasis-seg { justify-self: stretch; }
  .oasis-theme-browser .oasis-seg button { flex: 1; gap: 4px; padding-inline: 5px; min-width: 0; white-space: nowrap; overflow-wrap: normal; }
}
@container content (max-width: 325px) {
  .oasis-color-choices { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .oasis-compare-start, .oasis-preview-badge { padding-inline: 5px; }
  .oasis-preview-badge { font-size: 11px; }
  .oasis-preview-composer { gap: 6px; }
  .oasis-elevations { width: 70px; }
  .oasis-seg-count { display: none; }
}
.oasis-custom-css summary {
  list-style: none; display: flex; align-items: center; gap: 8px;
  font-weight: 500; color: var(--oasis-fg); user-select: none;
  transition: color 140ms var(--oasis-ease);
}
.oasis-custom-css summary::-webkit-details-marker { display: none; }
.oasis-custom-css summary::after {
  content: ""; width: 6px; height: 6px; margin-inline-start: auto; margin-right: 2px; flex-shrink: 0;
  border: solid currentColor; border-width: 0 1.5px 1.5px 0;
  transform: translateY(-1px) rotate(45deg); opacity: .65;
  transition: transform 140ms var(--oasis-ease), opacity 140ms var(--oasis-ease);
}
.oasis-custom-css summary:hover { color: var(--oasis-accent); }
.oasis-custom-css[open] summary::after { transform: translateY(2px) rotate(225deg); opacity: 1; }
.oasis-custom-css summary .oasis-pill { margin-inline-start: 4px; }
.oasis-css-editor { display: grid; gap: 10px; }
.oasis-css-fields { display: grid; gap: 8px; grid-template-columns: repeat(2, minmax(0,1fr)); }
.oasis-css-editor .oasis-textarea { font: 400 12px/1.65 var(--oasis-mono); padding: 12px; tab-size: 2; resize: vertical; }
.oasis-css-editor [aria-invalid="true"] { border-color: var(--oasis-err); }
@container content (max-width: 620px) {
  .oasis-workbench { grid-template-columns: minmax(0,1fr); }
  .oasis-preview-rail { display: none; }
  .oasis-workbench figcaption { padding: 10px; }
  .oasis-preview-thread { margin: 10px auto; gap: 8px; }
  .oasis-preview-thread code { font-size: 11px; padding: 6px 8px; }
}
@media (min-height: 640px) {
  @container content (max-width: 620px) {
    .oasis-theme-choices { display: grid; gap: 12px; grid-template-columns: minmax(0,1fr); }
    .oasis-appearance[data-comparing="true"] .oasis-theme-choices { display: contents; }
    .oasis-workbench, .oasis-comparison {
      position: sticky; top: var(--oasis-head-inset); z-index: 2;
      box-shadow: 0 10px 24px -10px rgba(0, 0, 0, 0.28), 0 1px 0 var(--oasis-b1);
    }
    [data-oasis-scheme="dark"] .oasis-workbench,
    [data-oasis-scheme="dark"] .oasis-comparison {
      box-shadow: 0 12px 28px -8px rgba(0, 0, 0, 0.56), 0 1px 0 var(--oasis-b2);
    }
    .oasis-workbench figcaption { padding: 8px 10px; }
    .oasis-compare-card { padding: 7px 8px; gap: 4px; }
    .oasis-compare-actions { padding: 4px 6px; }
    .oasis-theme-browser :is(button, input), .oasis-tuning :is(button, input) {
      scroll-margin-top: calc(var(--oasis-head-inset) + 340px);
    }
    .oasis-preview-thread { margin: 6px auto; gap: 6px; }
    .oasis-preview-desc { display: none; }
    .oasis-preview-composer { padding: 4px 6px; }
  }
}
@container content (max-width: 390px) {
  .oasis-css-fields { grid-template-columns: 1fr; }
  .oasis-preview-diff { gap: 3px; }
  .oasis-color-choices .oasis-preset-card { padding: 5px; font-size: 11px; }
}
.oasis-typo-banner {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
  padding: 9px 12px; border-radius: var(--oasis-r-md);
  border: 1px solid color-mix(in srgb, var(--oasis-accent) 30%, var(--oasis-b1));
  background: color-mix(in srgb, var(--oasis-accent) 7%, var(--oasis-s0));
}
.oasis-typo-banner strong { font-size: 12px; font-weight: 600; color: var(--oasis-fg); }
.oasis-typo-presets { display: flex; flex-wrap: wrap; gap: 6px; }
.oasis-typo-presets button { display: inline-flex; align-items: center; gap: 5px; }
.oasis-font-dot { width: 5px; height: 5px; border-radius: 50%; flex: none; background: var(--oasis-ok); }
.oasis-font-dot[data-ready="false"] { background: var(--oasis-warn); opacity: .82; }
.oasis-typo-presets button[data-active="true"] {
  border-color: var(--oasis-accent); background: var(--oasis-accent-soft); color: var(--oasis-accent);
}
.oasis-typo-fields { display: grid; gap: 8px 12px; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); }
.oasis-typo-toggles { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; }
.oasis-typo-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.oasis-typo-chips .oasis-pill { cursor: pointer; font-family: var(--oasis-mono); font-size: 11px; transition: border-color 120ms, background-color 120ms, color 120ms; }
.oasis-typo-chips .oasis-pill:hover { border-color: var(--oasis-b2); color: var(--oasis-fg); background: var(--oasis-s2); }
.oasis-typo-chips .oasis-pill:focus-visible { outline: 2px solid var(--oasis-accent); outline-offset: 2px; }
.oasis-typo-chips .oasis-pill[data-active="true"] {
  border-color: var(--oasis-accent); background: var(--oasis-accent-soft); color: var(--oasis-accent);
}
.oasis-typo-prose-specimen {
  padding: 9px 12px; border-radius: var(--oasis-r-md);
  border: 1px solid var(--oasis-b1); background: var(--oasis-s0);
  color: var(--oasis-fg); font-size: 13px; line-height: 1.68;
  text-autospace: normal; text-spacing-trim: normal;
}
.oasis-typo-prose-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 5px; padding-bottom: 4px; }
.oasis-typo-prose-title { font-size: 13.5px; font-weight: 600; letter-spacing: -.018em; }
.oasis-typo-prose-thought { font-size: 11.5px; color: var(--oasis-fg2); }
.oasis-typo-missing {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 7px 10px; border-radius: var(--oasis-r-sm); font-size: 11.5px; color: var(--oasis-fg2);
  border: 1px solid color-mix(in srgb, var(--oasis-warn) 34%, var(--oasis-b1));
  background: color-mix(in srgb, var(--oasis-warn) 8%, var(--oasis-s0));
}
.oasis-typo-missing code { font-size: 11px; padding: 2px 6px; border-radius: 4px; background: var(--oasis-s1); color: var(--oasis-fg); user-select: all; }
.oasis-typo-prose-specimen code {
  padding: .08em .32em; margin-inline: .08em; border-radius: 4.5px; font-size: .85em;
  background: color-mix(in srgb, var(--oasis-fg) 6%, transparent);
}
.oasis-typo-specimen {
  margin: 0; padding: 10px 12px; border-radius: var(--oasis-r-md);
  border: 1px solid var(--oasis-b1); background: var(--oasis-s0);
  color: var(--oasis-fg); font-size: 12.5px; line-height: 1.65; letter-spacing: 0; overflow-x: auto;
}
.oasis-typo-cm { color: var(--oasis-syn-comment, #70849c); }
.oasis-typo-kw { color: var(--oasis-syn-keyword, #c084fc); font-weight: 500; }
.oasis-typo-fn { color: var(--oasis-syn-fn, #22d3ee); }
.oasis-typo-str { color: var(--oasis-syn-string, #6ee7b7); }
.oasis-typo-num { color: var(--oasis-syn-number, #ffb454); }
[data-oasis-scheme="light"] .oasis-typo-cm { color: var(--oasis-syn-comment, #64748b); }
[data-oasis-scheme="light"] .oasis-typo-kw { color: var(--oasis-syn-keyword, #7c3aed); }
[data-oasis-scheme="light"] .oasis-typo-fn { color: var(--oasis-syn-fn, #0e7490); }
[data-oasis-scheme="light"] .oasis-typo-str { color: var(--oasis-syn-string, #059669); }
[data-oasis-scheme="light"] .oasis-typo-num { color: var(--oasis-syn-number, #b45309); }
`;
