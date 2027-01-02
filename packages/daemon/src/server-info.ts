import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { dirname, join, resolve } from 'node:path';
import {
  getOasisPaths,
  ServerInfoSchema,
  type OasisPathEnv,
  type OasisPaths,
  type ServerInfo,
} from '@agy-oasis/protocol';

export function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException | null)?.code;
    return code !== 'ESRCH';
  }
}

const WIN_RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
function renameSyncRetry(src: string, dst: string): void {
  for (let i = 0; ; i++) {
    try { renameSync(src, dst); return; }
    catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code ?? '';
      if (process.platform !== 'win32' || !WIN_RETRY_CODES.has(code) || i >= 8) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(200, 20 * (i + 1)));
    }
  }
}

function writeAtomicMode600(filePath: string, payload: string): void {
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.${randomUUID()}.tmp`;
  let renamed = false;
  try {
    writeFileSync(tmp, payload, { mode: 0o600, encoding: 'utf8' });
    renameSyncRetry(tmp, filePath);
    renamed = true;
  } finally {
    if (!renamed) { try { unlinkSync(tmp); } catch {} }
  }
  if (process.platform !== 'win32') {
    try {
      chmodSync(filePath, 0o600);
    } catch {}
  }
}

/**
 * Atomically persists `server_info.json` with strict `0600` permissions in both
 * product-local `$PLUGIN_DATA/server_info.json` and shared `$AGY_OASIS_HOME/server_info.json`.
 */
export function writeServerInfo(paths: OasisPaths, rawInfo: ServerInfo): ServerInfo {
  const info = ServerInfoSchema.parse(rawInfo);
  const json = JSON.stringify(info, null, 2) + '\n';
  writeAtomicMode600(paths.serverInfoPath, json);
  const sharedPath = join(paths.oasisHome, 'server_info.json');
  if (sharedPath !== paths.serverInfoPath) {
    try {
      writeAtomicMode600(sharedPath, json);
    } catch {}
  }
  return info;
}

function ownerPaths(paths: OasisPaths): string[] {
  return Array.from(new Set([paths.serverInfoPath, join(paths.oasisHome, 'server_info.json')]));
}

function readSidecar(filePath: string): ServerInfo | null {
  try {
    const parsed = ServerInfoSchema.safeParse(JSON.parse(readFileSync(filePath, 'utf8')));
    if (parsed.success && parsed.data.owner === 'sidecar' && parsed.data.host === '127.0.0.1') return parsed.data;
  } catch {}
  return null;
}

export function removeServerInfo(
  paths: OasisPaths, expectedPid = process.pid, expected?: Pick<ServerInfo, 'port' | 'startedAt'>,
): void {
  for (const filePath of ownerPaths(paths)) {
    const info = readSidecar(filePath);
    if (!info || info.pid !== expectedPid) continue;
    if (expected && (info.port !== expected.port || info.startedAt !== expected.startedAt)) continue;
    try { unlinkSync(filePath); } catch {}
  }
}

/** An older daemon steps down when a different living Sidecar claims its paths. */
export function isCurrentServerOwner(paths: OasisPaths, expectedPid = process.pid): boolean {
  return !ownerPaths(paths).some((filePath) => {
    const info = readSidecar(filePath);
    return info && info.pid !== expectedPid && isPidAlive(info.pid);
  });
}

/**
 * Request graceful shutdown from a previous Sidecar. A stale record may
 * reference a reused PID, so never send termination signals to that PID.
 */
export async function evictPreviousSidecar(paths: OasisPaths, selfPid = process.pid): Promise<void> {
  const previous = ownerPaths(paths).map((path) => ({ path, info: readSidecar(path) }));
  const seen = new Set<number>();
  for (const { path, info } of previous) {
    if (!info || info.pid === selfPid || seen.has(info.pid) || !isPidAlive(info.pid)) continue;
    const current = readSidecar(path);
    if (current?.pid !== info.pid || current.startedAt !== info.startedAt || current.port !== info.port) continue;
    seen.add(info.pid);
    const acknowledged = await new Promise<boolean>((done) => {
      const req = http.request(
        { hostname: '127.0.0.1', port: info.port, path: '/api/shutdown', method: 'POST', headers: { 'X-Sidecar-Token': info.token }, timeout: 1800 },
        (res) => {
          res.once('error', () => done(false));
          res.once('end', () => done(res.statusCode === 200));
          res.resume();
        },
      );
      req.once('timeout', () => { req.destroy(); done(false); });
      req.once('error', () => done(false));
      req.end();
    });
    if (!acknowledged) continue;
    const deadline = Date.now() + 3500;
    while (Date.now() < deadline && readSidecar(path)?.pid === info.pid && isPidAlive(info.pid)) {
      await new Promise((r) => setTimeout(r, 45));
    }
  }
}

/**
 * Resolves a live Sidecar/Daemon `ServerInfo` by checking `server_info.json` candidates
 * and verifying PID liveness via `process.kill(pid, 0)`.
 * When `env.AGY_OASIS_HOME` is explicitly set, discovery stays strictly isolated to
 * `${AGY_OASIS_HOME}/server_info.json` (and `${PLUGIN_DATA}/server_info.json` if set),
 * never falling back to `$HOME/.gemini/antigravity/plugin_data/...`.
 */
export function readLiveServerInfo(env: OasisPathEnv = process.env): ServerInfo | null {
  const explicitOasisHome =
    typeof env.AGY_OASIS_HOME === 'string' && env.AGY_OASIS_HOME.trim()
      ? resolve(env.AGY_OASIS_HOME.trim())
      : '';
  const explicitPluginData =
    typeof env.PLUGIN_DATA === 'string' && env.PLUGIN_DATA.trim()
      ? resolve(env.PLUGIN_DATA.trim())
      : '';

  const candidates: string[] = [];
  if (explicitOasisHome) {
    if (explicitPluginData) candidates.push(join(explicitPluginData, 'server_info.json'));
    candidates.push(join(explicitOasisHome, 'server_info.json'));
  } else {
    const appPaths = getOasisPaths(env, 'app');
    const cliPaths = getOasisPaths(env, 'cli');
    candidates.push(
      appPaths.serverInfoPath,
      join(appPaths.oasisHome, 'server_info.json'),
      cliPaths.serverInfoPath,
    );
  }
  const seen = new Set<string>();

  for (const filePath of candidates) {
    if (seen.has(filePath)) continue;
    seen.add(filePath);
    if (!existsSync(filePath)) continue;
    try {
      const raw = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
      const parsed = ServerInfoSchema.safeParse(raw);
      if (!parsed.success) continue;
      const h = (parsed.data.host || '').trim().toLowerCase();
      if (h !== '127.0.0.1' && h !== '::1' && h !== '[::1]' && h !== 'localhost') continue;
      if (isPidAlive(parsed.data.pid)) {
        return h === '::1' ? { ...parsed.data, host: '[::1]' } : parsed.data;
      }
    } catch {}
  }
  return null;
}
