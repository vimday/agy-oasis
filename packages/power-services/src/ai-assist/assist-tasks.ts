import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { createCodedError, isInsideRoot, redactSensitiveText, sameFileIdentity, sha256Hex } from '../shared/security.js';
import type { LlmProviderConfig, UnifiedLlmClient } from './llm-client.js';
import { maskTechnicalMarkdown, resolveTargetLanguage, restoreTechnicalMarkdown, translateViaFreeEngine } from './markdown-mask.js';

export const INTENT_TRANSCRIPT_TAIL_BYTES = 256 * 1024;
export const INTENT_LRU_CAPACITY = 64;
export const MAX_PROMPT_DRAFT_CHARS = 8000;
export const MAX_CONTEXT_FILE_BYTES = 32 * 1024;

const ENV_PATH_RE = /(?:^|[\\/])\.env/i;
const FENCED_BLOCK_RE = /(^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g;
const TOOL_XML_RE = /<(?:tool_call|tool_use|tool_result|function_call|function_response)[^>]*>[\s\S]*?<\/(?:tool_call|tool_use|tool_result|function_call|function_response)>/gi;
const PROJECT_RULE_FILES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.cursorrules'] as const;

export interface AiTaskCacheStore<V> {
  get(key: string): V | undefined;
  set(key: string, value: V): void;
  delete?(key: string): void;
}

export class LruCacheStore<V> implements AiTaskCacheStore<V> {
  private readonly maxEntries: number;
  private readonly map = new Map<string, V>();

  constructor(maxEntries = 256) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  get(key: string): V | undefined {
    if (!this.map.has(key)) return undefined;
    const val = this.map.get(key)!;
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: string, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
  }

  delete(key: string): void {
    this.map.delete(key);
  }
}

export class CachedAiTask<Input, Output> {
  private readonly cache: AiTaskCacheStore<Output>;
  private readonly keyFn: (input: Input) => string;
  private readonly runFn: (input: Input, signal?: AbortSignal) => Promise<Output>;
  private readonly inflight = new Map<string, Promise<Output>>();

  constructor(options: {
    cache?: AiTaskCacheStore<Output>;
    maxEntries?: number;
    keyFn: (input: Input) => string;
    runFn: (input: Input, signal?: AbortSignal) => Promise<Output>;
  }) {
    this.cache = options.cache ?? new LruCacheStore<Output>(options.maxEntries ?? 256);
    this.keyFn = options.keyFn;
    this.runFn = options.runFn;
  }

  async run(input: Input, signal?: AbortSignal): Promise<{ value: Output; cached: boolean }> {
    const key = this.keyFn(input);
    const hit = this.cache.get(key);
    if (hit !== undefined) return { value: hit, cached: true };
    const existing = this.inflight.get(key);
    if (existing) return { value: await existing, cached: false };
    const promise = this.runFn(input, signal)
      .then((res) => {
        this.cache.set(key, res);
        return res;
      })
      .finally(() => {
        this.inflight.delete(key);
      });
    this.inflight.set(key, promise);
    return { value: await promise, cached: false };
  }
}

export interface TranslateThinkingInput {
  text: string;
  targetLang: string;
  engine?: 'free' | 'ai';
  transport?: 'google-gtx' | 'edge' | 'auto';
  provider?: LlmProviderConfig;
}

export interface TranslateTitleInput {
  title: string;
  targetLang: string;
  engine?: 'free' | 'ai';
  provider?: LlmProviderConfig;
}

export interface IntentTurn {
  user?: string;
  assistant?: string;
  role?: 'user' | 'assistant';
  content?: string;
}

export interface PredictIntentInput {
  turns: IntentTurn[];
  targetLang?: string;
  provider: LlmProviderConfig;
  transcriptTail?: string;
}

export interface EnhancePromptInput {
  draft: string;
  workspacePath?: string;
  targetLang?: string;
  customInstructions?: string;
  provider: LlmProviderConfig;
}

function readBoundedWorkspaceFile(rootReal: string, candidatePath: string): string {
  if (ENV_PATH_RE.test(candidatePath)) return '';
  let fd: number | undefined;
  try {
    const real = realpathSync(candidatePath);
    if (ENV_PATH_RE.test(real) || !isInsideRoot(rootReal, real)) return '';
    const before = lstatSync(real, { bigint: true });
    if (!before.isFile()) return '';
    fd = openSync(real, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const opened = fstatSync(fd, { bigint: true });
    if (!opened.isFile() || !sameFileIdentity(before, opened) || opened.size > BigInt(MAX_CONTEXT_FILE_BYTES)) {
      return '';
    }
    const buf = Buffer.alloc(Number(opened.size));
    let offset = 0;
    while (offset < buf.length) {
      const n = readSync(fd, buf, offset, buf.length - offset, offset);
      if (n <= 0) break;
      offset += n;
    }
    return redactSensitiveText(buf.toString('utf8', 0, offset));
  } catch {
    return '';
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export function scanBoundedWorkspaceContext(workspacePath: string): string {
  if (!workspacePath || !isAbsolute(workspacePath) || ENV_PATH_RE.test(workspacePath)) return '';
  let rootReal: string;
  try {
    rootReal = realpathSync(resolve(workspacePath));
    if (!statSync(rootReal).isDirectory()) return '';
  } catch {
    return '';
  }
  const sections: string[] = [];
  try {
    const topEntries = readdirSync(rootReal, { withFileTypes: true })
      .filter((e) => !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== 'dist')
      .slice(0, 24)
      .map((e) => (e.isDirectory() ? `${e.name}/` : e.name));
    if (topEntries.length) sections.push(`Top entries: ${topEntries.join(', ')}`);
  } catch {
    // ignore
  }
  const pkgRaw = readBoundedWorkspaceFile(rootReal, join(rootReal, 'package.json'));
  if (pkgRaw) {
    try {
      const pkg = JSON.parse(pkgRaw) as { name?: string; scripts?: Record<string, string> };
      const scripts = pkg.scripts ? Object.keys(pkg.scripts).slice(0, 8).join(', ') : '';
      sections.push(`Node project: ${pkg.name ?? 'unnamed'}${scripts ? ` (scripts: ${scripts})` : ''}`);
    } catch {
      // ignore invalid package.json
    }
  }
  for (const ruleFile of PROJECT_RULE_FILES) {
    const content = readBoundedWorkspaceFile(rootReal, join(rootReal, ruleFile));
    if (content) {
      sections.push(`Rule (${ruleFile}): ${content.slice(0, 800)}`);
      break;
    }
  }
  return sections.join('\n').slice(0, 1700);
}

export function summarizeTurnsForIntent(turns: IntentTurn[], transcriptTail = '', maxChars = 2400): string {
  const clean = (raw: string): string => redactSensitiveText(raw)
    .replace(FENCED_BLOCK_RE, '$1[code block]')
    .replace(TOOL_XML_RE, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const tailBounded = transcriptTail
    ? Buffer.from(transcriptTail, 'utf8').subarray(-INTENT_TRANSCRIPT_TAIL_BYTES).toString('utf8')
    : '';
  const pairs: Array<{ user: string; assistant: string }> = [];
  for (const t of turns.slice(-4)) {
    if (t.user || t.assistant) {
      pairs.push({ user: clean(t.user ?? ''), assistant: clean(t.assistant ?? '') });
    } else if (t.role && t.content) {
      const text = clean(t.content);
      if (t.role === 'user') pairs.push({ user: text, assistant: '' });
      else if (pairs.length) pairs[pairs.length - 1]!.assistant += `\n${text}`;
      else pairs.push({ user: '', assistant: text });
    }
  }
  const recent = pairs.slice(-2);
  const blocks = recent.map((p) => [p.user ? `User: ${p.user.slice(0, 700)}` : '', p.assistant ? `Assistant: ${p.assistant.slice(-900)}` : ''].filter(Boolean).join('\n'));
  if (!blocks.length && tailBounded) blocks.push(clean(tailBounded).slice(-maxChars));
  return blocks.join('\n\n').slice(0, maxChars);
}

export interface AiAssistService {
  translateThinking(input: TranslateThinkingInput, signal?: AbortSignal): Promise<{ text: string; cached: boolean }>;
  translateTitle(input: TranslateTitleInput, signal?: AbortSignal): Promise<{ text: string; cached: boolean }>;
  predictIntent(input: PredictIntentInput, signal?: AbortSignal): Promise<{ suggestion: string; cached: boolean }>;
  enhancePrompt(input: EnhancePromptInput, signal?: AbortSignal): Promise<{ enhanced: string; workspaceContextUsed: boolean }>;
}

export function createAiAssistService(options: {
  llm: UnifiedLlmClient;
  fetchFn?: typeof fetch;
  translationCache?: AiTaskCacheStore<string>;
  titleCache?: AiTaskCacheStore<string>;
}): AiAssistService {
  const thinkingTask = new CachedAiTask<TranslateThinkingInput, string>({
    cache: options.translationCache ?? new LruCacheStore<string>(1000),
    keyFn: (i) => sha256Hex(`think|${i.targetLang}|${i.engine ?? 'free'}|${i.transport ?? 'auto'}|${i.provider?.model ?? ''}|${i.text}`),
    runFn: async (input, signal) => {
      const { masked, placeholders } = maskTechnicalMarkdown(input.text);
      const lang = resolveTargetLanguage(input.targetLang);
      if (input.engine === 'ai' && input.provider) {
        const res = await options.llm.complete(input.provider, {
          messages: [
            { role: 'system', content: `Translate the text into ${lang.label}. Keep every {{n}} placeholder exact and untouched. Return only the translation.` },
            { role: 'user', content: masked },
          ],
          temperature: 0.1,
          maxTokens: 2048,
          signal,
        });
        return restoreTechnicalMarkdown(res.text.trim(), placeholders);
      }
      const free = await translateViaFreeEngine(masked, lang.lang, { transport: input.transport, fetchFn: options.fetchFn, signal });
      return restoreTechnicalMarkdown(free.text, placeholders);
    },
  });

  const titleTask = new CachedAiTask<TranslateTitleInput, string>({
    cache: options.titleCache ?? new LruCacheStore<string>(500),
    keyFn: (i) => sha256Hex(`title|${i.targetLang}|${i.engine ?? 'free'}|${i.provider?.model ?? ''}|${i.title}`),
    runFn: async (input, signal) => {
      const clean = input.title.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
      if (!clean) return '';
      const lang = resolveTargetLanguage(input.targetLang);
      if (input.engine === 'ai' && input.provider) {
        const res = await options.llm.complete(input.provider, {
          messages: [
            { role: 'system', content: `Translate this short conversation title into ${lang.label}. Return a single concise line with no quotes.` },
            { role: 'user', content: clean },
          ],
          temperature: 0.1,
          maxTokens: 128,
          signal,
        });
        return res.text.replace(/[\r\n]+/g, ' ').replace(/^["'`]+|["'`]+$/g, '').trim().slice(0, 120);
      }
      const free = await translateViaFreeEngine(clean, lang.lang, { fetchFn: options.fetchFn, signal });
      return free.text.replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
    },
  });

  const intentTask = new CachedAiTask<PredictIntentInput, string>({
    cache: new LruCacheStore<string>(INTENT_LRU_CAPACITY),
    keyFn: (i) => sha256Hex(`intent|${i.targetLang ?? 'en'}|${i.provider.model}|${summarizeTurnsForIntent(i.turns, i.transcriptTail)}`),
    runFn: async (input, signal) => {
      const summary = summarizeTurnsForIntent(input.turns, input.transcriptTail);
      if (!summary) return '';
      const lang = resolveTargetLanguage(input.targetLang ?? 'en');
      const res = await options.llm.complete(input.provider, {
        messages: [
          { role: 'system', content: `Predict one concise likely next user prompt in ${lang.label} (<=90 chars). Return only the prompt text with no prefix or quotes.` },
          { role: 'user', content: summary },
        ],
        temperature: 0.3,
        maxTokens: 120,
        signal,
      });
      return res.text.split(/\r?\n/)[0]?.replace(/^["'`]+|["'`]+$/g, '').trim().slice(0, 90) ?? '';
    },
  });

  return {
    async translateThinking(input, signal) {
      const res = await thinkingTask.run(input, signal);
      return { text: res.value, cached: res.cached };
    },
    async translateTitle(input, signal) {
      const res = await titleTask.run(input, signal);
      return { text: res.value, cached: res.cached };
    },
    async predictIntent(input, signal) {
      const res = await intentTask.run(input, signal);
      return { suggestion: res.value, cached: res.cached };
    },
    async enhancePrompt(input, signal) {
      const draft = redactSensitiveText(input.draft).trim().slice(0, MAX_PROMPT_DRAFT_CHARS);
      if (!draft) throw createCodedError('EMPTY_DRAFT', 'Prompt draft is required');
      const wsCtx = input.workspacePath ? scanBoundedWorkspaceContext(input.workspacePath) : '';
      const lang = resolveTargetLanguage(input.targetLang ?? 'en');
      const extra = input.customInstructions ? `\nCustom instructions: ${redactSensitiveText(input.customInstructions).slice(0, 1000)}` : '';
      const userPrompt = [
        wsCtx ? `Workspace context:\n${wsCtx}` : '',
        `Draft prompt:\n${draft}`,
      ].filter(Boolean).join('\n\n');
      const res = await options.llm.complete(input.provider, {
        messages: [
          {
            role: 'system',
            content: `Rewrite and clarify the user's prompt in ${lang.label} so an AI coding agent can execute it accurately. Preserve exact file paths, identifiers, and constraints. Return only the enhanced prompt.${extra}`,
          },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        maxTokens: 2048,
        signal,
      });
      return { enhanced: res.text.trim() || draft, workspaceContextUsed: Boolean(wsCtx) };
    },
  };
}
