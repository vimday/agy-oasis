import dns from 'node:dns/promises';
import https from 'node:https';
import net from 'node:net';

export interface WebhookEventPayload {
  ruleName: string;
  eventName: string;
  model: string;
  toolName?: string | null;
  error?: string | null;
  label?: string;
}

export type WebhookFetchFn = (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number }>;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true;           // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;  // RFC1918
  if (a === 192 && b === 168) return true;           // RFC1918
  if (a >= 224) return true;                         // Multicast / reserved
  return false;
}

function parseIpv6Bytes(ip: string): Uint8Array | null {
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const parseSide = (s: string): number[] | null => {
    if (!s) return [];
    const groups = s.split(':');
    const out: number[] = [];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i]!;
      if (g.includes('.') && i === groups.length - 1) {
        const v4 = g.split('.').map(Number);
        if (v4.length !== 4 || v4.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
        out.push((v4[0]! << 8) | v4[1]!, (v4[2]! << 8) | v4[3]!);
      } else {
        if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
        out.push(Number.parseInt(g, 16));
      }
    }
    return out;
  };
  const left = parseSide(halves[0]!);
  const right = halves.length === 2 ? parseSide(halves[1]!) : [];
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const words = [...left, ...new Array<number>(missing).fill(0), ...right];
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 8; i++) { bytes[i * 2] = (words[i]! >> 8) & 0xff; bytes[i * 2 + 1] = words[i]! & 0xff; }
  return bytes;
}

function isPrivateIpv6Bytes(b: Uint8Array): boolean {
  const allZeroPrefix = (n: number) => { for (let i = 0; i < n; i++) if (b[i] !== 0) return false; return true; };
  if (allZeroPrefix(16)) return true; // ::
  if (allZeroPrefix(15) && b[15] === 1) return true; // ::1
  if (allZeroPrefix(12)) return true; // ::/96 (IPv4-compatible, e.g. ::127.0.0.1 / ::169.254.169.254)
  if (allZeroPrefix(10) && b[10] === 0xff && b[11] === 0xff) return isPrivateIpv4(`${b[12]}.${b[13]}.${b[14]}.${b[15]}`); // ::ffff:0:0/96
  if (allZeroPrefix(8) && b[8] === 0xff && b[9] === 0xff && b[10] === 0 && b[11] === 0) return true; // ::ffff:0:0:0/96 SIIT
  if ((b[0]! & 0xfe) === 0xfc) return true; // fc00::/7 ULA
  if (b[0] === 0xfe && (b[1]! & 0xc0) === 0x80) return true; // fe80::/10 link-local
  if (b[0] === 0xfe && (b[1]! & 0xc0) === 0xc0) return true; // fec0::/10 site-local
  if (b[0] === 0xff) return true; // ff00::/8 multicast
  if (b[0] === 0x00 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b) return true; // 64:ff9b::/96 & 64:ff9b:1::/48 NAT64
  if (b[0] === 0x01 && b[1] === 0x00 && b[2] === 0 && b[3] === 0 && b[4] === 0 && b[5] === 0 && b[6] === 0 && b[7] === 0) return true; // 100::/64 discard
  if (b[0] === 0x20 && b[1] === 0x02) return true; // 2002::/16 6to4
  if (b[0] === 0x20 && b[1] === 0x01 && ((b[2] === 0 && b[3] === 0) || (b[2] === 0x0d && b[3] === 0xb8))) return true; // Teredo / doc
  return false;
}

export function isPrivateIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0]!.toLowerCase();
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIpv4(ip);
  if (family === 6) {
    const bytes = parseIpv6Bytes(ip);
    return !bytes || isPrivateIpv6Bytes(bytes);
  }
  return true;
}

/**
 * Validates an outbound Reactive Rule webhook URL against strict SSRF & transport guards:
 * HTTPS-only, no embedded credentials, no localhost / `.local` / `.internal`, and no private/link-local IPs.
 */
export function isSafeWebhookUrl(raw: string): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || trimmed.length > 512) return { ok: false, error: 'Webhook URL is empty or too long' };
  let url: URL;
  try { url = new URL(trimmed); } catch { return { ok: false, error: 'Invalid webhook URL' }; }
  if (url.protocol !== 'https:') return { ok: false, error: 'Webhook URL must use https://' };
  if (url.username || url.password) return { ok: false, error: 'Webhook URL must not contain embedded credentials' };
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase();
  if (!host) return { ok: false, error: 'Webhook URL missing hostname' };
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, error: `Blocked private webhook host: ${host}` };
  }
  // Reject integer/hex/octal IP obfuscations (e.g. 2130706433 or 0x7f000001) and raw private IPs.
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host) || net.isIP(host) !== 0) {
    if (net.isIP(host) === 0 || isPrivateIpAddress(host)) {
      return { ok: false, error: `Blocked private or numeric IP webhook host: ${host}` };
    }
  }
  return { ok: true, url };
}

export function buildWebhookPayload(url: URL, ev: WebhookEventPayload): Record<string, unknown> {
  const title = ev.label?.trim() || `Oasis · ${ev.ruleName}`;
  const detail = [ev.eventName, ev.toolName, ev.error].filter(Boolean).join(' · ');
  const summary = detail ? `${title}: ${detail} (${ev.model})` : `${title} (${ev.model})`;
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase();
  const matchDomain = (d: string) => host === d || host.endsWith(`.${d}`);
  if (matchDomain('discord.com') || matchDomain('discordapp.com')) {
    return { content: summary };
  }
  if (matchDomain('feishu.cn') || matchDomain('larksuite.com')) {
    return { msg_type: 'text', content: { text: summary } };
  }
  if (matchDomain('slack.com')) {
    return { text: summary };
  }
  return {
    source: 'agy-oasis',
    title,
    text: summary,
    event: ev.eventName,
    rule: ev.ruleName,
    model: ev.model,
    ...(ev.toolName ? { tool: ev.toolName } : {}),
    ...(ev.error ? { error: ev.error } : {}),
    timestamp: new Date().toISOString(),
  };
}

function postPinnedHttps(
  url: URL,
  pinnedIp: string,
  bodyStr: string,
  timeoutMs: number,
): Promise<{ ok: boolean; status: number }> {
  return new Promise((resolve, reject) => {
    const bodyBuf = Buffer.from(bodyStr, 'utf8');
    const port = url.port ? Number(url.port) : 443;
    const rawHost = url.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '');
    const req = https.request(
      {
        host: pinnedIp,
        port,
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        ...(net.isIP(rawHost) === 0 ? { servername: url.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '') } : {}),
        rejectUnauthorized: true,
        timeout: timeoutMs,
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          Host: url.host,
          'Content-Type': 'application/json',
          'Content-Length': String(bodyBuf.byteLength),
          'User-Agent': 'agy-oasis-webhook/2.35',
        },
      },
      (res) => {
        res.resume();
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          reject(new Error(`Webhook redirect blocked (HTTP ${status})`));
          return;
        }
        resolve({ ok: status >= 200 && status < 300, status });
      },
    );
    req.once('timeout', () => { req.destroy(new Error('Webhook request timed out')); });
    req.once('error', reject);
    req.end(bodyBuf);
  });
}

export async function dispatchRuleWebhook(
  action: { url: string; label?: string },
  ev: Omit<WebhookEventPayload, 'label'>,
  opts: { fetchFn?: WebhookFetchFn; skipDnsLookup?: boolean; timeoutMs?: number } = {},
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const checked = isSafeWebhookUrl(action.url);
  if (!checked.ok) return { ok: false, error: checked.error };
  const host = checked.url.hostname.replace(/^\[|\]$/g, '');
  let pinnedIp = net.isIP(host) !== 0 ? host : '';
  if (!opts.skipDnsLookup && !pinnedIp) {
    try {
      const addrs = await dns.lookup(host, { all: true });
      if (!addrs.length || addrs.some((a) => isPrivateIpAddress(a.address))) {
        return { ok: false, error: `DNS resolved to blocked private address for ${host}` };
      }
      pinnedIp = addrs[0]!.address;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'DNS lookup failed' };
    }
  }
  const payload = buildWebhookPayload(checked.url, { ...ev, label: action.label });
  const bodyStr = JSON.stringify(payload);
  const timeoutMs = opts.timeoutMs ?? 4000;
  try {
    if (opts.fetchFn) {
      const res = await opts.fetchFn(checked.url.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'agy-oasis-webhook/2.31' },
        body: bodyStr,
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      return { ok: res.ok, status: res.status };
    }
    if (!pinnedIp) return { ok: false, error: `Unresolved webhook host: ${host}` };
    const res = await postPinnedHttps(checked.url, pinnedIp, bodyStr, timeoutMs);
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
