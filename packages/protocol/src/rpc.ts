import { z } from 'zod';
import { OasisConfigSchema } from './config.js';
import { HookEventEnvelopeSchema } from './hooks.js';
import { LoadedPackSummarySchema } from './packs.js';
import { CoreRpcSchemaMap, GenericRecordSchema } from './rpc-core.js';
import { ExternalWorkerInfoSchema, PowerRpcSchemaMap } from './rpc-power.js';
import { QuotaSnapshotSchema, TelemetrySnapshotSchema } from './telemetry.js';

export { PianoNoteTupleSchema } from './rpc-core.js';
export type { PianoNoteTuple } from './rpc-core.js';
export { AccountSummarySchema, ExternalWorkerInfoSchema, HostAppearanceSchema } from './rpc-power.js';
export type { AccountSummary, ExternalWorkerInfo, HostAppearance } from './rpc-power.js';

export const RpcErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string(),
  details: z.unknown().optional(),
});
export type RpcError = z.infer<typeof RpcErrorSchema>;

export const RpcRequestEnvelopeSchema = z.object({
  id: z.string().min(1),
  method: z.string().min(1),
  params: z.unknown().optional(),
});
export type RpcRequestEnvelope = z.infer<typeof RpcRequestEnvelopeSchema>;

export const RpcResponseEnvelopeSchema = z.object({
  id: z.string().min(1),
  ok: z.boolean(),
  result: z.unknown().optional(),
  error: RpcErrorSchema.optional(),
});
export type RpcResponseEnvelope = z.infer<typeof RpcResponseEnvelopeSchema>;

/** Surrogate-pair-safe 4 MiB chunked reply envelope for CDP / IPC bridge. */
export const RpcChunkEnvelopeSchema = z.object({
  id: z.string().min(1),
  chunkIndex: z.number().int().nonnegative(),
  totalChunks: z.number().int().positive(),
  payload: z.string(),
});
export type RpcChunkEnvelope = z.infer<typeof RpcChunkEnvelopeSchema>;

export const RpcSchemaMap = {
  ...CoreRpcSchemaMap,
  ...PowerRpcSchemaMap,
} as const;

export type RpcSchemaMapType = typeof RpcSchemaMap;
export type RpcMethodName = keyof RpcSchemaMapType;
export type RpcParams<M extends RpcMethodName> = z.infer<RpcSchemaMapType[M]['params']>;
export type RpcResult<M extends RpcMethodName> = z.infer<RpcSchemaMapType[M]['result']>;
export type RpcHandler<M extends RpcMethodName> = (
  params: RpcParams<M>,
) => Promise<RpcResult<M>> | RpcResult<M>;
export type RpcHandlerMap = { [M in RpcMethodName]?: RpcHandler<M> };

export const LiveEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('telemetry.updated'), snapshot: TelemetrySnapshotSchema }),
  z.object({ type: z.literal('hook.event'), event: HookEventEnvelopeSchema }),
  z.object({ type: z.literal('quota.updated'), quota: QuotaSnapshotSchema }),
  z.object({ type: z.literal('settings.changed'), config: OasisConfigSchema }),
  z.object({ type: z.literal('packs.reloaded'), packs: z.array(LoadedPackSummarySchema) }),
  z.object({ type: z.literal('sensory.trigger'), action: z.string(), payload: GenericRecordSchema.optional() }),
  z.object({ type: z.literal('worker.updated'), worker: ExternalWorkerInfoSchema }),
  z.object({ type: z.literal('rule.fired'), ruleId: z.string(), event: z.string(), tsMs: z.number().int() }),
]);
export type LiveEvent = z.infer<typeof LiveEventSchema>;
