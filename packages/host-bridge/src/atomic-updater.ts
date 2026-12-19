import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/**
 * Constant-time SHA-256 verification helper for plugin packages/archives.
 */
export function verifySha256(payload: Buffer | Uint8Array | string, expectedHex: string): boolean {
  const cleanHex = expectedHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(cleanHex)) return false;
  const actual = createHash('sha256').update(payload).digest();
  const expected = Buffer.from(cleanHex, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export interface StagedFileEntry {
  relativePath: string;
  content: Buffer | string;
  mode?: number;
}

export interface AtomicUpdateOptions {
  stagingRoot: string;
  backupRoot: string;
  targetPluginDir: string;
  files: StagedFileEntry[];
  bundlePayload?: Buffer;
  expectedSha256?: string;
  verifyCandidate?: (stagedDir: string) => Promise<boolean> | boolean;
}

export interface AtomicUpdateResult {
  ok: boolean;
  rolledBack: boolean;
  backupPath?: string;
  error?: string;
}

const WINDOWS_DEVICE_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

function assertSafeRelativePath(relPath: string): string {
  if (!relPath || /[\0-\x1f\x7f]/.test(relPath) || isAbsolute(relPath) || /^[a-zA-Z]:/.test(relPath)) {
    throw new Error(`Unsafe archive path: ${relPath}`);
  }
  const normalized = relPath.replaceAll('\\', '/');
  const parts = normalized.split('/');
  if (
    parts.some(
      (p) =>
        !p ||
        p === '.' ||
        p === '..' ||
        p.includes(':') ||
        /[ .]$/.test(p) ||
        WINDOWS_DEVICE_NAME_RE.test(p),
    )
  ) {
    throw new Error(`Path traversal rejected: ${relPath}`);
  }
  return normalized;
}

function ensurePathInside(root: string, target: string): string {
  const absRoot = resolve(root);
  const absTarget = resolve(target);
  const rel = relative(absRoot, absTarget);
  if (!rel || rel.startsWith('..') || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`Path escapes target root: ${target}`);
  }
  return absTarget;
}

/**
 * SHA-256 verified atomic staging, swap, backup, and rollback updater for agy-oasis.
 * Strictly operates only on the plugin directory + staging/backup roots.
 */
export async function atomicStageAndUpdate(opts: AtomicUpdateOptions): Promise<AtomicUpdateResult> {
  if (opts.expectedSha256 && opts.bundlePayload) {
    if (!verifySha256(opts.bundlePayload, opts.expectedSha256)) {
      return { ok: false, rolledBack: false, error: 'SHA-256 checksum mismatch' };
    }
  }

  const runId = randomUUID();
  const stageDir = join(resolve(opts.stagingRoot), `stage-${runId}`);
  const backupDir = join(resolve(opts.backupRoot), `backup-${runId}`);
  const targetDir = resolve(opts.targetPluginDir);

  mkdirSync(stageDir, { recursive: true });
  mkdirSync(dirname(backupDir), { recursive: true });
  mkdirSync(dirname(targetDir), { recursive: true });

  let movedTargetToBackup = false;
  try {
    for (const file of opts.files) {
      const safeRel = assertSafeRelativePath(file.relativePath);
      const dest = ensurePathInside(stageDir, join(stageDir, safeRel));
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, file.content, file.mode ? { mode: file.mode } : undefined);
    }

    const manifestPath = join(stageDir, 'plugin.json');
    if (!existsSync(manifestPath)) throw new Error('Staged update missing plugin.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { name?: string };
    if (manifest.name !== 'agy-oasis') {
      throw new Error(`Unexpected plugin manifest name: ${String(manifest.name ?? '')}`);
    }

    if (opts.verifyCandidate) {
      const valid = await opts.verifyCandidate(stageDir);
      if (!valid) throw new Error('Candidate verification failed');
    }

    if (existsSync(targetDir)) {
      const st = lstatSync(targetDir);
      if (st.isSymbolicLink()) throw new Error('Refusing to replace symlinked plugin directory');
      renameSync(targetDir, backupDir);
      movedTargetToBackup = true;
    }

    renameSync(stageDir, targetDir);
    return { ok: true, rolledBack: false, backupPath: movedTargetToBackup ? backupDir : undefined };
  } catch (err) {
    let rolledBack = false;
    if (movedTargetToBackup && !existsSync(targetDir) && existsSync(backupDir)) {
      try {
        renameSync(backupDir, targetDir);
        rolledBack = true;
      } catch {}
    }
    try {
      rmSync(stageDir, { recursive: true, force: true });
    } catch {}
    return {
      ok: false,
      rolledBack,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
