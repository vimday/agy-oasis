export const V24_STYLES = `
.oasis-burn-eta {
  display: inline-flex; align-items: center; gap: 5px;
  padding-left: 10.5px; font-size: 11px; line-height: 1.3;
  color: var(--oasis-fg3);
}
.oasis-burn-eta[data-warn="true"] { color: var(--oasis-warn); font-weight: 500; }

.oasis-advisor-banner {
  display: flex; align-items: center; gap: 8px; flex-wrap: nowrap;
  padding: 8px 12px; border-radius: var(--oasis-r-md);
  background: color-mix(in srgb, var(--oasis-warn) 8%, var(--oasis-s1));
  border: 1px solid color-mix(in srgb, var(--oasis-warn) 26%, var(--oasis-b1));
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
.oasis-advisor-banner > span.oasis-truncate { flex: 1; }
.oasis-advisor-cmd {
  flex-shrink: 0; padding: 1.5px 6px; border-radius: 5px;
  background: color-mix(in srgb, var(--oasis-fg) 6%, transparent);
  border: 1px solid var(--oasis-b1);
  font: 500 11px/1.3 var(--oasis-mono); color: var(--oasis-fg2);
}

.oasis-efficiency-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
  gap: 14px; align-items: start;
}
.oasis-advisor-card > p.oasis-muted { margin: -6px 0 2px; font-size: 11.5px; }
.oasis-advisor-list, .oasis-top-list { display: flex; flex-direction: column; gap: 6px; }
.oasis-advisor-row, .oasis-top-row {
  display: flex; width: 100%; border: 1px solid var(--oasis-b1); border-radius: var(--oasis-r-sm);
  background: color-mix(in srgb, var(--oasis-fg) 2.2%, transparent);
  color: inherit; font: inherit; text-align: left; cursor: pointer;
  transition: background-color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease);
}
.oasis-advisor-row { align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; }
.oasis-advisor-row[data-severity="critical"] { border-color: color-mix(in srgb, var(--oasis-err) 30%, var(--oasis-b1)); }
.oasis-advisor-row:hover, .oasis-top-row:hover { background: var(--oasis-s2); border-color: var(--oasis-b2); }
.oasis-advisor-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.oasis-advisor-meta strong { font-size: 12.5px; font-weight: 500; }
.oasis-advisor-meta small { font-size: 11px; color: var(--oasis-fg3); }

.oasis-top-row { flex-direction: column; gap: 6px; padding: 8px 10px; }
.oasis-top-head { display: flex; align-items: center; gap: 7px; font-size: 12px; min-width: 0; }
.oasis-top-head strong { flex: 1; font-weight: 500; }
.oasis-top-row .oasis-bar { height: 5px; }

.oasis-lanes-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
  gap: 10px;
}
.oasis-lane-col {
  display: flex; flex-direction: column; gap: 7px; padding: 9px 10px;
  border-radius: var(--oasis-r-md); border: 1px solid var(--oasis-b1);
  background: color-mix(in srgb, var(--oasis-fg) 2%, transparent);
}
.oasis-lane-head {
  display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 500; color: var(--oasis-fg2);
}
.oasis-lane-head strong { margin-left: auto; font-size: 11px; color: var(--oasis-fg3); }
.oasis-lane-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; background: var(--oasis-accent); }
.oasis-lane-col[data-tone="warn"] .oasis-lane-dot { background: var(--oasis-warn); }
.oasis-lane-col[data-tone="ok"] .oasis-lane-dot { background: var(--oasis-ok); }
.oasis-lane-empty { font-size: 11px; color: var(--oasis-fg3); padding: 4px 2px; }
.oasis-lane-items { display: flex; flex-direction: column; gap: 4px; }
.oasis-lane-item {
  display: flex; align-items: center; gap: 6px; width: 100%; padding: 5px 7px;
  border: 0; border-radius: 6px; background: var(--oasis-s1); color: inherit;
  font: 500 11.5px/1.3 var(--oasis-font); text-align: left; cursor: pointer;
  box-shadow: inset 0 0 0 1px var(--oasis-b1);
  transition: background-color 120ms var(--oasis-ease), box-shadow 120ms var(--oasis-ease);
}
.oasis-lane-item[data-static="true"] { cursor: default; }
button.oasis-lane-item:hover { background: var(--oasis-s2); box-shadow: inset 0 0 0 1px var(--oasis-b2); }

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
