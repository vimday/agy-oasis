import type { ScenePreset } from '@agy-oasis/protocol/browser';

export type SceneArtScheme = 'dark' | 'light';
export interface SceneArtTheme { bg0?: string; bg1?: string; well?: string; ink?: string; mut?: string; ac?: string }
const h6 = (v?: string) => v?.replace(/^#/, '').match(/^[0-9a-f]{6}$/i)?.[0];

const rep = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const lg = (id: string, a: string, b: string) => `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="#${a}"/><stop offset="1" stop-color="#${b}"/></linearGradient>`;
const P = (d: string, a = '') => `<path d="${d}"${a}/>`;
const C = (x: number, y: number, r: number, a = '') => `<circle cx="${x}" cy="${y}" r="${r}"${a}/>`;
const R = (x: number, y: number, w: number, h: number, rx: number, a = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"${a}/>`;
const st = (c: string, o: string, w: string, cap = 0) => ` stroke="#${c}" stroke-opacity="${o}" stroke-width="${w}"${cap ? ' stroke-linecap="round"' : ''}`;
const fl = (c: string, o = '') => ` fill="#${c}"${o ? ` opacity="${o}"` : ''}`;

const PAL = {
  dark: {
    bg0: '1c1f29', bg1: '13151c', well: '0e1016', ink: 'ebeff7', mut: '8c96ac', ln: 'ffffff', ac: '7aa2f7',
    d0: '2c3242', d1: '171a23', kw0: '2d3240', kw1: '242936', kl: '1a1e28',
    kh0: '3b4c72', kh1: '2a3652', kb0: '171a23', kb1: '101219', ks: '3b4154',
  },
  light: {
    bg0: 'f7f8fb', bg1: 'edeff4', well: 'e3e6ee', ink: '171b24', mut: '646e82', ln: '171b24', ac: '2563eb',
    d0: 'ffffff', d1: 'dfe3ec', kw0: 'ffffff', kw1: 'f4f6fa', kl: 'dfe3ec',
    kh0: 'e5eeff', kh1: 'd3e2fd', kb0: '2b3140', kb1: '181c26', ks: 'cfd5e2',
  },
} as const;
type Pal = Record<keyof typeof PAL.dark, string>;

function frame(p: Pal, dk: boolean, defs = '') {
  return `<defs>${lg('bg', p.bg0, p.bg1)}${defs}</defs>`
    + P('M0 0h320v150H0z', ' fill="url(#bg)"') + P('M0 .5H320', st('ffffff', dk ? '.09' : '.95', '1'))
    + P('M14 14h6M14 14v6M306 14h-6M306 14v6', st(p.ln, dk ? '.14' : '.12', '.75', 1));
}

function zen(p: Pal, dk: boolean) {
  const hi = dk ? '.1' : '.09', mid = dk ? '.22' : '.19';
  const ticks = rep(9, (i) => P(`M${32 + i * 14} ${96 - (i % 4 ? 3.5 : 7)}v${i % 4 ? 3.5 : 7}`, st(p.ln, i % 4 ? hi : mid, '.8', 1)));
  return frame(p, dk, lg('disc', p.d0, p.d1))
    + P('M0 96h320v54H0z', fl(p.well, dk ? '.62' : '.48')) + P('M0 96H320', st(p.ln, mid, '.85')) + ticks
    + P('M32 68h74', st(p.ln, hi, '.85', 1)) + C(32, 68, 2.2, fl(p.mut, '.68')) + C(106, 68, 1.5, fl(p.ln, mid))
    + C(214, 72, 50, ` fill="none"${st(p.ln, hi, '.85')}`) + C(214, 72, 35, ` fill="none"${st(p.ln, mid, '.95')}`)
    + C(214, 72, 26.5, ` fill="none"${st(p.ln, hi, '.7')} stroke-dasharray="1.5 3.5"`)
    + C(214, 72, 21, ` fill="url(#disc)"${st(p.ink, dk ? '.52' : '.42', '1')}`)
    + C(221, 67, 13.5, fl(p.bg1, dk ? '.92' : '.86')) + P('M178 110h72M194 119h40M204 128h20', st(p.ln, mid, '.9', 1));
}

function studio(p: Pal, dk: boolean) {
  const gr = dk ? '.08' : '.075';
  const w = 'M30 105C72 105 94 74 136 76S186 92 224 62C246 46 266 54 290 52';
  const g = 'M30 112C76 112 106 90 148 92S204 100 290 78';
  return frame(p, dk, `<linearGradient id="vw" x2="0" y2="1"><stop stop-color="#${p.ac}" stop-opacity="${dk ? '.14' : '.11'}"/><stop offset="1" stop-color="#${p.ac}" stop-opacity="0"/></linearGradient>`)
    + R(30, 29, 260, 2, 1, fl(p.ln, gr)) + R(30, 29, 98, 2.5, 1.25, fl(p.ink, dk ? '.32' : '.26'))
    + R(30, 41, 260, 2, 1, fl(p.ln, gr)) + R(30, 41, 166, 2.5, 1.25, fl(p.ac, dk ? '.58' : '.52'))
    + rep(5, (i) => P(`M${30 + i * 65} 54v64`, st(p.ln, gr, '.75')))
    + P('M30 118h260', st(p.ln, dk ? '.14' : '.12', '.85')) + P('M30 118v5M95 118v4M160 118v4M224 118v5M290 118v5', st(p.ln, dk ? '.26' : '.22', '.85', 1))
    + P(`${w}V118H30Z`, ' fill="url(#vw)"') + P(g, ` fill="none"${st(p.ln, dk ? '.16' : '.14', '1', 1)}`)
    + P(w, ` fill="none"${st(p.ink, dk ? '.88' : '.82', '1.75', 1)}`) + C(136, 76, 3.2, `${fl(p.bg0)}${st(p.ink, dk ? '.62' : '.52', '1.15')}`)
    + P('M224 62v56', `${st(p.ac, '.42', '.9')} stroke-dasharray="2 3"`)
    + C(224, 62, 6.2, `${fl(p.bg0)} stroke="#${p.ac}" stroke-width="1.5"`) + C(224, 62, 2.3, fl(p.ac));
}

function stage(p: Pal, dk: boolean) {
  const whites = rep(12, (i) => {
    const x = 34 + i * 21.2, hit = i === 4 || i === 7;
    return R(x, 60, 19.2, 62, 2.6, ` fill="url(#${hit ? 'kh' : 'kw'})"${st(hit ? p.ac : p.ks, hit ? (dk ? '.72' : '.62') : (dk ? '.75' : '.85'), '.8')}`)
      + R(x + 1, 117.5, 17.2, 3.2, 1.4, fl(hit ? p.ac : p.kl, hit ? '.28' : '.65')) + (hit ? R(x + 6.6, 110.5, 6, 2.2, 1.1, fl(p.ac, '.95')) : '');
  });
  const blacks = rep(11, (i) => (i === 2 || i === 6 || i === 9 ? '' : R(47.4 + i * 21.2, 60, 12.2, 36, 2, ` fill="url(#kb)"${st(p.ks, dk ? '.52' : '.28', '.7')}`)));
  return frame(p, dk, lg('kw', p.kw0, p.kw1) + lg('kh', p.kh0, p.kh1) + lg('kb', p.kb0, p.kb1))
    + P('M34 36C82 22 128 48 176 34S248 24 286 36', ` fill="none"${st(p.ln, dk ? '.16' : '.14', '1', 1)}`)
    + P('M34 39C86 50 134 24 186 37S252 45 286 33', ` fill="none"${st(p.ink, dk ? '.48' : '.38', '1.35', 1)}`)
    + C(128, 34, 1.9, fl(p.ac, '.75')) + C(186, 37, 2.4, fl(p.ac, '.95'))
    + R(28, 54, 264, 74, 7, `${fl(p.well)}${st(p.ln, dk ? '.13' : '.1', '.85')}`) + P('M35 129.5h250', st('000000', dk ? '.36' : '.08', '1.5', 1)) + whites + blacks;
}

const renderers = { zen, studio, stage };
const sources = new Map<string, string>();

export function sceneArt(scene: ScenePreset, scheme: SceneArtScheme = 'dark', t?: SceneArtTheme): string {
  const o: Partial<Record<keyof SceneArtTheme, string>> = {};
  if (t) for (const k of ['bg0', 'bg1', 'well', 'ink', 'mut', 'ac'] as const) { const v = h6(t[k]); if (v) o[k] = v; }
  const key = Object.keys(o).length ? `${scene}:${scheme}:${JSON.stringify(o)}` : `${scene}:${scheme}`;
  const cached = sources.get(key);
  if (cached) return cached;
  const p: Pal = Object.keys(o).length ? { ...PAL[scheme], ...o } : PAL[scheme];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 150" width="320" height="150">${renderers[scene](p, scheme === 'dark')}</svg>`;
  const source = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/\n\s*/g, ''));
  if (sources.size > 64) sources.clear();
  sources.set(key, source);
  return source;
}
