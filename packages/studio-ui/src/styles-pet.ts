export const PET_DYNAMIC_STYLES = `
.oasis-pet-rig{display:none;position:absolute;pointer-events:none;width:115.2%;height:115.2%;inset:-7.6%}
.oasis-pet-composite[data-char="joi"] .oasis-pet-rig{width:120%;height:120%;inset:-10%}
.oasis-pet-composite[data-rig="1"] .oasis-pet-rig{display:block}
.oasis-pet-composite[data-rig="1"] .oasis-pet-layer.photo{visibility:hidden;animation:none!important}
.oasis-pet-specimen[data-typing="1"],.oasis-pet-specimen[data-typing="1"]>.oasis-pet-composite,.oasis-pet-specimen[data-typing="1"] .oasis-pet-layer.photo{animation:none!important;transition:none!important;transform:none!important}
.oasis-pet-gesture-hint{font-size:11px;color:var(--oasis-fg2);text-align:center;margin-top:-5px;line-height:1.45}
.oasis-pet-stage .oasis-pet-specimen>.oasis-pet-composite[data-rig="1"]{transform:translate(var(--pet-drag-x,0px),0) rotate(var(--pet-drag-rot,0deg));animation:none}
.oasis-pet-stage .oasis-pet-specimen[data-treat="1"]>.oasis-pet-composite[data-rig="1"]{animation:oasis-pet-treat-catch 740ms var(--oasis-ease)}
.oasis-pet-stage .oasis-pet-specimen:is([data-spin="1"],[data-curiosity="hop"],[data-hop]:not([data-hop="0"]))>.oasis-pet-composite[data-rig="1"]{animation:oasis-pet-hop 540ms ease-in-out}
.oasis-pet-stage .oasis-pet-specimen[data-stroll="1"]>.oasis-pet-composite[data-rig="1"]{animation:oasis-pet-stroll 2.35s ease-in-out}
.oasis-pet-stage .oasis-pet-specimen[data-trick="pup-fetch"]>.oasis-pet-composite[data-rig="1"]{animation:oasis-pet-dash 1.85s ease-in-out}
.oasis-pet-stage .oasis-pet-specimen[data-trick="dance"]>.oasis-pet-composite[data-rig="1"]{animation:oasis-pet-dance 1.65s ease-in-out}
.oasis-pet-stage .oasis-pet-specimen[data-trick^="ai-"]>.oasis-pet-composite[data-rig="1"]{animation:oasis-pet-curiosity-glance 1.4s ease-in-out}
.oasis-pet-composite[data-morph="fade"] .oasis-pet-layer.photo.morph-out{animation:oasis-pet-fade-out 320ms cubic-bezier(.22,1,.36,1) both}
.oasis-pet-composite[data-morph="fade"] .oasis-pet-layer.photo.morph-in{animation:oasis-pet-fade-in 320ms cubic-bezier(.22,1,.36,1) both}
@keyframes oasis-pet-fade-out{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.975)}}
@keyframes oasis-pet-fade-in{0%{opacity:0;transform:scale(.975)}100%{opacity:1;transform:scale(1)}}
.oasis-pet-stage .oasis-pet-specimen[data-mood="idle"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{transform-origin:center bottom;animation:oasis-pet-breathe 4.0s ease-in-out infinite}
.oasis-pet-stage .oasis-pet-specimen[data-mood="working"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{transform-origin:center bottom;animation:oasis-pet-work-sway 2.8s ease-in-out infinite}
.oasis-pet-stage .oasis-pet-specimen[data-mood="reading"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{transform-origin:center bottom;animation:oasis-pet-read-scan 4.4s ease-in-out infinite}
.oasis-pet-stage .oasis-pet-specimen[data-mood="waiting"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{transform-origin:center bottom;animation:oasis-pet-wait-tilt 3.4s ease-in-out infinite}
.oasis-pet-stage .oasis-pet-specimen[data-mood="complete"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{transform-origin:center bottom;animation:oasis-pet-happy-nod 2.4s ease-in-out infinite}
.oasis-pet-stage .oasis-pet-specimen[data-mood="error"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{transform-origin:center bottom;animation:oasis-pet-worry-sway 2.6s ease-in-out infinite}
.oasis-pet-card[data-character="whale"] .oasis-pet-specimen:is([data-mood="idle"],[data-mood="working"],[data-mood="reading"],[data-mood="waiting"]) .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{animation:oasis-pet-float 4.2s ease-in-out infinite}
.oasis-pet-card[data-character="joi"] .oasis-pet-specimen:is([data-mood="idle"],[data-mood="working"],[data-mood="reading"],[data-mood="waiting"],[data-mood="complete"]) .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{animation:oasis-pet-joi-breath 4.8s ease-in-out infinite}
@keyframes oasis-pet-breathe{0%,100%{transform:rotate(-.6deg)}50%{transform:translateY(-2.0%) rotate(.6deg)}}
@keyframes oasis-pet-work-sway{0%,100%{transform:translateY(0) rotate(-.9deg)}50%{transform:translateY(-2.2px) rotate(.9deg)}}
@keyframes oasis-pet-read-scan{0%,100%{transform:rotate(-1.4deg) translateX(-1px)}50%{transform:rotate(1.4deg) translateX(1px)}}
@keyframes oasis-pet-wait-tilt{0%,100%{transform:rotate(1.2deg)}50%{transform:rotate(2.8deg) translateY(-2px)}}
@keyframes oasis-pet-happy-nod{0%,100%{transform:translateY(0) rotate(-1.2deg)}35%{transform:translateY(-3.5px) rotate(1.4deg)}65%{transform:translateY(-1.5px) rotate(-.8deg)}}
@keyframes oasis-pet-worry-sway{0%,100%{transform:rotate(-1.3deg)}50%{transform:rotate(1.3deg) translateY(1px)}}
@keyframes oasis-pet-float{0%,100%{transform:translateY(0) rotate(-1.1deg)}50%{transform:translateY(-3.4px) rotate(1.1deg)}}
@keyframes oasis-pet-joi-breath{0%,100%{transform:translateY(0) rotate(-.45deg)}50%{transform:translateY(-1.5px) rotate(.45deg)}}
.oasis-pet-composite[data-talk="1"] .oasis-pet-layer.photo{transition:opacity 55ms ease-out,transform 70ms ease-out;transform:translateY(calc(var(--talk-amp,0)*-2.4px))}
.oasis-pet-composite[data-char="joi"][data-talk="1"] .oasis-pet-layer.photo{transform:translateY(calc(var(--talk-amp,0)*-1.1px))}
.oasis-pet-composite[data-char="joi"][data-mood="sleep"] .oasis-pet-layer.photo{opacity:1;filter:brightness(.92) saturate(.94)}
.oasis-pet-voice-ring{position:absolute;left:50%;pointer-events:none;z-index:4;border-radius:50%;transform:translateX(-50%) scale(calc(.82 + var(--talk-amp,0)*.34));opacity:calc(.25 + var(--talk-amp,0)*.65)}
.oasis-pet-voice-ring.rocky{top:26%;width:54%;height:34%;border:1.5px solid #fbbf24;box-shadow:0 0 10px #f59e0b88}
.oasis-pet-voice-eq{position:absolute;top:17%;left:50%;transform:translateX(-50%);z-index:5;display:inline-flex;align-items:flex-end;gap:2px;height:11px;padding:2px 4px;border-radius:4px;background:rgba(15,23,42,.82);border:1px solid rgba(56,189,248,.65);pointer-events:none}
.oasis-pet-voice-eq span{width:2.5px;height:100%;border-radius:1px;background:#38bdf8;transform-origin:bottom;box-shadow:0 0 4px #38bdf8aa}
.oasis-pet-quip{cursor:pointer}
.oasis-pet-specimen:is([data-curiosity="hop"],[data-treat="1"]) .oasis-pet-plinth::before{transform:translateX(-50%) scaleX(.72);opacity:.48}
@keyframes oasis-pet-rub{0%,100%{transform:translateY(1px) rotate(-.9deg)}50%{transform:translateY(0) rotate(.9deg)}}
@keyframes oasis-pet-press{0%{transform:none}100%{transform:translateY(2px)}}
@keyframes oasis-pet-land{0%{transform:translateY(-3px)}28%{transform:translateY(2.5px)}66%{transform:translateY(-1px)}100%{transform:none}}
@keyframes oasis-pet-boop{0%,100%{transform:none}28%{transform:translateY(2px)}64%{transform:translateY(-5px)}}
@keyframes oasis-pet-ear-flick{0%,100%{transform:none}30%{transform:rotate(-3.6deg) translateY(-2px)}68%{transform:rotate(2.2deg)}}
@keyframes oasis-pet-tail-wag{0%,100%{transform:none}22%{transform:rotate(-3.4deg) translateX(-2px)}52%{transform:rotate(3.8deg) translateX(2px) translateY(-2px)}80%{transform:rotate(-1.8deg)}}
@keyframes oasis-pet-claw-tap{0%,100%{transform:none}28%{transform:translateY(-3px) rotate(3.2deg)}58%{transform:translateY(1px) rotate(-1.4deg)}}
@keyframes oasis-pet-hem-swish{0%,100%{transform:none}35%{transform:translateX(3px) rotate(1.6deg)}72%{transform:translateX(-2px) rotate(-1.2deg)}}
@keyframes oasis-pet-squeeze{0%,100%{transform:translateY(2px)}50%{transform:translateY(2.5px)}}
@keyframes oasis-pet-dizzy-recover{0%,100%{transform:none}18%{transform:rotate(-5.5deg)}38%{transform:rotate(5.5deg)}58%{transform:rotate(-3.5deg)}78%{transform:rotate(2.2deg) translateY(-3px)}}
@keyframes oasis-pet-wheel-up{0%,100%{transform:none}38%{transform:translateY(-6px) rotate(1.4deg)}75%{transform:translateY(1px)}}
@keyframes oasis-pet-wheel-down{0%,100%{transform:none}38%{transform:translateY(3px) rotate(-1.6deg)}75%{transform:translateY(-2px)}}
@keyframes oasis-pet-hover-greet{0%,100%{transform:none}34%{transform:translateY(-3.5px) rotate(-2deg)}70%{transform:translateY(-.5px) rotate(1.2deg)}}
@keyframes oasis-pet-bond-up{0%{transform:scale(1);box-shadow:none}35%{transform:scale(1.16);box-shadow:0 0 12px color-mix(in srgb,var(--oasis-accent) 52%,transparent)}100%{transform:scale(1);box-shadow:none}}
@keyframes oasis-pet-spin{0%,100%{transform:none}18%{transform:translateY(2px)}48%{transform:translateY(-10px) rotate(-4deg)}72%{transform:translateY(-4px) rotate(3deg)}}
@keyframes oasis-pet-treat-catch{0%,28%,100%{transform:none}44%{transform:translateY(2px)}68%{transform:translateY(-13px)}88%{transform:translateY(1px)}}
.oasis-pet-treat{position:absolute;left:50%;top:10%;z-index:6;pointer-events:none;font-size:15px;line-height:1;filter:drop-shadow(0 2px 5px #0005);animation:oasis-pet-treat-fly 680ms cubic-bezier(.2,.85,.3,1) forwards}
@keyframes oasis-pet-treat-fly{0%{opacity:0;transform:translate(-54px,14px) rotate(-40deg) scale(.75)}20%{opacity:1}52%{opacity:1;transform:translate(-10px,-24px) rotate(130deg) scale(1.12)}78%{opacity:1;transform:translate(0,12px) rotate(260deg) scale(.96)}100%{opacity:0;transform:translate(2px,18px) rotate(320deg) scale(.35)}}
.oasis-pet-dizzy-halo{position:absolute;left:50%;top:2%;width:54%;height:15%;transform:translateX(-50%);border-radius:50%;border:1px dashed #facc15a6;pointer-events:none;z-index:5;display:flex;align-items:center;justify-content:space-between;animation:oasis-pet-dizzy-orbit 1.45s linear infinite}
.oasis-pet-dizzy-halo span{font-size:10px;line-height:1;color:#fde047;text-shadow:0 0 6px #facc15b3}
.oasis-pet-dizzy-halo span:last-child{color:#38bdf8;text-shadow:0 0 6px #38bdf8b3}
@keyframes oasis-pet-dizzy-orbit{0%,100%{transform:translateX(-50%) rotateZ(-4deg);opacity:.92}50%{transform:translateX(-50%) rotateZ(4deg) scaleX(.88);opacity:1}}
.oasis-pet-styles{display:flex;flex-wrap:wrap;justify-content:center;gap:4px;max-width:100%;padding-top:2px;border-top:1px dashed var(--oasis-b1);width:100%}
.oasis-pet-styles button{display:inline-flex;align-items:center;gap:4px;min-height:22px;padding:2px 7.5px;border-radius:999px;border:1px solid var(--oasis-b1);background:color-mix(in srgb,var(--oasis-s1) 86%,transparent);color:var(--oasis-fg3);font:500 10.5px/1.2 var(--oasis-font);cursor:pointer;white-space:nowrap;transition:border-color 140ms var(--oasis-ease),color 140ms var(--oasis-ease),background-color 140ms var(--oasis-ease)}
.oasis-pet-styles button:hover{color:var(--oasis-fg);border-color:var(--oasis-b2)}
.oasis-pet-styles button[data-active="true"]{color:var(--oasis-fg);font-weight:600;border-color:color-mix(in srgb,var(--oasis-accent) 48%,var(--oasis-b1));background:color-mix(in srgb,var(--oasis-accent) 12%,var(--oasis-s1))}
.oasis-pet-styles button:focus-visible{outline:none;box-shadow:var(--oasis-focus-ring)}
.oasis-pet-style-dot{width:5px;height:5px;border-radius:50%;flex-shrink:0;background:#f472b6}
.oasis-pet-style-dot[data-style="auto"]{background:linear-gradient(135deg,#38bdf8,#f472b6,#fde047)}
.oasis-pet-style-dot[data-style="rain"]{background:#facc15}
.oasis-pet-style-dot[data-style="noir"]{background:#2dd4bf}
.oasis-pet-style-dot[data-style="coat"]{background:linear-gradient(135deg,#334155,#38bdf8)}
.oasis-pet-style-dot[data-style="sync"]{background:linear-gradient(135deg,#38bdf8,#f472b6)}
.oasis-pet-style-dot[data-style="cyber"]{background:linear-gradient(135deg,#00d4ff,#b829ff)}
.oasis-pet-style-dot[data-style="chibi"]{width:8px;height:8px;background:radial-gradient(circle at 32% 28%,#f0f9ff 12%,#7dd3fc 37%,#2563eb 94%)}
.oasis-pet-style-dot[data-style="glitch"]{background:#38bdf8}
.oasis-pet-style-dot[data-style="royal"]{background:#f59e0b}
.oasis-pet-style-dot[data-style="knight"]{background:#94a3b8}
.oasis-pet-style-dot[data-style="holiday"]{background:#ef4444}
.oasis-pet-style-dot[data-style="duo"]{background:linear-gradient(135deg,#fff 45%,#e2c59b 55%);border:1px solid #0f172a40}
.oasis-pet-style-dot[data-style="basalt"]{background:#7d9b76}
.oasis-pet-style-dot[data-style="xenonite"]{background:linear-gradient(135deg,#f59e0b,#38bdf8)}
.oasis-pet-style-dot[data-style="eva"]{background:linear-gradient(135deg,#cbd5e1,#d97706)}
.oasis-pet-style-dot[data-style="tars"]{background:linear-gradient(135deg,#94a3b8,#38bdf8)}
.oasis-pet-style-dot[data-style="case"]{background:linear-gradient(135deg,#334155,#34d399)}
.oasis-pet-style-dot[data-style="endurance"]{background:linear-gradient(135deg,#f8fafc,#f59e0b);border:1px solid #0f172a40}
.oasis-pet-style-dot[data-style="sailor"]{background:linear-gradient(135deg,#4d6bfe,#f4f8ff)}
.oasis-pet-style-dot[data-style="hoodie"]{background:linear-gradient(135deg,#2563eb,#93c5fd)}
.oasis-pet-style-dot[data-style="r1"]{background:linear-gradient(135deg,#1d2b53,#38bdf8,#a5f3fc)}
.oasis-pet-style-dot[data-style="plush"]{background:#4d6bfe;border:1px solid #141e3c40}
.oasis-pet-surprise-btn{border-color:color-mix(in srgb,var(--oasis-accent) 44%,var(--oasis-b1))!important;background:linear-gradient(135deg,color-mix(in srgb,var(--oasis-accent) 11%,var(--oasis-s1)),color-mix(in srgb,var(--oasis-week,var(--oasis-accent)) 9%,var(--oasis-s1)))!important;color:var(--oasis-fg)!important;font-weight:600!important}
.oasis-pet-surprise-btn[data-rolling="1"]{background:linear-gradient(135deg,color-mix(in srgb,var(--oasis-accent) 22%,var(--oasis-s1)),color-mix(in srgb,var(--oasis-week,var(--oasis-accent)) 18%,var(--oasis-s1)))!important;box-shadow:0 0 0 1px color-mix(in srgb,var(--oasis-accent) 34%,transparent)}
.oasis-pet-roster-portrait{border-radius:0;overflow:visible;box-shadow:none;background:transparent}
.oasis-pet-layer.photo.roster-joi{inset:0;width:100%;height:100%;object-fit:contain;object-position:center bottom;transform:none;mask-image:none}
.oasis-pet-specimen>.oasis-pet-composite{transition:transform 320ms cubic-bezier(.22,1,.36,1),width 320ms cubic-bezier(.22,1,.36,1),height 320ms cubic-bezier(.22,1,.36,1),filter 260ms ease;transform:translate(calc(var(--pet-lx,0px) + var(--pet-drag-x,0px)),calc(var(--pet-ly,0px) + var(--pet-warmth,0)*2.4px)) rotate(calc(var(--pet-rot,0deg) + var(--pet-drag-rot,0deg)))}
.oasis-pet-specimen:hover:not([data-spin="1"],[data-treat="1"])>.oasis-pet-composite{transition:transform 115ms var(--oasis-ease),width 320ms cubic-bezier(.22,1,.36,1),height 320ms cubic-bezier(.22,1,.36,1),filter 220ms ease}
.oasis-pet-specimen[data-curiosity="glance"][data-hop="0"]:not([data-spin="1"],[data-treat="1"],[data-rub="1"])>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-curiosity-glance 1.18s var(--oasis-ease)}
.oasis-pet-specimen[data-curiosity="hop"][data-hop="0"]:not([data-spin="1"],[data-treat="1"],[data-rub="1"])>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-curiosity-hop 740ms var(--oasis-ease)}
.oasis-pet-specimen[data-curiosity="sparkle"][data-hop="0"]:not([data-spin="1"],[data-treat="1"],[data-rub="1"])>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-curiosity-glow 920ms ease-in-out}
.oasis-pet-specimen[data-rub="1"][data-hop="0"]:not([data-spin="1"],[data-treat="1"])>.oasis-pet-composite{filter:drop-shadow(0 0 10px color-mix(in srgb,var(--pet-accent,var(--oasis-accent)) 28%,transparent))}
.oasis-pet-specimen[data-rub="1"][data-hop="0"]:not([data-spin="1"],[data-treat="1"])>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-rub 1.15s ease-in-out infinite}
.oasis-pet-specimen[data-micro="press"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-press 95ms cubic-bezier(.2,1,.3,1) forwards}
.oasis-pet-specimen[data-micro="land"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-land 420ms cubic-bezier(.22,1,.36,1)}
.oasis-pet-specimen[data-micro="boop"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-boop 340ms var(--oasis-ease)}
.oasis-pet-specimen[data-micro="earFlick"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-ear-flick 380ms var(--oasis-ease)}
.oasis-pet-specimen[data-micro="tailWag"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-tail-wag 440ms var(--oasis-ease)}
.oasis-pet-specimen[data-micro="clawTap"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-claw-tap 380ms var(--oasis-ease)}
.oasis-pet-specimen[data-micro="hemSwish"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-hem-swish 460ms var(--oasis-ease)}
.oasis-pet-specimen[data-micro="squeeze"]>.oasis-pet-composite{filter:drop-shadow(0 0 12px color-mix(in srgb,var(--pet-accent,var(--oasis-accent)) 34%,transparent))}
.oasis-pet-specimen[data-micro="squeeze"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-squeeze 920ms ease-in-out infinite}
.oasis-pet-specimen[data-micro="dizzyRecover"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-dizzy-recover 660ms var(--oasis-ease)}
.oasis-pet-specimen[data-micro="wheelUp"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-wheel-up 400ms var(--oasis-ease)}
.oasis-pet-specimen[data-micro="wheelDown"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-wheel-down 400ms var(--oasis-ease)}
.oasis-pet-specimen[data-micro="hoverGreet"]>.oasis-pet-composite:not([data-rig="1"]){animation:oasis-pet-hover-greet 520ms cubic-bezier(.22,1,.36,1)}
.oasis-pet-specimen[data-spin="1"]>.oasis-pet-composite{transform-origin:center;animation:oasis-pet-spin 560ms var(--oasis-ease)}
.oasis-pet-specimen[data-treat="1"]>.oasis-pet-composite{animation:oasis-pet-treat-catch 740ms var(--oasis-ease)}
.oasis-pet-specimen[data-stroll="1"]>.oasis-pet-composite{animation:oasis-pet-stroll 2.35s ease-in-out}
.oasis-pet-specimen[data-trick="pup-fetch"]>.oasis-pet-composite{animation:oasis-pet-dash 1.85s cubic-bezier(.22,1,.36,1)}
.oasis-pet-specimen[data-dance]:not([data-dance="0"])>.oasis-pet-composite{animation:oasis-pet-dance 1.65s ease-in-out}
.oasis-pet-bond-pill{display:inline-flex;align-items:center;gap:3px;margin-inline-start:8px;padding:1.5px 7px;border-radius:999px;font:600 10.5px/1.3 var(--oasis-mono);letter-spacing:.01em;color:var(--oasis-fg2);background:color-mix(in srgb,var(--oasis-accent) 10%,var(--oasis-s1));border:1px solid color-mix(in srgb,var(--oasis-accent) 28%,var(--oasis-b1));vertical-align:middle}
.oasis-pet-bond-pill[data-lv-up="1"]{animation:oasis-pet-bond-up 1.1s cubic-bezier(.22,1,.36,1);border-color:color-mix(in srgb,var(--oasis-accent) 64%,var(--oasis-b1));color:var(--oasis-fg)}
.oasis-pet-market-pill{--m-up:var(--oasis-ok);--m-dn:var(--oasis-err);display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font:500 10.5px/1.3 var(--oasis-mono);font-variant-numeric:tabular-nums;color:var(--oasis-fg);background:color-mix(in srgb,var(--oasis-s2) 94%,var(--oasis-s0));border:1px solid var(--oasis-b1)}
.oasis-pet-market-pill[data-cn="1"]{--m-up:var(--oasis-err);--m-dn:var(--oasis-ok)}
.oasis-pet-market-dot{width:5px;height:5px;border-radius:50%;flex-shrink:0;background:#94a3b8}
.oasis-pet-market-pill[data-dir="up"] .oasis-pet-market-dot{background:var(--m-up)}
.oasis-pet-market-pill[data-dir="down"] .oasis-pet-market-dot{background:var(--m-dn)}
.oasis-pet-market-item{display:inline-flex;align-items:center;gap:4px}
.oasis-pet-market-lbl,.oasis-pet-market-delta{color:var(--oasis-fg3)}
.oasis-pet-market-sep{color:var(--oasis-fg3);opacity:.55;margin-inline-end:2px}
.oasis-pet-market-item[data-dir="up"] .oasis-pet-market-delta{color:var(--m-up)}
.oasis-pet-market-item[data-dir="down"] .oasis-pet-market-delta{color:var(--m-dn)}
.oasis-switch[data-disabled="1"]{opacity:.45;pointer-events:none}
.oasis-pet-tars-dial{position:absolute;top:4%;left:50%;transform:translateX(-50%);z-index:6;display:inline-flex;align-items:center;gap:3px;padding:3px 6px;border-radius:6px;background:rgba(15,23,42,.86);border:1px solid rgba(56,189,248,.62);box-shadow:0 2px 10px rgba(0,0,0,.35);pointer-events:none}
.oasis-pet-tars-seg{width:9px;height:4px;border-radius:1.5px;background:rgba(148,163,184,.26);transition:background-color 140ms ease}
.oasis-pet-tars-seg[data-lit="1"]{background:#38bdf8;box-shadow:0 0 6px #38bdf899}
.oasis-pet-tars-dial[data-high="1"] .oasis-pet-tars-seg[data-lit="1"]{background:#f59e0b;box-shadow:0 0 6px #f59e0baa}
.oasis-pet-tars-cue{width:5px;height:5px;border-radius:50%;background:#fbbf24;box-shadow:0 0 7px #fbbf24;animation:oasis-joi-pulse 520ms ease-in-out infinite}
.oasis-pet-rocky-ring{position:absolute;inset:8%;border-radius:50%;pointer-events:none;z-index:5;border:2px solid rgba(251,191,36,.85);box-shadow:0 0 12px rgba(251,191,36,.45);animation:oasis-pet-halo 1.05s cubic-bezier(.16,1,.3,1) infinite}
.oasis-pet-rocky-ring.success{border-color:#34d399;box-shadow:0 0 16px rgba(52,211,153,.72);animation:oasis-pet-halo 780ms cubic-bezier(.16,1,.3,1) forwards}
.oasis-pet-rain-curtain{position:absolute;inset:0;pointer-events:none;z-index:5;border-radius:10px;background:repeating-linear-gradient(-15deg,rgba(56,189,248,.58) 0 1.5px,transparent 1.5px 10px);mask-image:linear-gradient(90deg,#000 22%,transparent 32% 68%,#000 78%);background-size:200% 200%;animation:oasis-joi-rain 950ms linear infinite}
.oasis-pet-ai-fx{position:absolute;inset:4%;pointer-events:none;z-index:5}
.oasis-pet-ai-fx.claude{border-radius:50%;border-top:2px solid #d97757e0;border-right:1.5px solid #f5c680c8;filter:drop-shadow(0 0 8px #d9775777);animation:oasis-pet-halo 1.4s cubic-bezier(.16,1,.3,1) infinite}
.oasis-pet-ai-fx.gemini{border-radius:50%;border:1.5px solid transparent;background:conic-gradient(from 0deg,#38bdf8dd,#8b5cf6dd,#38bdf833,#8b5cf6dd,#38bdf8dd) border-box;mask:linear-gradient(#fff 0 0) padding-box,linear-gradient(#fff 0 0);mask-composite:exclude;animation:oasis-pet-ring-spin 1.8s linear infinite}
.oasis-pet-ai-fx.chatgpt{inset:6%;background:linear-gradient(135deg,#10a37fe8,#6ee7b7dd);clip-path:polygon(50% 2%,94% 26%,94% 74%,50% 98%,6% 74%,6% 26%,50% 2%,50% 6.5%,10% 28.5%,10% 71.5%,50% 93.5%,90% 71.5%,90% 28.5%,50% 6.5%);filter:drop-shadow(0 0 8px #10a37f77);animation:oasis-pet-halo 1.3s ease-in-out infinite}
.oasis-pet-ai-fx.grok{background:linear-gradient(108deg,transparent 18%,#e2e8f0dd 20%,transparent 23%,transparent 76%,#38bdf8dd 78%,transparent 81%);animation:oasis-joi-pulse 340ms ease-in-out infinite}
.oasis-pet-specimen[data-trick^="ai-"]>.oasis-pet-composite{animation:oasis-pet-curiosity-glance 1.4s ease-in-out}
@keyframes oasis-pet-ring-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes oasis-pet-dash{0%,100%{transform:none}24%{transform:translateX(-16px) translateY(-4px) rotate(-6deg)}54%{transform:translateX(18px) translateY(-7px) rotate(6deg)}78%{transform:translateX(-5px) translateY(-2px) rotate(-2deg)}}
@keyframes oasis-pet-dance{0%,100%{transform:none}15%{transform:translate(-7px,-9px) rotate(-7deg)}35%{transform:translate(7px,-11px) rotate(7deg)}55%{transform:translate(-6px,-8px) rotate(-6deg)}78%{transform:translate(6px,-10px) rotate(6deg)}}
@keyframes oasis-pet-stroll{0%,100%{transform:none}18%{transform:translate(-18px,-3px) rotate(-4deg)}35%{transform:translate(-26px,0) rotate(2deg)}60%{transform:translate(18px,-4px) rotate(4deg)}82%{transform:translate(26px,0) rotate(-2deg)}}
@keyframes oasis-pet-curiosity-glance{0%,100%{transform:none}28%{transform:rotate(-2.8deg) translateY(-1px)}66%{transform:rotate(2.4deg) translateY(-.5px)}}
@keyframes oasis-pet-curiosity-hop{0%,100%{transform:none}25%{transform:translateY(1px)}55%{transform:translateY(-4.5px)}}
@keyframes oasis-pet-curiosity-glow{0%,100%{filter:none}50%{filter:drop-shadow(0 0 10px color-mix(in srgb,var(--pet-accent,#f472b6) 44%,transparent))}}
.oasis-pet-fx-layer{position:absolute;inset:-10px;pointer-events:none;z-index:5;overflow:visible}
.oasis-pet-fx-p{position:absolute;font-size:13px;line-height:1;font-weight:700;color:var(--pet-accent,var(--oasis-accent));text-shadow:0 1px 6px #0004;animation:oasis-pet-fx-float 960ms cubic-bezier(.16,1,.3,1) forwards}
.oasis-pet-fx-p[data-tone="alt"]{color:#38bdf8}
.oasis-pet-fx-p[data-tone="gold"]{color:#fbbf24}
.oasis-pet-fx-p[data-tone="prism"]{background:linear-gradient(135deg,#38bdf8,#f472b6,#fde047);background-clip:text;color:transparent}
@keyframes oasis-pet-fx-float{0%{opacity:0;transform:translate(0,4px) scale(.45)}18%{opacity:1;transform:translate(calc(var(--fx-dx,0px)*.28),calc(var(--fx-dy,-16px)*.28)) scale(var(--fx-s,1))}100%{opacity:0;transform:translate(var(--fx-dx,0px),var(--fx-dy,-24px)) scale(calc(var(--fx-s,1)*.72))}}
.oasis-pet-prism-halo{position:absolute;inset:4%;border-radius:50%;pointer-events:none;z-index:0;border:1.5px solid transparent;background:linear-gradient(135deg,#38bdf88c,#f472b694,#fde0478c) border-box;mask:linear-gradient(#fff 0 0) padding-box,linear-gradient(#fff 0 0);mask-composite:exclude;animation:oasis-pet-halo 760ms cubic-bezier(.16,1,.3,1) forwards}
@keyframes oasis-pet-halo{0%{opacity:.9;transform:scale(.76)}100%{opacity:0;transform:scale(1.24)}}
@keyframes oasis-joi-pulse{0%,100%{opacity:.35}50%{opacity:.85}}
@keyframes oasis-joi-rain{0%{background-position:0 0}100%{background-position:-14px 48px}}
.oasis-pet-sheet{position:absolute;inset:0;width:100%;height:100%;background-repeat:no-repeat;pointer-events:none;image-rendering:auto;z-index:2}
.oasis-pet-sheet[data-blend="crisp"]{image-rendering:-webkit-optimize-contrast}
.oasis-pet-composite[data-mood="sleep"] .oasis-pet-sheet{filter:brightness(.92)}
.oasis-pet-specimen[data-curiosity]>.oasis-pet-composite[data-atlas="1"]{animation:none}
.oasis-pet-custom{display:grid;position:relative;grid-template-columns:minmax(0,1fr)}
.oasis-pet-custom-del{position:absolute;top:4px;left:4px;width:24px;height:24px;padding:0;border-radius:50%;border:1px solid transparent;background:none;color:var(--oasis-fg2);font:500 14px/1 var(--oasis-font);cursor:pointer;transition:color 120ms,border-color 120ms}
.oasis-pet-custom-del:is(:hover,:focus-visible){color:var(--oasis-err);border-color:currentColor;background:var(--oasis-s1)}
.oasis-pet-custom-del[data-confirm="1"]{color:var(--oasis-err);border-color:var(--oasis-err);background:color-mix(in srgb,var(--oasis-err) 14%,var(--oasis-s1))}
.oasis-pet-import{margin-top:8px;padding:8px 10px;border-radius:10px;border:1px dashed var(--oasis-b2);background:color-mix(in srgb,var(--oasis-s1) 70%,transparent);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;transition:border-color 140ms,background-color 140ms}
.oasis-pet-import[data-drag="1"]{border-color:var(--oasis-accent);background:color-mix(in srgb,var(--oasis-accent) 10%,var(--oasis-s1))}
.oasis-pet-import-copy{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.oasis-pet-import-copy strong{font:600 11.5px/1.3 var(--oasis-font);color:var(--oasis-fg)}
.oasis-pet-import-copy span{font:400 10.5px/1.35 var(--oasis-font);color:var(--oasis-fg3)}
.oasis-pet-import-msg{width:100%;font:500 10.5px/1.35 var(--oasis-font);color:var(--oasis-fg2)}
.oasis-pet-import-msg[data-err="1"]{color:var(--oasis-err)}
@media(prefers-reduced-motion:reduce){.oasis-pet-specimen,.oasis-pet-specimen *{animation:none!important;transition:none!important}.oasis-pet-specimen,.oasis-pet-specimen>.oasis-pet-composite{transform:none!important}}
`;
