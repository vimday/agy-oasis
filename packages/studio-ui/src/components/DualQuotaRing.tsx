import type { OrbState } from '../types.js';
import { ParticleOrb } from './ParticleOrb.js';

export function quotaToneColor(fraction: number | null, normalColor: string): string {
  if (fraction === null) return normalColor;
  if (fraction <= 0.15) return 'var(--oasis-err)';
  if (fraction <= 0.3) return 'var(--oasis-warn)';
  return normalColor;
}

export function DualQuotaRing({
  fiveHour,
  sevenDay,
  paceExpected,
  state, isDark, accentRgb,
}: {
  fiveHour: number | null;
  sevenDay: number | null;
  paceExpected: number | null;
  state: OrbState;
  isDark: boolean;
  accentRgb: readonly [number, number, number];
}) {
  const rOuter = 40;
  const rInner = 29;
  const cOuter = 2 * Math.PI * rOuter;
  const cInner = 2 * Math.PI * rInner;
  const f5 = Math.max(0, Math.min(1, fiveHour ?? 0));
  const f7 = Math.max(0, Math.min(1, sevenDay ?? 0));
  const color5 = quotaToneColor(fiveHour, 'var(--oasis-accent)');
  const color7 = quotaToneColor(sevenDay, 'var(--oasis-week)');

  const paceAngle = paceExpected !== null ? Math.max(0, Math.min(1, paceExpected)) * 360 - 90 : null;
  const paceRad = paceAngle !== null ? (paceAngle * Math.PI) / 180 : 0;
  const px = 50 + Math.cos(paceRad) * rInner;
  const py = 50 + Math.sin(paceRad) * rInner;

  return (
    <div class="oasis-gauge" aria-hidden="true">
      <svg width="100%" height="100%" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="46.5" fill="none" stroke="var(--oasis-b1)" stroke-width="0.75" opacity="0.65" />
      <circle cx="50" cy="50" r="22" fill="var(--oasis-s0)" stroke="var(--oasis-b1)" stroke-width="0.75" />

      <circle cx="50" cy="50" r={rOuter} fill="none" stroke="var(--oasis-b1)" stroke-width="5.5" />
      <circle
        cx="50" cy="50" r={rOuter} fill="none" stroke={f5 ? color5 : 'none'} stroke-width="5.5" stroke-linecap="round"
        stroke-dasharray={`${cOuter}`} stroke-dashoffset={`${cOuter * (1 - f5)}`} transform="rotate(-90 50 50)"
        style={{
          transition: 'stroke-dashoffset 420ms var(--oasis-ease), stroke 220ms var(--oasis-ease)',
          filter: isDark && f5 ? `drop-shadow(0 0 3px color-mix(in srgb, ${color5} 45%, transparent))` : undefined,
        }}
      />

      <circle cx="50" cy="50" r={rInner} fill="none" stroke="var(--oasis-b1)" stroke-width="4.8" />
      <circle
        cx="50" cy="50" r={rInner} fill="none" stroke={f7 ? color7 : 'none'} stroke-width="4.8" stroke-linecap="round"
        stroke-dasharray={`${cInner}`} stroke-dashoffset={`${cInner * (1 - f7)}`} transform="rotate(-90 50 50)"
        style={{ transition: 'stroke-dashoffset 420ms var(--oasis-ease), stroke 220ms var(--oasis-ease)' }}
      />

      {paceAngle !== null && (
        <g>
          <circle cx={px} cy={py} r="5.4" fill="var(--oasis-warn)" opacity="0.22" />
          <circle cx={px} cy={py} r="3" fill="var(--oasis-warn)" stroke="var(--oasis-s1)" stroke-width="1.6">
            <title>{`7-day pace target: ${Math.round((paceExpected ?? 0) * 100)}%`}</title>
          </circle>
        </g>
      )}

      </svg>
      <ParticleOrb state={state} size={48} isDark={isDark} accentRgb={accentRgb} />
    </div>
  );
}
