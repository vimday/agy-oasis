import { useId, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import type { RequestLogItem } from '../types.js';
import { measurement } from './usage-data.js';

type Value = number | null;
const W = 300, H = 72, pad = 5;

// Both metrics share a request axis. Missing measurements break a line instead of moving later values left.
export function sparkSegments(values: Value[], ceiling: number) {
  const points = values.map((value, i) => ({
    x: values.length === 1 ? W / 2 : pad + i / (values.length - 1) * (W - 2 * pad),
    y: value === null ? null : H - pad - (value / ceiling) * (H - 2 * pad),
  }));
  const runs: { x: number; y: number }[][] = [];
  points.forEach(({ x, y }, i) => {
    if (y === null) return;
    if (i === 0 || points[i - 1]?.y === null) runs.push([]);
    runs.at(-1)!.push({ x, y });
  });
  return { points, runs };
}

function AreaSparkline({ values, ceiling, title, unit, color, index, empty, showCrosshair }: {
  values: Value[]; ceiling: number; title: string; unit: string; color: string; index: number; empty: string; showCrosshair: boolean;
}) {
  const id = useId();
  const { points, runs } = sparkSegments(values, ceiling);
  const cursor = points[index];
  const value = values[index];
  return (
    <div class="oasis-plot" style={{ '--series': color }}>
      <div class="oasis-between">
        <span>{title}</span>
        <strong>{value == null ? '—' : value.toFixed(1) + unit}</strong>
      </div>
      {!runs.length ? <div class="oasis-no-metric">{empty}</div> :
        <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stop-color={color} stop-opacity=".2" />
              <stop offset="1" stop-color={color} stop-opacity=".01" />
            </linearGradient>
          </defs>
          {[pad, H / 2].map((y) => (
            <line key={y} x1={pad} x2={W - pad} y1={y} y2={y} stroke="var(--oasis-b1)" stroke-width="1" stroke-dasharray="2 3" vector-effect="non-scaling-stroke" />
          ))}
          {runs.map((run) => {
            const first = run[0];
            if (run.length === 1) return <circle key={first.x} cx={first.x} cy={first.y} r="2.3" fill={color} />;
            const line = 'M' + run.map((p) => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join('L');
            return <g key={first.x}>
              <path d={`${line} V${H - pad} H${first.x} Z`} fill={`url(#${id})`} />
              <path d={line} fill="none" stroke={color} stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
            </g>;
          })}
          {showCrosshair && (
            <line x1={cursor.x} x2={cursor.x} y1={3} y2={H - 3} stroke="var(--oasis-b2)" stroke-width="1" vector-effect="non-scaling-stroke" />
          )}
          {cursor.y !== null && <>
            <circle cx={cursor.x} cy={cursor.y} r="6" fill={color} fill-opacity="0.2" />
            <circle cx={cursor.x} cy={cursor.y} r="3" fill={color} stroke="var(--oasis-s1)" stroke-width="1.5" />
          </>}
        </svg>}
    </div>
  );
}

export function RequestTrends({ rows, inspect, t }: {
  rows: RequestLogItem[]; inspect: (id: string) => void; t: TranslatorFn;
}) {
  const [selected, select] = useState<string | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const series = rows.slice(0, 32).reverse();
  if (!series.length) return null;
  const found = series.findIndex((r) => r.id === selected);
  const index = found < 0 ? series.length - 1 : found;
  const row = series[index];
  const cache = series.map((r) => {
    const total = r.cacheReadTokens + r.inputTokens;
    return total ? 100 * r.cacheReadTokens / total : null;
  });
  const speed = series.map((r) => measurement(r.tps));
  const empty = t('oasis.dashboard.awaiting');
  const time = new Date(row.ts).toLocaleTimeString();
  const order = (event: PointerEvent | MouseEvent) => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (event.clientX - rect.left) / Math.max(1, rect.width);
    const fraction = Math.max(0, Math.min(1, (x * W - pad) / (W - 2 * pad)));
    return series[Math.round(fraction * (series.length - 1))];
  };
  return (
    <section class="oasis-card oasis-trends">
      <div class="oasis-between">
        <span class="oasis-muted" title={row.model + ' · ' + row.id}>
          {found < 0 ? t('oasis.usage.chartWindow', undefined, { n: series.length }) : (index + 1) + ' / ' + series.length}
          {' · '}{time} · {row.source.toUpperCase()}
        </span>
        <button class="oasis-btn ghost sm" type="button" onClick={() => inspect(row.id)}>{t('oasis.studio.inspect')} ↘</button>
      </div>
      <div class="oasis-plot-grid">
        {(['cache', 'speed'] as const).map((key) => {
          const isCache = key === 'cache';
          const title = t(isCache ? 'oasis.dashboard.cacheCurve' : 'oasis.dashboard.speedCurve');
          const values = isCache ? cache : speed;
          const unit = isCache ? '%' : ' ' + t('oasis.time.speedUnit');
          return <div key={key} role="slider" tabIndex={0} aria-label={title}
            aria-valuemin={1} aria-valuemax={series.length} aria-valuenow={index + 1}
            aria-valuetext={row.model + ' · ' + time + ' · ' + (values[index] == null ? '—' : values[index].toFixed(1) + unit)}
            onPointerEnter={() => setScrubbing(true)}
            onPointerLeave={() => setScrubbing(false)}
            onFocus={() => setScrubbing(true)}
            onBlur={() => setScrubbing(false)}
            onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') select(order(e).id); }}
            onClick={(e) => select(order(e).id)}
            onKeyDown={(e) => {
              const next: Record<string, number> = { ArrowLeft: index - 1, ArrowDown: index - 1,
                ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: series.length - 1 };
              if (e.key === 'Enter') { e.preventDefault(); inspect(row.id); }
              else if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); select(null); }
              else if (Object.hasOwn(next, e.key)) {
                e.preventDefault();
                select(series[Math.min(series.length - 1, Math.max(0, next[e.key]))].id);
              }
            }}>
            <AreaSparkline values={values} index={index} title={title} unit={unit} empty={empty}
              showCrosshair={scrubbing || found >= 0}
              ceiling={isCache ? 100 : Math.max(1, ...speed.map((n) => n ?? 0))}
              color={isCache ? 'var(--oasis-accent)' : 'var(--oasis-week)'} />
          </div>;
        })}
      </div>
    </section>
  );
}
