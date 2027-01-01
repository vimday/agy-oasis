import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { createAbortError, createCodedError, createScopedSignal } from '../shared/security.js';
import {
  awaitChildTermination,
  BoundedLineReader,
  BoundedTextCollector,
  DEFAULT_WORKER_STDERR_BYTES,
  MAX_WORKER_STDOUT_BYTES,
  WORKER_SIGKILL_GRACE_MS,
} from './process-limits.js';
import {
  buildSanitizedWorkerEnv,
  DEFAULT_WORKER_PERMISSION_CEILING,
  clampWorkerPermission,
  isValidWorkerModel,
  isValidWorkerSessionId,
  type WorkerBackend,
  type WorkerPermission,
  type WorkerProbeResult,
  type WorkerRunRequest,
  type WorkerRunResult,
} from './types.js';

const execFileAsync = promisify(execFile);

export interface CodexBackendOptions {
  binPath?: string;
  defaultModel?: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  spawnFn?: typeof spawn;
  execFileFn?: (file: string, args: string[], opts: { timeout: number; encoding: BufferEncoding; env: NodeJS.ProcessEnv }) => Promise<{ stdout: string }>;
  maxOutputBytes?: number;
  killGraceMs?: number;
}

function mapPermissionToSandbox(permission: WorkerPermission): string {
  if (permission === 'full-access') return 'danger-full-access';
  if (permission === 'workspace-write' || permission === 'workspace-exec') return 'workspace-write';
  return 'read-only';
}

export const VALID_EFFORT_RE = /^(?:minimal|none|low|medium|high|xhigh)$/;
const WIN_CMD_META_RE = /[&|<>^%!"()`;$\r\n\0]/;

function tryResolveNpmShimJs(cmdPath: string): string | null {
  try {
    const content = readFileSync(cmdPath, 'utf8');
    const m = content.match(/"(?:%~dp0|%dp0%)\\([^"\r\n]+\.(?:m?js|cjs))"/i);
    if (!m) return null;
    const candidate = join(dirname(cmdPath), m[1]!.replace(/\\/g, '/'));
    return existsSync(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function resolveWinCmdLaunch(
  binPath: string,
  args: string[],
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
): { file: string; args: string[]; env?: NodeJS.ProcessEnv } {
  if (platform !== 'win32') return { file: binPath, args };
  let resolved = binPath;
  if (!/[\\/]/.test(binPath) && !/\.(?:exe|cmd|bat|com)$/i.test(binPath)) {
    const sep = platform === 'win32' ? ';' : delimiter;
    const dirs = (env.PATH || env.Path || '').split(sep).map((d) => d.trim().replace(/^"+|"+$/g, '')).filter(Boolean);
    for (const dir of dirs) {
      for (const ext of ['.exe', '.cmd', '.bat']) {
        const cand = join(dir, `${binPath}${ext}`);
        if (existsSync(cand)) { resolved = cand; break; }
      }
      if (resolved !== binPath) break;
    }
  }
  if (/\.(?:cmd|bat)$/i.test(resolved)) {
    const shimJs = tryResolveNpmShimJs(resolved);
    if (shimJs) {
      return {
        file: process.execPath,
        args: [shimJs, ...args],
        ...(process.versions.electron ? { env: { ...env, ELECTRON_RUN_AS_NODE: '1' } } : {}),
      };
    }
    if (WIN_CMD_META_RE.test(resolved) || args.some((a) => WIN_CMD_META_RE.test(a))) {
      throw createCodedError('INVALID_WORKER_ARG', 'Refused unsafe shell metacharacters in Windows command shim arguments');
    }
    const getCi = (key: string) => Object.entries(env).find(([k]) => k.toLowerCase() === key)?.[1]?.trim() ?? '';
    const rawSysRoot = getCi('systemroot');
    const safeSysRoot = /^[a-z]:\\(?:[^\\&|<>^%!"()`;$\r\n\0.][^\\&|<>^%!"()`;$\r\n\0]*\\?)+$/i.test(rawSysRoot) && !rawSysRoot.includes('..')
      ? rawSysRoot.replace(/\\+$/, '')
      : 'C:\\Windows';
    return { file: `${safeSysRoot}\\System32\\cmd.exe`, args: ['/d', '/s', '/c', resolved, ...args] };
  }
  return { file: resolved, args };
}

export function buildCodexExecArgs(request: WorkerRunRequest, platform: NodeJS.Platform = process.platform): string[] {
  const permission = clampWorkerPermission(request.permission, request.permissionCeiling ?? DEFAULT_WORKER_PERMISSION_CEILING);
  const sandbox = mapPermissionToSandbox(permission);
  const winArgs = platform === 'win32' ? ['-c', "windows.sandbox='unelevated'"] : [];
  const ephemeralArgs = request.ephemeral ? ['--ephemeral'] : [];
  const model = request.model?.trim() ?? '';
  if (model && !isValidWorkerModel(model)) throw createCodedError('INVALID_MODEL', `Invalid Codex model: ${model}`);
  const sessionId = request.sessionId?.trim() ?? '';
  if (sessionId && !isValidWorkerSessionId(sessionId)) throw createCodedError('INVALID_SESSION_ID', 'Invalid Codex session ID');
  const effort = request.reasoningEffort?.trim().toLowerCase() ?? '';
  if (effort && !VALID_EFFORT_RE.test(effort)) throw createCodedError('INVALID_REASONING_EFFORT', `Invalid Codex reasoning effort: ${effort}`);

  if (sessionId) {
    return [
      'exec', 'resume', '--json', '--skip-git-repo-check',
      ...ephemeralArgs,
      '-c', `sandbox_mode='${sandbox}'`,
      ...winArgs,
      ...(model ? ['-m', model] : []),
      ...(effort ? ['-c', `model_reasoning_effort='${effort}'`] : []),
      sessionId,
      '-',
    ];
  }
  return [
    'exec', '--json', '--skip-git-repo-check',
    ...ephemeralArgs,
    '-C', request.cwd,
    '-s', sandbox,
    ...winArgs,
    ...(model ? ['-m', model] : []),
    ...(effort ? ['-c', `model_reasoning_effort='${effort}'`] : []),
    '-',
  ];
}

export class CodexCliBackend implements WorkerBackend {
  readonly id = 'codex';
  readonly kind = 'codex' as const;
  readonly displayName = 'Codex CLI';
  private readonly binPath: string;
  private readonly defaultModel: string;
  private readonly platform: NodeJS.Platform;
  private readonly env: NodeJS.ProcessEnv;
  private readonly spawnFn: typeof spawn;
  private readonly execFn: NonNullable<CodexBackendOptions['execFileFn']>;
  private readonly maxOutputBytes: number;
  private readonly killGraceMs: number;

  constructor(options: CodexBackendOptions = {}) {
    this.binPath = options.binPath ?? 'codex';
    this.defaultModel = options.defaultModel ?? '';
    this.platform = options.platform ?? process.platform;
    this.env = options.env ?? process.env;
    this.spawnFn = options.spawnFn ?? spawn;
    this.execFn = options.execFileFn ?? (execFileAsync as unknown as NonNullable<CodexBackendOptions['execFileFn']>);
    this.maxOutputBytes = Math.min(options.maxOutputBytes ?? MAX_WORKER_STDOUT_BYTES, MAX_WORKER_STDOUT_BYTES);
    this.killGraceMs = options.killGraceMs ?? WORKER_SIGKILL_GRACE_MS;
  }

  async probe(): Promise<WorkerProbeResult> {
    try {
      const env = buildSanitizedWorkerEnv(this.env);
      const launch = resolveWinCmdLaunch(this.binPath, ['--version'], this.platform, env);
      const res = await this.execFn(launch.file, launch.args, { timeout: 4000, encoding: 'utf8', env: launch.env ?? env });
      const version = res.stdout.trim().split(/\r?\n/)[0] ?? '';
      return { available: Boolean(version), version, defaultModel: this.defaultModel, models: this.defaultModel ? [this.defaultModel] : [] };
    } catch (err) {
      return { available: false, version: '', defaultModel: this.defaultModel, models: [], error: err instanceof Error ? err.message : String(err) };
    }
  }

  async run(request: WorkerRunRequest): Promise<WorkerRunResult> {
    if (!request.prompt.trim()) throw createCodedError('PROMPT_REQUIRED', 'Worker prompt is required');
    const startedAt = Date.now();
    const args = buildCodexExecArgs(request, this.platform);
    const scoped = createScopedSignal(request.signal, request.timeoutMs ?? 600_000, 'Codex worker timed out');

    try {
      return await new Promise<WorkerRunResult>((resolve, reject) => {
        if (scoped.signal.aborted) return reject(createAbortError(scoped.signal.reason));
        const env = buildSanitizedWorkerEnv(this.env);
        const launch = resolveWinCmdLaunch(this.binPath, args, this.platform, env);
        const child = this.spawnFn(launch.file, launch.args, {
          cwd: request.cwd,
          env: launch.env ?? env,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
        if (typeof child.pid === 'number' && child.pid > 0) request.onSpawn?.(child.pid);
        const stderrCollector = new BoundedTextCollector(Math.min(DEFAULT_WORKER_STDERR_BYTES, this.maxOutputBytes));
        const textCollector = new BoundedTextCollector(this.maxOutputBytes);
        let sessionId = request.sessionId;
        let usage: WorkerRunResult['usage'];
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
            if (typeof ev.thread_id === 'string') sessionId = ev.thread_id;
            const item = ev.item as Record<string, unknown> | undefined;
            if (ev.type === 'item.completed' && item?.type === 'agent_message' && typeof item.text === 'string') {
              textCollector.append(item.text, '\n');
              request.onProgress?.({ phase: 'answering', delta: item.text, tsMs: Date.now() });
            } else if (ev.type === 'item.started' && typeof item?.type === 'string') {
              request.onProgress?.({ phase: 'tool', toolName: item.type, tsMs: Date.now() });
            } else if (ev.type === 'turn.completed' && ev.usage && typeof ev.usage === 'object') {
              const u = ev.usage as Record<string, number>;
              usage = {
                inputTokens: u.input_tokens ?? 0,
                outputTokens: u.output_tokens ?? 0,
                cacheReadTokens: u.cached_input_tokens ?? 0,
              };
            }
          } catch {
            // ignore malformed json line
          }
        }, this.maxOutputBytes);

        child.stdout?.setEncoding('utf8');
        child.stdout?.on('data', (chunk: string) => { if (!settled && !aborting) reader.push(chunk); });
        child.stderr?.setEncoding('utf8');
        child.stderr?.on('data', (chunk: string) => { if (!settled && !aborting) stderrCollector.append(chunk); });
        child.once('error', (err) => {
          if (settled || aborting) return;
          settled = true;
          scoped.signal.removeEventListener('abort', onAbort);
          reject(err);
        });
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
            model: request.model || this.defaultModel || undefined,
            usage,
            durationMs: Date.now() - startedAt,
            ...(code !== 0 ? { error: stderrCollector.toString().trim() || `Codex exited with code ${code}` } : {}),
          });
        });

        request.onProgress?.({ phase: 'starting', tsMs: Date.now() });
        child.stdin?.on('error', () => {});
        child.stdin?.end(request.prompt, 'utf8');
      });
    } finally {
      scoped.cleanup();
    }
  }
}
