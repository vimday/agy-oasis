import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Readable, type Duplex } from 'node:stream';
import tls from 'node:tls';
import { createAbortError, createCodedError, createScopedSignal } from '../shared/security.js';
import {
  buildHttpConnectRequest, buildSocks5AuthPacket, buildSocks5ConnectPacket, buildSocks5Greeting,
  parseHttpConnectResponse, parseProxyEndpoint, parseSocks5Reply, SOCKS5_VERSION,
} from './protocol-codecs.js';
import { DEFAULT_PROXY_BYPASS, normalizeProxyBypass, normalizeProxyUrl, shouldBypassProxy } from './proxy-url.js';

export * from './protocol-codecs.js';
export { probeProxyConnectivity, type ProxyProbeResult, type ProxyProbeStage } from './proxy-probe.js';

const MAX_RESPONSE_BYTES = 32 * 1024 * 1024;
const MAX_PROXY_AGENTS = 16;

export interface ProxyFetchOptions {
  method?: string; headers?: Record<string, string>; body?: string | Uint8Array | null;
  timeoutMs?: number; signal?: AbortSignal; proxyUrl?: string; bypass?: string;
}
export interface ProxyFetchResponse {
  ok: boolean; status: number; statusText: string; headers: Headers; url?: string; body: ReadableStream<Uint8Array> | null;
  text(): Promise<string>; json<T = unknown>(): Promise<T>; arrayBuffer(): Promise<ArrayBuffer>;
}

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
      if (methodSel.ver !== SOCKS5_VERSION || methodSel.method === 0xff) {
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

function wrapIncomingMessage(res: http.IncomingMessage, onDone: () => void): ProxyFetchResponse {
  const headers = new Headers();
  for (const [k, v] of Object.entries(res.headers)) {
    if (Array.isArray(v)) headers.set(k, v.join(', '));
    else if (v !== undefined) headers.set(k, v);
  }
  let finished = false;
  const done = () => { if (!finished) { finished = true; onDone(); } };
  let streamErr: Error | null = null;
  const onPassiveErr = (err: Error) => { streamErr = err; done(); };
  res.on('error', onPassiveErr);
  res.once('end', done);
  res.once('close', done);
  let chunks: Promise<Buffer> | null = null;
  let webBody: ReadableStream<Uint8Array> | null = null;
  const readAll = (): Promise<Buffer> => {
    if (chunks) return chunks;
    if (streamErr) return Promise.reject(streamErr);
    if (res.readableEnded) return Promise.resolve(Buffer.alloc(0));
    chunks = new Promise<Buffer>((resolve, reject) => {
      const list: Buffer[] = [];
      let total = 0;
      const onData = (c: Buffer) => {
        total += c.length;
        if (total > MAX_RESPONSE_BYTES) {
          res.off('data', onData);
          res.destroy();
          reject(createCodedError('PROXY_BODY_TOO_LARGE', 'Proxied response exceeded 32 MiB limit'));
          return;
        }
        list.push(c);
      };
      res.on('data', onData);
      res.once('end', () => resolve(Buffer.concat(list)));
      res.once('error', reject);
    });
    return chunks;
  };
  const status = res.statusCode ?? 0;
  return {
    ok: status >= 200 && status < 300, status, statusText: res.statusMessage ?? '', headers,
    get body(): ReadableStream<Uint8Array> | null {
      if (!webBody) { res.off('error', onPassiveErr); webBody = Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>; }
      return webBody;
    },
    async text() { return (await readAll()).toString('utf8'); },
    async json<T = unknown>() { return JSON.parse((await readAll()).toString('utf8')) as T; },
    async arrayBuffer() { const b = await readAll(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; },
  };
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
  let overrideBypass: string | undefined = defaults.bypass !== undefined ? (normalizeProxyBypass(defaults.bypass) || DEFAULT_PROXY_BYPASS) : undefined;

  function resolveActiveProxy(): string {
    const raw = overrideProxyUrl !== undefined ? overrideProxyUrl : (defaults.getProxyUrl?.() ?? '');
    return normalizeProxyUrl(raw) || '';
  }

  function resolveActiveBypass(): string {
    const raw = overrideBypass !== undefined ? overrideBypass : (defaults.getBypass?.() ?? DEFAULT_PROXY_BYPASS);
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
            const tlsSock = tls.connect({
              socket: tunnel,
              ...(net.isIP(host.replace(/^\[|\]$/g, '')) === 0 ? { servername: host } : {}),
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

  async function proxyFetch(url: string, opts: ProxyFetchOptions = {}): Promise<ProxyFetchResponse> {
    const target = new URL(url);
    const activeProxy = opts.proxyUrl !== undefined ? (normalizeProxyUrl(opts.proxyUrl) || '') : resolveActiveProxy();
    const bypass = opts.bypass !== undefined ? (normalizeProxyBypass(opts.bypass) || DEFAULT_PROXY_BYPASS) : resolveActiveBypass();
    const scoped = createScopedSignal(opts.signal, opts.timeoutMs ?? 30_000, 'HTTP request timed out');
    try {
      if (!activeProxy || shouldBypassProxy(target.hostname, bypass)) {
        const res = await fetch(url, {
          method: opts.method ?? 'GET', headers: opts.headers, signal: scoped.signal,
          body: opts.body ? (typeof opts.body === 'string' ? opts.body : Buffer.from(opts.body)) : undefined,
        });
        if (!res.body || opts.method === 'HEAD' || res.status === 204 || res.status === 304) { scoped.cleanup(); return res; }
        let done = false; let wrappedBody: ReadableStream<Uint8Array> | null = null;
        const finish = () => { if (!done) { done = true; scoped.cleanup(); } };
        return {
          ok: res.ok, status: res.status, statusText: res.statusText, headers: res.headers, url: res.url,
          get body() {
            if (!wrappedBody) {
              const reader = res.body!.getReader();
              wrappedBody = new ReadableStream<Uint8Array>({
                async pull(c) { try { const r = await reader.read(); if (r.done) { finish(); c.close(); } else c.enqueue(r.value); } catch (e) { finish(); c.error(e); } },
                cancel(r) { finish(); return reader.cancel(r); },
              });
            }
            return wrappedBody;
          },
          text: () => res.text().finally(finish), json: <T = unknown>() => res.json().finally(finish) as Promise<T>, arrayBuffer: () => res.arrayBuffer().finally(finish),
        };
      }
      if (target.protocol === 'https:') {
        const agent = getAgent(activeProxy);
        return await new Promise<ProxyFetchResponse>((resolve, reject) => {
          const req = https.request(
            {
              protocol: target.protocol, hostname: target.hostname, port: target.port ? Number(target.port) : 443,
              path: `${target.pathname}${target.search}`, method: opts.method ?? 'GET', headers: opts.headers,
              agent, timeout: opts.timeoutMs ?? 30_000, signal: scoped.signal,
            },
            (res) => resolve(wrapIncomingMessage(res, scoped.cleanup)),
          );
          req.once('error', reject);
          if (opts.body) req.write(opts.body);
          req.end();
        });
      }
      // Plain HTTP targets through HTTP/HTTPS proxies use standard proxy-forward (absolute-URI)
      // instead of CONNECT :80, which many HTTP proxies (Clash/Squid/corporate) reject.
      const endpoint = parseProxyEndpoint(activeProxy);
      if (endpoint.protocol === 'http:' || endpoint.protocol === 'https:') {
        const headers: Record<string, string> = { ...(opts.headers ?? {}), Host: target.host };
        if ((endpoint.username || endpoint.password) && !headers['Proxy-Authorization'] && !headers['proxy-authorization']) {
          headers['Proxy-Authorization'] = `Basic ${Buffer.from(`${endpoint.username}:${endpoint.password}`, 'utf8').toString('base64')}`;
        }
        const transport = endpoint.protocol === 'https:' ? https : http;
        return await new Promise<ProxyFetchResponse>((resolve, reject) => {
          const req = transport.request(
            { hostname: endpoint.host, port: endpoint.port, path: target.href, method: opts.method ?? 'GET', headers, signal: scoped.signal },
            (res) => resolve(wrapIncomingMessage(res, scoped.cleanup)),
          );
          req.once('error', reject);
          if (opts.body) req.write(opts.body);
          req.end();
        });
      }
      const socket = await openProxiedSocket(activeProxy, target.hostname, target.port ? Number(target.port) : 80, {
        timeoutMs: opts.timeoutMs, signal: scoped.signal,
      });
      return await new Promise<ProxyFetchResponse>((resolve, reject) => {
        const req = http.request(
          {
            hostname: target.hostname, port: target.port ? Number(target.port) : 80,
            path: `${target.pathname}${target.search}`, method: opts.method ?? 'GET', headers: opts.headers,
            createConnection: () => socket, signal: scoped.signal,
          },
          (res) => resolve(wrapIncomingMessage(res, scoped.cleanup)),
        );
        req.once('error', reject);
        if (opts.body) req.write(opts.body);
        req.end();
      });
    } catch (err) {
      scoped.cleanup();
      throw err;
    }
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
