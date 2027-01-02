const SVG_NS = 'http://www.w3.org/2000/svg';
export const PERIMETER_TYPING_IDLE_MS = 1400;
export interface RoundedRectGeom { x: number; y: number; w: number; h: number; r: number; }
export type PerimeterRingMood = 'idle' | 'typing' | 'working' | 'waiting' | 'complete';
export interface PerimeterRingStops { c1: string; c2: string; c3: string; c4: string; sheen: string; comet: string; cometCore: string; glow: string; track: string; tick: string; }

function edgeGlintPct(g: RoundedRectGeom, xRatio: number, bottom: boolean): number {
  const xr = Math.max(0.05, Math.min(0.95, Number.isFinite(xRatio) ? xRatio : 0.5));
  const r = Math.max(0, Math.min(g.r, g.w / 2, g.h / 2));
  const topLen = Math.max(0, g.w - 2 * r), sideLen = Math.max(0, g.h - 2 * r), arcLen = 0.5 * Math.PI * r;
  const total = 2 * topLen + 2 * sideLen + 4 * arcLen;
  if (total <= 1 || topLen <= 0) return bottom ? 55 : 5;
  return (bottom ? (topLen + 2 * arcLen + sideLen + (1 - xr) * topLen) / total : (xr * topLen) / total) * 100;
}
/** Analytical top- or bottom-edge perimeter percentage for a horizontal ratio `xRatio`. */
export const computeTopEdgeGlintPct = (g: RoundedRectGeom, xRatio: number): number => edgeGlintPct(g, xRatio, false);
export const computeBottomEdgeGlintPct = (g: RoundedRectGeom, xRatio: number): number => edgeGlintPct(g, xRatio, true);

/**
 * Exact analytic clockwise point on SVG `<rect x y width height rx ry>`
 * starting from `(x + r, y)` at `0%` and wrapping cleanly to `100%`.
 */
export function pointOnRoundedRect(g: RoundedRectGeom, pct: number): { x: number; y: number } {
  const { x, y, w, h } = g;
  const r = Math.max(0, Math.min(g.r, w / 2, h / 2));
  const topLen = Math.max(0, w - 2 * r), sideLen = Math.max(0, h - 2 * r), arcLen = 0.5 * Math.PI * r;
  const total = 2 * topLen + 2 * sideLen + 4 * arcLen;
  if (total <= 1) return { x, y };

  let d = Math.max(0, Math.min(1, pct / 100)) * total;
  if (d <= topLen) return { x: x + r + d, y };
  d -= topLen;
  if (d <= arcLen) { const a = -0.5 * Math.PI + (d / Math.max(0.001, arcLen)) * 0.5 * Math.PI; return { x: x + w - r + r * Math.cos(a), y: y + r + r * Math.sin(a) }; }
  d -= arcLen;
  if (d <= sideLen) return { x: x + w, y: y + r + d };
  d -= sideLen;
  if (d <= arcLen) { const a = (d / Math.max(0.001, arcLen)) * 0.5 * Math.PI; return { x: x + w - r + r * Math.cos(a), y: y + h - r + r * Math.sin(a) }; }
  d -= arcLen;
  if (d <= topLen) return { x: x + w - r - d, y: y + h };
  d -= topLen;
  if (d <= arcLen) { const a = 0.5 * Math.PI + (d / Math.max(0.001, arcLen)) * 0.5 * Math.PI; return { x: x + r + r * Math.cos(a), y: y + h - r + r * Math.sin(a) }; }
  d -= arcLen;
  if (d <= sideLen) return { x, y: y + h - r - d };
  d -= sideLen;
  const a = Math.PI + Math.min(1, d / Math.max(0.001, arcLen)) * 0.5 * Math.PI;
  return { x: x + r + r * Math.cos(a), y: y + r + r * Math.sin(a) };
}

type Rgb = [number, number, number];

function parseHexRgb(hex: string): Rgb | null {
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl([r0, g0, b0]: Rgb): [number, number, number] {
  const r = r0 / 255, g = g0 / 255, b = b0 / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return [215, 0.35, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return [h, s, l];
}

function hslToHex(hDeg: number, sIn: number, lIn: number): string {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, sIn)), l = Math.max(0, Math.min(1, lIn));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const seg: Rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0');
  return `#${cl(seg[0])}${cl(seg[1])}${cl(seg[2])}`;
}

export type PerimeterSpeedTier = 0 | 1 | 2 | 3;
export function computePerimeterSpeedTier(tokensPerSec?: number, mood: PerimeterRingMood = 'idle'): PerimeterSpeedTier {
  const tps = Number.isFinite(tokensPerSec) && (tokensPerSec ?? 0) > 0 ? (tokensPerSec as number) : 0;
  return tps >= 180 ? 3 : tps >= 60 ? 2 : (tps >= 1 || mood === 'working') ? 1 : 0;
}

function iridescentFromBase(baseHex: string, isDark: boolean, mood: PerimeterRingMood, tier: PerimeterSpeedTier = 0): PerimeterRingStops | null {
  const rgb = parseHexRgb(baseHex);
  if (!rgb) return null;
  const [r, g, b] = rgb, [h0, s0] = rgbToHsl(rgb), isMono = s0 < 0.22;
  const sat = isMono ? Math.max(0.05, Math.min(0.22, s0 + tier * 0.012)) : Math.max(0.28, Math.min(0.68, (s0 || 0.46) * 0.90 + tier * 0.02));
  const spread = isMono ? 6 + tier * 1.5 : (mood === 'waiting' ? -18 : 22) + tier * 2.5;
  const hiL = isDark ? Math.min(0.84, (isMono ? 0.78 : 0.74) + tier * 0.012) : Math.max(0.36, (isMono ? 0.42 : 0.46) - tier * 0.01);
  const midL = isDark ? Math.min(0.76, (isMono ? 0.66 : 0.69) + tier * 0.012) : Math.max(0.40, (isMono ? 0.50 : 0.46) - tier * 0.01);
  const c2 = hslToHex(h0 + spread, Math.min(isMono ? 0.22 : 0.66, sat * 0.94), hiL);
  const c3 = hslToHex(h0 + spread * 1.55, Math.min(isMono ? 0.18 : 0.58, sat * 0.84), midL);
  const c4 = hslToHex(h0 - (isMono ? 5 : 14 + tier * 2), Math.min(isMono ? 0.18 : 0.62, sat * 0.86), midL);
  const cometCore = isDark ? `rgba(${Math.round(r * 0.4 + 152)},${Math.round(g * 0.4 + 152)},${Math.round(b * 0.4 + 152)},0.92)` : hslToHex(h0, Math.min(isMono ? 0.24 : 0.78, sat * 1.02), 0.28);
  const glowA = isDark ? 0.24 + tier * 0.045 : 0.16 + tier * 0.035;
  const silkR = Math.round(r * 0.32 + 168), silkG = Math.round(g * 0.32 + 168), silkB = Math.round(b * 0.32 + 166);
  return {
    c1: baseHex, c2, c3, c4, comet: c2, cometCore, glow: `rgba(${r},${g},${b},${glowA.toFixed(3)})`, tick: `rgba(${r},${g},${b},0)`,
    sheen: isDark ? `rgba(${silkR},${silkG},${silkB},${(0.70 + tier * 0.05).toFixed(2)})` : `rgba(${r},${g},${b},${(0.56 + tier * 0.05).toFixed(2)})`,
    track: isDark ? `rgba(${Math.round(r * 0.35 + 140)},${Math.round(g * 0.35 + 140)},${Math.round(b * 0.35 + 140)},0.065)` : `rgba(${Math.round(r * 0.25 + 24)},${Math.round(g * 0.25 + 24)},${Math.round(b * 0.25 + 24)},0.065)`,
  };
}

function shiftStopForTier(hex: string, tier: PerimeterSpeedTier, hueSign: number, isDark: boolean): string {
  const rgb = tier ? parseHexRgb(hex) : null;
  if (!rgb) return hex;
  const [h0, s0, l0] = rgbToHsl(rgb), mono = s0 < 0.22;
  return hslToHex(mono ? h0 : h0 + hueSign * (2 + tier * 2), mono ? s0 : Math.min(0.64, s0 * 0.88), isDark ? Math.min(0.80, l0 + tier * 0.012) : Math.max(0.34, l0 - tier * 0.012));
}

export function resolvePerimeterStops(
  themeSlug: string, isDark: boolean, _pct: number, accentHex?: string, mood: PerimeterRingMood = 'idle',
  beamStops?: readonly [string, string, string, string], tokensPerSec?: number,
): PerimeterRingStops {
  const tier = computePerimeterSpeedTier(tokensPerSec, mood);
  if (beamStops && beamStops.length === 4) {
    const d = iridescentFromBase(beamStops[0], isDark, mood, tier);
    const [r, g, b] = parseHexRgb(beamStops[0]) ?? parseHexRgb(accentHex ?? '') ?? (isDark ? [100, 176, 205] : [15, 103, 129]);
    return {
      c1: beamStops[0], c2: beamStops[1], c3: shiftStopForTier(beamStops[2], tier, 1, isDark), c4: shiftStopForTier(beamStops[3], tier, -1, isDark),
      sheen: d?.sheen ?? (isDark ? 'rgba(255,255,255,0.48)' : `rgba(${r},${g},${b},0.46)`), comet: beamStops[1], cometCore: d?.cometCore ?? (isDark ? '#ffffff' : beamStops[0]),
      glow: d?.glow ?? `rgba(${r},${g},${b},${(isDark ? 0.26 + tier * 0.06 : 0.17 + tier * 0.04).toFixed(3)})`,
      track: d?.track ?? (isDark ? 'rgba(232,238,255,0.09)' : 'rgba(30,36,48,0.09)'), tick: `rgba(${r},${g},${b},0)`,
    };
  }
  const effectiveHex = mood === 'waiting' ? (isDark ? '#E8A849' : '#B45309') : accentHex;
  if (effectiveHex) { const d = iridescentFromBase(effectiveHex, isDark, mood, tier); if (d) return d; }
  const presets: Record<string, string> = {
    atelier: isDark ? '#8AA4DE' : '#415B99', folio: isDark ? '#C89B6A' : '#7E531F', inkslate: isDark ? '#22D3EE' : '#0E7490',
    nocturne: isDark ? '#C29DF7' : '#663EB8', monolith: isDark ? '#B6CDE8' : '#2E3F52', kanso: isDark ? '#87B89B' : '#376A4E',
    ocean: isDark ? '#80CBC4' : '#00796B', flexoki: isDark ? '#68C3BD' : '#007270', kanagawa: isDark ? '#8BB7F2' : '#395499',
    rams: isDark ? '#FF9371' : '#C23B11', velvet: isDark ? '#D4B49C' : '#7E4D36', prism: isDark ? '#83C2E8' : '#1B5DAF',
    celadon: isDark ? '#86C7CE' : '#1E6B7B', aperture: isDark ? '#E04F44' : '#C8322B', onyx: '#BFA066', palenight: '#C792EA', oceanic: '#80CBC4', darker: '#80CBC4',
    moss: '#3D8B66', alabaster: '#3055A9', vesper: '#FFC799', spacewalk: '#00BAC9', cyberpunk: '#FF2A85',
  };
  const base = presets[themeSlug] ?? (isDark ? '#8AA4DE' : '#415B99');
  return iridescentFromBase(base, isDark, mood, tier) ?? {
    c1: base, c2: '#8AB8ED', c3: '#5DB6B2', c4: '#B9B7EE', sheen: 'rgba(255,255,255,0.46)',
    comet: '#8AB8ED', cometCore: isDark ? '#ffffff' : '#0F6781', glow: 'rgba(100,176,205,0.26)', track: 'rgba(232,238,255,0.09)', tick: 'rgba(0,0,0,0)',
  };
}

const GRAD_ANGLES: ReadonlyArray<readonly [string, string, string, string]> = [
  ['0%', '0%', '100%', '100%'], ['15%', '0%', '85%', '100%'], ['0%', '20%', '100%', '80%'],
  ['85%', '0%', '15%', '100%'], ['100%', '15%', '0%', '85%'], ['35%', '0%', '65%', '100%'],
];

export const PERIMETER_RING_CSS = `
@keyframes oasis-pr-orbit{0%{stroke-dashoffset:0}100%{stroke-dashoffset:-100}}
@keyframes oasis-pr-orbit-rev{0%{stroke-dashoffset:-50}100%{stroke-dashoffset:-150}}
@keyframes oasis-pr-ripple{0%{transform:translate3d(-50%,-50%,0) rotate(0deg)}100%{transform:translate3d(-50%,-50%,0) rotate(360deg)}}
.oasis-pr-wrap{position:relative;width:100%;height:100%;pointer-events:none;overflow:visible;user-select:none}
.oasis-pr-svg{display:block;width:100%;height:100%;overflow:visible}
.oasis-pr-ripple{position:absolute;inset:0;border-radius:var(--oasis-pr-r,10px);padding:1.5px;pointer-events:none;overflow:hidden;opacity:0;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude;transition:opacity .48s ease}
.oasis-pr-ripple-rot{position:absolute;left:50%;top:50%;width:max(900px,152%);aspect-ratio:1;pointer-events:none;transform:translate3d(-50%,-50%,0);background:conic-gradient(from 0deg,transparent 0%,color-mix(in srgb,var(--oasis-pr-c1,#83C2E8) 14%,transparent) 8%,color-mix(in srgb,var(--oasis-pr-c2,#ABA9FF) 44%,transparent) 16%,var(--oasis-pr-pearl,rgba(222,234,250,.72)) 24%,color-mix(in srgb,var(--oasis-pr-c2,#ABA9FF) 44%,transparent) 32%,color-mix(in srgb,var(--oasis-pr-c1,#83C2E8) 14%,transparent) 40%,transparent 48%,color-mix(in srgb,var(--oasis-pr-c3,#9DB4DF) 14%,transparent) 60%,color-mix(in srgb,var(--oasis-pr-c1,#83C2E8) 34%,transparent) 72%,color-mix(in srgb,var(--oasis-pr-c3,#9DB4DF) 14%,transparent) 84%,transparent 96%,transparent 100%);will-change:transform}
.oasis-pr-track{fill:none;stroke:var(--oasis-ring-track,rgba(136,136,136,.05));stroke-width:.85;transition:stroke .32s ease}
.oasis-pr-prog{fill:none;stroke-width:.95;opacity:.24;stroke-linecap:round;filter:none;transition:stroke-width .34s ease,opacity .34s ease,filter .34s ease}
.oasis-pr-sheen,.oasis-pr-spark{fill:none;stroke-width:1.25;opacity:0;stroke-linecap:round;transition:opacity .42s ease}
.oasis-pr-wrap[data-piano="1"] .oasis-pr-prog{opacity:.22}
.oasis-pr-wrap[data-focused="1"] .oasis-pr-prog{stroke-width:1.12;opacity:.34;filter:none}
.oasis-pr-wrap[data-focused="1"] .oasis-pr-comet{opacity:.42}
.oasis-pr-wrap[data-mood="typing"] .oasis-pr-prog{stroke-width:1.24;opacity:.42;filter:drop-shadow(0 0 2.6px var(--oasis-ring-glow,rgba(120,152,240,.22)))}
.oasis-pr-wrap[data-mood="working"] .oasis-pr-prog{stroke-width:1.28;opacity:.44;filter:drop-shadow(0 0 3.0px var(--oasis-ring-glow,rgba(120,152,240,.24)))}
.oasis-pr-wrap[data-mood="waiting"] .oasis-pr-prog{stroke-width:1.28;opacity:.44;filter:drop-shadow(0 0 3.0px var(--oasis-ring-glow,rgba(228,190,132,.26)))}
.oasis-pr-wrap:is([data-mood="working"],[data-mood="typing"],[data-spotlight="1"]) .oasis-pr-ripple{opacity:.66}
.oasis-pr-wrap:is([data-mood="working"],[data-mood="typing"],[data-spotlight="1"]) .oasis-pr-ripple-rot{animation:oasis-pr-ripple 11.2s linear infinite}
.oasis-pr-wrap[data-mood="waiting"] .oasis-pr-ripple{opacity:.60}
.oasis-pr-wrap[data-mood="waiting"] .oasis-pr-ripple-rot{animation:oasis-pr-ripple 12.8s linear infinite}
.oasis-pr-wrap:is([data-mood="working"],[data-mood="typing"],[data-spotlight="1"]) .oasis-pr-sheen{opacity:.07;animation:oasis-pr-orbit 11.8s linear infinite}
.oasis-pr-wrap:is([data-mood="working"],[data-spotlight="1"]) .oasis-pr-spark{opacity:.05;animation:oasis-pr-orbit-rev 15.6s linear infinite}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="2"] .oasis-pr-prog{stroke-width:1.38;opacity:.52;filter:drop-shadow(0 0 3.8px var(--oasis-ring-glow,rgba(120,152,240,.30)))}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="2"] .oasis-pr-ripple{opacity:.76}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="2"] .oasis-pr-ripple-rot{animation-duration:9.4s}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-prog{stroke-width:1.48;opacity:.60;filter:drop-shadow(0 0 4.6px var(--oasis-ring-glow,rgba(120,152,240,.36)))}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-ripple{opacity:.84}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-ripple-rot{animation-duration:8.0s}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] :is(.oasis-pr-sheen,.oasis-pr-spark){opacity:.08;animation-duration:9.6s}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-comet-halo{opacity:.20}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-prog{stroke-width:1.36;opacity:.66;filter:drop-shadow(0 0 3.6px var(--oasis-ring-glow,rgba(120,152,240,.28)))}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-ripple{opacity:.86}
.oasis-pr-comet-halo{fill:var(--oasis-comet,#8AB4F8);opacity:0;transition:cx .85s cubic-bezier(.22,1,.36,1),cy .85s cubic-bezier(.22,1,.36,1),opacity .28s ease}
.oasis-pr-comet{fill:var(--oasis-comet,#8AB4F8);opacity:.40;transition:cx .85s cubic-bezier(.22,1,.36,1),cy .85s cubic-bezier(.22,1,.36,1),opacity .28s ease}
.oasis-pr-comet-core{fill:var(--oasis-comet-core,#fff);opacity:.84;transition:cx .85s cubic-bezier(.22,1,.36,1),cy .85s cubic-bezier(.22,1,.36,1),opacity .28s ease}
.oasis-pr-wrap:is([data-mood="typing"],[data-mood="working"],[data-mood="waiting"],[data-spotlight="1"]) .oasis-pr-comet-halo{opacity:.30}
.oasis-pr-wrap:is([data-mood="typing"],[data-mood="working"],[data-mood="waiting"],[data-spotlight="1"]) .oasis-pr-comet{opacity:.88}
.oasis-pr-spotbadge{position:absolute;right:14px;top:calc(-8px - var(--oasis-deck-lift,0px));bottom:auto;padding:3px 9.5px;border-radius:999px;font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;background:var(--oasis-glass-surface,var(--oasis-glass-bg,var(--popover,#222)));backdrop-filter:blur(14px) saturate(145%);-webkit-backdrop-filter:blur(14px) saturate(145%);color:var(--oasis-fg,var(--foreground,#fff));border:1px solid var(--oasis-border,rgba(128,128,128,.24));box-shadow:var(--oasis-hi-edge,none),var(--oasis-shadow,0 4px 14px -3px rgba(0,0,0,.24));opacity:0;transform:translateY(calc(-100% + 3px));transition:opacity .18s ease,transform .18s ease}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-spotbadge{opacity:1;transform:translateY(-100%)}
.oasis-pr-wrap[data-flat="1"] .oasis-pr-track{stroke:transparent}
.oasis-pr-wrap[data-flat="1"][data-mood="idle"]:not([data-focused="1"]):not([data-spotlight="1"]) :is(.oasis-pr-track,.oasis-pr-prog,.oasis-pr-ripple,.oasis-pr-sheen,.oasis-pr-spark,.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core),.oasis-pr-wrap[data-hide-comet="1"]:not([data-spotlight="1"]) :is(.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core){opacity:0}
.oasis-pr-wrap[data-resizing="1"] :is(.oasis-pr-prog,.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core){transition:none!important}
@media (prefers-reduced-motion:reduce){.oasis-pr-track,.oasis-pr-prog,.oasis-pr-ripple,.oasis-pr-ripple-rot,.oasis-pr-sheen,.oasis-pr-spark,.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core,.oasis-pr-spotbadge{transition:none!important;animation:none!important}.oasis-pr-ripple,.oasis-pr-sheen,.oasis-pr-spark{opacity:0!important}}
`;

export interface PerimeterRingRenderState {
  pct: number; usedLabel?: string; limitLabel?: string; contextLabel?: string; themeSlug: string; isDark: boolean;
  accentHex?: string; beamStops?: readonly [string, string, string, string];
  pianoActive?: boolean; hideComet?: boolean; cometEdge?: 'top' | 'bottom'; spotlight?: boolean; flat?: boolean; focused?: boolean; mood?: PerimeterRingMood; phase?: number; tokensPerSec?: number;
}

/** Pure SVG DOM Iridescent Aurora Perimeter Ring (`0 fps` at rest, GPU orbital sheen when active). */
export class PerimeterRingController {
  readonly element: HTMLDivElement;
  private readonly grad: SVGLinearGradientElement;
  private readonly stops: readonly [SVGStopElement, SVGStopElement, SVGStopElement, SVGStopElement];
  private readonly sheenStops: readonly [SVGStopElement, SVGStopElement, SVGStopElement, SVGStopElement, SVGStopElement];
  private readonly rects: SVGRectElement[];
  private readonly progRect: SVGRectElement;
  private readonly halo: SVGCircleElement; private readonly dot: SVGCircleElement; private readonly core: SVGCircleElement;
  private readonly badge: HTMLDivElement; private geom: RoundedRectGeom = { x: 1, y: 1, w: 598, h: 94, r: 16 }; private sized = false;
  private glintPos = 18; private lastXRatio = 0.5; private phaseIdx = 0; private baseMood: PerimeterRingMood = 'idle'; private cometEdge: 'top' | 'bottom' = 'top';
  private resizeClearTimer: ReturnType<typeof setTimeout> | null = null;
  private typingResetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(doc: Document = document, idSuffix = 'main') {
    const gradId = `oasis-pr-grad-${idSuffix}`, sheenId = `oasis-pr-sheen-${idSuffix}`;
    const mk = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>) => {
      const n = doc.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    this.element = doc.createElement('div'); this.element.className = 'oasis-pr-wrap';
    const svg = mk('svg', { class: 'oasis-pr-svg', 'aria-hidden': 'true' }), defs = mk('defs', {});
    this.grad = mk('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    this.stops = (['0%', '34%', '68%', '100%'] as const).map((offset) => { const s = mk('stop', { offset }); this.grad.appendChild(s); return s; }) as [SVGStopElement, SVGStopElement, SVGStopElement, SVGStopElement];
    const sheenGrad = mk('linearGradient', { id: sheenId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    this.sheenStops = [
      mk('stop', { offset: '0%', 'stop-color': '#7BB3FF', 'stop-opacity': '0.74' }),
      mk('stop', { offset: '26%', 'stop-color': '#7BB3FF', 'stop-opacity': '0.92' }),
      mk('stop', { offset: '50%', 'stop-color': 'rgba(226,238,255,0.88)' }),
      mk('stop', { offset: '74%', 'stop-color': '#E0A2F4', 'stop-opacity': '0.92' }),
      mk('stop', { offset: '100%', 'stop-color': '#E0A2F4', 'stop-opacity': '0.74' }),
    ];
    sheenGrad.append(...this.sheenStops);
    defs.append(this.grad, sheenGrad); svg.appendChild(defs);
    const track = mk('rect', { class: 'oasis-pr-track', pathLength: '100' });
    this.progRect = mk('rect', { class: 'oasis-pr-prog', pathLength: '100', 'stroke-dasharray': '100', 'stroke-dashoffset': '0' });
    this.progRect.style.stroke = `url(#${gradId})`;
    const sheenRect = mk('rect', { class: 'oasis-pr-sheen', pathLength: '100', 'stroke-dasharray': '38 62', 'stroke-dashoffset': '-4' });
    sheenRect.style.stroke = `url(#${sheenId})`;
    const sparkRect = mk('rect', { class: 'oasis-pr-spark', pathLength: '100', 'stroke-dasharray': '24 76', 'stroke-dashoffset': '-50' });
    sparkRect.style.stroke = `url(#${gradId})`;
    this.rects = [track, this.progRect, sheenRect, sparkRect]; svg.append(...this.rects);
    this.halo = mk('circle', { class: 'oasis-pr-comet-halo', r: '6.0' }); this.dot = mk('circle', { class: 'oasis-pr-comet', r: '2.55' }); this.core = mk('circle', { class: 'oasis-pr-comet-core', r: '1.15' });
    svg.append(this.halo, this.dot, this.core);
    this.badge = doc.createElement('div'); this.badge.className = 'oasis-pr-spotbadge';
    const ripple = doc.createElement('div'); ripple.className = 'oasis-pr-ripple';
    const rot = doc.createElement('div'); rot.className = 'oasis-pr-ripple-rot'; ripple.append(rot);
    this.element.append(svg, ripple, this.badge);
  }

  private computeGlint(xRatio: number): number {
    return this.cometEdge === 'bottom' ? computeBottomEdgeGlintPct(this.geom, xRatio) : computeTopEdgeGlintPct(this.geom, xRatio);
  }
  resize(width: number, height: number, borderRadius: number, suppressTransition = true): void {
    const inset = 1.0, rw = Math.max(10, width - inset * 2), rh = Math.max(10, height - inset * 2);
    const rr = Math.min(Math.max(4, borderRadius), rh / 2);
    const changed = !this.sized || Math.abs(rw - this.geom.w) > 0.5 || Math.abs(rh - this.geom.h) > 0.5 || Math.abs(rr - this.geom.r) > 0.5;
    if (!changed) return;
    if (this.sized && suppressTransition) {
      this.element.setAttribute('data-resizing', '1');
      if (this.resizeClearTimer !== null) clearTimeout(this.resizeClearTimer);
      this.resizeClearTimer = setTimeout(() => { this.resizeClearTimer = null; this.element.removeAttribute('data-resizing'); }, 64);
    }
    this.sized = true;
    this.geom = { x: inset, y: inset, w: rw, h: rh, r: rr };
    this.element.style.setProperty('--oasis-pr-r', `${(rr + 1).toFixed(1)}px`);
    for (const rect of this.rects) {
      rect.setAttribute('x', String(inset)); rect.setAttribute('y', String(inset));
      rect.setAttribute('width', String(rw)); rect.setAttribute('height', String(rh));
      rect.setAttribute('rx', String(rr)); rect.setAttribute('ry', String(rr));
    }
    this.glintPos = this.computeGlint(this.lastXRatio);
    this.syncComet(this.glintPos);
  }

  dispose(): void {
    if (this.resizeClearTimer !== null) { clearTimeout(this.resizeClearTimer); this.resizeClearTimer = null; }
    if (this.typingResetTimer !== null) { clearTimeout(this.typingResetTimer); this.typingResetTimer = null; }
    this.element.remove();
  }
  setSpotlight(active: boolean): void { this.element.setAttribute('data-spotlight', active ? '1' : '0'); }
  setFocused(active: boolean): void { this.element.setAttribute('data-focused', active ? '1' : '0'); }

  /** Shifts prismatic gradient & comet on Band beats without clobbering `working` mood. */
  pulseBeat(xRatio = 0.5): void {
    this.phaseIdx = (this.phaseIdx + 1) % GRAD_ANGLES.length;
    this.applyAngle(this.phaseIdx);
    this.lastXRatio = Math.max(0.05, Math.min(0.95, Number.isFinite(xRatio) ? xRatio : 0.5));
    this.glintPos = this.computeGlint(this.lastXRatio);
    this.syncComet(this.glintPos);
  }

  /** Shifts prismatic gradient & comet on typing/keystrokes (`0 fps` at rest; preserves active working/waiting orbital flow). */
  pulse(xRatio = 0.5): void {
    this.pulseBeat(xRatio);
    if (this.baseMood !== 'idle') return;
    this.element.setAttribute('data-mood', 'typing');
    if (this.typingResetTimer !== null) clearTimeout(this.typingResetTimer);
    this.typingResetTimer = setTimeout(() => {
      this.typingResetTimer = null;
      if (this.element.getAttribute('data-mood') === 'typing') this.element.setAttribute('data-mood', this.baseMood);
    }, PERIMETER_TYPING_IDLE_MS);
  }

  update(state: PerimeterRingRenderState): void {
    const pct = Math.max(0, Math.min(100, Number(state.pct) || 0)), mood: PerimeterRingMood = state.mood ?? 'idle';
    const speedTier = computePerimeterSpeedTier(state.tokensPerSec, mood);
    this.baseMood = mood; this.cometEdge = state.cometEdge ?? 'top';
    if (mood !== 'idle' && this.typingResetTimer !== null) { clearTimeout(this.typingResetTimer); this.typingResetTimer = null; }
    const stops = resolvePerimeterStops(state.themeSlug, state.isDark, pct, state.accentHex, mood, state.beamStops, state.tokensPerSec);
    this.stops[0].setAttribute('stop-color', stops.c1); this.stops[1].setAttribute('stop-color', stops.c2);
    this.stops[2].setAttribute('stop-color', stops.c3); this.stops[3].setAttribute('stop-color', stops.c4);
    this.sheenStops[0].setAttribute('stop-color', stops.c1); this.sheenStops[1].setAttribute('stop-color', stops.c2); this.sheenStops[2].setAttribute('stop-color', stops.sheen); this.sheenStops[3].setAttribute('stop-color', stops.c3); this.sheenStops[4].setAttribute('stop-color', stops.c4);
    const st = this.element.style;
    st.setProperty('--oasis-ring-glow', stops.glow); st.setProperty('--oasis-pr-c1', stops.c1); st.setProperty('--oasis-pr-c2', stops.c2);
    st.setProperty('--oasis-pr-c3', stops.c3); st.setProperty('--oasis-pr-pearl', stops.sheen); st.setProperty('--oasis-comet', stops.comet);
    st.setProperty('--oasis-comet-core', stops.cometCore); st.setProperty('--oasis-ring-track', stops.track);
    this.element.setAttribute('data-warn', '0'); this.element.setAttribute('data-speed-tier', String(speedTier));
    this.element.setAttribute('data-mood', mood === 'idle' && this.typingResetTimer !== null ? 'typing' : mood);
    this.element.setAttribute('data-piano', state.pianoActive ? '1' : '0'); this.element.setAttribute('data-flat', state.flat ? '1' : '0'); this.element.setAttribute('data-hide-comet', state.hideComet ? '1' : '0');
    if (state.focused !== undefined) this.setFocused(state.focused);
    this.element.setAttribute('data-pct', String(Math.round(pct)));
    if (state.spotlight !== undefined) this.setSpotlight(state.spotlight);
    if (typeof state.phase === 'number' && Number.isFinite(state.phase)) this.phaseIdx = Math.abs(Math.floor(state.phase)) % GRAD_ANGLES.length;
    this.applyAngle(speedTier > 0 ? (this.phaseIdx + speedTier) % GRAD_ANGLES.length : this.phaseIdx);
    this.progRect.setAttribute('stroke-dashoffset', '0');
    this.glintPos = this.computeGlint(this.lastXRatio); this.syncComet(this.glintPos);
    const label = (state.contextLabel || '').trim() || 'Context';
    this.badge.textContent = `${label} ${Math.round(pct)}% (${state.usedLabel || '0'} / ${state.limitLabel || '512K'})`;
  }
  private applyAngle(idx: number): void {
    const [x1, y1, x2, y2] = GRAD_ANGLES[idx % GRAD_ANGLES.length]!;
    this.grad.setAttribute('x1', x1); this.grad.setAttribute('y1', y1); this.grad.setAttribute('x2', x2); this.grad.setAttribute('y2', y2);
  }
  private syncComet(posPct: number): void {
    const pt = pointOnRoundedRect(this.geom, posPct), cx = pt.x.toFixed(2), cy = pt.y.toFixed(2);
    this.halo.setAttribute('cx', cx); this.halo.setAttribute('cy', cy);
    this.dot.setAttribute('cx', cx); this.dot.setAttribute('cy', cy); this.core.setAttribute('cx', cx); this.core.setAttribute('cy', cy);
  }
}
