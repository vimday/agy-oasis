import { chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ensureSecureDir, SECURE_DIR_MODE, SECURE_FILE_MODE } from './atomic-fs.js';
import { countRequestEvents, pendingFocusRequests, queryRequestEvents, queryUsageGroups, TELEMETRY_RETENTION_DAYS, telemetryCutoffMs, upsertRequestEvents, type RequestFilter, type StoredUsageGroup } from './oasis-db-usage.js';
import { OASIS_DB_MIGRATIONS } from './oasis-db-schema.js';
import { safeJsonParse } from './oasis-db-rows.js';
import {
  appendAccountTimelineRow, deleteScanWatermarkRow, getExternalWorkerRow, getFocusDailyRow, getScanWatermarkRow,
  getTitleCacheRow, getTranslationRow, insertHookEventRow, listAccountMetaRows,
  listAccountTimelineRows, listExternalWorkerRows, listFocusDailyRows, listHookEventRows,
  listQuotaSampleRows, listQuotaSnapshotRows, listScanWatermarkRows, listScanWatermarkStampMap, putTitleCacheRow,
  putTranslationRow, runPruneRetention, setScanWatermarkRow, upsertAccountMetaRow,
  upsertExternalWorkerRow, upsertFocusDailyRow, upsertQuotaSampleRow, upsertQuotaSnapshotRow,
} from './oasis-db-ops.js';
import { openSqliteDatabase, type SqliteDatabase, type SqliteStatement } from './sqlite-loader.js';
import type {
  StoredAccountMeta,
  StoredAccountTimelineEntry,
  StoredExternalWorker,
  FocusRequest,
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
  /** Apply the live collection window to writes and pending focus. Historical stores can omit it. */
  retentionDays?: number;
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
  readonly retentionDays?: number;
  private readonly db: SqliteDatabase;
  private readonly stmts = new Map<string, SqliteStatement>();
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
    this.retentionDays = typeof opts.retentionDays === 'number' && Number.isFinite(opts.retentionDays) && opts.retentionDays > 0 ? opts.retentionDays : undefined;
    this.dbPath = opts.memory ? ':memory:' : opts.dbPath ? resolve(opts.dbPath) : resolveOasisDbPath(opts.env);
    if (this.dbPath !== ':memory:') ensureSecureDir(dirname(this.dbPath), SECURE_DIR_MODE);
    this.db = openSqliteDatabase(this.dbPath);
    try {
      this.db.exec('PRAGMA busy_timeout = 5000;');
      if (this.dbPath !== ':memory:') {
        const av = Number((this.db.prepare('PRAGMA auto_vacuum;').get() as { auto_vacuum?: number } | undefined)?.auto_vacuum ?? 0);
        if (av === 0) {
          const hasTables = Boolean(this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' LIMIT 1").get());
          this.db.exec(hasTables ? 'PRAGMA auto_vacuum = INCREMENTAL; VACUUM;' : 'PRAGMA auto_vacuum = INCREMENTAL;');
        }
        this.db.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 1000; PRAGMA journal_size_limit = 8388608;');
        if (process.platform !== 'win32') {
          try { chmodSync(this.dbPath, SECURE_FILE_MODE); } catch { /* ignore */ }
        }
      }
      this.db.exec('PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');
      this.runMigrations();
    } catch (err) {
      try { this.db.close(); } catch { /* ignore */ }
      throw err;
    }
  }

  private runMigrations(): void {
    this.db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at_ms INTEGER NOT NULL);`);
    const applied = new Set<number>(this.db.prepare('SELECT version FROM schema_migrations').all().map((r) => Number(r.version)));
    const maxKnownVersion = Math.max(0, ...OASIS_DB_MIGRATIONS.map((m) => m.version));
    const maxApplied = applied.size > 0 ? Math.max(...applied) : 0;
    if (maxApplied > maxKnownVersion) {
      throw new Error(`Oasis database schema v${maxApplied} is newer than supported v${maxKnownVersion}; upgrade agy-oasis instead of opening with an older version.`);
    }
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

  private txDepth = 0;

  transaction<T>(fn: () => T): T {
    if (this.txDepth > 0) {
      const sp = `oasis_sp_${this.txDepth}`;
      this.db.exec(`SAVEPOINT ${sp}`);
      this.txDepth++;
      try { const res = fn(); this.db.exec(`RELEASE SAVEPOINT ${sp}`); return res; }
      catch (err) { try { this.db.exec(`ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp}`); } catch {} throw err; }
      finally { this.txDepth--; }
    }
    for (let attempt = 0; ; attempt++) {
      try {
        this.db.exec('BEGIN IMMEDIATE');
        this.txDepth = 1;
        const result = fn();
        this.db.exec('COMMIT');
        this.txDepth = 0;
        return result;
      } catch (err) {
        this.txDepth = 0;
        try { this.db.exec('ROLLBACK'); } catch { /* ignore */ }
        if (attempt < MAX_BUSY_RETRIES && isSqliteBusyError(err)) { sleepSyncMs(BUSY_BACKOFF_BASE_MS * (attempt + 1)); continue; }
        throw err;
      }
    }
  }

  checkpoint(mode: 'PASSIVE' | 'TRUNCATE' = 'PASSIVE'): void {
    if (this.closed || this.dbPath === ':memory:') return;
    const pragmaMode = mode === 'TRUNCATE' ? 'TRUNCATE' : 'PASSIVE';
    try { this.db.exec(`PRAGMA wal_checkpoint(${pragmaMode});`); } catch { /* ignore */ }
  }

  private stmt(sql: string): SqliteStatement {
    let s = this.stmts.get(sql);
    if (!s) { s = this.db.prepare(sql); this.stmts.set(sql, s); }
    return s;
  }

  close(): void { if (this.closed) return; this.closed = true; this.stmts.clear(); this.db.close(); }
  getSettingJson(key: string): string | null { const row = this.stmt('SELECT value_json FROM settings WHERE key = ?').get(key); return row ? String(row.value_json) : null; }
  getSetting<T = unknown>(key: string): T | null { return safeJsonParse<T | null>(this.getSettingJson(key), null); }
  setSetting(key: string, value: unknown, nowMs = Date.now()): void {
    this.stmt('INSERT INTO settings (key, value_json, updated_at_ms) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at_ms = excluded.updated_at_ms')
      .run(key, JSON.stringify(value), Math.floor(nowMs));
  }
  deleteSetting(key: string): void { this.stmt('DELETE FROM settings WHERE key = ?').run(key); }

  upsertRequestEvents(events: readonly StoredRequestEvent[]): number {
    return upsertRequestEvents(this.db, (fn) => this.transaction(fn), events, this.retentionDays);
  }

  queryRequestEvents(filter: RequestFilter = {}): StoredRequestEvent[] {
    return queryRequestEvents(this.db, filter);
  }

  countRequestEvents(filter: RequestFilter = {}): number {
    return countRequestEvents(this.db, filter);
  }

  queryUsageGroups(startMs: number, endMs: number, sources?: Pick<RequestFilter, 'includeCli' | 'includeAcp'>,
    splitAt?: readonly [number, number]): StoredUsageGroup[] {
    return queryUsageGroups(this.db, startMs, endMs, sources, splitAt);
  }

  upsertQuotaSample(s: StoredQuotaSample): void { upsertQuotaSampleRow((q) => this.stmt(q), s); }
  listQuotaSamples(minResetMs = 0): StoredQuotaSample[] { return listQuotaSampleRows((q) => this.stmt(q), minResetMs); }
  pruneQuotaSamplesBefore(cutoffResetMs: number): void { this.stmt('DELETE FROM quota_samples WHERE reset_time_ms < ?').run(Math.floor(cutoffResetMs)); }
  upsertQuotaSnapshot(s: StoredQuotaSnapshot): void { upsertQuotaSnapshotRow((q) => this.stmt(q), s); }
  listQuotaSnapshots(): StoredQuotaSnapshot[] { return listQuotaSnapshotRows((q) => this.stmt(q)); }
  appendAccountTimeline(email: string, sinceMs: number): void { appendAccountTimelineRow((q) => this.stmt(q), email, sinceMs); }
  getAccountTimeline(): StoredAccountTimelineEntry[] { return listAccountTimelineRows((q) => this.stmt(q)); }

  pendingFocusRequests(nowMs: number, sources?: Pick<RequestFilter, 'includeCli' | 'includeAcp'>, limit?: number): FocusRequest[] {
    return pendingFocusRequests(this.db, nowMs, sources, limit, this.retentionDays ? telemetryCutoffMs(nowMs, this.retentionDays) : 1);
  }
  markFocusSeeded(ids: readonly string[]): void {
    this.stmt(`UPDATE request_events SET focus_seeded = 1 WHERE id IN (SELECT value FROM json_each(?)) AND focus_seeded = 0`).run(JSON.stringify(ids));
  }
  upsertFocusDaily(r: StoredFocusDaily): void { upsertFocusDailyRow((q) => this.stmt(q), r); }
  getFocusDaily(dateKey: string, forUpdate = false): StoredFocusDaily | null { return getFocusDailyRow((q) => this.stmt(q), dateKey, forUpdate); }
  listFocusDaily(sinceDateKey?: string): StoredFocusDaily[] { return listFocusDailyRows((q) => this.stmt(q), sinceDateKey); }
  getTranslation(cacheKey: string, nowMs = Date.now()): StoredTranslationEntry | null { return getTranslationRow((q) => this.stmt(q), cacheKey, nowMs); }
  putTranslation(e: StoredTranslationEntry): void { putTranslationRow((q) => this.stmt(q), e); }
  getTitleCache(conversationId: string): StoredTitleEntry | null { return getTitleCacheRow((q) => this.stmt(q), conversationId); }
  putTitleCache(e: StoredTitleEntry): void { putTitleCacheRow((q) => this.stmt(q), e); }
  upsertAccountMeta(a: StoredAccountMeta): void { upsertAccountMetaRow((q) => this.stmt(q), a); }
  listAccountsMeta(scope?: string): StoredAccountMeta[] { return listAccountMetaRows((q) => this.stmt(q), scope); }
  deleteAccountMeta(id: string): void { this.stmt('DELETE FROM accounts_meta WHERE id = ?').run(id); }
  insertHookEvent(ev: StoredHookEvent): number { return insertHookEventRow((q) => this.stmt(q), ev); }
  listHookEvents(limit = 200, conversationId?: string): StoredHookEvent[] { return listHookEventRows((q) => this.stmt(q), limit, conversationId); }
  pruneRetention(maxHooks = 2_000, maxTranslations = 4_000, maxAgeDays = this.retentionDays ?? TELEMETRY_RETENTION_DAYS, nowMs = Date.now()): void {
    runPruneRetention((q) => this.stmt(q), (fn) => this.transaction(fn), maxHooks, maxTranslations, maxAgeDays, nowMs);
  }
  incrementalVacuum(pages = 256): void {
    if (this.closed || this.dbPath === ':memory:') return;
    try { this.db.exec(`PRAGMA incremental_vacuum(${Math.max(1, Math.floor(pages))});`); } catch { /* ignore */ }
  }
  upsertExternalWorker(w: StoredExternalWorker): void { upsertExternalWorkerRow((q) => this.stmt(q), w); }
  getExternalWorker(workerId: string): StoredExternalWorker | null { return getExternalWorkerRow((q) => this.stmt(q), workerId); }
  listExternalWorkers(ownerConversationId?: string, status?: string, limit?: number): StoredExternalWorker[] { return listExternalWorkerRows((q) => this.stmt(q), ownerConversationId, status, limit); }
  getScanWatermark(sourceKey: string): StoredScanWatermark | null { return getScanWatermarkRow((q) => this.stmt(q), sourceKey); }
  listScanWatermarks(): StoredScanWatermark[] { return listScanWatermarkRows((q) => this.stmt(q)); }
  listScanWatermarkStamps(): Map<string, string> { return listScanWatermarkStampMap((q) => this.stmt(q)); }
  setScanWatermark(wm: StoredScanWatermark): void { setScanWatermarkRow((q) => this.stmt(q), wm); }
  deleteScanWatermark(sourceKey: string): void { deleteScanWatermarkRow((q) => this.stmt(q), sourceKey); }
}
