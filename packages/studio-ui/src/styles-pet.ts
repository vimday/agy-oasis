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
  position: absolute; left: 10%; right: 10%; height: 2px; bottom: 8%; z-index: 4; pointer-events: none;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, #38bdf8 22%, #f472b6 50%, #fde047 78%, transparent);
  box-shadow: 0 0 8px 1px rgba(56, 189, 248, 0.72), 0 0 12px 1px rgba(244, 114, 182, 0.56);
  animation: oasis-pet-scanbeam 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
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
.oasis-pet-style-dot[data-style="glitch"] { background: #38bdf8; }
.oasis-pet-style-dot[data-style="royal"] { background: #f59e0b; }
.oasis-pet-style-dot[data-style="knight"] { background: #94a3b8; }
.oasis-pet-style-dot[data-style="holiday"] { background: #ef4444; }
.oasis-pet-style-dot[data-style="duo"] { background: linear-gradient(135deg, #ffffff 45%, #e2c59b 55%); border: 1px solid rgba(15, 23, 42, 0.25); }
/* Clean puck-free Joi roster portrait framing + subtle holographic aura */
.oasis-pet-roster-portrait {
  border-radius: 12px;
  overflow: hidden;
  background: radial-gradient(circle at 50% 42%, rgba(244, 114, 182, 0.16), rgba(56, 189, 248, 0.08) 60%, transparent 82%);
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
@media (prefers-reduced-motion: reduce) {
  .oasis-pet-specimen *, .oasis-pet-fx-p, .oasis-pet-prism-halo { animation: none !important; transition: none !important; }
}
`;
