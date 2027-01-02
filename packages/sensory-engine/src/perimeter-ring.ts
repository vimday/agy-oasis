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
  if (d === 0) return [215, 0, l];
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
  const sat = isMono ? Math.max(0.06, Math.min(0.24, s0 + tier * 0.015)) : Math.max(0.62, Math.min(0.88, (s0 || 0.72) * 1.12 + tier * 0.025));
  const hiL = isDark ? Math.min(0.76, (isMono ? 0.76 : 0.67) + tier * 0.012) : Math.max(0.38, (isMono ? 0.42 : 0.44) - tier * 0.01);
  const midL = isDark ? Math.min(0.78, (isMono ? 0.68 : 0.71) + tier * 0.012) : Math.max(0.40, (isMono ? 0.48 : 0.46) - tier * 0.01);
  const c2 = hslToHex(h0 - (isMono ? -6 : mood === 'waiting' ? 14 : 38), Math.min(isMono ? 0.24 : 0.86, sat * 0.96), hiL);
  const c3 = hslToHex(h0 + (isMono ? -6 : mood === 'waiting' ? -28 : 50 + tier * 2), Math.min(isMono ? 0.20 : 0.84, sat * 0.94), midL);
  const c4 = hslToHex(h0 + (isMono ? 12 : mood === 'waiting' ? 18 : 102 + tier * 3), Math.min(isMono ? 0.18 : 0.78, sat * 0.88), isDark ? Math.min(0.79, midL + 0.03) : Math.max(0.42, midL));
  const cometCore = isDark ? `rgba(${Math.round(r * 0.4 + 152)},${Math.round(g * 0.4 + 152)},${Math.round(b * 0.4 + 152)},0.92)` : hslToHex(h0, Math.min(isMono ? 0.24 : 0.82, sat * 1.02), 0.28);
  const glowA = isDark ? 0.24 + tier * 0.04 : 0.16 + tier * 0.03;
  const silkR = Math.round(r * 0.34 + 168), silkG = Math.round(g * 0.34 + 168), silkB = Math.round(b * 0.34 + 168);
  return {
    c1: baseHex, c2, c3, c4, comet: c2, cometCore, glow: `rgba(${r},${g},${b},${glowA.toFixed(3)})`, tick: `rgba(${r},${g},${b},0)`,
    sheen: isDark ? `rgba(${silkR},${silkG},${silkB},${(0.88 + tier * 0.03).toFixed(2)})` : `rgba(${Math.round(r * 0.72)},${Math.round(g * 0.72)},${Math.round(b * 0.72)},${(0.90 + tier * 0.03).toFixed(2)})`,
    track: isDark ? `rgba(${Math.round(r * 0.35 + 140)},${Math.round(g * 0.35 + 140)},${Math.round(b * 0.35 + 140)},0.06)` : `rgba(${Math.round(r * 0.25 + 24)},${Math.round(g * 0.25 + 24)},${Math.round(b * 0.25 + 24)},0.06)`,
  };
}

function shiftStopForTier(hex: string, tier: PerimeterSpeedTier, hueSign: number, isDark: boolean): string {
  const rgb = tier ? parseHexRgb(hex) : null;
  if (!rgb) return hex;
  const [h0, s0, l0] = rgbToHsl(rgb), mono = s0 < 0.22;
  return hslToHex(mono ? h0 : h0 + hueSign * (6 + tier * 3), mono ? s0 : Math.min(0.88, Math.max(s0 * 1.14, 0.70)), isDark ? Math.min(0.79, l0 + tier * 0.015) : Math.max(0.36, l0 - tier * 0.012));
}

export function resolvePerimeterStops(
  themeSlug: string, isDark: boolean, _pct: number, accentHex?: string, mood: PerimeterRingMood = 'idle',
  beamStops?: readonly [string, string, string, string], tokensPerSec?: number,
): PerimeterRingStops {
  const tier = computePerimeterSpeedTier(tokensPerSec, mood);
  if (beamStops && beamStops.length === 4) {
    const primary = mood === 'waiting' ? beamStops[0] : (accentHex || beamStops[1] || beamStops[0]), d = iridescentFromBase(primary, isDark, mood, tier);
    const [r, g, b] = parseHexRgb(primary) ?? (isDark ? [100, 176, 205] : [15, 103, 129]);
    return { c1: beamStops[0], c2: beamStops[1], c3: shiftStopForTier(beamStops[2], tier, 1, isDark), c4: shiftStopForTier(beamStops[3], tier, 2, isDark), sheen: d?.sheen ?? (isDark ? 'rgba(255,255,255,0.56)' : `rgba(${Math.round(r * 0.72)},${Math.round(g * 0.72)},${Math.round(b * 0.72)},0.86)`), comet: beamStops[1], cometCore: d?.cometCore ?? (isDark ? '#ffffff' : beamStops[0]), glow: d?.glow ?? `rgba(${r},${g},${b},${(isDark ? 0.24 + tier * 0.04 : 0.16 + tier * 0.03).toFixed(3)})`, track: d?.track ?? (isDark ? 'rgba(232,238,255,0.09)' : 'rgba(30,36,48,0.09)'), tick: `rgba(${r},${g},${b},0)` };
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
@keyframes oasis-pr-orbit{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}
.oasis-pr-wrap{position:relative;width:100%;height:100%;pointer-events:none;overflow:visible;user-select:none}
.oasis-pr-svg{display:block;width:100%;height:100%;overflow:visible}
.oasis-pr-track{fill:none;stroke:var(--oasis-ring-track,rgba(136,136,136,.05));stroke-width:.85;transition:stroke .32s ease}
.oasis-pr-prog{fill:none;stroke-width:1.0;opacity:.24;stroke-linecap:round;filter:none;transition:stroke-width .5s ease,opacity .5s ease,filter .5s ease}
.oasis-pr-veil-wrap{position:absolute;inset:0;pointer-events:none;overflow:visible;filter:none;transition:filter .55s ease}
.oasis-pr-veil{position:absolute;inset:.15px;border-radius:var(--oasis-pr-r,13px);padding:1.7px;overflow:hidden;pointer-events:none;opacity:0;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;transition:opacity .18s ease}
.oasis-pr-squish{position:absolute;left:50%;top:50%;width:var(--oasis-pr-d,880px);height:var(--oasis-pr-d,880px);transform:translate(-50%,-50%) scaleY(var(--oasis-pr-sy,.246));transform-origin:center;pointer-events:none}
.oasis-pr-wave-a,.oasis-pr-wave-b{position:absolute;inset:0;border-radius:50%;pointer-events:none;animation:none}
.oasis-pr-wave-a{background:conic-gradient(from 0deg,transparent 0deg,color-mix(in srgb,var(--oasis-pr-c1,#00B6E3) 16%,transparent) 18deg,color-mix(in srgb,var(--oasis-pr-c1,#00B6E3) 52%,transparent) 38deg,color-mix(in srgb,var(--oasis-pr-c2,#7BB3FF) 92%,transparent) 58deg,var(--oasis-pr-pearl,rgba(232,244,255,.90)) 74deg,color-mix(in srgb,var(--oasis-pr-c3,#ABA9FF) 92%,transparent) 90deg,color-mix(in srgb,var(--oasis-pr-c4,#E0A2F4) 52%,transparent) 110deg,color-mix(in srgb,var(--oasis-pr-c4,#E0A2F4) 16%,transparent) 130deg,transparent 148deg,transparent 360deg)}
.oasis-pr-wave-b{background:conic-gradient(from 180deg,transparent 0deg,color-mix(in srgb,var(--oasis-pr-c3,#ABA9FF) 14%,transparent) 16deg,color-mix(in srgb,var(--oasis-pr-c4,#E0A2F4) 50%,transparent) 42deg,color-mix(in srgb,var(--oasis-pr-c1,#00B6E3) 78%,transparent) 64deg,color-mix(in srgb,var(--oasis-pr-c2,#7BB3FF) 46%,transparent) 88deg,color-mix(in srgb,var(--oasis-pr-c2,#7BB3FF) 12%,transparent) 110deg,transparent 126deg,transparent 360deg)}
.oasis-pr-wrap[data-piano="1"] .oasis-pr-prog{opacity:.22}
.oasis-pr-wrap[data-focused="1"] .oasis-pr-prog{stroke-width:1.1;opacity:.30;filter:none}
.oasis-pr-wrap[data-focused="1"] .oasis-pr-comet{opacity:.40}
.oasis-pr-wrap[data-focused="1"] .oasis-pr-veil-wrap{filter:drop-shadow(0 0 2.0px var(--oasis-ring-glow,rgba(96,184,255,.22)))}
.oasis-pr-wrap:is([data-focused="1"],[data-mood="typing"],[data-mood="working"],[data-mood="waiting"],[data-spotlight="1"]) .oasis-pr-veil{transition:opacity .55s ease}
.oasis-pr-wrap[data-focused="1"] .oasis-pr-veil{opacity:.62}
.oasis-pr-wrap:is([data-focused="1"],[data-mood="typing"]) .oasis-pr-wave-a{animation:oasis-pr-orbit 12.5s linear infinite}
.oasis-pr-wrap:is([data-focused="1"],[data-mood="typing"]) .oasis-pr-wave-b{animation:oasis-pr-orbit 17.0s linear infinite}
.oasis-pr-wrap[data-mood="typing"] .oasis-pr-prog{stroke-width:1.18;opacity:.36;filter:none}
.oasis-pr-wrap[data-mood="typing"] .oasis-pr-veil-wrap{filter:drop-shadow(0 0 2.6px var(--oasis-ring-glow,rgba(96,184,255,.28)))}
.oasis-pr-wrap[data-mood="typing"] .oasis-pr-veil{opacity:.78}
.oasis-pr-wrap[data-mood="working"] .oasis-pr-prog{stroke-width:1.18;opacity:.34;filter:none}
.oasis-pr-wrap[data-mood="waiting"] .oasis-pr-prog{stroke-width:1.15;opacity:.34;filter:none}
.oasis-pr-wrap:is([data-mood="working"],[data-spotlight="1"]) .oasis-pr-veil-wrap{filter:drop-shadow(0 0 2.8px var(--oasis-ring-glow,rgba(96,184,255,.30)))}
.oasis-pr-wrap:is([data-mood="working"],[data-spotlight="1"]) .oasis-pr-veil{opacity:.84}
.oasis-pr-wrap:is([data-mood="working"],[data-spotlight="1"]) .oasis-pr-wave-a{animation:oasis-pr-orbit 8.4s linear infinite}
.oasis-pr-wrap:is([data-mood="working"],[data-spotlight="1"]) .oasis-pr-wave-b{animation:oasis-pr-orbit 11.4s linear infinite}
.oasis-pr-wrap[data-mood="waiting"] .oasis-pr-veil-wrap{filter:drop-shadow(0 0 2.4px var(--oasis-ring-glow,rgba(228,190,132,.26)))}
.oasis-pr-wrap[data-mood="waiting"] .oasis-pr-veil{opacity:.74}
.oasis-pr-wrap[data-mood="waiting"] .oasis-pr-wave-a{animation:oasis-pr-orbit 10.2s linear infinite}
.oasis-pr-wrap[data-mood="waiting"] .oasis-pr-wave-b{animation:oasis-pr-orbit 13.8s linear infinite}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="2"] .oasis-pr-prog{stroke-width:1.24;opacity:.38;filter:none}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="2"] .oasis-pr-veil-wrap{filter:drop-shadow(0 0 3.2px var(--oasis-ring-glow,rgba(96,184,255,.34)))}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="2"] .oasis-pr-veil{opacity:.90}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="2"] .oasis-pr-wave-a{animation-duration:7.2s}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="2"] .oasis-pr-wave-b{animation-duration:9.8s}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-prog{stroke-width:1.30;opacity:.42;filter:none}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-veil-wrap{filter:drop-shadow(0 0 3.6px var(--oasis-ring-glow,rgba(96,184,255,.38)))}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-veil{opacity:.96}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-wave-a{animation-duration:6.2s}
.oasis-pr-wrap[data-mood="working"][data-speed-tier="3"] .oasis-pr-wave-b{animation-duration:8.4s}
.oasis-pr-wrap.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-prog{stroke-width:1.42;opacity:.56;filter:drop-shadow(0 0 2.8px var(--oasis-ring-glow,rgba(96,184,255,.30)))}
.oasis-pr-wrap.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-veil-wrap{filter:drop-shadow(0 0 3.8px var(--oasis-ring-glow,rgba(96,184,255,.38)))}
.oasis-pr-wrap.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-veil{opacity:1}
.oasis-pr-comet-halo{fill:var(--oasis-comet,#8AB4F8);opacity:0;transition:cx .85s cubic-bezier(.22,1,.36,1),cy .85s cubic-bezier(.22,1,.36,1),opacity .28s ease}
.oasis-pr-comet{fill:var(--oasis-comet,#8AB4F8);opacity:.38;transition:cx .85s cubic-bezier(.22,1,.36,1),cy .85s cubic-bezier(.22,1,.36,1),opacity .28s ease}
.oasis-pr-comet-core{fill:var(--oasis-comet-core,#fff);opacity:.82;transition:cx .85s cubic-bezier(.22,1,.36,1),cy .85s cubic-bezier(.22,1,.36,1),opacity .28s ease}
.oasis-pr-wrap:is([data-mood="typing"],[data-mood="working"],[data-mood="waiting"],[data-spotlight="1"]) .oasis-pr-comet-halo{opacity:.24}
.oasis-pr-wrap:is([data-mood="typing"],[data-mood="working"],[data-mood="waiting"],[data-spotlight="1"]) .oasis-pr-comet{opacity:.84}
.oasis-pr-spotbadge{position:absolute;right:14px;top:calc(-8px - var(--oasis-deck-lift,0px));bottom:auto;padding:3px 9.5px;border-radius:999px;font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;background:var(--oasis-glass-surface,var(--oasis-glass-bg,var(--popover,#222)));backdrop-filter:blur(14px) saturate(145%);-webkit-backdrop-filter:blur(14px) saturate(145%);color:var(--oasis-fg,var(--foreground,#fff));border:1px solid var(--oasis-border,rgba(128,128,128,.24));box-shadow:var(--oasis-hi-edge,none),var(--oasis-shadow,0 4px 14px -3px rgba(0,0,0,.24));opacity:0;transform:translateY(calc(-100% + 3px));transition:opacity .18s ease,transform .18s ease}
.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-spotbadge{opacity:1;transform:translateY(-100%)}
.oasis-pr-wrap[data-flat="1"] .oasis-pr-track{stroke:transparent}
.oasis-pr-wrap[data-flat="1"][data-mood="idle"]:not([data-focused="1"]):not([data-spotlight="1"]) :is(.oasis-pr-track,.oasis-pr-prog,.oasis-pr-veil,.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core),.oasis-pr-wrap[data-hide-comet="1"]:not([data-spotlight="1"]) :is(.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core){opacity:0}
.oasis-pr-wrap[data-flat="1"][data-mood="idle"]:not([data-focused="1"]):not([data-spotlight="1"]) .oasis-pr-veil-wrap{filter:none}
.oasis-pr-wrap[data-flat="1"][data-mood="idle"]:not([data-focused="1"]):not([data-spotlight="1"]) :is(.oasis-pr-wave-a,.oasis-pr-wave-b){animation:none}
.oasis-pr-wrap[data-resizing="1"] :is(.oasis-pr-prog,.oasis-pr-veil,.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core){transition:none!important}
@media (prefers-reduced-motion:reduce){.oasis-pr-track,.oasis-pr-prog,.oasis-pr-veil-wrap,.oasis-pr-veil,.oasis-pr-wave-a,.oasis-pr-wave-b,.oasis-pr-comet,.oasis-pr-comet-halo,.oasis-pr-comet-core,.oasis-pr-spotbadge{transition:none!important;animation:none!important}.oasis-pr-veil{opacity:0!important}.oasis-pr-veil-wrap{filter:none!important}}
`;

export interface PerimeterRingRenderState {
  pct: number; usedLabel?: string; limitLabel?: string; contextLabel?: string; themeSlug: string; isDark: boolean;
  accentHex?: string; beamStops?: readonly [string, string, string, string];
  pianoActive?: boolean; hideComet?: boolean; cometEdge?: 'top' | 'bottom'; spotlight?: boolean; flat?: boolean; focused?: boolean; mood?: PerimeterRingMood; phase?: number; tokensPerSec?: number;
}

/** Feather-light SVG hairline + aspect-compensated C¹ smooth liquid ripple veil (`0 fps` at rest). */
export class PerimeterRingController {
  readonly element: HTMLDivElement;
  private readonly grad: SVGLinearGradientElement;
  private readonly stops: readonly [SVGStopElement, SVGStopElement, SVGStopElement, SVGStopElement];
  private readonly rects: SVGRectElement[];
  private readonly progRect: SVGRectElement;
  private readonly halo: SVGCircleElement; private readonly dot: SVGCircleElement; private readonly core: SVGCircleElement;
  private readonly badge: HTMLDivElement; private geom: RoundedRectGeom = { x: 1, y: 1, w: 598, h: 94, r: 16 }; private sized = false;
  private glintPos = 18; private lastXRatio = 0.5; private phaseIdx = 0; private baseMood: PerimeterRingMood = 'idle'; private cometEdge: 'top' | 'bottom' = 'top';
  private resizeClearTimer: ReturnType<typeof setTimeout> | null = null;
  private typingResetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(doc: Document = document, idSuffix = 'main') {
    const gradId = `oasis-pr-grad-${idSuffix}`;
    const mk = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>) => {
      const n = doc.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    const mkDiv = (cls: string) => { const d = doc.createElement('div'); d.className = cls; return d; };
    this.element = mkDiv('oasis-pr-wrap');
    const svg = mk('svg', { class: 'oasis-pr-svg', 'aria-hidden': 'true' }), defs = mk('defs', {});
    this.grad = mk('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    this.stops = (['0%', '34%', '68%', '100%'] as const).map((offset) => { const s = mk('stop', { offset }); this.grad.appendChild(s); return s; }) as [SVGStopElement, SVGStopElement, SVGStopElement, SVGStopElement];
    defs.append(this.grad); svg.appendChild(defs);
    const track = mk('rect', { class: 'oasis-pr-track', pathLength: '100' });
    this.progRect = mk('rect', { class: 'oasis-pr-prog', pathLength: '100', 'stroke-dasharray': '100', 'stroke-dashoffset': '0' }); this.progRect.style.stroke = `url(#${gradId})`;
    this.rects = [track, this.progRect]; svg.append(...this.rects);
    this.halo = mk('circle', { class: 'oasis-pr-comet-halo', r: '6.0' }); this.dot = mk('circle', { class: 'oasis-pr-comet', r: '2.55' }); this.core = mk('circle', { class: 'oasis-pr-comet-core', r: '1.15' });
    svg.append(this.halo, this.dot, this.core);
    const veilWrap = mkDiv('oasis-pr-veil-wrap'), veil = mkDiv('oasis-pr-veil'), squish = mkDiv('oasis-pr-squish');
    veilWrap.setAttribute('aria-hidden', 'true');
    squish.append(mkDiv('oasis-pr-wave-a'), mkDiv('oasis-pr-wave-b'));
    veil.appendChild(squish); veilWrap.appendChild(veil);
    this.badge = mkDiv('oasis-pr-spotbadge');
    this.element.append(svg, veilWrap, this.badge);
  }

  private computeGlint(xRatio: number): number {
    return this.cometEdge === 'bottom' ? computeBottomEdgeGlintPct(this.geom, xRatio) : computeTopEdgeGlintPct(this.geom, xRatio);
  }
  resize(width: number, height: number, borderRadius: number, suppressTransition = true): void {
    const wIn = Number.isFinite(width) ? width : this.geom.w + 2, hIn = Number.isFinite(height) ? height : this.geom.h + 2, rIn = Number.isFinite(borderRadius) ? borderRadius : this.geom.r;
    const inset = 1.0, rw = Math.max(10, wIn - inset * 2), rh = Math.max(10, hIn - inset * 2);
    const rr = Math.min(Math.max(4, rIn), rw / 2, rh / 2);
    const changed = !this.sized || Math.abs(rw - this.geom.w) > 0.5 || Math.abs(rh - this.geom.h) > 0.5 || Math.abs(rr - this.geom.r) > 0.5;
    if (!changed) return;
    if (this.sized && suppressTransition) {
      this.element.setAttribute('data-resizing', '1');
      if (this.resizeClearTimer !== null) clearTimeout(this.resizeClearTimer);
      this.resizeClearTimer = setTimeout(() => { this.resizeClearTimer = null; this.element.removeAttribute('data-resizing'); }, 64);
    }
    this.sized = true;
    this.geom = { x: inset, y: inset, w: rw, h: rh, r: rr };
    const sy = Math.max(0.24, Math.min(1, Math.pow(Math.max(1, rh) / Math.max(1, rw), 0.68)));
    const diam = Math.ceil(Math.hypot(rw, rh / sy) * 1.12);
    this.element.style.setProperty('--oasis-pr-r', `${(rr + 0.85).toFixed(2)}px`);
    this.element.style.setProperty('--oasis-pr-d', `${diam}px`);
    this.element.style.setProperty('--oasis-pr-sy', sy.toFixed(3));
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

  /** Smoothly tracks comet xRatio on Band beats without strobing gradient angles. */
  pulseBeat(xRatio = 0.5): void {
    this.lastXRatio = Math.max(0.05, Math.min(0.95, Number.isFinite(xRatio) ? xRatio : 0.5));
    this.glintPos = this.computeGlint(this.lastXRatio);
    this.syncComet(this.glintPos);
  }

  /** Smoothly deepens border luminosity while typing (`0` gradient angle snapping, `0` phase jump). */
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
    const st = this.element.style;
    st.setProperty('--oasis-ring-glow', stops.glow); st.setProperty('--oasis-pr-c1', stops.c1); st.setProperty('--oasis-pr-c2', stops.c2);
    st.setProperty('--oasis-pr-c3', stops.c3); st.setProperty('--oasis-pr-c4', stops.c4); st.setProperty('--oasis-pr-pearl', stops.sheen);
    st.setProperty('--oasis-comet', stops.comet); st.setProperty('--oasis-comet-core', stops.cometCore); st.setProperty('--oasis-ring-track', stops.track);
    this.element.setAttribute('data-dark', state.isDark ? '1' : '0');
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
