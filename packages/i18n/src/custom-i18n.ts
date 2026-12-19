import { getOasisPaths } from '@agy-oasis/protocol';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { parseCustomI18nOverlay } from './translator.js';
import type { CustomI18nOverlay } from './types.js';

export const CUSTOM_I18N_MAX_BYTES = 256 * 1024;

export function defaultCustomI18nPath(): string {
  return getOasisPaths().customI18nPath;
}

export function customI18nFileStamp(filePath = defaultCustomI18nPath()): string {
  try {
    const st = lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile()) return '';
    return `${st.dev}:${st.ino}:${st.mode}:${st.mtimeMs}:${st.ctimeMs}:${st.size}`;
  } catch {
    return '';
  }
}

export function loadCustomI18nOverlay(filePath = defaultCustomI18nPath()): {
  ok: boolean;
  stamp: string;
  overlay: CustomI18nOverlay | null;
  error?: string;
} {
  let fd: number | undefined;
  try {
    const before = lstatSync(filePath, { throwIfNoEntry: false });
    if (!before) return { ok: true, stamp: '', overlay: null };
    if (before.isSymbolicLink() || !before.isFile()) {
      return {
        ok: false,
        stamp: '',
        overlay: null,
        error: before.isSymbolicLink() ? 'symlink' : 'not-file'
      };
    }
    const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
    fd = openSync(filePath, flags);
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > CUSTOM_I18N_MAX_BYTES) {
      return {
        ok: false,
        stamp: '',
        overlay: null,
        error: st.size > CUSTOM_I18N_MAX_BYTES ? 'oversized' : 'not-file'
      };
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
      return { ok: false, stamp: '', overlay: null, error: 'changed' };
    }
    const buffer = Buffer.allocUnsafe(CUSTOM_I18N_MAX_BYTES + 1);
    let bytes = 0;
    while (bytes < buffer.length) {
      const count = readSync(fd, buffer, bytes, buffer.length - bytes, null);
      if (count === 0) break;
      bytes += count;
    }
    if (bytes > CUSTOM_I18N_MAX_BYTES) {
      return { ok: false, stamp: '', overlay: null, error: 'oversized' };
    }
    const parsed: unknown = JSON.parse(buffer.toString('utf8', 0, bytes));
    const stamp = `${st.dev}:${st.ino}:${st.mode}:${st.mtimeMs}:${st.ctimeMs}:${st.size}`;
    return { ok: true, stamp, overlay: parseCustomI18nOverlay(parsed) };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') return { ok: true, stamp: '', overlay: null };
    return {
      ok: false,
      stamp: '',
      overlay: null,
      error: err instanceof Error ? err.message : 'read-error'
    };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/**
 * Hot-reloading stamp-gated watcher for `custom-i18n.json`.
 * Zero blind reads when mtime/size/inode are unchanged.
 */
export class CustomI18nOverlayLoader {
  readonly filePath: string;
  private lastStamp = '__unloaded__';
  private cachedOverlay: CustomI18nOverlay | null = null;

  constructor(filePath = defaultCustomI18nPath()) {
    this.filePath = filePath;
  }

  getOverlay(): { changed: boolean; stamp: string; overlay: CustomI18nOverlay | null } {
    const nextStamp = customI18nFileStamp(this.filePath);
    if (nextStamp === this.lastStamp) {
      return { changed: false, stamp: nextStamp, overlay: this.cachedOverlay };
    }
    const loaded = loadCustomI18nOverlay(this.filePath);
    this.lastStamp = loaded.stamp;
    this.cachedOverlay = loaded.overlay;
    return { changed: true, stamp: loaded.stamp, overlay: loaded.overlay };
  }
}
