export const STUDIO_CONTROL_STYLES = `
.oasis-sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}

.oasis-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border: 1px solid var(--oasis-b1); background: var(--oasis-s2); color: var(--oasis-fg);
  padding: 5px 13px; border-radius: var(--oasis-r-sm); cursor: pointer;
  font: 500 12px/1.3 var(--oasis-font); min-height: 32px;
  text-decoration: none; box-shadow: var(--oasis-hi-edge);
  white-space: nowrap; overflow-wrap: normal;
  transition: background-color var(--oasis-dur-press) var(--oasis-ease), color var(--oasis-dur-press) var(--oasis-ease), border-color var(--oasis-dur-press) var(--oasis-ease), box-shadow var(--oasis-dur-press) var(--oasis-ease), transform 95ms var(--oasis-ease);
}
.oasis-btn:hover:not(:disabled) { background: var(--oasis-s4); color: var(--oasis-fg); border-color: var(--oasis-b2); }
.oasis-btn:active:not(:disabled) { transform: scale(0.98); }
.oasis-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.oasis-btn[data-active="true"] {
  background: color-mix(in srgb, var(--oasis-accent) 14%, transparent);
  color: var(--oasis-accent);
  border-color: color-mix(in srgb, var(--oasis-accent) 32%, transparent);
}
.oasis-btn.primary {
  background: var(--oasis-accent); color: var(--oasis-accent-fg); border-color: transparent;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 1px 2px rgba(0, 0, 0, 0.12);
}
.oasis-btn.primary:hover:not(:disabled) { background: var(--oasis-accent); border-color: transparent; filter: brightness(1.07); color: var(--oasis-accent-fg); }
.oasis-btn.ok {
  background: color-mix(in srgb, var(--oasis-ok) 14%, transparent);
  color: var(--oasis-ok);
  border-color: color-mix(in srgb, var(--oasis-ok) 38%, transparent);
}
.oasis-btn.danger { background: var(--oasis-s2); color: var(--oasis-err); border-color: color-mix(in srgb, var(--oasis-err) 35%, transparent); }
.oasis-btn.danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--oasis-err) 12%, transparent);
  border-color: color-mix(in srgb, var(--oasis-err) 52%, transparent); color: var(--oasis-err);
}
.oasis-btn.ghost { background: transparent; border-color: transparent; color: var(--oasis-fg2); box-shadow: none; }
.oasis-btn.ghost:hover:not(:disabled) { background: var(--oasis-s2); color: var(--oasis-fg); }
.oasis-btn.sm { padding: 4px 9px; min-height: 28px; font-size: 12px; }

.oasis-seg {
  display: inline-flex; flex-wrap: wrap; padding: 3px; gap: 2px; max-width: 100%;
  background: color-mix(in srgb, var(--oasis-fg) 4.5%, var(--oasis-s0));
  border: 1px solid color-mix(in srgb, var(--oasis-b1) 80%, transparent); border-radius: var(--oasis-r-md);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.06);
}
.oasis-seg button {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  border: 1px solid transparent; background: transparent; color: var(--oasis-fg3);
  padding: 4px 11px; border-radius: var(--oasis-r-sm); cursor: pointer;
  font: 500 12px/1.2 var(--oasis-font); min-height: 26px;
  white-space: nowrap; overflow-wrap: normal;
  transition: background-color var(--oasis-dur-press) var(--oasis-ease), color var(--oasis-dur-press) var(--oasis-ease), border-color var(--oasis-dur-press) var(--oasis-ease), box-shadow var(--oasis-dur-press) var(--oasis-ease), transform 95ms var(--oasis-ease);
}
.oasis-seg button:hover:not(:disabled) { color: var(--oasis-fg); }
.oasis-seg button:active:not(:disabled) { transform: scale(0.98); }
.oasis-seg button[data-active="true"] {
  background: var(--oasis-seg-thumb-bg);
  color: var(--oasis-fg); font-weight: 600;
  border-color: var(--oasis-b1);
  box-shadow: var(--oasis-seg-thumb-shadow);
}

.oasis-pill {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 1.5px 7px; border-radius: 999px;
  font: 500 11px/1.4 var(--oasis-font);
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
  width: 100%; max-width: 100%; min-height: 32px;
  background-color: color-mix(in srgb, var(--oasis-fg) 3%, var(--oasis-s0)); color: var(--oasis-fg);
  border: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-sm);
  padding: 5px 10px; font: 400 12px/1.4 var(--oasis-font); outline: none; min-width: 0;
  transition: border-color var(--oasis-dur-press) var(--oasis-ease), box-shadow var(--oasis-dur-press) var(--oasis-ease), background-color var(--oasis-dur-press) var(--oasis-ease);
}
.oasis-select {
  -webkit-appearance: none !important; -moz-appearance: none !important; appearance: none !important;
  display: inline-block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  padding: 5px 30px 5px 10px; cursor: pointer;
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='rgba(0,0,0,0.48)' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 9px center; background-size: 12px 12px;
}
[data-oasis-scheme="dark"] .oasis-select {
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='rgba(255,255,255,0.56)' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E");
}
.oasis-select::picker-icon { display: none; content: none; }
.oasis-select::-ms-expand { display: none; }
.oasis-select option, .oasis-select optgroup { background: var(--oasis-s3); color: var(--oasis-fg); }
.oasis-select:disabled { opacity: 0.48; cursor: not-allowed; }
.oasis-input:hover:not(:disabled), .oasis-select:hover:not(:disabled), .oasis-textarea:hover:not(:disabled) { border-color: var(--oasis-b2); }
.oasis-input:focus, .oasis-select:focus, .oasis-textarea:focus { border-color: var(--oasis-accent); }
.oasis-input:focus-visible, .oasis-select:focus-visible, .oasis-textarea:focus-visible { border-color: var(--oasis-accent); box-shadow: var(--oasis-focus-ring); }
.oasis-textarea { min-height: 86px; font-family: var(--oasis-mono); font-size: 11px; resize: vertical; }

.oasis-slider { display: grid; grid-template-columns: minmax(58px, auto) minmax(0, 1fr) minmax(44px, auto); align-items: center; gap: 8px; font-size: 12px; }
.oasis-slider input[type="range"] { accent-color: var(--oasis-accent); width: 100%; cursor: pointer; }
`;

export const STUDIO_FOCUS_STYLES = `
.oasis-btn:focus-visible, .oasis-icon-btn:focus-visible, .oasis-seg button:focus-visible,
.oasis-shell[data-flat="1"] .oasis-seg button[data-active="true"]:focus-visible,
.oasis-preset-card:focus-visible, .oasis-color-choices .oasis-preset-card:focus-visible,
.oasis-color-choices .oasis-preset-card[aria-pressed="true"]:focus-visible,
.oasis-quick-combo-chip:focus-visible, .oasis-quick-combo-chip[aria-pressed="true"]:focus-visible,
.oasis-item.interactive:focus-visible,
.oasis-rail-item:focus-visible, .oasis-shell[data-flat="1"] .oasis-rail-item[aria-current]:focus-visible, .oasis-search-clear:focus-visible, .oasis-ver-pill:focus-visible,
.oasis-switch input:focus-visible + .oasis-switch-track,
.oasis-switch-btn:focus-visible .oasis-switch-track,
.oasis-input:focus-visible, .oasis-select:focus-visible, .oasis-textarea:focus-visible,
.oasis-session-summary:focus-visible, .oasis-request-row:focus-visible, .oasis-model:focus-visible,
.oasis-heat-cell:focus-visible, .oasis-card.oasis-activity .oasis-heat-cell:focus-visible,
.oasis-market-tile:focus-visible, .oasis-market-tile[data-pin]:focus-visible,
.oasis-scene-picker button[data-scene]:focus-visible,
.oasis-scene-picker button[data-scene]:enabled:focus-visible,
.oasis-scene-picker button[data-scene][aria-pressed="true"]:focus-visible,
.oasis-piano-toggle:focus-visible,
.oasis-compare-start:focus-visible, .oasis-plot-grid [role="slider"]:focus-visible,
.oasis-stage-keys button:focus-visible, .oasis-custom-css summary:focus-visible,
.oasis-stage-options summary:focus-visible, .oasis-export summary:focus-visible {
  outline: none; box-shadow: var(--oasis-focus-ring); border-color: var(--oasis-accent);
}
.oasis-heat-cell:focus-visible, .oasis-model:focus-visible, .oasis-stage-keys button:focus-visible {
  position: relative; z-index: 2;
}
.oasis-switch-btn:focus-visible { outline: none; box-shadow: none; }
`;
