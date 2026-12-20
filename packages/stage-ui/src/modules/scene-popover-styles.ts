import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';

export const POPOVER_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
@keyframes oasisPopIn{from{opacity:0;transform:translateY(3px) scale(.985)}to{opacity:1;transform:none}}
@keyframes oasisSpin{to{transform:rotate(360deg)}}
.oasis-pop{
  --oasis-accent-soft:color-mix(in srgb,var(--oasis-accent) 16%,transparent);
  position:fixed;z-index:${FLOATING_Z_INDEX.scenePopover};width:min(338px,100vw - 24px);
  padding:12px 14px;display:flex;flex-direction:column;gap:11px;box-sizing:border-box;
  overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;border-radius:16px;
  background:var(--oasis-glass-bg);backdrop-filter:blur(22px) saturate(1.2);color:var(--oasis-fg);
  border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);
  font:12px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums;
  animation:oasisPopIn 140ms cubic-bezier(.2,.8,.2,1);outline:none;overflow-wrap:anywhere
}
.oasis-pop *{min-width:0;box-sizing:border-box}
.oasis-pop>*{flex:none}
.oasis-pop>.oasis-pane{flex:1 1 auto;min-height:54px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:3px;margin:-3px}
.oasis-pane:focus-visible{outline:1px solid var(--oasis-accent);outline-offset:1px;border-radius:6px}
.oasis-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.oasis-pop button{font:inherit;cursor:pointer;border:0;background:none;color:inherit;transition:background 140ms,color 140ms,transform 140ms}
.oasis-pop select:focus-visible,.oasis-pop button:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
.oasis-pop button:disabled{opacity:.62;cursor:default}
.oasis-pop button:enabled:hover{background:var(--oasis-ctrl-hover)}
.oasis-pop button:enabled:active{transform:scale(.97)}
.oasis-pop-head,.oasis-tel-head{display:flex;align-items:center;gap:6px}
.oasis-pop-head strong{margin-right:auto;font-size:14.5px;font-weight:630;letter-spacing:-.03em}
.oasis-pop .oasis-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:28px;min-height:30px;padding:3px 7px;border-radius:7px;color:var(--oasis-muted)}
.oasis-pop .oasis-btn:enabled:hover{color:var(--oasis-fg)}
.oasis-pop .oasis-pop-sound{padding-inline:8px;background:var(--oasis-ctrl-bg);font-size:11px;color:var(--oasis-fg)}
.oasis-pop .oasis-close{flex-shrink:0;font-size:18px;line-height:1;padding:2px 6px}
.oasis-pop .oasis-refresh:disabled{cursor:progress}
.oasis-refresh:disabled svg{animation:oasisSpin .8s linear infinite}
.oasis-seg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;padding:3px;border-radius:10px;background:var(--oasis-ctrl-bg)}
.oasis-seg button{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:30px;padding:4px 3px;border-radius:7px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--oasis-muted)}
.oasis-seg button[aria-selected="true"]{background:var(--oasis-glass-raised);color:var(--oasis-fg);font-weight:600;box-shadow:var(--oasis-hi-edge),0 1px 4px rgba(0,0,0,.16)}
.oasis-seg button span:last-child{overflow:hidden;text-overflow:ellipsis}
.oasis-scene-dot{width:5px;height:5px;border-radius:999px;background:var(--oasis-accent);flex-shrink:0}
.oasis-panel{display:grid;gap:8px}
.oasis-scene-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 9px;min-height:36px;border-radius:9px;background:color-mix(in srgb,var(--oasis-accent) 7%,var(--oasis-ctrl-bg));border:1px solid var(--oasis-border-soft)}
.oasis-scene-name{color:var(--oasis-muted)}
.oasis-scene-name strong{color:var(--oasis-fg);font-weight:600}
.oasis-pop .oasis-apply-btn{padding:6px 9px;border-radius:6px;font-size:11.5px;font-weight:600;background:var(--oasis-accent-soft);color:color-mix(in srgb,var(--oasis-accent) 76%,var(--oasis-fg))}
.oasis-pop .oasis-apply-btn:hover{background:color-mix(in srgb,var(--oasis-accent) 24%,transparent)}
.oasis-ctrl-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:32px}
.oasis-ctrl-lbl{font-size:12px;color:var(--oasis-muted);flex:1}
.oasis-sel{width:58%;min-height:32px;padding:4px 6px;text-overflow:ellipsis;border-radius:7px;border:1px solid var(--oasis-border);background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:11.5px;outline:none;cursor:pointer}
.oasis-sel-grow{flex:1;max-width:none;min-width:0}
.oasis-sel:focus-visible{border-color:var(--oasis-accent)}
.oasis-pop .oasis-toggle{display:flex;align-items:center;justify-content:center;min-height:32px;padding:4px 10px;border-radius:7px;font-size:11.5px;font-weight:550;background:var(--oasis-ctrl-bg);color:var(--oasis-muted);border:1px solid var(--oasis-border)}
.oasis-pop .oasis-toggle[data-on="1"]{background:var(--oasis-accent-soft);color:color-mix(in srgb,var(--oasis-accent) 76%,var(--oasis-fg));border-color:color-mix(in srgb,var(--oasis-accent) 34%,transparent)}
.oasis-mini-seg{display:inline-flex;gap:2px;padding:2px;border-radius:7px;background:var(--oasis-ctrl-bg);max-width:66%}
.oasis-mini-seg button{padding:5px 6px;border-radius:5px;font-size:11.5px;color:var(--oasis-muted)}
.oasis-mini-seg button[aria-pressed="true"]{background:var(--oasis-glass-raised);color:var(--oasis-fg);font-weight:600;box-shadow:var(--oasis-hi-edge),0 1px 2px rgba(0,0,0,.12)}
.oasis-pop-tel{display:grid;gap:8px;max-height:225px;overflow-y:auto;scrollbar-width:thin;padding:3px;margin:-3px}
.oasis-tel-head strong{font-size:12px;font-weight:600;margin-right:auto}
.oasis-tel-meta,.oasis-qgrp-label{font-size:11px;color:var(--oasis-muted)}
.oasis-qgrp{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,110px),1fr));gap:9px 14px}
.oasis-qgrp+.oasis-qgrp{border-top:1px solid var(--oasis-border-soft);padding-top:10px;margin-top:3px}
.oasis-qgrp-label{grid-column:1/-1;font-weight:560}
.oasis-qrow{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto 4px 1fr;gap:6px}
.oasis-qtrack{grid-row:2;height:4px;border-radius:4px;overflow:hidden;background:var(--oasis-ctrl-bg)}
.oasis-qtrack span{display:block;height:100%;border-radius:inherit;background:var(--oasis-accent);transition:width 220ms cubic-bezier(.2,.8,.2,1)}
.oasis-qtrack[data-week] span{background:var(--oasis-ring-7d)}
.oasis-qtrack[data-low="1"] span{background:var(--oasis-warn-fg)}
.oasis-qname{grid-row:3;font-weight:540}
.oasis-remaining{grid-row:1;font-weight:620;font-size:15px;letter-spacing:-.02em;color:var(--oasis-fg)}
.oasis-remaining[data-low="1"]{color:var(--oasis-warn-fg)}
.oasis-foot-row{display:flex;align-items:stretch;gap:6px;border-top:1px solid var(--oasis-border-soft);padding-top:10px}
.oasis-pop .oasis-foot{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:6px;border-radius:8px;padding:8px 10px;text-align:left;font-weight:580;background:color-mix(in srgb,var(--oasis-accent) 12%,transparent);color:color-mix(in srgb,var(--oasis-accent) 70%,var(--oasis-fg))}
.oasis-pop .oasis-foot:hover{background:color-mix(in srgb,var(--oasis-accent) 20%,transparent)}
.oasis-pop .oasis-foot-side{flex:0 0 auto;justify-content:center;background:var(--oasis-ctrl-bg);color:var(--oasis-fg)}
.oasis-pop .oasis-foot-side:hover{background:var(--oasis-ctrl-hover)}
.oasis-pop svg{flex-shrink:0}
@media (max-width:310px) {
  .oasis-pop{padding:9px;gap:8px}
  .oasis-seg button{font-size:11px;gap:2px}
  .oasis-pop-sound span{display:none}
  .oasis-ctrl-row:has(.oasis-mini-seg){display:grid}
  .oasis-mini-seg{max-width:100%}
  .oasis-mini-seg button{flex:1}
}
@media (max-height:450px){.oasis-pop{gap:8px}.oasis-pop-tel{max-height:none;overflow:visible}}
@media (forced-colors:active){.oasis-seg button[aria-selected="true"]{outline:1px solid Highlight}}
@media (prefers-reduced-motion:reduce){.oasis-pop,.oasis-pop *{transition:none!important;animation:none!important}}
`;
