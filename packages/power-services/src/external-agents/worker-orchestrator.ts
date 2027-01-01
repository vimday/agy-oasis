import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import type { AiProviderProfile } from '@agy-oasis/protocol';
import type { UnifiedLlmClient } from '../ai-assist/llm-client.js';
import { createCodedError, redactSensitiveText, resolveEffectiveHome } from '../shared/security.js';
import { discoverCompanionModBackends } from './companion-adapter-backend.js';
import { CustomApiAgentBackend } from './custom-api-backend.js';
import {
  DEFAULT_WORKER_PERMISSION_CEILING, clampWorkerPermission,
  type WorkerBackend, type WorkerPermission, type WorkerProgressEvent, type WorkerRunResult,
} from './types.js';
import {
  sanitizeWakeConversationId,
  type ExternalWorkerRecord,
  type ExternalWorkerStatus,
  type WakeupCoordinator,
  type WakeupStoreAdapter,
} from './wakeup-coordinator.js';

const TERMINAL_STATUSES = new Set<ExternalWorkerStatus>(['completed', 'failed', 'aborted', 'timeout', 'stale']);

export interface RunExternalWorkerOptions {
  workerId?: string; target?: string; backend?: string; prompt: string; cwd?: string;
  ownerConversationId?: string; role?: string; permission?: WorkerPermission; permissionCeiling?: WorkerPermission; allowFullAccess?: boolean;
  model?: string; reasoningEffort?: string; sessionId?: string; ephemeral?: boolean;
  timeoutMs?: number; idleTimeoutMs?: number; maxConcurrentWorkers?: number;
  onProgress?: (event: WorkerProgressEvent) => void;
}
export interface WaitWorkersOptions { workerIds: ReadonlyArray<string>; until?: 'any' | 'all'; waitMs?: number; pollIntervalMs?: number; signal?: AbortSignal; }
export interface WaitWorkersResult { ok: boolean; timedOut: boolean; workers: ExternalWorkerRecord[]; completedIds: string[]; pendingIds: string[]; missingIds?: string[]; }
interface InFlightWorker { record: ExternalWorkerRecord; controller: AbortController; done: Promise<ExternalWorkerRecord>; }

export class ExternalWorkerOrchestrator {
  private readonly backends: Map<string, WorkerBackend>;
  private readonly store: WakeupStoreAdapter;
  private readonly wakeup: WakeupCoordinator;
  private readonly llm?: UnifiedLlmClient;
  private readonly now: () => number;
  private readonly inflight = new Map<string, InFlightWorker>();
  private readonly managedApiIds = new Set<string>();
  private disposing = false;

  constructor(options: {
    backends: Map<string, WorkerBackend>;
    store: WakeupStoreAdapter;
    wakeup: WakeupCoordinator;
    llm?: UnifiedLlmClient;
    now?: () => number;
  }) {
    this.backends = options.backends;
    this.store = options.store;
    this.wakeup = options.wakeup;
    this.llm = options.llm;
    this.now = options.now ?? (() => Date.now());
  }

  resolveBackend(targetOrId?: string): { backend: WorkerBackend | null; modelFromTarget?: string } {
    const raw = (targetOrId ?? '').trim();
    const [prefixRaw, modelRaw] = raw.includes('::') ? raw.split('::', 2) : [raw, ''];
    const norm = (prefixRaw ?? '').trim().toLowerCase().replace(/^api:/, 'api-');
    const modelFromTarget = modelRaw?.trim() && modelRaw.trim() !== 'default' ? modelRaw.trim() : undefined;
    if (norm) {
      const exact = this.backends.get(norm);
      if (exact) return { backend: exact, modelFromTarget };
      const byKind = [...this.backends.values()].find((b) => b.kind === norm || (norm === 'companion' && b.kind === 'companion-adapter'));
      return { backend: byKind ?? null, modelFromTarget };
    }
    const fallback = this.backends.get('codex') ?? this.backends.values().next().value ?? null;
    return { backend: fallback, modelFromTarget };
  }

  listBackends(): Array<{ id: string; kind: WorkerBackend['kind']; displayName: string }> {
    return [...this.backends.values()].map((b) => ({ id: b.id, kind: b.kind, displayName: b.displayName }));
  }

  listWorkers(filter?: { ownerConversationId?: string; status?: ExternalWorkerStatus }): ExternalWorkerRecord[] {
    return this.store.listWorkers(filter);
  }

  getWorker(workerId: string): ExternalWorkerRecord | null {
    return this.store.getWorker(workerId);
  }

  syncApiProviders(providers: ReadonlyArray<AiProviderProfile>): string[] {
    if (!this.llm) return [];
    const nextIds = new Set<string>();
    for (const profile of providers) {
      const backend = new CustomApiAgentBackend({
        id: `api-${profile.id}`,
        displayName: `${profile.name} (${profile.model})`,
        llm: this.llm,
        provider: {
          id: profile.id,
          protocol: profile.protocol,
          baseUrl: profile.baseUrl,
          model: profile.model,
          reasoningEffort: profile.reasoningEffort,
        },
      });
      this.backends.set(backend.id, backend);
      this.managedApiIds.add(backend.id);
      nextIds.add(backend.id);
    }
    for (const oldId of [...this.managedApiIds]) {
      if (!nextIds.has(oldId)) {
        this.backends.delete(oldId);
        this.managedApiIds.delete(oldId);
      }
    }
    return [...nextIds];
  }

  discoverCompanionMods(pluginsDir = join(resolveEffectiveHome(process.env), '.gemini', 'config', 'plugins')): string[] {
    const discovered = discoverCompanionModBackends(pluginsDir);
    for (const backend of discovered) this.backends.set(backend.id, backend);
    return discovered.map((backend) => backend.id);
  }

  private resolveCeiling(options: Pick<RunExternalWorkerOptions, 'permissionCeiling' | 'allowFullAccess'>): WorkerPermission {
    const req = options.permissionCeiling ?? DEFAULT_WORKER_PERMISSION_CEILING;
    return req === 'full-access' && options.allowFullAccess !== true ? 'workspace-exec' : req;
  }
  async ask(options: Omit<RunExternalWorkerOptions, 'workerId' | 'ownerConversationId' | 'role'> & { signal?: AbortSignal }): Promise<WorkerRunResult> {
    const { backend, modelFromTarget } = this.resolveBackend(options.target || options.backend);
    if (!backend) throw createCodedError('NO_BACKEND', 'No matching external worker backend is registered');
    return backend.run({
      prompt: options.prompt, cwd: options.cwd || process.cwd(),
      permission: options.permission ?? 'read-only', permissionCeiling: this.resolveCeiling(options),
      model: options.model || modelFromTarget, reasoningEffort: options.reasoningEffort,
      sessionId: options.sessionId, ephemeral: options.ephemeral,
      timeoutMs: options.timeoutMs, idleTimeoutMs: options.idleTimeoutMs,
      signal: options.signal, onProgress: options.onProgress,
    });
  }

  runWorker(options: RunExternalWorkerOptions): ExternalWorkerRecord {
    if (!options.prompt.trim()) throw createCodedError('PROMPT_REQUIRED', 'Worker prompt is required');
    const maxConcurrent = options.maxConcurrentWorkers;
    if (typeof maxConcurrent === 'number' && maxConcurrent > 0 && this.inflight.size >= maxConcurrent) {
      throw createCodedError('MAX_CONCURRENT_WORKERS', `Concurrent external worker limit (${maxConcurrent}) reached`);
    }
    const { backend, modelFromTarget } = this.resolveBackend(options.target || options.backend);
    if (!backend) throw createCodedError('NO_BACKEND', 'No matching external worker backend is registered');

    const rawWorkerId = options.workerId?.trim();
    if (rawWorkerId && !/^[A-Za-z0-9._:-]{1,64}$/.test(rawWorkerId)) {
      throw createCodedError('INVALID_WORKER_ID', 'Invalid external worker ID');
    }
    const workerId = rawWorkerId || `wrk_${randomBytes(6).toString('hex')}`;
    if (this.inflight.has(workerId)) {
      throw createCodedError('WORKER_ALREADY_RUNNING', `External worker ${workerId} is already running`);
    }
    const ownerConversationId = sanitizeWakeConversationId(options.ownerConversationId ?? '');
    const role = (options.role || backend.displayName).replace(/[\r\n\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 60);
    const ts = this.now();
    const record: ExternalWorkerRecord = ownerConversationId
      ? this.wakeup.claimWorker({ workerId, ownerConversationId, backendId: backend.id, role })
      : {
          workerId,
          ownerConversationId: '',
          backendId: backend.id,
          role,
          status: 'running',
          createdAtMs: ts,
          updatedAtMs: ts,
        };
    if (!ownerConversationId) this.store.upsertWorker(record);

    const controller = new AbortController();
    const persistTerminal = async (
      status: Exclude<ExternalWorkerStatus, 'running'>,
      summary?: string,
      error?: string,
    ): Promise<ExternalWorkerRecord> => {
      try {
        if (ownerConversationId && !this.disposing) {
          const { record: doneRec } = await this.wakeup.completeWorker(workerId, { status, summary, error });
          return doneRec;
        }
        const updated: ExternalWorkerRecord = {
          ...(this.store.getWorker(workerId) ?? record),
          status,
          summary: summary ? redactSensitiveText(summary).slice(0, 1200) : undefined,
          error: error ? redactSensitiveText(error).slice(0, 400) : undefined,
          updatedAtMs: this.now(),
        };
        this.store.upsertWorker(updated);
        return updated;
      } catch {
        return {
          ...record, status,
          summary: summary ? redactSensitiveText(summary).slice(0, 1200) : undefined,
          error: error ? redactSensitiveText(error).slice(0, 400) : undefined,
          updatedAtMs: this.now(),
        };
      }
    };

    const done = Promise.resolve()
      .then(() => backend.run({
        prompt: options.prompt,
        cwd: options.cwd || process.cwd(),
        permission: options.permission ?? 'read-only',
        permissionCeiling: this.resolveCeiling(options),
        model: options.model || modelFromTarget,
        reasoningEffort: options.reasoningEffort,
        sessionId: options.sessionId,
        ephemeral: options.ephemeral,
        timeoutMs: options.timeoutMs,
        idleTimeoutMs: options.idleTimeoutMs,
        signal: controller.signal,
        onSpawn: (pid) => {
          try {
            const cur = this.store.getWorker(workerId) ?? record;
            cur.pid = pid;
            cur.updatedAtMs = this.now();
            this.store.upsertWorker(cur);
          } catch { /* DB may be closing during dispose */ }
        },
        onProgress: options.onProgress,
      }))
      .then((res) => persistTerminal(res.ok ? 'completed' : 'failed', res.text, res.error))
      .catch((err: unknown) => {
        const code = (err as { code?: string })?.code;
        const status: Exclude<ExternalWorkerStatus, 'running'> = code === 'ABORT_ERR'
          ? 'aborted'
          : code === 'TIMEOUT'
            ? 'timeout'
            : 'failed';
        const msg = err instanceof Error ? err.message : String(err);
        return persistTerminal(status, undefined, msg);
      })
      .finally(() => {
        this.inflight.delete(workerId);
      });

    this.inflight.set(workerId, { record, controller, done });
    return { ...record };
  }

  isInflight(workerId: string): boolean {
    return this.inflight.has(workerId);
  }

  async waitWorkers(options: WaitWorkersOptions): Promise<WaitWorkersResult> {
    const ids = [...new Set(options.workerIds.map((id) => id.trim()).filter(Boolean))];
    const until = options.until ?? 'all';
    const waitMs = Math.max(0, Math.min(600_000, Math.floor(options.waitMs ?? 60_000)));
    const pollMs = Math.max(25, Math.min(2000, Math.floor(options.pollIntervalMs ?? 150)));
    const deadline = this.now() + waitMs;

    const snapshot = (): { workers: ExternalWorkerRecord[]; completedIds: string[]; pendingIds: string[]; missingIds: string[] } => {
      const workers: ExternalWorkerRecord[] = [];
      const completedIds: string[] = [];
      const pendingIds: string[] = [];
      const missingIds: string[] = [];
      for (const id of ids) {
        const rec = this.store.getWorker(id);
        if (!rec) { missingIds.push(id); continue; }
        workers.push(rec);
        if (TERMINAL_STATUSES.has(rec.status)) completedIds.push(id);
        else pendingIds.push(id);
      }
      return { workers, completedIds, pendingIds, missingIds };
    };

    const isSatisfied = (s: ReturnType<typeof snapshot>): boolean => {
      if (ids.length === 0) return true;
      if (s.workers.length === 0) return true;
      return until === 'any' ? s.completedIds.length > 0 : s.pendingIds.length === 0;
    };

    let state = snapshot();
    if (ids.length > 0 && state.workers.length === 0) {
      return { ok: false, timedOut: false, ...state };
    }
    while (!isSatisfied(state) && !options.signal?.aborted) {
      const remaining = deadline - this.now();
      if (remaining <= 0) {
        return { ok: true, timedOut: true, ...state };
      }

      const activePromises = state.pendingIds
        .map((id) => this.inflight.get(id)?.done)
        .filter((p): p is Promise<ExternalWorkerRecord> => Boolean(p));

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          options.signal?.removeEventListener('abort', finish);
          resolve();
        };
        const delay = activePromises.length === state.pendingIds.length && activePromises.length > 0
          ? remaining
          : Math.min(pollMs, remaining);
        const timer = setTimeout(finish, delay);
        timer.unref?.();
        options.signal?.addEventListener('abort', finish, { once: true });
        if (activePromises.length > 0) {
          const waiter = until === 'any' ? Promise.race(activePromises) : Promise.all(activePromises);
          void waiter.then(finish, finish);
        }
      });

      state = snapshot();
    }

    return { ok: !options.signal?.aborted, timedOut: false, ...state };
  }

  cancelWorker(workerId: string): boolean {
    const entry = this.inflight.get(workerId);
    if (entry) {
      entry.controller.abort(createCodedError('ABORT_ERR', 'Worker canceled by caller'));
      return true;
    }
    const stored = this.store.getWorker(workerId);
    if (!stored || TERMINAL_STATUSES.has(stored.status)) return false;
    this.store.upsertWorker({ ...stored, status: 'aborted', updatedAtMs: this.now() });
    return true;
  }

  async dispose(waitMs = 2400): Promise<void> {
    this.disposing = true;
    const pending: Promise<unknown>[] = [];
    for (const [id, entry] of this.inflight) {
      pending.push(entry.done);
      this.cancelWorker(id);
    }
    if (!pending.length) return;
    await Promise.race([
      Promise.allSettled(pending),
      new Promise<void>((resolve) => {
        const t = setTimeout(resolve, Math.max(50, waitMs));
        t.unref?.();
      }),
    ]);
    this.inflight.clear();
  }
}
