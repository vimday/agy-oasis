import { readdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import type { LlmMessage, LlmProviderConfig, LlmToolDefinition, UnifiedLlmClient } from '../ai-assist/llm-client.js';
import { atomicWriteFileSync, createCodedError, isInsideRoot, readFileNoFollowBounded } from '../shared/security.js';
import {
  DEFAULT_WORKER_PERMISSION_CEILING,
  clampWorkerPermission,
  type WorkerBackend,
  type WorkerPermission,
  type WorkerProbeResult,
  type WorkerRunRequest,
  type WorkerRunResult,
} from './types.js';

const MAX_TOOL_FILE_BYTES = 256 * 1024;
const DEFAULT_MAX_STEPS = 12;
const DEFAULT_COMPACT_CHAR_LIMIT = 48_000;

export interface CustomApiAgentOptions {
  id?: string;
  displayName?: string;
  llm: UnifiedLlmClient;
  provider: LlmProviderConfig;
  maxSteps?: number;
  compactCharLimit?: number;
}

function buildToolDefinitions(permission: WorkerPermission): LlmToolDefinition[] {
  const tools: LlmToolDefinition[] = [
    {
      name: 'read_file',
      description: 'Read a UTF-8 file inside the workspace root (bounded to 256 KiB).',
      parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
    },
    {
      name: 'list_dir',
      description: 'List directory entries inside the workspace root.',
      parameters: { type: 'object', properties: { path: { type: 'string' } } },
    },
  ];
  if (permission === 'workspace-write' || permission === 'workspace-exec' || permission === 'full-access') {
    tools.push({
      name: 'write_file',
      description: 'Write UTF-8 text atomically to a file inside the workspace root.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string' }, content: { type: 'string' } },
        required: ['path', 'content'],
      },
    });
  }
  return tools;
}

function resolveWorkspaceTarget(rootReal: string, relOrAbs: string, allowMissing = false): string {
  const candidate = isAbsolute(relOrAbs) ? resolve(relOrAbs) : resolve(rootReal, relOrAbs);
  if (!isInsideRoot(rootReal, candidate) && candidate !== rootReal) {
    throw createCodedError('WORKSPACE_ESCAPE', 'Tool path escapes workspace root');
  }
  if (allowMissing) {
    // Walk up to the nearest existing ancestor and verify its realpath stays inside rootReal
    let cur = candidate;
    while (cur !== rootReal) {
      try {
        const real = realpathSync(cur);
        if (!isInsideRoot(rootReal, real) && real !== rootReal) {
          throw createCodedError('WORKSPACE_ESCAPE', 'Resolved symlink escapes workspace root');
        }
        break;
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'ENOENT') {
          const parent = dirname(cur);
          if (parent === cur) break;
          cur = parent;
          continue;
        }
        throw err;
      }
    }
    return candidate;
  }
  const real = realpathSync(candidate);
  if (!isInsideRoot(rootReal, real) && real !== rootReal) {
    throw createCodedError('WORKSPACE_ESCAPE', 'Resolved symlink escapes workspace root');
  }
  return real;
}

export function compactAgentMessages(messages: LlmMessage[], charLimit = DEFAULT_COMPACT_CHAR_LIMIT): LlmMessage[] {
  const totalChars = messages.reduce((sum, m) => sum + m.content.length, 0);
  if (totalChars <= charLimit || messages.length <= 4) return messages;
  const headEnd = 2;
  let tailStart = Math.max(headEnd, messages.length - 4);
  while (tailStart > headEnd && messages[tailStart]?.role === 'tool') tailStart -= 1;
  if (tailStart > headEnd && messages[tailStart - 1]?.role === 'assistant' && messages[tailStart - 1]?.toolCalls?.length) {
    tailStart -= 1;
  }
  const middle = messages.slice(headEnd, tailStart);
  if (middle.length === 0) return messages;
  const head = messages.slice(0, headEnd);
  const tail = messages.slice(tailStart);
  const summary = `[Compacted ${middle.length} earlier messages: ${middle
    .map((m) => `${m.role}(${m.content.slice(0, 80).replace(/\s+/g, ' ')})`)
    .join('; ')
    .slice(0, 1200)}]`;
  return [...head, { role: 'user', content: summary }, ...tail];
}

export class CustomApiAgentBackend implements WorkerBackend {
  readonly id: string;
  readonly kind = 'custom-api' as const;
  readonly displayName: string;
  private readonly llm: UnifiedLlmClient;
  private readonly provider: LlmProviderConfig;
  private readonly maxSteps: number;
  private readonly compactCharLimit: number;

  constructor(options: CustomApiAgentOptions) {
    this.id = options.id ?? `api-${options.provider.id}`;
    this.displayName = options.displayName ?? `Custom API (${options.provider.model})`;
    this.llm = options.llm;
    this.provider = options.provider;
    this.maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
    this.compactCharLimit = options.compactCharLimit ?? DEFAULT_COMPACT_CHAR_LIMIT;
  }

  async probe(): Promise<WorkerProbeResult> {
    const ok = Boolean(this.provider.model);
    return { available: ok, version: this.provider.protocol, defaultModel: this.provider.model, models: ok ? [this.provider.model] : [] };
  }

  async run(request: WorkerRunRequest): Promise<WorkerRunResult> {
    if (!request.prompt.trim()) throw createCodedError('PROMPT_REQUIRED', 'Worker prompt is required');
    const startedAt = Date.now();
    const permission = clampWorkerPermission(request.permission, request.permissionCeiling ?? DEFAULT_WORKER_PERMISSION_CEILING);
    const rootReal = realpathSync(resolve(request.cwd));
    const tools = buildToolDefinitions(permission);
    const activeProvider: LlmProviderConfig = request.model
      ? { ...this.provider, model: request.model }
      : this.provider;

    let messages: LlmMessage[] = [
      { role: 'system', content: `You are a workspace-scoped coding agent. Workspace root: ${rootReal}. Permission level: ${permission}.` },
      { role: 'user', content: request.prompt },
    ];
    let totalIn = 0;
    let totalOut = 0;
    let finalText = '';

    for (let step = 0; step < this.maxSteps; step++) {
      messages = compactAgentMessages(messages, this.compactCharLimit);
      request.onProgress?.({ phase: 'thinking', message: `Step ${step + 1}/${this.maxSteps}`, tsMs: Date.now() });
      const res = await this.llm.complete(activeProvider, {
        messages,
        tools,
        timeoutMs: request.timeoutMs ?? 60_000,
        signal: request.signal,
      });
      totalIn += res.usage?.inputTokens ?? 0;
      totalOut += res.usage?.outputTokens ?? 0;
      finalText = res.text;

      if (!res.toolCalls.length) {
        return {
          ok: true,
          backendId: this.id,
          kind: this.kind,
          text: finalText.trim(),
          model: activeProvider.model,
          usage: { inputTokens: totalIn, outputTokens: totalOut },
          durationMs: Date.now() - startedAt,
        };
      }

      messages.push({ role: 'assistant', content: res.text, toolCalls: res.toolCalls });
      for (const tc of res.toolCalls) {
        request.onProgress?.({ phase: 'tool', toolName: tc.name, tsMs: Date.now() });
        const toolOutput = this.executeWorkspaceTool(rootReal, permission, tc.name, tc.arguments);
        messages.push({ role: 'tool', toolCallId: tc.id, content: toolOutput });
      }
    }

    return {
      ok: true,
      backendId: this.id,
      kind: this.kind,
      text: finalText.trim() || 'Reached maximum tool loop steps.',
      model: activeProvider.model,
      usage: { inputTokens: totalIn, outputTokens: totalOut },
      durationMs: Date.now() - startedAt,
    };
  }

  private executeWorkspaceTool(rootReal: string, permission: WorkerPermission, name: string, rawArgs: string): string {
    try {
      const args = JSON.parse(rawArgs || '{}') as Record<string, unknown>;
      if (name === 'read_file') {
        const target = resolveWorkspaceTarget(rootReal, String(args.path ?? ''));
        return readFileNoFollowBounded(target, MAX_TOOL_FILE_BYTES).toString('utf8');
      }
      if (name === 'list_dir') {
        const target = resolveWorkspaceTarget(rootReal, String(args.path ?? '.'));
        const entries = readdirSync(target, { withFileTypes: true }).slice(0, 200);
        return entries.map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join('\n');
      }
      if (name === 'write_file') {
        if (permission === 'read-only') return 'Error: write_file denied under read-only permission';
        const target = resolveWorkspaceTarget(rootReal, String(args.path ?? ''), true);
        const content = String(args.content ?? '');
        if (Buffer.byteLength(content, 'utf8') > MAX_TOOL_FILE_BYTES) {
          return 'Error: content exceeds 256 KiB tool limit';
        }
        atomicWriteFileSync(target, content, { mode: 0o644, dirMode: 0o755 });
        return `Wrote ${join('.', target.slice(rootReal.length))} (${content.length} chars)`;
      }
      return `Error: unknown tool ${name}`;
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
}
