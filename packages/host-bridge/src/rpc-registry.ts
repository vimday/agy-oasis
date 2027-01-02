import type { ZodType, ZodTypeAny, ZodTypeDef } from 'zod';

export const CDP_REPLY_CHUNK_CHARS = 512 * 1024;

export interface RpcContext {
  targetId: string;
  origin: string;
  executionContextId?: number;
  isRemoteSsh?: boolean;
  signal?: AbortSignal;
}

export interface RpcHandlerSpec<TInput = unknown, TOutput = unknown> {
  input: ZodType<TInput, ZodTypeDef, unknown>;
  output?: ZodTypeAny;
  description?: string;
  timeoutMs?: number;
  handler: (params: TInput, ctx: RpcContext) => Promise<TOutput> | TOutput;
}

export interface RpcCallMetric {
  method: string;
  ok: boolean;
  code?: string;
  durationMs: number;
  targetId: string;
}

export interface RpcRegistryOptions {
  timeoutMs?: number;
  onCall?: (metric: RpcCallMetric) => void;
}

export interface RpcSuccessResponse<T = unknown> {
  ok: true;
  data: T;
}

export interface RpcErrorResponse {
  ok: false;
  error: string;
  code: string;
  issues?: Array<{ path: string; message: string }>;
}

export type RpcResponse<T = unknown> = RpcSuccessResponse<T> | RpcErrorResponse;

export interface CdpEvalSender {
  send(method: string, params?: Record<string, unknown>, timeoutMs?: number): Promise<unknown>;
}

export interface SendHostReplyOptions {
  chunkChars?: number;
  receiveGlobal?: string;
  receiveChunkGlobal?: string;
}

export interface SendHostReplyResult {
  chunked: boolean;
  chunks: number;
  aborted: boolean;
}

const DEFAULT_RPC_TIMEOUT_MS = 15_000;

/**
 * Declarative Zod-validated RPC router replacing monolithic if/else dispatchers.
 */
export class RpcRegistry {
  private readonly handlers = new Map<string, RpcHandlerSpec<unknown, unknown>>();
  private readonly defaultTimeoutMs: number;
  private readonly onCall?: (metric: RpcCallMetric) => void;

  constructor(options: RpcRegistryOptions = {}) {
    this.defaultTimeoutMs =
      typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs)
        ? options.timeoutMs
        : DEFAULT_RPC_TIMEOUT_MS;
    this.onCall = options.onCall;
  }

  private reportCall(method: string, ctx: RpcContext, t0: number, res: RpcResponse): RpcResponse {
    if (this.onCall) {
      try {
        this.onCall({
          method: method || '(empty)',
          ok: res.ok,
          code: res.ok ? undefined : res.code,
          durationMs: Math.max(0, performance.now() - t0),
          targetId: ctx.targetId,
        });
      } catch {}
    }
    return res;
  }

  register<TInput, TOutput>(method: string, spec: RpcHandlerSpec<TInput, TOutput>): this {
    const normalized = method.trim();
    if (!normalized) {
      throw new Error('RPC method name must be non-empty');
    }
    this.handlers.set(normalized, spec as RpcHandlerSpec<unknown, unknown>);
    return this;
  }

  registerMany(specs: Record<string, RpcHandlerSpec<unknown, unknown>>): this {
    for (const [method, spec] of Object.entries(specs)) {
      this.register(method, spec);
    }
    return this;
  }

  unregister(method: string): boolean {
    return this.handlers.delete(method.trim());
  }

  has(method: string): boolean {
    return this.handlers.has(method.trim());
  }

  listMethods(): string[] {
    return [...this.handlers.keys()].sort();
  }

  async dispatch(method: string, rawParams: unknown, ctx: RpcContext): Promise<RpcResponse> {
    const t0 = performance.now();
    const normalized = typeof method === 'string' ? method.trim() : '';
    const spec = this.handlers.get(normalized);
    if (!spec) {
      return this.reportCall(normalized, ctx, t0, {
        ok: false,
        code: 'METHOD_NOT_FOUND',
        error: `Unsupported RPC method: ${normalized || '(empty)'}`,
      });
    }

    const parsed = spec.input.safeParse(rawParams ?? {});
    if (!parsed.success) {
      return this.reportCall(normalized, ctx, t0, {
        ok: false,
        code: 'INVALID_PARAMS',
        error: `Invalid parameters for ${normalized}`,
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      });
    }

    const effectiveTimeoutMs =
      typeof spec.timeoutMs === 'number' && Number.isFinite(spec.timeoutMs)
        ? spec.timeoutMs
        : this.defaultTimeoutMs;
    const ac = new AbortController();
    const onParentAbort = () => ac.abort(ctx.signal?.reason);
    if (ctx.signal) {
      if (ctx.signal.aborted) ac.abort(ctx.signal.reason);
      else ctx.signal.addEventListener('abort', onParentAbort, { once: true });
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const handlerPromise = Promise.resolve().then(() => spec.handler(parsed.data, { ...ctx, signal: ac.signal }));
      let timedOut = false;
      const outcome =
        effectiveTimeoutMs > 0
          ? await Promise.race([
              handlerPromise.then((value) => ({ timedOut: false as const, value })),
              new Promise<{ timedOut: true }>((resolve) => {
                timer = setTimeout(() => {
                  timedOut = true;
                  ac.abort(new Error(`RPC ${normalized} timed out after ${effectiveTimeoutMs}ms`));
                  resolve({ timedOut: true });
                }, effectiveTimeoutMs);
                timer.unref?.();
              }),
            ])
          : { timedOut: false as const, value: await handlerPromise };

      if (timedOut || outcome.timedOut) {
        handlerPromise.catch(() => {});
        return this.reportCall(normalized, ctx, t0, {
          ok: false,
          code: 'TIMEOUT',
          error: `RPC ${normalized} timed out after ${effectiveTimeoutMs}ms`,
        });
      }

      const result = outcome.value;
      if (spec.output) {
        const checked = spec.output.safeParse(result);
        if (!checked.success) {
          return this.reportCall(normalized, ctx, t0, {
            ok: false,
            code: 'INVALID_RESULT',
            error: `Handler output validation failed for ${normalized}`,
          });
        }
        return this.reportCall(normalized, ctx, t0, { ok: true, data: checked.data });
      }
      return this.reportCall(normalized, ctx, t0, { ok: true, data: result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : 'INTERNAL_ERROR';
      return this.reportCall(normalized, ctx, t0, { ok: false, code, error: message });
    } finally {
      if (timer !== null) clearTimeout(timer);
      if (ctx.signal) ctx.signal.removeEventListener('abort', onParentAbort);
    }
  }
}

/**
 * Splits a UTF-16 JS string into chunks no larger than `limit` code units
 * without ever splitting a UTF-16 surrogate pair across chunk boundaries.
 */
export function splitSurrogateSafeChunks(text: string, limit = CDP_REPLY_CHUNK_CHARS): string[] {
  const safeLimit = Number.isInteger(limit) && limit > 0 ? limit : CDP_REPLY_CHUNK_CHARS;
  if (text.length <= safeLimit) {
    return [text];
  }
  const chunks: string[] = [];
  for (let offset = 0; offset < text.length; ) {
    let end = Math.min(offset + safeLimit, text.length);
    if (end < text.length) {
      const lastCode = text.charCodeAt(end - 1);
      const nextCode = text.charCodeAt(end);
      // High surrogate (0xD800..0xDBFF) followed by low surrogate (0xDC00..0xDFFF)
      if (lastCode >= 0xd800 && lastCode <= 0xdbff && nextCode >= 0xdc00 && nextCode <= 0xdfff) {
        end += 1;
      }
    }
    chunks.push(text.slice(offset, end));
    offset = end;
  }
  return chunks;
}

/**
 * Sends a JSON-serialized host RPC reply back to a renderer context,
 * automatically switching to surrogate-pair-safe 4 MiB chunked transfer
 * to stay well below V8/WebSocket frame limits.
 */
export async function sendHostReply(
  client: CdpEvalSender,
  contextId: number | undefined,
  requestId: string | number,
  reply: unknown,
  options: SendHostReplyOptions = {},
): Promise<SendHostReplyResult> {
  const idJson = JSON.stringify(requestId);
  const limit =
    Number.isInteger(options.chunkChars) && (options.chunkChars ?? 0) > 0
      ? (options.chunkChars as number)
      : CDP_REPLY_CHUNK_CHARS;
  const receiveGlobal = options.receiveGlobal ?? '__agyOasisReceive';
  const receiveChunkGlobal = options.receiveChunkGlobal ?? '__agyOasisReceiveChunk';

  let serialized: string;
  try {
    const raw = JSON.stringify(reply);
    serialized = raw === undefined ? 'null' : raw;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to serialize RPC reply';
    serialized = JSON.stringify({ ok: false, code: 'SERIALIZE_ERROR', error: msg });
  }

  const baseParams: Record<string, unknown> =
    typeof contextId === 'number' && Number.isInteger(contextId) ? { contextId } : {};

  if (serialized.length <= limit) {
    await client.send('Runtime.evaluate', {
      ...baseParams,
      expression: `globalThis[${JSON.stringify(receiveGlobal)}]?.(${idJson},${serialized})`,
    }, 15_000);
    return { chunked: false, chunks: 1, aborted: false };
  }

  const chunks = splitSurrogateSafeChunks(serialized, limit);
  let sentAny = false;
  try {
    for (let i = 0; i < chunks.length; i += 1) {
      const res = (await client.send('Runtime.evaluate', {
        ...baseParams,
        expression: `globalThis[${JSON.stringify(receiveChunkGlobal)}]?.(${idJson},${i},${chunks.length},${JSON.stringify(chunks[i])})`,
        returnByValue: true,
      }, 15_000)) as { result?: { value?: unknown } } | undefined;
      sentAny = true;
      if (res?.result?.value === 'abort') {
        return { chunked: true, chunks: i + 1, aborted: true };
      }
    }
    return { chunked: true, chunks: chunks.length, aborted: false };
  } catch (err) {
    if (sentAny) {
      await client
        .send('Runtime.evaluate', {
          ...baseParams,
          expression: `globalThis[${JSON.stringify(receiveChunkGlobal)}]?.(${idJson},-1,0,"")`,
        })
        .catch(() => {});
    }
    throw err;
  }
}
