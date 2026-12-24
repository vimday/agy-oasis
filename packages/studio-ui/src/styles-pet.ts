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
`;
