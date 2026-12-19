import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createCodedError, readFileNoFollowBounded } from '../shared/security.js';
import {
  extractPlannerToolCalls,
  extractStepErrorText,
  extractStepThinking,
  hydrateTruncatedSteps,
  isInterruptedStreamInput,
  isValidConversationId,
  MAX_EXPORT_TRANSCRIPT_BYTES,
  parseTranscriptLines,
  resolveActiveTranscriptSteps,
  unwrapUserRequestContent,
  type RawTranscriptStep,
} from './transcript-steps.js';

export * from './transcript-steps.js';

export interface ExportToolCall {
  name: string;
  status: 'ok' | 'error' | 'recorded';
  summary: string;
  output?: string;
}

export interface ExportTurn {
  turnNumber: number;
  prompt: string;
  assistantMessages: string[];
  thinkingBlocks: string[];
  toolCalls: ExportToolCall[];
  errorMessages: string[];
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
}

export interface ExportMarkdownOptions {
  appDataDir: string;
  includeTools?: boolean;
  includeToolOutputs?: boolean;
  includeThinking?: boolean;
  title?: string;
  now?: Date;
}

export interface ExportMarkdownResult {
  ok: true;
  filename: string;
  markdown: string;
  turnCount: number;
  bytes: number;
}

export function wrapCodeFence(content: string, lang = ''): string {
  const runs = [...content.matchAll(/`{3,}/g)].map((m) => m[0].length);
  const fence = '`'.repeat(Math.max(3, ...runs.map((n) => n + 1)));
  return `${fence}${lang}\n${content}\n${fence}`;
}

export function closeUnbalancedFences(markdown: string): string {
  let openFence: string | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const m = line.match(/^[ \t]*(`{3,}|~{3,})/);
    if (!m) continue;
    const token = m[1]!;
    if (!openFence) openFence = token;
    else if (token[0] === openFence[0] && token.length >= openFence.length) openFence = null;
  }
  return openFence ? `${markdown}\n${openFence}` : markdown;
}

export function buildExportFilename(title: string, conversationId = '', now = new Date()): string {
  const datePart = now.toISOString().slice(0, 10);
  const slug = (title || conversationId || 'conversation')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'conversation';
  return `${datePart}-${slug}.md`;
}

export function buildTurnsFromSteps(steps: ReadonlyArray<RawTranscriptStep>): { turns: ExportTurn[]; modelName: string } {
  const turns: ExportTurn[] = [];
  let current: ExportTurn | null = null;
  let modelName = '';
  const consumedToolResults = new Set<number>();

  const ensureTurn = (): ExportTurn => {
    if (!current) {
      current = {
        turnNumber: turns.length + 1,
        prompt: '',
        assistantMessages: [],
        thinkingBlocks: [],
        toolCalls: [],
        errorMessages: [],
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
      };
      turns.push(current);
    }
    return current;
  };

  for (let i = 0; i < steps.length; i++) {
    if (consumedToolResults.has(i)) continue;
    const step = steps[i]!;
    if (typeof step.model === 'string' && step.model.trim()) modelName = step.model.trim();
    const type = String(step.type ?? '').toUpperCase();
    const rawContent = typeof step.content === 'string' ? step.content.trim() : '';

    if (type === 'USER_INPUT' || type === 'USER') {
      if (isInterruptedStreamInput(rawContent)) continue;
      const prompt = unwrapUserRequestContent(rawContent);
      if (!prompt) continue;
      current = {
        turnNumber: turns.length + 1,
        prompt,
        assistantMessages: [],
        thinkingBlocks: [],
        toolCalls: [],
        errorMessages: [],
        inputTokens: Number(step.input_tokens ?? 0) || 0,
        cacheReadTokens: Number(step.cache_read_tokens ?? 0) || 0,
        outputTokens: Number(step.output_tokens ?? 0) || 0,
      };
      turns.push(current);
      continue;
    }

    if (type === 'SYSTEM_MESSAGE') continue;

    const turn = ensureTurn();
    turn.inputTokens += Number(step.input_tokens ?? 0) || 0;
    turn.cacheReadTokens += Number(step.cache_read_tokens ?? 0) || 0;
    turn.outputTokens += Number(step.output_tokens ?? 0) || 0;

    const thinking = extractStepThinking(step);
    if (thinking) turn.thinkingBlocks.push(thinking);

    if (type === 'THINKING' && rawContent && !thinking) {
      turn.thinkingBlocks.push(rawContent);
      continue;
    }

    if (type === 'PLANNER_RESPONSE' || type === 'ASSISTANT' || type === 'RESPONSE') {
      const calls = extractPlannerToolCalls(step);
      if (calls.length > 0) {
        const baseStepIdx = typeof step.step_index === 'number' ? step.step_index : null;
        for (let k = 0; k < calls.length; k++) {
          const call = calls[k]!;
          const nextIdx = i + 1 + k;
          const nextStep = steps[nextIdx];
          const nextType = String(nextStep?.type ?? '').toUpperCase();
          const stepAligned = baseStepIdx === null || nextStep?.step_index === baseStepIdx + 1 + k;
          const isPaired = Boolean(nextStep && stepAligned && (nextType === 'GENERIC' || nextType === 'ERROR_MESSAGE'));
          let status: ExportToolCall['status'] = 'recorded';
          let output: string | undefined;
          if (isPaired && nextStep) {
            consumedToolResults.add(nextIdx);
            if (nextType === 'ERROR_MESSAGE') {
              status = 'error';
              output = extractStepErrorText(nextStep).slice(0, 400);
            } else {
              status = 'ok';
              if (typeof nextStep.content === 'string' && nextStep.content.trim()) {
                output = nextStep.content.trim().slice(0, 400);
              }
            }
          }
          turn.toolCalls.push({ name: call.name, status, summary: call.summary, ...(output ? { output } : {}) });
        }
      }
      if (rawContent) turn.assistantMessages.push(rawContent);
      continue;
    }

    if (type === 'TOOL_CALL' || type === 'TOOL_USE' || step.tool_name) {
      for (const call of extractPlannerToolCalls(step)) {
        turn.toolCalls.push({ name: call.name, status: 'recorded', summary: call.summary });
      }
      continue;
    }

    if (type === 'ERROR_MESSAGE' || type === 'ERROR' || step.error) {
      const errText = extractStepErrorText(step);
      if (errText) turn.errorMessages.push(errText);
    }
  }
  return { turns, modelName };
}

export function formatConversationMarkdown(
  turns: ReadonlyArray<ExportTurn>,
  options: { title?: string; modelName?: string; includeTools?: boolean; includeToolOutputs?: boolean; includeThinking?: boolean; now?: Date } = {},
): string {
  const now = options.now ?? new Date();
  const showTools = Boolean(options.includeTools ?? options.includeToolOutputs);
  const title = (options.title || turns[0]?.prompt.split(/\r?\n/)[0] || 'Conversation')
    .replace(/[\x00-\x1f\x7f]+/g, ' ')
    .trim()
    .slice(0, 140) || 'Conversation';
  const totalTokens = turns.reduce((s, t) => s + t.inputTokens + t.cacheReadTokens + t.outputTokens, 0);
  const meta = [`Exported: ${now.toISOString()}`, `Turns: ${turns.length}`];
  if (options.modelName) meta.splice(1, 0, `Model: ${options.modelName}`);
  if (totalTokens > 0) meta.push(`Tokens: ${totalTokens.toLocaleString('en-US')}`);

  const blocks: string[] = [`# ${title}`, meta.join(' | ')];
  for (const turn of turns) {
    blocks.push('---');
    if (turn.prompt) {
      blocks.push('## User');
      blocks.push(closeUnbalancedFences(turn.prompt));
    }
    const assistantParts: string[] = [];
    if (options.includeThinking && turn.thinkingBlocks.length) {
      const safe = closeUnbalancedFences(turn.thinkingBlocks.join('\n\n').replace(/<\/details>/gi, '&lt;/details&gt;'));
      assistantParts.push(`<details><summary>Thinking</summary>\n\n${safe}\n\n</details>`);
    }
    if (showTools && turn.toolCalls.length) {
      const lines = turn.toolCalls.map((tc) => {
        const head = `- \`${tc.name}\` (${tc.status}): ${tc.summary}`;
        const outText = typeof tc.output === 'string' ? tc.output.replace(/\r\n?/g, '\n').trim() : '';
        if (!outText) return head;
        if (outText.includes('\n') || outText.includes('`')) {
          return `${head}\n\n${wrapCodeFence(outText)}`;
        }
        return `${head}\n  - ${tc.status === 'error' ? 'Error' : 'Output'}: ${outText}`;
      });
      assistantParts.push(`### Tools\n\n${lines.join('\n')}`);
    }
    for (const msg of turn.assistantMessages) assistantParts.push(closeUnbalancedFences(msg));
    for (const err of turn.errorMessages) {
      assistantParts.push(err.includes('\n') ? `> Error:\n\n${wrapCodeFence(err)}` : `> Error: ${err}`);
    }
    if (assistantParts.length) {
      blocks.push('## Assistant');
      blocks.push(...assistantParts);
    }
  }
  return `${blocks.join('\n\n')}\n`;
}

export function exportConversationMarkdown(
  conversationId: string,
  options: ExportMarkdownOptions,
): ExportMarkdownResult {
  if (!isValidConversationId(conversationId)) {
    throw createCodedError('INVALID_CONVERSATION_ID', 'Invalid conversation ID');
  }
  const logsDir = join(options.appDataDir, 'brain', conversationId, '.system_generated', 'logs');
  const compactPath = join(logsDir, 'transcript.jsonl');
  const fullPath = join(logsDir, 'transcript_full.jsonl');

  const readSafe = (p: string): string => {
    if (!existsSync(p)) return '';
    return readFileNoFollowBounded(p, MAX_EXPORT_TRANSCRIPT_BYTES).toString('utf8');
  };

  let fullCache: string | null = null;
  const readFull = (): string => {
    if (fullCache === null) fullCache = readSafe(fullPath);
    return fullCache;
  };

  const hasValidUserTurn = (steps: ReadonlyArray<RawTranscriptStep>): boolean =>
    steps.some((s) => (s.type === 'USER_INPUT' || s.type === 'USER') && !isInterruptedStreamInput(s.content) && Boolean(unwrapUserRequestContent(s.content)));

  let resolvedSteps: RawTranscriptStep[] = [];
  const compactText = readSafe(compactPath);
  if (compactText) {
    const compactActive = resolveActiveTranscriptSteps(parseTranscriptLines(compactText));
    if (hasValidUserTurn(compactActive)) {
      resolvedSteps = hydrateTruncatedSteps(compactActive, readFull);
    }
  }
  if (resolvedSteps.length === 0) {
    const fullText = readFull();
    if (fullText) {
      resolvedSteps = resolveActiveTranscriptSteps(parseTranscriptLines(fullText));
    }
  }

  const { turns, modelName } = buildTurnsFromSteps(resolvedSteps);
  if (turns.length === 0) {
    throw createCodedError('EMPTY_CONVERSATION', 'Conversation has no exportable turns');
  }
  const now = options.now ?? new Date();
  const title = options.title?.trim() || turns[0]?.prompt.split(/\r?\n/)[0]?.slice(0, 80) || conversationId;
  const includeTools = Boolean(options.includeTools ?? options.includeToolOutputs);
  const markdown = formatConversationMarkdown(turns, {
    title,
    modelName,
    includeTools,
    includeThinking: Boolean(options.includeThinking),
    now,
  });
  return {
    ok: true,
    filename: buildExportFilename(title, conversationId, now),
    markdown,
    turnCount: turns.length,
    bytes: Buffer.byteLength(markdown, 'utf8'),
  };
}
