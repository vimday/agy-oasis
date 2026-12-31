import type { RulesPack } from '@agy-oasis/protocol';
import { extname } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileNoFollow, detectDefaultPrismPetAssetsDir } from '@agy-oasis/store';
import { toProtocolAccountSummary } from '@agy-oasis/power-services';
import type { SidecarRouteContext } from './sidecar-routes.js';
import { readJsonBody, sendJson } from './sidecar-routes.js';

const ASSET_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export async function handlePowerRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  ctx: SidecarRouteContext,
): Promise<boolean> {
  // Direct authenticated bridge to all 91 canonical RPC methods
  if (req.method === 'POST' && url.pathname === '/api/rpc') {
    const body = await readJsonBody(req);
    const method = typeof body.method === 'string' ? body.method : '';
    const reply = await ctx.rpcRegistry.dispatch(method, body.params ?? {}, {
      targetId: 'studio-http',
      origin: `http://127.0.0.1:${req.socket.localPort ?? 0}`,
    });
    sendJson(res, reply.ok ? 200 : 400, reply);
    return true;
  }

  // Safe O_NOFOLLOW pack asset serving: GET /api/packs/assets/:packId/<relPath>
  if (req.method === 'GET' && url.pathname.startsWith('/api/packs/assets/')) {
    const rest = url.pathname.slice('/api/packs/assets/'.length);
    const slash = rest.indexOf('/');
    if (slash <= 0) {
      sendJson(res, 400, { ok: false, error: 'invalid asset path' });
      return true;
    }
    let packId: string;
    let relPath: string;
    try {
      packId = decodeURIComponent(rest.slice(0, slash));
      relPath = rest
        .slice(slash + 1)
        .split('/')
        .map((seg) => decodeURIComponent(seg))
        .join('/');
    } catch {
      sendJson(res, 400, { ok: false, error: 'invalid asset path' });
      return true;
    }
    const filePath = ctx.packs.resolvePackAssetFile(packId, relPath);
    if (!filePath) {
      sendJson(res, 404, { ok: false, error: 'pack asset not found' });
      return true;
    }
    try {
      const bytes = readFileNoFollow(filePath, { maxBytes: 4 * 1024 * 1024 });
      const mime = ASSET_MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': bytes.byteLength,
        'Content-Security-Policy': 'sandbox',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=60',
      });
      res.end(bytes);
    } catch {
      sendJson(res, 404, { ok: false, error: 'unable to read asset' });
    }
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/packs/toggle') {
    const body = await readJsonBody(req);
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const enabled = Boolean(body.enabled);
    if (!id) {
      sendJson(res, 400, { ok: false, error: 'pack id required' });
      return true;
    }
    const toggled = ctx.packs.togglePack(id, enabled);
    ctx.rulesEngine.setPacks(ctx.packs.getValidPacks<RulesPack>('rules').filter((p) => ctx.packs.isPackEnabled(p.meta.id)));
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, 200, toggled);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/packs/import-prismpet') {
    const body = await readJsonBody(req);
    const rawPath = typeof body.sourcePath === 'string' ? body.sourcePath.trim() : '';
    const sourceDir = rawPath || detectDefaultPrismPetAssetsDir() || '';
    if (!sourceDir) {
      sendJson(res, 400, { ok: false, error: 'No PrismPet assets directory detected; provide a path.' });
      return true;
    }
    const result = ctx.packs.importPrismPetSprites({ sourceDir });
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, 200, {
      ok: true,
      packId: result.pack.meta.id,
      batch: result.batch,
      speciesCount: result.speciesIds?.length ?? 1,
      propsImported: Array.isArray(result.propsImported) ? result.propsImported.length : (result.propsImported ?? 0),
      totalSpritesCopied: result.totalSpritesCopied ?? result.importedStates.length,
    });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/sync/run') {
    const body = await readJsonBody(req);
    const rawMode = String(body.target ?? body.mode ?? 'webdav');
    const target = rawMode === 'usage' || rawMode === 'ssh' ? rawMode : 'webdav';
    const reply = await ctx.rpcRegistry.dispatch('sync.run', { target }, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? reply.data : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/sync/webdav-password') {
    const body = await readJsonBody(req);
    const password = typeof body.password === 'string' ? body.password : '';
    const reply = await ctx.rpcRegistry.dispatch('sync.webdavSetPassword', { password }, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? reply.data : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/sync/webdav-preview') {
    const reply = await ctx.rpcRegistry.dispatch('sync.webdavPreview', {}, { targetId: 'studio-http', origin: '' });
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? reply.data : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/sync/webdav-apply') {
    const body = await readJsonBody(req);
    const token = typeof body.token === 'string' ? body.token : '';
    const reply = await ctx.rpcRegistry.dispatch('sync.webdavApply', { token }, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? reply.data : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/sync/usage-import') {
    const body = await readJsonBody(req);
    const source = typeof body.source === 'string' && body.source.trim() ? body.source.trim() : undefined;
    const reply = await ctx.rpcRegistry.dispatch('sync.usageImport', { source }, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? reply.data : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/quota/refresh') {
    const reply = await ctx.rpcRegistry.dispatch('telemetry.getQuota', { forceRefresh: true }, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? { ok: true, quota: reply.data } : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/compact') {
    const body = await readJsonBody(req);
    const msg = typeof body.message === 'string' ? body.message : '/compact';
    const reply = await ctx.rpcRegistry.dispatch(
      'session.compact',
      { conversationId: typeof body.conversationId === 'string' ? body.conversationId : undefined },
      { targetId: 'studio-http', origin: '' },
    );
    const dispatched = reply.ok && Boolean((reply.data as { ok?: boolean })?.ok);
    sendJson(res, 200, { ok: dispatched, message: msg, dispatched });
    return true;
  }

  // Accounts API
  if (req.method === 'GET' && url.pathname === '/api/accounts') {
    const scope = url.searchParams.get('scope') || 'local';
    const repo = ctx.power.getAccountRepository(scope);
    const activeId = repo.getActive()?.id ?? ctx.settings.getConfig().accounts.activeAccountId ?? '';
    sendJson(res, 200, {
      ok: true,
      accounts: repo.listPublic().map((a) => toProtocolAccountSummary(a, repo.scope, activeId)),
    });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/accounts/capture') {
    const body = await readJsonBody(req);
    const scope = typeof body.scope === 'string' && body.scope ? body.scope : 'local';
    const repo = ctx.power.getAccountRepository(scope);
    const captured = await repo.captureCurrentAccount({
      label: typeof body.label === 'string' ? body.label : undefined,
      email: typeof body.email === 'string' ? body.email : undefined,
    });
    if (captured.ok && captured.account) {
      if (scope === 'local') ctx.settings.updateConfig({ accounts: { activeAccountId: captured.account.id } });
      ctx.scheduleBroadcastDiff();
    }
    sendJson(res, captured.ok ? 200 : 400, captured);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/accounts/switch') {
    const body = await readJsonBody(req);
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!id) {
      sendJson(res, 400, { ok: false, error: 'account id required' });
      return true;
    }
    const sshHost = typeof body.sshHost === 'string' && body.sshHost ? body.sshHost : undefined;
    const reply = await ctx.rpcRegistry.dispatch('accounts.switch', { accountId: id, sshHost }, { targetId: 'studio-http', origin: '' });
    const data = (reply.ok ? reply.data : null) as { ok?: boolean; deferred?: boolean; message?: string; error?: string } | null;
    if (!reply.ok || !data?.ok) {
      sendJson(res, 400, { ok: false, error: data?.error ?? (!reply.ok ? reply.error : 'Account not found') });
      return true;
    }
    ctx.scheduleBroadcastDiff();
    const activeAccountId = data.deferred ? (ctx.settings.getConfig().accounts.activeAccountId ?? null) : id;
    sendJson(res, 200, { ok: true, activeAccountId, ...(data.deferred ? { pendingSwitchAccountId: id } : {}), ...data });
    return true;
  }

  if (req.method === 'DELETE' && url.pathname.startsWith('/api/accounts/')) {
    let id: string;
    try { id = decodeURIComponent(url.pathname.slice('/api/accounts/'.length)); }
    catch { sendJson(res, 400, { ok: false, error: 'invalid account id' }); return true; }
    const reply = await ctx.rpcRegistry.dispatch('accounts.remove', { accountId: id }, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    sendJson(res, reply.ok ? 200 : 400, reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/accounts/config') {
    const body = await readJsonBody(req);
    const patch: Record<string, unknown> = {};
    if (typeof body.autoSwitchEnabled === 'boolean') patch.autoSwitchEnabled = body.autoSwitchEnabled;
    if (typeof body.autoSwitchThresholdPct === 'number' && Number.isFinite(body.autoSwitchThresholdPct)) {
      patch.autoSwitchThresholdPct = Math.max(1, Math.min(50, Math.round(body.autoSwitchThresholdPct)));
    }
    if (typeof body.cooldownSec === 'number' && Number.isFinite(body.cooldownSec)) {
      patch.cooldownSec = Math.max(30, Math.min(3600, Math.round(body.cooldownSec)));
    }
    const updated = ctx.settings.updateConfig({ accounts: patch });
    ctx.scheduleBroadcastDiff();
    sendJson(res, 200, { ok: true, accounts: updated.accounts });
    return true;
  }

  // AI Providers API
  if (req.method === 'GET' && url.pathname === '/api/ai/providers') {
    sendJson(res, 200, { ok: true, providers: ctx.settings.getConfig().ai.providers });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/ai/providers') {
    const body = await readJsonBody(req);
    const reply = await ctx.rpcRegistry.dispatch('ai.saveProvider', body, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? { ok: true, provider: reply.data } : reply);
    return true;
  }

  if (req.method === 'DELETE' && url.pathname.startsWith('/api/ai/providers/')) {
    let id: string;
    try { id = decodeURIComponent(url.pathname.slice('/api/ai/providers/'.length)); }
    catch { sendJson(res, 400, { ok: false, error: 'invalid provider id' }); return true; }
    const reply = await ctx.rpcRegistry.dispatch('ai.deleteProvider', { id }, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    sendJson(res, reply.ok ? 200 : 400, reply);
    return true;
  }

  // External Workers API
  if (req.method === 'GET' && url.pathname === '/api/external/workers') {
    const reply = await ctx.rpcRegistry.dispatch('external.listWorkers', {}, { targetId: 'studio-http', origin: '' });
    sendJson(res, 200, reply.ok ? { ok: true, ...(reply.data as object) } : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/external/run') {
    const body = await readJsonBody(req);
    const reply = await ctx.rpcRegistry.dispatch('external.workerRun', body, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? { ok: true, worker: reply.data } : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/external/wait') {
    const body = await readJsonBody(req);
    const reply = await ctx.rpcRegistry.dispatch('external.waitWorkers', body, { targetId: 'studio-http', origin: '' });
    sendJson(res, reply.ok ? 200 : 400, reply.ok ? { ok: true, ...(reply.data as object) } : reply);
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/external/cancel') {
    const body = await readJsonBody(req);
    const reply = await ctx.rpcRegistry.dispatch('external.cancelWorker', body, { targetId: 'studio-http', origin: '' });
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, reply.ok ? 200 : 400, reply);
    return true;
  }

  return false;
}
