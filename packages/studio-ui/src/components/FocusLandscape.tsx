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
const tierMarks = [[430, 152, 16], [448, 150, 22], [466, 148, 28], [484, 146, 34], [502, 145, 24]] as const;

// Minimalist architectural topography & horizon strata. Focus tiers illuminate subtle elevation markers.
export const FocusLandscape = memo(function FocusLandscape({ stage, tone }: { stage: number; tone: LandscapeTone }) {
  return (
    <svg class="oasis-landscape" viewBox="0 0 520 224" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <LakeArt stage={stage} tone={tone} adaptiveColors />
    </svg>
  );
});

export function LakeArt({ tone, stage, adaptiveColors }: { tone: LandscapeTone; stage: number; adaptiveColors?: boolean }) {
  const id = useId();
  const dark = tone === 'night';
  const c = adaptiveColors && tone !== 'dusk' ? adaptive[tone] : landscapes[tone];
  const gradient = (key: string) => `url(#${id}-${key})`;
  const tier = Math.max(1, Math.min(stage, 5));
  return (
    <g>
      <defs>
        <linearGradient id={id + '-sky'} x1="0" y1="0" x2="0" y2="1">
          {c.sky.map((color, i) => <stop key={i} offset={[0, .48, .84, 1][i]} stop-color={color} />)}
        </linearGradient>
        <linearGradient id={id + '-lake'} x1="0" y1="0" x2="0" y2="1">
          {c.water.map((color, i) => <stop key={i} offset={[0, .52, 1][i]} stop-color={color} />)}
        </linearGradient>
        {dark && <linearGradient id={id + '-aurora'} x1=".35" y1="0" x2=".65" y2="1">
          <stop stop-color={c.aurora} stop-opacity="0" />
          <stop offset=".68" stop-color={c.aurora} stop-opacity=".16" />
          <stop offset="1" stop-color={c.haze} stop-opacity="0" />
        </linearGradient>}
        <radialGradient id={id + '-halo'} cx="396" cy="76" r="142" gradientUnits="userSpaceOnUse">
          <stop stop-color={c.glow} stop-opacity=".68" />
          <stop offset=".28" stop-color={c.haze} stop-opacity=".3" />
          <stop offset=".62" stop-color={c.haze} stop-opacity=".08" />
          <stop offset="1" stop-color={c.haze} stop-opacity="0" />
        </radialGradient>
      </defs>
      <path d="M0 0H520V144H0Z" fill={gradient('sky')} />
      {dark && <path d="M120 118C236 86 286 58 378 24S474 28 520 -16H120Z" fill={gradient('aurora')} />}
      <path d="M0 0H520V164H0Z" fill={gradient('halo')} />
      {dark && zenithDots.map(([x, y], i) => (
        <circle key={x} cx={x} cy={y} r={i % 2 ? .9 : 1.2} opacity={i % 2 ? .48 : .72} fill={c.glow} />
      ))}
      {dark ? (
        <path d="M401 56a20 20 0 1 0 14 26A18 18 0 0 1 401 56Z" fill={c.sun} />
      ) : (
        <circle cx="396" cy="76" r="19" fill={c.sun} />
      )}
      <circle cx="396" cy="76" r="31" fill="none" stroke={c.glow} stroke-opacity=".26" stroke-width=".75" />
      <path d="M396 36v6m0 68v6M356 76h6m68 0h6" stroke={c.glow} stroke-opacity=".28" stroke-width=".75" stroke-linecap="round" />
      <path d="M0 98C128 96 226 112 318 96S448 64 520 74V144H0Z" fill={c.far} />
      <path d="M0 106C146 102 246 120 342 106S458 78 520 88V144H0Z" fill={c.mid} />
      <path d="M0 116C168 112 272 132 374 120S468 98 520 106V144H0Z" fill={c.ridge} />
      <path d="M236 105C308 112 374 96 520 74M254 115C332 122 410 104 520 88" fill="none" stroke={c.snow} stroke-opacity=".28" stroke-width=".7" />
      <path d="M0 142H520V224H0Z" fill={gradient('lake')} />
      <path d="M0 142H520" stroke={c.glow} stroke-opacity=".34" stroke-width=".75" />
      <path d="M0 132C152 130 260 138 356 142H0ZM408 142C448 134 484 124 520 118V144H408Z" fill={c.bank} />
      <g stroke={c.sun} stroke-linecap="round">
        <path d="M366 150h60" stroke-opacity=".55" stroke-width="1.2" />
        <path d="M376 158h40" stroke-opacity=".38" stroke-width="1" />
        <path d="M384 166h24" stroke-opacity=".24" stroke-width=".85" />
        <path d="M268 154h44M326 164h28M446 156h36M284 176h52" stroke={c.glow} stroke-opacity=".22" stroke-width=".75" />
      </g>
      <path d="M296 224C348 198 386 172 436 162S486 154 520 146V224Z" fill={c.island} />
      <path d="M342 224C392 208 446 198 520 182V224Z" fill={c.crown} />
      <path d="M342 224C392 208 446 198 520 182" fill="none" stroke={c.snow} stroke-opacity=".2" stroke-width=".7" />
      <g stroke-linecap="round">
        {tierMarks.map(([x, y, h], i) => {
          const active = i < tier;
          return (
            <g key={x} opacity={active ? .82 : .2}>
              <path d={`M${x} ${y}v-${h}`} stroke={active ? c.glow : c.snow} stroke-width={active ? '1.2' : '.7'} />
              {active && <path d={`M${x - 3} ${y - h}h6`} stroke={c.sun} stroke-width="1.1" />}
            </g>
          );
        })}
      </g>
    </g>
  );
}
