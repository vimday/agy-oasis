import { memo } from 'preact/compat';
import { useId } from 'preact/hooks';

const night = {
  sky: [
    '#102838',
    '#175057',
    '#4f9484',
    '#f1d4a1',
  ],
  water: [
    '#69a991',
    '#154952',
    '#102b38',
  ],
  haze: '#84e4b8', glow: '#fff5cf', sun: '#fff9dc', snow: '#9acebe',
  far: '#548a87', mid: '#31626b', ridge: '#1d4754',
  bank: '#12373e', island: '#08272f', crown: '#0c242a',
  aurora: '#75f4d4',
};
const day = {
  sky: [
    '#9ad7d0',
    '#bee7d6',
    '#f1edc7',
    '#ffe0ac',
  ],
  water: [
    '#d2e8cd',
    '#8fc6b8',
    '#4b9693',
  ],
  haze: '#ffedbf', glow: '#fff9dc', sun: '#fffde4', snow: '#f3f5e1',
  far: '#a3c8be', mid: '#75afa8', ridge: '#4f9390',
  bank: '#357675', island: '#1e5558', crown: '#133f42',
  aurora: '#75f4d4',
};

const dusk: typeof day = {
  sky: ['#916792', '#ea9391', '#ffca87', '#ffedb8'],
  water: ['#ffbc85', '#ad6177', '#473659'],
  haze: '#ffca77', glow: '#ffe3ad', sun: '#fff4c3', snow: '#ffe2c5',
  far: '#dc8883', mid: '#aa6478', ridge: '#874e72', bank: '#653b61',
  island: '#402d51', crown: '#271f40', aurora: '#ffdab7',
};

export const landscapes = { dawn: day, dusk, night };
export type LandscapeTone = keyof typeof landscapes;

// Postcards use literal pigments so the file has no external color dependencies.
function withTheme(palette: typeof day) {
  const result = { ...palette };
  for (const key of Object.keys(palette) as Array<keyof typeof day>) {
    if (key === 'sky' || key === 'water') {
      result[key] = palette[key].map((v, i) => `var(--focus-${key}-${i}, ${v})`);
    } else result[key] = `var(--focus-${key}, ${palette[key]})`;
  }
  return result;
}

const adaptive = { dawn: withTheme(day), night: withTheme(night) };

const pines = [[437, 163, 18], [456, 161, 36], [471, 158, 55], [493, 157, 74], [510, 159, 58]];
const stars = [[275, 51], [313, 28], [329, 76], [347, 44], [367, 16], [410, 29], [449, 18], [476, 52], [505, 28]];
const tree = 'M0 0 -3 18 -1 17 -6 29 -3 28 -9 44 -5 42 -12 56 -7 54 -15 73 -8 70 -18 89 -2 85 -2 100 2 100 2 87 17 91 8 70 14 73 7 54 11 56 5 41 9 44 3 27 6 29 1 17 3 18Z';

// The island grows one stand of trees per focus tier. No animation loop or image requests.
export const FocusLandscape = memo(function FocusLandscape({ stage, dark }: { stage: number; dark: boolean }) {
  return (
    <svg class="oasis-landscape" viewBox="0 0 520 224" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <LakeArt stage={stage} tone={dark ? 'night' : 'dawn'} adaptiveColors />
    </svg>
  );
});

export function LakeArt({ tone, stage, adaptiveColors }: { tone: LandscapeTone; stage: number; adaptiveColors?: boolean }) {
  const id = useId();
  const dark = tone === 'night';
  const c = adaptiveColors && tone !== 'dusk' ? adaptive[tone] : landscapes[tone];
  const lamp = adaptiveColors ? 'var(--focus-lamp, #ffcd7e)' : '#ffcd7e';
  const gradient = (key: string) => `url(#${id}-${key})`;
  const grove = pines.slice(0, Math.max(1, Math.min(stage, 5)));
  return (
    <g>
      <defs>
        <linearGradient id={id + '-sky'} x1="0" y1="0" x2="0" y2="1">
          {c.sky.map((color, i) => <stop key={i} offset={[0, .48, .84, 1][i]} stop-color={color} />)}
        </linearGradient>
        <linearGradient id={id + '-lake'} x1="0" y1="0" x2="0" y2="1">
          {c.water.map((color, i) => <stop key={i} offset={[0, .52, 1][i]} stop-color={color} />)}
        </linearGradient>
        {dark && <linearGradient id={id + '-aurora'} x1=".4" y1="0" x2=".6" y2="1">
          <stop stop-color={c.aurora} stop-opacity="0" />
          <stop offset=".71" stop-color={c.aurora} stop-opacity=".17" />
          <stop offset="1" stop-color={c.haze} stop-opacity="0" />
        </linearGradient>}
        <radialGradient id={id + '-halo'}>
          <stop stop-color={c.glow} stop-opacity=".88" />
          <stop offset=".3" stop-color={c.haze} stop-opacity=".42" />
          <stop offset="1" stop-color={c.haze} stop-opacity="0" />
        </radialGradient>
      </defs>
      <path d="M0 0H520V145H0Z" fill={gradient('sky')} />
      {dark && <g fill={gradient('aurora')}>
        <path d="M110 118C243 92 261 82 349 38S470 49 525 -25H96Z" />
        <path d="M153 92Q335 34 418 16T512 -26H128Z" opacity=".68" />
      </g>}
      <ellipse cx="395" cy="81" rx="111" ry="95" fill={gradient('halo')} />
      {dark && stars.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 ? .85 : 1.2} opacity={i % 2 ? .65 : .9} fill={c.glow} />)}
      {dark ? (
        <path d="M400 51a22 22 0 1 0 16 28A20 20 0 0 1 400 51Z" fill={c.sun} />
      ) : <circle cx="395" cy="73" r="22" fill={c.sun} />}
      {dark && <path d="m415 60 1 4 4 1-4 1-1 4-1-4-4-1 4-1zm-86-17 1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill={c.glow} />}
      <circle cx="395" cy="73" r="28" fill="none" stroke={c.glow} stroke-opacity=".22" stroke-width=".7" />
      <path d="M276 65h22l8-2 29 2zm145-23 11-2 32 2zm-64 52 31-3 32 3zm-76-4 19-2 32 2z" fill={c.glow} opacity=".54" />
      <path d="M0 72H212L254 106 279 97 301 106 328 93 350 103 358 100 381 112 410 94 422 98 454 76 469 82 493 64 520 74V145H0Z" fill={c.far} />
      <path d="M412 105 423 96 434 94 454 76 468 82 455 80 452 86 449 84 437 95 432 94Z" fill={c.snow} opacity=".78" />
      <path d="M467 84 493 64 520 74 503 71 496 72 492 68 485 77 484 74Z M307 104 328 93 350 103 335 99 328 96 324 100 322 98Z" fill={c.snow} opacity=".72" />
      <path d="M0 62 212 77 251 93 276 79 287 84 300 77 313 87 319 88 346 110 369 115 389 127 418 114 445 107 470 86 482 89 520 65V146H0Z" fill={c.mid} />
      <path d="m276 79 11 5 13-7 13 10 6 1 12 10-17-8-5 2-10-11-11 10 1-5-8 3z" fill={c.snow} opacity=".72" />
      <path d="M0 60 235 95Q270 114 290 112T365 129L388 139 418 131Q445 122 454 112T520 91V146H0Z" fill={c.ridge} />
      <path d="M0 138H520V224H0Z" fill={gradient('lake')} />
      <path d="M0 96 230 109 269 119Q308 120 326 131L374 140 295 143 0 155ZM405 140 448 128 478 117 520 109V143Z" fill={c.bank} />
      <g fill={c.bank}>
        {Array.from({ length: 32 }, (_, i) => {
          const x = 419 + i * 3.35;
          const height = 3 + i * .45 + (i * 17 % 11);
          const y = 139 - i * .88;
          return <path key={i} d={tree} transform={`translate(${x} ${y - height}) scale(${height / 100})`} />;
        })}
      </g>
      <g fill={c.sun} opacity=".78">
        {Array.from({ length: 13 }, (_, i) => {
          const w = 3 + (i * 31 % 19) * (1.8 - i * .11);
          return <ellipse key={i} cx={395 + (i * 21 % 13) - 6} cy={140 + i * 2.4 + i * i * .12} rx={w} ry={i < 5 ? .85 : .6} />;
        })}
      </g>
      <path d="M264 149h68m14-2h13m-56 10h64m46-6h14m-88 15h36m40 11h22m-144 9h72m10 11h29m-65 8h38" fill="none" stroke={c.glow} opacity=".38" />
      <g transform="translate(362 159)">
        <path d="M-9 0H9L5 3H-5Z" fill={c.island} />
        <path d="M0-17V-1H-7Z M1-12 7-1H1Z" fill={c.sun} opacity=".92" />
        <path d="M-13 4h22m-12 3h9m-11 3h5m-4 4h8" stroke={c.glow} stroke-width=".85" opacity=".66" />
      </g>
      <path d="M520 150Q502 144 476 155L449 157 434 164 410 167H520Z" fill={c.island} />
      <path d="M417 169 482 176 520 185V169Z" fill={c.bank} opacity=".47" />
      {grove.map(([x, y, height]) => (
        <g key={x}>
          <path d={tree} fill={c.island} transform={`translate(${x - 9} ${y - height * .61}) scale(${height / 158})`} />
          <path d={tree} fill={c.crown} transform={`translate(${x} ${y - height}) scale(${height / 100})`} />
          <path d={tree} fill={c.bank} opacity=".32" transform={`translate(${x} ${171 + height * .53}) scale(${height / 100} -${height / 190})`} />
        </g>
      ))}
      <g>
        <path d="M439 153 446 146H457L464 153V162H439Z" fill={c.island} />
        <path d="M439 153 446 146 453 153V162H439Z" fill={c.bank} />
        <path d="M437 154 446 145H458L466 154H452L446 148 440 154Z" fill={c.crown} />
        <path d="M438 153 446 145H458" fill="none" stroke={c.snow} opacity=".83" />
        <path d="M442 155h3v4h-3zm5 0h3v4h-3zm9 0h2v3h-2zm4 0h2v3h-2z" fill={dark ? lamp : c.glow} />
        {dark && <>
          <ellipse cx="446" cy="157" rx="15" ry="11" fill={gradient('halo')} opacity=".31" />
          <path d="M440 170h10m-8 3h12m-9 3h4m-11 4h11m2 0h3m-10 4h4" stroke={lamp} opacity=".65" />
        </>}
      </g>
      <path fill={c.island} d="M0 170 244 163 273 155 290 156 308 159 323 166 339 169 291 172 0 171ZM275 224Q324 206 353 213T433 202L479 191 520 183V224Z" />
      <path fill={c.crown} d="M341 224Q390 213 411 217L444 207 476 202 520 191V224Z" />
      {!dark && <path d="M358 69q4-2 7 2 2-5 7-5m-29-9q3-2 5 1 2-4 5-4" stroke={c.bank} stroke-width="1.4" fill="none" stroke-linecap="round" />}
    </g>
  );
}
