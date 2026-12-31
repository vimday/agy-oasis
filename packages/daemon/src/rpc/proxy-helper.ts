import type { ProxyConfig } from '@agy-oasis/protocol';
import type { SettingsStore } from '@agy-oasis/store';
import {
  coerceProxyUrlInput,
  DEFAULT_PROXY_BYPASS,
  normalizeProxyBypass,
  type PowerServices,
  type ProxyFetchOptions,
  type ProxyProbeResult,
} from '@agy-oasis/power-services';
import type { UpdateFetchFn } from '../update-checker.js';

export const PROXY_PASSWORD_VAULT_TARGET = 'agy-oasis-secret:proxy-password';

const cachedPasswords = new WeakMap<PowerServices, string>();
const passwordVersions = new WeakMap<PowerServices, number>();

export function getProxyPasswordVersion(power: PowerServices): number {
  return passwordVersions.get(power) ?? 0;
}

export function isProxyConfigured(cfg: ProxyConfig): boolean {
  return cfg.mode !== 'direct' && cfg.mode !== 'system' && Boolean(cfg.host && cfg.port);
}

export function formatProxyOrigin(cfg: Pick<ProxyConfig, 'mode' | 'host' | 'port'>): string {
  if (!cfg.host || !cfg.port || cfg.mode === 'direct' || cfg.mode === 'system') return '';
  const host = cfg.host.includes(':') && !cfg.host.startsWith('[') ? `[${cfg.host}]` : cfg.host;
  return `${cfg.mode}://${host}:${cfg.port}`;
}

function encodeProxyCredential(raw: string): string {
  return encodeURIComponent(raw).replaceAll("'", '%27');
}

export function buildAuthenticatedProxyUrl(cfg: ProxyConfig, password = ''): string {
  if (!isProxyConfigured(cfg)) return '';
  const host = cfg.host.includes(':') && !cfg.host.startsWith('[') ? `[${cfg.host}]` : cfg.host;
  const user = cfg.username ? encodeProxyCredential(cfg.username) : '';
  const pass = password ? encodeProxyCredential(password) : '';
  const auth = user || pass ? `${user}${pass ? `:${pass}` : ''}@` : '';
  return `${cfg.mode}://${auth}${host}:${cfg.port}`;
}

export async function loadVaultProxyPassword(power: PowerServices): Promise<string> {
  const versionBefore = passwordVersions.get(power) ?? 0;
  try {
    const buf = await power.vault.read(PROXY_PASSWORD_VAULT_TARGET);
    const pw = buf ? buf.toString('utf8') : '';
    if ((passwordVersions.get(power) ?? 0) === versionBefore) cachedPasswords.set(power, pw);
    return cachedPasswords.get(power) ?? pw;
  } catch {
    return cachedPasswords.get(power) ?? '';
  }
}

export function getCachedProxyPassword(power: PowerServices): string {
  return cachedPasswords.get(power) ?? '';
}

export async function saveVaultProxyPassword(power: PowerServices, password: string): Promise<boolean> {
  const trimmed = password;
  if (!trimmed) {
    cachedPasswords.set(power, '');
    passwordVersions.set(power, (passwordVersions.get(power) ?? 0) + 1);
    try { await power.vault.remove(PROXY_PASSWORD_VAULT_TARGET); } catch {}
    return false;
  }
  try {
    const res = await power.vault.write(PROXY_PASSWORD_VAULT_TARGET, trimmed);
    if (res && typeof res === 'object' && 'ok' in res && res.ok === false) return false;
    cachedPasswords.set(power, trimmed);
    passwordVersions.set(power, (passwordVersions.get(power) ?? 0) + 1);
    return true;
  } catch {
    return false;
  }
}

export function syncPowerProxyWithPassword(
  power: PowerServices,
  settings: SettingsStore,
  password = getCachedProxyPassword(power),
): void {
  const cfg = settings.getConfig().proxy;
  power.proxy.setProxyUrl(buildAuthenticatedProxyUrl(cfg, password));
  power.proxy.setBypass(normalizeProxyBypass(cfg.bypassList || DEFAULT_PROXY_BYPASS) || DEFAULT_PROXY_BYPASS);
}

export function parseProxyBodyInput(body: Record<string, unknown>, existing: ProxyConfig): {
  patch: Partial<ProxyConfig>;
  password?: string;
  clearPassword?: boolean;
} {
  let bypassList = existing.bypassList || DEFAULT_PROXY_BYPASS;
  if (typeof body.bypassList === 'string') {
    const normalizedBypass = normalizeProxyBypass(body.bypassList);
    if (normalizedBypass === null) {
      throw Object.assign(new Error('Invalid proxy bypass list (max 480 chars, no unsafe chars).'), { status: 400 });
    }
    bypassList = normalizedBypass || DEFAULT_PROXY_BYPASS;
  }
  const flags: Partial<ProxyConfig> = {
    bypassList,
    ...(typeof body.disableHttp2 === 'boolean' ? { disableHttp2: body.disableHttp2 } : {}),
    ...(typeof body.chromiumArgsEnabled === 'boolean' ? { chromiumArgsEnabled: body.chromiumArgsEnabled } : {}),
  };

  if (!body.enabled) {
    return {
      patch: { ...flags, mode: 'direct', host: '', port: 0, username: '' },
      clearPassword: body.clearPassword === true,
    };
  }

  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  if (!rawUrl) throw Object.assign(new Error('Proxy URL is required when enabling proxy.'), { status: 400 });
  const coerced = coerceProxyUrlInput(rawUrl);
  if (!coerced) {
    throw Object.assign(new Error('Invalid proxy URL format. Use http://, https://, socks5://, or host:port.'), { status: 400 });
  }
  const u = new URL(coerced);
  const scheme = u.protocol.replace(':', '').toLowerCase() as 'http' | 'https' | 'socks5' | 'socks5h';
  const port = u.port ? Number(u.port) : scheme === 'https' ? 443 : scheme.startsWith('socks5') ? 1080 : 80;
  if (!u.hostname || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw Object.assign(new Error('Invalid proxy host or port (1-65535).'), { status: 400 });
  }
  const urlUser = u.username ? decodeURIComponent(u.username) : '';
  const urlPass = u.password ? decodeURIComponent(u.password) : '';
  const bodyUser = typeof body.username === 'string' ? body.username.trim() : undefined;
  const bodyPass = typeof body.password === 'string' ? body.password : undefined;
  const username = bodyUser || urlUser || (bodyUser === '' ? '' : existing.username || '');
  const password = bodyPass !== undefined && bodyPass !== '' ? bodyPass : (urlPass || undefined);
  const clearPassword = body.clearPassword === true || (bodyUser === '' && !urlUser && !password);

  return {
    patch: { ...flags, mode: scheme, host: u.hostname.replace(/^\[|\]$/g, ''), port, username },
    password,
    clearPassword,
  };
}

export async function resolveProbeUrl(opts: {
  power: PowerServices;
  settings: SettingsStore;
  rawUrl?: string;
  username?: string;
  password?: string;
}): Promise<string> {
  const cfg = opts.settings.getConfig().proxy;
  const savedPass = getCachedProxyPassword(opts.power) || await loadVaultProxyPassword(opts.power);
  const raw = opts.rawUrl?.trim() ?? '';
  if (!raw) return buildAuthenticatedProxyUrl(cfg, savedPass);
  const coerced = coerceProxyUrlInput(raw);
  if (!coerced) throw Object.assign(new Error('Invalid proxy URL format.'), { status: 400 });
  const u = new URL(coerced);
  const scheme = u.protocol.replace(':', '').toLowerCase();
  const hostBare = u.hostname.replace(/^\[|\]$/g, '');
  const port = u.port ? Number(u.port) : scheme === 'https' ? 443 : scheme.startsWith('socks5') ? 1080 : 80;
  const matchesSavedEndpoint =
    isProxyConfigured(cfg) &&
    cfg.mode === scheme &&
    cfg.host.toLowerCase() === hostBare.toLowerCase() &&
    cfg.port === port;
  const hostFmt = hostBare.includes(':') ? `[${hostBare}]` : hostBare;
  const portSuffix = u.port ? `:${u.port}` : '';
  if (!u.username && !u.password) {
    const user = opts.username !== undefined ? opts.username.trim() : (matchesSavedEndpoint ? cfg.username : '');
    const pass = opts.password || (matchesSavedEndpoint && user && user === cfg.username ? savedPass : '');
    const encUser = user ? encodeProxyCredential(user) : '';
    const encPass = pass ? encodeProxyCredential(pass) : '';
    const auth = encUser || encPass ? `${encUser}${encPass ? `:${encPass}` : ''}@` : '';
    return `${scheme}://${auth}${hostFmt}${portSuffix}`;
  }
  return u.toString().replace(/\/$/, '');
}

export function createProxyUpdateFetch(power: PowerServices): UpdateFetchFn {
  return (url, init) => {
    const headers = init?.headers instanceof Headers
      ? Object.fromEntries(init.headers.entries())
      : Array.isArray(init?.headers)
        ? Object.fromEntries(init.headers)
        : (init?.headers as Record<string, string> | undefined);
    const proxyInit: ProxyFetchOptions & { maxResponseBytes?: number } = {
      method: init?.method,
      headers,
      redirect: init?.redirect,
      signal: init?.signal ?? undefined,
      timeoutMs: init?.timeoutMs,
      maxResponseBytes: init?.maxResponseBytes,
    };
    return power.proxy.fetch(url, proxyInit);
  };
}

export async function runProxyProbe(opts: {
  power: PowerServices;
  settings: SettingsStore;
  rawUrl?: string;
  targetUrl?: string;
  username?: string;
  password?: string;
  customProbe?: (url: string) => Promise<{ ok: boolean; latencyMs?: number; error?: string }>;
}): Promise<ProxyProbeResult | { ok: boolean; latencyMs?: number; error?: string }> {
  const url = await resolveProbeUrl(opts);
  if (!url) return { ok: false, latencyMs: 0, displayUrl: '', code: 'NO_PROXY', stage: 'config', proxyReachable: false, error: 'No proxy configured' };
  if (opts.customProbe) return opts.customProbe(url);
  return opts.power.proxy.probeProxyConnectivity(url, { verifyUrl: opts.targetUrl });
}
