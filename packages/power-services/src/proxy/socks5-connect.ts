import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { Duplex } from 'node:stream';
import tls from 'node:tls';
import { createAbortError, createCodedError, createScopedSignal } from '../shared/security.js';
import {
  buildHttpConnectRequest, buildSocks5AuthPacket, buildSocks5ConnectPacket, buildSocks5Greeting,
  parseHttpConnectResponse, parseProxyEndpoint, parseSocks5Reply, SOCKS5_VERSION,
} from './protocol-codecs.js';
import {
  DEFAULT_MAX_RESPONSE_BYTES,
  HARD_MAX_RESPONSE_BYTES,
  MAX_PROXY_REDIRECT_HOPS,
  prepareRedirectRequest,
  resolveMaxResponseBytes,
  runProxyFetchWithRedirects,
  type ProxyFetchOptions,
  type ProxyFetchResponse,
  type ProxyHeadersInput,
  type ProxyRequestInit,
} from './proxy-redirect.js';
import { DEFAULT_PROXY_BYPASS, normalizeProxyBypass, normalizeProxyUrl } from './proxy-url.js';

export * from './protocol-codecs.js';
export {
  DEFAULT_MAX_RESPONSE_BYTES,
  HARD_MAX_RESPONSE_BYTES,
  MAX_PROXY_REDIRECT_HOPS,
  prepareRedirectRequest,
  resolveMaxResponseBytes,
  type ProxyFetchOptions,
  type ProxyFetchResponse,
  type ProxyHeadersInput,
  type ProxyRequestInit,
};
export { probeProxyConnectivity, type ProxyProbeResult, type ProxyProbeStage } from './proxy-probe.js';

const MAX_PROXY_AGENTS = 16;

function readSocketUntil<T>(
  socket: net.Socket,
  parser: (buf: Buffer) => { value: T; consumed: number } | null,
  signal: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let acc: Buffer = Buffer.alloc(0);
    const cleanup = () => {
      signal.removeEventListener('abort', onAbort);
      socket.off('error', onError);
      socket.off('close', onClose);
      socket.off('readable', onReadable);
    };
    const onAbort = () => { cleanup(); socket.destroy(); reject(createAbortError(signal.reason)); };
    const onError = (err: Error) => { cleanup(); reject(err); };
    const onClose = () => { cleanup(); reject(createCodedError('PROXY_EOF', 'Proxy closed connection during handshake')); };
    const onReadable = () => {
      let chunk: Buffer | null;
      while ((chunk = socket.read() as Buffer | null) !== null) {
        acc = acc.length ? Buffer.concat([acc, chunk]) : Buffer.from(chunk);
        if (acc.length > 65536) { cleanup(); socket.destroy(); reject(createCodedError('PROXY_HEADER_TOO_LARGE', 'Proxy handshake exceeded 64 KiB')); return; }
        try {
          const parsed = parser(acc);
          if (parsed !== null) {
            cleanup();
            if (acc.length > parsed.consumed) socket.unshift(Buffer.from(acc.subarray(parsed.consumed)));
            resolve(parsed.value);
            return;
          }
        } catch (err) { cleanup(); socket.destroy(); reject(err); return; }
      }
    };
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort, { once: true });
    socket.on('error', onError);
    socket.on('close', onClose);
    socket.on('readable', onReadable);
    onReadable();
  });
}

export async function openProxiedSocket(
  proxyUrl: string,
  targetHost: string,
  targetPort: number,
  options: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<net.Socket> {
  const endpoint = parseProxyEndpoint(proxyUrl);
  const scoped = createScopedSignal(options.signal, options.timeoutMs ?? 15_000, 'Proxy tunnel timed out');
  try {
    const rawSocket = await new Promise<net.Socket>((resolve, reject) => {
      const sock = endpoint.protocol === 'https:'
        ? tls.connect({
            host: endpoint.host,
            port: endpoint.port,
            ...(net.isIP(endpoint.host) === 0 ? { servername: endpoint.host } : {}),
          })
        : net.connect({ host: endpoint.host, port: endpoint.port });
      const onAbort = () => { sock.destroy(); reject(createAbortError(scoped.signal.reason)); };
      if (scoped.signal.aborted) return onAbort();
      scoped.signal.addEventListener('abort', onAbort, { once: true });
      sock.once('error', (err) => { scoped.signal.removeEventListener('abort', onAbort); reject(err); });
      sock.once(endpoint.protocol === 'https:' ? 'secureConnect' : 'connect', () => {
        scoped.signal.removeEventListener('abort', onAbort);
        sock.setNoDelay(true);
        resolve(sock);
      });
    });

    if (endpoint.protocol === 'socks5:' || endpoint.protocol === 'socks5h:') {
      const hasAuth = Boolean(endpoint.username || endpoint.password);
      rawSocket.write(buildSocks5Greeting(hasAuth));
      const methodSel = await readSocketUntil(rawSocket, (b) => (b.length >= 2 ? { value: { ver: b[0]!, method: b[1]! }, consumed: 2 } : null), scoped.signal);
      const allowedMethod = hasAuth ? (methodSel.method === 0x00 || methodSel.method === 0x02) : methodSel.method === 0x00;
      if (methodSel.ver !== SOCKS5_VERSION || !allowedMethod) {
        rawSocket.destroy();
        throw createCodedError('SOCKS5_NO_METHOD', 'SOCKS5 proxy rejected auth methods');
      }
      if (methodSel.method === 0x02) {
        rawSocket.write(buildSocks5AuthPacket(endpoint.username, endpoint.password));
        const authReply = await readSocketUntil(rawSocket, (b) => (b.length >= 2 ? { value: { status: b[1]! }, consumed: 2 } : null), scoped.signal);
        if (authReply.status !== 0x00) {
          rawSocket.destroy();
          throw createCodedError('SOCKS5_AUTH_FAILED', 'SOCKS5 authentication failed');
        }
      }
      rawSocket.write(buildSocks5ConnectPacket(targetHost, targetPort));
      const reply = await readSocketUntil(rawSocket, (b) => { const r = parseSocks5Reply(b); return r ? { value: r, consumed: r.headerBytes } : null; }, scoped.signal);
      if (reply.version !== SOCKS5_VERSION || reply.rep !== 0x00) {
        rawSocket.destroy();
        throw createCodedError('SOCKS5_CONNECT_FAILED', `SOCKS5 CONNECT failed (0x${reply.rep.toString(16)})`);
      }
      return rawSocket;
    }

    rawSocket.write(buildHttpConnectRequest(targetHost, targetPort, endpoint.username, endpoint.password));
    const resp = await readSocketUntil(rawSocket, (b) => { const r = parseHttpConnectResponse(b); return r ? { value: r, consumed: r.headerEndOffset } : null; }, scoped.signal);
    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      rawSocket.destroy();
      throw createCodedError('PROXY_CONNECT_FAILED', `HTTP CONNECT rejected (${resp.statusCode})`, { status: resp.statusCode });
    }
    return rawSocket;
  } finally {
    scoped.cleanup();
  }
}

export interface ProxyFetcherDefaults {
  proxyUrl?: string; bypass?: string; getProxyUrl?: () => string | undefined;
  getBypass?: () => string | undefined; maxSockets?: number;
}
export interface DynamicProxyFetcher {
  (url: string, opts?: ProxyFetchOptions): Promise<ProxyFetchResponse>;
  getProxyUrl(): string; setProxyUrl(url?: string): string;
  getBypass(): string; setBypass(bypass?: string): string; destroy(): void;
}

export function createProxyFetcher(defaults: ProxyFetcherDefaults = {}): DynamicProxyFetcher {
  const agents = new Map<string, https.Agent>();
  let overrideProxyUrl: string | undefined = defaults.proxyUrl !== undefined ? (normalizeProxyUrl(defaults.proxyUrl) || '') : undefined;
  let overrideBypass: string | undefined = defaults.bypass !== undefined ? (defaults.bypass.trim() === '' ? '' : (normalizeProxyBypass(defaults.bypass) || DEFAULT_PROXY_BYPASS)) : undefined;

  function resolveActiveProxy(): string {
    const raw = overrideProxyUrl !== undefined ? overrideProxyUrl : (defaults.getProxyUrl?.() ?? '');
    return normalizeProxyUrl(raw) || '';
  }

  function resolveActiveBypass(): string {
    if (overrideBypass !== undefined) return overrideBypass;
    const raw = defaults.getBypass?.() ?? DEFAULT_PROXY_BYPASS;
    return normalizeProxyBypass(raw) || DEFAULT_PROXY_BYPASS;
  }

  function getAgent(proxyUrl: string): https.Agent {
    const existing = agents.get(proxyUrl);
    if (existing) return existing;

    class ProxiedHttpsAgent extends https.Agent {
      override createConnection(
        options: https.RequestOptions,
        callback?: (err: Error | null, stream: Duplex) => void,
      ): Duplex | null {
        const host = String(options.host || options.hostname || '');
        const port = Number(options.port || 443);
        const timeoutMs = typeof options.timeout === 'number' && options.timeout > 0 ? options.timeout : 15_000;
        openProxiedSocket(proxyUrl, host, port, { timeoutMs, signal: options.signal })
          .then((tunnel) => {
            const cleanHost = host.replace(/^\[|\]$/g, '');
            const isIp = net.isIP(cleanHost) !== 0;
            const tlsSock = tls.connect({
              socket: tunnel,
              ...(isIp
                ? { checkServerIdentity: (_h, cert) => tls.checkServerIdentity(cleanHost, cert) }
                : { servername: cleanHost }),
            });
            callback?.(null, tlsSock);
          })
          .catch((err: unknown) => callback?.(err instanceof Error ? err : new Error(String(err)), undefined as unknown as Duplex));
        return null;
      }
    }

    if (agents.size >= MAX_PROXY_AGENTS) {
      const oldest = agents.keys().next().value;
      if (oldest) { agents.get(oldest)?.destroy(); agents.delete(oldest); }
    }
    const agent = new ProxiedHttpsAgent({ keepAlive: true, maxSockets: defaults.maxSockets ?? 16 });
    agents.set(proxyUrl, agent);
    return agent;
  }

  async function sendProxiedHop(
    target: URL,
    activeProxy: string,
    method: string,
    headers: Record<string, string>,
    body: string | Uint8Array | null | undefined,
    timeoutMs: number,
    signal: AbortSignal,
  ): Promise<http.IncomingMessage> {
    if (target.protocol === 'https:') {
      const agent = getAgent(activeProxy);
      return await new Promise<http.IncomingMessage>((resolve, reject) => {
        const req = https.request(
          {
            protocol: target.protocol, hostname: target.hostname, port: target.port ? Number(target.port) : 443,
            path: `${target.pathname}${target.search}`, method, headers,
            agent, timeout: timeoutMs, signal,
          },
          resolve,
        );
        req.once('error', reject);
        if (body) req.write(body);
        req.end();
      });
    }
    // Plain HTTP targets through HTTP/HTTPS proxies use standard proxy-forward (absolute-URI)
    // instead of CONNECT :80, which many HTTP proxies (Clash/Squid/corporate) reject.
    const endpoint = parseProxyEndpoint(activeProxy);
    if (endpoint.protocol === 'http:' || endpoint.protocol === 'https:') {
      const fwdHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() !== 'host') fwdHeaders[k] = v;
      fwdHeaders.Host = target.host;
      if ((endpoint.username || endpoint.password) && !fwdHeaders['Proxy-Authorization'] && !fwdHeaders['proxy-authorization']) {
        fwdHeaders['Proxy-Authorization'] = `Basic ${Buffer.from(`${endpoint.username}:${endpoint.password}`, 'utf8').toString('base64')}`;
      }
      const reqTarget = `${target.origin}${target.pathname}${target.search}`;
      const transport = endpoint.protocol === 'https:' ? https : http;
      const proxyHost = endpoint.host.replace(/^\[|\]$/g, '');
      const proxyTlsOpts = endpoint.protocol === 'https:'
        ? (net.isIP(proxyHost) !== 0
          ? { servername: '', checkServerIdentity: (_h: string, cert: tls.PeerCertificate) => tls.checkServerIdentity(proxyHost, cert) }
          : { servername: proxyHost })
        : {};
      return await new Promise<http.IncomingMessage>((resolve, reject) => {
        const req = transport.request(
          { hostname: endpoint.host, port: endpoint.port, path: reqTarget, method, headers: fwdHeaders, signal, ...proxyTlsOpts },
          resolve,
        );
        req.once('error', reject);
        if (body) req.write(body);
        req.end();
      });
    }
    const socket = await openProxiedSocket(activeProxy, target.hostname, target.port ? Number(target.port) : 80, {
      timeoutMs, signal,
    });
    return await new Promise<http.IncomingMessage>((resolve, reject) => {
      const req = http.request(
        {
          hostname: target.hostname, port: target.port ? Number(target.port) : 80,
          path: `${target.pathname}${target.search}`, method, headers,
          createConnection: () => socket, signal,
        },
        resolve,
      );
      req.once('error', reject);
      if (body) req.write(body);
      req.end();
    });
  }

  async function proxyFetch(url: string, opts: ProxyFetchOptions = {}): Promise<ProxyFetchResponse> {
    return runProxyFetchWithRedirects({
      url,
      opts,
      defaultProxy: resolveActiveProxy(),
      defaultBypass: resolveActiveBypass(),
      sendProxiedHop,
    });
  }

  function destroy(): void {
    for (const agent of agents.values()) agent.destroy();
    agents.clear();
  }

  return Object.assign(proxyFetch, {
    getProxyUrl(): string { return resolveActiveProxy(); },
    setProxyUrl(url?: string): string {
      const normalized = url ? (normalizeProxyUrl(url) || '') : '';
      const prev = resolveActiveProxy(); overrideProxyUrl = normalized;
      if (prev && prev !== normalized) { agents.get(prev)?.destroy(); agents.delete(prev); }
      return normalized;
    },
    getBypass(): string { return resolveActiveBypass(); },
    setBypass(bypass?: string): string { return (overrideBypass = bypass ? (normalizeProxyBypass(bypass) || DEFAULT_PROXY_BYPASS) : DEFAULT_PROXY_BYPASS); },
    destroy,
  });
}
