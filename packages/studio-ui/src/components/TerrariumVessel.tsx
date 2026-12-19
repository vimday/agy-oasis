export function TerrariumVessel({ stage, size = 86 }: { stage: number; size?: number }) {
  const clipId = `oasis-terrarium-clip-${stage}-${size}`;
  const glowId = `oasis-terrarium-glow-${stage}-${size}`;

  return (
    <svg width={size} height={size} viewBox="0 0 86 86" aria-label={`Terrarium stage ${stage}`} style={{ flexShrink: 0 }}>
      <defs>
        <clipPath id={clipId}>
          <circle cx="43" cy="43" r="38" />
        </clipPath>
        <radialGradient id={glowId} cx="42%" cy="32%" r="64%">
          <stop offset="0%" stop-color="var(--oasis-accent)" stop-opacity={stage >= 4 ? '0.18' : '0.1'} />
          <stop offset="68%" stop-color="var(--oasis-ok)" stop-opacity="0.04" />
          <stop offset="100%" stop-color="var(--oasis-s0)" stop-opacity="0" />
        </radialGradient>
      </defs>

      <circle cx="43" cy="43" r="39" fill="var(--oasis-s0)" stroke="var(--oasis-b2)" stroke-width="1.2" />

      <g clip-path={`url(#${clipId})`}>
        <circle cx="43" cy="43" r="38" fill={`url(#${glowId})`} />

        {/* Layered earth + moss soil strata */}
        <path d="M5 61 Q43 55 81 61 L81 84 L5 84 Z" fill="color-mix(in srgb, var(--oasis-fg) 10%, var(--oasis-s1))" />
        <path d="M5 57.5 Q43 52 81 57.5 Q43 62.5 5 57.5 Z" fill="color-mix(in srgb, var(--oasis-ok) 32%, var(--oasis-s2))" />

        {/* Main botanical stem */}
        <path d="M43 60 C43 53 42.5 48 43 43" fill="none" stroke="var(--oasis-ok)" stroke-width="2" stroke-linecap="round" />

        {stage >= 1 && (
          <path d="M43 50 C37 49 32 45 31 41 C36 41 41 44 43 48 Z" fill="var(--oasis-ok)" opacity="0.88" />
        )}
        {stage >= 2 && (
          <path d="M43 47 C49 46 55 42 56 38 C51 38 45 41 43 45 Z" fill="var(--oasis-ok)" />
        )}
        {stage >= 3 && (
          <>
            <path d="M43 44 C43.6 38 42.6 33 43 28" fill="none" stroke="var(--oasis-ok)" stroke-width="1.9" stroke-linecap="round" />
            <path d="M43 38 C35 37 29 33 27 28 C33 28 39 31 43 36 Z" fill="var(--oasis-accent)" opacity="0.86" />
            <path d="M43 35 C51 34 57 30 59 25 C53 25 47 28 43 33 Z" fill="var(--oasis-ok)" opacity="0.94" />
          </>
        )}
        {stage >= 4 && (
          <g>
            <circle cx="43" cy="23" r="10.5" fill="var(--oasis-warn)" opacity="0.16" />
            <ellipse cx="43" cy="18.8" rx="2.6" ry="4.4" fill="var(--oasis-warn)" opacity="0.9" />
            <ellipse cx="43" cy="27.2" rx="2.6" ry="4.4" fill="var(--oasis-warn)" opacity="0.9" />
            <ellipse cx="38.8" cy="23" rx="4.4" ry="2.6" fill="var(--oasis-warn)" opacity="0.82" />
            <ellipse cx="47.2" cy="23" rx="4.4" ry="2.6" fill="var(--oasis-warn)" opacity="0.82" />
            <circle cx="43" cy="23" r="2.7" fill="var(--oasis-s1)" />
          </g>
        )}
        {stage >= 5 && (
          <g>
            <circle cx="43" cy="23" r="13.5" fill="none" stroke="var(--oasis-warn)" stroke-width="0.9" stroke-dasharray="2 2.4" opacity="0.62" />
            <circle cx="25" cy="22" r="1.9" fill="var(--oasis-accent)" opacity="0.8" />
            <circle cx="62" cy="20" r="2.1" fill="var(--oasis-warn)" opacity="0.8" />
            <circle cx="65" cy="39" r="1.4" fill="var(--oasis-ok)" opacity="0.7" />
          </g>
        )}

        {/* Curved top-left glass specular reflection */}
        <path d="M16 34 A31 31 0 0 1 38 11" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.34" />
      </g>

      <circle cx="43" cy="43" r="39" fill="none" stroke="var(--oasis-b1)" stroke-width="0.8" />
    </svg>
  );
}
