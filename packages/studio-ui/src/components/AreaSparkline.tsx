import { useState } from 'preact/hooks';

interface AreaSparklineProps {
  id: string;
  values: number[];
  color: string;
  unit: string;
  maxHint?: number;
  emptyLabel: string;
  latestLabel: string;
}

export function AreaSparkline({
  id,
  values,
  color,
  unit,
  maxHint,
  emptyLabel,
  latestLabel,
}: AreaSparklineProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (values.length < 2) {
    return <div class="oasis-muted" style={{ padding: '16px 0', textAlign: 'center' }}>{emptyLabel}</div>;
  }

  const w = 280;
  const h = 74;
  const padX = 4;
  const padY = 6;
  const max = Math.max(maxHint ?? 0, ...values, 1);
  const pts = values.map((v, i) => ({
    x: padX + (i / (values.length - 1)) * (w - padX * 2),
    y: h - padY - (v / max) * (h - padY * 2),
    v,
  }));
  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L${pts[pts.length - 1]!.x.toFixed(1)},${h - padY} L${pts[0]!.x.toFixed(1)},${h - padY} Z`;
  const active = hoverIdx !== null ? pts[hoverIdx] : pts[pts.length - 1];
  const dotLeftPct = active ? (active.x / w) * 100 : 100;
  const dotTopPct = active ? (active.y / h) * 100 : 50;

  return (
    <div class="oasis-col" style={{ gap: '4px' }}>
      <div class="oasis-between oasis-mono" style={{ fontSize: '11px', color: 'var(--oasis-fg2)' }}>
        <span>{hoverIdx !== null ? `#${hoverIdx + 1}` : latestLabel}</span>
        <strong style={{ color }}>{active ? `${active.v.toFixed(1)}${unit}` : '—'}</strong>
      </div>
      <div
        style={{ position: 'relative', width: '100%', height: `${h}px`, cursor: 'crosshair' }}
        onPointerMove={(e) => {
          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
          setHoverIdx(Math.round(ratio * (pts.length - 1)));
        }}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: 'block' }}>
          <defs>
            <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color={color} stop-opacity="0.26" />
              <stop offset="100%" stop-color={color} stop-opacity="0.01" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((g) => {
            const gy = (padY + g * (h - padY * 2)).toFixed(1);
            return (
              <line
                key={g}
                x1={padX}
                y1={gy}
                x2={w - padX}
                y2={gy}
                stroke="var(--oasis-b1)"
                stroke-width="1"
                stroke-dasharray="3 3"
                vector-effect="non-scaling-stroke"
              />
            );
          })}
          <path d={areaD} fill={`url(#grad-${id})`} />
          <path
            d={lineD}
            fill="none"
            stroke={color}
            stroke-width="1.8"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
          />
          {hoverIdx !== null && active && (
            <line
              x1={active.x}
              y1={padY}
              x2={active.x}
              y2={h - padY}
              stroke={color}
              stroke-width="1"
              stroke-dasharray="2 2"
              opacity="0.55"
              vector-effect="non-scaling-stroke"
            />
          )}
        </svg>
        {active && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: `${dotLeftPct}%`,
              top: `${dotTopPct}%`,
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: color,
              border: '1.5px solid var(--oasis-s1)',
              boxShadow: `0 0 0 2px color-mix(in srgb, ${color} 22%, transparent)`,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }}
          />
        )}
      </div>
    </div>
  );
}
