import { mapRequestEventRow } from './oasis-db-rows.js';
import type { FocusRequest, StoredRequestEvent } from './oasis-db-types.js';
import type { SqliteDatabase, SqliteStatement } from './sqlite-loader.js';

const stmtCacheByDb = new WeakMap<SqliteDatabase, Map<string, SqliteStatement>>();
const MAX_CACHED_USAGE_STMTS = 64;

// The journal outlives individual request rows and their focus_seeded flags.
// All live collectors must therefore use the same inclusive lower bound as pruning.
export const TELEMETRY_RETENTION_DAYS = 30;
export function telemetryCutoffMs(nowMs: number, days = TELEMETRY_RETENTION_DAYS): number {
  return Math.floor(nowMs - days * 86_400_000);
}

function cachedStmt(db: SqliteDatabase, sql: string): SqliteStatement {
  let map = stmtCacheByDb.get(db);
  if (!map) {
    map = new Map();
    stmtCacheByDb.set(db, map);
  }
  let stmt = map.get(sql);
  if (!stmt) {
    if (map.size >= MAX_CACHED_USAGE_STMTS) map.clear();
    stmt = db.prepare(sql);
    map.set(sql, stmt);
  }
  return stmt;
}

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
  return Number(cachedStmt(db, `SELECT COUNT(*) AS n FROM request_events ${where}`).get(...params)?.n ?? 0);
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
  return cachedStmt(db, `SELECT * FROM request_events ${where} ORDER BY timestamp_ms ${dir}, rowid ${dir}${pagination}`)
    .all(...params).map(mapRequestEventRow);
}

/** Keep filtered scans on pending rows. Otherwise SQLite can choose the entire source history. */
export function pendingFocusRequests(db: SqliteDatabase, nowMs: number,
  sources: Pick<RequestFilter, 'includeCli' | 'includeAcp'> = {}, limit = 1024, startMs = 1,
): FocusRequest[] {
  const { where, params } = requestConditions({ startMs: Math.max(1, startMs), endMs: nowMs,
    includeCli: sources.includeCli, includeAcp: sources.includeAcp });
  return cachedStmt(db, `
    SELECT id, conversation_id, timestamp_ms, input_tokens, cache_read_tokens, output_tokens
    FROM request_events INDEXED BY idx_request_events_pending_focus
    ${where} AND focus_seeded = 0 AND id IS NOT NULL ORDER BY timestamp_ms LIMIT ?
  `).all(...params, limit).map((r) => ({
    id: String(r.id), conversationId: String(r.conversation_id), timestampMs: Number(r.timestamp_ms),
    inputTokens: Number(r.input_tokens), cacheReadTokens: Number(r.cache_read_tokens), outputTokens: Number(r.output_tokens),
  }));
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
 * The weekly cutoff and local midnight may fall inside a UTC pricing day.
 * Split those groups so their minimum timestamp identifies every window.
 */
export function queryUsageGroups(db: SqliteDatabase, startMs: number, endMs: number,
  sources: Pick<RequestFilter, 'includeCli' | 'includeAcp'> = {},
  splitAt?: readonly [number, number],
): StoredUsageGroup[] {
  const { where, params } = requestConditions({ startMs, endMs, includeCli: sources.includeCli, includeAcp: sources.includeAcp });
  if (splitAt) params.push(...splitAt);
  return cachedStmt(db, `
    SELECT model, role, MIN(timestamp_ms) AS timestampMs, COUNT(*) AS requests,
           SUM(input_tokens) AS inputTokens, SUM(cache_read_tokens) AS cacheReadTokens,
           SUM(output_tokens) AS outputTokens, SUM(cost_usd) AS costUsd
    FROM request_events
    ${where}
    GROUP BY model, role, CAST(timestamp_ms / 86400000 AS INTEGER), cost_usd IS NULL
      ${splitAt ? ', timestamp_ms >= ?, timestamp_ms >= ?' : ''}
    ORDER BY timestampMs
  `).all(...params).map((row) => ({
    model: String(row.model), role: String(row.role), timestampMs: Number(row.timestampMs),
    requests: Number(row.requests), inputTokens: Number(row.inputTokens),
    cacheReadTokens: Number(row.cacheReadTokens), outputTokens: Number(row.outputTokens),
    costUsd: row.costUsd == null ? null : Number(row.costUsd),
  }));
}

export function tokenCount(value: number): number {
  const n = Math.trunc(value);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

export function upsertRequestEvents(
  db: SqliteDatabase,
  transaction: <T>(fn: () => T) => T,
  events: readonly StoredRequestEvent[],
  retentionDays?: number,
): number {
  if (!events.length) return 0;
  const stmt = cachedStmt(db, `
    INSERT INTO request_events (
      id, conversation_id, source, source_id, source_label, account_email,
      project_name, project_path, model, response_model, response_model_full,
      model_enum, api_provider, service_tier, role, kind, step_index, timestamp_ms,
      input_tokens, cache_read_tokens, output_tokens, thinking_tokens, response_tokens,
      ttft_ms, streaming_ms, duration_ms, tps_duration_ms, tps, whole_tps, tps_mode,
      cost_usd, status, error, retries, retry_errors_json, extra_json
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      source=excluded.source,
      account_email=CASE WHEN excluded.account_email!='' THEN excluded.account_email ELSE request_events.account_email END,
      project_name=CASE WHEN excluded.project_name!='' THEN excluded.project_name ELSE request_events.project_name END,
      project_path=CASE WHEN excluded.project_path!='' THEN excluded.project_path ELSE request_events.project_path END,
      model=CASE WHEN excluded.model!='' THEN excluded.model ELSE request_events.model END,
      role=COALESCE(NULLIF(excluded.role,''), request_events.role),
      kind=COALESCE(NULLIF(excluded.kind,''), request_events.kind),
      response_model=excluded.response_model, response_model_full=excluded.response_model_full,
      model_enum=COALESCE(excluded.model_enum, request_events.model_enum),
      input_tokens=excluded.input_tokens, cache_read_tokens=excluded.cache_read_tokens,
      output_tokens=excluded.output_tokens, thinking_tokens=excluded.thinking_tokens, response_tokens=excluded.response_tokens,
      ttft_ms=excluded.ttft_ms, streaming_ms=excluded.streaming_ms, duration_ms=excluded.duration_ms,
      tps_duration_ms=excluded.tps_duration_ms, tps=excluded.tps, whole_tps=excluded.whole_tps, tps_mode=excluded.tps_mode,
      cost_usd=COALESCE(excluded.cost_usd, request_events.cost_usd), status=excluded.status, error=excluded.error, retries=excluded.retries,
      retry_errors_json=excluded.retry_errors_json, extra_json=excluded.extra_json
  `);
  let count = 0;
  transaction(() => {
    count = 0;
    // A long scan may have started before another process pruned this database.
    const cutoff = retentionDays ? telemetryCutoffMs(Date.now(), retentionDays) : -Infinity;
    for (const e of events) {
      if (!Number.isFinite(e.timestampMs) || e.timestampMs < cutoff) continue;
      const extra = (e.requestedModel || e.modelEnumName)
        ? { ...(e.extra ?? {}), ...(e.requestedModel ? { requestedModel: e.requestedModel } : {}), ...(e.modelEnumName ? { modelEnumName: e.modelEnumName } : {}) }
        : (e.extra ?? {});
      stmt.run(
        e.id, e.conversationId, e.source || 'app', e.sourceId ?? '', e.sourceLabel ?? '', e.accountEmail ?? '',
        e.projectName ?? '', e.projectPath ?? '', e.model ?? '', e.responseModel ?? '', e.responseModelFull ?? '',
        e.modelEnum ?? null, e.apiProvider ?? null, e.serviceTier ?? '', e.role ?? '', e.kind ?? '', e.stepIndex ?? null, Math.floor(e.timestampMs),
        tokenCount(e.inputTokens), tokenCount(e.cacheReadTokens), tokenCount(e.outputTokens),
        tokenCount(e.thinkingTokens), tokenCount(e.responseTokens),
        e.ttftMs ?? null, e.streamingMs ?? null, e.durationMs ?? null, e.tpsDurationMs ?? null, e.tps ?? null, e.wholeTps ?? null, e.tpsMode ?? null,
        e.costUsd ?? null, e.status || 'recorded', e.error ?? '', e.retries ?? 0, JSON.stringify(e.retryErrors ?? []), JSON.stringify(extra),
      );
      count++;
    }
  });
  return count;
}
