import type {
  AccountQuotaBucket,
  AccountQuotaGroup,
  AccountRecord,
  AutoSwitchCandidateRank,
  AutoSwitchOptions,
} from './types.js';

export const AUTO_SWITCH_COOLDOWN_MS = 120_000;

export interface BucketStatus {
  bucketId: string;
  window: '5h' | 'weekly';
  rawFraction: number | null;
  effectiveFraction: number | null;
  resetTimeMs: number | null;
  isReset: boolean;
  tone: 'ok' | 'warning' | 'critical' | 'unknown';
}

export interface GroupQuotaSummary {
  key: string;
  displayName: string;
  shortName: string;
  buckets: BucketStatus[];
}

export interface AccountQuotaSummary {
  groups: GroupQuotaSummary[];
  lowestBucket: BucketStatus | null;
  hasResetBucket: boolean;
  overallTone: 'ok' | 'warning' | 'critical' | 'unknown';
}

export function quotaGroupMeta(
  group: { displayName?: string; buckets?: ReadonlyArray<{ bucketId?: string }> },
  index = 0,
): { key: string; shortName: string } {
  const displayName = String(group.displayName || '').trim();
  const bucketIds = (Array.isArray(group.buckets) ? group.buckets : []).map((b) => String(b.bucketId || '')).join(' ');
  const combined = `${displayName} ${bucketIds}`;
  if (/argon/i.test(combined)) return { key: 'argon', shortName: 'Argon' };
  if (/claude|gpt|openai|\b3p\b/i.test(combined)) return { key: 'claude', shortName: 'Claude / GPT' };
  if (/gemini/i.test(combined)) return { key: 'gemini', shortName: 'Gemini' };
  const slug = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return { key: slug || `group-${index}`, shortName: displayName || `Group ${index + 1}` };
}

export function resolveModelQuotaGroup(modelLabel = '', groups: ReadonlyArray<Partial<GroupQuotaSummary>> = []): string {
  let raw = modelLabel.trim();
  if (!raw) return '';
  if (/^orchestrator\b/i.test(raw)) {
    const inner = raw.match(/\(([^)]+)\)/);
    if (inner?.[1]) raw = inner[1].trim();
  }
  const hasGroups = groups.length > 0;
  const groupKeys = groups.map((g, i) => (g.key ? g.key : quotaGroupMeta(g, i).key));
  const hasArgon = !hasGroups || groupKeys.includes('argon');
  if (hasArgon && /argon/i.test(raw)) return 'argon';
  if (/claude|gpt|openai|\b3p\b/i.test(raw)) return 'claude';
  if (/gemini|orchestrator|argon/i.test(raw)) return 'gemini';
  return '';
}

export function normalizeModelCapability(label = ''): string {
  let raw = label.trim();
  if (!raw) return '';
  if (/^orchestrator\b/i.test(raw)) {
    const inner = raw.match(/\(([^)]+)\)/);
    if (inner?.[1]) raw = inner[1].trim();
  }
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(minimal|low|medium|high|xhigh|max|thinking|extra\s+high)\b/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/g, '$1-$2')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function accountBucketStatus(
  bucket: AccountQuotaBucket,
  now = Date.now(),
  opts: { isActive?: boolean; syncedAtMs?: number | null } = {},
): BucketStatus {
  const isActive = Boolean(opts.isActive);
  const syncedAtMs = typeof opts.syncedAtMs === 'number' && Number.isFinite(opts.syncedAtMs) ? opts.syncedAtMs : null;
  const rawFraction = typeof bucket.remainingFraction === 'number' && Number.isFinite(bucket.remainingFraction)
    ? Math.max(0, Math.min(1, bucket.remainingFraction))
    : null;
  const rawResetMs = typeof bucket.resetTimeMs === 'number' && Number.isFinite(bucket.resetTimeMs)
    ? bucket.resetTimeMs
    : null;
  const resetTimeMs = rawFraction != null && rawFraction >= 1 && bucket.description === '' ? null : rawResetMs;
  const window: '5h' | 'weekly' = bucket.window === 'weekly' || /weekly/i.test(bucket.bucketId || '') ? 'weekly' : '5h';
  const snapshotAfterReset = syncedAtMs != null && resetTimeMs != null && syncedAtMs >= resetTimeMs;
  const isReset = Boolean(
    !isActive
    && !snapshotAfterReset
    && resetTimeMs != null
    && now >= resetTimeMs
    && rawFraction != null
    && rawFraction < 1,
  );
  const effectiveFraction = isReset ? 1 : rawFraction;
  const tone: BucketStatus['tone'] = effectiveFraction == null
    ? 'unknown'
    : effectiveFraction < 0.1
      ? 'critical'
      : effectiveFraction < 0.25
        ? 'warning'
        : 'ok';
  return { bucketId: bucket.bucketId || '', window, rawFraction, effectiveFraction, resetTimeMs, isReset, tone };
}

export function summarizeAccountQuota(
  account: Pick<AccountRecord, 'groups' | 'syncedAtMs'>,
  now = Date.now(),
  opts: { isActive?: boolean; syncedAtMs?: number | null } = {},
): AccountQuotaSummary {
  const syncedAtMs = opts.syncedAtMs !== undefined ? opts.syncedAtMs : account.syncedAtMs;
  const seenKeys = new Set<string>();
  const groups: GroupQuotaSummary[] = (account.groups || []).map((g, idx) => {
    const meta = quotaGroupMeta(g, idx);
    let key = g.key || meta.key;
    if (seenKeys.has(key)) key = `${key}-${idx}`;
    seenKeys.add(key);
    return {
      key,
      displayName: g.displayName || meta.shortName,
      shortName: meta.shortName,
      buckets: (g.buckets || [])
        .filter((b) => b && b.disabled !== true)
        .map((b) => accountBucketStatus(b, now, { isActive: opts.isActive, syncedAtMs })),
    };
  });
  const allBuckets = groups.flatMap((g) => g.buckets);
  let lowestBucket: BucketStatus | null = null;
  for (const b of allBuckets) {
    if (b.effectiveFraction == null) continue;
    if (
      !lowestBucket
      || b.effectiveFraction < (lowestBucket.effectiveFraction ?? 1)
      || (b.effectiveFraction === lowestBucket.effectiveFraction && b.window === '5h' && lowestBucket.window !== '5h')
    ) {
      lowestBucket = b;
    }
  }
  const hasResetBucket = allBuckets.some((b) => b.isReset);
  const overallTone: AccountQuotaSummary['overallTone'] = allBuckets.some((b) => b.tone === 'critical')
    ? 'critical'
    : allBuckets.some((b) => b.tone === 'warning')
      ? 'warning'
      : lowestBucket != null
        ? 'ok'
        : 'unknown';
  return { groups, lowestBucket, hasResetBucket, overallTone };
}

function isFreeTier(account: AccountRecord): boolean {
  const txt = `${account.tier?.id || ''} ${account.tier?.name || ''}`.toLowerCase();
  return /\bfree\b|g1-free/.test(txt);
}

export function accountSupportsModel(account: AccountRecord, activeModel = '', depletedGroupKey = ''): boolean {
  const norm = normalizeModelCapability(activeModel);
  const summary = summarizeAccountQuota(account);
  const activeGroup = activeModel ? resolveModelQuotaGroup(activeModel, summary.groups) : '';
  const wantGroup = depletedGroupKey || activeGroup;
  const avail = (account.availableModels || []).map(normalizeModelCapability).filter(Boolean);
  if (norm && avail.length > 0) {
    const matched = avail.some((m) => m === norm || m.startsWith(`${norm}-`) || norm.startsWith(`${m}-`));
    if (!matched) return false;
  }
  const groupKeys = new Set(summary.groups.map((g) => g.key));
  if (wantGroup === 'gemini' && groupKeys.size > 0 && !groupKeys.has('gemini')) return false;
  if ((wantGroup === 'claude' || activeGroup === 'claude') && (groupKeys.size > 0 && !groupKeys.has('claude'))) return false;
  if ((wantGroup === 'claude' || activeGroup === 'claude') && isFreeTier(account) && !groupKeys.has('claude')) return false;
  if ((wantGroup === 'argon' || activeGroup === 'argon') && (!groupKeys.has('argon') || isFreeTier(account))) return false;
  if (norm && /gemini-4-(?:neon|carbon|argon)|\bargon\b|claude-opus/i.test(norm) && isFreeTier(account)) return false;
  return true;
}

export function rankAutoSwitchCandidates(
  accounts: ReadonlyArray<AccountRecord>,
  activeId = '',
  depletedGroupKey = '',
  now = Date.now(),
  options: AutoSwitchOptions = {},
): AutoSwitchCandidateRank[] {
  const cooldownMs = options.cooldownMs ?? AUTO_SWITCH_COOLDOWN_MS;
  if (typeof options.lastSwitchAtMs === 'number' && options.lastSwitchAtMs > 0 && now - options.lastSwitchAtMs < cooldownMs) {
    return [];
  }
  const minFraction = options.minFraction ?? 0.05;
  const mode = options.autoSwitchQuotaGroup ?? 'any';
  const activeModel = options.activeModel ?? '';
  const resolvedActiveGroup = activeModel ? resolveModelQuotaGroup(activeModel) : '';
  const targetGroupKey = mode === 'gemini' || mode === 'claude'
    ? mode
    : mode === 'active'
      ? (depletedGroupKey === 'gemini' && resolvedActiveGroup === 'argon' ? 'gemini' : (resolvedActiveGroup || depletedGroupKey))
      : depletedGroupKey;
  const effectiveActiveModel = (mode === 'gemini' || mode === 'claude')
    ? (resolvedActiveGroup === mode ? activeModel : '')
    : activeModel;
  const quarantinedHashes = options.quarantinedRefreshHashes;

  const eligible: AutoSwitchCandidateRank[] = [];
  for (const acct of accounts) {
    if (!acct || acct.id === activeId || acct.disabled || acct.quarantined || !acct.hasCredential) continue;
    if (acct.refreshHash && acct.invalidRefreshHash && acct.refreshHash === acct.invalidRefreshHash) continue;
    if (acct.credHash && acct.invalidCredHash && acct.credHash === acct.invalidCredHash) continue;
    if (quarantinedHashes && acct.refreshHash && quarantinedHashes.has(acct.refreshHash)) continue;
    if (!accountSupportsModel(acct, effectiveActiveModel, targetGroupKey)) continue;

    const summary = summarizeAccountQuota(acct, now);
    let targetGroup: GroupQuotaSummary | null = null;
    if (targetGroupKey) {
      const matching = summary.groups.find((g) => g.key === targetGroupKey);
      if (!matching && summary.groups.length > 0) continue;
      targetGroup = matching ?? null;
    } else {
      targetGroup = summary.groups[0] ?? null;
    }
    const buckets = targetGroup ? targetGroup.buckets : summary.groups.flatMap((g) => g.buckets);
    const b5 = buckets.find((b) => b.window === '5h');
    const bw = buckets.find((b) => b.window === 'weekly');
    if (b5 && b5.effectiveFraction != null && b5.effectiveFraction <= minFraction) continue;
    if (bw && bw.effectiveFraction != null && bw.effectiveFraction <= minFraction) continue;

    const score5h = b5?.effectiveFraction ?? (bw?.effectiveFraction ?? 0.5);
    const scoreWeekly = bw?.effectiveFraction ?? 1;
    const activeWeeklyReady = Boolean(
      bw
      && bw.resetTimeMs != null
      && bw.resetTimeMs > now
      && !bw.isReset
      && bw.effectiveFraction != null
      && bw.effectiveFraction < 1
      && bw.effectiveFraction >= 0.15
      && score5h >= 0.15,
    );
    eligible.push({ account: acct, score5h, scoreWeekly, activeWeeklyReady, lastUsedAtMs: acct.lastUsedAtMs || 0 });
  }

  eligible.sort((a, b) => {
    if (a.activeWeeklyReady !== b.activeWeeklyReady) return a.activeWeeklyReady ? -1 : 1;
    if (b.score5h !== a.score5h) return b.score5h - a.score5h;
    if (b.scoreWeekly !== a.scoreWeekly) return b.scoreWeekly - a.scoreWeekly;
    return a.lastUsedAtMs - b.lastUsedAtMs;
  });
  return eligible;
}

export function selectAutoSwitchCandidate(
  accounts: ReadonlyArray<AccountRecord>,
  activeId = '',
  depletedGroupKey = '',
  now = Date.now(),
  options: AutoSwitchOptions = {},
): AccountRecord | null {
  return rankAutoSwitchCandidates(accounts, activeId, depletedGroupKey, now, options)[0]?.account ?? null;
}
