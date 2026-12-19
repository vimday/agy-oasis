import type {
  InstrumentArchetype,
  MilestoneAccessoryId,
  MilestoneTheme,
  OrigamiForm,
  SpriteTier,
} from './types.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

export interface InstrumentVisualState {
  archetype: InstrumentArchetype;
  origamiForm: OrigamiForm;
  sizePx: number;
  contextPct: number;
  status: 'idle' | 'working' | 'reading' | 'waiting' | 'complete' | 'error';
  gazeX: number; // -1..1
  blinking: boolean;
  accentHex: string;
  isDark: boolean;
}

/**
 * Procedural Zero-Asset Instrument Archetype SVG builders (strict `createElementNS`, pure DOM nodes).
 * - `orbital-glass`: Concentric frosted glass dial with live `ctx%` arc & status halo.
 * - `kanso-origami`: Refined Japanese folded-paper geometric vector (`cat` | `crane` | `fox`) with blink & gaze.
 * - `dot-matrix`: Architectural 7x5 Braun/TE monochrome dot-matrix status instrument.
 */
export function buildInstrumentSvg(doc: Document, state: InstrumentVisualState): SVGSVGElement {
  if (state.archetype === 'kanso-origami') return buildKansoOrigamiSvg(doc, state);
  if (state.archetype === 'dot-matrix') return buildDotMatrixSvg(doc, state);
  return buildOrbitalGlassSvg(doc, state);
}

function buildOrbitalGlassSvg(doc: Document, s: InstrumentVisualState): SVGSVGElement {
  const svg = el(doc, 'svg', {
    viewBox: '0 0 48 48',
    width: s.sizePx,
    height: s.sizePx,
    'aria-hidden': 'true',
  });
  const strokeInk = s.isDark ? 'rgba(240,238,233,0.78)' : 'rgba(28,25,22,0.72)';
  const subtleTrack = s.isDark ? 'rgba(240,238,233,0.16)' : 'rgba(28,25,22,0.14)';
  const glassFill = s.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.58)';
  const warnColor = s.contextPct >= 80 ? '#D97706' : s.accentHex;

  svg.appendChild(el(doc, 'circle', { cx: 24, cy: 24, r: 19, fill: glassFill, stroke: subtleTrack, 'stroke-width': 1.25 }));
  svg.appendChild(el(doc, 'circle', { cx: 24, cy: 24, r: 12.5, fill: 'none', stroke: subtleTrack, 'stroke-width': 1, 'stroke-dasharray': '2 3' }));

  const pct = Math.max(4, Math.min(100, s.contextPct));
  svg.appendChild(
    el(doc, 'circle', {
      cx: 24,
      cy: 24,
      r: 19,
      fill: 'none',
      stroke: warnColor,
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
      pathLength: 100,
      'stroke-dasharray': `${pct.toFixed(1)} ${(100 - pct).toFixed(1)}`,
      transform: 'rotate(-90 24 24)',
    }),
  );

  // Subtle iris dot shifted by gazeX
  const gx = Math.max(-2.6, Math.min(2.6, s.gazeX * 2.6));
  const coreR = s.status === 'working' ? 4.4 : s.status === 'waiting' ? 3.8 : 3.2;
  svg.appendChild(el(doc, 'circle', { cx: (24 + gx).toFixed(2), cy: 24, r: coreR, fill: warnColor, opacity: 0.9 }));
  svg.appendChild(el(doc, 'circle', { cx: (24 + gx - 1).toFixed(2), cy: 23, r: 1.1, fill: strokeInk, opacity: 0.7 }));
  return svg;
}

function buildKansoOrigamiSvg(doc: Document, s: InstrumentVisualState): SVGSVGElement {
  const svg = el(doc, 'svg', {
    viewBox: '0 0 48 48',
    width: s.sizePx,
    height: s.sizePx,
    'aria-hidden': 'true',
  });
  const paperA = s.isDark ? '#272629' : '#F8F6F1';
  const paperB = s.isDark ? '#343238' : '#ECE7DC';
  const line = s.isDark ? '#E8E4DC' : '#2D2824';
  const gx = Math.max(-1.8, Math.min(1.8, s.gazeX * 1.8));
  const eyeRy = s.blinking ? 0.25 : 1.45;

  if (s.origamiForm === 'crane') {
    svg.appendChild(el(doc, 'polygon', { points: '6,26 24,18 30,31', fill: paperB, stroke: line, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
    svg.appendChild(el(doc, 'polygon', { points: '24,18 42,14 31,29', fill: paperA, stroke: line, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
    svg.appendChild(el(doc, 'polygon', { points: '17,22 25,9 29,21', fill: paperA, stroke: line, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
    svg.appendChild(el(doc, 'polygon', { points: '24,30 33,38 15,38', fill: paperB, stroke: line, 'stroke-width': 1.3, 'stroke-linejoin': 'round' }));
    svg.appendChild(el(doc, 'ellipse', { cx: (24.5 + gx * 0.6).toFixed(2), cy: 14.5, rx: 1.2, ry: eyeRy, fill: s.accentHex }));
    return svg;
  }

  if (s.origamiForm === 'fox') {
    svg.appendChild(el(doc, 'polygon', { points: '9,10 19,19 11,27', fill: paperB, stroke: line, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
    svg.appendChild(el(doc, 'polygon', { points: '39,10 29,19 37,27', fill: paperB, stroke: line, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
    svg.appendChild(el(doc, 'polygon', { points: '11,25 24,16 37,25 24,41', fill: paperA, stroke: line, 'stroke-width': 1.45, 'stroke-linejoin': 'round' }));
    svg.appendChild(el(doc, 'line', { x1: 24, y1: 16, x2: 24, y2: 41, stroke: line, 'stroke-width': 0.9, opacity: 0.32 }));
    svg.appendChild(el(doc, 'polygon', { points: '21.5,37 26.5,37 24,41', fill: s.accentHex }));
    svg.appendChild(el(doc, 'ellipse', { cx: (18.5 + gx).toFixed(2), cy: 26, rx: 1.35, ry: eyeRy, fill: line }));
    svg.appendChild(el(doc, 'ellipse', { cx: (29.5 + gx).toFixed(2), cy: 26, rx: 1.35, ry: eyeRy, fill: line }));
    return svg;
  }

  // Default Kanso Origami Cat
  svg.appendChild(el(doc, 'polygon', { points: '11,11 20,19 11,25', fill: paperB, stroke: line, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
  svg.appendChild(el(doc, 'polygon', { points: '37,11 28,19 37,25', fill: paperB, stroke: line, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
  svg.appendChild(el(doc, 'polygon', { points: '11,22 24,17 37,22 34,37 24,41 14,37', fill: paperA, stroke: line, 'stroke-width': 1.45, 'stroke-linejoin': 'round' }));
  svg.appendChild(el(doc, 'path', { d: 'M14,37 L24,29 L34,37', fill: 'none', stroke: line, 'stroke-width': 0.85, opacity: 0.28 }));
  svg.appendChild(el(doc, 'ellipse', { cx: (18.5 + gx).toFixed(2), cy: 26.5, rx: 1.4, ry: eyeRy, fill: line }));
  svg.appendChild(el(doc, 'ellipse', { cx: (29.5 + gx).toFixed(2), cy: 26.5, rx: 1.4, ry: eyeRy, fill: line }));
  svg.appendChild(el(doc, 'polygon', { points: '22.5,31 25.5,31 24,33.2', fill: s.accentHex }));
  return svg;
}

const DOT_MATRIX_PATTERNS: Readonly<Record<InstrumentVisualState['status'], readonly string[]>> = Object.freeze({
  idle: [
    '..111..',
    '.1...1.',
    '.1.1.1.',
    '.1...1.',
    '..111..',
  ],
  working: [
    '.1.1.1.',
    '1.1.1.1',
    '.11111.',
    '1.1.1.1',
    '.1.1.1.',
  ],
  reading: [
    '11111..',
    '111....',
    '111111.',
    '1111...',
    '11111..',
  ],
  waiting: [
    '..111..',
    '.1...1.',
    '...11..',
    '.......',
    '...1...',
  ],
  complete: [
    '......1',
    '.....1.',
    '1...1..',
    '.1.1...',
    '..1....',
  ],
  error: [
    '1.....1',
    '.1...1.',
    '..1.1..',
    '.1...1.',
    '1.....1',
  ],
});

function buildDotMatrixSvg(doc: Document, s: InstrumentVisualState): SVGSVGElement {
  const svg = el(doc, 'svg', {
    viewBox: '0 0 48 36',
    width: Math.round(s.sizePx * 1.1),
    height: Math.round(s.sizePx * 0.82),
    'aria-hidden': 'true',
  });
  const bg = s.isDark ? '#141416' : '#F3F1EB';
  const border = s.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(20,20,20,0.14)';
  const offDot = s.isDark ? 'rgba(255,255,255,0.11)' : 'rgba(20,20,20,0.10)';
  const onDot = s.contextPct >= 80 ? '#D97706' : s.accentHex;

  svg.appendChild(el(doc, 'rect', { x: 1, y: 1, width: 46, height: 34, rx: 6, fill: bg, stroke: border, 'stroke-width': 1 }));
  const pat = DOT_MATRIX_PATTERNS[s.status] ?? DOT_MATRIX_PATTERNS.idle;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 7; col++) {
      const lit = pat[row]?.[col] === '1';
      svg.appendChild(
        el(doc, 'circle', {
          cx: 7.5 + col * 5.5,
          cy: 7 + row * 5.2,
          r: lit ? 1.65 : 1.15,
          fill: lit ? onDot : offDot,
        }),
      );
    }
  }
  return svg;
}

/**
 * 3-Tier Resolution-Matched Head Crown SVG Builder (`pixel16` / `pixel32` / `hd`), pure DOM nodes.
 */
export function buildCrownSvgElement(doc: Document, tier: SpriteTier, petPx: number, wRatio: number): SVGSVGElement {
  if (tier === 'pixel16') {
    const cell = Math.max(2, Math.round((petPx * 0.42) / 8));
    const svg = el(doc, 'svg', { viewBox: '0 0 8 6', width: 8 * cell, height: 6 * cell, 'shape-rendering': 'crispEdges', 'aria-hidden': 'true' });
    svg.appendChild(el(doc, 'path', { fill: '#451A03', d: 'M0 1h2v1h1V0h2v2h1V1h2v5H0z' }));
    svg.appendChild(el(doc, 'path', { fill: '#FBBF24', d: 'M1 2h1v1h1V1h2v2h1V2h1v3H1z' }));
    svg.appendChild(el(doc, 'rect', { x: 3, y: 3, width: 2, height: 1, fill: '#EF4444' }));
    return svg;
  }
  if (tier === 'pixel32') {
    const cell = Math.max(1.2, (petPx * 0.44) / 16);
    const svg = el(doc, 'svg', { viewBox: '0 0 16 12', width: Math.round(16 * cell), height: Math.round(12 * cell), 'shape-rendering': 'crispEdges', 'aria-hidden': 'true' });
    svg.appendChild(el(doc, 'path', { fill: '#451A03', d: 'M1 3h2v2h2V3h2V1h2v2h2v2h2V3h2v7H1z' }));
    svg.appendChild(el(doc, 'path', { fill: '#FBBF24', d: 'M2 4h1v2h3V4h1V2h2v2h1v2h3V4h1v4H2z' }));
    svg.appendChild(el(doc, 'rect', { x: 2, y: 8, width: 12, height: 1, fill: '#F59E0B' }));
    svg.appendChild(el(doc, 'rect', { x: 7, y: 5, width: 2, height: 2, fill: '#EF4444' }));
    svg.appendChild(el(doc, 'rect', { x: 3, y: 6, width: 1, height: 1, fill: '#38BDF8' }));
    svg.appendChild(el(doc, 'rect', { x: 12, y: 6, width: 1, height: 1, fill: '#38BDF8' }));
    return svg;
  }
  const w = Math.max(14, Math.round(petPx * wRatio));
  const svg = el(doc, 'svg', { viewBox: '0 0 64 46', width: w, height: Math.max(10, Math.round(w * 0.72)), 'aria-hidden': 'true' });
  svg.appendChild(el(doc, 'path', { d: 'M9 36 L6 16 L19 25 L32 9 L45 25 L58 16 L55 36 Z', fill: '#FCD34D', stroke: '#451A03', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
  svg.appendChild(el(doc, 'rect', { x: 9, y: 34, width: 46, height: 6.5, rx: 3.2, fill: '#D97706', stroke: '#451A03', 'stroke-width': 2.6 }));
  svg.appendChild(el(doc, 'polygon', { points: '32,20 37,26 32,32 27,26', fill: '#E11D48', stroke: '#451A03', 'stroke-width': 2.1 }));
  svg.appendChild(el(doc, 'circle', { cx: 17.5, cy: 29, r: 2.6, fill: '#38BDF8', stroke: '#451A03', 'stroke-width': 1.9 }));
  svg.appendChild(el(doc, 'circle', { cx: 46.5, cy: 29, r: 2.6, fill: '#38BDF8', stroke: '#451A03', 'stroke-width': 1.9 }));
  return svg;
}

/**
 * Procedural Milestone Prop SVG Builder for `terrarium`, `botanical`, and `bookstack` themes.
 */
export function buildMilestonePropSvg(
  doc: Document,
  accId: MilestoneAccessoryId,
  theme: MilestoneTheme,
  sizePx: number,
): SVGSVGElement | null {
  if (accId === 'none') return null;
  const sz = Math.max(16, Math.round(sizePx));
  const svg = el(doc, 'svg', { viewBox: '0 0 16 16', width: sz, height: sz, 'shape-rendering': 'crispEdges', 'aria-hidden': 'true' });

  if (theme === 'bookstack') {
    const counts: Record<string, number> = { clover: 1, ribbon: 2, note: 3, bloom: 4, crown: 5, moon: 4 };
    const colors = ['#7FA982', '#D47B6A', '#5B7FA6', '#E8D8B8', '#D9A74A'];
    const n = counts[accId] ?? 1;
    for (let i = 0; i < n; i++) {
      const y = 13 - i * 2;
      const x = i % 2 === 0 ? 2 : 3;
      svg.appendChild(el(doc, 'rect', { x: x - 1, y: y - 1, width: 12, height: 3, fill: '#4A3728' }));
      svg.appendChild(el(doc, 'rect', { x, y, width: 10, height: 1, fill: colors[i] }));
    }
    if (accId === 'moon') {
      svg.appendChild(el(doc, 'rect', { x: 6, y: 1, width: 4, height: 4, fill: '#4A3728' }));
      svg.appendChild(el(doc, 'rect', { x: 7, y: 2, width: 2, height: 2, fill: '#FDE047' }));
    }
    return svg;
  }

  if (theme === 'terrarium') {
    // Glass cloche dome + moss bed + ascending botanical stages
    svg.appendChild(el(doc, 'rect', { x: 3, y: 13, width: 10, height: 2, fill: '#6B5340' }));
    svg.appendChild(el(doc, 'rect', { x: 4, y: 11, width: 8, height: 2, fill: '#3B7A57' }));
    svg.appendChild(el(doc, 'path', { d: 'M3 13 V6 A5 5 0 0 1 13 6 V13', fill: 'rgba(200,235,245,0.22)', stroke: 'rgba(210,230,235,0.72)', 'stroke-width': 1 }));
    if (accId === 'clover' || accId === 'ribbon') {
      svg.appendChild(el(doc, 'rect', { x: 7, y: 8, width: 2, height: 3, fill: '#4ADE80' }));
      svg.appendChild(el(doc, 'rect', { x: 5, y: 7, width: 2, height: 2, fill: '#86EFAC' }));
      svg.appendChild(el(doc, 'rect', { x: 9, y: 7, width: 2, height: 2, fill: '#86EFAC' }));
    } else if (accId === 'moon') {
      svg.appendChild(el(doc, 'rect', { x: 6, y: 4, width: 4, height: 4, fill: '#FDE047' }));
      svg.appendChild(el(doc, 'rect', { x: 8, y: 5, width: 2, height: 2, fill: '#1E293B' }));
    } else {
      svg.appendChild(el(doc, 'rect', { x: 7, y: 7, width: 2, height: 4, fill: '#22C55E' }));
      svg.appendChild(el(doc, 'rect', { x: 5, y: 5, width: 6, height: 3, fill: accId === 'crown' ? '#FCD34D' : '#F9A8D4' }));
    }
    return svg;
  }

  // Default `botanical`
  svg.appendChild(el(doc, 'rect', { x: 5, y: 13, width: 6, height: 2, fill: '#8C6239' }));
  svg.appendChild(el(doc, 'rect', { x: 7, y: 9, width: 2, height: 4, fill: '#15803D' }));
  svg.appendChild(el(doc, 'rect', { x: 4, y: 7, width: 3, height: 2, fill: '#4ADE80' }));
  svg.appendChild(el(doc, 'rect', { x: 9, y: 7, width: 3, height: 2, fill: '#4ADE80' }));
  if (accId === 'note' || accId === 'bloom' || accId === 'crown') {
    svg.appendChild(el(doc, 'rect', { x: 6, y: 4, width: 4, height: 4, fill: accId === 'crown' ? '#FDE047' : '#F9A8D4' }));
  }
  return svg;
}
