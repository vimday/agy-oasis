import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';

export const POPOVER_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
@keyframes oasisPopIn{from{opacity:0;transform:translateY(4px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
@keyframes oasisSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.oasis-pop{position:fixed;z-index:${FLOATING_Z_INDEX.scenePopover};width:336px;max-height:min(82vh,660px);overflow-y:auto;padding:14px;border-radius:15px;background:linear-gradient(180deg,color-mix(in srgb,var(--oasis-fg) 4%,var(--oasis-glass-bg)),var(--oasis-glass-bg) 40%);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow),0 26px 70px -28px rgba(0,0,0,.55);display:flex;flex-direction:column;gap:9px;font-size:12px;box-sizing:border-box;animation:oasisPopIn 140ms cubic-bezier(.2,.8,.2,1);scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--oasis-fg) 18%,transparent) transparent}
.oasis-pop::-webkit-scrollbar{width:5px}
.oasis-pop::-webkit-scrollbar-track{background:transparent}
.oasis-pop::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--oasis-fg) 18%,transparent);border-radius:999px}
.oasis-pop::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--oasis-fg) 30%,transparent)}
.oasis-pop button:focus-visible,.oasis-pop select:focus-visible{outline:2px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 64%,transparent);outline-offset:1px}
.oasis-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.oasis-pop-title{font-weight:650;font-size:13px;letter-spacing:-.012em;background:linear-gradient(90deg,var(--oasis-fg),color-mix(in srgb,var(--oasis-fg) 82%,var(--primary,var(--oasis-accent))));-webkit-background-clip:text;background-clip:text;color:transparent}
.oasis-pop-sub{font-size:10.5px;color:var(--oasis-muted)}
.oasis-pop-sec{display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--oasis-border-soft)}
.oasis-pop-tel{display:flex;flex-direction:column;gap:10px;padding-top:8px;border-top:1px solid var(--oasis-border-soft)}
.oasis-tel-block{display:flex;flex-direction:column;gap:6px}
.oasis-tel-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
.oasis-tel-title{font-size:11.5px;font-weight:650;letter-spacing:-.01em}
.oasis-tel-meta,.oasis-num{font-variant-numeric:tabular-nums}
.oasis-tel-meta{font-size:10.5px;color:var(--oasis-muted)}
.oasis-ctx-seg-bar{display:flex;width:100%;height:6px;border-radius:999px;background:var(--oasis-ctrl-bg);overflow:hidden;gap:1px}
.oasis-ctx-seg-a,.oasis-ctx-seg-b{height:100%;transition:width 320ms cubic-bezier(.2,.8,.2,1)}
.oasis-ctx-seg-a{background:var(--primary,var(--oasis-accent));border-radius:999px 0 0 999px}
.oasis-ctx-seg-b{background:var(--oasis-ring-7d,#38bdf8)}
.oasis-ctx-legend{display:flex;flex-direction:column;gap:3px;font-size:11px;font-variant-numeric:tabular-nums}
.oasis-ctx-leg-row{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--oasis-muted)}
.oasis-ctx-leg-lbl{display:inline-flex;align-items:center;gap:6px;color:var(--oasis-fg);opacity:.86}
.oasis-ctx-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0}
.oasis-dot-a{background:var(--primary,var(--oasis-accent))}
.oasis-dot-b{background:var(--oasis-ring-7d,#38bdf8)}
.oasis-dot-c{background:var(--oasis-border)}
.oasis-qgroups{display:flex;flex-direction:column;gap:7px}
.oasis-qgrp{display:flex;flex-direction:column;gap:3px}
.oasis-qgrp-lbl{font-size:10px;font-weight:650;text-transform:uppercase;letter-spacing:.04em;color:var(--oasis-muted)}
.oasis-qrow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 6px;margin:0 -6px;border-radius:7px;transition:background 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-qrow:hover{background:color-mix(in srgb,var(--oasis-fg) 4.5%,transparent)}
.oasis-qrow-left{display:flex;flex-direction:column;gap:1px;min-width:0}
.oasis-qrow-name{font-size:11.5px;font-weight:550;color:var(--oasis-fg)}
.oasis-qrow-sub{font-size:10.5px;color:var(--oasis-muted);font-variant-numeric:tabular-nums}
.oasis-qrow-right{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;flex-shrink:0}
.oasis-qring{flex-shrink:0;overflow:visible}
.oasis-qring-trk{fill:none;stroke:var(--oasis-ctrl-hover);stroke-width:2}
.oasis-qring-prg{fill:none;stroke:var(--success,#10b981);stroke-width:2.1;stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%;transition:stroke-dashoffset 320ms cubic-bezier(.2,.8,.2,1),stroke 200ms ease}
.oasis-qring[data-tone="warn"] .oasis-qring-prg{stroke:var(--warning,#f59e0b)}
.oasis-qring[data-tone="crit"] .oasis-qring-prg{stroke:var(--error,#ef4444)}
.oasis-spin-btn{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border-radius:6px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-muted);cursor:pointer;transition:background 140ms cubic-bezier(.2,.8,.2,1),color 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-spin-btn:hover{background:var(--oasis-ctrl-hover);color:var(--oasis-fg)}
.oasis-spin-btn[data-spin="1"] svg{animation:oasisSpin .75s linear infinite;color:var(--primary,var(--oasis-accent))}
.oasis-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:3px;border-radius:10px;background:var(--oasis-ctrl-bg);box-shadow:inset 0 1px 2px rgba(0,0,0,.14)}
.oasis-seg-2{display:grid;grid-template-columns:repeat(2,1fr);gap:3px;padding:2px;border-radius:8px;background:var(--oasis-ctrl-bg)}
.oasis-seg-btn{border:1px solid transparent;border-radius:7px;padding:6px 4px;font:inherit;font-weight:550;font-size:11.5px;background:transparent;color:var(--oasis-fg);cursor:pointer;opacity:.76;transition:background 140ms cubic-bezier(.2,.8,.2,1),color 140ms cubic-bezier(.2,.8,.2,1),border-color 140ms cubic-bezier(.2,.8,.2,1),opacity 140ms cubic-bezier(.2,.8,.2,1),box-shadow 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-seg-btn:hover{opacity:.96;background:color-mix(in srgb,var(--oasis-fg) 5%,transparent)}
.oasis-seg-2 .oasis-seg-btn{padding:4px 7px;font-size:11px;border-radius:6px}
.oasis-seg-btn[data-active="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 16%,transparent);color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 36%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 1px 2px rgba(0,0,0,.08);opacity:1}
.oasis-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.oasis-row-inline{display:inline-flex;align-items:center;gap:5px;min-width:0}
.oasis-lbl{font-size:11.5px;color:var(--oasis-fg);opacity:.84;white-space:nowrap}
.oasis-sel{border:1px solid var(--oasis-border);border-radius:7px;padding:4px 7px;background:var(--oasis-glass-raised);color:var(--oasis-fg);font:inherit;font-size:11.5px;max-width:184px;transition:border-color 140ms cubic-bezier(.2,.8,.2,1),background 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-sel:hover{border-color:color-mix(in srgb,var(--oasis-fg) 26%,transparent);background:var(--oasis-ctrl-hover)}
.oasis-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--oasis-border);border-radius:8px;padding:5px 8px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:11px;font-weight:550;cursor:pointer;white-space:nowrap;transition:background 140ms cubic-bezier(.2,.8,.2,1),border-color 140ms cubic-bezier(.2,.8,.2,1),color 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-btn:hover{background:var(--oasis-ctrl-hover)}
.oasis-seg-btn:active,.oasis-btn:active,.oasis-spin-btn:active{transform:scale(.97)}
.oasis-btn[data-active="1"],.oasis-btn[data-open="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 16%,transparent);color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 34%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}
.oasis-btn-sm{padding:4px 7px;font-size:11px;border-radius:7px}
.oasis-btn-accent{background:linear-gradient(180deg,var(--primary,var(--oasis-accent)),color-mix(in srgb,var(--primary,var(--oasis-accent)) 90%,#000));color:var(--primary-foreground,var(--oasis-accent-fg));border-color:transparent;box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 1px 2px rgba(0,0,0,.16),0 6px 16px -8px color-mix(in srgb,var(--primary,var(--oasis-accent)) 55%,transparent)}
.oasis-btn-accent:hover{background:linear-gradient(180deg,var(--primary,var(--oasis-accent)),color-mix(in srgb,var(--primary,var(--oasis-accent)) 84%,#000));filter:brightness(1.04)}
.oasis-mel-prog{font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;padding:2px 6px;border-radius:999px;background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 14%,transparent);color:var(--primary,var(--oasis-accent));border:1px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 28%,transparent);white-space:nowrap}
.oasis-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:nowrap;padding-top:8px;border-top:1px solid var(--oasis-border-soft)}
.oasis-foot .oasis-btn{padding:5px 9px;font-size:11px;white-space:nowrap;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.oasis-foot .oasis-btn-close{flex:0 0 auto;width:26px;height:26px;padding:0;border-color:transparent;background:transparent;color:var(--oasis-muted);font-size:14px;line-height:1}
.oasis-foot .oasis-btn-close:hover{background:var(--oasis-ctrl-hover);color:var(--oasis-fg);border-color:var(--oasis-border-soft)}
@media (forced-colors:active){.oasis-pop-title{background:none;-webkit-background-clip:border-box;background-clip:border-box;color:CanvasText}}
@media (prefers-reduced-motion:reduce){.oasis-pop,.oasis-pop *{transition:none!important;animation:none!important}}
`;
