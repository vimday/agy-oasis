export const PET_DYNAMIC_STYLES = `
.oasis-pet-composite[data-morph="scan"] .oasis-pet-layer.photo.morph-out{animation:oasis-pet-scan-out 420ms var(--oasis-ease) forwards}
.oasis-pet-composite[data-morph="scan"] .oasis-pet-layer.photo.morph-in{animation:oasis-pet-scan-in 420ms var(--oasis-ease) forwards}
.oasis-pet-composite[data-morph="pop"] .oasis-pet-layer.photo.morph-in{animation:oasis-pet-pop-in 260ms var(--oasis-ease)}
.oasis-pet-scanbeam{position:absolute;left:8%;right:8%;height:3px;bottom:8%;z-index:4;pointer-events:none;border-radius:999px;background:linear-gradient(90deg,transparent,#38bdf8 20%,#f0f9ff 50%,#f472b6 80%,transparent);box-shadow:0 0 9px 1.5px #38bdf8c7,0 0 14px 2px #f472b68f;animation:oasis-pet-scanbeam 420ms var(--oasis-ease) forwards}
.oasis-pet-scanbeam::after{content:"";position:absolute;left:6%;right:6%;top:2px;height:14px;background:linear-gradient(to bottom,#38bdf857,#f472b629,transparent)}
@keyframes oasis-pet-scan-out{0%{clip-path:inset(0);opacity:1}100%{clip-path:inset(0 0 100% 0);opacity:.25}}
@keyframes oasis-pet-scan-in{0%{clip-path:inset(100% 0 0 0);opacity:.82}100%{clip-path:inset(0);opacity:1}}
@keyframes oasis-pet-scanbeam{0%{bottom:8%;opacity:0}12%{opacity:1}88%{opacity:.95}100%{bottom:92%;opacity:0}}
@keyframes oasis-pet-pop-in{0%{transform:scale(.92,1.06) translateY(2px);opacity:.75}55%{transform:scale(1.04,.97) translateY(-2px);opacity:1}100%{transform:none;opacity:1}}
.oasis-pet-stage .oasis-pet-specimen[data-mood="idle"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{transform-origin:center bottom;animation:oasis-pet-breathe 3.4s ease-in-out infinite}
.oasis-pet-card[data-character="whale"] .oasis-pet-specimen[data-mood="idle"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{animation:oasis-pet-float 3.8s ease-in-out infinite}
.oasis-pet-card[data-character="joi"] .oasis-pet-specimen[data-mood="idle"] .oasis-pet-composite[data-morph="none"] .oasis-pet-layer.photo{animation:oasis-pet-holo-sway 4.2s ease-in-out infinite}
@keyframes oasis-pet-breathe{0%,100%{transform:scale(1.018,.982)}50%{transform:scale(.988,1.016) translateY(-2.2%)}}
@keyframes oasis-pet-float{0%,100%{transform:translateY(0) rotate(-.8deg)}50%{transform:translateY(-3.5px) rotate(.9deg)}}
@keyframes oasis-pet-holo-sway{0%,100%{transform:translateY(0) rotate(-.5deg)}50%{transform:translateY(-2.6px) rotate(.6deg)}}
.oasis-pet-composite[data-talk="1"] .oasis-pet-layer.photo{transition:none;transform:translateY(calc(var(--talk-amp,0)*-2.4px)) scale(calc(1 - var(--talk-amp,0)*.014),calc(1 + var(--talk-amp,0)*.024))}
.oasis-pet-composite[data-char="joi"][data-talk="1"] .oasis-pet-layer.photo{transform:translateY(calc(var(--talk-amp,0)*-1.8px))}
.oasis-pet-voice-ring{position:absolute;left:50%;pointer-events:none;z-index:4;border-radius:50%;transform:translateX(-50%) scale(calc(.82 + var(--talk-amp,0)*.34));opacity:calc(.25 + var(--talk-amp,0)*.65)}
.oasis-pet-voice-ring.joi{bottom:6%;width:66%;height:14%;border:1.5px solid #38bdf8;box-shadow:0 0 10px #f472b699}
.oasis-pet-voice-ring.rocky{top:26%;width:54%;height:34%;border:1.5px solid #fbbf24;box-shadow:0 0 10px #f59e0b88}
.oasis-pet-voice-eq{position:absolute;top:17%;left:50%;transform:translateX(-50%);z-index:5;display:inline-flex;align-items:flex-end;gap:2px;height:11px;padding:2px 4px;border-radius:4px;background:rgba(15,23,42,.82);border:1px solid rgba(56,189,248,.65);pointer-events:none}
.oasis-pet-voice-eq span{width:2.5px;height:100%;border-radius:1px;background:#38bdf8;transform-origin:bottom;box-shadow:0 0 4px #38bdf8aa}
.oasis-pet-quip{cursor:pointer}
.oasis-pet-specimen:is([data-curiosity="hop"],[data-treat="1"]) .oasis-pet-plinth::before{transform:translateX(-50%) scaleX(.72);opacity:.48}
@keyframes oasis-pet-rub{0%,100%{transform:rotate(-3.2deg) scale(1.03,.97)}50%{transform:rotate(3.2deg) scale(.98,1.025) translateY(-2px)}}
@keyframes oasis-pet-spin{0%{transform:none}25%{transform:rotate(110deg) translateY(-8px) scale(.96,1.05)}72%{transform:rotate(335deg) translateY(-3px) scale(1.03,.97)}100%{transform:rotate(360deg)}}
@keyframes oasis-pet-treat-catch{0%,28%,100%{transform:none}44%{transform:translateY(2px) scale(1.07,.93)}68%{transform:translateY(-13px) scale(.95,1.06)}88%{transform:translateY(1px) scale(1.04,.96)}}
.oasis-pet-treat{position:absolute;left:50%;top:10%;z-index:6;pointer-events:none;font-size:15px;line-height:1;filter:drop-shadow(0 2px 5px #0005);animation:oasis-pet-treat-fly 680ms cubic-bezier(.2,.85,.3,1) forwards}
@keyframes oasis-pet-treat-fly{0%{opacity:0;transform:translate(-54px,14px) rotate(-40deg) scale(.75)}20%{opacity:1}52%{opacity:1;transform:translate(-10px,-24px) rotate(130deg) scale(1.12)}78%{opacity:1;transform:translate(0,12px) rotate(260deg) scale(.96)}100%{opacity:0;transform:translate(2px,18px) rotate(320deg) scale(.35)}}
.oasis-pet-dizzy-halo{position:absolute;left:50%;top:2%;width:54%;height:15%;transform:translateX(-50%);border-radius:50%;border:1px dashed #facc15a6;pointer-events:none;z-index:5;display:flex;align-items:center;justify-content:space-between;animation:oasis-pet-dizzy-orbit 1.45s linear infinite}
.oasis-pet-dizzy-halo span{font-size:10px;line-height:1;color:#fde047;text-shadow:0 0 6px #facc15b3}
.oasis-pet-dizzy-halo span:last-child{color:#38bdf8;text-shadow:0 0 6px #38bdf8b3}
@keyframes oasis-pet-dizzy-orbit{0%,100%{transform:translateX(-50%) rotateZ(-4deg);opacity:.92}50%{transform:translateX(-50%) rotateZ(4deg) scaleX(.88);opacity:1}}
.oasis-pet-styles{display:flex;flex-wrap:wrap;justify-content:center;gap:4px;max-width:100%;padding-top:2px;border-top:1px dashed var(--oasis-b1);width:100%}
.oasis-pet-styles button{display:inline-flex;align-items:center;gap:4px;min-height:22px;padding:2px 7.5px;border-radius:999px;border:1px solid var(--oasis-b1);background:color-mix(in srgb,var(--oasis-s1) 86%,transparent);color:var(--oasis-fg3);font:500 10.5px/1.2 var(--oasis-font);cursor:pointer;white-space:nowrap;transition:border-color 140ms var(--oasis-ease),color 140ms var(--oasis-ease),background-color 140ms var(--oasis-ease)}
.oasis-pet-styles button:hover{color:var(--oasis-fg);border-color:var(--oasis-b2)}
.oasis-pet-styles button[data-active="true"]{color:var(--oasis-fg);font-weight:600;border-color:color-mix(in srgb,#f472b6 52%,var(--oasis-b1));background:color-mix(in srgb,#f472b6 12%,var(--oasis-s1))}
.oasis-pet-styles button:focus-visible{outline:none;box-shadow:var(--oasis-focus-ring)}
.oasis-pet-style-dot{width:5px;height:5px;border-radius:50%;flex-shrink:0;background:#f472b6}
.oasis-pet-style-dot[data-style="auto"]{background:linear-gradient(135deg,#38bdf8,#f472b6,#fde047)}
.oasis-pet-style-dot[data-style="rain"]{background:#facc15}
.oasis-pet-style-dot[data-style="noir"]{background:#2dd4bf}
.oasis-pet-style-dot[data-style="domestic"]{background:#fbbf24}
.oasis-pet-style-dot[data-style="coat"]{background:linear-gradient(135deg,#334155,#38bdf8)}
.oasis-pet-style-dot[data-style="sync"]{background:linear-gradient(135deg,#38bdf8,#f472b6)}
.oasis-pet-style-dot[data-style="cyber"]{background:linear-gradient(135deg,#00d4ff,#b829ff)}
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
.oasis-pet-surprise-btn{border-color:color-mix(in srgb,var(--pet-accent,#f472b6) 46%,var(--oasis-b1))!important;background:linear-gradient(135deg,color-mix(in srgb,var(--pet-accent,#f472b6) 11%,var(--oasis-s1)),color-mix(in srgb,#38bdf8 9%,var(--oasis-s1)))!important;color:var(--oasis-fg)!important;font-weight:600!important}
.oasis-pet-surprise-btn[data-rolling="1"]{background:linear-gradient(135deg,color-mix(in srgb,var(--pet-accent,#f472b6) 24%,var(--oasis-s1)),color-mix(in srgb,#38bdf8 20%,var(--oasis-s1)))!important;box-shadow:0 0 0 1px color-mix(in srgb,var(--pet-accent,#f472b6) 36%,transparent)}
.oasis-pet-roster-portrait{border-radius:14px;overflow:hidden;box-shadow:inset 0 0 0 1px #f472b638,0 4px 12px #0002;background:radial-gradient(circle at 50% 38%,#f472b633,#38bdf81a 58%,transparent 84%)}
.oasis-pet-layer.photo.roster-joi{inset:0;width:100%;height:100%;object-fit:cover;object-position:center top;transform:scale(1.88);transform-origin:50% 6%;mask-image:linear-gradient(to bottom,#000 78%,transparent)}
.oasis-pet-specimen:hover:not([data-spin="1"],[data-treat="1"])>.oasis-pet-composite{transform:translate(var(--pet-lx,0px),var(--pet-ly,0px)) rotate(var(--pet-rot,0deg));transition:transform 120ms var(--oasis-ease)}
.oasis-pet-specimen[data-curiosity="glance"][data-hop="0"]:not([data-spin="1"],[data-treat="1"],[data-rub="1"])>.oasis-pet-composite{animation:oasis-pet-curiosity-glance 1.18s var(--oasis-ease)}
.oasis-pet-specimen[data-curiosity="hop"][data-hop="0"]:not([data-spin="1"],[data-treat="1"],[data-rub="1"])>.oasis-pet-composite{animation:oasis-pet-curiosity-hop 740ms var(--oasis-ease)}
.oasis-pet-specimen[data-curiosity="sparkle"][data-hop="0"]:not([data-spin="1"],[data-treat="1"],[data-rub="1"])>.oasis-pet-composite{animation:oasis-pet-curiosity-glow 920ms ease-in-out}
.oasis-pet-specimen[data-rub="1"][data-hop="0"]:not([data-spin="1"],[data-treat="1"])>.oasis-pet-composite{animation:oasis-pet-rub 420ms ease-in-out infinite}
.oasis-pet-specimen[data-spin="1"]>.oasis-pet-composite{transform-origin:center;animation:oasis-pet-spin 560ms var(--oasis-ease)}
.oasis-pet-specimen[data-treat="1"]>.oasis-pet-composite{animation:oasis-pet-treat-catch 740ms var(--oasis-ease)}
.oasis-pet-specimen[data-stroll="1"]>.oasis-pet-composite{animation:oasis-pet-stroll 2.35s ease-in-out}
.oasis-pet-specimen[data-trick="pup-fetch"]>.oasis-pet-composite{animation:oasis-pet-dash 1.85s cubic-bezier(.22,1,.36,1)}
.oasis-pet-specimen[data-dance]:not([data-dance="0"])>.oasis-pet-composite{animation:oasis-pet-dance 1.65s ease-in-out}
.oasis-pet-bond-pill{display:inline-flex;align-items:center;gap:3px;margin-inline-start:8px;padding:1.5px 7px;border-radius:999px;font:600 10.5px/1.3 var(--oasis-mono);letter-spacing:.01em;color:var(--oasis-fg2);background:color-mix(in srgb,var(--pet-accent,var(--oasis-accent)) 11%,var(--oasis-s1));border:1px solid color-mix(in srgb,var(--pet-accent,var(--oasis-accent)) 28%,var(--oasis-b1));vertical-align:middle}
.oasis-pet-market-pill{--m-up:#22c55e;--m-dn:#ef4444;display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font:500 10.5px/1.3 var(--oasis-mono);font-variant-numeric:tabular-nums;color:var(--oasis-fg);background:color-mix(in srgb,var(--oasis-s1) 86%,transparent);border:1px solid var(--oasis-b1);backdrop-filter:blur(8px)}
.oasis-pet-market-pill[data-cn="1"]{--m-up:#ef4444;--m-dn:#22c55e}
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
@keyframes oasis-pet-dash{0%,100%{transform:none}24%{transform:translateX(-16px) translateY(-4px) rotate(-6deg)}54%{transform:translateX(18px) translateY(-7px) rotate(6deg)}78%{transform:translateX(-5px) translateY(-2px) rotate(-2deg)}}
@keyframes oasis-pet-dance{0%,100%{transform:none}15%{transform:translate(-7px,-9px) rotate(-7deg)}35%{transform:translate(7px,-11px) rotate(7deg)}55%{transform:translate(-6px,-8px) rotate(-6deg) scale(1.04,.96)}78%{transform:translate(6px,-10px) rotate(6deg)}}
@keyframes oasis-pet-stroll{0%,100%{transform:none}18%{transform:translate(-18px,-3px) rotate(-4deg)}35%{transform:translate(-26px,0) rotate(2deg)}60%{transform:translate(18px,-4px) rotate(4deg)}82%{transform:translate(26px,0) rotate(-2deg)}}
@keyframes oasis-pet-curiosity-glance{0%,100%{transform:none}28%{transform:rotate(-4.5deg) translateY(-1.5px)}66%{transform:rotate(3.8deg) translateY(-1px)}}
@keyframes oasis-pet-curiosity-hop{0%,100%{transform:none}25%{transform:translateY(1.5px) scale(1.04,.96)}55%{transform:translateY(-7px) scale(.97,1.04)}}
@keyframes oasis-pet-curiosity-glow{0%,100%{filter:none}50%{filter:drop-shadow(0 0 10px color-mix(in srgb,var(--pet-accent,#f472b6) 44%,transparent))}}
.oasis-pet-fx-layer{position:absolute;inset:-10px;pointer-events:none;z-index:5;overflow:visible}
.oasis-pet-fx-p{position:absolute;font-size:13px;line-height:1;font-weight:700;color:var(--pet-accent,var(--oasis-accent));text-shadow:0 1px 6px #0004;animation:oasis-pet-fx-float 960ms cubic-bezier(.16,1,.3,1) forwards}
.oasis-pet-fx-p[data-tone="alt"]{color:#38bdf8}
.oasis-pet-fx-p[data-tone="gold"]{color:#fbbf24}
.oasis-pet-fx-p[data-tone="prism"]{background:linear-gradient(135deg,#38bdf8,#f472b6,#fde047);background-clip:text;color:transparent}
@keyframes oasis-pet-fx-float{0%{opacity:0;transform:translate(0,4px) scale(.45)}18%{opacity:1;transform:translate(calc(var(--fx-dx,0px)*.28),calc(var(--fx-dy,-16px)*.28)) scale(var(--fx-s,1))}100%{opacity:0;transform:translate(var(--fx-dx,0px),var(--fx-dy,-24px)) scale(calc(var(--fx-s,1)*.72))}}
.oasis-pet-prism-halo{position:absolute;inset:4%;border-radius:50%;pointer-events:none;z-index:0;border:1.5px solid transparent;background:linear-gradient(135deg,#38bdf88c,#f472b694,#fde0478c) border-box;mask:linear-gradient(#fff 0 0) padding-box,linear-gradient(#fff 0 0);mask-composite:exclude;animation:oasis-pet-halo 760ms cubic-bezier(.16,1,.3,1) forwards}
@keyframes oasis-pet-halo{0%{opacity:.9;transform:scale(.76)}100%{opacity:0;transform:scale(1.24)}}
.oasis-pet-ripple,.oasis-pet-ripple::after{position:absolute;left:50%;bottom:10%;width:58%;height:14%;border-radius:50%;pointer-events:none;z-index:4;border:1.5px solid #38bdf8bf;box-shadow:0 0 8px #f472b673;animation:oasis-joi-ripple 680ms cubic-bezier(.16,1,.3,1) forwards}
.oasis-pet-ripple::after{content:"";inset:0;width:100%;height:100%;border-color:#f472b6b8;animation-delay:110ms}
@keyframes oasis-joi-ripple{0%{opacity:.82;transform:translate(-50%,0) scale(.52)}100%{opacity:0;transform:translate(-50%,-240%) scale(1.26)}}
.oasis-pet-holo-fx{position:absolute;inset:0;pointer-events:none;z-index:3;overflow:hidden;border-radius:10px}
.oasis-pet-holo-fx::before{content:"";position:absolute;inset:0;background:linear-gradient(108deg,transparent 36%,#bae6fd38 48%,#f472b629 52%,transparent 64%);mask-image:radial-gradient(circle at 50% 13%,transparent 12%,#000 28%);transform:translateX(-120%);animation:oasis-joi-sheen 8.5s ease-in-out infinite}
@keyframes oasis-joi-sheen{0%,86%,100%{transform:translateX(-120%);opacity:0}90%{opacity:1}98%{transform:translateX(120%);opacity:0}}
.oasis-pet-holo-fx::after{content:"";position:absolute;inset:0;opacity:0}
[data-char="joi"]:is([data-pose="billboard"],[data-pose="sync"]) .oasis-pet-holo-fx::after{background:linear-gradient(90deg,#38bdf847 0 12%,transparent 22% 78%,#f472b647 88% 100%);mask-image:repeating-linear-gradient(0deg,#000 0 1.5px,transparent 1.5px 9px);animation:oasis-joi-pulse 3.2s ease-in-out infinite}
[data-char="joi"][data-pose="rain"] .oasis-pet-holo-fx::after{opacity:.72;background:repeating-linear-gradient(-15deg,#bae6fd6b 0 1px,transparent 1px 11px);mask-image:linear-gradient(90deg,#000 18%,transparent 28% 72%,#000 82%);background-size:200% 200%;animation:oasis-joi-rain 1.5s linear infinite}
[data-char="joi"]:is([data-pose="noir"],[data-pose="coat"]) .oasis-pet-holo-fx::after{opacity:.52;background:repeating-linear-gradient(0deg,#2dd4bf6b 0 2px,transparent 2px 10px);mask-image:linear-gradient(90deg,#000 14%,transparent 24% 76%,#000 86%);animation:oasis-joi-pulse 3.6s ease-in-out infinite}
[data-char="joi"][data-pose="domestic"] .oasis-pet-holo-fx::after{background:radial-gradient(circle at 50% 62%,#fde08238,transparent 64%);animation:oasis-joi-pulse 3.8s ease-in-out infinite}
[data-char="joi"][data-pose="cyber"] .oasis-pet-holo-fx::after{background:linear-gradient(90deg,#00d4ff5c 0 14%,transparent 24% 72%,#b829ff61 84% 100%);mask-image:repeating-linear-gradient(0deg,#000 0 1.5px,transparent 1.5px 6px);animation:oasis-joi-pulse 2.6s ease-in-out infinite}
[data-char="joi"][data-pose="error"] .oasis-pet-layer.photo{animation:oasis-joi-desync 1.35s steps(1) infinite}
@keyframes oasis-joi-pulse{0%,100%{opacity:.35}50%{opacity:.85}}
@keyframes oasis-joi-rain{0%{background-position:0 0}100%{background-position:-14px 48px}}
@keyframes oasis-joi-desync{0%,88%,100%{transform:none;filter:none}90%{transform:translateX(-1.6px);filter:drop-shadow(-1.5px 0 #38bdf894) drop-shadow(1.5px 0 #f472b694)}94%{transform:translateX(1.4px);filter:drop-shadow(1.2px 0 #38bdf885)}}
@media(prefers-reduced-motion:reduce){.oasis-pet-specimen *,.oasis-pet-holo-fx::before,.oasis-pet-holo-fx::after,.oasis-pet-ripple::after{animation:none!important;transition:none!important}}
`;
