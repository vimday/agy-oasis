import { join, resolve } from 'node:path';
import type { OverviewSubagent } from '@agy-oasis/protocol';
import {
  DEFAULT_MAX_STAGE_SNAPSHOT_BYTES,
  fileStamp,
  openStrictZeroWriteDb,
  walFileStamp,
} from './ro-sqlite-open.js';

const SUMMARY_CACHE_LIMIT = 16;
const DEFAULT_STALE_RUNNING_MS = 30 * 60_000;
const MIN_VALID_EPOCH_MS = Date.UTC(2000, 0, 1);

const SUMMARY_COLUMNS = [
  'conversation_id',
  'title',
  'step_count',
  'last_modified_time',
  'status',
  'source',
  'agent_name',
  'parent_conversation_id',
  'nesting_depth',
  'not_fully_idle',
  'killed',
  'app_data_dir',
] as const;

export interface ConversationSummaryRow {
  conversationId: string;
  title: string;
  stepCount: number;
  lastModifiedTime: string;
  lastModifiedTimeMs: number;
  status: string;
  source: string;
  agentName: string;
  parentConversationId: string;
  nestingDepth: number;
  notFullyIdle: boolean;
  killed: boolean;
  appDataDir: string;
}

export interface ReadChildSubagentsOptions {
  liveChildren?: ReadonlyMap<string, { updatedAt: number; status: OverviewSubagent['status'] }>;
  nowMs?: number;
  staleRunningMs?: number;
}

interface SummaryCacheEntry {
  stamp: string;
  rows: Map<string, ConversationSummaryRow>;
}

const summaryDbCache = new Map<string, SummaryCacheEntry>();
const EMPTY_SUMMARY_MAP = new Map<string, ConversationSummaryRow>();
let lastMergedInputs: ReadonlyArray<Map<string, ConversationSummaryRow>> = [];
let lastMergedResult: Map<string, ConversationSummaryRow> | null = null;

export function clearConversationSummariesCache(): void {
  summaryDbCache.clear();
  EMPTY_SUMMARY_MAP.clear();
  lastMergedInputs = [];
  lastMergedResult = null;
}

function resetMergedCache(): void {
  lastMergedInputs = [];
  lastMergedResult = null;
}

/**
 * Parses SQLite/Go datetime strings (`"2026-12-19 07:04:40.057293+00:00"`, ISO-8601)
 * or numeric Unix timestamps (seconds or milliseconds). Returns `0` for zero/invalid dates.
 */
export function parseSummaryTimeMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw <= 0) return 0;
    const ms = raw < 1e12 ? raw * 1000 : raw;
    return ms >= MIN_VALID_EPOCH_MS ? Math.floor(ms) : 0;
  }
  if (typeof raw !== 'string') return 0;
  const s = raw.trim();
  if (!s || s.startsWith('0001-01-01')) return 0;
  // Normalize "YYYY-MM-DD HH:MM:SS.ffffff+00:00" -> ISO-8601 millisecond precision
  const iso = s
    .replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T')
    .replace(/(\.\d{3})\d+/, '$1');
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) && parsed >= MIN_VALID_EPOCH_MS ? Math.floor(parsed) : 0;
}

function toBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const low = v.trim().toLowerCase();
    return low === '1' || low === 'true';
  }
  return false;
}

function readSingleSummaryDb(dataDir: string): Map<string, ConversationSummaryRow> {
  const dbPath = join(resolve(dataDir), 'conversation_summaries.db');
  const mainStamp = fileStamp(dbPath);
  if (!mainStamp) {
    if (summaryDbCache.delete(dbPath)) resetMergedCache();
    return EMPTY_SUMMARY_MAP;
  }
  const walStamp = walFileStamp(`${dbPath}-wal`);
  if (walStamp === null) return summaryDbCache.get(dbPath)?.rows ?? EMPTY_SUMMARY_MAP;

  const stamp = `${mainStamp}|${walStamp}`;
  const cached = summaryDbCache.get(dbPath);
  if (cached && cached.stamp === stamp) {
    summaryDbCache.delete(dbPath);
    summaryDbCache.set(dbPath, cached);
    return cached.rows;
  }

  let opened;
  try {
    opened = openStrictZeroWriteDb(dbPath, walStamp, DEFAULT_MAX_STAGE_SNAPSHOT_BYTES, null);
  } catch {
    return cached?.rows ?? EMPTY_SUMMARY_MAP;
  }

  try {
    const tableInfo = opened.db.prepare('PRAGMA table_info(conversation_summaries)').all() as { name?: string }[];
    if (!tableInfo.length) return EMPTY_SUMMARY_MAP;
    const existingCols = new Set(tableInfo.map((c) => String(c.name ?? '')));
    const selectCols = SUMMARY_COLUMNS.filter((c) => existingCols.has(c));
    if (!existingCols.has('conversation_id') || selectCols.length === 0) return EMPTY_SUMMARY_MAP;

    const rawRows = opened.db
      .prepare(`SELECT ${selectCols.join(', ')} FROM conversation_summaries`)
      .all() as Record<string, unknown>[];

    const consistent = opened.verifyConsistent ? opened.verifyConsistent() : true;
    const rows = new Map<string, ConversationSummaryRow>();
    for (const r of rawRows) {
      const conversationId = String(r.conversation_id ?? '').trim();
      if (!conversationId) continue;
      const lastModifiedTime = String(r.last_modified_time ?? '').trim();
      rows.set(conversationId, {
        conversationId,
        title: String(r.title ?? '').trim(),
        stepCount: Math.max(0, Number(r.step_count ?? 0) | 0),
        lastModifiedTime,
        lastModifiedTimeMs: parseSummaryTimeMs(r.last_modified_time),
        status: String(r.status ?? '').trim(),
        source: String(r.source ?? '').trim(),
        agentName: String(r.agent_name ?? '').trim(),
        parentConversationId: String(r.parent_conversation_id ?? '').trim(),
        nestingDepth: Math.max(0, Number(r.nesting_depth ?? 0) | 0),
        notFullyIdle: toBool(r.not_fully_idle),
        killed: toBool(r.killed),
        appDataDir: String(r.app_data_dir ?? '').trim(),
      });
    }

    if (consistent) {
      summaryDbCache.delete(dbPath);
      if (summaryDbCache.size >= SUMMARY_CACHE_LIMIT) {
        const oldest = summaryDbCache.keys().next().value;
        if (oldest !== undefined) summaryDbCache.delete(oldest);
      }
      summaryDbCache.set(dbPath, { stamp: opened.snapshotStamp ?? stamp, rows });
      resetMergedCache();
    }
    return rows;
  } catch {
    return cached?.rows ?? EMPTY_SUMMARY_MAP;
  } finally {
    try { opened.db.close(); } catch { /* ignore */ }
    opened.cleanup?.();
  }
}

function mergeSummaryRow(prev: ConversationSummaryRow, next: ConversationSummaryRow): ConversationSummaryRow {
  const nextIsNewer =
    next.lastModifiedTimeMs > prev.lastModifiedTimeMs ||
    (next.lastModifiedTimeMs === prev.lastModifiedTimeMs &&
      (next.stepCount > prev.stepCount || (!prev.title && Boolean(next.title))));
  const primary = nextIsNewer ? next : prev;
  const secondary = nextIsNewer ? prev : next;
  return {
    ...primary,
    title: primary.title || secondary.title,
    agentName: primary.agentName || secondary.agentName,
    parentConversationId: primary.parentConversationId || secondary.parentConversationId,
    nestingDepth: Math.max(primary.nestingDepth, secondary.nestingDepth),
    status: primary.status || secondary.status,
  };
}

/**
 * Strictly read-only merged loader for `<dataDir>/conversation_summaries.db`
 * across App (`~/.gemini/antigravity`), CLI (`~/.gemini/antigravity-cli`), and ACP dirs.
 * Warm WAL-stamp cache hits cost `<0.1ms`.
 */
export function readConversationSummaries(dataDirs: readonly string[]): ReadonlyMap<string, ConversationSummaryRow> {
  const inputs: Map<string, ConversationSummaryRow>[] = [];
  const seen = new Set<string>();
  for (const dir of dataDirs) {
    if (!dir) continue;
    const norm = resolve(dir);
    if (seen.has(norm)) continue;
    seen.add(norm);
    inputs.push(readSingleSummaryDb(norm));
  }
  if (inputs.length === 0) { resetMergedCache(); return EMPTY_SUMMARY_MAP; }
  if (inputs.length === 1) { resetMergedCache(); return inputs[0]!; }
  if (lastMergedResult && lastMergedInputs.length === inputs.length && inputs.every((m, i) => m === lastMergedInputs[i])) {
    return lastMergedResult;
  }
  const merged = new Map<string, ConversationSummaryRow>();
  for (const rows of inputs) {
    for (const [cid, row] of rows) {
      const prev = merged.get(cid);
      merged.set(cid, prev ? mergeSummaryRow(prev, row) : row);
    }
  }
  lastMergedInputs = inputs;
  lastMergedResult = merged;
  return merged;
}

export function isSummarySubagent(row: ConversationSummaryRow | null | undefined): boolean {
  if (!row) return false;
  return Boolean(row.parentConversationId) || row.nestingDepth > 0 || Boolean(row.agentName);
}

function isTerminalSummaryStatus(raw: string): boolean {
  const up = raw.trim().toUpperCase().replace(/^CASCADE_RUN_STATUS_/, '');
  return !up || up === 'UNSPECIFIED' || up === 'IDLE' || up === 'DONE' || up === 'COMPLETED' ||
    up.includes('CANCEL') || up.includes('STOP') || up.includes('ABORT') || up.includes('INTERRUPT');
}

function resolveChildStatus(
  child: ConversationSummaryRow,
  parent: ConversationSummaryRow | undefined,
  nowMs: number,
  staleRunningMs: number,
  liveChildren: ReadChildSubagentsOptions['liveChildren'],
): OverviewSubagent['status'] {
  if (child.killed || parent?.killed) return 'done';
  const hook = liveChildren?.get(child.conversationId);
  const childTerminal = isTerminalSummaryStatus(child.status);
  if (hook && hook.updatedAt >= child.lastModifiedTimeMs) {
    if (!childTerminal || child.notFullyIdle || (hook.status !== 'done' && nowMs - hook.updatedAt < 4_000)) {
      return hook.status;
    }
    return 'done';
  }
  if (childTerminal) return 'done';
  const up = child.status.toUpperCase();
  if (up.includes('ERROR') || up.includes('FAILED') || up.includes('TIMEOUT')) return 'error';

  const parentIdle = Boolean(parent && !parent.notFullyIdle && isTerminalSummaryStatus(parent.status) && parent.lastModifiedTimeMs >= child.lastModifiedTimeMs);
  if (parentIdle) return 'done';

  const activeParent = parent?.notFullyIdle && parent.lastModifiedTimeMs > 0 &&
    nowMs - parent.lastModifiedTimeMs <= staleRunningMs;
  const isStale = child.lastModifiedTimeMs === 0 || nowMs - child.lastModifiedTimeMs > staleRunningMs;

  if (up.includes('WAITING_FOR_USER') || up.includes('WAITING')) {
    return !activeParent && isStale ? 'done' : 'waiting';
  }
  if (up.includes('RUNNING') || up.includes('IN_PROGRESS')) {
    return !activeParent && isStale ? 'done' : 'running';
  }
  return 'done';
}

const STATUS_RANK: Record<OverviewSubagent['status'], number> = {
  running: 0,
  waiting: 1,
  error: 2,
  done: 3,
};

/**
 * Returns authoritative child subagents for `parentConversationId` directly from
 * `conversation_summaries.db` (strictly read-only, with 30m staleness guard unless the parent is still active).
 */
export function readChildSubagentsForParent(
  dataDirs: readonly string[],
  parentConversationId: string,
  options: ReadChildSubagentsOptions = {},
): OverviewSubagent[] {
  const parentId = String(parentConversationId || '').trim();
  if (!parentId) return [];
  return groupChildSubagents(readConversationSummaries(dataDirs), options, new Set([parentId])).get(parentId) ?? [];
}

/** One pass for the entire visible page, including parents without any child rows. */
export function groupChildSubagents(
  summaries: ReadonlyMap<string, ConversationSummaryRow>,
  options: ReadChildSubagentsOptions = {},
  visibleParents?: ReadonlySet<string>,
): Map<string, OverviewSubagent[]> {
  const nowMs = options.nowMs ?? Date.now();
  const staleRunningMs = options.staleRunningMs ?? DEFAULT_STALE_RUNNING_MS;

  type Match = { row: ConversationSummaryRow; status: OverviewSubagent['status'] };
  const byParent = new Map<string, Match[]>();
  for (const row of summaries.values()) {
    const parentId = row.parentConversationId;
    if (!parentId || row.conversationId === parentId || (visibleParents && !visibleParents.has(parentId))) continue;
    const matches = byParent.get(parentId) ?? [];
    matches.push({ row, status: resolveChildStatus(row, summaries.get(parentId), nowMs, staleRunningMs, options.liveChildren) });
    byParent.set(parentId, matches);
  }
  const groups = new Map<string, OverviewSubagent[]>();
  for (const [parentId, matched] of byParent) {
    matched.sort((a, b) =>
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      b.row.lastModifiedTimeMs - a.row.lastModifiedTimeMs ||
      a.row.conversationId.localeCompare(b.row.conversationId));
    groups.set(parentId, matched.map(({ row, status }) => ({
      id: row.conversationId,
      name: row.agentName || row.title || row.conversationId.slice(0, 12),
      status, tokens: 0,
    })));
  }
  return groups;
}
