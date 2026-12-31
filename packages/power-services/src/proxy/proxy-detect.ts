import { execFile } from 'node:child_process';
import { readFile as fsReadFile } from 'node:fs/promises';
import net from 'node:net';
import { win32 as win32Path } from 'node:path';
import { promisify } from 'node:util';
import { normalizeProxyUrl } from './proxy-url.js';

const execFileAsync = promisify(execFile);
const ENV_PROXY_KEYS = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy'] as const;
const WIN_INET_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';

export interface ProxyCandidate {
  url: string;
  protocol: string;
  host: string;
  port: number;
  source: 'system' | 'env' | 'wsl-host' | 'local-port';
  label?: string;
}

const KNOWN_LOCAL_PROXY_PORTS: ReadonlyArray<{ port: number; protocol: 'http' | 'socks5'; label: string }> = [
  { port: 7890, protocol: 'http', label: 'Clash / Mihomo' },
  { port: 7897, protocol: 'http', label: 'Clash Verge' },
  { port: 7891, protocol: 'socks5', label: 'Clash SOCKS5' },
  { port: 6152, protocol: 'http', label: 'Surge HTTP' },
  { port: 6153, protocol: 'socks5', label: 'Surge SOCKS5' },
  { port: 10808, protocol: 'socks5', label: 'V2Ray / Xray' },
  { port: 10809, protocol: 'http', label: 'V2Ray HTTP' },
  { port: 1087, protocol: 'http', label: 'ShadowsocksX-NG' },
  { port: 1080, protocol: 'socks5', label: 'Local SOCKS5' },
  { port: 20171, protocol: 'http', label: 'v2rayA' },
];

function probeLocalLoopbackPort(port: number, timeoutMs: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) { resolve(false); return; }
    let done = false;
    const sock = net.connect({ host: '127.0.0.1', port });
    const finish = (open: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      sock.destroy();
      resolve(open);
    };
    const onAbort = () => finish(false);
    const timer = setTimeout(() => finish(false), timeoutMs);
    timer.unref?.();
    signal?.addEventListener('abort', onAbort, { once: true });
    sock.once('connect', () => finish(true));
    sock.once('error', () => finish(false));
  });
}

export async function probeLocalProxyPorts(options: {
  timeoutMs?: number;
  signal?: AbortSignal;
  ports?: ReadonlyArray<{ port: number; protocol: 'http' | 'socks5'; label: string }>;
} = {}): Promise<ProxyCandidate[]> {
  const timeoutMs = Math.max(40, Math.min(800, options.timeoutMs ?? 160));
  const targets = options.ports ?? KNOWN_LOCAL_PROXY_PORTS;
  const results = await Promise.all(
    targets.map(async (entry) => {
      const open = await probeLocalLoopbackPort(entry.port, timeoutMs, options.signal);
      if (!open) return null;
      return {
        url: `${entry.protocol}://127.0.0.1:${entry.port}`,
        protocol: entry.protocol,
        host: '127.0.0.1',
        port: entry.port,
        source: 'local-port' as const,
        label: entry.label,
      };
    }),
  );
  return dedupeCandidates(results);
}

const defaultPort = (proto: string): number => (proto === 'https:' ? 443 : proto.startsWith('socks5') ? 1080 : 80);
const formatHost = (host: string): string => (host.includes(':') && !host.startsWith('[') ? `[${host}]` : host);
const canonicalHost = (host: string): string => (host === 'localhost' ? '127.0.0.1' : host);

function dedupeCandidates(list: Array<ProxyCandidate | null>): ProxyCandidate[] {
  const seen = new Set<string>();
  const out: ProxyCandidate[] = [];
  for (const item of list) {
    if (!item) continue;
    const proto = item.protocol === 'socks5h' ? 'socks5' : item.protocol;
    const key = `${proto}://${formatHost(canonicalHost(item.host))}:${item.port}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

export function sanitizeProxyCandidate(
  raw: string,
  options: { defaultProtocol?: string; allowSocksAlias?: boolean; source?: ProxyCandidate['source'] } = {},
): ProxyCandidate | null {
  let value = raw.trim();
  if (!value || value.length > 512 || /[\x00-\x1f\x7f\s]/.test(value)) return null;
  if (value.includes('://')) {
    if (options.allowSocksAlias && /^socks:\/\//i.test(value)) value = `socks5://${value.slice(8)}`;
  } else {
    if (!options.defaultProtocol || /[?#]/.test(value)) return null;
    value = `${options.defaultProtocol}//${value}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) return null;
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === '0.0.0.0' || host === '::') return null;
  const port = parsed.port ? Number(parsed.port) : defaultPort(parsed.protocol);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const url = `${parsed.protocol}//${formatHost(host)}:${port}`;
  if (!normalizeProxyUrl(url)) return null;
  return {
    url,
    protocol: parsed.protocol.slice(0, -1),
    host,
    port,
    source: options.source ?? 'system',
  };
}

function buildHostPortCandidate(
  rawHost: unknown,
  rawPort: unknown,
  defaultProtocol: string,
  source: ProxyCandidate['source'],
): ProxyCandidate | null {
  const hostStr = String(rawHost ?? '').trim();
  const portNum = Number(rawPort);
  if (!hostStr || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
  const clean = hostStr.replace(/^\[|\]$/g, '');
  const input = hostStr.includes('://')
    ? hostStr
    : `${defaultProtocol}//${net.isIP(clean) === 6 ? `[${clean}]` : hostStr}:${portNum}`;
  return sanitizeProxyCandidate(input, { allowSocksAlias: true, source });
}

export function parseMacScutilProxy(output = ''): ProxyCandidate[] {
  const map: Record<string, string> = Object.create(null);
  for (const line of output.split(/\r?\n/)) {
    const m = line.match(/^[ \t]*([A-Za-z][A-Za-z0-9_]*)[ \t]*:[ \t]*(.+?)[ \t]*$/);
    if (m && !m[2]!.startsWith('<')) map[m[1]!] = m[2]!;
  }
  return dedupeCandidates([
    map.HTTPSEnable === '1' ? buildHostPortCandidate(map.HTTPSProxy, map.HTTPSPort, 'http:', 'system') : null,
    map.HTTPEnable === '1' ? buildHostPortCandidate(map.HTTPProxy, map.HTTPPort, 'http:', 'system') : null,
    map.SOCKSEnable === '1' ? buildHostPortCandidate(map.SOCKSProxy, map.SOCKSPort, 'socks5:', 'system') : null,
  ]);
}

export function parseWindowsRegProxy(output = ''): ProxyCandidate[] {
  const enableMatch = output.match(/^[ \t]+ProxyEnable[ \t]+REG_\w+[ \t]+([^\r\n]+?)[ \t]*$/im);
  if (!enableMatch) return [];
  const rawEnable = enableMatch[1]!.trim();
  const enabled = /^0x/i.test(rawEnable) ? Number.parseInt(rawEnable, 16) : Number.parseInt(rawEnable, 10);
  if (enabled !== 1) return [];
  const server = output.match(/^[ \t]+ProxyServer[ \t]+REG_\w+[ \t]+([^\r\n]+?)[ \t]*$/im)?.[1]?.trim() || '';
  if (!server) return [];
  if (!server.includes('=')) {
    return dedupeCandidates([sanitizeProxyCandidate(server, { defaultProtocol: 'http:', allowSocksAlias: true, source: 'system' })]);
  }
  const buckets: Record<'https' | 'http' | 'socks', ProxyCandidate[]> = { https: [], http: [], socks: [] };
  for (const part of server.split(';')) {
    const m = part.trim().match(/^([a-z0-9]+)\s*=\s*(.+)$/i);
    if (!m) continue;
    const scheme = m[1]!.toLowerCase();
    const bucket = scheme === 'https' || scheme === 'http' ? scheme : /^socks(?:5h?)?$/.test(scheme) ? 'socks' : '';
    if (!bucket) continue;
    const defaultProtocol = bucket === 'socks' ? (scheme === 'socks5h' ? 'socks5h:' : 'socks5:') : 'http:';
    const item = sanitizeProxyCandidate(m[2]!.trim(), { defaultProtocol, allowSocksAlias: true, source: 'system' });
    if (item) buckets[bucket].push(item);
  }
  return dedupeCandidates([...buckets.https, ...buckets.http, ...buckets.socks]);
}

function unquoteGVariant(raw: unknown): string {
  const s = String(raw ?? '').trim();
  return ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) ? s.slice(1, -1).trim() : s;
}

export function parseGsettingsProxy(values: {
  mode?: string;
  httpsHost?: string;
  httpsPort?: string | number;
  httpHost?: string;
  httpPort?: string | number;
  socksHost?: string;
  socksPort?: string | number;
}): ProxyCandidate[] {
  if (unquoteGVariant(values.mode).toLowerCase() !== 'manual') return [];
  const specs: Array<[unknown, unknown, string]> = [
    [values.httpsHost, values.httpsPort, 'http:'],
    [values.httpHost, values.httpPort, 'http:'],
    [values.socksHost, values.socksPort, 'socks5:'],
  ];
  return dedupeCandidates(specs.map(([rawHost, rawPort, proto]) => {
    const host = unquoteGVariant(rawHost);
    const portStr = unquoteGVariant(rawPort).replace(/^(?:u?int(?:16|32|64))\s+/i, '').trim();
    const port = /^\d{1,5}$/.test(portStr) ? Number(portStr) : 0;
    return host && port >= 1 && port <= 65535 ? buildHostPortCandidate(host, port, proto, 'system') : null;
  }));
}

export function readEnvProxyCandidates(env: NodeJS.ProcessEnv = process.env): ProxyCandidate[] {
  const out: ProxyCandidate[] = [];
  for (const key of ENV_PROXY_KEYS) {
    const raw = env[key];
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const item = sanitizeProxyCandidate(raw, { source: 'env' });
    if (item) out.push(item);
  }
  return dedupeCandidates(out);
}

export async function readWslHostIp(
  readFileFn: (path: string, enc: BufferEncoding) => Promise<string> = fsReadFile,
): Promise<string> {
  try {
    const route = await readFileFn('/proc/net/route', 'utf8');
    for (const line of route.split(/\r?\n/).slice(1)) {
      const cols = line.trim().split(/\s+/);
      if (cols.length < 4 || cols[1] !== '00000000' || !/^[0-9a-fA-F]{8}$/.test(cols[2]!) || cols[2] === '00000000') {
        continue;
      }
      const flags = Number.parseInt(cols[3]!, 16);
      if (Number.isFinite(flags) && (flags & 0x2) === 0) continue;
      const ip = [6, 4, 2, 0].map((i) => Number.parseInt(cols[2]!.slice(i, i + 2), 16)).join('.');
      if (!ip.startsWith('127.') && ip !== '0.0.0.0') return ip;
    }
  } catch {
    // fallback to /etc/resolv.conf
  }
  try {
    const resolv = await readFileFn('/etc/resolv.conf', 'utf8');
    for (const line of resolv.split(/\r?\n/)) {
      const m = line.replace(/#.*$/, '').trim().match(/^nameserver\s+(\d{1,3}(?:\.\d{1,3}){3})$/);
      if (!m) continue;
      const parts = m[1]!.split('.').map(Number);
      if (!parts.some((n) => n > 255) && parts[0] !== 127 && m[1] !== '0.0.0.0') return m[1]!;
    }
  } catch {
    // ignore
  }
  return '';
}

export type ExecFileFn = (
  file: string,
  args: string[],
  options: { timeout: number; windowsHide: boolean; encoding: BufferEncoding; signal?: AbortSignal },
) => Promise<{ stdout: string }>;

async function execQuiet(execFn: ExecFileFn, file: string, args: string[], timeoutMs: number, signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) return '';
  try {
    const res = await execFn(file, args, { timeout: Math.max(1, timeoutMs), windowsHide: true, encoding: 'utf8', signal });
    return res.stdout || '';
  } catch {
    return '';
  }
}

export async function detectSystemProxies(options: {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  isWsl?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  probeLocalPorts?: boolean;
  localPortTimeoutMs?: number;
  execFileFn?: ExecFileFn;
  readFileFn?: (path: string, enc: BufferEncoding) => Promise<string>;
} = {}): Promise<ProxyCandidate[]> {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const timeoutMs = options.timeoutMs ?? 1500;
  const execFn = options.execFileFn ?? (execFileAsync as unknown as ExecFileFn);
  const isWsl = options.isWsl ?? Boolean(platform === 'linux' && (env.WSL_DISTRO_NAME || env.WSL_INTEROP));

  const systemCandidates: ProxyCandidate[] = [];
  if (platform === 'darwin') {
    const out = await execQuiet(execFn, '/usr/sbin/scutil', ['--proxy'], timeoutMs, options.signal);
    systemCandidates.push(...parseMacScutilProxy(out));
  } else if (platform === 'win32') {
    const sysRoot = String(env.SystemRoot || env.SYSTEMROOT || '').trim();
    const regExe = sysRoot ? win32Path.join(sysRoot, 'System32', 'reg.exe') : 'reg.exe';
    const out = await execQuiet(execFn, regExe, ['query', WIN_INET_KEY], timeoutMs, options.signal);
    systemCandidates.push(...parseWindowsRegProxy(out));
  } else if (platform === 'linux') {
    if (!isWsl || env.DISPLAY || env.WAYLAND_DISPLAY) {
      const [mode, httpsHost, httpsPort, httpHost, httpPort, socksHost, socksPort] = await Promise.all([
        execQuiet(execFn, 'gsettings', ['get', 'org.gnome.system.proxy', 'mode'], timeoutMs, options.signal),
        execQuiet(execFn, 'gsettings', ['get', 'org.gnome.system.proxy.https', 'host'], timeoutMs, options.signal),
        execQuiet(execFn, 'gsettings', ['get', 'org.gnome.system.proxy.https', 'port'], timeoutMs, options.signal),
        execQuiet(execFn, 'gsettings', ['get', 'org.gnome.system.proxy.http', 'host'], timeoutMs, options.signal),
        execQuiet(execFn, 'gsettings', ['get', 'org.gnome.system.proxy.http', 'port'], timeoutMs, options.signal),
        execQuiet(execFn, 'gsettings', ['get', 'org.gnome.system.proxy.socks', 'host'], timeoutMs, options.signal),
        execQuiet(execFn, 'gsettings', ['get', 'org.gnome.system.proxy.socks', 'port'], timeoutMs, options.signal),
      ]);
      systemCandidates.push(...parseGsettingsProxy({ mode, httpsHost, httpsPort, httpHost, httpPort, socksHost, socksPort }));
    }
    if (isWsl) {
      const wslHostIp = await readWslHostIp(options.readFileFn);
      const regOut = await execQuiet(execFn, 'reg.exe', ['query', WIN_INET_KEY], timeoutMs, options.signal);
      for (const winCand of parseWindowsRegProxy(regOut)) {
        const isLoop = winCand.host === '127.0.0.1' || winCand.host === 'localhost';
        if (wslHostIp) {
          const mapped = buildHostPortCandidate(isLoop ? wslHostIp : winCand.host, winCand.port, `${winCand.protocol}:`, 'wsl-host');
          if (mapped) systemCandidates.push(mapped);
        }
        if (isLoop) {
          const mirrored = buildHostPortCandidate('127.0.0.1', winCand.port, `${winCand.protocol}:`, 'wsl-host');
          if (mirrored) systemCandidates.push(mirrored);
        }
      }
    }
  }

  const localCandidates = options.probeLocalPorts
    ? await probeLocalProxyPorts({ timeoutMs: options.localPortTimeoutMs ?? 160, signal: options.signal })
    : [];
  return dedupeCandidates([...systemCandidates, ...readEnvProxyCandidates(env), ...localCandidates]);
}
