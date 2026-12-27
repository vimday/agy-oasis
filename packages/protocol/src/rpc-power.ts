import { z } from 'zod';
import { AiProviderProfileSchema, LocaleCodeSchema, ProxyConfigSchema } from './config.js';
import { HookEventEnvelopeSchema } from './hooks.js';
import { OASIS_PROTOCOL_VERSION, ServerInfoSchema } from './path-guards.js';
import { EmptyParamsSchema, GenericRecordSchema, OkResultSchema } from './rpc-core.js';
import { GitWorkspaceStateSchema } from './telemetry.js';

export const AccountSummarySchema = z.object({
  id: z.string().min(1),
  email: z.string().optional(),
  label: z.string().default(''),
  scope: z.union([z.literal('local'), z.object({ sshHost: z.string().min(1) })]),
  isActive: z.boolean().default(false),
  remaining5hPct: z.number().min(0).max(100).nullable().optional(),
  remaining7dPct: z.number().min(0).max(100).nullable().optional(),
  quarantinedUntilMs: z.number().int().nonnegative().nullable().optional(),
});
export type AccountSummary = z.infer<typeof AccountSummarySchema>;

export const ExternalWorkerInfoSchema = z.object({
  id: z.string().min(1),
  backend: z.enum(['codex', 'claude', 'custom-api', 'companion']),
  status: z.enum(['queued', 'running', 'completed', 'failed', 'canceled']),
  ownerConversationId: z.string().nullable().default(null),
  cwd: z.string().default(''),
  startedAt: z.number().int().nonnegative(),
  finishedAt: z.number().int().nonnegative().nullable().default(null),
  summary: z.string().optional(),
});
export type ExternalWorkerInfo = z.infer<typeof ExternalWorkerInfoSchema>;

export const HostAppearanceSchema = z.object({
  isDark: z.boolean(),
  vars: z.record(z.string().max(64), z.string().max(128)).default({}),
  lang: z.union([LocaleCodeSchema, z.string().regex(/^(?:en|zh|ja|ko|fr|de|es|ru|vi|pt|tr|th)(?:-[a-zA-Z]{2,4})?$/i)]).optional(),
});
export type HostAppearance = z.infer<typeof HostAppearanceSchema>;
export const ExternalBackendIdSchema = z.string().min(1).max(120).refine(
  (v) => !v.includes('..') && /^(?:codex|claude|custom-api|companion|api[-:][a-zA-Z0-9._-]+|[a-zA-Z0-9][a-zA-Z0-9._-]{1,63})(?:::[a-zA-Z0-9._:/-]{1,64})?$/.test(v),
  'Invalid external agent backend',
);

export const PowerRpcSchemaMap = {
  // 6. Accounts
  'accounts.list': { params: z.object({ sshHost: z.string().optional() }).default({}), result: z.object({ accounts: z.array(AccountSummarySchema) }) },
  'accounts.switch': { params: z.object({ accountId: z.string().min(1), sshHost: z.string().optional() }), result: z.object({ ok: z.boolean(), deferred: z.boolean().default(false) }) },
  'accounts.add': {
    params: z.object({
      label: z.string().min(1).max(80),
      email: z.string().optional(),
      secretPayload: z.string().min(1),
      sshHost: z.string().optional(),
    }),
    result: AccountSummarySchema,
  },
  'accounts.captureCurrent': {
    params: z
      .object({
        label: z.string().max(80).optional(),
        email: z.string().optional(),
        sshHost: z.string().optional(),
      })
      .default({}),
    result: z.object({
      ok: z.boolean(),
      account: AccountSummarySchema.optional(),
      error: z.string().optional(),
    }),
  },
  'accounts.remove': {
    params: z.object({ accountId: z.string().min(1), sshHost: z.string().optional() }),
    result: OkResultSchema,
  },
  'accounts.setAutoSwitch': {
    params: z.object({
      enabled: z.boolean(),
      thresholdPct: z.number().int().min(1).max(50).optional(),
    }),
    result: z.object({
      ok: z.boolean(),
      enabled: z.boolean(),
      thresholdPct: z.number().int().min(1).max(50),
    }),
  },

  // 7. Proxy
  'proxy.getConfig': { params: EmptyParamsSchema, result: ProxyConfigSchema },
  'proxy.setConfig': {
    params: ProxyConfigSchema.partial().extend({
      password: z.string().max(256).optional(),
      clearPassword: z.boolean().optional(),
    }),
    result: ProxyConfigSchema,
  },
  'proxy.detectSystem': {
    params: EmptyParamsSchema,
    result: z.object({
      detected: ProxyConfigSchema.nullable(),
      source: z.string(),
      candidates: z.array(z.object({
        url: z.string(),
        mode: z.string(),
        host: z.string(),
        port: z.number().int(),
        source: z.string(),
        label: z.string().optional(),
      })).optional(),
    }),
  },
  'proxy.probe': {
    params: z.object({
      proxyUrl: z.string().max(256).optional(),
      targetUrl: z.string().url().optional(),
      username: z.string().max(128).optional(),
      password: z.string().max(256).optional(),
    }).default({}),
    result: z.object({
      ok: z.boolean(),
      latencyMs: z.number().nonnegative(),
      status: z.number().int().optional(),
      code: z.string().optional(),
      stage: z.string().optional(),
      proxyReachable: z.boolean().optional(),
      targetUrl: z.string().optional(),
      http2Supported: z.boolean().optional(),
      warning: z.string().optional(),
      error: z.string().optional(),
    }),
  },

  // 8. Sync
  'sync.run': {
    params: z.object({ target: z.enum(['webdav', 'usage', 'ssh']) }),
    result: z.object({
      ok: z.boolean(),
      target: z.enum(['webdav', 'usage', 'ssh']).optional(),
      summary: z.string().optional(),
      details: GenericRecordSchema.optional(),
    }),
  },
  'sync.webdavPreview': { params: z.object({ fingerprint: z.string().regex(/^[0-9a-f]{16,64}$/i).optional() }).default({}), result: GenericRecordSchema },
  'sync.webdavApply': { params: z.object({ token: z.string().min(1) }), result: OkResultSchema },
  'sync.webdavPush': { params: EmptyParamsSchema, result: OkResultSchema },
  'sync.webdavSetPassword': {
    params: z.object({ password: z.string() }),
    result: z.object({ ok: z.boolean(), hasPassword: z.boolean() }),
  },
  'sync.usageExport': { params: z.object({ target: z.string().optional() }).default({}), result: OkResultSchema },
  'sync.usageImport': { params: z.object({ source: z.string().optional() }).default({}), result: OkResultSchema },
  'sync.sshDiscover': {
    params: EmptyParamsSchema,
    result: z.object({ hosts: z.array(z.string()) }),
  },
  'sync.sshPoll': { params: z.object({ host: z.string().min(1) }), result: GenericRecordSchema },
  'sync.wslStatus': {
    params: EmptyParamsSchema,
    result: z.object({ isWsl: z.boolean(), relayActive: z.boolean() }),
  },

  // 9. AI Assist
  'ai.listProviders': {
    params: EmptyParamsSchema,
    result: z.object({ providers: z.array(AiProviderProfileSchema) }),
  },
  'ai.saveProvider': {
    params: AiProviderProfileSchema.extend({ apiKey: z.string().optional() }),
    result: AiProviderProfileSchema,
  },
  'ai.deleteProvider': { params: z.object({ id: z.string().min(1) }), result: OkResultSchema },
  'ai.translateThinking': {
    params: z.object({ text: z.string(), targetLocale: z.string().min(2) }),
    result: z.object({ translated: z.string(), cached: z.boolean() }),
  },
  'ai.translateTitle': {
    params: z.object({ conversationId: z.string(), title: z.string(), targetLocale: z.string().min(2) }),
    result: z.object({ translated: z.string(), cached: z.boolean() }),
  },
  'ai.predictIntent': {
    params: z.object({ conversationId: z.string(), draft: z.string() }),
    result: z.object({ suggestion: z.string(), confidence: z.number().min(0).max(1) }),
  },
  'ai.enhancePrompt': {
    params: z.object({ prompt: z.string().min(1), workspacePath: z.string().optional() }),
    result: z.object({ enhanced: z.string() }),
  },

  // 10. External Agents
  'external.listWorkers': {
    params: EmptyParamsSchema,
    result: z.object({ workers: z.array(ExternalWorkerInfoSchema) }),
  },
  'external.ask': {
    params: z.object({
      backend: ExternalBackendIdSchema,
      prompt: z.string().min(1),
      cwd: z.string().optional(),
      model: z.string().optional(),
    }),
    result: z.object({ output: z.string(), durationMs: z.number().nonnegative() }),
  },
  'external.workerRun': {
    params: z.object({
      backend: ExternalBackendIdSchema,
      prompt: z.string().min(1),
      cwd: z.string().optional(),
      ownerConversationId: z.string().optional(),
    }),
    result: ExternalWorkerInfoSchema,
  },
  'external.waitWorkers': {
    params: z.object({ workerIds: z.array(z.string()).min(1), timeoutMs: z.number().int().optional() }),
    result: z.object({ workers: z.array(ExternalWorkerInfoSchema) }),
  },
  'external.cancelWorker': { params: z.object({ workerId: z.string().min(1) }), result: OkResultSchema },

  // 11. Preview
  'preview.officeList': {
    params: EmptyParamsSchema,
    result: z.object({
      ok: z.boolean(),
      files: z.array(z.string()),
      error: z.string().optional(),
    }),
  },
  'preview.officeOpen': {
    params: z.object({ filePath: z.string().min(1), workspaceRoot: z.string().min(1) }),
    result: GenericRecordSchema,
  },
  'preview.officePage': {
    params: z.object({
      handleId: z.string().min(1),
      sheet: z.string().optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(500).default(100),
      query: z.string().optional(),
    }),
    result: GenericRecordSchema,
  },
  'preview.localHtmlRegister': {
    params: z.object({ filePath: z.string().min(1), workspaceRoot: z.string().min(1) }),
    result: z.object({ url: z.string().url(), token: z.string(), expiresAt: z.number().int() }),
  },
  'preview.localHtmlRevoke': { params: z.object({ token: z.string().min(1) }), result: OkResultSchema },

  // 12. Session Ops
  'session.fork': {
    params: z.object({
      conversationId: z.string().min(1),
      turnNumber: z.number().int().positive().optional(),
      stepIndex: z.number().int().min(-1).optional(),
    }),
    result: z.object({
      ok: z.boolean(),
      newConversationId: z.string().optional(),
      promotedViaSideQuestion: z.boolean().optional(),
      fallbackReason: z.string().optional(),
      error: z.string().optional(),
    }),
  },
  'session.editResend': {
    params: z.object({
      conversationId: z.string().min(1),
      turnNumber: z.number().int().positive().optional(),
      stepIndex: z.number().int().min(-1).optional(),
      rollbackStepIndex: z.number().int().min(-1).optional(),
      text: z.string().min(1),
    }),
    result: z.object({
      ok: z.boolean(),
      fallbackReason: z.string().optional(),
      error: z.string().optional(),
    }),
  },
  'session.exportMarkdown': {
    params: z.object({
      conversationId: z.string().min(1),
      includeToolOutputs: z.boolean().default(true),
      includeThinking: z.boolean().optional(),
      title: z.string().max(240).optional(),
    }),
    result: z.object({
      ok: z.boolean(),
      filename: z.string(),
      markdown: z.string(),
      turnCount: z.number().int().nonnegative(),
      bytes: z.number().int().nonnegative(),
      error: z.string().optional(),
    }),
  },
  'session.searchHistory': {
    params: z.object({ query: z.string().min(1), limit: z.number().int().min(1).max(100).default(25) }),
    result: z.object({ hits: z.array(GenericRecordSchema) }),
  },
  'session.compact': { params: z.object({ conversationId: z.string().optional() }).default({}), result: OkResultSchema },

  // 13. Git
  'git.getState': {
    params: z.object({
      workspacePath: z.string().min(1),
      includeBranches: z.boolean().optional(),
    }),
    result: GitWorkspaceStateSchema,
  },
  'git.switchBranch': {
    params: z.object({ workspacePath: z.string().min(1), branch: z.string().min(1) }),
    result: z.object({ ok: z.boolean(), error: z.string().optional() }),
  },
  'git.listWorktrees': {
    params: z.object({ workspacePath: z.string().min(1) }),
    result: z.object({ worktrees: GitWorkspaceStateSchema.shape.worktrees }),
  },

  // 14. Host & Runtime
  'host.bridgeScope': {
    params: z.object({ force: z.boolean().optional() }).default({}),
    result: z.object({
      ok: z.boolean(),
      mode: z.string(),
      exportedCount: z.number().int().nonnegative(),
    }),
  },
  'host.reportAppearance': {
    params: HostAppearanceSchema,
    result: OkResultSchema,
  },
  'runtime.ping': {
    params: EmptyParamsSchema,
    result: z.object({ ok: z.literal(true), version: z.string().default(OASIS_PROTOCOL_VERSION), tsMs: z.number().int() }),
  },
  'runtime.getStatus': {
    params: EmptyParamsSchema,
    result: z.object({
      server: ServerInfoSchema.omit({ token: true }).nullable(),
      cdpConnected: z.boolean(),
      hookProbeMode: z.enum(['native-c', 'js-fallback']),
    }),
  },
  'runtime.getDoctor': { params: EmptyParamsSchema, result: z.object({ checks: z.array(GenericRecordSchema) }) },
  'runtime.relaunchHost': { params: z.object({ withProxy: z.boolean().optional() }).default({}), result: OkResultSchema },
  'runtime.checkUpdate': {
    params: z.object({ force: z.boolean().optional(), channel: z.enum(['stable', 'beta']).optional() }).default({}),
    result: z.object({ available: z.boolean(), version: z.string().optional(), currentVersion: z.string().optional(), channel: z.enum(['stable', 'beta']).optional(), canAutoUpdate: z.boolean().optional(), releaseUrl: z.string().optional(), releaseNotes: z.string().optional(), error: z.string().optional() }),
  },
  'runtime.applyUpdate': {
    params: z.object({ version: z.string().optional(), tarballUrl: z.string().url().optional(), bundleUrl: z.string().url().optional(), sha256: z.string().length(64).optional() }).default({}),
    result: z.object({ ok: z.boolean(), status: z.string().optional(), targetVersion: z.string().optional(), message: z.string().optional(), error: z.string().optional() }),
  },
  'runtime.ingestHook': { params: HookEventEnvelopeSchema, result: OkResultSchema },
} as const;
