export const STUDIO_FULL_LAYOUT_STYLES = `
.oasis-shell[data-layout="full"],
.oasis-shell[data-layout="full"] *,
.oasis-shell[data-layout="full"] *::before,
.oasis-shell[data-layout="full"] *::after { box-sizing: border-box; }

.oasis-shell[data-layout="full"] {
  display: flex; flex-direction: row; min-height: 100%; height: 100%;
  width: 100%; max-width: 100%; overflow-x: hidden;
  background: var(--oasis-s0); color: var(--oasis-fg);
}
.oasis-shell[data-layout="full"] .oasis-card { padding: 14px 16px; gap: 11px; }
.oasis-shell[data-layout="full"] .oasis-kv-val { font-size: clamp(18px, 1.8vw, 22px); }

.oasis-rail {
  width: 204px; flex-shrink: 0; display: flex; flex-direction: column; gap: 8px;
  padding: 14px 10px; background: var(--oasis-s1); border-right: 1px solid var(--oasis-b1);
  position: sticky; top: 0; align-self: flex-start; min-height: 100%;
}
.oasis-rail-brand {
  display: flex; align-items: center; gap: 8px; padding: 2px 8px 10px;
  border-bottom: 1px solid var(--oasis-b1); font-weight: 600; font-size: 13px; letter-spacing: -0.01em;
}
.oasis-rail-nav { display: flex; flex-direction: column; gap: 2px; flex: 1; }
.oasis-rail-item {
  position: relative; display: flex; align-items: center; gap: 8px; width: 100%; text-align: left;
  padding: 7px 9px 7px 11px; border-radius: var(--oasis-r-md); border: 1px solid transparent;
  background: transparent; color: var(--oasis-fg2); cursor: pointer;
  font: 520 12px/1.2 var(--oasis-font);
  transition: background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease);
}
.oasis-rail-item:hover { background: var(--oasis-s2); color: var(--oasis-fg); }
.oasis-rail-item[data-active="true"] {
  background: var(--oasis-accent-soft); color: var(--oasis-accent);
  border-color: color-mix(in srgb, var(--oasis-accent) 28%, transparent);
}
.oasis-rail-item[data-active="true"]::before {
  content: ""; position: absolute; left: 2px; top: 6px; bottom: 6px; width: 2.5px;
  border-radius: 999px; background: var(--oasis-accent);
}
.oasis-rail-foot { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--oasis-b1); }

.oasis-full-content {
  flex: 1; min-width: 0; max-width: 100%; display: flex; flex-direction: column;
  overflow-y: auto; overflow-x: hidden;
}
.oasis-full-topbar {
  position: sticky; top: 0; z-index: 20; display: flex; align-items: center;
  justify-content: space-between; gap: 10px; flex-wrap: wrap;
  width: 100%; max-width: 100%; min-width: 0; padding: 10px 20px;
  background: color-mix(in srgb, var(--oasis-s0) 86%, transparent);
  backdrop-filter: blur(12px) saturate(1.25); border-bottom: 1px solid var(--oasis-b1);
}
.oasis-full-main {
  flex: 1; width: 100%; max-width: min(1520px, 100%); margin: 0 auto;
  padding: 16px 20px 28px; display: flex; flex-direction: column; gap: 14px; min-width: 0;
}

.oasis-kpi-grid { display: grid; gap: 10px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
@container (max-width: 580px) { .oasis-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

.oasis-bento-12 { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 12px; }
.oasis-span-4 { grid-column: span 4; }
.oasis-span-5 { grid-column: span 5; }
.oasis-span-6 { grid-column: span 6; }
.oasis-span-7 { grid-column: span 7; }
.oasis-span-8 { grid-column: span 8; }
.oasis-span-12 { grid-column: span 12; }

.oasis-orb-stage {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 4px; border-radius: 50%; flex-shrink: 0;
  background: radial-gradient(circle, color-mix(in srgb, var(--oasis-accent) 16%, transparent) 0%, transparent 72%);
}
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
  margin-top: 6px; padding: 8px 10px; border-radius: var(--oasis-r-md);
  background: var(--oasis-s0); border: 1px solid var(--oasis-b1); font-size: 10.5px;
}
.oasis-legend-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
.oasis-chevron {
  display: inline-block; color: var(--oasis-fg3); font-size: 12px; line-height: 1;
  transition: transform 140ms var(--oasis-ease); flex-shrink: 0;
}
.oasis-chevron[data-open="true"] { transform: rotate(90deg); color: var(--oasis-accent); }

.oasis-switch {
  position: relative; display: inline-flex; align-items: center; gap: 8px;
  cursor: pointer; font-size: 11.5px; user-select: none;
}
.oasis-switch input {
  position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; pointer-events: none;
}
.oasis-switch-track {
  position: relative; width: 32px; height: 18px; border-radius: 999px; flex-shrink: 0;
  background: var(--oasis-s4); border: 1px solid var(--oasis-b2);
  box-shadow: var(--oasis-input-shadow);
  transition: background-color 150ms var(--oasis-ease), border-color 150ms var(--oasis-ease);
}
.oasis-switch-track::after {
  content: ""; position: absolute; top: 1px; left: 1px; width: 14px; height: 14px;
  border-radius: 50%; background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.24);
  transition: transform 150ms var(--oasis-ease);
}
.oasis-switch input:checked + .oasis-switch-track {
  background: var(--oasis-accent); border-color: transparent;
}
.oasis-switch input:checked + .oasis-switch-track::after { transform: translateX(14px); }
.oasis-switch input:focus-visible + .oasis-switch-track { box-shadow: var(--oasis-focus-ring); }

.oasis-slider input[type="range"] {
  -webkit-appearance: none; appearance: none; height: 5px; border-radius: 999px;
  background: var(--oasis-s4); outline: none;
}
.oasis-slider input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none; width: 14px; height: 14px; border-radius: 50%;
  background: var(--oasis-s1); border: 2px solid var(--oasis-accent);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.24); cursor: pointer;
  transition: transform 110ms var(--oasis-ease);
}
.oasis-slider input[type="range"]::-webkit-slider-thumb:hover { transform: scale(1.12); }
.oasis-slider input[type="range"].oasis-hue-range {
  height: 7px;
  background: linear-gradient(90deg, #e05252 0%, #d49635 17%, #4db86b 33%, #2fa6a6 50%, #4b7be5 67%, #9c5ce6 83%, #e05252 100%);
  border: 1px solid rgba(128, 128, 128, 0.24);
}
.oasis-slider input[type="range"].oasis-hue-range::-webkit-slider-thumb {
  border-color: #ffffff; background: var(--oasis-accent);
}

.oasis-search-wrap { position: relative; display: flex; align-items: center; max-width: 240px; width: 100%; }
.oasis-search-wrap .oasis-input { padding-right: 26px; }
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

@media (max-width: 920px) {
  .oasis-shell[data-layout="full"] { flex-direction: column; }
  .oasis-rail { width: 100%; position: static; min-height: auto; border-right: 0; border-bottom: 1px solid var(--oasis-b1); padding: 8px 12px; }
  .oasis-rail-nav { flex-direction: row; flex-wrap: wrap; }
  .oasis-rail-item { width: auto; }
  .oasis-rail-item[data-active="true"]::before { left: 8px; right: 8px; top: auto; bottom: 0; width: auto; height: 2px; }
  .oasis-bento-12 > * { grid-column: span 12; }
}
`;
