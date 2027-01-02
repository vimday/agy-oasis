import { spawnSync } from 'node:child_process';
import {
  closeSync,
  constants as fsConstants,
  copyFileSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  rmSync,
  statSync,
  writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openSqliteDatabase, type SqliteDatabase, type SqliteStatement } from '@agy-oasis/store';

export const MAX_STAGE_ATTEMPTS = 3;
export const DEFAULT_MAX_STAGE_SNAPSHOT_BYTES = 128 * 1024 * 1024;
const ROLLBACK_JOURNAL_HEADER_BYTES = 28;
const STAGE_COPY_CHUNK_BYTES = 64 * 1024;

export interface StageBudget {
  remainingBytes: number;
}

export interface OpenedRoHandle {
  db: SqliteDatabase;
  cleanup: (() => void) | null;
  verifyConsistent: (() => boolean) | null;
  snapshotStamp: string | null;
}

export function fileStamp(filePath: string): string {
  try {
    const st = statSync(filePath);
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return '';
  }
}

export function walFileStamp(walPath: string): string | null {
  try {
    const st = statSync(walPath);
    return st.size > 0 ? `${st.mtimeMs}:${st.size}` : '';
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code ?? '';
    return code === 'ENOENT' || code === 'ENOTDIR' ? '' : null;
  }
}

interface SourceFileState {
  sig: string;
  mtimeMs: number;
  size: number;
}

function sourceFileState(filePath: string): SourceFileState | 'missing' | null {
  try {
    const s = statSync(filePath);
    if (!s.isFile()) return null;
    return { sig: `${s.dev}:${s.ino}:${s.size}:${s.mtimeMs}:${s.ctimeMs}`, mtimeMs: s.mtimeMs, size: s.size };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code ?? '';
    return code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : null;
  }
}

function rollbackJournalState(journalPath: string): { active: boolean; sig: string | null } {
  let st;
  try {
    st = lstatSync(journalPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code ?? '';
    return code === 'ENOENT' || code === 'ENOTDIR' ? { active: false, sig: 'missing' } : { active: true, sig: null };
  }
  if (!st.isFile()) return { active: true, sig: null };
  const sig = `${st.dev}:${st.ino}:${st.size}:${st.mtimeMs}:${st.ctimeMs}`;
  if (st.size === 0) return { active: false, sig };
  if (st.size < ROLLBACK_JOURNAL_HEADER_BYTES) return { active: true, sig };
  const buf = Buffer.alloc(ROLLBACK_JOURNAL_HEADER_BYTES);
  let fd: number | undefined;
  try {
    fd = openSync(journalPath, 'r');
    if (readSync(fd, buf, 0, ROLLBACK_JOURNAL_HEADER_BYTES, 0) < ROLLBACK_JOURNAL_HEADER_BYTES) {
      return { active: true, sig };
    }
  } catch {
    return { active: true, sig: null };
  } finally {
    if (fd !== undefined) { try { closeSync(fd); } catch { /* ignore */ } }
  }
  return { active: buf.some((b) => b !== 0), sig };
}

function copyFileBounded(src: string, dest: string, maxBytes: number): number {
  if (!Number.isFinite(maxBytes) || maxBytes < 0) {
    throw Object.assign(new Error('Stage snapshot byte budget exceeded'), { code: 'STAGE_BUDGET_EXCEEDED' });
  }
  let inFd: number | undefined;
  let outFd: number | undefined;
  let copied = 0;
  const buf = Buffer.allocUnsafe(Math.min(STAGE_COPY_CHUNK_BYTES, Math.max(1024, Math.floor(maxBytes) + 1)));
  try {
    inFd = openSync(src, 'r');
    outFd = openSync(dest, 'w', 0o600);
    while (true) {
      const toRead = Math.min(buf.length, Math.max(1, maxBytes - copied + 1));
      const n = readSync(inFd, buf, 0, toRead, null);
      if (n <= 0) break;
      copied += n;
      if (copied > maxBytes) {
        throw Object.assign(new Error('Stage snapshot byte budget exceeded'), { code: 'STAGE_BUDGET_EXCEEDED' });
      }
      let offset = 0;
      while (offset < n) offset += writeSync(outFd, buf, offset, n - offset);
    }
    return copied;
  } finally {
    if (inFd !== undefined) { try { closeSync(inFd); } catch { /* ignore */ } }
    if (outFd !== undefined) { try { closeSync(outFd); } catch { /* ignore */ } }
  }
}

let uriSupport: boolean | undefined;
function supportsImmutableUri(): boolean {
  if (uriSupport !== undefined) return uriSupport;
  // Some node:sqlite builds (including Node 22.14) treat file: URIs as
  // literal paths. Plain readOnly opens can recreate -wal and -shm files.
  const db = openSqliteDatabase(':memory:');
  try {
    uriSupport = db.prepare("SELECT sqlite_compileoption_used('USE_URI') AS enabled").get()?.enabled === 1;
  } catch {
    uriSupport = false;
  } finally {
    db.close();
  }
  return uriSupport;
}

function tryReflinkClone(src: string, dest: string): boolean {
  if (process.platform === 'darwin') {
    const res = spawnSync('/bin/cp', ['-c', '--', src, dest], { stdio: 'ignore', timeout: 3000 });
    return res.status === 0;
  }
  if (typeof fsConstants.COPYFILE_FICLONE_FORCE === 'number') {
    try {
      copyFileSync(src, dest, fsConstants.COPYFILE_FICLONE_FORCE);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

const REFLINK_THRESHOLD_BYTES = 4 * 1024 * 1024;

// Read clean databases in place only with immutable URI support. Otherwise
// use the same bounded, consistency-checked snapshot as a live WAL source.
export function openStrictZeroWriteDb(
  dbPath: string,
  walStamp: string | null,
  maxStageBytes: number,
  stageBudget: StageBudget | null,
): OpenedRoHandle {
  const walPath = `${dbPath}-wal`;
  const journalPath = `${dbPath}-journal`;
  const journalInitial = rollbackJournalState(journalPath);
  if (journalInitial.active) throw new Error('Active SQLite rollback journal');

  if (walStamp === '' && supportsImmutableUri()) {
    const dbBefore = sourceFileState(dbPath);
    const walBefore = sourceFileState(walPath);
    if (!dbBefore || dbBefore === 'missing') throw new Error('Unstable SQLite source before immutable open');
    if (walBefore === 'missing' || (walBefore && walBefore.size === 0)) {
      const journalCheck = rollbackJournalState(journalPath);
      if (journalCheck.active || journalCheck.sig !== journalInitial.sig) {
        throw new Error('Unstable SQLite rollback journal before immutable open');
      }
      const snapshotStamp = `${dbBefore.mtimeMs}:${dbBefore.size}|`;
      const uri = `${pathToFileURL(dbPath).href}?mode=ro&immutable=1`;
      return {
        db: openSqliteDatabase(uri, { readOnly: true }),
        cleanup: null,
        snapshotStamp,
        verifyConsistent: () => {
          const jAfter = rollbackJournalState(journalPath);
          if (jAfter.active || jAfter.sig !== journalInitial.sig) return false;
          const wAfter = sourceFileState(walPath);
          if (!wAfter || (wAfter !== 'missing' && wAfter.size > 0)) return false;
          const dAfter = sourceFileState(dbPath);
          return Boolean(dAfter && dAfter !== 'missing' && dAfter.sig === dbBefore.sig);
        },
      };
    }
  }

  const perDbCap = Number.isFinite(maxStageBytes) && maxStageBytes >= 0 ? maxStageBytes : DEFAULT_MAX_STAGE_SNAPSHOT_BYTES;
  const stageDir = mkdtempSync(join(tmpdir(), 'oasis-ro-db-'));
  const stagedPath = join(stageDir, 'db.sqlite');
  const stagedWalPath = `${stagedPath}-wal`;
  try {
    for (let attempt = 0; attempt < MAX_STAGE_ATTEMPTS; attempt++) {
      const jBefore = rollbackJournalState(journalPath);
      if (jBefore.active) continue;
      const dBefore = sourceFileState(dbPath);
      const wBefore = sourceFileState(walPath);
      if (!dBefore || dBefore === 'missing' || !wBefore) throw new Error('Unstable SQLite source before staging');
      const walSize = wBefore === 'missing' ? 0 : wBefore.size;
      const sharedCap = stageBudget && Number.isFinite(stageBudget.remainingBytes) ? stageBudget.remainingBytes : Infinity;
      const effectiveCap = Math.min(perDbCap, sharedCap);
      let cloned = false;
      if (dBefore.size + walSize > effectiveCap || dBefore.size >= REFLINK_THRESHOLD_BYTES) {
        if (tryReflinkClone(dbPath, stagedPath)) {
          if (wBefore === 'missing') {
            rmSync(stagedWalPath, { force: true });
            cloned = true;
          } else if (tryReflinkClone(walPath, stagedWalPath)) {
            cloned = true;
          } else if (walSize <= effectiveCap) {
            try {
              copyFileBounded(walPath, stagedWalPath, effectiveCap);
              cloned = true;
            } catch {
              cloned = false;
            }
          }
          if (!cloned) {
            rmSync(stagedPath, { force: true });
            rmSync(stagedWalPath, { force: true });
          }
        }
      }
      let attemptBytes = 0;
      if (!cloned) {
        if (dBefore.size + walSize > effectiveCap) {
          if (walSize === 0 && supportsImmutableUri()) {
            const uri = `${pathToFileURL(dbPath).href}?mode=ro&immutable=1`;
            try { rmSync(stageDir, { recursive: true, force: true }); } catch {}
            return {
              db: openSqliteDatabase(uri, { readOnly: true }),
              cleanup: null,
              verifyConsistent: () => {
                const dAfter = sourceFileState(dbPath);
                const wAfter = sourceFileState(walPath);
                const jAfter = rollbackJournalState(journalPath);
                return Boolean(dAfter && dAfter !== 'missing' && dAfter.sig === dBefore.sig && (wAfter === 'missing' || (wAfter && wAfter.size === 0)) && !jAfter.active && jAfter.sig === jBefore.sig);
              },
              snapshotStamp: `${dBefore.mtimeMs}:${dBefore.size}|`,
            };
          }
          throw Object.assign(new Error('Stage snapshot byte budget exceeded'), { code: 'STAGE_BUDGET_EXCEEDED' });
        }
        try {
          attemptBytes += copyFileBounded(dbPath, stagedPath, effectiveCap);
          if (wBefore !== 'missing') attemptBytes += copyFileBounded(walPath, stagedWalPath, effectiveCap - attemptBytes);
          else rmSync(stagedWalPath, { force: true });
        } catch (err) {
          rmSync(stagedPath, { force: true });
          rmSync(stagedWalPath, { force: true });
          if (stageBudget && Number.isFinite(stageBudget.remainingBytes)) {
            stageBudget.remainingBytes = Math.max(0, stageBudget.remainingBytes - attemptBytes);
          }
          if ((err as NodeJS.ErrnoException | null)?.code === 'ENOENT') continue;
          throw err;
        }
      }
      if (stageBudget && Number.isFinite(stageBudget.remainingBytes)) {
        stageBudget.remainingBytes = Math.max(0, stageBudget.remainingBytes - attemptBytes);
      }
      const jAfter = rollbackJournalState(journalPath);
      const dAfter = sourceFileState(dbPath);
      const wAfter = sourceFileState(walPath);
      const walMatches = wBefore === 'missing'
        ? wAfter === 'missing'
        : Boolean(wAfter && wAfter !== 'missing' && wBefore.sig === wAfter.sig);
      if (!jAfter.active && jAfter.sig === jBefore.sig && dAfter && dAfter !== 'missing' && dBefore.sig === dAfter.sig && walMatches) {
        const walPart = wBefore !== 'missing' && wBefore.size > 0 ? `${wBefore.mtimeMs}:${wBefore.size}` : '';
        return {
          db: openSqliteDatabase(stagedPath),
          cleanup: () => { try { rmSync(stageDir, { recursive: true, force: true }); } catch { /* ignore */ } },
          verifyConsistent: null,
          snapshotStamp: `${dBefore.mtimeMs}:${dBefore.size}|${walPart}`,
        };
      }
      rmSync(stagedPath, { force: true });
      rmSync(stagedWalPath, { force: true });
    }
    throw new Error('SQLite source changed during staging');
  } catch (err) {
    try { rmSync(stageDir, { recursive: true, force: true }); } catch { /* ignore */ }
    throw err;
  }
}

export const SQLITE_KEYSET_PAGE_SIZE = 256;
export const SQLITE_GEN_BLOB_PAGE_SIZE = 64;

/**
 * Keyset-paginated reader over `idx`-keyed SQLite tables using `stmt.all()` instead of native
 * streaming iterators, eliminating Node 22/23 StatementSync UAF/SIGSEGV while bounding peak BLOB
 * memory and releasing yielded row slots mid-page for GC.
 */
export function* paginateByIdx(
  db: SqliteDatabase, selectSql: string, extraWhere: string,
  startInclusive: number | null, endExclusive: number | null, pageSize = SQLITE_KEYSET_PAGE_SIZE,
): IterableIterator<Record<string, unknown>> {
  if ((startInclusive !== null && !Number.isFinite(startInclusive)) || (endExclusive !== null && !Number.isFinite(endExclusive))) return;
  const limit = Number.isFinite(pageSize) ? Math.min(4096, Math.max(1, Math.floor(pageSize))) : SQLITE_KEYSET_PAGE_SIZE;
  const buildSql = (lowerOp: '>=' | '>' | null): string => {
    const conds: string[] = [];
    if (extraWhere) conds.push(`(${extraWhere})`);
    if (lowerOp) conds.push(`idx ${lowerOp} ?`);
    if (endExclusive !== null) conds.push('idx < ?');
    return `${selectSql}${conds.length ? ` WHERE ${conds.join(' AND ')}` : ''} ORDER BY idx LIMIT ${limit}`;
  };
  const firstStmt = db.prepare(buildSql(startInclusive !== null ? '>=' : null));
  const firstParams: unknown[] = [];
  if (startInclusive !== null) firstParams.push(startInclusive);
  if (endExclusive !== null) firstParams.push(endExclusive);
  let nextStmt: SqliteStatement | null = null;
  let prevCursor: unknown;
  let hasPrev = false;
  for (let first = true; ; first = false) {
    const rows = first
      ? firstStmt.all(...firstParams)
      : (nextStmt ??= db.prepare(buildSql('>'))).all(...(endExclusive !== null ? [prevCursor, endExclusive] : [prevCursor]));
    const count = rows.length;
    if (count === 0) break;
    const lastIdx = rows[count - 1]!.idx;
    for (let i = 0; i < count; i++) { const row = rows[i]!; rows[i] = null as unknown as Record<string, unknown>; yield row; }
    if (count < limit || lastIdx == null || (hasPrev && (lastIdx === prevCursor || (typeof lastIdx === 'number' && typeof prevCursor === 'number' && lastIdx <= prevCursor)))) break;
    prevCursor = lastIdx;
    hasPrev = true;
  }
}
