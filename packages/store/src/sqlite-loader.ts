import { createRequire } from 'node:module';

export interface SqliteRunResult {
  changes: number | bigint;
  lastInsertRowid: number | bigint;
}

export interface SqliteStatement {
  all(...params: unknown[]): Record<string, unknown>[];
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): SqliteRunResult;
  iterate?(...params: unknown[]): IterableIterator<Record<string, unknown>>;
}

export interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

export interface SqliteDatabaseOptions {
  open?: boolean;
  readOnly?: boolean;
  enableForeignKeyConstraints?: boolean;
  enableDoubleQuotedStringLiterals?: boolean;
  allowExtension?: boolean;
  timeout?: number;
}

export interface SqliteDatabaseCtor {
  new (location: string, options?: SqliteDatabaseOptions): SqliteDatabase;
}

interface NodeSqliteModule {
  DatabaseSync?: SqliteDatabaseCtor;
}

function loadNodeSqlite(): SqliteDatabaseCtor | null {
  const origEmit = process.emitWarning;
  const filteredEmit = function (this: NodeJS.Process, warning: string | Error, ...rest: unknown[]) {
    const type = typeof rest[0] === 'string' ? rest[0] : (rest[0] as { type?: string } | undefined)?.type;
    const msg = typeof warning === 'string' ? warning : warning?.message ?? '';
    if ((type === 'ExperimentalWarning' || /ExperimentalWarning/i.test(String(type ?? ''))) && /\bSQLite\b/i.test(msg)) {
      return;
    }
    return (origEmit as (...args: unknown[]) => void).call(this, warning, ...rest);
  } as typeof process.emitWarning;
  process.emitWarning = filteredEmit;
  try {
    try {
      const proc = process as unknown as { getBuiltinModule?: (id: string) => NodeSqliteModule | undefined };
      const builtin = proc.getBuiltinModule?.('node:sqlite');
      if (builtin?.DatabaseSync) return builtin.DatabaseSync;
    } catch {
      // Fallback to createRequire below.
    }
    try {
      if (typeof import.meta?.url === 'string' && import.meta.url.startsWith('file:')) {
        const mod = createRequire(import.meta.url)('node:sqlite') as NodeSqliteModule;
        if (mod?.DatabaseSync) return mod.DatabaseSync;
      }
    } catch {
      // Unavailable on older runtimes.
    }
    return null;
  } finally {
    if (process.emitWarning === filteredEmit) process.emitWarning = origEmit;
  }
}

export const DatabaseSyncCtor: SqliteDatabaseCtor | null = loadNodeSqlite();
export const hasNodeSqlite: boolean = typeof DatabaseSyncCtor === 'function';

export function openSqliteDatabase(location: string, options?: SqliteDatabaseOptions): SqliteDatabase {
  if (!DatabaseSyncCtor) {
    throw new Error('Built-in node:sqlite (DatabaseSync) requires Node.js >= 22.13.0');
  }
  return options ? new DatabaseSyncCtor(location, options) : new DatabaseSyncCtor(location);
}
