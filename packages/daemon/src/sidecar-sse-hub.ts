import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DiagnosticLevel } from '@agy-oasis/protocol';
import type { StudioSnapshot } from '@agy-oasis/studio-ui';

const MAX_SSE_CLIENTS = 32;
const MAX_BACKPRESSURE_BYTES = 262_144;
const HEARTBEAT_MS = 20_000;
const DIFF_COALESCE_MS = 120;

// Serialize each field once per broadcast. Reconnecting clients need their own baseline.
function snapshotFields(snapshot: Partial<StudioSnapshot>) {
  const fields = new Map<string, string>();
  for (const [key, value] of Object.entries(snapshot)) {
    const json = JSON.stringify(value);
    if (json !== undefined) fields.set(key, json);
  }
  return fields;
}

function frame(type: 'init' | 'diff', fields: Map<string, string>): string {
  const body = [...fields].map(([key, json]) => `${JSON.stringify(key)}:${json}`).join(',');
  return `data: {"type":"${type}","payload":{${body}}}\n\n`;
}

export type SseDiagnosticFn = (level: DiagnosticLevel, code: string, message: string, meta?: Record<string, unknown>) => void;

/**
 * Hardened SSE fanout hub for Studio UI live diffs:
 * - Caps concurrent connections at 32 (evicting oldest stale stream if exceeded)
 * - 20s `: keepalive\n\n` `.unref()` heartbeat
 * - Backpressure guard (`writableLength > 256 KiB` drops lagging client cleanly)
 * - Lazy coalesced diff scheduler (zero `buildSnapshot()` work when 0 clients connected)
 */
export class SidecarSseHub {
  private readonly clients = new Set<ServerResponse>();
  private readonly sent = new WeakMap<ServerResponse, Map<string, string>>();
  private readonly buildSnapshot: () => StudioSnapshot;
  private readonly onDiagnostic?: SseDiagnosticFn;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private diffTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(buildSnapshot: () => StudioSnapshot, onDiagnostic?: SseDiagnosticFn) {
    this.buildSnapshot = buildSnapshot;
    this.onDiagnostic = onDiagnostic;
  }

  get size(): number {
    return this.clients.size;
  }

  attach(req: IncomingMessage, res: ServerResponse): void {
    if (req.destroyed || res.destroyed || res.writableEnded) return;
    if (this.closed) {
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end('{"ok":false,"error":"shutting down"}');
      return;
    }

    // Build before sending headers so the route can still return a normal error.
    const initial = snapshotFields(this.buildSnapshot());
    if (this.clients.size >= MAX_SSE_CLIENTS) {
      const oldest = this.clients.values().next().value;
      if (oldest) {
        this.onDiagnostic?.('warn', 'SSE_CLIENT_EVICTED', `Evicted oldest SSE client at cap ${MAX_SSE_CLIENTS}`);
        this.dropClient(oldest);
      }
    }

    req.socket?.setNoDelay?.(true);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    });

    const cleanup = () => {
      this.clients.delete(res);
      if (this.clients.size === 0) this.stopHeartbeat();
    };
    // Completing the GET request does not end its streaming response.
    req.once('aborted', cleanup);
    res.once('close', cleanup);
    res.once('error', cleanup);

    this.clients.add(res);
    this.ensureHeartbeat();
    this.sent.set(res, initial);
    this.writeSafe(res, frame('init', initial));
  }

  broadcastDiff(patch: Partial<StudioSnapshot>): void {
    if (this.closed || this.clients.size === 0) return;
    const fields = snapshotFields(patch);
    for (const client of [...this.clients]) {
      const sent = this.sent.get(client)!;
      const changed = new Map<string, string>();
      for (const [key, json] of fields) {
        if (sent.get(key) !== json) changed.set(key, json);
      }
      if (changed.size === 0) continue;
      if (changed.has('scene')) {
        for (const key of ['muted', 'voice']) {
          const json = fields.get(key);
          if (json !== undefined) changed.set(key, json);
        }
      }
      // Coalesce uptime-only ticks without delaying a real health change.
      if (changed.size === 1 && changed.has('health') && sent.has('health') && patch.health) {
        const last = JSON.parse(sent.get('health')!) as StudioSnapshot['health'];
        const elapsed = patch.health.uptimeSec - last.uptimeSec;
        if (elapsed >= 0 && elapsed < 60 && JSON.stringify({ ...last, uptimeSec: patch.health.uptimeSec }) === fields.get('health')) continue;
      }
      this.writeSafe(client, frame('diff', changed));
      for (const [key, json] of changed) sent.set(key, json);
    }
  }

  broadcastEvent(type: string, payload: Record<string, unknown>): void {
    if (this.closed || this.clients.size === 0) return;
    const chunk = `data: ${JSON.stringify({ type, payload })}\n\n`;
    for (const client of [...this.clients]) this.writeSafe(client, chunk);
  }

  scheduleDiff(): void {
    if (this.closed || this.clients.size === 0 || this.diffTimer !== null) return;
    this.diffTimer = setTimeout(() => {
      this.diffTimer = null;
      if (!this.closed && this.clients.size > 0) {
        try {
          this.broadcastDiff(this.buildSnapshot());
        } catch (error) {
          this.onDiagnostic?.('warn', 'SSE_SNAPSHOT_ERROR', error instanceof Error ? error.message : String(error));
        }
      }
    }, DIFF_COALESCE_MS);
    this.diffTimer.unref?.();
  }

  close(): void {
    this.closed = true;
    if (this.diffTimer !== null) {
      clearTimeout(this.diffTimer);
      this.diffTimer = null;
    }
    this.stopHeartbeat();
    for (const client of [...this.clients]) {
      this.dropClient(client);
    }
    this.clients.clear();
  }

  private writeSafe(client: ServerResponse, chunk: string): void {
    if (client.writableEnded || client.destroyed || client.writableLength > MAX_BACKPRESSURE_BYTES) {
      if (client.writableLength > MAX_BACKPRESSURE_BYTES) {
        this.onDiagnostic?.('warn', 'SSE_BACKPRESSURE_DROP', 'Dropped lagging SSE client exceeding 256 KiB buffer');
      }
      this.dropClient(client);
      return;
    }
    try {
      client.write(chunk);
    } catch {
      this.dropClient(client);
    }
  }

  private dropClient(client: ServerResponse): void {
    this.clients.delete(client);
    try {
      if (!client.writableEnded && !client.destroyed) client.end();
      else if (!client.destroyed) client.destroy();
    } catch {}
    if (this.clients.size === 0) this.stopHeartbeat();
  }

  private ensureHeartbeat(): void {
    if (this.heartbeatTimer !== null || this.closed) return;
    this.heartbeatTimer = setInterval(() => {
      if (this.closed || this.clients.size === 0) {
        this.stopHeartbeat();
        return;
      }
      for (const client of [...this.clients]) {
        this.writeSafe(client, ': keepalive\n\n');
      }
    }, HEARTBEAT_MS);
    this.heartbeatTimer.unref?.();
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}
