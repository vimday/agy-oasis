import { createInterface } from 'node:readline';
import {
  getOasisPaths,
  OASIS_PROTOCOL_VERSION,
  type OasisPathEnv,
  type RulesPack,
} from '@agy-oasis/protocol';
import { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import { createPowerServices, type PowerServices } from '@agy-oasis/power-services';
import { ExchangeRateCache, FocusChronometer, OfficialQuotaService } from '@agy-oasis/telemetry';
import { isSessionActive } from './session-state.js';
import { HookReceiver } from './hook-receiver.js';
import { listMcpAppResources, readMcpAppResourceByUri } from './mcp-app-resources.js';
import {
  OASIS_MCP_TOOLS,
  OasisToolExecutor,
  type ExternalAgentAdapter,
  type McpToolCallResult,
} from './mcp-tools.js';
import { createExternalAgentAdapter } from './power-adapter.js';
import { readLiveServerInfo } from './server-info.js';

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export interface ThinMcpBridgeOptions {
  env?: OasisPathEnv & NodeJS.ProcessEnv;
  externalAdapter?: ExternalAgentAdapter;
  fetchImpl?: typeof fetch;
  relayTimeoutMs?: number;
}

const DEFAULT_RELAY_TIMEOUT_MS = 600_000;
const SUPPORTED_MCP_PROTOCOL_VERSIONS = new Set([
  '2024-11-05',
  '2025-03-26',
  '2025-06-18',
  '2025-11-25',
]);

/**
 * Thin Stdio MCP Bridge for `agy-oasis` (zero double-spawning!).
 * Checks `server_info.json` PID liveness via `process.kill(pid, 0)`:
 * - Relays `tools/call` over authenticated `127.0.0.1` HTTP to the live Sidecar when running;
 * - Executes directly in-process against shared `oasis.db` + `spool.jsonl` + real `PowerServices` in pure `agy` CLI mode.
 */
export class ThinMcpBridge {
  private readonly env: OasisPathEnv & NodeJS.ProcessEnv;
  private readonly fetchImpl: typeof fetch;
  private readonly externalAdapter?: ExternalAgentAdapter;
  private readonly relayTimeoutMs: number;
  private localDb: OasisDb | null = null;
  private localPower: PowerServices | null = null;
  private localExecutor: OasisToolExecutor | null = null;
  private localHookReceiver: HookReceiver | null = null;

  constructor(opts: ThinMcpBridgeOptions = {}) {
    this.env = opts.env ?? process.env;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.externalAdapter = opts.externalAdapter;
    this.relayTimeoutMs = opts.relayTimeoutMs ?? DEFAULT_RELAY_TIMEOUT_MS;
  }

  private ensureHeadlessExecutor(): OasisToolExecutor {
    if (this.localExecutor) {
      this.localHookReceiver?.drainSpool();
      return this.localExecutor;
    }
    const paths = getOasisPaths(this.env, 'cli');
    const db = new OasisDb({ dbPath: paths.dbPath });
    const settings = new SettingsStore({ db, configPath: paths.configPath });
    const packs = new PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
    const rulesEngine = new RulesEngine();
    rulesEngine.setPacks(packs.getValidPacks<RulesPack>('rules').filter((p) => packs.isPackEnabled(p.meta.id)));

    const power = createPowerServices({
      db,
      paths,
      env: this.env,
      startWakeupReconciler: false,
      discoverCompanionMods: true,
    });
    power.externalAgents.orchestrator.syncApiProviders(settings.getConfig().ai.providers);

    const chronometer = new FocusChronometer({ db, dailyGoalMinutes: settings.getConfig().telemetry.dailyGoalMinutes });
    const fxCache = new ExchangeRateCache({ db });
    const recordFocus = (convId: string, toolExecuted: boolean, nowMs: number) => {
      const cfg = settings.getConfig();
      if (cfg.telemetry.enabled && cfg.telemetry.focusChronometer) {
        chronometer.recordHookActivity({ conversationId: convId, toolExecuted, nowMs });
      }
    };
    const receiver = new HookReceiver({
      paths,
      db,
      settings,
      rulesEngine,
      enableSocket: false,
      onEvent: (rec) => recordFocus(rec.session.conversationId, rec.envelope.hookEventName === 'PostToolUse', rec.envelope.tsMs),
      onBatchDrained: (_count, last, events) => {
        for (const rec of (events && events.length ? events : last ? [last] : [])) {
          recordFocus(rec.session.conversationId, rec.envelope.hookEventName === 'PostToolUse', rec.envelope.tsMs);
        }
      },
    });
    receiver.drainSpool();
    this.localDb = db;
    this.localPower = power;
    this.localHookReceiver = receiver;
    this.localExecutor = new OasisToolExecutor({
      db,
      settings,
      packs,
      rulesEngine,
      paths,
      fxCache,
      getOwnerMode: () => 'cli',
      getQuotaSnapshot: () => new OfficialQuotaService({ db, env: this.env, binaryPath: null, lsQuotaFetcher: null }).getLatest(),
      getLiveSessionCount: () => receiver.getLiveSessions().filter((s) => isSessionActive(s.orbMode)).length,
      getLiveSessions: () => receiver.getLiveSessions(),
      getFocusStats: () => chronometer.getJournalStats(),
      externalAdapter: this.externalAdapter ?? createExternalAgentAdapter(power, db, settings),
    });
    return this.localExecutor;
  }

  private computeTimeoutMs(name: string, args: unknown): number {
    const a = args && typeof args === 'object' ? (args as Record<string, unknown>) : {};
    if (typeof a.waitMs === 'number' && a.waitMs > 0) {
      return Math.min(this.relayTimeoutMs, Math.max(15_000, a.waitMs + 15_000));
    }
    if (name === 'external_wait_workers' || name === 'external_ask' || name === 'external_worker_run') {
      return this.relayTimeoutMs;
    }
    return Math.min(this.relayTimeoutMs, 30_000);
  }

  async callTool(name: string, args: unknown): Promise<{ result: McpToolCallResult; relayed: boolean }> {
    const live = readLiveServerInfo(this.env);
    if (live) {
      let res: Response | null = null;
      try {
        res = await this.fetchImpl(`http://${live.host}:${live.port}/mcp`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Sidecar-Token': live.token,
          },
          body: JSON.stringify({ name, arguments: args ?? {} }),
          signal: AbortSignal.timeout(this.computeTimeoutMs(name, args)),
        });
      } catch (err) {
        // Never duplicate side-effecting tool calls on timeout/abort — only fall back on dead/unreachable daemon.
        if ((err as { name?: string })?.name === 'TimeoutError' || (err as { name?: string })?.name === 'AbortError') {
          return { result: { content: [{ type: 'text', text: `Sidecar MCP request timed out for ${name}` }], isError: true }, relayed: true };
        }
      }
      if (res) {
        if (res.ok) {
          try {
            const body = (await res.json()) as Partial<McpToolCallResult>;
            if (body && typeof body === 'object' && Array.isArray(body.content)) {
              return { result: body as McpToolCallResult, relayed: true };
            }
          } catch {}
          return { result: { content: [{ type: 'text', text: `Invalid JSON response from Sidecar MCP for ${name}` }], isError: true }, relayed: true };
        }
        const errText = await res.text().catch(() => `HTTP ${res!.status}`);
        return { result: { content: [{ type: 'text', text: errText || `Sidecar MCP error (${res.status})` }], isError: true }, relayed: true };
      }
    }
    const executor = this.ensureHeadlessExecutor();
    const result = await executor.callTool(name, args);
    return { result, relayed: false };
  }

  async handleMessage(msg: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string' || !msg.method) {
      return null;
    }
    // JSON-RPC 2.0 notifications omit `id` (or use `notifications/*`) and MUST NOT receive a response;
    // replying with `id: null` causes strict MCP clients (e.g. `agy` CLI) to abort with `invalid request`.
    if (msg.id === undefined || msg.id === null || msg.method.startsWith('notifications/')) {
      return null;
    }
    const id = msg.id;

    try {
      switch (msg.method) {
        case 'initialize': {
          const requested = typeof msg.params?.protocolVersion === 'string' ? msg.params.protocolVersion : '';
          const protocolVersion = SUPPORTED_MCP_PROTOCOL_VERSIONS.has(requested) ? requested : '2025-03-26';
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion,
              capabilities: { tools: {}, resources: {} },
              serverInfo: { name: 'agy-oasis', version: OASIS_PROTOCOL_VERSION },
            },
          };
        }

        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };

        case 'logging/setLevel':
          return { jsonrpc: '2.0', id, result: {} };

        case 'prompts/list':
          return { jsonrpc: '2.0', id, result: { prompts: [] } };

        case 'resources/templates/list':
          return { jsonrpc: '2.0', id, result: { resourceTemplates: [] } };

        case 'tools/list':
          return { jsonrpc: '2.0', id, result: { tools: OASIS_MCP_TOOLS } };

        case 'tools/call': {
          const name = typeof msg.params?.name === 'string' ? msg.params.name : '';
          const toolArgs = msg.params?.arguments ?? {};
          const { result } = await this.callTool(name, toolArgs);
          return { jsonrpc: '2.0', id, result };
        }

        case 'resources/list':
          return { jsonrpc: '2.0', id, result: { resources: listMcpAppResources() } };

        case 'resources/read': {
          const uri = typeof msg.params?.uri === 'string' ? msg.params.uri : '';
          const resource = readMcpAppResourceByUri(uri, this.env);
          if (!resource) {
            return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown resource URI: ${uri}` } };
          }
          return { jsonrpc: '2.0', id, result: { contents: [resource] } };
        }

        default:
          return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
      }
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  async close(): Promise<void> {
    const power = this.localPower, db = this.localDb;
    this.localPower = null; this.localDb = null; this.localExecutor = null; this.localHookReceiver = null;
    try { await power?.dispose(); } catch {}
    try { db?.checkpoint(); db?.close(); } catch {}
  }
}

export function runStdioMcpServer(opts: ThinMcpBridgeOptions = {}): ThinMcpBridge {
  const bridge = new ThinMcpBridge(opts);
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let inFlight = 0, stdinClosed = false, exited = false;

  const cleanup = () => {
    if (exited) return;
    exited = true;
    let finishing = false;
    let drainTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (finishing) return;
      finishing = true;
      if (drainTimer) { clearTimeout(drainTimer); drainTimer = null; }
      process.stdout.off('drain', finish);
      const hardExit = setTimeout(() => process.exit(0), 2500);
      hardExit.unref?.();
      void bridge.close().finally(() => { clearTimeout(hardExit); process.exit(0); });
    };
    if (process.stdout.writableNeedDrain) {
      process.stdout.once('drain', finish);
      drainTimer = setTimeout(finish, 300);
      drainTimer.unref?.();
    } else {
      finish();
    }
  };

  const maybeFinish = () => {
    if (stdinClosed && inFlight === 0) cleanup();
  };

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: JsonRpcRequest;
    try {
      parsed = JSON.parse(trimmed) as JsonRpcRequest;
    } catch {
      process.stdout.write(
        JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n',
      );
      return;
    }
    inFlight += 1;
    void bridge
      .handleMessage(parsed)
      .then((resp) => {
        if (resp) process.stdout.write(JSON.stringify(resp) + '\n');
      })
      .finally(() => {
        inFlight -= 1;
        maybeFinish();
      });
  });

  rl.once('close', () => {
    stdinClosed = true;
    maybeFinish();
  });
  process.once('SIGINT', cleanup);
  process.once('SIGTERM', cleanup);
  return bridge;
}
