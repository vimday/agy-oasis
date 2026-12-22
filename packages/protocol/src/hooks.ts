import { z } from 'zod';
import { OASIS_HOOK_SCHEMA_VERSION } from './path-guards.js';

export const HookEventNameSchema = z.enum([
  'SessionStart',
  'PreInvocation',
  'PreToolUse',
  'PostToolUse',
  'PostInvocation',
  'Stop',
]);
export type HookEventName = z.infer<typeof HookEventNameSchema>;

export const KnownTerminationReasonSchema = z.enum([
  'NO_TOOL_CALL',
  'MAX_INVOCATIONS',
  'MAX_FORCED_INVOCATIONS',
  'MAX_TOKEN_BUDGET_EXCEEDED',
  'ERROR',
  'USER_CANCELED',
  'TERMINAL_STEP_TYPE',
  'TERMINAL_CUSTOM_HOOK',
  'INJECTED_RESPONSE',
]);
export type KnownTerminationReason = z.infer<typeof KnownTerminationReasonSchema>;

export const HookSourceProductSchema = z.enum(['app', 'cli', 'ide', 'unknown']);
export type HookSourceProduct = z.infer<typeof HookSourceProductSchema>;

export const HookToolCallSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  args: z.record(z.unknown()).optional(),
});
export type HookToolCall = z.infer<typeof HookToolCallSchema>;

export const HookCommonInputSchema = z.object({
  conversationId: z.string().optional(),
  workspacePaths: z.array(z.string()).optional(),
  transcriptPath: z.string().optional(),
  artifactDirectoryPath: z.string().optional(),
  modelName: z.string().optional(),
  lastUserInput: z.string().optional(),
  hookEventName: HookEventNameSchema,
  cwd: z.string().optional(),
});
export type HookCommonInput = z.infer<typeof HookCommonInputSchema>;

export const SessionStartInputSchema = HookCommonInputSchema.extend({
  hookEventName: z.literal('SessionStart'),
});
export type SessionStartInput = z.infer<typeof SessionStartInputSchema>;

export const PreInvocationInputSchema = HookCommonInputSchema.extend({
  hookEventName: z.literal('PreInvocation'),
  invocationNum: z.number().int().nonnegative().optional(),
  initialNumSteps: z.number().int().nonnegative().optional(),
});
export type PreInvocationInput = z.infer<typeof PreInvocationInputSchema>;

export const PreToolUseInputSchema = HookCommonInputSchema.extend({
  hookEventName: z.literal('PreToolUse'),
  toolCall: HookToolCallSchema,
  stepIdx: z.number().int().nonnegative().optional(),
});
export type PreToolUseInput = z.infer<typeof PreToolUseInputSchema>;

export const PostToolUseInputSchema = HookCommonInputSchema.extend({
  hookEventName: z.literal('PostToolUse'),
  toolCall: HookToolCallSchema,
  stepIdx: z.number().int().nonnegative().optional(),
  error: z.union([z.string(), z.boolean(), z.null()]).optional(),
});
export type PostToolUseInput = z.infer<typeof PostToolUseInputSchema>;

export const PostInvocationInputSchema = HookCommonInputSchema.extend({
  hookEventName: z.literal('PostInvocation'),
  invocationNum: z.number().int().nonnegative().optional(),
  initialNumSteps: z.number().int().nonnegative().optional(),
});
export type PostInvocationInput = z.infer<typeof PostInvocationInputSchema>;

export const StopInputSchema = HookCommonInputSchema.extend({
  hookEventName: z.literal('Stop'),
  executionNum: z.number().int().nonnegative().optional(),
  terminationReason: z.string().optional(),
  error: z.union([z.string(), z.boolean(), z.null()]).optional(),
  fullyIdle: z.boolean().optional(),
  continuationActive: z.boolean().optional(),
});
export type StopInput = z.infer<typeof StopInputSchema>;

export const HookInputSchema = z.discriminatedUnion('hookEventName', [
  SessionStartInputSchema,
  PreInvocationInputSchema,
  PreToolUseInputSchema,
  PostToolUseInputSchema,
  PostInvocationInputSchema,
  StopInputSchema,
]);
export type HookInput = z.infer<typeof HookInputSchema>;

/**
 * Compact Hook v2 wire envelope emitted by native `agy-oasis-hook` C probe
 * and `hook-fallback.mjs` over UDS/Named Pipe/UDP or `~/.gemini/oasis/spool.jsonl`.
 */
export const HookEventEnvelopeSchema = z.object({
  v: z.literal(OASIS_HOOK_SCHEMA_VERSION),
  tsMs: z.number().int().nonnegative(),
  hookEventName: HookEventNameSchema,
  conversationId: z.string().optional(),
  transcriptPath: z.string().optional(),
  artifactDirectoryPath: z.string().optional(),
  modelName: z.string().optional(),
  cwd: z.string().optional(),
  toolCall: z
    .object({
      id: z.string().optional(),
      name: z.string().optional(),
    })
    .optional(),
  toolName: z.string().optional(),
  toolId: z.string().optional(),
  stepIdx: z.number().int().nonnegative().optional(),
  invocationNum: z.number().int().nonnegative().optional(),
  executionNum: z.number().int().nonnegative().optional(),
  error: z.union([z.string(), z.boolean(), z.object({ message: z.string().optional() }).passthrough(), z.null()]).optional(),
  terminationReason: z.string().optional(),
  fullyIdle: z.boolean().optional(),
  continuationActive: z.boolean().optional(),
  source: HookSourceProductSchema.optional(),
});
export type HookEventEnvelope = z.infer<typeof HookEventEnvelopeSchema>;

/**
 * Normalizes hook `error` values, filtering out empty strings, `null`, and `false`.
 */
export function normalizeHookError(
  value: string | boolean | { message?: string } | null | undefined,
): string | undefined {
  if (value === null || value === undefined || value === false) return undefined;
  if (value === true) return 'error';
  if (typeof value === 'object') {
    const msg = typeof value.message === 'string' ? value.message.trim() : '';
    return msg.length > 0 ? msg : 'error';
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Infers source product (`app` / `cli` / `ide` / `unknown`) from hook paths.
 */
export function inferHookSourceProduct(
  envelope: Pick<HookEventEnvelope, 'source' | 'transcriptPath' | 'artifactDirectoryPath'>,
): HookSourceProduct {
  if (envelope.source && envelope.source !== 'unknown') return envelope.source;
  const probe = `${envelope.transcriptPath ?? ''} ${envelope.artifactDirectoryPath ?? ''}`;
  if (probe.includes('antigravity-cli')) return 'cli';
  if (probe.includes('antigravity-ide')) return 'ide';
  if (probe.includes('antigravity')) return 'app';
  return 'unknown';
}

/* ---------- Strict camelCase protojson stdout output schemas ---------- */

export const InjectSystemMessageStepSchema = z
  .object({
    systemMessage: z
      .object({
        systemMessage: z.string(),
        metadata: z.record(z.unknown()).optional(),
      })
      .strict(),
  })
  .strict();

export const InjectUserMessageStepSchema = z
  .object({
    userMessage: z.string(),
  })
  .strict();

export const InjectErrorMessageStepSchema = z
  .object({
    errorMessage: z
      .object({
        userMessage: z.string(),
      })
      .strict(),
  })
  .strict();

export const InjectStepSchema = z.union([
  InjectSystemMessageStepSchema,
  InjectUserMessageStepSchema,
  InjectErrorMessageStepSchema,
]);
export type InjectStep = z.infer<typeof InjectStepSchema>;

export const EmptyHookOutputSchema = z.object({}).strict();
export type EmptyHookOutput = z.infer<typeof EmptyHookOutputSchema>;

export const SessionStartOutputSchema = z
  .object({
    injectSteps: z.array(InjectStepSchema).optional(),
  })
  .strict();
export type SessionStartOutput = z.infer<typeof SessionStartOutputSchema>;

export const PreInvocationOutputSchema = z
  .object({
    injectSteps: z.array(InjectStepSchema).optional(),
    terminationBehavior: z.enum(['', 'terminate']).optional(),
  })
  .strict();
export type PreInvocationOutput = z.infer<typeof PreInvocationOutputSchema>;

export const PreToolUseDecisionSchema = z.enum([
  'allow',
  'deny',
  'ask',
  'force_ask',
]);
export type PreToolUseDecision = z.infer<typeof PreToolUseDecisionSchema>;

export const PreToolUseOutputSchema = z
  .object({
    decision: PreToolUseDecisionSchema.optional(),
    reason: z.string().optional(),
    permissionOverrides: z.array(z.string()).optional(),
    overwrite: z.record(z.unknown()).optional(),
  })
  .strict();
export type PreToolUseOutput = z.infer<typeof PreToolUseOutputSchema>;

export const PostToolUseOutputSchema = z
  .object({
    overwriteResult: z.string().optional(),
  })
  .strict();
export type PostToolUseOutput = z.infer<typeof PostToolUseOutputSchema>;

export const PostInvocationOutputSchema = z
  .object({
    injectSteps: z.array(InjectStepSchema).optional(),
    terminationBehavior: z.enum(['', 'force_continue', 'terminate']).optional(),
  })
  .strict();
export type PostInvocationOutput = z.infer<typeof PostInvocationOutputSchema>;

export const StopOutputSchema = z
  .object({
    decision: z.string().optional(),
    reason: z.string().optional(),
  })
  .strict();
export type StopOutput = z.infer<typeof StopOutputSchema>;

export type HookOutputByEvent = {
  SessionStart: SessionStartOutput;
  PreInvocation: PreInvocationOutput;
  PreToolUse: PreToolUseOutput;
  PostToolUse: PostToolUseOutput;
  PostInvocation: PostInvocationOutput;
  Stop: StopOutput;
};
