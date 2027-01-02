export const STUDIO_PAGE_STYLES = `
.oasis-overview { display: grid; grid-template-columns: minmax(0,.96fr) minmax(0,1.1fr); gap: 18px; }
.oasis-card.oasis-focus {
  --meter: var(--oasis-accent);
  --meter-sub: var(--oasis-week, var(--oasis-accent));
  container: focus / inline-size; font-variant-numeric: tabular-nums;
  gap: clamp(12px, 3cqi, 16px); justify-content: space-between;
}
[data-native="true"][data-mode="stage"] .oasis-focus {
  --meter: var(--oasis-warn);
  --meter-sub: var(--oasis-accent);
}
.oasis-focus-stage { display: inline-flex; align-items: center; gap: 3px; }
.oasis-focus-stage i {
  display: block; width: 10px; height: 3px; border-radius: 999px;
  background: var(--oasis-b1); transition: background var(--oasis-dur-panel) var(--oasis-ease);
}
.oasis-focus-stage i[data-lit="true"] { background: var(--meter); }
.oasis-focus-instrument {
  display: flex; align-items: center; justify-content: space-between;
  gap: clamp(12px, 4.5cqi, 24px); flex: 1; min-width: 0;
}
.oasis-focus-copy {
  display: flex; flex-direction: column; gap: clamp(10px, 2.8cqi, 14px);
  align-items: stretch; flex: 1; min-width: 0;
}
.oasis-focus-off { font-size: 13px; color: var(--oasis-fg3); }
.oasis-focus-time { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.oasis-focus-time strong {
  font-size: clamp(26px, 8.2cqi, 40px); font-weight: 600;
  letter-spacing: -.03em; line-height: 1.04; color: var(--oasis-fg);
}
.oasis-focus-time span { font-size: clamp(12.5px, 3cqi, 14px); color: var(--oasis-fg3); }
.oasis-focus-goal { display: flex; align-items: center; max-width: 240px; }
.oasis-focus .oasis-bar { flex: 1; min-width: 0; height: 3.5px; background: var(--oasis-b1); }
.oasis-focus .oasis-bar > span { background: var(--meter); }
.oasis-focus-detail { display: flex; flex-wrap: wrap; gap: 4px; font-size: 12px; color: var(--oasis-fg2); }
.oasis-focus-detail span + span::before { content: '·'; margin-inline-end: 4px; color: var(--oasis-fg3); }
.oasis-focus-dial {
  display: grid; place-items: center; flex-shrink: 0;
  width: clamp(78px, 27cqi, 114px); aspect-ratio: 1;
  grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr);
}
.oasis-focus-dial > svg, .oasis-focus-dial-readout { grid-area: 1 / 1; }
.oasis-focus-arc { transition: stroke-dashoffset 420ms var(--oasis-ease), stroke 220ms var(--oasis-ease); }
.oasis-focus-dial-readout {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  pointer-events: none; text-align: center;
}
.oasis-focus-dial-readout strong {
  font-size: clamp(13px, 4cqi, 17px); font-weight: 600; letter-spacing: -.028em;
  line-height: 1; color: var(--oasis-fg); white-space: nowrap;
}
.oasis-focus-dial-readout[data-compact="true"] strong { font-size: clamp(10px, 2.9cqi, 13px); }
.oasis-focus-dial[data-enabled="false"] .oasis-focus-dial-readout strong { color: var(--oasis-fg3); }
@media (prefers-reduced-motion: reduce) {
  .oasis-focus-arc, .oasis-focus-stage i { transition: none !important; }
}
@container focus (max-width: 290px) {
  .oasis-focus-time strong { font-size: 24px; }
  .oasis-focus-detail { font-size: 11px; }
  .oasis-focus-dial { width: 74px; }
  .oasis-focus-dial-readout strong { font-size: 13px; }
  .oasis-focus-dial-readout[data-compact="true"] strong { font-size: 10px; }
}
@container focus (max-width: 222px) {
  .oasis-focus-instrument { flex-direction: column; align-items: stretch; gap: 10px; }
  .oasis-focus-dial { width: 84px; margin-inline: auto; }
}
.oasis-empty { color: var(--oasis-fg3); padding: 28px 8px; text-align: center; font-size: 12px; }
.oasis-card.oasis-sessions { gap: 6px; }
.oasis-session-filters > button { gap: 6px; }
.oasis-session-filters span { font-variant-numeric: tabular-nums; font-size: 11px; font-weight: 600; }
.oasis-session-filters [data-filter="attention"][aria-pressed="false"] { color: var(--oasis-warn); }
.oasis-session-filters [data-filter="attention"] span { padding: 1px 5px; border-radius: 4px; background: color-mix(in srgb,currentColor 12%,transparent); }
.oasis-session-start { display: grid; gap: 10px; justify-items: center; padding-block: 22px 28px; }
.oasis-session-start > svg { color: var(--oasis-accent); }
.oasis-session-start > span { max-width: 40ch; text-wrap: balance; }
.oasis-session-agents [data-state="waiting"] { color: var(--oasis-warn); }
.oasis-session-agents [data-state="error"] { color: var(--oasis-err); }
.oasis-session-agents > .oasis-between { padding-block: 3px; }
.oasis-session-agents > .oasis-between > span:last-child { font-weight: 500; }
@container content (max-width: 480px) {
  .oasis-session-filters { width: 100%; }
  .oasis-session-filters > button { flex: 1 1 auto; padding-inline: 5px; font-size: 11px; white-space: nowrap; overflow-wrap: normal; gap: 3px; }
}
.oasis-sessions .oasis-session-summary[aria-expanded="true"] { background: var(--oasis-accent-soft); }
.oasis-sessions .oasis-session-title { gap: 4px; }
.oasis-sessions .oasis-card-head { padding-bottom: 8px; }
.oasis-sessions .oasis-card-head h3 span { font-weight: 400; margin-left: 3px; }
.oasis-session { padding-block: 2px; border-top: 1px solid var(--oasis-b1); }
.oasis-session-summary {
  width: 100%; display: grid; align-items: center; grid-template-columns: 46px minmax(0,1fr) minmax(64px, auto) 16% auto 12px;
  gap: 14px; font: inherit; border: 1px solid transparent; color: inherit; background: none;
  padding: 12px 10px; border-radius: 10px; cursor: pointer; text-align: left;
  transition: background-color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease);
}
.oasis-session-summary:hover { background: color-mix(in srgb, var(--oasis-fg) 4%, transparent); border-color: transparent; }
.oasis-session-title { display: flex; flex-direction: column; gap: 2px; }
.oasis-session-title strong { font-weight: 600; }
.oasis-source {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  background: var(--oasis-s2); border-radius: 5px; padding: 4px 0;
  color: var(--oasis-fg2); font: 500 11px var(--oasis-mono); letter-spacing: .02em;
}
.oasis-session-status { display: flex; gap: 6px; align-items: center; font-size: 12px; color: var(--oasis-accent); }
.oasis-session-status:not([data-state="idle"]) .oasis-led { box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 16%, transparent); }
.oasis-session-status[data-state="idle"] { color: var(--oasis-fg3); }
.oasis-session-status[data-state="waiting"] { color: var(--oasis-warn); font-weight: 600; }
.oasis-session-ctx, .oasis-session-cost { color: var(--oasis-fg2); font-size: 12px; }
.oasis-session-cost { text-align: right; min-width: 94px; font-family: var(--oasis-mono); }
.oasis-session-ctx { display: flex; flex-direction: column; gap: 5px; }
.oasis-session-agents { margin: 0 0 10px 56px; padding-left: 12px; border-left: 2px solid var(--oasis-b2); }
.oasis-session .oasis-item-detail { margin: 2px 0 10px; border: 0; border-radius: 10px; padding: 10px 13px; background: color-mix(in srgb, var(--oasis-fg) 3%, transparent); }
.oasis-session .oasis-chevron { width: 14px; height: 14px; display: inline-flex; align-items: center; justify-content: center; transition: transform 160ms var(--oasis-ease), color 160ms var(--oasis-ease); }
.oasis-session-summary[aria-expanded="true"] .oasis-chevron { transform: rotate(90deg); color: var(--oasis-accent); }
.oasis-error { color: var(--oasis-err); }

.oasis-kpi-grid {
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); padding-inline: 16px;
  background: var(--oasis-s1); border: 1px solid var(--oasis-b1);
  border-radius: var(--oasis-r-xl); box-shadow: var(--oasis-card-shadow);
}
.oasis-kpi-bay {
  display: flex; flex-direction: column; gap: 5px; padding: 17px 0; min-width: 0; container-type: inline-size;
}
.oasis-kpi-bay:not(:last-child) { padding-inline-end: 14px; }
.oasis-kpi-bay + .oasis-kpi-bay { padding-inline-start: 14px; border-inline-start: 1px solid color-mix(in srgb, var(--oasis-b1) 82%, transparent); }
.oasis-kpi-bay .oasis-kv-label { font: 500 12px/1.35 var(--oasis-font); color: var(--oasis-fg2); }
.oasis-kpi-bay .oasis-kv-val {
  font: 600 min(var(--size, 25px), 150cqi / var(--digits))/1.1 var(--oasis-font);
  color: var(--oasis-fg); font-variant-numeric: tabular-nums; letter-spacing: -.03em; white-space: nowrap;
}
.oasis-kpi-bay[data-tone="tokens"] .oasis-kv-val { color: var(--oasis-accent); }
.oasis-kpi-bay[data-health="low"] .oasis-kv-val, .oasis-kpi-bay[data-health="low"] .oasis-kpi-sub { color: var(--oasis-warn); }
.oasis-kpi-sub { font: 400 11.5px/1.4 var(--oasis-font); color: var(--oasis-fg3); font-variant-numeric: tabular-nums; }
.oasis-page .oasis-explorer .oasis-query {
  padding: 0; border-radius: 0; background: transparent; border: 0; box-shadow: none; gap: 10px;
}
@container content (min-width: 661px) {
  .oasis-card.oasis-requests .oasis-request-row {
    grid-template-columns: 44px minmax(0, 1fr) minmax(0, 22%) minmax(100px, auto) minmax(68px, auto) 16px;
    padding: 9px 6px;
  }
}
.oasis-card.oasis-requests .oasis-request-row .oasis-chevron {
  width: 14px; height: 14px; color: var(--oasis-fg3);
  transition: transform 140ms var(--oasis-ease), color 140ms var(--oasis-ease);
}
.oasis-card.oasis-requests .oasis-request-row .oasis-chevron[data-open="true"] { transform: rotate(90deg); color: var(--oasis-accent); }
@container content (min-width: 351px) {
  .oasis-card.oasis-models .oasis-model { grid-template-columns: 36% minmax(0, 1fr) 56px 40px; padding: 7px 6px; }
}
.oasis-card.oasis-models .oasis-model-pct { color: var(--oasis-fg3); font-size: 11px; }
.oasis-card.oasis-activity .oasis-heat-cell[aria-pressed="true"] {
  box-shadow: 0 0 0 1.5px var(--oasis-s1), 0 0 0 3px var(--oasis-accent);
}
.oasis-card.oasis-activity .oasis-day-detail {
  margin-top: 4px; padding: 10px 12px; border-radius: 10px;
  background: color-mix(in srgb, var(--oasis-fg) 3.4%, transparent); border: 0;
}
.oasis-card.oasis-activity .oasis-day-selection time { font-size: 12px; font-weight: 600; letter-spacing: -.01em; }

@container content (min-width: 730px) {
  .oasis-overview[data-focus-first="true"] { grid-template-columns: minmax(0,1.12fr) minmax(0,.94fr); }
  .oasis-card.oasis-sessions { padding: 10px 0; background: transparent; border: 0; box-shadow: none; }
  .oasis-sessions .oasis-card-head h3 { font-size: 15px; letter-spacing: -.02em; }
  .oasis-session-summary { padding: 14px 8px; }
}
@container content (min-width: 920px) {
  .oasis-session-ctx { flex-direction: row; align-items: center; gap: 10px; }
  .oasis-session-ctx > span:last-child { flex-shrink: 0; }
}
@container content (max-width: 729px) {
  .oasis-overview { grid-template-columns: minmax(0,1fr); gap: 12px; }
  .oasis-session-summary { grid-template-columns: minmax(0,1fr) auto auto; gap: 7px; padding: 10px 0; }
  .oasis-session-title { grid-area: 1 / 1 / 2 / 3; }
  .oasis-session-status { grid-area: 1 / 3; justify-self: end; }
  .oasis-source { grid-area: 2 / 3; justify-self: end; padding: 2px 5px; font-size: 11px; }
  .oasis-session-ctx { grid-area: 2 / 1; gap: 3px; }
  .oasis-session-cost { grid-area: 2 / 2; min-width: 0; }
  .oasis-session .oasis-chevron { display: none; }
  .oasis-session-agents { margin-left: 3px; }
  .oasis-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); padding-inline: 13px; --size: 22px; }
  .oasis-kpi-grid .oasis-kpi-bay { padding: 12px 0; border-top: 1px solid var(--oasis-b1); overflow-wrap: anywhere; }
  .oasis-kpi-bay + .oasis-kpi-bay:nth-child(odd) { padding-inline-start: 9px; padding-inline-end: 0; border-inline-start: 1px solid color-mix(in srgb, var(--oasis-b1) 82%, transparent); }
  .oasis-kpi-bay + .oasis-kpi-bay:nth-child(even) { padding-inline-start: 0; padding-inline-end: 9px; border-inline-start: 0; }
  .oasis-kpi-bay:first-child {
    display: grid; grid-column: 1/-1; grid-template-columns: auto 1fr;
    align-items: end; gap: 5px 10px; border: 0; --size: 29px;
  }
  .oasis-kpi-bay:first-child .oasis-kv-label { grid-column: 1/-1; }
  .oasis-kpi-bay:first-child .oasis-kpi-sub { text-align: right; margin-bottom: 2px; }
}
@container content (max-width: 325px) {
  .oasis-session-cost { font-size: 11px; }
}

.oasis-theme-sliders { gap: 16px 30px; padding-block: 8px; }
.oasis-theme-sliders .oasis-slider { grid-template-columns: minmax(0,1fr) auto; font-size: 12px; }
.oasis-theme-sliders input { grid-column: 1/-1; grid-row: 2; margin: 4px 0; }
.oasis-custom-css summary { font-weight: 500; }
.oasis-custom-css[open] summary { margin-bottom: 12px; }
.oasis-custom-css textarea { min-height: 180px; }
.oasis-market { gap: 10px; }
.oasis-market-grid { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 184px), 1fr)); }
.oasis-market-tile {
  position: relative; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px;
  border-radius: 10px; border: 1px solid color-mix(in srgb, var(--oasis-b1) 80%, transparent);
  background: color-mix(in srgb, var(--oasis-fg) 2.5%, transparent); color: inherit; font: inherit;
  cursor: pointer; text-align: left; font-variant-numeric: tabular-nums;
  transition: border-color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease), transform 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-market-tile:hover { background: color-mix(in srgb, var(--oasis-fg) 5.5%, transparent); border-color: var(--oasis-b2); transform: translateY(-1px); }
.oasis-market-tile[data-pin="1"] {
  border-color: color-mix(in srgb, var(--oasis-accent) 40%, var(--oasis-b1));
  background: color-mix(in srgb, var(--oasis-accent) 7.5%, transparent);
  box-shadow: inset 2.5px 0 0 var(--oasis-accent);
}
.oasis-market-top, .oasis-market-bot { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; min-width: 0; flex-wrap: nowrap; }
.oasis-market-name {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 11.5px; font-weight: 500; color: var(--oasis-fg2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.oasis-market-pin {
  width: 11px; height: 11px; color: var(--oasis-accent); opacity: .92; flex-shrink: 0;
}
.oasis-market-code { font-size: 10.5px; color: var(--oasis-fg3); font-family: var(--oasis-mono); letter-spacing: .01em; margin-left: auto; flex-shrink: 0; white-space: nowrap; }
.oasis-market-price { font-size: 14.5px; font-weight: 600; letter-spacing: -.025em; white-space: nowrap; flex-shrink: 0; }
.oasis-market-chg {
  font-size: 11px; font-weight: 600; padding: 1.5px 7.5px; border-radius: 999px;
  border: 0; white-space: nowrap; flex-shrink: 0;
}
.oasis-market-chg[data-dir="up"] { color: var(--oasis-ok); background: color-mix(in srgb, var(--oasis-ok) 13%, transparent); }
.oasis-market-chg[data-dir="dn"] { color: var(--oasis-err); background: color-mix(in srgb, var(--oasis-err) 13%, transparent); }
.oasis-market-grid[data-cn="1"] .oasis-market-chg[data-dir="up"] { color: var(--oasis-err); background: color-mix(in srgb, var(--oasis-err) 13%, transparent); }
.oasis-market-grid[data-cn="1"] .oasis-market-chg[data-dir="dn"] { color: var(--oasis-ok); background: color-mix(in srgb, var(--oasis-ok) 13%, transparent); }
.oasis-market-chg[data-dir="flat"] { color: var(--oasis-fg3); background: color-mix(in srgb, var(--oasis-fg) 6%, transparent); }
.oasis-market-edit { display: flex; flex-direction: column; gap: 10px; padding-top: 10px; border-top: 1px solid var(--oasis-b1); }
.oasis-market-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.oasis-market-chips .oasis-btn { border-radius: 999px; min-height: 27px; padding: 3px 11px; }
.oasis-market-chips .oasis-btn[data-active="true"] {
  background: color-mix(in srgb, var(--oasis-accent) 14%, transparent);
  color: var(--oasis-accent); border-color: color-mix(in srgb, var(--oasis-accent) 34%, transparent); font-weight: 600;
}
`;
