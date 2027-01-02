import { createSocket, type Socket as UdpSocket } from 'node:dgram';
import { mkdirSync } from 'node:fs';
import { createServer as createNetServer, type Server as NetServer, type Socket as NetSocket } from 'node:net';
import {
  HookEventEnvelopeSchema,
  normalizeHookError,
  type HookEventEnvelope,
  type OasisPaths,
  type ProgressOrbMode,
  type TelemetryConfig,
} from '@agy-oasis/protocol';
import type { OasisDb, RulesEngine, SettingsStore, TriggeredRuleAction } from '@agy-oasis/store';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import { dispatchCompanionActions, moodForOrbMode } from './hook-companion-dispatch.js';
import {
  abortUnixHookSocket, allocateUnixHookSocket, allocateWindowsNamedPipe, cleanupPipeEndpointFile,
  cleanupUdpPortEndpointFile, publishUnixHookSocket, releaseUnixHookSocket, writePipeEndpointFile,
  writeUdpPortEndpointFile, type AllocatedUnixSocket,
} from './hook-socket.js';
import { hookSessionSource, isSessionActive, orbModeForHook, SESSION_ACTIVE_WINDOW_MS, sessionVisible } from './session-state.js';
import { SpoolTailer } from './spool-tailer.js';

export { moodForOrbMode };

export interface LiveSessionTrack {
  conversationId: string;
  source: 'app' | 'cli' | 'acp';
  model: string;
  orbMode: ProgressOrbMode;
  lastEventName?: HookEventEnvelope['hookEventName'];
  stepCount: number;
  lastToolName: string | null;
  lastError: string | null;
  lastInvocationNum?: number | null;
  startedAt?: number;
  updatedAt: number;
}

export interface HookIngestEvent {
  envelope: HookEventEnvelope;
  session: LiveSessionTrack;
  actions: TriggeredRuleAction[];
}

export interface HookReceiverOptions {
  paths: OasisPaths;
  db: OasisDb;
  settings: SettingsStore;
  rulesEngine: RulesEngine;
  audioBridge?: NativeAudioCompanionBridge;
  getSessionContextPct?: (conversationId: string) => number | null;
  osNotify?: (title: string, body: string) => boolean;
  webhookDispatch?: (action: { url: string; label?: string }, ev: { ruleName: string; eventName: string; model: string; toolName?: string | null; error?: string | null }) => void;
  udpPort?: number;
  enableSocket?: boolean;
  enablePipe?: boolean;
  onEvent?: (event: HookIngestEvent) => void;
  onBatchDrained?: (count: number, lastEvent: HookIngestEvent | null, events?: readonly HookIngestEvent[]) => void;
  onDiagnostic?: (level: 'info' | 'warn' | 'error', code: string, message: string) => void;
}

const MAX_LINE_BYTES = 64 * 1024;
const MAX_TRACKED_SESSIONS = 128;

/**
 * Ingests Hook v2 envelopes from:
 * 1. Primary Unix `AF_UNIX SOCK_STREAM` (`~/.gemini/oasis/hooks.sock`, `0o600`) / Windows Named Pipe
 * 2. Loopback UDP (`127.0.0.1`, advertising bound port in `$AGY_OASIS_HOME/udp.port`, `0o600`)
 * 3. HTTP `POST /ingest`
 * 4. Incremental `spool.jsonl` byte-offset tailer (seamless pure-CLI catch-up)
 */
export class HookReceiver {
  private readonly opts: HookReceiverOptions;
  private readonly sessions = new Map<string, LiveSessionTrack>();
  private readonly tailer: SpoolTailer;
  private readonly activeSockets = new Set<NetSocket>();
  private udpSocket: UdpSocket | null = null;
  private streamServer: NetServer | null = null;
  private boundUdpPort = 0;
  private boundSocketPath: string | null = null;
  private unixSocketAlloc: AllocatedUnixSocket | null = null;
  private pipeEndpointFilePath: string | null = null;
  private udpPortFilePath: string | null = null;
  private ingestedCount = 0;
  private droppedCount = 0;

  constructor(opts: HookReceiverOptions) {
    this.opts = opts;
    this.tailer = new SpoolTailer(opts.paths.spoolPath, (lines) => this.ingestBatchLines(lines));
  }

  getUdpPort(): number { return this.boundUdpPort; }
  getSocketPath(): string | null { return this.boundSocketPath; }
  getSpoolPendingCount(): number { return this.tailer.getPendingCount(); }
  getStats() { return { ingested: this.ingestedCount, dropped: this.droppedCount, activeSockets: this.activeSockets.size, liveSessions: this.sessions.size }; }
  getLiveSessions(cfg = this.opts.settings.getConfig().telemetry): LiveSessionTrack[] {
    if (!cfg.enabled) return [];
    const cutoff = Date.now() - SESSION_ACTIVE_WINDOW_MS;
    return [...this.sessions.values()]
      .filter((s) => sessionVisible(s.source, cfg))
      .map((s) => s.updatedAt < cutoff && isSessionActive(s.orbMode) ? { ...s, orbMode: 'idle' as const } : s)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async start(): Promise<void> {
    mkdirSync(this.opts.paths.oasisHome, { recursive: true, mode: 0o700 });
    const streamAllowed = process.platform === 'win32' ? this.opts.enablePipe !== false : this.opts.enableSocket !== false;
    if (streamAllowed) await this.startStreamListener();
    await this.startUdpListener();
    this.tailer.start();
  }

  private async startStreamListener(): Promise<void> {
    const isWin = process.platform === 'win32';
    const publicEndpoint = isWin ? this.opts.paths.namedPipePath : this.opts.paths.hooksSockPath;
    const unixAlloc = isWin ? null : allocateUnixHookSocket(publicEndpoint);
    const bindTarget = unixAlloc ? unixAlloc.bindPath : allocateWindowsNamedPipe(publicEndpoint);

    const server = createNetServer((conn) => {
      if (this.activeSockets.size >= 64) { try { conn.destroy(); } catch {} return; }
      this.activeSockets.add(conn);
      conn.once('close', () => this.activeSockets.delete(conn));
      conn.setTimeout(5000, () => { try { conn.destroy(); } catch {} });
      let buf = '';
      let discarding = false;
      conn.setEncoding('utf8');
      conn.on('data', (chunk: string) => {
        let rest = chunk;
        if (discarding) {
          const nl = rest.indexOf('\n');
          if (nl < 0) return;
          discarding = false;
          rest = rest.slice(nl + 1);
        }
        buf += rest;
        while (true) {
          const nl = buf.indexOf('\n');
          if (nl < 0) {
            if (buf.length > MAX_LINE_BYTES) {
              this.droppedCount += 1;
              this.opts.onDiagnostic?.('warn', 'HOOK_OVERSIZED_DROP', `Dropped oversized hook line >${MAX_LINE_BYTES}B`);
              buf = '';
              discarding = true;
            }
            return;
          }
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (line.length > MAX_LINE_BYTES) {
            this.droppedCount += 1;
            this.opts.onDiagnostic?.('warn', 'HOOK_OVERSIZED_DROP', `Dropped oversized hook line >${MAX_LINE_BYTES}B`);
          } else {
            this.ingestLiveLine(line);
          }
        }
      });
      conn.on('end', () => { if (!discarding && buf.trim()) this.ingestLiveLine(buf); });
      conn.on('error', () => {});
    });

    let bound = false;
    await this.bindHandle(server, () => server.listen(bindTarget), 'HOOK_STREAM_BIND_FAILED', `hook stream ${publicEndpoint}`, () => {
      try {
        if (unixAlloc) publishUnixHookSocket(unixAlloc);
      } catch (err) {
        this.opts.onDiagnostic?.('warn', 'HOOK_STREAM_PUBLISH_FAILED', err instanceof Error ? err.message : String(err));
        try { server.close(); } catch {}
        return;
      }
      bound = true;
      this.streamServer = server;
      this.boundSocketPath = isWin ? bindTarget : publicEndpoint;
      this.unixSocketAlloc = unixAlloc;
      if (isWin && this.opts.paths.pipeEndpointPath) {
        this.pipeEndpointFilePath = writePipeEndpointFile(this.opts.paths.pipeEndpointPath, bindTarget);
      }
    });
    if (!bound && unixAlloc) abortUnixHookSocket(unixAlloc);
  }

  private async startUdpListener(): Promise<void> {
    const sock = createSocket('udp4');
    sock.on('message', (msg) => this.ingestLiveLine(msg.toString('utf8')));
    const desiredPort = this.opts.udpPort ?? (Number(process.env.AGY_OASIS_UDP_PORT || 0) || 0);
    await this.bindHandle(sock, () => sock.bind(desiredPort, '127.0.0.1'), 'HOOK_UDP_BIND_FAILED', `hook UDP 127.0.0.1:${desiredPort}`, () => {
      this.udpSocket = sock;
      this.boundUdpPort = sock.address().port;
      this.writeUdpPortFile(this.boundUdpPort);
    });
  }

  private writeUdpPortFile(port: number): void {
    const t = writeUdpPortEndpointFile(this.opts.paths.oasisHome, port);
    if (t) this.udpPortFilePath = t;
  }

  private async bindHandle(
    handle: NetServer | UdpSocket, bind: () => void, code: string, label: string, onListening: () => void,
  ): Promise<void> {
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => { if (!settled) { settled = true; resolve(); } };
      const onError = (err: Error) => {
        this.opts.onDiagnostic?.('warn', code, `Failed to bind ${label}: ${err.message}`);
        try { handle.close(); } catch {}
        done();
      };
      handle.once('listening', () => { handle.off('error', onError); handle.on('error', () => {}); onListening(); done(); });
      handle.once('error', onError);
      try { bind(); } catch (err) { onError(err instanceof Error ? err : new Error(String(err))); }
    });
  }

  drainSpool(): number { return this.tailer.drain(); }

  private ingestLiveLine(line: string): void {
    try { this.ingestRawLine(line); } catch (err) {
      this.droppedCount += 1;
      this.opts.onDiagnostic?.('warn', 'HOOK_INGEST_ERROR', err instanceof Error ? err.message : String(err));
    }
  }

  ingestRawLine(line: string, silent = false, telemetry?: TelemetryConfig): HookIngestEvent | null {
    const trimmed = line.trim();
    if (!trimmed) return null;
    let parsed: unknown;
    try { parsed = JSON.parse(trimmed); } catch { return null; }
    return this.ingestObject(parsed, { silent, telemetry });
  }

  /** Atomically ingests spooled JSONL lines inside one SQLite transaction with a single coalesced notification. */
  ingestBatchLines(lines: readonly string[]): number {
    if (lines.length === 0) return 0;
    const telemetry = this.opts.settings.getConfig().telemetry;
    const prevSessions = new Map(this.sessions), prevIngested = this.ingestedCount;
    const restoreSnapshot = () => { this.sessions.clear(); for (const [k, v] of prevSessions) this.sessions.set(k, v); this.ingestedCount = prevIngested; };
    let ingested = 0, lastEvent: HookIngestEvent | null = null;
    const accepted: HookIngestEvent[] = [];
    try {
      this.opts.db.transaction(() => {
        restoreSnapshot(); ingested = 0; lastEvent = null; accepted.length = 0;
        for (const line of lines) {
          const before = this.ingestedCount, rec = this.ingestRawLine(line, true, telemetry);
          if (!rec) continue;
          ingested += 1;
          if (telemetry.enabled && sessionVisible(rec.session.source, telemetry) && this.ingestedCount > before) { lastEvent = rec; accepted.push(rec); }
        }
      });
    } catch (err) { restoreSnapshot(); throw err; }
    if (this.opts.onBatchDrained) { if (lastEvent) this.opts.onBatchDrained(ingested, lastEvent, accepted); }
    else if (lastEvent) this.opts.onEvent?.(lastEvent);
    return ingested;
  }

  ingestObject(raw: unknown, options: { silent?: boolean; telemetry?: TelemetryConfig } = {}): HookIngestEvent | null {
    const parsed = HookEventEnvelopeSchema.safeParse(raw);
    if (!parsed.success) return null;
    const env = parsed.data;
    const source = hookSessionSource(env);
    const convId = env.conversationId || `session-${source}`;
    const toolName = env.toolCall?.name ?? env.toolName ?? null;
    const toolCallId = env.toolCall?.id ?? env.toolId ?? '';
    const errText = normalizeHookError(env.error) ?? '';

    const cfg = options.telemetry ?? this.opts.settings.getConfig().telemetry;
    const track = cfg.enabled && sessionVisible(source, cfg);
    const prev = this.sessions.get(convId);
    const prevInactive = Boolean(prev && !isSessionActive(prev.orbMode));
    const sameTurnPostInv = Boolean(
      prev?.lastEventName === 'Stop' && env.hookEventName === 'PostInvocation' && env.tsMs - prev.updatedAt < 1500 &&
      (env.invocationNum == null || prev.lastInvocationNum == null || env.invocationNum <= prev.lastInvocationNum),
    );
    const postInvReactivates = env.hookEventName === 'PostInvocation' &&
      Boolean(prev && (prevInactive || prev.orbMode === 'breathing')) && !sameTurnPostInv;
    // Guard delayed spool, cold-start/breathing same-turn PostInvocation races (Antigravity resets invocationNum to 0 each turn).
    if (prev && (env.tsMs < prev.updatedAt || sameTurnPostInv ||
      (env.tsMs === prev.updatedAt && (prevInactive || prev.orbMode === 'breathing') && env.hookEventName !== 'PreInvocation' && env.hookEventName !== 'SessionStart')
    )) return { envelope: env, session: prev, actions: [] };
    if (track) {
      this.opts.db.insertHookEvent({
        eventName: env.hookEventName, conversationId: convId, transcriptPath: env.transcriptPath ?? '',
        modelName: env.modelName ?? '', cwd: env.cwd ?? '', toolName: toolName ?? '', toolCallId,
        stepIdx: env.stepIdx ?? null, invocationNum: env.invocationNum ?? null, errorText: errText,
        terminationReason: env.terminationReason ?? '', fullyIdle: env.fullyIdle ?? null,
        continuationActive: env.continuationActive ?? null, tsMs: env.tsMs, raw: env as unknown as Record<string, unknown>,
      });
      this.ingestedCount++;
    }
    const nextOrb = orbModeForHook(env);
    const isTurnStart = env.hookEventName === 'PreInvocation' || env.hookEventName === 'SessionStart' || postInvReactivates;
    const clearErr = isTurnStart || (env.hookEventName === 'Stop' && nextOrb !== 'error');
    const startedAt = isTurnStart ? env.tsMs : (prev?.startedAt ?? env.tsMs);
    const session: LiveSessionTrack = {
      conversationId: convId, source, model: env.modelName || prev?.model || 'antigravity',
      orbMode: nextOrb, lastEventName: env.hookEventName,
      stepCount: env.stepIdx ?? (prev ? prev.stepCount + (env.hookEventName === 'PreToolUse' ? 1 : 0) : 1),
      lastToolName: toolName ?? prev?.lastToolName ?? null,
      lastError: errText || (clearErr ? null : prev?.lastError ?? null),
      lastInvocationNum: env.invocationNum ?? prev?.lastInvocationNum ?? null,
      startedAt, updatedAt: env.tsMs,
    };
    if (track) this.sessions.set(convId, session);
    else if (prev && env.hookEventName === 'Stop') this.sessions.set(convId, session);
    if (this.sessions.size > MAX_TRACKED_SESSIONS) {
      const list = [...this.sessions.values()], idle = list.filter((s) => !isSessionActive(s.orbMode));
      const oldest = (idle.length ? idle : list).sort((a, b) => a.updatedAt - b.updatedAt)[0];
      if (oldest) this.sessions.delete(oldest.conversationId);
    }
    if (options.silent || !track) return { envelope: env, session, actions: [] };

    const durationMs = prev?.startedAt != null ? Math.max(0, env.tsMs - prev.startedAt) : undefined;
    const ctxPct = this.opts.getSessionContextPct?.(convId) ?? null;
    const actions = this.opts.rulesEngine.evaluate({ event: env, durationMs, ctxPct, nowMs: env.tsMs });
    dispatchCompanionActions(this.opts, actions, session);

    const record: HookIngestEvent = { envelope: env, session, actions };
    this.opts.onEvent?.(record);
    return record;
  }

  async close(): Promise<void> {
    this.tailer.close();
    if (this.udpSocket) {
      const sock = this.udpSocket; this.udpSocket = null;
      await new Promise<void>((r) => { try { sock.close(() => r()); } catch { r(); } });
    }
    if (this.udpPortFilePath) {
      cleanupUdpPortEndpointFile(this.udpPortFilePath, this.boundUdpPort);
      this.udpPortFilePath = null; this.boundUdpPort = 0;
    }
    for (const sock of this.activeSockets) { try { sock.destroy(); } catch {} }
    this.activeSockets.clear();
    if (this.pipeEndpointFilePath && this.boundSocketPath) {
      cleanupPipeEndpointFile(this.pipeEndpointFilePath, this.boundSocketPath);
      this.pipeEndpointFilePath = null;
    }
    if (this.unixSocketAlloc) { releaseUnixHookSocket(this.unixSocketAlloc); this.unixSocketAlloc = null; }
    if (this.streamServer) {
      const srv = this.streamServer; this.streamServer = null;
      await new Promise<void>((r) => { try { srv.close(() => r()); } catch { r(); } });
    }
    this.boundSocketPath = null;
  }
}
