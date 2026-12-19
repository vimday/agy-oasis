import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  unlinkSync,
  writeFileSync
} from 'node:fs';
import { getOasisPaths } from '@agy-oasis/protocol';
import { dirname, join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  CUSTOM_CSS_MAX_BYTES,
  CUSTOM_CSS_THEMES_MAX_COUNT,
  DEFAULT_CSS_THEME_ID,
  THEME_INDEX_MAX_BYTES,
  isValidCustomCssThemeId,
  isValidStoredThemeName,
  isValidUserCustomCssThemeId,
  normalizeCustomCss,
  toWellFormedString
} from './custom-css-validation.js';

export interface UserThemeEntry {
  id: string;
  name: string;
}

export interface DirInspection {
  status: 'ok' | 'missing' | 'symlink' | 'not-dir';
  path: string;
}

export interface SafeReadResult {
  status: 'ok' | 'missing' | 'invalid';
  content: string;
  reason?: string;
}

export function defaultOasisThemesDir(): string {
  return getOasisPaths().themePacksDir;
}

export function customCssThemesIndexPath(themesDir: string): string {
  return join(themesDir, 'index.json');
}

export function customCssThemePath(themesDir: string, themeId = DEFAULT_CSS_THEME_ID): string {
  if (!isValidCustomCssThemeId(themeId)) {
    throw new Error('Invalid custom CSS theme ID');
  }
  const filePath = join(themesDir, `${themeId}.css`);
  if (dirname(resolve(filePath)) !== resolve(themesDir)) {
    throw new Error('Invalid custom CSS theme path');
  }
  return filePath;
}

export function inspectDir(dirPath: string): DirInspection {
  const st = lstatSync(dirPath, { throwIfNoEntry: false });
  if (!st) return { status: 'missing', path: dirPath };
  if (st.isSymbolicLink()) return { status: 'symlink', path: dirPath };
  if (!st.isDirectory()) return { status: 'not-dir', path: dirPath };
  return { status: 'ok', path: dirPath };
}

export function ensureSafeThemesDir(themesDir: string): string {
  const before = inspectDir(themesDir);
  if (before.status === 'symlink') throw new Error('Custom CSS themes directory must not be a symbolic link');
  if (before.status === 'not-dir') throw new Error('Custom CSS themes path must be a directory');
  if (before.status === 'missing') {
    mkdirSync(before.path, { recursive: true, mode: 0o700 });
    const after = inspectDir(themesDir);
    if (after.status !== 'ok') throw new Error('Custom CSS themes path could not be verified as a directory');
  }
  return before.path;
}

export function atomicWriteUtf8(filePath: string, content: string): void {
  const dir = dirname(filePath);
  const tmpPath = join(dir, `.tmp-${process.pid}-${randomBytes(6).toString('hex')}`);
  writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  try {
    renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      /* ignore cleanup error */
    }
    throw err;
  }
}

export function readFileSafe(filePath: string, maxBytes = CUSTOM_CSS_MAX_BYTES): SafeReadResult {
  let fd: number | undefined;
  try {
    const before = lstatSync(filePath, { throwIfNoEntry: false });
    if (!before) return { status: 'missing', content: '' };
    if (before.isSymbolicLink() || !before.isFile()) {
      return { status: 'invalid', reason: before.isSymbolicLink() ? 'symlink' : 'not-file', content: '' };
    }
    const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
    fd = openSync(filePath, flags);
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > maxBytes) {
      return { status: 'invalid', reason: st.size > maxBytes ? 'oversized' : 'not-file', content: '' };
    }
    const after = lstatSync(filePath, { throwIfNoEntry: false });
    if (
      !after ||
      after.isSymbolicLink() ||
      !after.isFile() ||
      before.dev !== st.dev ||
      before.ino !== st.ino ||
      after.dev !== st.dev ||
      after.ino !== st.ino
    ) {
      return { status: 'invalid', reason: 'changed', content: '' };
    }
    const buffer = Buffer.allocUnsafe(maxBytes + 1);
    let bytes = 0;
    while (bytes < buffer.length) {
      const count = readSync(fd, buffer, bytes, buffer.length - bytes, null);
      if (count === 0) break;
      bytes += count;
    }
    if (bytes > maxBytes) return { status: 'invalid', reason: 'oversized', content: '' };
    return { status: 'ok', content: buffer.toString('utf8', 0, bytes) };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') return { status: 'missing', content: '' };
    return { status: 'invalid', reason: code || 'error', content: '' };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export function writeCssFileSafe(
  themesDir: string,
  themeId: string,
  css: string
): { css: string; path: string; bytes: number } {
  if (typeof css !== 'string') throw new TypeError('Custom CSS must be a string');
  const normalized = normalizeCustomCss(css);
  const bytes = Buffer.byteLength(normalized, 'utf8');
  if (bytes > CUSTOM_CSS_MAX_BYTES) {
    throw new Error(`Custom CSS exceeds ${CUSTOM_CSS_MAX_BYTES} byte (256 KiB) limit`);
  }
  const safeDir = ensureSafeThemesDir(themesDir);
  const filePath = customCssThemePath(safeDir, themeId);
  const st = lstatSync(filePath, { throwIfNoEntry: false });
  if (st?.isSymbolicLink()) throw new Error('Custom CSS path must not be a symbolic link');
  if (st && !st.isFile()) throw new Error('Custom CSS path must be a regular file');
  atomicWriteUtf8(filePath, normalized);
  return { css: normalized, path: filePath, bytes };
}

export function readUserThemeEntries(themesDir: string): UserThemeEntry[] {
  if (inspectDir(themesDir).status !== 'ok') return [];
  const res = readFileSafe(customCssThemesIndexPath(themesDir), THEME_INDEX_MAX_BYTES);
  if (res.status !== 'ok') return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(res.content);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { themes?: unknown }).themes)) {
    return [];
  }
  const seen = new Set<string>();
  const entries: UserThemeEntry[] = [];
  for (const raw of (parsed as { themes: unknown[] }).themes) {
    if (entries.length >= CUSTOM_CSS_THEMES_MAX_COUNT) break;
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as { id?: unknown; name?: unknown };
    if (!isValidUserCustomCssThemeId(item.id) || seen.has(item.id)) continue;
    if (!isValidStoredThemeName(item.name)) continue;
    seen.add(item.id);
    entries.push({ id: item.id, name: toWellFormedString(item.name.trim()) });
  }
  return entries;
}

export function writeUserThemeEntries(themesDir: string, entries: UserThemeEntry[]): void {
  const safeDir = ensureSafeThemesDir(themesDir);
  const indexPath = customCssThemesIndexPath(safeDir);
  const st = lstatSync(indexPath, { throwIfNoEntry: false });
  if (st?.isSymbolicLink()) throw new Error('Custom CSS theme index must not be a symbolic link');
  if (st && !st.isFile()) throw new Error('Custom CSS theme index must be a regular file');
  const payload = JSON.stringify({ version: 1, themes: entries.map(({ id, name }) => ({ id, name })) }, null, 2) + '\n';
  atomicWriteUtf8(indexPath, payload);
}

export function customCssFileStamp(filePath: string): string {
  try {
    const st = lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile()) return '';
    return `${st.dev}:${st.ino}:${st.mode}:${st.mtimeMs}:${st.ctimeMs}:${st.size}`;
  } catch {
    return '';
  }
}

export function statThemeFileMeta(filePath: string): { mtimeMs: number; bytes: number } {
  try {
    const st = lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile()) return { mtimeMs: 0, bytes: 0 };
    return { mtimeMs: st.mtimeMs, bytes: st.size };
  } catch {
    return { mtimeMs: 0, bytes: 0 };
  }
}

export function generateUniqueThemeId(themesDir: string, name: string, existingIds: Set<string>): string {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);

  const isAvailable = (candidate: string): boolean =>
    isValidUserCustomCssThemeId(candidate) &&
    !existingIds.has(candidate) &&
    !lstatSync(customCssThemePath(themesDir, candidate), { throwIfNoEntry: false });

  if (slug) {
    const base = isValidUserCustomCssThemeId(slug) ? slug : `theme-${slug}`.slice(0, 40);
    if (isAvailable(base)) return base;
    for (let i = 2; i < 1000; i++) {
      const candidate = `${base.slice(0, 42)}-${i}`;
      if (isAvailable(candidate)) return candidate;
    }
  }
  for (let i = 1; i < 10000; i++) {
    const candidate = `theme-${i}`;
    if (isAvailable(candidate)) return candidate;
  }
  throw new Error('Could not allocate unique theme ID');
}
