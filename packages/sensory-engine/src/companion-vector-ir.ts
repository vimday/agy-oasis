export const SVG_NS = 'http://www.w3.org/2000/svg';
export type VectorCompanionId = 'pup' | 'golden' | 'whale' | 'rocky' | 'joi' | 'tars' | 'claude' | 'gemini' | 'chatgpt' | 'grok';
export type VectorCompanionMood = 'idle' | 'working' | 'reading' | 'waiting' | 'complete' | 'error' | 'sleep';
export const CA = '#F59E0B';
export const CC = '#38BDF8';
export const CG = '#34D399';
export const CR = '#E05A47';
export const CY = '#FDE047';
export const CW = '#FFF';
export const ZZ = 'M41,29h4.5l-4.5,4.5h4.5M47,20h6l-6,6h6';

export type SvgAttrs = Record<string, string | number | undefined>;
export type SvgTag = 'svg' | 'defs' | 'g' | 'path' | 'ellipse' | 'image' | 'linearGradient' | 'radialGradient' | 'stop' | 'clipPath';
export type SvgNode = readonly [tag: SvgTag, attrs?: Readonly<SvgAttrs>, children?: readonly SvgNode[]];
export interface VectorScene {
  readonly d?: readonly SvgNode[];
  readonly n: readonly SvgNode[];
}
export interface VectorRenderCtx {
  readonly mi: number;
  readonly dg: boolean;
  readonly wk: boolean;
  readonly dk: boolean;
  readonly gx: number;
  readonly bl: boolean;
  readonly ph: number;
  readonly pfx: string;
}
export type GradStop = readonly [string, string, number?];

let seq = 0;
export const nextDefPrefix = (): string => `v${++seq}_`;
export const fmt = (v: number): number => Math.round(v * 10) / 10;
export const T = (x: number, y = 0): string => `translate(${x} ${y})`;
export const R = (a: number, x = 32, y = 30): string => `rotate(${a} ${x} ${y})`;
export const U = (id: string): string => `url(#${id})`;

function st(a: SvgAttrs, f?: string, s?: string, w?: number, op?: number, tr?: string, da?: string): SvgAttrs {
  if (f) a.fill = f;
  if (s) a.stroke = s;
  if (w) a['stroke-width'] = w;
  if (op) a.opacity = op;
  if (tr) a.transform = tr;
  if (da) a['stroke-dasharray'] = da;
  return a;
}

export const W = (c: readonly SvgNode[], tr?: string, op?: number, cid?: string): SvgNode => [
  'g',
  st(cid ? { 'clip-path': U(cid) } : {}, '', '', 0, op, tr),
  c,
];
export const P = (d: string, f?: string, s?: string, w?: number, op?: number, tr?: string): SvgNode => ['path', st({ d }, f, s, w, op, tr)];
export const S = (d: string, s: string, w: number, op?: number, tr?: string): SvgNode => P(d, '', s, w, op, tr);
export const E = (cx: number, cy: number, rx: number, ry: number, f?: string, s?: string, w?: number, op?: number, tr?: string, da?: string): SvgNode => [
  'ellipse',
  st({ cx, cy, rx, ry }, f, s, w, op, tr, da),
];
export const IMG = (href: string, x: number, y: number, w: number, h: number, op?: number, tr?: string): SvgNode => [
  'image',
  st({ href, x, y, width: w, height: h, preserveAspectRatio: 'xMidYMid meet' }, '', '', 0, op, tr),
];
export const sh = (dk: boolean, rx: number): SvgNode => E(32, 58, rx, 1.7, dk ? '#000' : '#18191C', '', 0, dk ? 0.36 : 0.14);
export const spk = (x: number, y: number, s: number, f: string): SvgNode =>
  P('M0-4l1,3 3,1-3,1-1,3-1-3-3-1 3-1Z', f, '', 0, 0, `${T(x, y)} scale(${s})`);

export const grad = (id: string, dir: 'd' | 'v' | 'h' | 'r', list: readonly GradStop[]): SvgNode => {
  const c: SvgNode[] = list.map(([offset, sc, op]) => ['stop', { offset, 'stop-color': sc, 'stop-opacity': op }]);
  if (dir === 'r') return ['radialGradient', { id, cx: '.5', cy: '.5', r: '.55' }, c];
  const [x1, y1, x2, y2] = dir === 'v' ? ['.5', '1', '.5', '0'] : ['0', '0', '1', dir === 'h' ? '0' : '1'];
  return ['linearGradient', { id, x1, y1, x2, y2 }, c];
};
export const clip = (id: string, d: string): SvgNode => ['clipPath', { id }, [P(d)]];

const rootAttrs = (extra: SvgAttrs): SvgAttrs =>
  Object.assign(extra, { viewBox: '0 0 64 64', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const kids = (s: VectorScene): SvgNode[] => (s.d?.length ? [['defs', {}, s.d], ...s.n] : [...s.n]);

function mkEl(doc: Document, [t, a, c]: SvgNode): SVGElement {
  const el = doc.createElementNS(SVG_NS, t);
  if (a) for (const [k, v] of Object.entries(a)) if (v !== undefined) el.setAttribute(k, String(v));
  if (c) for (const ch of c) el.appendChild(mkEl(doc, ch));
  return el;
}

export const buildSvgFromScene = (doc: Document, scene: VectorScene, sizePx: number, id: VectorCompanionId, mood: VectorCompanionMood): SVGSVGElement =>
  mkEl(doc, ['svg', rootAttrs({ width: sizePx, height: sizePx, 'aria-hidden': 'true', 'data-oasis-vector': id, 'data-oasis-mood': mood }), kids(scene)]) as SVGSVGElement;

const esc = (s: string): string => s.replace(/["&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const ser = ([t, a, c]: SvgNode): string => {
  let o = `<${t}`;
  if (a) for (const [k, v] of Object.entries(a)) if (v !== undefined) o += ` ${k}="${esc(String(v))}"`;
  return c?.length ? `${o}>${c.map(ser).join('')}</${t}>` : `${o}/>`;
};

export const serializeSceneToDataUri = (scene: VectorScene): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ser(['svg', rootAttrs({ xmlns: SVG_NS }), kids(scene)]))}`;
