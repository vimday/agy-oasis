import {
  chmodSync,
  closeSync,
  constants as fsConstants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  promises as fsp,
  readSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';

const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const WIN_DEVICE_NS_RE = /^[\\/]{2}[.?](?:[\\/]|$)/;
const WIN_RESERVED_NAME_RE = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i;
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));

export const SECURE_FILE_MODE = 0o600;
export const SECURE_DIR_MODE = 0o700;

function renameBackoffMs(attempt: number, remaining: number): number {
  return Math.min(remaining, 10 * (attempt + 1) + Math.random() * 15, 120);
}

export function syncWaitMs(ms: number): void {
  if (!(ms > 0)) return;
  try {
    Atomics.wait(SLEEP_BUFFER, 0, 0, ms);
  } catch {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      // Fallback busy wait when Atomics.wait is blocked on main thread.
    }
  }
}

export function ensureSecureDir(dirPath: string, mode: number = SECURE_DIR_MODE): void {
  mkdirSync(dirPath, { recursive: true, mode });
  if (process.platform !== 'win32') {
    try {
      chmodSync(dirPath, mode);
    } catch {
      // Non-fatal on restricted filesystems.
    }
  }
}

export interface AtomicWriteOptions {
  encoding?: BufferEncoding;
  mode?: number;
  dirMode?: number;
}

export function atomicWriteFile(
  filePath: string,
  content: string | Uint8Array,
  options: AtomicWriteOptions = {},
): void {
  const { encoding = 'utf8', mode, dirMode } = options;
  const dir = dirname(filePath);
  mkdirSync(dir, dirMode != null ? { recursive: true, mode: dirMode } : { recursive: true });
  const temp = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  let renamed = false;
  try {
    const isBinary = Buffer.isBuffer(content) || ArrayBuffer.isView(content);
    writeFileSync(temp, content, {
      flag: 'wx',
      ...(isBinary ? {} : { encoding }),
      ...(mode != null ? { mode } : {}),
    });
    if (process.platform !== 'win32' && mode != null) {
      try {
        chmodSync(temp, mode);
      } catch {
        // Ignore on filesystems without POSIX chmod.
      }
    }
    const retryUntil = performance.now() + 1500;
    for (let attempt = 0; ; attempt++) {
      try {
        renameSync(temp, filePath);
        renamed = true;
        break;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException | null)?.code ?? '';
        const remaining = retryUntil - performance.now();
        if (process.platform !== 'win32' || !RETRYABLE_RENAME_CODES.has(code) || remaining <= 0) {
          throw err;
        }
        syncWaitMs(renameBackoffMs(attempt, remaining));
      }
    }
    if (process.platform !== 'win32' && mode != null) {
      try {
        chmodSync(filePath, mode);
      } catch {
        // Ignore on filesystems without POSIX chmod.
      }
    }
  } finally {
    if (!renamed) {
      try {
        unlinkSync(temp);
      } catch {
        // Ignore temp cleanup errors.
      }
    }
  }
}

export interface AtomicWriteJsonOptions extends AtomicWriteOptions {
  pretty?: boolean;
}

export function atomicWriteJson(filePath: string, data: unknown, options: AtomicWriteJsonOptions = {}): void {
  const { pretty = true, ...writeOpts } = options;
  const serialized = `${pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data)}\n`;
  atomicWriteFile(filePath, serialized, { encoding: 'utf8', ...writeOpts });
}

export function writeSecureFile(filePath: string, content: string | Uint8Array): void {
  atomicWriteFile(filePath, content, { mode: SECURE_FILE_MODE, dirMode: SECURE_DIR_MODE });
}

export function writeSecureJson(filePath: string, data: unknown, pretty = true): void {
  atomicWriteJson(filePath, data, { pretty, mode: SECURE_FILE_MODE, dirMode: SECURE_DIR_MODE });
}

export interface AtomicRenameAsyncOptions {
  platform?: NodeJS.Platform;
  maxWaitMs?: number;
  shouldAbort?: (() => boolean) | null;
  mode?: number;
}

export async function atomicRenameAsync(
  tempPath: string,
  targetPath: string,
  options: AtomicRenameAsyncOptions = {},
): Promise<{ renamed: boolean; aborted: boolean }> {
  const { platform = process.platform, maxWaitMs = 1500, shouldAbort = null, mode } = options;
  if (platform !== 'win32' && mode != null) {
    if (shouldAbort?.()) return { renamed: false, aborted: true };
    try {
      await fsp.chmod(tempPath, mode);
    } catch {
      // Ignore chmod failure on unsupported fs.
    }
  }
  const retryUntil = performance.now() + maxWaitMs;
  for (let attempt = 0; ; attempt++) {
    if (shouldAbort?.()) return { renamed: false, aborted: true };
    try {
      await fsp.rename(tempPath, targetPath);
      return { renamed: true, aborted: false };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code ?? '';
      const remaining = retryUntil - performance.now();
      if (platform !== 'win32' || !RETRYABLE_RENAME_CODES.has(code) || remaining <= 0) {
        throw err;
      }
      await new Promise<void>((res) => {
        const timer = setTimeout(res, renameBackoffMs(attempt, remaining));
        timer.unref?.();
      });
    }
  }
}

export function isSafeRelativePath(relPath: string): boolean {
  if (typeof relPath !== 'string' || !relPath.trim()) return false;
  if (CONTROL_CHARS_RE.test(relPath) || WIN_DEVICE_NS_RE.test(relPath)) return false;
  if (isAbsolute(relPath) || /^[a-zA-Z]:/.test(relPath)) return false;
  const segments = relPath.split(/[\\/]+/);
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return false;
    if (WIN_RESERVED_NAME_RE.test(seg)) return false;
  }
  return true;
}

function isInsideRealRoot(candidate: string, realRoot: string): boolean {
  const rel = relative(realRoot, candidate);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

export interface ConfinedPathOptions {
  mustExist?: boolean;
  allowSymlink?: boolean;
}

/**
 * Resolves `relPath` strictly inside `rootDir` using canonical `realpathSync` confinement.
 * Rejects path traversal (`..`), absolute paths, control chars, Windows reserved names,
 * and symlinks escaping `rootDir` (or any symlink when `allowSymlink` is false).
 */
export function resolveConfinedPath(
  rootDir: string,
  relPath: string,
  options: ConfinedPathOptions = {},
): string {
  const { mustExist = false, allowSymlink = false } = options;
  if (!isSafeRelativePath(relPath)) {
    throw Object.assign(new Error(`Unsafe relative path: ${relPath}`), { code: 'PATH_TRAVERSAL' });
  }
  const realRoot = realpathSync(resolve(rootDir));
  const candidate = resolve(realRoot, relPath);
  if (!isInsideRealRoot(candidate, realRoot)) {
    throw Object.assign(new Error(`Path escapes confinement root: ${relPath}`), { code: 'PATH_TRAVERSAL' });
  }
  // Walk every existing prefix component to verify no intermediate symlink escapes or violates allowSymlink.
  const parts = relative(realRoot, candidate).split(sep).filter(Boolean);
  let cur = realRoot;
  for (let i = 0; i < parts.length; i++) {
    cur = resolve(cur, parts[i]);
    let st;
    try {
      st = lstatSync(cur);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOENT' && !mustExist) {
        return candidate;
      }
      throw err;
    }
    if (st.isSymbolicLink()) {
      if (!allowSymlink) {
        throw Object.assign(new Error(`Symlink rejected inside confined root: ${relPath}`), {
          code: 'SYMLINK_REJECTED',
        });
      }
      const targetReal = realpathSync(cur);
      if (!isInsideRealRoot(targetReal, realRoot)) {
        throw Object.assign(new Error(`Symlink escapes confinement root: ${relPath}`), {
          code: 'PATH_TRAVERSAL',
        });
      }
    }
  }
  const finalReal = realpathSync(candidate);
  if (!isInsideRealRoot(finalReal, realRoot)) {
    throw Object.assign(new Error(`Resolved path escapes confinement root: ${relPath}`), {
      code: 'PATH_TRAVERSAL',
    });
  }
  return finalReal;
}

export function openNoFollow(filePath: string, extraFlags = 0): number {
  const noFollow = fsConstants.O_NOFOLLOW ?? 0;
  return openSync(filePath, fsConstants.O_RDONLY | noFollow | extraFlags);
}

export interface ReadNoFollowOptions {
  maxBytes?: number;
  rootDir?: string;
}

/**
 * TOCTOU-hardened read using `lstatSync` + `O_NOFOLLOW` + `fstatSync` dev/ino verification
 * and strict byte cap enforcement.
 */
export function readFileNoFollow(filePath: string, options: ReadNoFollowOptions = {}): Buffer {
  const { maxBytes = 4 * 1024 * 1024, rootDir } = options;
  let targetPath = resolve(filePath);
  if (rootDir) {
    const rawRoot = resolve(rootDir);
    const realRoot = realpathSync(rawRoot);
    const relFromReal = relative(realRoot, targetPath);
    const relFromRaw = relative(rawRoot, targetPath);
    const rel = !relFromReal.startsWith('..') && !isAbsolute(relFromReal) ? relFromReal : relFromRaw;
    targetPath = resolveConfinedPath(realRoot, rel, { mustExist: true, allowSymlink: false });
  }
  const observed = lstatSync(targetPath, { bigint: true });
  if (observed.isSymbolicLink() || !observed.isFile()) {
    throw Object.assign(new Error(`Not a regular non-symlink file: ${targetPath}`), { code: 'NOT_REGULAR_FILE' });
  }
  if (observed.size > BigInt(maxBytes)) {
    throw Object.assign(new Error(`File exceeds max byte budget (${maxBytes}): ${targetPath}`), {
      code: 'FILE_TOO_LARGE',
    });
  }
  const fd = openNoFollow(targetPath);
  try {
    const opened = fstatSync(fd, { bigint: true });
    if (!opened.isFile() || opened.dev !== observed.dev || opened.ino !== observed.ino) {
      throw Object.assign(new Error(`TOCTOU mismatch reading ${targetPath}`), { code: 'TOCTOU_MISMATCH' });
    }
    if (opened.size > BigInt(maxBytes)) {
      throw Object.assign(new Error(`File exceeds max byte budget (${maxBytes}): ${targetPath}`), {
        code: 'FILE_TOO_LARGE',
      });
    }
    const size = Number(opened.size);
    const buf = Buffer.allocUnsafe(size);
    let offset = 0;
    while (offset < size) {
      const n = readSync(fd, buf, offset, size - offset, offset);
      if (n <= 0) break;
      offset += n;
    }
    return offset === size ? buf : buf.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}
