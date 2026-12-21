import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';

export const HUD_CSS = `
:host{display:inline-flex;align-items:center;gap:4px;margin-left:auto;margin-right:4px;min-width:0;max-width:100%;flex-shrink:1;overflow:hidden;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
.oasis-hud-group{display:inline-flex;align-items:center;gap:5px;min-width:0;max-width:100%;overflow:hidden}
.oasis-hud-group button:focus-visible{outline:2px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 64%,transparent);outline-offset:-2px}
.oasis-pill-btn{display:inline-flex;align-items:center;gap:5px;padding:0 7px;height:24px;border-radius:7px;border:1px solid transparent;background:transparent;color:var(--oasis-muted);font:inherit;font-size:11.5px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;user-select:none;transition:background 140ms cubic-bezier(.2,.8,.2,1),color 140ms cubic-bezier(.2,.8,.2,1),border-color 140ms cubic-bezier(.2,.8,.2,1),box-shadow 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-pill-btn:hover{background:var(--oasis-ctrl-bg);border-color:var(--oasis-border-soft);color:var(--oasis-fg);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 1px 2px rgba(0,0,0,.06)}
.oasis-pill-btn[data-open="1"],.oasis-pill-btn[data-active="1"]{background:linear-gradient(180deg,color-mix(in srgb,var(--primary,var(--oasis-accent)) 20%,transparent),color-mix(in srgb,var(--primary,var(--oasis-accent)) 11%,transparent));color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 36%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 1px 2px rgba(0,0,0,.08),0 4px 12px -8px color-mix(in srgb,var(--primary,var(--oasis-accent)) 55%,transparent)}
.oasis-pill-btn[data-warn="1"] .oasis-pct,.oasis-pill-btn[data-warn="1"] .oasis-hud-ico{color:var(--oasis-warn-fg);font-weight:650}
.oasis-hud-ico{flex-shrink:0;opacity:.86;transition:color .16s ease,opacity .16s ease}
.oasis-pill-btn:hover .oasis-hud-ico{opacity:1}
.oasis-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border-radius:7px;border:1px solid transparent;background:transparent;color:var(--oasis-muted);cursor:pointer;flex-shrink:0;transition:background 140ms cubic-bezier(.2,.8,.2,1),color 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-icon-btn:hover{background:var(--oasis-ctrl-bg);color:var(--oasis-fg)}
.oasis-pill-btn:active,.oasis-icon-btn:active,.oasis-sub-pill:active,.oasis-compact-chip:active{transform:scale(.96)}
.oasis-ring{flex-shrink:0;overflow:visible}
.oasis-ring-trk{fill:none;stroke:rgba(127,127,127,.22);stroke-width:1.8}
.oasis-ring-prg{fill:none;stroke:var(--oasis-accent);stroke-width:2.0;stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%;transition:stroke-dashoffset .45s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(0 0 2px color-mix(in srgb,var(--oasis-accent) 55%,transparent))}
.oasis-pill-btn[data-warn="1"] .oasis-ring-prg{stroke:var(--oasis-warn-fg)}
.oasis-ring-inner{fill:none;stroke:var(--oasis-ring-7d);stroke-width:1.7;stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%;transition:stroke-dashoffset .45s cubic-bezier(.2,.8,.2,1)}
.oasis-pace-tick{stroke:var(--oasis-warn-fg);stroke-width:1.6;stroke-linecap:round}
.oasis-spd{font-size:11px;font-variant-numeric:tabular-nums;color:var(--oasis-muted);white-space:nowrap}
.oasis-cache-chip{gap:3.5px;padding:0 6px}
.oasis-cache-chip[data-tier="high"]{color:var(--success,#10b981)}
.oasis-cache-chip[data-tier="mid"]{color:var(--oasis-accent)}
.oasis-cache-chip[data-tier="low"]{color:var(--oasis-warn-fg)}
.oasis-cache-chip[data-tier="cold"]{color:var(--danger,#ef4444)}
.oasis-mkt-pill{gap:4px;padding:0 6.5px}
.oasis-mkt-lbl{opacity:.76;font-size:10.5px}
.oasis-mkt-val{color:var(--oasis-fg);font-weight:580}
.oasis-mkt-delta{font-size:10.5px;font-weight:600}
.oasis-mkt-up{color:var(--success,#10b981)}
.oasis-mkt-dn{color:var(--danger,#ef4444)}
.oasis-mkt-flat{color:var(--oasis-muted)}
.oasis-qseg{display:inline-flex;align-items:baseline;gap:3.5px}
.oasis-qwin{opacity:.72;font-size:10.5px}
.oasis-qsep{opacity:.42;margin:0 2px}
.oasis-qlow{color:var(--oasis-warn-fg);font-weight:650}
.oasis-sub-pill{display:inline-flex;align-items:center;gap:4px;padding:0 6px;height:22px;border-radius:999px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:10.5px;font-weight:550;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;max-width:84px;overflow:hidden;text-overflow:ellipsis;flex-shrink:1;transition:background 140ms cubic-bezier(.2,.8,.2,1),border-color 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-sub-pill:hover{background:var(--oasis-ctrl-hover);border-color:var(--oasis-border)}
.oasis-sub-dot{width:6px;height:6px;border-radius:50%;background:var(--success,#10b981);flex-shrink:0;box-shadow:0 0 0 2px color-mix(in srgb,var(--success,#10b981) 22%,transparent)}
.oasis-sub-dot[data-wait="1"]{background:var(--oasis-warn-fg);box-shadow:0 0 0 2px color-mix(in srgb,var(--oasis-warn-fg) 22%,transparent)}
.oasis-compact-chip{padding:1.5px 6px;border-radius:5px;font-size:10px;font-weight:650;background:color-mix(in srgb,var(--oasis-warn-fg) 16%,transparent);color:var(--oasis-warn-fg);border:1px solid color-mix(in srgb,var(--oasis-warn-fg) 38%,transparent);cursor:pointer;flex-shrink:0;transition:background 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-compact-chip:hover{background:color-mix(in srgb,var(--oasis-warn-fg) 28%,transparent)}
.oasis-hud-group[data-narrow="1"] .oasis-cd,.oasis-hud-group[data-narrow="2"] .oasis-cd,.oasis-hud-group[data-narrow="3"] .oasis-cd{display:none}
.oasis-hud-group[data-narrow="2"] .oasis-spd,.oasis-hud-group[data-narrow="3"] .oasis-spd,.oasis-hud-group[data-narrow="2"] .oasis-cache-chip,.oasis-hud-group[data-narrow="3"] .oasis-cache-chip,.oasis-hud-group[data-narrow="2"] .oasis-mkt-pill,.oasis-hud-group[data-narrow="3"] .oasis-mkt-pill{display:none}
.oasis-hud-group[data-narrow="3"] .oasis-q7d,.oasis-hud-group[data-narrow="3"] .oasis-sub-pill{display:none}
@media (prefers-reduced-motion:reduce){.oasis-hud-group *{transition:none!important}}
`;

export const CTX_POP_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
@keyframes oasisPopIn{from{opacity:0;transform:translateY(4px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
.oasis-ctx-pop{position:fixed;z-index:${FLOATING_Z_INDEX.contextBreakdown};width:min(296px,100vw - 24px);overscroll-behavior:contain;overflow-y:auto;padding:13px;border-radius:15px;background:linear-gradient(180deg,color-mix(in srgb,var(--oasis-fg) 4%,var(--oasis-glass-bg)),var(--oasis-glass-bg) 42%);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow),0 24px 64px -26px rgba(0,0,0,.55);font-size:11.5px;font-variant-numeric:tabular-nums;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;animation:oasisPopIn 140ms cubic-bezier(.2,.8,.2,1);scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--oasis-fg) 16%,transparent) transparent}
.oasis-ctx-pop:focus{outline:none}
.oasis-ctx-pop button:focus-visible{outline:2px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 64%,transparent);outline-offset:1px}
.oasis-ctx-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
.oasis-bar-bg{height:5px;border-radius:999px;background:var(--oasis-ctrl-bg);overflow:hidden;flex:1}
.oasis-bar-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,color-mix(in srgb,var(--oasis-accent) 70%,#fff),var(--oasis-accent));transition:width 320ms cubic-bezier(.2,.8,.2,1)}
.oasis-spark{width:100%;height:26px;display:block;color:var(--oasis-accent)}
.oasis-meta{font-size:10.5px;color:var(--oasis-muted);display:flex;justify-content:space-between}
.oasis-compact-chip{padding:2px 7px;border-radius:5px;font-size:10.5px;font-weight:650;background:color-mix(in srgb,var(--oasis-warn-fg) 16%,transparent);color:var(--oasis-warn-fg);border:1px solid color-mix(in srgb,var(--oasis-warn-fg) 38%,transparent);cursor:pointer;transition:background 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-compact-chip:hover{background:color-mix(in srgb,var(--oasis-warn-fg) 28%,transparent)}
.oasis-compact-chip:active{transform:scale(.96)}
@media (prefers-reduced-motion:reduce){.oasis-ctx-pop,.oasis-ctx-pop *{transition:none!important;animation:none!important}}
`;
