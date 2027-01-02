import { closeSync, constants as fsConstants, existsSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import type { ContextBreakdown, ConversationMetrics, DataSourceKind } from '@agy-oasis/protocol';
import type { StoredRequestEvent } from '@agy-oasis/store';
import { isAuxiliaryRequest } from './anomalies.js';
import {
  isSummarySubagent,
  type ConversationSummaryRow,
} from './conversation-summaries.js';
import { contextGenerations, contextSnapshot, modelContexts, priorContextCapacity, toProtocolContextBreakdown } from './context.js';
import { averageRequestTtft, summarizeRequestSpeed } from './dashboard.js';
import { estimateCost } from './pricing.js';
import { extractEventTps } from './request-events.js';
import type { DecodedConversationDb } from './ro-sqlite.js';
import { classifyPrimaryTranscriptHeader } from './transcript.js';

export interface AggregatedConversationSummary {
  conversationId: string;
  source: DataSourceKind;
  sourceLabel: string;
  dataDir: string;
  dbPath: string;
  mtimeMs: number;
  createdAtMs: number;
  title: string;
  workspaceName: string;
  workspacePath: string;
  model: string;
  requestCount: number;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  costUsd: number;
  unpricedRequests?: number;
  cacheHitRate: number;
  avgDecodeTps: number;
  latestDecodeTps?: number;
  latestEventMs?: number;
  avgTtftMs: number;
  ctxPercent: number;
  usedTokens: number;
  maxTokens: number;
  context: ContextBreakdown;
  compactionCount: number;
  isSubagent: boolean;
  lastError: string | null;
}

const TRANSCRIPT_HEAD_BYTES = 2048;

export function probeTranscriptMeta(dataDir: string, conversationId: string): { isSubagent: boolean; title: string } {
  const trPath = join(dataDir, 'brain', conversationId, '.system_generated', 'logs', 'transcript.jsonl');
  if (!existsSync(trPath)) return { isSubagent: false, title: '' };
  let fd: number | undefined;
  try {
    fd = openSync(trPath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
    const buf = Buffer.allocUnsafe(TRANSCRIPT_HEAD_BYTES);
    const n = readSync(fd, buf, 0, TRANSCRIPT_HEAD_BYTES, 0);
    if (n <= 0) return { isSubagent: false, title: '' };
    const head = buf.toString('utf8', 0, n);
    const cls = classifyPrimaryTranscriptHeader(head);
    const isSubagent = cls === 'subagent';
    let title = '';
    const firstNl = head.indexOf('\n');
    const firstLine = firstNl >= 0 ? head.slice(0, firstNl) : head;
    try {
      const parsed = JSON.parse(firstLine) as { content?: string };
      if (typeof parsed.content === 'string') {
        const reqMatch = parsed.content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
        const raw = (reqMatch?.[1] ?? parsed.content).replace(/\s+/g, ' ').trim();
        title = raw.slice(0, 80);
      }
    } catch {
      const reqMatch = firstLine.match(/<USER_REQUEST>([^<]{1,80})/);
      if (reqMatch?.[1]) title = reqMatch[1].replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    }
    return { isSubagent, title };
  } catch {
    return { isSubagent: false, title: '' };
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch { /* ignore */ }
    }
  }
}

export function buildConversationSummary(params: {
  cid: string;
  source: DataSourceKind;
  sourceLabel: string;
  dataDir: string;
  dbPath: string;
  mtimeMs: number;
  decoded: DecodedConversationDb;
  events: readonly StoredRequestEvent[];
  summaryRow?: ConversationSummaryRow | null;
}): AggregatedConversationSummary {
  const { cid, source, sourceLabel, dataDir, dbPath, mtimeMs, decoded, events, summaryRow } = params;
  const gens = contextGenerations(decoded.generations);
  const lastGen = gens[gens.length - 1] ?? decoded.generations[decoded.generations.length - 1] ?? null;
  const priorCap = lastGen ? priorContextCapacity(lastGen, decoded.generations) : null;
  const ctxSnap = contextSnapshot(lastGen, 0, decoded.latestCheckpoint, priorCap);
  const mc = modelContexts(decoded.generations, decoded.checkpointSteps, ctxSnap);
  const context = toProtocolContextBreakdown(ctxSnap, mc.compactions);

  let inTok = 0;
  let cacheTok = 0;
  let outTok = 0;
  let costUsd = 0, unpricedRequests = 0;
  let createdAtMs = mtimeMs;
  let lastError: string | null = null;
  let latestDecodeTps = 0;
  let latestEventMs = 0;

  for (const e of events) {
    inTok += e.inputTokens;
    cacheTok += e.cacheReadTokens;
    outTok += e.outputTokens;
    const cost = e.costUsd ?? estimateCost(e);
    if (cost === null) unpricedRequests++;
    else costUsd += cost;
    if (Number.isFinite(e.timestampMs) && e.timestampMs > 0 && e.timestampMs < createdAtMs) createdAtMs = e.timestampMs;
    if (!isAuxiliaryRequest(e)) {
      const tps = extractEventTps(e);
      if (tps != null && tps > 0 && Number.isFinite(e.timestampMs) && e.timestampMs >= latestEventMs) {
        latestDecodeTps = tps;
        latestEventMs = Math.floor(e.timestampMs);
      }
    }
    lastError = e.error || null;
  }

  const speed = summarizeRequestSpeed(events);
  const totalIn = inTok + cacheTok;
  const trMeta = probeTranscriptMeta(dataDir, cid);
  const wsName = decoded.workspace?.name ?? '';

  return {
    conversationId: cid,
    source,
    sourceLabel,
    dataDir,
    dbPath,
    mtimeMs: Math.floor(mtimeMs),
    createdAtMs: Math.floor(createdAtMs),
    title: summaryRow?.title?.trim() || trMeta.title || wsName || cid.slice(0, 12),
    workspaceName: wsName,
    workspacePath: decoded.workspace?.path ?? '',
    model: lastGen?.modelName || events[events.length - 1]?.model || 'unknown',
    requestCount: events.length,
    inputTokens: inTok,
    cacheReadTokens: cacheTok,
    outputTokens: outTok,
    costUsd: Number(costUsd.toFixed(6)), unpricedRequests,
    cacheHitRate: totalIn > 0 ? Number((cacheTok / totalIn).toFixed(4)) : 0,
    avgDecodeTps: speed.avgTps ?? 0,
    latestDecodeTps,
    latestEventMs,
    avgTtftMs: averageRequestTtft(events),
    ctxPercent: context.usagePct,
    usedTokens: context.totalTokens,
    maxTokens: context.maxTokens,
    context,
    compactionCount: mc.compactions,
    isSubagent: trMeta.isSubagent || isSummarySubagent(summaryRow),
    lastError,
  };
}

export function applyConversationSummaryOverlay(
  existing: AggregatedConversationSummary,
  sum: ConversationSummaryRow,
): { summary: AggregatedConversationSummary; changed: boolean } {
  const sumTitle = sum.title.trim();
  const nextTitle = sumTitle || existing.title;
  const nextIsSubagent = existing.isSubagent || isSummarySubagent(sum);
  if (nextTitle === existing.title && nextIsSubagent === existing.isSubagent) {
    return { summary: existing, changed: false };
  }
  return {
    summary: { ...existing, title: nextTitle, isSubagent: nextIsSubagent },
    changed: true,
  };
}

export function isEmptyPhantomSummary(s: AggregatedConversationSummary): boolean {
  return (
    s.requestCount <= 0 &&
    s.inputTokens <= 0 &&
    s.outputTokens <= 0 &&
    s.cacheReadTokens <= 0 &&
    s.usedTokens <= 0
  );
}

export function summaryToConversationMetrics(
  s: AggregatedConversationSummary,
  options: { nowMs?: number; activeWindowMs?: number; subagentCount?: number } = {},
): ConversationMetrics {
  const nowMs = options.nowMs ?? Date.now();
  const activeWindowMs = options.activeWindowMs ?? 5 * 60_000;
  const isActive = nowMs - s.mtimeMs <= activeWindowMs;
  return {
    conversationId: s.conversationId,
    title: s.title,
    source: s.source,
    workspacePath: s.workspacePath,
    model: s.model || 'unknown',
    createdAt: Math.max(0, Math.floor(s.createdAtMs)),
    updatedAt: Math.max(0, Math.floor(s.mtimeMs)),
    isActive,
    isWaitingUser: false,
    orbMode: isActive ? 'working' : 'idle',
    turnCount: s.requestCount,
    subagentCount: options.subagentCount ?? 0,
    unreadCount: 0,
    context: s.context,
    totalInputTokens: s.inputTokens,
    totalOutputTokens: s.outputTokens,
    totalCacheReadTokens: s.cacheReadTokens,
    cacheHitRate: s.cacheHitRate,
    avgDecodeTps: s.avgDecodeTps,
    avgTtftMs: s.avgTtftMs,
    estimatedCostUsd: s.costUsd, unpricedRequests: s.unpricedRequests,
    lastToolName: null,
    lastError: s.lastError,
  };
}
