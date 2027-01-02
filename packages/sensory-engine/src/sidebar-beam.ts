import type { BeamPaletteKey, QuotaTone, SidebarBeamStyle } from './types.js';

export const SIDEBAR_BEAM_PALETTES: Readonly<Record<BeamPaletteKey, readonly string[]>> = Object.freeze({
  // Couture analogous mineral-pearl OKLCH spectrum derived from each theme's own beamOrb stops:
  // softly damped into surface tone with a silver-pearl highlight so sidebar optics stay serene & cohesive across all 42 themes.
  oasis: [
    'color-mix(in srgb,var(--oasis-beam-0,#7BB3FF) 74%,var(--oasis-s2,#15181F))',
    'color-mix(in srgb,var(--oasis-beam-1,#ABA9FF) 72%,var(--oasis-s2,#15181F))',
    'color-mix(in srgb,var(--oasis-beam-0,#7BB3FF) 58%,var(--oasis-fg,#E6EDF7))',
    'color-mix(in srgb,var(--oasis-beam-2,#86C7CE) 68%,var(--oasis-s2,#15181F))',
    'color-mix(in srgb,var(--oasis-beam-3,#C2A6E8) 60%,var(--oasis-s2,#15181F))',
    'color-mix(in srgb,var(--oasis-beam-0,#7BB3FF) 74%,var(--oasis-s2,#15181F))',
  ],
  gemini: ['#4285F4', '#9B72CB', '#EB4335', '#FA8C33', '#FABC05', '#34A853'],
  aurora: ['#29E09E', '#26BDFA', '#7561FA', '#DB70FA'],
  amber: ['#D97706', '#F59E0B', '#FCD34D', '#F59E0B'],
  emerald: ['#059669', '#10B981', '#34D399', '#10B981'],
  prism: ['#4285F4', '#A36BE8', '#F05B9E', '#FA9E38', '#34C78A'],
  monochrome: ['#94A3B8', '#E2E8F0', '#CBD5E1', '#94A3B8'],
  colorful: ['#33D170', '#2E94F2', '#AD57F2', '#FA57A3', '#FA9E38'],
  neon: ['#00D6FA', '#4766FF', '#D133FA', '#FA3394'],
  accent: ['var(--primary,#4285F4)', 'color-mix(in srgb,var(--primary,#4285F4) 72%,white)', 'var(--primary,#4285F4)'],
  quota: ['#0D9488', '#10B981', '#34D399', '#34D399', '#10B981', '#0D9488'],
});

export const SIDEBAR_BEAM_MONOCHROME_LIGHT: readonly string[] = Object.freeze([
  '#64748B', '#334155', '#475569', '#64748B',
]);
export const SIDEBAR_BEAM_OASIS_LIGHT: readonly string[] = Object.freeze([
  '#0284C7', '#2563EB', '#6366F1', '#A855F7', '#6366F1', '#2563EB',
]);

export const SIDEBAR_QUOTA_TONE_COLORS: Readonly<Record<QuotaTone, readonly string[]>> = Object.freeze({
  ok: ['#0D9488', '#10B981', '#34D399', '#34D399', '#10B981', '#0D9488'],
  warning: ['#D97706', '#F59E0B', '#FBBF24', '#FBBF24', '#F59E0B', '#D97706'],
  critical: ['#DC2626', '#EF4444', '#F87171', '#F87171', '#EF4444', '#DC2626'],
});

const STYLE_ELEMENT_ID = 'oasis-sidebar-beam-style';

function expandStops(colors: readonly string[]): string[] {
  const list = colors.length > 0 ? colors : SIDEBAR_BEAM_PALETTES.gemini;
  if (list.length === 1) return Array.from({ length: 6 }, () => list[0]);
  return Array.from({ length: 6 }, (_, i) => {
    const pos = (i * (list.length - 1)) / 5;
    const lo = Math.floor(pos);
    const hi = Math.min(list.length - 1, lo + 1);
    const frac = pos - lo;
    if (lo === hi || frac < 0.001) return list[lo];
    if (frac > 0.999) return list[hi];
    const hiPct = Math.round(frac * 100);
    return `color-mix(in srgb,${list[lo]} ${100 - hiPct}%,${list[hi]} ${hiPct}%)`;
  });
}

function formatStopVars(colors: readonly string[]): string {
  return expandStops(colors)
    .map((c, i) => `--oasis-sb-stop-${i}:${c}`)
    .join(';');
}

/**
 * Generates pure-CSS GPU-composited OASIS Orbital Running Beam stylesheet (`0` JS rAF loops).
 * Ready Player One VR visor aesthetic: calm single-arc planetary orbit border, subtle holographic
 * visor scanline sheen, restrained breathing telemetry rail, and soft horizon glow.
 */
export function buildSidebarBeamStylesheet(): string {
  const paletteRules = (Object.entries(SIDEBAR_BEAM_PALETTES) as Array<[BeamPaletteKey, readonly string[]]>)
    .map(([key, colors]) => `html[data-oasis-sb-palette="${key}"] [data-oasis-sb-running="true"]{${formatStopVars(colors)}}`)
    .join('\n');
  const quotaRules = (Object.entries(SIDEBAR_QUOTA_TONE_COLORS) as Array<[QuotaTone, readonly string[]]>)
    .map(
      ([tone, colors]) =>
        `html[data-oasis-sb-palette="quota"][data-oasis-sb-quota-tone="${tone}"] [data-oasis-sb-running="true"]{${formatStopVars(colors)}}`,
    )
    .join('\n');

  const monoLightRule = `html[data-oasis-sb-palette="monochrome"][data-oasis-sb-scheme="light"] [data-oasis-sb-running="true"]:not([data-oasis-sb-state="waiting"]),html[data-oasis-sb-palette="monochrome"]:not(.dark):not([data-oasis-sb-scheme="dark"]):not([data-theme="dark"]):not([data-color-scheme="dark"]) [data-oasis-sb-running="true"]:not([data-oasis-sb-state="waiting"]){${formatStopVars(SIDEBAR_BEAM_MONOCHROME_LIGHT)}}`;
  const oasisLightRule = `html[data-oasis-sb-palette="oasis"][data-oasis-sb-scheme="light"]:not([data-oasis-theme]) [data-oasis-sb-running="true"]:not([data-oasis-sb-state="waiting"]),html[data-oasis-sb-palette="oasis"]:not([data-oasis-theme]):not(.dark):not([data-oasis-sb-scheme="dark"]):not([data-theme="dark"]):not([data-color-scheme="dark"]) [data-oasis-sb-running="true"]:not([data-oasis-sb-state="waiting"]){${formatStopVars(SIDEBAR_BEAM_OASIS_LIGHT)}}`;
  return `${paletteRules}\n${monoLightRule}\n${oasisLightRule}\n${quotaRules}\n${SIDEBAR_BEAM_STATIC_CSS}`;
}

const SIDEBAR_BEAM_STATIC_CSS = `
@keyframes oasis-sb-rot{0%{transform:translate3d(-50%,-50%,0) rotate(0deg)}100%{transform:translate3d(-50%,-50%,0) rotate(360deg)}}
@keyframes oasis-sb-sweep{0%{transform:translate3d(-58%,0,0);opacity:0}14%{opacity:1}86%{opacity:1}100%{transform:translate3d(106%,0,0);opacity:0}}
@keyframes oasis-sb-sheen{0%{transform:translate3d(-170%,0,0) skewX(-20deg);opacity:0}16%{opacity:1}54%{opacity:.85}100%{transform:translate3d(340%,0,0) skewX(-20deg);opacity:0}}
@keyframes oasis-sb-rail{0%,100%{transform:scaleY(.72);opacity:.62}50%{transform:scaleY(1);opacity:1}}
@keyframes oasis-sb-breath{0%,100%{opacity:.46}50%{opacity:1}}
@keyframes oasis-sb-hue{0%{filter:hue-rotate(0deg)}100%{filter:hue-rotate(360deg)}}
@keyframes oasis-sb-p1{0%{transform:translate3d(-36%,-44%,0) scale(.78,.86);opacity:.08}24%{transform:translate3d(-8%,-46%,0) scale(1.2,1.1);opacity:.94}52%{transform:translate3d(26%,-40%,0) scale(.96,.94);opacity:.44}74%{transform:translate3d(12%,42%,0) scale(.76,.85);opacity:.06}100%{transform:translate3d(-36%,-44%,0) scale(.78,.86);opacity:.08}}
@keyframes oasis-sb-p2{0%{transform:translate3d(38%,44%,0) scale(.76,.86);opacity:.07}28%{transform:translate3d(12%,46%,0) scale(1.22,1.12);opacity:.96}58%{transform:translate3d(-28%,42%,0) scale(1.02,.96);opacity:.48}80%{transform:translate3d(-12%,-42%,0) scale(.75,.85);opacity:.06}100%{transform:translate3d(38%,44%,0) scale(.76,.86);opacity:.07}}
@keyframes oasis-sb-p3{0%{transform:translate3d(44%,-26%,0) scale(.78,.88);opacity:.06}22%{transform:translate3d(32%,-44%,0) scale(1.16,1.08);opacity:.92}46%{transform:translate3d(42%,32%,0) scale(.88,.94);opacity:.22}68%{transform:translate3d(-34%,44%,0) scale(1.18,1.1);opacity:.88}88%{transform:translate3d(-44%,-22%,0) scale(.8,.86);opacity:.12}100%{transform:translate3d(44%,-26%,0) scale(.78,.88);opacity:.06}}
[data-oasis-sb-running="true"]{position:relative;isolation:isolate;border-radius:var(--oasis-r-md,10px)}
[data-oasis-sb-running="true"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:linear-gradient(94deg,color-mix(in srgb,var(--oasis-sb-stop-0) 6.5%,transparent) 0%,color-mix(in srgb,var(--oasis-sb-stop-2) 2.4%,transparent) 32%,transparent 62%);box-shadow:none;opacity:.62;will-change:opacity;animation:oasis-sb-breath calc(7.2s / var(--oasis-sb-beam-speed,1)) ease-in-out infinite}
[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"])::before{opacity:0!important;animation:none!important}
html[data-oasis-sb-palette] [data-oasis-sb-running="true"][data-oasis-sb-state="waiting"],[data-oasis-sb-state="waiting"]{--oasis-sb-stop-0:color-mix(in srgb,var(--oasis-waiting-amber,#D97706) 80%,#92400e);--oasis-sb-stop-1:var(--oasis-waiting-amber,#D97706);--oasis-sb-stop-2:color-mix(in srgb,var(--oasis-waiting-amber,#D97706) 62%,var(--oasis-syn-number,#F59E0B));--oasis-sb-stop-3:var(--oasis-waiting-amber,#D97706);--oasis-sb-stop-4:color-mix(in srgb,var(--oasis-waiting-amber,#D97706) 80%,#92400e);--oasis-sb-stop-5:color-mix(in srgb,var(--oasis-waiting-amber,#D97706) 80%,#92400e)}
.oasis-sb-beam-layer{position:absolute;inset:0;border-radius:inherit;pointer-events:none;overflow:hidden;z-index:20}
.oasis-sb-orbit{position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;overflow:hidden;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude;opacity:0}
.oasis-sb-orbit-ring{position:absolute;left:50%;top:50%;width:max(340px,160%);aspect-ratio:1;pointer-events:none;transform:translate3d(-50%,-50%,0);background:conic-gradient(from 0deg,transparent 0%,color-mix(in srgb,var(--oasis-sb-stop-0) 24%,transparent) 10%,color-mix(in srgb,var(--oasis-sb-stop-1) 70%,transparent) 20%,color-mix(in srgb,var(--oasis-sb-stop-2) 86%,transparent) 30%,color-mix(in srgb,var(--oasis-sb-stop-3) 72%,transparent) 40%,color-mix(in srgb,var(--oasis-sb-stop-4) 24%,transparent) 50%,transparent 60%,transparent 100%);animation:none;will-change:auto}
.oasis-sb-sheen-wrap{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;opacity:0}
[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]) .oasis-sb-sheen-wrap{opacity:.025!important}
[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]) .oasis-sb-orbit{opacity:.28}
[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]) .oasis-sb-orbit-ring{animation:oasis-sb-rot calc(11.6s / var(--oasis-sb-beam-speed,1)) linear infinite;will-change:transform}
[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]) .oasis-sb-edge{opacity:.24}
[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]) .oasis-sb-plume{opacity:.03}
[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]) .oasis-sb-sheen{animation:oasis-sb-sheen calc(9.8s / var(--oasis-sb-beam-speed,1)) cubic-bezier(.4,0,.2,1) infinite;will-change:transform,opacity}
[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]) .oasis-sb-slide{animation:oasis-sb-sweep calc(8.4s / var(--oasis-sb-beam-speed,1)) linear infinite;will-change:transform,opacity}
.oasis-sb-sheen{position:absolute;top:-20%;bottom:-20%;left:0;width:38%;pointer-events:none;background:linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--oasis-sb-stop-0) 14%,transparent) 28%,color-mix(in srgb,var(--oasis-sb-stop-3) 48%,var(--oasis-sb-stop-1)) 50%,color-mix(in srgb,var(--oasis-sb-stop-2) 14%,transparent) 72%,transparent 100%);filter:blur(6px);animation:none;will-change:auto}
.dark .oasis-sb-sheen,html[data-oasis-sb-scheme="dark"] .oasis-sb-sheen{mix-blend-mode:screen}
.oasis-sb-rail{position:absolute;left:0;top:24%;bottom:24%;width:2px;border-radius:99px;pointer-events:none;background:linear-gradient(180deg,var(--oasis-sb-stop-0),var(--oasis-sb-stop-2),var(--oasis-sb-stop-3));box-shadow:0 0 7px color-mix(in srgb,var(--oasis-sb-stop-2) 38%,transparent),2px 0 10px color-mix(in srgb,var(--oasis-sb-stop-0) 20%,transparent);transform-origin:center;animation:oasis-sb-rail calc(4.6s / var(--oasis-sb-beam-speed,1)) ease-in-out infinite;will-change:transform,opacity}
html[data-oasis-cards="1"] [data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"]) .oasis-sb-rail{opacity:0!important;animation:none!important}
.oasis-sb-beam-glow{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none}
.oasis-sb-beam-border{position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;overflow:hidden;background:transparent;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.oasis-sb-fade{position:absolute;inset:0;pointer-events:none;-webkit-mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.42) 5%,#000 13%,#000 87%,rgba(0,0,0,.42) 95%,transparent 100%);mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.42) 5%,#000 13%,#000 87%,rgba(0,0,0,.42) 95%,transparent 100%)}
.oasis-sb-slide{position:absolute;inset:0;pointer-events:none;transform:translate3d(22%,0,0);opacity:.78;will-change:auto;animation:none}
.oasis-sb-plume,.oasis-sb-edge{position:absolute;left:0;background:linear-gradient(90deg,transparent 0%,var(--oasis-sb-stop-0) 14%,var(--oasis-sb-stop-1) 34%,var(--oasis-sb-stop-2) 54%,var(--oasis-sb-stop-3) 74%,var(--oasis-sb-stop-4) 90%,transparent 100%)}
.oasis-sb-plume{bottom:-7px;width:60%;min-width:104px;max-width:172px;height:12px;filter:blur(9px);opacity:0}
.oasis-sb-edge{bottom:0;width:60%;min-width:104px;max-width:176px;height:1.4px;filter:blur(.2px);opacity:0}
.oasis-sb-p1,.oasis-sb-p2,.oasis-sb-p3{display:none}
html:is([data-oasis-sb-style="pulse-inner"],[data-oasis-sb-style="pulse-outside"]) [data-oasis-sb-running="true"] .oasis-sb-slide{transform:none;opacity:1;animation:oasis-sb-hue calc(10s / var(--oasis-sb-beam-speed,1)) linear infinite;will-change:filter}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"][data-oasis-sb-state="waiting"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"][data-oasis-sb-state="waiting"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-inner"][data-oasis-sb-palette="accent"] [data-oasis-sb-running="true"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-outside"][data-oasis-sb-palette="accent"] [data-oasis-sb-running="true"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-inner"][data-oasis-sb-palette="quota"] [data-oasis-sb-running="true"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-outside"][data-oasis-sb-palette="quota"] [data-oasis-sb-running="true"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-inner"][data-oasis-sb-palette="monochrome"] [data-oasis-sb-running="true"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-outside"][data-oasis-sb-palette="monochrome"] [data-oasis-sb-running="true"] .oasis-sb-slide{animation:none;filter:none}
html:is([data-oasis-sb-style="pulse-inner"],[data-oasis-sb-style="pulse-outside"]) [data-oasis-sb-running="true"] .oasis-sb-beam-border .oasis-sb-fade{-webkit-mask-image:none;mask-image:none}
html:is([data-oasis-sb-style="pulse-inner"],[data-oasis-sb-style="pulse-outside"]) [data-oasis-sb-running="true"] .oasis-sb-edge{inset:0;width:auto;min-width:0;max-width:none;height:auto;background:none;filter:saturate(1.1) brightness(.92);opacity:.56}
html:is([data-oasis-sb-style="pulse-inner"],[data-oasis-sb-style="pulse-outside"]) [data-oasis-sb-running="true"] :is(.oasis-sb-p1,.oasis-sb-p2,.oasis-sb-p3){display:block;position:absolute;inset:0;pointer-events:none;background:var(--oasis-spot-bg);will-change:transform,opacity}
html:is([data-oasis-sb-style="pulse-inner"],[data-oasis-sb-style="pulse-outside"]) [data-oasis-sb-running="true"] .oasis-sb-p1{--oasis-spot-bg:radial-gradient(ellipse 32% 64% at 50% 50%,var(--oasis-sb-stop-0) 0%,color-mix(in srgb,var(--oasis-sb-stop-1) 46%,transparent) 42%,transparent 74%);animation:oasis-sb-p1 calc(4.1s / var(--oasis-sb-beam-speed,1)) ease-in-out infinite}
html:is([data-oasis-sb-style="pulse-inner"],[data-oasis-sb-style="pulse-outside"]) [data-oasis-sb-running="true"] .oasis-sb-p2{--oasis-spot-bg:radial-gradient(ellipse 34% 64% at 50% 50%,var(--oasis-sb-stop-2) 0%,color-mix(in srgb,var(--oasis-sb-stop-3) 46%,transparent) 42%,transparent 74%);animation:oasis-sb-p2 calc(5.7s / var(--oasis-sb-beam-speed,1)) ease-in-out calc(-1.9s / var(--oasis-sb-beam-speed,1)) infinite}
html:is([data-oasis-sb-style="pulse-inner"],[data-oasis-sb-style="pulse-outside"]) [data-oasis-sb-running="true"] .oasis-sb-p3{--oasis-spot-bg:radial-gradient(ellipse 30% 66% at 50% 50%,var(--oasis-sb-stop-4) 0%,color-mix(in srgb,var(--oasis-sb-stop-5) 46%,transparent) 42%,transparent 74%);animation:oasis-sb-p3 calc(7.3s / var(--oasis-sb-beam-speed,1)) ease-in-out calc(-3.8s / var(--oasis-sb-beam-speed,1)) infinite}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-beam-glow .oasis-sb-fade{-webkit-mask-image:linear-gradient(to bottom,#fff 0%,transparent 10px,transparent calc(100% - 10px),#fff 100%),linear-gradient(to right,#fff 0%,transparent 16px,transparent calc(100% - 16px),#fff 100%);mask-image:linear-gradient(to bottom,#fff 0%,transparent 10px,transparent calc(100% - 10px),#fff 100%),linear-gradient(to right,#fff 0%,transparent 16px,transparent calc(100% - 16px),#fff 100%)}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-plume{inset:0;width:auto;min-width:0;max-width:none;height:auto;background:none;filter:blur(7px) saturate(1.1);opacity:.16}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"]{overflow:visible!important}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-beam-layer{overflow:visible;z-index:auto}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] :is(.oasis-sb-beam-border,.oasis-sb-orbit){z-index:20}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-beam-glow{inset:-4px -3px;padding:4px 3px;border-radius:12px;overflow:visible;z-index:-1;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-plume{inset:4px 3px;width:auto;min-width:0;max-width:none;height:auto;background:none;filter:blur(5px) saturate(1.08);opacity:.24}
@media (prefers-reduced-motion:reduce){[data-oasis-sb-running="true"],[data-oasis-sb-running="true"]::before,.oasis-sb-orbit-ring,.oasis-sb-sheen,.oasis-sb-rail,.oasis-sb-slide,.oasis-sb-p1,.oasis-sb-p2,.oasis-sb-p3{animation:none!important}}
`;

export interface SidebarBeamConfig {
  style: SidebarBeamStyle;
  palette: BeamPaletteKey;
  speedPct: number; // 25..200
  quotaTone?: QuotaTone;
  isDark?: boolean;
}

export class SidebarBeamController {
  private readonly doc: Document;
  private styleEl: HTMLStyleElement | null = null;
  private readonly decoratedRows = new Set<HTMLElement>();
  private lastConfigSig = '';

  constructor(doc: Document = document) {
    this.doc = doc;
  }

  mount(config: SidebarBeamConfig): void {
    if (!this.styleEl || !this.styleEl.isConnected) {
      const css = buildSidebarBeamStylesheet();
      const existing = this.doc.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
      if (existing) {
        if (existing.textContent !== css) existing.textContent = css;
        this.styleEl = existing;
      } else {
        const st = this.doc.createElement('style');
        st.id = STYLE_ELEMENT_ID;
        st.textContent = css;
        (this.doc.head || this.doc.documentElement).appendChild(st);
        this.styleEl = st;
      }
    }
    this.updateConfig(config);
  }

  updateConfig(config: SidebarBeamConfig): void {
    const root = this.doc.documentElement;
    if (!root) return;
    const speed = Math.max(0.25, Math.min(2.0, (config.speedPct || 100) / 100));
    const scheme = typeof config.isDark === 'boolean' ? (config.isDark ? 'dark' : 'light') : '';
    const sig = `${config.style}|${config.palette}|${config.quotaTone ?? ''}|${speed}|${scheme}`;
    if (sig === this.lastConfigSig) return;
    this.lastConfigSig = sig;
    root.setAttribute('data-oasis-sb-style', config.style);
    root.setAttribute('data-oasis-sb-palette', config.palette);
    if (config.quotaTone) root.setAttribute('data-oasis-sb-quota-tone', config.quotaTone);
    else root.removeAttribute('data-oasis-sb-quota-tone');
    if (scheme) root.setAttribute('data-oasis-sb-scheme', scheme);
    else root.removeAttribute('data-oasis-sb-scheme');
    root.style.setProperty('--oasis-sb-beam-speed', String(speed));
  }

  private findDirectBeamLayer(row: HTMLElement): Element | null {
    for (let i = 0; i < row.children.length; i++) {
      const ch = row.children[i];
      if (ch.classList?.contains('oasis-sb-beam-layer') || ch.getAttribute?.('class') === 'oasis-sb-beam-layer') return ch;
    }
    return null;
  }

  pruneDisconnected(): void {
    for (const row of Array.from(this.decoratedRows)) {
      if (!row.isConnected) this.undecorateRow(row);
    }
  }

  reconcile(activeRows: ReadonlyMap<HTMLElement, 'running' | 'waiting'>): void {
    for (const row of Array.from(this.decoratedRows)) {
      if (!activeRows.has(row)) this.undecorateRow(row);
    }
    for (const [row, state] of activeRows) {
      this.decorateRow(row, state);
    }
  }

  decorateRow(row: HTMLElement, state: 'running' | 'waiting' | 'idle'): void {
    if (state === 'idle') {
      this.undecorateRow(row);
      return;
    }
    if (row.getAttribute('data-oasis-sb-running') !== 'true') row.setAttribute('data-oasis-sb-running', 'true');
    if (row.getAttribute('data-oasis-sb-state') !== state) row.setAttribute('data-oasis-sb-state', state);
    const existing = this.findDirectBeamLayer(row);
    if (!existing || !existing.querySelector('.oasis-sb-orbit-ring')) {
      existing?.remove();
      row.appendChild(this.createBeamLayer());
    }
    this.decoratedRows.add(row);
  }

  undecorateRow(row: HTMLElement): void {
    row.removeAttribute('data-oasis-sb-running');
    row.removeAttribute('data-oasis-sb-state');
    const layer = this.findDirectBeamLayer(row);
    layer?.remove();
    this.decoratedRows.delete(row);
  }

  dispose(): void {
    for (const row of Array.from(this.decoratedRows)) {
      this.undecorateRow(row);
    }
    this.decoratedRows.clear();
    this.lastConfigSig = '';
    const root = this.doc.documentElement;
    root?.removeAttribute('data-oasis-sb-style');
    root?.removeAttribute('data-oasis-sb-palette');
    root?.removeAttribute('data-oasis-sb-quota-tone');
    root?.removeAttribute('data-oasis-sb-scheme');
    root?.style.removeProperty('--oasis-sb-beam-speed');
    this.styleEl?.remove();
    this.styleEl = null;
  }

  private createBeamLayer(): HTMLDivElement {
    const layer = this.doc.createElement('div');
    layer.className = 'oasis-sb-beam-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('data-oasis-root', 'sidebar-beam-layer');

    const sheenWrap = this.doc.createElement('div');
    sheenWrap.className = 'oasis-sb-sheen-wrap';
    const sheen = this.doc.createElement('div');
    sheen.className = 'oasis-sb-sheen';
    sheenWrap.appendChild(sheen);
    layer.appendChild(sheenWrap);

    const rail = this.doc.createElement('div');
    rail.className = 'oasis-sb-rail';
    layer.appendChild(rail);

    const orbit = this.doc.createElement('div');
    orbit.className = 'oasis-sb-orbit';
    const ring = this.doc.createElement('div');
    ring.className = 'oasis-sb-orbit-ring';
    orbit.appendChild(ring);
    layer.appendChild(orbit);

    for (const [wrapCls, innerCls] of [
      ['oasis-sb-beam-glow', 'oasis-sb-plume'],
      ['oasis-sb-beam-border', 'oasis-sb-edge'],
    ] as const) {
      const wrap = this.doc.createElement('div');
      wrap.className = wrapCls;
      const fade = this.doc.createElement('div');
      fade.className = 'oasis-sb-fade';
      const slide = this.doc.createElement('div');
      slide.className = 'oasis-sb-slide';
      const inner = this.doc.createElement('div');
      inner.className = innerCls;
      for (const spot of ['oasis-sb-p1', 'oasis-sb-p2', 'oasis-sb-p3']) {
        const p = this.doc.createElement('span');
        p.className = spot;
        inner.appendChild(p);
      }
      slide.appendChild(inner);
      fade.appendChild(slide);
      wrap.appendChild(fade);
      layer.appendChild(wrap);
    }
    return layer;
  }
}
