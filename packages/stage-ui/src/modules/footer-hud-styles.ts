import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';

export const HUD_CSS = `
:host{display:inline-flex;align-items:center;gap:2px;margin-left:auto;margin-right:6px;min-width:0;max-width:100%;flex-shrink:1;overflow:hidden;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
.oasis-hud-group{display:inline-flex;align-items:center;gap:2px;min-width:0;max-width:100%;overflow:hidden}
.oasis-hud-group button:focus-visible{outline:2px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 64%,transparent);outline-offset:-2px}
.oasis-pill-btn{position:relative;display:inline-flex;align-items:center;gap:3.5px;padding:0 4.5px;height:22px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--oasis-muted);font:inherit;font-size:11px;font-weight:500;letter-spacing:-.01em;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;user-select:none;transition:background 140ms cubic-bezier(.2,.8,.2,1),color 140ms cubic-bezier(.2,.8,.2,1),border-color 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-pill-btn:hover{background:var(--oasis-ctrl-bg);border-color:var(--oasis-border-soft);color:var(--oasis-fg)}
.oasis-pill-btn[data-open="1"],.oasis-pill-btn[data-active="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 13%,transparent);color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 30%,transparent)}
.oasis-pill-btn[data-warn="1"] .oasis-pct,.oasis-pill-btn[data-warn="1"] .oasis-hud-ico{color:var(--oasis-warn-fg);font-weight:620}
.oasis-hud-ico{flex-shrink:0;opacity:.86;transition:color .16s ease,opacity .16s ease}
.oasis-pill-btn:hover .oasis-hud-ico{opacity:1}
.oasis-icon-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--oasis-muted);cursor:pointer;flex-shrink:0;transition:background 140ms cubic-bezier(.2,.8,.2,1),color 140ms cubic-bezier(.2,.8,.2,1),border-color 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-icon-btn:hover{background:var(--oasis-ctrl-bg);border-color:var(--oasis-border-soft);color:var(--oasis-fg)}
.oasis-pill-btn:active,.oasis-icon-btn:active,.oasis-sub-pill:active,.oasis-compact-chip:active{transform:scale(.96)}
.oasis-hud-group>:not(:first-child).oasis-spd,.oasis-hud-group>:not(:first-child).oasis-mkt-pill,.oasis-hud-group>:not(:first-child).oasis-icon-btn,.oasis-hud-group>.oasis-sub-pill+.oasis-pill-btn{margin-left:5px}
.oasis-hud-group>:not(:first-child).oasis-spd::before,.oasis-hud-group>:not(:first-child).oasis-mkt-pill::before,.oasis-hud-group>:not(:first-child).oasis-icon-btn::before,.oasis-hud-group>.oasis-sub-pill+.oasis-pill-btn::before{content:"";position:absolute;left:-4px;top:50%;transform:translateY(-50%);width:1px;height:10px;background:color-mix(in srgb,var(--oasis-fg) 15%,transparent);pointer-events:none}
.oasis-ring{flex-shrink:0;overflow:visible}
.oasis-ring-trk{fill:none;stroke:color-mix(in srgb,var(--oasis-fg) 14%,transparent);stroke-width:1.7}
.oasis-ring-prg{fill:none;stroke:var(--oasis-accent);stroke-width:1.9;stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%;transition:stroke-dashoffset .45s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(0 0 .5px color-mix(in srgb,var(--oasis-accent) 18%,transparent))}
.oasis-pill-btn[data-warn="1"] .oasis-ring-prg{stroke:var(--oasis-warn-fg)}
.oasis-ring-inner{fill:none;stroke:var(--oasis-ring-7d);stroke-width:1.65;stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%;transition:stroke-dashoffset .45s cubic-bezier(.2,.8,.2,1)}
.oasis-pace-tick{stroke:var(--oasis-warn-fg);stroke-width:1.5;stroke-linecap:round}
.oasis-spd{position:relative;font-size:10.5px;letter-spacing:-.015em;font-variant-numeric:tabular-nums;color:var(--oasis-muted);white-space:nowrap;padding-inline:1.5px}
.oasis-cache-chip{gap:2.5px;padding:0 4px}
.oasis-cache-chip[data-tier="high"]{color:var(--oasis-ok-fg)}
.oasis-cache-chip[data-tier="mid"]{color:var(--oasis-accent)}
.oasis-cache-chip[data-tier="low"]{color:var(--oasis-warn-fg)}
.oasis-cache-chip[data-tier="cold"]{color:var(--oasis-err-fg)}
.oasis-mkt-pill{gap:3px;padding:0 4.5px}
.oasis-mkt-lbl{opacity:.72;font-size:10px;letter-spacing:.01em}
.oasis-mkt-val{color:var(--oasis-fg);font-weight:580;font-size:11px}
.oasis-mkt-delta{font-size:10px;font-weight:600}
.oasis-mkt-up{color:var(--oasis-ok-fg)}
.oasis-mkt-dn{color:var(--oasis-err-fg)}
.oasis-mkt-flat{color:var(--oasis-muted)}
.oasis-qpair{display:inline-flex;align-items:baseline;gap:3px}
.oasis-qseg{display:inline-flex;align-items:baseline;gap:2px}
.oasis-qwin{opacity:.68;font-size:10px}
.oasis-qval{color:var(--oasis-fg);opacity:.92}
.oasis-qsep{opacity:.38;margin:0 .5px}
.oasis-qlow,.oasis-qlow .oasis-qval{color:var(--oasis-warn-fg);opacity:1;font-weight:620}
.oasis-sub-pill{display:inline-flex;align-items:center;gap:4px;padding:0 5.5px;height:21px;border-radius:999px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:10px;font-weight:540;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;max-width:78px;overflow:hidden;text-overflow:ellipsis;flex-shrink:1;transition:background 140ms cubic-bezier(.2,.8,.2,1),border-color 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-sub-pill:hover{background:var(--oasis-ctrl-hover);border-color:var(--oasis-border)}
.oasis-sub-dot{width:5px;height:5px;border-radius:50%;background:var(--oasis-ok-fg);flex-shrink:0}
.oasis-sub-dot[data-wait="1"]{background:var(--oasis-warn-fg)}
.oasis-compact-chip{padding:1px 5px;border-radius:5px;font-size:9.5px;font-weight:620;background:color-mix(in srgb,var(--oasis-warn-fg) 14%,transparent);color:var(--oasis-warn-fg);border:1px solid color-mix(in srgb,var(--oasis-warn-fg) 32%,transparent);cursor:pointer;flex-shrink:0;transition:background 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-compact-chip:hover{background:color-mix(in srgb,var(--oasis-warn-fg) 22%,transparent)}
.oasis-hud-group[data-compact="1"]{gap:1.5px}
.oasis-hud-group[data-compact="1"] .oasis-pill-btn{padding:0 3.5px;gap:2.5px;font-size:10.5px;letter-spacing:-.015em}
.oasis-hud-group[data-compact="1"] .oasis-cache-chip{padding:0 3px;gap:2px}
.oasis-hud-group[data-compact="1"] .oasis-mkt-pill{padding:0 3.5px;gap:2.5px}
.oasis-hud-group[data-compact="1"] .oasis-qpair{gap:2px}
.oasis-hud-group[data-compact="1"] .oasis-qseg{gap:1.5px}
.oasis-hud-group[data-compact="1"] .oasis-hud-ico{width:11px;height:11px}
.oasis-hud-group[data-compact="1"] .oasis-ring{width:13.5px;height:13.5px}
.oasis-hud-group[data-compact="1"] .oasis-spd{font-size:10px;padding-inline:1px}
.oasis-hud-group[data-compact="1"] .oasis-mkt-val{font-size:10.5px}
.oasis-hud-group[data-compact="1"] .oasis-mkt-lbl,.oasis-hud-group[data-compact="1"] .oasis-mkt-delta,.oasis-hud-group[data-compact="1"] .oasis-qwin{font-size:9.5px}
.oasis-hud-group[data-compact="1"]>:not(:first-child).oasis-spd,.oasis-hud-group[data-compact="1"]>:not(:first-child).oasis-mkt-pill,.oasis-hud-group[data-compact="1"]>:not(:first-child).oasis-icon-btn,.oasis-hud-group[data-compact="1"]>.oasis-sub-pill+.oasis-pill-btn{margin-left:4px}
.oasis-hud-group[data-compact="1"]>:not(:first-child).oasis-spd::before,.oasis-hud-group[data-compact="1"]>:not(:first-child).oasis-mkt-pill::before,.oasis-hud-group[data-compact="1"]>:not(:first-child).oasis-icon-btn::before,.oasis-hud-group[data-compact="1"]>.oasis-sub-pill+.oasis-pill-btn::before{left:-3px;height:9px}
@media (prefers-reduced-motion:reduce){.oasis-hud-group *{transition:none!important}}
`;

export const CTX_POP_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
@keyframes oasisPopIn{from{opacity:.82;transform:translateY(2px)}to{opacity:1;transform:none}}
.oasis-ctx-pop{position:fixed;z-index:${FLOATING_Z_INDEX.contextBreakdown};width:min(296px,100vw - 24px);overscroll-behavior:contain;overflow-y:auto;padding:12px 13px;border-radius:12px;background:var(--oasis-opaque-surface);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);font-size:11.5px;font-variant-numeric:tabular-nums;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;animation:oasisPopIn 90ms cubic-bezier(.2,.8,.2,1);scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--oasis-fg) 16%,transparent) transparent}
.oasis-ctx-pop:focus{outline:none}
.oasis-ctx-pop button:focus-visible{outline:2px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 64%,transparent);outline-offset:1px}
.oasis-ctx-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
.oasis-ctx-sec{display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--oasis-border-soft)}
.oasis-ctx-val{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
.oasis-bar-bg{height:4px;border-radius:999px;background:color-mix(in srgb,var(--oasis-fg) 10%,transparent);overflow:hidden;flex:1}
.oasis-bar-fill{height:100%;border-radius:999px;background:var(--oasis-accent);transition:width 320ms cubic-bezier(.2,.8,.2,1)}
.oasis-spark{width:100%;height:28px;display:block;color:var(--oasis-accent);margin-top:2px}
.oasis-meta{font-size:10.5px;color:var(--oasis-muted);display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.oasis-compact-chip{padding:2px 7px;border-radius:5px;font-size:10.5px;font-weight:620;background:color-mix(in srgb,var(--oasis-warn-fg) 14%,transparent);color:var(--oasis-warn-fg);border:1px solid color-mix(in srgb,var(--oasis-warn-fg) 32%,transparent);cursor:pointer;transition:background 140ms cubic-bezier(.2,.8,.2,1),transform 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-compact-chip:hover{background:color-mix(in srgb,var(--oasis-warn-fg) 22%,transparent)}
.oasis-compact-chip:active{transform:scale(.96)}
@media (prefers-reduced-motion:reduce){.oasis-ctx-pop,.oasis-ctx-pop *{transition:none!important;animation:none!important}}
`;
