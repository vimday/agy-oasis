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
  const inner = 30;
  const rings = [
    { radius: 41, width: 4.6, value: fiveHour, color: 'var(--oasis-accent)' },
    { radius: inner, width: 4, value: sevenDay, color: 'var(--oasis-week)' },
  ];
  const angle = paceExpected === null ? null : paceExpected * Math.PI * 2 - Math.PI / 2;
  return (
    <div class="oasis-gauge" aria-hidden="true">
      <svg width="100%" height="100%" viewBox="0 0 100 100" fill="none">
        <path d="M50 2.5v2.5M97.5 50H95M50 97.5V95M2.5 50H5" stroke="var(--oasis-b2)" stroke-width=".9" stroke-linecap="round" opacity=".55" />
        {rings.map(({ radius, width, value, color }) => (
          <g key={radius} transform="rotate(-90 50 50)" stroke-width={width}>
            <circle cx="50" cy="50" r={radius}
              stroke={value === 0 ? 'color-mix(in srgb, var(--oasis-err) 30%, var(--oasis-b1))' : 'var(--oasis-b1)'}
              stroke-dasharray={value === null ? '1.5 4.5' : undefined} />
            {value !== null && <circle cx="50" cy="50" r={radius} pathLength={100}
              stroke={value ? quotaToneColor(value, color) : 'none'} stroke-linecap="round"
              stroke-dasharray="100" stroke-dashoffset={100 * (1 - value)}
              style={quiet ? undefined : { transition: 'stroke-dashoffset 420ms var(--oasis-ease), stroke 220ms var(--oasis-ease)' }}
            />}
          </g>
        ))}
        {angle !== null && (
          <g stroke-linecap="round">
            <line
              x1={50 + Math.cos(angle) * (inner - 4.4)} y1={50 + Math.sin(angle) * (inner - 4.4)}
              x2={50 + Math.cos(angle) * (inner + 4.4)} y2={50 + Math.sin(angle) * (inner + 4.4)}
              stroke="var(--oasis-s1)" stroke-width="3.6"
            />
            <line
              x1={50 + Math.cos(angle) * (inner - 4.2)} y1={50 + Math.sin(angle) * (inner - 4.2)}
              x2={50 + Math.cos(angle) * (inner + 4.2)} y2={50 + Math.sin(angle) * (inner + 4.2)}
              stroke="var(--oasis-fg2)" stroke-width="1.8"
            />
          </g>
        )}
        {quiet && <g>
          <circle cx="50" cy="50" r="15.5" stroke="var(--oasis-b2)" stroke-width=".9" opacity=".65" />
          <circle cx="50" cy="50" r="8.5" stroke="var(--oasis-accent)" stroke-width="1.15" opacity=".55" />
          <circle cx="50" cy="50" r="2.4" fill="var(--oasis-accent)" />
        </g>}
      </svg>
      {!quiet && <ParticleOrb state={state} size={56} isDark={isDark} accentRgb={accentRgb} />}
    </div>
  );
}
