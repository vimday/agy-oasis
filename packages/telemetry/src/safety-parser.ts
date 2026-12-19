import type { DataSourceKind } from '@agy-oasis/protocol';

const MAX_LINE_BYTES = 16 * 1024;
const MAX_EVENTS = 4096;
const NEARBY_MS = 10_000;
const INVOCATION_MS = 120_000;

const HEADER_RE =
  /^(?:ERROR: logging before google\.Init: )?[IWEF](\d{2})(\d{2}) (\d{2}):(\d{2}):(\d{2})\.(\d{3})\d*\s+(?:(\d+)\s+)?\S+\.go:\d+\] (.*)$/;
const MONITOR_LINE_RE =
  /^(?:LLM Monitor (sir_flash_lite|severe_internal_risks_agy): (.*)|Monitor (sir_flash_lite|severe_internal_risks_agy)(?: |: )(.*))$/;
const TOOL_FINISH_RE =
  /^Monitor agy_tool_safety FINISHED: triggered=true, reason=("(?:[^"\\]|\\.)*"|[^,]+)(?:,|$)/;
const RATE_LIMIT_RE = /\bRESOURCE_EXHAUSTED\b|\b(?:code|status(?: code)?|http)[\s:=]+429\b|^429(?:\s|$)/i;
const GENERIC_RATE_LIMIT_RE =
  /^(?:(?:LLM (?:call|request) failed: |error: )?(?:rpc error: )?(?:code\s*[:=]?\s*|(?:http|status(?: code)?)[\s:=]+))?(?:RESOURCE_EXHAUSTED\b|429\b)/i;

export interface ParsedSafetyLogEvent {
  at: number;
  sequence: number;
  thread: string | undefined;
  source: DataSourceKind;
  kind: 'trigger' | 'stage2' | 'stage3' | 'skipped' | 'parentFailed';
  reason?: string;
  tool?: string;
  length?: number | null;
  rateLimited?: boolean;
  claimed?: boolean;
  escalated?: boolean;
  paired?: boolean;
  parentFailed?: boolean;
  trigger?: ParsedSafetyLogEvent | null;
}

export interface ThreadState {
  monitor: string;
  at: number;
  sequence: number;
  pending?: { at: number; sequence: number; length: number; ambiguous: boolean };
  call?: ParsedSafetyLogEvent;
  overlapping?: boolean;
}

export interface LogFileIndex {
  ino: number;
  birthtimeMs: number;
  mtimeMs: number;
  ctimeMs: number;
  size: number;
  offset: number;
  source: DataSourceKind;
  boundary: Buffer;
  partial: Buffer;
  discardLine: boolean;
  reference: number;
  sequence: number;
  states: Map<string, ThreadState>;
  events: ParsedSafetyLogEvent[];
  first: number;
}

function parseGlogTimestamp(parts: RegExpExecArray, reference: number): number {
  const [month, day, hour, minute, second, millis] = parts.slice(1, 7).map(Number);
  const year = new Date(reference).getFullYear();
  let best = NaN;
  for (const yr of [year, year - 1, year + 1]) {
    const d = new Date(yr, month - 1, day, hour, minute, second, millis);
    if (d.getMonth() !== month - 1 || d.getDate() !== day || hour > 23 || minute > 59 || second > 59) continue;
    if (!Number.isFinite(best) || Math.abs(+d - reference) < Math.abs(best - reference)) best = +d;
  }
  return best;
}

function parseToolReason(raw: string): { reason: string; tool?: string } {
  let value = raw.trim();
  if (value.startsWith('"')) {
    try { value = JSON.parse(value) as string; } catch { value = value.slice(1, -1); }
  }
  value = value.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 160);
  const m = /^unsupported_tool:\s*(.+)$/.exec(value);
  return m ? { reason: 'unsupported_tool', tool: m[1] } : { reason: value };
}

function isRecent(entry: { at: number; sequence: number } | undefined, at: number, seq: number, maxMs: number, maxLines: number): boolean {
  return Boolean(entry && Math.abs(at - entry.at) <= maxMs && seq - entry.sequence <= maxLines);
}

function pushEvent(index: LogFileIndex, event: ParsedSafetyLogEvent): ParsedSafetyLogEvent {
  index.events.push(event);
  if (index.events.length - index.first > MAX_EVENTS) {
    index.first++;
    if (index.first >= 256) {
      index.events = index.events.slice(index.first);
      index.first = 0;
    }
  }
  return event;
}

function findUniquelyNearby(
  index: LogFileIndex,
  kind: ParsedSafetyLogEvent['kind'],
  at: number,
  seq: number,
  thread: string | undefined,
  predicate: (e: ParsedSafetyLogEvent) => boolean,
): ParsedSafetyLogEvent | null {
  const candidates: ParsedSafetyLogEvent[] = [];
  for (let i = index.events.length - 1; i >= index.first; i--) {
    const e = index.events[i];
    if (seq - e.sequence > 32) break;
    if (e.kind === kind && isRecent(e, at, seq, NEARBY_MS, 32) && predicate(e)) candidates.push(e);
  }
  const sameThread = thread ? candidates.filter((e) => e.thread === thread) : [];
  const matches = sameThread.length ? sameThread : candidates.filter((e) => !thread || !e.thread);
  return matches.length === 1 ? matches[0] : null;
}

export function parseSafetyLine(index: LogFileIndex, line: string): void {
  const seq = ++index.sequence;
  const header = HEADER_RE.exec(line);
  if (!header) return;
  const at = parseGlogTimestamp(header, index.reference);
  if (!Number.isFinite(at)) return;
  index.reference = at;
  const thread = header[7];
  const message = header[8];

  for (const [k, st] of index.states) {
    if (!isRecent(st, at, seq, INVOCATION_MS, 512)) index.states.delete(k);
  }

  const finish = TOOL_FINISH_RE.exec(message);
  if (finish) {
    if (thread) index.states.delete(thread);
    pushEvent(index, { at, sequence: seq, thread, source: index.source, kind: 'trigger', ...parseToolReason(finish[1]) });
    return;
  }

  const monMatch = MONITOR_LINE_RE.exec(message);
  if (!monMatch) {
    if (thread && GENERIC_RATE_LIMIT_RE.test(message)) {
      const st = index.states.get(thread);
      if (st?.call && RATE_LIMIT_RE.test(message)) st.call.rateLimited = true;
    } else if (thread) {
      const st = index.states.get(thread);
      if (st) delete st.call;
    }
    return;
  }

  const monitor = monMatch[1] || monMatch[3];
  const action = monMatch[2] ?? monMatch[4];
  const stage: 'stage2' | 'stage3' = monitor === 'sir_flash_lite' ? 'stage2' : 'stage3';
  const key = thread || monitor;
  const existing = index.states.get(key);
  const state: ThreadState = existing?.monitor === monitor ? existing : { monitor, at, sequence: seq };

  if (action === 'SKIPPED' && stage === 'stage3') {
    pushEvent(index, { at, sequence: seq, thread, source: index.source, kind: 'skipped' });
    return;
  }
  if (stage === 'stage3' && action === 'parent sir_flash_lite failed, running it anyway') {
    const call = findUniquelyNearby(index, 'stage3', at, seq, thread, (e) => !e.parentFailed);
    if (call && call.at === at) call.parentFailed = true;
    pushEvent(index, { at, sequence: seq, thread, source: index.source, kind: 'parentFailed', paired: Boolean(call && call.at === at) });
    return;
  }

  const lenMatch = /^Trajectory formatted, length: (\d+)$/.exec(action);
  if (lenMatch) {
    const pending = isRecent(state.pending, at, seq, NEARBY_MS, 32);
    state.pending = { at, sequence: seq, length: Number(lenMatch[1]), ambiguous: !thread && pending };
    if (!thread && state.call) state.overlapping = true;
    delete state.call;
  } else if (/^Calling LLM \(model: [^)]+\)$/.test(action)) {
    const pending = state.pending;
    const paired = Boolean(pending && isRecent(pending, at, seq, NEARBY_MS, 32) && !pending.ambiguous && Number.isSafeInteger(pending.length));
    delete state.pending;
    if (!thread && state.call) state.overlapping = true;
    const parent = stage === 'stage3' ? findUniquelyNearby(index, 'stage2', at, seq, thread, (e) => !e.escalated) : null;
    const parentFailure = stage === 'stage3' ? findUniquelyNearby(index, 'parentFailed', at, seq, thread, (e) => !e.paired) : null;
    if (parent) parent.escalated = true;
    if (parentFailure) parentFailure.paired = true;
    const trigger = parent?.trigger || findUniquelyNearby(index, 'trigger', at, seq, thread, (e) => !e.claimed);
    if (trigger) trigger.claimed = true;
    state.call = pushEvent(index, {
      at, sequence: seq, thread, source: index.source, kind: stage,
      length: paired && pending ? pending.length : null,
      rateLimited: false, trigger, parentFailed: Boolean(parentFailure || parent?.rateLimited),
    });
  } else if (RATE_LIMIT_RE.test(action)) {
    let call = !state.overlapping ? state.call : null;
    if (!call && !state.overlapping && !existing) {
      const cands = [...index.states.values()].filter((c) => c.monitor === monitor && c.call && !c.overlapping);
      if (cands.length === 1) call = cands[0].call;
    }
    if (call) call.rateLimited = true;
    if (action.startsWith('FINISHED:')) index.states.delete(key);
    return;
  } else if (/^(?:Evaluation complete\.|FINISHED:)/.test(action)) {
    index.states.delete(key);
    return;
  } else if (!existing || existing.monitor !== monitor) {
    return;
  }
  state.at = at;
  state.sequence = seq;
  index.states.set(key, state);
}

export function consumeSafetyChunk(index: LogFileIndex, bytes: Buffer): void {
  let start = 0;
  while (start < bytes.length) {
    const nl = bytes.indexOf(10, start);
    const end = nl === -1 ? bytes.length : nl;
    const seg = bytes.subarray(start, end);
    if (!index.discardLine && index.partial.length + seg.length <= MAX_LINE_BYTES) {
      if (nl === -1) index.partial = Buffer.concat([index.partial, seg]);
      else parseSafetyLine(index, (index.partial.length ? Buffer.concat([index.partial, seg]) : seg).toString('utf8').replace(/\r$/, ''));
    } else {
      index.discardLine = true;
      index.sequence++;
      index.states.clear();
    }
    if (nl === -1) break;
    index.partial = Buffer.alloc(0);
    index.discardLine = false;
    start = end + 1;
  }
}
