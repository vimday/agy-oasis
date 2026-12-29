import { HookEventNameSchema, RulesPackSchema, ScenePresetSchema, type RuleBinding, type RulesPack } from '@agy-oasis/protocol';
import type { PackManager, RulesEngine } from '@agy-oasis/store';
import type { RuleEntry } from '@agy-oasis/studio-ui';
import { isSafeWebhookUrl } from '../rule-webhook.js';

const STUDIO_RULES_ID = 'studio-rules';

function invalidRule(message: string): never {
  throw Object.assign(new Error(message), { status: 400 });
}

function buildRuleAction(r: Record<string, unknown>) {
  const act = String(r.action ?? 'chime');
  const val = String(r.value ?? '');
  if (act === 'notify') return { type: 'notify' as const, title: 'Oasis', body: val || 'Event triggered' };
  if (act === 'scene') return { type: 'switchScene' as const, scene: ScenePresetSchema.parse(val) };
  if (act === 'webhook') {
    const checked = isSafeWebhookUrl(val);
    if (!checked.ok) return invalidRule(checked.error);
    return { type: 'webhook' as const, url: checked.url.toString() };
  }
  if (act === 'pianoArpeggio') {
    const notes = Array.isArray(r.notes)
      ? r.notes.map(Number).filter((n) => Number.isInteger(n) && n >= 21 && n <= 108)
      : [60, 64, 67, 72];
    return { type: 'pianoArpeggio' as const, notes: notes.length ? notes : [60, 64, 67, 72] };
  }
  if (act !== 'chime') return invalidRule('Unsupported rule action');
  return { type: 'chime' as const, slot: val.slice(0, 32) || 'complete', gain: 0.5 };
}

const STUDIO_COND_KEYS = new Set(['event', 'toolNamePattern', 'minDurationMs', 'minCtxPct', 'hasError']);

/** Studio cannot represent wildcard triggers, quietHours or compound actions. */
function toStudioRule(rule: RuleBinding): RuleEntry | null {
  const { id, enabled, when, then } = rule;
  const action = then[0];
  if (when.event === '*' || then.length !== 1 || !action) return null;
  if (Object.keys(when).some((key) => !STUDIO_COND_KEYS.has(key))) return null;
  const base = {
    id, enabled, event: when.event,
    ...(when.toolNamePattern ? { matchTool: when.toolNamePattern } : {}),
    ...(when.minDurationMs != null ? { minDurationMs: when.minDurationMs } : {}),
    ...(when.minCtxPct != null ? { minCtxPct: when.minCtxPct } : {}),
    ...(when.hasError !== undefined ? { hasError: when.hasError } : {}),
  };
  if (action.type === 'switchScene') return { ...base, action: 'scene', value: action.scene };
  if (action.type === 'notify') return { ...base, action: 'notify', value: action.body };
  if (action.type === 'webhook') return { ...base, action: 'webhook', value: action.url };
  if (action.type === 'chime') return { ...base, action: 'chime', value: rule.name };
  return null;
}

export function listStudioRules(packs: PackManager, opts?: { skipReload?: boolean }): RuleEntry[] {
  const current = packs.getPack<RulesPack>('rules', STUDIO_RULES_ID, { skipReload: opts?.skipReload })?.pack;
  return current?.rules.map(toStudioRule).filter((rule): rule is RuleEntry => rule !== null) ?? [];
}

export function saveStudioRules(
  packs: PackManager,
  rulesEngine: RulesEngine,
  rawRules: unknown,
): { ok: true; count: number } {
  if (!Array.isArray(rawRules)) return invalidRule('Expected a list of rules');
  const current = packs.getPack<RulesPack>('rules', STUDIO_RULES_ID)?.pack;
  const previous = new Map(current?.rules.map((rule) => [rule.id, rule]));
  const protectedRules = current?.rules.filter((rule) => !toStudioRule(rule)) ?? [];
  const ids = new Set(protectedRules.map((rule) => rule.id));
  const edits = rawRules.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return invalidRule('Invalid rule');
    const r = item as Record<string, unknown>;
    const id = String(r.id ?? `rule-${idx}`);
    if (ids.has(id)) return invalidRule('Duplicate or reserved rule ID');
    ids.add(id);
    const old = previous.get(id);
    const view = old && toStudioRule(old);
    const enabled = r.enabled !== false;
    const event = HookEventNameSchema.parse(r.event ?? 'Stop');
    const matchTool = typeof r.matchTool === 'string' ? r.matchTool.trim() || undefined : undefined;
    const minDurationMs = typeof r.minDurationMs === 'number' && Number.isFinite(r.minDurationMs) && r.minDurationMs >= 0 ? Math.round(r.minDurationMs) : undefined;
    const minCtxPct = typeof r.minCtxPct === 'number' && Number.isFinite(r.minCtxPct) && r.minCtxPct >= 0 && r.minCtxPct <= 100 ? r.minCtxPct : undefined;
    const hasError = typeof r.hasError === 'boolean' ? r.hasError : undefined;
    if (old && view && view.action === r.action && view.value === r.value &&
        view.event === event && view.matchTool === matchTool &&
        view.minDurationMs === minDurationMs && view.minCtxPct === minCtxPct && view.hasError === hasError) {
      // A toggle must retain the original action payload, cooldown, gain and notification title.
      return { ...old, enabled };
    }
    return {
      id, enabled,
      name: String(r.value || `Rule ${idx + 1}`).slice(0, 80),
      when: {
        event,
        ...(matchTool ? { toolNamePattern: matchTool } : {}),
        ...(minDurationMs != null ? { minDurationMs } : {}),
        ...(minCtxPct != null ? { minCtxPct } : {}),
        ...(hasError !== undefined ? { hasError } : {}),
      },
      then: [buildRuleAction(r)],
    };
  });

  // Keep the relative order of advanced actions and edited rules.
  const replacements = new Map(edits.map((edit) => [edit.id, edit]));
  const retained = (current?.rules ?? []).flatMap((rule) => {
    if (!toStudioRule(rule)) return [rule];
    const edit = replacements.get(rule.id);
    return edit ? [edit] : [];
  });
  const pack = RulesPackSchema.parse({
    schemaVersion: 1,
    kind: 'rules',
    meta: current?.meta ?? { id: STUDIO_RULES_ID, name: 'Studio Rules', version: '1.0.0' },
    rules: [...retained, ...edits.filter((edit) => !previous.has(edit.id))],
  });
  packs.savePack(pack);
  rulesEngine.setPacks(packs.getValidPacks<RulesPack>('rules').filter((p) => packs.isPackEnabled(p.meta.id)));
  return { ok: true, count: edits.length };
}
