import { basename } from 'node:path';

export const MAX_EXPORT_TRANSCRIPT_BYTES = 32 * 1024 * 1024;
const VALID_CONV_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,127}$/;
const INTERRUPTED_STREAM_RE = /^Error: The stream was interrupted/i;
const ADDITIONAL_META_RE = /<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi;
const USER_REQUEST_RE = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i;

export interface RawToolCall {
  id?: string;
  toolCallId?: string;
  tool_call_id?: string;
  name?: string;
  args?: Record<string, unknown> | string;
}

export interface RawTranscriptStep {
  step_index?: number;
  type?: string;
  status?: string;
  created_at?: string;
  content?: string;
  thinking?: unknown;
  thought?: unknown;
  thoughts?: unknown;
  tool_calls?: RawToolCall[];
  tool_name?: string;
  tool_args?: unknown;
  tool_output?: string;
  error?: unknown;
  truncated_fields?: string[];
  model?: string;
  input_tokens?: number;
  cache_read_tokens?: number;
  output_tokens?: number;
  [key: string]: unknown;
}

export function isValidConversationId(id: string): boolean {
  return VALID_CONV_ID_RE.test(id.trim());
}

export function unwrapUserRequestContent(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const stripped = raw.replace(ADDITIONAL_META_RE, '').trim();
  if (!stripped) return '';
  const m = stripped.match(USER_REQUEST_RE);
  return (m ? m[1]! : stripped).replace(ADDITIONAL_META_RE, '').trim();
}

export function isInterruptedStreamInput(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (INTERRUPTED_STREAM_RE.test(trimmed)) return true;
  return INTERRUPTED_STREAM_RE.test(unwrapUserRequestContent(trimmed));
}

function normalizeArgValue(value: unknown): unknown {
  if (typeof value === 'string' && value.startsWith('"') && value.endsWith('"')) {
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }
  return value;
}

export function formatToolCallDetail(call: RawToolCall): { name: string; summary: string; searchText: string } {
  const name = String(call.name || 'tool').trim() || 'tool';
  const normalizedArgs: Record<string, unknown> = {};
  let rawArgsText = '';
  let sourceArgs: unknown = call.args;
  if (typeof sourceArgs === 'string') {
    const trimmed = sourceArgs.trim();
    if (trimmed) {
      try {
        sourceArgs = JSON.parse(trimmed);
      } catch {
        rawArgsText = trimmed;
      }
    }
  }
  if (sourceArgs && typeof sourceArgs === 'object' && !Array.isArray(sourceArgs)) {
    for (const [k, v] of Object.entries(sourceArgs as Record<string, unknown>)) {
      normalizedArgs[k] = normalizeArgValue(v);
    }
  }
  const pathVal = normalizedArgs.Path ?? normalizedArgs.AbsolutePath ?? normalizedArgs.DirectoryPath ?? normalizedArgs.TargetFile ?? '';
  const cmdVal = normalizedArgs.CommandLine ?? normalizedArgs.command ?? '';
  const queryVal = normalizedArgs.query ?? normalizedArgs.Query ?? normalizedArgs.Pattern ?? normalizedArgs.focus ?? '';
  const preferred = cmdVal || pathVal || queryVal || rawArgsText;
  const serializedArgs = Object.keys(normalizedArgs).length ? JSON.stringify(normalizedArgs) : rawArgsText;
  const summary = preferred
    ? String(preferred).replace(/\s+/g, ' ').trim().slice(0, 180)
    : serializedArgs
      ? serializedArgs.slice(0, 180)
      : basename(name);
  const searchText = `${name} ${serializedArgs}`.trim();
  return { name, summary, searchText };
}

export function extractPlannerToolCalls(step: RawTranscriptStep): Array<{ name: string; summary: string; searchText: string }> {
  const out: Array<{ name: string; summary: string; searchText: string }> = [];
  if (Array.isArray(step.tool_calls) && step.tool_calls.length > 0) {
    for (const call of step.tool_calls) {
      if (call && typeof call === 'object') out.push(formatToolCallDetail(call));
    }
  } else if (step.tool_name) {
    const argsObj = step.tool_args && typeof step.tool_args === 'object' ? (step.tool_args as Record<string, unknown>) : undefined;
    out.push(formatToolCallDetail({ name: step.tool_name, args: argsObj }));
  }
  return out;
}

export function extractStepThinking(step: RawTranscriptStep): string {
  const parts: string[] = [];
  for (const field of [step.thinking, step.thought, step.thoughts]) {
    if (typeof field === 'string' && field.trim()) {
      parts.push(field.trim());
    } else if (Array.isArray(field)) {
      for (const item of field) {
        if (typeof item === 'string' && item.trim()) parts.push(item.trim());
        else if (item && typeof item === 'object' && typeof (item as { text?: unknown }).text === 'string') {
          const txt = String((item as { text: string }).text).trim();
          if (txt) parts.push(txt);
        }
      }
    }
  }
  return parts.join('\n\n');
}

export function extractStepErrorText(step: RawTranscriptStep): string {
  if (typeof step.error === 'string' && step.error.trim()) return step.error.trim();
  if (step.error && typeof step.error === 'object') {
    const msg = (step.error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
    try { return JSON.stringify(step.error); } catch { /* ignore */ }
  }
  if (typeof step.content === 'string' && step.content.trim()) return step.content.trim();
  return '';
}

export function parseTranscriptLines(text: string): RawTranscriptStep[] {
  const steps: RawTranscriptStep[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith('{')) continue;
    try {
      const parsed = JSON.parse(trimmed) as RawTranscriptStep;
      if (parsed && typeof parsed === 'object') steps.push(parsed);
    } catch {
      // Skip partial/corrupted JSONL lines
    }
  }
  return steps;
}

export function resolveActiveTranscriptSteps(steps: ReadonlyArray<RawTranscriptStep>): RawTranscriptStep[] {
  const stack: RawTranscriptStep[] = [];
  for (const step of steps) {
    const idx = typeof step.step_index === 'number' && Number.isFinite(step.step_index) ? step.step_index : null;
    if (idx !== null) {
      while (stack.length > 0) {
        const topIdx = stack[stack.length - 1]!.step_index;
        if (typeof topIdx === 'number' && topIdx >= idx) stack.pop();
        else break;
      }
    }
    stack.push(step);
  }
  return stack;
}

export function hydrateTruncatedSteps(
  compactSteps: ReadonlyArray<RawTranscriptStep>,
  readFullText: () => string,
): RawTranscriptStep[] {
  const needsHydration = compactSteps.some(
    (s) => (Array.isArray(s.truncated_fields) && s.truncated_fields.length > 0)
      || (typeof s.content === 'string' && s.content.includes('...[truncated')),
  );
  if (!needsHydration) return [...compactSteps];
  const fullRaw = readFullText();
  if (!fullRaw) return [...compactSteps];
  const fullSteps = resolveActiveTranscriptSteps(parseTranscriptLines(fullRaw));
  const fullByIdx = new Map<number, RawTranscriptStep>();
  for (const fs of fullSteps) {
    if (typeof fs.step_index === 'number') fullByIdx.set(fs.step_index, fs);
  }
  return compactSteps.map((step) => {
    if (typeof step.step_index === 'number' && fullByIdx.has(step.step_index)) {
      const full = fullByIdx.get(step.step_index)!;
      if (full.type === step.type) return { ...step, ...full };
    }
    return step;
  });
}
