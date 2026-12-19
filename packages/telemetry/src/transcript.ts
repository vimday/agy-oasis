import { closeSync, constants as fsConstants, fstatSync, openSync, readSync } from 'node:fs';
import { basename, dirname } from 'node:path';

export interface TranscriptToolCall {
  id?: string;
  name?: string;
  args?: Record<string, unknown>;
}

export interface TranscriptStepRecord {
  step_index?: number;
  type?: string;
  source?: string;
  content?: string;
  created_at?: string;
  model?: string;
  input_tokens?: number;
  cache_read_tokens?: number;
  cache_tokens?: number;
  output_tokens?: number;
  tool_calls?: TranscriptToolCall[];
  [key: string]: unknown;
}

export interface TranscriptConversationMetrics {
  conversationId: string;
  contextUsedTokens: number;
  cacheReadTokens: number;
  lastOutputTokens: number;
  totalOutputTokens: number;
  stepCount: number;
  latestStepKey: string | null;
  latestRawInputTokens: number;
  latestRawCacheTokens: number;
  latestRawOutputTokens: number;
}

export interface IncrementalReadResult {
  displayMetrics: TranscriptConversationMetrics | null;
  isPrimaryConversation: boolean;
  rawHookStepKey: string | null;
  rawHookInputTokens: number;
  rawHookCacheTokens: number;
  rawHookOutputTokens: number;
  activeSteps: TranscriptStepRecord[];
  bytesRead: number;
  offset: number;
}

const HEADER_PROBE_BYTES = 512;
const MAX_LINE_BYTES = 8 * 1024 * 1024;
const VALID_CONV_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;

export function isValidConversationId(id: unknown): id is string {
  return typeof id === 'string' && VALID_CONV_ID_RE.test(id);
}

function isStepIndex(index: unknown): index is number {
  return typeof index === 'number' && Number.isInteger(index) && index >= 0;
}

/**
 * Monotonic-stack transcript branch resolver.
 * A reused `step_index` replaces the entire suffix of the previous branch cleanly in O(N).
 */
export function resolveActiveTranscriptSteps<T extends TranscriptStepRecord = TranscriptStepRecord>(
  records: Iterable<TranscriptStepRecord>,
  projectStep?: (step: TranscriptStepRecord, previous: T | undefined) => T,
): T[] {
  const steps: T[] = [];
  let lastIndexed = -1;
  for (const step of records) {
    if (!step || typeof step !== 'object') continue;
    const index = step.step_index;
    if (isStepIndex(index)) {
      while (lastIndexed >= 0 && (steps[lastIndexed].step_index as number) >= index) {
        steps.length = lastIndexed;
        do { lastIndexed--; } while (lastIndexed >= 0 && !isStepIndex(steps[lastIndexed].step_index));
      }
      lastIndexed = steps.length;
    }
    const prev = steps.length > 0 ? steps[steps.length - 1] : undefined;
    steps.push(projectStep ? projectStep(step, prev) : (step as T));
  }
  return steps;
}

/**
 * 384-512B header classifier isolating primary human conversations from subagents.
 * Inspects strictly the JSON envelope header BEFORE `"content":` so subagent prompts
 * mentioning `"USER_EXPLICIT"` or `"USER_INPUT"` inside text can never spoof primary status.
 */
export function classifyPrimaryTranscriptHeader(headText: string): 'primary' | 'subagent' | 'pending' {
  const nl = headText.search(/[\r\n]/);
  const firstLine = nl >= 0 ? headText.slice(0, nl) : headText;
  if (!firstLine.trim()) return 'pending';
  const contentIdx = firstLine.indexOf('"content":');
  const headerMeta = contentIdx >= 0 ? firstLine.slice(0, contentIdx) : firstLine;
  if (
    headerMeta.includes('"source":"SYSTEM"') ||
    headerMeta.includes('"source": "SYSTEM"') ||
    headerMeta.includes('"source":"SYSTEM_SDK"') ||
    headerMeta.includes('"source": "SYSTEM_SDK"') ||
    headerMeta.includes('"source":"SUBAGENT"') ||
    headerMeta.includes('"source": "SUBAGENT"') ||
    headerMeta.includes('"type":"SYSTEM_MESSAGE"') ||
    headerMeta.includes('"type": "SYSTEM_MESSAGE"')
  ) return 'subagent';
  if (
    headerMeta.includes('"source":"USER_EXPLICIT"') ||
    headerMeta.includes('"source": "USER_EXPLICIT"') ||
    headerMeta.includes('"source":"USER_INPUT"') ||
    headerMeta.includes('"source": "USER_INPUT"') ||
    headerMeta.includes('"type":"USER_INPUT"') ||
    headerMeta.includes('"type": "USER_INPUT"')
  ) return 'primary';
  return 'pending';
}

export function isPrimaryUserTranscript(transcriptPath: string): boolean {
  let fd: number | undefined;
  try {
    fd = openSync(transcriptPath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
    const buf = Buffer.allocUnsafe(HEADER_PROBE_BYTES);
    const n = readSync(fd, buf, 0, HEADER_PROBE_BYTES, 0);
    if (n <= 0) return true;
    return classifyPrimaryTranscriptHeader(buf.toString('utf8', 0, n)) !== 'subagent';
  } catch {
    return false;
  } finally {
    if (fd !== undefined) { try { closeSync(fd); } catch { /* ignore */ } }
  }
}

function readTokenField(step: TranscriptStepRecord, ...keys: string[]): number {
  for (const key of keys) {
    const direct = step[key];
    if (typeof direct === 'number' && Number.isFinite(direct) && direct >= 0) return Math.floor(direct);
  }
  const usage = step.usage as Record<string, unknown> | undefined;
  if (usage && typeof usage === 'object') {
    for (const key of keys) {
      const val = usage[key];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return Math.floor(val);
    }
  }
  return 0;
}

interface TailedFileState {
  dev: bigint;
  ino: bigint;
  offset: number;
  size: number;
  mtimeMs: number;
  classification: 'primary' | 'subagent' | 'pending';
  rawRecords: TranscriptStepRecord[];
  activeSteps: TranscriptStepRecord[];
  metrics: TranscriptConversationMetrics | null;
}

function inferConversationId(transcriptPath: string): string {
  const logsDir = dirname(transcriptPath);
  const candidate = basename(dirname(dirname(logsDir)));
  return isValidConversationId(candidate) ? candidate : basename(logsDir);
}

function computeMetrics(cid: string, steps: readonly TranscriptStepRecord[]): TranscriptConversationMetrics | null {
  let latestPlanner: TranscriptStepRecord | null = null;
  let totalOutputTokens = 0;
  let plannerCount = 0;
  for (const step of steps) {
    if (step.type !== 'PLANNER_RESPONSE') continue;
    const inp = readTokenField(step, 'input_tokens', 'inputTokens', 'prompt_tokens');
    const cache = readTokenField(step, 'cache_read_tokens', 'cacheReadTokens', 'cache_tokens');
    const out = readTokenField(step, 'output_tokens', 'outputTokens', 'completion_tokens');
    totalOutputTokens += out;
    plannerCount++;
    if (inp > 0 || cache > 0 || out > 0 || isStepIndex(step.step_index)) latestPlanner = step;
  }
  if (!latestPlanner) return null;
  const inp = readTokenField(latestPlanner, 'input_tokens', 'inputTokens', 'prompt_tokens');
  const cache = readTokenField(latestPlanner, 'cache_read_tokens', 'cacheReadTokens', 'cache_tokens');
  const out = readTokenField(latestPlanner, 'output_tokens', 'outputTokens', 'completion_tokens');
  const stepIdx = isStepIndex(latestPlanner.step_index) ? latestPlanner.step_index : plannerCount;
  return {
    conversationId: cid, contextUsedTokens: inp + cache, cacheReadTokens: cache, lastOutputTokens: out,
    totalOutputTokens, stepCount: steps.length, latestStepKey: `${cid}#${stepIdx}`,
    latestRawInputTokens: inp, latestRawCacheTokens: cache, latestRawOutputTokens: out,
  };
}

/**
 * Incremental offset-based JSONL transcript reader with branch resolution
 * and strict subagent isolation (subagents never hijack primary display `ctx%` while
 * still reporting raw hook token attribution).
 */
export class IncrementalTranscriptReader {
  private readonly states = new Map<string, TailedFileState>();
  private readonly maxTrackedFiles: number;
  private lastPrimaryMetrics: TranscriptConversationMetrics | null = null;

  constructor(maxTrackedFiles = 64) {
    this.maxTrackedFiles = maxTrackedFiles;
  }

  clear(): void {
    this.states.clear();
    this.lastPrimaryMetrics = null;
  }

  getLastPrimaryMetrics(): TranscriptConversationMetrics | null {
    return this.lastPrimaryMetrics ? { ...this.lastPrimaryMetrics } : null;
  }

  readIncremental(transcriptPath: string, conversationId?: string): IncrementalReadResult {
    const cid = conversationId?.trim() || inferConversationId(transcriptPath);
    let fd: number | undefined;
    try {
      fd = openSync(transcriptPath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
      const st = fstatSync(fd, { bigint: true });
      if (!st.isFile()) return this.emptyResult(false);
      const fileSize = Number(st.size);
      let state = this.states.get(transcriptPath);
      if (!state || state.dev !== st.dev || state.ino !== st.ino || fileSize < state.offset) {
        state = {
          dev: st.dev, ino: st.ino, offset: 0, size: 0, mtimeMs: 0,
          classification: 'pending', rawRecords: [], activeSteps: [], metrics: null,
        };
        if (this.states.size >= this.maxTrackedFiles) {
          const oldest = this.states.keys().next().value;
          if (oldest !== undefined) this.states.delete(oldest);
        }
        this.states.set(transcriptPath, state);
      }

      if (state.classification === 'pending' && fileSize > 0) {
        const headBuf = Buffer.allocUnsafe(Math.min(HEADER_PROBE_BYTES, fileSize));
        const headRead = readSync(fd, headBuf, 0, headBuf.length, 0);
        if (headRead > 0) state.classification = classifyPrimaryTranscriptHeader(headBuf.toString('utf8', 0, headRead));
      }

      let bytesRead = 0;
      if (fileSize > state.offset) {
        const delta = fileSize - state.offset;
        const buf = Buffer.allocUnsafe(delta);
        let pos = 0;
        while (pos < delta) {
          const n = readSync(fd, buf, pos, delta - pos, state.offset + pos);
          if (n <= 0) break;
          pos += n;
        }
        bytesRead = pos;
        const chunk = buf.subarray(0, pos);
        const lastNl = chunk.lastIndexOf(0x0a);
        const committedLen = lastNl >= 0 ? lastNl + 1 : 0;
        if (committedLen > 0) {
          for (const line of chunk.subarray(0, committedLen).toString('utf8').split('\n')) {
            if (!line || line.length > MAX_LINE_BYTES) continue;
            try {
              const parsed = JSON.parse(line) as TranscriptStepRecord;
              if (parsed && typeof parsed === 'object') state.rawRecords.push(parsed);
            } catch { /* skip malformed */ }
          }
          state.offset += committedLen;
          state.activeSteps = resolveActiveTranscriptSteps(state.rawRecords);
          state.metrics = computeMetrics(cid, state.activeSteps);
        }
      }

      state.size = fileSize;
      state.mtimeMs = Number(st.mtimeMs);
      const isPrimary = state.classification !== 'subagent';
      const ownMetrics = state.metrics;
      if (isPrimary && ownMetrics) this.lastPrimaryMetrics = ownMetrics;

      return {
        displayMetrics: isPrimary ? ownMetrics : this.lastPrimaryMetrics,
        isPrimaryConversation: isPrimary,
        rawHookStepKey: ownMetrics?.latestStepKey ?? null,
        rawHookInputTokens: ownMetrics?.latestRawInputTokens ?? 0,
        rawHookCacheTokens: ownMetrics?.latestRawCacheTokens ?? 0,
        rawHookOutputTokens: ownMetrics?.latestRawOutputTokens ?? 0,
        activeSteps: state.activeSteps,
        bytesRead,
        offset: state.offset,
      };
    } catch {
      return this.emptyResult(false);
    } finally {
      if (fd !== undefined) { try { closeSync(fd); } catch { /* ignore */ } }
    }
  }

  private emptyResult(isPrimary: boolean): IncrementalReadResult {
    return {
      displayMetrics: this.lastPrimaryMetrics, isPrimaryConversation: isPrimary,
      rawHookStepKey: null, rawHookInputTokens: 0, rawHookCacheTokens: 0, rawHookOutputTokens: 0,
      activeSteps: [], bytesRead: 0, offset: 0,
    };
  }
}

export * from './transcript-tail.js';
