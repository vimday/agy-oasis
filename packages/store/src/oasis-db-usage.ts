import type { SqliteDatabase } from './sqlite-loader.js';

export interface StoredUsageGroup {
  model: string;
  role: string;
  timestampMs: number;
  requests: number;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  costUsd: number | null;
}

/**
 * Keep the live summary independent of the request explorer's page size. Pricing
 * can change by role and UTC date. Group unpriced requests separately so only
 * those tokens are estimated, preserving explicit costs (including zero).
 */
export function queryUsageGroups(db: SqliteDatabase, startMs: number, endMs: number): StoredUsageGroup[] {
  return db.prepare(`
    SELECT model, role, MIN(timestamp_ms) AS timestampMs, COUNT(*) AS requests,
           SUM(input_tokens) AS inputTokens, SUM(cache_read_tokens) AS cacheReadTokens,
           SUM(output_tokens) AS outputTokens, SUM(cost_usd) AS costUsd
    FROM request_events
    WHERE timestamp_ms BETWEEN ? AND ?
    GROUP BY model, role, CAST(timestamp_ms / 86400000 AS INTEGER), cost_usd IS NULL
    ORDER BY timestampMs
  `).all(startMs, endMs).map((row) => ({
    model: String(row.model), role: String(row.role), timestampMs: Number(row.timestampMs),
    requests: Number(row.requests), inputTokens: Number(row.inputTokens),
    cacheReadTokens: Number(row.cacheReadTokens), outputTokens: Number(row.outputTokens),
    costUsd: row.costUsd == null ? null : Number(row.costUsd),
  }));
}
