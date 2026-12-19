const SVG_NS = 'http://www.w3.org/2000/svg';

export interface RoundedRectGeom {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

export interface PerimeterRingStops {
  c1: string;
  c2: string;
  comet: string;
  glow: string;
  track: string;
  tick: string;
}

/**
 * Exact analytic clockwise point on SVG `<rect x y width height rx ry>`
 * starting from `(x + r, y)` at `0%` and wrapping cleanly to `100%`.
 */
export function pointOnRoundedRect(g: RoundedRectGeom, pct: number): { x: number; y: number } {
  const { x, y, w, h } = g;
  const r = Math.max(0, Math.min(g.r, w / 2, h / 2));
  const topLen = Math.max(0, w - 2 * r);
  const sideLen = Math.max(0, h - 2 * r);
  const arcLen = 0.5 * Math.PI * r;
  const total = 2 * topLen + 2 * sideLen + 4 * arcLen;
  if (total <= 1) return { x, y };

  let d = Math.max(0, Math.min(1, pct / 100)) * total;

  if (d <= topLen) return { x: x + r + d, y };
  d -= topLen;
  if (d <= arcLen) {
    const a = -0.5 * Math.PI + (d / Math.max(0.001, arcLen)) * 0.5 * Math.PI;
    return { x: x + w - r + r * Math.cos(a), y: y + r + r * Math.sin(a) };
  }
  d -= arcLen;
  if (d <= sideLen) return { x: x + w, y: y + r + d };
  d -= sideLen;
  if (d <= arcLen) {
    const a = (d / Math.max(0.001, arcLen)) * 0.5 * Math.PI;
    return { x: x + w - r + r * Math.cos(a), y: y + h - r + r * Math.sin(a) };
  }
  d -= arcLen;
  if (d <= topLen) return { x: x + w - r - d, y: y + h };
  d -= topLen;
  if (d <= arcLen) {
    const a = 0.5 * Math.PI + (d / Math.max(0.001, arcLen)) * 0.5 * Math.PI;
    return { x: x + r + r * Math.cos(a), y: y + h - r + r * Math.sin(a) };
  }
  d -= arcLen;
  if (d <= sideLen) return { x, y: y + h - r - d };
  d -= sideLen;
  const a = Math.PI + Math.min(1, d / Math.max(0.001, arcLen)) * 0.5 * Math.PI;
  return { x: x + r + r * Math.cos(a), y: y + r + r * Math.sin(a) };
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHexStr(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${cl(r)}${cl(g)}${cl(b)}`;
}

function stopsFromAccentHex(accentHex: string, isDark: boolean): PerimeterRingStops | null {
  const rgb = parseHexRgb(accentHex);
  if (!rgb) return null;
  const [r, g, b] = rgb;
  const lift = isDark ? 42 : 26;
  const c2 = rgbToHexStr(r + (255 - r) * (lift / 255), g + (255 - g) * (lift / 255), b + (255 - b) * (lift / 255));
  return {
    c1: accentHex,
    c2,
    comet: accentHex,
    glow: `rgba(${r},${g},${b},${isDark ? 0.34 : 0.24})`,
    track: isDark ? 'rgba(245,238,225,0.11)' : 'rgba(42,32,20,0.10)',
    tick: isDark ? 'rgba(227,170,75,0.72)' : 'rgba(180,83,9,0.68)',
  };
}

export function resolvePerimeterStops(
  themeSlug: string,
  isDark: boolean,
  pct: number,
  accentHex?: string,
): PerimeterRingStops {
  const warn = pct >= 80;
  if (!warn && accentHex) {
    const derived = stopsFromAccentHex(accentHex, isDark);
    if (derived) return derived;
  }
  if (themeSlug === 'moss') {
    return warn
      ? { c1: '#D49434', c2: '#ECC06B', comet: '#E5AE4E', glow: 'rgba(229,174,78,0.38)', track: 'rgba(190,232,206,0.14)', tick: 'rgba(229,174,78,0.78)' }
      : { c1: '#3D8B66', c2: '#74C69D', comet: '#64BE92', glow: 'rgba(82,196,140,0.34)', track: 'rgba(190,232,206,0.14)', tick: 'rgba(229,174,78,0.72)' };
  }
  if (themeSlug === 'alabaster') {
    return warn
      ? { c1: '#B34E30', c2: '#D16B4A', comet: '#BA5334', glow: 'rgba(179,78,48,0.32)', track: 'rgba(78,56,30,0.12)', tick: 'rgba(179,78,48,0.75)' }
      : { c1: '#8A5E34', c2: '#C28E58', comet: '#98693C', glow: 'rgba(138,94,52,0.24)', track: 'rgba(78,56,30,0.12)', tick: 'rgba(179,78,48,0.68)' };
  }
  if (themeSlug === 'vesper') {
    return warn
      ? { c1: '#D69532', c2: '#ECB962', comet: '#E3AA4B', glow: 'rgba(227,170,75,0.38)', track: 'rgba(216,226,245,0.14)', tick: 'rgba(227,170,75,0.78)' }
      : { c1: '#5282D4', c2: '#8AB4F8', comet: '#73A0EE', glow: 'rgba(82,130,212,0.34)', track: 'rgba(216,226,245,0.14)', tick: 'rgba(227,170,75,0.72)' };
  }
  if (themeSlug === 'spacewalk') {
    return warn
      ? { c1: '#D69532', c2: '#ECB962', comet: '#E3AA4B', glow: 'rgba(227,170,75,0.38)', track: 'rgba(164,232,244,0.14)', tick: 'rgba(227,170,75,0.78)' }
      : { c1: '#00BAC9', c2: '#66E8F4', comet: '#00D8E8', glow: 'rgba(0,186,201,0.38)', track: 'rgba(164,232,244,0.14)', tick: 'rgba(227,170,75,0.72)' };
  }
  if (themeSlug === 'cyberpunk') {
    return warn
      ? { c1: '#E59C32', c2: '#FFD166', comet: '#F2B138', glow: 'rgba(242,177,56,0.40)', track: 'rgba(0,240,255,0.14)', tick: 'rgba(255,42,133,0.82)' }
      : { c1: '#FF2A85', c2: '#00F0FF', comet: '#FF459A', glow: 'rgba(255,42,133,0.40)', track: 'rgba(0,240,255,0.14)', tick: 'rgba(0,240,255,0.74)' };
  }
  if (!isDark) {
    return warn
      ? { c1: '#B45309', c2: '#D97706', comet: '#B45309', glow: 'rgba(180,83,9,0.28)', track: 'rgba(42,32,20,0.10)', tick: 'rgba(180,83,9,0.72)' }
      : { c1: '#2D7A5F', c2: '#4BA384', comet: '#2D7A5F', glow: 'rgba(45,122,95,0.22)', track: 'rgba(42,32,20,0.10)', tick: 'rgba(180,83,9,0.64)' };
  }
  return warn
    ? { c1: '#D69532', c2: '#ECB962', comet: '#E3AA4B', glow: 'rgba(227,170,75,0.38)', track: 'rgba(245,238,225,0.11)', tick: 'rgba(227,170,75,0.78)' }
    : { c1: '#52B788', c2: '#74C69D', comet: '#64BE92', glow: 'rgba(82,183,136,0.30)', track: 'rgba(245,238,225,0.11)', tick: 'rgba(227,170,75,0.70)' };
}

export const PERIMETER_RING_CSS = `
.oasis-pr-wrap{position:relative;width:100%;height:100%;pointer-events:none;overflow:visible;user-select:none}
.oasis-pr-svg{display:block;width:100%;height:100%;overflow:visible}
.oasis-pr-track{fill:none;stroke:var(--oasis-ring-track,rgba(136,136,136,.12));stroke-width:1.25;transition:stroke .22s ease,stroke-width .22s ease}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-track{stroke-width:1.9}
.oasis-pr-tick80{fill:none;stroke:var(--oasis-tick80,rgba(196,120,36,.68));stroke-width:2.2;stroke-linecap:round;transition:stroke-width .2s ease}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-tick80{stroke-width:3.4}
.oasis-pr-prog{fill:none;stroke-width:1.4;opacity:.65;stroke-linecap:round;filter:drop-shadow(0 0 2px var(--oasis-ring-glow,rgba(45,122,95,.24)));transition:stroke-dashoffset .72s cubic-bezier(.22,1,.36,1),stroke-width .22s ease,opacity .22s ease,filter .25s ease}
.oasis-pr-wrap[data-piano="1"] .oasis-pr-prog{opacity:.42}
.oasis-pr-wrap[data-warn="1"] .oasis-pr-prog{stroke-width:2.2;opacity:1;filter:drop-shadow(0 0 4px rgba(217,119,6,.40))}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-prog{stroke-width:2.6;opacity:1;filter:drop-shadow(0 0 6px var(--oasis-ring-glow,rgba(45,122,95,.48)))}
.oasis-pr-comet-halo{fill:var(--oasis-comet,#2D7A5F);opacity:0;transition:cx .72s cubic-bezier(.22,1,.36,1),cy .72s cubic-bezier(.22,1,.36,1),opacity .22s ease}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-comet-halo{opacity:.44}
.oasis-pr-comet{fill:var(--oasis-comet,#2D7A5F);opacity:.72;transition:cx .72s cubic-bezier(.22,1,.36,1),cy .72s cubic-bezier(.22,1,.36,1),opacity .22s ease}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-comet,.oasis-pr-wrap[data-warn="1"] .oasis-pr-comet{opacity:1}
.oasis-pr-comet-core{fill:#fff;transition:cx .72s cubic-bezier(.22,1,.36,1),cy .72s cubic-bezier(.22,1,.36,1)}
.oasis-pr-spotbadge{position:absolute;right:14px;bottom:40px;padding:3px 9.5px;border-radius:999px;font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;background:var(--oasis-glass-bg,var(--popover,#222));color:var(--oasis-fg,var(--foreground,#fff));border:1px solid var(--oasis-comet,#2D7A5F);box-shadow:0 4px 14px -3px rgba(0,0,0,.28);opacity:0;transform:translateY(3px);transition:opacity .18s ease,transform .18s ease}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-spotbadge{opacity:1;transform:translateY(0)}
.oasis-pr-wrap[data-resizing="1"] .oasis-pr-prog,.oasis-pr-wrap[data-resizing="1"] .oasis-pr-comet,.oasis-pr-wrap[data-resizing="1"] .oasis-pr-comet-halo,.oasis-pr-wrap[data-resizing="1"] .oasis-pr-comet-core{transition:none!important}
@media (prefers-reduced-motion:reduce){.oasis-pr-track,.oasis-pr-tick80,.oasis-pr-prog,.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core,.oasis-pr-spotbadge{transition:none!important}}
`;

export interface PerimeterRingRenderState {
  pct: number;
  usedLabel?: string;
  limitLabel?: string;
  themeSlug: string;
  isDark: boolean;
  accentHex?: string;
  pianoActive?: boolean;
  spotlight?: boolean;
}

/**
 * Pure SVG DOM Perimeter Context Ring (`0 fps` at rest, pure DOM nodes).
 */
export class PerimeterRingController {
  readonly element: HTMLDivElement;
  private readonly gradId: string;
  private readonly stop1: SVGStopElement;
  private readonly stop2: SVGStopElement;
  private readonly rects: SVGRectElement[];
  private readonly progRect: SVGRectElement;
  private readonly halo: SVGCircleElement;
  private readonly dot: SVGCircleElement;
  private readonly core: SVGCircleElement;
  private readonly badge: HTMLDivElement;
  private geom: RoundedRectGeom = { x: 1, y: 1, w: 598, h: 94, r: 16 };
  private lastPct = 0;
  private resizeClearTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(doc: Document = document, idSuffix = 'main') {
    this.gradId = `oasis-pr-grad-${idSuffix}`;
    this.element = doc.createElement('div');
    this.element.className = 'oasis-pr-wrap';

    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'oasis-pr-svg');
    svg.setAttribute('aria-hidden', 'true');

    const defs = doc.createElementNS(SVG_NS, 'defs');
    const grad = doc.createElementNS(SVG_NS, 'linearGradient');
    grad.setAttribute('id', this.gradId);
    grad.setAttribute('x1', '0%');
    grad.setAttribute('y1', '0%');
    grad.setAttribute('x2', '100%');
    grad.setAttribute('y2', '100%');
    this.stop1 = doc.createElementNS(SVG_NS, 'stop');
    this.stop1.setAttribute('offset', '0%');
    this.stop2 = doc.createElementNS(SVG_NS, 'stop');
    this.stop2.setAttribute('offset', '100%');
    grad.appendChild(this.stop1);
    grad.appendChild(this.stop2);
    defs.appendChild(grad);
    svg.appendChild(defs);

    const track = doc.createElementNS(SVG_NS, 'rect');
    track.setAttribute('class', 'oasis-pr-track');
    track.setAttribute('pathLength', '100');

    const tick80 = doc.createElementNS(SVG_NS, 'rect');
    tick80.setAttribute('class', 'oasis-pr-tick80');
    tick80.setAttribute('pathLength', '100');
    tick80.setAttribute('stroke-dasharray', '0.7 99.3');
    tick80.setAttribute('stroke-dashoffset', '-79.65');

    this.progRect = doc.createElementNS(SVG_NS, 'rect');
    this.progRect.setAttribute('class', 'oasis-pr-prog');
    this.progRect.setAttribute('pathLength', '100');
    this.progRect.setAttribute('stroke-dasharray', '100');
    this.progRect.setAttribute('stroke-dashoffset', '100');
    this.progRect.style.stroke = `url(#${this.gradId})`;

    this.rects = [track, tick80, this.progRect];
    for (const r of this.rects) svg.appendChild(r);

    this.halo = doc.createElementNS(SVG_NS, 'circle');
    this.halo.setAttribute('class', 'oasis-pr-comet-halo');
    this.halo.setAttribute('r', '6.4');

    this.dot = doc.createElementNS(SVG_NS, 'circle');
    this.dot.setAttribute('class', 'oasis-pr-comet');
    this.dot.setAttribute('r', '3.25');

    this.core = doc.createElementNS(SVG_NS, 'circle');
    this.core.setAttribute('class', 'oasis-pr-comet-core');
    this.core.setAttribute('r', '1.35');

    svg.appendChild(this.halo);
    svg.appendChild(this.dot);
    svg.appendChild(this.core);

    this.badge = doc.createElement('div');
    this.badge.className = 'oasis-pr-spotbadge';

    this.element.appendChild(svg);
    this.element.appendChild(this.badge);
  }

  resize(width: number, height: number, borderRadius: number, suppressTransition = true): void {
    const inset = 1.0;
    const rw = Math.max(10, width - inset * 2);
    const rh = Math.max(10, height - inset * 2);
    const rr = Math.min(Math.max(4, borderRadius), rh / 2);
    const changed = Math.abs(rw - this.geom.w) > 0.5 || Math.abs(rh - this.geom.h) > 0.5 || Math.abs(rr - this.geom.r) > 0.5;
    if (changed && suppressTransition) {
      this.element.setAttribute('data-resizing', '1');
      if (this.resizeClearTimer !== null) clearTimeout(this.resizeClearTimer);
      this.resizeClearTimer = setTimeout(() => {
        this.resizeClearTimer = null;
        this.element.removeAttribute('data-resizing');
      }, 64);
    }
    this.geom = { x: inset, y: inset, w: rw, h: rh, r: rr };
    for (const rect of this.rects) {
      rect.setAttribute('x', String(inset));
      rect.setAttribute('y', String(inset));
      rect.setAttribute('width', String(rw));
      rect.setAttribute('height', String(rh));
      rect.setAttribute('rx', String(rr));
      rect.setAttribute('ry', String(rr));
    }
    this.syncComet(this.lastPct <= 0 ? 0 : Math.max(1.5, this.lastPct));
  }

  dispose(): void {
    if (this.resizeClearTimer !== null) {
      clearTimeout(this.resizeClearTimer);
      this.resizeClearTimer = null;
    }
    this.element.remove();
  }

  setSpotlight(active: boolean): void {
    this.element.setAttribute('data-spotlight', active ? '1' : '0');
  }

  update(state: PerimeterRingRenderState): void {
    const pct = Math.max(0, Math.min(100, Number(state.pct) || 0));
    this.lastPct = pct;
    const warn = pct >= 80;
    const stops = resolvePerimeterStops(state.themeSlug, state.isDark, pct, state.accentHex);

    this.stop1.setAttribute('stop-color', stops.c1);
    this.stop2.setAttribute('stop-color', stops.c2);
    this.element.style.setProperty('--oasis-ring-glow', stops.glow);
    this.element.style.setProperty('--oasis-comet', stops.comet);
    this.element.style.setProperty('--oasis-ring-track', stops.track);
    this.element.style.setProperty('--oasis-tick80', stops.tick);
    this.element.setAttribute('data-warn', warn ? '1' : '0');
    this.element.setAttribute('data-piano', state.pianoActive ? '1' : '0');
    this.element.setAttribute('data-pct', String(Math.round(pct)));
    if (state.spotlight !== undefined) this.setSpotlight(state.spotlight);

    const visPct = pct <= 0 ? 0 : Math.max(1.5, pct);
    this.progRect.setAttribute('stroke-dashoffset', Math.max(0, Math.min(100, 100 - visPct)).toFixed(2));
    this.syncComet(visPct);

    const used = state.usedLabel || '0';
    const limit = state.limitLabel || '512K';
    this.badge.textContent = `Context ${Math.round(pct)}% (${used} / ${limit}) · 80% threshold`;
  }

  private syncComet(visPct: number): void {
    if (visPct <= 0.1) {
      this.halo.setAttribute('opacity', '0');
      this.dot.setAttribute('opacity', '0');
      this.core.setAttribute('opacity', '0');
      return;
    }
    const pt = pointOnRoundedRect(this.geom, visPct);
    const cx = pt.x.toFixed(2);
    const cy = pt.y.toFixed(2);
    this.halo.removeAttribute('opacity');
    this.dot.setAttribute('opacity', '1');
    this.core.setAttribute('opacity', '1');
    this.halo.setAttribute('cx', cx);
    this.halo.setAttribute('cy', cy);
    this.dot.setAttribute('cx', cx);
    this.dot.setAttribute('cy', cy);
    this.core.setAttribute('cx', cx);
    this.core.setAttribute('cy', cy);
  }
}
