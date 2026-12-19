import type { BeamPaletteKey, QuotaTone, SidebarBeamStyle } from './types.js';

export const SIDEBAR_BEAM_PALETTES: Readonly<Record<BeamPaletteKey, readonly string[]>> = Object.freeze({
  oasis: ['#3DB894', '#52CCBD', '#709EEB', '#3DB894'],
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
 * Generates pure-CSS GPU-composited Sidebar Running Beam stylesheet (`0` JS rAF loops).
 * Supports `sweep`, `pulse-inner`, `pulse-outside`, 6 palettes, and amber `waiting` override.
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

  return `
${paletteRules}
${quotaRules}
@keyframes oasis-sb-sweep{0%{transform:translate3d(-56%,0,0);opacity:0}10%{opacity:1}90%{opacity:1}100%{transform:translate3d(104%,0,0);opacity:0}}
@keyframes oasis-sb-hue{0%{filter:hue-rotate(0deg)}100%{filter:hue-rotate(360deg)}}
@keyframes oasis-sb-p1{0%{transform:translate3d(-36%,-44%,0) scale(.78,.86);opacity:.08}24%{transform:translate3d(-8%,-46%,0) scale(1.2,1.1);opacity:.94}52%{transform:translate3d(26%,-40%,0) scale(.96,.94);opacity:.44}74%{transform:translate3d(12%,42%,0) scale(.76,.85);opacity:.06}100%{transform:translate3d(-36%,-44%,0) scale(.78,.86);opacity:.08}}
@keyframes oasis-sb-p2{0%{transform:translate3d(38%,44%,0) scale(.76,.86);opacity:.07}28%{transform:translate3d(12%,46%,0) scale(1.22,1.12);opacity:.96}58%{transform:translate3d(-28%,42%,0) scale(1.02,.96);opacity:.48}80%{transform:translate3d(-12%,-42%,0) scale(.75,.85);opacity:.06}100%{transform:translate3d(38%,44%,0) scale(.76,.86);opacity:.07}}
@keyframes oasis-sb-p3{0%{transform:translate3d(44%,-26%,0) scale(.78,.88);opacity:.06}22%{transform:translate3d(32%,-44%,0) scale(1.16,1.08);opacity:.92}46%{transform:translate3d(42%,32%,0) scale(.88,.94);opacity:.22}68%{transform:translate3d(-34%,44%,0) scale(1.18,1.1);opacity:.88}88%{transform:translate3d(-44%,-22%,0) scale(.8,.86);opacity:.12}100%{transform:translate3d(44%,-26%,0) scale(.78,.88);opacity:.06}}
[data-oasis-sb-running="true"]{position:relative;isolation:isolate;border-radius:8px}
html[data-oasis-sb-palette] [data-oasis-sb-running="true"][data-oasis-sb-state="waiting"],[data-oasis-sb-state="waiting"]{--oasis-sb-stop-0:#D97706;--oasis-sb-stop-1:#F59E0B;--oasis-sb-stop-2:#FCD34D;--oasis-sb-stop-3:#FCD34D;--oasis-sb-stop-4:#F59E0B;--oasis-sb-stop-5:#D97706}
.oasis-sb-beam-layer{position:absolute;inset:0;border-radius:inherit;pointer-events:none;overflow:hidden;z-index:20}
.oasis-sb-beam-glow{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none}
.oasis-sb-beam-border{position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;overflow:hidden;background:transparent;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.oasis-sb-fade{position:absolute;inset:0;pointer-events:none;-webkit-mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.42) 5%,#000 13%,#000 87%,rgba(0,0,0,.42) 95%,transparent 100%);mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.42) 5%,#000 13%,#000 87%,rgba(0,0,0,.42) 95%,transparent 100%)}
.oasis-sb-slide{position:absolute;inset:0;pointer-events:none;transform:translate3d(22%,0,0);opacity:.88;will-change:transform,opacity;animation:oasis-sb-sweep calc(2.8s / var(--oasis-sb-beam-speed,1)) linear infinite}
.oasis-sb-plume,.oasis-sb-edge{position:absolute;left:0;background:linear-gradient(90deg,transparent 0%,var(--oasis-sb-stop-0) 12%,var(--oasis-sb-stop-1) 28%,var(--oasis-sb-stop-2) 44%,var(--oasis-sb-stop-3) 60%,var(--oasis-sb-stop-4) 76%,var(--oasis-sb-stop-5) 88%,transparent 100%)}
.oasis-sb-plume{bottom:-9px;width:52%;min-width:96px;max-width:152px;height:18px;filter:blur(9px);opacity:.32}
.oasis-sb-edge{bottom:-1.5px;width:56%;min-width:104px;max-width:160px;height:4px;filter:blur(.45px);opacity:.92}
.dark .oasis-sb-plume{opacity:.48}
.dark .oasis-sb-edge{opacity:.98}
.oasis-sb-p1,.oasis-sb-p2,.oasis-sb-p3{display:none}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-slide{transform:none;opacity:1;animation:oasis-sb-hue calc(10s / var(--oasis-sb-beam-speed,1)) linear infinite;will-change:filter}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"][data-oasis-sb-state="waiting"] .oasis-sb-slide,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"][data-oasis-sb-state="waiting"] .oasis-sb-slide,html[data-oasis-sb-palette="accent"] [data-oasis-sb-running="true"] .oasis-sb-slide,html[data-oasis-sb-palette="quota"] [data-oasis-sb-running="true"] .oasis-sb-slide{animation:none;filter:none}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-beam-border .oasis-sb-fade,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-beam-border .oasis-sb-fade{-webkit-mask-image:none;mask-image:none}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-edge,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-edge{inset:0;width:auto;min-width:0;max-width:none;height:auto;background:none;filter:saturate(1.35) brightness(.95);opacity:.96}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-p1,html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-p2,html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-p3,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-p1,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-p2,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-p3{display:block;position:absolute;inset:0;pointer-events:none;background:var(--oasis-spot-bg);will-change:transform,opacity}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-p1,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-p1{--oasis-spot-bg:radial-gradient(ellipse 32% 64% at 50% 50%,var(--oasis-sb-stop-0) 0%,color-mix(in srgb,var(--oasis-sb-stop-1) 46%,transparent) 42%,transparent 74%);animation:oasis-sb-p1 calc(4.1s / var(--oasis-sb-beam-speed,1)) ease-in-out infinite}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-p2,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-p2{--oasis-spot-bg:radial-gradient(ellipse 34% 64% at 50% 50%,var(--oasis-sb-stop-2) 0%,color-mix(in srgb,var(--oasis-sb-stop-3) 46%,transparent) 42%,transparent 74%);animation:oasis-sb-p2 calc(5.7s / var(--oasis-sb-beam-speed,1)) ease-in-out calc(-1.9s / var(--oasis-sb-beam-speed,1)) infinite}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-p3,html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-p3{--oasis-spot-bg:radial-gradient(ellipse 30% 66% at 50% 50%,var(--oasis-sb-stop-4) 0%,color-mix(in srgb,var(--oasis-sb-stop-5) 46%,transparent) 42%,transparent 74%);animation:oasis-sb-p3 calc(7.3s / var(--oasis-sb-beam-speed,1)) ease-in-out calc(-3.8s / var(--oasis-sb-beam-speed,1)) infinite}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-beam-glow .oasis-sb-fade{-webkit-mask-image:linear-gradient(to bottom,#fff 0%,transparent 10px,transparent calc(100% - 10px),#fff 100%),linear-gradient(to right,#fff 0%,transparent 16px,transparent calc(100% - 16px),#fff 100%);mask-image:linear-gradient(to bottom,#fff 0%,transparent 10px,transparent calc(100% - 10px),#fff 100%),linear-gradient(to right,#fff 0%,transparent 16px,transparent calc(100% - 16px),#fff 100%)}
html[data-oasis-sb-style="pulse-inner"] [data-oasis-sb-running="true"] .oasis-sb-plume{inset:0;width:auto;min-width:0;max-width:none;height:auto;background:none;filter:blur(7px) saturate(1.3);opacity:.32}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"]{overflow:visible!important}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-beam-layer{overflow:visible;z-index:auto}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-beam-border{z-index:20}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-beam-glow{inset:-4px -3px;padding:4px 3px;border-radius:11px / 12px;overflow:visible;z-index:-1;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude}
html[data-oasis-sb-style="pulse-outside"] [data-oasis-sb-running="true"] .oasis-sb-plume{inset:4px 3px;width:auto;min-width:0;max-width:none;height:auto;background:none;filter:blur(5px) saturate(1.25);opacity:.48}
@media (prefers-reduced-motion:reduce){.oasis-sb-slide,.oasis-sb-p1,.oasis-sb-p2,.oasis-sb-p3{animation:none!important}}
`;
}

export interface SidebarBeamConfig {
  style: SidebarBeamStyle;
  palette: BeamPaletteKey;
  speedPct: number; // 25..200
  quotaTone?: QuotaTone;
}

export class SidebarBeamController {
  private readonly doc: Document;
  private styleEl: HTMLStyleElement | null = null;
  private readonly decoratedRows = new Set<HTMLElement>();

  constructor(doc: Document = document) {
    this.doc = doc;
  }

  mount(config: SidebarBeamConfig): void {
    if (!this.styleEl) {
      const existing = this.doc.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
      if (existing) {
        this.styleEl = existing;
      } else {
        const st = this.doc.createElement('style');
        st.id = STYLE_ELEMENT_ID;
        st.textContent = buildSidebarBeamStylesheet();
        (this.doc.head || this.doc.documentElement).appendChild(st);
        this.styleEl = st;
      }
    }
    this.updateConfig(config);
  }

  updateConfig(config: SidebarBeamConfig): void {
    const root = this.doc.documentElement;
    if (!root) return;
    root.setAttribute('data-oasis-sb-style', config.style);
    root.setAttribute('data-oasis-sb-palette', config.palette);
    if (config.quotaTone) root.setAttribute('data-oasis-sb-quota-tone', config.quotaTone);
    else root.removeAttribute('data-oasis-sb-quota-tone');
    const speed = Math.max(0.25, Math.min(2.0, (config.speedPct || 100) / 100));
    root.style.setProperty('--oasis-sb-beam-speed', String(speed));
  }

  decorateRow(row: HTMLElement, state: 'running' | 'waiting' | 'idle'): void {
    if (state === 'idle') {
      this.undecorateRow(row);
      return;
    }
    row.setAttribute('data-oasis-sb-running', 'true');
    row.setAttribute('data-oasis-sb-state', state);
    if (!row.querySelector('.oasis-sb-beam-layer')) {
      row.appendChild(this.createBeamLayer());
    }
    this.decoratedRows.add(row);
  }

  undecorateRow(row: HTMLElement): void {
    row.removeAttribute('data-oasis-sb-running');
    row.removeAttribute('data-oasis-sb-state');
    const layer = row.querySelector('.oasis-sb-beam-layer');
    layer?.remove();
    this.decoratedRows.delete(row);
  }

  dispose(): void {
    for (const row of Array.from(this.decoratedRows)) {
      this.undecorateRow(row);
    }
    this.decoratedRows.clear();
    const root = this.doc.documentElement;
    root?.removeAttribute('data-oasis-sb-style');
    root?.removeAttribute('data-oasis-sb-palette');
    root?.removeAttribute('data-oasis-sb-quota-tone');
    root?.style.removeProperty('--oasis-sb-beam-speed');
    this.styleEl?.remove();
    this.styleEl = null;
  }

  private createBeamLayer(): HTMLDivElement {
    const layer = this.doc.createElement('div');
    layer.className = 'oasis-sb-beam-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('data-oasis-root', 'sidebar-beam-layer');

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
