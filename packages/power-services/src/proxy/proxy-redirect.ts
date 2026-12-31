import dns from 'node:dns/promises';
import type http from 'node:http';
import net from 'node:net';
import { createCodedError, createScopedSignal } from '../shared/security.js';
import { parseIpv6Bytes } from './protocol-codecs.js';
import { DEFAULT_PROXY_BYPASS, normalizeProxyBypass, normalizeProxyUrl, shouldBypassProxy } from './proxy-url.js';

export const DEFAULT_MAX_RESPONSE_BYTES = 32 * 1024 * 1024;
export const HARD_MAX_RESPONSE_BYTES = 64 * 1024 * 1024;
export const MAX_PROXY_REDIRECT_HOPS = 5;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const SENSITIVE_REDIRECT_HEADER_RE = /^(?:authorization|cookie|proxy-authorization|x-auth(?:[-_].+)?)$|(?:^|[-_])(?:api[-_]?key|access[-_]?key|secret[-_]?key|subscription[-_]?key|functions[-_]?key|token|secret|passwd|password|credential|session[-_]?id)(?:$|[-_])/i;
const BODY_HEADERS = new Set(['content-length', 'content-type', 'content-encoding', 'content-language', 'content-location', 'transfer-encoding']);

export type ProxyHeadersInput = Record<string, string> | Headers | Array<[string, string]>;

export interface ProxyFetchOptions {
  method?: string; headers?: ProxyHeadersInput; body?: string | Uint8Array | null;
  timeoutMs?: number; signal?: AbortSignal; proxyUrl?: string; bypass?: string;
  maxResponseBytes?: number; maxRedirects?: number; redirect?: 'follow' | 'manual' | 'error';
}
export type ProxyRequestInit = RequestInit & { timeoutMs?: number; maxResponseBytes?: number; maxRedirects?: number };
export interface ProxyFetchResponse {
  ok: boolean; status: number; statusText: string; headers: Headers; url: string;
  body: ReadableStream<Uint8Array> | null;
  text(): Promise<string>; json<T = unknown>(): Promise<T>; arrayBuffer(): Promise<ArrayBuffer>;
}

export function resolveMaxResponseBytes(requested?: number): number {
  if (typeof requested !== 'number' || !Number.isFinite(requested) || requested <= 0) return DEFAULT_MAX_RESPONSE_BYTES;
  return Math.min(Math.floor(requested), HARD_MAX_RESPONSE_BYTES);
}

export function resolveMaxRedirects(requested?: number): number {
  if (typeof requested !== 'number' || !Number.isFinite(requested) || requested < 0) return MAX_PROXY_REDIRECT_HOPS;
  return Math.min(Math.floor(requested), MAX_PROXY_REDIRECT_HOPS);
}

export function normalizeProxyHeaders(input?: ProxyHeadersInput): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input) return out;
  if (input instanceof Headers) { input.forEach((value, key) => { out[key] = value; }); return out; }
  if (Array.isArray(input)) { for (const [key, value] of input) out[key] = value; return out; }
  for (const [key, value] of Object.entries(input)) { if (value !== undefined) out[key] = value; }
  return out;
}

export function isRedirectStatus(status: number): boolean { return REDIRECT_STATUSES.has(status); }

export function readLocationHeader(headers: http.IncomingHttpHeaders | Headers): string {
  if (headers instanceof Headers) return (headers.get('location') ?? '').trim();
  const raw = headers.location;
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return typeof raw === 'string' ? raw.trim() : '';
}

function isPrivateIpv4Bytes(a: number, b: number, _c: number, _d: number): boolean {
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}

function isPrivateIpv4Host(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  return isPrivateIpv4Bytes(parts[0]!, parts[1]!, parts[2]!, parts[3]!);
}

function isPrivateIpv6Bytes(buf: Buffer): boolean {
  const allZero12 = buf.subarray(0, 12).every((b) => b === 0);
  if (allZero12) {
    // :: (unspecified), ::1 (loopback), or IPv4-compatible ::a.b.c.d
    if (buf[12] === 0 && buf[13] === 0 && buf[14] === 0 && (buf[15] === 0 || buf[15] === 1)) return true;
    return isPrivateIpv4Bytes(buf[12]!, buf[13]!, buf[14]!, buf[15]!);
  }
  const isMapped = buf.subarray(0, 10).every((b) => b === 0) && buf[10] === 0xff && buf[11] === 0xff;
  if (isMapped) return isPrivateIpv4Bytes(buf[12]!, buf[13]!, buf[14]!, buf[15]!);
  const isSiit = buf.subarray(0, 8).every((b) => b === 0) && buf[8] === 0xff && buf[9] === 0xff && buf[10] === 0 && buf[11] === 0;
  if (isSiit) return isPrivateIpv4Bytes(buf[12]!, buf[13]!, buf[14]!, buf[15]!);
  const b0 = buf[0]!, b1 = buf[1]!, b2 = buf[2]!, b3 = buf[3]!;
  if ((b0 & 0xfe) === 0xfc) return true; // fc00::/7 ULA
  if (b0 === 0xfe && (b1 & 0xc0) === 0x80) return true; // fe80::/10 link-local
  if (b0 === 0xff) return true; // ff00::/8 multicast
  if (b0 === 0x01 && b1 === 0x00 && buf.subarray(2, 8).every((b) => b === 0)) return true; // 100::/64 discard
  if (b0 === 0x00 && b1 === 0x64 && b2 === 0xff && b3 === 0x9b) return true; // 64:ff9b::/96 & 64:ff9b:1::/48 NAT64
  if (b0 === 0x20 && b1 === 0x02) return true; // 2002::/16 6to4
  if (b0 === 0x20 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00) return true; // 2001:0000::/32 Teredo
  if (b0 === 0x20 && b1 === 0x01 && b2 === 0x0d && b3 === 0xb8) return true; // 2001:db8::/32 documentation
  return false;
}

export function isLocalOrPrivateHost(rawHost: string): boolean {
  const host = rawHost.trim().replace(/^\[|\]$/g, '').split('%')[0]!.replace(/\.+$/, '').toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) return true;
  const fam = net.isIP(host);
  if (fam === 4) return isPrivateIpv4Host(host);
  if (fam === 6) { const bytes = parseIpv6Bytes(host); return bytes ? isPrivateIpv6Bytes(bytes) : true; }
  return false;
}

async function assertResolvedRedirectPublic(currentUrl: URL, nextUrl: URL, signal?: AbortSignal): Promise<void> {
  if (isLocalOrPrivateHost(currentUrl.hostname)) return;
  const cleanHost = nextUrl.hostname.trim().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!cleanHost || net.isIP(cleanHost) !== 0) return;
  let records: Array<{ address: string }>;
  try {
    const lookup = dns.lookup(cleanHost, { all: true, verbatim: true });
    if (!signal) records = await lookup;
    else {
      let onAbort: (() => void) | undefined;
      const err = () => signal.reason ?? createCodedError('PROXY_TIMEOUT', 'DNS lookup timed out');
      try {
        records = await Promise.race([
          lookup,
          new Promise<never>((_, rej) => {
            if (signal.aborted) return rej(err());
            onAbort = () => rej(err());
            signal.addEventListener('abort', onAbort, { once: true });
          }),
        ]);
      } finally { if (onAbort) signal.removeEventListener('abort', onAbort); }
    }
  } catch (err) { if (signal?.aborted) throw err; return; }
  for (const rec of records) {
    if (isLocalOrPrivateHost(rec.address)) throw createCodedError('PROXY_REDIRECT_PRIVATE_TARGET', `Blocked redirect host resolving to private IP: ${cleanHost}`);
  }
}

export function prepareRedirectRequest(params: {
  status: number; location: string; currentUrl: URL; method: string;
  headers: Record<string, string>; body?: string | Uint8Array | null;
}): { nextUrl: URL; method: string; headers: Record<string, string>; body: string | Uint8Array | null | undefined } {
  let nextUrl: URL;
  try { nextUrl = new URL(params.location, params.currentUrl); } catch {
    throw createCodedError('PROXY_INVALID_REDIRECT', `Invalid redirect location: ${params.location}`);
  }
  if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') throw createCodedError('PROXY_REDIRECT_PROTOCOL', `Unsupported redirect protocol: ${nextUrl.protocol}`);
  if (params.currentUrl.protocol === 'https:' && nextUrl.protocol === 'http:') throw createCodedError('PROXY_REDIRECT_DOWNGRADE', `Blocked HTTPS-to-HTTP redirect to ${nextUrl.origin}`);
  if (!isLocalOrPrivateHost(params.currentUrl.hostname) && isLocalOrPrivateHost(nextUrl.hostname)) throw createCodedError('PROXY_REDIRECT_PRIVATE_TARGET', `Blocked redirect to local/private host: ${nextUrl.hostname}`);
  const crossOrigin = nextUrl.origin !== params.currentUrl.origin;
  const upperMethod = params.method.toUpperCase();
  const convertToGet =
    (params.status === 303 && upperMethod !== 'GET' && upperMethod !== 'HEAD') ||
    ((params.status === 301 || params.status === 302) && upperMethod === 'POST');
  const nextHeaders: Record<string, string> = {};
  for (const [key, value] of Object.entries(params.headers)) {
    const lower = key.toLowerCase();
    if (lower === 'host') continue;
    if (crossOrigin && SENSITIVE_REDIRECT_HEADER_RE.test(lower)) continue;
    if (convertToGet && BODY_HEADERS.has(lower)) continue;
    nextHeaders[key] = value;
  }
  return { nextUrl, method: convertToGet ? 'GET' : upperMethod, headers: nextHeaders, body: convertToGet ? undefined : params.body };
}

function bodyTooLargeError(maxBytes: number): Error { return createCodedError('PROXY_BODY_TOO_LARGE', `Proxied response exceeded ${maxBytes} byte limit`); }

export function wrapIncomingMessage(
  res: http.IncomingMessage, onDone: () => void, finalUrl: string, maxBytes: number, signal?: AbortSignal,
): ProxyFetchResponse {
  const headers = new Headers();
  for (const [k, v] of Object.entries(res.headers)) {
    if (Array.isArray(v)) headers.set(k, v.join(', '));
    else if (v !== undefined) headers.set(k, v);
  }
  let finished = false, sawEnd = Boolean(res.readableEnded && res.complete !== false);
  const done = () => { if (!finished) { finished = true; onDone(); } };
  let streamErr: Error | null = null;
  const onPassiveErr = (err: Error) => { streamErr = err; done(); };
  res.on('error', onPassiveErr);
  res.once('end', () => { sawEnd = true; done(); });
  res.once('close', done);
  let chunks: Promise<Buffer> | null = null;
  let webBody: ReadableStream<Uint8Array> | null = null;

  const abortErr = () => (signal?.reason instanceof Error ? signal.reason : createCodedError('ABORT_ERR', 'Proxied request aborted'));
  const prematureErr = () => createCodedError('PROXY_PREMATURE_CLOSE', 'Proxied response stream closed prematurely');
  const readAll = (): Promise<Buffer> => {
    if (chunks) return chunks;
    if (streamErr) return Promise.reject(streamErr);
    if (signal?.aborted) return Promise.reject(abortErr());
    if (sawEnd) return Promise.resolve(Buffer.alloc(0));
    if (res.destroyed || res.readableEnded) return Promise.reject(prematureErr());
    chunks = new Promise<Buffer>((resolve, reject) => {
      const list: Buffer[] = [];
      let total = 0, settled = false;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        res.off('data', onData); res.off('end', onEnd); res.off('error', onErr); res.off('close', onClose);
        if (err) reject(err); else resolve(Buffer.concat(list));
      };
      const onData = (c: Buffer) => { total += c.length; if (total > maxBytes) { res.destroy(); finish(bodyTooLargeError(maxBytes)); return; } list.push(c); };
      const onEnd = () => { sawEnd = true; finish(); }; const onErr = (e: Error) => finish(e);
      const onClose = () => finish(sawEnd ? undefined : (streamErr ?? (signal?.aborted ? abortErr() : prematureErr())));
      res.on('data', onData); res.once('end', onEnd); res.once('error', onErr); res.once('close', onClose);
    });
    return chunks;
  };
  const status = res.statusCode ?? 0;
  return {
    ok: status >= 200 && status < 300, status, statusText: res.statusMessage ?? '', headers, url: finalUrl,
    get body(): ReadableStream<Uint8Array> | null {
      if (!webBody) {
        let streamedBytes = 0, closed = false;
        webBody = new ReadableStream<Uint8Array>({
          start(controller) {
            const endStream = (err?: Error) => { if (closed) return; closed = true; done(); if (err) controller.error(err); else controller.close(); };
            if (streamErr) { endStream(streamErr); return; }
            if (signal?.aborted) { endStream(abortErr()); return; }
            if (sawEnd) { endStream(); return; }
            if (res.destroyed || res.readableEnded) { endStream(prematureErr()); return; }
            res.on('data', (chunk: Buffer) => {
              if (closed) return;
              streamedBytes += chunk.length;
              if (streamedBytes > maxBytes) { res.destroy(); endStream(bodyTooLargeError(maxBytes)); return; }
              controller.enqueue(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
            });
            res.once('end', () => { sawEnd = true; endStream(); });
            res.once('error', (err) => endStream(err));
            res.once('close', () => endStream(sawEnd ? undefined : (streamErr ?? (signal?.aborted ? abortErr() : prematureErr()))));
          },
          cancel() { closed = true; res.destroy(); done(); },
        });
      }
      return webBody;
    },
    async text() { return (await readAll()).toString('utf8'); },
    async json<T = unknown>() { return JSON.parse((await readAll()).toString('utf8')) as T; },
    async arrayBuffer() { const b = await readAll(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; },
  };
}

export function wrapDirectResponse(
  res: Response, onDone: () => void, method: string, maxBytes: number, fallbackUrl: string,
): ProxyFetchResponse {
  const finalUrl = res.url || fallbackUrl;
  if (!res.body || method === 'HEAD' || res.status === 204 || res.status === 304) {
    onDone();
    return {
      ok: res.ok, status: res.status, statusText: res.statusText, headers: res.headers, url: finalUrl, body: null,
      text: () => res.text(), json: <T = unknown>() => res.json() as Promise<T>, arrayBuffer: () => res.arrayBuffer(),
    };
  }
  let finished = false, wrappedBody: ReadableStream<Uint8Array> | null = null, readPromise: Promise<Buffer> | null = null;
  const finish = () => { if (!finished) { finished = true; onDone(); } };
  const readBounded = (): Promise<Buffer> => {
    if (readPromise) return readPromise;
    const reader = res.body!.getReader();
    readPromise = (async () => {
      const parts: Buffer[] = []; let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxBytes) { await reader.cancel().catch(() => {}); throw bodyTooLargeError(maxBytes); }
          parts.push(Buffer.from(value));
        }
        return Buffer.concat(parts);
      } finally { finish(); }
    })();
    return readPromise;
  };
  return {
    ok: res.ok, status: res.status, statusText: res.statusText, headers: res.headers, url: finalUrl,
    get body() {
      if (!wrappedBody) {
        const reader = res.body!.getReader(); let streamedBytes = 0;
        wrappedBody = new ReadableStream<Uint8Array>({
          async pull(c) {
            try {
              const r = await reader.read();
              if (r.done) { finish(); c.close(); return; }
              streamedBytes += r.value.byteLength;
              if (streamedBytes > maxBytes) { await reader.cancel().catch(() => {}); finish(); c.error(bodyTooLargeError(maxBytes)); return; }
              c.enqueue(r.value);
            } catch (e) { finish(); c.error(e); }
          },
          cancel(r) { finish(); return reader.cancel(r); },
        });
      }
      return wrappedBody;
    },
    async text() { return (await readBounded()).toString('utf8'); },
    async json<T = unknown>() { return JSON.parse((await readBounded()).toString('utf8')) as T; },
    async arrayBuffer() { const b = await readBounded(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; },
  };
}

export type ProxiedHopSender = (
  target: URL, activeProxy: string, method: string, headers: Record<string, string>,
  body: string | Uint8Array | null | undefined, timeoutMs: number, signal: AbortSignal,
) => Promise<http.IncomingMessage>;

export async function runProxyFetchWithRedirects(params: {
  url: string; opts: ProxyFetchOptions; defaultProxy: string; defaultBypass: string; sendProxiedHop: ProxiedHopSender;
}): Promise<ProxyFetchResponse> {
  const { opts } = params;
  let currentUrl = new URL(params.url);
  const activeProxy = opts.proxyUrl !== undefined ? (normalizeProxyUrl(opts.proxyUrl) || '') : params.defaultProxy;
  const bypass = opts.bypass !== undefined ? (normalizeProxyBypass(opts.bypass) || DEFAULT_PROXY_BYPASS) : params.defaultBypass;
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const maxBytes = resolveMaxResponseBytes(opts.maxResponseBytes);
  const maxRedirects = resolveMaxRedirects(opts.maxRedirects);
  const redirectMode = opts.redirect ?? 'follow';
  let method = (opts.method ?? 'GET').toUpperCase();
  let headers = normalizeProxyHeaders(opts.headers);
  let body: string | Uint8Array | null | undefined = opts.body;
  const scoped = createScopedSignal(opts.signal, timeoutMs, 'HTTP request timed out');
  try {
    for (let hop = 0; ; hop += 1) {
      if (!activeProxy || shouldBypassProxy(currentUrl.hostname, bypass)) {
        const forceManual = redirectMode !== 'manual';
        const directRes = await fetch(currentUrl.href, {
          method, headers, signal: scoped.signal,
          redirect: forceManual || hop > 0 ? 'manual' : redirectMode,
          body: body ? (typeof body === 'string' ? body : Buffer.from(body)) : undefined,
        });
        const status = directRes.status;
        const location = isRedirectStatus(status) ? readLocationHeader(directRes.headers) : '';
        if ((forceManual || hop > 0) && location && redirectMode !== 'manual') {
          await directRes.body?.cancel().catch(() => {});
          if (redirectMode === 'error') throw createCodedError('PROXY_REDIRECT_DISALLOWED', `Redirect disallowed (HTTP ${status})`);
          if (hop >= maxRedirects) throw createCodedError('PROXY_TOO_MANY_REDIRECTS', `Proxied request exceeded ${maxRedirects} redirects`);
          const next = prepareRedirectRequest({ status, location, currentUrl, method, headers, body });
          await assertResolvedRedirectPublic(currentUrl, next.nextUrl, scoped.signal);
          currentUrl = next.nextUrl; method = next.method; headers = next.headers; body = next.body;
          continue;
        }
        return wrapDirectResponse(directRes, scoped.cleanup, method, maxBytes, currentUrl.href);
      }
      const res = await params.sendProxiedHop(currentUrl, activeProxy, method, headers, body, timeoutMs, scoped.signal);
      const status = res.statusCode ?? 0;
      const location = isRedirectStatus(status) ? readLocationHeader(res.headers) : '';
      if (!location || redirectMode === 'manual') return wrapIncomingMessage(res, scoped.cleanup, currentUrl.href, maxBytes, scoped.signal);
      res.destroy();
      if (redirectMode === 'error') throw createCodedError('PROXY_REDIRECT_DISALLOWED', `Redirect disallowed (HTTP ${status})`);
      if (hop >= maxRedirects) throw createCodedError('PROXY_TOO_MANY_REDIRECTS', `Proxied request exceeded ${maxRedirects} redirects`);
      const next = prepareRedirectRequest({ status, location, currentUrl, method, headers, body });
      await assertResolvedRedirectPublic(currentUrl, next.nextUrl, scoped.signal);
      currentUrl = next.nextUrl; method = next.method; headers = next.headers; body = next.body;
    }
  } catch (err) {
    scoped.cleanup();
    throw err;
  }
}
