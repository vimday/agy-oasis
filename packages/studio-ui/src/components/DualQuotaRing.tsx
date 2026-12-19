export function DualQuotaRing({
  fiveHour,
  sevenDay,
  paceExpected,
  planKind,
}: {
  fiveHour: number | null;
  sevenDay: number | null;
  paceExpected: number | null;
  planKind: string;
}) {
  const rOuter = 40;
  const rInner = 29;
  const cOuter = 2 * Math.PI * rOuter;
  const cInner = 2 * Math.PI * rInner;
  const f5 = fiveHour ?? 0;
  const f7 = sevenDay ?? 0;
  const paceAngle = paceExpected !== null ? paceExpected * 360 - 90 : null;
  const paceRad = paceAngle !== null ? (paceAngle * Math.PI) / 180 : 0;
  const px = 50 + Math.cos(paceRad) * rInner;
  const py = 50 + Math.sin(paceRad) * rInner;

  return (
    <svg width="100" height="100" viewBox="0 0 100 100" aria-label="5-hour and 7-day quota rings" style={{ flexShrink: 0 }}>
      <circle cx="50" cy="50" r={rOuter} fill="none" stroke="var(--oasis-b1)" stroke-width="6" />
      <circle
        cx="50" cy="50" r={rOuter} fill="none" stroke="var(--oasis-accent)" stroke-width="6" stroke-linecap="round"
        stroke-dasharray={`${cOuter}`} stroke-dashoffset={`${cOuter * (1 - f5)}`} transform="rotate(-90 50 50)"
      />
      <circle cx="50" cy="50" r={rInner} fill="none" stroke="var(--oasis-b1)" stroke-width="5" />
      <circle
        cx="50" cy="50" r={rInner} fill="none" stroke="var(--oasis-ok)" stroke-width="5" stroke-linecap="round"
        stroke-dasharray={`${cInner}`} stroke-dashoffset={`${cInner * (1 - f7)}`} transform="rotate(-90 50 50)"
      />
      {paceAngle !== null && (
        <circle cx={px} cy={py} r="3.2" fill="var(--oasis-warn)" stroke="var(--oasis-s1)" stroke-width="1.4">
          <title>{`7-day pace target: ${Math.round((paceExpected ?? 0) * 100)}%`}</title>
        </circle>
      )}
      <text x="50" y="47" text-anchor="middle" fill="var(--oasis-fg)" font-size="13" font-weight="650" font-family="var(--oasis-mono)">
        {fiveHour === null ? planKind.toUpperCase() : `${Math.round(f5 * 100)}%`}
      </text>
      <text x="50" y="60" text-anchor="middle" fill="var(--oasis-fg3)" font-size="9" font-family="var(--oasis-mono)">
        {sevenDay === null ? 'quota' : `7d ${Math.round(f7 * 100)}%`}
      </text>
    </svg>
  );
}
