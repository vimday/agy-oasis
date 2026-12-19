export function TerrariumVessel({ stage, size = 86 }: { stage: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 86 86" aria-label={`Terrarium stage ${stage}`}>
      <circle cx="43" cy="43" r="39" fill="var(--oasis-s1)" stroke="var(--oasis-b2)" stroke-width="1.3" />
      <path d="M12 58 Q43 52 74 58 A36 36 0 0 1 12 58 Z" fill="color-mix(in oklch, var(--oasis-ok) 28%, var(--oasis-s2))" />
      <path d="M43 60 L43 44" stroke="var(--oasis-ok)" stroke-width="2" stroke-linecap="round" />
      {stage >= 1 && <ellipse cx="38" cy="48" rx="6" ry="3.2" transform="rotate(-24 38 48)" fill="var(--oasis-ok)" opacity="0.85" />}
      {stage >= 2 && <ellipse cx="49" cy="45" rx="7" ry="3.4" transform="rotate(24 49 45)" fill="var(--oasis-ok)" />}
      {stage >= 3 && (
        <>
          <path d="M43 44 L43 30" stroke="var(--oasis-ok)" stroke-width="2" stroke-linecap="round" />
          <ellipse cx="35" cy="36" rx="8" ry="3.6" transform="rotate(-28 35 36)" fill="var(--oasis-accent)" opacity="0.88" />
          <ellipse cx="51" cy="34" rx="8" ry="3.6" transform="rotate(26 51 34)" fill="var(--oasis-ok)" />
        </>
      )}
      {stage >= 4 && <circle cx="43" cy="24" r="5" fill="var(--oasis-warn)" opacity="0.85" />}
      {stage >= 5 && (
        <>
          <circle cx="28" cy="24" r="2" fill="var(--oasis-accent)" opacity="0.7" />
          <circle cx="60" cy="22" r="2.2" fill="var(--oasis-warn)" opacity="0.75" />
          <circle cx="43" cy="24" r="9" fill="none" stroke="var(--oasis-warn)" stroke-width="1" stroke-dasharray="2 2" opacity="0.65" />
        </>
      )}
    </svg>
  );
}
