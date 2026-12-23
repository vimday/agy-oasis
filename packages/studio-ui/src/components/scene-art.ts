import type { ScenePreset } from '@agy-oasis/protocol/browser';

export type SceneArtScheme = 'dark' | 'light';

// Dual-polarity anodized & ceramic instrument plates. Cached per scene + scheme.
const rep = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const lg = (id: string, cols: string) => {
  const s = cols.split(' ');
  return `<linearGradient id="${id}" x2="0" y2="1">${s.map((c, i) => `<stop offset="${i / (s.length - 1)}" stop-color="#${c}"/>`).join('')}</linearGradient>`;
};
const rg = (id: string, cx: number, cy: number, r: number, c: string, o: string) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"><stop stop-color="#${c}" stop-opacity="${o}"/><stop offset="1" stop-color="#${c}" stop-opacity="0"/></radialGradient>`;
const P = (d: string, a = '') => `<path d="${d}"${a}/>`;
const C = (x: number, y: number, r: number, a = '') => `<circle cx="${x}" cy="${y}" r="${r}"${a}/>`;
const A = (o: string, w: string, x = '') => ` opacity="${o}" stroke-width="${w}"${x}`;

const PAL: Record<ScenePreset, Record<SceneArtScheme, string>> = {
  zen: {
    dark: '101b1d 162628 1c3133|0d1719 091113|8ee4cd|.22|8cd6c2|e8faf4|c8f2e6|.14|7ccbb7|.32|.28|.18|.4|.72|.3',
    light: 'edf2ef e7efea e1eae4|dce6e0 d2ded6|ffffff|.65|1f6558|0f5246|2a7a6b|.12|2a7a6b|.28|.32|.16|.34|.64|.28',
  },
  studio: {
    dark: '0d1421 131e31 182740|76b8ff|.24|8ab8ed|.22|7db1ed|.28|.26|c2e2ff|d6ecff|.42|c2e2ff|f2f9ff|8cc3ff',
    light: 'edf1f7 e6ecf4 e0e7f1|2663b8|.14|4a6f9e|.24|365f96|.3|.24|1c54a6|2663b8|.18|1c54a6|164285|2e6bc4',
  },
  stage: {
    dark: '181318 221a21 1b141a|f0b082|.2|e8c7aa|.28|e6dfd5 f5f0e8 ded6cb|edd3bc f9e8d6 e8c6a8|322831 1a141a 120d13|665462||e86b3a|8b737e|f0a775|df8f70|fae1c8|fff2e2',
    light: 'f4ede5 efe6dc e9ded1|ffffff|.58|7a5a48|.22|fcfaf6 ffffff f1e9df|f5dec9 fbece0 efd0b5|3a3338 252024 191518|635961|d5c6b5|d64928|9f8a7c|cc522b|bf6d4f|5c3c33|cc522b',
  },
};

function zen(s: SceneArtScheme) {
  const [top, bot, gl, go, ink, co, ha, ho, dt, hr, tk, r1, r2, r3, rf] = PAL.zen[s].split('|');
  return `<defs>${lg('a', top)}${lg('b', bot)}${rg('h', .64, .44, .5, gl, go)}</defs>`
    + P('M0 0h320v106H0z', ' fill="url(#a)"') + P('M0 106h320v44H0z', ' fill="url(#b)"') + P('M0 0h320v150H0z', ' fill="url(#h)"')
    + `<g stroke="#${ink}" fill="none" stroke-linecap="round">${P('M0 106H320', A(hr, '.9'))}`
    + P('M24 106v-7m12 7v-4m12 4v-4m12 4v-7m12 7v-4m12 4v-4m12 4v-7m12 7v-4', A(tk, '.85')) + P('M24 68h78', A(r1, '.75'))
    + C(204, 68, 52, A(r1, '.8')) + C(204, 68, 37, A(r2, '.95')) + C(204, 68, 22, A(r3, '1.15'))
    + P('M164 116h80M176 123h56M188 130h32', A(rf, '.9')) + '</g>'
    + C(204, 68, 10.5, ` fill="#${ha}" opacity="${ho}"`) + C(204, 68, 4.2, ` fill="#${co}"`) + C(24, 68, 2, ` fill="#${dt}" opacity=".62"`);
}

function studio(s: SceneArtScheme) {
  const [bg, fl, fo, dt, dp, gr, ax, gu, tr, pg, po, pr, pc, nd] = PAL.studio[s].split('|');
  const dots = rep(24, (i) => C(36 + (i % 8) * 34, 34 + Math.floor(i / 8) * 34, .9));
  const w = 'M26 106C62 106 78 52 116 58S162 96 196 72 222 58 240 58C260 58 274 72 296 68';
  return `<defs>${lg('a', bg)}<linearGradient id="f" x2="0" y2="1"><stop stop-color="#${fl}" stop-opacity="${fo}"/><stop offset="1" stop-color="#${fl}" stop-opacity="0"/></linearGradient>${rg('n', .5, .5, .5, pg, po)}</defs>`
    + P('M0 0h320v150H0z', ' fill="url(#a)"') + `<g fill="#${dt}" opacity="${dp}">${dots}</g><g stroke="#${gr}" fill="none" stroke-linecap="round">`
    + P('M22 34h276M22 68h276M22 102h276M22 126h276', A('.12', '.75'))
    + P('M22 26v100m-4-92h4m-4 34h4m-4 34h4m-4 24h4M298 34h4m-4 34h4m-4 34h4', A(ax, '.9'))
    + P('M26 112C68 112 86 80 122 86S170 104 200 82 228 66 296 70', A('.26', '1.05'))
    + P('M116 58v68M196 72v54M240 58v68', A(gu, '.85', ' stroke-dasharray="2 3"')) + '</g>'
    + P(`${w}V126H26Z`, ' fill="url(#f)"') + P(w, ` fill="none" stroke="#${tr}" stroke-width="2" stroke-linecap="round"`)
    + C(240, 58, 18, ' fill="url(#n)"') + C(240, 58, 7.5, ` fill="none" stroke="#${pr}"${A('.45', '.9')}`)
    + C(240, 58, 3.4, ` fill="#${pc}"`) + C(116, 58, 2.2, ` fill="#${nd}"`);
}

function stage(s: SceneArtScheme) {
  const [bg, gl, go, rl, ro, w, h, k, kl, ws, ld, br, bh, w1, w2, nd] = PAL.stage[s].split('|');
  const st = ws ? ` stroke="#${ws}" stroke-width=".75"` : '';
  const wh = rep(14, (i) => {
    const x = 14 + i * 21, hit = i === 5 || i === 9;
    return `<rect x="${x}" y="75" width="19.4" height="75" rx="1.4" fill="url(#${hit ? 'h' : 'w'})"${st}/>${hit ? C(x + 9.7, 138, 2.1, ` fill="#${ld}"`) : ''}`;
  });
  const bl = rep(13, (i) => [2, 6].includes(i % 7) ? '' :
    `<rect x="${27.2 + i * 21}" y="75" width="12.6" height="45" rx="1.2" fill="url(#k)"/>${P(`M${29.5 + i * 21} 116h8`, ` stroke="#${kl}"${A('.55', '.8')}`)}`);
  const bs = [12, 22, 30, 18, 26, 14].map((v, i) => `<rect x="${18 + i * 5.2}" y="${56 - v}" width="3" height="${v}" rx="1" fill="#${i === 2 ? bh : br}" opacity="${i === 2 ? .92 : .48}"/>`).join('');
  return `<defs>${lg('a', bg)}${lg('w', w)}${lg('h', h)}${lg('k', k)}${rg('m', .56, .28, .48, gl, go)}</defs>`
    + P('M0 0h320v150H0z', ' fill="url(#a)"') + P('M0 0h320v74H0z', ' fill="url(#m)"')
    + P('M0 73.5H320', ` stroke="#${rl}"${A(ro, '.9')}`) + P('M62 39h240', ` stroke="#${rl}"${A('.14', '.75')}`) + bs
    + P('M62 39C92 16 118 62 148 39S204 16 234 39 274 56 302 39', ` fill="none" stroke="#${w1}"${A('.52', '1.15', ' stroke-linecap="round"')}`)
    + P('M62 39C86 56 110 18 138 39S188 60 218 39 270 20 302 39', ` fill="none" stroke="#${w2}" stroke-width="1.75" stroke-linecap="round"`)
    + C(218, 39, 2.8, ` fill="#${nd}"`) + wh + bl;
}

const renderers = { zen, studio, stage };
const sources = new Map<string, string>();

export function sceneArt(scene: ScenePreset, scheme: SceneArtScheme = 'dark'): string {
  const key = `${scene}:${scheme}`;
  const cached = sources.get(key);
  if (cached) return cached;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 150" width="320" height="150">${renderers[scene](scheme)}</svg>`;
  const source = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/\n\s*/g, ''));
  sources.set(key, source);
  return source;
}
