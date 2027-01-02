import type { ConversationMetrics, OverviewSubagent } from '@agy-oasis/protocol';
import type { AggregatedConversationSummary, ConversationSummaryRow } from '@agy-oasis/telemetry';
import type { LiveSessionTrack } from './hook-receiver.js';
import { isSessionActive, normalizeSummaryStatus, SESSION_ACTIVE_WINDOW_MS } from './session-state.js';

export interface SessionLiveSpeed {
  totalTps: number;
  mainTps: number;
  subagentTps: number;
  activeSubagentStreams: number;
  runningSubagents: number;
  mainRunning: boolean;
}

export interface ResolveSessionLiveSpeedInput {
  activeId: string;
  activeConv?: ConversationMetrics | null;
  parentLatestTps?: number;
  overviewSubagents?: readonly OverviewSubagent[];
  summaries?: ReadonlyMap<string, ConversationSummaryRow>;
  liveSessions?: readonly LiveSessionTrack[];
  aggregated?: readonly AggregatedConversationSummary[];
  nowMs?: number;
}

const MAX_ANCESTOR_DEPTH = 8;
const SUMMARY_TERMINAL_GRACE_MS = 4_000;
const WAITING_FOR_CHILDREN_TOOLS = new Set(['run_workflow', 'swarm_wait']);

const finPos = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const round1 = (v: number): number => Number(Math.max(0, v).toFixed(1));

function isTerminalSummaryStatus(raw: string): boolean {
  const up = normalizeSummaryStatus(raw);
  return !up || up === 'UNSPECIFIED' || up === 'IDLE' || up === 'DONE' || up === 'COMPLETED' ||
    up.includes('CANCEL') || up.includes('STOP') || up.includes('ABORT') || up.includes('INTERRUPT');
}

function isErrorOrCancelSummary(raw: string): boolean {
  const up = normalizeSummaryStatus(raw);
  return up.includes('CANCEL') || up.includes('STOP') || up.includes('ABORT') || up.includes('INTERRUPT') ||
    up.includes('ERROR') || up.includes('FAILED') || up.includes('FAILURE') || up.includes('TIMEOUT') || up.includes('TIMED_OUT');
}

function isDescendantOf(
  cid: string,
  rootId: string,
  summaries: ReadonlyMap<string, ConversationSummaryRow>,
): boolean {
  let cur = summaries.get(cid)?.parentConversationId;
  const visited = new Set<string>([cid]);
  for (let depth = 0; cur && depth < MAX_ANCESTOR_DEPTH; depth++) {
    if (cur === rootId) return true;
    if (visited.has(cur)) return false;
    visited.add(cur);
    cur = summaries.get(cur)?.parentConversationId;
  }
  return false;
}

function hasTerminalAncestor(
  cid: string,
  rootId: string,
  childModifiedMs: number,
  summaries: ReadonlyMap<string, ConversationSummaryRow>,
): boolean {
  const own = summaries.get(cid);
  if (own && (own.killed || isErrorOrCancelSummary(own.status))) return true;
  let cur = own?.parentConversationId || (cid !== rootId ? rootId : '');
  const visited = new Set<string>([cid]);
  for (let depth = 0; cur && depth <= MAX_ANCESTOR_DEPTH; depth++) {
    const anc = summaries.get(cur);
    if (anc) {
      if (anc.killed || isErrorOrCancelSummary(anc.status)) return true;
      if (!anc.notFullyIdle && isTerminalSummaryStatus(anc.status) && anc.lastModifiedTimeMs >= childModifiedMs) {
        return true;
      }
    }
    if (cur === rootId || visited.has(cur)) break;
    visited.add(cur);
    cur = anc?.parentConversationId ?? '';
  }
  const root = summaries.get(rootId);
  return Boolean(root && (root.killed || isErrorOrCancelSummary(root.status)));
}

function isConversationSelfRunning(
  cid: string,
  summaries: ReadonlyMap<string, ConversationSummaryRow>,
  liveById: ReadonlyMap<string, LiveSessionTrack>,
  nowMs: number,
  fallbackActive: boolean,
): boolean {
  const summary = summaries.get(cid);
  if (summary && (summary.killed || isErrorOrCancelSummary(summary.status))) return false;
  const live = liveById.get(cid);
  if (live && (!summary || live.updatedAt >= summary.lastModifiedTimeMs)) {
    // Explicit Stop/done/error hooks newer than DB summary never resurrect stale RUNNING rows after 5m.
    if (live.lastEventName === 'Stop' || live.orbMode === 'error' || live.orbMode === 'done') return false;
    const age = nowMs - live.updatedAt;
    if (age <= SESSION_ACTIVE_WINDOW_MS) {
      if (summary && !summary.notFullyIdle && (isTerminalSummaryStatus(summary.status) || isErrorOrCancelSummary(summary.status)) && age >= SUMMARY_TERMINAL_GRACE_MS) {
        return false;
      }
      const tool = live.lastToolName?.trim().replace(/^.*[:.]/, '') ?? '';
      if (live.lastEventName === 'PreToolUse' && tool && WAITING_FOR_CHILDREN_TOOLS.has(tool)) return false;
      return isSessionActive(live.orbMode) && live.orbMode !== 'breathing';
    }
  }
  if (summary) {
    const status = normalizeSummaryStatus(summary.status);
    const fresh = summary.lastModifiedTimeMs > 0 && nowMs - summary.lastModifiedTimeMs <= SESSION_ACTIVE_WINDOW_MS;
    return fresh && (status === 'RUNNING' || status === 'IN_PROGRESS');
  }
  return fallbackActive;
}

/**
 * Pure-memory O(k) live decode TPS resolver for the active conversation and its
 * currently running descendant subagents (zero SQL queries; avoids double-counting
 * paused parents, zombie orphans under idle parents, or stale/finished subagents).
 */
export function resolveSessionLiveSpeed(input: ResolveSessionLiveSpeedInput): SessionLiveSpeed | null {
  const activeId = String(input.activeId || '').trim();
  if (!activeId) return null;
  const nowMs = input.nowMs ?? Date.now();
  const summaries = input.summaries ?? new Map<string, ConversationSummaryRow>();
  const liveById = new Map<string, LiveSessionTrack>();
  for (const s of input.liveSessions ?? []) {
    const prev = liveById.get(s.conversationId);
    if (!prev || s.updatedAt >= prev.updatedAt) liveById.set(s.conversationId, s);
  }
  const aggById = new Map<string, AggregatedConversationSummary>();
  for (const a of input.aggregated ?? []) {
    const prev = aggById.get(a.conversationId);
    const aTs = Math.max(a.latestEventMs ?? 0, a.mtimeMs ?? 0);
    const prevTs = prev ? Math.max(prev.latestEventMs ?? 0, prev.mtimeMs ?? 0) : -1;
    if (!prev || aTs >= prevTs) aggById.set(a.conversationId, a);
  }

  const readAggTps = (cid: string): number => {
    const a = aggById.get(cid);
    return finPos(a?.latestDecodeTps) || finPos(a?.avgDecodeTps);
  };

  const rootSummary = summaries.get(activeId);
  const parentTerminated = Boolean(rootSummary && (rootSummary.killed || isErrorOrCancelSummary(rootSummary.status)));
  const allDescendantIds = new Set<string>();
  const runningSubagentIds = new Set<string>();

  if (!parentTerminated) {
    for (const row of summaries.values()) {
      if (row.conversationId === activeId) continue;
      if (!isDescendantOf(row.conversationId, activeId, summaries)) continue;
      allDescendantIds.add(row.conversationId);
      if (hasTerminalAncestor(row.conversationId, activeId, row.lastModifiedTimeMs, summaries)) continue;
      if (isConversationSelfRunning(row.conversationId, summaries, liveById, nowMs, false)) {
        runningSubagentIds.add(row.conversationId);
      }
    }
    for (const sa of input.overviewSubagents ?? []) {
      const id = String(sa.id || '').trim();
      if (!id || id === activeId || sa.status !== 'running' || summaries.has(id)) continue;
      const live = liveById.get(id);
      const agg = aggById.get(id);
      if (!live && !agg) continue;
      const childTouchMs = Math.max(live?.updatedAt ?? 0, agg?.latestEventMs ?? 0, agg?.mtimeMs ?? 0);
      if (hasTerminalAncestor(id, activeId, childTouchMs, summaries)) continue;
      if (childTouchMs > 0 && nowMs - childTouchMs > SESSION_ACTIVE_WINDOW_MS) continue;
      if (isConversationSelfRunning(id, summaries, liveById, nowMs, true)) runningSubagentIds.add(id);
    }
  }

  let subagentTps = 0;
  let activeSubagentStreams = 0;
  for (const cid of runningSubagentIds) {
    const tps = readAggTps(cid);
    if (tps <= 0) continue;
    const agg = aggById.get(cid);
    const lastTouchMs = Math.max(
      agg?.latestEventMs ?? 0,
      agg?.mtimeMs ?? 0,
      summaries.get(cid)?.lastModifiedTimeMs ?? 0,
      liveById.get(cid)?.updatedAt ?? 0,
    );
    if (lastTouchMs > 0 && nowMs - lastTouchMs > SESSION_ACTIVE_WINDOW_MS) continue;
    subagentTps += tps;
    activeSubagentStreams++;
  }

  const runningSubagents = runningSubagentIds.size;
  const fallbackParentActive = Boolean(
    input.activeConv && input.activeConv.isActive && !input.activeConv.isWaitingUser && runningSubagents === 0,
  );
  const mainRunning = !parentTerminated && isConversationSelfRunning(activeId, summaries, liveById, nowMs, fallbackParentActive);
  const parentMeasured = finPos(input.parentLatestTps) || readAggTps(activeId) || finPos(input.activeConv?.avgDecodeTps);

  if (activeSubagentStreams > 0) {
    const mainTps = mainRunning ? round1(parentMeasured) : 0;
    const subRounded = round1(subagentTps);
    return {
      totalTps: round1(mainTps + subRounded),
      mainTps,
      subagentTps: subRounded,
      activeSubagentStreams,
      runningSubagents,
      mainRunning,
    };
  }

  if (parentMeasured > 0) {
    const mainTps = round1(parentMeasured);
    return { totalTps: mainTps, mainTps, subagentTps: 0, activeSubagentStreams: 0, runningSubagents, mainRunning };
  }

  // Brand-new session whose parent has 0 measured decode turns yet: surface latest single child turn without summing.
  let bestChildTps = 0;
  let bestChildTs = -1;
  for (const cid of allDescendantIds) {
    const tps = readAggTps(cid);
    if (tps <= 0) continue;
    const a = aggById.get(cid);
    const ts = Math.max(a?.latestEventMs ?? 0, a?.mtimeMs ?? 0, summaries.get(cid)?.lastModifiedTimeMs ?? 0);
    if (ts >= bestChildTs) { bestChildTs = ts; bestChildTps = tps; }
  }
  if (bestChildTps > 0 || runningSubagents > 0) {
    const totalTps = round1(bestChildTps);
    return { totalTps, mainTps: 0, subagentTps: 0, activeSubagentStreams: 0, runningSubagents, mainRunning };
  }
  return null;
}
