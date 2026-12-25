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
  border: 1px solid color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 20%, var(--oasis-b1));
  background: radial-gradient(ellipse 58% 62% at 50% 42%, color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 12%, transparent), transparent 72%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-fg) 1.5%, var(--oasis-s1)) 0%, var(--oasis-s0) 100%);
  box-shadow: var(--oasis-hi-edge), inset 0 -1px 8px rgba(0, 0, 0, 0.04);
}
[data-oasis-scheme="dark"] .oasis-pet-stage {
  border-color: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 24%, var(--oasis-b1));
  background: radial-gradient(ellipse 60% 64% at 50% 40%, color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 18%, transparent), transparent 70%),
    linear-gradient(180deg, color-mix(in srgb, var(--oasis-s2) 52%, var(--oasis-s0)) 0%, var(--oasis-s0) 100%);
  box-shadow: var(--oasis-hi-edge), inset 0 4px 18px rgba(0, 0, 0, 0.44);
}
.oasis-pet-quip {
  position: relative; max-width: min(100%, 340px); padding: 5.5px 14px; border-radius: 999px; margin-bottom: 1px;
  border: 1px solid color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 28%, var(--oasis-b1));
  background: var(--oasis-glass, color-mix(in srgb, var(--oasis-s1) 88%, transparent));
  backdrop-filter: blur(14px) saturate(150%); -webkit-backdrop-filter: blur(14px) saturate(150%);
  color: var(--oasis-fg2); font-size: 11.5px; font-weight: 500; line-height: 1.35; letter-spacing: 0.005em; text-align: center;
  box-shadow: var(--oasis-hi-edge), 0 3px 12px rgba(0, 0, 0, 0.08);
  transition: border-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), transform 110ms var(--oasis-ease);
}
.oasis-pet-quip:hover { color: var(--oasis-fg); border-color: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 46%, var(--oasis-b1)); }
.oasis-pet-quip:active { transform: scale(0.98); }
.oasis-pet-specimen {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 4px 18px 8px; border: 1px solid transparent; border-radius: var(--oasis-r-md);
  background: transparent; cursor: pointer; user-select: none; touch-action: none;
  transition: transform 140ms var(--oasis-ease);
}
.oasis-pet-specimen:hover { transform: translateY(-2px); }
.oasis-pet-specimen:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); border-color: var(--oasis-accent); }
.oasis-pet-card[data-character="whale"] { --pet-hero: 146px; }
.oasis-pet-card[data-character="joi"] { --pet-hero: 162px; }
.oasis-pet-specimen > img, .oasis-pet-specimen > .oasis-pet-composite { position: relative; z-index: 1; display: block; width: var(--pet-hero, 124px); height: var(--pet-hero, 124px); transform-origin: center bottom; }
.oasis-pet-specimen[data-hop="pup"] > :is(img, .oasis-pet-composite), .oasis-pet-specimen[data-hop="golden"] > :is(img, .oasis-pet-composite), .oasis-pet-specimen[data-hop="whale"] > :is(img, .oasis-pet-composite) { animation: oasis-pet-hop 460ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-specimen[data-hop="rocky"] > :is(img, .oasis-pet-composite), .oasis-pet-specimen[data-hop="tars"] > :is(img, .oasis-pet-composite) { animation: oasis-pet-shimmy 520ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-specimen[data-hop="joi"] > :is(img, .oasis-pet-composite) { animation: oasis-pet-levitate 560ms cubic-bezier(0.22, 1, 0.36, 1); }
.oasis-pet-composite { position: relative; display: inline-block; flex-shrink: 0; }
.oasis-pet-layer { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; pointer-events: none; transition: transform 180ms var(--oasis-ease), opacity 180ms var(--oasis-ease), filter 180ms var(--oasis-ease); }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"], [data-char="whale"], [data-char="rocky"], [data-char="tars"]) .oasis-pet-layer.photo { inset: 2%; width: 96%; height: 96%; }
.oasis-pet-composite:is([data-char="pup"], [data-char="golden"], [data-char="whale"])[data-mood="sleep"] .oasis-pet-layer.photo { opacity: .92; }
.oasis-pet-composite[data-char="joi"] .oasis-pet-layer.photo { inset: 0; width: 100%; height: 100%; }
.oasis-pet-composite[data-char="joi"][data-mood="complete"] .oasis-pet-layer.photo { filter: brightness(1.04) saturate(1.06); }
.oasis-pet-composite[data-char="joi"][data-mood="error"] .oasis-pet-layer.photo { filter: contrast(1.03) saturate(1.04); }
.oasis-pet-composite[data-char="joi"][data-mood="sleep"] .oasis-pet-layer.photo { opacity: 1; filter: brightness(.92) saturate(.94); }
.oasis-pet-composite:is([data-char="rocky"], [data-char="tars"])[data-mood="sleep"] .oasis-pet-layer.photo { opacity: .9; }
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
  width: 104px; height: 1px; margin-top: 2px;
  background: linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--pet-accent, var(--oasis-b2)) 40%, var(--oasis-b2)) 30%, color-mix(in srgb, var(--pet-accent, var(--oasis-b2)) 40%, var(--oasis-b2)) 70%, transparent 100%);
  position: relative;
}
.oasis-pet-plinth::before {
  content: ""; position: absolute; left: 50%; top: -4px; transform: translateX(-50%);
  width: 48px; height: 7px; border-radius: 50%;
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
  min-height: 24px; padding: 2px 8.5px; border-radius: 999px;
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
.oasis-pet-actions {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; width: 100%;
  padding-top: 6px; border-top: 1px solid color-mix(in srgb, var(--oasis-b1) 80%, transparent);
}
.oasis-pet-action-btn {
  display: inline-flex; align-items: center; gap: 4px; min-height: 24px; padding: 2px 9px;
  border-radius: 999px; border: 1px solid var(--oasis-b1);
  background: color-mix(in srgb, var(--oasis-s1) 82%, transparent);
  color: var(--oasis-fg2); font: 500 11px/1.2 var(--oasis-font); cursor: pointer; white-space: nowrap;
  box-shadow: var(--oasis-hi-edge);
  transition: border-color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), transform 90ms var(--oasis-ease);
}
.oasis-pet-action-btn:hover { color: var(--oasis-fg); background: var(--oasis-s2); border-color: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 42%, var(--oasis-b1)); }
.oasis-pet-action-btn:active { transform: scale(0.97); }
.oasis-pet-action-btn:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); }
.oasis-pet-roster { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.oasis-pet-choice {
  position: relative; align-items: center; justify-content: center; gap: 5px;
  padding: 12px 6px 10px; text-align: center; border-radius: 12px; min-width: 0;
  background: color-mix(in srgb, var(--oasis-fg) 2.2%, transparent); border-color: var(--oasis-b1);
  transition: transform 150ms var(--oasis-ease), border-color 150ms var(--oasis-ease), background-color 150ms var(--oasis-ease), box-shadow 150ms var(--oasis-ease);
}
.oasis-pet-choice:hover { transform: translateY(-1.5px); border-color: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 38%, var(--oasis-b1)); }
.oasis-pet-choice::before {
  content: ""; position: absolute; top: 8px; right: 8px; width: 6px; height: 6px; border-radius: 50%;
  background: color-mix(in srgb, var(--oasis-fg) 14%, transparent);
  transition: background-color 140ms var(--oasis-ease), box-shadow 140ms var(--oasis-ease);
}
.oasis-pet-choice[data-active="true"] {
  border-color: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 52%, transparent);
  background: color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 9%, transparent);
  box-shadow: var(--oasis-hi-edge), 0 0 0 1px color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 28%, transparent);
}
.oasis-pet-choice[data-active="true"]::before {
  background: var(--pet-accent, var(--oasis-accent));
  box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 24%, transparent);
}
.oasis-pet-choice[data-staged="1"]:not([data-active="true"])::before {
  background: var(--oasis-ok);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--oasis-ok) 22%, transparent);
}
.oasis-pet-stage-tag {
  position: absolute; top: 6px; left: 6px; padding: 0.5px 5px; border-radius: 999px;
  font: 600 9px/1.35 var(--oasis-font); letter-spacing: .01em;
  color: var(--oasis-ok); background: color-mix(in srgb, var(--oasis-ok) 12%, var(--oasis-s1));
  border: 1px solid color-mix(in srgb, var(--oasis-ok) 30%, transparent);
}
.oasis-pet-medallion {
  display: inline-flex; align-items: center; justify-content: center; padding: 3px; border-radius: 14px;
  background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--pet-accent, var(--oasis-accent)) 13%, transparent), transparent 76%);
}
.oasis-pet-choice > img, .oasis-pet-choice > .oasis-pet-composite, .oasis-pet-medallion > :is(img, .oasis-pet-composite) { display: block; width: 64px; height: 64px; }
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
@container oasis-stage (max-width: 520px) {
  .oasis-pet-roster { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .oasis-pet-choice > img, .oasis-pet-choice > .oasis-pet-composite, .oasis-pet-medallion > :is(img, .oasis-pet-composite) { width: 56px; height: 56px; }
  .oasis-pet-specimen > img, .oasis-pet-specimen > .oasis-pet-composite { width: calc(var(--pet-hero, 124px) * 0.84); height: calc(var(--pet-hero, 124px) * 0.84); }
  .oasis-pet-controls-grid { display: grid; grid-template-columns: 1fr; }
  .oasis-pet-field .oasis-seg { width: 100%; }
  .oasis-pet-field .oasis-seg button { flex: 1 0 auto; padding-inline: 8px; }
  .oasis-pet-choice { padding: 9px 4px 8px; }
  .oasis-pet-sync button { width: 100%; }
}
`;
