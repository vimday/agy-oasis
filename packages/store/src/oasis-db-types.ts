export interface StoredRequestEvent {
  id: string;
  conversationId: string;
  source: string;
  sourceId?: string;
  sourceLabel?: string;
  accountEmail?: string;
  projectName?: string;
  projectPath?: string;
  model: string;
  responseModel?: string;
  responseModelFull?: string;
  requestedModel?: string;
  modelEnum?: number | null;
  modelEnumName?: string;
  apiProvider?: number | null;
  serviceTier?: string;
  role?: string;
  kind?: string;
  stepIndex?: number | null;
  timestampMs: number;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  responseTokens: number;
  ttftMs?: number | null;
  streamingMs?: number | null;
  durationMs?: number | null;
  tpsDurationMs?: number | null;
  tps?: number | null;
  wholeTps?: number | null;
  tpsMode?: string | null;
  costUsd?: number | null;
  status: string;
  error?: string;
  retries?: number;
  retryErrors?: string[];
  extra?: Record<string, unknown>;
}

export interface StoredQuotaSample {
  id: string;
  resetTimeMs: number;
  accountEmail: string;
  bucketId: string;
  window: '5h' | 'weekly';
  active: boolean;
  lastAtMs: number;
  data: Record<string, unknown>;
}

export interface StoredQuotaSnapshot {
  accountEmail: string;
  observedAtMs: number;
  groups: unknown[];
  buckets: unknown[];
  official?: Record<string, unknown> | null;
}

export interface StoredAccountTimelineEntry {
  email: string;
  sinceMs: number;
}

export type FocusRequest = Pick<StoredRequestEvent,
  'id' | 'conversationId' | 'timestampMs' | 'inputTokens' | 'cacheReadTokens' | 'outputTokens'>;

export interface StoredFocusDaily {
  dateKey: string;
  keystrokes: number;
  typedChars: number;
  inputTokens: number;
  cacheTokens: number;
  outputTokens: number;
  activeSeconds: number;
  turns: number;
  hourly: Record<string, {
    keystrokes: number;
    typedChars: number;
    inputTokens: number;
    cacheTokens: number;
    outputTokens: number;
    activeSeconds: number;
    activeSpans?: [number, number][];
    turns: number;
  }>;
  updatedAtMs: number;
}

export interface StoredTranslationEntry {
  cacheKey: string;
  sourceLang: string;
  targetLang: string;
  provider: string;
  translatedText: string;
  createdAtMs: number;
  lastUsedAtMs: number;
}

export interface StoredTitleEntry {
  conversationId: string;
  sourceTitle: string;
  targetLang: string;
  translatedTitle: string;
  updatedAtMs: number;
}

export interface StoredAccountMeta {
  id: string;
  scope: string;
  email: string;
  name?: string;
  alias?: string;
  avatarUrl?: string;
  tier?: Record<string, unknown>;
  availableModels?: string[];
  disabled?: boolean;
  lastUsedAtMs?: number | null;
  syncedAtMs?: number | null;
  extra?: Record<string, unknown>;
  updatedAtMs: number;
}

export interface StoredHookEvent {
  id?: number;
  eventName: string;
  conversationId?: string;
  transcriptPath?: string;
  modelName?: string;
  cwd?: string;
  toolName?: string;
  toolCallId?: string;
  stepIdx?: number | null;
  invocationNum?: number | null;
  errorText?: string;
  terminationReason?: string;
  fullyIdle?: boolean | null;
  continuationActive?: boolean | null;
  tsMs: number;
  raw?: Record<string, unknown>;
}

export interface StoredExternalWorker {
  workerId: string;
  backend: string;
  ownerConversationId?: string;
  status: string;
  label?: string;
  cwd?: string;
  pid?: number | null;
  createdAtMs: number;
  updatedAtMs: number;
  finishedAtMs?: number | null;
  result?: unknown;
  meta?: Record<string, unknown>;
}

export interface StoredScanWatermark {
  sourceKey: string;
  stamp: string;
  lastScannedAtMs: number;
  extra?: Record<string, unknown>;
}
