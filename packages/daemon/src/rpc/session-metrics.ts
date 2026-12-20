import type { ConversationMetrics } from '@agy-oasis/protocol';
import { groupChildSubagents, isSummarySubagent, readConversationSummaries } from '@agy-oasis/telemetry';
import { isSessionActive, liveChildStates, sessionDataDirs, sessionState, sessionVisible } from '../session-state.js';
import type { DaemonRpcDeps } from './types.js';

type SessionDeps = Pick<DaemonRpcDeps, 'hookReceiver' | 'aggregator' | 'settings' | 'paths'>;

export function buildConversations(deps: SessionDeps, cfg = deps.settings.getConfig().telemetry): ConversationMetrics[] {
  if (!cfg.enabled) return [];
  const liveMap = new Map(deps.hookReceiver.getLiveSessions(cfg).filter((s) => sessionVisible(s.source, cfg)).map((s) => [s.conversationId, s]));
  const base = deps.aggregator.toConversationMetricsList().filter((c) => sessionVisible(c.source, cfg));
  if (!base.length && !liveMap.size) return [];
  const summaries = readConversationSummaries(sessionDataDirs(deps.paths, deps.aggregator, cfg));
  const now = Date.now();
  const seen = new Set<string>();
  const out: ConversationMetrics[] = base.filter((c) => {
    if (seen.has(c.conversationId) || isSummarySubagent(summaries.get(c.conversationId))) return false;
    seen.add(c.conversationId);
    return true;
  }).map((c) => {
    const live = liveMap.get(c.conversationId);
    return {
      ...c,
      ...sessionState(live, c, summaries.get(c.conversationId), now),
      model: live?.model && live.model !== 'antigravity' ? live.model : c.model,
      lastToolName: live?.lastToolName ?? c.lastToolName,
      lastError: live?.lastError ?? c.lastError,
    };
  });

  for (const live of liveMap.values()) {
    if (seen.has(live.conversationId)) continue;
    const summary = summaries.get(live.conversationId);
    if (isSummarySubagent(summary) || deps.aggregator.isSubagent(live.conversationId)) continue;
    out.push({
      conversationId: live.conversationId,
      title: live.conversationId.slice(0, 28),
      source: live.source,
      workspacePath: '',
      model: live.model,
      createdAt: live.updatedAt,
      ...sessionState(live, undefined, summary, now),
      turnCount: live.stepCount,
      subagentCount: 0,
      unreadCount: 0,
      context: {
        systemTokens: 0, rulesTokens: 0, skillsTokens: 0, historyTokens: 0,
        toolsTokens: 0, attachmentsTokens: 0, totalTokens: 0, maxTokens: 1_000_000,
        usagePct: 0, compactionCount: 0, lastCompactionAt: null, reconciled: false,
      },
      totalInputTokens: 0, totalOutputTokens: 0, totalCacheReadTokens: 0,
      cacheHitRate: 0, avgDecodeTps: 0, avgTtftMs: 0, estimatedCostUsd: 0,
      lastToolName: live.lastToolName, lastError: live.lastError,
    });
  }

  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function countActiveSubagents(deps: DaemonRpcDeps, includeCli: boolean): number {
  const telemetry = deps.settings.getConfig().telemetry;
  if (!telemetry.enabled) return 0;
  const activeIds = new Set<string>();
  for (const w of deps.db.listExternalWorkers()) {
    if (w.status === 'running') activeIds.add(w.workerId);
  }
  const cfg = { ...telemetry, includeCli };
  const dataDirs = sessionDataDirs(deps.paths, deps.aggregator, cfg);
  const summaries = readConversationSummaries(dataDirs);
  const visibleLive = deps.hookReceiver.getLiveSessions(cfg).filter((s) => sessionVisible(s.source, cfg));
  for (const children of groupChildSubagents(summaries, { liveChildren: liveChildStates(visibleLive) }).values()) {
    for (const child of children) {
      if (child.status === 'running' || child.status === 'waiting') activeIds.add(child.id);
    }
  }
  for (const live of visibleLive) {
    if (
      isSessionActive(live.orbMode) &&
      !summaries.has(live.conversationId) &&
      deps.aggregator.isSubagent(live.conversationId)
    ) {
      activeIds.add(live.conversationId);
    }
  }
  return activeIds.size;
}
