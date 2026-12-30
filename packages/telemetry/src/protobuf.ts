import {
  decodeFields,
  decodePackedVarints,
  decodeTimestampMs,
  firstNumber,
  firstValue,
  nestedFields,
  stringField,
} from './protobuf-wire.js';

export * from './protobuf-wire.js';

/** Verified Antigravity model enum map (2.31–2.42+). */
export const KNOWN_MODEL_ENUMS: ReadonlyMap<number, string> = new Map<number, string>([
  [342, 'GPT-OSS 120B (Medium)'],
  [1016, 'Gemini 3.1 Pro (High)'],
  [1018, 'Gemini 2.5 Pro'],
  [1026, 'Claude Opus 4.6 (Thinking)'],
  [1035, 'Claude Sonnet 4.6 (Thinking)'],
  [1050, 'Gemini 2.5 Flash'],
  [1071, 'Gemini 3.6 Flash (High)'],
  [1132, 'Gemini 3.5 Flash (High)'],
  [1148, 'Gemini 2.5 Pro'],
  [1198, 'Gemini 2.5 Flash'],
  [1298, 'Gemini 3.7 Flash'],
  [1318, 'Gemini 3.8 Flash (High)'],
  [1319, 'Gemini 3.8 Flash (Medium)'],
  [1320, 'Gemini 3.8 Flash (Low)'],
  [1401, 'Claude Opus 5.5 (Medium)'],
  [1402, 'Claude Opus 5.5 (High)'],
  [1405, 'Claude Sonnet 5.5 (High)'],
  [1417, 'Gemini 4 Argon (High)'],
  [1418, 'Gemini 4 Argon (Medium)'],
  [1419, 'Gemini 4 Argon (Low)'],
  [1427, 'Gemini 4 Carbon (High)'],
  [1437, 'Gemini 4 Carbon (Medium)'],
  [1438, 'Gemini 4 Carbon (Low)'],
  [1525, 'Gemini 4 Hydrogen (High)'],
  [1526, 'Gemini 4 Hydrogen (Medium)'],
  [1527, 'Gemini 4 Hydrogen (Low)'],
  [1528, 'Gemini 4 Hydrogen (XHigh)'],
  [1530, 'Gemini 4 Hydrogen (High)'],
  [1531, 'Gemini 4 Hydrogen (XHigh)'],
  [1532, 'Gemini 4 Neon (High)'],
  [1533, 'Gemini 4 Neon (Medium)'],
  [1534, 'Gemini 4 Neon (Low)'],
  [1535, 'Gemini 4 Neon (XHigh)'],
  [1537, 'Orchestrator (Neon)'],
  [1562, 'Gemini Helium (XHigh)'],
  [1667, 'Orchestrator (Carbon)'],
  [1668, 'Orchestrator (Argon)'],
  [1669, 'Gemini 4 Hydrogen (Orchestrator)'],
  [1681, 'Orchestrator (Argon)'],
]);

/** Verified placeholder/internal model string aliases -> canonical human-readable names. */
export const MODEL_PLACEHOLDER_ALIASES: ReadonlyMap<string, string> = new Map<string, string>([
  ['model_placeholder_m18', 'Gemini 2.5 Pro'],
  ['model_placeholder_m26', 'Claude Opus 4.6 (Thinking)'],
  ['model_placeholder_m35', 'Claude Sonnet 4.6 (Thinking)'],
  ['model_placeholder_m50', 'Gemini 2.5 Flash'],
  ['model_placeholder_m148', 'Gemini 2.5 Pro'],
  ['model_placeholder_m198', 'Gemini 2.5 Flash'],
  ['model_placeholder_m318', 'Gemini 3.8 Flash (High)'],
  ['model_placeholder_m319', 'Gemini 3.8 Flash (Medium)'],
  ['model_placeholder_m320', 'Gemini 3.8 Flash (Low)'],
  ['model_placeholder_m405', 'Claude Sonnet 5.5 (High)'],
  ['model_placeholder_m417', 'Gemini 4 Argon (High)'],
  ['model_placeholder_m418', 'Gemini 4 Argon (Medium)'],
  ['model_placeholder_m419', 'Gemini 4 Argon (Low)'],
  ['model_placeholder_m427', 'Gemini 4 Carbon (High)'],
  ['model_placeholder_m437', 'Gemini 4 Carbon (Medium)'],
  ['model_placeholder_m438', 'Gemini 4 Carbon (Low)'],
  ['model_placeholder_m525', 'Gemini 4 Hydrogen (High)'],
  ['model_placeholder_m526', 'Gemini 4 Hydrogen (Medium)'],
  ['model_placeholder_m527', 'Gemini 4 Hydrogen (Low)'],
  ['model_placeholder_m528', 'Gemini 4 Hydrogen (XHigh)'],
  ['model_placeholder_m532', 'Gemini 4 Neon (High)'],
  ['model_placeholder_m533', 'Gemini 4 Neon (Medium)'],
  ['model_placeholder_m534', 'Gemini 4 Neon (Low)'],
  ['model_placeholder_m535', 'Gemini 4 Neon (XHigh)'],
  ['model_placeholder_m537', 'Orchestrator (Neon)'],
  ['model_placeholder_m562', 'Gemini Helium (XHigh)'],
  ['model_placeholder_m667', 'Orchestrator (Carbon)'],
  ['model_placeholder_m669', 'Gemini 4 Hydrogen (Orchestrator)'],
  ['model_placeholder_m681', 'Orchestrator (Argon)'],
  ['gemini-pro-orchestrator-neon', 'Orchestrator (Neon)'],
  ['gemini-pro-orchestrator', 'Orchestrator (Carbon)'],
  ['gemini-pro-orchestrator-argon', 'Orchestrator (Argon)'],
  ['gemini-pro-orchestrator-g1-pro', 'Orchestrator (Argon)'],
  ['gemini-flash-worker-agy', 'Gemini 4 Hydrogen (Orchestrator)'],
  ['model_openai_gpt_oss_120b_medium', 'GPT-OSS 120B (Medium)'],
  ['model_google_gemini_internal_byom', 'Gemini (Internal BYOM)'],
]);

export function normalizeModelName(raw: string | null | undefined): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const stripped = trimmed.replace(/^word\//i, '');
  return MODEL_PLACEHOLDER_ALIASES.get(stripped.toLowerCase()) ?? stripped;
}

export interface DecodedContextCategoryChild {
  label: string;
  tokens: number;
}

export interface DecodedContextCategory {
  key: string;
  label: string;
  tokens: number;
  children: DecodedContextCategoryChild[];
  tone: 'active' | 'free';
}

export interface DecodedGenerationContext {
  usedTokens: number;
  maxTokens: number;
  categories: DecodedContextCategory[];
}

export interface DecodedGeneration {
  index?: number;
  executionId: string;
  error: string;
  stepIndices: number[];
  modelName: string;
  responseModel: string;
  responseModelFull: string;
  requestedModel: string;
  modelEnumName: string;
  apiProvider: number | null;
  serviceTier: string;
  modelEnum: number | null;
  executionModelEnum: number | null;
  role: '' | 'execution' | 'planner';
  providerInputTokens: number | null;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  responseTokens: number;
  requestId: string;
  retries: number;
  retryErrors: string[];
  ttftMs: number | null;
  streamingMs: number | null;
  context: DecodedGenerationContext | null;
}

/** Field numbers verified against Antigravity 2.31+ bundled descriptors. */
export function decodeGeneration(bytes: Uint8Array | Buffer): DecodedGeneration {
  const generation = decodeFields(bytes);
  const chat = nestedFields(generation, 1); // CortexStepGeneratorMetadata.chat_model
  const plannerConfig = nestedFields(generation, 3); // CascadePlannerConfig
  const planExecute = nestedFields(plannerConfig, 60); // PlanExecuteConfig
  const usage = nestedFields(chat, 4); // ChatModelMetadata.usage
  const start = nestedFields(chat, 9);
  const context = nestedFields(start, 10); // ChatStartMetadata.context_window_metadata
  const breakdown = nestedFields(context, 3);
  const modelEnum = firstNumber(chat, 3, 0) || null;
  const executionModelEnum = firstNumber(planExecute, 1, 0) || null;

  let requestId = '';
  let modelEnumName = '';
  for (const entryBuf of chat.get(20) ?? []) {
    if (!Buffer.isBuffer(entryBuf)) continue;
    const entry = decodeFields(entryBuf);
    const k = stringField(entry, 1);
    if (k === 'request_id') requestId = stringField(entry, 2);
    else if (k === 'model_enum') modelEnumName = stringField(entry, 2);
  }

  const retryErrors: string[] = [];
  for (const errBuf of chat.get(17) ?? []) {
    if (!Buffer.isBuffer(errBuf)) continue;
    const msg = stringField(decodeFields(errBuf), 3);
    if (msg) retryErrors.push(msg);
  }

  const maxTokens = firstNumber(context, 4, 0);
  let decodedContext: DecodedGenerationContext | null = null;
  if (maxTokens > 0) {
    const categories: DecodedContextCategory[] = [];
    const groupBufs = breakdown.get(1) ?? [];
    for (let index = 0; index < groupBufs.length; index++) {
      const groupBuf = groupBufs[index];
      if (!Buffer.isBuffer(groupBuf)) continue;
      const group = decodeFields(groupBuf);
      const children: DecodedContextCategoryChild[] = [];
      for (const childBuf of group.get(5) ?? []) {
        if (!Buffer.isBuffer(childBuf)) continue;
        const child = decodeFields(childBuf);
        children.push({ label: stringField(child, 1), tokens: firstNumber(child, 3, 0) });
      }
      categories.push({
        key: `group-${index}`,
        label: stringField(group, 1),
        tokens: firstNumber(group, 4, 0),
        children,
        tone: 'active',
      });
    }
    decodedContext = { usedTokens: firstNumber(context, 1, 0), maxTokens, categories };
  }

  const inputTokens = firstNumber(usage, 2, 0);
  const cacheReadTokens = firstNumber(usage, 5, 0);
  return {
    executionId: stringField(generation, 4),
    error: stringField(generation, 5),
    stepIndices: decodePackedVarints(generation.get(2)),
    modelName: normalizeModelName(stringField(chat, 21) || stringField(chat, 19)) || (modelEnum != null ? (KNOWN_MODEL_ENUMS.get(modelEnum) ?? '') : ''),
    responseModel: stringField(chat, 19),
    responseModelFull: stringField(chat, 22),
    requestedModel: stringField(plannerConfig, 28),
    modelEnumName,
    apiProvider: firstNumber(usage, 6, 0) || null,
    serviceTier: stringField(usage, 13),
    modelEnum,
    executionModelEnum,
    role: executionModelEnum ? (modelEnum === executionModelEnum ? 'execution' : 'planner') : '',
    providerInputTokens: usage.has(2) || usage.has(5) ? inputTokens + cacheReadTokens : null,
    inputTokens,
    cacheReadTokens,
    outputTokens: firstNumber(usage, 3, 0),
    thinkingTokens: firstNumber(usage, 9, 0),
    responseTokens: firstNumber(usage, 10, 0),
    requestId,
    retries: firstNumber(chat, 14, 0),
    retryErrors,
    ttftMs: decodeTimestampMs(firstValue(chat, 11)),
    streamingMs: decodeTimestampMs(firstValue(chat, 12)),
    context: decodedContext,
  };
}

export function estimateTextTokens(text = ''): number {
  if (!text) return 0;
  let cjk = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef)
    ) cjk++;
  }
  return Math.ceil(cjk * 1.15 + (text.length - cjk) / 3.8);
}

export function decodeCheckpointTokens(stepPayload: Uint8Array | Buffer | null | undefined): number {
  if (!stepPayload || stepPayload.length === 0) return 0;
  try {
    const cp = nestedFields(decodeFields(stepPayload), 30);
    if (!cp.size) return 0;
    let tokens = estimateTextTokens(stringField(cp, 5));
    for (const reqBuf of cp.get(30) ?? []) {
      if (Buffer.isBuffer(reqBuf)) tokens += estimateTextTokens(stringField(decodeFields(reqBuf), 1));
    }
    tokens += Math.min((cp.get(14) ?? []).length, 200) * 35;
    return tokens > 0 ? Math.max(500, tokens) : 0;
  } catch {
    return 0;
  }
}

export function classifyCheckpoint(
  stepPayload: Uint8Array | Buffer | null | undefined,
  options: { status?: number | null; hasStatus?: boolean; hasPayload?: boolean } = {},
): { isCompaction: boolean; summaryTokens: number } {
  const { status = null, hasStatus = false, hasPayload = true } = options;
  if (!hasPayload) return { isCompaction: !hasStatus || status === 3 || status === 5, summaryTokens: 0 };
  if (stepPayload && stepPayload.length > 0) {
    try {
      const cp = nestedFields(decodeFields(stepPayload), 30);
      if (cp.size > 0) {
        return stringField(cp, 5)
          ? { isCompaction: true, summaryTokens: decodeCheckpointTokens(stepPayload) }
          : { isCompaction: false, summaryTokens: 0 };
      }
      if (hasStatus && status === 5) return { isCompaction: true, summaryTokens: 0 };
      return { isCompaction: false, summaryTokens: 0 };
    } catch {
      return { isCompaction: false, summaryTokens: 0 };
    }
  }
  return { isCompaction: Boolean(hasStatus && status === 5), summaryTokens: 0 };
}
