export const V24_STYLES = `
.oasis-burn-eta {
  display: inline-flex; align-items: center; gap: 5px;
  padding-left: 10.5px; font-size: 11px; line-height: 1.3;
  color: var(--oasis-fg3);
}
.oasis-burn-eta[data-warn="true"] { color: var(--oasis-warn); font-weight: 500; }

.oasis-advisor-banner {
  display: flex; align-items: center; gap: 9px; flex-wrap: wrap;
  padding: 9px 13px; border-radius: var(--oasis-r-lg);
  background: color-mix(in srgb, var(--oasis-warn) 7%, var(--oasis-s1));
  border: 1px solid color-mix(in srgb, var(--oasis-warn) 26%, var(--oasis-b1));
  box-shadow: var(--oasis-hi-edge);
  font-size: 12px; color: var(--oasis-fg);
}
.oasis-advisor-banner[data-severity="critical"] {
  background: color-mix(in srgb, var(--oasis-err) 8%, var(--oasis-s1));
  border-color: color-mix(in srgb, var(--oasis-err) 28%, var(--oasis-b1));
}
.oasis-advisor-dot {
  width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0;
  background: var(--oasis-warn);
}
.oasis-advisor-banner[data-severity="critical"] .oasis-advisor-dot { background: var(--oasis-err); }
.oasis-advisor-message { flex: 1 1 min(220px, 85%); text-wrap: pretty; color: var(--oasis-fg2); }
.oasis-advisor-banner .oasis-advisor-actions { margin-inline-start: auto; gap: 8px; }
.oasis-advisor-target { display: block; font-weight: 600; font-size: 12.5px; color: var(--oasis-fg); }
.oasis-advisor-banner .oasis-btn[data-action="/compact"] { font-family: var(--oasis-mono); }
.oasis-advisor-cmd {
  flex-shrink: 0; padding: 1.5px 6px; border-radius: 5px;
  background: color-mix(in srgb, var(--oasis-fg) 6%, transparent);
  border: 1px solid var(--oasis-b1);
  font: 500 11px/1.3 var(--oasis-mono); color: var(--oasis-fg2);
}

.oasis-efficiency-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
  gap: 14px; align-items: stretch;
}
.oasis-advisor-card > p.oasis-muted { margin: -6px 0 2px; font-size: 11.5px; }
.oasis-advisor-list, .oasis-top-list { display: flex; flex-direction: column; gap: 0; }
.oasis-advisor-row, .oasis-top-row {
  display: flex; width: 100%; border: 0; border-top: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-sm);
  background: transparent;
  color: inherit; font: inherit; text-align: left; cursor: pointer;
  transition: background-color 140ms var(--oasis-ease);
}
.oasis-advisor-row:first-child, .oasis-top-row:first-child { border-top: 0; }
.oasis-advisor-row { align-items: center; justify-content: space-between; gap: 10px; padding: 7px 8px; cursor: default; }
.oasis-advisor-row[data-severity="critical"] { box-shadow: inset 2px 0 0 var(--oasis-err); padding-left: 11px; }
.oasis-advisor-row:hover, .oasis-top-row:hover { background: color-mix(in srgb, var(--oasis-fg) 4.5%, transparent); }
.oasis-advisor-main { display: flex; flex: 1; min-width: 0; border: 0; padding: 2px 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.oasis-advisor-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.oasis-advisor-card { container: advisor / inline-size; }
@container advisor (max-width: 345px) {
  .oasis-advisor-row { flex-direction: column; align-items: stretch; padding: 10px 0; gap: 6px; }
  .oasis-advisor-actions { justify-content: flex-end; }
}
.oasis-advisor-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.oasis-advisor-meta strong { font-size: 12.5px; font-weight: 500; }
.oasis-advisor-meta small { font-size: 11px; color: var(--oasis-fg3); }

.oasis-top-row { flex-direction: column; gap: 6px; padding: 8px 10px; }
.oasis-top-head { display: flex; align-items: center; gap: 7px; font-size: 12px; min-width: 0; }
.oasis-top-head strong { flex: 1; font-weight: 500; }
.oasis-top-row .oasis-bar { height: 5px; }

.oasis-lanes-grid {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px;
}
.oasis-lane-col {
  display: flex; flex-direction: column; gap: 5px;
}
.oasis-lane-col + .oasis-lane-col { border-inline-start: 1px solid var(--oasis-b1); padding-inline-start: 16px; }
@container content (max-width: 665px) {
  .oasis-lanes-grid { grid-template-columns: 1fr; gap: 9px; }
  .oasis-lane-col + .oasis-lane-col { border-inline-start: 0; padding-inline-start: 0; border-top: 1px solid var(--oasis-b1); padding-top: 9px; }
}
.oasis-lane-head {
  display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 500; color: var(--oasis-fg2);
}
.oasis-lane-head strong { margin-left: auto; font-size: 11px; color: var(--oasis-fg3); }
.oasis-lane-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; background: var(--oasis-accent); }
.oasis-lane-col[data-tone="warn"] .oasis-lane-dot { background: var(--oasis-warn); }
.oasis-lane-col[data-tone="ok"] .oasis-lane-dot { background: var(--oasis-ok); }
.oasis-lane-empty { font-size: 11px; color: var(--oasis-fg3); padding: 4px 2px; }
.oasis-lane-items { display: flex; flex-direction: column; gap: 3px; }
.oasis-lane-item {
  display: flex; align-items: center; gap: 8px; width: 100%; padding: 5px 3px;
  border: 0; border-radius: 6px; background: transparent; color: inherit;
  font: 400 12.5px/1.4 var(--oasis-font); text-align: left; cursor: pointer;
  transition: background-color 120ms var(--oasis-ease);
}
.oasis-lane-item .oasis-pill {
  flex-shrink: 0; font: 500 10.5px/1.5 var(--oasis-mono); padding: 1px 5px;
  color: var(--oasis-fg2); border-radius: 4px; border: none;
}
.oasis-lane-item[data-static="true"] { cursor: default; }
button.oasis-lane-item:hover { background: color-mix(in srgb, var(--oasis-fg) 5.5%, transparent); }

/* Keep the current destination legible when five translated labels won't fit. */
@container studio (max-width: 415px) {
  .oasis-shell[lang]:not(:lang(zh),:lang(ja),:lang(ko)) .oasis-nav {
    grid-template-columns: repeat(7, minmax(0,1fr));
  }
  .oasis-shell[lang]:not(:lang(zh),:lang(ja),:lang(ko)) .oasis-rail-item {
    min-height: 38px; justify-content: center;
  }
  .oasis-shell[lang]:not(:lang(zh),:lang(ja),:lang(ko)) .oasis-rail-item[aria-current] {
    grid-column: span 3; flex-direction: row; gap: 6px;
  }
  .oasis-shell[lang]:not(:lang(zh),:lang(ja),:lang(ko)) .oasis-rail-item[aria-current] .oasis-nav-pending {
    inset-inline-start: auto; inset-inline-end: 8px;
  }
  .oasis-shell[lang]:not(:lang(zh),:lang(ja),:lang(ko)) .oasis-rail-item:not([aria-current]) span { display: none; }
}
.oasis-nav-group { margin-top: clamp(10px, 1.8vh, 18px); }
.oasis-nav-group > button.oasis-nav-label {
  display: flex; align-items: center; justify-content: space-between; width: 100%;
  border: 0; background: transparent; cursor: pointer; font: 500 11px/1.3 var(--oasis-font);
  color: var(--oasis-fg3); letter-spacing: .01em; text-align: left;
  padding: 4px 10px 4px 12px; margin: 0 0 3px; border-radius: 6px;
  transition: color 120ms var(--oasis-ease), background-color 120ms var(--oasis-ease);
}
.oasis-nav-group > button.oasis-nav-label:hover { color: var(--oasis-fg2); background: color-mix(in srgb, var(--oasis-fg) 4%, transparent); }
.oasis-nav-group > button.oasis-nav-label::after {
  content: ""; width: 5px; height: 5px; border: solid currentColor; border-width: 0 1.3px 1.3px 0;
  transform: rotate(-45deg); opacity: .65; transition: transform 140ms var(--oasis-ease);
}
.oasis-nav-group[data-open="true"] > button.oasis-nav-label::after { transform: rotate(45deg); }
.oasis-nav-group-body { display: flex; flex-direction: column; gap: 2px; }
.oasis-nav-group[data-open="false"] .oasis-nav-group-body { display: none; }
.oasis-nav-group-body .oasis-rail-item { padding-block: 7px; font-size: 13px; }
@container studio (max-width: 749px) {
  .oasis-nav-group { display: none; }
}
`;
