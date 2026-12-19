const MAX_CURVE_POINTS = 32;
const CURVE_MIN_INTERVAL_MS = 10 * 60_000;

export interface BurnCurvePoint {
  atMs: number;
  fraction: number;
}

export interface BurnCurveSparkline {
  width: number;
  height: number;
  sampleCount: number;
  hasCurve: boolean;
  points: { atMs: number; fraction: number; x: number; y: number }[];
  polylinePoints: string;
  linePath: string;
  areaPath: string;
  refLines: { pct: number; y: number }[];
  latestPoint: { atMs: number; fraction: number; x: number; y: number } | null;
  firstAtMs: number | null;
  lastAtMs: number | null;
  startFraction: number | null;
  endFraction: number | null;
  deltaPercent: number;
  consumedPercent: number;
  spanMs: number;
  tone: 'ok' | 'warning' | 'critical';
}

export function sanitizeCurvePoints(points: readonly Partial<BurnCurvePoint>[]): BurnCurvePoint[] {
  const clean: BurnCurvePoint[] = [];
  for (const pt of points) {
    const atMs = Number(pt?.atMs);
    const frac =
      typeof pt?.fraction === 'number' && Number.isFinite(pt.fraction)
        ? Math.max(0, Math.min(1, pt.fraction))
        : null;
    if (!Number.isFinite(atMs) || atMs <= 0 || frac == null) continue;
    clean.push({ atMs: Math.floor(atMs), fraction: Number(frac.toFixed(4)) });
  }
  clean.sort((a, b) => a.atMs - b.atMs);
  const deduped: BurnCurvePoint[] = [];
  for (const pt of clean) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.atMs === pt.atMs) deduped[deduped.length - 1] = pt;
    else deduped.push(pt);
  }
  return deduped.slice(-MAX_CURVE_POINTS);
}

export function appendBurnCurvePoint(
  existing: readonly BurnCurvePoint[],
  atMs: number,
  fraction: number,
): BurnCurvePoint[] {
  const frac = Math.max(0, Math.min(1, fraction));
  const ts = Math.floor(atMs);
  const cleanFrac = Number(frac.toFixed(4));
  const points = sanitizeCurvePoints(existing);
  if (!points.length) return [{ atMs: ts, fraction: cleanFrac }];
  const last = points[points.length - 1];
  if (ts < last.atMs) return points;
  if (ts === last.atMs) {
    points[points.length - 1] = { atMs: ts, fraction: cleanFrac };
    return points;
  }
  const changed = Math.abs(last.fraction - cleanFrac) >= 0.001;
  if (changed || ts - last.atMs >= CURVE_MIN_INTERVAL_MS) {
    points.push({ atMs: ts, fraction: cleanFrac });
  } else if (
    points.length >= 2 &&
    Math.abs(points[points.length - 2].fraction - last.fraction) < 0.001 &&
    Math.abs(last.fraction - cleanFrac) < 0.001
  ) {
    points[points.length - 1] = { atMs: ts, fraction: cleanFrac };
  } else {
    points.push({ atMs: ts, fraction: cleanFrac });
  }
  return points.length <= MAX_CURVE_POINTS ? points : [points[0], ...points.slice(-(MAX_CURVE_POINTS - 1))];
}

export function buildBurnCurveSparkline(
  rawPoints: readonly Partial<BurnCurvePoint>[] = [],
  options: { width?: number; height?: number; padX?: number; padY?: number } = {},
): BurnCurveSparkline {
  const w = Number.isFinite(options.width) && (options.width as number) >= 40 ? Math.round(options.width as number) : 200;
  const h = Number.isFinite(options.height) && (options.height as number) >= 24 ? Math.round(options.height as number) : 56;
  const px = Number.isFinite(options.padX) && (options.padX as number) >= 0 ? Math.min(options.padX as number, w / 4) : 6;
  const py = Number.isFinite(options.padY) && (options.padY as number) >= 0 ? Math.min(options.padY as number, h / 4) : 6;
  const plotW = Math.max(1, w - px * 2);
  const plotH = Math.max(1, h - py * 2);
  const r2 = (v: number): number => Number(v.toFixed(2));
  const yFor = (frac: number): number => r2(py + (1 - frac) * plotH);
  const refLines = [
    { pct: 100, y: yFor(1) },
    { pct: 50, y: yFor(0.5) },
    { pct: 0, y: yFor(0) },
  ];

  const deduped = sanitizeCurvePoints(rawPoints);
  let cycleSliceStart = 0;
  for (let i = 1; i < deduped.length; i++) {
    if (deduped[i].fraction - deduped[i - 1].fraction >= 0.15) cycleSliceStart = i;
  }
  const series = cycleSliceStart > 0 ? deduped.slice(cycleSliceStart) : deduped;
  const sampleCount = series.length;
  if (sampleCount === 0) {
    return {
      width: w, height: h, sampleCount: 0, hasCurve: false, points: [], polylinePoints: '',
      linePath: '', areaPath: '', refLines, latestPoint: null, firstAtMs: null, lastAtMs: null,
      startFraction: null, endFraction: null, deltaPercent: 0, consumedPercent: 0, spanMs: 0, tone: 'ok',
    };
  }

  const firstAtMs = series[0].atMs;
  const lastAtMs = series[sampleCount - 1].atMs;
  const spanMs = Math.max(0, lastAtMs - firstAtMs);
  const coords = series.map((pt, index) => {
    const ratio = sampleCount === 1 ? 1 : spanMs > 0 ? (pt.atMs - firstAtMs) / spanMs : index / (sampleCount - 1);
    return { atMs: pt.atMs, fraction: pt.fraction, x: r2(px + ratio * plotW), y: yFor(pt.fraction) };
  });
  const startFraction = series[0].fraction;
  const endFraction = series[sampleCount - 1].fraction;
  const deltaPercent = Number(((endFraction - startFraction) * 100).toFixed(1));
  const consumedPercent = Number(Math.max(0, (startFraction - endFraction) * 100).toFixed(1));
  const tone: 'ok' | 'warning' | 'critical' = endFraction < 0.1 ? 'critical' : endFraction < 0.25 ? 'warning' : 'ok';
  const latestPoint = coords[coords.length - 1];

  if (sampleCount < 2) {
    return {
      width: w, height: h, sampleCount, hasCurve: false, points: coords, polylinePoints: '',
      linePath: '', areaPath: '', refLines, latestPoint, firstAtMs, lastAtMs,
      startFraction, endFraction, deltaPercent: 0, consumedPercent: 0, spanMs: 0, tone,
    };
  }

  const polylinePoints = coords.map((pt) => `${pt.x},${pt.y}`).join(' ');
  let linePath = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 1; i < coords.length; i++) {
    const p0 = coords[i - 1];
    const p1 = coords[i];
    const midX = r2((p0.x + p1.x) / 2);
    linePath += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const baseY = yFor(0);
  const areaPath = `${linePath} L ${latestPoint.x} ${baseY} L ${coords[0].x} ${baseY} Z`;

  return {
    width: w, height: h, sampleCount, hasCurve: true, points: coords, polylinePoints,
    linePath, areaPath, refLines, latestPoint, firstAtMs, lastAtMs,
    startFraction, endFraction, deltaPercent, consumedPercent, spanMs, tone,
  };
}
