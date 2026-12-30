import type { RequestLogItem } from '../types.js';
import type { RequestSortKey } from './view-state.js';

type Identity = Pick<RequestLogItem, 'model' | 'responseModel' | 'responseModelFull' | 'requestedModel' | 'modelEnum'>;

export const returnedModel = (r: Identity) => r.responseModelFull?.trim() || r.responseModel?.trim() || '';

// The numeric enum is stable across snapshots with and without a symbolic name.
// Never mix an unconfirmed request with a response that happens to share its label.
export function backendKeyOf(r: Identity) {
  const id = returnedModel(r);
  return JSON.stringify([id, r.modelEnum, id ? '' : r.requestedModel?.trim() || r.model]);
}

export const requestTokens = (row: RequestLogItem) => row.inputTokens + row.cacheReadTokens + row.outputTokens;
export const measurement = (n: number) => Number.isFinite(n) && n > 0 ? n : null;
export const requestCost = (row: RequestLogItem) =>
  row.costKnown === false || !Number.isFinite(row.costUsd) || row.costUsd < 0 ? null : row.costUsd;

const metrics: Record<RequestSortKey, (row: RequestLogItem) => number | null> = {
  newest: (r) => r.ts,
  cost: requestCost,
  tokens: requestTokens,
  ttft: (r) => measurement(r.ttftMs),
  tps: (r) => measurement(r.tps),
};

// Only the list and its export use the chosen ranking. Charts always sample the latest requests.
export function rankRequests(recent: RequestLogItem[], sort: RequestSortKey) {
  if (sort === 'newest') return recent;
  const metric = metrics[sort];
  return [...recent].sort((a, b) => (metric(b) ?? -1) - (metric(a) ?? -1) || b.ts - a.ts);
}

export function localDateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function csvCell(value: unknown) {
  let text = value == null ? '' : String(value);
  // Treat model names and IDs as text in spreadsheet applications.
  if (typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

type Format = 'csv' | 'json';

export function serializeRequests(rows: RequestLogItem[], format: Format): string {
  const records = rows.map((r) => {
    const costUsd = requestCost(r);
    return {
      id: r.id, timestamp: new Date(r.ts).toJSON(), source: r.source, model: r.model,
      modelId: r.modelId ?? null,
      responseModel: r.responseModel ?? null, responseModelFull: r.responseModelFull ?? null,
      requestedModel: r.requestedModel ?? null, modelEnum: r.modelEnum ?? null, modelEnumName: r.modelEnumName ?? null,
      conversationId: r.conversationId ?? null,
      inputTokens: r.inputTokens, cacheReadTokens: r.cacheReadTokens, outputTokens: r.outputTokens,
      thinkingTokens: r.thinkingTokens ?? null, responseTokens: r.responseTokens ?? null,
      streamingMs: r.streamingMs ?? null, durationMs: r.durationMs ?? null,
      totalTokens: requestTokens(r), ttftMs: measurement(r.ttftMs), tps: measurement(r.tps),
      costUsd, costKnown: costUsd !== null, anomalies: r.anomalies,
    };
  });
  if (format === 'json') return JSON.stringify(records.map((r, i) => ({ ...r, ts: rows[i].ts })), null, 2);
  const header = Object.keys(records[0] ?? {}).join(',');
  return [header, ...records.map((r) => Object.values({ ...r, anomalies: r.anomalies.join(';') }).map(csvCell).join(','))].join('\r\n');
}

export function downloadRequests(rows: RequestLogItem[], format: Format) {
  const content = serializeRequests(rows, format);
  const json = format === 'json';
  const blob = new Blob([json ? content : '\uFEFF' + content], {
    type: (json ? 'application/json' : 'text/csv') + ';charset=utf-8',
  });
  downloadBlob(blob, 'oasis-usage-' + localDateKey(new Date()) + '.' + format);
}

export function downloadBlob(blob: Blob, name: string) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  try {
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
