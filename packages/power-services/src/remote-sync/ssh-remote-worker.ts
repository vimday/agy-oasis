import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

export const SSH_RPC_PREFIX = '__AGY_OASIS__:';

function defaultWorkerHome(env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = (env.HOME || env.USERPROFILE || '').trim();
  return fromEnv ? resolve(fromEnv) : homedir();
}

function defaultWorkerOasisDir(homeDir: string, env: NodeJS.ProcessEnv = process.env): string {
  const explicit = (env.AGY_OASIS_HOME || '').trim();
  return explicit ? resolve(explicit) : join(homeDir, '.gemini', 'oasis');
}

export interface SshWorkerRequest {
  id: string;
  method: 'ping' | 'telemetrySnapshot' | 'accountMeta' | 'usageExport';
  params?: { knownRev?: string; conversationId?: string; maxFiles?: number };
}

export interface SshWorkerResponse {
  id?: string;
  type: 'ready' | 'response' | 'error';
  ok?: boolean;
  result?: unknown;
  error?: string;
}

function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function withKnownRevElision(payload: Record<string, unknown>, knownRev?: string): Record<string, unknown> {
  const rev = sha256(JSON.stringify(payload));
  if (knownRev && knownRev === rev) {
    return { unchanged: true, rev };
  }
  return { ...payload, rev };
}

function collectTelemetrySummary(homeDir: string): Record<string, unknown> {
  const agyDir = join(homeDir, '.gemini', 'antigravity');
  const brainDir = join(agyDir, 'brain');
  const conversations: Array<{ id: string; mtimeMs: number; size: number }> = [];
  if (existsSync(brainDir)) {
    try {
      for (const entry of readdirSync(brainDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const transcript = join(brainDir, entry.name, '.system_generated', 'logs', 'transcript.jsonl');
        if (!existsSync(transcript)) continue;
        const st = statSync(transcript);
        if (st.isFile()) {
          conversations.push({ id: entry.name, mtimeMs: Math.floor(st.mtimeMs), size: st.size });
        }
      }
    } catch {
      // ignore unreadable dirs
    }
  }
  conversations.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return {
    host: hostname(),
    platform: process.platform,
    conversationCount: conversations.length,
    conversations: conversations.slice(0, 64),
  };
}

function collectAccountMeta(homeDir: string, env: NodeJS.ProcessEnv = process.env): Record<string, unknown> {
  const oasisDir = defaultWorkerOasisDir(homeDir, env);
  const marker = join(oasisDir, 'account-meta.json');
  if (existsSync(marker)) {
    try {
      const parsed = JSON.parse(readFileSync(marker, 'utf8')) as Record<string, unknown>;
      return { host: hostname(), meta: parsed };
    } catch {
      // fall through
    }
  }
  return { host: hostname(), meta: null };
}

export function handleWorkerRequest(
  req: SshWorkerRequest,
  homeDir = defaultWorkerHome(process.env),
  env: NodeJS.ProcessEnv = process.env,
): Record<string, unknown> {
  const knownRev = req.params?.knownRev;
  switch (req.method) {
    case 'ping':
      return { ok: true, host: hostname(), pid: process.pid, tsMs: Date.now() };
    case 'telemetrySnapshot':
      return withKnownRevElision(collectTelemetrySummary(homeDir), knownRev);
    case 'accountMeta':
      return withKnownRevElision(collectAccountMeta(homeDir, env), knownRev);
    case 'usageExport':
      return withKnownRevElision({ host: hostname(), telemetry: collectTelemetrySummary(homeDir) }, knownRev);
    default:
      throw new Error(`Unsupported SSH worker method: ${String((req as { method?: unknown }).method)}`);
  }
}

export function startSshRemoteWorkerStdio(
  homeDir = defaultWorkerHome(process.env),
  env: NodeJS.ProcessEnv = process.env,
): void {
  const emit = (msg: SshWorkerResponse): void => {
    process.stdout.write(`\n${SSH_RPC_PREFIX}${JSON.stringify(msg)}\n`);
  };
  emit({ type: 'ready', ok: true });
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let reqId: string | undefined;
    try {
      const req = JSON.parse(trimmed) as Partial<SshWorkerRequest>;
      if (typeof req.id === 'string' && req.id) reqId = req.id;
      if (!req || typeof req.method !== 'string') {
        throw new Error('Invalid SSH worker request');
      }
      const result = handleWorkerRequest(req as SshWorkerRequest, homeDir, env);
      emit({ id: reqId, type: 'response', ok: true, result });
    } catch (err) {
      emit({
        ...(reqId ? { id: reqId } : {}),
        type: 'error',
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

// Execute automatically when invoked directly as bundled remote worker script.
if (process.argv[1] && /(?:ssh-remote-worker|agy-oasis-worker)/.test(process.argv[1])) {
  startSshRemoteWorkerStdio();
}
