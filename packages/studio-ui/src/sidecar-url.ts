export function extractSidecarToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    const cfgToken = window.__ANTIGRAVITY_SIDECAR_CONFIG__?.token;
    if (typeof cfgToken === 'string' && cfgToken.trim()) return cfgToken.trim();
    const preloadSearch = window.__ANTIGRAVITY_SIDECAR_SEARCH__;
    if (typeof preloadSearch === 'string' && preloadSearch) {
      const fromPreload = new URLSearchParams(preloadSearch).get('token');
      if (fromPreload?.trim()) return fromPreload.trim();
    }
    return new URLSearchParams(window.location.search).get('token')?.trim() ?? '';
  } catch { return ''; }
}

export function resolveSidecarUrl(path: string, baseUrlOverride?: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const baseUrl = baseUrlOverride ?? (typeof window !== 'undefined' ? window.__ANTIGRAVITY_SIDECAR_CONFIG__?.baseUrl : undefined);
  if (typeof baseUrl === 'string' && /^https?:\/\//i.test(baseUrl.trim())) {
    try {
      const base = new URL(baseUrl.trim());
      const prefix = base.pathname.replace(/\/[^/]+\.(?:html?|htm)$/i, '').replace(/\/+$/, '');
      if (prefix && path.startsWith('/')) return `${base.origin}${prefix}${path}`;
      return new URL(path, base).toString();
    } catch {}
  }
  return path;
}

export function buildAuthedUrl(path: string): string {
  const resolved = resolveSidecarUrl(path);
  const token = extractSidecarToken();
  if (!token) return resolved;
  const sep = resolved.includes('?') ? '&' : '?';
  return `${resolved}${sep}token=${encodeURIComponent(token)}`;
}

export const DEFAULT_FETCH_TIMEOUT_MS = 12_000;

function withTimeoutInit(init: RequestInit, timeoutMs: number): RequestInit {
  if (timeoutMs <= 0 || typeof AbortSignal === 'undefined' || typeof AbortSignal.timeout !== 'function') {
    return init;
  }
  try {
    if (init.signal && typeof AbortSignal.any !== 'function') return init;
    const timeout = AbortSignal.timeout(timeoutMs);
    return { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout };
  } catch { return init; }
}

export async function studioFetch(path: string, init: RequestInit = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS): Promise<Response> {
  const url = resolveSidecarUrl(path);
  const reqInit = withTimeoutInit(init, timeoutMs);
  if (typeof window !== 'undefined' && typeof window.sidecar?.fetch === 'function') {
    return window.sidecar.fetch(url, reqInit);
  }
  const token = extractSidecarToken();
  const headers = new Headers(reqInit.headers ?? {});
  if (token) headers.set('X-Sidecar-Token', token);
  if (reqInit.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return fetch(url, { ...reqInit, headers });
}
