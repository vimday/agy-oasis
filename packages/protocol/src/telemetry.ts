import { z } from 'zod';
import { CurrencyCodeSchema } from './config.js';

export const DataSourceKindSchema = z.enum([
  'app',
  'cli',
  't3',
  'orca',
  'acp',
  'ssh',
]);
export type DataSourceKind = z.infer<typeof DataSourceKindSchema>;

export const ProgressOrbModeSchema = z.enum([
  'idle',
  'solving',
  'searching',
  'working',
  'composing',
  'connecting',
  'breathing',
  'done',
  'error',
]);
export type ProgressOrbMode = z.infer<typeof ProgressOrbModeSchema>;

export const AnomalyTagSchema = z.enum([
  'cache_drop',
  'model_switch',
  'compaction',
  'rate_limit',
  'tool_error',
  'retry_loop',
]);
export type AnomalyTag = z.infer<typeof AnomalyTagSchema>;

export const ContextBreakdownSchema = z.object({
  systemTokens: z.number().int().nonnegative().default(0),
  rulesTokens: z.number().int().nonnegative().default(0),
  skillsTokens: z.number().int().nonnegative().default(0),
  historyTokens: z.number().int().nonnegative().default(0),
  toolsTokens: z.number().int().nonnegative().default(0),
  attachmentsTokens: z.number().int().nonnegative().default(0),
  totalTokens: z.number().int().nonnegative().default(0),
  maxTokens: z.number().int().positive().default(1_000_000),
  usagePct: z.number().min(0).max(100).default(0),
  compactionCount: z.number().int().nonnegative().default(0),
  lastCompactionAt: z.string().datetime().nullable().default(null),
  reconciled: z.boolean().default(false),
});
export type ContextBreakdown = z.infer<typeof ContextBreakdownSchema>;

export const TurnRecordSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  stepIdx: z.number().int().nonnegative(),
  source: DataSourceKindSchema,
  model: z.string().min(1),
  startedAt: z.number().int().nonnegative(),
  completedAt: z.number().int().nonnegative().nullable().default(null),
  ttftMs: z.number().nonnegative().nullable().default(null),
  durationMs: z.number().nonnegative().default(0),
  inputTokens: z.number().int().nonnegative().default(0),
  outputTokens: z.number().int().nonnegative().default(0),
  cacheReadTokens: z.number().int().nonnegative().default(0),
  cacheWriteTokens: z.number().int().nonnegative().default(0),
  reasoningTokens: z.number().int().nonnegative().default(0),
  decodeTps: z.number().nonnegative().default(0),
  costUsd: z.number().nonnegative().default(0),
  costKnown: z.boolean().optional(),
  anomalies: z.array(AnomalyTagSchema).default([]),
  toolNames: z.array(z.string()).default([]),
  isSubagent: z.boolean().default(false),
});
export type TurnRecord = z.infer<typeof TurnRecordSchema>;

export const ConversationMetricsSchema = z.object({
  conversationId: z.string().min(1),
  title: z.string().default(''),
  source: DataSourceKindSchema,
  workspacePath: z.string().default(''),
  model: z.string().default('unknown'),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  isActive: z.boolean().default(false),
  isWaitingUser: z.boolean().default(false),
  orbMode: ProgressOrbModeSchema.default('idle'),
  turnCount: z.number().int().nonnegative().default(0),
  subagentCount: z.number().int().nonnegative().default(0),
  unreadCount: z.number().int().nonnegative().default(0),
  context: ContextBreakdownSchema.default({}),
  totalInputTokens: z.number().int().nonnegative().default(0),
  totalOutputTokens: z.number().int().nonnegative().default(0),
  totalCacheReadTokens: z.number().int().nonnegative().default(0),
  cacheHitRate: z.number().min(0).max(1).default(0),
  avgDecodeTps: z.number().nonnegative().default(0),
  avgTtftMs: z.number().nonnegative().default(0),
  estimatedCostUsd: z.number().nonnegative().default(0),
  unpricedRequests: z.number().int().nonnegative().optional(),
  lastToolName: z.string().nullable().default(null),
  lastError: z.string().nullable().default(null),
});
export type ConversationMetrics = z.infer<typeof ConversationMetricsSchema>;

export const QuotaBucketSchema = z.object({
  id: z.string().min(1),
  label: z.string().default(''),
  window: z.string().default(''),
  remainingFraction: z.number().min(0).max(1),
  usedFraction: z.number().min(0).max(1),
  /** Omitted or null when bucket is 100% full (`remainingFraction === 1.0`). */
  resetTime: z.string().nullable().optional(),
  /** Uniform 7-day pace marker (0..1) when applicable. */
  paceExpectedFraction: z.number().min(0).max(1).nullable().optional(),
  /** Observed burn rate in percentage points per hour (e.g. 14.5 = -14.5%/h). */
  burnPctPerHour: z.number().min(0).max(1000).nullable().optional(),
  /** Projected minutes until quota exhaustion at current burn rate. */
  etaMinutes: z.number().int().min(0).max(100_000).nullable().optional(),
  /** Whether current burn rate is projected to last until the window reset. */
  willLastUntilReset: z.boolean().nullable().optional(),
});
export type QuotaBucket = z.infer<typeof QuotaBucketSchema>;

export const QuotaGroupSchema = z.object({
  id: z.string().min(1),
  label: z.string().default(''),
  buckets: z.array(QuotaBucketSchema).default([]),
});
export type QuotaGroup = z.infer<typeof QuotaGroupSchema>;

export const QuotaSnapshotSchema = z.object({
  fetchedAt: z.number().int().nonnegative(),
  source: z.enum(['agy-cli', 'language-server', 'renderer', 'merged', 'unavailable']).default('unavailable'),
  accountPlan: z.string().default('unknown'),
  /** True for Workspace Team / PAYG accounts returning informational summaries. */
  isInformational: z.boolean().default(false),
  summaryText: z.string().nullable().default(null),
  groups: z.array(QuotaGroupSchema).default([]),
  primary5h: QuotaBucketSchema.nullable().default(null),
  primary7d: QuotaBucketSchema.nullable().default(null),
});
export type QuotaSnapshot = z.infer<typeof QuotaSnapshotSchema>;

export const UsageWindowSchema = z.enum([
  'weeklyQuota',
  'today',
  '24h',
  '7d',
  '30d',
  'all',
]);
export type UsageWindow = z.infer<typeof UsageWindowSchema>;

export const UsageSeriesPointSchema = z.object({
  unpricedRequests: z.number().int().nonnegative().optional(),
  bucketKey: z.string().min(1),
  requests: z.number().int().nonnegative().default(0),
  inputTokens: z.number().int().nonnegative().default(0),
  outputTokens: z.number().int().nonnegative().default(0),
  cacheReadTokens: z.number().int().nonnegative().default(0),
  costUsd: z.number().nonnegative().default(0),
});
export type UsageSeriesPoint = z.infer<typeof UsageSeriesPointSchema>;

export const UsageBreakdownItemSchema = z.object({
  unpricedRequests: z.number().int().nonnegative().optional(),
  key: z.string().min(1),
  requests: z.number().int().nonnegative().default(0),
  inputTokens: z.number().int().nonnegative().default(0),
  outputTokens: z.number().int().nonnegative().default(0),
  cacheReadTokens: z.number().int().nonnegative().default(0),
  costUsd: z.number().nonnegative().default(0),
});
export type UsageBreakdownItem = z.infer<typeof UsageBreakdownItemSchema>;

export const UsageSummarySchema = z.object({
  unpricedRequests: z.number().int().nonnegative().optional(),
  window: UsageWindowSchema,
  currency: CurrencyCodeSchema.default('USD'),
  fxRate: z.number().positive().default(1),
  totalRequests: z.number().int().nonnegative().default(0),
  totalConversations: z.number().int().nonnegative().default(0),
  totalInputTokens: z.number().int().nonnegative().default(0),
  totalOutputTokens: z.number().int().nonnegative().default(0),
  totalCacheReadTokens: z.number().int().nonnegative().default(0),
  totalCacheWriteTokens: z.number().int().nonnegative().default(0),
  cacheHitRate: z.number().min(0).max(1).default(0),
  avgDecodeTps: z.number().nonnegative().default(0),
  avgTtftMs: z.number().nonnegative().default(0),
  totalCostUsd: z.number().nonnegative().default(0),
  totalCostLocal: z.number().nonnegative().default(0),
  bySource: z.array(UsageBreakdownItemSchema).default([]),
  byModel: z.array(UsageBreakdownItemSchema).default([]),
  dailySeries: z.array(UsageSeriesPointSchema).default([]),
  anomalyCounts: z.record(AnomalyTagSchema, z.number().int().nonnegative()).default({}),
});
export type UsageSummary = z.infer<typeof UsageSummarySchema>;

export const SafetyEventSchema = z.object({
  tsMs: z.number().int().nonnegative(),
  kind: z.enum(['tool_safety', 'rate_limit_429', 'policy_block']),
  source: DataSourceKindSchema,
  toolName: z.string().nullable().default(null),
  message: z.string().default(''),
  conversationId: z.string().nullable().default(null),
});
export type SafetyEvent = z.infer<typeof SafetyEventSchema>;

export const SafetyStatsSchema = z.object({
  totalSafetyBlocks: z.number().int().nonnegative().default(0),
  rateLimit429Count: z.number().int().nonnegative().default(0),
  last429At: z.number().int().nonnegative().nullable().default(null),
  lastSafetyBlockAt: z.number().int().nonnegative().nullable().default(null),
  recentEvents: z.array(SafetyEventSchema).default([]),
});
export type SafetyStats = z.infer<typeof SafetyStatsSchema>;

export const GitWorktreeInfoSchema = z.object({
  path: z.string().min(1),
  branch: z.string().nullable().default(null),
  head: z.string().default(''),
  isMain: z.boolean().default(false),
});
export type GitWorktreeInfo = z.infer<typeof GitWorktreeInfoSchema>;

export const GitWorkspaceStateSchema = z.object({
  repoRoot: z.string().nullable().default(null),
  branch: z.string().nullable().default(null),
  commitShort: z.string().nullable().default(null),
  detached: z.boolean().default(false),
  dirty: z.boolean().default(false),
  ahead: z.number().int().nonnegative().default(0),
  behind: z.number().int().nonnegative().default(0),
  branches: z.array(z.string()).default([]),
  worktrees: z.array(GitWorktreeInfoSchema).default([]),
});
export type GitWorkspaceState = z.infer<typeof GitWorkspaceStateSchema>;

export const TerrariumTierSchema = z.enum([
  'seed',
  'sprout',
  'grove',
  'canopy',
  'sanctuary',
]);
export type TerrariumTier = z.infer<typeof TerrariumTierSchema>;

export const FocusJournalStatsSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  activeMinutes: z.number().nonnegative().default(0),
  goalMinutes: z.number().int().positive().default(120),
  sessionsCount: z.number().int().nonnegative().default(0),
  turnsCompleted: z.number().int().nonnegative().default(0),
  toolsExecuted: z.number().int().nonnegative().default(0),
  streakDays: z.number().int().nonnegative().default(0),
  terrariumTier: TerrariumTierSchema.default('seed'),
  crownTier: z.number().int().min(0).max(3).default(0),
  hourlyMinutes: z.array(z.number().nonnegative()).length(24).optional(),
});
export type FocusJournalStats = z.infer<typeof FocusJournalStatsSchema>;

export const OverviewStepSchema = z.object({
  title: z.string(),
  status: z.enum(['pending', 'in_progress', 'done', 'skipped', 'failed']),
});
export type OverviewStep = z.infer<typeof OverviewStepSchema>;

export const OverviewSubagentSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['running', 'waiting', 'done', 'error']),
  model: z.string().optional(),
  tokens: z.number().int().nonnegative().default(0),
});
export type OverviewSubagent = z.infer<typeof OverviewSubagentSchema>;

export const OverviewTaskStateSchema = z.object({
  conversationId: z.string().min(1),
  orbMode: ProgressOrbModeSchema.default('idle'),
  focusText: z.string().default(''),
  steps: z.array(OverviewStepSchema).default([]),
  toolCounts: z.record(z.number().int().nonnegative()).default({}),
  subagents: z.array(OverviewSubagentSchema).default([]),
  retryCount: z.number().int().nonnegative().default(0),
  unreadCount: z.number().int().nonnegative().default(0),
});
export type OverviewTaskState = z.infer<typeof OverviewTaskStateSchema>;

export const TelemetryHeatmapDaySchema = z.object({
  date: z.string(),
  turns: z.number(),
  focusMinutes: z.number(),
  level: z.number().int().min(0).max(4),
});
export type TelemetryHeatmapDay = z.infer<typeof TelemetryHeatmapDaySchema>;

export const TelemetrySnapshotSchema = z.object({
  tsMs: z.number().int().nonnegative(),
  activeConversationId: z.string().nullable().default(null),
  conversations: z.array(ConversationMetricsSchema).default([]),
  quota: QuotaSnapshotSchema,
  safety: SafetyStatsSchema,
  focus: FocusJournalStatsSchema,
  usage: UsageSummarySchema.optional(),
  heatmap: z.array(TelemetryHeatmapDaySchema).optional(),
  activeSubagentCount: z.number().int().min(0).optional(),
});
export type TelemetrySnapshot = z.infer<typeof TelemetrySnapshotSchema>;
