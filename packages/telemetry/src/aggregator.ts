import { readdirSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { ConversationMetrics, OasisPathEnv } from '@agy-oasis/protocol';
import { telemetryCutoffMs, type OasisDb, type StoredRequestEvent, type StoredScanWatermark } from '@agy-oasis/store';
import { discoverAllUsageSources, extractRequestEvents, type DiscoveredUsageSource, type DiscoverSourcesOptions, type InferredDates } from './acp-sources.js';
import { applyConversationSummaryOverlay, buildConversationSummary, isEmptyPhantomSummary, probeTranscriptMeta, summaryToConversationMetrics, type AggregatedConversationSummary } from './aggregator-helpers.js';
import { isSummarySubagent, readConversationSummaries, type ConversationSummaryRow } from './conversation-summaries.js';
import { readConversationDatabaseFile, type StageBudget } from './ro-sqlite.js';
import { isValidConversationId } from './transcript.js';

function canonicalDirKey(dir: string | null | undefined): string {
  if (!dir) return '';
  let out: string;
  try { out = realpathSync(dir); } catch { out = resolve(dir); }
  return process.platform === 'win32' ? out.toLowerCase() : out;
}

export type { AggregatedConversationSummary };

const DEFAULT_MAX_SCAN_STAGE_BYTES = 128 * 1024 * 1024;

export interface AggregatorScanStats {
  sourcesScanned: number;
  databasesInspected: number;
  databasesReparsed: number;
  eventsPersisted: number;
  summariesChanged: boolean;
  sources: DiscoveredUsageSource[];
  scannedAtMs: number;
}

type SourcePreferences = Pick<DiscoverSourcesOptions, 'includeCli' | 'includeAcp' | 'extraAcpDirs'>;

export interface TelemetryAggregatorOptions extends DiscoverSourcesOptions {
  db?: OasisDb | null;
  maxScanStageBytes?: number;
  maxConversationsPerSource?: number;
  retentionDays?: number;
  env?: OasisPathEnv & NodeJS.ProcessEnv;
}

function statDbSnapshot(dbPath: string): { mtimeMs: number; mainStamp: string; walStamp: string | null } | null {
  let walStamp: string | null = '';
  let walMtimeMs = 0;
  try {
    const wst = statSync(`${dbPath}-wal`);
    if (wst.size > 0) { walStamp = `${wst.mtimeMs}:${wst.size}`; walMtimeMs = wst.mtimeMs; }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code ?? '';
    if (code !== 'ENOENT' && code !== 'ENOTDIR') walStamp = null;
  }
  let st;
  try { st = statSync(dbPath); } catch { return null; }
  const mainStamp = `${st.mtimeMs}:${st.size}`;
  const mtimeMs = walMtimeMs > st.mtimeMs ? walMtimeMs : st.mtimeMs;
  return { mtimeMs, mainStamp, walStamp };
}

/**
 * Unified zero-write multi-source telemetry aggregator scanning:
 * - Antigravity Desktop App (`~/.gemini/antigravity/`)
 * - `agy` CLI (`~/.gemini/antigravity-cli/`)
 * - External ACP sources (T3 Code, Orca, custom `extraAcpDirs`)
 *
 * Deduplicated by `realpath` + `dev:ino`, using WAL-aware `mtime:size|walStamp` watermarks
 * and persisting extracted request events + conversation summaries incrementally in `oasis.db`.
 */
export class TelemetryAggregator {
  private readonly db: OasisDb | null;
  private readonly options: TelemetryAggregatorOptions;
  private readonly memoryWatermarks = new Map<string, string>();
  private readonly hydratedWatermarks = new Set<string>();
  private readonly inferred = new Map<string, InferredDates>();
  private readonly memoryEvents = new Map<string, StoredRequestEvent[]>();
  private readonly conversationIndex = new Map<string, AggregatedConversationSummary>();
  private summaryRows: ReadonlyMap<string, ConversationSummaryRow> = new Map();
  private lastSources: DiscoveredUsageSource[] = [];

  constructor(options: TelemetryAggregatorOptions = {}) {
    this.db = options.db ?? null;
    this.options = options;
    for (const wm of this.db?.listScanWatermarks() ?? []) this.restoreSummary(wm);
  }

  private restoreSummary(wm: StoredScanWatermark): void {
    this.memoryWatermarks.set(wm.sourceKey, wm.stamp);
    this.hydratedWatermarks.add(wm.sourceKey);
    const inf = wm.extra?.inferredDates;
    if (inf && typeof inf === 'object' && !Array.isArray(inf)) this.inferred.set(wm.sourceKey, inf as InferredDates);
    const summary = wm.extra?.summary as AggregatedConversationSummary | undefined;
    if (summary && typeof summary.conversationId === 'string' && summary.context) {
      this.conversationIndex.set(`${canonicalDirKey(summary.dataDir)}::${summary.conversationId}`, summary);
    }
  }

  discoverSources(sources?: SourcePreferences): DiscoveredUsageSource[] {
    const { includeCli, includeAcp, extraAcpDirs } = sources ?? this.options;
    this.lastSources = discoverAllUsageSources({
      ...this.options, includeCli, includeAcp, extraAcpDirs: includeAcp === false ? [] : extraAcpDirs,
    });
    return this.lastSources;
  }

  /** Reuse validated ACP paths without starting source discovery on every UI refresh. */
  getAcpDataDirs(): string[] {
    return this.lastSources.filter((s) => s.source !== 'app' && s.source !== 'cli').map((s) => s.dataDir);
  }

  private getWatermark(key: string): string | null {
    const cached = this.memoryWatermarks.get(key);
    if (!this.db) return cached ?? null;
    // Another process may have scanned a new or changed conversation first.
    const wm = this.db.getScanWatermark(key);
    if (wm && (cached !== wm.stamp || !this.hydratedWatermarks.has(key))) this.restoreSummary(wm);
    return wm?.stamp ?? null;
  }

  private setWatermark(key: string, stamp: string, nowMs: number, extra?: Record<string, unknown>): void {
    this.memoryWatermarks.set(key, stamp);
    this.hydratedWatermarks.add(key);
    if (extra && this.inferred.has(key)) extra.inferredDates = this.inferred.get(key);
    if (this.db) this.db.setScanWatermark({ sourceKey: key, stamp, lastScannedAtMs: nowMs, extra });
  }

  /**
   * Incrementally scans all discovered sources. Unchanged conversation DBs (`mtime:size|walStamp`)
   * are skipped with zero SQLite opens (`0` I/O overhead on steady state) while keeping hydrated
   * conversation summaries intact across restarts.
   */
  scanIncremental(options: { force?: boolean; accountEmail?: string; nowMs?: number; sources?: SourcePreferences } = {}): AggregatorScanStats {
    const nowMs = options.nowMs ?? Date.now();
    const sources = this.discoverSources(options.sources);
    // Renames and terminal status changes can arrive without a conversation DB write.
    const summaries = readConversationSummaries(sources.map((s) => s.dataDir));
    let summariesChanged = this.summaryRows !== summaries && !isDeepStrictEqual(this.summaryRows, summaries);
    this.summaryRows = summaries;
    const dbStamps = typeof this.db?.listScanWatermarkStamps === 'function' ? this.db.listScanWatermarkStamps() : null;
    const stageBudget: StageBudget = {
      remainingBytes: this.options.maxScanStageBytes ?? DEFAULT_MAX_SCAN_STAGE_BYTES,
    };
    const maxPerSource = this.options.maxConversationsPerSource ?? 500;
    const days = this.options.retentionDays ?? this.db?.retentionDays;
    const cutoffMs = days && days > 0 ? telemetryCutoffMs(nowMs, days) : 0;

    let databasesInspected = 0;
    let databasesReparsed = 0;
    let eventsPersisted = 0;

    for (const src of sources) {
      const convDir = join(src.dataDir, 'conversations');
      let entries;
      try { entries = readdirSync(convDir, { withFileTypes: true }); } catch { continue; }

      const dbFiles: { cid: string; dbPath: string; mtimeMs: number; mainStamp: string; walStamp: string | null }[] = [];
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.db')) continue;
        const cid = entry.name.slice(0, -3);
        if (!isValidConversationId(cid)) continue;
        const dbPath = join(convDir, entry.name);
        const snap = statDbSnapshot(dbPath);
        if (snap) dbFiles.push({ cid, dbPath, ...snap });
      }

      dbFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
      const liveForSource = new Set<string>();
      for (const item of dbFiles.slice(0, maxPerSource)) {
        if (cutoffMs > 0 && item.mtimeMs < cutoffMs - 86_400_000) continue; // Grace applies to file discovery only.
        liveForSource.add(item.cid);
        databasesInspected++;
        const { walStamp, mainStamp } = item;
        const currentStamp = walStamp === null ? null : `${mainStamp}|${walStamp}`;
        const wmKey = `${src.canonPath}::${item.cid}`;
        const localStamp = this.memoryWatermarks.get(wmKey);
        const dbStamp = dbStamps ? (dbStamps.get(wmKey) ?? null) : undefined;
        const prevStamp = dbStamp === null
          ? null
          : (dbStamp !== undefined && dbStamp === localStamp && this.hydratedWatermarks.has(wmKey)
            ? dbStamp
            : this.getWatermark(wmKey));
        if (prevStamp !== null && prevStamp !== localStamp) summariesChanged = true;

        const idxKey = `${canonicalDirKey(src.canonPath || src.dataDir)}::${item.cid}`;
        if (!options.force && currentStamp !== null && prevStamp === currentStamp && this.conversationIndex.has(idxKey)) {
          const existing = this.conversationIndex.get(idxKey);
          const sumRow = this.summaryRows.get(item.cid);
          if (existing && sumRow) {
            const overlaid = applyConversationSummaryOverlay(existing, sumRow);
            if (overlaid.changed) {
              this.conversationIndex.set(idxKey, overlaid.summary);
              this.setWatermark(wmKey, currentStamp, nowMs, {
                source: src.source,
                conversationId: item.cid,
                workspacePath: overlaid.summary.workspacePath,
                summary: overlaid.summary,
              });
            }
          }
          continue;
        }

        const decoded = readConversationDatabaseFile(item.dbPath, {
          force: options.force,
          walStamp,
          stageBudget,
        });
        if (!decoded) continue;

        databasesReparsed++;
        const inferredDates = this.inferred.get(wmKey) ?? {};
        const events = extractRequestEvents(decoded, item.cid, {
          source: src.source, sourceId: src.id, sourceLabel: src.label, inferredDates,
          priorRows: this.inferred.has(wmKey) ? undefined :
            () => this.db?.queryRequestEvents({ source: src.source, conversationId: item.cid }) ?? [],
          accountEmail: options.accountEmail ?? '',
          fallbackTimestampMs: Math.floor(item.mtimeMs),
        });
        if (Object.keys(inferredDates).length) this.inferred.set(wmKey, inferredDates);
        else this.inferred.delete(wmKey);

        const persisted = cutoffMs > 0 ? events.filter((ev) => ev.timestampMs >= cutoffMs) : events;
        if (this.db && persisted.length > 0) {
          eventsPersisted += this.db.upsertRequestEvents(persisted);
        } else if (!this.db) {
          this.memoryEvents.set(wmKey, persisted);
          eventsPersisted += persisted.length;
        }

        const summary = buildConversationSummary({
          cid: item.cid,
          source: src.source,
          sourceLabel: src.label,
          dataDir: src.dataDir,
          dbPath: item.dbPath,
          mtimeMs: item.mtimeMs,
          decoded,
          events: cutoffMs > 0 ? persisted : events,
          summaryRow: this.summaryRows.get(item.cid) ?? null,
        });
        this.conversationIndex.set(idxKey, summary);

        const effectiveStamp = decoded.snapshotStamp ?? currentStamp;
        if (effectiveStamp) {
          this.setWatermark(wmKey, effectiveStamp, nowMs, {
            source: src.source,
            conversationId: item.cid,
            workspacePath: summary.workspacePath,
            summary,
          });
        }
      }
      // Evict deleted or >retention-window conversations strictly for this source directory.
      const diskCids = new Set(dbFiles.map((f) => f.cid)), srcCanon = canonicalDirKey(src.canonPath || src.dataDir);
      for (const [idxKey, existing] of Array.from(this.conversationIndex.entries())) {
        if (existing.source !== src.source || canonicalDirKey(existing.dataDir) !== srcCanon) continue;
        if (liveForSource.has(existing.conversationId)) continue;
        const onDisk = diskCids.has(existing.conversationId);
        if (onDisk && dbFiles.length >= maxPerSource && existing.mtimeMs >= (cutoffMs || 0)) continue;
        this.conversationIndex.delete(idxKey);
        const wmKey = `${src.canonPath}::${existing.conversationId}`;
        this.memoryWatermarks.delete(wmKey); this.hydratedWatermarks.delete(wmKey);
        if (!onDisk) { this.inferred.delete(wmKey); this.db?.deleteScanWatermark(wmKey); }
        summariesChanged = true;
      }
    }

    for (const [idxKey, existing] of this.conversationIndex) {
      const sumRow = this.summaryRows.get(existing.conversationId);
      if (!sumRow) continue;
      const overlaid = applyConversationSummaryOverlay(existing, sumRow);
      if (overlaid.changed) this.conversationIndex.set(idxKey, overlaid.summary);
    }

    return {
      sourcesScanned: sources.length, databasesInspected, databasesReparsed,
      eventsPersisted, summariesChanged, sources, scannedAtMs: nowMs,
    };
  }

  getRequestEvents(filter: {
    startMs?: number; endMs?: number; source?: string; conversationId?: string; accountEmail?: string; limit?: number;
  } = {}): StoredRequestEvent[] {
    if (this.db) return this.db.queryRequestEvents(filter);
    const all: StoredRequestEvent[] = [];
    for (const list of this.memoryEvents.values()) all.push(...list);
    return all
      .filter((e) => {
        if (filter.startMs != null && e.timestampMs < filter.startMs) return false;
        if (filter.endMs != null && e.timestampMs > filter.endMs) return false;
        if (filter.source && filter.source !== 'all' && e.source !== filter.source) return false;
        if (filter.conversationId && e.conversationId !== filter.conversationId) return false;
        if (filter.accountEmail && (e.accountEmail ?? '').toLowerCase() !== filter.accountEmail.toLowerCase()) return false;
        return true;
      })
      .sort((a, b) => a.timestampMs - b.timestampMs)
      .slice(0, filter.limit ?? all.length);
  }

  listConversations(options: { includeSubagents?: boolean } = {}): AggregatedConversationSummary[] {
    const includeSubagents = options.includeSubagents !== false;
    return [...this.conversationIndex.values()].filter((c) => includeSubagents || !c.isSubagent).sort((a, b) => b.mtimeMs - a.mtimeMs);
  }

  /**
   * Authoritative subagent classifier checking indexed summaries, `conversation_summaries.db`,
   * and the 384B transcript header (`SYSTEM` / `SYSTEM_SDK` / `SUBAGENT`).
   */
  isSubagent(conversationId: string): boolean {
    const cid = String(conversationId || '').trim();
    if (!cid) return false;
    const dirs = new Set<string>();
    for (const entry of this.conversationIndex.values()) {
      if (entry.conversationId === cid) {
        if (entry.isSubagent) return true;
        if (entry.dataDir) dirs.add(entry.dataDir);
      }
    }
    const sources = this.lastSources.length > 0 ? this.lastSources : this.discoverSources();
    for (const s of sources) dirs.add(s.dataDir);
    if (this.summaryRows.size === 0 && dirs.size > 0) this.summaryRows = readConversationSummaries([...dirs]);
    if (isSummarySubagent(this.summaryRows.get(cid))) return true;
    for (const dir of dirs) if (probeTranscriptMeta(dir, cid).isSubagent) return true;
    return false;
  }

  /**
   * Projects aggregated conversations into canonical `@agy-oasis/protocol` `ConversationMetrics[]`,
   * filtering out empty/phantom rows and placing primary human conversations first (so subagents
   * never hijack main `ctx%`) while counting active subagents into `subagentCount`.
   */
  toConversationMetricsList(options: { includeSubagents?: boolean; activeWindowMs?: number; nowMs?: number } = {}): ConversationMetrics[] {
    const nowMs = options.nowMs ?? Date.now();
    const activeWindowMs = options.activeWindowMs ?? 5 * 60_000;
    const all = this.listConversations({ includeSubagents: true }).filter((c) => !isEmptyPhantomSummary(c));
    const activeSubagents = all.filter((c) => c.isSubagent && nowMs - c.mtimeMs <= activeWindowMs).length;
    const primary = all.filter((c) => !c.isSubagent);
    const secondary = options.includeSubagents ? all.filter((c) => c.isSubagent) : [];
    const ordered = [...primary, ...secondary];
    return ordered.map((c, idx) => summaryToConversationMetrics(c, { nowMs, activeWindowMs, subagentCount: idx === 0 && !c.isSubagent ? activeSubagents : 0 }));
  }
}
