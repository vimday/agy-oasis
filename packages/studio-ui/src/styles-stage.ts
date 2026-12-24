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
.oasis-pet-card { gap: 12px; scroll-margin-block: 18px; }
.oasis-pet-float-toggle { font-weight: 500; color: var(--oasis-fg2); }
.oasis-pet-hint {
  margin: -4px 0 0; padding: 7px 10px; border-radius: var(--oasis-r-sm);
  border: 1px solid var(--oasis-b1); background: color-mix(in srgb, var(--oasis-fg) 2.6%, var(--oasis-s0));
  color: var(--oasis-fg3); font-size: 11px; line-height: 1.4;
}
.oasis-pet-stage {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 13px 12px 12px; border-radius: var(--oasis-r-lg);
  border: 1px solid var(--oasis-b1);
  background: radial-gradient(ellipse 68% 72% at 50% 44%, color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 9%, transparent), transparent 72%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-fg) 2%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
  box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.05);
}
[data-oasis-scheme="dark"] .oasis-pet-stage {
  background: radial-gradient(ellipse 68% 72% at 50% 44%, color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 14%, transparent), transparent 72%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-s2) 48%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.36);
}
.oasis-pet-quip {
  position: relative; max-width: 100%; padding: 4px 12px; border-radius: 999px; margin-bottom: 2px;
  border: 1px solid color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 28%, var(--oasis-b1));
  background: var(--oasis-s1); color: var(--oasis-fg2);
  font-size: 11.5px; font-weight: 500; line-height: 1.35; text-align: center;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}
.oasis-pet-quip::after {
  content: ""; position: absolute; left: 50%; bottom: -4px; width: 7px; height: 7px;
  transform: translateX(-50%) rotate(45deg); background: var(--oasis-s1);
  border-right: 1px solid color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 28%, var(--oasis-b1));
  border-bottom: 1px solid color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 28%, var(--oasis-b1));
}
.oasis-pet-specimen {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 4px 18px 8px; border: 1px solid transparent; border-radius: var(--oasis-r-md);
  background: transparent; cursor: pointer; user-select: none;
  transition: transform 140ms var(--oasis-ease);
}
.oasis-pet-specimen:hover { transform: translateY(-2px); }
.oasis-pet-specimen:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); border-color: var(--oasis-accent); }
.oasis-pet-specimen > img, .oasis-pet-specimen > .oasis-pet-composite { position: relative; z-index: 1; display: block; width: 78px; height: 78px; transform-origin: center bottom; }
.oasis-pet-specimen[data-hop="pup"] > :is(img, .oasis-pet-composite), .oasis-pet-specimen[data-hop="golden"] > :is(img, .oasis-pet-composite) { animation: oasis-pet-hop 460ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-specimen[data-hop="rocky"] > :is(img, .oasis-pet-composite) { animation: oasis-pet-shimmy 520ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-specimen[data-hop="joi"] > :is(img, .oasis-pet-composite) { animation: oasis-pet-levitate 560ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-composite { position: relative; display: inline-block; flex-shrink: 0; }
.oasis-pet-layer { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; pointer-events: none; transition: transform 180ms var(--oasis-ease), opacity 180ms var(--oasis-ease), filter 180ms var(--oasis-ease); }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"]) .oasis-pet-layer.photo { inset: 5% 6% 4%; width: 88%; height: 91%; }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"])[data-mood="working"] .oasis-pet-layer.photo { transform: translateY(-2%) rotate(-3deg); }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"])[data-mood="reading"] .oasis-pet-layer.photo { transform: rotate(5deg); }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"])[data-mood="waiting"] .oasis-pet-layer.photo { transform: translateY(-3%); }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"])[data-mood="complete"] .oasis-pet-layer.photo { transform: translateY(-6%) scale(1.03); }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"])[data-mood="error"] .oasis-pet-layer.photo { transform: translateY(2%) rotate(-4deg); }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"])[data-mood="sleep"] .oasis-pet-layer.photo { transform: translateY(9%) scale(.95); opacity: .82; }
.oasis-pet-composite[data-char="joi"] .oasis-pet-layer.photo { inset: 2% 6% 11%; width: 88%; height: 87%; }
.oasis-pet-composite[data-char="joi"][data-mood="reading"] .oasis-pet-layer.photo { transform: rotate(3deg); }
.oasis-pet-composite[data-char="joi"][data-mood="complete"] .oasis-pet-layer.photo { transform: translateY(-4%); filter: brightness(1.08) saturate(1.1); }
.oasis-pet-composite[data-char="joi"][data-mood="error"] .oasis-pet-layer.photo { filter: contrast(1.08) drop-shadow(-2.2px 0 0 rgba(56,189,248,.78)) drop-shadow(2.2px 0 0 rgba(244,114,182,.78)); }
.oasis-pet-composite[data-char="joi"][data-mood="sleep"] .oasis-pet-layer.photo { opacity: 0; transform: translateY(10%) scale(.92); }
.oasis-pet-composite[data-char="rocky"] .oasis-pet-layer.photo { inset: 6%; width: 88%; height: 88%; }
[data-oasis-scheme="dark"] .oasis-pet-composite[data-char="rocky"] .oasis-pet-layer.photo { filter: brightness(1.18) contrast(1.06) drop-shadow(0 0 3px rgba(218,200,174,.32)); }
.oasis-pet-composite[data-char="rocky"][data-mood="working"] .oasis-pet-layer.photo { transform: rotate(-3deg); }
.oasis-pet-composite[data-char="rocky"][data-mood="reading"] .oasis-pet-layer.photo { transform: rotate(7deg); }
.oasis-pet-composite[data-char="rocky"][data-mood="complete"] .oasis-pet-layer.photo { transform: translateY(-5%); }
.oasis-pet-composite[data-char="rocky"][data-mood="error"] .oasis-pet-layer.photo { transform: translateY(3%) rotate(-4deg); }
.oasis-pet-composite[data-char="rocky"][data-mood="sleep"] .oasis-pet-layer.photo { transform: translateY(11%) scale(.94); opacity: .78; }
.oasis-pet-emote {
  position: absolute; top: 0; right: 8px; z-index: 2; pointer-events: none;
  font-size: 14px; font-weight: 700; color: var(--pet-accent, var(--oasis-accent));
  animation: oasis-pet-emote-rise 540ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.oasis-pet-quip[data-combo="1"] {
  border-color: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 62%, var(--oasis-b1));
  color: var(--oasis-fg);
}
.oasis-pet-plinth {
  width: 96px; height: 1px; margin-top: 2px;
  background: linear-gradient(90deg, transparent 0%, var(--oasis-b2) 24%, var(--oasis-b2) 76%, transparent 100%);
  position: relative;
}
.oasis-pet-plinth::before {
  content: ""; position: absolute; left: 50%; top: -4px; transform: translateX(-50%);
  width: 44px; height: 7px; border-radius: 50%;
  background: radial-gradient(ellipse, rgba(0, 0, 0, 0.18) 0%, transparent 72%);
  transition: transform 180ms var(--oasis-ease), opacity 180ms var(--oasis-ease);
}
[data-oasis-scheme="dark"] .oasis-pet-plinth::before {
  background: radial-gradient(ellipse, rgba(0, 0, 0, 0.48) 0%, transparent 72%);
}
.oasis-pet-specimen[data-hop]:not([data-hop="0"]) .oasis-pet-plinth::before { transform: translateX(-50%) scaleX(0.74); opacity: 0.55; }
@keyframes oasis-pet-hop { 0%{transform:translateY(0) scale(1,1)} 22%{transform:translateY(2px) scale(1.06,.94)} 52%{transform:translateY(-13px) scale(.96,1.05)} 80%{transform:translateY(1px) scale(1.03,.97)} 100%{transform:translateY(0) scale(1,1)} }
@keyframes oasis-pet-shimmy { 0%,100%{transform:translateY(0) rotate(0)} 25%{transform:translateY(-6px) rotate(-8deg)} 55%{transform:translateY(-9px) rotate(8deg)} 80%{transform:translateY(-2px) rotate(-4deg)} }
@keyframes oasis-pet-levitate { 0%,100%{transform:translateY(0) scale(1)} 45%{transform:translateY(-12px) scale(1.04)} 75%{transform:translateY(-5px) scale(.99)} }
@keyframes oasis-pet-emote-rise { 0%{opacity:0;transform:translateY(6px) scale(.7)} 25%{opacity:1;transform:translateY(-4px) scale(1.1)} 100%{opacity:0;transform:translateY(-20px) scale(.95)} }
.oasis-pet-moods { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; max-width: 100%; }
.oasis-pet-moods button {
  display: inline-flex; align-items: center; gap: 5px;
  min-height: 24px; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--oasis-b1); background: var(--oasis-s1); color: var(--oasis-fg3);
  font: 500 11px/1.2 var(--oasis-font); cursor: pointer; white-space: nowrap;
  transition: border-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease);
}
.oasis-pet-moods button:hover { color: var(--oasis-fg); border-color: var(--oasis-b2); }
.oasis-pet-moods button[data-active="true"] {
  color: var(--oasis-fg); font-weight: 600;
  border-color: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 45%, var(--oasis-b1));
  background: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 11%, var(--oasis-s1));
}
.oasis-pet-moods button:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); }
.oasis-pet-dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; background: var(--oasis-fg3); }
.oasis-pet-dot[data-mood="working"] { background: var(--oasis-accent); }
.oasis-pet-dot[data-mood="reading"] { background: var(--oasis-week); }
.oasis-pet-dot[data-mood="waiting"] { background: var(--oasis-warn); }
.oasis-pet-dot[data-mood="complete"] { background: var(--oasis-ok); }
.oasis-pet-dot[data-mood="error"] { background: var(--oasis-err); }
.oasis-pet-dot[data-mood="sleep"] { opacity: 0.5; }
.oasis-pet-roster { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.oasis-pet-choice {
  position: relative; align-items: center; justify-content: center; gap: 4px;
  padding: 11px 6px 9px; text-align: center; border-radius: 11px; min-width: 0;
  background: color-mix(in srgb, var(--oasis-fg) 2.6%, transparent); border-color: var(--oasis-b1);
}
.oasis-pet-choice::before {
  content: ""; position: absolute; top: 8px; right: 8px; width: 6px; height: 6px; border-radius: 50%;
  background: color-mix(in srgb, var(--oasis-fg) 14%, transparent);
  transition: background-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-pet-choice[data-active="true"] {
  border-color: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 52%, transparent);
  background: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 9%, transparent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 28%, transparent);
}
.oasis-pet-choice[data-active="true"]::before {
  background: var(--pet-accent, var(--oasis-accent));
  box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 24%, transparent);
}
.oasis-pet-choice[data-staged="1"]:not([data-active="true"])::before {
  background: var(--oasis-ok);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--oasis-ok) 22%, transparent);
}
.oasis-pet-choice > img, .oasis-pet-choice > .oasis-pet-composite { display: block; width: 44px; height: 44px; }
.oasis-pet-name { font-size: 12px; font-weight: 600; color: var(--oasis-fg); line-height: 1.25; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oasis-pet-sub { font-size: 10.5px; font-weight: 400; color: var(--oasis-fg3); line-height: 1.25; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oasis-pet-sync {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
  padding: 8px 10px; border-radius: var(--oasis-r-md);
  border: 1px solid var(--oasis-b1); background: color-mix(in srgb, var(--oasis-fg) 2.2%, var(--oasis-s0));
}
.oasis-pet-sync-meta { display: flex; align-items: baseline; gap: 6px; min-width: 0; flex: 1 1 140px; font-size: 12px; color: var(--oasis-fg3); }
.oasis-pet-sync-meta strong { font-weight: 600; color: var(--oasis-fg); white-space: nowrap; }
.oasis-pet-sync-meta span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
.oasis-pet-controls { gap: 11px; }
.oasis-pet-controls-grid { display: flex; flex-wrap: wrap; gap: 10px 20px; align-items: end; }
.oasis-pet-field { display: flex; flex-direction: column; min-width: 0; flex: 0 1 auto; }
.oasis-pet-field .oasis-seg { width: fit-content; max-width: 100%; }
.oasis-pet-field .oasis-seg button { flex: 0 1 auto; min-width: 0; padding-inline: 11px; font-size: 11.5px; }
@container oasis-stage (max-width: 480px) {
  .oasis-pet-roster { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .oasis-pet-controls-grid { display: grid; grid-template-columns: 1fr; }
  .oasis-pet-field .oasis-seg { width: 100%; }
  .oasis-pet-field .oasis-seg button { flex: 1 0 auto; padding-inline: 8px; }
  .oasis-pet-choice { padding: 9px 4px 8px; }
  .oasis-pet-sync button { width: 100%; }
}
`;
