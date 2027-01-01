import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { resolveWinCmdLaunch, VALID_EFFORT_RE } from './codex-backend.js';
import { createAbortError, createCodedError, createScopedSignal } from '../shared/security.js';
import {
  awaitChildTermination,
  BoundedLineReader,
  BoundedTextCollector,
  DEFAULT_WORKER_STDERR_BYTES,
  MAX_WORKER_STDOUT_BYTES,
  truncateUtf8Bytes,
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
export const CLAUDE_MIN_PERMISSION_PROMPTS_VERSION = '2.1.50';

const PERMISSION_ARGS: Record<WorkerPermission, string[]> = {
  'read-only': ['--permission-mode', 'plan'],
  'workspace-write': ['--permission-mode', 'acceptEdits'],
  'workspace-exec': ['--permission-mode', 'acceptEdits', '--permission-prompts', 'none'],
  'full-access': ['--dangerously-skip-permissions'],
};

export interface ClaudeBackendOptions {
  binPath?: string;
  cliVersion?: string;
  defaultModel?: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  spawnFn?: typeof spawn;
  execFileFn?: (file: string, args: string[], opts: { timeout: number; encoding: BufferEncoding; env: NodeJS.ProcessEnv }) => Promise<{ stdout: string }>;
  maxOutputBytes?: number;
  killGraceMs?: number;
}

export function parseClaudeSemver(raw: string): [number, number, number] | null {
  const m = raw.match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function supportsClaudePermissionPromptsNone(version: string): boolean {
  const parsed = parseClaudeSemver(version);
  const min = parseClaudeSemver(CLAUDE_MIN_PERMISSION_PROMPTS_VERSION)!;
  if (!parsed) return false;
  for (let i = 0; i < 3; i++) {
    if (parsed[i]! !== min[i]!) return parsed[i]! > min[i]!;
  }
  return true;
}

export function buildClaudeExecArgs(request: WorkerRunRequest, cliVersion = ''): string[] {
  const permission = clampWorkerPermission(request.permission, request.permissionCeiling ?? DEFAULT_WORKER_PERMISSION_CEILING);
  if (permission === 'workspace-exec' && cliVersion && !supportsClaudePermissionPromptsNone(cliVersion)) {
    throw createCodedError(
      'CLAUDE_VERSION_UNSUPPORTED',
      `Claude CLI ${cliVersion} does not support --permission-prompts none (requires >= ${CLAUDE_MIN_PERMISSION_PROMPTS_VERSION})`,
    );
  }
  const model = request.model?.trim() ?? '';
  if (model && model !== 'default' && !isValidWorkerModel(model)) {
    throw createCodedError('INVALID_MODEL', `Invalid Claude model: ${model}`);
  }
  const sessionId = request.sessionId?.trim() ?? '';
  if (sessionId && !isValidWorkerSessionId(sessionId)) {
    throw createCodedError('INVALID_SESSION_ID', 'Invalid Claude session ID');
  }
  const effort = request.reasoningEffort?.trim().toLowerCase() ?? '';
  if (effort && !VALID_EFFORT_RE.test(effort)) {
    throw createCodedError('INVALID_REASONING_EFFORT', `Invalid Claude reasoning effort: ${effort}`);
  }
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', ...PERMISSION_ARGS[permission]];
  if (model && model !== 'default') args.push('--model', model);
  if (effort) args.push('--effort', effort);
  if (sessionId) args.push('--resume', sessionId);
  if (request.ephemeral) args.push('--no-session-persistence');
  return args;
}

export class ClaudeCliBackend implements WorkerBackend {
  readonly id = 'claude';
  readonly kind = 'claude' as const;
  readonly displayName = 'Claude Code CLI';
  private readonly binPath: string;
  private cliVersion: string;
  private readonly defaultModel: string;
  private readonly platform: NodeJS.Platform;
  private readonly env: NodeJS.ProcessEnv;
  private readonly spawnFn: typeof spawn;
  private readonly execFn: NonNullable<ClaudeBackendOptions['execFileFn']>;
  private readonly maxOutputBytes: number;
  private readonly killGraceMs: number;

  constructor(options: ClaudeBackendOptions = {}) {
    this.binPath = options.binPath ?? 'claude';
    this.cliVersion = options.cliVersion ?? '';
    this.defaultModel = options.defaultModel ?? '';
    this.platform = options.platform ?? process.platform;
    this.env = options.env ?? process.env;
    this.spawnFn = options.spawnFn ?? spawn;
    this.execFn = options.execFileFn ?? (execFileAsync as unknown as NonNullable<ClaudeBackendOptions['execFileFn']>);
    this.maxOutputBytes = Math.min(options.maxOutputBytes ?? MAX_WORKER_STDOUT_BYTES, MAX_WORKER_STDOUT_BYTES);
    this.killGraceMs = options.killGraceMs ?? WORKER_SIGKILL_GRACE_MS;
  }

  async probe(): Promise<WorkerProbeResult> {
    try {
      const env = buildSanitizedWorkerEnv(this.env);
      const launch = resolveWinCmdLaunch(this.binPath, ['--version'], this.platform, env);
      const res = await this.execFn(launch.file, launch.args, { timeout: 4000, encoding: 'utf8', env: launch.env ?? env });
      const version = res.stdout.trim().split(/\r?\n/)[0] ?? '';
      if (version) this.cliVersion = version;
      return { available: Boolean(version), version, defaultModel: this.defaultModel, models: this.defaultModel ? [this.defaultModel] : [] };
    } catch (err) {
      return { available: false, version: '', defaultModel: this.defaultModel, models: [], error: err instanceof Error ? err.message : String(err) };
    }
  }

  async run(request: WorkerRunRequest): Promise<WorkerRunResult> {
    if (!request.prompt.trim()) throw createCodedError('PROMPT_REQUIRED', 'Worker prompt is required');
    const startedAt = Date.now();
    const effectivePermission = clampWorkerPermission(request.permission, request.permissionCeiling ?? DEFAULT_WORKER_PERMISSION_CEILING);
    if (effectivePermission === 'workspace-exec') {
      if (!this.cliVersion) await this.probe();
      if (!this.cliVersion || !supportsClaudePermissionPromptsNone(this.cliVersion)) {
        throw createCodedError(
          'CLAUDE_VERSION_UNSUPPORTED',
          `Claude CLI ${this.cliVersion || 'unknown'} does not support --permission-prompts none (requires >= ${CLAUDE_MIN_PERMISSION_PROMPTS_VERSION})`,
        );
      }
    }
    const args = buildClaudeExecArgs(request, this.cliVersion);
    const scoped = createScopedSignal(request.signal, request.timeoutMs ?? 600_000, 'Claude worker timed out');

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
        const deltaCollector = new BoundedTextCollector(this.maxOutputBytes);
        let sessionId = request.sessionId;
        let finalResult = '';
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
            if (typeof ev.session_id === 'string') sessionId = ev.session_id;
            if (ev.type === 'result' && typeof ev.result === 'string') {
              finalResult = truncateUtf8Bytes(ev.result, this.maxOutputBytes);
              const u = ev.usage as Record<string, number> | undefined;
              if (u) {
                usage = {
                  inputTokens: u.input_tokens ?? 0,
                  outputTokens: u.output_tokens ?? 0,
                  cacheReadTokens: u.cache_read_input_tokens ?? 0,
                };
              }
            } else if (ev.type === 'stream_event') {
              const inner = ev.event as Record<string, unknown> | undefined;
              const delta = inner?.delta as Record<string, unknown> | undefined;
              if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
                deltaCollector.append(delta.text);
                request.onProgress?.({ phase: 'answering', delta: delta.text, tsMs: Date.now() });
              }
            }
          } catch {
            // ignore malformed lines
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
            text: (finalResult || deltaCollector.toString()).trim(),
            sessionId,
            model: request.model || this.defaultModel || undefined,
            usage,
            durationMs: Date.now() - startedAt,
            ...(code !== 0 ? { error: stderrCollector.toString().trim() || `Claude exited with code ${code}` } : {}),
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
