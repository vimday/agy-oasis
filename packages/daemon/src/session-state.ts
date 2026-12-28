import {
  inferHookSourceProduct, normalizeHookError,
  type ConversationMetrics, type HookEventEnvelope, type OasisPaths, type OverviewSubagent, type ProgressOrbMode,
} from '@agy-oasis/protocol';
import type { ConversationSummaryRow, TelemetryAggregator } from '@agy-oasis/telemetry';
import type { LiveSessionTrack } from './hook-receiver.js';

export const SESSION_ACTIVE_WINDOW_MS = 5 * 60_000;
const SUMMARY_ACTIVE_WINDOW_MS = 30 * 60_000;
const SUMMARY_TERMINAL_GRACE_MS = 4_000;

const TERMINAL_SUMMARY_STATUSES = new Set([
  '', 'UNSPECIFIED', 'IDLE', 'DONE', 'COMPLETED',
  'CANCELED', 'CANCELLED', 'USER_CANCELED', 'USER_CANCELLED',
  'CANCELING', 'CANCELLING', 'STOPPED', 'USER_STOPPED', 'ABORTED', 'USER_ABORTED', 'INTERRUPTED',
]);
const CANCEL_SUMMARY_STATUSES = new Set([
  'CANCELED', 'CANCELLED', 'USER_CANCELED', 'USER_CANCELLED',
  'CANCELING', 'CANCELLING', 'STOPPED', 'USER_STOPPED', 'ABORTED', 'USER_ABORTED', 'INTERRUPTED',
]);
const ERROR_SUMMARY_STATUSES = new Set(['ERROR', 'FAILED', 'FAILURE', 'TIMEOUT', 'TIMED_OUT']);
const TERMINAL_HOOK_REASONS = new Set([
  'USER_CANCELED', 'USER_CANCELLED', 'CANCELED', 'CANCELLED', 'CANCELING', 'CANCELLING',
  'STOPPED', 'USER_STOPPED', 'ABORTED', 'USER_ABORTED', 'INTERRUPTED',
  'TERMINAL_CUSTOM_HOOK', 'TERMINAL_STEP_TYPE', 'MAX_INVOCATIONS', 'MAX_FORCED_INVOCATIONS', 'MAX_TOKEN_BUDGET_EXCEEDED',
]);
const ERROR_HOOK_REASONS = new Set(['ERROR', 'FAILED', 'FAILURE', 'TIMEOUT', 'TIMED_OUT', 'CRASHED', 'INTERNAL_ERROR']);

export function normalizeSummaryStatus(raw: string | null | undefined): string {
  return String(raw ?? '').trim().toUpperCase().replace(/^CASCADE_RUN_STATUS_/, '');
}

type SessionSources = { includeCli?: boolean; includeAcp?: boolean };

export function sessionVisible(source: string, cfg: SessionSources): boolean {
  return source === 'app' || (source === 'cli' ? cfg.includeCli !== false : cfg.includeAcp !== false);
}

export function hookSessionSource(env: Pick<HookEventEnvelope, 'source' | 'transcriptPath' | 'artifactDirectoryPath'>): LiveSessionTrack['source'] {
  if (inferHookSourceProduct(env) === 'cli') return 'cli';
  // The hook protocol has no ACP enum. T3 and Orca use a distinct directory component.
  const acp = /(?:^|[\\/])antigravity-acp(?:[\\/]|$)/i;
  return acp.test(env.transcriptPath ?? '') || acp.test(env.artifactDirectoryPath ?? '') ? 'acp' : 'app';
}

export function sessionDataDirs(
  paths: OasisPaths,
  aggregator: TelemetryAggregator | undefined,
  { includeCli = true, includeAcp = true }: SessionSources,
): string[] {
  const dirs = [paths.appDataDir];
  if (includeCli) dirs.push(paths.cliDataDir);
  if (includeAcp) dirs.push(...(aggregator?.getAcpDataDirs?.() ?? []));
  return dirs.filter(Boolean);
}

export function liveChildStates(liveSessions: readonly LiveSessionTrack[], now = Date.now()) {
  const states = new Map<string, { updatedAt: number; status: OverviewSubagent['status'] }>();
  for (const { conversationId, orbMode, updatedAt } of liveSessions) {
    // Expired 5m synthetic idle must not shadow conversation_summaries.db's 30m running window.
    if (orbMode === 'idle' && now - updatedAt > SESSION_ACTIVE_WINDOW_MS) continue;
    const status = orbMode === 'breathing' ? 'waiting' : orbMode === 'error' ? 'error' :
      isSessionActive(orbMode) ? 'running' : 'done';
    states.set(conversationId, { updatedAt, status });
  }
  return states;
}

export function workerStatus(status: string): OverviewSubagent['status'] {
  if (status === 'running') return 'running';
  if (status === 'queued' || status === 'pending') return 'waiting';
  if (status === 'failed' || status === 'timeout' || status === 'stale') return 'error';
  return 'done';
}

export function isSessionActive(mode: ProgressOrbMode): boolean {
  return mode !== 'idle' && mode !== 'done' && mode !== 'error';
}

// A live hook wins brief ties, while authoritative DB killed/terminal state always clears canceled/stopped tasks.
export function sessionState(
  live: LiveSessionTrack | undefined,
  metric: ConversationMetrics | undefined,
  summary: ConversationSummaryRow | undefined,
  now: number,
): Pick<ConversationMetrics, 'orbMode' | 'isActive' | 'isWaitingUser' | 'updatedAt'> {
  const modified = summary?.lastModifiedTimeMs ?? 0;
  const updatedAt = Math.max(live?.updatedAt ?? 0, metric?.updatedAt ?? 0, modified);
  let orbMode = live?.orbMode ?? (metric?.isWaitingUser ? 'breathing' : metric?.orbMode ?? 'idle');
  const stale = now - modified > SESSION_ACTIVE_WINDOW_MS;
  const summaryFresh = modified > 0 && now - modified <= SUMMARY_ACTIVE_WINDOW_MS;
  const liveExpired = Boolean(live && now - live.updatedAt > SESSION_ACTIVE_WINDOW_MS);
  if (summary) {
    const status = normalizeSummaryStatus(summary.status);
    const isError = ERROR_SUMMARY_STATUSES.has(status);
    const isExplicitCancel = summary.killed || CANCEL_SUMMARY_STATUSES.has(status);
    const bgRunning = !isExplicitCancel && !isError && Boolean(summary.notFullyIdle) && summaryFresh;
    const bgNonWaiting = bgRunning && status !== 'WAITING_FOR_USER' && status !== 'WAITING';
    const isTerminal = isExplicitCancel || (TERMINAL_SUMMARY_STATUSES.has(status) && !bgRunning);
    const summaryRunning = !isExplicitCancel && (status === 'RUNNING' || status === 'IN_PROGRESS') && summaryFresh;
    const applySummary =
      summary.killed ||
      !live ||
      modified > live.updatedAt ||
      (isExplicitCancel && live.updatedAt - modified <= 15_000) ||
      ((bgRunning || summaryRunning) && liveExpired && orbMode === 'idle') ||
      (bgNonWaiting && orbMode === 'breathing') ||
      (isTerminal && !summary.notFullyIdle && (
        live.lastEventName === 'Stop' ||
        live.orbMode === 'breathing' ||
        now - live.updatedAt >= SUMMARY_TERMINAL_GRACE_MS
      )) ||
      (isError && now - live.updatedAt >= SUMMARY_TERMINAL_GRACE_MS);

    if (applySummary) {
      if (isTerminal) orbMode = 'idle';
      else if (isError) orbMode = 'error';
      else if (status === 'WAITING_FOR_USER' || status === 'WAITING') orbMode = stale && !bgRunning ? 'idle' : 'breathing';
      else if (summaryRunning || bgRunning) {
        if (!isSessionActive(orbMode) || ((summaryRunning || bgNonWaiting) && orbMode === 'breathing')) orbMode = 'working';
      } else if (status === 'RUNNING' || status === 'IN_PROGRESS') {
        orbMode = 'idle';
      }
    }
  }
  return { updatedAt, orbMode, isActive: isSessionActive(orbMode), isWaitingUser: orbMode === 'breathing' };
}

export function orbModeForHook(envelope: HookEventEnvelope): ProgressOrbMode {
  if (normalizeHookError(envelope.error)) return 'error';
  switch (envelope.hookEventName) {
    case 'SessionStart': return 'connecting';
    case 'PreInvocation': return 'solving';
    case 'PreToolUse': {
      const tool = (envelope.toolCall?.name ?? envelope.toolName ?? '').toLowerCase();
      if (tool.includes('search') || tool.includes('read') || tool.includes('grep')) return 'searching';
      if (tool.includes('write') || tool.includes('edit')) return 'composing';
      return 'working';
    }
    case 'PostToolUse': return 'working';
    case 'PostInvocation': return 'composing';
    case 'Stop': {
      const reason = String(envelope.terminationReason ?? '').trim().toUpperCase().replace(/^CASCADE_TERMINATION_REASON_/, '');
      if (ERROR_HOOK_REASONS.has(reason) || /(?:^|_)(?:ERROR|FAILED|FAILURE|TIMEOUT|CRASHED)(?:$|_)/.test(reason)) return 'error';
      if (envelope.fullyIdle || TERMINAL_HOOK_REASONS.has(reason)) return 'idle';
      if (envelope.continuationActive) return 'working';
      return envelope.fullyIdle === false ? 'breathing' : 'idle';
    }
  }
}
