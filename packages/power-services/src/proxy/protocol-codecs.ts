import net from 'node:net';
import { createCodedError } from '../shared/security.js';
import { normalizeProxyUrl } from './proxy-url.js';

export const SOCKS5_VERSION = 0x05;
export const SOCKS5_CMD_CONNECT = 0x01;
export const SOCKS5_ATYP_IPV4 = 0x01;
export const SOCKS5_ATYP_DOMAIN = 0x03;
export const SOCKS5_ATYP_IPV6 = 0x04;

export interface ParsedProxyEndpoint {
  protocol: 'http:' | 'https:' | 'socks5:' | 'socks5h:';
  host: string;
  port: number;
  username: string;
  password: string;
  url: string;
}

export interface Socks5Reply {
  version: number;
  rep: number;
  atyp: number;
  boundAddress: string;
  boundPort: number;
  headerBytes: number;
}

export interface HttpConnectResponse {
  statusCode: number;
  statusLine: string;
  headers: Record<string, string>;
  headerEndOffset: number;
}

export function parseProxyEndpoint(rawUrl: string): ParsedProxyEndpoint {
  const normalized = normalizeProxyUrl(rawUrl);
  if (!normalized) throw createCodedError('INVALID_PROXY_URL', 'Invalid proxy URL');
  const parsed = new URL(normalized);
  const protocol = parsed.protocol as ParsedProxyEndpoint['protocol'];
  const defaultPort = protocol === 'https:' ? 443 : protocol.startsWith('socks5') ? 1080 : 80;
  return {
    protocol,
    host: parsed.hostname.replace(/^\[|\]$/g, ''),
    port: parsed.port ? Number(parsed.port) : defaultPort,
    username: parsed.username ? decodeURIComponent(parsed.username) : '',
    password: parsed.password ? decodeURIComponent(parsed.password) : '',
    url: normalized,
  };
}

export function parseIpv6Bytes(ip: string): Buffer | null {
  const clean = ip.replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  if (net.isIP(clean) !== 6) return null;
  const sides = clean.split('::');
  if (sides.length > 2) return null;
  const parsePart = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(':');
    const groups: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i]!;
      if (tok.includes('.')) {
        if (i !== tokens.length - 1 || net.isIP(tok) !== 4) return null;
        const oct = tok.split('.').map(Number);
        groups.push(((oct[0]! << 8) | oct[1]!) & 0xffff, ((oct[2]! << 8) | oct[3]!) & 0xffff);
      } else {
        const val = Number.parseInt(tok, 16);
        if (!Number.isInteger(val) || val < 0 || val > 0xffff) return null;
        groups.push(val);
      }
    }
    return groups;
  };
  const left = parsePart(sides[0] ?? '');
  const right = sides.length === 2 ? parsePart(sides[1] ?? '') : [];
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (sides.length === 1 ? missing !== 0 : missing < 0) return null;
  const full = sides.length === 2 ? [...left, ...new Array<number>(missing).fill(0), ...right] : left;
  const out = Buffer.alloc(16);
  for (let i = 0; i < 8; i++) out.writeUInt16BE(full[i]!, i * 2);
  return out;
}

export function buildSocks5Greeting(hasAuth: boolean): Buffer {
  return hasAuth ? Buffer.from([SOCKS5_VERSION, 0x02, 0x00, 0x02]) : Buffer.from([SOCKS5_VERSION, 0x01, 0x00]);
}

export function buildSocks5AuthPacket(username: string, password: string): Buffer {
  const u = Buffer.from(username, 'utf8');
  const p = Buffer.from(password, 'utf8');
  if (u.length > 255 || p.length > 255) {
    throw createCodedError('SOCKS5_AUTH_TOO_LONG', 'SOCKS5 credentials exceed 255 bytes');
  }
  return Buffer.concat([Buffer.from([0x01, u.length]), u, Buffer.from([p.length]), p]);
}

export function buildSocks5ConnectPacket(targetHost: string, targetPort: number): Buffer {
  const clean = targetHost.replace(/^\[|\]$/g, '');
  const ipVer = net.isIP(clean);
  if (ipVer === 4) {
    const oct = clean.split('.').map((n) => Number(n) & 0xff);
    const req = Buffer.alloc(10);
    req[0] = SOCKS5_VERSION;
    req[1] = SOCKS5_CMD_CONNECT;
    req[2] = 0x00;
    req[3] = SOCKS5_ATYP_IPV4;
    for (let i = 0; i < 4; i++) req[4 + i] = oct[i]!;
    req.writeUInt16BE(targetPort, 8);
    return req;
  }
  if (ipVer === 6) {
    const addr = parseIpv6Bytes(clean);
    if (addr) {
      const req = Buffer.alloc(22);
      req[0] = SOCKS5_VERSION;
      req[1] = SOCKS5_CMD_CONNECT;
      req[2] = 0x00;
      req[3] = SOCKS5_ATYP_IPV6;
      addr.copy(req, 4);
      req.writeUInt16BE(targetPort, 20);
      return req;
    }
  }
  const domain = Buffer.from(clean, 'ascii');
  if (domain.length === 0 || domain.length > 255) {
    throw createCodedError('SOCKS5_INVALID_DOMAIN', 'Invalid SOCKS5 target domain length');
  }
  const req = Buffer.alloc(7 + domain.length);
  req[0] = SOCKS5_VERSION;
  req[1] = SOCKS5_CMD_CONNECT;
  req[2] = 0x00;
  req[3] = SOCKS5_ATYP_DOMAIN;
  req[4] = domain.length;
  domain.copy(req, 5);
  req.writeUInt16BE(targetPort, 5 + domain.length);
  return req;
}

export function parseSocks5Reply(buf: Buffer): Socks5Reply | null {
  if (buf.length < 4) return null;
  const version = buf[0]!;
  const rep = buf[1]!;
  const atyp = buf[3]!;
  let addrLen = 0;
  let addrOffset = 4;
  if (atyp === SOCKS5_ATYP_IPV4) {
    addrLen = 4;
  } else if (atyp === SOCKS5_ATYP_IPV6) {
    addrLen = 16;
  } else if (atyp === SOCKS5_ATYP_DOMAIN) {
    if (buf.length < 5) return null;
    addrLen = buf[4]!;
    addrOffset = 5;
  } else {
    throw createCodedError('SOCKS5_BAD_ATYP', `Unsupported SOCKS5 address type 0x${atyp.toString(16)}`);
  }
  const total = addrOffset + addrLen + 2;
  if (buf.length < total) return null;
  let boundAddress = '';
  if (atyp === SOCKS5_ATYP_IPV4) {
    boundAddress = `${buf[4]}.${buf[5]}.${buf[6]}.${buf[7]}`;
  } else if (atyp === SOCKS5_ATYP_IPV6) {
    const parts: string[] = [];
    for (let i = 0; i < 16; i += 2) parts.push(buf.readUInt16BE(addrOffset + i).toString(16));
    boundAddress = parts.join(':');
  } else {
    boundAddress = buf.subarray(addrOffset, addrOffset + addrLen).toString('utf8');
  }
  const boundPort = buf.readUInt16BE(addrOffset + addrLen);
  return { version, rep, atyp, boundAddress, boundPort, headerBytes: total };
}

export function buildHttpConnectRequest(targetHost: string, targetPort: number, username = '', password = ''): string {
  const clean = targetHost.replace(/^\[|\]$/g, '');
  if (!clean || /[\x00-\x20\x7f]/.test(clean) || !Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535) {
    throw createCodedError('PROXY_INVALID_TARGET', 'Invalid HTTP CONNECT target host or port');
  }
  const authority = `${clean.includes(':') ? `[${clean}]` : clean}:${targetPort}`;
  const lines = [`CONNECT ${authority} HTTP/1.1`, `Host: ${authority}`, 'Proxy-Connection: Keep-Alive'];
  if (username || password) {
    const auth = Buffer.from(`${username}:${password}`, 'utf8').toString('base64');
    lines.push(`Proxy-Authorization: Basic ${auth}`);
  }
  return `${lines.join('\r\n')}\r\n\r\n`;
}

export function parseHttpConnectResponse(buf: Buffer): HttpConnectResponse | null {
  const marker = buf.indexOf('\r\n\r\n');
  if (marker < 0) return null;
  const text = buf.subarray(0, marker).toString('latin1');
  const lines = text.split('\r\n');
  const statusLine = lines[0] ?? '';
  const match = statusLine.match(/^HTTP\/1\.[01]\s+(\d{3})/i);
  if (!match) throw createCodedError('PROXY_BAD_RESPONSE', 'Malformed HTTP CONNECT response');
  const headers: Record<string, string> = {};
  for (let i = 1; i < lines.length; i++) {
    const idx = lines[i]!.indexOf(':');
    if (idx > 0) headers[lines[i]!.slice(0, idx).trim().toLowerCase()] = lines[i]!.slice(idx + 1).trim();
  }
  return { statusCode: Number(match[1]), statusLine, headers, headerEndOffset: marker + 4 };
}
