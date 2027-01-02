import type { SqliteStatement } from './sqlite-loader.js';
import {
  mapAccountMetaRow,
  mapExternalWorkerRow,
  mapFocusDailyRow,
  mapHookEventRow,
  mapQuotaSampleRow,
  mapQuotaSnapshotRow,
  mapScanWatermarkRow,
  mapTimelineRow,
  mapTitleRow,
  mapTranslationRow,
} from './oasis-db-rows.js';
import { TELEMETRY_RETENTION_DAYS, telemetryCutoffMs } from './oasis-db-usage.js';
import type {
  StoredAccountMeta,
  StoredAccountTimelineEntry,
  StoredExternalWorker,
  StoredFocusDaily,
  StoredHookEvent,
  StoredQuotaSample,
  StoredQuotaSnapshot,
  StoredScanWatermark,
  StoredTitleEntry,
  StoredTranslationEntry,
} from './oasis-db-types.js';

export type StmtFn = (sql: string) => SqliteStatement;

export function upsertQuotaSampleRow(stmt: StmtFn, s: StoredQuotaSample): void {
  stmt(`INSERT INTO quota_samples (id,reset_time_ms,account_email,bucket_id,window,active,last_at_ms,data_json) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id,reset_time_ms) DO UPDATE SET active=excluded.active,last_at_ms=excluded.last_at_ms,data_json=excluded.data_json`)
    .run(s.id, Math.floor(s.resetTimeMs), s.accountEmail, s.bucketId, s.window, s.active ? 1 : 0, Math.floor(s.lastAtMs), JSON.stringify(s.data));
}

export function listQuotaSampleRows(stmt: StmtFn, minResetMs = 0): StoredQuotaSample[] {
  return stmt('SELECT * FROM quota_samples WHERE reset_time_ms >= ? ORDER BY last_at_ms DESC').all(Math.floor(minResetMs)).map(mapQuotaSampleRow);
}

export function upsertQuotaSnapshotRow(stmt: StmtFn, s: StoredQuotaSnapshot): void {
  stmt(`INSERT INTO quota_snapshots (account_email,observed_at_ms,groups_json,buckets_json,official_json) VALUES (?,?,?,?,?) ON CONFLICT(account_email) DO UPDATE SET observed_at_ms=excluded.observed_at_ms,groups_json=excluded.groups_json,buckets_json=excluded.buckets_json,official_json=COALESCE(excluded.official_json,quota_snapshots.official_json)`)
    .run(s.accountEmail.toLowerCase(), Math.floor(s.observedAtMs), JSON.stringify(s.groups), JSON.stringify(s.buckets), s.official ? JSON.stringify(s.official) : null);
}

export function listQuotaSnapshotRows(stmt: StmtFn): StoredQuotaSnapshot[] {
  return stmt('SELECT * FROM quota_snapshots ORDER BY observed_at_ms DESC LIMIT 32').all().map(mapQuotaSnapshotRow);
}

export function appendAccountTimelineRow(stmt: StmtFn, email: string, sinceMs: number): void {
  stmt('INSERT OR IGNORE INTO account_timeline (email, since_ms) VALUES (?, ?)').run(email.trim().toLowerCase(), Math.floor(sinceMs));
}

export function listAccountTimelineRows(stmt: StmtFn): StoredAccountTimelineEntry[] {
  return stmt('SELECT email, since_ms FROM account_timeline ORDER BY since_ms ASC').all().map(mapTimelineRow);
}

export function upsertFocusDailyRow(stmt: StmtFn, r: StoredFocusDaily): void {
  const safeInt = (n: number | undefined) => (Number.isFinite(n) ? Math.trunc(n!) : 0);
  stmt(`INSERT INTO focus_daily (date_key,keystrokes,typed_chars,input_tokens,cache_tokens,output_tokens,active_seconds,turns,hourly_json,updated_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(date_key) DO UPDATE SET keystrokes=excluded.keystrokes,typed_chars=excluded.typed_chars,input_tokens=excluded.input_tokens,cache_tokens=excluded.cache_tokens,output_tokens=excluded.output_tokens,active_seconds=excluded.active_seconds,turns=excluded.turns,hourly_json=excluded.hourly_json,updated_at_ms=excluded.updated_at_ms`)
    .run(r.dateKey, safeInt(r.keystrokes), safeInt(r.typedChars),
      safeInt(r.inputTokens), safeInt(r.cacheTokens), safeInt(r.outputTokens),
      safeInt(r.activeSeconds), safeInt(r.turns), JSON.stringify(r.hourly ?? {}), safeInt(r.updatedAtMs));
}

export function getFocusDailyRow(stmt: StmtFn, dateKey: string, forUpdate = false): StoredFocusDaily | null {
  const row = stmt('SELECT * FROM focus_daily WHERE date_key = ?').get(dateKey);
  return row ? mapFocusDailyRow(row, forUpdate) : null;
}

export function listFocusDailyRows(stmt: StmtFn, sinceDateKey?: string): StoredFocusDaily[] {
  const rows = sinceDateKey
    ? stmt('SELECT * FROM focus_daily WHERE date_key >= ? ORDER BY date_key ASC').all(sinceDateKey)
    : stmt('SELECT * FROM focus_daily ORDER BY date_key ASC').all();
  return rows.map((row) => mapFocusDailyRow(row));
}

export function getTranslationRow(stmt: StmtFn, cacheKey: string, nowMs = Date.now()): StoredTranslationEntry | null {
  const r = stmt('SELECT * FROM translation_cache WHERE cache_key = ?').get(cacheKey);
  if (!r) return null;
  const nowInt = Math.floor(nowMs);
  const prevUsed = Number(r.last_used_at_ms ?? 0);
  if (nowInt - prevUsed >= 3_600_000) {
    try { stmt('UPDATE translation_cache SET last_used_at_ms = ? WHERE cache_key = ?').run(nowInt, cacheKey); } catch {}
    return mapTranslationRow(r, nowInt);
  }
  return mapTranslationRow(r, prevUsed || nowInt);
}

export function putTranslationRow(stmt: StmtFn, e: StoredTranslationEntry): void {
  stmt(`INSERT INTO translation_cache (cache_key,source_lang,target_lang,provider,translated_text,created_at_ms,last_used_at_ms) VALUES (?,?,?,?,?,?,?) ON CONFLICT(cache_key) DO UPDATE SET translated_text=excluded.translated_text,provider=excluded.provider,last_used_at_ms=excluded.last_used_at_ms`)
    .run(e.cacheKey, e.sourceLang, e.targetLang, e.provider, e.translatedText, Math.floor(e.createdAtMs), Math.floor(e.lastUsedAtMs));
}

export function getTitleCacheRow(stmt: StmtFn, conversationId: string): StoredTitleEntry | null {
  const r = stmt('SELECT * FROM title_cache WHERE conversation_id = ?').get(conversationId);
  return r ? mapTitleRow(r) : null;
}

export function putTitleCacheRow(stmt: StmtFn, e: StoredTitleEntry): void {
  stmt(`INSERT INTO title_cache (conversation_id,source_title,target_lang,translated_title,updated_at_ms) VALUES (?,?,?,?,?) ON CONFLICT(conversation_id) DO UPDATE SET source_title=excluded.source_title,target_lang=excluded.target_lang,translated_title=excluded.translated_title,updated_at_ms=excluded.updated_at_ms`)
    .run(e.conversationId, e.sourceTitle, e.targetLang, e.translatedTitle, Math.floor(e.updatedAtMs));
}

export function upsertAccountMetaRow(stmt: StmtFn, a: StoredAccountMeta): void {
  stmt(`INSERT INTO accounts_meta (id,scope,email,name,alias,avatar_url,tier_json,available_models_json,disabled,last_used_at_ms,synced_at_ms,extra_json,updated_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET scope=excluded.scope,email=excluded.email,name=excluded.name,alias=excluded.alias,avatar_url=excluded.avatar_url,tier_json=excluded.tier_json,available_models_json=excluded.available_models_json,disabled=excluded.disabled,last_used_at_ms=excluded.last_used_at_ms,synced_at_ms=excluded.synced_at_ms,extra_json=excluded.extra_json,updated_at_ms=excluded.updated_at_ms`)
    .run(a.id, a.scope || 'local', a.email, a.name ?? '', a.alias ?? '', a.avatarUrl ?? '', JSON.stringify(a.tier ?? {}), JSON.stringify(a.availableModels ?? []), a.disabled ? 1 : 0, a.lastUsedAtMs ?? null, a.syncedAtMs ?? null, JSON.stringify(a.extra ?? {}), Math.floor(a.updatedAtMs));
}

export function listAccountMetaRows(stmt: StmtFn, scope?: string): StoredAccountMeta[] {
  const rows = scope
    ? stmt('SELECT * FROM accounts_meta WHERE scope = ? ORDER BY updated_at_ms DESC').all(scope)
    : stmt('SELECT * FROM accounts_meta ORDER BY updated_at_ms DESC').all();
  return rows.map(mapAccountMetaRow);
}

export function insertHookEventRow(stmt: StmtFn, ev: StoredHookEvent): number {
  const rawStr = JSON.stringify(ev.raw ?? {});
  const bytes = Buffer.byteLength(rawStr, 'utf8');
  const boundedRaw = bytes <= 4096 ? rawStr : JSON.stringify({ _truncated: true, bytes });
  const res = stmt(`INSERT INTO hook_events (event_name,conversation_id,transcript_path,model_name,cwd,tool_name,tool_call_id,step_idx,invocation_num,error_text,termination_reason,fully_idle,continuation_active,ts_ms,raw_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(ev.eventName, ev.conversationId ?? '', ev.transcriptPath ?? '', ev.modelName ?? '', ev.cwd ?? '', ev.toolName ?? '', ev.toolCallId ?? '', ev.stepIdx ?? null, ev.invocationNum ?? null, ev.errorText ?? '', ev.terminationReason ?? '', ev.fullyIdle == null ? null : ev.fullyIdle ? 1 : 0, ev.continuationActive == null ? null : ev.continuationActive ? 1 : 0, Math.floor(ev.tsMs), boundedRaw);
  return Number(res.lastInsertRowid);
}

export function listHookEventRows(stmt: StmtFn, limit = 200, conversationId?: string): StoredHookEvent[] {
  const rows = conversationId
    ? stmt('SELECT * FROM hook_events WHERE conversation_id = ? ORDER BY ts_ms DESC LIMIT ?').all(conversationId, limit)
    : stmt('SELECT * FROM hook_events ORDER BY ts_ms DESC LIMIT ?').all(limit);
  return rows.map(mapHookEventRow);
}

export function runPruneRetention(
  stmt: StmtFn, transaction: <T>(fn: () => T) => T,
  maxHooks = 2_000, maxTranslations = 4_000, maxAgeDays = TELEMETRY_RETENTION_DAYS, nowMs = Date.now(),
): void {
  transaction(() => {
    stmt('DELETE FROM hook_events WHERE id NOT IN (SELECT id FROM hook_events ORDER BY id DESC LIMIT ?)').run(maxHooks);
    stmt('DELETE FROM translation_cache WHERE cache_key NOT IN (SELECT cache_key FROM translation_cache ORDER BY last_used_at_ms DESC LIMIT ?)').run(maxTranslations);
    stmt('DELETE FROM title_cache WHERE conversation_id NOT IN (SELECT conversation_id FROM title_cache ORDER BY updated_at_ms DESC LIMIT ?)').run(maxTranslations);
    if (maxAgeDays > 0) {
      const cutoffMs = telemetryCutoffMs(nowMs, maxAgeDays);
      stmt('DELETE FROM request_events WHERE timestamp_ms < ?').run(cutoffMs);
      stmt('DELETE FROM hook_events WHERE ts_ms < ?').run(cutoffMs);
      stmt('DELETE FROM quota_samples WHERE last_at_ms < ?').run(cutoffMs);
      const wmInferredCutoff = telemetryCutoffMs(nowMs, Math.max(maxAgeDays * 6, 180));
      stmt(`DELETE FROM scan_watermarks WHERE (last_scanned_at_ms < ? AND extra_json NOT LIKE '%"inferredDates"%') OR last_scanned_at_ms < ?`).run(cutoffMs, wmInferredCutoff);
      stmt(`DELETE FROM external_workers WHERE status NOT IN ('running','queued','pending') AND COALESCE(finished_at_ms, updated_at_ms, created_at_ms) < ?`).run(cutoffMs);
    }
  });
}

export function upsertExternalWorkerRow(stmt: StmtFn, w: StoredExternalWorker): void {
  stmt(`INSERT INTO external_workers (worker_id,backend,owner_conversation_id,status,label,cwd,pid,created_at_ms,updated_at_ms,finished_at_ms,result_json,meta_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(worker_id) DO UPDATE SET status=excluded.status,label=excluded.label,pid=excluded.pid,updated_at_ms=excluded.updated_at_ms,finished_at_ms=excluded.finished_at_ms,result_json=excluded.result_json,meta_json=excluded.meta_json`)
    .run(w.workerId, w.backend, w.ownerConversationId ?? '', w.status, w.label ?? '', w.cwd ?? '', w.pid ?? null, Math.floor(w.createdAtMs), Math.floor(w.updatedAtMs), w.finishedAtMs ?? null, w.result !== undefined ? JSON.stringify(w.result) : null, JSON.stringify(w.meta ?? {}));
}

export function getExternalWorkerRow(stmt: StmtFn, workerId: string): StoredExternalWorker | null {
  const row = stmt('SELECT * FROM external_workers WHERE worker_id = ?').get(workerId);
  return row ? mapExternalWorkerRow(row) : null;
}

export function listExternalWorkerRows(
  stmt: StmtFn, ownerConversationId?: string, status?: string, limit?: number,
): StoredExternalWorker[] {
  if (typeof limit === 'number' && Number.isFinite(limit) && Math.floor(limit) <= 0) return [];
  const limInt = typeof limit === 'number' && Number.isFinite(limit) ? Math.floor(limit) : 0;
  const hasLimit = limInt > 0;
  const limClause = hasLimit ? ' LIMIT ?' : '';
  const limArgs = hasLimit ? [limInt] : [];
  const rows = ownerConversationId && status
    ? stmt(`SELECT * FROM external_workers WHERE owner_conversation_id = ? AND status = ? ORDER BY created_at_ms DESC${limClause}`).all(ownerConversationId, status, ...limArgs)
    : ownerConversationId
      ? stmt(`SELECT * FROM external_workers WHERE owner_conversation_id = ? ORDER BY created_at_ms DESC${limClause}`).all(ownerConversationId, ...limArgs)
      : status
        ? stmt(`SELECT * FROM external_workers WHERE status = ? ORDER BY created_at_ms DESC${limClause}`).all(status, ...limArgs)
        : stmt(`SELECT * FROM external_workers ORDER BY created_at_ms DESC${limClause}`).all(...limArgs);
  return rows.map(mapExternalWorkerRow);
}

export function deleteScanWatermarkRow(stmt: StmtFn, sourceKey: string): void {
  stmt('DELETE FROM scan_watermarks WHERE source_key = ?').run(sourceKey);
}

export function getScanWatermarkRow(stmt: StmtFn, sourceKey: string): StoredScanWatermark | null {
  const r = stmt('SELECT * FROM scan_watermarks WHERE source_key = ?').get(sourceKey);
  return r ? mapScanWatermarkRow(r) : null;
}

export function listScanWatermarkRows(stmt: StmtFn): StoredScanWatermark[] {
  return stmt('SELECT * FROM scan_watermarks ORDER BY last_scanned_at_ms DESC').all().map(mapScanWatermarkRow);
}

export function listScanWatermarkStampMap(stmt: StmtFn): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of stmt('SELECT source_key, stamp FROM scan_watermarks').all()) {
    if (typeof r.source_key === 'string' && typeof r.stamp === 'string') out.set(r.source_key, r.stamp);
  }
  return out;
}

export function setScanWatermarkRow(stmt: StmtFn, wm: StoredScanWatermark): void {
  stmt(`INSERT INTO scan_watermarks (source_key,stamp,last_scanned_at_ms,extra_json) VALUES (?,?,?,?) ON CONFLICT(source_key) DO UPDATE SET stamp=excluded.stamp,last_scanned_at_ms=excluded.last_scanned_at_ms,extra_json=excluded.extra_json`)
    .run(wm.sourceKey, wm.stamp, Math.floor(wm.lastScannedAtMs), JSON.stringify(wm.extra ?? {}));
}
