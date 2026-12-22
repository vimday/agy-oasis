export const AI_PROTOCOLS = ['openai', 'openai-responses', 'anthropic', 'gemini'] as const;
export type AiProtocol = (typeof AI_PROTOCOLS)[number];

export const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export const DEFAULT_PROTOCOL_BASE_URLS: Record<AiProtocol, string> = {
  openai: 'https://api.openai.com/v1',
  'openai-responses': 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
};

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolCalls?: Array<{ id: string; name: string; arguments: string }>;
}

export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LlmProviderConfig {
  id: string;
  protocol: AiProtocol;
  baseUrl?: string;
  model: string;
  apiKey?: string;
  vaultTarget?: string;
  reasoningEffort?: ReasoningEffort;
  extraHeaders?: Record<string, string>;
}

export interface LlmCompletionOptions {
  messages: LlmMessage[];
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort;
  promptCacheKey?: string;
  tools?: LlmToolDefinition[];
  stream?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  onDelta?: (delta: string) => void;
}

export interface LlmBuiltRequest {
  url: string;
  method: 'POST';
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export interface LlmCompletionResult {
  text: string;
  toolCalls: Array<{ id: string; name: string; arguments: string }>;
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens?: number };
  finishReason?: string;
}

export interface DowngradeFlags {
  omitTemperature?: boolean;
  omitPromptCacheKey?: boolean;
  useMaxCompletionTokens?: boolean;
  reasoningEffort?: ReasoningEffort | null;
}

export function aiKeyVaultTarget(providerId: string): string {
  const clean = providerId.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'default';
  return `agy-oasis-secret:ai-provider-${clean}`;
}

export function calibrateReasoningEffort(
  protocol: AiProtocol,
  model: string,
  requested?: ReasoningEffort,
): ReasoningEffort | undefined {
  if (requested && REASONING_EFFORTS.includes(requested)) return requested;
  if (protocol === 'gemini' && /^gemini-2\.5-flash(?:$|[-_.])/i.test(model)) return 'none';
  return undefined;
}

function isModernGpt(protocol: AiProtocol, model: string): boolean {
  return (protocol === 'openai' || protocol === 'openai-responses') && /(?:^|[/:])(?:o[134]|gpt-5)/i.test(model);
}

export function buildLlmRequest(
  config: LlmProviderConfig,
  options: LlmCompletionOptions,
  apiKey: string,
  downgrades: DowngradeFlags = {},
): LlmBuiltRequest {
  const base = (config.baseUrl?.trim() || DEFAULT_PROTOCOL_BASE_URLS[config.protocol]).replace(/\/+$/, '');
  const effort = downgrades.reasoningEffort === null
    ? undefined
    : (downgrades.reasoningEffort ?? calibrateReasoningEffort(config.protocol, config.model, options.reasoningEffort ?? config.reasoningEffort));
  const modernGpt = isModernGpt(config.protocol, config.model);
  const temperature = !downgrades.omitTemperature
    && typeof options.temperature === 'number'
    && Number.isFinite(options.temperature)
    && (!modernGpt || !effort || effort === 'none')
    ? options.temperature
    : undefined;
  const promptCacheKey = !downgrades.omitPromptCacheKey && options.promptCacheKey ? options.promptCacheKey : undefined;
  const maxTokens = typeof options.maxTokens === 'number' && options.maxTokens > 0
    ? (effort && effort !== 'none' ? Math.max(options.maxTokens, 1024) : options.maxTokens)
    : undefined;
  const baseHeaders: Record<string, string> = { 'Content-Type': 'application/json', ...(config.extraHeaders ?? {}) };

  if (config.protocol === 'openai') {
    const tokenField = downgrades.useMaxCompletionTokens || modernGpt ? 'max_completion_tokens' : 'max_tokens';
    return {
      url: `${base}/chat/completions`,
      method: 'POST',
      headers: { ...baseHeaders, Authorization: `Bearer ${apiKey}` },
      body: {
        model: config.model,
        messages: options.messages.map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.toolCallId ? { tool_call_id: m.toolCallId } : {}),
          ...(m.toolCalls?.length
            ? {
                tool_calls: m.toolCalls.map((tc) => ({
                  id: tc.id,
                  type: 'function',
                  function: { name: tc.name, arguments: tc.arguments },
                })),
              }
            : {}),
        })),
        ...(options.stream ? { stream: true } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        ...(maxTokens !== undefined ? { [tokenField]: maxTokens } : {}),
        ...(effort && effort !== 'none' ? { reasoning_effort: effort === 'xhigh' || effort === 'max' ? 'high' : effort } : {}),
        ...(promptCacheKey ? { prompt_cache_key: promptCacheKey } : {}),
        ...(options.tools?.length
          ? { tools: options.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })) }
          : {}),
      },
    };
  }

  const safeJsonObj = (raw: string): Record<string, unknown> => {
    try { const v = JSON.parse(raw); return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}; } catch { return {}; }
  };

  if (config.protocol === 'openai-responses') {
    const systemText = options.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const input: Array<Record<string, unknown>> = [];
    for (const m of options.messages) {
      if (m.role === 'system') continue;
      if (m.role === 'tool') input.push({ type: 'function_call_output', call_id: m.toolCallId ?? '', output: m.content });
      else if (m.role === 'assistant' && m.toolCalls?.length) {
        if (m.content) input.push({ role: 'assistant', content: m.content });
        for (const tc of m.toolCalls) input.push({ type: 'function_call', call_id: tc.id, name: tc.name, arguments: tc.arguments });
      } else input.push({ role: m.role, content: m.content });
    }
    return {
      url: `${base}/responses`, method: 'POST', headers: { ...baseHeaders, Authorization: `Bearer ${apiKey}` },
      body: {
        model: config.model, input,
        ...(systemText ? { instructions: systemText } : {}),
        ...(options.stream ? { stream: true } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        ...(maxTokens !== undefined ? { max_output_tokens: maxTokens } : {}),
        ...(effort && effort !== 'none' ? { reasoning: { effort: effort === 'max' ? 'high' : effort } } : {}),
        ...(promptCacheKey ? { prompt_cache_key: promptCacheKey } : {}),
        ...(options.tools?.length ? { tools: options.tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters })) } : {}),
      },
    };
  }

  if (config.protocol === 'anthropic') {
    const systemText = options.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const messages = options.messages.filter((m) => m.role !== 'system').map((m) => {
      if (m.role === 'tool') return { role: 'user', content: [{ type: 'tool_result', tool_use_id: m.toolCallId ?? '', content: m.content }] };
      if (m.role === 'assistant' && m.toolCalls?.length) {
        return { role: 'assistant', content: [...(m.content ? [{ type: 'text', text: m.content }] : []), ...m.toolCalls.map((tc) => ({ type: 'tool_use', id: tc.id, name: tc.name, input: safeJsonObj(tc.arguments) }))] };
      }
      return { role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content };
    });
    const budgetMap: Record<ReasoningEffort, number> = { none: 0, minimal: 1024, low: 2048, medium: 4096, high: 8192, xhigh: 16384, max: 32768 };
    const thinkingBudget = effort ? budgetMap[effort] : 0;
    return {
      url: `${base}/messages`, method: 'POST', headers: { ...baseHeaders, 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: {
        model: config.model, max_tokens: maxTokens ?? Math.max(2048, thinkingBudget + 1024), messages,
        ...(systemText ? { system: systemText } : {}),
        ...(options.stream ? { stream: true } : {}),
        ...(temperature !== undefined && !thinkingBudget ? { temperature } : {}),
        ...(thinkingBudget > 0 ? { thinking: { type: 'enabled', budget_tokens: thinkingBudget } } : {}),
        ...(options.tools?.length ? { tools: options.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) } : {}),
      },
    };
  }

  const systemText = options.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const toolNames = new Map<string, string>();
  for (const m of options.messages) for (const tc of m.toolCalls ?? []) toolNames.set(tc.id, tc.name);
  const contents = options.messages.filter((m) => m.role !== 'system').map((m) => {
    if (m.role === 'tool') return { role: 'user', parts: [{ functionResponse: { name: toolNames.get(m.toolCallId ?? '') ?? (m.toolCallId || 'tool'), response: { content: m.content } } }] };
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return { role: 'model', parts: [...(m.content ? [{ text: m.content }] : []), ...m.toolCalls.map((tc) => ({ functionCall: { name: tc.name, args: safeJsonObj(tc.arguments) } }))] };
    }
    return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] };
  });
  const generationConfig: Record<string, unknown> = {
    ...(temperature !== undefined ? { temperature } : {}),
    ...(maxTokens !== undefined ? { maxOutputTokens: maxTokens } : {}),
  };
  if (effort) {
    const budgetMap: Record<ReasoningEffort, number> = {
      none: 0, minimal: 512, low: 1024, medium: 4096, high: 8192, xhigh: 16384, max: 24576,
    };
    generationConfig.thinkingConfig = { thinkingBudget: budgetMap[effort] };
  }
  const action = options.stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  return {
    url: `${base}/models/${encodeURIComponent(config.model)}:${action}`,
    method: 'POST',
    headers: { ...baseHeaders, 'x-goog-api-key': apiKey },
    body: {
      contents,
      ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
      generationConfig,
      ...(options.tools?.length
        ? { tools: [{ functionDeclarations: options.tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })) }] }
        : {}),
    },
  };
}

export function extractCompletionFromJson(protocol: AiProtocol, data: Record<string, unknown>): LlmCompletionResult {
  const toolCalls: LlmCompletionResult['toolCalls'] = [];
  if (protocol === 'openai') {
    const choice = (data.choices as Array<Record<string, unknown>> | undefined)?.[0];
    const msg = choice?.message as Record<string, unknown> | undefined;
    for (const tc of Array.isArray(msg?.tool_calls) ? (msg.tool_calls as Array<Record<string, unknown>>) : []) {
      const fn = tc.function as Record<string, unknown> | undefined;
      if (fn?.name) toolCalls.push({ id: String(tc.id ?? ''), name: String(fn.name), arguments: String(fn.arguments ?? '{}') });
    }
    const usage = data.usage as Record<string, number> | undefined;
    return {
      text: typeof msg?.content === 'string' ? msg.content : '',
      toolCalls,
      finishReason: typeof choice?.finish_reason === 'string' ? choice.finish_reason : undefined,
      usage: usage ? { inputTokens: usage.prompt_tokens ?? 0, outputTokens: usage.completion_tokens ?? 0 } : undefined,
    };
  }
  if (protocol === 'openai-responses') {
    const outputText = typeof data.output_text === 'string' ? data.output_text : '';
    const parts: string[] = [];
    for (const item of Array.isArray(data.output) ? (data.output as Array<Record<string, unknown>>) : []) {
      if (item.type === 'function_call') {
        toolCalls.push({ id: String(item.call_id ?? item.id ?? ''), name: String(item.name ?? ''), arguments: String(item.arguments ?? '{}') });
      } else if (Array.isArray(item.content)) {
        for (const c of item.content as Array<Record<string, unknown>>) {
          if (typeof c.text === 'string') parts.push(c.text);
        }
      }
    }
    return { text: outputText || parts.join(''), toolCalls };
  }
  if (protocol === 'anthropic') {
    const textParts: string[] = [];
    for (const b of Array.isArray(data.content) ? (data.content as Array<Record<string, unknown>>) : []) {
      if (b.type === 'text' && typeof b.text === 'string') textParts.push(b.text);
      if (b.type === 'tool_use' && typeof b.name === 'string') {
        toolCalls.push({ id: String(b.id ?? ''), name: b.name, arguments: JSON.stringify(b.input ?? {}) });
      }
    }
    const usage = data.usage as Record<string, number> | undefined;
    return {
      text: textParts.join(''),
      toolCalls,
      finishReason: typeof data.stop_reason === 'string' ? data.stop_reason : undefined,
      usage: usage ? { inputTokens: usage.input_tokens ?? 0, outputTokens: usage.output_tokens ?? 0 } : undefined,
    };
  }
  const cand = (data.candidates as Array<Record<string, unknown>> | undefined)?.[0];
  const parts = ((cand?.content as Record<string, unknown> | undefined)?.parts as Array<Record<string, unknown>> | undefined) ?? [];
  const textParts: string[] = [];
  for (const p of parts) {
    if (p.thought === true) continue;
    if (typeof p.text === 'string') textParts.push(p.text);
    const fc = p.functionCall as Record<string, unknown> | undefined;
    if (fc?.name) toolCalls.push({ id: `call_${toolCalls.length + 1}`, name: String(fc.name), arguments: JSON.stringify(fc.args ?? {}) });
  }
  const usage = data.usageMetadata as Record<string, number> | undefined;
  return {
    text: textParts.join(''),
    toolCalls,
    usage: usage ? { inputTokens: usage.promptTokenCount ?? 0, outputTokens: usage.candidatesTokenCount ?? 0 } : undefined,
  };
}

export function extractSseDelta(protocol: AiProtocol, obj: Record<string, unknown>): string {
  if (protocol === 'openai') {
    const choice = (obj.choices as Array<Record<string, unknown>> | undefined)?.[0];
    const delta = choice?.delta as Record<string, unknown> | undefined;
    return typeof delta?.content === 'string' ? delta.content : '';
  }
  if (protocol === 'openai-responses') {
    return obj.type === 'response.output_text.delta' && typeof obj.delta === 'string' ? obj.delta : '';
  }
  if (protocol === 'anthropic') {
    const delta = obj.delta as Record<string, unknown> | undefined;
    return obj.type === 'content_block_delta' && delta?.type === 'text_delta' && typeof delta.text === 'string' ? delta.text : '';
  }
  const cand = (obj.candidates as Array<Record<string, unknown>> | undefined)?.[0];
  const parts = ((cand?.content as Record<string, unknown> | undefined)?.parts as Array<Record<string, unknown>> | undefined) ?? [];
  return parts.filter((p) => p.thought !== true && typeof p.text === 'string').map((p) => String(p.text)).join('');
}
