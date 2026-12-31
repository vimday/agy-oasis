import { execFile } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SidecarRouteContext } from './sidecar-routes.js';
import { readJsonBody, sendJson } from './sidecar-routes.js';

function execAgentApi(
  args: string[],
  env: NodeJS.ProcessEnv,
  projectId?: string,
  timeoutMs = 15_000,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  const exe = env.ANTIGRAVITY_AGENTAPI_EXE;
  if (!exe) return Promise.resolve({ ok: false, error: 'ANTIGRAVITY_AGENTAPI_EXE not configured' });

  const childEnv: NodeJS.ProcessEnv = { ...env };
  if (projectId && isSafeCliToken(projectId)) childEnv.ANTIGRAVITY_PROJECT_ID = projectId;

  return new Promise((resolve) => {
    execFile(
      exe,
      ['agentapi', ...args],
      { encoding: 'utf8', env: childEnv, timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          resolve({ ok: false, error: (stderr || err.message || 'agentapi failed').trim() });
          return;
        }
        const trimmed = (stdout || '').trim();
        if (!trimmed) {
          resolve({ ok: true, data: {} });
          return;
        }
        try {
          const parsed = JSON.parse(trimmed) as unknown;
          resolve({
            ok: true,
            data: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : { raw: trimmed },
          });
        } catch {
          resolve({ ok: true, data: { raw: trimmed } });
        }
      },
    );
  });
}

/**
 * Implements Antigravity's canonical `/_sidecar/*` SDK routes matching `sidecar_sdk/index.mjs`:
 * - `GET|POST /_sidecar/get-conversation-metadata`
 * - `POST /_sidecar/send-message`
 * - `POST /_sidecar/new-conversation`
 * Delegates to `ANTIGRAVITY_AGENTAPI_EXE` when available, with clean local DB/CDP fallbacks
 * so `preload.js` emits ZERO 404s and `/compact` works reliably across all environments.
 */
function isSafeCliToken(val: string): boolean {
  return Boolean(val) && !val.startsWith('-') && !/[\x00-\x1f\x7f]/.test(val);
}

export async function handleSidecarSdkRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  ctx: SidecarRouteContext,
): Promise<boolean> {
  if (!url.pathname.startsWith('/_sidecar/')) return false;

  if (url.pathname === '/_sidecar/get-conversation-metadata') {
    const body = req.method === 'POST' ? await readJsonBody(req) : {};
    const conversationId = String(
      body.conversationId ?? url.searchParams.get('conversationId') ?? ctx.env.ANTIGRAVITY_CONVERSATION_ID ?? '',
    ).trim();

    if (conversationId && isSafeCliToken(conversationId)) {
      const viaApi = await execAgentApi(['get-conversation-metadata', conversationId], ctx.env, undefined, 3_000);
      if (viaApi.ok) {
        sendJson(res, 200, { ok: true, ...viaApi.data });
        return true;
      }
    }

    const live = ctx.hookReceiver.getLiveSessions();
    const matched = conversationId
      ? live.find((s) => s.conversationId === conversationId)
      : live[0];

    sendJson(res, 200, {
      ok: true,
      conversationId: matched?.conversationId ?? conversationId ?? null,
      title: '',
      model: matched?.model ?? '',
      stepCount: matched?.stepCount ?? 0,
      source: matched?.source ?? 'app',
      updatedAt: matched?.updatedAt ?? Date.now(),
    });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/_sidecar/send-message') {
    const body = await readJsonBody(req);
    const message = typeof body.message === 'string' ? body.message : '';
    const conversationId =
      typeof body.conversationId === 'string' && body.conversationId.trim()
        ? body.conversationId.trim()
        : ctx.env.ANTIGRAVITY_CONVERSATION_ID || '';
    const title = typeof body.title === 'string' ? body.title : undefined;
    const projectId = typeof body.projectId === 'string' && body.projectId.trim() ? body.projectId.trim() : undefined;

    if (conversationId && !isSafeCliToken(conversationId)) {
      sendJson(res, 400, { ok: false, error: 'invalid conversationId' });
      return true;
    }
    if (projectId && !isSafeCliToken(projectId)) {
      sendJson(res, 400, { ok: false, error: 'invalid projectId' });
      return true;
    }

    if (conversationId && message) {
      const args = ['send-message'];
      if (title && isSafeCliToken(title)) args.push('--title', title);
      args.push('--', conversationId, message);
      const viaApi = await execAgentApi(args, ctx.env, projectId);
      if (viaApi.ok) {
        sendJson(res, 200, { ok: true, via: 'agentapi', ...viaApi.data });
        return true;
      }
    }

    // Fallback via Hub CDP only when the caller explicitly requested /compact.
    if (message.trim() === '/compact') {
      const reply = await ctx.rpcRegistry.dispatch(
        'session.compact',
        { conversationId: conversationId || undefined },
        { targetId: 'studio-http', origin: '' },
      );
      const dispatched = reply.ok && Boolean((reply.data as { ok?: boolean })?.ok);
      sendJson(res, 200, {
        ok: dispatched,
        via: 'cdp-fallback',
        message,
        dispatched,
      });
      return true;
    }

    sendJson(res, 503, {
      ok: false,
      via: 'agentapi',
      message,
      dispatched: false,
      error: 'agentapi unavailable',
    });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/_sidecar/new-conversation') {
    const body = await readJsonBody(req);
    const message = typeof body.message === 'string' ? body.message : '';
    const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'flash';
    const projectId = typeof body.projectId === 'string' && body.projectId.trim() ? body.projectId.trim() : undefined;

    if (!isSafeCliToken(model)) {
      sendJson(res, 400, { ok: false, error: 'invalid model' });
      return true;
    }
    if (projectId && !isSafeCliToken(projectId)) {
      sendJson(res, 400, { ok: false, error: 'invalid projectId' });
      return true;
    }

    if (message) {
      const viaApi = await execAgentApi(['new-conversation', '--model', model, '--', message], ctx.env, projectId);
      if (viaApi.ok) {
        sendJson(res, 200, { ok: true, via: 'agentapi', ...viaApi.data });
        return true;
      }
    }

    sendJson(res, 200, { ok: true, via: 'local-fallback', started: false, message });
    return true;
  }

  return false;
}
