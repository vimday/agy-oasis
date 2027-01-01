import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { createCodedError, redactSensitiveText } from '../shared/security.js';

const execFileAsync = promisify(execFile);

export const DEAD_WORKER_RECONCILE_INTERVAL_MS = 15_000;
export const DEFAULT_AGENTAPI_TIMEOUT_MS = 15_000;
export const MAX_WAKEUP_ENVELOPE_CHARS = 1800;

const SAFE_CONVERSATION_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;

export type ExternalWorkerStatus = 'running' | 'completed' | 'failed' | 'aborted' | 'timeout' | 'stale';

export interface ExternalWorkerRecord {
  workerId: string;
  ownerConversationId: string;
  backendId: string;
  role: string;
  pid?: number;
  status: ExternalWorkerStatus;
  summary?: string;
  error?: string;
  wokeOwnerAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WakeupStoreAdapter {
  upsertWorker(record: ExternalWorkerRecord): void;
  getWorker(workerId: string): ExternalWorkerRecord | null;
  listWorkers(filter?: { ownerConversationId?: string; status?: ExternalWorkerStatus }): ExternalWorkerRecord[];
}

export class InMemoryWakeupStore implements WakeupStoreAdapter {
  private readonly workers = new Map<string, ExternalWorkerRecord>();

  upsertWorker(record: ExternalWorkerRecord): void {
    this.workers.set(record.workerId, { ...record });
  }

  getWorker(workerId: string): ExternalWorkerRecord | null {
    const rec = this.workers.get(workerId);
    return rec ? { ...rec } : null;
  }

  listWorkers(filter?: { ownerConversationId?: string; status?: ExternalWorkerStatus }): ExternalWorkerRecord[] {
    const out: ExternalWorkerRecord[] = [];
    for (const rec of this.workers.values()) {
      if (filter?.ownerConversationId && rec.ownerConversationId !== filter.ownerConversationId) continue;
      if (filter?.status && rec.status !== filter.status) continue;
      out.push({ ...rec });
    }
    return out;
  }
}

export interface AgentApiSendResult {
  ok: boolean;
  code?: string;
  error?: string;
}

export type ExecAgentApiFn = (
  exe: string,
  args: string[],
  opts: { timeout: number; windowsHide: boolean; env: NodeJS.ProcessEnv },
) => Promise<{ stdout: string; stderr: string }>;

export function sanitizeWakeConversationId(raw: string): string {
  const clean = raw.trim();
  if (!clean || clean.startsWith('-') || !SAFE_CONVERSATION_ID_RE.test(clean)) return '';
  return clean;
}

export function buildAgentApiSendArgs(conversationId: string, title: string, content: string): string[] {
  const cleanRecipient = sanitizeWakeConversationId(conversationId);
  if (!cleanRecipient) throw createCodedError('INVALID_CONVERSATION_ID', 'Invalid owner conversationId for wakeup');
  const safeTitle = title.replace(/[\r\n\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 120) || 'External Worker Ready';
  const safeContent = redactSensitiveText(content).slice(0, MAX_WAKEUP_ENVELOPE_CHARS);
  return ['agentapi', 'send-message', '--title', safeTitle, cleanRecipient, safeContent];
}

export async function sendAgentApiWakeup(options: {
  conversationId: string;
  title: string;
  content: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  execFn?: ExecAgentApiFn;
}): Promise<AgentApiSendResult> {
  const env = options.env ?? process.env;
  const exe = String(env.ANTIGRAVITY_AGENTAPI_EXE ?? '').trim();
  if (!exe) {
    return { ok: false, code: 'agentapi-unavailable', error: 'ANTIGRAVITY_AGENTAPI_EXE is unavailable' };
  }
  const args = buildAgentApiSendArgs(options.conversationId, options.title, options.content);
  const execFn = options.execFn ?? (execFileAsync as unknown as ExecAgentApiFn);
  try {
    await execFn(exe, args, {
      timeout: options.timeoutMs ?? DEFAULT_AGENTAPI_TIMEOUT_MS,
      windowsHide: true,
      env,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, code: 'agentapi-failed', error: err instanceof Error ? err.message : String(err) };
  }
}

export function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException)?.code === 'EPERM';
  }
}

export class WakeupCoordinator {
  private readonly store: WakeupStoreAdapter;
  private readonly env: NodeJS.ProcessEnv;
  private readonly execFn?: ExecAgentApiFn;
  private readonly checkPidAlive: (pid: number) => boolean;
  private readonly now: () => number;
  private isInflight?: (workerId: string) => boolean;
  private readonly orphanNoPidGraceMs: number;
  private reconcileTimer: ReturnType<typeof setInterval> | null = null;
  private reconciling = false;

  constructor(options: {
    store?: WakeupStoreAdapter;
    env?: NodeJS.ProcessEnv;
    execFn?: ExecAgentApiFn;
    checkPidAlive?: (pid: number) => boolean;
    isInflight?: (workerId: string) => boolean;
    orphanNoPidGraceMs?: number;
    now?: () => number;
  } = {}) {
    this.store = options.store ?? new InMemoryWakeupStore();
    this.env = options.env ?? process.env;
    this.execFn = options.execFn;
    this.checkPidAlive = options.checkPidAlive ?? isProcessAlive;
    this.isInflight = options.isInflight;
    this.orphanNoPidGraceMs = options.orphanNoPidGraceMs ?? 15_000;
    this.now = options.now ?? (() => Date.now());
  }

  setInflightChecker(fn: ((workerId: string) => boolean) | undefined): void {
    this.isInflight = fn;
  }

  claimWorker(input: {
    workerId?: string;
    ownerConversationId: string;
    backendId: string;
    role?: string;
    pid?: number;
  }): ExternalWorkerRecord {
    const ownerConversationId = sanitizeWakeConversationId(input.ownerConversationId);
    if (!ownerConversationId) throw createCodedError('INVALID_CONVERSATION_ID', 'Valid owner conversationId is required');
    const ts = this.now();
    const record: ExternalWorkerRecord = {
      workerId: input.workerId || `wrk_${randomBytes(6).toString('hex')}`,
      ownerConversationId,
      backendId: input.backendId,
      role: (input.role || 'External Worker').replace(/[\r\n\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 60),
      pid: input.pid,
      status: 'running',
      createdAtMs: ts,
      updatedAtMs: ts,
    };
    this.store.upsertWorker(record);
    return record;
  }

  async completeWorker(
    workerId: string,
    outcome: { status: Exclude<ExternalWorkerStatus, 'running'>; summary?: string; error?: string },
  ): Promise<{ record: ExternalWorkerRecord; wakeResult: AgentApiSendResult }> {
    const existing = this.store.getWorker(workerId);
    if (!existing) throw createCodedError('WORKER_NOT_FOUND', `Unknown worker ${workerId}`);
    const ts = this.now();
    const updated: ExternalWorkerRecord = {
      ...existing,
      status: outcome.status,
      summary: outcome.summary ? redactSensitiveText(outcome.summary).slice(0, 1200) : undefined,
      error: outcome.error ? redactSensitiveText(outcome.error).slice(0, 400) : undefined,
      updatedAtMs: ts,
    };
    this.store.upsertWorker(updated);
    const ownerId = sanitizeWakeConversationId(updated.ownerConversationId);
    if (!ownerId) {
      return {
        record: updated,
        wakeResult: { ok: false, code: 'no-owner', error: 'Worker has no owner conversationId' },
      };
    }
    const title = `${updated.role} (${updated.backendId}) ${updated.status}`;
    const body = updated.summary || updated.error || `Worker ${updated.workerId} finished with status ${updated.status}.`;
    const wakeResult = await sendAgentApiWakeup({
      conversationId: ownerId,
      title,
      content: `[worker:${updated.workerId} status=${updated.status}]\n${body}`,
      env: this.env,
      execFn: this.execFn,
    });
    if (wakeResult.ok) {
      updated.wokeOwnerAtMs = this.now();
      this.store.upsertWorker(updated);
    }
    return { record: updated, wakeResult };
  }

  async reconcileDeadWorkers(): Promise<ExternalWorkerRecord[]> {
    if (this.reconciling) return [];
    this.reconciling = true;
    try {
      const running = this.store.listWorkers({ status: 'running' });
      const reaped: ExternalWorkerRecord[] = [];
      const nowMs = this.now();
      for (const worker of running) {
        if (this.isInflight?.(worker.workerId)) continue;
        const deadPid = worker.pid !== undefined && !this.checkPidAlive(worker.pid);
        const ghostNoPid = worker.pid === undefined && Boolean(this.isInflight)
          && (nowMs - worker.updatedAtMs >= this.orphanNoPidGraceMs);
        if (deadPid || ghostNoPid) {
          try {
            const { record } = await this.completeWorker(worker.workerId, {
              status: 'stale',
              error: deadPid
                ? `Worker PID ${worker.pid} exited unexpectedly before reporting completion`
                : 'Orphaned API worker left running from a prior daemon session',
            });
            reaped.push(record);
          } catch {
            // Keep reaping subsequent dead workers even if one row fails unexpectedly
          }
        }
      }
      return reaped;
    } finally {
      this.reconciling = false;
    }
  }

  startReconciliationLoop(intervalMs = DEAD_WORKER_RECONCILE_INTERVAL_MS): void {
    if (this.reconcileTimer) return;
    this.reconcileTimer = setInterval(() => {
      void this.reconcileDeadWorkers().catch(() => {});
    }, intervalMs);
    this.reconcileTimer.unref?.();
  }

  stopReconciliationLoop(): void {
    if (this.reconcileTimer) {
      clearInterval(this.reconcileTimer);
      this.reconcileTimer = null;
    }
  }

  listWorkers(filter?: { ownerConversationId?: string; status?: ExternalWorkerStatus }): ExternalWorkerRecord[] {
    return this.store.listWorkers(filter);
  }
}
