import type { ScenePreset } from '@agy-oasis/protocol/browser';

// Architectural pro-instrument vector plates. Decoded once and shared across Studio, Quick Controls, and Command Palette.
const rep = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const lg = (id: string, cols: string) => {
  const s = cols.split(' ');
  return `<linearGradient id="${id}" x2="0" y2="1">${s.map((c, i) =>
    `<stop offset="${i / (s.length - 1)}" stop-color="#${c}"/>`).join('')}</linearGradient>`;
};
const rg = (id: string, cx: number, cy: number, r: number, col: string, op: number) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"><stop stop-color="#${col}" stop-opacity="${op}"/><stop offset="1" stop-color="#${col}" stop-opacity="0"/></radialGradient>`;

function zen() {
  return `<defs>${lg('a', '132426 1c3536 254543')}${lg('b', '152a2b 0e1d1f')}${rg('h', .6, .45, .48, 'b9eadc', .24)}</defs>`
    + `<path fill="url(#a)" d="M0 0h320v104H0z"/><path fill="url(#b)" d="M0 104h320v46H0z"/><path fill="url(#h)" d="M0 0h320v150H0z"/>`
    + `<g stroke="#a8ddd0" fill="none" stroke-linecap="round">`
    + `<path d="M0 104H320" opacity=".36" stroke-width=".9"/>`
    + `<path d="M36 20v84m0-3v6m40-5v4m40-4v4m160-4v4" opacity=".2" stroke-width=".8"/>`
    + `<circle cx="192" cy="68" r="52" opacity=".2" stroke-width=".75" stroke-dasharray="2 5"/>`
    + `<circle cx="192" cy="68" r="36" opacity=".42" stroke-width=".95"/>`
    + `<circle cx="192" cy="68" r="20" opacity=".72" stroke-width="1.2"/>`
    + `<path d="M192 10v8m0 100v8M134 68h8m100 0h8" opacity=".46" stroke-width=".95"/>`
    + `<path d="M192 109v22m-16-18h32m-25 7h18m-13 7h8" opacity=".32" stroke-width=".85"/></g>`
    + `<circle cx="192" cy="68" r="11" fill="#d8f5ec" opacity=".16"/>`
    + `<circle cx="192" cy="68" r="4.6" fill="#effaf6"/><circle cx="36" cy="68" r="2" fill="#89cbb9" opacity=".55"/>`;
}

function studio() {
  const dots = rep(24, (i) => `<circle cx="${34 + (i % 8) * 24}" cy="${34 + Math.floor(i / 8) * 34}" r=".85"/>`);
  return `<defs>${lg('a', '0f1726 16243b 1c304e')}`
    + `<linearGradient id="f" x2="0" y2="1"><stop stop-color="#76b8ff" stop-opacity=".26"/><stop offset="1" stop-color="#76b8ff" stop-opacity="0"/></linearGradient>`
    + `${rg('n', .5, .5, .5, 'd6ecff', .45)}</defs>`
    + `<path fill="url(#a)" d="M0 0h320v150H0z"/><g fill="#8ab8ed" opacity=".24">${dots}</g>`
    + `<g stroke="#7db1ed" fill="none" stroke-linecap="round">`
    + `<path d="M22 34h276M22 68h276M22 102h276M22 126h276" opacity=".11" stroke-width=".7"/>`
    + `<path d="M22 30v96m-4-92h4m-4 34h4m-4 34h4m-4 24h4" opacity=".26" stroke-width=".85"/>`
    + `<circle cx="236" cy="66" r="52" opacity=".18" stroke-width=".8" stroke-dasharray="2 5"/>`
    + `<path d="M202 66a34 34 0 1 1 34 34" opacity=".42" stroke-width="1.05"/>`
    + `<path d="M236 10v6m0 100v6M180 66h6m100 0h6" opacity=".3" stroke-width=".85"/>`
    + `<path d="M26 112C70 112 86 78 122 86S168 106 196 84 222 66 236 66" opacity=".26"/>`
    + `<path d="M114 58v68m76-52v52m46-60v60" opacity=".24" stroke-width=".85" stroke-dasharray="2 3"/></g>`
    + `<path d="M26 108C62 108 78 52 114 58S158 96 190 74 218 66 236 66V126H26Z" fill="url(#f)"/>`
    + `<path d="M26 108C62 108 78 52 114 58S158 96 190 74 218 66 236 66" fill="none" stroke="#c8e5ff" stroke-width="2.1" stroke-linecap="round"/>`
    + `<circle cx="236" cy="66" r="22" fill="url(#n)"/><circle cx="236" cy="66" r="8.5" fill="none" stroke="#c8e5ff" opacity=".5" stroke-width=".9"/>`
    + `<circle cx="236" cy="66" r="3.8" fill="#f0f8ff"/><circle cx="114" cy="58" r="2.2" fill="#9bcaff"/>`;
}

function stage() {
  const whites = rep(14, (i) => {
    const x = 14 + i * 21;
    const hit = i === 5 || i === 9;
    return `<rect x="${x}" y="74" width="19.5" height="76" rx="1.4" fill="url(#${hit ? 'h' : 'w'})"/>`
      + (hit ? `<circle cx="${x + 9.75}" cy="138" r="2" fill="#d97f54"/>` : '');
  });
  const blacks = rep(13, (i) => [2, 6].includes(i % 7) ? '' :
    `<rect x="${27.2 + i * 21}" y="74" width="12.6" height="46" rx="1.2" fill="url(#k)"/>`
    + `<path d="M${29.5 + i * 21} 116h8" stroke="#5c4b58" opacity=".55" stroke-width=".8"/>`);
  const bars = [12, 22, 30, 18, 26, 14].map((h, i) =>
    `<rect x="${18 + i * 5.2}" y="${56 - h}" width="3" height="${h}" rx="1" fill="${i === 2 ? '#efb381' : '#8b737e'}" opacity="${i === 2 ? .92 : .5}"/>`).join('');
  return `<defs>${lg('a', '1b151a 271d24 20171e')}${lg('w', 'e6dfd5 f5f0e8 ded6cb')}${lg('h', 'edd3bc f9e8d6 e8c6a8')}${lg('k', '2f252e 191319 120d13')}${rg('m', .56, .28, .46, 'f0b082', .22)}</defs>`
    + `<path fill="url(#a)" d="M0 0h320v150H0z"/><path fill="url(#m)" d="M0 0h320v74H0z"/>`
    + `<path d="M0 72.5H320" stroke="#e8c7aa" opacity=".28"/><path d="M62 39h240" stroke="#e8c7aa" opacity=".14" stroke-width=".75"/>${bars}`
    + `<path d="M62 39C92 15 118 63 148 39S204 15 234 39 274 57 302 39" fill="none" stroke="#df8f70" opacity=".55" stroke-width="1.15" stroke-linecap="round"/>`
    + `<path d="M62 39C86 57 110 17 138 39S188 61 218 39 270 19 302 39" fill="none" stroke="#fae1c8" stroke-width="1.8" stroke-linecap="round"/>`
    + `<circle cx="218" cy="39" r="3" fill="#fff2e2"/>${whites}${blacks}`;
}

const renderers = { zen, studio, stage };
const sources = new Map<ScenePreset, string>();

export function sceneArt(scene: ScenePreset): string {
  const cached = sources.get(scene);
  if (cached) return cached;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 150" width="320" height="150">${renderers[scene]()}</svg>`;
  const source = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/\n\s*/g, ''));
  sources.set(scene, source);
  return source;
}
