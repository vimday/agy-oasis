import type { CredentialVault } from '../accounts/types.js';
import { createCodedError, createScopedSignal, redactSensitiveText } from '../shared/security.js';
import {
  aiKeyVaultTarget,
  buildLlmRequest,
  extractCompletionFromJson,
  extractSseDelta,
  type AiProtocol,
  type DowngradeFlags,
  type LlmCompletionOptions,
  type LlmCompletionResult,
  type LlmProviderConfig,
} from './llm-protocols.js';

export * from './llm-protocols.js';

export class UnifiedLlmClient {
  private readonly vault?: CredentialVault;
  private readonly fetchFn: typeof fetch;
  private readonly downgradeCache = new Map<string, DowngradeFlags>();

  constructor(options: { vault?: CredentialVault; fetchFn?: typeof fetch } = {}) {
    this.vault = options.vault;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private cacheKey(config: LlmProviderConfig): string {
    return `${config.protocol}|${config.baseUrl ?? ''}|${config.model}`;
  }

  private async readVaultSecret(target: string): Promise<string> {
    if (!this.vault) return '';
    const buf = await this.vault.read(target);
    if (!buf) return '';
    try {
      return buf.toString('utf8').trim();
    } finally {
      buf.fill(0);
    }
  }

  private async resolveApiKey(config: LlmProviderConfig): Promise<string> {
    if (config.apiKey) return config.apiKey;
    if (!this.vault) throw createCodedError('AI_NO_API_KEY', 'API key missing and no CredentialVault configured');
    const canonicalTarget = aiKeyVaultTarget(config.id);
    const target = config.vaultTarget ?? canonicalTarget;
    let key = await this.readVaultSecret(target);
    if (!key && target === canonicalTarget) {
      const legacyTarget = `agy-oasis-ai:${config.id}`;
      if (legacyTarget !== target) {
        key = await this.readVaultSecret(legacyTarget);
      }
    }
    if (!key) throw createCodedError('AI_NO_API_KEY', `API key not found in CredentialVault for provider ${config.id}`);
    return key;
  }

  async complete(config: LlmProviderConfig, options: LlmCompletionOptions): Promise<LlmCompletionResult> {
    const apiKey = await this.resolveApiKey(config);
    const key = this.cacheKey(config);
    const flags: DowngradeFlags = { ...(this.downgradeCache.get(key) ?? {}) };
    const scoped = createScopedSignal(options.signal, options.timeoutMs ?? 60_000, 'LLM request timed out');

    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const req = buildLlmRequest(config, options, apiKey, flags);
        const res = await this.fetchFn(req.url, {
          method: req.method,
          headers: req.headers,
          body: JSON.stringify(req.body),
          signal: scoped.signal,
        });

        if (res.ok) {
          this.downgradeCache.set(key, flags);
          if (options.stream && res.body) {
            return await this.consumeSseStream(config.protocol, res.body, options.onDelta);
          }
          const json = (await res.json()) as Record<string, unknown>;
          return extractCompletionFromJson(config.protocol, json);
        }

        const errText = redactSensitiveText(await res.text().catch(() => ''));
        if ((res.status === 400 || res.status === 422) && attempt < 3) {
          if (!flags.useMaxCompletionTokens && config.protocol === 'openai' && /\bmax_completion_tokens\b/i.test(errText)) {
            flags.useMaxCompletionTokens = true;
            continue;
          }
          if (!flags.omitTemperature && /\btemperature\b/i.test(errText)) {
            flags.omitTemperature = true;
            continue;
          }
          if (!flags.omitPromptCacheKey && /\bprompt_cache_key\b/i.test(errText)) {
            flags.omitPromptCacheKey = true;
            continue;
          }
          if (flags.reasoningEffort !== null && /\b(?:reasoning|thinking|thinkingConfig)\b/i.test(errText)) {
            flags.reasoningEffort = null;
            continue;
          }
        }
        throw createCodedError('AI_HTTP_ERROR', `LLM provider returned HTTP ${res.status}: ${errText.slice(0, 300)}`, {
          status: res.status,
        });
      }
      throw createCodedError('AI_RETRY_EXHAUSTED', 'LLM parameter downgrade retries exhausted');
    } finally {
      scoped.cleanup();
    }
  }

  private async consumeSseStream(
    protocol: AiProtocol,
    stream: ReadableStream<Uint8Array>,
    onDelta?: (delta: string) => void,
  ): Promise<LlmCompletionResult> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    const chunks: string[] = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx = buf.indexOf('\n');
      while (idx >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim();
          if (payload && payload !== '[DONE]') {
            try {
              const obj = JSON.parse(payload) as Record<string, unknown>;
              const delta = extractSseDelta(protocol, obj);
              if (delta) {
                chunks.push(delta);
                onDelta?.(delta);
              }
            } catch {
              // ignore non-JSON SSE keepalives
            }
          }
        }
        idx = buf.indexOf('\n');
      }
    }
    return { text: chunks.join(''), toolCalls: [] };
  }

  clearDowngradeCache(): void {
    this.downgradeCache.clear();
  }
}
