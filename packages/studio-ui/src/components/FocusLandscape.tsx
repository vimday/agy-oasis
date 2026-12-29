import { memo } from 'preact/compat';
import { useId } from 'preact/hooks';

const night = {
  sky: ['#102838', '#175057', '#4f9484', '#f1d4a1'],
  water: ['#69a991', '#154952', '#102b38'],
  haze: '#84e4b8', glow: '#fff5cf', sun: '#fff9dc', snow: '#9acebe',
  far: '#548a87', mid: '#31626b', ridge: '#1d4754',
  bank: '#12373e', island: '#08272f', crown: '#0c242a',
  aurora: '#75f4d4',
};
const day = {
  sky: ['#9ad7d0', '#bee7d6', '#f1edc7', '#ffe0ac'],
  water: ['#d2e8cd', '#8fc6b8', '#4b9693'],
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

// Postcards use literal pigments so exported SVGs have zero external variable dependencies.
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
const zenithDots = [[292, 42], [336, 26], [372, 22], [446, 30], [488, 48]] as const;
const bloomDots = [[258, 34], [318, 52], [420, 18], [468, 22], [502, 36]] as const;

// Minimalist architectural topography & horizon strata responsive to focus stage (0..5).
export const FocusLandscape = memo(function FocusLandscape({ stage, tone }: { stage: number; tone: LandscapeTone }) {
  return (
    <svg class="oasis-landscape" viewBox="0 0 520 224" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <LakeArt stage={stage} tone={tone} adaptiveColors />
    </svg>
  );
});

export function LakeArt({ tone, stage, adaptiveColors }: { tone: LandscapeTone; stage: number; adaptiveColors?: boolean }) {
  const id = useId();
  const level = Math.max(0, Math.min(5, Math.round(Number.isFinite(stage) ? stage : 0)));
  const dark = tone === 'night';
  const c = adaptiveColors && tone !== 'dusk' ? adaptive[tone] : landscapes[tone];
  const gradient = (key: string) => `url(#${id}-${key})`;
  const haloPeak = (0.28 + level * 0.03).toFixed(2);
  const auroraPeak = (0.045 + level * 0.014).toFixed(3);
  const extraStars = dark ? (level >= 5 ? 5 : level >= 3 ? 3 : 0) : 0;
  return (
    <g data-stage={String(level)}>
      <defs>
        <linearGradient id={id + '-sky'} x1="0" y1="0" x2="0" y2="1">
          {c.sky.map((color, i) => <stop key={i} offset={[0, .48, .84, 1][i]} stop-color={color} />)}
        </linearGradient>
        <linearGradient id={id + '-lake'} x1="0" y1="0" x2="0" y2="1">
          {c.water.map((color, i) => <stop key={i} offset={[0, .52, 1][i]} stop-color={color} />)}
        </linearGradient>
        {dark && <linearGradient id={id + '-aurora'} x1=".35" y1="0" x2=".65" y2="1">
          <stop stop-color={c.aurora} stop-opacity="0" />
          <stop offset=".68" stop-color={c.aurora} stop-opacity={auroraPeak} />
          <stop offset="1" stop-color={c.haze} stop-opacity="0" />
        </linearGradient>}
        <radialGradient id={id + '-halo'} cx="396" cy="76" r={String(118 + level * 5)} gradientUnits="userSpaceOnUse">
          <stop stop-color={c.glow} stop-opacity={haloPeak} />
          <stop offset=".32" stop-color={c.haze} stop-opacity={(0.12 + level * 0.016).toFixed(3)} />
          <stop offset=".68" stop-color={c.haze} stop-opacity={(0.03 + level * 0.008).toFixed(3)} />
          <stop offset="1" stop-color={c.haze} stop-opacity="0" />
        </radialGradient>
        {level >= 1 && <linearGradient id={id + '-mist'} x1="0" y1="0" x2="0" y2="1">
          <stop stop-color={c.haze} stop-opacity="0" />
          <stop offset=".55" stop-color={c.haze} stop-opacity={(0.07 + level * 0.022).toFixed(3)} />
          <stop offset="1" stop-color={c.haze} stop-opacity="0" />
        </linearGradient>}
      </defs>
      <path d="M0 0H520V144H0Z" fill={gradient('sky')} />
      {dark && <path d="M120 118C236 92 288 66 378 34S474 34 520 -8H120Z" fill={gradient('aurora')} />}
      <path d="M0 0H520V164H0Z" fill={gradient('halo')} />
      {dark && zenithDots.map(([x, y], i) => (
        <circle key={x} cx={x} cy={y} r={i % 2 ? .8 : 1.05} opacity={Math.min(0.68, (i % 2 ? 0.24 : 0.38) + level * 0.04)} fill={c.glow} />
      ))}
      {extraStars > 0 && bloomDots.slice(0, extraStars).map(([x, y], i) => (
        <circle key={x} cx={x} cy={y} r={i % 2 ? .7 : .95} opacity={0.28 + level * 0.05} fill={c.glow} />
      ))}
      {dark ? (
        <path d="M401 57a19 19 0 1 0 13 25A17.5 17.5 0 0 1 401 57Z" fill={c.sun} opacity=".9" />
      ) : (
        <circle cx="396" cy="76" r="18" fill={c.sun} opacity=".92" />
      )}
      <circle cx="396" cy="76" r="32" fill="none" stroke={c.glow} stroke-opacity={(0.12 + level * 0.02).toFixed(3)} stroke-width=".75" />
      {level >= 2 && (
        <path d="M350 76a46 46 0 0 1 92 0" fill="none" stroke={c.glow} stroke-opacity={(0.07 + level * 0.02).toFixed(3)} stroke-width=".65" stroke-dasharray={level >= 4 ? undefined : '3 4'} />
      )}
      <path d="M0 104C165 90 224 104 281 94S324 79 356 92S384 104 419 92S477 61 520 77V144H0Z" fill={c.far} />
      <path d="M0 112C136 117 232 81 292 102S386 118 426 106S480 86 520 96V144H0Z" fill={c.mid} />
      {level >= 1 && (
        <path d="M0 116C150 110 290 122 420 112S492 106 520 108V138H0Z" fill={gradient('mist')} />
      )}
      <path d="M0 122C136 118 251 99 319 119S394 125 445 118S486 101 520 108V144H0Z" fill={c.ridge} />
      <path d="M419 92C454 80 477 61 520 77M426 106C466 94 480 86 520 96M445 118C496 111 486 101 520 108" fill="none" stroke={c.snow} stroke-opacity={(0.14 + level * 0.025).toFixed(3)} stroke-width=".65" />
      {level >= 3 && (
        <path d="M140 130C236 125 332 135 446 124S498 120 520 121V142H140Z" fill={gradient('mist')} />
      )}
      <path d="M0 142H520V224H0Z" fill={gradient('lake')} />
      <path d="M0 142H520" stroke={c.glow} stroke-opacity={(0.2 + level * 0.035).toFixed(3)} stroke-width=".75" />
      <path d="M410 142C448 140 484 126 520 124V144Z" fill={c.bank} />
      <g stroke={c.sun} stroke-linecap="round">
        <path d="M368 151h56" stroke-opacity={(0.26 + level * 0.04).toFixed(2)} stroke-width="1" />
        <path d="M378 159h36" stroke-opacity={(0.17 + level * 0.03).toFixed(2)} stroke-width=".85" />
        <path d="M386 167h20" stroke-opacity={(0.12 + level * 0.025).toFixed(2)} stroke-width=".75" />
        <path d="M276 155h38M330 165h24M448 157h32M290 177h44" stroke={c.glow} stroke-opacity={(0.1 + level * 0.02).toFixed(3)} stroke-width=".7" />
        {level >= 2 && <path d="M356 175h80M372 185h48" stroke={c.glow} stroke-opacity={(0.09 + level * 0.022).toFixed(3)} stroke-width=".65" />}
        {level >= 4 && <path d="M240 163h30M436 169h38M318 191h40" stroke={c.sun} stroke-opacity={(0.1 + level * 0.022).toFixed(3)} stroke-width=".7" />}
      </g>
      <path d="M306 224C354 202 392 180 442 170S488 162 520 156V224Z" fill={c.island} />
      <path d="M350 224C398 210 448 202 520 188V224Z" fill={c.crown} />
      <path d="M350 224C398 210 448 202 520 188" fill="none" stroke={c.snow} stroke-opacity={(0.13 + level * 0.03).toFixed(3)} stroke-width={level >= 5 ? '.9' : '.65'} />
      {level >= 5 && (
        <path d="M306 224C354 202 392 180 442 170S488 162 520 156" fill="none" stroke={c.glow} stroke-opacity=".22" stroke-width=".75" />
      )}
    </g>
  );
}
