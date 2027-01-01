import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import type { QuotaBucket, QuotaGroup, QuotaSnapshot } from '@agy-oasis/protocol';
import { weeklyPaceSummary } from './quota-burn.js';

const LS_SERVICE_PREFIX = '/exa.language_server_pb.LanguageServerService/';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

const asObj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const cleanText = (v: unknown, max = 96): string =>
  typeof v === 'string' ? v.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, max) : '';

function parseFraction(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;
  if (typeof v === 'string' && /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(v.trim())) {
    const n = Number(v.trim());
    return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
  }
  return null;
}

/** Masks raw email addresses (`alpha@gmail.com` -> `a***@gmail.com`) so PII never reaches quota snapshots. */
export function maskAccountEmail(email: string | null | undefined): string | null {
  const cleaned = cleanText(email, 256);
  if (!cleaned) return null;
  const at = cleaned.indexOf('@');
  if (at > 0 && at < cleaned.length - 1) {
    const local = cleaned.slice(0, at);
    const domain = cleaned.slice(at + 1).slice(0, 64);
    if (!domain || /[\s@]/.test(domain)) return null;
    return `${[...local][0] || '*'}***@${domain}`;
  }
  return `${[...cleaned][0] || '*'}***`;
}

export function extractUserPlanLabel(userStatusResp: unknown): string | null {
  const root = asObj(userStatusResp);
  const status = asObj(root?.userStatus) ?? root;
  if (!status) return null;
  const tier = asObj(status.userTier);
  const plan = asObj(status.planStatus);
  const rawTier = cleanText(tier?.name ?? tier?.displayName ?? plan?.planName ?? status.planName ?? '', 64);
  let tag = '';
  if (/\bultra\b/i.test(rawTier)) tag = 'Ultra';
  else if (/\bpro\b/i.test(rawTier)) tag = 'Pro';
  else if (/\benterprise\b/i.test(rawTier)) tag = 'Enterprise';
  else if (/\bteams?\b/i.test(rawTier)) tag = 'Team';
  else if (/\bfree\b/i.test(rawTier)) tag = 'Free';
  else if (rawTier) tag = rawTier.slice(0, 28);

  const masked = maskAccountEmail(cleanText(status.email, 256));
  if (tag && masked) return `${tag} · ${masked}`;
  return tag || masked || null;
}

function parseLsBucket(raw: Record<string, unknown>, nowMs: number): QuotaBucket | null {
  if (raw.disabled === true) return null;
  const id = cleanText(raw.bucketId ?? raw.id, 96);
  if (!id) return null;
  const nestedRem = asObj(raw.remaining);
  const remaining = parseFraction(
    raw.remainingFraction ?? raw.remaining_fraction ?? nestedRem?.remainingFraction ?? nestedRem?.remaining_fraction,
  );
  if (remaining === null) return null;

  const explicitWindow = cleanText(raw.window, 32);
  const windowStr = explicitWindow || (/weekly|7d/i.test(id) ? 'weekly' : /5h|five/i.test(id) ? '5h' : '');
  const rawReset = cleanText(raw.resetTime ?? raw.reset_time, 64);
  const resetMs = rawReset ? Date.parse(rawReset) : NaN;
  const resetTime = Number.isFinite(resetMs) ? new Date(resetMs).toISOString() : null;
  const pace =
    /weekly|7d/i.test(`${id} ${windowStr}`) && Number.isFinite(resetMs)
      ? weeklyPaceSummary({ bucketId: id, window: 'weekly', remainingFraction: remaining, resetTimeMs: resetMs }, nowMs)
      : null;

  return {
    id,
    label: cleanText(raw.displayName ?? raw.label ?? raw.name, 64) || (windowStr === 'weekly' ? 'Weekly' : windowStr === '5h' ? '5h' : id),
    window: windowStr,
    remainingFraction: Number(remaining.toFixed(4)),
    usedFraction: Number((1 - remaining).toFixed(4)),
    resetTime,
    paceExpectedFraction: pace ? Number(pace.expectedRemainingFraction.toFixed(4)) : null,
  };
}

/**
 * Parses local Antigravity Language Server `RetrieveUserQuotaSummary` + optional `GetUserStatus`
 * into the canonical Oasis `QuotaSnapshot` (supports grouped and flat bucket payloads).
 */
export function parseLanguageServerQuota(
  quotaResp: unknown,
  userStatusResp?: unknown,
  nowMs = Date.now(),
): QuotaSnapshot | null {
  const outer = asObj(quotaResp);
  const root = asObj(outer?.response) ?? outer;
  if (!root) return null;

  const rawGroups = Array.isArray(root.groups) ? root.groups.map(asObj).filter((g): g is Record<string, unknown> => Boolean(g)) : [];
  const flatBuckets = Array.isArray(root.buckets) ? root.buckets.map(asObj).filter((b): b is Record<string, unknown> => Boolean(b)) : [];

  const groups: QuotaGroup[] = [];
  if (rawGroups.length > 0) {
    for (let i = 0; i < rawGroups.length; i++) {
      const g = rawGroups[i];
      const label = cleanText(g.displayName ?? g.name ?? g.label, 64) || `Group ${i + 1}`;
      const gid = cleanText(g.id, 64) || label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `group-${i}`;
      const list = Array.isArray(g.buckets) ? g.buckets.map(asObj).filter((b): b is Record<string, unknown> => Boolean(b)) : [];
      const buckets = list.map((b) => parseLsBucket(b, nowMs)).filter((b): b is QuotaBucket => Boolean(b));
      if (buckets.length > 0) groups.push({ id: gid, label, buckets });
    }
  } else if (flatBuckets.length > 0) {
    const byFamily = new Map<string, QuotaGroup>();
    for (let i = 0; i < flatBuckets.length; i++) {
      const parsed = parseLsBucket(flatBuckets[i], nowMs);
      if (!parsed) continue;
      const fam = parsed.id.replace(/-(?:5h|weekly|7d)$/i, '') || `group-${i}`;
      const existing = byFamily.get(fam);
      if (existing) existing.buckets.push(parsed);
      else byFamily.set(fam, { id: fam, label: cleanText(flatBuckets[i].displayName, 64) || fam, buckets: [parsed] });
    }
    groups.push(...byFamily.values());
  }

  let primary5h: QuotaBucket | null = null;
  let primary7d: QuotaBucket | null = null;
  for (const g of groups) {
    const isGemini = /gemini/i.test(`${g.id} ${g.label}`);
    for (const b of g.buckets) {
      const is5h = /5h|five/i.test(`${b.id} ${b.window}`);
      const isWeekly = /weekly|7d/i.test(`${b.id} ${b.window}`);
      if (is5h && (isGemini || !primary5h)) primary5h = b;
      if (isWeekly && (isGemini || !primary7d)) primary7d = b;
    }
  }

  const planLabel = extractUserPlanLabel(userStatusResp);
  const summaryText = cleanText(root.summary ?? root.message ?? root.billingSummary, 240) || null;
  const isInformational =
    groups.length === 0 &&
    Boolean(summaryText || (planLabel && /team|enterprise|workspace|payg/i.test(planLabel)));
  if (groups.length === 0 && !isInformational) return null;

  return {
    fetchedAt: Math.floor(nowMs),
    source: 'language-server',
    accountPlan: planLabel ?? (isInformational ? 'workspace-team-or-payg' : 'unknown'),
    isInformational,
    summaryText,
    groups,
    primary5h,
    primary7d,
  };
}

export interface LanguageServerEndpoint {
  baseUrl: string;
  csrfToken: string;
}

/** Resolves the officially injected loopback Antigravity Language Server endpoint from sidecar env. */
export function resolveLanguageServerEndpoint(env: NodeJS.ProcessEnv = process.env): LanguageServerEndpoint | null {
  const rawAddr = cleanText(env.ANTIGRAVITY_LS_ADDRESS, 128);
  const csrfToken = cleanText(env.ANTIGRAVITY_CSRF_TOKEN, 256);
  if (!rawAddr || !csrfToken) return null;
  const normalized = /^https?:\/\//i.test(rawAddr) ? rawAddr : `http://${rawAddr}`;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return { baseUrl: `${parsed.protocol}//${parsed.host}`, csrfToken };
  } catch {
    return null;
  }
}

export type LsQuotaFetcher = (
  env?: NodeJS.ProcessEnv,
  timeoutMs?: number,
  fetchImpl?: typeof fetch,
) => Promise<QuotaSnapshot | null>;

async function callLsJson(
  endpoint: LanguageServerEndpoint,
  method: string,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<unknown | null> {
  try {
    const res = await fetchImpl(`${endpoint.baseUrl}${LS_SERVICE_PREFIX}${method}`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-codeium-csrf-token': endpoint.csrfToken,
      },
      body: '{}',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) { void res.body?.cancel?.().catch(() => {}); return null; }
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

/** Fetches live quota from the local Antigravity Language Server without requiring standalone `agy` CLI. */
export async function fetchLanguageServerQuota(
  env: NodeJS.ProcessEnv = process.env,
  timeoutMs = 6000,
  fetchImpl: typeof fetch = fetch,
): Promise<QuotaSnapshot | null> {
  const endpoint = resolveLanguageServerEndpoint(env);
  if (!endpoint) return null;
  const [quotaResp, userStatusResp] = await Promise.all([
    callLsJson(endpoint, 'RetrieveUserQuotaSummary', timeoutMs, fetchImpl),
    callLsJson(endpoint, 'GetUserStatus', Math.min(timeoutMs, 3500), fetchImpl),
  ]);
  if (!quotaResp) return null;
  return parseLanguageServerQuota(quotaResp, userStatusResp, Date.now());
}

/** Builds cross-platform candidate paths for standalone `agy` CLI (PATH + macOS/Linux/Windows). */
export function resolveAgyBinaryCandidates(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): string[] {
  const joinFor = platform === 'win32' ? win32.join : posix.join;
  const pathSep = platform === 'win32' ? ';' : ':';
  const home = env.HOME || env.USERPROFILE || homedir();
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (p: string | null | undefined) => {
    if (p && !seen.has(p)) { seen.add(p); out.push(p); }
  };

  const names = platform === 'win32' ? ['agy.exe', 'agy.cmd', 'agy.bat'] : ['agy'];
  const pathVal = env.PATH || env.Path || '';
  for (const dir of pathVal.split(pathSep)) {
    const trimmed = dir.trim();
    if (!trimmed) continue;
    for (const name of names) push(joinFor(trimmed, name));
  }

  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA || joinFor(home, 'AppData', 'Local');
    for (const name of names) {
      push(joinFor(home, '.local', 'bin', name));
      push(joinFor(localAppData, 'Programs', 'Antigravity', 'resources', 'bin', name));
      push(joinFor(localAppData, 'Programs', 'Antigravity', 'resources', 'app', 'bin', name));
      push(joinFor(localAppData, 'Programs', 'Antigravity', 'bin', name));
    }
  } else {
    push(joinFor(home, '.local', 'bin', 'agy'));
    push('/opt/homebrew/bin/agy');
    push('/usr/local/bin/agy');
    push('/Applications/Antigravity.app/Contents/Resources/bin/agy');
    push('/Applications/Antigravity.app/Contents/Resources/app/bin/agy');
    push(joinFor(home, 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'bin', 'agy'));
    push(joinFor(home, 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'app', 'bin', 'agy'));
  }
  return out;
}
