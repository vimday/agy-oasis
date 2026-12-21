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

function writeAtomicMode600(filePath: string, payload: string): void {
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.${randomUUID()}.tmp`;
  writeFileSync(tmp, payload, { mode: 0o600, encoding: 'utf8' });
  renameSync(tmp, filePath);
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

export function removeServerInfo(paths: OasisPaths, expectedPid = process.pid): void {
  const candidates = [paths.serverInfoPath, join(paths.oasisHome, 'server_info.json')];
  for (const filePath of candidates) {
    try {
      if (!existsSync(filePath)) continue;
      const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as { pid?: number };
      if (parsed?.pid === expectedPid) {
        unlinkSync(filePath);
      }
    } catch {}
  }
}

/**
 * Fencing check: returns `false` if a newer living Sidecar PID has claimed `server_info.json`.
 * Prevents stale orphaned daemons from pushing outdated config/visualizers over CDP.
 */
export function isCurrentServerOwner(paths: OasisPaths, expectedPid = process.pid): boolean {
  const candidates = [paths.serverInfoPath, join(paths.oasisHome, 'server_info.json')];
  for (const filePath of candidates) {
    try {
      if (!existsSync(filePath)) continue;
      const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as { pid?: number };
      if (typeof parsed?.pid === 'number' && parsed.pid !== expectedPid && isPidAlive(parsed.pid)) {
        return false;
      }
    } catch {}
  }
  return true;
}

/**
 * Gracefully retires any prior live Sidecar owning `paths` before taking over as the single owner.
 */
export async function evictPreviousSidecar(paths: OasisPaths, selfPid = process.pid): Promise<void> {
  const candidates = Array.from(new Set([paths.serverInfoPath, join(paths.oasisHome, 'server_info.json')]));
  const targets = new Map<number, { port?: number; token?: string }>();
  for (const filePath of candidates) {
    try {
      if (!existsSync(filePath)) continue;
      const parsed = ServerInfoSchema.safeParse(JSON.parse(readFileSync(filePath, 'utf8')));
      if (!parsed.success) continue;
      const { pid, port, token } = parsed.data;
      if (pid !== selfPid && isPidAlive(pid)) targets.set(pid, { port, token });
    } catch {}
  }
  for (const [pid, meta] of targets) {
    if (meta.port && meta.token) {
      await new Promise<void>((done) => {
        const req = http.request(
          { hostname: '127.0.0.1', port: meta.port, path: '/api/shutdown', method: 'POST', headers: { 'X-Sidecar-Token': meta.token }, timeout: 350 },
          (res) => { res.resume(); res.on('end', done); },
        );
        req.on('timeout', () => { req.destroy(); done(); });
        req.on('error', () => done());
        req.end();
      });
    }
    const deadline = Date.now() + 450;
    while (Date.now() < deadline && isPidAlive(pid)) {
      await new Promise((r) => setTimeout(r, 45));
    }
    if (isPidAlive(pid)) {
      try { process.kill(pid, 'SIGTERM'); } catch {}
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
      if (isPidAlive(parsed.data.pid)) {
        return parsed.data;
      }
    } catch {}
  }
  return null;
}
