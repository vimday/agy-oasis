import { spawn } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, realpathSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createAbortError, createCodedError, createScopedSignal, isInsideRoot, readFileNoFollowBounded } from '../shared/security.js';
import {
  awaitChildTermination,
  BoundedLineReader,
  BoundedTextCollector,
  DEFAULT_WORKER_STDERR_BYTES,
  MAX_WORKER_STDOUT_BYTES,
  terminateChildProcess,
  WORKER_SIGKILL_GRACE_MS,
} from './process-limits.js';
import {
  buildSanitizedWorkerEnv,
  DEFAULT_WORKER_PERMISSION_CEILING,
  clampWorkerPermission,
  WORKER_PERMISSIONS,
  type WorkerBackend,
  type WorkerPermission,
  type WorkerProbeResult,
  type WorkerRunRequest,
  type WorkerRunResult,
} from './types.js';

export const SUBAGENT_ADAPTER_FILENAME = 'subagent-adapter.json';
export const SUBAGENT_ADAPTER_MAX_BYTES = 32 * 1024;
const ADAPTER_ID_RE = /^[a-z0-9][a-z0-9-]{1,31}$/;
const ENTRY_EXT_RE = /\.(?:mjs|cjs|js)$/i;
const RESERVED_IDS = new Set(['codex', 'claude', 'api', 'cli', 'auto', 'default', 'ext', 'adapter', 'mod', 'system', 'builtin']);

export interface CompanionAdapterManifest {
  schemaVersion: 1;
  id: string;
  displayName: string;
  runtime: 'node';
  entry: string;
  entryPath: string;
  defaultModel: string;
  capabilities: {
    streaming: boolean;
    resume: boolean;
    images: boolean;
    permissions: WorkerPermission[];
  };
}

function resolveNonSymlinkEntry(realModRoot: string, relEntry: unknown): string {
  if (typeof relEntry !== 'string') throw createCodedError('INVALID_ADAPTER_ENTRY', 'Adapter entry must be a relative string');
  const trimmed = relEntry.trim();
  if (!trimmed || trimmed.length > 200 || trimmed.includes('\0') || trimmed.includes('\\') || trimmed.startsWith('/') || isAbsolute(trimmed)) {
    throw createCodedError('ENTRY_PATH_ESCAPE', 'Adapter entry must be a safe relative POSIX path');
  }
  const parts = trimmed.replace(/^\.\//, '').split('/');
  if (!parts.length || parts.some((s) => !s || s === '.' || s === '..')) {
    throw createCodedError('ENTRY_PATH_ESCAPE', 'Adapter entry contains path traversal');
  }
  if (!ENTRY_EXT_RE.test(parts[parts.length - 1]!)) {
    throw createCodedError('UNSUPPORTED_ENTRY_EXT', 'Adapter entry must end with .mjs, .cjs, or .js');
  }
  let cursor = realModRoot;
  for (let i = 0; i < parts.length; i++) {
    cursor = join(cursor, parts[i]!);
    const st = lstatSync(cursor);
    if (st.isSymbolicLink()) throw createCodedError('ENTRY_SYMLINK_REJECTED', 'Symlinks are forbidden in adapter entry path');
    if (i < parts.length - 1 && !st.isDirectory()) throw createCodedError('INVALID_ADAPTER_ENTRY', 'Adapter entry directory invalid');
    if (i === parts.length - 1 && !st.isFile()) throw createCodedError('INVALID_ADAPTER_ENTRY', 'Adapter entry must be a regular file');
  }
  const realEntry = realpathSync(cursor);
  if (!isInsideRoot(realModRoot, realEntry)) {
    throw createCodedError('ENTRY_PATH_ESCAPE', 'Adapter entry escapes mod directory');
  }
  return realEntry;
}

export function loadCompanionAdapterManifest(modRootDir: string): CompanionAdapterManifest {
  const realModRoot = realpathSync(modRootDir);
  const manifestPath = join(realModRoot, SUBAGENT_ADAPTER_FILENAME);
  const manifestStat = lstatSync(manifestPath);
  if (manifestStat.isSymbolicLink()) {
    throw createCodedError('MANIFEST_SYMLINK_REJECTED', 'subagent-adapter.json cannot be a symbolic link');
  }
  const rawBuf = readFileNoFollowBounded(manifestPath, SUBAGENT_ADAPTER_MAX_BYTES);
  const raw = JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>;
  if (raw.schemaVersion !== 1) throw createCodedError('UNSUPPORTED_ADAPTER_SCHEMA', 'Only subagent-adapter.json v1 is supported');
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!ADAPTER_ID_RE.test(id) || RESERVED_IDS.has(id)) {
    throw createCodedError('INVALID_ADAPTER_ID', `Invalid or reserved adapter id: ${id}`);
  }
  const runtime = raw.runtime === undefined ? 'node' : String(raw.runtime).trim().toLowerCase();
  if (runtime !== 'node') throw createCodedError('UNSUPPORTED_ADAPTER_RUNTIME', 'Only node runtime is supported');
  const entryPath = resolveNonSymlinkEntry(realModRoot, raw.entry);
  const caps = (raw.capabilities && typeof raw.capabilities === 'object' ? raw.capabilities : {}) as Record<string, unknown>;
  const perms = Array.isArray(caps.permissions)
    ? caps.permissions.filter((p): p is WorkerPermission => typeof p === 'string' && (WORKER_PERMISSIONS as readonly string[]).includes(p))
    : (['read-only', 'workspace-write'] as WorkerPermission[]);

  return {
    schemaVersion: 1,
    id,
    displayName: typeof raw.displayName === 'string' && raw.displayName.trim() ? raw.displayName.trim().slice(0, 64) : id,
    runtime: 'node',
    entry: String(raw.entry).trim(),
    entryPath,
    defaultModel: typeof raw.defaultModel === 'string' ? raw.defaultModel.trim().slice(0, 160) : '',
    capabilities: {
      streaming: caps.streaming !== false,
      resume: caps.resume === true,
      images: caps.images === true,
      permissions: perms.length ? perms : ['read-only'],
    },
  };
}

export class CompanionModAdapterBackend implements WorkerBackend {
  readonly id: string;
  readonly kind = 'companion-adapter' as const;
  readonly displayName: string;
  readonly manifest: CompanionAdapterManifest;
  private readonly nodeBin: string;
  private readonly spawnFn: typeof spawn;
  private readonly maxOutputBytes: number;
  private readonly killGraceMs: number;

  constructor(
    manifest: CompanionAdapterManifest,
    options: { nodeBin?: string; spawnFn?: typeof spawn; maxOutputBytes?: number; killGraceMs?: number } = {},
  ) {
    this.manifest = manifest;
    this.id = manifest.id;
    this.displayName = manifest.displayName;
    this.nodeBin = options.nodeBin ?? process.execPath;
    this.spawnFn = options.spawnFn ?? spawn;
    this.maxOutputBytes = Math.min(options.maxOutputBytes ?? MAX_WORKER_STDOUT_BYTES, MAX_WORKER_STDOUT_BYTES);
    this.killGraceMs = options.killGraceMs ?? WORKER_SIGKILL_GRACE_MS;
  }

  async probe(signal?: AbortSignal): Promise<WorkerProbeResult> {
    const scoped = createScopedSignal(signal, 4000, 'Companion adapter probe timed out');
    try {
      return await new Promise<WorkerProbeResult>((resolve) => {
        if (scoped.signal.aborted) {
          return resolve({ available: false, version: '', defaultModel: this.manifest.defaultModel, models: [], error: 'Companion adapter probe timed out' });
        }
        const env = { ...buildSanitizedWorkerEnv(), ELECTRON_RUN_AS_NODE: '1' };
        const child = this.spawnFn(this.nodeBin, [this.manifest.entryPath, '--probe'], {
          env,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let settled = false;
        let cancelTerminate: (() => void) | null = null;
        const finish = (res: WorkerProbeResult) => {
          if (settled) return;
          settled = true;
          cancelTerminate?.();
          scoped.signal.removeEventListener('abort', onAbort);
          resolve(res);
        };
        const onAbort = () => {
          child.stdout?.destroy?.();
          child.stderr?.destroy?.();
          cancelTerminate = terminateChildProcess(child, this.killGraceMs);
          finish({ available: false, version: '', defaultModel: this.manifest.defaultModel, models: [], error: 'Companion adapter probe timed out' });
        };
        scoped.signal.addEventListener('abort', onAbort, { once: true });
        let stdout = '';
        child.stdout?.setEncoding('utf8');
        child.stdout?.on('data', (c: string) => { if (!settled && stdout.length < 512 * 1024) stdout += c; });
        child.once('error', (err) => finish({ available: false, version: '', defaultModel: this.manifest.defaultModel, models: [], error: err.message }));
        child.once('close', (code) => {
          if (code !== 0) {
            return finish({ available: false, version: '', defaultModel: this.manifest.defaultModel, models: [], error: `Probe exited ${code}` });
          }
          try {
            const parsed = JSON.parse(stdout.trim()) as { version?: string; defaultModel?: string; models?: Array<string | { model?: string; id?: string }> };
            const models = (parsed.models ?? [])
              .map((m) => (typeof m === 'string' ? m : (m.model ?? m.id ?? '')))
              .filter(Boolean);
            finish({
              available: true,
              version: parsed.version ?? '1',
              defaultModel: parsed.defaultModel ?? this.manifest.defaultModel,
              models,
            });
          } catch {
            finish({ available: false, version: '', defaultModel: this.manifest.defaultModel, models: [], error: 'Invalid probe JSON' });
          }
        });
      });
    } finally {
      scoped.cleanup();
    }
  }

  async run(request: WorkerRunRequest): Promise<WorkerRunResult> {
    const startedAt = Date.now();
    const permission = clampWorkerPermission(
      request.permission,
      request.permissionCeiling ?? DEFAULT_WORKER_PERMISSION_CEILING,
      this.manifest.capabilities.permissions,
    );
    const scoped = createScopedSignal(request.signal, request.timeoutMs ?? 300_000, 'Companion adapter run timed out');
    try {
      return await new Promise<WorkerRunResult>((resolve, reject) => {
        if (scoped.signal.aborted) return reject(createAbortError(scoped.signal.reason));
        const env = { ...buildSanitizedWorkerEnv(), ELECTRON_RUN_AS_NODE: '1' };
        const child = this.spawnFn(this.nodeBin, [this.manifest.entryPath, '--run'], {
          cwd: request.cwd,
          env,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
        if (typeof child.pid === 'number' && child.pid > 0) request.onSpawn?.(child.pid);
        const stderrCollector = new BoundedTextCollector(Math.min(DEFAULT_WORKER_STDERR_BYTES, this.maxOutputBytes));
        const textCollector = new BoundedTextCollector(this.maxOutputBytes);
        let sessionId = request.sessionId;
        let settled = false;
        let aborting = false;
        const onAbort = () => {
          if (settled || aborting) return;
          aborting = true;
          child.stdout?.destroy?.();
          child.stderr?.destroy?.();
          void awaitChildTermination(child, this.killGraceMs).finally(() => {
            if (settled) return;
            settled = true;
            reject(createAbortError(scoped.signal.reason));
          });
        };
        scoped.signal.addEventListener('abort', onAbort, { once: true });

        const reader = new BoundedLineReader((line) => {
          if (!line.startsWith('{')) return;
          try {
            const ev = JSON.parse(line) as Record<string, unknown>;
            if (typeof ev.sessionId === 'string') sessionId = ev.sessionId;
            if (ev.type === 'delta' && typeof ev.text === 'string') {
              textCollector.append(ev.text);
              request.onProgress?.({ phase: 'answering', delta: ev.text, tsMs: Date.now() });
            } else if (ev.type === 'result' && typeof ev.text === 'string') {
              textCollector.replace(ev.text);
            }
          } catch {
            // ignore malformed NDJSON lines
          }
        }, this.maxOutputBytes);
        child.stdout?.setEncoding('utf8');
        child.stdout?.on('data', (chunk: string) => { if (!settled && !aborting) reader.push(chunk); });
        child.stderr?.setEncoding('utf8');
        child.stderr?.on('data', (c: string) => { if (!settled && !aborting) stderrCollector.append(c); });
        child.once('error', (err) => { if (settled || aborting) return; settled = true; scoped.signal.removeEventListener('abort', onAbort); reject(err); });
        child.once('close', (code) => {
          if (settled || aborting) return;
          settled = true;
          reader.flush();
          scoped.signal.removeEventListener('abort', onAbort);
          resolve({
            ok: code === 0,
            backendId: this.id,
            kind: this.kind,
            text: textCollector.toString().trim(),
            sessionId,
            model: request.model || this.manifest.defaultModel || undefined,
            durationMs: Date.now() - startedAt,
            ...(code !== 0 ? { error: stderrCollector.toString().trim() || `Adapter exited with code ${code}` } : {}),
          });
        });

        const payload = {
          protocolVersion: 1,
          prompt: request.prompt,
          cwd: request.cwd,
          permission,
          model: request.model || this.manifest.defaultModel,
          sessionId: request.sessionId || '',
        };
        child.stdin?.on('error', () => {});
        child.stdin?.end(`${JSON.stringify(payload)}\n`, 'utf8');
      });
    } finally {
      scoped.cleanup();
    }
  }
}

export function discoverCompanionModBackends(pluginsDir: string): CompanionModAdapterBackend[] {
  if (!existsSync(pluginsDir)) return [];
  const loaded: CompanionModAdapterBackend[] = [];
  let entries;
  try {
    entries = readdirSync(pluginsDir, { withFileTypes: true });
  } catch {
    return [];
  }
  for (const entry of entries) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
    const modRoot = join(pluginsDir, entry.name);
    const manifestPath = join(modRoot, SUBAGENT_ADAPTER_FILENAME);
    try {
      if (!existsSync(manifestPath) || lstatSync(manifestPath).isSymbolicLink()) continue;
      loaded.push(new CompanionModAdapterBackend(loadCompanionAdapterManifest(modRoot)));
    } catch {
      // Ignore invalid or untrusted companion manifests
    }
  }
  return loaded;
}
