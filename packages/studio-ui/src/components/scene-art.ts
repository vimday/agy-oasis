import type { ScenePreset } from '@agy-oasis/protocol/browser';

// Standalone vector prints. Each one is decoded once and shared by the two mode selectors.
const round = (n: number) => Math.round(n * 10) / 10;
const repeat = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const field = (id: string, colors: string, x = 0, y = 1) => {
  const stops = colors.split(' ');
  return `<linearGradient id="${id}" x2="${x}" y2="${y}">${stops.map((fill, i) =>
    `<stop offset="${round(i / (stops.length - 1))}" stop-color="#${fill}"/>`).join('')}</linearGradient>`;
};
const glow = (tint: string) => `<radialGradient id="g">
  <stop stop-color="#${tint}" stop-opacity=".7"/><stop offset="1" stop-color="#${tint}" stop-opacity="0"/>
</radialGradient>`;
const stars = repeat(26, (i) =>
  `<circle cx="${(7 + i * 73) % 320}" cy="${(9 + i * i * 13) % 84}" r="${i % 5 ? .62 : 1.2}" opacity=".${3 + i % 7}"/>`);

function zen() {
  return `<defs>
    ${field('sky','175359 62a99e f2e6b4')}${field('water','a9d7bc 408783 104350')}${glow('ffefbf')}
  </defs>
  <path fill="url(#sky)" d="M0 0h320v94H0z"/>
  <circle fill="url(#g)" cx="185" cy="65" r="93"/>
  <g fill="none" stroke="#f9ffe9" opacity=".28"><circle cx="185" cy="65" r="45"/><circle cx="185" cy="65" r="52" opacity=".66"/></g>
  <circle fill="#fff5cd" cx="185" cy="65" r="33"/>
  <path fill="#89b9a4" d="M0 65L64 49 90 60 115 48 166 81 196 74 211 77 246 59 262 60 301 40 320 49V99H0Z"/>
  <path fill="#498b82" d="M0 36Q42 32 69 57T118 72Q139 69 166 87H0ZM165 89Q212 86 238 73T291 65L320 61V94Z"/>
  <path fill="#286968" d="M0 51Q28 45 52 64T108 79L147 92H0ZM211 92Q242 83 258 74T320 57V92Z"/>
  <path fill="url(#water)" d="M0 90h320v60H0Z"/>
  <path fill="#174e50" d="M0 56Q24 53 69 78L126 91 0 95ZM320 69Q283 76 268 84L235 92 320 95Z"/>
  <g fill="#fff6c7">${repeat(19, i => `<ellipse cx="${182 + i * 29 % 11}" cy="${round(91 + i * 1.25 + i * i * .104)}" rx="${round((39 - i * 1.7) * (.46 + (13 * i % 8) / 15))}" ry=".65" opacity="${round(.96 - i * .038)}"/>`)}</g>
  <path stroke="#d6ebd0" opacity=".6" d="M39 100h51m-18 9h36m114-12h47m-30 11h29m-65 23h17m-116-4h39"/>
  <path fill="#0e3841" d="M0 93Q18 93 29 102Q58 101 101 117L0 121ZM320 100L272 114 238 120 320 125Z"/>
  <g fill="#092a34"><path d="M0 112Q24 108 49 123L88 136 116 150H0ZM320 114Q285 116 278 128L229 139 211 150H320Z"/>
  ${repeat(17, i => `<path transform="translate(${i < 9 ? i * 7 : 320 - (i - 9) * 7} ${102 + i % 9 * 1.7}) scale(${round(1.6 - i % 9 * .15 + i * 7 % 3 * .16)})" d="M0-34 3-19 1-20 5-11 3-12 7 0H-7L-3-12-5-11-1-20-3-19Z"/>`)}
  <path d="M127 105h17l-4 3h-9zM135 88v16h-6zM136 92l6 12h-6z"/><path d="M127 110h18m-14 3h8" stroke="#174647"/>
  <path d="M96 39q6-1 9 3 2-6 9-6m5-11q4 0 6 3 2-4 5-4" stroke="#1b4c4c" fill="none" stroke-width="1.3" stroke-linecap="round"/></g>`;
}

function studio() {
  // The observatory keeps watch as tasks run in the background.
  return `<defs>
    ${field('sky','0b1130 203f77 468ec0 9adcd9',.2,1)}${field('orb','fffcda bdf7ed 73cce7 315ead 202b62',.38,.98)}
    ${field('trail','529ce0 72ebeb fff9d3',1,.12)}
    ${glow('4cceff')}
  </defs>
  <path fill="url(#sky)" d="M0 0h320v150H0z"/>
  <circle fill="url(#g)" cx="181" cy="56" r="116" opacity=".62"/>
  <g fill="#d8edff">${stars}</g>
  <g transform="translate(181 56) rotate(-19)" fill="none">
    ${repeat(4, i => `<ellipse rx="${52 + 30 * i}" ry="${17 + 13 * i}" stroke="#b3f5ff" stroke-opacity=".${5 - i}" stroke-width=".8"/>`)}
    <path d="M-112 0A112 43 0 0 1 92 -24" stroke="#98dade" opacity=".73" stroke-dasharray="1 6" stroke-width="2"/>
    <circle r="33" fill="url(#orb)" stroke="#dffcf9" stroke-opacity=".75"/>
    <path d="M-52 0a52 17 0 1 0 104 0" stroke="#abfbff" stroke-width="1.6"/>
    <path d="M-82 0a82 30 0 0 0 128 24" stroke="url(#trail)" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M-112 0a112 43 0 0 0 214 17" stroke="url(#trail)" stroke-width="1.35"/>
    <g fill="#fff9da"><circle cx="46" cy="24" r="4.6"/><circle cx="102" cy="17" r="2.8"/><circle cx="-52" cy="0" r="2.8"/></g>
    <circle cx="46" cy="24" r="8.5" stroke="#fffacc" stroke-opacity=".6"/>
    <circle cx="-64" cy="-18.5" r="6.2" fill="#80e0ef" stroke="#e9ffff"/>
    <circle cx="-111" cy="5.5" r="3.6" fill="#c0f4ff"/>
  </g>
  <path fill="#fffbd8" d="M69 23l1.2 5.8 5.8 1.2-5.8 1.2L69 37l-1.2-5.8L62 30l5.8-1.2ZM259 67l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z"/>
  <path fill="#497eb1" d="M0 78l39 12 23-12 76 34 26-11 17 6 55-17 12 4 39-18 33 10v64H0Z"/>
  <path fill="#2b5689" d="M0 61l78 39 33-6 64 29 44-12 49-22 11 4 41-28v85H0Z"/>
  <path fill="#193860" d="M0 83q52 29 102 29t97 22l70-29 51-15v60H0Z"/>
  <g fill="#0c1d39">
    <path d="M0 116q18 3 40-4l63-2q40 19 62 21l49 12 106-36v43H0Z"/>
    <path d="M46 114V99H68V89h32v26ZM69 87a15 15 0 0 1 30 0Z"/>
    <path d="M86 83l21-16" stroke="#0c1d39" stroke-width="6"/>
    <path d="M104 66l6 8m-19-1 3 5 3 8" stroke="#93cfe6" stroke-width="1.5"/>
    <path stroke="#6189ba" d="M67 88h34m-56 11h22"/>
    <path fill="#ffdda0" d="M51 103h3v4h-3zm6 0h3v4h-3zm6 0h3v4h-3zm9-11h3v3h-3zm5 0h3v3h-3zm5 0h3v3h-3zm7 11h5v9h-5z"/>
    ${repeat(11, i => `<path transform="translate(${320 - i * 9} ${114 + i * 3}) scale(${round(1.45 - i * .09 + i % 3 * .14)})" d="M0-28 4-13 2-14 6-5 3-6 7 3H-7L-3-6-6-5-2-14-4-13Z"/>`)}
  </g>
  <path fill="#081328" d="M0 99q35 16 60 19l94 32H0Zm320 17-72 17-53 17h125Z"/>`;
}

function stage() {
  // Keys follow the same cubic curve at the fallboard, fronts and accidentals.
  const point = (x: number, depth: number) => {
    const y = 94 - 33 * Math.sin(x / 79 - .35) + 7 * Math.sin(x / 38);
    return [round(x + (x - 172) * depth * .29 - depth * 17), round(y + depth * (43 + x * .08))].join(' ');
  };
  const key = (x: number, w: number, depth: number) => {
    const top = [x, x + w / 2, x + w].map((p) => point(p, 0));
    const end = [x + w, x + w / 2, x].map((p) => point(p, depth));
    return 'M' + top.concat(end).join(' ') + 'Z';
  };
  return `<defs>
    ${field('sky','391d46 97405b f78667 ffb966',.15,1)}${glow('ffb477')}
    ${field('ivory','c2807f fff2d1 ffe5c3',0,1)}${field('ebony','2a162e 522843 170e26',.2,1)}
  </defs>
  <path fill="url(#sky)" d="M0 0h320v150H0z"/>
  <circle fill="url(#g)" cx="201" cy="70" r="88"/><circle cx="202" cy="69" r="32" fill="#ffdfa1"/>
  <g fill="#fff4d7">${stars}</g>
  <g fill="none" stroke="#ffddab" stroke-width=".9">
    ${repeat(11, i => `<path opacity=".${2 + i % 6}" d="M-12 ${29 + i * 6}C82 ${168 - i * 13} 119 ${-35 + i * 12} 184 ${54 + i * 3}S280 ${30 - i} 345 ${16 + i * 9}"/>`)}
  </g>
  <path fill="#291731" d="M0 99Q97 44 162 64T320 102V150H0Z"/>
  <g stroke="#502137" stroke-width=".95" stroke-linejoin="round" fill="url(#ivory)">
    ${repeat(22, i => `<path d="${key(i * 16 - 8, 16, 1)}"/>`)}
  </g>
  <g fill="url(#ebony)" stroke="#1e1226" stroke-width="1.4" stroke-linejoin="round">
    ${repeat(21, i => [2,6].includes(i % 7) ? '' : `<path d="${key(i * 16 + 3.7, 8.6, .59)}"/>`)}
  </g>
  <g fill="#ffecb9"><path d="M128 25l1.7 6.3L136 33l-6.3 1.7L128 41l-1.7-6.3L120 33l6.3-1.7zM230 16l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/></g>`;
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
