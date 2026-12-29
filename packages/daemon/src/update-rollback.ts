import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isValidPluginVersion, OASIS_PLUGIN_NAME, type OasisPaths } from '@agy-oasis/protocol';

export interface RollbackInfo {
  available: boolean;
  version: string | null;
  replacedBy: string | null;
  savedAt: number | null;
  rollbackDir: string;
}

export interface RollbackUpdateResult {
  ok: boolean;
  status: 'rolled_back' | 'restarting' | 'failed';
  fromVersion?: string | null;
  restoredVersion?: string;
  message?: string;
  error?: string;
}

export function resolvePluginDir(env: NodeJS.ProcessEnv = process.env): string {
  const userHome = path.resolve(env.HOME || env.USERPROFILE || homedir());
  return path.resolve(env.AGY_OASIS_PLUGIN_DIR || path.join(userHome, '.gemini', 'config', 'plugins', OASIS_PLUGIN_NAME));
}

export function quoteShellPath(p: string, win: boolean): string {
  return win ? `"${p}"` : `'${p.replaceAll("'", "'\\''")}'`;
}

export function acquireUpdateLock(lockPath: string): () => void {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true, mode: 0o700 });
  const tryCreate = () => {
    const fd = fs.openSync(lockPath, 'wx', 0o600);
    try { fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, tsMs: Date.now() })); } finally { fs.closeSync(fd); }
  };
  try {
    tryCreate();
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') throw err;
    let stale = false;
    try {
      const info = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as { pid?: number; tsMs?: number };
      if (!info.pid || Date.now() - (info.tsMs ?? 0) > 10 * 60_000) stale = true;
      else { try { process.kill(info.pid, 0); } catch (e) { if ((e as NodeJS.ErrnoException)?.code === 'ESRCH') stale = true; } }
    } catch { stale = true; }
    if (!stale) throw new Error('Another update is already in progress');
    try { fs.unlinkSync(lockPath); } catch {}
    tryCreate();
  }
  return () => { try { fs.unlinkSync(lockPath); } catch {} };
}

export function assertSafePluginDir(pluginDir: string): void {
  const existing = fs.lstatSync(pluginDir, { throwIfNoEntry: false });
  if (!existing) return;
  if (!existing.isDirectory()) throw new Error(`Refusing to overwrite non-Oasis directory: ${pluginDir}`);
  if (fs.readdirSync(pluginDir).length === 0) return;
  let name: unknown;
  try { name = (JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8')) as { name?: unknown })?.name; }
  catch { throw new Error(`Refusing to overwrite non-Oasis directory: ${pluginDir}`); }
  if (name !== OASIS_PLUGIN_NAME) throw new Error(`Refusing to overwrite non-Oasis directory: ${pluginDir}`);
}

export function resolveSwapSleepMs(explicit: number | undefined, envVal: string | undefined): number {
  if (typeof explicit === 'number' && Number.isFinite(explicit) && explicit >= 0) return explicit;
  const fallback = process.platform === 'win32' ? 1500 : 1200;
  const trimmed = envVal?.trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export async function renameWithWinRetry(src: string, dst: string): Promise<void> {
  for (let i = 0; ; i++) {
    try { fs.renameSync(src, dst); return; }
    catch (e) {
      const code = (e as NodeJS.ErrnoException | null)?.code ?? '';
      if (process.platform !== 'win32' || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') || i >= 8) throw e;
      await delay(Math.min(250, 25 * (i + 1)));
    }
  }
}

async function moveDirCrossVolume(src: string, dst: string): Promise<void> {
  try {
    await renameWithWinRetry(src, dst);
  } catch (err) {
    if ((err as NodeJS.ErrnoException | null)?.code !== 'EXDEV') throw err;
    fs.cpSync(src, dst, { recursive: true });
    fs.rmSync(src, { recursive: true, force: true });
  }
}

export function readPluginManifestVersion(dir: string): string | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, 'plugin.json'), 'utf8')) as { name?: string; version?: string };
    return parsed.name === OASIS_PLUGIN_NAME && typeof parsed.version === 'string' && isValidPluginVersion(parsed.version)
      ? parsed.version
      : null;
  } catch {
    return null;
  }
}

export function refreshCliLauncher(pluginDir: string, env: NodeJS.ProcessEnv): void {
  const win = process.platform === 'win32';
  const userHome = path.resolve(env.HOME || env.USERPROFILE || homedir());
  const binDir = path.resolve(env.AGY_OASIS_BIN_DIR || path.join(userHome, '.local', 'bin'));
  const wrapper = path.join(binDir, win ? 'agy-oasis.cmd' : 'agy-oasis');
  const cliPath = path.join(pluginDir, 'dist', 'agy-oasis.mjs');
  const runtime = path.isAbsolute(process.argv0) ? process.argv0 : process.execPath;
  try {
    const existing = fs.lstatSync(wrapper, { throwIfNoEntry: false });
    if (existing) {
      if (existing.isSymbolicLink()) {
        const target = path.resolve(path.dirname(wrapper), fs.readlinkSync(wrapper)).replaceAll('\\', '/');
        const normPlugin = path.resolve(pluginDir).replaceAll('\\', '/');
        const okLink = target === cliPath.replaceAll('\\', '/') || target.startsWith(`${normPlugin}/`) ||
          new RegExp(`/${OASIS_PLUGIN_NAME}/dist/agy-oasis\\.mjs$`).test(target);
        if (!okLink) return;
      } else if (existing.isFile()) {
        if (!/[\\/]dist[\\/]agy-oasis\.mjs/.test(fs.readFileSync(wrapper, 'utf8'))) return;
      } else { return; }
    }
    fs.mkdirSync(binDir, { recursive: true });
    const cmd = `${quoteShellPath(runtime, win)} ${quoteShellPath(cliPath, win)}`;
    const body = win ? `@echo off\r\nsetlocal DisableDelayedExpansion\r\nchcp 65001 >nul 2>&1\r\n${cmd.replaceAll('%', '%%')} %*\r\n` : `#!/usr/bin/env sh\nexec ${cmd} "$@"\n`;
    const tmp = `${wrapper}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, body, { mode: 0o755 });
    fs.renameSync(tmp, wrapper);
  } catch {}
}

export async function saveRollbackSlot(
  oasisHome: string, backupDir: string, fromVersion: string | null, toVersion: string,
): Promise<boolean> {
  const version = readPluginManifestVersion(backupDir) ?? fromVersion;
  if (!version) return false;
  const rollbackRoot = path.join(oasisHome, 'rollback');
  fs.mkdirSync(rollbackRoot, { recursive: true, mode: 0o700 });
  const slotDir = path.join(rollbackRoot, 'previous-plugin');
  const nextSlot = path.join(rollbackRoot, `.previous-plugin.next.${process.pid}`);
  const oldSlot = path.join(rollbackRoot, `.previous-plugin.old.${process.pid}`);
  try {
    fs.rmSync(nextSlot, { recursive: true, force: true });
    fs.rmSync(oldSlot, { recursive: true, force: true });
    await moveDirCrossVolume(backupDir, nextSlot);
    if (fs.existsSync(slotDir)) await renameWithWinRetry(slotDir, oldSlot);
    await renameWithWinRetry(nextSlot, slotDir);
    fs.writeFileSync(
      path.join(rollbackRoot, 'meta.json'),
      JSON.stringify({ version, replacedBy: toVersion, savedAt: Date.now() }, null, 2),
      { mode: 0o600 },
    );
    return true;
  } catch {
    if (!fs.existsSync(slotDir) && fs.existsSync(oldSlot)) {
      try { await renameWithWinRetry(oldSlot, slotDir); } catch {}
    }
    return false;
  } finally {
    fs.rmSync(nextSlot, { recursive: true, force: true });
    fs.rmSync(oldSlot, { recursive: true, force: true });
  }
}

export function getRollbackInfo(paths: OasisPaths): RollbackInfo {
  const rollbackRoot = path.join(paths.oasisHome, 'rollback');
  const rollbackDir = path.join(rollbackRoot, 'previous-plugin');
  const diskVersion = readPluginManifestVersion(rollbackDir);
  if (!diskVersion) return { available: false, version: null, replacedBy: null, savedAt: null, rollbackDir };
  let replacedBy: string | null = null;
  let savedAt: number | null = null;
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(rollbackRoot, 'meta.json'), 'utf8')) as { replacedBy?: string; savedAt?: number };
    if (typeof meta.replacedBy === 'string') replacedBy = meta.replacedBy;
    if (typeof meta.savedAt === 'number') savedAt = meta.savedAt;
  } catch {}
  return { available: true, version: diskVersion, replacedBy, savedAt, rollbackDir };
}

export async function rollbackPluginUpdate(opts: {
  paths: OasisPaths;
  env?: NodeJS.ProcessEnv;
  swapSleepMs?: number;
  scheduleRestart?: () => void;
}): Promise<RollbackUpdateResult> {
  const env = opts.env ?? process.env;
  const pluginDir = resolvePluginDir(env);
  const lockPath = path.join(opts.paths.oasisHome, 'update.lock');
  const statePath = path.join(opts.paths.oasisHome, 'update-state.json');
  let releaseLock: (() => void) | null = null;
  try {
    releaseLock = acquireUpdateLock(lockPath);
    const info = getRollbackInfo(opts.paths);
    if (!info.available || !info.version) {
      return { ok: false, status: 'failed', error: 'No previous Oasis version is saved for rollback.' };
    }
    assertSafePluginDir(pluginDir);
    const currentVersion = readPluginManifestVersion(pluginDir);
    const pluginsParent = path.dirname(pluginDir);
    fs.mkdirSync(pluginsParent, { recursive: true, mode: 0o700 });
    const stagingBase = path.join(opts.paths.oasisHome, 'staging');
    fs.mkdirSync(stagingBase, { recursive: true, mode: 0o700 });
    const sameVol = fs.statSync(stagingBase).dev === fs.statSync(pluginsParent).dev;
    const txRoot = fs.mkdtempSync(path.join(sameVol ? stagingBase : path.dirname(pluginsParent), '.agy-oasis-rb-'));
    const stagedRestore = path.join(txRoot, 'restore');
    const displacedCurrent = path.join(txRoot, 'displaced');
    const swapSleepMs = resolveSwapSleepMs(opts.swapSleepMs, env.AGY_OASIS_SWAP_SLEEP_MS);
    let committed = false;
    try {
      fs.cpSync(info.rollbackDir, stagedRestore, { recursive: true });
      const hadExisting = fs.existsSync(pluginDir);
      if (hadExisting) await renameWithWinRetry(pluginDir, displacedCurrent);
      try {
        if (hadExisting && swapSleepMs > 0) await delay(swapSleepMs);
        await renameWithWinRetry(stagedRestore, pluginDir);
        committed = true;
      } catch (swapErr) {
        if (hadExisting && fs.existsSync(displacedCurrent) && !fs.existsSync(pluginDir)) {
          try { await renameWithWinRetry(displacedCurrent, pluginDir); } catch {}
        }
        throw swapErr;
      }
      if (hadExisting && fs.existsSync(displacedCurrent)) {
        await saveRollbackSlot(opts.paths.oasisHome, displacedCurrent, currentVersion, info.version);
      }
      refreshCliLauncher(pluginDir, env);
    } finally {
      if (committed || !fs.existsSync(displacedCurrent)) {
        try { fs.rmSync(txRoot, { recursive: true, force: true }); } catch {}
      }
    }
    fs.writeFileSync(
      statePath,
      JSON.stringify({ status: 'rolled_back', fromVersion: currentVersion, version: info.version, at: Date.now() }),
      { mode: 0o600 },
    );
    opts.scheduleRestart?.();
    const status = opts.scheduleRestart ? 'restarting' : 'rolled_back';
    return {
      ok: true,
      status,
      fromVersion: currentVersion,
      restoredVersion: info.version,
      message: `Rolled back Oasis to v${info.version}`,
    };
  } catch (err) {
    return { ok: false, status: 'failed', error: err instanceof Error ? err.message : String(err) };
  } finally {
    releaseLock?.();
  }
}
