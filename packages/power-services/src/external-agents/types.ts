import { createCodedError } from '../shared/security.js';

export const WORKER_PERMISSIONS = ['read-only', 'workspace-write', 'workspace-exec', 'full-access'] as const;
export type WorkerPermission = (typeof WORKER_PERMISSIONS)[number];
export const DEFAULT_WORKER_PERMISSION_CEILING: WorkerPermission = 'workspace-write';

export const WORKER_PERMISSION_RANK: Record<WorkerPermission, number> = {
  'read-only': 0,
  'workspace-write': 1,
  'workspace-exec': 2,
  'full-access': 3,
};

export type WorkerBackendKind = 'codex' | 'claude' | 'custom-api' | 'companion-adapter';

export interface WorkerProbeResult {
  available: boolean;
  version: string;
  defaultModel: string;
  models: string[];
  error?: string;
}

export interface WorkerProgressEvent {
  phase: 'starting' | 'thinking' | 'tool' | 'answering' | 'finishing';
  message?: string;
  delta?: string;
  toolName?: string;
  tsMs: number;
}

export interface WorkerRunRequest {
  prompt: string;
  cwd: string;
  permission?: WorkerPermission;
  permissionCeiling?: WorkerPermission;
  model?: string;
  reasoningEffort?: string;
  sessionId?: string;
  ephemeral?: boolean;
  timeoutMs?: number;
  idleTimeoutMs?: number;
  signal?: AbortSignal;
  onSpawn?: (pid: number) => void;
  onProgress?: (event: WorkerProgressEvent) => void;
}

export interface WorkerRunResult {
  ok: boolean;
  backendId: string;
  kind: WorkerBackendKind;
  text: string;
  pid?: number;
  sessionId?: string;
  model?: string;
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens?: number };
  durationMs: number;
  error?: string;
}

export interface WorkerBackend {
  readonly id: string;
  readonly kind: WorkerBackendKind;
  readonly displayName: string;
  probe(signal?: AbortSignal): Promise<WorkerProbeResult>;
  run(request: WorkerRunRequest): Promise<WorkerRunResult>;
}

const STRIPPED_ENV_RE = /^(?:ANTIGRAVITY_|AGY_POWERTOOLS_|AGY_OASIS_|AGY_SWITCH_|AGY_UPDATE_|ELECTRON_)/i;
const SAFE_MODEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:/@-]{0,159}$/;
const SAFE_SESSION_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;

export function isValidWorkerModel(model: string): boolean {
  const clean = model.trim();
  return Boolean(clean) && !clean.startsWith('-') && SAFE_MODEL_RE.test(clean);
}

export function isValidWorkerSessionId(sessionId: string): boolean {
  return SAFE_SESSION_ID_RE.test(sessionId.trim());
}

export function clampWorkerPermission(
  requested: WorkerPermission = 'read-only',
  ceiling: WorkerPermission = 'read-only',
  allowed?: ReadonlyArray<WorkerPermission>,
): WorkerPermission {
  const targetRank = Math.min(WORKER_PERMISSION_RANK[requested], WORKER_PERMISSION_RANK[ceiling]);
  const ceilingClamped = WORKER_PERMISSIONS.find((p) => WORKER_PERMISSION_RANK[p] === targetRank) ?? 'read-only';
  if (!allowed || allowed.length === 0) return ceilingClamped;
  const sorted = [...allowed].sort((a, b) => WORKER_PERMISSION_RANK[b] - WORKER_PERMISSION_RANK[a]);
  const chosen = sorted.find((p) => WORKER_PERMISSION_RANK[p] <= targetRank);
  if (!chosen) {
    throw createCodedError('UNSUPPORTED_PERMISSION', `Worker requires higher permission than ceiling (${ceiling})`);
  }
  return chosen;
}

export function buildSanitizedWorkerEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(baseEnv)) {
    if (v === undefined) continue;
    const upper = k.toUpperCase();
    if (upper === 'NODE_OPTIONS' || STRIPPED_ENV_RE.test(k)) continue;
    out[k] = v;
  }
  out.NO_COLOR = '1';
  return out;
}
