import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isValidPluginVersion, OASIS_PLUGIN_NAME, type OasisPaths } from '@agy-oasis/protocol';

export interface RollbackInfo {
  available: boolean; version: string | null; replacedBy: string | null; savedAt: number | null; rollbackDir: string;
}

export interface RollbackUpdateResult {
  ok: boolean; status: 'rolled_back' | 'restarting' | 'failed';
  fromVersion?: string | null; restoredVersion?: string; message?: string; error?: string;
}

export function resolvePluginDir(env: NodeJS.ProcessEnv = process.env): string {
  const userHome = path.resolve(env.HOME || env.USERPROFILE || homedir());
  return path.resolve(env.AGY_OASIS_PLUGIN_DIR || path.join(userHome, '.gemini', 'config', 'plugins', OASIS_PLUGIN_NAME));
}

export function quoteShellPath(p: string, win: boolean): string {
  return win ? `"${p}"` : `'${p.replaceAll("'", "'\\''")}'`;
}

function isStaleLockContent(lockPath: string): 'stale' | 'live' | 'missing' {
  try {
    const st = fs.lstatSync(lockPath);
    if (st.isSymbolicLink()) return 'live';
    const raw = fs.readFileSync(lockPath, 'utf8');
    try {
      const info = JSON.parse(raw) as { pid?: unknown; tsMs?: unknown };
      const pid = typeof info.pid === 'number' && Number.isInteger(info.pid) && info.pid > 0 ? info.pid : 0;
      const tsMs = typeof info.tsMs === 'number' && Number.isFinite(info.tsMs) ? info.tsMs : 0;
      if (!pid || Date.now() - tsMs > 10 * 60_000) return 'stale';
      try { process.kill(pid, 0); return 'live'; }
      catch (e) { return (e as NodeJS.ErrnoException)?.code === 'ESRCH' ? 'stale' : 'live'; }
    } catch {
      return Date.now() - st.mtimeMs > 5_000 ? 'stale' : 'live';
    }
  } catch (e) {
    return (e as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'missing' : 'live';
  }
}

export function acquireUpdateLock(lockPath: string): () => void {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true, mode: 0o700 });
  const nonce = randomBytes(8).toString('hex');
  const payload = JSON.stringify({ pid: process.pid, nonce, tsMs: Date.now() });
  const tryCreate = () => {
    const tmpPath = `${lockPath}.${process.pid}.${nonce}.tmp`;
    let tmpCreated = false;
    try {
      const fd = fs.openSync(tmpPath, 'wx', 0o600);
      tmpCreated = true;
      try { fs.writeFileSync(fd, payload); } finally { fs.closeSync(fd); }
      try {
        fs.linkSync(tmpPath, lockPath);
      } catch (linkErr) {
        if ((linkErr as NodeJS.ErrnoException)?.code === 'EEXIST') throw linkErr;
        const directFd = fs.openSync(lockPath, 'wx', 0o600);
        try { fs.writeFileSync(directFd, payload); }
        catch (writeErr) { try { fs.unlinkSync(lockPath); } catch {} throw writeErr; }
        finally { fs.closeSync(directFd); }
      }
    } finally {
      if (tmpCreated) { try { fs.unlinkSync(tmpPath); } catch {} }
    }
  };
  const mapExist = (fn: () => void) => {
    try { fn(); } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code === 'EEXIST') throw new Error('Another update is already in progress');
      throw e;
    }
  };
  try {
    tryCreate();
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') throw err;
    const state = isStaleLockContent(lockPath);
    if (state === 'live') throw new Error('Another update is already in progress');
    if (state === 'missing') {
      mapExist(tryCreate);
    } else {
      // Serialize stale-lock eviction atomically; reap stale .evict via rename to avoid TOCTOU unlinking a live contender.
      const evictPath = `${lockPath}.evict`;
      const openEvict = (): number => {
        try { return fs.openSync(evictPath, 'wx', 0o600); }
        catch (e) {
          if ((e as NodeJS.ErrnoException)?.code !== 'EEXIST') throw e;
          const st = fs.lstatSync(evictPath, { throwIfNoEntry: false });
          if (st && Date.now() - st.mtimeMs > 5_000) {
            const reapPath = `${evictPath}.reap.${process.pid}.${nonce}`;
            try { fs.renameSync(evictPath, reapPath); try { fs.unlinkSync(reapPath); } catch {} } catch {}
            try { return fs.openSync(evictPath, 'wx', 0o600); }
            catch (e2) { if ((e2 as NodeJS.ErrnoException)?.code === 'EEXIST') throw new Error('Another update is already in progress'); throw e2; }
          }
          throw new Error('Another update is already in progress');
        }
      };
      const evictFd = openEvict();
      try {
        try { fs.writeFileSync(evictFd, nonce); } finally { fs.closeSync(evictFd); }
        if (isStaleLockContent(lockPath) === 'stale') { try { fs.unlinkSync(lockPath); } catch {} }
        mapExist(tryCreate);
      } finally {
        try { if (fs.readFileSync(evictPath, 'utf8') === nonce) fs.unlinkSync(evictPath); } catch {}
      }
    }
  }
  return () => {
    try {
      const info = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as { pid?: number; nonce?: string };
      if (info.pid === process.pid && info.nonce === nonce) fs.unlinkSync(lockPath);
    } catch { /* already removed or owned by another updater */ }
  };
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

// A valid manifest alone is insufficient to launch the CLI after a swap.
function restorableVersion(dir: string): string | null {
  try {
    if (!fs.lstatSync(dir).isDirectory() || !fs.lstatSync(path.join(dir, 'plugin.json')).isFile() ||
        !fs.lstatSync(path.join(dir, 'dist')).isDirectory()) return null;
    const cli = fs.lstatSync(path.join(dir, 'dist', 'agy-oasis.mjs'));
    return cli.isFile() && cli.size > 0 ? readPluginManifestVersion(dir) : null;
  } catch { return null; }
}

export async function saveRollbackSlot(
  oasisHome: string, backupDir: string, fromVersion: string | null, toVersion: string,
): Promise<boolean> {
  const version = restorableVersion(backupDir);
  if (!version || (fromVersion && fromVersion !== version)) return false;
  const root = path.join(oasisHome, 'rollback');
  const slot = path.join(root, 'previous-plugin');
  let tx: string;
  try {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    tx = fs.mkdtempSync(path.join(root, '.snapshot-'));
  } catch { return false; }
  const next = path.join(tx, 'next'), old = path.join(tx, 'old'), meta = path.join(tx, 'meta.json');
  let published = false, committed = false;
  try {
    // The caller owns the recovery directory until both the slot and metadata are committed.
    fs.cpSync(backupDir, next, { recursive: true, mode: fs.constants.COPYFILE_FICLONE });
    if (restorableVersion(next) !== version) return false;
    fs.writeFileSync(meta, JSON.stringify({ version, replacedBy: toVersion, savedAt: Date.now() }), { mode: 0o600 });
    if (fs.existsSync(slot)) await renameWithWinRetry(slot, old);
    await renameWithWinRetry(next, slot);
    published = true;
    await renameWithWinRetry(meta, path.join(root, 'meta.json'));
    committed = true;
    return true;
  } catch {
    try {
      if (published) await renameWithWinRetry(slot, next);
      if (fs.existsSync(old)) await renameWithWinRetry(old, slot);
    } catch {} // Keep the old copy if even the recovery rename failed.
    return false;
  } finally {
    if (committed || !fs.existsSync(old)) {
      try { fs.rmSync(tx, { recursive: true, force: true }); } catch {}
    }
  }
}

export function getRollbackInfo(paths: OasisPaths): RollbackInfo {
  const rollbackRoot = path.join(paths.oasisHome, 'rollback');
  const rollbackDir = path.join(rollbackRoot, 'previous-plugin');
  const diskVersion = restorableVersion(rollbackDir);
  if (!diskVersion) return { available: false, version: null, replacedBy: null, savedAt: null, rollbackDir };
  let replacedBy: string | null = null;
  let savedAt: number | null = null;
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(rollbackRoot, 'meta.json'), 'utf8')) as { version?: string; replacedBy?: string; savedAt?: number };
    if (meta.version === diskVersion && typeof meta.replacedBy === 'string') replacedBy = meta.replacedBy;
    if (meta.version === diskVersion && typeof meta.savedAt === 'number') savedAt = meta.savedAt;
  } catch {}
  return { available: true, version: diskVersion, replacedBy, savedAt, rollbackDir };
}

// Both update directions share one commit point. After the new directory is live,
// a failed snapshot, status write or restart cannot make the swap un-happen.
export async function swapStagedPlugin(opts: {
  paths: OasisPaths; env: NodeJS.ProcessEnv; pluginDir: string; version: string;
  status: 'completed' | 'rolled_back'; prepare: (dir: string) => void;
  swapSleepMs?: number; scheduleRestart?: () => void;
}) {
  const { paths: { oasisHome }, env, pluginDir, version, status } = opts;
  const rollback = status === 'rolled_back';
  const parent = path.dirname(pluginDir);
  const staging = path.join(oasisHome, 'staging');
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  fs.mkdirSync(staging, { recursive: true, mode: 0o700 });
  const realParent = fs.realpathSync(parent), realStaging = fs.realpathSync(staging);
  const parentDev = fs.statSync(realParent).dev, stagingDev = fs.statSync(realStaging).dev;
  const sameVolume = parentDev !== 0 ? stagingDev === parentDev : path.parse(realStaging).root.toLowerCase() === path.parse(realParent).root.toLowerCase();
  const txBase = sameVolume ? staging : path.dirname(realParent);
  if (!sameVolume && ((parentDev !== 0 && fs.statSync(txBase).dev !== parentDev) || txBase === realParent)) {
    throw new Error(`Staging and ${realParent} are on different volumes`);
  }
  const tx = fs.mkdtempSync(path.join(txBase, rollback ? '.agy-oasis-rb-' : '.agy-oasis-upd-'));
  const staged = path.join(tx, rollback ? 'restore' : OASIS_PLUGIN_NAME), backup = path.join(tx, rollback ? 'displaced' : 'previous');
  const pause = resolveSwapSleepMs(opts.swapSleepMs, env.AGY_OASIS_SWAP_SLEEP_MS), fromVersion = readPluginManifestVersion(pluginDir);
  let message = rollback ? `Rolled back Oasis to v${version}` : `Updated Oasis to v${version}`, saved = false;
  try {
    opts.prepare(staged);
    if (restorableVersion(staged) !== version) throw new Error('Incomplete staged Oasis plugin');
    assertSafePluginDir(pluginDir);
    const existing = fs.existsSync(pluginDir), hasFiles = existing && fs.readdirSync(pluginDir).length > 0;
    const ac = new AbortController();
    let interrupted: NodeJS.Signals | null = null, swappingIn = false;
    const onSig = (sig: NodeJS.Signals) => {
      interrupted = sig; ac.abort();
      if (!swappingIn && existing && !fs.existsSync(pluginDir) && fs.existsSync(backup)) { try { fs.renameSync(backup, pluginDir); } catch {} }
    };
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(sig, onSig);
    try {
      if (interrupted) throw new Error(`Swap interrupted by ${interrupted}`);
      if (existing) await renameWithWinRetry(pluginDir, backup);
      if (existing && pause > 0 && !interrupted) { try { await delay(pause, undefined, { signal: ac.signal }); } catch {} }
      if (interrupted) throw new Error(`Swap interrupted by ${interrupted}`);
      swappingIn = true;
      await renameWithWinRetry(staged, pluginDir);
    } catch (err) {
      swappingIn = false;
      if (existing && !fs.existsSync(pluginDir)) { try { await renameWithWinRetry(backup, pluginDir); } catch {} }
      if (fs.existsSync(backup)) throw new Error(`Swap failed. Original plugin retained at ${backup}`, { cause: err });
      throw err;
    } finally { swappingIn = false; for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.off(sig, onSig); }
    saved = !hasFiles || await saveRollbackSlot(oasisHome, backup, fromVersion, version);
    if (!saved) message += `. Could not save rollback snapshot. Original plugin retained at ${backup}`;
  } finally {
    if (saved || !fs.existsSync(backup)) {
      try { fs.rmSync(tx, { recursive: true, force: true }); } catch {}
    }
  }
  refreshCliLauncher(pluginDir, env);
  try {
    fs.writeFileSync(path.join(oasisHome, 'update-state.json'),
      JSON.stringify({ status, fromVersion, version, at: Date.now() }), { mode: 0o600 });
  } catch { message += '. Could not record update status'; }
  let restarting = false;
  if (opts.scheduleRestart) { try { opts.scheduleRestart(); restarting = true; } catch { message += '. Automatic restart failed. Please restart manually'; } }
  return { fromVersion, message, restarting };
}

/** Detects Marketplace-managed installations so out-of-band update/rollback never overwrites them. */
export function isMarketplaceManagedInstall(pluginDir: string): boolean {
  try {
    return fs.existsSync(path.join(pluginDir, '.marketplace-managed')) ||
      (JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8')) as { managedBy?: unknown }).managedBy === 'marketplace';
  } catch { return false; }
}

export async function rollbackPluginUpdate(opts: {
  paths: OasisPaths; env?: NodeJS.ProcessEnv; swapSleepMs?: number; scheduleRestart?: () => void;
}): Promise<RollbackUpdateResult> {
  const env = opts.env ?? process.env, pluginDir = resolvePluginDir(env);
  let releaseLock: (() => void) | null = null;
  try {
    releaseLock = acquireUpdateLock(path.join(opts.paths.oasisHome, 'update.lock'));
    assertSafePluginDir(pluginDir);
    if (isMarketplaceManagedInstall(pluginDir)) return { ok: false, status: 'failed', error: 'Oasis is managed by Antigravity Marketplace; manage it from the Plugins Manager.' };
    const info = getRollbackInfo(opts.paths);
    if (!info.available || !info.version) return { ok: false, status: 'failed', error: 'No previous Oasis version is saved for rollback.' };
    const { message, restarting, fromVersion } = await swapStagedPlugin({
      ...opts, env, pluginDir, version: info.version, status: 'rolled_back',
      prepare: (dir) => fs.cpSync(info.rollbackDir, dir, { recursive: true }),
    });
    return { ok: true, status: restarting ? 'restarting' : 'rolled_back', fromVersion, restoredVersion: info.version, message };
  } catch (err) {
    return { ok: false, status: 'failed', error: err instanceof Error ? err.message : String(err) };
  } finally { releaseLock?.(); }
}
