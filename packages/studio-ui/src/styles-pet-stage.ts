export const PET_STAGE_STYLES = `
.oasis-pet-card { gap: 12px; scroll-margin-block: 18px; }
.oasis-pet-float-toggle { font-weight: 500; color: var(--oasis-fg2); }
.oasis-pet-hint {
  margin: -4px 0 0; padding: 7px 10px; border-radius: var(--oasis-r-sm);
  border: 1px solid var(--oasis-b1); background: color-mix(in srgb, var(--oasis-fg) 2.6%, var(--oasis-s0));
  color: var(--oasis-fg3); font-size: 11px; line-height: 1.4;
}
.oasis-pet-stage {
  display: flex; flex-direction: column; align-items: center; gap: 10px;
  padding: 18px 14px 14px; border-radius: 15px;
  border: 1px solid color-mix(in srgb, var(--oasis-accent) 18%, var(--oasis-b1));
  background: radial-gradient(ellipse 58% 62% at 50% 42%, color-mix(in srgb, var(--pet-accent) 12%, transparent), transparent 72%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-fg) 1.5%, var(--oasis-s1)) 0%, var(--oasis-s0) 100%);
  box-shadow: var(--oasis-hi-edge), inset 0 -1px 8px rgba(0, 0, 0, 0.04);
}
[data-oasis-scheme="dark"] .oasis-pet-stage {
  border-color: color-mix(in srgb, var(--oasis-accent) 22%, var(--oasis-b1));
  background: radial-gradient(ellipse 60% 64% at 50% 40%, color-mix(in srgb, var(--pet-accent) 17%, transparent), transparent 70%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-s2) 52%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
  box-shadow: var(--oasis-hi-edge), inset 0 2px 14px rgba(0, 0, 0, 0.18);
}
.oasis-pet-quip {
  position: relative; max-width: min(100%, 340px); padding: 5.5px 14px; border-radius: 999px; margin-bottom: 1px;
  border: 1px solid color-mix(in srgb, var(--oasis-accent) 26%, var(--oasis-b1));
  background: color-mix(in srgb, var(--oasis-s2) 94%, var(--oasis-s0));
  color: var(--oasis-fg2); font-size: 11.5px; font-weight: 500; line-height: 1.35; letter-spacing: 0.005em; text-align: center;
  box-shadow: var(--oasis-hi-edge), 0 3px 12px rgba(0, 0, 0, 0.08);
  transition: border-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), transform 110ms var(--oasis-ease);
}
.oasis-pet-quip:hover { color: var(--oasis-fg); border-color: color-mix(in srgb, var(--oasis-accent) 44%, var(--oasis-b1)); }
.oasis-pet-quip:active { transform: scale(0.98); }
.oasis-pet-specimen {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 4px 18px 8px; border: 1px solid transparent; border-radius: var(--oasis-r-md);
  background: transparent; cursor: pointer; user-select: none; touch-action: none;
  transition: transform 140ms var(--oasis-ease);
}
.oasis-pet-specimen:hover { transform: translateY(-2px); }
.oasis-pet-specimen[data-resting="1"] { transform: none; }
.oasis-pet-specimen:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); border-color: var(--oasis-accent); }
.oasis-pet-runway { display: contents; }
.oasis-pet-runway[data-enabled="1"] {
  position: relative; isolation: isolate; display: flex; justify-content: center; width: min(100%, 460px);
  overflow: clip; overflow-clip-margin: 12px;
  --floor-ink: color-mix(in srgb, var(--oasis-accent) 52%, var(--oasis-fg2));
}
.oasis-pet-runway[data-enabled="1"] .oasis-pet-specimen {
  width: var(--walk-width); translate: var(--walk-x, 0px) 0; padding-inline: 0; transform: none;
}
.oasis-pet-ground + .oasis-pet-specimen:active { cursor: grabbing; }
.oasis-pet-runway[data-walking="1"] .oasis-pet-specimen > .oasis-pet-composite { animation: none !important; }
.oasis-pet-runway[data-enabled="1"] .oasis-pet-composite { pointer-events: none; translate: 0 var(--walk-lift, 0px); }
.oasis-pet-walk-sheet {
  position: absolute; left: 50%; top: 5px; visibility: hidden; opacity: 0; pointer-events: none;
  translate: calc(-50% + var(--walk-x, 0px)) 0; scale: var(--walk-scale, 1);
}
.oasis-pet-runway[data-sheet][data-walking="1"] .oasis-pet-walk-sheet { visibility: visible; opacity: 1; }
.oasis-pet-runway[data-sheet][data-walking="1"] .oasis-pet-composite { visibility: hidden; opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .oasis-pet-runway[data-sheet] :is(.oasis-pet-composite, .oasis-pet-walk-sheet) {
    transition: opacity 180ms ease-in-out, visibility 180ms, scale 550ms ease-out;
  }
  .oasis-pet-runway[data-sheet] .oasis-pet-walk-sheet { transition-property: opacity, visibility; }
  .oasis-pet-runway[data-sheet="pup"][data-walking="0"] .oasis-pet-plinth { transition: scale 550ms ease-out; }
}
.oasis-pet-runway[data-sheet="rocky"][data-facing="left"] .oasis-pet-walk-sheet { scale: -1 1; }
.oasis-pet-runway[data-enabled="1"][data-front="1"] .oasis-pet-composite {
  transform-origin: 50% 50%; scale: var(--walk-scale, 1);
}
.oasis-pet-runway[data-enabled="1"][data-front="1"] .oasis-pet-composite[data-rig="1"] { transform: none; translate: none; }
.oasis-pet-runway[data-front="1"] .oasis-pet-plinth,
.oasis-pet-runway[data-front="1"] .oasis-pet-ground::before {
  translate: var(--walk-center) calc(var(--walk-drop, 0px) - var(--walk-inset));
}
.oasis-pet-runway[data-front="1"] .oasis-pet-plinth { scale: var(--walk-scale, 1); }
.oasis-pet-runway[data-front="1"] .oasis-pet-ground::before {
  width: calc(var(--walk-width) * 1.7); max-width: 100%; margin-inline: auto; height: 16px; bottom: 10px;
  background: radial-gradient(ellipse, currentColor 0%, transparent 68%); opacity: .15;
}
.oasis-pet-runway[data-front="1"] .oasis-pet-ground:is(:hover,:focus-visible)::before { opacity: .3; }
.oasis-pet-runway[data-front="1"] .oasis-pet-ground::after { display: none; }
.oasis-pet-runway[data-front="1"] + .oasis-pet-gesture-hint kbd { padding: 0 5px; }
.oasis-pet-runway[data-enabled="1"] .oasis-pet-layer.back { visibility: hidden; }
.oasis-pet-runway[data-enabled="1"] .oasis-pet-specimen[data-stroll="1"] > .oasis-pet-composite { animation: none !important; }
.oasis-pet-runway[data-enabled="1"] .oasis-pet-plinth { background: none; pointer-events: none; top: -9px; }
.oasis-pet-runway[data-enabled="1"] .oasis-pet-plinth::before { width: calc(var(--walk-width) * .9); height: 11px; top: -6px; }
.oasis-pet-ground {
  appearance: none; position: absolute; inset: 12% 0 0; padding: 0; border: none; border-radius: 14px;
  cursor: pointer; color: var(--floor-ink); background: transparent;
}
.oasis-pet-runway .oasis-pet-ground:focus-visible { outline: 1px dashed currentColor; outline-offset: 2px; box-shadow: none; }
.oasis-pet-ground::before {
  content: ""; position: absolute; left: 0; right: 0; bottom: 18px; height: 1px; opacity: .48;
  background: linear-gradient(90deg, transparent, currentColor 28%, currentColor 72%, transparent);
}
.oasis-pet-ground::after {
  content: ""; position: absolute; inset: auto 5% 15px; height: 7px; opacity: .65;
  background: radial-gradient(circle, currentColor 1px, transparent 1.6px) left center / 6.25% 100% repeat-x;
}
.oasis-pet-ground:is(:hover,:focus-visible)::before { opacity: .87; }
.oasis-pet-runway[data-walking="1"] .oasis-pet-route {
  position: absolute; left: calc(50% + min(var(--walk-x), var(--walk-goal)));
  right: calc(50% - max(var(--walk-x), var(--walk-goal))); bottom: 18px;
  height: 1px; background: currentColor; opacity: .85; pointer-events: none;
}
.oasis-pet-destination {
  position: absolute; bottom: 13px; left: 50%; translate: calc(var(--walk-goal, 0px) - 50%) 0;
  width: 17px; height: 10px; border: 1.5px solid currentColor; border-radius: 50%;
  background: color-mix(in srgb, currentColor 26%, transparent); opacity: 0; pointer-events: none;
}
.oasis-pet-runway[data-walking="1"] .oasis-pet-destination { opacity: 1; }
.oasis-pet-stage .oasis-pet-gesture-hint { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 5px 14px; }
.oasis-pet-walk-tip { display: inline-flex; align-items: center; gap: 3px; }
.oasis-pet-walk-tip kbd {
  display: inline-grid; place-items: center; min-width: 17px; height: 15px; border: 1px solid var(--oasis-b2);
  border-radius: 4px; font: inherit; color: var(--oasis-fg); background: var(--oasis-s1);
}
.oasis-pet-walk-tip kbd + kbd { margin-inline-end: 3px; }
.oasis-pet-card:is([data-character="whale"],[data-character="claude"],[data-character="gemini"],[data-character="chatgpt"],[data-character="grok"]) { --pet-hero: 146px; }
.oasis-pet-card[data-character="joi"] { --pet-hero: 162px; }
.oasis-pet-specimen > img, .oasis-pet-specimen > .oasis-pet-composite { position: relative; z-index: 1; display: block; width: var(--pet-hero, 124px); height: var(--pet-hero, 124px); transform-origin: center bottom; transition: width 320ms cubic-bezier(.22,1,.36,1), height 320ms cubic-bezier(.22,1,.36,1); }
.oasis-pet-specimen:is([data-hop="pup"],[data-hop="golden"],[data-hop="whale"],[data-hop="claude"],[data-hop="gemini"],[data-hop="chatgpt"],[data-hop="grok"]) > :is(img, .oasis-pet-composite) { animation: oasis-pet-hop 460ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-specimen[data-hop="rocky"] > :is(img, .oasis-pet-composite), .oasis-pet-specimen[data-hop="tars"] > :is(img, .oasis-pet-composite) { animation: oasis-pet-shimmy 520ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-specimen[data-hop="joi"] > :is(img, .oasis-pet-composite) { animation: oasis-pet-levitate 560ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-composite { position: relative; display: inline-block; flex-shrink: 0; }
.oasis-pet-layer { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; pointer-events: none; transition: transform 180ms var(--oasis-ease), opacity 180ms var(--oasis-ease), filter 180ms var(--oasis-ease); }
.oasis-pet-composite:is([data-char="pup"],[data-char="golden"],[data-char="whale"],[data-char="rocky"],[data-char="tars"],[data-char="claude"],[data-char="gemini"],[data-char="chatgpt"],[data-char="grok"]) .oasis-pet-layer.photo { inset: 2%; width: 96%; height: 96%; }
.oasis-pet-composite:is([data-char="pup"],[data-char="golden"],[data-char="whale"],[data-char="rocky"],[data-char="tars"],[data-char="claude"],[data-char="gemini"],[data-char="chatgpt"],[data-char="grok"])[data-mood="sleep"] .oasis-pet-layer.photo { opacity: 1; filter: brightness(.92) saturate(.94); }
.oasis-pet-composite[data-char="joi"] .oasis-pet-layer.photo { inset: 0; width: 100%; height: 100%; }
.oasis-pet-composite[data-char="joi"][data-mood="complete"] .oasis-pet-layer.photo { filter: brightness(1.04) saturate(1.06); }
.oasis-pet-composite[data-char="joi"][data-mood="error"] .oasis-pet-layer.photo { filter: contrast(1.03) saturate(1.04); }
.oasis-pet-composite[data-char="joi"][data-mood="sleep"] .oasis-pet-layer.photo { opacity: 1; filter: brightness(.92) saturate(.94); }
.oasis-pet-emote {
  position: absolute; top: 0; right: 8px; z-index: 2; pointer-events: none;
  font-size: 14px; font-weight: 700; color: var(--pet-accent, var(--oasis-accent));
  animation: oasis-pet-emote-rise 540ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.oasis-pet-quip[data-combo="1"] {
  border-color: color-mix(in srgb, var(--oasis-accent) 58%, var(--oasis-b1));
  color: var(--oasis-fg);
}
.oasis-pet-plinth {
  width: 104px; height: 1px; margin-top: 2px;
  background: linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--oasis-accent) 36%, var(--oasis-b2)) 30%, color-mix(in srgb, var(--oasis-accent) 36%, var(--oasis-b2)) 70%, transparent 100%);
  position: relative;
}
.oasis-pet-plinth::before {
  content: ""; position: absolute; left: 50%; top: -4px; transform: translateX(-50%);
  width: 48px; height: 7px; border-radius: 50%;
  background: radial-gradient(ellipse, color-mix(in srgb, var(--oasis-accent) 18%, rgba(0, 0, 0, 0.22)) 0%, transparent 72%);
  transition: transform 180ms var(--oasis-ease), opacity 180ms var(--oasis-ease);
}
[data-oasis-scheme="dark"] .oasis-pet-plinth::before {
  background: radial-gradient(ellipse, color-mix(in srgb, var(--oasis-accent) 16%, rgba(0, 0, 0, 0.52)) 0%, transparent 72%);
}
.oasis-pet-specimen[data-hop]:not([data-hop="0"]) .oasis-pet-plinth::before { transform: translateX(-50%) scaleX(0.74); opacity: 0.55; }
@keyframes oasis-pet-hop { 0%{transform:translateY(0)} 22%{transform:translateY(2px)} 52%{transform:translateY(-13px)} 80%{transform:translateY(1px)} 100%{transform:translateY(0)} }
@keyframes oasis-pet-shimmy { 0%,100%{transform:translateY(0) rotate(0)} 25%{transform:translateY(-6px) rotate(-8deg)} 55%{transform:translateY(-9px) rotate(8deg)} 80%{transform:translateY(-2px) rotate(-4deg)} }
@keyframes oasis-pet-levitate { 0%,100%{transform:translateY(0) scale(1)} 45%{transform:translateY(-12px) scale(1.04)} 75%{transform:translateY(-5px) scale(.99)} }
@keyframes oasis-pet-emote-rise { 0%{opacity:0;transform:translateY(6px) scale(.7)} 25%{opacity:1;transform:translateY(-4px) scale(1.1)} 100%{opacity:0;transform:translateY(-20px) scale(.95)} }
.oasis-pet-card[data-projection="film"] .oasis-pet-runway .oasis-pet-specimen { width: var(--projection-size); padding-inline: 0; }
.oasis-pet-cutout-src { position: fixed; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.oasis-pet-film, .oasis-pet-cutout {
  position: absolute; top: 4px; left: 50%; translate: -50% 0; width: var(--projection-size); height: var(--projection-size);
  z-index: 3; object-fit: cover; pointer-events: none; opacity: 0;
  transition: opacity 300ms cubic-bezier(.22,1,.36,1), transform 140ms cubic-bezier(.22,1,.36,1);
}
@media (prefers-reduced-motion: no-preference) {
  .oasis-pet-film, .oasis-pet-cutout {
    transform: perspective(640px) rotateY(var(--holo-ry, 0deg)) rotateX(var(--holo-rx, 0deg)) scale(var(--holo-scale, 1));
  }
  .oasis-pet-film[data-pulse="1"], .oasis-pet-cutout[data-pulse="1"] {
    animation: oasis-holo-pulse 280ms cubic-bezier(.22,1,.36,1);
  }
  .oasis-pet-film[data-glitch="1"], .oasis-pet-cutout[data-glitch="1"] {
    animation: oasis-holo-glitch 180ms steps(4, end);
  }
}
@keyframes oasis-holo-pulse {
  0% { filter: drop-shadow(0 0 0px rgba(72, 198, 255, 0)); }
  40% { filter: brightness(1.09) drop-shadow(0 0 12px rgba(232, 92, 214, 0.45)); }
  100% { filter: drop-shadow(0 0 0px rgba(72, 198, 255, 0)); }
}
@keyframes oasis-holo-glitch {
  0%, 100% { translate: calc(-50% + var(--pet-drag-x, 0px)) 0; opacity: 1; }
  25% { translate: calc(-50% + var(--pet-drag-x, 0px) + 5px) 0; opacity: 0.74; filter: hue-rotate(14deg) saturate(1.22) drop-shadow(0 0 12px rgba(79, 195, 255, 0.45)); }
  55% { translate: calc(-50% + var(--pet-drag-x, 0px) - 4px) 0; opacity: 0.94; filter: hue-rotate(-10deg) drop-shadow(0 0 12px rgba(244, 75, 184, 0.48)); }
  80% { translate: calc(-50% + var(--pet-drag-x, 0px) + 2px) 0; opacity: 0.82; }
}
.oasis-pet-film {
  mask-image: radial-gradient(circle closest-side, #000 80%, transparent);
}
.oasis-pet-film[data-playing="1"], .oasis-pet-cutout[data-ready] {
  opacity: 1;
  filter: drop-shadow(0 -2px 10px rgba(79, 195, 255, 0.28)) drop-shadow(0 4px 14px rgba(244, 75, 184, 0.34));
}
:is(.oasis-pet-film[data-playing="1"], .oasis-pet-cutout[data-ready]) ~ .oasis-pet-composite { opacity: 0; }
.oasis-pet-cutout { translate: calc(-50% + var(--pet-drag-x,0px)) 0; }
.oasis-pet-specimen:has(.oasis-pet-cutout) { transform: none; }
.oasis-pet-card[data-projection="film"] .oasis-pet-composite {
  transition: opacity 300ms cubic-bezier(.22,1,.36,1), width 320ms cubic-bezier(.22,1,.36,1), height 320ms cubic-bezier(.22,1,.36,1);
  filter: drop-shadow(0 3px 9px #c64cbb36);
}
.oasis-pet-card[data-projection="film"] .oasis-pet-layer:not(.photo),
.oasis-pet-card[data-projection="film"] .oasis-pet-runway:not([data-walking="1"]) .oasis-pet-plinth { visibility: hidden; }
.oasis-pet-card[data-projection="film"] .oasis-pet-layer.photo { inset: 0; width: 100%; height: 100%; animation: none !important; }
.oasis-pet-card[data-projection="tint"] :is(.oasis-pet-composite,.oasis-pet-greet,.oasis-pet-walk-sheet) {
  filter: sepia(.7) hue-rotate(246deg) saturate(2.5) brightness(1.18) drop-shadow(0 0 6px #b656f882);
  mask-image: linear-gradient(#000 60%, #000a 96%, transparent);
}
.oasis-pet-cinema { margin-block: 2px; }
.oasis-pet-cinema input[hidden] { display: none; }
.oasis-pet-cinema [role="status"] { width: 100%; text-align: center; font: 400 11px/1.35 var(--oasis-font); color: var(--oasis-fg3); }
.oasis-pet-greet {
  position: absolute; top: 5px; left: 50%; translate: -50% 0; z-index: 3; pointer-events: none;
}
.oasis-pet-greet canvas { width: 112.5%; height: 112.5%; position: absolute; inset: -6.25%; }
.oasis-pet-greet[data-phase="playing"] ~ :is(img,.oasis-pet-composite) { visibility: hidden; transition: none; }
.oasis-pet-runway[data-walking="1"] .oasis-pet-greet { display: none; }
.oasis-pet-runway[data-walking="1"]:not([data-sheet]) .oasis-pet-greet ~ .oasis-pet-composite { visibility: visible; }
.oasis-pet-wake {
  position: absolute; top: 5px; left: 50%; translate: -50% 0; z-index: 3; pointer-events: none;
}
.oasis-pet-wake > * { position: absolute; inset: 2%; width: 96%; height: 96%; object-fit: contain; }
.oasis-pet-card[data-character="joi"] .oasis-pet-wake > * { inset: 0; width: 100%; height: 100%; }
.oasis-pet-wake:not([data-phase="soft"]) ~ :is(img,.oasis-pet-composite) { visibility: hidden; transition: none; }
.oasis-pet-wake[data-phase="soft"] img { animation: oasis-pet-fade-out 720ms ease-in-out both; }
.oasis-pet-wake[data-phase="soft"][data-sleep-art="1"] ~ :is(img,.oasis-pet-composite) { animation: oasis-pet-open-eyes 920ms ease-in-out both !important; }
.oasis-pet-wake ~ .oasis-pet-composite .oasis-pet-layer.photo { animation: none !important; }
@keyframes oasis-pet-open-eyes {
  0% { opacity: 0; transform: translateY(4px); filter: brightness(.75); }
  72% { opacity: 1; transform: translateY(-1px); filter: brightness(1); }
  100% { opacity: 1; transform: none; filter: none; }
}
.oasis-pet-preview-controls, .oasis-pet-moods { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; max-width: 100%; }
.oasis-pet-preview-controls { gap: 6px; }
.oasis-pet-follow {
  background: transparent; min-height: 24px; padding: 2px 8px; border-radius: 999px;
  font: 500 11px/1.2 var(--oasis-font); color: var(--oasis-fg2); cursor: pointer; border: 1px dashed var(--oasis-b2);
}
.oasis-pet-follow[aria-pressed="true"] { border-style: solid; color: var(--oasis-fg); background: var(--oasis-s2); }
.oasis-pet-follow:hover { border-color: var(--oasis-accent); }
.oasis-pet-follow:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); }
.oasis-pet-moods button {
  display: inline-flex; align-items: center; gap: 5px;
  min-height: 24px; padding: 2px 8.5px; border-radius: 999px;
  border: 1px solid var(--oasis-b1); background: var(--oasis-s1); color: var(--oasis-fg3);
  font: 500 11px/1.2 var(--oasis-font); cursor: pointer; white-space: nowrap;
  transition: border-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease);
}
.oasis-pet-moods button:hover { color: var(--oasis-fg); border-color: var(--oasis-b2); }
.oasis-pet-moods button[data-active="true"], .oasis-pet-actions button[aria-pressed="true"] {
  color: var(--oasis-fg);
  border-color: color-mix(in srgb, var(--oasis-accent) 46%, var(--oasis-b1));
  background: color-mix(in srgb, var(--oasis-accent) 11%, var(--oasis-s1));
}
.oasis-pet-moods button:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); }
.oasis-pet-dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; background: var(--oasis-fg3); }
.oasis-pet-dot[data-mood="working"] { background: var(--oasis-accent); }
.oasis-pet-dot[data-mood="reading"] { background: var(--oasis-week); }
.oasis-pet-dot[data-mood="waiting"] { background: var(--oasis-warn); }
.oasis-pet-dot[data-mood="complete"] { background: var(--oasis-ok); }
.oasis-pet-dot[data-mood="error"] { background: var(--oasis-err); }
.oasis-pet-dot[data-mood="sleep"] { opacity: 0.5; }
.oasis-pet-actions {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; width: 100%;
  padding-top: 9px; border-top: 1px solid color-mix(in srgb, var(--oasis-b1) 80%, transparent);
}
.oasis-pet-action-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 28px; padding: 3px 9px;
  border-radius: var(--oasis-r-sm); border: 1px solid var(--oasis-b2);
  background: color-mix(in srgb, var(--oasis-s1) 82%, transparent);
  color: var(--oasis-fg); font: 500 11.5px/1.2 var(--oasis-font); cursor: pointer; white-space: nowrap;
  box-shadow: var(--oasis-hi-edge);
  transition: border-color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), transform 90ms var(--oasis-ease);
}
.oasis-pet-action-btn:not(:disabled):hover { color: var(--oasis-fg); background: var(--oasis-s2); border-color: color-mix(in srgb, var(--oasis-accent) 42%, var(--oasis-b1)); }
.oasis-pet-action-btn:not(:disabled):active { transform: scale(0.97); }
.oasis-pet-action-btn:disabled { opacity: 0.45; cursor: default; pointer-events: none; }
.oasis-pet-action-btn:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); }
.oasis-pet-roster { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.oasis-pet-group-label { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; font: 600 11.5px/1.3 var(--oasis-font); color: var(--oasis-fg2); letter-spacing: .015em; }
.oasis-pet-group-label:not(:first-child) { margin-top: 8px; }
.oasis-pet-group-label::after { content: ""; flex: 1; height: 1px; background: color-mix(in srgb, var(--oasis-b1) 80%, transparent); }
.oasis-pet-roster-ai { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.oasis-pet-choice {
  position: relative; align-items: center; justify-content: start; gap: 4px;
  padding: 12px 6px 10px; text-align: center; border-radius: 12px; min-width: 0;
  background: color-mix(in srgb, var(--oasis-fg) 2.2%, transparent); border-color: var(--oasis-b1);
  transition: transform 150ms var(--oasis-ease), border-color 150ms var(--oasis-ease), background-color 150ms var(--oasis-ease), box-shadow 150ms var(--oasis-ease);
}
.oasis-pet-choice:hover { transform: none; border-color: color-mix(in srgb, var(--oasis-accent) 38%, var(--oasis-b1)); }
.oasis-pet-choice[data-active="true"] {
  border-color: var(--oasis-accent); background: var(--oasis-accent-soft);
  box-shadow: var(--oasis-hi-edge);
}
.oasis-pet-choice[data-active="true"]::before {
  content: ""; position: absolute; top: 8px; right: 9px; width: 9px; height: 5px;
  border: solid var(--oasis-accent); border-width: 0 0 2px 2px; transform: rotate(-45deg);
}
.oasis-pet-roster :is(.oasis-pet-choice,.oasis-pet-custom-del):focus-visible {
  outline: 2px solid var(--oasis-accent); outline-offset: 2px; box-shadow: none;
}
.oasis-pet-stage-tag {
  position: absolute; top: 6px; left: 6px; padding: 0.5px 5px; border-radius: 999px;
  font: 600 9px/1.35 var(--oasis-font); letter-spacing: .01em;
  color: var(--oasis-ok); background: color-mix(in srgb, var(--oasis-ok) 12%, var(--oasis-s1));
  border: 1px solid color-mix(in srgb, var(--oasis-ok) 30%, transparent);
}
.oasis-pet-medallion {
  display: inline-flex; align-items: center; justify-content: center; padding: 3px; border-radius: 14px;
  background: radial-gradient(circle, color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 18%, transparent), transparent 72%);
}
.oasis-pet-medallion > :is(img, .oasis-pet-composite) { display: block; width: 68px; height: 68px; }
.oasis-pet-name { font-size: 12px; font-weight: 600; color: var(--oasis-fg); line-height: 1.25; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oasis-pet-sub { font-size: 11px; font-weight: 400; color: var(--oasis-fg3); line-height: 1.3; max-width: 100%; text-wrap: balance; overflow-wrap: anywhere; }
.oasis-pet-sync {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
  padding: 8px 10px; border-radius: var(--oasis-r-md);
  border: 1px solid var(--oasis-b1); background: color-mix(in srgb, var(--oasis-fg) 2.2%, var(--oasis-s0));
}
.oasis-pet-sync-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 6px; min-width: 0; flex: 1 1 140px; font-size: 11px; color: var(--oasis-fg3); overflow-wrap: anywhere; }
.oasis-pet-sync-meta strong { font-size: 12px; font-weight: 600; color: var(--oasis-fg); }
.oasis-pet-controls { gap: 11px; }
.oasis-pet-controls-grid { display: flex; flex-wrap: wrap; gap: 10px 20px; align-items: end; }
.oasis-pet-field { display: flex; flex-direction: column; min-width: 0; flex: 0 1 auto; }
.oasis-pet-field .oasis-seg { width: fit-content; max-width: 100%; }
.oasis-pet-field .oasis-seg button { flex: 0 1 auto; min-width: 0; padding-inline: 11px; font-size: 11.5px; }
.oasis-pet-specimen > .oasis-pet-composite { width: calc(var(--pet-size, var(--pet-hero, 124px)) * var(--pet-scale, 1)); height: calc(var(--pet-size, var(--pet-hero, 124px)) * var(--pet-scale, 1)); }
@container oasis-stage (max-width: 520px) {
  .oasis-pet-stage { --pet-scale: 0.84; }
  .oasis-pet-roster, .oasis-pet-roster-ai { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .oasis-pet-medallion > :is(img, .oasis-pet-composite) { width: 60px; height: 60px; }
  .oasis-pet-specimen > img { width: calc(var(--pet-size, var(--pet-hero, 124px)) * 0.84); height: calc(var(--pet-size, var(--pet-hero, 124px)) * 0.84); }
  .oasis-pet-controls-grid { display: grid; grid-template-columns: 1fr; }
  .oasis-pet-field .oasis-seg { width: 100%; }
  .oasis-pet-field .oasis-seg button { flex: 1 0 auto; padding-inline: 8px; }
  .oasis-pet-choice { padding: 9px 4px 8px; }
  .oasis-pet-sync button { width: 100%; }
}
@container oasis-stage (max-width: 420px) {
  .oasis-pet-actions:has(> :nth-child(4):last-child) { display: grid; grid-template-columns: repeat(2, minmax(0, 128px)); }
  .oasis-pet-action-btn { white-space: normal; overflow-wrap: anywhere; }
}
`;
