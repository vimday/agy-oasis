import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import { DiagnosticCategorySchema, OASIS_PROTOCOL_VERSION, type OasisPaths, type ServerInfo } from '@agy-oasis/protocol';
import type { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import type { RpcRegistry } from '@agy-oasis/host-bridge';
import type { StudioSnapshot } from '@agy-oasis/studio-ui';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import { executeHostRelaunch } from './daemon-relaunch.js';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import type { HookReceiver } from './hook-receiver.js';
import type { LocalHtmlPreviewJail } from './local-html-jail.js';
import type { MarketBridge } from './market-bridge.js';
import type { OasisToolExecutor } from './mcp-tools.js';
import { isDesktopPetCharacterId, loadDesktopPetArtAsset, loadDesktopPetArtUris, loadDesktopPetCharPoseUris } from './pet-assets.js';
import { handleCustomPetRoutes } from './pet-custom-routes.js';
import { syncPowerProxy } from './rpc/accounts-proxy-sync-rpc.js';
import {
  parseProxyBodyInput,
  runProxyProbe,
  saveVaultProxyPassword,
} from './rpc/proxy-helper.js';
import { handleConfigAndThemeRoutes } from './sidecar-config-routes.js';
import { handlePowerRoutes } from './sidecar-power-routes.js';
import { handleSidecarSdkRoutes } from './sidecar-sdk-routes.js';
import type { OasisUpdateService } from './update-checker.js';
import type { ApplyUpdateResult } from './update-installer.js';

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
  marketBridge?: MarketBridge;
  toolExecutor: OasisToolExecutor;
  htmlJail: LocalHtmlPreviewJail;
  updateService?: OasisUpdateService;
  applyUpdate?: (opts?: { version?: string }) => Promise<ApplyUpdateResult>;
  diagnostics?: DiagnosticsRing;
  getDiagnosticsGauges?: () => Record<string, number>;
  getServerInfo?: () => ServerInfo | null;
  getWorkspaceRoots?: () => string[];
  baseDir?: string;
  startedAtMs?: number;
  onProxyUpdated?: () => void;
  setHasProxyPassword?: (has: boolean) => void;
  attachSseClient: (req: IncomingMessage, res: ServerResponse) => void;
  buildSnapshot: () => StudioSnapshot;
  buildHealth?: () => StudioSnapshot['health'];
  scheduleBroadcastDiff: () => void;
  broadcastStage: () => void;
  onPetPlayEvent?: (kind: string, humorPct?: number) => void;
  onCustomPetDeleted?: (character: string) => void;
  pickPetChatQuip?: () => string;
  getHostLang?: () => string | null;
  setClientWorkspaces: (uris: string[]) => void;
  close: () => Promise<void>;
  requestRestart?: () => void;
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
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        chunks.length = 0;
        req.resume();
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw) as unknown;
        resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {});
      } catch { reject(Object.assign(new Error('Invalid JSON payload'), { status: 400 })); }
    });
    req.on('close', () => {
      if (settled || req.complete) return;
      settled = true;
      chunks.length = 0;
      reject(Object.assign(new Error('Client disconnected'), { status: 499 }));
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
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

  if (req.method === 'GET' && url.pathname === '/api/health') {
    const health = ctx.buildHealth ? ctx.buildHealth() : ctx.buildSnapshot().health;
    sendJson(res, 200, { ok: true, ...health });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/snapshot') {
    const body = JSON.stringify(ctx.buildSnapshot());
    const etag = `"${createHash('sha1').update(body).digest('base64url').slice(0, 16)}"`;
    const inm = typeof req.headers?.['if-none-match'] === 'string' ? req.headers['if-none-match'] : '';
    const hdrs = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ETag: etag,
    };
    if (inm && inm.split(',').some((tag) => tag.trim() === etag)) {
      res.writeHead(304, hdrs);
      res.end();
      return;
    }
    res.writeHead(200, { ...hdrs, 'Content-Length': String(Buffer.byteLength(body, 'utf8')) });
    res.end(body);
    return;
  }

  if (await handleCustomPetRoutes(req, res, url, ctx)) return;

  if (req.method === 'GET' && url.pathname === '/api/pet-art') {
    const charParam = (url.searchParams.get('char') ?? '').trim().toLowerCase();
    if (charParam && isDesktopPetCharacterId(charParam)) {
      const poses = ctx.baseDir ? loadDesktopPetCharPoseUris(charParam, ctx.baseDir, ctx.paths) : {};
      const wantAtlas = url.searchParams.get('includeAtlas') === '1' || url.searchParams.get('includeAtlas') === 'true';
      const atlas = wantAtlas && ctx.baseDir ? loadDesktopPetArtAsset(charParam, ctx.baseDir, ctx.paths, 'atlas') : null;
      sendJson(res, 200, { ok: true, char: charParam, poses, ...(atlas ? { atlas: atlas.dataUri } : {}) });
      return;
    }
    const uris = ctx.baseDir ? loadDesktopPetArtUris(ctx.baseDir, ctx.paths) : {};
    sendJson(res, 200, { ok: true, uris });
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
    const { patch, password, clearPassword } = parseProxyBodyInput(body, ctx.settings.getConfig().proxy);
    if (typeof password === 'string' && password.length > 0) {
      const has = await saveVaultProxyPassword(ctx.power, password);
      ctx.setHasProxyPassword?.(has);
    } else if (clearPassword === true) {
      const has = await saveVaultProxyPassword(ctx.power, '');
      ctx.setHasProxyPassword?.(has);
    }
    const updated = ctx.settings.updateConfig({ proxy: patch });
    syncPowerProxy({ power: ctx.power, settings: ctx.settings });
    ctx.onProxyUpdated?.();
    ctx.scheduleBroadcastDiff();
    return sendJson(res, 200, { ok: true, proxy: updated.proxy });
  }

  if (req.method === 'POST' && url.pathname === '/api/proxy/probe') {
    const body = await readJsonBody(req);
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (!rawUrl) return sendJson(res, 400, { ok: false, error: 'Proxy URL is required to probe.' });
    const resProbe = await runProxyProbe({
      power: ctx.power,
      settings: ctx.settings,
      rawUrl,
      targetUrl: typeof body.targetUrl === 'string' && body.targetUrl.trim() ? body.targetUrl.trim() : undefined,
      username: typeof body.username === 'string' ? body.username : undefined,
      password: typeof body.password === 'string' ? body.password : undefined,
      customProbe: ctx.proxyProbe,
    });
    return sendJson(res, 200, resProbe);
  }

  if (req.method === 'POST' && url.pathname === '/api/relaunch') {
    const { result } = await executeHostRelaunch(ctx, { withProxy: true });
    return sendJson(res, 200, { ok: result.scheduled, ...result });
  }

  if (req.method === 'POST' && url.pathname === '/api/update/check') {
    const body = await readJsonBody(req);
    const cfg = ctx.settings.getConfig();
    const channel = body.channel === 'beta' || body.channel === 'stable' ? body.channel : cfg.updates.channel;
    const effectiveLang = resolveEffectiveLocale(cfg.locale.locale, ctx.env.LC_ALL || ctx.env.LANG || 'en');
    const upd = ctx.updateService
      ? (body.force === false ? ctx.updateService.getState() : await ctx.updateService.check({ force: true, channel, language: effectiveLang }))
      : null;
    const diagSnap = ctx.diagnostics?.snapshot(ctx.getDiagnosticsGauges?.() ?? {});
    const diagnosticsErrors = diagSnap ? diagSnap.events.filter((e) => e.level === 'error').length : 0;
    return sendJson(res, 200, {
      ok: true,
      currentVersion: OASIS_PROTOCOL_VERSION,
      protocolVersion: OASIS_PROTOCOL_VERSION,
      nodeVersion: process.versions.node,
      uptimeSec: Math.max(0, Math.round((Date.now() - (ctx.startedAtMs ?? Date.now())) / 1000)),
      diagnosticsErrors,
      channel: upd?.channel ?? channel,
      latestVersion: upd?.latestVersion ?? null,
      updateAvailable: upd?.updateAvailable ?? false,
      ...(typeof upd?.upToDate === 'boolean' ? { upToDate: upd.upToDate } : {}),
      canAutoUpdate: upd?.canAutoUpdate ?? false,
      releaseUrl: upd?.releaseUrl,
      releaseNotes: upd?.releaseNotes,
      publishedAt: upd?.publishedAt,
      checkedAt: upd?.checkedAt,
      updateStatus: upd?.updateStatus ?? 'idle',
      ...(upd?.updateError || upd?.error ? { updateError: upd.updateError || upd.error } : {}),
    });
  }

  if (req.method === 'GET' && url.pathname === '/api/update/status') {
    const st = ctx.updateService?.getState();
    return sendJson(res, 200, { ok: true, ...(st ?? { currentVersion: OASIS_PROTOCOL_VERSION, updateStatus: 'idle' }) });
  }

  if (req.method === 'POST' && url.pathname === '/api/update/apply') {
    if (!ctx.applyUpdate) return sendJson(res, 501, { ok: false, error: 'Self-update is unavailable' });
    const body = await readJsonBody(req);
    if (body.bundleUrl !== undefined || body.tarballUrl !== undefined || body.sha256 !== undefined) {
      return sendJson(res, 400, {
        ok: false,
        status: 'failed',
        error: 'Custom update bundleUrl/sha256 overrides are not permitted; updates are pinned to verified GitHub Releases.',
      });
    }
    const version = typeof body.version === 'string' && body.version.trim() ? body.version.trim() : undefined;
    const result = await ctx.applyUpdate({ version });
    return sendJson(res, result.ok ? 200 : 400, result);
  }

  if (req.method === 'POST' && url.pathname === '/api/shutdown') {
    const body: Record<string, unknown> = await readJsonBody(req).catch(() => ({}));
    sendJson(res, 200, { ok: true });
    setTimeout(() => { if (body.restart === true && ctx.requestRestart) ctx.requestRestart(); else void ctx.close(); }, 30).unref?.();
    return;
  }

  if (await handlePowerRoutes(req, res, url, ctx)) return;
  sendJson(res, 404, { ok: false, error: 'not found' });
}
