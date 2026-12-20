import { SCENE_PICKER_STYLES } from '@agy-oasis/studio-ui';
import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';

export const POPOVER_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
@keyframes oasisPopIn{from{opacity:.82;transform:translateY(2px)}to{opacity:1;transform:none}}
@keyframes oasisSpin{to{transform:rotate(360deg)}}
.oasis-pop{
  --oasis-b1:var(--oasis-border-soft);--oasis-s1:var(--oasis-opaque-surface);
  --oasis-fg2:var(--oasis-muted);--oasis-font:ui-sans-serif,-apple-system,system-ui,sans-serif;
  position:fixed;z-index:${FLOATING_Z_INDEX.scenePopover};width:min(362px,100vw - 24px);
  padding:12px 14px;display:flex;flex-direction:column;gap:11px;box-sizing:border-box;
  overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;border-radius:16px;
  background:var(--oasis-opaque-surface);color:var(--oasis-fg);
  border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);
  font:12px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums;
  animation:oasisPopIn 90ms cubic-bezier(.2,.8,.2,1);outline:none;overflow-wrap:anywhere
}
.oasis-pop *{min-width:0;box-sizing:border-box}
.oasis-pop>*{flex:none}
.oasis-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.oasis-pop button{font:inherit;cursor:pointer;border:0;background:none;color:inherit;transition:background 80ms,color 80ms}
.oasis-pop select:focus-visible,.oasis-pop button:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
.oasis-pop button:disabled{opacity:.62;cursor:default}
.oasis-pop button:not([data-scene]):enabled:hover{background:var(--oasis-ctrl-hover)}
.oasis-pop button:not([data-scene]):enabled:active{transform:scale(.97)}
.oasis-pop-head,.oasis-tel-head{display:flex;align-items:center;gap:6px}
.oasis-pop-head strong{margin-right:auto;font-size:14.5px;font-weight:630;letter-spacing:-.03em}
.oasis-pop .oasis-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:28px;min-height:30px;padding:3px 7px;border-radius:7px;color:var(--oasis-muted)}
.oasis-pop .oasis-btn:enabled:hover{color:var(--oasis-fg)}
.oasis-pop .oasis-pop-sound{padding-inline:8px;background:var(--oasis-ctrl-bg);font-size:11px;color:var(--oasis-fg)}
.oasis-pop .oasis-close{flex-shrink:0;font-size:18px;line-height:1;padding:2px 6px}
.oasis-pop .oasis-refresh:disabled{cursor:progress}
.oasis-refresh:disabled svg{animation:oasisSpin .8s linear infinite}
${SCENE_PICKER_STYLES}
.oasis-pop .oasis-scene-picker{gap:6px}
.oasis-pop-tel{display:grid;gap:5px;border-top:1px solid var(--oasis-border-soft);padding-top:6px}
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
.oasis-foot-row{display:flex;align-items:center;flex-wrap:wrap;gap:1px;border-top:1px solid var(--oasis-border-soft);padding-top:8px}
.oasis-pop .oasis-foot-row button{font-size:11.5px;padding:5px 6px;min-height:30px;border-radius:6px}
.oasis-pop .oasis-foot{margin-right:auto;display:flex;gap:4px;align-items:center;font-weight:610;color:var(--oasis-accent)}
.oasis-pop .oasis-foot span{font-size:14px}
.oasis-pop svg{flex-shrink:0}
@media (max-width:335px) {
  .oasis-pop{padding:9px;gap:8px}
  .oasis-pop-sound span{display:none}
  .oasis-pop .oasis-foot-row button{font-size:11px;padding-inline:4px}
}
@media (max-height:450px){.oasis-pop{gap:8px}}
@media (prefers-reduced-motion:reduce){.oasis-pop,.oasis-pop *{transition:none!important;animation:none!important}}
`;
