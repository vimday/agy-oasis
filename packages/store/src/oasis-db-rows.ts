import type {
  StoredAccountMeta,
  StoredAccountTimelineEntry,
  StoredExternalWorker,
  StoredFocusDaily,
  StoredHookEvent,
  StoredQuotaSample,
  StoredQuotaSnapshot,
  StoredRequestEvent,
  StoredScanWatermark,
  StoredTitleEntry,
  StoredTranslationEntry,
} from './oasis-db-types.js';

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapRequestEventRow(r: Record<string, unknown>): StoredRequestEvent {
  const extra = safeJsonParse<Record<string, unknown>>(r.extra_json, {});
  return {
    id: String(r.id),
    conversationId: String(r.conversation_id),
    source: String(r.source),
    sourceId: String(r.source_id || ''),
    sourceLabel: String(r.source_label || ''),
    accountEmail: String(r.account_email || ''),
    projectName: String(r.project_name || ''),
    projectPath: String(r.project_path || ''),
    model: String(r.model || ''),
    responseModel: String(r.response_model || ''),
    responseModelFull: String(r.response_model_full || ''),
    requestedModel: typeof extra.requestedModel === 'string' ? extra.requestedModel : '',
    modelEnum: r.model_enum != null ? Number(r.model_enum) : null,
    modelEnumName: typeof extra.modelEnumName === 'string' ? extra.modelEnumName : '',
    apiProvider: r.api_provider != null ? Number(r.api_provider) : null,
    serviceTier: String(r.service_tier || ''),
    role: String(r.role || ''),
    kind: String(r.kind || ''),
    stepIndex: r.step_index != null ? Number(r.step_index) : null,
    timestampMs: Number(r.timestamp_ms),
    inputTokens: Number(r.input_tokens),
    cacheReadTokens: Number(r.cache_read_tokens),
    outputTokens: Number(r.output_tokens),
    thinkingTokens: Number(r.thinking_tokens),
    responseTokens: Number(r.response_tokens),
    ttftMs: r.ttft_ms != null ? Number(r.ttft_ms) : null,
    streamingMs: r.streaming_ms != null ? Number(r.streaming_ms) : null,
    durationMs: r.duration_ms != null ? Number(r.duration_ms) : null,
    tpsDurationMs: r.tps_duration_ms != null ? Number(r.tps_duration_ms) : null,
    tps: r.tps != null ? Number(r.tps) : null,
    wholeTps: r.whole_tps != null ? Number(r.whole_tps) : null,
    tpsMode: r.tps_mode != null ? String(r.tps_mode) : null,
    costUsd: r.cost_usd != null ? Number(r.cost_usd) : null,
    status: String(r.status || 'recorded'),
    error: String(r.error || ''),
    retries: Number(r.retries || 0),
    retryErrors: safeJsonParse<string[]>(r.retry_errors_json, []),
    extra,
  };
}

export function mapQuotaSampleRow(r: Record<string, unknown>): StoredQuotaSample {
  return {
    id: String(r.id),
    resetTimeMs: Number(r.reset_time_ms),
    accountEmail: String(r.account_email || ''),
    bucketId: String(r.bucket_id),
    window: r.window === 'weekly' ? 'weekly' : '5h',
    active: Number(r.active) === 1,
    lastAtMs: Number(r.last_at_ms),
    data: safeJsonParse<Record<string, unknown>>(r.data_json, {}),
  };
}

export function mapQuotaSnapshotRow(r: Record<string, unknown>): StoredQuotaSnapshot {
  return {
    accountEmail: String(r.account_email),
    observedAtMs: Number(r.observed_at_ms),
    groups: safeJsonParse<unknown[]>(r.groups_json, []),
    buckets: safeJsonParse<unknown[]>(r.buckets_json, []),
    official: safeJsonParse<Record<string, unknown> | null>(r.official_json, null),
  };
}

export function mapTimelineRow(r: Record<string, unknown>): StoredAccountTimelineEntry {
  return { email: String(r.email), sinceMs: Number(r.since_ms) };
}

export function mapFocusDailyRow(r: Record<string, unknown>, forUpdate = false): StoredFocusDaily {
  const rawHourly = safeJsonParse<unknown>(r.hourly_json, {});
  const hourly: StoredFocusDaily['hourly'] = rawHourly && typeof rawHourly === 'object' && !Array.isArray(rawHourly)
    ? (rawHourly as StoredFocusDaily['hourly'])
    : {};
  // Only the clock's read-modify-write path needs interval boundaries.
  if (!forUpdate) {
    for (const hour of Object.values(hourly)) {
      if (hour && typeof hour === 'object' && !Array.isArray(hour)) delete hour.activeSpans;
    }
  }
  return {
    dateKey: String(r.date_key),
    keystrokes: Number(r.keystrokes),
    typedChars: Number(r.typed_chars),
    inputTokens: Number(r.input_tokens),
    cacheTokens: Number(r.cache_tokens),
    outputTokens: Number(r.output_tokens),
    activeSeconds: Number(r.active_seconds),
    turns: Number(r.turns),
    hourly,
    updatedAtMs: Number(r.updated_at_ms),
  };
}

export function mapTranslationRow(r: Record<string, unknown>, lastUsedAtMs: number): StoredTranslationEntry {
  return {
    cacheKey: String(r.cache_key),
    sourceLang: String(r.source_lang),
    targetLang: String(r.target_lang),
    provider: String(r.provider),
    translatedText: String(r.translated_text),
    createdAtMs: Number(r.created_at_ms),
    lastUsedAtMs,
  };
}

export function mapTitleRow(r: Record<string, unknown>): StoredTitleEntry {
  return {
    conversationId: String(r.conversation_id),
    sourceTitle: String(r.source_title),
    targetLang: String(r.target_lang),
    translatedTitle: String(r.translated_title),
    updatedAtMs: Number(r.updated_at_ms),
  };
}

export function mapAccountMetaRow(r: Record<string, unknown>): StoredAccountMeta {
  return {
    id: String(r.id),
    scope: String(r.scope),
    email: String(r.email),
    name: String(r.name),
    alias: String(r.alias),
    avatarUrl: String(r.avatar_url),
    tier: safeJsonParse<Record<string, unknown>>(r.tier_json, {}),
    availableModels: safeJsonParse<string[]>(r.available_models_json, []),
    disabled: Number(r.disabled) === 1,
    lastUsedAtMs: r.last_used_at_ms != null ? Number(r.last_used_at_ms) : null,
    syncedAtMs: r.synced_at_ms != null ? Number(r.synced_at_ms) : null,
    extra: safeJsonParse<Record<string, unknown>>(r.extra_json, {}),
    updatedAtMs: Number(r.updated_at_ms),
  };
}

export function mapHookEventRow(r: Record<string, unknown>): StoredHookEvent {
  return {
    id: Number(r.id),
    eventName: String(r.event_name),
    conversationId: String(r.conversation_id),
    transcriptPath: String(r.transcript_path),
    modelName: String(r.model_name),
    cwd: String(r.cwd),
    toolName: String(r.tool_name),
    toolCallId: String(r.tool_call_id),
    stepIdx: r.step_idx != null ? Number(r.step_idx) : null,
    invocationNum: r.invocation_num != null ? Number(r.invocation_num) : null,
    errorText: String(r.error_text),
    terminationReason: String(r.termination_reason),
    fullyIdle: r.fully_idle == null ? null : Number(r.fully_idle) === 1,
    continuationActive: r.continuation_active == null ? null : Number(r.continuation_active) === 1,
    tsMs: Number(r.ts_ms),
    raw: safeJsonParse<Record<string, unknown>>(r.raw_json, {}),
  };
}

export function mapExternalWorkerRow(r: Record<string, unknown>): StoredExternalWorker {
  return {
    workerId: String(r.worker_id),
    backend: String(r.backend),
    ownerConversationId: String(r.owner_conversation_id),
    status: String(r.status),
    label: String(r.label),
    cwd: String(r.cwd),
    pid: r.pid != null ? Number(r.pid) : null,
    createdAtMs: Number(r.created_at_ms),
    updatedAtMs: Number(r.updated_at_ms),
    finishedAtMs: r.finished_at_ms != null ? Number(r.finished_at_ms) : null,
    result: safeJsonParse<unknown>(r.result_json, undefined),
    meta: safeJsonParse<Record<string, unknown>>(r.meta_json, {}),
  };
}

export function mapScanWatermarkRow(r: Record<string, unknown>): StoredScanWatermark {
  return {
    sourceKey: String(r.source_key),
    stamp: String(r.stamp),
    lastScannedAtMs: Number(r.last_scanned_at_ms),
    extra: safeJsonParse<Record<string, unknown>>(r.extra_json, {}),
  };
}
