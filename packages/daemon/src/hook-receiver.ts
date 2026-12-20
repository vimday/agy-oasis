import { createSocket, type Socket as UdpSocket } from 'node:dgram';
import { chmodSync, existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createServer as createNetServer, type Server as NetServer, type Socket as NetSocket } from 'node:net';
import { join } from 'node:path';
import {
  HookEventEnvelopeSchema,
  inferHookSourceProduct,
  normalizeHookError,
  type HookEventEnvelope,
  type OasisPaths,
  type ProgressOrbMode,
  type TelemetryConfig,
} from '@agy-oasis/protocol';
import type { OasisDb, RulesEngine, SettingsStore, TriggeredRuleAction } from '@agy-oasis/store';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import { isSessionActive, orbModeForHook } from './session-state.js';
import { SpoolTailer } from './spool-tailer.js';

export interface LiveSessionTrack {
  conversationId: string;
  source: 'app' | 'cli' | 'acp';
  model: string;
  orbMode: ProgressOrbMode;
  stepCount: number;
  lastToolName: string | null;
  lastError: string | null;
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
  udpPort?: number;
  enableSocket?: boolean;
  enablePipe?: boolean;
  onEvent?: (event: HookIngestEvent) => void;
  onBatchDrained?: (count: number, lastEvent: HookIngestEvent | null) => void;
  onDiagnostic?: (level: 'info' | 'warn' | 'error', code: string, message: string) => void;
}

const MAX_LINE_BYTES = 64 * 1024;
const MAX_TRACKED_SESSIONS = 128;

export function moodForOrbMode(mode: ProgressOrbMode): 'idle' | 'working' | 'awaiting' | 'happy' | 'error' | 'sleep' {
  if (mode === 'error') return 'error';
  if (mode === 'breathing') return 'awaiting';
  if (mode === 'done') return 'happy';
  return mode === 'idle' ? 'idle' : 'working';
}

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
  getLiveSessions({ enabled, includeCli } = this.opts.settings.getConfig().telemetry): LiveSessionTrack[] {
    if (!enabled) return [];
    const cutoff = Date.now() - 5 * 60_000;
    return [...this.sessions.values()]
      .filter((s) => includeCli || s.source !== 'cli')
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
    const endpoint =
      process.platform === 'win32' ? this.opts.paths.namedPipePath : this.opts.paths.hooksSockPath;

    if (process.platform !== 'win32' && existsSync(endpoint)) {
      try { unlinkSync(endpoint); } catch {}
    }

    const server = createNetServer((conn) => {
      this.activeSockets.add(conn);
      conn.once('close', () => this.activeSockets.delete(conn));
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
        while (buf.length > MAX_LINE_BYTES) {
          this.droppedCount += 1;
          this.opts.onDiagnostic?.('warn', 'HOOK_OVERSIZED_DROP', `Dropped oversized hook line >${MAX_LINE_BYTES}B`);
          const nl = buf.indexOf('\n');
          if (nl < 0) { buf = ''; discarding = true; return; }
          buf = buf.slice(nl + 1);
        }
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) this.ingestRawLine(line);
      });
      conn.on('end', () => { if (!discarding && buf.trim()) this.ingestRawLine(buf); });
      conn.on('error', () => {});
    });

    await new Promise<void>((resolve) => {
      server.once('listening', () => {
        this.boundSocketPath = endpoint;
        if (process.platform !== 'win32') { try { chmodSync(endpoint, 0o600); } catch {} }
        resolve();
      });
      server.once('error', () => resolve());
      server.listen(endpoint);
    });
    this.streamServer = server;
  }

  private async startUdpListener(): Promise<void> {
    const sock = createSocket('udp4');
    sock.on('message', (msg) => this.ingestRawLine(msg.toString('utf8')));
    sock.on('error', () => {});
    const desiredPort = this.opts.udpPort ?? (Number(process.env.AGY_OASIS_UDP_PORT || 0) || 0);
    await new Promise<void>((resolve) => {
      sock.once('listening', () => {
        this.boundUdpPort = sock.address().port;
        this.writeUdpPortFile(this.boundUdpPort);
        resolve();
      });
      sock.once('error', () => resolve());
      sock.bind(desiredPort, '127.0.0.1');
    });
    this.udpSocket = sock;
  }

  private writeUdpPortFile(port: number): void {
    if (!Number.isInteger(port) || port <= 0) return;
    const target = join(this.opts.paths.oasisHome, 'udp.port');
    const tmp = `${target}.${randomUUID()}.tmp`;
    try {
      writeFileSync(tmp, `${port}\n`, { mode: 0o600, encoding: 'utf8' });
      renameSync(tmp, target);
      if (process.platform !== 'win32') { try { chmodSync(target, 0o600); } catch {} }
      this.udpPortFilePath = target;
    } catch {
      try { unlinkSync(tmp); } catch {}
    }
  }

  drainSpool(): number {
    return this.tailer.drain();
  }

  ingestRawLine(line: string, silent = false, telemetry?: TelemetryConfig): HookIngestEvent | null {
    const trimmed = line.trim();
    if (!trimmed) return null;
    try {
      return this.ingestObject(JSON.parse(trimmed) as unknown, { silent, telemetry });
    } catch {
      return null;
    }
  }

  /**
   * Atomically ingests a batch of spooled JSONL lines inside a single SQLite transaction,
   * avoiding per-line broadcast/rule storms and firing at most one coalesced notification.
   */
  ingestBatchLines(lines: readonly string[]): number {
    if (lines.length === 0) return 0;
    const telemetry = this.opts.settings.getConfig().telemetry;
    let ingested = 0;
    let lastEvent: HookIngestEvent | null = null;
    this.opts.db.transaction(() => {
      for (const line of lines) {
        const rec = this.ingestRawLine(line, true, telemetry);
        if (rec) {
          ingested += 1;
          if (telemetry.enabled && (telemetry.includeCli || rec.session.source !== 'cli') && rec.envelope.tsMs === rec.session.updatedAt) {
            lastEvent = rec;
          }
        }
      }
    });
    if (lastEvent) {
      if (this.opts.onBatchDrained) this.opts.onBatchDrained(ingested, lastEvent);
      else this.opts.onEvent?.(lastEvent);
    }
    return ingested;
  }

  ingestObject(raw: unknown, options: { silent?: boolean; telemetry?: TelemetryConfig } = {}): HookIngestEvent | null {
    const parsed = HookEventEnvelopeSchema.safeParse(raw);
    if (!parsed.success) return null;
    const env = parsed.data;
    const product = inferHookSourceProduct(env);
    const source: 'app' | 'cli' | 'acp' = product === 'cli' ? 'cli' : 'app';
    const convId = env.conversationId || `session-${source}`;
    const toolName = env.toolCall?.name ?? env.toolName ?? null;
    const toolCallId = env.toolCall?.id ?? env.toolId ?? '';
    const errText = normalizeHookError(env.error) ?? '';

    const cfg = options.telemetry ?? this.opts.settings.getConfig().telemetry;
    const track = cfg.enabled && (source !== 'cli' || cfg.includeCli);
    if (track) this.opts.db.insertHookEvent({
      eventName: env.hookEventName,
      conversationId: convId,
      transcriptPath: env.transcriptPath ?? '',
      modelName: env.modelName ?? '',
      cwd: env.cwd ?? '',
      toolName: toolName ?? '',
      toolCallId,
      stepIdx: env.stepIdx ?? null,
      invocationNum: env.invocationNum ?? null,
      errorText: errText,
      terminationReason: env.terminationReason ?? '',
      fullyIdle: env.fullyIdle ?? null,
      continuationActive: env.continuationActive ?? null,
      tsMs: env.tsMs,
      raw: env as unknown as Record<string, unknown>,
    });

    const prev = this.sessions.get(convId);
    this.ingestedCount++;
    // Delayed spool deliveries belong in history but must not reopen a stopped session or replay actions.
    if (prev && env.tsMs < prev.updatedAt) return { envelope: env, session: prev, actions: [] };
    const session: LiveSessionTrack = {
      conversationId: convId,
      source,
      model: env.modelName || prev?.model || 'antigravity',
      orbMode: orbModeForHook(env),
      stepCount: env.stepIdx ?? (prev ? prev.stepCount + (env.hookEventName === 'PreToolUse' ? 1 : 0) : 1),
      lastToolName: toolName ?? prev?.lastToolName ?? null,
      lastError: errText || (env.hookEventName === 'PreInvocation' ? null : prev?.lastError ?? null),
      updatedAt: env.tsMs,
    };
    if (track) this.sessions.set(convId, session);
    if (this.sessions.size > MAX_TRACKED_SESSIONS) {
      const oldest = [...this.sessions.values()].sort((a, b) => a.updatedAt - b.updatedAt)[0];
      if (oldest) this.sessions.delete(oldest.conversationId);
    }

    if (options.silent || !track) {
      return { envelope: env, session, actions: [] };
    }

    const actions = this.opts.rulesEngine.evaluate({ event: env, nowMs: env.tsMs });
    this.dispatchCompanionActions(actions, session);

    const record: HookIngestEvent = { envelope: env, session, actions };
    this.opts.onEvent?.(record);
    return record;
  }

  private dispatchCompanionActions(actions: TriggeredRuleAction[], session: LiveSessionTrack): void {
    const bridge = this.opts.audioBridge;
    const scene = actions.findLast((item) => item.action.type === 'switchScene')?.action;
    if (scene?.type === 'switchScene' && scene.scene !== this.opts.settings.getConfig().scene) {
      this.opts.settings.applyScenePreset(scene.scene);
    }
    if (!bridge || !bridge.isAvailable()) return;
    const cfg = this.opts.settings.getConfig();

    if (cfg.sensory.desktopRelay) {
      bridge.send(
        {
          cmd: 'relay',
          visible: session.orbMode !== 'idle',
          mood: moodForOrbMode(session.orbMode),
          label: session.lastToolName ?? session.model,
        },
        { allowWhenAudioDisabled: true },
      );
    }

    const canPlayAudio = !cfg.sensory.muted && cfg.sensory.nativeAudioBridge;
    for (const item of actions) {
      const a = item.action;
      if (a.type === 'notify') {
        bridge.send({ cmd: 'notify', title: a.title, body: a.body }, { allowWhenAudioDisabled: true });
      } else if (canPlayAudio && a.type === 'pianoArpeggio') {
        const notes: Array<[number, number, number, number]> = a.notes.map((midi, i) => [midi, Math.round(78 * cfg.sensory.volume), i * 55, 360]);
        bridge.send({ cmd: 'pianoNotes', notes, volume: cfg.sensory.volume });
      } else if (canPlayAudio && a.type === 'chime') {
        bridge.send({
          cmd: 'pianoNotes',
          notes: [[62, Math.round(72 * cfg.sensory.volume), 0, 420], [69, Math.round(68 * cfg.sensory.volume), 75, 520]],
          volume: cfg.sensory.volume,
        });
      }
    }
  }

  async close(): Promise<void> {
    this.tailer.close();
    if (this.udpSocket) { await new Promise<void>((r) => this.udpSocket!.close(() => r())); this.udpSocket = null; }
    if (this.udpPortFilePath) { try { unlinkSync(this.udpPortFilePath); } catch {} this.udpPortFilePath = null; }
    for (const sock of this.activeSockets) { try { sock.destroy(); } catch {} }
    this.activeSockets.clear();
    if (this.streamServer) { await new Promise<void>((r) => this.streamServer!.close(() => r())); this.streamServer = null; }
    if (this.boundSocketPath && process.platform !== 'win32') { try { unlinkSync(this.boundSocketPath); } catch {} this.boundSocketPath = null; }
  }
}
