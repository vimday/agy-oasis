export const USAGE_STYLES = `
.oasis-day {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
  gap: 14px; align-items: stretch;
}
.oasis-day-summary { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.oasis-day-summary > .oasis-models { flex: 1; }
.oasis-models > .oasis-between { font-size: 15px; align-items: baseline; }
.oasis-models > .oasis-between strong { font-size: clamp(22px, 4cqi, 32px); line-height: 1.15; font-weight: 600; letter-spacing: -.035em; }
.oasis-models strong, .oasis-plot strong { font-variant-numeric: tabular-nums; }
.oasis-models small { color: var(--oasis-fg3); font-size: 12px; letter-spacing: 0; font-weight: 400; }
.oasis-model-list { display: grid; gap: 2px; max-height: 215px; overflow-y: auto; padding-block: 3px; }
.oasis-model, .oasis-request-row {
  display: grid; width: 100%; align-items: center; font: inherit; font-variant-numeric: tabular-nums;
  border: 0; border-radius: var(--oasis-r-sm); cursor: pointer; background: transparent; color: inherit; text-align: left;
  transition: background-color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease);
}
.oasis-model { grid-template-columns: 36% minmax(0, 1fr) 54px 36px; gap: 8px; padding: 8px 5px; font-size: 12px; }
.oasis-model .oasis-bar { height: 6px; }
.oasis-model > span:nth-child(n+3) { text-align: right; }
.oasis-model > span:last-child { color: var(--oasis-fg3); }
.oasis-model:hover, .oasis-request-row:hover { background: var(--oasis-s2); }
.oasis-model[aria-pressed="true"], .oasis-request-row[aria-expanded="true"] { background: var(--oasis-accent-soft); }
.oasis-activity { container: activity / inline-size; font-variant-numeric: tabular-nums; }
.oasis-weekdays, .oasis-heatmap { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
.oasis-weekdays { font-size: 11px; text-align: center; color: var(--oasis-fg3); margin-bottom: -3px; }
.oasis-heat-cell {
  position: relative; height: clamp(27px, 8.2cqi, 33px);
  border: 0; border-radius: 5px; padding: 0; cursor: pointer;
  font: 500 11px/1 var(--oasis-font); color: var(--oasis-fg);
  background: color-mix(in srgb, var(--oasis-fg) 4.5%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--oasis-b1) 80%, transparent);
  transition: box-shadow 140ms var(--oasis-ease), transform 110ms var(--oasis-ease), background-color 140ms var(--oasis-ease);
}
.oasis-heat-cell[data-level="0"] {
  color: var(--oasis-fg3);
  background: color-mix(in srgb, var(--oasis-fg) 4%, var(--oasis-s1));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--oasis-b1) 55%, transparent);
}
.oasis-heat-cell[data-level="1"] {
  background: color-mix(in srgb, var(--oasis-accent) 10%, var(--oasis-s1));
  box-shadow: none;
}
.oasis-heat-cell[data-level="2"] {
  background: color-mix(in srgb, var(--oasis-accent) 24%, var(--oasis-s1));
  box-shadow: none;
}
.oasis-heat-cell[data-level="3"] {
  background: color-mix(in srgb, var(--oasis-accent) 34%, var(--oasis-s1));
  box-shadow: none;
}
.oasis-heat-cell[data-level="4"] {
  background: var(--oasis-accent); color: var(--oasis-accent-fg); font-weight: 600;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--oasis-accent-fg) 14%, transparent);
}
.oasis-heat-cell:hover { box-shadow: inset 0 0 0 1px var(--oasis-accent); transform: translateY(-0.5px); }
.oasis-heat-cell[aria-pressed="true"] { background: var(--oasis-accent); color: var(--oasis-accent-fg); font-weight: 600; }
.oasis-day-detail {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px;
  padding-top: 8px; font-variant-numeric: tabular-nums;
}
.oasis-day-selection { display: grid; gap: 2px; }
.oasis-day-selection time { font-size: 12px; font-weight: 600; }
.oasis-postcard { display: contents; }
.oasis-postcard > button { color: var(--oasis-accent); background: var(--oasis-accent-soft); min-height: 30px; }
.oasis-print { display: grid; grid-template-columns: minmax(0, 1fr); grid-column: 1/-1; gap: 12px; }
.oasis-print-art { overflow: hidden; border-radius: var(--oasis-r-lg); border: 1px solid var(--oasis-b1); box-shadow: var(--oasis-card-shadow); }
.oasis-print-art > svg { display: block; width: 100%; height: auto; }
.oasis-print .oasis-seg { display: flex; flex-wrap: wrap; }
.oasis-print .oasis-seg button { flex: auto; min-height: 27px; white-space: normal; }
.oasis-print i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.oasis-print .oasis-btn { min-height: 32px; margin-left: auto; }
@container activity (max-width: 265px) {
  .oasis-day-detail { grid-template-columns: minmax(0,1fr); }
  .oasis-day-selection { display: flex; flex-wrap: wrap; justify-content: space-between; }
  .oasis-print .oasis-seg, .oasis-print .oasis-btn { width: 100%; }
  .oasis-print .oasis-seg button { padding-inline: 5px; }
}
.oasis-explorer { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; scroll-margin-top: 16px; }
.oasis-explorer h3 { font-size: 15px; font-weight: 600; margin: 0; }
.oasis-query, .oasis-scope { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
.oasis-scope { color: var(--oasis-fg2); }
.oasis-query .oasis-input { flex: 1 1 126px; }
.oasis-explorer .oasis-input { background: var(--oasis-s0); }
.oasis-explorer .oasis-seg { background: var(--oasis-s0); }
.oasis-requests .oasis-sort-select { width: auto; min-width: 132px; min-height: 30px; }
.oasis-request-actions { margin-inline-start: auto; }
.oasis-export { position: relative; }
.oasis-export summary { list-style: none; min-height: 30px; }
.oasis-export summary::-webkit-details-marker { display: none; }
.oasis-export summary::after { content: ""; width: 5px; height: 5px; border: solid currentColor; border-width: 0 1px 1px 0; transform: translateY(-1px) rotate(45deg); }
.oasis-export[open] summary::after { transform: translateY(1px) rotate(225deg); }
.oasis-export[open] summary { background: var(--oasis-accent-soft); color: var(--oasis-accent); }
.oasis-export > div {
  position: absolute; inset-inline-end: 0; top: calc(100% + 5px); z-index: 2;
  padding: 5px; width: max-content; max-width: min(190px, 82cqi); border-radius: var(--oasis-r-lg);
  border: 1px solid var(--oasis-b2); background: var(--oasis-glass, var(--oasis-s3));
  backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
  box-shadow: var(--oasis-hi-edge), 0 10px 28px rgba(0, 0, 0, 0.2);
}
.oasis-export button { display: flex; width: 100%; justify-content: start; }
.oasis-pagination { display: flex; gap: 12px; align-items: center; justify-content: space-between; }
.oasis-pagination .oasis-muted { font-variant-numeric: tabular-nums; }
.oasis-plot-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.oasis-trend-meta { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.oasis-plot-grid [role="slider"] { cursor: crosshair; border-radius: var(--oasis-r-sm); }
.oasis-plot { display: flex; flex-direction: column; gap: 9px; }
.oasis-plot .oasis-between { font-size: 12px; color: var(--oasis-fg2); }
.oasis-plot .oasis-between::before { content: ""; width: 10px; height: 2.5px; background: var(--series); border-radius: 2px; }
.oasis-plot strong { margin-left: auto; font-size: 15px; color: var(--oasis-fg); font-weight: 600; }
.oasis-spark-wrap { position: relative; height: 72px; width: 100%; }
.oasis-spark-wrap > svg { display: block; width: 100%; height: 100%; }
.oasis-spark-dot, .oasis-spark-cursor {
  position: absolute; border-radius: 50%; pointer-events: none;
  transform: translate(-50%, -50%); background: var(--series);
}
.oasis-spark-dot { width: 5px; height: 5px; }
.oasis-spark-cursor {
  width: 7px; height: 7px; z-index: 2;
  box-shadow: 0 0 0 1.5px var(--oasis-s1), 0 0 0 4px color-mix(in srgb, var(--series) 20%, transparent);
}
.oasis-spark-bounds {
  position: absolute; inset: 2px auto 2px 2px; pointer-events: none; z-index: 1;
  display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start;
  font-size: 10.5px; line-height: 1; color: var(--oasis-fg3); opacity: .82;
}
.oasis-spark-bounds span {
  padding: 1px 4px; border-radius: 3px;
  background: color-mix(in srgb, var(--oasis-s1) 75%, transparent);
}
.oasis-no-metric { display: grid; place-items: center; min-height: 72px; font-size: 12px; color: var(--oasis-fg3); }
.oasis-request { border-top: 1px solid var(--oasis-b1); padding-block: 2px; }
.oasis-request-row {
  grid-template-columns: 42px minmax(0, 1fr) minmax(0, 23%) minmax(92px, auto) minmax(62px, auto) 12px;
  padding: 10px 5px; gap: 12px; font-size: 12px;
}
.oasis-request-row > span { min-width: 0; }
.oasis-request-row > span:first-child { font-family: var(--oasis-mono); font-size: 11px; color: var(--oasis-fg3); }
.oasis-request-row strong { display: block; font-size: 13px; font-weight: 500; }
.oasis-request-row small { display: block; color: var(--oasis-fg3); font-size: 11px; margin-top: 2px; }
.oasis-request-sub { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.oasis-exact-inline, .oasis-exact-chip, .oasis-enum-tag, .oasis-meta-chip {
  font-family: var(--oasis-mono); font-size: 11px; line-height: 1.35; border-radius: 5px;
  max-width: 100%; overflow-wrap: anywhere; user-select: text;
}
.oasis-exact-inline {
  display: inline-flex; align-items: center; padding: 1px 6px;
  color: color-mix(in srgb, var(--oasis-fg) 78%, var(--oasis-accent));
  background: color-mix(in srgb, var(--oasis-fg) 5.5%, transparent);
}
.oasis-exact-inline.is-variant, .oasis-exact-chip.is-variant {
  color: var(--oasis-warn);
  background: color-mix(in srgb, var(--oasis-warn) 13%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--oasis-warn) 32%, transparent);
}
.oasis-exact-chip {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border: 0; cursor: pointer;
  color: var(--oasis-fg); font-weight: 500;
  background: color-mix(in srgb, var(--oasis-accent) 12%, var(--oasis-s2));
  transition: background-color 140ms var(--oasis-ease);
}
.oasis-exact-chip:hover { background: color-mix(in srgb, var(--oasis-accent) 22%, var(--oasis-s2)); }
.oasis-enum-tag, .oasis-meta-chip {
  padding: 2px 6px; color: var(--oasis-fg3);
  background: color-mix(in srgb, var(--oasis-fg) 4.5%, transparent);
}
.oasis-model-matrix { gap: 10px; }
.oasis-routing-alert {
  display: grid; gap: 3px; padding: 8px 11px; border-radius: var(--oasis-r-sm); font-size: 12px;
  background: color-mix(in srgb, var(--oasis-warn) 10%, transparent);
  border-inline-start: 2.5px solid var(--oasis-warn); color: var(--oasis-fg2); overflow-wrap: anywhere;
}
.oasis-routing-alert strong { color: var(--oasis-warn); font-size: 12px; }
.oasis-matrix-id-line .oasis-exact-chip {
  padding: 0; background: transparent; font-size: 12px; white-space: normal;
}
.oasis-matrix-id-line .oasis-exact-chip.is-variant { padding: 1px 6px; }
.oasis-matrix-list { display: flex; flex-direction: column; gap: 3px; }
.oasis-matrix-item { display: flex; align-items: center; gap: 6px; border-radius: var(--oasis-r-sm); transition: background-color 140ms var(--oasis-ease); }
.oasis-matrix-item:hover { background: var(--oasis-s2); }
.oasis-matrix-item[data-active="true"] { background: var(--oasis-accent-soft); }
.oasis-matrix-row {
  display: grid; flex: 1; min-width: 0; align-items: center; gap: 10px; padding: 8px 6px;
  grid-template-columns: minmax(0, 1.8fr) minmax(56px, .9fr) 48px 58px 64px 52px;
  border: 0; border-radius: var(--oasis-r-sm); background: transparent; color: inherit; font: inherit;
  text-align: left; cursor: pointer; font-variant-numeric: tabular-nums;
}
.oasis-matrix-copy { flex: none; margin-inline-end: 4px; min-height: 26px; padding: 2px 8px; font-size: 11px; }
.oasis-matrix-row .oasis-bar { height: 5px; }
.oasis-matrix-id-col { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.oasis-matrix-id-col small { color: var(--oasis-fg3); font-size: 11px; overflow-wrap: anywhere; }
.oasis-matrix-id-col .oasis-enum-tag { padding: 0; margin-inline-start: 6px; background: none; }
.oasis-matrix-id-line { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; min-width: 0; }
.oasis-matrix-stat { text-align: right; font-size: 12px; font-weight: 500; }
.oasis-matrix-stat small { display: block; font-size: 10px; font-weight: 400; color: var(--oasis-fg3); }
.oasis-id-strip { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.oasis-meter-block { display: flex; flex-direction: column; gap: 5px; }
.oasis-seg-bar {
  display: flex; width: 100%; height: 6px; border-radius: 999px; overflow: hidden; gap: 1px;
  background: color-mix(in srgb, var(--oasis-fg) 7%, transparent);
}
.oasis-seg-bar .is-cache { background: var(--oasis-accent); }
.oasis-seg-bar .is-in { background: var(--oasis-week); }
.oasis-seg-bar .is-think { background: var(--oasis-warn); }
.oasis-seg-bar .is-reply { background: var(--oasis-ok); }
.oasis-seg-bar .is-ttft { background: var(--oasis-warn); }
.oasis-seg-bar .is-stream { background: var(--oasis-accent); }
.oasis-meter-legend i {
  display: inline-block; width: 7px; height: 7px; border-radius: 2px; margin-inline-end: 4px; vertical-align: -1px;
}
.oasis-meter-legend i.is-cache { background: var(--oasis-accent); }
.oasis-meter-legend i.is-in { background: var(--oasis-week); }
.oasis-meter-legend i.is-think { background: var(--oasis-warn); }
.oasis-meter-legend i.is-reply { background: var(--oasis-ok); }
.oasis-request-row > span:nth-child(4), .oasis-request-row > span:nth-child(5) { text-align: right; }
.oasis-request-row > span:nth-child(5) { font-weight: 600; }
.oasis-request-tags { display: flex; gap: 4px; justify-content: end; flex-wrap: wrap; }
.oasis-request-tags .oasis-pill { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oasis-requests .oasis-item-detail, .oasis-session .oasis-item-detail { overflow-wrap: anywhere; }
.oasis-requests .oasis-item-detail { margin: 4px 0 8px; font-size: 12px; border: 0; border-radius: 10px; padding: 10px 13px; background: color-mix(in srgb, var(--oasis-fg) 3%, transparent); }
@container content (max-width: 660px) {
  .oasis-day { gap: 12px; }
  .oasis-model-matrix { padding: 13px; }
  .oasis-model-matrix .oasis-card-head > .oasis-muted { display: none; }
  .oasis-matrix-item { position: relative; border-top: 1px solid var(--oasis-b1); border-radius: 0; }
  .oasis-matrix-row { display: flex; flex-wrap: wrap; gap: 7px 11px; padding: 11px 0 9px; }
  .oasis-matrix-id-col { flex: 0 0 100%; padding-inline-end: 40px; }
  .oasis-matrix-request, .oasis-matrix-row .oasis-bar { display: none; }
  .oasis-matrix-stat { display: inline-flex; gap: 4px; color: var(--oasis-fg2); font-size: 11px; align-items: baseline; }
  .oasis-matrix-stat small { font: 400 11px var(--oasis-font); }
  .oasis-matrix-copy.oasis-btn { position: absolute; width: 28px; inset-block-start: 5px; inset-inline-end: 0; margin: 0; padding-inline: 3px; color: var(--oasis-accent); }
  .oasis-plot-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .oasis-request-row { grid-template-columns: auto minmax(0, 1fr) auto; gap: 7px; padding: 9px 2px; }
  .oasis-request-row > span:first-child { grid-area: 1 / 1; }
  .oasis-request-row > span:nth-child(2) { grid-area: 1 / 2 / 2 / -1; }
  .oasis-request-row > span:nth-child(3) { grid-area: 3 / 1 / 4 / -1; justify-content: start; }
  .oasis-request-tags:empty { display: none; }
  .oasis-request-row > span:nth-child(4) { grid-area: 2 / 1 / 3 / 3; text-align: left; }
  .oasis-request-row > span:nth-child(4) small { display: inline; margin-inline-start: 8px; }
  .oasis-request-row > span:nth-child(5) { grid-area: 2 / 3; }
  .oasis-request-row .oasis-chevron { display: none; }
}
@container content (max-width: 560px) {
  .oasis-plot-grid { grid-template-columns: minmax(0,1fr); gap: 16px; }
  .oasis-request-actions { width: 100%; justify-content: space-between; }
  .oasis-request-actions > .oasis-sort-select { flex: 1; }
  .oasis-export { margin-inline-start: auto; }
  .oasis-query .oasis-seg { width: 100%; }
  .oasis-query .oasis-seg button { flex: 1; }
}
@container content (max-width: 350px) {
  .oasis-model { grid-template-columns: minmax(0,1fr) auto auto; gap: 4px 8px; }
  .oasis-model .oasis-bar { grid-area: 2 / 1 / 3 / -1; height: 4px; }
  .oasis-query .oasis-seg button { padding-inline: 4px; }
}
`;
