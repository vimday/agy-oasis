import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import type { SettingsStore } from '@agy-oasis/store';
import { renderStudioShellHtml } from '@agy-oasis/studio-ui';
import { compileFromThemeConfig } from '@agy-oasis/theme-engine';
import type { LocalHtmlPreviewJail } from './local-html-jail.js';
import type { HostAppearanceReport } from './rpc/index.js';
import { servePublicStudioAsset } from './sidecar-lifecycle.js';
import { handleAuthenticatedRoute, sendJson, type SidecarRouteContext } from './sidecar-routes.js';

const SIDECAR_LOOPBACK_RE = /^(?:\[::1\]|127\.0\.0\.1|localhost)(?::(\d{1,5}))?$/;
const SIDECAR_PLUGIN_HOST_RE = /^(?:agy-oasis|agy-oasis_oasis|oasis|oasis\.sidecar|agy-oasis\.antigravity\.local)(?::(\d{1,5}))?$/;
const ALLOWED_CORS_ORIGIN_RE = /^(?:null|(?:https?|plugin|vscode-webview):\/\/(?:\[::1\]|127\.0\.0\.1|localhost|agy-oasis|agy-oasis_oasis|oasis|oasis\.sidecar|agy-oasis\.antigravity\.local)(?::\d{1,5})?)$/i;

function applyCorsHeaders(req: IncomingMessage, res: ServerResponse, allowNullOrigin: boolean): void {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!origin || !ALLOWED_CORS_ORIGIN_RE.test(origin)) return;
  if (origin.toLowerCase() === 'null' && !allowNullOrigin) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'X-Sidecar-Token, Content-Type, If-None-Match');
  res.setHeader('Access-Control-Expose-Headers', 'ETag');
  res.setHeader('Vary', 'Origin');
}

function isPublicStudioPath(pathname: string): boolean {
  return pathname === '/' || pathname === '/index.html' || pathname === '/preload.js'
    || pathname === '/studio-ui.js' || pathname === '/studio-visualizers.js' || pathname.startsWith('/pet-art/');
}

export function isAllowedLoopbackHost(hostHeader: string | undefined, expectedPort?: number): boolean {
  if (!hostHeader) return false;
  const raw = hostHeader.trim().toLowerCase();
  if (!raw) return false;
  const match = /^(\[::1\]|127\.0\.0\.1|localhost)(?::(\d+))?$/.exec(raw);
  if (!match) return false;
  const portStr = match[2];
  if (expectedPort && expectedPort > 0 && (portStr !== undefined ? Number(portStr) : 80) !== expectedPort) return false;
  return true;
}

function isQueryTokenPath(pathname: string): boolean {
  return pathname === '/api/events' || pathname.startsWith('/api/packs/assets/');
}

/**
 * Allows loopback (`127.0.0.1` / `localhost` / `[::1]`) on any valid port 1..65535 and exact Oasis
 * plugin virtual hosts, while rejecting DNS-rebinding and intranet hostnames.
 * Note: Antigravity's desktop sidecar reverse proxy listens on its own dynamic loopback port
 * (e.g. `localhost:65338`) and forwards that `Host` header to the sidecar's bound port (`65337`),
 * so loopback ports must not be restricted solely to the backend's local socket port; exact
 * `127.0.0.1:<localPort>` binding is still enforced on `/local-html/` and `isAllowedLoopbackHost`.
 */
export function isAllowedSidecarHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const raw = hostHeader.trim().toLowerCase();
  if (!raw || raw.length > 120) return false;
  const match = SIDECAR_LOOPBACK_RE.exec(raw) ?? SIDECAR_PLUGIN_HOST_RE.exec(raw);
  if (!match) return false;
  if (match[1] !== undefined) {
    const p = Number(match[1]);
    if (!Number.isInteger(p) || p < 1 || p > 65535) return false;
  }
  return true;
}

export function verifySidecarToken(provided: string, expected: string): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isAuthorized(req: IncomingMessage, url: URL, token: string): boolean {
  const raw = req.headers['x-sidecar-token'];
  const header = ((Array.isArray(raw) ? raw[0] : raw) ?? '').trim();
  // Query-string tokens are restricted strictly to read-only EventSource & media/asset paths that cannot attach custom headers.
  const query = (req.method === 'GET' || req.method === 'HEAD') && isQueryTokenPath(url.pathname)
    ? (url.searchParams.get('token') ?? '').trim()
    : '';
  return verifySidecarToken(header || query, token);
}

export interface SidecarHttpDeps {
  token: string;
  desiredPort: number;
  baseDir: string;
  studioBundlePath?: string;
  preloadJs: string;
  preloadJsPaths?: Array<string | undefined>;
  settings: SettingsStore;
  htmlJail: LocalHtmlPreviewJail;
  getHostAppearance: () => HostAppearanceReport | null;
  officeHandler: (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<boolean> | boolean;
  routeContext: SidecarRouteContext;
}

export function createSidecarHttpServer(deps: SidecarHttpDeps): Server {
  const server = createServer(async (req, res) => {
    try {
      const port = (server.address() as { port?: number } | null)?.port ?? deps.desiredPort;
      const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : undefined;
      let url: URL;
      try { url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`); }
      catch { sendJson(res, 400, { ok: false, error: 'malformed url' }); return; }
      const hasValidAuth = isAuthorized(req, url, deps.token);
      if (hostHeader !== undefined || req.httpVersion) {
        if (!isAllowedSidecarHost(hostHeader)) {
          deps.routeContext.diagnostics?.record('warn', 'daemon', 'HOST_REJECTED', `Rejected Host header: ${String(hostHeader ?? '').slice(0, 64)}`);
          return sendJson(res, 403, { ok: false, error: 'forbidden host' });
        }
      }
      if (url.pathname.startsWith('/local-html/') && !isAllowedLoopbackHost(hostHeader, port)) {
        return sendJson(res, 403, { ok: false, error: 'forbidden host' });
      }
      if (!url.pathname.startsWith('/local-html/')) {
        applyCorsHeaders(req, res, req.method === 'OPTIONS' || hasValidAuth || url.pathname.startsWith('/pet-art/'));
      }
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); return; }
      if (deps.htmlJail.handleRequest(req, res, () => true)) return;

      if (isPublicStudioPath(url.pathname)) {
        const cfg = deps.settings.getConfig();
        const ap = deps.getHostAppearance();
        const getInitialTheme = () => {
          if (cfg.theme.applyToHost) {
            const systemMode = cfg.theme.params.mode === 'auto' ? (ap?.isDark ? 'dark' : 'light') : cfg.theme.params.mode;
            const { tokens } = compileFromThemeConfig(cfg.theme, { systemMode });
            return { scheme: tokens.mode, bg: tokens.surfaces.s1, fg: tokens.inks.foreground };
          }
          if (!ap) return undefined;
          return {
            scheme: ap.isDark ? ('dark' as const) : ('light' as const),
            bg: ap.vars?.['--background'],
            fg: ap.vars?.['--foreground'],
          };
        };
        if (
          servePublicStudioAsset(req.method, url.pathname, res, {
            baseDir: deps.baseDir,
            paths: deps.routeContext.paths,
            req,
            searchParams: url.searchParams,
            studioBundlePath: deps.studioBundlePath,
            preloadJs: deps.preloadJs,
            preloadJsPaths: deps.preloadJsPaths,
            language: resolveEffectiveLocale(cfg.locale.locale, ap?.lang ?? 'en'),
            getInitialTheme,
            renderShellHtml: renderStudioShellHtml,
          })
        ) return;
      }

      if (!hasValidAuth) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
      if (url.pathname.startsWith('/office/')) {
        if (await deps.officeHandler(req, res, url)) return;
        return sendJson(res, 404, { ok: false, error: 'not found' });
      }

      await handleAuthenticatedRoute(req, res, url, deps.routeContext);
    } catch (err) {
      if (res.headersSent || res.writableEnded || res.destroyed) return;
      const rawStatus = (err as { status?: unknown })?.status;
      const status = typeof rawStatus === 'number' ? rawStatus : (err as { name?: string })?.name === 'ZodError' ? 400 : 500;
      sendJson(res, status, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
  return server;
}

export function listenLoopbackServer(server: Server, desiredPort: number): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const onError = (err: Error) => reject(err);
    server.once('error', onError);
    server.listen(desiredPort, '127.0.0.1', () => {
      server.off('error', onError);
      server.on('error', () => {});
      resolve((server.address() as { port: number }).port);
    });
  });
}
