import type { OrbState } from '../types.js';
import { ParticleOrb } from './ParticleOrb.js';

export function quotaToneColor(fraction: number | null, normalColor: string): string {
  if (fraction === null) return 'var(--oasis-b2)';
  if (fraction <= 0.15) return 'var(--oasis-err)';
  if (fraction <= 0.3) return 'var(--oasis-warn)';
  return normalColor;
}

export function DualQuotaRing({ fiveHour, sevenDay, paceExpected, state, isDark, quiet, accentRgb }: {
  fiveHour: number | null;
  sevenDay: number | null;
  paceExpected: number | null;
  state: OrbState;
  isDark: boolean;
  quiet?: boolean;
  accentRgb: readonly [number, number, number];
}) {
  const inner = 29;
  const rings = [
    { radius: 40, width: 5.5, value: fiveHour, color: 'var(--oasis-accent)' },
    { radius: inner, width: 4.8, value: sevenDay, color: 'var(--oasis-week)' },
  ];
  const angle = paceExpected === null ? null : paceExpected * Math.PI * 2 - Math.PI / 2;
  return (
    <div class="oasis-gauge" aria-hidden="true">
      <svg width="100%" height="100%" viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="46.5" stroke="var(--oasis-b1)" stroke-width=".75" opacity=".65" />
        <circle cx="50" cy="50" r="22" fill="var(--oasis-s0)" stroke="var(--oasis-b1)" stroke-width=".75" />
        {rings.map(({ radius, width, value, color }) => (
          <g key={radius} transform="rotate(-90 50 50)" stroke-width={width}>
            <circle cx="50" cy="50" r={radius} stroke="var(--oasis-b1)" stroke-dasharray={value === null ? '2 4' : undefined} />
            {value !== null && <circle cx="50" cy="50" r={radius} pathLength={100}
              stroke={value ? quotaToneColor(value, color) : 'none'} stroke-linecap="round"
              stroke-dasharray="100" stroke-dashoffset={100 * (1 - value)}
              style={quiet ? undefined : { transition: 'stroke-dashoffset 420ms var(--oasis-ease), stroke 220ms var(--oasis-ease)' }}
            />}
          </g>
        ))}
        {angle !== null && <circle cx={50 + Math.cos(angle) * inner} cy={50 + Math.sin(angle) * inner}
          r="3.4" fill="var(--oasis-s1)" stroke="var(--oasis-fg2)" stroke-width="1.75" />}
        {quiet && <g stroke="var(--oasis-accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M51 39a11 11 0 1 0 10 13A9 9 0 0 1 51 39Z" />
          <path d="M58 39v7m-3.5-3.5h7M62 48h1" />
        </g>}
      </svg>
      {!quiet && <ParticleOrb state={state} size={48} isDark={isDark} accentRgb={accentRgb} />}
    </div>
  );
}
