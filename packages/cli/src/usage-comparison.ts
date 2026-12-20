import { formatCompactTokens, formatCurrency, formatUsageCost, type UsageSummary } from '@agy-oasis/protocol';
import { dateRange } from '@agy-oasis/telemetry';
import { foldMetrics, rankUsage, wrapMessage } from './usage-report.js';

interface Period { startMs: number; endMs: number }

export function previousPeriod(current: Period, today: boolean): Period {
  if (today) {
    // Shift the local date, not the UTC timestamp. The previous day may span 23 or 25 hours.
    const previous = new Date(current.endMs);
    previous.setDate(previous.getDate() - 1);
    return { startMs: dateRange('today', +previous).start, endMs: +previous };
  }
  // Request queries have inclusive endpoints. The shared boundary belongs to the current window.
  return { startMs: current.startMs - (current.endMs - current.startMs), endMs: current.startMs - 1 };
}

function readings(usage: UsageSummary) {
  const input = usage.totalInputTokens + usage.totalCacheReadTokens;
  return {
    requests: usage.totalRequests, tokens: input + usage.totalOutputTokens,
    cacheHitPct: input ? Number((usage.cacheHitRate * 100).toFixed(1)) : null,
    costUsd: usage.totalCostUsd, costLocal: usage.totalCostLocal,
    unpricedRequests: usage.unpricedRequests ?? 0,
  };
}

const rounded = (n: number) => Number(n.toFixed(6));
const changePct = (now: number, before: number) => before > 0 ? Number(((now - before) * 100 / before).toFixed(1)) : null;

export function compareUsage(current: UsageSummary, baseline: UsageSummary, period: Period, by?: string) {
  const now = readings(current);
  const before = readings(baseline);
  const priced = now.unpricedRequests === 0 && before.unpricedRequests === 0;
  const breakdown = by ? rankUsage(by === 'model' ? baseline.byModel : baseline.bySource) : undefined;
  return {
    previous: { ...period, ...before, breakdown },
    delta: {
      requests: now.requests - before.requests, tokens: now.tokens - before.tokens,
      requestsPct: changePct(now.requests, before.requests), tokensPct: changePct(now.tokens, before.tokens),
      cacheHitPp: now.cacheHitPct === null || before.cacheHitPct === null ? null :
        rounded(now.cacheHitPct - before.cacheHitPct),
      costUsd: priced ? rounded(now.costUsd - before.costUsd) : null,
      costLocal: priced ? rounded(now.costLocal - before.costLocal) : null,
      costPct: priced ? changePct(now.costUsd, before.costUsd) : null,
    },
  };
}

export function renderUsageComparison(
  current: UsageSummary,
  { previous, delta }: ReturnType<typeof compareUsage>,
  today: boolean,
  days: number,
  rates: Record<string, number>,
  width: number,
) {
  const now = readings(current);
  const time = new Date(previous.endMs).toTimeString().slice(0, 5);
  const yesterday = width >= 26 ? 'vs yesterday through ' + time : 'vs yesterday · ' + time;
  const heading = wrapMessage(today ? yesterday : 'vs previous ' + days + 'd', width);
  const amount = (value: number) => formatCurrency(value, current.currency, rates);
  const cost = (row: typeof now) => formatUsageCost(amount(row.costUsd), row.requests, row.unpricedRequests);
  const cache = (value: number | null) => value === null ? '—' : value + '%';
  const signed = (n: number, units = '') => (n > 0 ? '+' : '') + n + units;
  const diff = (pct: number | null, n: number) => pct === null ? signed(n) : signed(pct, '%');
  const costChange = delta.costUsd === null ? '—' : delta.costPct === null
    ? (delta.costUsd > 0 ? '+' : '') + amount(delta.costUsd) : signed(delta.costPct, '%');
  const rows = [
    ['Requests', String(now.requests), String(previous.requests), diff(delta.requestsPct, delta.requests)],
    ['Tokens', formatCompactTokens(now.tokens), formatCompactTokens(previous.tokens), diff(delta.tokensPct, delta.tokens)],
    ['Est. cost', cost(now), cost(previous), costChange],
    ['Cache', cache(now.cacheHitPct), cache(previous.cacheHitPct), delta.cacheHitPp === null ? '—' : signed(delta.cacheHitPp, ' pp')],
  ];
  const labels = ['', 'Current', 'Previous', 'Change'];
  const widths = labels.map((label, i) => Math.max(label.length, ...rows.map((row) => row[i].length)));
  const stacked = widths.reduce((total, n) => total + n, 6) > width;
  const lines = stacked ? rows.flatMap(([label, value, prior, change]) => {
    const pair = prior + ' → ' + value;
    return [
      foldMetrics([label, change], width),
      ...(pair.length <= width ? [pair] : [foldMetrics(['Prev', prior], width, ' '), foldMetrics(['Now', value], width, ' ')]),
    ];
  }) : [labels, ...rows].map((row) =>
    row.map((col, i) => i === 0 ? col.padEnd(widths[i]) : col.padStart(widths[i])).join('  '));
  if (previous.unpricedRequests) lines.push(wrapMessage(`${previous.unpricedRequests} unpriced in prior period`, width).trimEnd());
  return heading + lines.join('\n') + '\n';
}
