export const STUDIO_PAGE_STYLES = `
.oasis-overview { display: grid; grid-template-columns: minmax(0,.94fr) minmax(0,1.12fr); gap: 16px; }
.oasis-card.oasis-focus {
  --lake: #e8f1ec; --ink: var(--oasis-fg); --meter: var(--oasis-accent);
  isolation: isolate; position: relative; overflow: hidden; justify-content: center;
  min-height: clamp(180px, 21cqi, 228px); background: var(--lake); color: var(--ink);
  padding: clamp(18px, 2.4cqi, 30px); container: focus / inline-size;
}
[data-native="true"][data-oasis-scheme="dark"] .oasis-focus { --lake: #112226; }
[data-native="true"][data-mode="stage"] .oasis-focus { --lake: #faece0; --ink: #47283c; --meter: #9d4528; }
[data-native="true"][data-mode="stage"][data-oasis-scheme="dark"] .oasis-focus { --lake: #241a24; --ink: #f9efe6; --meter: #f5ae82; }
[data-native="false"] .oasis-focus {
  --lake: color-mix(in srgb, var(--oasis-accent) 11%, var(--oasis-s0));
  --focus-sky-0: color-mix(in srgb, var(--oasis-accent) 34%, var(--oasis-s0));
  --focus-sky-1: color-mix(in srgb, var(--oasis-accent) 22%, var(--oasis-s1));
  --focus-sky-2: color-mix(in srgb, var(--oasis-warn) 18%, var(--oasis-s1));
  --focus-sky-3: color-mix(in srgb, var(--oasis-warn) 32%, var(--oasis-s1));
  --focus-water-0: color-mix(in srgb, var(--oasis-accent) 18%, var(--oasis-s1));
  --focus-water-1: color-mix(in srgb, var(--oasis-accent) 38%, var(--oasis-s0));
  --focus-water-2: color-mix(in srgb, var(--oasis-accent) 56%, var(--oasis-s0));
  --focus-far: color-mix(in srgb, var(--oasis-accent) 28%, var(--oasis-s1));
  --focus-mid: color-mix(in srgb, var(--oasis-accent) 44%, var(--oasis-s0));
  --focus-ridge: color-mix(in srgb, var(--oasis-accent) 58%, var(--oasis-s0));
  --focus-bank: color-mix(in srgb, var(--oasis-accent) 68%, var(--oasis-fg) 22%);
  --focus-island: color-mix(in srgb, var(--oasis-accent) 46%, var(--oasis-fg) 48%);
  --focus-crown: color-mix(in srgb, var(--oasis-accent) 32%, var(--oasis-fg) 62%);
  --focus-snow: color-mix(in srgb, var(--oasis-s1) 88%, var(--oasis-accent) 12%);
  --focus-haze: color-mix(in srgb, var(--oasis-warn) 42%, var(--oasis-s1));
  --focus-glow: color-mix(in srgb, var(--oasis-warn) 26%, #ffffff);
  --focus-sun: color-mix(in srgb, var(--oasis-warn) 18%, #ffffff);
}
[data-native="false"][data-oasis-scheme="dark"] .oasis-focus {
  --lake: color-mix(in srgb, var(--oasis-accent) 14%, var(--oasis-s0));
  --focus-sky-0: color-mix(in srgb, var(--oasis-accent) 14%, var(--oasis-s0));
  --focus-sky-1: color-mix(in srgb, var(--oasis-accent) 28%, var(--oasis-s0));
  --focus-sky-2: color-mix(in srgb, var(--oasis-accent) 42%, var(--oasis-s2));
  --focus-sky-3: color-mix(in srgb, var(--oasis-warn) 46%, var(--oasis-s2));
  --focus-water-0: color-mix(in srgb, var(--oasis-accent) 46%, var(--oasis-s2));
  --focus-water-1: color-mix(in srgb, var(--oasis-accent) 26%, var(--oasis-s0));
  --focus-water-2: color-mix(in srgb, var(--oasis-accent) 12%, var(--oasis-s0));
  --focus-far: color-mix(in srgb, var(--oasis-accent) 36%, var(--oasis-s1));
  --focus-mid: color-mix(in srgb, var(--oasis-accent) 28%, var(--oasis-s0));
  --focus-ridge: color-mix(in srgb, var(--oasis-accent) 20%, var(--oasis-s0));
  --focus-bank: color-mix(in srgb, var(--oasis-accent) 14%, #060b0d);
  --focus-island: color-mix(in srgb, var(--oasis-accent) 9%, #04080a);
  --focus-crown: color-mix(in srgb, var(--oasis-accent) 12%, #050a0c);
  --focus-snow: color-mix(in srgb, var(--oasis-accent) 44%, var(--oasis-fg));
  --focus-haze: color-mix(in srgb, var(--oasis-accent) 68%, #ffffff);
  --focus-glow: color-mix(in srgb, var(--oasis-warn) 28%, #ffffff);
  --focus-sun: color-mix(in srgb, var(--oasis-warn) 18%, #ffffff);
  --focus-aurora: color-mix(in srgb, var(--oasis-accent) 82%, #ffffff);
}
.oasis-landscape, .oasis-focus::after { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -2; }
.oasis-focus::after {
  content: ""; z-index: -1;
  background: linear-gradient(90deg, var(--lake) 0%, color-mix(in srgb,var(--lake) 98%,transparent) 20%, color-mix(in srgb,var(--lake) 86%,transparent) 35%, color-mix(in srgb,var(--lake) 62%,transparent) 49%, color-mix(in srgb,var(--lake) 34%,transparent) 63%, color-mix(in srgb,var(--lake) 12%,transparent) 76%, color-mix(in srgb,var(--lake) 2%,transparent) 87%, transparent 95%);
}
.oasis-focus-copy { display: flex; flex-direction: column; gap: clamp(10px, 3.1cqi, 18px); align-items: start; }
.oasis-focus .oasis-focus-copy h3 { color: inherit; font-size: 15px; }
.oasis-focus-time { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; max-width: 64%; }
.oasis-focus-time strong { font-size: clamp(26px, 8.7cqi, 46px); font-weight: 560; letter-spacing: -.055em; line-height: 1.1; font-variant-numeric: tabular-nums; }
.oasis-focus-time span { font-size: clamp(13px, 3.3cqi, 17px); opacity: .78; }
.oasis-focus-goal { display: flex; align-items: center; gap: 10px; width: min(53%, 215px); font-size: 12px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.oasis-focus .oasis-bar { flex: 1; min-width: 0; height: 6px; background: color-mix(in srgb, var(--ink) 16%, transparent); }
.oasis-focus .oasis-bar > span { background: var(--meter); }
.oasis-focus-detail { display: flex; flex-wrap: wrap; max-width: 60%; gap: 4px; font-size: 12px; }
.oasis-focus-detail span + span::before { content: '·'; margin-inline-end: 4px; }
@container focus (max-width: 315px) {
  .oasis-focus-time { max-width: 71%; }
  .oasis-focus-time strong { font-size: 24px; }
  .oasis-focus-detail { font-size: 11px; max-width: 69%; }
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
.oasis-session-agents > .oasis-between > span:last-child { font-weight: 550; }
@container content (max-width: 480px) {
  .oasis-session-filters { width: 100%; }
  .oasis-session-filters > button { flex: 1 1 auto; padding-inline: 5px; font-size: 11px; white-space: nowrap; overflow-wrap: normal; gap: 3px; }
}
.oasis-sessions .oasis-seg button[data-active="true"] { background: var(--oasis-accent); color: var(--oasis-accent-fg); }
.oasis-sessions .oasis-session-summary[aria-expanded="true"] { background: var(--oasis-accent-soft); }
.oasis-sessions .oasis-session-title { gap: 4px; }
.oasis-sessions .oasis-card-head { padding-bottom: 8px; }
.oasis-sessions .oasis-card-head h3 span { font-weight: 480; margin-left: 3px; }
.oasis-session { padding-block: 2px; border-top: 1px solid var(--oasis-b1); }
.oasis-session-summary {
  width: 100%; display: grid; align-items: center; grid-template-columns: 46px minmax(0,1fr) minmax(64px, auto) 16% auto 12px;
  gap: 14px; font: inherit; border: 1px solid transparent; color: inherit; background: none;
  padding: 11px 6px; border-radius: var(--oasis-r-sm); cursor: pointer; text-align: left;
  transition: background-color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease);
}
.oasis-session-summary:hover { background: var(--oasis-s2); border-color: var(--oasis-b1); }
.oasis-session-title { display: flex; flex-direction: column; gap: 2px; }
.oasis-session-title strong { font-weight: 570; }
.oasis-source {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  background: var(--oasis-s2); border-radius: 5px; padding: 4px 0;
  color: var(--oasis-fg2); font: 550 10.5px var(--oasis-mono); letter-spacing: .03em;
}
.oasis-session-status { display: flex; gap: 6px; align-items: center; font-size: 11.5px; color: var(--oasis-accent); }
.oasis-session-status[data-state="idle"] { color: var(--oasis-fg3); }
.oasis-session-status[data-state="waiting"] { color: var(--oasis-warn); font-weight: 600; }
.oasis-session-status[data-state="waiting"] .oasis-led { box-shadow: 0 0 0 3px color-mix(in srgb,currentColor 15%,transparent); }
.oasis-session-ctx, .oasis-session-cost { color: var(--oasis-fg2); font-size: 11.5px; }
.oasis-session-cost { text-align: right; min-width: 94px; }
.oasis-session-ctx { display: flex; flex-direction: column; gap: 5px; }
.oasis-session-agents { margin: 0 0 10px 56px; padding-left: 12px; border-left: 2px solid var(--oasis-b2); }
.oasis-session .oasis-item-detail { margin: 0 0 10px; }
.oasis-session .oasis-chevron { font-size: 18px; display: inline-block; transition: transform 160ms var(--oasis-ease); }
.oasis-session-summary[aria-expanded="true"] .oasis-chevron { transform: rotate(90deg); }
.oasis-error { color: var(--oasis-err); }

.oasis-kpi-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1px;
  background: var(--oasis-b1); border: 1px solid var(--oasis-b1);
  border-radius: var(--oasis-r-xl); box-shadow: var(--oasis-card-shadow); overflow: hidden;
}
.oasis-kpi-bay {
  position: relative; display: flex; flex-direction: column; gap: 5px;
  padding: 18px 16px 14px; background: var(--oasis-s1); min-width: 0;
}
.oasis-kpi-bay::before {
  content: ""; position: absolute; top: 10px; left: 16px; width: 18px; height: 2px;
  border-radius: 1px; background: var(--kpi-tick, var(--oasis-b2));
}
.oasis-kpi-bay[data-tone="tokens"] { --kpi-tick: color-mix(in srgb, var(--oasis-fg) 26%, transparent); }
.oasis-kpi-bay[data-tone="cache"] { --kpi-tick: var(--oasis-ok); }
.oasis-kpi-bay[data-tone="speed"] { --kpi-tick: var(--oasis-accent); }
.oasis-kpi-bay[data-tone="cost"] { --kpi-tick: var(--oasis-week); }
.oasis-kpi-bay .oasis-kv-label {
  font: 600 10px/1.25 var(--oasis-mono); letter-spacing: .07em; text-transform: uppercase; color: var(--oasis-fg3);
}
.oasis-kpi-bay .oasis-kv-val {
  font: 620 clamp(22px, 3cqi, 28px)/1.08 var(--oasis-font); letter-spacing: -.035em; font-variant-numeric: tabular-nums;
}
.oasis-kpi-sub { font: 500 11px/1.3 var(--oasis-mono); color: var(--oasis-fg3); font-variant-numeric: tabular-nums; }
.oasis-page .oasis-explorer .oasis-query {
  padding: 7px 8px; border-radius: var(--oasis-r-lg);
  background: color-mix(in srgb, var(--oasis-fg) 2.5%, var(--oasis-s1));
  border: 1px solid var(--oasis-b1); box-shadow: var(--oasis-input-shadow);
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
  margin-top: 2px; padding: 8px 10px; border-radius: var(--oasis-r-md);
  background: color-mix(in srgb, var(--oasis-fg) 2.5%, var(--oasis-s0)); border: 1px solid var(--oasis-b1);
}
.oasis-card.oasis-activity .oasis-day-selection time { font-size: 12px; font-weight: 600; letter-spacing: -.01em; }
.oasis-card.oasis-quota .oasis-quota-values { gap: 4px; }
.oasis-card.oasis-quota .oasis-quota-row { display: flex; flex-direction: column; gap: 2px; padding: 5px 0; }
.oasis-card.oasis-quota .oasis-quota-row + .oasis-quota-row { border-top: 1px solid var(--oasis-b1); padding-top: 9px; }
.oasis-card.oasis-quota .oasis-quota-top { display: flex; align-items: baseline; gap: 7px; min-width: 0; }
.oasis-card.oasis-quota .oasis-quota-top i { width: 3.5px; height: 12px; border-radius: 2px; align-self: center; flex-shrink: 0; }
.oasis-card.oasis-quota .oasis-quota-top span {
  font-size: 12px; font-weight: 530; color: var(--oasis-fg2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.oasis-card.oasis-quota .oasis-quota-top strong {
  margin-left: auto; font-size: clamp(18px, 5.8cqi, 26px); font-weight: 620;
  letter-spacing: -.035em; line-height: 1.08; color: var(--oasis-fg); white-space: nowrap;
}
.oasis-card.oasis-quota .oasis-quota-row time {
  padding-left: 10.5px; font: 500 10.5px/1.3 var(--oasis-mono); color: var(--oasis-fg3);
}
.oasis-card.oasis-quota .oasis-pace {
  align-items: center; padding: 7px 10px; margin-top: 2px; border-top: 0; border-radius: var(--oasis-r-md);
  background: color-mix(in srgb, var(--oasis-fg) 2.6%, var(--oasis-s0)); border: 1px solid var(--oasis-b1);
}
.oasis-card.oasis-quota .oasis-pace strong {
  padding: 1.5px 7px; border-radius: 5px; font: 600 11px/1.35 var(--oasis-mono);
  background: color-mix(in srgb, var(--oasis-accent) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--oasis-accent) 28%, transparent); color: var(--oasis-accent);
}
.oasis-card.oasis-quota .oasis-pace strong[data-below="true"] {
  background: color-mix(in srgb, var(--oasis-warn) 12%, transparent);
  border-color: color-mix(in srgb, var(--oasis-warn) 32%, transparent); color: var(--oasis-warn);
}
@container quota (max-width: 220px) {
  .oasis-card.oasis-quota .oasis-quota-top strong { font-size: 16px; }
}
.oasis-preferences .oasis-switch { flex-direction: row-reverse; justify-content: space-between; font-size: 13px; padding: 6px 0; }
.oasis-preferences .oasis-between { padding-block: 4px; }
.oasis-preferences .oasis-muted { font-size: 13px; color: inherit; }
.oasis-preferences > label { border-top: 1px solid var(--oasis-b1); padding-top: 14px; }

@container content (min-width: 730px) {
  .oasis-overview[data-focus-first="true"] { grid-template-columns: minmax(0,1.12fr) minmax(0,.94fr); }
  .oasis-card.oasis-sessions { padding: 10px 0; background: transparent; border: 0; box-shadow: none; }
  .oasis-sessions .oasis-card-head h3 { font-size: 16px; letter-spacing: -.02em; }
  .oasis-session-summary { padding: 14px 8px; }
}
@container content (min-width: 920px) {
  .oasis-session-ctx { flex-direction: row; align-items: center; gap: 10px; }
  .oasis-session-ctx > span:last-child { flex-shrink: 0; }
}
@container content (max-width: 729px) {
  .oasis-overview { grid-template-columns: minmax(0,1fr); gap: 12px; }
  .oasis-focus::after { background: linear-gradient(90deg, var(--lake) 0%, color-mix(in srgb,var(--lake) 95%,transparent) 26%, color-mix(in srgb,var(--lake) 70%,transparent) 46%, color-mix(in srgb,var(--lake) 32%,transparent) 66%, color-mix(in srgb,var(--lake) 8%,transparent) 82%, transparent 94%); }
  .oasis-card.oasis-focus { min-height: clamp(154px, 35cqi, 222px); padding: 16px; }
  .oasis-session-summary { grid-template-columns: minmax(0,1fr) auto auto; gap: 7px; padding: 10px 0; }
  .oasis-session-title { grid-area: 1 / 1 / 2 / 3; }
  .oasis-session-status { grid-area: 1 / 3; justify-self: end; }
  .oasis-source { grid-area: 2 / 3; justify-self: end; padding: 2px 5px; font-size: 10px; }
  .oasis-session-ctx { grid-area: 2 / 1; gap: 3px; }
  .oasis-session-cost { grid-area: 2 / 2; min-width: 0; }
  .oasis-session .oasis-chevron { display: none; }
  .oasis-session-agents { margin-left: 3px; }
  .oasis-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; }
  .oasis-kpi-bay { padding: 17px 12px 11px; }
  .oasis-kpi-bay::before { left: 12px; }
}
@container content (max-width: 325px) {
  .oasis-session-cost { font-size: 10.5px; }
}

.oasis-theme-sliders { gap: 16px 30px; padding-block: 8px; }
.oasis-theme-sliders .oasis-slider { grid-template-columns: minmax(0,1fr) auto; font-size: 12px; }
.oasis-theme-sliders input { grid-column: 1/-1; grid-row: 2; margin: 4px 0; }
.oasis-custom-css summary { font-weight: 560; }
.oasis-custom-css[open] summary { margin-bottom: 12px; }
.oasis-custom-css textarea { min-height: 180px; }
.oasis-market { gap: 10px; }
.oasis-market-grid { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 192px), 1fr)); }
.oasis-market-tile {
  position: relative; display: flex; flex-direction: column; gap: 7px; padding: 10px 12px;
  border-radius: var(--oasis-r-md); border: 1px solid var(--oasis-b1);
  background: color-mix(in srgb, var(--oasis-fg) 2.2%, var(--oasis-s0)); color: inherit; font: inherit;
  cursor: pointer; text-align: left; font-variant-numeric: tabular-nums;
  transition: border-color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-market-tile:hover { border-color: var(--oasis-b2); background: var(--oasis-s2); }
.oasis-market-tile[data-pin="1"] {
  border-color: var(--oasis-b1);
  background: color-mix(in srgb, var(--oasis-accent) 4.5%, var(--oasis-s1));
  box-shadow: inset 2px 0 0 var(--oasis-accent);
}
.oasis-market-top, .oasis-market-bot { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; min-width: 0; flex-wrap: nowrap; }
.oasis-market-name { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oasis-market-code { font-size: 10px; color: var(--oasis-fg3); font-family: var(--oasis-mono); letter-spacing: .02em; margin-left: auto; flex-shrink: 0; white-space: nowrap; }
.oasis-market-price { margin-left: auto; font-size: 15px; font-weight: 620; letter-spacing: -.025em; white-space: nowrap; flex-shrink: 0; }
.oasis-market-chg {
  font-size: 10.5px; font-weight: 620; padding: 1.5px 6px; border-radius: 5px;
  border: 1px solid transparent; white-space: nowrap; flex-shrink: 0;
}
.oasis-market-chg[data-dir="up"] { color: var(--oasis-ok); background: color-mix(in srgb, var(--oasis-ok) 12%, transparent); border-color: color-mix(in srgb, var(--oasis-ok) 26%, transparent); }
.oasis-market-chg[data-dir="dn"] { color: var(--oasis-err); background: color-mix(in srgb, var(--oasis-err) 12%, transparent); border-color: color-mix(in srgb, var(--oasis-err) 26%, transparent); }
.oasis-market-chg[data-dir="flat"] { color: var(--oasis-fg3); background: var(--oasis-s1); border-color: var(--oasis-b1); }
.oasis-market-edit { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; border-top: 1px solid var(--oasis-b1); }
.oasis-market-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.oasis-market-chips .oasis-btn[data-active="true"] { background: var(--oasis-accent); color: var(--oasis-accent-fg); border-color: transparent; }
`;
