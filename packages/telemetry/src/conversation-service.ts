import { resolveLanguageServerEndpoint, type LanguageServerEndpoint } from './ls-quota.js';

const CONVERSATION_SERVICE_PREFIX = '/product.v1.ConversationService/';
const MAX_CONVERSATION_RPC_BYTES = 2 * 1024 * 1024;

export type ConversationRunState = 'RUN_STATE_IDLE' | 'RUN_STATE_RUNNING' | 'RUN_STATE_CANCELLING' | string;

export interface AntigravityConversationMetadata {
  createTime?: string;
  projectId?: string;
  environmentId?: string;
  parentConversationId?: string;
  rootConversationId?: string;
  tags?: string[];
}

export interface AntigravityConversationAnnotations {
  title?: string;
  tags?: string[];
  archived?: boolean;
  pinned?: boolean;
  starred?: boolean;
  conversationGroupId?: string;
}

export interface AntigravityConversationState {
  summary?: string;
  runState?: ConversationRunState;
  updateTime?: string;
}

export interface AntigravityConversation {
  id: string;
  metadata?: AntigravityConversationMetadata;
  annotations?: AntigravityConversationAnnotations;
  state?: AntigravityConversationState;
}

export interface ListConversationsRequest {
  pageSize?: number;
  pageToken?: string;
  projectId?: string;
  parentConversationId?: string;
  tags?: string[];
  includeArchived?: boolean;
}

export interface ListConversationsResponse {
  conversations: AntigravityConversation[];
  nextPageToken?: string;
}

export interface CreateConversationRequest {
  projectId?: string;
  environmentId?: string;
  title?: string;
  tags?: string[];
  model?: string;
  prompt?: Array<{ text: string }>;
}

export interface ConversationServiceOptions {
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const asObj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

async function callConversationRpc(
  endpoint: LanguageServerEndpoint,
  method: string,
  body: Record<string, unknown>,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<unknown | null> {
  try {
    const res = await fetchImpl(`${endpoint.baseUrl}${CONVERSATION_SERVICE_PREFIX}${method}`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': endpoint.csrfToken,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const cl = Number(res.headers?.get?.('content-length') ?? '');
    if (Number.isFinite(cl) && cl > MAX_CONVERSATION_RPC_BYTES) { await res.body?.cancel?.().catch(() => {}); return null; }
    let text: string;
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_CONVERSATION_RPC_BYTES) { await reader.cancel().catch(() => {}); return null; }
          chunks.push(value);
        }
      }
      text = Buffer.concat(chunks).toString('utf8');
    } else {
      text = await res.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_CONVERSATION_RPC_BYTES) return null;
    }
    return text ? (JSON.parse(text) as unknown) : {};
  } catch {
    return null;
  }
}

function parseConversation(raw: unknown): AntigravityConversation | null {
  const obj = asObj(raw);
  if (!obj || typeof obj.id !== 'string' || !obj.id.trim()) return null;
  return obj as unknown as AntigravityConversation;
}

function resolveOpts(opts?: ConversationServiceOptions): {
  endpoint: LanguageServerEndpoint | null;
  timeoutMs: number;
  fetchImpl: typeof fetch;
} {
  return {
    endpoint: resolveLanguageServerEndpoint(opts?.env ?? process.env),
    timeoutMs: Math.max(500, Math.min(30_000, opts?.timeoutMs ?? 5000)),
    fetchImpl: opts?.fetchImpl ?? fetch,
  };
}

/** Zero-CDP Connect HTTP+JSON client for Antigravity's local `product.v1.ConversationService`. */
export async function listConversations(
  req: ListConversationsRequest = {},
  opts?: ConversationServiceOptions,
): Promise<ListConversationsResponse | null> {
  const { endpoint, timeoutMs, fetchImpl } = resolveOpts(opts);
  if (!endpoint) return null;
  const body: Record<string, unknown> = {};
  if (typeof req.pageSize === 'number' && Number.isFinite(req.pageSize)) {
    body.pageSize = Math.max(1, Math.min(100, Math.floor(req.pageSize)));
  }
  if (typeof req.pageToken === 'string' && req.pageToken) body.pageToken = req.pageToken;
  if (typeof req.projectId === 'string' && req.projectId) body.projectId = req.projectId;
  if (typeof req.parentConversationId === 'string') body.parentConversationId = req.parentConversationId;
  if (Array.isArray(req.tags) && req.tags.length > 0) body.tags = req.tags;
  if (typeof req.includeArchived === 'boolean') body.includeArchived = req.includeArchived;

  const raw = await callConversationRpc(endpoint, 'ListConversations', body, timeoutMs, fetchImpl);
  const obj = asObj(raw);
  if (!obj) return null;
  const list = Array.isArray(obj.conversations)
    ? obj.conversations.map(parseConversation).filter((c): c is AntigravityConversation => Boolean(c))
    : [];
  const nextPageToken = typeof obj.nextPageToken === 'string' && obj.nextPageToken ? obj.nextPageToken : undefined;
  return nextPageToken ? { conversations: list, nextPageToken } : { conversations: list };
}

export async function getConversation(
  conversationId: string,
  opts?: ConversationServiceOptions,
): Promise<AntigravityConversation | null> {
  const id = typeof conversationId === 'string' ? conversationId.trim() : '';
  const { endpoint, timeoutMs, fetchImpl } = resolveOpts(opts);
  if (!endpoint || !id) return null;
  const raw = await callConversationRpc(endpoint, 'GetConversation', { conversationId: id }, timeoutMs, fetchImpl);
  const obj = asObj(raw);
  return parseConversation(obj?.conversation ?? obj);
}

export async function createConversation(
  req: CreateConversationRequest = {},
  opts?: ConversationServiceOptions,
): Promise<AntigravityConversation | null> {
  const { endpoint, timeoutMs, fetchImpl } = resolveOpts(opts);
  if (!endpoint) return null;
  const body: Record<string, unknown> = {};
  if (req.projectId) body.projectId = req.projectId;
  if (req.environmentId && req.projectId) body.environmentId = req.environmentId;
  if (req.title) body.title = req.title;
  if (req.tags?.length) body.tags = req.tags;
  if (req.model) body.model = req.model;
  if (req.prompt?.length) body.prompt = req.prompt;

  const raw = await callConversationRpc(endpoint, 'CreateConversation', body, timeoutMs, fetchImpl);
  const obj = asObj(raw);
  return parseConversation(obj?.conversation ?? obj);
}

export async function updateConversation(
  conversationId: string,
  annotations: AntigravityConversationAnnotations,
  opts?: ConversationServiceOptions,
): Promise<AntigravityConversation | null> {
  const id = typeof conversationId === 'string' ? conversationId.trim() : '';
  const { endpoint, timeoutMs, fetchImpl } = resolveOpts(opts);
  if (!endpoint || !id) return null;
  const raw = await callConversationRpc(
    endpoint,
    'UpdateConversation',
    { conversationId: id, annotations },
    timeoutMs,
    fetchImpl,
  );
  const obj = asObj(raw);
  return parseConversation(obj?.conversation ?? obj);
}

export async function deleteConversation(
  conversationId: string,
  opts?: ConversationServiceOptions,
): Promise<boolean> {
  const id = typeof conversationId === 'string' ? conversationId.trim() : '';
  const { endpoint, timeoutMs, fetchImpl } = resolveOpts(opts);
  if (!endpoint || !id) return false;
  const raw = await callConversationRpc(endpoint, 'DeleteConversation', { conversationId: id }, timeoutMs, fetchImpl);
  return raw !== null;
}

export function createConversationServiceClient(opts?: ConversationServiceOptions) {
  return {
    isAvailable: () => resolveLanguageServerEndpoint(opts?.env ?? process.env) !== null,
    listConversations: (req?: ListConversationsRequest) => listConversations(req, opts),
    getConversation: (conversationId: string) => getConversation(conversationId, opts),
    createConversation: (req?: CreateConversationRequest) => createConversation(req, opts),
    updateConversation: (conversationId: string, annotations: AntigravityConversationAnnotations) =>
      updateConversation(conversationId, annotations, opts),
    deleteConversation: (conversationId: string) => deleteConversation(conversationId, opts),
  };
}
