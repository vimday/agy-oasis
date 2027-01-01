import { SCENE_PICKER_STYLES } from '@agy-oasis/studio-ui/chrome';
import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';

export const POPOVER_CSS = `
:host{all:initial;font-family:var(--font-sans,"Inter",-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC",system-ui,sans-serif)}
${SHADOW_POLARITY_CSS}
@keyframes oasisPopIn{from{opacity:.82;transform:translateY(3px)}to{opacity:1;transform:none}}
@keyframes oasisSpin{to{transform:rotate(360deg)}}
.oasis-pop{
  --oasis-b1:var(--oasis-border-soft);--oasis-b2:var(--oasis-border);--oasis-s1:var(--oasis-opaque-surface);
  --oasis-fg2:color-mix(in srgb,var(--oasis-fg) 80%,transparent);--oasis-fg3:var(--oasis-muted);
  --oasis-font:var(--font-sans,"Inter",-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC",system-ui,sans-serif);
  position:fixed;z-index:${FLOATING_Z_INDEX.scenePopover};width:min(380px,100vw - 24px);
  padding:14px 15px 11px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;
  overflow:hidden;border-radius:14px;
  background:var(--oasis-pop-bg);
  backdrop-filter:var(--oasis-pop-filter);-webkit-backdrop-filter:var(--oasis-pop-filter);
  color:var(--oasis-fg);
  border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);
  font:12px/1.4 var(--oasis-font);font-variant-numeric:tabular-nums;
  animation:oasisPopIn var(--oasis-motion-press) var(--oasis-motion-ease);outline:none;overflow-wrap:break-word
}
.oasis-pop-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;display:flex;flex-direction:column;gap:12px;margin-inline:-4px;padding-inline:4px}
.oasis-pop *{min-width:0;box-sizing:border-box}
.oasis-pop>*:not(.oasis-pop-body){flex:none}
.oasis-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.oasis-pop button{font:inherit;cursor:pointer;border:0;background:none;color:inherit;transition:background var(--oasis-motion-press) var(--oasis-motion-ease),color var(--oasis-motion-press) var(--oasis-motion-ease),border-color var(--oasis-motion-press) var(--oasis-motion-ease),transform 90ms var(--oasis-motion-ease)}
.oasis-pop select:focus-visible,.oasis-pop button:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
.oasis-pop button:disabled{opacity:.58;cursor:default}
.oasis-pop button:not([data-scene]):not([aria-checked="true"]):enabled:hover{background:var(--oasis-ctrl-hover)}
.oasis-pop button:not([data-scene]):enabled:active{transform:scale(.98)}
.oasis-pop-head,.oasis-tel-head{display:flex;align-items:center;gap:6px}
.oasis-pop-head{min-height:26px}
.oasis-pop-brand{display:inline-flex;align-items:center;gap:7px;margin-right:auto;min-width:0}
.oasis-pop-brand strong{font-size:13.5px;font-weight:600;letter-spacing:-.02em;line-height:1;flex-shrink:0}
.oasis-pop .oasis-custom-mark{
  display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:6px;
  font-size:11px;font-weight:500;line-height:1.25;color:var(--oasis-muted);
  white-space:nowrap;flex-shrink:0;background:transparent;border:0
}
.oasis-pop .oasis-custom-mark::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--oasis-accent);opacity:.85}
.oasis-pop .oasis-custom-mark:enabled:hover{background:var(--oasis-ctrl-bg);color:var(--oasis-fg)}
.oasis-pop .oasis-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:26px;min-height:26px;padding:2px 7px;border-radius:7px;color:var(--oasis-muted);white-space:nowrap}
.oasis-pop .oasis-btn:enabled:hover{color:var(--oasis-fg)}
.oasis-pop .oasis-pop-sound{height:26px;padding-inline:10px;border-radius:999px;background:var(--oasis-ctrl-bg);border:1px solid var(--oasis-border-soft);font-size:11px;font-weight:500;color:var(--oasis-fg2)}
.oasis-pop .oasis-pop-sound[data-sound="on"]{border-color:color-mix(in srgb,var(--oasis-accent) 40%,var(--oasis-border-soft));background:color-mix(in srgb,var(--oasis-accent) 11%,var(--oasis-ctrl-bg));color:var(--oasis-fg)}
.oasis-pop .oasis-pop-sound:enabled:hover{border-color:var(--oasis-border);color:var(--oasis-fg)}
.oasis-pop .oasis-close{flex-shrink:0;width:26px;height:26px;font-size:16px;line-height:1;padding:0;border-radius:7px}
.oasis-pop .oasis-refresh{min-width:22px;min-height:22px;width:22px;height:22px;padding:0}
.oasis-pop .oasis-refresh:disabled{cursor:progress}
.oasis-refresh:disabled svg{animation:oasisSpin .8s linear infinite}
${SCENE_PICKER_STYLES}
.oasis-pop .oasis-scene-picker{
  container:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px
}
.oasis-pop .oasis-scene-picker button[data-scene]{
  grid-column:auto;grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr;
  align-items:stretch;padding:0;gap:0;border-radius:11px
}
.oasis-pop .oasis-scene-picker button[data-scene]:not([aria-pressed="true"]):not(:focus-visible){box-shadow:none}
.oasis-pop .oasis-mode-art{width:100%;height:auto;aspect-ratio:32/15;border-radius:0;border:0;border-bottom:1px solid var(--oasis-border-soft);object-fit:cover}
.oasis-pop .oasis-mode-copy{padding:8px 9px 9px;gap:2px}
.oasis-pop .oasis-mode-label{gap:4px}
.oasis-pop .oasis-mode-label strong{font-size:12.5px;font-weight:600;letter-spacing:-.015em}
.oasis-pop .oasis-mode-sub{font-size:11px;font-weight:400;color:var(--oasis-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-pop .oasis-mode-detail{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.oasis-pop .oasis-mode-check{width:14px;height:14px}
.oasis-pop .oasis-mode-check svg{width:9px;height:9px}
.oasis-pop select{-webkit-appearance:none !important;-moz-appearance:none !important;appearance:none !important;display:inline-block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-pop select::picker-icon{display:none;content:none}
.oasis-pop select::-ms-expand{display:none}
.oasis-quick-field,.oasis-quiet-tools{
  padding:10px 1px 0;border-top:1px solid var(--oasis-border-soft)
}
.oasis-quick-field{display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:500}
.oasis-quick-field>span{color:var(--oasis-muted);font-size:12px;max-width:44%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-quick-field select,.oasis-quiet-tools button{
  min-height:28px;padding:4px 10px;font:inherit;color:var(--oasis-fg);
  border-radius:8px;background-color:var(--oasis-ctrl-bg);border:1px solid var(--oasis-border-soft);cursor:pointer;
  transition:background-color 120ms,border-color 120ms
}
.oasis-quick-field select{
  max-width:72%;text-overflow:ellipsis;padding-right:28px;
  background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='rgba(64,72,88,0.78)' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E");
  background-size:12px 12px;background-repeat:no-repeat;background-position:right 9px center
}
:host([data-oasis-scheme="dark"]) .oasis-quick-field select{
  background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='rgba(206,214,228,0.72)' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E")
}
.oasis-quick-field select:hover{background-color:var(--oasis-ctrl-hover);border-color:var(--oasis-border)}
.oasis-quick-field option{background:var(--oasis-opaque-surface);color:var(--oasis-fg)}
.oasis-quiet-tools{display:flex;gap:6px}
.oasis-quiet-tools button{display:flex;align-items:center;gap:7px;flex:1;justify-content:center;white-space:nowrap}
.oasis-quiet-tools i{width:7px;height:7px;flex:none;border-radius:50%;border:1.25px solid var(--oasis-muted)}
.oasis-quiet-tools [aria-pressed="true"]{
  border-color:color-mix(in srgb,var(--oasis-accent) 40%,var(--oasis-border-soft));
  background:color-mix(in srgb,var(--oasis-accent) 10%,var(--oasis-opaque-surface))
}
.oasis-quiet-tools [aria-pressed="true"] i{background:var(--oasis-accent);border-color:transparent}
.oasis-quick-chips{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.oasis-qchip{
  display:inline-flex;align-items:center;gap:5px;flex:0 1 auto;min-width:0;min-height:24px;padding:2px 9px;
  border-radius:999px;font-size:11px;font-weight:500;color:var(--oasis-muted);
  background:var(--oasis-ctrl-bg);border:1px solid var(--oasis-border-soft);white-space:nowrap
}
.oasis-qchip span{overflow:hidden;text-overflow:ellipsis}
.oasis-qchip i{width:5.5px;height:5.5px;flex:none;border-radius:50%;border:1.2px solid var(--oasis-muted)}
.oasis-qchip[aria-pressed="true"],.oasis-qchip[data-active="1"]{
  color:var(--oasis-fg);border-color:color-mix(in srgb,var(--oasis-accent) 42%,var(--oasis-border-soft));
  background:color-mix(in srgb,var(--oasis-accent) 10%,var(--oasis-opaque-surface))
}
.oasis-qchip[aria-pressed="true"] i,.oasis-qchip[data-active="1"] i{background:var(--oasis-accent);border-color:transparent}
.oasis-mode-seg{display:inline-flex;align-items:center;padding:2px;gap:1px;border-radius:999px;background:var(--oasis-ctrl-bg);border:1px solid var(--oasis-border-soft)}
.oasis-mode-seg button{min-height:20px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:500;color:var(--oasis-muted);white-space:nowrap}
.oasis-pop .oasis-mode-seg button[aria-checked="true"]{background:color-mix(in srgb,var(--oasis-accent) 16%,var(--oasis-opaque-surface));color:var(--oasis-fg);font-weight:600}
.oasis-qburn[data-warn="true"]{color:var(--oasis-warn-fg);font-weight:500}
.oasis-pop-tel{
  display:grid;gap:8px;padding:10px 1px 0;
  border-top:1px solid var(--oasis-border-soft)
}
.oasis-tel-head{min-height:20px}
.oasis-tel-head strong{font-size:12px;font-weight:600;white-space:nowrap;letter-spacing:-.01em}
.oasis-tel-plan{
  font-size:10.5px;font-weight:500;line-height:1.2;padding:1.5px 7px;border-radius:999px;
  background:var(--oasis-ctrl-bg);color:var(--oasis-muted);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:112px
}
.oasis-tel-head .oasis-tel-meta{margin-left:auto;white-space:nowrap}
.oasis-tel-meta,.oasis-qgrp-label{font-size:11px;color:var(--oasis-muted)}
.oasis-qgrp{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px 18px}
.oasis-qgrp+.oasis-qgrp{border-top:1px solid var(--oasis-border-soft);padding-top:8px;margin-top:2px}
.oasis-qgrp-label{grid-column:1/-1;font-weight:500;line-height:1.2}
.oasis-qrow{display:grid;gap:5px;padding:2px 0}
.oasis-qrow-top{display:flex;align-items:baseline;justify-content:space-between;gap:6px;line-height:1.2}
.oasis-qname{font-size:11.5px;font-weight:400;color:var(--oasis-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-remaining{font-weight:600;font-size:13.5px;letter-spacing:-.025em;color:var(--oasis-fg);flex-shrink:0;white-space:nowrap}
.oasis-remaining[data-low="1"]{color:var(--oasis-warn-fg)}
.oasis-qtrack{position:relative;height:4px;border-radius:999px;overflow:visible;background:color-mix(in srgb,var(--oasis-fg) 10%,transparent)}
:host([data-oasis-scheme="dark"]) .oasis-qtrack{box-shadow:inset 0 1px 1px rgba(0,0,0,.18)}
.oasis-qtrack>span:not(.oasis-qpace){display:block;height:100%;border-radius:inherit;background:var(--oasis-accent);transition:width var(--oasis-motion-panel) var(--oasis-motion-ease)}
.oasis-qtrack[data-week]>span:not(.oasis-qpace){background:var(--oasis-ring-7d)}
.oasis-qtrack[data-low="1"]>span:not(.oasis-qpace){background:var(--oasis-warn-fg)}
.oasis-qpace{position:absolute;top:-2px;bottom:-2px;width:2px;border-radius:1px;background:var(--oasis-warn-fg);box-shadow:0 0 0 1.5px var(--oasis-opaque-surface);transform:translateX(-50%);pointer-events:none}
.oasis-qreset{font-size:10.5px;line-height:1.2;color:var(--oasis-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-foot-row{
  display:flex;align-items:center;flex-wrap:nowrap;gap:2px;
  border-top:1px solid var(--oasis-border-soft);
  margin:2px -15px -11px;padding:9px 15px 10px;
  background:color-mix(in srgb,var(--oasis-fg) 2.4%,transparent);
  border-radius:0 0 13px 13px
}
.oasis-foot-nav{display:inline-flex;align-items:center;gap:1px;min-width:0;flex:0 1 auto}
.oasis-foot-sep{width:1px;height:12px;background:var(--oasis-border-soft);margin:0 3px;flex-shrink:0}
.oasis-pop .oasis-foot-row button{
  font-size:11.5px;padding:4px 6px;min-height:28px;border-radius:7px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis
}
.oasis-pop .oasis-foot{
  margin-right:auto;margin-left:-4px;display:inline-flex;gap:3px;align-items:center;
  font-weight:600;color:var(--oasis-accent);flex-shrink:0;padding:4px 7px
}
.oasis-pop .oasis-foot span{font-size:13px}
.oasis-pop .oasis-foot-side{flex-shrink:0;width:28px;height:28px;min-width:28px;padding:0;border-radius:7px}
.oasis-pop svg{flex-shrink:0}
@media (max-width:340px){
  .oasis-pop{padding:10px 11px;gap:8px}
  .oasis-pop-sound span{display:none}
  .oasis-pop .oasis-scene-picker{grid-template-columns:1fr}
  .oasis-pop .oasis-mode-copy{padding:7px 8px}
  .oasis-pop .oasis-foot-row{margin:2px -11px -10px;padding:8px 11px 9px}
  .oasis-pop .oasis-foot-row button{font-size:10.5px;padding-inline:4px}
}
@media (max-height:450px){.oasis-pop{gap:8px}}
@media (prefers-reduced-motion:reduce){.oasis-pop,.oasis-pop *{transition:none!important;animation:none!important}}
`;
