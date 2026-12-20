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
  position:fixed;z-index:${FLOATING_Z_INDEX.scenePopover};width:min(380px,100vw - 24px);
  padding:10px 12px;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;
  overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;border-radius:14px;
  background:var(--oasis-opaque-surface);color:var(--oasis-fg);
  border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);
  font:12px/1.38 system-ui,sans-serif;font-variant-numeric:tabular-nums;
  animation:oasisPopIn 90ms cubic-bezier(.2,.8,.2,1);outline:none;overflow-wrap:anywhere
}
.oasis-pop *{min-width:0;box-sizing:border-box}
.oasis-pop>*{flex:none}
.oasis-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.oasis-pop button{font:inherit;cursor:pointer;border:0;background:none;color:inherit;transition:background 90ms,color 90ms,border-color 90ms}
.oasis-pop select:focus-visible,.oasis-pop button:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
.oasis-pop button:disabled{opacity:.62;cursor:default}
.oasis-pop button:not([data-scene]):not(.oasis-qtile):enabled:hover{background:var(--oasis-ctrl-hover)}
.oasis-pop button:not([data-scene]):enabled:active{transform:scale(.98)}
.oasis-pop-head,.oasis-tel-head{display:flex;align-items:center;gap:6px}
.oasis-pop-head{min-height:26px}
.oasis-pop-head strong{margin-right:auto;font-size:13.5px;font-weight:640;letter-spacing:-.025em;line-height:1}
.oasis-pop .oasis-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:26px;min-height:26px;padding:2px 7px;border-radius:7px;color:var(--oasis-muted)}
.oasis-pop .oasis-btn:enabled:hover{color:var(--oasis-fg)}
.oasis-pop .oasis-pop-sound{height:26px;padding-inline:8px;background:var(--oasis-ctrl-bg);font-size:11px;font-weight:540;color:var(--oasis-fg)}
.oasis-pop .oasis-close{flex-shrink:0;width:26px;height:26px;font-size:17px;line-height:1;padding:0}
.oasis-pop .oasis-refresh{min-width:22px;min-height:22px;width:22px;height:22px;padding:0}
.oasis-pop .oasis-refresh:disabled{cursor:progress}
.oasis-refresh:disabled svg{animation:oasisSpin .8s linear infinite}
${SCENE_PICKER_STYLES}
.oasis-pop .oasis-scene-picker{
  container:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px
}
.oasis-pop .oasis-scene-picker button[data-scene]{
  grid-column:auto;grid-template-columns:minmax(0,1fr);grid-template-rows:34px 1fr;
  align-items:stretch;padding:0;gap:0;border-radius:10px
}
.oasis-pop .oasis-mode-art{
  width:100%;height:34px;aspect-ratio:auto;border-radius:0;object-fit:cover;
  border-bottom:1px solid color-mix(in srgb,var(--oasis-fg) 10%,transparent)
}
.oasis-pop .oasis-mode-copy{padding:6px 7px;gap:2px;align-content:start}
.oasis-pop .oasis-mode-label{display:flex;flex-wrap:nowrap;align-items:center;gap:4px;line-height:1.2}
.oasis-pop .oasis-mode-label strong{
  font-size:12px;font-weight:640;line-height:1.2;letter-spacing:-.02em;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis
}
.oasis-pop .oasis-mode-label>span{display:none}
.oasis-pop .oasis-scene-picker [aria-pressed="true"] .oasis-mode-label strong{color:var(--mode-ink,var(--oasis-accent))}
.oasis-pop .oasis-mode-detail{
  font-size:10px;line-height:1.3;color:var(--oasis-muted);
  display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden
}
.oasis-pop .oasis-mode-check{position:absolute;right:5px;top:5px;left:auto}
.oasis-pop .oasis-scene-picker [aria-pressed="true"] .oasis-mode-check{
  width:16px;height:16px;background:var(--oasis-accent);color:var(--oasis-accent-fg);
  box-shadow:0 1px 3px rgba(0,0,0,.34),0 0 0 1px rgba(255,255,255,.32)
}
.oasis-pop .oasis-mode-check svg{width:10px;height:10px}
.oasis-quick{
  display:grid;gap:4px;padding:5px 6px 6px;border-radius:10px;
  background:color-mix(in srgb,var(--oasis-fg) 3.5%,transparent);
  border:1px solid var(--oasis-border-soft)
}
.oasis-quick-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:14px;padding-inline:2px}
.oasis-quick-title{
  font-size:10px;font-weight:600;letter-spacing:.045em;text-transform:uppercase;
  color:var(--oasis-muted);line-height:1.15
}
.oasis-quick-reset{
  font-size:10px;font-weight:580;line-height:1;padding:2px 7px;border-radius:999px;
  color:var(--oasis-accent);background:color-mix(in srgb,var(--oasis-accent) 12%,transparent);
  border:1px solid color-mix(in srgb,var(--oasis-accent) 28%,transparent)
}
.oasis-quick-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.oasis-pop .oasis-qtile{
  height:34px;width:100%;padding:4px 8px;border-radius:7px;text-align:left;
  display:flex;flex-direction:column;justify-content:center;gap:1px;
  background:var(--oasis-opaque-surface);border:1px solid var(--oasis-border-soft)
}
.oasis-pop .oasis-qtile:enabled:hover{
  border-color:var(--oasis-border);
  background:color-mix(in srgb,var(--oasis-fg) 5%,var(--oasis-opaque-surface))
}
.oasis-pop .oasis-qtile[data-active="1"]{
  border-color:color-mix(in srgb,var(--oasis-accent) 32%,var(--oasis-border-soft));
  background:color-mix(in srgb,var(--oasis-accent) 5%,var(--oasis-opaque-surface))
}
.oasis-qtile-top{display:flex;align-items:center;justify-content:space-between;gap:5px;width:100%}
.oasis-qtile-label{
  font-size:10px;line-height:1.15;color:var(--oasis-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis
}
.oasis-qtile-dot{
  width:5px;height:5px;border-radius:50%;flex-shrink:0;
  background:var(--oasis-border);transition:background-color 120ms,box-shadow 120ms
}
.oasis-qtile[data-active="1"] .oasis-qtile-dot{
  background:var(--oasis-accent);
  box-shadow:0 0 0 2px color-mix(in srgb,var(--oasis-accent) 22%,transparent)
}
.oasis-qtile-val{
  font-size:11.5px;font-weight:590;line-height:1.2;color:var(--oasis-fg);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:100%
}
.oasis-pop-tel{display:grid;gap:5px;border-top:1px solid var(--oasis-border-soft);padding-top:6px}
.oasis-tel-head{min-height:20px}
.oasis-tel-head strong{font-size:11.5px;font-weight:620;white-space:nowrap}
.oasis-tel-plan{
  font-size:10px;font-weight:560;line-height:1.2;padding:1px 6px;border-radius:999px;
  background:var(--oasis-ctrl-bg);color:var(--oasis-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:112px
}
.oasis-tel-head .oasis-tel-meta{margin-left:auto;white-space:nowrap}
.oasis-tel-meta,.oasis-qgrp-label{font-size:10.5px;color:var(--oasis-muted)}
.oasis-qgrp{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:6px}
.oasis-qgrp+.oasis-qgrp{border-top:1px solid var(--oasis-border-soft);padding-top:6px;margin-top:1px}
.oasis-qgrp-label{grid-column:1/-1;font-weight:580;line-height:1.15}
.oasis-qrow{
  display:grid;gap:3px;padding:5px 7px;border-radius:8px;
  background:color-mix(in srgb,var(--oasis-fg) 3.5%,transparent);
  border:1px solid var(--oasis-border-soft)
}
.oasis-qrow-top{display:flex;align-items:baseline;justify-content:space-between;gap:6px;line-height:1.2}
.oasis-qname{font-size:11.5px;font-weight:540;color:var(--oasis-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-remaining{font-weight:650;font-size:12px;letter-spacing:-.02em;color:var(--oasis-fg);flex-shrink:0;white-space:nowrap}
.oasis-remaining[data-low="1"]{color:var(--oasis-warn-fg)}
.oasis-qtrack{height:3px;border-radius:999px;overflow:hidden;background:var(--oasis-ctrl-bg)}
.oasis-qtrack span{display:block;height:100%;border-radius:inherit;background:var(--oasis-accent);transition:width 220ms cubic-bezier(.2,.8,.2,1)}
.oasis-qtrack[data-week] span{background:var(--oasis-ring-7d)}
.oasis-qtrack[data-low="1"] span{background:var(--oasis-warn-fg)}
.oasis-qreset{font-size:10px;line-height:1.2;color:var(--oasis-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-foot-row{
  display:flex;align-items:center;flex-wrap:nowrap;gap:2px;
  border-top:1px solid var(--oasis-border-soft);padding-top:6px
}
.oasis-pop .oasis-foot-row button{
  font-size:11px;padding:3px 6px;min-height:26px;height:26px;border-radius:6px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis
}
.oasis-pop .oasis-foot{
  margin-right:auto;display:inline-flex;gap:3px;align-items:center;
  font-weight:620;color:var(--oasis-accent);flex-shrink:0
}
.oasis-pop .oasis-foot span{font-size:13px}
.oasis-pop .oasis-foot-side{flex-shrink:0;min-width:26px;padding:3px}
.oasis-pop svg{flex-shrink:0}
@media (max-width:340px){
  .oasis-pop{padding:8px 9px;gap:6px}
  .oasis-pop-sound span{display:none}
  .oasis-pop .oasis-foot-row button{font-size:10.5px;padding-inline:4px}
}
@media (max-height:450px){.oasis-pop{gap:6px}}
@media (prefers-reduced-motion:reduce){.oasis-pop,.oasis-pop *{transition:none!important;animation:none!important}}
`;
