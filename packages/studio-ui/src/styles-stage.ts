/** Measure the actual content column, including when the host rail or side panel is open. */
export const STAGE_STYLES = `
.oasis-stage-controls { container: oasis-stage / inline-size; gap: 14px; }
.oasis-stage-controls .oasis-seg button { flex: 1 0 auto; min-height: 30px; padding-inline: 11px; white-space: nowrap; overflow-wrap: normal; }
.oasis-stage-scene { gap: 6px 10px; margin-block: 4px 0; }
.oasis-stage-scene h3 { margin: 0; font-size: 15px; font-weight: 600; letter-spacing: -.02em; }
.oasis-mode-state { margin-inline-end: auto; color: var(--oasis-fg3); font-size: 11px; }
.oasis-stage-scene .oasis-btn { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.oasis-stage-scene [data-reset-mode] { font-size: 12px; }
.oasis-stage-controls .oasis-stage-error {
  position: sticky; top: calc(var(--oasis-head-inset) + 6px); z-index: 2;
  background: var(--oasis-s1); color: var(--oasis-err);
  border-color: color-mix(in srgb, var(--oasis-err) 40%, transparent);
}
.oasis-piano-toggle {
  font: inherit; letter-spacing: inherit; display: flex; gap: 6px; align-items: center;
  border: 1px solid transparent; border-radius: var(--oasis-r-sm); background: transparent; color: inherit;
  padding: 4px 6px 4px 2px; margin-inline-start: -2px; cursor: pointer; scroll-margin-block: 18px;
}
.oasis-piano-toggle svg { color: var(--oasis-fg3); transition: transform 140ms var(--oasis-ease); }
.oasis-piano-toggle[aria-expanded="true"] svg { transform: rotate(90deg); }
.oasis-piano-toggle:hover { color: var(--oasis-accent); }
.oasis-card.oasis-playground { background: var(--oasis-s1); }
.oasis-stage-transport, .oasis-stage-performance {
  display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 12px;
}
.oasis-stage-track { position: relative; width: fit-content; max-width: 100%; border-radius: var(--oasis-r-sm); }
.oasis-stage-track strong { display: inline-flex; align-items: center; gap: 6px; font-size: clamp(15px, 2.8cqi, 22px); line-height: 1.25; letter-spacing: -.025em; font-weight: 600; }
.oasis-stage-track strong span { color: var(--oasis-accent); }
.oasis-stage-track select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.oasis-stage-track:focus-within { box-shadow: var(--oasis-focus-ring); }
.oasis-stage-track:hover { color: var(--oasis-accent); }
.oasis-btn.oasis-stage-listen { border-radius: var(--oasis-r-md); padding: 7px 14px; min-height: 34px; }
.oasis-stage-strip { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
.oasis-stage-strip > label { flex: 1 1 180px; }
.oasis-stage-controls .oasis-field-label { text-transform: none; letter-spacing: 0; }
.oasis-stage-level, .oasis-stage-range { display: flex; align-items: center; gap: 10px; }
.oasis-stage-level .oasis-field-label { margin: 0; }
.oasis-stage-range { flex: 1; }
.oasis-stage-range input { min-width: 0; flex: 1; margin: 0; }
.oasis-stage-range .oasis-mono { width: 4ch; font-size: 12px; text-align: end; }
.oasis-stage-controls .oasis-piano-stage {
  display: grid; align-items: center;
  background: linear-gradient(180deg, color-mix(in srgb, var(--oasis-s1) 55%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
  border: 1px solid var(--oasis-b1);
  box-shadow: inset 0 2px 7px rgba(0, 0, 0, 0.09), inset 0 0 0 1px color-mix(in srgb, var(--oasis-fg) 5%, transparent);
  cursor: auto; touch-action: auto;
}
[data-oasis-scheme="dark"] .oasis-stage-controls .oasis-piano-stage {
  box-shadow: inset 0 2px 10px rgba(0, 0, 0, 0.46), inset 0 0 0 1px rgba(255, 255, 255, 0.05);
}
.oasis-stage-controls .oasis-piano-stage[data-interactive="true"] {
  padding-top: 4px;
  background: radial-gradient(ellipse 76% 105% at 50% 0%, color-mix(in srgb, var(--oasis-accent) 9%, transparent), transparent 72%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-s2) 48%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
  border-color: color-mix(in srgb, var(--oasis-accent) 18%, var(--oasis-b1));
  cursor: pointer; touch-action: none;
}
.oasis-stage-controls .oasis-piano-stage[data-visualizer="kintsugi"] {
  background: radial-gradient(ellipse 72% 105% at 50% 100%, color-mix(in srgb, var(--oasis-warn, var(--oasis-accent)) 10%, transparent), transparent 74%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-s1) 50%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
}
.oasis-stage-controls .oasis-piano-stage[data-visualizer="pendulum"] {
  background: radial-gradient(ellipse 66% 110% at 50% 0%, color-mix(in srgb, var(--oasis-accent) 11%, transparent), transparent 70%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-s2) 52%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
}
.oasis-stage-controls .oasis-piano-stage[data-visualizer="chladni"] {
  background: radial-gradient(ellipse 64% 96% at 50% 50%, color-mix(in srgb, var(--oasis-week, var(--oasis-accent)) 11%, transparent), transparent 74%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-s2) 46%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
}
.oasis-stage-controls .oasis-piano-stage[data-visualizer="origami"] {
  background: radial-gradient(ellipse 74% 108% at 32% 0%, color-mix(in srgb, var(--oasis-warn, var(--oasis-accent)) 9%, transparent), transparent 72%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-s1) 54%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
}
.oasis-piano-stage canvas { display: block; max-width: 100%; }
.oasis-piano-stage[data-keyboard="true"] canvas,
.oasis-piano-stage[data-interactive="true"] canvas { cursor: pointer; touch-action: none; }
.oasis-stage-keys {
  display: grid; grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 5px 2px; padding: 6px;
  background: color-mix(in srgb, var(--oasis-s0) 86%, var(--oasis-fg) 4%);
  border-top: 1px solid var(--oasis-b1);
  touch-action: none; user-select: none;
}
.oasis-stage-keys button {
  display: flex; align-items: end; justify-content: center; height: 64px;
  padding: 0 0 6px; border: 1px solid var(--oasis-b1); border-radius: 3px 3px 5px 5px;
  background: linear-gradient(180deg, var(--oasis-s2) 0%, var(--oasis-s1) 100%); color: var(--oasis-fg2);
  font: 500 11px var(--oasis-mono); cursor: pointer;
  box-shadow: inset 0 -2px 0 color-mix(in srgb, var(--oasis-fg) 8%, transparent);
  transition: transform 80ms ease, background-color 80ms ease;
}
.oasis-stage-keys .oasis-sharp {
  width: 62%; margin-left: 72%; height: 36px; z-index: 1;
  border: 1px solid color-mix(in srgb, var(--oasis-fg) 16%, var(--oasis-s0));
  border-radius: 2px 2px 4px 4px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--oasis-fg) 82%, var(--oasis-s0)) 0%, color-mix(in srgb, var(--oasis-fg) 68%, var(--oasis-s0)) 100%);
  box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.28);
}
[data-oasis-scheme="dark"] .oasis-stage-keys button {
  background: linear-gradient(180deg, var(--oasis-s4) 0%, var(--oasis-s2) 100%);
  border-color: var(--oasis-b2); color: var(--oasis-fg);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), inset 0 -2px 0 rgba(0, 0, 0, 0.34);
}
[data-oasis-scheme="dark"] .oasis-stage-keys .oasis-sharp {
  background: linear-gradient(180deg, color-mix(in srgb, var(--oasis-s0) 88%, #000) 0%, #090b10 100%);
  border-color: color-mix(in srgb, var(--oasis-fg) 14%, #000);
  color: var(--oasis-fg3);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), inset 0 -2px 0 rgba(0, 0, 0, 0.55);
}
.oasis-stage-keys button[data-struck="true"], .oasis-stage-keys button:active {
  background: var(--oasis-accent); border-color: var(--oasis-accent); color: var(--oasis-accent-fg);
  transform: translateY(1.5px); box-shadow: none;
}
.oasis-stage-meter { text-align: end; min-width: 13ch; gap: 5px; color: var(--oasis-fg2); font-size: 11px; }
.oasis-stage-meter[data-playing="true"] { color: var(--oasis-accent); }
.oasis-stage-options { border-top: 1px solid var(--oasis-b1); }
.oasis-stage-options summary {
  list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding-top: 11px; color: var(--oasis-fg2); font-size: 12px; font-weight: 500; user-select: none;
  transition: color 140ms var(--oasis-ease);
}
.oasis-stage-options summary::-webkit-details-marker { display: none; }
.oasis-stage-options summary::after {
  content: ""; width: 6px; height: 6px; margin-right: 2px; flex-shrink: 0;
  border: solid currentColor; border-width: 0 1.5px 1.5px 0;
  transform: translateY(-1px) rotate(45deg); opacity: .65;
  transition: transform 140ms var(--oasis-ease), opacity 140ms var(--oasis-ease);
}
.oasis-stage-options summary:hover { color: var(--oasis-accent); }
.oasis-stage-options[open] summary { margin-bottom: 12px; color: var(--oasis-fg); }
.oasis-stage-options[open] summary::after { transform: translateY(2px) rotate(225deg); opacity: 1; }
.oasis-stage-switches { gap: 10px 22px; }
.oasis-stage-companions {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(98px, 100%), 1fr)); gap: 8px;
}
.oasis-stage-companions button {
  position: relative; align-items: center; justify-content: center; gap: 7px; padding: 13px 8px 11px;
  text-align: center; font: 500 12px/1.25 var(--oasis-font);
  border-radius: 11px; border: 1px solid transparent;
  background: color-mix(in srgb, var(--oasis-fg) 3%, transparent);
  transition: transform 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease), border-color 140ms var(--oasis-ease);
}
.oasis-stage-companions button:hover {
  transform: translateY(-1px); background: color-mix(in srgb, var(--oasis-fg) 5.5%, transparent); border-color: var(--oasis-b1);
}
.oasis-stage-companions button[data-active="true"] {
  border-color: color-mix(in srgb, var(--oasis-accent) 42%, transparent);
  background: color-mix(in srgb, var(--oasis-accent) 7%, transparent);
}
.oasis-stage-companions button::before {
  content: ""; position: absolute; top: 8px; right: 8px; width: 6px; height: 6px; border-radius: 50%;
  background: color-mix(in srgb, var(--oasis-fg) 14%, transparent);
  transition: background-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-stage-companions button[data-active="true"]::before {
  background: var(--oasis-accent);
  box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--oasis-accent) 24%, transparent);
}
.oasis-stage-companions button::after {
  content: ""; position: absolute; top: 49px; left: 50%; transform: translateX(-50%);
  width: 28px; height: 5px; border-radius: 50%; pointer-events: none;
  background: radial-gradient(ellipse, rgba(0, 0, 0, 0.22) 0%, transparent 72%);
}
[data-oasis-scheme="dark"] .oasis-stage-companions button::after {
  background: radial-gradient(ellipse, rgba(0, 0, 0, 0.45) 0%, transparent 72%);
}
.oasis-stage-companions img { position: relative; z-index: 1; display: block; image-rendering: pixelated; }
@container oasis-stage (max-width: 540px) {
  .oasis-stage-scene [data-reset-mode] { order: 2; }
  .oasis-stage-switches { display: grid; grid-template-columns: 1fr; }
  .oasis-stage-controls .oasis-stage-switches label { flex-direction: row-reverse; justify-content: space-between; min-height: 28px; }
  .oasis-stage-companions { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .oasis-stage-controls .oasis-seg { width: 100%; }
  .oasis-stage-controls .oasis-entities { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); }
}
@container oasis-stage (max-width: 440px) {
  .oasis-stage-performance { grid-template-columns: minmax(0,1fr); gap: 6px; }
  .oasis-stage-meter { flex-direction: row; align-items: center; gap: 10px; }
  .oasis-stage-meter span { white-space: nowrap; }
  .oasis-stage-meter .oasis-bar { flex: 1; }
  .oasis-stage-transport { gap: 6px; grid-template-columns: minmax(0,1fr) fit-content(40%); }
  .oasis-btn.oasis-stage-listen { padding-inline: 9px; }
}
`;
