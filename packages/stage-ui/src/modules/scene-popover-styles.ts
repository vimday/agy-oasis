import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';

export const POPOVER_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
@keyframes oasisPopIn{from{opacity:0;transform:translateY(3px) scale(.985)}to{opacity:1;transform:none}}
@keyframes oasisSpin{to{transform:rotate(360deg)}}
.oasis-pop{position:fixed;z-index:${FLOATING_Z_INDEX.scenePopover};width:min(320px,100vw - 24px);padding:12px;display:grid;grid-auto-rows:max-content;gap:10px;box-sizing:border-box;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;border-radius:14px;background:var(--oasis-glass-bg);backdrop-filter:blur(20px) saturate(1.3);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);font-size:12px;line-height:1.45;animation:oasisPopIn 140ms cubic-bezier(.2,.8,.2,1);outline:none;overflow-wrap:anywhere}
.oasis-pop>*{min-width:0}
.oasis-pop button{font:inherit;cursor:pointer;border:0;background:none;color:inherit;transition:background 140ms,color 140ms,transform 140ms}
.oasis-pop button:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
.oasis-pop button:hover{background:var(--oasis-ctrl-hover)}
.oasis-pop button:active{transform:scale(.97)}
.oasis-pop strong{font-weight:600;margin-right:auto}
.oasis-pop-head,.oasis-tel-head{display:flex;align-items:center;gap:6px}
.oasis-pop-head strong{font-size:13px}
.oasis-pop .oasis-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:26px;min-height:26px;padding:2px 6px;border-radius:7px;color:var(--oasis-muted)}
.oasis-pop .oasis-btn:hover{color:var(--oasis-fg)}
.oasis-pop .oasis-close{font-size:17px;line-height:1}
.oasis-pop .oasis-refresh:disabled{cursor:progress}
.oasis-refresh:disabled svg{animation:oasisSpin .8s linear infinite}
.oasis-seg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;padding:3px;border-radius:10px;background:var(--oasis-ctrl-bg)}
.oasis-seg button{min-height:30px;padding:4px;border-radius:7px;font-weight:500;color:var(--oasis-muted)}
.oasis-seg button[aria-pressed="true"]{background:var(--oasis-glass-raised);color:var(--oasis-fg);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.oasis-pop-tel{display:grid;gap:6px;font-variant-numeric:tabular-nums}
.oasis-tel-meta,.oasis-qgrp-label{font-size:11px;color:var(--oasis-muted)}
.oasis-qgrp-label{font-weight:600}
.oasis-qrow{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:5px 0}
.oasis-qname{min-width:0}
.oasis-remaining{font-weight:600;white-space:nowrap;color:color-mix(in srgb,var(--success,#10b981) 45%,var(--oasis-fg))}
.oasis-remaining[data-low="1"]{color:var(--oasis-warn-fg)}
.oasis-foot-row{display:flex;align-items:center;gap:6px}
.oasis-pop .oasis-foot{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:6px;border-radius:8px;padding:8px 10px;text-align:left;font-weight:550;white-space:nowrap;background:color-mix(in srgb,var(--oasis-accent) 10%,transparent);color:color-mix(in srgb,var(--oasis-accent) 64%,var(--oasis-fg))}
.oasis-pop .oasis-foot:hover{background:color-mix(in srgb,var(--oasis-accent) 17%,transparent)}
.oasis-pop .oasis-foot-side{flex:0 0 auto;justify-content:center;background:var(--oasis-ctrl-bg);color:var(--oasis-fg)}
.oasis-pop .oasis-foot-side:hover{background:var(--oasis-ctrl-hover)}
.oasis-pop svg{flex-shrink:0}
@media (forced-colors:active){.oasis-seg button[aria-pressed="true"]{outline:1px solid Highlight}}
@media (prefers-reduced-motion:reduce){.oasis-pop,.oasis-pop *{transition:none!important;animation:none!important}}
`;
