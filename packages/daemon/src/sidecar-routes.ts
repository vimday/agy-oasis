import type { IncomingMessage, ServerResponse } from 'node:http';
import { DiagnosticCategorySchema, OASIS_PROTOCOL_VERSION, type OasisPaths, type ServerInfo } from '@agy-oasis/protocol';
import type { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import { scheduleRelaunch, type RpcRegistry } from '@agy-oasis/host-bridge';
import type { StudioSnapshot } from '@agy-oasis/studio-ui';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import type { HookReceiver } from './hook-receiver.js';
import type { LocalHtmlPreviewJail } from './local-html-jail.js';
import type { OasisToolExecutor } from './mcp-tools.js';
import { syncPowerProxy } from './rpc/accounts-proxy-sync-rpc.js';
import { handleConfigAndThemeRoutes } from './sidecar-config-routes.js';
import { handlePowerRoutes } from './sidecar-power-routes.js';
import { handleSidecarSdkRoutes } from './sidecar-sdk-routes.js';

const MAX_BODY_BYTES = 512 * 1024;

export interface SidecarRouteContext {
  env: NodeJS.ProcessEnv;
  paths: OasisPaths;
  db: OasisDb;
  settings: SettingsStore;
  packs: PackManager;
  rulesEngine: RulesEngine;
  power: PowerServices;
  rpcRegistry: RpcRegistry;
  audioBridge: NativeAudioCompanionBridge;
  hookReceiver: HookReceiver;
  toolExecutor: OasisToolExecutor;
  htmlJail: LocalHtmlPreviewJail;
  diagnostics?: DiagnosticsRing;
  getDiagnosticsGauges?: () => Record<string, number>;
  getServerInfo?: () => ServerInfo | null;
  getWorkspaceRoots?: () => string[];
  startedAtMs?: number;
  onProxyUpdated?: () => void;
  attachSseClient: (req: IncomingMessage, res: ServerResponse) => void;
  buildSnapshot: () => StudioSnapshot;
  broadcastDiff: (patch: Partial<StudioSnapshot>) => void;
  broadcastStage: () => void;
  setClientWorkspaces: (uris: string[]) => void;
  close: () => Promise<void>;
  proxyProbe?: (url: string) => Promise<{ ok: boolean; latencyMs?: number; error?: string }>;
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(JSON.stringify(payload));
}

export function readJsonBody(req: IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) { reject(Object.assign(new Error('Request body too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw) as unknown;
        resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {});
      } catch { reject(Object.assign(new Error('Invalid JSON payload'), { status: 400 })); }
    });
    req.on('error', (err) => reject(err));
  });
}

export async function handleAuthenticatedRoute(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  ctx: SidecarRouteContext,
): Promise<void> {
  if (await handleSidecarSdkRoutes(req, res, url, ctx)) return;

  if (req.method === 'GET' && url.pathname === '/api/events') {
    ctx.attachSseClient(req, res);
    return;
  }

  if (req.method === 'GET' && (url.pathname === '/api/health' || url.pathname === '/api/snapshot')) {
    const snap = ctx.buildSnapshot();
    sendJson(res, 200, url.pathname === '/api/health' ? { ok: true, ...snap.health } : snap);
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/diagnostics') {
    const rawLimit = Number(url.searchParams.get('limit') || '');
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(50, Math.floor(rawLimit)) : undefined;
    const rawCat = url.searchParams.get('category');
    const parsedCat = rawCat ? DiagnosticCategorySchema.safeParse(rawCat) : null;
    const snap = ctx.diagnostics
      ? ctx.diagnostics.snapshot(ctx.getDiagnosticsGauges?.() ?? {}, {
          limit,
          category: parsedCat?.success ? parsedCat.data : undefined,
        })
      : { tsMs: Date.now(), uptimeSec: 0, capacity: 50, totalRecorded: 0, counters: {}, gauges: {}, events: [] };
    sendJson(res, 200, snap);
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/workspaces') {
    const body = await readJsonBody(req);
    if (Array.isArray(body.uris)) ctx.setClientWorkspaces(body.uris.map(String));
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'POST' && url.pathname === '/ingest') {
    const body = await readJsonBody(req);
    const rec = ctx.hookReceiver.ingestObject(body);
    return sendJson(res, rec ? 200 : 400, rec ? { ok: true, event: rec.envelope.hookEventName } : { ok: false, error: 'invalid hook envelope' });
  }

  if (req.method === 'POST' && url.pathname === '/mcp') {
    const body = await readJsonBody(req);
    const result = await ctx.toolExecutor.callTool(typeof body.name === 'string' ? body.name : '', body.arguments);
    return sendJson(res, 200, result);
  }

  if (await handleConfigAndThemeRoutes(req, res, url, ctx)) return;

  if (req.method === 'POST' && url.pathname === '/api/preview/html') {
    const body = await readJsonBody(req);
    try {
      const allowedRoots = ctx.getWorkspaceRoots?.() ?? [];
      const reg = ctx.htmlJail.register(String(body.filePath ?? ''), { allowedRoots });
      const info = ctx.getServerInfo?.();
      const origin = info ? `http://${info.host}:${info.port}` : `http://127.0.0.1:${url.port || 0}`;
      return sendJson(res, 200, { ok: true, ...reg, url: `${origin}${reg.urlPath}` });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Invalid HTML preview path' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/preview/html/revoke') {
    const body = await readJsonBody(req);
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!token) return sendJson(res, 400, { ok: false, error: 'token required' });
    return sendJson(res, 200, { ok: ctx.htmlJail.revoke(token) });
  }

  if (req.method === 'POST' && url.pathname === '/api/proxy') {
    const body = await readJsonBody(req);
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    let mode: 'direct' | 'http' | 'https' | 'socks5' | 'socks5h' = 'direct';
    let host = '';
    let port = 0;
    if (body.enabled) {
      if (!rawUrl) return sendJson(res, 400, { ok: false, error: 'Proxy URL is required when enabling proxy.' });
      let u: URL;
      try { u = new URL(rawUrl); } catch { return sendJson(res, 400, { ok: false, error: 'Invalid proxy URL format.' }); }
      const scheme = u.protocol.replace(':', '').toLowerCase();
      if (scheme !== 'http' && scheme !== 'https' && scheme !== 'socks5' && scheme !== 'socks5h') {
        return sendJson(res, 400, { ok: false, error: `Unsupported proxy scheme "${scheme}". Use http, https, socks5, or socks5h.` });
      }
      if (!u.hostname) return sendJson(res, 400, { ok: false, error: 'Proxy URL must include a hostname.' });
      mode = scheme;
      host = u.hostname;
      port = u.port ? Number(u.port) : scheme === 'https' ? 443 : scheme.startsWith('socks5') ? 1080 : 80;
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return sendJson(res, 400, { ok: false, error: 'Invalid proxy port (1-65535).' });
      }
    }
    const updated = ctx.settings.updateConfig({
      proxy: {
        mode,
        host,
        port,
        bypassList: typeof body.bypassList === 'string' ? body.bypassList : 'localhost,127.0.0.1',
        ...(typeof body.disableHttp2 === 'boolean' ? { disableHttp2: body.disableHttp2 } : {}),
        ...(typeof body.chromiumArgsEnabled === 'boolean' ? { chromiumArgsEnabled: body.chromiumArgsEnabled } : {}),
      },
    });
    syncPowerProxy({ power: ctx.power, settings: ctx.settings });
    ctx.onProxyUpdated?.();
    ctx.broadcastDiff(ctx.buildSnapshot());
    return sendJson(res, 200, { ok: true, proxy: updated.proxy });
  }

  if (req.method === 'POST' && url.pathname === '/api/proxy/probe') {
    const body = await readJsonBody(req);
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (!rawUrl) return sendJson(res, 400, { ok: false, error: 'Proxy URL is required to probe.' });
    return sendJson(res, 200, ctx.proxyProbe ? await ctx.proxyProbe(rawUrl) : { ok: false, error: 'Proxy probe unavailable' });
  }

  if (req.method === 'POST' && url.pathname === '/api/relaunch') {
    const cfg = ctx.settings.getConfig();
    const proxyUrl = cfg.proxy.mode !== 'direct' && cfg.proxy.mode !== 'system' && cfg.proxy.host && cfg.proxy.port
      ? `${cfg.proxy.mode}://${cfg.proxy.host}:${cfg.proxy.port}` : undefined;
    const result = scheduleRelaunch({
      dataDir: ctx.paths.pluginDataDir,
      proxyUrl,
      proxyBypassList: cfg.proxy.bypassList,
      disableHttp2: cfg.proxy.disableHttp2,
    });
    return sendJson(res, 200, { ok: result.scheduled, ...result });
  }

  if (req.method === 'POST' && url.pathname === '/api/update/check') {
    const diagSnap = ctx.diagnostics?.snapshot(ctx.getDiagnosticsGauges?.() ?? {});
    const diagnosticsErrors = diagSnap ? diagSnap.events.filter((e) => e.level === 'error').length : 0;
    return sendJson(res, 200, {
      ok: true,
      currentVersion: OASIS_PROTOCOL_VERSION,
      protocolVersion: OASIS_PROTOCOL_VERSION,
      nodeVersion: process.versions.node,
      uptimeSec: Math.max(0, Math.round((Date.now() - (ctx.startedAtMs ?? Date.now())) / 1000)),
      diagnosticsErrors,
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/shutdown') {
    sendJson(res, 200, { ok: true });
    setTimeout(() => void ctx.close(), 30).unref?.();
    return;
  }

  if (await handlePowerRoutes(req, res, url, ctx)) return;
  sendJson(res, 404, { ok: false, error: 'not found' });
}
