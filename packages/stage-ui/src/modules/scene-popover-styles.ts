import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';

export const POPOVER_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
.oasis-pop{position:fixed;z-index:${FLOATING_Z_INDEX.scenePopover};width:336px;max-height:min(82vh,660px);overflow-y:auto;padding:13px;border-radius:14px;background:var(--oasis-glass-bg);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);display:flex;flex-direction:column;gap:9px;font-size:12px;box-sizing:border-box}
.oasis-pop button:focus-visible,.oasis-pop select:focus-visible{outline:2px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 64%,transparent);outline-offset:1px}
.oasis-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.oasis-pop-title{font-weight:650;font-size:13px;letter-spacing:-.01em}
.oasis-pop-sub{font-size:10.5px;color:var(--oasis-muted)}
.oasis-pop-sec{display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--oasis-border-soft)}
.oasis-pop-tel{display:flex;flex-direction:column;gap:10px;padding-top:8px;border-top:1px solid var(--oasis-border-soft)}
.oasis-tel-block{display:flex;flex-direction:column;gap:6px}
.oasis-tel-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
.oasis-tel-title{font-size:11.5px;font-weight:650;letter-spacing:-.01em}
.oasis-tel-meta{font-size:10.5px;color:var(--oasis-muted);font-variant-numeric:tabular-nums}
.oasis-ctx-seg-bar{display:flex;width:100%;height:6px;border-radius:999px;background:var(--oasis-ctrl-bg);overflow:hidden;gap:1px}
.oasis-ctx-seg-a{height:100%;background:var(--primary,var(--oasis-accent));border-radius:999px 0 0 999px}
.oasis-ctx-seg-b{height:100%;background:#38bdf8}
.oasis-ctx-legend{display:flex;flex-direction:column;gap:3px;font-size:11px;font-variant-numeric:tabular-nums}
.oasis-ctx-leg-row{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--oasis-muted)}
.oasis-ctx-leg-lbl{display:inline-flex;align-items:center;gap:6px;color:var(--oasis-fg);opacity:.86}
.oasis-ctx-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0}
.oasis-dot-a{background:var(--primary,var(--oasis-accent))}
.oasis-dot-b{background:#38bdf8}
.oasis-dot-c{background:var(--oasis-border)}
.oasis-qgroups{display:flex;flex-direction:column;gap:7px}
.oasis-qgrp{display:flex;flex-direction:column;gap:4px}
.oasis-qgrp-lbl{font-size:10px;font-weight:650;text-transform:uppercase;letter-spacing:.04em;color:var(--oasis-muted)}
.oasis-qrow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 0}
.oasis-qrow-left{display:flex;flex-direction:column;gap:1px;min-width:0}
.oasis-qrow-name{font-size:11.5px;font-weight:550;color:var(--oasis-fg)}
.oasis-qrow-sub{font-size:10.5px;color:var(--oasis-muted);font-variant-numeric:tabular-nums}
.oasis-qrow-right{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;flex-shrink:0}
.oasis-qring{flex-shrink:0;overflow:visible}
.oasis-qring-trk{fill:none;stroke:var(--oasis-ctrl-hover);stroke-width:2}
.oasis-qring-prg{fill:none;stroke:#10b981;stroke-width:2.1;stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%}
.oasis-qring[data-tone="warn"] .oasis-qring-prg{stroke:#f59e0b}
.oasis-qring[data-tone="crit"] .oasis-qring-prg{stroke:#ef4444}
.oasis-spin-btn{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border-radius:6px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-muted);cursor:pointer;transition:background 120ms ease,color 120ms ease}
.oasis-spin-btn:hover{background:var(--oasis-ctrl-hover);color:var(--oasis-fg)}
@keyframes oasisSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.oasis-spin-btn[data-spin="1"] svg{animation:oasisSpin .75s linear infinite;color:var(--primary,var(--oasis-accent))}
.oasis-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:3px;border-radius:10px;background:var(--oasis-ctrl-bg)}
.oasis-seg-2{display:grid;grid-template-columns:repeat(2,1fr);gap:3px;padding:2px;border-radius:8px;background:var(--oasis-ctrl-bg)}
.oasis-seg-btn{border:1px solid transparent;border-radius:7px;padding:6px 4px;font:inherit;font-weight:550;font-size:11.5px;background:transparent;color:var(--oasis-fg);cursor:pointer;opacity:.76;transition:background 120ms ease,color 120ms ease,border-color 120ms ease,opacity 120ms ease}
.oasis-seg-2 .oasis-seg-btn{padding:4px 7px;font-size:11px;border-radius:6px}
.oasis-seg-btn[data-active="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 16%,transparent);color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 34%,transparent);opacity:1}
.oasis-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.oasis-row-inline{display:inline-flex;align-items:center;gap:5px;min-width:0}
.oasis-lbl{font-size:11.5px;color:var(--oasis-fg);opacity:.84;white-space:nowrap}
.oasis-sel{border:1px solid var(--oasis-border);border-radius:7px;padding:4px 7px;background:var(--oasis-glass-raised);color:var(--oasis-fg);font:inherit;font-size:11.5px;max-width:184px}
.oasis-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--oasis-border);border-radius:8px;padding:5px 8px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:11px;font-weight:550;cursor:pointer;white-space:nowrap;transition:background 120ms ease,border-color 120ms ease,color 120ms ease}
.oasis-btn:hover{background:var(--oasis-ctrl-hover)}
.oasis-btn[data-active="1"],.oasis-btn[data-open="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 16%,transparent);color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 34%,transparent)}
.oasis-btn-sm{padding:4px 7px;font-size:11px;border-radius:7px}
.oasis-btn-accent{background:var(--primary,var(--oasis-accent));color:var(--primary-foreground,var(--oasis-accent-fg));border-color:transparent}
.oasis-mel-prog{font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;padding:2px 6px;border-radius:999px;background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 14%,transparent);color:var(--primary,var(--oasis-accent));border:1px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 28%,transparent);white-space:nowrap}
.oasis-foot{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:nowrap;padding-top:8px;border-top:1px solid var(--oasis-border-soft)}
.oasis-foot .oasis-btn{padding:5px 8px;font-size:11px;white-space:nowrap;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
@media (prefers-reduced-motion:reduce){.oasis-pop *{transition:none!important;animation:none!important}}
`;
