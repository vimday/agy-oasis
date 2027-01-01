import {
  normalizeHookError,
  type HookEventEnvelope,
  type RuleAction,
  type RuleBinding,
  type RuleCondition,
  type RulesPack,
} from '@agy-oasis/protocol';

export interface RuleEvalContext {
  event: HookEventEnvelope;
  durationMs?: number;
  ctxPct?: number | null;
  nowMs?: number;
}

export interface TriggeredRuleAction {
  packId: string;
  ruleId: string;
  ruleName: string;
  action: RuleAction;
  triggeredAtMs: number;
}

export interface RulesEngineOptions {
  maxActionsPerMinute?: number;
}

/**
 * Safe glob-like tool name matcher (`*` wildcard, pipe-separated alternatives, case-insensitive)
 * avoiding arbitrary ReDoS regex compilation on untrusted pack strings.
 */
export function matchesToolPattern(toolName: string | undefined, pattern: string | undefined): boolean {
  if (!pattern || !pattern.trim()) return true;
  if (!toolName) return false;
  const candidate = toolName.trim().toLowerCase();
  const branches = pattern.split('|').map((s) => s.trim().toLowerCase()).filter(Boolean);
  for (const branch of branches) {
    if (branch === '*') return true;
    const parts = branch.split('*');
    if (parts.length === 1) {
      if (candidate === branch) return true;
      continue;
    }
    let pos = 0;
    let ok = true;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      if (i === 0) {
        if (!candidate.startsWith(part)) { ok = false; break; }
        pos = part.length;
      } else if (i === parts.length - 1) {
        if (!candidate.endsWith(part) || candidate.length - part.length < pos) { ok = false; break; }
        pos = candidate.length;
      } else {
        const idx = candidate.indexOf(part, pos);
        if (idx < 0) { ok = false; break; }
        pos = idx + part.length;
      }
    }
    if (ok) return true;
  }
  return false;
}

export function isWithinQuietHours(
  nowMs: number,
  quietHours: { startHour: number; endHour: number },
): boolean {
  const hour = new Date(nowMs).getHours();
  const { startHour, endHour } = quietHours;
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    return hour >= startHour && hour < endHour;
  }
  // Overnight wrap (e.g., 23..7)
  return hour >= startHour || hour < endHour;
}

export function matchesRuleCondition(cond: RuleCondition, ctx: RuleEvalContext): boolean {
  const { event, durationMs, ctxPct, nowMs = Date.now() } = ctx;
  if (cond.event !== '*' && cond.event !== event.hookEventName) return false;

  const toolName = event.toolCall?.name ?? event.toolName;
  if (cond.toolNamePattern && !matchesToolPattern(toolName, cond.toolNamePattern)) return false;

  if (cond.minDurationMs != null) {
    if (durationMs == null || !Number.isFinite(durationMs) || durationMs < cond.minDurationMs) return false;
  }

  if (cond.minCtxPct != null) {
    if (ctxPct == null || !Number.isFinite(ctxPct) || ctxPct < cond.minCtxPct) return false;
  }

  if (cond.maxCtxPct != null) {
    if (ctxPct == null || !Number.isFinite(ctxPct) || ctxPct > cond.maxCtxPct) return false;
  }

  if (cond.hasError !== undefined) {
    const hasErr = Boolean(normalizeHookError(event.error));
    if (hasErr !== cond.hasError) return false;
  }

  if (cond.quietHours) {
    // If rule defines quietHours, suppress firing during quiet hours unless explicitly matching non-acoustic actions?
    // Wait: quietHours on a rule condition means "do NOT fire during quietHours" OR "only match outside quietHours".
    // Standard semantics in Oasis: skip rule firing while within configured quietHours window.
    if (isWithinQuietHours(nowMs, cond.quietHours)) return false;
  }

  return true;
}

export class RulesEngine {
  private packs: RulesPack[] = [];
  private readonly lastFiredByRule = new Map<string, number>();
  private readonly recentActionTimestamps: number[] = [];
  private readonly maxActionsPerMinute: number;

  constructor(options: RulesEngineOptions = {}) {
    this.maxActionsPerMinute = options.maxActionsPerMinute ?? 60;
  }

  setPacks(packs: readonly RulesPack[]): void {
    this.packs = [...packs];
    const activeIds = new Set<string>();
    for (const pack of this.packs) for (const r of pack.rules) activeIds.add(`${pack.meta.id}:${r.id}`);
    for (const id of this.lastFiredByRule.keys()) if (!activeIds.has(id)) this.lastFiredByRule.delete(id);
  }

  getPacks(): readonly RulesPack[] {
    return this.packs;
  }

  resetRateLimits(): void {
    this.lastFiredByRule.clear();
    this.recentActionTimestamps.length = 0;
  }

  evaluate(ctx: RuleEvalContext): TriggeredRuleAction[] {
    const nowMs = ctx.nowMs ?? Date.now();
    this.pruneWindow(nowMs);
    const triggered: TriggeredRuleAction[] = [];

    for (const pack of this.packs) {
      for (const rule of pack.rules) {
        if (!rule.enabled) continue;
        if (!this.canFireRule(pack.meta.id, rule, nowMs)) continue;
        if (!matchesRuleCondition(rule.when, { ...ctx, nowMs })) continue;

        let emittedAny = false;
        for (const action of rule.then) {
          if (this.recentActionTimestamps.length >= this.maxActionsPerMinute) {
            break;
          }
          this.recentActionTimestamps.push(nowMs);
          triggered.push({
            packId: pack.meta.id,
            ruleId: rule.id,
            ruleName: rule.name,
            action,
            triggeredAtMs: nowMs,
          });
          emittedAny = true;
        }
        if (emittedAny) {
          this.lastFiredByRule.set(`${pack.meta.id}:${rule.id}`, nowMs);
        }
      }
    }

    return triggered;
  }

  private canFireRule(packId: string, rule: RuleBinding, nowMs: number): boolean {
    if (rule.cooldownMs <= 0) return true;
    const prev = this.lastFiredByRule.get(`${packId}:${rule.id}`);
    if (prev == null) return true;
    return nowMs - prev >= rule.cooldownMs;
  }

  private pruneWindow(nowMs: number): void {
    const cutoff = nowMs - 60_000;
    while (this.recentActionTimestamps.length > 0 && this.recentActionTimestamps[0] < cutoff) {
      this.recentActionTimestamps.shift();
    }
  }
}
