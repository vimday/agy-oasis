import {
  formatCompactTokens, formatCurrency, formatUsageCost, type UsageBreakdownItem,
} from '@agy-oasis/protocol';
import { cell } from './tui.js';

// Preserve amounts and counts as units when folding text for a split terminal.
export function foldMetrics(parts: string[], columns: number, separator = ' · '): string {
  const width = Math.max(1, Math.floor(columns || 80));
  const rows: string[] = [];
  for (const text of parts.filter(Boolean)) {
    const last = rows.at(-1);
    if (last && last.length + separator.length + text.length <= width) rows[rows.length - 1] += separator + text;
    else rows.push(text);
  }
  return rows.join('\n');
}

export function wrapMessage(text: string, width: number): string {
  return foldMetrics(text.split(' '), width, ' ') + '\n';
}

function tokens(item: UsageBreakdownItem) {
  return item.inputTokens + item.cacheReadTokens + item.outputTokens;
}

export function rankUsage(items: UsageBreakdownItem[]) {
  return [...items].sort((a, b) =>
    b.costUsd - a.costUsd || tokens(b) - tokens(a) || a.key.localeCompare(b.key),
  );
}

export function renderUsageBreakdown(
  by: string,
  items: UsageBreakdownItem[],
  currency: string,
  rates: Record<string, number>,
  columns: number,
): string {
  const width = Math.min(100, Math.max(1, Math.floor(columns || 80)));
  const title = by === 'model' ? 'Model' : 'Source';
  const rows = items.map((item) => ({
    name: item.key,
    requests: String(item.requests),
    tokens: formatCompactTokens(tokens(item)),
    cost: formatUsageCost(formatCurrency(item.costUsd, currency, rates), item.requests, item.unpricedRequests),
  }));
  const maxLength = (k: 'requests' | 'tokens' | 'cost', min: number) =>
    rows.reduce((n, row) => Math.max(n, row[k].length), min);
  const counts = maxLength('requests', 4);
  const totals = maxLength('tokens', 6);
  const amounts = maxLength('cost', 9);
  const label = width - counts - totals - amounts - 6;
  if (label < 22) {
    const lines = rows.flatMap((row) => [
      cell(row.name, width).trimEnd(),
      foldMetrics([row.cost, row.tokens + ' tok', row.requests + ' req'], width),
    ]);
    return [cell(title, width).trimEnd(), ...lines].join('\n') + '\n';
  }
  const lines = [{ name: title, requests: 'Reqs', tokens: 'Tokens', cost: 'Est. cost' }, ...rows];
  return lines.map((row) => [
    cell(row.name, label), row.requests.padStart(counts), row.tokens.padStart(totals), row.cost.padStart(amounts),
  ].join('  ')).join('\n') + '\n';
}
