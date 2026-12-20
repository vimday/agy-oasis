export const USAGE_STYLES = `
.oasis-day {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
  gap: 14px; align-items: start;
}
.oasis-activity { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.oasis-models > .oasis-between { font-size: 15px; align-items: baseline; }
.oasis-models > .oasis-between strong { font-size: clamp(25px, 4cqi, 36px); line-height: 1.15; font-weight: 570; letter-spacing: -.04em; }
.oasis-models strong, .oasis-plot strong { font-variant-numeric: tabular-nums; }
.oasis-models small { color: var(--oasis-fg3); font-size: 12px; letter-spacing: 0; font-weight: 480; }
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
.oasis-model:focus-visible { outline-offset: -2px; }
.oasis-activity .oasis-heatmap { grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
.oasis-activity .oasis-heat-cell {
  border: none; padding: 0; cursor: pointer; height: 16px; aspect-ratio: auto;
  transition: background-color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease), filter 140ms var(--oasis-ease);
}
.oasis-activity .oasis-heat-cell:hover { transform: none; filter: brightness(1.12); }
.oasis-heat-cell[aria-pressed="true"] { box-shadow: 0 0 0 1.5px var(--oasis-s1), 0 0 0 3px var(--oasis-accent); }
.oasis-explorer { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; scroll-margin-top: 16px; }
.oasis-explorer h3 { font-size: 15px; font-weight: 590; margin: 0; }
.oasis-query, .oasis-scope { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
.oasis-scope { color: var(--oasis-fg2); }
.oasis-query .oasis-input { flex: 1 1 126px; }
.oasis-query .oasis-sort-select { width: auto; flex: 0 0 auto; }
.oasis-plot-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
.oasis-plot-grid [role="slider"] { cursor: crosshair; border-radius: var(--oasis-r-sm); }
.oasis-plot { display: flex; flex-direction: column; gap: 9px; }
.oasis-plot .oasis-between { font-size: 12px; color: var(--oasis-fg2); }
.oasis-plot .oasis-between::before { content: ""; width: 12px; height: 3px; background: var(--series); border-radius: 2px; }
.oasis-plot strong { margin-left: auto; font-size: 15px; color: var(--oasis-fg); font-weight: 560; }
.oasis-no-metric { display: grid; place-items: center; min-height: 72px; font-size: 12px; color: var(--oasis-fg3); }
.oasis-request { border-top: 1px solid var(--oasis-b1); padding-block: 2px; }
.oasis-request-row {
  grid-template-columns: 42px minmax(0, 1fr) minmax(0, 23%) minmax(92px, auto) minmax(62px, auto) 12px;
  padding: 10px 5px; gap: 12px; font-size: 12px;
}
.oasis-request-row > span { min-width: 0; }
.oasis-request-row strong { display: block; font-size: 13px; font-weight: 560; }
.oasis-request-row small { display: block; color: var(--oasis-fg3); font-size: 11.5px; margin-top: 2px; }
.oasis-request-row > span:nth-child(4), .oasis-request-row > span:nth-child(5) { text-align: right; }
.oasis-request-tags { display: flex; gap: 4px; justify-content: end; flex-wrap: wrap; }
.oasis-request-tags .oasis-pill { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oasis-requests .oasis-item-detail, .oasis-session .oasis-item-detail { overflow-wrap: anywhere; }
.oasis-requests .oasis-item-detail { margin: 4px 0 8px; font-size: 12px; }
@container content (max-width: 660px) {
  .oasis-day { gap: 12px; }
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
  .oasis-query .oasis-seg { width: 100%; }
  .oasis-query .oasis-seg button { flex: 1; }
  .oasis-kpi-grid .oasis-card { overflow-wrap: anywhere; }
}
@container content (max-width: 350px) {
  .oasis-model { grid-template-columns: minmax(0,1fr) auto auto; gap: 4px 8px; }
  .oasis-model .oasis-bar { grid-area: 2 / 1 / 3 / -1; height: 4px; }
  .oasis-query .oasis-seg button { padding-inline: 4px; }
}
`;
