import { mapRequestEventRow } from './oasis-db-rows.js';
import type { SqliteDatabase } from './sqlite-loader.js';

export interface RequestFilter {
  startMs?: number;
  endMs?: number;
  source?: string;
  conversationId?: string;
  accountEmail?: string;
  limit?: number;
  offset?: number;
  order?: 'asc' | 'desc';
  includeCli?: boolean;
  includeAcp?: boolean;
}

function requestConditions(filter: RequestFilter) {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (filter.startMs != null) { clauses.push('timestamp_ms >= ?'); params.push(filter.startMs); }
  if (filter.endMs != null) { clauses.push('timestamp_ms <= ?'); params.push(filter.endMs); }
  if (filter.source && filter.source !== 'all') { clauses.push('source = ?'); params.push(filter.source); }
  if (filter.conversationId) { clauses.push('conversation_id = ?'); params.push(filter.conversationId); }
  if (filter.accountEmail) { clauses.push('LOWER(account_email) = LOWER(?)'); params.push(filter.accountEmail); }
  if (filter.includeCli === false) clauses.push("source != 'cli'");
  if (filter.includeAcp === false) clauses.push("source IN ('app', 'cli')");
  return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export function countRequestEvents(db: SqliteDatabase, filter: RequestFilter): number {
  const { where, params } = requestConditions(filter);
  return Number(db.prepare(`SELECT COUNT(*) AS n FROM request_events ${where}`).get(...params)?.n ?? 0);
}

export function queryRequestEvents(db: SqliteDatabase, filter: RequestFilter) {
  const { where, params } = requestConditions(filter);
  const dir = filter.order === 'desc' ? 'DESC' : 'ASC';
  let pagination = '';
  if (typeof filter.limit === 'number' && Number.isFinite(filter.limit) && filter.limit > 0) {
    pagination = ' LIMIT ? OFFSET ?';
    const safeOffset = typeof filter.offset === 'number' && Number.isFinite(filter.offset) ? filter.offset : 0;
    params.push(Math.floor(filter.limit), Math.max(0, Math.floor(safeOffset)));
  }
  return db.prepare(`SELECT * FROM request_events ${where} ORDER BY timestamp_ms ${dir}, rowid ${dir}${pagination}`)
    .all(...params).map(mapRequestEventRow);
}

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
export function queryUsageGroups(db: SqliteDatabase, startMs: number, endMs: number,
  sources: Pick<RequestFilter, 'includeCli' | 'includeAcp'> = {},
): StoredUsageGroup[] {
  const { where, params } = requestConditions({ startMs, endMs, includeCli: sources.includeCli, includeAcp: sources.includeAcp });
  return db.prepare(`
    SELECT model, role, MIN(timestamp_ms) AS timestampMs, COUNT(*) AS requests,
           SUM(input_tokens) AS inputTokens, SUM(cache_read_tokens) AS cacheReadTokens,
           SUM(output_tokens) AS outputTokens, SUM(cost_usd) AS costUsd
    FROM request_events
    ${where}
    GROUP BY model, role, CAST(timestamp_ms / 86400000 AS INTEGER), cost_usd IS NULL
    ORDER BY timestampMs
  `).all(...params).map((row) => ({
    model: String(row.model), role: String(row.role), timestampMs: Number(row.timestampMs),
    requests: Number(row.requests), inputTokens: Number(row.inputTokens),
    cacheReadTokens: Number(row.cacheReadTokens), outputTokens: Number(row.outputTokens),
    costUsd: row.costUsd == null ? null : Number(row.costUsd),
  }));
}
