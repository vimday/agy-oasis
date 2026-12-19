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
  const specKey = enabled ? `${url}|${bypass}|${forceHttp1 ? 'h1' : 'auto'}` : '';
  return {
    enabled,
    url,
    displayUrl: maskProxyUrl(url),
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
    if (rule.startsWith('*.') && host.endsWith(rule.slice(1))) return true;
    if (rule.startsWith('.') && host.endsWith(rule)) return true;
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
  ];
  if (spec.forceHttp1) args.push('--disable-http2');
  return args;
}

export function buildProxyProcessEnv(
  spec: ProxySpec,
  baseEnv: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...baseEnv };
  if (!spec.enabled || !spec.url) return env;
  env.HTTP_PROXY = spec.url;
  env.HTTPS_PROXY = spec.url;
  env.ALL_PROXY = spec.url;
  env.http_proxy = spec.url;
  env.https_proxy = spec.url;
  env.all_proxy = spec.url;
  env.NO_PROXY = spec.bypass;
  env.no_proxy = spec.bypass;
  env.AGY_OASIS_PROXY_SPEC = spec.specKey;
  if (spec.forceHttp1) {
    const tokens = String(env.GODEBUG || '').split(',').map((t) => t.trim()).filter(Boolean);
    if (!tokens.includes('http2client=0')) tokens.push('http2client=0');
    env.GODEBUG = tokens.join(',');
  }
  return env;
}
