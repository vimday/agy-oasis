export const DEFAULT_PROXY_BYPASS = 'localhost,127.0.0.1,::1';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'socks5:', 'socks5h:']);
const UNSAFE_CHARS = /[\x00-\x1f\x7f\s'"`\\;$|&<>]/;
const UNSAFE_BYPASS_CHARS = /[\x00-\x1f\x7f'"`\\$|&<>]/;
const REQUIRED_LOOPBACK = ['localhost', '127.0.0.1', '::1'] as const;

export interface ProxySpec {
  enabled: boolean;
  url: string;
  displayUrl: string;
  bypass: string;
  forceHttp1: boolean;
  specKey: string;
}

export interface ProxySettingsInput {
  proxyEnabled?: boolean;
  proxyUrl?: string;
  proxyBypass?: string;
  proxyForceHttp1?: boolean;
}

export function normalizeProxyUrl(raw = ''): string | null {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 256 || UNSAFE_CHARS.test(trimmed)) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol) || !parsed.hostname) return null;
  if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) return null;
  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
  }
  const auth = parsed.username || parsed.password
    ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}@`
    : '';
  const host = parsed.hostname.includes(':') && !parsed.hostname.startsWith('[')
    ? `[${parsed.hostname}]`
    : parsed.hostname;
  const port = parsed.port ? `:${parsed.port}` : '';
  return `${parsed.protocol}//${auth}${host}${port}`;
}

export function maskProxyUrl(raw = ''): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = normalizeProxyUrl(trimmed) || trimmed;
  try {
    const parsed = new URL(candidate);
    if (!parsed.username && !parsed.password) return candidate;
    const host = parsed.hostname.includes(':') && !parsed.hostname.startsWith('[')
      ? `[${parsed.hostname}]`
      : parsed.hostname;
    const port = parsed.port ? `:${parsed.port}` : '';
    return `${parsed.protocol}//***@${host}${port}`;
  } catch {
    return trimmed.replace(/([a-z][a-z0-9+.-]*:\/\/)[^/?#]+@/i, '$1***@');
  }
}

export function coerceProxyUrlInput(raw = '', defaultProtocol: 'http:' | 'https:' | 'socks5:' | 'socks5h:' = 'http:'): string | null {
  if (typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 256 || UNSAFE_CHARS.test(trimmed)) return null;
  if (/^socks:\/\//i.test(trimmed)) trimmed = `socks5://${trimmed.slice(8)}`;
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) trimmed = `${defaultProtocol}//${trimmed}`;
  return normalizeProxyUrl(trimmed);
}

export function isValidProxyUrl(raw = ''): boolean {
  if (typeof raw !== 'string') return false;
  if (!raw.trim()) return true;
  return normalizeProxyUrl(raw) !== null;
}

export function normalizeProxyBypass(raw = ''): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length > 512 || UNSAFE_BYPASS_CHARS.test(raw)) return null;
  const seen = new Set<string>();
  const ordered: string[] = [];
  const push = (item: string) => {
    const clean = item === '[::1]' ? '::1' : item.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) return;
    seen.add(key);
    ordered.push(clean);
  };
  for (const required of REQUIRED_LOOPBACK) push(required);
  for (const part of raw.split(/[,;\s]+/).filter(Boolean)) push(part);
  const combined = ordered.join(',');
  return combined.length > 480 ? null : combined;
}

export function proxySpecFromSettings(settings: ProxySettingsInput = {}): ProxySpec {
  const url = normalizeProxyUrl(settings.proxyUrl || '') || '';
  const bypass = normalizeProxyBypass(settings.proxyBypass ?? DEFAULT_PROXY_BYPASS) || DEFAULT_PROXY_BYPASS;
  const forceHttp1 = Boolean(settings.proxyForceHttp1);
  const enabled = Boolean(settings.proxyEnabled && url);
  const displayUrl = maskProxyUrl(url);
  const specKey = enabled ? `${displayUrl}|${bypass}|${forceHttp1 ? 'h1' : 'auto'}` : '';
  return {
    enabled,
    url,
    displayUrl,
    bypass,
    forceHttp1,
    specKey,
  };
}

export function shouldBypassProxy(hostname: string, bypassList = DEFAULT_PROXY_BYPASS): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  for (const rawRule of bypassList.split(/[,;\s]+/).filter(Boolean)) {
    const rule = rawRule.replace(/^\[|\]$/g, '').toLowerCase();
    if (rule === '*' || rule === host) return true;
    if (rule === '<local>' && !host.includes('.')) return true;
    if (rule.startsWith('*.') && host.endsWith(rule.slice(1))) return true;
    if (rule.startsWith('.') && host.endsWith(rule)) return true;
    if (rule.endsWith('.*') && /^\d+(?:\.\d+){0,2}\.\*$/.test(rule) && /^(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(host) && host.startsWith(rule.slice(0, -1))) return true;
  }
  return false;
}

export function chromiumProxyArgs(spec: ProxySpec): string[] {
  if (!spec.enabled || !spec.url) return [];
  const parsed = new URL(spec.url);
  // Chromium expects socks5:// (remote DNS by default) and rejects socks5h://.
  const scheme = parsed.protocol === 'socks5h:' ? 'socks5:' : parsed.protocol;
  const host = parsed.hostname.includes(':') && !parsed.hostname.startsWith('[')
    ? `[${parsed.hostname}]`
    : parsed.hostname;
  const port = parsed.port ? `:${parsed.port}` : '';
  const server = `${scheme}//${host}${port}`;
  const bypassItems = (spec.bypass || DEFAULT_PROXY_BYPASS)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => (item === '::1' ? '[::1]' : item));
  const args = [
    `--proxy-server=${server}`,
    `--proxy-bypass-list=${bypassItems.join(';')}`,
    '--disable-quic',
  ];
  if (spec.forceHttp1) args.push('--disable-http2');
  return args;
}

const SIDECAR_LEAK_KEYS = ['PLUGIN_DATA', 'PLUGIN_ROOT', 'ANTIGRAVITY_SOURCE_METADATA', 'ANTIGRAVITY_APP_DATA_DIR', 'ANTIGRAVITY_EXECUTABLE_DATA_DIR', 'AGY_OASIS_VERSION', 'ANTIGRAVITY_SIDECAR_UI_TOKEN', 'ANTIGRAVITY_SIDECAR_WEB_PORT', 'NODE_USE_ENV_PROXY'] as const;

export function buildProxyProcessEnv(
  spec: ProxySpec,
  baseEnv: NodeJS.ProcessEnv = process.env,
  opts: { clearWhenDisabled?: boolean } = {},
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...baseEnv };
  for (const k of SIDECAR_LEAK_KEYS) delete env[k];
  if (!spec.enabled || !spec.url) {
    if (opts.clearWhenDisabled) {
      const clearLower = new Set([
        'http_proxy', 'https_proxy', 'all_proxy', 'grpc_proxy',
        'no_proxy', 'agy_oasis_proxy_spec', 'node_use_env_proxy', 'godebug',
      ]);
      for (const k of Object.keys(env)) if (clearLower.has(k.toLowerCase())) delete env[k];
    }
    return env;
  }
  env.HTTP_PROXY = spec.url;
  env.HTTPS_PROXY = spec.url;
  env.ALL_PROXY = spec.url;
  env.GRPC_PROXY = spec.url;
  env.http_proxy = spec.url;
  env.https_proxy = spec.url;
  env.all_proxy = spec.url;
  env.grpc_proxy = spec.url;
  env.NO_PROXY = spec.bypass;
  env.no_proxy = spec.bypass;
  env.NODE_USE_ENV_PROXY = '1';
  env.AGY_OASIS_PROXY_SPEC = spec.specKey;
  if (spec.forceHttp1) {
    const tokens = String(env.GODEBUG || '').split(',').map((t) => t.trim()).filter(Boolean);
    if (!tokens.includes('http2client=0')) tokens.push('http2client=0');
    env.GODEBUG = tokens.join(',');
  }
  return env;
}

export function doesEnvMatchProxySpec(
  env: NodeJS.ProcessEnv,
  proxy: { mode: string; host: string; port: number; username?: string; disableHttp2?: boolean },
): boolean {
  if (!proxy.host || !proxy.port || proxy.mode === 'direct' || proxy.mode === 'system') return false;
  if (proxy.disableHttp2) {
    const godebug = String(env.GODEBUG ?? '');
    const specH1 = String(env.AGY_OASIS_PROXY_SPEC ?? '').endsWith('|h1');
    if (!godebug.includes('http2client=0') && !specH1) return false;
  }
  const targetHost = proxy.host.replace(/^\[|\]$/g, '').toLowerCase();
  const wantUser = proxy.username?.trim() ?? '';
  const wantProto = `${proxy.mode.toLowerCase()}:`;
  const unmasked = [env.HTTPS_PROXY, env.https_proxy, env.HTTP_PROXY, env.http_proxy, env.ALL_PROXY, env.all_proxy].filter((v): v is string => Boolean(v));
  const check = (raw: string, masked: boolean): boolean => {
    const norm = normalizeProxyUrl(raw);
    if (!norm) return false;
    try {
      const u = new URL(norm);
      if (u.protocol.toLowerCase() !== wantProto) return false;
      const h = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
      const defPort = u.protocol === 'https:' ? 443 : u.protocol.startsWith('socks5') ? 1080 : 80;
      const p = u.port ? Number(u.port) : defPort;
      if (!((h === targetHost || (h === 'localhost' && targetHost === '127.0.0.1') || (h === '127.0.0.1' && targetHost === 'localhost')) && p === proxy.port)) return false;
      const envUser = u.username ? decodeURIComponent(u.username) : '';
      return masked ? Boolean(envUser) === Boolean(wantUser) : envUser === wantUser;
    } catch { return false; }
  };
  for (const raw of unmasked) if (check(raw, false)) return true;
  if (unmasked.length === 0) {
    const specUrl = env.AGY_OASIS_PROXY_SPEC?.split('|')[0];
    if (specUrl && check(specUrl, true)) return true;
  }
  return false;
}
