import { spawn, type ChildProcess } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { createCodedError, sha256Hex } from '../shared/security.js';
import {
  buildRemoteBootstrapShell,
  buildSshSpawnArgs,
  validateSshDestination,
  type SshConnectionSpec,
} from './ssh-discovery.js';
import { SSH_RPC_PREFIX, type SshWorkerRequest, type SshWorkerResponse } from './ssh-remote-worker.js';

export * from './ssh-discovery.js';

export const MAX_SSH_STDOUT_BUFFER_BYTES = 32 * 1024 * 1024;

export interface SshRemoteClientOptions {
  sshCommand?: string;
  workerBundleCode?: string;
  spawnFn?: typeof spawn;
  env?: NodeJS.ProcessEnv;
  connectTimeoutMs?: number;
  requestTimeoutMs?: number;
}

interface PendingRpc {
  resolve: (value: Record<string, unknown>) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  cacheKey?: string;
}

interface ActiveSshSession {
  key: string;
  child: ChildProcess;
  ready: boolean;
  readyPromise: Promise<void>;
  pending: Map<string, PendingRpc>;
  revCache: Map<string, { rev: string; payload: Record<string, unknown> }>;
  lastUsedAt: number;
  failAll: (err: Error) => void;
}

const MAX_SSH_SESSIONS = 8;
const SSH_IDLE_TTL_MS = 10 * 60_000;

function terminateProcessHard(child: ChildProcess): void {
  try { child.kill(); } catch { /* ignore */ }
  const hard = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) {
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
    }
  }, 1500);
  hard.unref?.();
  child.once('exit', () => clearTimeout(hard));
}

export class SshRemoteManager {
  private readonly sshCommand: string;
  private readonly workerBundleCode: string;
  private readonly spawnFn: typeof spawn;
  private readonly env: NodeJS.ProcessEnv;
  private readonly connectTimeoutMs: number;
  private readonly requestTimeoutMs: number;
  private readonly sessions = new Map<string, ActiveSshSession>();
  private nextReqId = 1;

  constructor(options: SshRemoteClientOptions = {}) {
    this.sshCommand = options.sshCommand ?? 'ssh';
    this.workerBundleCode = options.workerBundleCode ?? '';
    this.spawnFn = options.spawnFn ?? spawn;
    this.env = options.env ?? process.env;
    this.connectTimeoutMs = options.connectTimeoutMs ?? 12_000;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 15_000;
  }

  private sessionKey(spec: SshConnectionSpec): string {
    return `${spec.host}|${spec.configFile ? sha256Hex(spec.configFile).slice(0, 12) : ''}`;
  }

  private evictIdleSessions(): void {
    const now = Date.now();
    for (const [k, s] of this.sessions) {
      if (s.ready && s.pending.size === 0 && now - s.lastUsedAt > SSH_IDLE_TTL_MS) {
        this.sessions.delete(k);
        s.failAll(createCodedError('SSH_IDLE_CLOSED', 'SSH session closed after idle TTL'));
        try { s.child.stdin?.end(); } catch { /* ignore */ }
        terminateProcessHard(s.child);
      }
    }
    while (this.sessions.size >= MAX_SSH_SESSIONS) {
      let oldest: ActiveSshSession | null = null;
      for (const s of this.sessions.values()) {
        if (s.ready && s.pending.size === 0 && (!oldest || s.lastUsedAt < oldest.lastUsedAt)) oldest = s;
      }
      if (!oldest) break;
      this.sessions.delete(oldest.key);
      oldest.failAll(createCodedError('SSH_EVICTED', 'SSH session evicted due to capacity limit'));
      try { oldest.child.stdin?.end(); } catch { /* ignore */ }
      terminateProcessHard(oldest.child);
    }
  }

  private ensureSession(spec: SshConnectionSpec): ActiveSshSession {
    const key = this.sessionKey(spec);
    const existing = this.sessions.get(key);
    if (existing && !existing.child.killed && existing.child.exitCode === null) {
      existing.lastUsedAt = Date.now();
      return existing;
    }
    if (!this.workerBundleCode) {
      throw createCodedError('SSH_WORKER_BUNDLE_MISSING', 'SSH remote worker esbuild bundle has not been loaded');
    }
    this.evictIdleSessions();

    const child = this.spawnFn(this.sshCommand, buildSshSpawnArgs(spec), {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: this.env,
    });

    const pending = new Map<string, PendingRpc>();
    const revCache = new Map<string, { rev: string; payload: Record<string, unknown> }>();
    let stdoutBuf = '';
    let stderrTail = '';
    let resolveReady!: () => void;
    let rejectReady!: (err: Error) => void;
    let settled = false;

    const readyPromise = new Promise<void>((res, rej) => {
      resolveReady = res;
      rejectReady = rej;
    });

    const connectTimer = setTimeout(() => {
      if (settled) return;
      terminateProcessHard(child);
      failAll(createCodedError('SSH_CONNECT_TIMEOUT', `SSH worker handshake timed out for ${spec.host}`));
    }, this.connectTimeoutMs);
    connectTimer.unref?.();

    const failAll = (err: Error) => {
      clearTimeout(connectTimer);
      if (!settled) { settled = true; rejectReady(err); }
      for (const [id, req] of pending) {
        clearTimeout(req.timer);
        req.reject(err);
        pending.delete(id);
      }
      if (this.sessions.get(key) === session) this.sessions.delete(key);
    };

    const session: ActiveSshSession = { key, child, ready: false, readyPromise, pending, revCache, lastUsedAt: Date.now(), failAll };
    this.sessions.set(key, session);

    child.stdin?.on('error', (err) => { terminateProcessHard(child); failAll(err); });
    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      stderrTail = (stderrTail + chunk).slice(-4096);
    });
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      stdoutBuf += chunk;
      if (Buffer.byteLength(stdoutBuf, 'utf8') > MAX_SSH_STDOUT_BUFFER_BYTES) {
        stdoutBuf = '';
        child.stdout?.destroy();
        terminateProcessHard(child);
        failAll(createCodedError('SSH_BUFFER_OVERFLOW', 'SSH remote worker stdout exceeded 32 MiB'));
        return;
      }
      let nl = stdoutBuf.indexOf('\n');
      while (nl >= 0) {
        const line = stdoutBuf.slice(0, nl).trim();
        stdoutBuf = stdoutBuf.slice(nl + 1);
        const prefixIdx = line.indexOf(SSH_RPC_PREFIX);
        if (prefixIdx >= 0) {
          try {
            const msg = JSON.parse(line.slice(prefixIdx + SSH_RPC_PREFIX.length)) as SshWorkerResponse;
            if (msg.type === 'ready' && !settled) {
              settled = true;
              session.ready = true;
              clearTimeout(connectTimer);
              resolveReady();
            } else if (msg.id && pending.has(msg.id)) {
              const entry = pending.get(msg.id)!;
              pending.delete(msg.id);
              clearTimeout(entry.timer);
              if (msg.ok && msg.result && typeof msg.result === 'object') {
                const resObj = msg.result as Record<string, unknown>;
                if (resObj.unchanged === true && entry.cacheKey) {
                  const cached = revCache.get(entry.cacheKey);
                  if (cached && cached.rev === resObj.rev) {
                    entry.resolve(cached.payload);
                    nl = stdoutBuf.indexOf('\n');
                    continue;
                  }
                }
                if (typeof resObj.rev === 'string' && entry.cacheKey) {
                  revCache.set(entry.cacheKey, { rev: resObj.rev, payload: resObj });
                }
                entry.resolve(resObj);
              } else {
                entry.reject(createCodedError('SSH_RPC_ERROR', msg.error || 'SSH worker RPC failed'));
              }
            }
          } catch {
            // ignore non-protocol noise
          }
        }
        nl = stdoutBuf.indexOf('\n');
      }
    });

    child.once('error', failAll);
    child.once('exit', (code) => {
      const detail = stderrTail.trim() ? `: ${stderrTail.trim().slice(-240)}` : '';
      failAll(createCodedError('SSH_WORKER_EXIT', `SSH remote worker exited (${code ?? 'signal'})${detail}`));
    });

    const b64Gzip = gzipSync(Buffer.from(this.workerBundleCode, 'utf8')).toString('base64');
    child.stdin?.write(buildRemoteBootstrapShell(b64Gzip));
    return session;
  }

  async call(
    hostOrSpec: string | SshConnectionSpec,
    method: SshWorkerRequest['method'],
    params: SshWorkerRequest['params'] = {},
  ): Promise<Record<string, unknown>> {
    const spec: SshConnectionSpec = typeof hostOrSpec === 'string'
      ? { host: validateSshDestination(hostOrSpec), configFile: '' }
      : { host: validateSshDestination(hostOrSpec.host), configFile: hostOrSpec.configFile };
    const session = this.ensureSession(spec);
    await session.readyPromise;

    const cacheKey = method !== 'ping' ? `${method}:${params.conversationId ?? ''}` : undefined;
    const cached = cacheKey ? session.revCache.get(cacheKey) : undefined;
    const effectiveParams = cached && !params.knownRev ? { ...params, knownRev: cached.rev } : params;
    const id = `r${this.nextReqId++}`;

    return await new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => {
        session.pending.delete(id);
        reject(createCodedError('SSH_RPC_TIMEOUT', `SSH RPC ${method} timed out`));
      }, this.requestTimeoutMs);
      timer.unref?.();
      session.pending.set(id, { resolve, reject, timer, cacheKey });
      const payload: SshWorkerRequest = { id, method, params: effectiveParams };
      if (!session.child.stdin || session.child.stdin.destroyed) {
        clearTimeout(timer);
        session.pending.delete(id);
        reject(createCodedError('SSH_STDIN_CLOSED', 'SSH remote worker stdin is closed'));
        return;
      }
      session.child.stdin.write(`${JSON.stringify(payload)}\n`);
    });
  }

  closeAll(): void {
    const err = createCodedError('SSH_CLOSED', 'SSH remote manager closed');
    const active = [...this.sessions.values()];
    this.sessions.clear();
    for (const session of active) {
      session.failAll(err);
      try { session.child.stdin?.end(); } catch { /* ignore */ }
      terminateProcessHard(session.child);
    }
  }
}
