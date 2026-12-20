export const STUDIO_PAGE_STYLES = `
.oasis-overview { display: grid; grid-template-columns: minmax(0,1.14fr) minmax(0,1fr); gap: 16px; }
.oasis-quota .oasis-truncate { max-width: 16ch; }
.oasis-quota .oasis-icon-btn { margin-right: -5px; }
.oasis-instrument { display: flex; align-items: center; gap: clamp(10px, 2cqi, 28px); flex: 1; }
.oasis-gauge {
  position: relative; display: grid; place-items: center; flex-shrink: 0;
  width: clamp(94px, 14cqi, 135px); aspect-ratio: 1;
}
.oasis-gauge svg, .oasis-gauge canvas { grid-area: 1 / 1; }
.oasis-gauge canvas { max-width: 46%; max-height: 46%; }
.oasis-quota-values { display: flex; flex: 1; flex-direction: column; gap: 9px; }
.oasis-quota-row {
  display: grid; grid-template-columns: 6px 1fr auto; column-gap: 7px;
  align-items: center; font-size: 12px; color: var(--oasis-fg2);
}
.oasis-quota-row strong { font-size: 18px; line-height: 1.2; color: var(--oasis-fg); letter-spacing: -.03em; }
.oasis-quota-row small { grid-column: 2 / -1; color: var(--oasis-fg3); font-size: 11px; }
.oasis-focus .oasis-card-head { min-height: 30px; }
.oasis-focus .oasis-instrument > .oasis-col { flex: 1; gap: 11px; }
.oasis-focus .oasis-instrument strong { font-size: clamp(23px, 4cqi, 32px); font-weight: 580; letter-spacing: -.045em; line-height: 1.2; }
.oasis-focus svg { display: block; }
.oasis-focus .oasis-bar { height: 6px; }
.oasis-empty { color: var(--oasis-fg3); padding: 28px 8px; text-align: center; font-size: 12px; }
.oasis-sessions { gap: 6px; }
.oasis-sessions .oasis-card-head { padding-bottom: 8px; }
.oasis-sessions .oasis-card-head h3 span { font-weight: 480; margin-left: 3px; }
.oasis-session { padding-block: 2px; border-top: 1px solid var(--oasis-b1); }
.oasis-session-summary {
  width: 100%; display: grid; align-items: center; grid-template-columns: 39px minmax(0,1fr) minmax(64px, auto) 16% auto 12px;
  gap: 14px; font: inherit; border: none; color: inherit; background: none;
  padding: 11px 4px; border-radius: var(--oasis-r-sm); cursor: pointer; text-align: left;
}
.oasis-session-summary:hover { background: var(--oasis-s2); }
.oasis-session-title { display: flex; flex-direction: column; gap: 2px; }
.oasis-session-title strong { font-weight: 550; }
.oasis-source {
  border: 1px solid var(--oasis-b1); border-radius: 5px; text-align: center; padding: 3px 0;
  color: var(--oasis-fg2); font: 550 10.5px var(--oasis-mono); letter-spacing: .03em;
}
.oasis-session-status { display: flex; gap: 6px; align-items: center; font-size: 11.5px; color: var(--oasis-ok); }
.oasis-session-status[data-state="idle"] { color: var(--oasis-fg3); }
.oasis-session-status[data-state="waiting"] { color: var(--oasis-warn); }
.oasis-session-ctx, .oasis-session-cost { color: var(--oasis-fg2); font-size: 11.5px; }
.oasis-session-cost { text-align: right; min-width: 94px; }
.oasis-session-ctx { display: flex; flex-direction: column; gap: 5px; }
.oasis-session-agents { margin: 0 0 10px 56px; padding-left: 12px; border-left: 2px solid var(--oasis-b2); }
.oasis-session .oasis-item-detail { margin: 0 0 10px; }
.oasis-session .oasis-chevron { font-size: 18px; }
.oasis-error { color: var(--oasis-err); }

.oasis-kpi-grid { display: grid; gap: 12px; grid-template-columns: repeat(4, minmax(0,1fr)); }
.oasis-kpi-grid .oasis-card { position: relative; overflow: hidden; gap: 6px; }
.oasis-kpi-grid .oasis-card::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(100% 95% at 100% 0, var(--oasis-accent-soft), transparent 88%); opacity: .36;
}
.oasis-kpi-grid .oasis-kv-val { font-size: clamp(18px, 3.4cqi, 26px); letter-spacing: -.03em; }
.oasis-preferences .oasis-switch { flex-direction: row-reverse; justify-content: space-between; font-size: 13px; padding: 6px 0; }
.oasis-preferences .oasis-between { padding-block: 4px; }
.oasis-preferences .oasis-muted { font-size: 13px; color: inherit; }
.oasis-preferences > label { border-top: 1px solid var(--oasis-b1); padding-top: 14px; }

@container content (max-width: 729px) {
  .oasis-overview { grid-template-columns: 1fr; gap: 11px; }
  .oasis-instrument { gap: 18px; }
  .oasis-gauge { width: clamp(86px, 29cqi, 114px); }
  .oasis-focus .oasis-card-head { min-height: 0; }
  .oasis-focus .oasis-instrument > .oasis-col { gap: 7px; }
  .oasis-focus svg { width: 66px; height: 66px; }
  .oasis-session-summary { grid-template-columns: minmax(0,1fr) auto auto; gap: 7px; padding: 10px 0; }
  .oasis-session-title { grid-area: 1 / 1 / 2 / 3; }
  .oasis-session-status { grid-area: 1 / 3; justify-self: end; }
  .oasis-source { grid-area: 2 / 3; justify-self: end; padding: 2px 5px; font-size: 10px; }
  .oasis-session-ctx { grid-area: 2 / 1; gap: 3px; }
  .oasis-session-cost { grid-area: 2 / 2; min-width: 0; }
  .oasis-session .oasis-chevron { display: none; }
  .oasis-session-agents { margin-left: 3px; }
  .oasis-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
  .oasis-heatmap { grid-template-columns: repeat(7, minmax(0,1fr)); }
  .oasis-heat-cell { aspect-ratio: auto; height: 14px; }
}
@container content (max-width: 325px) {
  .oasis-instrument { gap: 8px; }
  .oasis-quota-row { font-size: 11px; column-gap: 4px; }
  .oasis-quota-row strong { font-size: 15px; }
  .oasis-gauge { width: 73px; }
  .oasis-quota .oasis-truncate { max-width: 10ch; }
  .oasis-session-cost { font-size: 10.5px; }
}

.oasis-sample { border: 1px solid; border-radius: var(--oasis-r-lg); padding: clamp(12px, 3cqi, 32px); }
.oasis-sample > div {
  display: flex; align-items: center; gap: 9px; padding: 12px 16px; border: 1px solid; flex-wrap: wrap;
  max-width: 540px; margin: auto; border-radius: 10px 10px 0 0;
}
.oasis-sample > div + div { border-top: 0; border-radius: 0 0 10px 10px; }
.oasis-sample strong { font-size: 16px; font-weight: 620; }
.oasis-sample :is(.oasis-mono,.oasis-sample-contrast) { font-size: 11.5px; }
.oasis-sample-contrast, .oasis-sample-accent { margin-left: auto; }
.oasis-sample-accent { font: 550 11px var(--oasis-mono); padding: 5px 10px; border-radius: 5px; }
.oasis-preset-grid .oasis-preset-card { align-items: stretch; font: 530 11.5px var(--oasis-font); }
.oasis-preset-grid .oasis-swatch-strip { height: 32px; display: flex; align-items: center; padding: 5px; gap: 3px; }
.oasis-swatch-strip > span { border-radius: 3px; flex: 1; height: 100%; }
.oasis-theme-sliders { gap: 16px 30px; padding-block: 8px; }
.oasis-theme-sliders .oasis-slider { grid-template-columns: minmax(0,1fr) auto; font-size: 12px; }
.oasis-theme-sliders input { grid-column: 1/-1; grid-row: 2; margin: 4px 0; }
.oasis-custom-css summary { font-weight: 560; }
.oasis-custom-css[open] summary { margin-bottom: 12px; }
.oasis-custom-css textarea { min-height: 180px; }
@container content (min-width: 820px) { .oasis-preset-grid { grid-template-columns: repeat(7,minmax(0,1fr)); } }
@container content (max-width: 540px) {
  .oasis-sample > div { padding: 8px; }
  .oasis-sample-contrast { font-size: 10.5px; }
  .oasis-sample .oasis-mono { font-size: 10px; }
}
`;
