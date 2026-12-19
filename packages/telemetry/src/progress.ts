import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { OverviewStep, OverviewSubagent, OverviewTaskState, ProgressOrbMode } from '@agy-oasis/protocol';
import type { DecodedConversationDb } from './ro-sqlite.js';
import type { TranscriptStepRecord } from './transcript.js';

export const STREAM_SILENT_WARN_MS = 90_000;

export interface RetryReasonSummary {
  code: 'stream-stall' | 'eof' | 'timeout' | 'rate-limit' | 'unavailable' | 'region' | 'connection' | 'other';
  zh: string;
  en: string;
}

export function isStreamStallError(raw = ''): boolean {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return false;
  return /stream\s+idle\s+timeout|stream\s+reading\s+error\b.*(?:unexpected\s+eof|context\s+deadline\s+exceeded|idle\s+timeout)/i.test(
    text,
  );
}

export function classifyRetryReason(raw = ''): RetryReasonSummary | null {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  if (isStreamStallError(text)) {
    return { code: 'stream-stall', zh: '流式断流超时 (EOF/Idle)', en: 'Stream stall timeout (EOF/Idle)' };
  }
  if (/unexpected\s+eof|\beof\b|connection\s+reset|broken\s+pipe/i.test(text)) {
    return { code: 'eof', zh: '网络连接中断 (EOF)', en: 'Connection dropped (EOF)' };
  }
  if (/context\s+deadline\s+exceeded|timeout|timed\s*out/i.test(text)) {
    return { code: 'timeout', zh: '请求超时', en: 'Request timeout' };
  }
  if (/\b429\b|resource_exhausted|rate\s*limit|too\s+many\s+requests|quota/i.test(text)) {
    return { code: 'rate-limit', zh: '限流或配额不足 (429)', en: 'Rate limited or quota (429)' };
  }
  if (/\b503\b|\b502\b|\b504\b|unavailable|overloaded|capacity|high\s+demand/i.test(text)) {
    return { code: 'unavailable', zh: '上游服务繁忙 (503)', en: 'Upstream busy (503)' };
  }
  if (/\b403\b|region|location|country|not\s+available\s+in\s+your|unsupported/i.test(text)) {
    return { code: 'region', zh: '地区或权限受限', en: 'Region or access restricted' };
  }
  if (/econnrefused|proxy|tls|handshake|dns|no\s+such\s+host|network/i.test(text)) {
    return { code: 'connection', zh: '代理或网络连接异常', en: 'Proxy or network error' };
  }
  const compact = text.slice(0, 60);
  return { code: 'other', zh: compact, en: compact };
}

/** Parses Markdown `- [ ]` / `- [/]` / `- [x]` leaf tasks from `task.md`. */
export function parseChecklist(markdown: string): OverviewStep[] {
  const lines = String(markdown || '').split('\n');
  const matches: { depth: number; title: string; status: OverviewStep['status'] }[] = [];
  for (const line of lines) {
    const m = line.match(/^(\s*)[-*+]\s+\[([ xX/\-])\]\s+(.+)/);
    if (!m) continue;
    const status: OverviewStep['status'] = /x/i.test(m[2])
      ? 'done'
      : /[/\-]/.test(m[2])
        ? 'in_progress'
        : 'pending';
    matches.push({ depth: m[1].length, status, title: m[3].replace(/\*\*|`/g, '').trim() });
  }
  return matches
    .filter((task, index) => !matches[index + 1] || matches[index + 1].depth <= task.depth)
    .map(({ title, status }) => ({ title, status }));
}

const VALID_STEP_STATUSES = new Set<OverviewStep['status']>(['pending', 'in_progress', 'done', 'skipped', 'failed']);

export function parseUpdateSteps(
  steps: readonly TranscriptStepRecord[],
  database: DecodedConversationDb | null = null,
): { tasks: OverviewStep[]; updatedAtMs: number | null; stepIndex: number | null } {
  let latestTasks: OverviewStep[] = [];
  let updatedAtMs: number | null = null;
  let stepIndex: number | null = null;

  for (const step of steps) {
    if (!step || (step.type && step.type !== 'PLANNER_RESPONSE')) continue;
    const calls = Array.isArray(step.tool_calls) ? step.tool_calls : [];
    for (const call of calls) {
      const name = typeof call?.name === 'string' ? call.name : '';
      if (name !== 'update_steps' && !/(?:^|[:.])update_steps$/.test(name)) continue;
      const rawSteps = call?.args?.steps;
      let parsed: unknown = null;
      if (Array.isArray(rawSteps)) parsed = rawSteps;
      else if (typeof rawSteps === 'string') {
        try {
          parsed = JSON.parse(rawSteps);
        } catch { continue; }
      }
      if (!Array.isArray(parsed)) continue;
      const items: OverviewStep[] = [];
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const title = String(rec.title || '').trim();
        if (!title) continue;
        const rawStatus = String(rec.status || 'pending').trim().toLowerCase() as OverviewStep['status'];
        const status: OverviewStep['status'] = VALID_STEP_STATUSES.has(rawStatus) ? rawStatus : 'pending';
        items.push({ title, status });
      }
      if (!items.length) continue;
      const idx = typeof step.step_index === 'number' ? step.step_index : null;
      const timing = idx != null ? database?.times.get(idx) : undefined;
      const parsedCreated = typeof step.created_at === 'string' ? Date.parse(step.created_at) : NaN;
      const ts = timing?.completedMs ?? timing?.createdMs ?? (Number.isFinite(parsedCreated) ? parsedCreated : 0);
      latestTasks = items;
      updatedAtMs = Number.isFinite(ts) && ts > 0 ? ts : null;
      stepIndex = idx;
    }
  }
  return { tasks: latestTasks, updatedAtMs, stepIndex };
}

export function parseUpdateFocus(steps: readonly TranscriptStepRecord[], minStepIndex = 0): string {
  let latestFocus = '';
  for (const step of steps) {
    if (!step || (step.type && step.type !== 'PLANNER_RESPONSE')) continue;
    if (typeof step.step_index === 'number' && step.step_index < minStepIndex) continue;
    const calls = Array.isArray(step.tool_calls) ? step.tool_calls : [];
    for (const call of calls) {
      const name = typeof call?.name === 'string' ? call.name : '';
      if (name !== 'update_focus' && !/(?:^|[:.])update_focus$/.test(name)) continue;
      let rawFocus = call?.args?.focus;
      if (typeof rawFocus === 'string' && rawFocus.startsWith('"') && rawFocus.endsWith('"')) {
        try {
          const decoded = JSON.parse(rawFocus);
          if (typeof decoded === 'string') rawFocus = decoded;
        } catch { /* keep raw */ }
      }
      const focus = typeof rawFocus === 'string' ? rawFocus.trim() : '';
      if (focus) latestFocus = focus;
    }
  }
  return latestFocus;
}

export interface LiveExecutionState {
  conversationId: string;
  status: number; // 0 unspecified, 1 idle, 2 running, 3 canceling, 4 waiting
  terminationReason?: number;
  turnStartStepIndex?: number;
  userTurnStartStepIndex?: number;
  isSystemTurn?: boolean;
  notFullyIdle?: boolean;
  activeSubagents?: { title?: string }[];
  live?: {
    waiting?: boolean;
    activeToolName?: string;
    toolName?: string;
    lastCase?: string;
    lastStatus?: number;
    hasResponse?: boolean;
    hasThinking?: boolean;
    toolCallCount?: number;
    errorText?: string;
    genError?: string;
  };
}

export interface TurnProgressRef {
  stepIndexStart: number;
  status: 'running' | 'canceling' | 'complete' | 'stopped' | 'error';
  completedAtMs?: number | null;
}

export function resolveTurnExecution<T extends TurnProgressRef>(
  turn: T,
  execution: LiveExecutionState | null | undefined,
  conversationId: string,
  steps: readonly TranscriptStepRecord[] | null = null,
): T {
  if (!execution || execution.conversationId !== conversationId) return turn;
  const hasActiveChildren = Boolean(
    (execution.activeSubagents && execution.activeSubagents.length > 0) || execution.notFullyIdle === true,
  );
  const startIdx = execution.turnStartStepIndex;
  const matchesTurn =
    typeof startIdx === 'number' &&
    Number.isInteger(startIdx) &&
    startIdx >= turn.stepIndexStart &&
    (startIdx === turn.stepIndexStart ||
      execution.userTurnStartStepIndex === turn.stepIndexStart ||
      execution.isSystemTurn === true ||
      Boolean(steps?.some((s) => s.step_index === startIdx && s.type !== 'USER_INPUT')));

  if (!matchesTurn) {
    const covers = typeof startIdx !== 'number' || startIdx >= turn.stepIndexStart;
    if (covers && (execution.status === 1 || execution.status === 0) && !hasActiveChildren && !execution.live?.waiting && (turn.status === 'running' || turn.status === 'canceling')) {
      return { ...turn, status: 'stopped' };
    }
    return turn;
  }

  let status: T['status'] | undefined;
  if (execution.status === 2 || execution.status === 4) status = 'running';
  else if (execution.status === 3) status = 'canceling';
  else if (execution.status === 1) {
    const reason = execution.terminationReason;
    if (reason === 2) status = 'stopped';
    else if (reason != null && [1, 3, 6, 11].includes(reason)) status = 'error';
    else if (hasActiveChildren) status = 'running';
    else if (reason != null && [4, 8, 10].includes(reason)) status = 'complete';
    else status = turn.status === 'running' || turn.status === 'canceling' ? 'stopped' : turn.status;
  } else if (execution.status === 0 && !hasActiveChildren && !execution.live?.waiting && (turn.status === 'running' || turn.status === 'canceling')) {
    status = 'stopped';
  }
  if (!status) return turn;
  return { ...turn, status, ...(status === 'running' || status === 'canceling' ? { completedAtMs: null } : {}) };
}

/**
 * Maps current agent activity/tool/hook phase into the 5 kinematic ProgressOrb modes
 * (`solving`, `searching`, `working`, `composing`, `connecting`) plus `breathing`/`done`/`error`/`idle`.
 */
export function resolveProgressOrbMode(input: {
  isRunning?: boolean;
  isWaitingUser?: boolean;
  hasError?: boolean;
  isComplete?: boolean;
  phase?: 'thinking' | 'streaming' | 'tool' | 'waiting' | 'retrying' | 'subagent' | 'background' | '';
  toolName?: string | null;
}): ProgressOrbMode {
  if (input.hasError) return 'error';
  if (input.isWaitingUser || input.phase === 'waiting') return 'breathing';
  if (!input.isRunning) return input.isComplete ? 'done' : 'idle';

  if (input.phase === 'retrying' || input.phase === 'subagent' || input.phase === 'background') {
    return 'connecting';
  }
  const tool = String(input.toolName || '').toLowerCase();
  if (tool) {
    if (/(?:search|grep|find|glob|read|list|outline|browser|fetch|web|lookup)/.test(tool)) return 'searching';
    if (/(?:write|edit|patch|replace|create|format|compose)/.test(tool)) return 'composing';
    if (/(?:swarm|subagent|mcp|ssh|http|connect|remote|sync|usage|api)/.test(tool)) return 'connecting';
    return 'working';
  }
  if (input.phase === 'streaming') return 'composing';
  if (input.phase === 'thinking') return 'solving';
  return 'solving';
}

export function synthesizeOverviewTaskState(params: {
  appDataDir: string;
  conversationId: string;
  steps?: readonly TranscriptStepRecord[];
  database?: DecodedConversationDb | null;
  execution?: LiveExecutionState | null;
  isRunning?: boolean;
  isWaitingUser?: boolean;
  hasError?: boolean;
  liveToolName?: string | null;
  subagents?: OverviewSubagent[];
  unreadCount?: number;
}): OverviewTaskState {
  const steps = params.steps ?? [];
  const database = params.database ?? null;
  let mdTasks: OverviewStep[] = [];
  let mdMtimeMs = 0;
  try {
    const taskPath = join(params.appDataDir, 'brain', params.conversationId, 'task.md');
    mdMtimeMs = statSync(taskPath).mtimeMs;
    mdTasks = parseChecklist(readFileSync(taskPath, 'utf8'));
  } catch { /* task.md optional */ }

  const native = parseUpdateSteps(steps, database);
  const chosenSteps =
    native.tasks.length > 0 && (mdTasks.length === 0 || (native.updatedAtMs ?? 0) >= mdMtimeMs)
      ? native.tasks
      : mdTasks;
  const focusText = parseUpdateFocus(steps);

  const toolCounts: Record<string, number> = {};
  let retryCount = 0;
  for (const step of steps) {
    if (step.type === 'ERROR_MESSAGE') retryCount++;
    for (const call of step.tool_calls ?? []) {
      const name = typeof call?.name === 'string' ? call.name.trim() : '';
      if (name) toolCounts[name] = (toolCounts[name] ?? 0) + 1;
    }
  }
  for (const g of database?.generations ?? []) {
    retryCount += g.retries;
  }

  const live = params.execution?.live;
  const activeTool = params.liveToolName ?? live?.activeToolName ?? live?.toolName ?? null;
  const phase = live?.waiting
    ? 'waiting'
    : activeTool
      ? 'tool'
      : live?.lastCase === 'plannerResponse' && live.hasResponse
        ? 'streaming'
        : live?.lastCase === 'errorMessage' || live?.genError
          ? 'retrying'
          : params.isRunning
            ? 'thinking'
            : '';

  const orbMode = resolveProgressOrbMode({
    isRunning: params.isRunning ?? (params.execution?.status === 2 || params.execution?.status === 4),
    isWaitingUser: params.isWaitingUser ?? Boolean(live?.waiting),
    hasError: params.hasError,
    isComplete: chosenSteps.length > 0 && chosenSteps.every((s) => s.status === 'done' || s.status === 'skipped'),
    phase,
    toolName: activeTool,
  });

  return {
    conversationId: params.conversationId,
    orbMode,
    focusText,
    steps: chosenSteps,
    toolCounts,
    subagents: params.subagents ?? [],
    retryCount,
    unreadCount: params.unreadCount ?? 0,
  };
}
