import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import { createProxyFetcher, openProxiedSocket } from './socks5-connect.js';
import { parseProxyEndpoint } from './protocol-codecs.js';
import { isLocalOrPrivateHost } from './proxy-redirect.js';
import { maskProxyUrl } from './proxy-url.js';

export type ProxyProbeStage = 'config' | 'connect' | 'auth' | 'tunnel' | 'target';

export interface ProxyProbeResult {
  ok: boolean;
  latencyMs: number;
  status?: number;
  displayUrl: string;
  error?: string;
  warning?: string;
  http2Supported?: boolean;
  code?: string;
  stage?: ProxyProbeStage;
  proxyReachable?: boolean;
  targetUrl?: string;
}

async function checkHttp2AlpnViaProxy(
  proxyUrl: string,
  targetUrl: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<boolean | undefined> {
  if (!targetUrl.startsWith('https://')) return undefined;
  let parsed: URL;
  try { parsed = new URL(targetUrl); } catch { return undefined; }
  const port = parsed.port ? Number(parsed.port) : 443;
  let sock: net.Socket | null = null;
  try {
    sock = await openProxiedSocket(proxyUrl, parsed.hostname, port, { timeoutMs: Math.min(2800, timeoutMs), signal });
    return await new Promise<boolean>((resolve) => {
      let done = false;
      const cleanHost = parsed.hostname.replace(/^\[|\]$/g, '');
      const isIp = net.isIP(cleanHost) !== 0;
      const tlsSock = tls.connect({
        socket: sock!,
        ...(isIp
          ? { checkServerIdentity: (_h, cert) => tls.checkServerIdentity(cleanHost, cert) }
          : { servername: cleanHost }),
        ALPNProtocols: ['h2'],
      });
      const finish = (ok: boolean) => {
        if (done) return;
        done = true; clearTimeout(timer); tlsSock.destroy(); sock?.destroy(); resolve(ok);
      };
      const timer = setTimeout(() => finish(false), Math.min(3200, timeoutMs));
      timer.unref?.();
      tlsSock.once('secureConnect', () => finish(tlsSock.alpnProtocol === 'h2'));
      tlsSock.once('error', () => finish(false));
      sock?.once('error', () => finish(false));
    });
  } catch {
    sock?.destroy();
    return false;
  }
}

const DEFAULT_PROBE_TARGETS = [
  'https://daily-cloudcode-pa.googleapis.com/',
  'https://clients3.google.com/generate_204',
] as const;

function checkTcpPortReachable(host: string, port: number, timeoutMs: number, signal?: AbortSignal): Promise<{ ok: boolean; code?: string; message?: string }> {
  return new Promise((resolve) => {
    if (signal?.aborted) { resolve({ ok: false, code: 'ABORTED', message: 'Probe aborted' }); return; }
    let done = false;
    const sock = net.connect({ host, port });
    const finish = (res: { ok: boolean; code?: string; message?: string }) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      sock.destroy();
      resolve(res);
    };
    const onAbort = () => finish({ ok: false, code: 'ABORTED', message: 'Probe aborted' });
    const timer = setTimeout(() => finish({ ok: false, code: 'PROXY_TIMEOUT', message: `Proxy ${host}:${port} did not respond within ${timeoutMs}ms` }), timeoutMs);
    timer.unref?.();
    signal?.addEventListener('abort', onAbort, { once: true });
    sock.once('connect', () => finish({ ok: true }));
    sock.once('error', (err: NodeJS.ErrnoException) => finish({
      ok: false,
      code: err.code === 'ECONNREFUSED' ? 'PROXY_UNREACHABLE' : err.code || 'PROXY_CONNECT_ERROR',
      message: err.code === 'ECONNREFUSED' ? `Proxy port ${host}:${port} refused connection (is your proxy client running?)` : err.message,
    }));
  });
}

function classifyProbeError(err: unknown): { code: string; stage: ProxyProbeStage; message: string } {
  const e = err as { code?: string; status?: number; message?: string };
  const msg = e?.message ?? String(err);
  if (e?.status === 407 || e?.code === 'SOCKS5_AUTH_FAILED' || e?.code === 'SOCKS5_NO_METHOD' || /407|auth/i.test(msg)) {
    return { code: 'PROXY_AUTH_REQUIRED', stage: 'auth', message: 'Proxy authentication required or credentials rejected (407/SOCKS5 auth)' };
  }
  if (e?.code === 'ECONNREFUSED' || e?.code === 'EHOSTUNREACH' || e?.code === 'ENETUNREACH') {
    return { code: 'PROXY_UNREACHABLE', stage: 'connect', message: `Cannot reach proxy server (${e.code})` };
  }
  if (e?.code === 'PROXY_CONNECT_FAILED' || e?.code === 'SOCKS5_CONNECT_FAILED' || e?.code === 'PROXY_EOF' || e?.code === 'PROXY_BAD_RESPONSE') {
    return { code: e.code, stage: 'tunnel', message: msg };
  }
  if (e?.code === 'ABORT_ERR' || /timed out|timeout|abort/i.test(msg)) {
    return { code: 'PROXY_TIMEOUT', stage: 'target', message: msg };
  }
  if (/CERT|TLS|SSL|ALPN|EPROTO/i.test(msg)) {
    return { code: 'PROXY_TLS_ERROR', stage: 'target', message: `${msg} (try disabling HTTP/2 or checking proxy TLS settings)` };
  }
  return { code: e?.code || 'TARGET_UNREACHABLE', stage: 'target', message: msg };
}

export async function probeProxyConnectivity(
  proxyUrl: string,
  options: { verifyUrl?: string; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<ProxyProbeResult> {
  const displayUrl = maskProxyUrl(proxyUrl);
  const start = performance.now();
  const timeoutMs = Math.max(800, options.timeoutMs ?? 6000);

  let endpoint;
  try {
    endpoint = parseProxyEndpoint(proxyUrl);
  } catch (err) {
    return {
      ok: false, latencyMs: Math.round(performance.now() - start), displayUrl,
      code: 'INVALID_PROXY_URL', stage: 'config', proxyReachable: false,
      error: err instanceof Error ? err.message : 'Invalid proxy URL',
    };
  }

  // Stage 1: verify proxy TCP listener is reachable before blaming upstream targets
  const tcp = await checkTcpPortReachable(endpoint.host, endpoint.port, Math.min(2500, timeoutMs), options.signal);
  if (!tcp.ok) {
    return {
      ok: false, latencyMs: Math.round(performance.now() - start), displayUrl,
      code: tcp.code, stage: 'connect', proxyReachable: false, error: tcp.message,
    };
  }

  // Stage 2: verify full proxy tunnel + upstream HTTPS reachability (with fallback target when default is used)
  if (options.verifyUrl) {
    let parsedTarget: URL;
    try { parsedTarget = new URL(options.verifyUrl); } catch {
      return { ok: false, latencyMs: Math.round(performance.now() - start), displayUrl, code: 'INVALID_TARGET_URL', stage: 'config', proxyReachable: true, error: 'Invalid probe target URL' };
    }
    if ((parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') || isLocalOrPrivateHost(parsedTarget.hostname)) {
      return { ok: false, latencyMs: Math.round(performance.now() - start), displayUrl, code: 'INVALID_TARGET_URL', stage: 'config', proxyReachable: true, error: 'Probe target must be a public http(s):// URL' };
    }
    if (net.isIP(parsedTarget.hostname.replace(/^\[|\]$/g, '')) === 0) {
      try {
        const recs = await dns.lookup(parsedTarget.hostname, { all: true, verbatim: true });
        if (recs.some((r) => isLocalOrPrivateHost(r.address))) {
          return { ok: false, latencyMs: Math.round(performance.now() - start), displayUrl, code: 'INVALID_TARGET_URL', stage: 'config', proxyReachable: true, error: 'Probe target resolves to a local or private IP' };
        }
      } catch { /* proxy may resolve public host remotely */ }
    }
  }
  const targets = options.verifyUrl ? [options.verifyUrl] : [...DEFAULT_PROBE_TARGETS];
  const fetcher = createProxyFetcher({ proxyUrl, bypass: '' });
  let lastFail: ProxyProbeResult | null = null;
  try {
    for (let i = 0; i < targets.length; i++) {
      const targetUrl = targets[i]!;
      const remaining = Math.max(1000, timeoutMs - Math.round(performance.now() - start));
      try {
        const res = await fetcher(targetUrl, { method: 'HEAD', bypass: '', timeoutMs: remaining, signal: options.signal });
        const latencyMs = Math.round(performance.now() - start);
        if (res.status === 407) {
          return {
            ok: false, latencyMs, status: 407, displayUrl, targetUrl, proxyReachable: true,
            code: 'PROXY_AUTH_REQUIRED', stage: 'auth', error: 'Proxy authentication required (HTTP 407)',
          };
        }
        if (res.status > 0 && res.status < 500) {
          const http2Supported = await checkHttp2AlpnViaProxy(proxyUrl, targetUrl, Math.min(3200, timeoutMs), options.signal);
          const warning = http2Supported === false
            ? 'HTTP/2 TLS handshake failed through this proxy — turn HTTP/2 Off (HTTP/1.1) for reliable Non-TUN AI streaming.'
            : undefined;
          return {
            ok: true, latencyMs, status: res.status, displayUrl, targetUrl, proxyReachable: true, stage: 'target',
            ...(http2Supported !== undefined ? { http2Supported } : {}),
            ...(warning ? { warning } : {}),
          };
        }
        lastFail = {
          ok: false, latencyMs, status: res.status, displayUrl, targetUrl, proxyReachable: true,
          code: 'TARGET_HTTP_ERROR', stage: 'target', error: `Upstream returned HTTP ${res.status}`,
        };
      } catch (err) {
        const classified = classifyProbeError(err);
        lastFail = {
          ok: false, latencyMs: Math.round(performance.now() - start), displayUrl, targetUrl,
          proxyReachable: classified.stage !== 'connect',
          code: classified.code, stage: classified.stage, error: classified.message,
        };
        if (classified.stage === 'auth' || classified.stage === 'connect') break;
      }
    }
    return lastFail ?? {
      ok: false, latencyMs: Math.round(performance.now() - start), displayUrl,
      proxyReachable: true, code: 'TARGET_UNREACHABLE', stage: 'target', error: 'Proxy probe failed',
    };
  } finally {
    fetcher.destroy();
  }
}
