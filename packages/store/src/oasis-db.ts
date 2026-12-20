import { chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ensureSecureDir, SECURE_DIR_MODE, SECURE_FILE_MODE } from './atomic-fs.js';
import { queryUsageGroups, type StoredUsageGroup } from './oasis-db-usage.js';
import { OASIS_DB_MIGRATIONS } from './oasis-db-schema.js';
import {
  mapAccountMetaRow,
  mapExternalWorkerRow,
  mapFocusDailyRow,
  mapHookEventRow,
  mapQuotaSampleRow,
  mapQuotaSnapshotRow,
  mapRequestEventRow,
  mapScanWatermarkRow,
  mapTimelineRow,
  mapTitleRow,
  mapTranslationRow,
  safeJsonParse,
} from './oasis-db-rows.js';
import { openSqliteDatabase, type SqliteDatabase } from './sqlite-loader.js';
import type {
  StoredAccountMeta,
  StoredAccountTimelineEntry,
  StoredExternalWorker,
  StoredFocusDaily,
  StoredHookEvent,
  StoredQuotaSample,
  StoredQuotaSnapshot,
  StoredRequestEvent,
  StoredScanWatermark,
  StoredTitleEntry,
  StoredTranslationEntry,
} from './oasis-db-types.js';

export function resolveOasisHome(env: NodeJS.ProcessEnv = process.env): string {
  const override = env.AGY_OASIS_HOME?.trim();
  if (override) return resolve(override);
  const userHome = env.HOME?.trim() || env.USERPROFILE?.trim() || homedir();
  return join(userHome, '.gemini', 'oasis');
}

export function resolveOasisDbPath(env: NodeJS.ProcessEnv = process.env): string {
  return join(resolveOasisHome(env), 'oasis.db');
}

export interface OasisDbOptions {
  dbPath?: string;
  env?: NodeJS.ProcessEnv;
  memory?: boolean;
}

const MAX_BUSY_RETRIES = 3;
const BUSY_BACKOFF_BASE_MS = 25;

function isSqliteBusyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; errstr?: unknown; message?: unknown };
  const text = `${String(e.code ?? '')} ${String(e.errstr ?? '')} ${String(e.message ?? '')}`;
  return /SQLITE_BUSY|database(?: table)? is locked/i.test(text);
}

function sleepSyncMs(ms: number): void {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) { /* fallback */ }
  }
}

export class OasisDb {
  readonly dbPath: string;
  private readonly db: SqliteDatabase;
  private closed = false;

  constructor(options: OasisDbOptions | string = {}) {
    const opts: OasisDbOptions =
      typeof options === 'string'
        ? options.trim() === ':memory:'
          ? { memory: true }
          : options.trim()
            ? { dbPath: options.trim() }
            : {}
        : options;
    this.dbPath = opts.memory ? ':memory:' : opts.dbPath ? resolve(opts.dbPath) : resolveOasisDbPath(opts.env);
    if (this.dbPath !== ':memory:') ensureSecureDir(dirname(this.dbPath), SECURE_DIR_MODE);
    this.db = openSqliteDatabase(this.dbPath);
    this.db.exec('PRAGMA busy_timeout = 5000;');
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 1000;');
      if (process.platform !== 'win32') {
        try { chmodSync(this.dbPath, SECURE_FILE_MODE); } catch { /* ignore */ }
      }
    }
    this.db.exec('PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');
    this.runMigrations();
  }

  private runMigrations(): void {
    this.db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at_ms INTEGER NOT NULL);`);
    const applied = new Set<number>(this.db.prepare('SELECT version FROM schema_migrations').all().map((r) => Number(r.version)));
    const insertMig = this.db.prepare('INSERT INTO schema_migrations (version, name, applied_at_ms) VALUES (?, ?, ?)');
    for (const mig of OASIS_DB_MIGRATIONS) {
      if (applied.has(mig.version)) continue;
      this.transaction(() => {
        // A second process may have initialized this database while BEGIN was waiting.
        if (this.db.prepare('SELECT 1 FROM schema_migrations WHERE version = ?').get(mig.version)) return;
        this.db.exec(mig.sql);
        insertMig.run(mig.version, mig.name, Date.now());
      });
    }
  }

  getMigrationVersion(): number {
    return Number(this.db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get()?.v ?? 0);
  }

  transaction<T>(fn: () => T): T {
    for (let attempt = 0; ; attempt++) {
      try {
        this.db.exec('BEGIN IMMEDIATE');
        const result = fn();
        this.db.exec('COMMIT');
        return result;
      } catch (err) {
        try { this.db.exec('ROLLBACK'); } catch { /* ignore */ }
        if (attempt < MAX_BUSY_RETRIES && isSqliteBusyError(err)) {
          sleepSyncMs(BUSY_BACKOFF_BASE_MS * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
  }

  checkpoint(): void {
    if (this.closed || this.dbPath === ':memory:') return;
    try { this.db.exec('PRAGMA wal_checkpoint(PASSIVE);'); } catch { /* ignore */ }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.db.close();
  }

  getSettingJson(key: string): string | null {
    const row = this.db.prepare('SELECT value_json FROM settings WHERE key = ?').get(key);
    return row ? String(row.value_json) : null;
  }

  getSetting<T = unknown>(key: string): T | null {
    return safeJsonParse<T | null>(this.getSettingJson(key), null);
  }

  setSetting(key: string, value: unknown, nowMs = Date.now()): void {
    this.db
      .prepare('INSERT INTO settings (key, value_json, updated_at_ms) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at_ms = excluded.updated_at_ms')
      .run(key, JSON.stringify(value), Math.floor(nowMs));
  }

  deleteSetting(key: string): void {
    this.db.prepare('DELETE FROM settings WHERE key = ?').run(key);
  }

  upsertRequestEvents(events: readonly StoredRequestEvent[]): number {
    if (!events.length) return 0;
    const stmt = this.db.prepare(`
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
        response_model=excluded.response_model, response_model_full=excluded.response_model_full,
        input_tokens=excluded.input_tokens, cache_read_tokens=excluded.cache_read_tokens,
        output_tokens=excluded.output_tokens, thinking_tokens=excluded.thinking_tokens, response_tokens=excluded.response_tokens,
        ttft_ms=excluded.ttft_ms, streaming_ms=excluded.streaming_ms, duration_ms=excluded.duration_ms,
        tps_duration_ms=excluded.tps_duration_ms, tps=excluded.tps, whole_tps=excluded.whole_tps, tps_mode=excluded.tps_mode,
        cost_usd=excluded.cost_usd, status=excluded.status, error=excluded.error, retries=excluded.retries,
        retry_errors_json=excluded.retry_errors_json, extra_json=excluded.extra_json
    `);
    let count = 0;
    this.transaction(() => {
      for (const e of events) {
        stmt.run(
          e.id, e.conversationId, e.source || 'app', e.sourceId ?? '', e.sourceLabel ?? '', e.accountEmail ?? '',
          e.projectName ?? '', e.projectPath ?? '', e.model ?? '', e.responseModel ?? '', e.responseModelFull ?? '',
          e.modelEnum ?? null, e.apiProvider ?? null, e.serviceTier ?? '', e.role ?? '', e.kind ?? '', e.stepIndex ?? null, Math.floor(e.timestampMs),
          e.inputTokens | 0, e.cacheReadTokens | 0, e.outputTokens | 0, e.thinkingTokens | 0, e.responseTokens | 0,
          e.ttftMs ?? null, e.streamingMs ?? null, e.durationMs ?? null, e.tpsDurationMs ?? null, e.tps ?? null, e.wholeTps ?? null, e.tpsMode ?? null,
          e.costUsd ?? null, e.status || 'recorded', e.error ?? '', e.retries ?? 0, JSON.stringify(e.retryErrors ?? []), JSON.stringify(e.extra ?? {}),
        );
        count++;
      }
    });
    return count;
  }

  queryRequestEvents(filter: { startMs?: number; endMs?: number; source?: string; conversationId?: string; accountEmail?: string; limit?: number; order?: 'asc' | 'desc' } = {}): StoredRequestEvent[] {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter.startMs != null) { clauses.push('timestamp_ms >= ?'); params.push(filter.startMs); }
    if (filter.endMs != null) { clauses.push('timestamp_ms <= ?'); params.push(filter.endMs); }
    if (filter.source && filter.source !== 'all') { clauses.push('source = ?'); params.push(filter.source); }
    if (filter.conversationId) { clauses.push('conversation_id = ?'); params.push(filter.conversationId); }
    if (filter.accountEmail) { clauses.push('LOWER(account_email) = LOWER(?)'); params.push(filter.accountEmail); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const dir = filter.order === 'desc' ? 'DESC' : 'ASC';
    const lim = filter.limit != null && filter.limit > 0 ? ` LIMIT ${Math.floor(filter.limit)}` : '';
    return this.db.prepare(`SELECT * FROM request_events ${where} ORDER BY timestamp_ms ${dir}${lim}`).all(...params).map(mapRequestEventRow);
  }

  queryUsageGroups(startMs: number, endMs: number): StoredUsageGroup[] {
    return queryUsageGroups(this.db, startMs, endMs);
  }

  upsertQuotaSample(s: StoredQuotaSample): void {
    this.db.prepare(`INSERT INTO quota_samples (id,reset_time_ms,account_email,bucket_id,window,active,last_at_ms,data_json) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id,reset_time_ms) DO UPDATE SET active=excluded.active,last_at_ms=excluded.last_at_ms,data_json=excluded.data_json`)
      .run(s.id, Math.floor(s.resetTimeMs), s.accountEmail, s.bucketId, s.window, s.active ? 1 : 0, Math.floor(s.lastAtMs), JSON.stringify(s.data));
  }

  listQuotaSamples(minResetMs = 0): StoredQuotaSample[] {
    return this.db.prepare('SELECT * FROM quota_samples WHERE reset_time_ms >= ? ORDER BY last_at_ms DESC').all(Math.floor(minResetMs)).map(mapQuotaSampleRow);
  }

  pruneQuotaSamplesBefore(cutoffResetMs: number): void {
    this.db.prepare('DELETE FROM quota_samples WHERE reset_time_ms < ?').run(Math.floor(cutoffResetMs));
  }

  upsertQuotaSnapshot(s: StoredQuotaSnapshot): void {
    this.db.prepare(`INSERT INTO quota_snapshots (account_email,observed_at_ms,groups_json,buckets_json,official_json) VALUES (?,?,?,?,?) ON CONFLICT(account_email) DO UPDATE SET observed_at_ms=excluded.observed_at_ms,groups_json=excluded.groups_json,buckets_json=excluded.buckets_json,official_json=COALESCE(excluded.official_json,quota_snapshots.official_json)`)
      .run(s.accountEmail.toLowerCase(), Math.floor(s.observedAtMs), JSON.stringify(s.groups), JSON.stringify(s.buckets), s.official ? JSON.stringify(s.official) : null);
  }

  listQuotaSnapshots(): StoredQuotaSnapshot[] {
    return this.db.prepare('SELECT * FROM quota_snapshots ORDER BY observed_at_ms DESC LIMIT 32').all().map(mapQuotaSnapshotRow);
  }

  appendAccountTimeline(email: string, sinceMs: number): void {
    this.db.prepare('INSERT OR IGNORE INTO account_timeline (email, since_ms) VALUES (?, ?)').run(email.trim().toLowerCase(), Math.floor(sinceMs));
  }

  getAccountTimeline(): StoredAccountTimelineEntry[] {
    return this.db.prepare('SELECT email, since_ms FROM account_timeline ORDER BY since_ms ASC').all().map(mapTimelineRow);
  }

  upsertFocusDaily(r: StoredFocusDaily): void {
    this.db.prepare(`INSERT INTO focus_daily (date_key,keystrokes,typed_chars,input_tokens,cache_tokens,output_tokens,active_seconds,turns,hourly_json,updated_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(date_key) DO UPDATE SET keystrokes=excluded.keystrokes,typed_chars=excluded.typed_chars,input_tokens=excluded.input_tokens,cache_tokens=excluded.cache_tokens,output_tokens=excluded.output_tokens,active_seconds=excluded.active_seconds,turns=excluded.turns,hourly_json=excluded.hourly_json,updated_at_ms=excluded.updated_at_ms`)
      .run(r.dateKey, r.keystrokes | 0, r.typedChars | 0, r.inputTokens | 0, r.cacheTokens | 0, r.outputTokens | 0, r.activeSeconds | 0, r.turns | 0, JSON.stringify(r.hourly), Math.floor(r.updatedAtMs));
  }

  getFocusDaily(dateKey: string): StoredFocusDaily | null {
    const row = this.db.prepare('SELECT * FROM focus_daily WHERE date_key = ?').get(dateKey);
    return row ? mapFocusDailyRow(row) : null;
  }

  listFocusDaily(sinceDateKey?: string): StoredFocusDaily[] {
    const rows = sinceDateKey
      ? this.db.prepare('SELECT * FROM focus_daily WHERE date_key >= ? ORDER BY date_key ASC').all(sinceDateKey)
      : this.db.prepare('SELECT * FROM focus_daily ORDER BY date_key ASC').all();
    return rows.map(mapFocusDailyRow);
  }

  getTranslation(cacheKey: string, nowMs = Date.now()): StoredTranslationEntry | null {
    const r = this.db.prepare('SELECT * FROM translation_cache WHERE cache_key = ?').get(cacheKey);
    if (!r) return null;
    this.db.prepare('UPDATE translation_cache SET last_used_at_ms = ? WHERE cache_key = ?').run(Math.floor(nowMs), cacheKey);
    return mapTranslationRow(r, Math.floor(nowMs));
  }

  putTranslation(e: StoredTranslationEntry): void {
    this.db.prepare(`INSERT INTO translation_cache (cache_key,source_lang,target_lang,provider,translated_text,created_at_ms,last_used_at_ms) VALUES (?,?,?,?,?,?,?) ON CONFLICT(cache_key) DO UPDATE SET translated_text=excluded.translated_text,provider=excluded.provider,last_used_at_ms=excluded.last_used_at_ms`)
      .run(e.cacheKey, e.sourceLang, e.targetLang, e.provider, e.translatedText, Math.floor(e.createdAtMs), Math.floor(e.lastUsedAtMs));
  }

  getTitleCache(conversationId: string): StoredTitleEntry | null {
    const r = this.db.prepare('SELECT * FROM title_cache WHERE conversation_id = ?').get(conversationId);
    return r ? mapTitleRow(r) : null;
  }

  putTitleCache(e: StoredTitleEntry): void {
    this.db.prepare(`INSERT INTO title_cache (conversation_id,source_title,target_lang,translated_title,updated_at_ms) VALUES (?,?,?,?,?) ON CONFLICT(conversation_id) DO UPDATE SET source_title=excluded.source_title,target_lang=excluded.target_lang,translated_title=excluded.translated_title,updated_at_ms=excluded.updated_at_ms`)
      .run(e.conversationId, e.sourceTitle, e.targetLang, e.translatedTitle, Math.floor(e.updatedAtMs));
  }

  upsertAccountMeta(a: StoredAccountMeta): void {
    this.db.prepare(`INSERT INTO accounts_meta (id,scope,email,name,alias,avatar_url,tier_json,available_models_json,disabled,last_used_at_ms,synced_at_ms,extra_json,updated_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET scope=excluded.scope,email=excluded.email,name=excluded.name,alias=excluded.alias,avatar_url=excluded.avatar_url,tier_json=excluded.tier_json,available_models_json=excluded.available_models_json,disabled=excluded.disabled,last_used_at_ms=excluded.last_used_at_ms,synced_at_ms=excluded.synced_at_ms,extra_json=excluded.extra_json,updated_at_ms=excluded.updated_at_ms`)
      .run(a.id, a.scope || 'local', a.email, a.name ?? '', a.alias ?? '', a.avatarUrl ?? '', JSON.stringify(a.tier ?? {}), JSON.stringify(a.availableModels ?? []), a.disabled ? 1 : 0, a.lastUsedAtMs ?? null, a.syncedAtMs ?? null, JSON.stringify(a.extra ?? {}), Math.floor(a.updatedAtMs));
  }

  listAccountsMeta(scope?: string): StoredAccountMeta[] {
    const rows = scope
      ? this.db.prepare('SELECT * FROM accounts_meta WHERE scope = ? ORDER BY updated_at_ms DESC').all(scope)
      : this.db.prepare('SELECT * FROM accounts_meta ORDER BY updated_at_ms DESC').all();
    return rows.map(mapAccountMetaRow);
  }

  deleteAccountMeta(id: string): void {
    this.db.prepare('DELETE FROM accounts_meta WHERE id = ?').run(id);
  }

  insertHookEvent(ev: StoredHookEvent): number {
    const res = this.db.prepare(`INSERT INTO hook_events (event_name,conversation_id,transcript_path,model_name,cwd,tool_name,tool_call_id,step_idx,invocation_num,error_text,termination_reason,fully_idle,continuation_active,ts_ms,raw_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(ev.eventName, ev.conversationId ?? '', ev.transcriptPath ?? '', ev.modelName ?? '', ev.cwd ?? '', ev.toolName ?? '', ev.toolCallId ?? '', ev.stepIdx ?? null, ev.invocationNum ?? null, ev.errorText ?? '', ev.terminationReason ?? '', ev.fullyIdle == null ? null : ev.fullyIdle ? 1 : 0, ev.continuationActive == null ? null : ev.continuationActive ? 1 : 0, Math.floor(ev.tsMs), JSON.stringify(ev.raw ?? {}));
    return Number(res.lastInsertRowid);
  }

  listHookEvents(limit = 200, conversationId?: string): StoredHookEvent[] {
    const rows = conversationId
      ? this.db.prepare('SELECT * FROM hook_events WHERE conversation_id = ? ORDER BY ts_ms DESC LIMIT ?').all(conversationId, limit)
      : this.db.prepare('SELECT * FROM hook_events ORDER BY ts_ms DESC LIMIT ?').all(limit);
    return rows.map(mapHookEventRow);
  }

  upsertExternalWorker(w: StoredExternalWorker): void {
    this.db.prepare(`INSERT INTO external_workers (worker_id,backend,owner_conversation_id,status,label,cwd,pid,created_at_ms,updated_at_ms,finished_at_ms,result_json,meta_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(worker_id) DO UPDATE SET status=excluded.status,label=excluded.label,pid=excluded.pid,updated_at_ms=excluded.updated_at_ms,finished_at_ms=excluded.finished_at_ms,result_json=excluded.result_json,meta_json=excluded.meta_json`)
      .run(w.workerId, w.backend, w.ownerConversationId ?? '', w.status, w.label ?? '', w.cwd ?? '', w.pid ?? null, Math.floor(w.createdAtMs), Math.floor(w.updatedAtMs), w.finishedAtMs ?? null, w.result !== undefined ? JSON.stringify(w.result) : null, JSON.stringify(w.meta ?? {}));
  }

  listExternalWorkers(ownerConversationId?: string): StoredExternalWorker[] {
    const rows = ownerConversationId
      ? this.db.prepare('SELECT * FROM external_workers WHERE owner_conversation_id = ? ORDER BY created_at_ms DESC').all(ownerConversationId)
      : this.db.prepare('SELECT * FROM external_workers ORDER BY created_at_ms DESC').all();
    return rows.map(mapExternalWorkerRow);
  }

  getScanWatermark(sourceKey: string): StoredScanWatermark | null {
    const r = this.db.prepare('SELECT * FROM scan_watermarks WHERE source_key = ?').get(sourceKey);
    return r ? mapScanWatermarkRow(r) : null;
  }

  listScanWatermarks(): StoredScanWatermark[] {
    return this.db.prepare('SELECT * FROM scan_watermarks ORDER BY last_scanned_at_ms DESC').all().map(mapScanWatermarkRow);
  }

  setScanWatermark(wm: StoredScanWatermark): void {
    this.db.prepare(`INSERT INTO scan_watermarks (source_key,stamp,last_scanned_at_ms,extra_json) VALUES (?,?,?,?) ON CONFLICT(source_key) DO UPDATE SET stamp=excluded.stamp,last_scanned_at_ms=excluded.last_scanned_at_ms,extra_json=excluded.extra_json`)
      .run(wm.sourceKey, wm.stamp, Math.floor(wm.lastScannedAtMs), JSON.stringify(wm.extra ?? {}));
  }
}
