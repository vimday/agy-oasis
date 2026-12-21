import { closeSync, constants as fsConstants, fstatSync, lstatSync, openSync, readSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { OverviewSubagent, OverviewTaskState } from '@agy-oasis/protocol';
import type { OasisDb, StoredRequestEvent } from '@agy-oasis/store';
import { isAuxiliaryRequest } from './anomalies.js';
import { isBufferedTailFlush, requestDuration } from './request-events.js';
import { readChildSubagentsForParent, type ReadChildSubagentsOptions } from './conversation-summaries.js';
import { synthesizeOverviewTaskState, type LiveExecutionState } from './progress.js';
import { readConversationDatabase, type DecodedConversationDb } from './ro-sqlite.js';
import {
  conversationFilesStamp,
  isValidConversationId,
  resolveActiveTranscriptSteps,
  type TranscriptStepRecord,
} from './transcript.js';

const OVERVIEW_CACHE_LIMIT = 64;
const DEFAULT_MAX_TRANSCRIPT_BYTES = 16 * 1024 * 1024;
const MAX_LINE_BYTES = 8 * 1024 * 1024;

export interface ConversationOverviewLiveOptions {
  execution?: LiveExecutionState | null;
  isRunning?: boolean;
  isWaitingUser?: boolean;
  hasError?: boolean;
  liveToolName?: string | null;
  subagents?: OverviewSubagent[];
  liveChildren?: ReadChildSubagentsOptions['liveChildren'];
  dataDirs?: readonly string[];
  unreadCount?: number;
  maxTranscriptBytes?: number;
  force?: boolean;
}

interface OverviewDiskCacheEntry {
  stamp: string;
  steps: TranscriptStepRecord[];
  database: DecodedConversationDb | null;
}

const overviewDiskCache = new Map<string, OverviewDiskCacheEntry>();

export function clearConversationOverviewCache(): void {
  overviewDiskCache.clear();
}

function statMiniStamp(filePath: string): string {
  try {
    const s = statSync(filePath, { bigint: true });
    return `${s.mtimeNs}:${s.size}:${s.ino}`;
  } catch {
    return '0:0';
  }
}

function readTranscriptStepsReadOnly(filePath: string, maxBytes: number): TranscriptStepRecord[] {
  let fd: number | undefined;
  try {
    const obs = lstatSync(filePath, { bigint: true });
    if (!obs.isFile() || obs.isSymbolicLink()) return [];
    fd = openSync(filePath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
    const st = fstatSync(fd, { bigint: true });
    if (!st.isFile() || st.dev !== obs.dev || st.ino !== obs.ino) return [];
    const size = Number(st.size);
    if (!(size > 0)) return [];
    const start = Math.max(0, size - maxBytes);
    const len = size - start;
    const buf = Buffer.allocUnsafe(len);
    let pos = 0;
    while (pos < len) {
      const n = readSync(fd, buf, pos, len - pos, start + pos);
      if (n <= 0) break;
      pos += n;
    }
    const text = buf.subarray(0, pos).toString('utf8');
    const lines = text.split('\n');
    if (start > 0) lines.shift();
    const raw: TranscriptStepRecord[] = [];
    for (const line of lines) {
      if (!line || line.length > MAX_LINE_BYTES) continue;
      try {
        const parsed = JSON.parse(line) as TranscriptStepRecord;
        if (parsed && typeof parsed === 'object') raw.push(parsed);
      } catch { /* skip partial or malformed line */ }
    }
    return resolveActiveTranscriptSteps(raw);
  } catch {
    return [];
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch { /* ignore */ }
    }
  }
}

function loadOverviewDiskData(
  appDataDir: string,
  conversationId: string,
  maxTranscriptBytes: number,
  force: boolean,
): OverviewDiskCacheEntry {
  const logsDir = join(appDataDir, 'brain', conversationId, '.system_generated', 'logs');
  const fullPath = join(logsDir, 'transcript_full.jsonl');
  const stamp = `${conversationFilesStamp(conversationId, appDataDir)}|${statMiniStamp(fullPath)}`;
  const cacheKey = `${appDataDir}::${conversationId}`;

  const cached = overviewDiskCache.get(cacheKey);
  if (!force && cached && cached.stamp === stamp) {
    overviewDiskCache.delete(cacheKey);
    overviewDiskCache.set(cacheKey, cached);
    return cached;
  }

  const database = readConversationDatabase(appDataDir, conversationId, { force });
  let steps = readTranscriptStepsReadOnly(join(logsDir, 'transcript.jsonl'), maxTranscriptBytes);
  if (steps.length === 0) {
    steps = readTranscriptStepsReadOnly(fullPath, maxTranscriptBytes);
  }

  const entry: OverviewDiskCacheEntry = { stamp, steps, database };
  overviewDiskCache.delete(cacheKey);
  if (overviewDiskCache.size >= OVERVIEW_CACHE_LIMIT) {
    const oldest = overviewDiskCache.keys().next().value;
    if (oldest !== undefined) overviewDiskCache.delete(oldest);
  }
  overviewDiskCache.set(cacheKey, entry);
  return entry;
}

function unquoteArg(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed.trim();
    } catch { /* keep raw */ }
  }
  return trimmed;
}

function resolveSummaryDataDirs(appDataDir: string, extraDirs?: readonly string[]): string[] {
  if (extraDirs && extraDirs.length > 0) return [...extraDirs];
  const base = basename(appDataDir);
  if (base === 'antigravity') return [appDataDir, join(dirname(appDataDir), 'antigravity-cli')];
  if (base === 'antigravity-cli') return [appDataDir, join(dirname(appDataDir), 'antigravity')];
  return [appDataDir];
}

function deriveTranscriptSubagents(
  steps: readonly TranscriptStepRecord[],
  execution: LiveExecutionState | null | undefined,
  isRunning: boolean,
): OverviewSubagent[] {
  const byId = new Map<string, OverviewSubagent>();
  const hasLiveActive = Boolean(execution?.activeSubagents?.length);
  const conversationIdle = !isRunning && !execution?.notFullyIdle && !hasLiveActive;
  const maxStepIndex = steps.reduce(
    (max, s) => (typeof s.step_index === 'number' && s.step_index > max ? s.step_index : max),
    -1,
  );
  let invokeSeq = 0;

  for (const step of steps) {
    if (!step || (step.type && step.type !== 'PLANNER_RESPONSE')) continue;
    const stepIdx = typeof step.step_index === 'number' ? step.step_index : -1;
    const hasLaterStep = stepIdx >= 0 && stepIdx < maxStepIndex;
    for (const call of step.tool_calls ?? []) {
      const shortName = (typeof call?.name === 'string' ? call.name.trim() : '').replace(/^.*[:.]/, '');
      const args = call?.args ?? {};
      if (shortName === 'invoke_subagent') {
        invokeSeq++;
        const role = unquoteArg(args.Role) || unquoteArg(args.Name) || unquoteArg(args.TypeName) || `subagent-${invokeSeq}`;
        const rawModel = unquoteArg(args.Model);
        const model = rawModel && rawModel !== 'inherit' ? rawModel : undefined;
        const id = `subagent:${stepIdx >= 0 ? stepIdx : invokeSeq}:${invokeSeq}`;
        const status: OverviewSubagent['status'] = conversationIdle || hasLaterStep || !isRunning ? 'done' : 'running';
        byId.set(id, { id, name: role, status, ...(model ? { model } : {}), tokens: 0 });
      } else if (shortName === 'swarm') {
        const action = unquoteArg(args.action).toLowerCase();
        const member = unquoteArg(args.name);
        if (!member) continue;
        const id = `swarm:${member}`;
        if (action === 'add') {
          const rawModel = unquoteArg(args.model);
          const model = rawModel && rawModel !== 'inherit' ? rawModel : undefined;
          const status: OverviewSubagent['status'] = conversationIdle ? 'done' : isRunning ? 'running' : 'waiting';
          byId.set(id, { id, name: member, status, ...(model ? { model } : {}), tokens: 0 });
        } else if (action === 'kill') {
          const prev = byId.get(id);
          byId.set(id, { id, name: prev?.name ?? member, status: 'done', ...(prev?.model ? { model: prev.model } : {}), tokens: prev?.tokens ?? 0 });
        }
      }
    }
  }

  for (const active of execution?.activeSubagents ?? []) {
    const title = typeof active?.title === 'string' ? active.title.trim() : '';
    if (!title) continue;
    const matched = [...byId.values()].find((s) => s.name === title);
    if (matched) matched.status = 'running';
    else byId.set(`live:${title}`, { id: `live:${title}`, name: title, status: 'running', tokens: 0 });
  }
  return [...byId.values()];
}

/**
 * Strictly read-only Right Overview Panel loader:
 * decodes `conversations/<id>.db` + active branched `transcript.jsonl` steps (stamp-cached
 * for `<1ms` repeat 15s syncs) and synthesizes a populated `OverviewTaskState`.
 */
export function readConversationOverview(
  appDataDir: string,
  conversationId: string,
  liveOpts: ConversationOverviewLiveOptions = {},
): OverviewTaskState {
  if (!isValidConversationId(conversationId)) {
    return {
      conversationId: String(conversationId || 'unknown') || 'unknown',
      orbMode: 'idle',
      focusText: '',
      steps: [],
      toolCounts: {},
      subagents: liveOpts.subagents ?? [],
      retryCount: 0,
      unreadCount: liveOpts.unreadCount ?? 0,
    };
  }
  const maxBytes = liveOpts.maxTranscriptBytes ?? DEFAULT_MAX_TRANSCRIPT_BYTES;
  const { steps, database } = loadOverviewDiskData(appDataDir, conversationId, maxBytes, Boolean(liveOpts.force));
  const isRunning = liveOpts.isRunning ?? (liveOpts.execution?.status === 2 || liveOpts.execution?.status === 4);
  const dbChildren = readChildSubagentsForParent(resolveSummaryDataDirs(appDataDir, liveOpts.dataDirs), conversationId, {
    liveChildren: liveOpts.liveChildren,
  });
  let subagents: OverviewSubagent[];
  if (dbChildren.length > 0) {
    const seen = new Set(dbChildren.map((s) => s.id));
    subagents = [...dbChildren, ...(liveOpts.subagents ?? []).filter((s) => !seen.has(s.id))];
  } else if (liveOpts.subagents && liveOpts.subagents.length > 0) {
    subagents = liveOpts.subagents;
  } else {
    subagents = deriveTranscriptSubagents(steps, liveOpts.execution, isRunning);
  }

  return synthesizeOverviewTaskState({
    appDataDir,
    conversationId,
    steps,
    database,
    execution: liveOpts.execution,
    isRunning: liveOpts.isRunning,
    isWaitingUser: liveOpts.isWaitingUser,
    hasError: liveOpts.hasError,
    liveToolName: liveOpts.liveToolName,
    subagents,
    unreadCount: liveOpts.unreadCount,
  });
}

export interface SparklineSeriesOptions {
  conversationId?: string;
  limit?: number;
  fallbackToGlobal?: boolean;
}

export interface SparklineSeries {
  speedHistory: number[];
  cacheHistory: number[];
}

function extractEventTps(e: StoredRequestEvent): number | null {
  if (!Number.isFinite(e.outputTokens) || e.outputTokens <= 0) return null;
  const dur = requestDuration(e);
  // Old rows can contain burst TPS computed before buffered replies were identified.
  if (dur && isBufferedTailFlush(e.outputTokens, e.streamingMs, dur, e.ttftMs)) {
    return Number(((e.outputTokens * 1000) / dur).toFixed(1));
  }
  if (typeof e.tps === 'number' && Number.isFinite(e.tps) && e.tps > 0) return Number(e.tps.toFixed(1));
  if (typeof e.wholeTps === 'number' && Number.isFinite(e.wholeTps) && e.wholeTps > 0) return Number(e.wholeTps.toFixed(1));
  if (dur && dur > 0) return Number(((e.outputTokens * 1000) / dur).toFixed(1));
  return null;
}

/**
 * Computes recent chronological `speedHistory` (decode TPS) and `cacheHistory` (0..100%)
 * sparkline series (up to 24 points) for the Footer HUD `ContextBreakdownPopover`.
 */
export function computeSparklineSeries(
  dbOrEvents: OasisDb | readonly StoredRequestEvent[] | null | undefined,
  options: SparklineSeriesOptions = {},
): SparklineSeries {
  if (!dbOrEvents) return { speedHistory: [], cacheHistory: [] };
  const limit = Math.max(1, Math.min(64, Math.floor(options.limit ?? 24)));
  const fallbackToGlobal = options.fallbackToGlobal !== false;
  const fetchCap = Math.min(256, limit * 4);

  let rows: StoredRequestEvent[];
  if (Array.isArray(dbOrEvents)) {
    const filtered = options.conversationId
      ? dbOrEvents.filter((e) => e.conversationId === options.conversationId)
      : [...dbOrEvents];
    rows = filtered.length > 0 || !fallbackToGlobal ? filtered : [...dbOrEvents];
    rows.sort((a, b) => a.timestampMs - b.timestampMs);
  } else {
    const db = dbOrEvents as OasisDb;
    const scoped = options.conversationId
      ? db.queryRequestEvents({ conversationId: options.conversationId, limit: fetchCap, order: 'desc' })
      : [];
    const desc = scoped.length > 0 || (Boolean(options.conversationId) && !fallbackToGlobal)
      ? scoped
      : db.queryRequestEvents({ limit: fetchCap, order: 'desc' });
    rows = desc.reverse();
  }

  const speedAll: number[] = [];
  const cacheAll: number[] = [];
  for (const e of rows) {
    if (isAuxiliaryRequest(e)) continue;
    const tps = extractEventTps(e);
    if (tps != null) speedAll.push(tps);
    const totalIn = (e.inputTokens || 0) + (e.cacheReadTokens || 0);
    if (totalIn > 0) {
      cacheAll.push(Number(((e.cacheReadTokens / totalIn) * 100).toFixed(1)));
    }
  }

  return {
    speedHistory: speedAll.slice(-limit),
    cacheHistory: cacheAll.slice(-limit),
  };
}
