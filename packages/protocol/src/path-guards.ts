import { z } from 'zod';

export const OASIS_PROTOCOL_VERSION = '1.0.0' as const;
export const OASIS_HOOK_SCHEMA_VERSION = 2 as const;
export const OASIS_PLUGIN_NAME = 'agy-oasis' as const;
export const OASIS_NAMED_PIPE_PATH = '\\\\.\\pipe\\agy-oasis-hooks' as const;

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

export interface OasisPathEnv {
  HOME?: string;
  USERPROFILE?: string;
  AGY_OASIS_HOME?: string;
  AGY_APP_HOME?: string;
  AGY_CLI_HOME?: string;
  PLUGIN_DATA?: string;
}

export interface OasisPaths {
  oasisHome: string;
  dbPath: string;
  configPath: string;
  spoolPath: string;
  hooksSockPath: string;
  namedPipePath: string;
  packsDir: string;
  entityPacksDir: string;
  soundPacksDir: string;
  themePacksDir: string;
  scenePacksDir: string;
  rulesPacksDir: string;
  customI18nPath: string;
  logsDir: string;
  backupsDir: string;
  appDataDir: string;
  cliDataDir: string;
  pluginDataDir: string;
  serverInfoPath: string;
}

const WINDOWS_RESERVED_BASENAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
]);

const SAFE_PACK_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function isWindowsReservedName(segment: string): boolean {
  const stem = segment.trim().toLowerCase().split('.')[0] ?? '';
  return WINDOWS_RESERVED_BASENAMES.has(stem);
}

export function isSafePackId(id: string): boolean {
  if (!SAFE_PACK_ID_RE.test(id)) return false;
  if (id.includes('..')) return false;
  if (isWindowsReservedName(id)) return false;
  return true;
}

/**
 * Validates that a pack/theme relative asset path cannot escape its root directory.
 */
export function isSafeRelativePath(relPath: string): boolean {
  if (typeof relPath !== 'string' || relPath.length === 0 || relPath.length > 260) {
    return false;
  }
  if (relPath.includes('\0') || relPath.includes('\\')) return false;
  if (relPath.startsWith('/') || /^[a-zA-Z]:/.test(relPath)) return false;
  const segments = relPath.split('/');
  for (const seg of segments) {
    if (seg.length === 0 || seg === '.' || seg === '..') return false;
    if (isWindowsReservedName(seg)) return false;
  }
  return true;
}

export function assertSafeRelativePath(relPath: string): string {
  if (!isSafeRelativePath(relPath)) {
    throw new Error(`Unsafe relative path rejected: ${relPath}`);
  }
  return relPath;
}
