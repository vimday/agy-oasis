import { memo } from 'preact/compat';

export interface FocusChronometerDialProps {
  todayMinutes: number;
  dailyGoalMinutes: number;
  stage: number;
  enabled: boolean;
  tone: 'dawn' | 'dusk' | 'night';
}

const TICKS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * 30 - 90) * (Math.PI / 180);
  const cardinal = i % 3 === 0;
  const inner = cardinal ? 44.8 : 46.2;
  const outer = 48.0;
  return {
    i,
    cardinal,
    x1: +(50 + Math.cos(angle) * inner).toFixed(2),
    y1: +(50 + Math.sin(angle) * inner).toFixed(2),
    x2: +(50 + Math.cos(angle) * outer).toFixed(2),
    y2: +(50 + Math.sin(angle) * outer).toFixed(2),
  };
});

function arcPath(radius: number, startDeg: number, endDeg: number): string {
  const s = (startDeg - 90) * (Math.PI / 180);
  const e = (endDeg - 90) * (Math.PI / 180);
  const x1 = +(50 + Math.cos(s) * radius).toFixed(2);
  const y1 = +(50 + Math.sin(s) * radius).toFixed(2);
  const x2 = +(50 + Math.cos(e) * radius).toFixed(2);
  const y2 = +(50 + Math.sin(e) * radius).toFixed(2);
  return `M${x1} ${y1}A${radius} ${radius} 0 ${endDeg - startDeg > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

const STAGE_ARCS = Array.from({ length: 5 }, (_, i) => ({
  idx: i + 1,
  d: arcPath(29.5, i * 72 + 7, (i + 1) * 72 - 7),
}));

// Precision horological chronometer dial harmonized with DualQuotaRing.
export const FocusChronometerDial = memo(function FocusChronometerDial({
  todayMinutes, dailyGoalMinutes, stage, enabled, tone,
}: FocusChronometerDialProps) {
  const safeGoal = Number.isFinite(dailyGoalMinutes) && dailyGoalMinutes > 0 ? dailyGoalMinutes : 0;
  const safeMins = Number.isFinite(todayMinutes) && todayMinutes > 0 ? todayMinutes : 0;
  const ratio = enabled && safeGoal > 0 ? safeMins / safeGoal : 0;
  const rawPct = Math.round(ratio * 100);
  const primary = Math.min(1, ratio);
  const isOver = enabled && rawPct > 100;
  const overflow = isOver ? Math.min(1, Math.max(0.01, ratio - 1)) : 0;
  const level = enabled ? Math.max(0, Math.min(5, Math.round(Number.isFinite(stage) ? stage : 0))) : 0;
  const showTip = enabled && primary > 0.02 && primary < 0.975;
  const tipAngle = primary * Math.PI * 2 - Math.PI / 2;
  const tipX = +(50 + Math.cos(tipAngle) * 39).toFixed(2);
  const tipY = +(50 + Math.sin(tipAngle) * 39).toFixed(2);
  const readout = !enabled ? '—' : rawPct > 9999 ? '9999%+' : `${rawPct}%`;

  return (
    <div class="oasis-focus-dial" data-stage={String(level)} data-tone={tone} data-over={String(isOver)} data-enabled={String(enabled)} aria-hidden="true">
      <svg width="100%" height="100%" viewBox="0 0 100 100" fill="none">
        {TICKS.map((tk) => (
          <line key={tk.i} x1={tk.x1} y1={tk.y1} x2={tk.x2} y2={tk.y2}
            stroke="var(--oasis-b2)" stroke-width={tk.cardinal ? '1.05' : '.85'}
            stroke-linecap="round" opacity={tk.cardinal ? '.62' : '.30'} />
        ))}
        <g transform="rotate(-90 50 50)" stroke-width="4.4">
          <circle cx="50" cy="50" r="39" stroke="var(--oasis-b1)"
            stroke-dasharray={!enabled ? '1.5 4.5' : undefined} />
          {enabled && primary > 0 && (
            <circle class="oasis-focus-arc" cx="50" cy="50" r="39" pathLength={100}
              stroke="var(--meter)" stroke-linecap="round"
              stroke-dasharray="100" stroke-dashoffset={+(100 * (1 - primary)).toFixed(2)} />
          )}
        </g>
        {showTip && (
          <circle cx={tipX} cy={tipY} r="2.2" fill="var(--meter)" stroke="var(--oasis-s1)" stroke-width="1.35" />
        )}
        {isOver ? (
          <g transform="rotate(-90 50 50)" stroke-width="3">
            <circle cx="50" cy="50" r="29.5" stroke="color-mix(in srgb, var(--oasis-b1) 74%, transparent)" />
            <circle class="oasis-focus-arc" cx="50" cy="50" r="29.5" pathLength={100}
              stroke="var(--meter-sub)" stroke-linecap="round"
              stroke-dasharray="100" stroke-dashoffset={+(100 * (1 - overflow)).toFixed(2)} />
          </g>
        ) : (
          <g stroke-width="2.4" stroke-linecap="round">
            {STAGE_ARCS.map((seg) => (
              <path key={seg.idx} d={seg.d} data-lit={String(seg.idx <= level)}
                stroke={seg.idx <= level
                  ? 'color-mix(in srgb, var(--meter-sub) 76%, transparent)'
                  : 'color-mix(in srgb, var(--oasis-b1) 56%, transparent)'} />
            ))}
          </g>
        )}
      </svg>
      <div class="oasis-focus-dial-readout" data-compact={String(readout.length >= 5)}>
        <strong>{readout}</strong>
      </div>
    </div>
  );
});
