/** Final-pass visual polish layered over the base and full-layout Studio styles. */
export const STUDIO_REFINEMENT_STYLES = `
:root, :host, .oasis-shell {
  --oasis-focus-ring: 0 0 0 1px var(--oasis-accent), 0 0 0 4px color-mix(in srgb, var(--oasis-accent) 20%, transparent);
  --oasis-glow-accent: color-mix(in srgb, var(--oasis-accent) 28%, transparent);
  --oasis-hairline: color-mix(in srgb, var(--oasis-fg) 8%, transparent);
}

/* Selection + slim scrollbars */
.oasis-shell ::selection { background: color-mix(in srgb, var(--oasis-accent) 26%, transparent); color: inherit; }
.oasis-shell, .oasis-shell * { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--oasis-fg) 16%, transparent) transparent; }
.oasis-shell *::-webkit-scrollbar { width: 8px; height: 8px; }
.oasis-shell *::-webkit-scrollbar-track { background: transparent; }
.oasis-shell *::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--oasis-fg) 16%, transparent);
  border-radius: 999px; border: 2px solid transparent; background-clip: content-box;
}
.oasis-shell *::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--oasis-fg) 28%, transparent);
  border: 2px solid transparent; background-clip: content-box;
}

/* Ambient top wash + frosted chrome */
.oasis-shell[data-layout="sidecar"] {
  background: radial-gradient(560px 220px at 10% -12%, color-mix(in srgb, var(--oasis-accent) 8%, transparent), transparent 72%), var(--oasis-s0);
}
.oasis-shell[data-layout="full"] {
  background: radial-gradient(980px 320px at 12% -14%, color-mix(in srgb, var(--oasis-accent) 7%, transparent), transparent 70%), var(--oasis-s0);
}
.oasis-header, .oasis-full-topbar {
  background: color-mix(in srgb, var(--oasis-s0) 76%, transparent);
  backdrop-filter: blur(16px) saturate(1.45); -webkit-backdrop-filter: blur(16px) saturate(1.45);
  box-shadow: 0 1px 0 rgba(255, 255, 255, .02), 0 10px 28px -22px rgba(0, 0, 0, .45);
}
.oasis-brand svg, .oasis-rail-brand svg { filter: drop-shadow(0 0 9px var(--oasis-glow-accent)); }

/* Topbar search */
.oasis-topbar-search { position: relative; display: flex; align-items: center; flex: 1 1 200px; max-width: 300px; min-width: 0; }
.oasis-topbar-search svg { position: absolute; left: 9px; width: 13px; height: 13px; color: var(--oasis-fg3); pointer-events: none; opacity: .82; }
.oasis-topbar-search .oasis-input {
  padding-left: 28px; padding-right: 26px; background: color-mix(in srgb, var(--oasis-s1) 74%, transparent);
  border-color: var(--oasis-b1); box-shadow: none;
}
.oasis-topbar-search .oasis-input:focus { background: var(--oasis-s1); box-shadow: var(--oasis-focus-ring); }

/* Rail */
.oasis-rail {
  background: linear-gradient(180deg, color-mix(in srgb, var(--oasis-accent) 4%, var(--oasis-s1)), var(--oasis-s1) 180px);
  box-shadow: inset -1px 0 0 var(--oasis-hairline);
}
.oasis-rail-brand { font-size: 13.5px; letter-spacing: -.015em; }
.oasis-rail-item {
  transition: background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease), transform 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-rail-item:hover { transform: translateX(1px); }
.oasis-rail-item svg { opacity: .78; transition: opacity 140ms var(--oasis-ease); }
.oasis-rail-item:hover svg, .oasis-rail-item[data-active="true"] svg { opacity: 1; }
.oasis-rail-item[data-active="true"] {
  background: linear-gradient(90deg, color-mix(in srgb, var(--oasis-accent) 18%, transparent), color-mix(in srgb, var(--oasis-accent) 7%, transparent));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .06), 0 4px 14px -10px var(--oasis-glow-accent);
}
.oasis-rail-item[data-active="true"]::before { box-shadow: 0 0 10px var(--oasis-glow-accent); }
.oasis-rail-foot { gap: 6px; }

/* Sidecar tab indicator */
.oasis-tab[data-active="true"] {
  box-shadow: var(--oasis-seg-thumb-shadow), inset 0 -2px 0 color-mix(in srgb, var(--oasis-accent) 78%, transparent);
}

/* Cards + accent heading tick */
.oasis-card {
  background: linear-gradient(180deg, color-mix(in srgb, var(--oasis-fg) 2.2%, var(--oasis-s1)), var(--oasis-s1) 46%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .035), var(--oasis-card-shadow);
  transition: border-color 160ms var(--oasis-ease), box-shadow 160ms var(--oasis-ease);
}
.oasis-card-head h3::before {
  content: ""; width: 3px; height: 10px; border-radius: 999px; flex-shrink: 0;
  background: linear-gradient(180deg, var(--oasis-accent), color-mix(in srgb, var(--oasis-accent) 52%, transparent));
  box-shadow: 0 0 8px var(--oasis-glow-accent);
}
.oasis-kpi-grid .oasis-card {
  position: relative; overflow: hidden;
  background: linear-gradient(155deg, color-mix(in srgb, var(--oasis-accent) 7%, var(--oasis-s1)), var(--oasis-s1) 58%);
}
.oasis-kpi-grid .oasis-card::after {
  content: ""; position: absolute; right: -34px; bottom: -46px; width: 130px; height: 130px; border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--oasis-accent) 16%, transparent), transparent 68%);
  pointer-events: none;
}
.oasis-kpi-grid .oasis-kv-val { font-weight: 650; letter-spacing: -.025em; }

/* Controls */
.oasis-btn.primary {
  background: linear-gradient(180deg, var(--oasis-accent), color-mix(in srgb, var(--oasis-accent) 88%, #000));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .24), 0 1px 2px rgba(0, 0, 0, .16), 0 6px 16px -8px color-mix(in srgb, var(--oasis-accent) 55%, transparent);
}
.oasis-btn.primary:hover {
  background: linear-gradient(180deg, color-mix(in srgb, var(--oasis-accent) 94%, #fff), color-mix(in srgb, var(--oasis-accent) 92%, #000));
  filter: brightness(1.03);
}
.oasis-seg button[data-active="true"] {
  background: linear-gradient(180deg, color-mix(in srgb, var(--oasis-fg) 3%, var(--oasis-seg-thumb-bg)), var(--oasis-seg-thumb-bg));
}
.oasis-switch-track::after { background: linear-gradient(180deg, #ffffff, #f0f2f1); }
.oasis-switch input:checked + .oasis-switch-track {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .22), 0 0 0 3px color-mix(in srgb, var(--oasis-accent) 13%, transparent);
}
.oasis-preset-card:hover { box-shadow: 0 6px 18px -8px rgba(0, 0, 0, .28), 0 0 0 1px var(--oasis-hairline); }

/* Status toast + pane entrance */
.oasis-toast {
  position: relative; overflow: hidden; border-left: 2px solid var(--oasis-accent);
  box-shadow: 0 8px 24px -14px rgba(0, 0, 0, .4), var(--oasis-card-shadow);
  animation: oasisToastIn 180ms var(--oasis-ease);
}
@keyframes oasisToastIn { from { opacity: 0; transform: translateY(5px) scale(.985); } to { opacity: 1; transform: none; } }
.oasis-recap-pre { background: linear-gradient(180deg, var(--oasis-s0), color-mix(in srgb, var(--oasis-fg) 1.5%, var(--oasis-s0))); }
.oasis-main > *, .oasis-full-main > * { animation: oasisPaneIn 190ms var(--oasis-ease); }
@keyframes oasisPaneIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

@media (prefers-reduced-motion: reduce) {
  .oasis-rail-item:hover { transform: none; }
  .oasis-main > *, .oasis-full-main > *, .oasis-toast { animation: none; }
}
`;
