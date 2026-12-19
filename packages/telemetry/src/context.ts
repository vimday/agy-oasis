import type { ContextBreakdown } from '@agy-oasis/protocol';
import type { DecodedGeneration } from './protobuf.js';
import type { CheckpointSummary } from './ro-sqlite.js';

export interface ApportionedContextChild {
  label: string;
  reportedTokens: number;
  tokens: number;
  percent: number | null;
}

export interface ApportionedContextCategory {
  key: string;
  label: string;
  reportedTokens?: number;
  tokens: number;
  estimated?: boolean;
  percent: number | null;
  tone: 'active' | 'free';
  children?: ApportionedContextChild[];
}

export interface ContextSnapshotResult {
  usedTokens: number;
  maxTokens: number | null;
  reportedMaxTokens: number | null;
  estimatedUsedTokens: number | null;
  usedPercent: number | null;
  freePercent: number | null;
  categories: ApportionedContextCategory[];
  compactedPending: boolean;
  preCompactUsedTokens: number | null;
  preCompactPercent: number | null;
  source: 'post-compact-estimate' | 'provider-usage' | 'client-estimate' | 'transcript';
}

export interface ModelContextEntry {
  key: string;
  role: '' | 'execution' | 'planner';
  shortName: string;
  fullName: string;
  usedTokens: number;
  maxTokens: number | null;
  usedPercent: number | null;
  compactions: number;
  isCurrent: boolean;
}

const hasProviderUsage = (g: DecodedGeneration | null | undefined): boolean =>
  g?.providerInputTokens != null && Number.isFinite(g.providerInputTokens) && g.providerInputTokens > 0;

const hasLandedContext = (g: DecodedGeneration | null | undefined): boolean =>
  hasProviderUsage(g) || Boolean(g?.context && g.stepIndices.length > 0);

export function contextGenerations(generations: readonly DecodedGeneration[] = []): DecodedGeneration[] {
  const landed = generations.filter(hasLandedContext);
  return landed.length ? landed : generations.filter((g) => Boolean(g?.context));
}

export function priorContextCapacity(
  generation: DecodedGeneration | null | undefined,
  generations: readonly DecodedGeneration[],
): number | null {
  if (!generation?.modelName || (generation.context?.maxTokens ?? 0) > 0) return null;
  const capacities = new Set<number>();
  for (const earlier of generations) {
    if (earlier === generation) break;
    if (
      earlier.modelName === generation.modelName &&
      earlier.role === generation.role &&
      earlier.modelEnum === generation.modelEnum &&
      (earlier.context?.maxTokens ?? 0) > 0
    ) {
      capacities.add(earlier.context!.maxTokens);
    }
  }
  return capacities.size === 1 ? (capacities.values().next().value ?? null) : null;
}

/** Largest-remainder apportionment guaranteeing exact preservation of `targetTotal`. */
export function apportionCounts(weights: readonly number[], targetTotal: number): number[] {
  const totalWeight = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (!(totalWeight > 0) || !(targetTotal > 0)) return weights.map(() => 0);
  const exact = weights.map((w) => (targetTotal * Math.max(0, w)) / totalWeight);
  const counts = exact.map(Math.floor);
  const order = exact
    .map((value, index) => ({ index, remainder: value - counts[index] }))
    .sort((a, b) => b.remainder - a.remainder);
  const remaining = Math.round(targetTotal) - counts.reduce((sum, c) => sum + c, 0);
  for (let i = 0; i < remaining; i++) {
    counts[order[i % order.length].index]++;
  }
  return counts;
}

const normLabel = (v: string | undefined): string => String(v || '').trim().toLowerCase();

/**
 * Provider-reconciled context window snapshot with largest-remainder category apportionment,
 * `System Prompt -> skills` top-level promotion, and post-compaction estimation.
 */
export function contextSnapshot(
  generation: DecodedGeneration | null | undefined,
  fallbackTokens = 0,
  latestCheckpoint: CheckpointSummary | null = null,
  priorCapacity: number | null = null,
): ContextSnapshotResult {
  const metadata = generation?.context ?? null;
  const reportedMaxTokens = (metadata?.maxTokens ?? 0) > 0 ? metadata!.maxTokens : priorCapacity;
  const hasActual = hasProviderUsage(generation);
  const actual = generation?.providerInputTokens ?? 0;
  const estimatedUsedTokens = metadata?.usedTokens ?? null;
  const baseUsedTokens = hasActual ? actual : Math.max(0, estimatedUsedTokens ?? fallbackTokens);

  const rawGroups = (metadata?.categories ?? [])
    .flatMap((group) => {
      const skillChildren =
        group.label === 'System Prompt' && Array.isArray(group.children)
          ? group.children.filter((c) => c?.label === 'skills' && Number.isFinite(c.tokens) && c.tokens > 0)
          : [];
      if (!skillChildren.length) return [group];
      const skillTokens = skillChildren.reduce((sum, c) => sum + c.tokens, 0);
      const remainingChildren = group.children.filter((c) => c?.label !== 'skills');
      return [
        { ...group, children: remainingChildren, tokens: Math.max(0, group.tokens - skillTokens) },
        { key: 'skills', label: 'Skills', tokens: skillTokens, children: [], tone: 'active' as const },
      ];
    })
    .filter((g) => Number.isFinite(g.tokens) && g.tokens > 0);

  const genMaxStep =
    generation?.stepIndices && generation.stepIndices.length > 0 ? Math.max(...generation.stepIndices) : -1;
  const isPostCompact = Boolean(
    latestCheckpoint &&
      Number.isFinite(latestCheckpoint.stepIndex) &&
      latestCheckpoint.stepIndex > genMaxStep &&
      genMaxStep >= 0 &&
      baseUsedTokens > 0,
  );

  let usedTokens = baseUsedTokens;
  let groups = rawGroups;
  let compactedPending = false;
  let preCompactUsedTokens: number | null = null;
  let preCompactPercent: number | null = null;

  if (isPostCompact && latestCheckpoint) {
    const summaryEst =
      latestCheckpoint.summaryTokens > 0
        ? latestCheckpoint.summaryTokens
        : Math.min(Math.round(baseUsedTokens * 0.12), 12_000);
    const nonMessages = rawGroups.filter((g) => !/^(?:chat\s+)?messages$/i.test(String(g.label || '')));
    const fixedTokens = nonMessages.length
      ? nonMessages.reduce((sum, g) => sum + Math.max(0, g.tokens), 0)
      : Math.min(Math.round(baseUsedTokens * 0.12), 18_000);
    const estTotal = fixedTokens + summaryEst;
    if (estTotal < baseUsedTokens) {
      compactedPending = true;
      preCompactUsedTokens = baseUsedTokens;
      const baseMax = reportedMaxTokens != null && baseUsedTokens <= reportedMaxTokens ? reportedMaxTokens : null;
      preCompactPercent = baseMax ? Number(((baseUsedTokens / baseMax) * 100).toFixed(1)) : null;
      usedTokens = estTotal;
      groups = nonMessages.length
        ? [...nonMessages, { key: 'messages-compacted', label: 'Chat Messages', tokens: summaryEst, children: [], tone: 'active' }]
        : [];
    }
  }

  const maxTokens = reportedMaxTokens != null && usedTokens <= reportedMaxTokens ? reportedMaxTokens : null;
  const pct = (tokens: number): number | null => (maxTokens ? Number(((tokens / maxTokens) * 100).toFixed(1)) : null);
  const total = groups.reduce((sum, g) => sum + Math.max(0, g.tokens), 0);
  const counts = total > 0 ? apportionCounts(groups.map((g) => g.tokens), usedTokens) : groups.map(() => 0);

  const categories: ApportionedContextCategory[] = groups.map((group, index) => {
    const tokens = total > 0 ? counts[index] : group.tokens;
    const validChildren = (group.children ?? [])
      .map((c) => ({ label: String(c?.label || '').trim(), tokens: Number(c?.tokens) }))
      .filter((c) => c.label && Number.isFinite(c.tokens) && c.tokens > 0);
    const parentLabel = normLabel(group.label);
    const effectiveChildren =
      validChildren.length === 1 && normLabel(validChildren[0].label) === parentLabel ? [] : validChildren;

    let children: ApportionedContextChild[] = [];
    if (effectiveChildren.length > 0 && tokens > 0) {
      const childCounts = apportionCounts(effectiveChildren.map((c) => c.tokens), tokens);
      children = effectiveChildren
        .map((c, ci) => ({
          label: c.label,
          reportedTokens: c.tokens,
          tokens: childCounts[ci],
          percent: pct(childCounts[ci]),
        }))
        .filter((c) => c.tokens > 0)
        .sort((a, b) => b.tokens - a.tokens);
      if (children.length === 1 && normLabel(children[0].label) === parentLabel) children = [];
    }

    return {
      key: group.key,
      label: group.label,
      reportedTokens: group.tokens,
      tokens,
      estimated: true,
      percent: pct(tokens),
      tone: group.tone,
      children,
    };
  });

  if (!categories.length && usedTokens > 0) {
    categories.push({
      key: 'input',
      label: 'Input Context',
      tokens: usedTokens,
      estimated: !hasActual || compactedPending,
      percent: pct(usedTokens),
      tone: 'active',
    });
  }
  const freeTokens = maxTokens == null ? null : maxTokens - usedTokens;
  if (freeTokens != null) {
    categories.push({ key: 'free', label: 'Free Space', tokens: freeTokens, percent: pct(freeTokens), tone: 'free' });
  }

  return {
    usedTokens, maxTokens, reportedMaxTokens, estimatedUsedTokens,
    usedPercent: pct(usedTokens), freePercent: freeTokens == null ? null : pct(freeTokens),
    categories, compactedPending, preCompactUsedTokens, preCompactPercent,
    source: compactedPending ? 'post-compact-estimate' : hasActual ? 'provider-usage' : metadata ? 'client-estimate' : 'transcript',
  };
}

export function shortModelName(name: string | undefined): string {
  const clean = String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  if (!clean) return 'Unknown';
  const g4 = clean.match(/^gemini[\s-]+4[\s-]+([a-z0-9]+)/i);
  if (g4) return g4[1].charAt(0).toUpperCase() + g4[1].slice(1).toLowerCase();
  const gVer = clean.match(/^gemini[\s-]+(\d+(?:\.\d+)?)[\s-]+(pro|flash)/i);
  if (gVer) return `${gVer[1]} ${gVer[2].charAt(0).toUpperCase()}${gVer[2].slice(1).toLowerCase()}`;
  return clean.replace(/-(?:high|xhigh|medium|low|trial|n)$/i, '');
}

export function modelContexts(
  generations: readonly DecodedGeneration[] = [],
  checkpointSteps: readonly number[] = [],
  postCompactSnapshot: ContextSnapshotResult | null = null,
): { models: ModelContextEntry[]; hasOrchestrator: boolean; compactions: number } {
  const hasUsage = (g: DecodedGeneration): boolean =>
    Boolean(g.modelName) && (hasProviderUsage(g) || (g.context?.usedTokens ?? 0) > 0);
  const roleEvidence = generations.filter(hasUsage);
  const knownExecEnum = roleEvidence.find((g) => g.executionModelEnum)?.executionModelEnum ?? null;
  const hasOrchestrator =
    Boolean(knownExecEnum) ||
    roleEvidence.some((g) => g.role === 'execution' || g.role === 'planner' || /orchestrator/i.test(g.modelName));
  const valid = contextGenerations(generations).filter(hasUsage);
  const map = new Map<string, ModelContextEntry>();
  let lastKey = '';

  for (const g of valid) {
    const used = hasProviderUsage(g) ? (g.providerInputTokens as number) : (g.context?.usedTokens ?? 0);
    const rawMax = (g.context?.maxTokens ?? 0) > 0 ? g.context!.maxTokens : null;
    const maxTokens = rawMax != null && used <= rawMax ? rawMax : null;
    const inferredRole: '' | 'execution' | 'planner' =
      g.role || (knownExecEnum && g.modelEnum ? (g.modelEnum === knownExecEnum ? 'execution' : 'planner') : '');
    const role: '' | 'execution' | 'planner' = hasOrchestrator ? (inferredRole || 'planner') : '';
    const shortName = shortModelName(g.modelName);
    const key = `${role}:${shortName.toLowerCase()}`;
    const prev = map.get(key);
    let compactions = prev?.compactions ?? 0;
    if (hasLandedContext(g) && prev && prev.usedTokens > 0 && used < prev.usedTokens * 0.72 && prev.usedTokens - used > 30_000) {
      compactions++;
    }
    const inherited = rawMax == null && prev?.fullName === g.modelName ? prev.maxTokens : null;
    const resolvedMax = maxTokens ?? (inherited != null && inherited > 0 && inherited >= used ? inherited : null);
    map.set(key, {
      key,
      role,
      shortName,
      fullName: g.modelName,
      usedTokens: used,
      maxTokens: resolvedMax,
      usedPercent: resolvedMax ? Number(((used / resolvedMax) * 100).toFixed(1)) : null,
      compactions,
      isCurrent: false,
    });
    lastKey = key;
  }

  const models = [...map.values()].map((entry) => {
    const isCurrent = entry.key === lastKey;
    if (isCurrent && postCompactSnapshot?.compactedPending && postCompactSnapshot.usedTokens > 0) {
      const resolvedMax = postCompactSnapshot.maxTokens ?? entry.maxTokens;
      return {
        ...entry,
        isCurrent,
        usedTokens: postCompactSnapshot.usedTokens,
        maxTokens: resolvedMax,
        usedPercent: resolvedMax ? Number(((postCompactSnapshot.usedTokens / resolvedMax) * 100).toFixed(1)) : entry.usedPercent,
      };
    }
    return { ...entry, isCurrent };
  });
  const detectedCompactions = models.reduce((s, e) => s + e.compactions, 0);
  const compactions = Math.max(checkpointSteps.length, detectedCompactions);
  if (models.length === 1 && compactions > models[0].compactions) models[0].compactions = compactions;
  return { models, hasOrchestrator, compactions };
}

/** Projects a reconciled `ContextSnapshotResult` into the canonical protocol `ContextBreakdown`. */
export function toProtocolContextBreakdown(
  snap: ContextSnapshotResult,
  compactionCount = 0,
  lastCompactionAt: string | null = null,
): ContextBreakdown {
  let systemTokens = 0;
  let rulesTokens = 0;
  let skillsTokens = 0;
  let historyTokens = 0;
  let toolsTokens = 0;
  let attachmentsTokens = 0;

  for (const cat of snap.categories) {
    if (cat.tone === 'free') continue;
    const lbl = normLabel(cat.label);
    if (lbl.includes('skill')) skillsTokens += cat.tokens;
    else if (lbl.includes('rule') || lbl.includes('workflow') || lbl.includes('memory')) rulesTokens += cat.tokens;
    else if (lbl.includes('system')) systemTokens += cat.tokens;
    else if (lbl.includes('tool') || lbl.includes('mcp')) toolsTokens += cat.tokens;
    else if (lbl.includes('attach') || lbl.includes('file') || lbl.includes('context')) attachmentsTokens += cat.tokens;
    else historyTokens += cat.tokens;
  }
  const maxTokens = snap.maxTokens ?? snap.reportedMaxTokens ?? 1_000_000;
  return {
    systemTokens: Math.round(systemTokens), rulesTokens: Math.round(rulesTokens),
    skillsTokens: Math.round(skillsTokens), historyTokens: Math.round(historyTokens),
    toolsTokens: Math.round(toolsTokens), attachmentsTokens: Math.round(attachmentsTokens),
    totalTokens: Math.round(snap.usedTokens), maxTokens: Math.max(1, Math.round(maxTokens)),
    usagePct: Math.min(100, Math.max(0, snap.usedPercent ?? (maxTokens > 0 ? Number(((snap.usedTokens / maxTokens) * 100).toFixed(1)) : 0))),
    compactionCount, lastCompactionAt, reconciled: snap.source === 'provider-usage',
  };
}
