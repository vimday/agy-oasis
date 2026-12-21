import { execFile } from 'node:child_process';
import { accessSync, constants as fsConstants } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { QuotaBucket, QuotaGroup, QuotaSnapshot } from '@agy-oasis/protocol';
import type { OasisDb } from '@agy-oasis/store';
import {
  fetchLanguageServerQuota,
  resolveAgyBinaryCandidates,
  resolveLanguageServerEndpoint,
  type LsQuotaFetcher,
} from './ls-quota.js';
import { weeklyPaceSummary } from './quota-burn.js';

const DEFAULT_COOLDOWN_MS = 60_000;
const DEFAULT_FAILURE_BACKOFF_MS = 12_000;
const DEFAULT_TIMEOUT_MS = 15_000;

function clampFraction(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.max(0, Math.min(1, v));
}

function normalizeResetTime(raw: unknown, remainingFraction: number): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Full 100% buckets omit reset_time or carry empty strings; preserve ISO if explicitly present and valid.
  if (remainingFraction >= 1 && !Number.isFinite(Date.parse(trimmed))) return null;
  return trimmed;
}

function parseBucketObject(raw: Record<string, unknown>, nowMs: number): QuotaBucket | null {
  const id = String(raw.id ?? raw.bucketId ?? '').trim();
  if (!id) return null;
  const windowStr = String(raw.window ?? (/weekly|7d/i.test(id) ? 'weekly' : /5h|five/i.test(id) ? '5h' : '')).trim();
  const remaining = clampFraction(raw.remaining_fraction ?? raw.remainingFraction);
  if (remaining == null) return null;
  const used = Number((1 - remaining).toFixed(4));
  const resetTime = normalizeResetTime(raw.reset_time ?? raw.resetTime, remaining);
  const resetMs = resetTime ? Date.parse(resetTime) : NaN;
  const pace =
    /weekly|7d/i.test(`${id} ${windowStr}`) && Number.isFinite(resetMs)
      ? weeklyPaceSummary({ bucketId: id, window: 'weekly', remainingFraction: remaining, resetTimeMs: resetMs }, nowMs)
      : null;

  return {
    id,
    label: String(raw.label ?? raw.name ?? (windowStr === 'weekly' ? 'Weekly' : windowStr === '5h' ? '5h' : id)),
    window: windowStr,
    remainingFraction: Number(remaining.toFixed(4)),
    usedFraction: used,
    resetTime,
    paceExpectedFraction: pace ? Number(pace.expectedRemainingFraction.toFixed(4)) : null,
  };
}

/**
 * Parses `agy usage --json` output defensively:
 * - Primary structured path: `command.data.groups[].buckets[]` (`remaining_fraction`, optional `reset_time` omitted on 100%-full buckets)
 * - Workspace Team / PAYG informational summaries (`isInformational: true`, `summaryText`)
 * - TSV `response` fallback (`Gemini Models\tFive Hour Limit Remaining\t91%\t...`)
 */
export function parseAgyUsageJson(rawInput: string | Record<string, unknown>, nowMs = Date.now()): QuotaSnapshot | null {
  let root: Record<string, unknown>;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      root = parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  } else if (rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)) {
    root = rawInput;
  } else {
    return null;
  }

  const cmd = root.command && typeof root.command === 'object' ? (root.command as Record<string, unknown>) : null;
  const cmdData = cmd?.data && typeof cmd.data === 'object' ? (cmd.data as Record<string, unknown>) : null;
  const rawGroups = Array.isArray(cmdData?.groups) ? (cmdData.groups as Record<string, unknown>[]) : [];
  const accountPlan = String(
    cmdData?.plan ?? cmdData?.plan_name ?? cmdData?.tier ?? cmdData?.billing_type ?? 'unknown',
  ).trim() || 'unknown';

  const groups: QuotaGroup[] = [];
  let primary5h: QuotaBucket | null = null;
  let primary7d: QuotaBucket | null = null;

  for (let i = 0; i < rawGroups.length; i++) {
    const g = rawGroups[i];
    if (!g || typeof g !== 'object') continue;
    const label = String(g.name ?? g.displayName ?? g.label ?? `Group ${i + 1}`).trim();
    const gid = String(g.id ?? label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) || `group-${i}`;
    const rawBuckets = Array.isArray(g.buckets) ? (g.buckets as Record<string, unknown>[]) : [];
    const buckets: QuotaBucket[] = [];
    for (const b of rawBuckets) {
      if (!b || typeof b !== 'object' || b.disabled === true) continue;
      const parsed = parseBucketObject(b, nowMs);
      if (!parsed) continue;
      buckets.push(parsed);
    }
    if (buckets.length > 0) {
      groups.push({ id: gid, label, buckets });
      const isGemini = /gemini/i.test(label) || /gemini/i.test(gid);
      if (isGemini || !primary5h || !primary7d) {
        for (const b of buckets) {
          const is5h = /5h|five/i.test(`${b.id} ${b.window}`);
          const isWeekly = /weekly|7d/i.test(`${b.id} ${b.window}`);
          if (is5h && (isGemini || !primary5h)) primary5h = b;
          if (isWeekly && (isGemini || !primary7d)) primary7d = b;
        }
      }
    }
  }

  // Fallback TSV response path when groups are absent
  const responseText = typeof root.response === 'string' ? root.response.trim() : '';
  if (groups.length === 0 && responseText) {
    const tsvBuckets: QuotaBucket[] = [];
    for (const line of responseText.split(/\r?\n/)) {
      const cols = line.split('\t');
      if (cols.length < 3 || !/gemini/i.test(cols[0])) continue;
      const label = cols[1].trim();
      const rawPct = cols[2].replace(/%/g, '').trim();
      if (!rawPct) continue;
      const pct = Number(rawPct);
      if (!Number.isFinite(pct)) continue;
      const remaining = Math.max(0, Math.min(1, pct / 100));
      const isWeekly = /weekly|7d/i.test(label);
      const is5h = /five hour|5h|5\s*hour/i.test(label);
      if (!isWeekly && !is5h) continue;
      const resetTime = cols.length >= 4 && cols[3].trim() ? cols[3].trim() : null;
      const bucket: QuotaBucket = {
        id: isWeekly ? 'gemini-weekly' : 'gemini-5h',
        label,
        window: isWeekly ? 'weekly' : '5h',
        remainingFraction: Number(remaining.toFixed(4)),
        usedFraction: Number((1 - remaining).toFixed(4)),
        resetTime,
        paceExpectedFraction: null,
      };
      tsvBuckets.push(bucket);
      if (is5h) primary5h = bucket;
      if (isWeekly) primary7d = bucket;
    }
    if (tsvBuckets.length > 0) {
      groups.push({ id: 'gemini', label: 'Gemini Models', buckets: tsvBuckets });
    }
  }

  // Workspace Team / PAYG informational summary handling (zero buckets is valid, not an error!)
  const summaryCandidate = String(
    cmdData?.summary ?? cmdData?.message ?? cmdData?.billing_summary ?? (groups.length === 0 ? responseText : ''),
  ).trim();
  const isWorkspaceOrPayg =
    groups.length === 0 &&
    Boolean(
      summaryCandidate ||
        /team|workspace|enterprise|payg|pay[-_\s]?as[-_\s]?you[-_\s]?go|credits|billing/i.test(
          `${accountPlan} ${summaryCandidate}`,
        ),
    );

  if (groups.length === 0 && !isWorkspaceOrPayg) {
    return null;
  }

  return {
    fetchedAt: Math.floor(nowMs),
    source: 'agy-cli',
    accountPlan: isWorkspaceOrPayg && accountPlan === 'unknown' ? 'workspace-team-or-payg' : accountPlan,
    isInformational: isWorkspaceOrPayg,
    summaryText: summaryCandidate || null,
    groups,
    primary5h,
    primary7d,
  };
}

export function hasExpiredResetWindow(snapshot: QuotaSnapshot | null | undefined, nowMs = Date.now()): boolean {
  if (!snapshot) return true;
  for (const bucket of [snapshot.primary5h, snapshot.primary7d]) {
    if (!bucket?.resetTime) continue;
    const ms = Date.parse(bucket.resetTime);
    if (Number.isFinite(ms) && ms <= nowMs) return true;
  }
  return false;
}

export type AgyUsageRunner = (binaryPath: string, timeoutMs: number) => Promise<string | null>;

function defaultRunAgyUsage(binaryPath: string, timeoutMs: number): Promise<string | null> {
  return new Promise((resolvePromise) => {
    const extraPath = `${join(homedir(), '.local', 'bin')}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin`;
    execFile(
      binaryPath, ['usage', '--json'],
      { timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024, windowsHide: true, env: { ...process.env, PATH: `${extraPath}:${process.env.PATH ?? ''}` } },
      (error, stdout) => resolvePromise(error || !stdout ? null : String(stdout)),
    );
  });
}

export function resolveAgyBinaryPath(candidates?: readonly string[], env: NodeJS.ProcessEnv = process.env): string | null {
  const mode = process.platform === 'win32' ? fsConstants.F_OK : fsConstants.X_OK;
  for (const p of candidates ?? resolveAgyBinaryCandidates(env)) {
    try { accessSync(p, mode); return p; } catch { /* try next */ }
  }
  return null;
}

export interface OfficialQuotaServiceOptions {
  db?: OasisDb | null;
  env?: NodeJS.ProcessEnv;
  accountEmail?: string;
  cooldownMs?: number;
  failureBackoffMs?: number;
  timeoutMs?: number;
  binaryPath?: string | null;
  runner?: AgyUsageRunner;
  lsQuotaFetcher?: LsQuotaFetcher | null;
}

/**
 * Event-driven Official Quota Service supporting local Antigravity Language Server
 * (`RetrieveUserQuotaSummary`) and `agy usage --json` fallback with TTL cache and `oasis.db` persistence.
 */
export class OfficialQuotaService {
  private readonly db: OasisDb | null;
  private readonly env: NodeJS.ProcessEnv;
  private readonly accountEmail: string;
  private readonly cooldownMs: number;
  private readonly failureBackoffMs: number;
  private readonly timeoutMs: number;
  private readonly binaryPathOverride: string | null | undefined;
  private readonly hasCustomRunner: boolean;
  private readonly runner: AgyUsageRunner;
  private readonly lsQuotaFetcher: LsQuotaFetcher | null;

  private latest: QuotaSnapshot | null = null;
  private lastSuccessAt = 0;
  private lastFailureAt = 0;
  private inFlight: Promise<QuotaSnapshot | null> | null = null;

  constructor(options: OfficialQuotaServiceOptions = {}) {
    this.db = options.db ?? null;
    this.env = options.env ?? process.env;
    this.accountEmail = (options.accountEmail ?? '__official__').trim().toLowerCase() || '__official__';
    this.cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    this.failureBackoffMs = options.failureBackoffMs ?? DEFAULT_FAILURE_BACKOFF_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.binaryPathOverride = options.binaryPath;
    this.hasCustomRunner = Boolean(options.runner);
    this.runner = options.runner ?? defaultRunAgyUsage;
    const explicitCliOnly = options.lsQuotaFetcher === undefined && (options.binaryPath !== undefined || this.hasCustomRunner);
    this.lsQuotaFetcher = options.lsQuotaFetcher === null || explicitCliOnly ? null : (options.lsQuotaFetcher ?? fetchLanguageServerQuota);
    this.hydrateFromDb();
  }

  private hydrateFromDb(): void {
    if (!this.db) return;
    const snapshots = this.db.listQuotaSnapshots();
    const match = snapshots.find((s) => s.accountEmail === this.accountEmail)
      ?? (this.accountEmail === '__official__' ? snapshots[0] : undefined);
    if (match?.official && typeof match.official === 'object') {
      const candidate = match.official as unknown as QuotaSnapshot;
      if (typeof candidate.fetchedAt === 'number' && !hasExpiredResetWindow(candidate)) {
        this.latest = candidate;
        this.lastSuccessAt = candidate.fetchedAt;
      }
    }
  }

  getLatest(): QuotaSnapshot | null {
    return this.latest && !hasExpiredResetWindow(this.latest) ? structuredClone(this.latest) : null;
  }

  shouldRefreshOnFocus(nowMs = Date.now()): boolean {
    if (!this.latest) return true;
    return hasExpiredResetWindow(this.latest, nowMs) || nowMs - this.lastSuccessAt >= this.cooldownMs;
  }

  async refreshIfNeeded(options: { force?: boolean; nowMs?: number } = {}): Promise<QuotaSnapshot | null> {
    const force = options.force === true;
    const nowMs = options.nowMs ?? Date.now();
    if (this.inFlight) return this.inFlight;
    const expired = hasExpiredResetWindow(this.latest, nowMs);
    if (!force && !expired && this.latest && nowMs - this.lastSuccessAt < this.cooldownMs) return this.getLatest();
    if (!force && nowMs - this.lastFailureAt < this.failureBackoffMs) return this.getLatest();

    const canLs = Boolean(this.lsQuotaFetcher && (this.lsQuotaFetcher !== fetchLanguageServerQuota || resolveLanguageServerEndpoint(this.env)));
    const binary = this.binaryPathOverride !== undefined ? this.binaryPathOverride : resolveAgyBinaryPath(undefined, this.env);
    if (!canLs && !binary) {
      this.lastFailureAt = nowMs;
      return this.getLatest();
    }

    const run = async (): Promise<QuotaSnapshot | null> => {
      try {
        let parsed: QuotaSnapshot | null = null;
        if (canLs && this.lsQuotaFetcher) {
          parsed = await this.lsQuotaFetcher(this.env, Math.min(this.timeoutMs, 8000)).catch(() => null);
        }
        if (!parsed && binary) {
          const raw = await this.runner(binary, this.timeoutMs);
          parsed = raw ? parseAgyUsageJson(raw, Date.now()) : null;
        }
        if (!parsed) {
          this.lastFailureAt = Date.now();
          return this.getLatest();
        }
        this.latest = parsed;
        this.lastSuccessAt = parsed.fetchedAt;
        if (this.db) {
          this.db.upsertQuotaSnapshot({
            accountEmail: this.accountEmail, observedAtMs: parsed.fetchedAt,
            groups: parsed.groups, buckets: parsed.groups.flatMap((g) => g.buckets),
            official: parsed as unknown as Record<string, unknown>,
          });
        }
        return this.getLatest();
      } catch {
        this.lastFailureAt = Date.now();
        return this.getLatest();
      }
    };

    const job = run().finally(() => { if (this.inFlight === job) this.inFlight = null; });
    this.inFlight = job;
    return job;
  }
}
