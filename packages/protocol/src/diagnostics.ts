import { z } from 'zod';

export const DiagnosticLevelSchema = z.enum(['info', 'warn', 'error']);
export type DiagnosticLevel = z.infer<typeof DiagnosticLevelSchema>;

export const DiagnosticCategorySchema = z.enum([
  'cdp',
  'rpc',
  'hook',
  'audio',
  'sse',
  'daemon',
]);
export type DiagnosticCategory = z.infer<typeof DiagnosticCategorySchema>;

export const DiagnosticEventSchema = z.object({
  seq: z.number().int().nonnegative(),
  tsMs: z.number().int().nonnegative(),
  level: DiagnosticLevelSchema,
  category: DiagnosticCategorySchema,
  code: z.string().min(1).max(64),
  message: z.string().max(500),
  durationMs: z.number().nonnegative().optional(),
  meta: z.record(z.unknown()).optional(),
});
export type DiagnosticEvent = z.infer<typeof DiagnosticEventSchema>;

export const DiagnosticsSnapshotSchema = z.object({
  tsMs: z.number().int().nonnegative(),
  uptimeSec: z.number().nonnegative(),
  capacity: z.number().int().positive(),
  totalRecorded: z.number().int().nonnegative(),
  counters: z.record(z.string(), z.number().int().nonnegative()).default({}),
  gauges: z.record(z.string(), z.number()).default({}),
  events: z.array(DiagnosticEventSchema).default([]),
});
export type DiagnosticsSnapshot = z.infer<typeof DiagnosticsSnapshotSchema>;
