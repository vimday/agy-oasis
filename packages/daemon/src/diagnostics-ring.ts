import type {
  DiagnosticCategory,
  DiagnosticEvent,
  DiagnosticLevel,
  DiagnosticsSnapshot,
} from '@agy-oasis/protocol';
import type { RpcCallMetric } from '@agy-oasis/host-bridge';

const DEFAULT_CAPACITY = 50;
const SLOW_RPC_WARN_MS = 500;

export class DiagnosticsRing {
  private readonly capacity: number;
  private readonly buffer: Array<DiagnosticEvent | undefined>;
  private readonly counters = new Map<string, number>();
  private readonly yieldedHubs = new Set<string>();
  private readonly startedAtMs: number;
  private head = 0;
  private count = 0;
  private totalRecorded = 0;

  setStageYielded(targetId: string, yielded: boolean): void {
    if (yielded) this.yieldedHubs.add(targetId);
    else this.yieldedHubs.delete(targetId);
  }

  isStageYielded(): boolean {
    return this.yieldedHubs.size > 0;
  }

  constructor(capacity = DEFAULT_CAPACITY, startedAtMs = Date.now()) {
    this.capacity = Math.max(1, Math.floor(capacity));
    this.buffer = new Array<DiagnosticEvent | undefined>(this.capacity);
    this.startedAtMs = startedAtMs;
  }

  increment(counter: string, delta = 1): void {
    if (!counter) return;
    const prev = this.counters.get(counter) ?? 0;
    const next = Math.max(0, Math.floor(prev + delta));
    this.counters.set(counter, next);
  }

  record(
    level: DiagnosticLevel,
    category: DiagnosticCategory,
    code: string,
    message: string,
    opts?: { durationMs?: number; meta?: Record<string, unknown> },
  ): DiagnosticEvent {
    const seq = this.totalRecorded++;
    const ev: DiagnosticEvent = {
      seq,
      tsMs: Date.now(),
      level,
      category,
      code: (code || 'EVENT').slice(0, 64),
      message: String(message ?? '').slice(0, 500),
      ...(typeof opts?.durationMs === 'number' && Number.isFinite(opts.durationMs) && opts.durationMs >= 0
        ? { durationMs: Number(opts.durationMs.toFixed(2)) }
        : {}),
      ...(opts?.meta ? { meta: opts.meta } : {}),
    };
    this.buffer[this.head] = ev;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count += 1;
    this.increment(`${category}.${level}`);
    return ev;
  }

  recordRpcMetric(metric: RpcCallMetric): void {
    this.increment('rpc.calls');
    if (!metric.ok) {
      this.increment('rpc.errors');
      this.record(
        'error',
        'rpc',
        metric.code || 'RPC_ERROR',
        `RPC ${metric.method} failed (${metric.code || 'ERROR'})`,
        {
          durationMs: metric.durationMs,
          meta: { method: metric.method, targetId: metric.targetId, code: metric.code },
        },
      );
      return;
    }
    if (metric.durationMs > SLOW_RPC_WARN_MS) {
      this.increment('rpc.slow');
      this.record(
        'warn',
        'rpc',
        'RPC_SLOW',
        `Slow RPC ${metric.method} (${Math.round(metric.durationMs)}ms)`,
        {
          durationMs: metric.durationMs,
          meta: { method: metric.method, targetId: metric.targetId },
        },
      );
    }
  }

  snapshot(
    gauges: Record<string, number> = {},
    filter: { limit?: number; category?: DiagnosticCategory } = {},
  ): DiagnosticsSnapshot {
    const ordered: DiagnosticEvent[] = [];
    const start = this.count < this.capacity ? 0 : this.head;
    for (let i = 0; i < this.count; i += 1) {
      const ev = this.buffer[(start + i) % this.capacity];
      if (!ev) continue;
      if (filter.category && ev.category !== filter.category) continue;
      ordered.push(ev);
    }
    const maxItems =
      typeof filter.limit === 'number' && Number.isFinite(filter.limit) && filter.limit > 0
        ? Math.min(this.capacity, Math.floor(filter.limit))
        : this.capacity;
    const events = ordered.length > maxItems ? ordered.slice(-maxItems) : ordered;

    const countersObj: Record<string, number> = {};
    for (const [k, v] of this.counters) countersObj[k] = v;

    const cleanGauges: Record<string, number> = {};
    for (const [k, v] of Object.entries(gauges)) {
      if (typeof v === 'number' && Number.isFinite(v)) cleanGauges[k] = v;
    }

    cleanGauges.stageYielded = this.yieldedHubs.size > 0 ? 1 : 0;
    return {
      tsMs: Date.now(),
      uptimeSec: Math.max(0, Math.round((Date.now() - this.startedAtMs) / 1000)),
      capacity: this.capacity,
      totalRecorded: this.totalRecorded,
      counters: countersObj,
      gauges: cleanGauges,
      events,
    };
  }
}

export function buildDaemonDiagnosticsGauges(deps: {
  getCdpHealth: () => { connectedHubs: number; connectedSwarms: number } | undefined;
  getSseClients: () => number;
  getHookStats: () => { ingested: number; dropped: number; activeSockets: number; liveSessions: number };
  getSpoolPending: () => number;
  getAudioState: () => { pendingCount: number; running: boolean };
}): Record<string, number> {
  const cdp = deps.getCdpHealth();
  const h = deps.getHookStats();
  const a = deps.getAudioState();
  return {
    cdpHubs: cdp?.connectedHubs ?? 0,
    cdpSwarms: cdp?.connectedSwarms ?? 0,
    sseClients: deps.getSseClients(),
    hooksIngested: h.ingested,
    hooksDropped: h.dropped,
    hookSockets: h.activeSockets,
    liveSessions: h.liveSessions,
    spoolPending: deps.getSpoolPending(),
    audioPending: a.pendingCount,
    audioRunning: a.running ? 1 : 0,
  };
}
