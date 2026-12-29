import { execFileSync } from 'node:child_process';
import { createHash, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { gunzipSync } from 'node:zlib';
import { isValidPluginVersion, normalizeVersionTag, OASIS_PLUGIN_NAME, OASIS_PROTOCOL_VERSION, type OasisPaths, type UpdateChannel } from '@agy-oasis/protocol';
import { isAllowedGitHubDownloadUrl, type OasisUpdateService, type UpdateFetchFn, type UpdateFetchInit, type UpdateInstallPhase } from './update-checker.js';

const MAX_BUNDLE_DOWNLOAD_BYTES = 48 * 1024 * 1024;
const MAX_UPDATER_RESPONSE_BYTES = 64 * 1024 * 1024;
const MAX_BUNDLE_UNZIPPED_BYTES = 72 * 1024 * 1024;
const REQUIRED_RELEASE_FILES = [
  'plugin.json', 'hooks.json', 'mcp_config.json', 'sidecars/oasis/sidecar.json',
  'sidecars/oasis/main.mjs', 'dist/agy-oasis.mjs', 'dist/mcp-server.mjs', 'dist/ssh-remote-worker.mjs',
  'dist/stage-ui.js', 'dist/studio-ui.js', 'hooks/hook-fallback.mjs',
];

export interface DecodedReleaseFile {
  path: string; sha256: string; executable?: boolean; bytes: Buffer;
}
export interface DecodedReleaseBundle {
  format: 1; id: 'agy-oasis'; version: string; platform: string; files: DecodedReleaseFile[];
}
export interface ApplyUpdateResult {
  ok: boolean; status: UpdateInstallPhase; targetVersion?: string; message?: string; error?: string;
}

const sha256Hex = (buf: Buffer): string => createHash('sha256').update(buf).digest('hex');

function timingSafeHexEqual(a: string, b: string): boolean {
  const ca = a.trim().toLowerCase();
  const cb = b.trim().toLowerCase();
  if (ca.length !== 64 || cb.length !== 64 || !/^[0-9a-f]{64}$/.test(ca) || !/^[0-9a-f]{64}$/.test(cb)) return false;
  return timingSafeEqual(Buffer.from(ca, 'hex'), Buffer.from(cb, 'hex'));
}

export function parseSha256Checksum(rawText: string, expectedFileName?: string): string | null {
  const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = /^([0-9a-fA-F]{64})(?:\s+\*?(.+))?$/.exec(line);
    if (!m) continue;
    const hex = m[1]!.toLowerCase();
    const file = m[2]?.trim();
    if (!expectedFileName || !file || path.basename(file) === expectedFileName) return hex;
  }
  return null;
}

function isSafeRelPath(rel: string): boolean {
  if (typeof rel !== 'string' || !rel || rel.length >= 240 || rel.includes('\\') || rel.includes(':') || rel.startsWith('/')) return false;
  const parts = rel.split('/');
  if (!parts[0] || parts[0].startsWith('.')) return false;
  return parts.every((p) => p && p !== '.' && p !== '..' && !/[ .]$/.test(p) && !/[\x00-\x1f<>"|?*]/.test(p) && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p));
}

export function validateAndDecodeReleaseBundle(
  gzBytes: Buffer, expectedArchiveSha256: string, expectedVersion?: string,
): DecodedReleaseBundle {
  if (gzBytes.byteLength === 0 || gzBytes.byteLength > MAX_BUNDLE_DOWNLOAD_BYTES) throw new Error('Release archive size out of bounds');
  if (!timingSafeHexEqual(sha256Hex(gzBytes), expectedArchiveSha256)) throw new Error('Release archive SHA-256 checksum mismatch');
  const raw = JSON.parse(gunzipSync(gzBytes, { maxOutputLength: MAX_BUNDLE_UNZIPPED_BYTES }).toString('utf8')) as {
    format?: number; id?: string; version?: string; platform?: string;
    files?: Array<{ path?: string; sha256?: string; executable?: boolean; data?: string }>;
  };
  if (raw?.format !== 1 || raw.id !== OASIS_PLUGIN_NAME || !isValidPluginVersion(raw.version) || !Array.isArray(raw.files) || raw.files.length > 2000) {
    throw new Error('Invalid release bundle envelope');
  }
  if (expectedVersion && raw.version !== expectedVersion) throw new Error(`Release version mismatch: expected ${expectedVersion}, got ${raw.version}`);
  const files: DecodedReleaseFile[] = [];
  const seen = new Set<string>();
  const dirs = new Set<string>();
  let totalRaw = 0;
  for (const item of raw.files) {
    if (!item.path || !isSafeRelPath(item.path) || typeof item.data !== 'string' || typeof item.sha256 !== 'string') {
      throw new Error(`Invalid entry in release bundle: ${item.path ?? '<unknown>'}`);
    }
    const lower = item.path.normalize('NFC').toLowerCase();
    if (seen.has(lower) || dirs.has(lower)) throw new Error(`Duplicate or conflicting bundle path: ${item.path}`);
    for (let idx = lower.indexOf('/'); idx !== -1; idx = lower.indexOf('/', idx + 1)) {
      const prefix = lower.slice(0, idx);
      if (seen.has(prefix)) throw new Error(`File/directory collision in bundle: ${item.path}`);
      dirs.add(prefix);
    }
    seen.add(lower);
    const bytes = Buffer.from(item.data, 'base64');
    totalRaw += bytes.byteLength;
    if (totalRaw > MAX_BUNDLE_DOWNLOAD_BYTES) throw new Error('Extracted release bundle exceeds 48 MiB limit');
    if (!timingSafeHexEqual(sha256Hex(bytes), item.sha256)) throw new Error(`File SHA-256 mismatch: ${item.path}`);
    files.push({ path: item.path, sha256: item.sha256, executable: Boolean(item.executable), bytes });
  }
  for (const req of REQUIRED_RELEASE_FILES) {
    if (!seen.has(req.toLowerCase())) throw new Error(`Release bundle missing required file: ${req}`);
  }
  const readJsonEntry = (p: string) => JSON.parse(files.find((f) => f.path === p)!.bytes.toString('utf8')) as Record<string, unknown>;
  const manifest = readJsonEntry('plugin.json');
  const sidecar = readJsonEntry('sidecars/oasis/sidecar.json') as { env?: Record<string, string> };
  if (manifest.name !== OASIS_PLUGIN_NAME || manifest.version !== raw.version) throw new Error('plugin.json identity/version mismatch');
  if (sidecar.env?.AGY_OASIS_VERSION !== raw.version) throw new Error('sidecar.json version mismatch');
  return { format: 1, id: OASIS_PLUGIN_NAME, version: raw.version!, platform: String(raw.platform || 'universal'), files };
}

function acquireUpdateLock(lockPath: string): () => void {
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

function quoteShellPath(p: string, win: boolean): string {
  return win ? `"${p}"` : `'${p.replaceAll("'", "'\\''")}'`;
}

function prepareStagedPlugin(stageDir: string, bundle: DecodedReleaseBundle): void {
  const win = process.platform === 'win32';
  const runtime = path.isAbsolute(process.argv0) ? process.argv0 : process.execPath;
  fs.mkdirSync(stageDir, { recursive: true });
  for (const f of bundle.files) {
    const dest = path.resolve(stageDir, ...f.path.split('/'));
    if (path.relative(stageDir, dest).startsWith('..')) throw new Error(`Path escape blocked: ${f.path}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.bytes, { mode: !win && f.executable ? 0o755 : 0o644 });
  }
  const hookRel = `./bin/agy-oasis-hook${win ? '.exe' : ''}`;
  let nativeOk = false;
  const hookAbs = path.join(stageDir, hookRel);
  if (fs.existsSync(hookAbs)) {
    try {
      if (!win) fs.chmodSync(hookAbs, 0o755);
      nativeOk = (JSON.parse(execFileSync(hookAbs, ['--probe'], { timeout: 3000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) as { ok?: boolean }).ok === true;
    } catch {}
  }
  for (const rel of ['hooks.json', 'mcp_config.json', 'sidecars/oasis/sidecar.json']) {
    const full = path.join(stageDir, rel);
    const rewritten = JSON.stringify(JSON.parse(fs.readFileSync(full, 'utf8')), (key, val) => {
      if (key !== 'command' || typeof val !== 'string') return val;
      if (val === 'node') return runtime;
      if (nativeOk && val === 'node ./hooks/hook-fallback.mjs') return hookRel;
      return val.replace(/^node(?=\s)/, () => (/[^\w./:@+\\-]/.test(runtime) ? quoteShellPath(runtime, win) : runtime));
    }, 2);
    fs.writeFileSync(full, `${rewritten}\n`, 'utf8');
  }
}

function assertSafePluginDir(pluginDir: string): void {
  const existing = fs.lstatSync(pluginDir, { throwIfNoEntry: false });
  if (!existing) return;
  if (!existing.isDirectory()) throw new Error(`Refusing to overwrite non-Oasis directory: ${pluginDir}`);
  if (fs.readdirSync(pluginDir).length === 0) return;
  let name: unknown;
  try { name = (JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8')) as { name?: unknown })?.name; }
  catch { throw new Error(`Refusing to overwrite non-Oasis directory: ${pluginDir}`); }
  if (name !== OASIS_PLUGIN_NAME) throw new Error(`Refusing to overwrite non-Oasis directory: ${pluginDir}`);
}

function resolveSwapSleepMs(explicit: number | undefined, envVal: string | undefined): number {
  if (typeof explicit === 'number' && Number.isFinite(explicit) && explicit >= 0) return explicit;
  const fallback = process.platform === 'win32' ? 1500 : 1200;
  const trimmed = envVal?.trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function refreshCliLauncher(pluginDir: string, env: NodeJS.ProcessEnv): void {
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

export async function applyPluginUpdate(opts: {
  paths: OasisPaths; env?: NodeJS.ProcessEnv; updateService: OasisUpdateService; fetchFn?: UpdateFetchFn;
  channel?: UpdateChannel; expectedVersion?: string; bundleUrl?: string; sha256?: string; sha256Url?: string;
  swapSleepMs?: number; scheduleRestart?: () => void;
}): Promise<ApplyUpdateResult> {
  const env = opts.env ?? process.env;
  const fetchFn = opts.fetchFn ?? ((url, init) => fetch(url, init));
  const userHome = path.resolve(env.HOME || env.USERPROFILE || homedir());
  const pluginDir = path.resolve(env.AGY_OASIS_PLUGIN_DIR || path.join(userHome, '.gemini', 'config', 'plugins', OASIS_PLUGIN_NAME));
  const lockPath = path.join(opts.paths.oasisHome, 'update.lock');
  const statePath = path.join(opts.paths.oasisHome, 'update-state.json');

  let releaseLock: (() => void) | null = null;
  const pinnedVersion = opts.expectedVersion ? (normalizeVersionTag(opts.expectedVersion) || opts.expectedVersion.trim()) : undefined;
  let targetVersion = pinnedVersion;
  try {
    releaseLock = acquireUpdateLock(lockPath);
    assertSafePluginDir(pluginDir);

    let bundleUrl = opts.bundleUrl;
    let expectedSha = opts.sha256;
    let sha256Url = opts.sha256Url;
    if (!bundleUrl || (!expectedSha && !sha256Url)) {
      const checked = await opts.updateService.check({ force: true, channel: opts.channel ?? opts.updateService.getState().channel });
      if (!checked.updateAvailable || !checked.bundleUrl || !checked.sha256Url) {
        return { ok: false, status: 'idle', error: checked.updateAvailable ? 'Release has no auto-update bundle; please update manually.' : 'Already up to date.' };
      }
      if (pinnedVersion && checked.latestVersion && checked.latestVersion !== pinnedVersion) {
        throw new Error(`Release version mismatch: expected ${pinnedVersion}, got ${checked.latestVersion}`);
      }
      targetVersion = targetVersion || checked.latestVersion || undefined;
      bundleUrl = bundleUrl || checked.bundleUrl;
      sha256Url = sha256Url || checked.sha256Url;
    }
    if (!isAllowedGitHubDownloadUrl(bundleUrl, opts.updateService.repo, { allowRedirectHosts: false })) {
      throw new Error('Blocked untrusted update download URL');
    }

    opts.updateService.setInstallPhase('downloading', targetVersion);
    if (!expectedSha && sha256Url) {
      if (!isAllowedGitHubDownloadUrl(sha256Url, opts.updateService.repo, { allowRedirectHosts: false })) {
        throw new Error('Blocked untrusted checksum URL');
      }
      const shaInit: UpdateFetchInit = { method: 'GET', timeoutMs: 20_000, signal: AbortSignal.timeout(20_000) };
      const shaRes = await fetchFn(sha256Url, shaInit);
      if (shaRes.url && !isAllowedGitHubDownloadUrl(shaRes.url, opts.updateService.repo, { allowRedirectHosts: true })) {
        throw new Error('Blocked untrusted redirected checksum URL');
      }
      if (!shaRes.ok) throw new Error(`Failed to fetch release checksum (HTTP ${shaRes.status})`);
      expectedSha = parseSha256Checksum(await shaRes.text(), path.basename(new URL(bundleUrl).pathname)) ?? undefined;
      if (!expectedSha) throw new Error('Invalid SHA-256 checksum file');
    }

    const binInit: RequestInit & { timeoutMs?: number; maxResponseBytes?: number } = {
      method: 'GET',
      timeoutMs: 90_000,
      maxResponseBytes: MAX_UPDATER_RESPONSE_BYTES,
      signal: AbortSignal.timeout(90_000),
    };
    const binRes = await fetchFn(bundleUrl, binInit);
    if (binRes.url && !isAllowedGitHubDownloadUrl(binRes.url, opts.updateService.repo, { allowRedirectHosts: true })) {
      throw new Error('Blocked untrusted redirected download URL');
    }
    if (!binRes.ok) throw new Error(`Failed to download update bundle (HTTP ${binRes.status})`);
    const rawLen = binRes.headers?.get?.('content-length')?.trim();
    if (rawLen && Number.isFinite(Number(rawLen)) && Number(rawLen) > MAX_BUNDLE_DOWNLOAD_BYTES) {
      throw new Error('Release archive size out of bounds');
    }
    const gzBytes = Buffer.from(await binRes.arrayBuffer());

    opts.updateService.setInstallPhase('verifying', targetVersion);
    const decoded = validateAndDecodeReleaseBundle(gzBytes, expectedSha!, targetVersion);
    targetVersion = decoded.version;

    opts.updateService.setInstallPhase('installing', targetVersion);
    const pluginsParent = path.dirname(pluginDir);
    fs.mkdirSync(pluginsParent, { recursive: true, mode: 0o700 });
    const stagingBase = path.join(opts.paths.oasisHome, 'staging');
    fs.mkdirSync(stagingBase, { recursive: true, mode: 0o700 });
    const sameVol = fs.statSync(stagingBase).dev === fs.statSync(pluginsParent).dev;
    const txRoot = fs.mkdtempSync(path.join(sameVol ? stagingBase : path.dirname(pluginsParent), '.agy-oasis-upd-'));
    const stageDir = path.join(txRoot, OASIS_PLUGIN_NAME);
    const backupDir = path.join(txRoot, 'previous');
    const swapSleepMs = resolveSwapSleepMs(opts.swapSleepMs, env.AGY_OASIS_SWAP_SLEEP_MS);

    const renameWin = async (src: string, dst: string) => {
      for (let i = 0; ; i++) {
        try { fs.renameSync(src, dst); return; }
        catch (e) {
          const code = (e as NodeJS.ErrnoException | null)?.code ?? '';
          if (process.platform !== 'win32' || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') || i >= 8) throw e;
          await delay(Math.min(250, 25 * (i + 1)));
        }
      }
    };
    let committed = false;
    try {
      prepareStagedPlugin(stageDir, decoded);
      const hadExisting = fs.existsSync(pluginDir);
      if (hadExisting) await renameWin(pluginDir, backupDir);
      try {
        if (hadExisting && swapSleepMs > 0) await delay(swapSleepMs);
        await renameWin(stageDir, pluginDir);
        committed = true;
      } catch (swapErr) {
        if (hadExisting && fs.existsSync(backupDir) && !fs.existsSync(pluginDir)) {
          try { await renameWin(backupDir, pluginDir); } catch {}
        }
        throw swapErr;
      }
      refreshCliLauncher(pluginDir, env);
    } finally {
      if (committed || !fs.existsSync(backupDir)) { try { fs.rmSync(txRoot, { recursive: true, force: true }); } catch {} }
    }

    fs.writeFileSync(statePath, JSON.stringify({ status: 'completed', fromVersion: OASIS_PROTOCOL_VERSION, version: targetVersion, at: Date.now() }), { mode: 0o600 });
    opts.updateService.setInstallPhase(opts.scheduleRestart ? 'restarting' : 'completed', targetVersion);
    opts.scheduleRestart?.();
    return { ok: true, status: opts.scheduleRestart ? 'restarting' : 'completed', targetVersion, message: `Updated Oasis to v${targetVersion}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    opts.updateService.setInstallPhase('failed', targetVersion, msg);
    return { ok: false, status: 'failed', targetVersion, error: msg };
  } finally {
    releaseLock?.();
  }
}

/** Reads the installed `plugin.json` version on disk to detect external upgrades. */
export function readInstalledPluginVersion(env: NodeJS.ProcessEnv = process.env): string | null {
  try {
    const userHome = path.resolve(env.HOME || env.USERPROFILE || homedir());
    const pluginDir = path.resolve(env.AGY_OASIS_PLUGIN_DIR || path.join(userHome, '.gemini', 'config', 'plugins', OASIS_PLUGIN_NAME));
    const parsed = JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8')) as { name?: string; version?: string };
    return parsed.name === OASIS_PLUGIN_NAME && typeof parsed.version === 'string' ? parsed.version : null;
  } catch {
    return null;
  }
}
