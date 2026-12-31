export const STUDIO_FULL_LAYOUT_STYLES = `
.oasis-piano-stage {
  width: 100%; border-radius: var(--oasis-r-lg); overflow: hidden;
  border: 1px solid var(--oasis-b1); background: var(--oasis-s0);
  box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.08), inset 0 0 0 1px rgba(255, 255, 255, 0.03);
  cursor: pointer; touch-action: none;
}
[data-oasis-scheme="dark"] .oasis-piano-stage {
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.42), inset 0 0 0 1px rgba(255, 255, 255, 0.04);
}
.oasis-item-detail {
  margin-top: 6px; padding: 8px 10px; border-radius: var(--oasis-r-sm);
  background: color-mix(in srgb, var(--oasis-fg) 2.8%, var(--oasis-s1));
  border-top: 1px solid var(--oasis-b1); font-size: 11px;
}
.oasis-legend-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
.oasis-chevron {
  display: inline-block; color: var(--oasis-fg3); font-size: 12px; line-height: 1;
  transition: transform 140ms var(--oasis-ease); flex-shrink: 0;
}
.oasis-chevron[data-open="true"] { transform: rotate(90deg); color: var(--oasis-accent); }

.oasis-switch {
  position: relative; display: inline-flex; align-items: center; gap: 9px;
  cursor: pointer; font-size: 12px; user-select: none;
  transition: opacity 140ms var(--oasis-ease);
}
.oasis-switch-btn {
  border: 0; background: transparent; padding: 0; margin: 0; color: inherit; font: inherit;
}
.oasis-switch input {
  position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; pointer-events: none;
}
.oasis-switch-track {
  position: relative; width: 36px; height: 20px; border-radius: 999px; flex-shrink: 0;
  background: color-mix(in srgb, var(--oasis-fg) 15%, var(--oasis-s1)); border: 1px solid var(--oasis-b2);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.14);
  transition: background-color 150ms var(--oasis-ease), border-color 150ms var(--oasis-ease), box-shadow 150ms var(--oasis-ease);
}
[data-oasis-scheme="dark"] .oasis-switch-track { background: var(--oasis-s4); box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35); }
.oasis-switch-track::after {
  content: ""; position: absolute; top: 1px; left: 1px; width: 16px; height: 16px;
  border-radius: 999px; background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.26), 0 0 0 0.5px rgba(0, 0, 0, 0.06);
  transition: transform 160ms var(--oasis-ease), width 110ms var(--oasis-ease), background-color 150ms var(--oasis-ease);
}
[data-oasis-scheme="dark"] .oasis-switch-track::after { background: color-mix(in srgb, var(--oasis-fg) 96%, var(--oasis-s1)); }
.oasis-switch:active:not(:has(input:disabled)):not(:disabled) .oasis-switch-track::after { width: 19px; }
.oasis-switch:hover:not(:has(input:disabled)):not(:disabled) .oasis-switch-track { border-color: color-mix(in srgb, var(--oasis-fg) 26%, transparent); }
.oasis-switch input:checked + .oasis-switch-track,
.oasis-switch[aria-checked="true"] .oasis-switch-track {
  background: var(--oasis-accent); border-color: transparent;
  box-shadow: inset 0 1px 1px rgba(0, 0, 0, 0.16);
}
.oasis-switch input:checked + .oasis-switch-track::after,
.oasis-switch[aria-checked="true"] .oasis-switch-track::after {
  transform: translateX(16px); background: var(--oasis-accent-fg);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.32);
}
.oasis-switch:active:not(:has(input:disabled)):not(:disabled) input:checked + .oasis-switch-track::after,
.oasis-switch[aria-checked="true"]:active:not(:disabled) .oasis-switch-track::after { transform: translateX(13px); }
.oasis-switch:has(input:disabled), .oasis-switch-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.oasis-switch input:disabled + .oasis-switch-track { opacity: 0.72; }
.oasis-switch input:focus-visible + .oasis-switch-track,
.oasis-switch-btn:focus-visible .oasis-switch-track { box-shadow: var(--oasis-focus-ring); }

.oasis-slider input[type="range"] {
  -webkit-appearance: none; appearance: none; height: 4px; border-radius: 999px;
  background: var(--oasis-s4); outline: none;
}
.oasis-slider input[type="range"]:focus-visible { outline: none; }
.oasis-slider input[type="range"]:focus-visible::-webkit-slider-thumb { box-shadow: var(--oasis-focus-ring); }
.oasis-slider input[type="range"]:focus-visible::-moz-range-thumb { box-shadow: var(--oasis-focus-ring); }
.oasis-slider input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none; width: 15px; height: 15px; border-radius: 50%;
  background: #ffffff; border: 1px solid color-mix(in srgb, var(--oasis-accent) 55%, rgba(0, 0, 0, 0.16));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.26), 0 0 0 0.5px rgba(0, 0, 0, 0.06); cursor: pointer;
  transition: transform 110ms var(--oasis-ease), box-shadow 110ms var(--oasis-ease);
}
.oasis-slider input[type="range"]::-moz-range-thumb {
  width: 15px; height: 15px; border-radius: 50%; box-sizing: border-box;
  background: #ffffff; border: 1px solid color-mix(in srgb, var(--oasis-accent) 55%, rgba(0, 0, 0, 0.16));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.26), 0 0 0 0.5px rgba(0, 0, 0, 0.06); cursor: pointer;
  transition: transform 110ms var(--oasis-ease), box-shadow 110ms var(--oasis-ease);
}
.oasis-slider input[type="range"]::-moz-range-track { background: transparent; border: 0; }
.oasis-slider input[type="range"]::-webkit-slider-thumb:hover { transform: scale(1.14); }
.oasis-slider input[type="range"]::-moz-range-thumb:hover { transform: scale(1.14); }
.oasis-slider input[type="range"].oasis-hue-range {
  height: 7px;
  background: linear-gradient(90deg, #e05252 0%, #d49635 17%, #4db86b 33%, #2fa6a6 50%, #4b7be5 67%, #9c5ce6 83%, #e05252 100%);
  background: linear-gradient(in oklch longer hue to right, oklch(0.66 0.16 0), oklch(0.66 0.16 360));
  border: 1px solid rgba(128, 128, 128, 0.24);
}
.oasis-slider input[type="range"].oasis-chroma-range {
  height: 6px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--oasis-fg3) 55%, var(--oasis-s2)) 0%, var(--oasis-slider-accent, var(--oasis-accent)) 100%);
  border: 1px solid rgba(128, 128, 128, 0.2);
}
.oasis-slider input[type="range"].oasis-lightness-range {
  height: 6px;
  background: linear-gradient(90deg, var(--oasis-slider-s0, #121418) 0%, var(--oasis-slider-s4, #e6e8ec) 100%);
  border: 1px solid rgba(128, 128, 128, 0.2);
}
.oasis-slider input[type="range"].oasis-contrast-range {
  height: 6px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--oasis-fg3) 34%, var(--oasis-s2)) 0%, var(--oasis-fg) 100%);
  border: 1px solid rgba(128, 128, 128, 0.2);
}
.oasis-slider input[type="range"].oasis-hue-range::-webkit-slider-thumb,
.oasis-slider input[type="range"].oasis-chroma-range::-webkit-slider-thumb {
  border-color: var(--oasis-s1); background: var(--oasis-slider-accent, var(--oasis-accent));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--oasis-fg) 32%, transparent), 0 1px 4px rgba(0, 0, 0, 0.34);
}
.oasis-slider input[type="range"].oasis-hue-range::-moz-range-thumb,
.oasis-slider input[type="range"].oasis-chroma-range::-moz-range-thumb {
  border-color: var(--oasis-s1); background: var(--oasis-slider-accent, var(--oasis-accent));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--oasis-fg) 32%, transparent), 0 1px 4px rgba(0, 0, 0, 0.34);
}

.oasis-search-clear {
  position: absolute; right: 5px; top: 50%; transform: translateY(-50%);
  border: 0; background: transparent; color: var(--oasis-fg3); cursor: pointer;
  width: 18px; height: 18px; border-radius: 4px; display: inline-flex;
  align-items: center; justify-content: center; font-size: 13px; line-height: 1;
}
.oasis-search-clear:hover { background: var(--oasis-s2); color: var(--oasis-fg); }

.oasis-toast-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 10px; border-radius: var(--oasis-r-sm); font-size: 11px;
  background: var(--oasis-s2); border: 1px solid var(--oasis-b2); color: var(--oasis-fg);
}
.oasis-spin { display: inline-block; animation: oasis-rotate 0.8s linear infinite; }
@keyframes oasis-rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

.oasis-shell {
  --oasis-head-inset: 56px;
  container: studio / inline-size; contain: layout paint style;
  isolation: isolate; position: relative; display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-rows: auto auto minmax(0, 1fr);
  height: 100%; width: 100%; overflow: hidden;
  background: var(--oasis-s0); color: var(--oasis-fg);
  font: 400 13px/1.48 var(--oasis-font); -webkit-font-smoothing: antialiased; font-variant-numeric: tabular-nums;
}
.oasis-shell[data-native="true"] { --oasis-rail-bg: var(--sidebar, var(--oasis-s0)); }
.oasis-shell[data-native="true"][data-oasis-scheme="dark"] { --oasis-rail-bg: var(--sidebar, var(--oasis-s0)); }
.oasis-shell[data-layout="full"] { height: 100%; }
.oasis-shell[data-layout="sidecar"] :is(.oasis-header,.oasis-matches,.oasis-toast-bar){backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
.oasis-shell[data-layout="sidecar"] .oasis-rail{grid-area:2/1/3/-1;width:auto;padding:6px 10px;background:var(--oasis-s0);overflow-y:visible;border:none;border-bottom:1px solid var(--oasis-b1)}
.oasis-shell[data-layout="sidecar"] :is(.oasis-rail .oasis-brand,.oasis-nav-label,.oasis-nav-mode,.oasis-nav-group,.oasis-settings-list,.oasis-header h1){display:none}
.oasis-shell[data-layout="sidecar"] .oasis-header{grid-area:1/1/2/-1;min-height:50px;padding:8px 10px;gap:6px;background:var(--oasis-s0);border-bottom:1px solid color-mix(in srgb,var(--oasis-b1) 55%,transparent)}
.oasis-shell[data-layout="sidecar"] .oasis-header .oasis-brand{display:flex;font-size:15px;gap:4px}
.oasis-shell[data-layout="sidecar"] .oasis-main{--oasis-head-inset:0px;grid-area:3/1/4/-1;scroll-padding-top:12px}
.oasis-shell[data-layout="sidecar"] .oasis-nav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px}
.oasis-shell[data-layout="sidecar"] .oasis-rail-item{position:relative;flex-direction:column;align-items:center;font-size:11px;gap:3px;padding:7px 4px;border-radius:9px}
.oasis-shell[data-layout="sidecar"] .oasis-nav-pending{position:absolute;top:5px;inset-inline-start:calc(50% + 8px);width:6px;min-width:0;height:6px;padding:0;overflow:hidden;font-size:0;background:var(--oasis-accent)}
.oasis-shell[data-layout="sidecar"] .oasis-rail-item span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-shell[data-layout="sidecar"] .oasis-rail-item[aria-current]{background:var(--oasis-seg-thumb-bg);color:var(--oasis-fg);box-shadow:var(--oasis-seg-thumb-shadow)}
.oasis-shell[data-layout="sidecar"] .oasis-settings-tab{display:flex}
.oasis-shell[data-layout="sidecar"] .oasis-settings-picker-bar{display:block;padding:8px 0;border-top:1px solid var(--oasis-b1)}
.oasis-shell[data-layout="sidecar"] .oasis-settings-picker{width:100%;background-color:var(--oasis-s1)}
.oasis-shell[data-layout="sidecar"] .oasis-topbar-search{flex:1;max-width:235px}
.oasis-shell *, .oasis-shell *::before, .oasis-shell *::after {
  min-width: 0;
  scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--oasis-fg) 20%, transparent) transparent;
}
.oasis-shell :where(p, li, pre, code, .oasis-muted, .oasis-item-detail, .oasis-mode-detail) {
  overflow-wrap: break-word;
}
.oasis-shell svg { flex-shrink: 0; }
.oasis-shell input[type="checkbox"] { accent-color: var(--oasis-accent); }
.oasis-shell ::selection { background: color-mix(in srgb, var(--oasis-accent) 26%, transparent); }
.oasis-shell summary { cursor: pointer; }
.oasis-shell :where(button, summary, [tabindex="0"]):focus-visible {
  outline: none; box-shadow: var(--oasis-focus-ring);
}

.oasis-header {
  display: flex; align-items: center; gap: 10px;
  grid-area: 1 / 2; z-index: 4; padding: 0 clamp(22px, 2.8cqi, 36px); min-height: 56px;
  background: color-mix(in srgb, var(--oasis-s0) 84%, transparent);
  backdrop-filter: blur(18px) saturate(145%); -webkit-backdrop-filter: blur(18px) saturate(145%);
  border-bottom: 1px solid color-mix(in srgb, var(--oasis-b1) 70%, transparent);
}
.oasis-header h1 { font-size: 16px; line-height: 1.25; font-weight: 600; letter-spacing: -.025em; margin: 0; }
.oasis-connection {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 999px;
  font-size: 11px; font-weight: 500; color: var(--oasis-warn);
  background: color-mix(in srgb, var(--oasis-warn) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--oasis-warn) 24%, transparent);
}
.oasis-connection .oasis-led { color: var(--oasis-warn); flex-shrink: 0; }
.oasis-connection[data-state="connecting"] {
  color: var(--oasis-fg3); background: var(--oasis-s2); border-color: var(--oasis-b1);
}
.oasis-connection[data-state="connecting"] .oasis-led { color: var(--oasis-fg3); opacity: .72; }
.oasis-connection[data-online="true"] {
  color: var(--oasis-fg3); padding: 2px 8px;
  background: transparent; border-color: transparent;
}
.oasis-connection[data-online="true"] .oasis-led {
  color: var(--oasis-ok); box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--oasis-ok) 22%, transparent);
}
.oasis-icon-btn {
  border: none; border-radius: var(--oasis-r-sm); padding: 0; cursor: pointer;
  display: inline-grid; place-items: center; color: var(--oasis-fg2); background: transparent;
  width: 30px; height: 30px; flex: 0 0 30px;
  transition: background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), transform 90ms var(--oasis-ease);
}
.oasis-icon-btn:hover:not(:disabled) { color: var(--oasis-fg); background: var(--oasis-s2); }
.oasis-icon-btn:active:not(:disabled) { transform: scale(0.95); }
.oasis-icon-btn:disabled { opacity: .6; cursor: progress; }
.oasis-brand { display: flex; align-items: center; font-size: 15px; font-weight: 600; letter-spacing: -.025em; gap: 7px; }
.oasis-header .oasis-brand { display: none; }

.oasis-topbar-search { position: relative; margin-left: auto; width: min(42%, 286px); display: flex; align-items: center; }
.oasis-topbar-search > svg { position: absolute; left: 11px; pointer-events: none; color: var(--oasis-fg3); }
.oasis-topbar-search .oasis-input {
  text-overflow: ellipsis; padding-inline: 32px 32px; border-radius: 999px;
  min-height: 31px; background: color-mix(in srgb, var(--oasis-fg) 4%, var(--oasis-s0));
}
.oasis-topbar-search kbd {
  position: absolute; right: 8px; pointer-events: none; color: var(--oasis-fg3);
  background: color-mix(in srgb, var(--oasis-fg) 6%, transparent); border: 1px solid var(--oasis-b1); border-radius: 999px; text-align: center;
  min-width: 19px; height: 19px; padding: 0 5px; font: 500 11px/17px var(--oasis-mono);
}
.oasis-topbar-search:focus-within kbd { display: none; }
.oasis-search-chip {
  display: grid; place-items: center; width: 17px; height: 17px; flex: none;
  border-radius: 5px; box-shadow: inset 0 0 0 1px var(--oasis-b2);
}
.oasis-search-chip::after { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.oasis-matches {
  position: absolute; top: calc(100% + 6px); right: 0;
  width: max(100%, min(315px, 68cqi)); max-width: calc(100cqi - 24px);
  padding: 6px; max-height: min(350px, 60vh); overflow: auto;
  background: color-mix(in srgb, var(--oasis-s2) 96%, var(--oasis-s0));
  backdrop-filter: blur(22px) saturate(165%); -webkit-backdrop-filter: blur(22px) saturate(165%);
  border: 1px solid var(--oasis-b2); border-radius: var(--oasis-r-xl);
  box-shadow: var(--oasis-hi-edge), var(--oasis-shadow-float, 0 6px 20px rgba(0,0,0,.10), 0 18px 42px -12px rgba(0,0,0,.20));
}
.oasis-matches > div { padding: 8px; display: flex; align-items: center; gap: 8px; border-radius: var(--oasis-r-sm); }
.oasis-match-label { display: flex; flex-direction: column; gap: 2px; }
.oasis-match-label > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oasis-match-label small { color: var(--oasis-fg3); font-size: 11px; }
.oasis-matches [role="option"] { cursor: pointer; transition: background-color 110ms var(--oasis-ease); }
.oasis-matches [role="option"]:hover { background: color-mix(in srgb, var(--oasis-fg) 6.5%, transparent); }
.oasis-matches [aria-selected="true"] { background: var(--oasis-accent-soft); color: var(--oasis-accent); }

.oasis-rail {
  grid-area: 1 / 1 / -1 / 2; width: clamp(184px, 18.5cqi, 228px); padding: 0 13px 22px;
  background: var(--oasis-rail-bg, color-mix(in srgb, var(--oasis-s1) 76%, var(--oasis-s0)));
  border-right: 1px solid var(--oasis-b1); overflow-y: auto;
}
.oasis-rail .oasis-brand { height: 56px; margin: 0 6px 6px; }
.oasis-nav, .oasis-settings-list { display: flex; flex-direction: column; gap: 3px; }
.oasis-nav-label {
  margin: 0 12px 5px; font-size: 11px; font-weight: 500; color: var(--oasis-fg3); letter-spacing: .01em;
}
.oasis-settings-list { margin-top: clamp(12px, 2vh, 22px); gap: 2px; }
.oasis-settings-list .oasis-rail-item { padding-block: 7px; font-size: 13px; }
.oasis-rail-item span { text-wrap: pretty; overflow-wrap: break-word; }
.oasis-nav-pending {
  flex: none; margin-inline-start: auto; padding: 0 5px; min-width: 18px; border-radius: 9px;
  font: 600 11px/18px var(--oasis-font); font-variant-numeric: tabular-nums; text-align: center;
  background: var(--oasis-accent-soft); color: var(--oasis-accent);
}
.oasis-nav-mode { margin-inline-start: auto; font-size: 11px; color: var(--oasis-fg3); font-weight: 500; white-space: nowrap; }
.oasis-rail-item[aria-current] .oasis-nav-mode { color: inherit; }
.oasis-rail-item {
  position: relative; display: flex; align-items: center; gap: 9px; padding: 7.5px 10px;
  font: 500 13px/1.35 var(--oasis-font); text-align: left;
  border: none; border-radius: var(--oasis-r-sm); background: transparent; color: var(--oasis-fg2);
  cursor: pointer; transition: background-color var(--oasis-dur-press) var(--oasis-ease), color var(--oasis-dur-press) var(--oasis-ease);
}
.oasis-rail-item svg { color: var(--oasis-fg3); transition: color var(--oasis-dur-press) var(--oasis-ease); }
.oasis-rail-item:hover { background: color-mix(in srgb, var(--oasis-fg) 5%, transparent); color: var(--oasis-fg); }
.oasis-rail-item[aria-current] {
  background: color-mix(in srgb, var(--oasis-accent) 11%, var(--oasis-s0));
  color: var(--oasis-fg); font-weight: 600;
  box-shadow: inset 2px 0 var(--oasis-accent);
}
.oasis-rail-item[aria-current] svg { color: var(--oasis-accent); }
[data-native="false"] .oasis-rail-item[aria-current] {
  background: color-mix(in srgb, var(--oasis-accent) 10%, var(--oasis-s0));
  color: var(--oasis-fg);
  box-shadow: inset 2px 0 var(--oasis-accent);
}
.oasis-settings-tab, .oasis-settings-picker-bar { display: none; }
.oasis-main {
  grid-area: 1 / 2 / -1 / 3; overflow-y: auto; overscroll-behavior: contain;
  outline: none; scroll-padding-top: 66px; container: content / inline-size; contain: layout paint;
}
.oasis-page {
  display: flex; flex-direction: column; gap: 20px; margin-inline: auto; max-width: 1120px;
  padding: calc(var(--oasis-head-inset) + 26px) clamp(22px, 2.8cqi, 36px) 44px;
}
.oasis-shell > .oasis-toast-bar {
  position: absolute; z-index: 3; bottom: 14px; right: 14px; max-width: min(440px, calc(100% - 28px));
  max-height: 40%; overflow: auto; padding-left: 14px; background: var(--oasis-glass, var(--oasis-s3));
  backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
  box-shadow: var(--oasis-hi-edge), var(--oasis-shadow-float, 0 8px 28px rgba(0,0,0,.16)); font-size: 12px; border-radius: var(--oasis-r-lg);
}
@container content (min-width: 610px) {
  .oasis-card { padding: 20px 22px; gap: 15px; }
  .oasis-card h3 { font-size: 15px; }
  .oasis-muted { font-size: 12px; }
  .oasis-grid { gap: 18px; }
}
@container studio (max-width: 749px) {
  .oasis-rail { grid-area: 2 / 1 / 3 / -1; width: auto; padding: 6px 10px; background: var(--oasis-s0); overflow-y: visible; border: none; border-bottom: 1px solid var(--oasis-b1); }
  .oasis-rail .oasis-brand, .oasis-nav-label, .oasis-nav-mode, .oasis-settings-list, .oasis-header h1 { display: none; }
  .oasis-header { grid-area: 1 / 1 / 2 / -1; min-height: 50px; padding: 8px 10px; gap: 6px; background: var(--oasis-s0); backdrop-filter: none; -webkit-backdrop-filter: none; border-bottom: 1px solid color-mix(in srgb, var(--oasis-b1) 55%, transparent); }
  .oasis-header .oasis-brand { display: flex; font-size: 15px; gap: 4px; }
  .oasis-main { --oasis-head-inset: 0px; grid-area: 3 / 1 / 4 / -1; scroll-padding-top: 12px; }
  .oasis-nav { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 3px; }
  .oasis-rail-item { position: relative; flex-direction: column; align-items: center; font-size: 11px; gap: 3px; padding: 7px 4px; border-radius: 9px; }
  .oasis-nav-pending { position: absolute; top: 5px; inset-inline-start: calc(50% + 8px); width: 6px; min-width: 0; height: 6px; padding: 0; overflow: hidden; font-size: 0; background: var(--oasis-accent); }
  .oasis-rail-item span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .oasis-rail-item[aria-current] { background: var(--oasis-seg-thumb-bg); color: var(--oasis-fg); box-shadow: var(--oasis-seg-thumb-shadow); }
  .oasis-settings-tab { display: flex; }
  .oasis-settings-picker-bar { display: block; padding: 8px 0; border-top: 1px solid var(--oasis-b1); }
  .oasis-settings-picker { width: 100%; background-color: var(--oasis-s1); }
  .oasis-topbar-search { flex: 1; max-width: 235px; }
}
@container studio (max-width: 480px) {
  .oasis-connection > span:last-child { display: none; }
  .oasis-connection, .oasis-connection[data-online="true"] { width: 20px; height: 20px; padding: 0; justify-content: center; flex-shrink: 0; margin-right: 2px; }
  .oasis-topbar-search kbd { display: none; }
  .oasis-shell[data-layout] .oasis-header { gap: 4px; flex-wrap: nowrap; }
  .oasis-header .oasis-pill { padding: 1px 6px; font-size: 11px; flex-shrink: 0; }
  .oasis-shell[data-layout] .oasis-topbar-search { margin-left: 4px; flex: 1 1 92px; min-width: 72px; }
  .oasis-topbar-search .oasis-input { font-size: 12px; min-height: 32px; padding-right: 28px; }
  .oasis-topbar-search .oasis-input:placeholder-shown { padding-right: 10px; }
  .oasis-matches { right: 0; width: min(315px, max(100%, calc(100cqi - 76px))); max-width: calc(100cqi - 76px); }
}
@container studio (max-width: 339px) {
  .oasis-shell[data-layout] .oasis-header .oasis-brand { font-size: 0; gap: 0; }
  .oasis-connection > span:last-child { display: none; }
  .oasis-connection, .oasis-connection[data-online="true"] { width: 20px; height: 20px; padding: 0; justify-content: center; flex-shrink: 0; }
  .oasis-shell[data-layout] .oasis-topbar-search { max-width: none; }
}
@container content (max-width: 609px) { .oasis-page { gap: 11px; padding: calc(var(--oasis-head-inset) + 12px) 10px 22px; } }
`;
