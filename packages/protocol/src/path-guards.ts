import { z } from 'zod';

export * from './constants.js';

export const ServerOwnerSchema = z.enum(['sidecar', 'cli']);
export type ServerOwner = z.infer<typeof ServerOwnerSchema>;

export const ServerInfoSchema = z.object({
  host: z.string().min(1).default('127.0.0.1'),
  port: z.number().int().min(1).max(65535),
  pid: z.number().int().positive(),
  token: z.string().min(16),
  owner: ServerOwnerSchema,
  version: z.string().min(1),
  startedAt: z.string().datetime(),
  udsPath: z.string().min(1).optional(),
  udpPort: z.number().int().min(1).max(65535).optional(),
  namedPipePath: z.string().min(1).optional(),
  webUiUrl: z.string().url().optional(),
});
export type ServerInfo = z.infer<typeof ServerInfoSchema>;
