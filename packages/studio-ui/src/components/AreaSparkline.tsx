import { useId, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import type { RequestLogItem } from '../types.js';
import { measurement } from './usage-data.js';

type Value = number | null;
const W = 300, H = 72, pad = 6;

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

function smoothLine(run: readonly { x: number; y: number }[]) {
  const clampY = (y: number) => Math.max(pad, Math.min(H - pad, y));
  let d = `M${run[0].x.toFixed(1)},${run[0].y.toFixed(1)}`;
  for (let i = 0; i < run.length - 1; i++) {
    const p0 = run[Math.max(0, i - 1)];
    const p1 = run[i];
    const p2 = run[i + 1];
    const p3 = run[Math.min(run.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

function AreaSparkline({ values, ceiling, title, unit, color, index, empty, showCrosshair }: {
  values: Value[]; ceiling: number; title: string; unit: string; color: string; index: number; empty: string; showCrosshair: boolean;
}) {
  const id = useId();
  const { points, runs } = sparkSegments(values, ceiling);
  const cursor = points[index];
  const value = values[index];
  const singles = runs.filter((r) => r.length === 1).map((r) => r[0]);
  return (
    <div class="oasis-plot" style={{ '--series': color }}>
      <div class="oasis-between">
        <span>{title}</span>
        <strong>{value == null ? '—' : value.toFixed(1) + unit}</strong>
      </div>
      {!runs.length ? <div class="oasis-no-metric">{empty}</div> :
        <div class="oasis-spark-wrap">
          <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                <stop stop-color={color} stop-opacity=".18" />
                <stop offset="1" stop-color={color} stop-opacity="0" />
              </linearGradient>
            </defs>
            {[pad, H / 2].map((y) => (
              <line key={y} x1={pad} x2={W - pad} y1={y} y2={y} stroke="var(--oasis-b1)" stroke-width="1" stroke-dasharray="2 3" vector-effect="non-scaling-stroke" />
            ))}
            <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="var(--oasis-b1)" stroke-width="1" vector-effect="non-scaling-stroke" />
            {runs.map((run) => {
              if (run.length < 2) return null;
              const line = smoothLine(run);
              const first = run[0];
              const last = run[run.length - 1];
              return <g key={first.x}>
                <path d={`${line} L${last.x.toFixed(1)},${H - pad} L${first.x.toFixed(1)},${H - pad} Z`} fill={`url(#${id})`} />
                <path d={line} fill="none" stroke={color} stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
              </g>;
            })}
            {showCrosshair && (
              <line x1={cursor.x} x2={cursor.x} y1={2} y2={H - 2} stroke="var(--oasis-b2)" stroke-width="1" vector-effect="non-scaling-stroke" />
            )}
          </svg>
          {singles.map((pt) => (
            <span key={pt.x} class="oasis-spark-dot" aria-hidden="true"
              style={{ left: `${(pt.x / W) * 100}%`, top: `${(pt.y / H) * 100}%` }} />
          ))}
          {cursor.y !== null && (
            <span class="oasis-spark-cursor" aria-hidden="true"
              style={{ left: `${(cursor.x / W) * 100}%`, top: `${(cursor.y / H) * 100}%` }} />
          )}
          <div class="oasis-spark-bounds oasis-mono" aria-hidden="true">
            <span>{ceiling >= 100 ? Math.round(ceiling) : ceiling.toFixed(1)}{unit.trim() === '%' ? '%' : ''}</span>
            <span>0</span>
          </div>
        </div>}
    </div>
  );
}

export function RequestTrends({ rows, inspect, t }: {
  rows: RequestLogItem[]; inspect: (id: string) => void; t: TranslatorFn;
}) {
  const [pinned, setPinned] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const series = rows.slice(0, 32).reverse();
  if (!series.length) return null;
  const activeId = hovered ?? pinned;
  const found = activeId ? series.findIndex((r) => r.id === activeId) : -1;
  const index = found < 0 ? series.length - 1 : found;
  const row = series[index];
  const cache = series.map((r) => {
    const total = r.cacheReadTokens + r.inputTokens;
    return total ? 100 * r.cacheReadTokens / total : null;
  });
  const speed = series.map((r) => measurement(r.tps));
  const ttftSec = series.map((r) => { const ms = measurement(r.ttftMs); return ms === null ? null : ms / 1000; });
  const backendTag = row.responseModelFull || row.responseModel || row.requestedModel || '';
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
        <span class="oasis-muted oasis-trend-meta" title={row.model + (backendTag ? ' · ' + backendTag : '') + ' · ' + row.id}>
          {found < 0 ? t('oasis.usage.chartWindow', undefined, { n: series.length }) : (index + 1) + ' / ' + series.length}
          {' · '}{time} · {row.source.toUpperCase()}
          {backendTag && <code class="oasis-exact-inline">↳ {backendTag}</code>}
        </span>
        <button class="oasis-btn ghost sm" type="button" onClick={() => inspect(row.id)}>{t('oasis.studio.inspect')} ↘</button>
      </div>
      <div class="oasis-plot-grid">
        {(['cache', 'speed', 'ttft'] as const).map((key) => {
          const isCache = key === 'cache';
          const isTtft = key === 'ttft';
          const title = isTtft ? `${t('oasis.dashboard.ttftPrefix', 'TTFT')} (s)` : t(isCache ? 'oasis.dashboard.cacheCurve' : 'oasis.dashboard.speedCurve');
          const values = isCache ? cache : isTtft ? ttftSec : speed;
          const unit = isCache ? '%' : isTtft ? 's' : ' ' + t('oasis.time.speedUnit');
          const ceiling = isCache ? 100 : isTtft ? Math.max(1, ...ttftSec.map((n) => n ?? 0)) : Math.max(1, ...speed.map((n) => n ?? 0));
          const color = isCache ? 'var(--oasis-accent)' : isTtft ? 'var(--oasis-warn)' : 'var(--oasis-week)';
          return <div key={key} role="slider" tabIndex={0} aria-label={title}
            aria-valuemin={1} aria-valuemax={series.length} aria-valuenow={index + 1}
            aria-valuetext={row.model + ' · ' + time + ' · ' + (values[index] == null ? '—' : values[index].toFixed(1) + unit)}
            onPointerEnter={() => setScrubbing(true)}
            onPointerLeave={() => { setScrubbing(false); setHovered(null); }}
            onFocus={() => setScrubbing(true)}
            onBlur={() => setScrubbing(false)}
            onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') setHovered(order(e).id); }}
            onClick={(e) => {
              const id = order(e).id;
              setHovered(null);
              setPinned((cur) => (cur === id ? null : id));
            }}
            onKeyDown={(e) => {
              const next: Record<string, number> = { ArrowLeft: index - 1, ArrowDown: index - 1,
                ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: series.length - 1 };
              if (e.key === 'Enter') { e.preventDefault(); inspect(row.id); }
              else if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setPinned(null); setHovered(null); }
              else if (Object.hasOwn(next, e.key)) {
                e.preventDefault();
                setHovered(null);
                setPinned(series[Math.min(series.length - 1, Math.max(0, next[e.key]))].id);
              }
            }}>
            <AreaSparkline values={values} index={index} title={title} unit={unit} empty={empty}
              showCrosshair={scrubbing || found >= 0} ceiling={ceiling} color={color} />
          </div>;
        })}
      </div>
    </section>
  );
}
