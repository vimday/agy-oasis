export const PET_DYNAMIC_STYLES = `
/* Dynamic multi-pose transitions, Joi 420ms bottom-up scan-wipe morph, and Joi persona selector */
.oasis-pet-composite[data-morph="scan"] .oasis-pet-layer.photo.morph-out {
  animation: oasis-pet-scan-out 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.oasis-pet-composite[data-morph="scan"] .oasis-pet-layer.photo.morph-in {
  animation: oasis-pet-scan-in 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.oasis-pet-composite[data-morph="pop"] .oasis-pet-layer.photo.morph-in {
  animation: oasis-pet-pop-in 260ms cubic-bezier(0.22, 1, 0.36, 1);
}
.oasis-pet-scanbeam {
  position: absolute; left: 8%; right: 8%; height: 3px; bottom: 8%; z-index: 4; pointer-events: none;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, #38bdf8 20%, #f0f9ff 50%, #f472b6 80%, transparent);
  box-shadow: 0 0 9px 1.5px rgba(56, 189, 248, 0.78), 0 0 14px 2px rgba(244, 114, 182, 0.56);
  animation: oasis-pet-scanbeam 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.oasis-pet-scanbeam::after {
  content: ""; position: absolute; left: 6%; right: 6%; top: 2px; height: 14px;
  background: linear-gradient(to bottom, rgba(56, 189, 248, 0.34), rgba(244, 114, 182, 0.16), transparent);
}
@keyframes oasis-pet-scan-out {
  0% { clip-path: inset(0 0 0 0); opacity: 1; }
  100% { clip-path: inset(0 0 100% 0); opacity: 0.25; }
}
@keyframes oasis-pet-scan-in {
  0% { clip-path: inset(100% 0 0 0); opacity: 0.82; }
  100% { clip-path: inset(0 0 0 0); opacity: 1; }
}
@keyframes oasis-pet-scanbeam {
  0% { bottom: 8%; opacity: 0; }
  12% { opacity: 1; }
  88% { opacity: 0.95; }
  100% { bottom: 92%; opacity: 0; }
}
@keyframes oasis-pet-pop-in {
  0% { transform: scale(0.92, 1.06) translateY(2px); opacity: 0.75; }
  55% { transform: scale(1.04, 0.97) translateY(-2px); opacity: 1; }
  100% { transform: scale(1, 1) translateY(0); opacity: 1; }
}
.oasis-pet-stage .oasis-pet-specimen[data-mood="idle"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo {
  animation: oasis-pet-breathe 3.4s ease-in-out infinite;
}
@keyframes oasis-pet-breathe {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-2.2%); }
}
.oasis-pet-styles {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; max-width: 100%;
  padding-top: 2px; border-top: 1px dashed var(--oasis-b1); width: 100%;
}
.oasis-pet-styles button {
  display: inline-flex; align-items: center; gap: 4px;
  min-height: 22px; padding: 2px 7.5px; border-radius: 999px;
  border: 1px solid var(--oasis-b1); background: color-mix(in srgb, var(--oasis-s1) 86%, transparent);
  color: var(--oasis-fg3); font: 500 10.5px/1.2 var(--oasis-font); cursor: pointer; white-space: nowrap;
  transition: border-color 140ms var(--oasis-ease), color 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease);
}
.oasis-pet-styles button:hover { color: var(--oasis-fg); border-color: var(--oasis-b2); }
.oasis-pet-styles button[data-active="true"] {
  color: var(--oasis-fg); font-weight: 600;
  border-color: color-mix(in srgb, #f472b6 52%, var(--oasis-b1));
  background: color-mix(in srgb, #f472b6 12%, var(--oasis-s1));
}
.oasis-pet-styles button:focus-visible { outline: none; box-shadow: var(--oasis-focus-ring); }
.oasis-pet-style-dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; background: #f472b6; }
.oasis-pet-style-dot[data-style="auto"] { background: linear-gradient(135deg, #38bdf8, #f472b6, #fde047); }
.oasis-pet-style-dot[data-style="billboard"] { background: #f472b6; }
.oasis-pet-style-dot[data-style="rain"] { background: #facc15; }
.oasis-pet-style-dot[data-style="noir"] { background: #2dd4bf; }
.oasis-pet-style-dot[data-style="domestic"] { background: #fbbf24; }
.oasis-pet-style-dot[data-style="coat"] { background: linear-gradient(135deg, #334155, #38bdf8); }
.oasis-pet-style-dot[data-style="sync"] { background: linear-gradient(135deg, #38bdf8, #f472b6); }
.oasis-pet-style-dot[data-style="glitch"] { background: #38bdf8; }
.oasis-pet-style-dot[data-style="royal"] { background: #f59e0b; }
.oasis-pet-style-dot[data-style="knight"] { background: #94a3b8; }
.oasis-pet-style-dot[data-style="holiday"] { background: #ef4444; }
.oasis-pet-style-dot[data-style="duo"] { background: linear-gradient(135deg, #ffffff 45%, #e2c59b 55%); border: 1px solid rgba(15, 23, 42, 0.25); }
.oasis-pet-surprise-btn {
  border-color: color-mix(in srgb, var(--pet-accent, #f472b6) 46%, var(--oasis-b1)) !important;
  background: linear-gradient(135deg, color-mix(in srgb, var(--pet-accent, #f472b6) 11%, var(--oasis-s1)), color-mix(in srgb, #38bdf8 9%, var(--oasis-s1))) !important;
  color: var(--oasis-fg) !important; font-weight: 600 !important;
}
.oasis-pet-surprise-btn[data-rolling="1"] {
  background: linear-gradient(135deg, color-mix(in srgb, var(--pet-accent, #f472b6) 24%, var(--oasis-s1)), color-mix(in srgb, #38bdf8 20%, var(--oasis-s1))) !important;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--pet-accent, #f472b6) 36%, transparent);
}
/* Clean puck-free Joi roster portrait framing + luminous gallery aura */
.oasis-pet-roster-portrait {
  border-radius: 14px;
  overflow: hidden;
  box-shadow: inset 0 0 0 1px rgba(244, 114, 182, 0.22), 0 4px 12px rgba(0, 0, 0, 0.14);
  background: radial-gradient(circle at 50% 38%, rgba(244, 114, 182, 0.20), rgba(56, 189, 248, 0.10) 58%, transparent 84%);
}
.oasis-pet-layer.photo.roster-joi {
  inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center top;
  -webkit-mask-image: linear-gradient(to bottom, #000 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 78%, transparent 100%);
}
/* Hover-gated organic pointer lean + stochastic autonomous curiosity beats */
.oasis-pet-specimen:hover > .oasis-pet-composite {
  transform: translate(var(--pet-lx, 0px), var(--pet-ly, 0px)) rotate(var(--pet-rot, 0deg));
  transition: transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
}
.oasis-pet-specimen[data-curiosity="glance"][data-hop="0"] > .oasis-pet-composite {
  animation: oasis-pet-curiosity-glance 1180ms cubic-bezier(0.22, 1, 0.36, 1);
}
.oasis-pet-specimen[data-curiosity="hop"][data-hop="0"] > .oasis-pet-composite {
  animation: oasis-pet-curiosity-hop 740ms cubic-bezier(0.22, 1, 0.36, 1);
}
.oasis-pet-specimen[data-curiosity="sparkle"][data-hop="0"] > .oasis-pet-composite {
  animation: oasis-pet-curiosity-glow 920ms ease-in-out;
}
@keyframes oasis-pet-curiosity-glance {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  28% { transform: rotate(-4.5deg) translateY(-1.5px); }
  66% { transform: rotate(3.8deg) translateY(-1px); }
}
@keyframes oasis-pet-curiosity-hop {
  0%, 100% { transform: translateY(0) scale(1, 1); }
  25% { transform: translateY(1.5px) scale(1.04, 0.96); }
  55% { transform: translateY(-7px) scale(0.97, 1.04); }
}
@keyframes oasis-pet-curiosity-glow {
  0%, 100% { filter: drop-shadow(0 0 0 transparent); }
  50% { filter: drop-shadow(0 0 10px color-mix(in srgb, var(--pet-accent, #f472b6) 44%, transparent)); }
}
/* Stochastic floating micro-VFX particles & surprise prism halo */
.oasis-pet-fx-layer { position: absolute; inset: -10px; pointer-events: none; z-index: 5; overflow: visible; }
.oasis-pet-fx-p {
  position: absolute; font-size: 13px; line-height: 1; font-weight: 700;
  color: var(--pet-accent, var(--oasis-accent));
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.24);
  animation: oasis-pet-fx-float 960ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.oasis-pet-fx-p[data-tone="alt"] { color: #38bdf8; }
.oasis-pet-fx-p[data-tone="gold"] { color: #fbbf24; }
.oasis-pet-fx-p[data-tone="prism"] {
  background: linear-gradient(135deg, #38bdf8, #f472b6, #fde047);
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
@keyframes oasis-pet-fx-float {
  0% { opacity: 0; transform: translate(0, 4px) scale(0.45); }
  18% { opacity: 1; transform: translate(calc(var(--fx-dx, 0px) * 0.28), calc(var(--fx-dy, -16px) * 0.28)) scale(var(--fx-s, 1)); }
  100% { opacity: 0; transform: translate(var(--fx-dx, 0px), var(--fx-dy, -24px)) scale(calc(var(--fx-s, 1) * 0.72)); }
}
.oasis-pet-prism-halo {
  position: absolute; inset: 4%; border-radius: 50%; pointer-events: none; z-index: 0;
  border: 1.5px solid transparent;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.55), rgba(244, 114, 182, 0.58), rgba(253, 224, 71, 0.55)) border-box;
  -webkit-mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
  animation: oasis-pet-halo 760ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
@keyframes oasis-pet-halo {
  0% { opacity: 0.9; transform: scale(0.76); }
  100% { opacity: 0; transform: scale(1.24); }
}
/* BR2049 DNEG Hologram Face-Safe Micro-VFX & Emanator Interference Ripples */
.oasis-pet-ripple, .oasis-pet-ripple::after {
  position: absolute; left: 50%; bottom: 10%; width: 58%; height: 14%; border-radius: 50%;
  pointer-events: none; z-index: 4;
  border: 1.5px solid rgba(56, 189, 248, 0.75);
  box-shadow: 0 0 8px rgba(244, 114, 182, 0.45);
  animation: oasis-joi-ripple 680ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.oasis-pet-ripple::after { content: ""; inset: 0; width: 100%; height: 100%; border-color: rgba(244, 114, 182, 0.72); animation-delay: 110ms; }
@keyframes oasis-joi-ripple {
  0% { opacity: 0.82; transform: translate(-50%, 0) scale(0.52); }
  100% { opacity: 0; transform: translate(-50%, -240%) scale(1.26); }
}
.oasis-pet-holo-fx { position: absolute; inset: 0; pointer-events: none; z-index: 3; overflow: hidden; border-radius: 10px; }
.oasis-pet-holo-fx::before {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(108deg, transparent 36%, rgba(186, 230, 253, 0.22) 48%, rgba(244, 114, 182, 0.16) 52%, transparent 64%);
  -webkit-mask-image: radial-gradient(circle at 50% 34%, transparent 25%, #000 46%);
  mask-image: radial-gradient(circle at 50% 34%, transparent 25%, #000 46%);
  transform: translateX(-120%);
  animation: oasis-joi-sheen 8.5s ease-in-out infinite;
}
@keyframes oasis-joi-sheen {
  0%, 86%, 100% { transform: translateX(-120%); opacity: 0; }
  90% { opacity: 1; }
  98% { transform: translateX(120%); opacity: 0; }
}
.oasis-pet-holo-fx::after { content: ""; position: absolute; inset: 0; opacity: 0; }
[data-char="joi"][data-pose="billboard"] .oasis-pet-holo-fx::after,
[data-char="joi"][data-pose="sync"] .oasis-pet-holo-fx::after {
  background: linear-gradient(90deg, rgba(56, 189, 248, 0.28) 0 12%, transparent 22% 78%, rgba(244, 114, 182, 0.28) 88% 100%);
  -webkit-mask-image: repeating-linear-gradient(0deg, #000 0 1.5px, transparent 1.5px 9px);
  mask-image: repeating-linear-gradient(0deg, #000 0 1.5px, transparent 1.5px 9px);
  animation: oasis-joi-pulse 3.2s ease-in-out infinite;
}
[data-char="joi"][data-pose="rain"] .oasis-pet-holo-fx::after {
  opacity: 0.72;
  background: repeating-linear-gradient(-15deg, rgba(186, 230, 253, 0.42) 0 1px, transparent 1px 11px);
  -webkit-mask-image: linear-gradient(90deg, #000 18%, transparent 28% 72%, #000 82%);
  mask-image: linear-gradient(90deg, #000 18%, transparent 28% 72%, #000 82%);
  background-size: 200% 200%;
  animation: oasis-joi-rain 1.5s linear infinite;
}
[data-char="joi"][data-pose="noir"] .oasis-pet-holo-fx::after,
[data-char="joi"][data-pose="coat"] .oasis-pet-holo-fx::after {
  opacity: 0.52;
  background: repeating-linear-gradient(0deg, rgba(45, 212, 191, 0.42) 0 2px, transparent 2px 10px);
  -webkit-mask-image: linear-gradient(90deg, #000 14%, transparent 24% 76%, #000 86%);
  mask-image: linear-gradient(90deg, #000 14%, transparent 24% 76%, #000 86%);
  animation: oasis-joi-pulse 3.6s ease-in-out infinite;
}
[data-char="joi"][data-pose="domestic"] .oasis-pet-holo-fx::after {
  background: radial-gradient(circle at 50% 62%, rgba(253, 224, 130, 0.22), transparent 64%);
  animation: oasis-joi-pulse 3.8s ease-in-out infinite;
}
[data-char="joi"][data-pose="error"] .oasis-pet-layer.photo {
  animation: oasis-joi-desync 1.35s steps(1) infinite;
}
@keyframes oasis-joi-pulse { 0%, 100% { opacity: 0.35; } 50% { opacity: 0.85; } }
@keyframes oasis-joi-rain { 0% { background-position: 0 0; } 100% { background-position: -14px 48px; } }
@keyframes oasis-joi-desync {
  0%, 88%, 100% { transform: none; filter: none; }
  90% { transform: translateX(-1.6px); filter: drop-shadow(-1.5px 0 rgba(56,189,248,0.58)) drop-shadow(1.5px 0 rgba(244,114,182,0.58)); }
  94% { transform: translateX(1.4px); filter: drop-shadow(1.2px 0 rgba(56,189,248,0.52)); }
}
@media (prefers-reduced-motion: reduce) {
  .oasis-pet-specimen *, .oasis-pet-fx-p, .oasis-pet-prism-halo, .oasis-pet-holo-fx, .oasis-pet-holo-fx::before, .oasis-pet-holo-fx::after, .oasis-pet-ripple, .oasis-pet-ripple::after { animation: none !important; transition: none !important; }
}
`;
