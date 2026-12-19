import { RulesPackSchema, type RulesPack } from '@agy-oasis/protocol';
import type { PackManager, RulesEngine } from '@agy-oasis/store';

export interface StudioRuleView {
  id: string;
  event: string;
  matchTool?: string;
  action: 'chime' | 'notify' | 'scene';
  value: string;
  enabled: boolean;
}

function buildRuleAction(r: Record<string, unknown>) {
  const act = String(r.action ?? 'chime');
  const val = String(r.value ?? '');
  if (act === 'notify') return { type: 'notify' as const, title: 'Oasis', body: val || 'Event triggered' };
  if (act === 'scene') {
    const scene = val === 'zen' || val === 'stage' ? val : 'studio';
    return { type: 'switchScene' as const, scene };
  }
  if (act === 'pianoArpeggio') {
    const notes = Array.isArray(r.notes)
      ? r.notes.map(Number).filter((n) => Number.isInteger(n) && n >= 21 && n <= 108)
      : [60, 64, 67, 72];
    return { type: 'pianoArpeggio' as const, notes: notes.length ? notes : [60, 64, 67, 72] };
  }
  return { type: 'chime' as const, slot: val.slice(0, 32) || 'complete', gain: 0.5 };
}

export function listStudioRules(rulesEngine: RulesEngine): StudioRuleView[] {
  return rulesEngine.getPacks().flatMap((pack) =>
    pack.rules.map((r) => {
      const firstType = r.then[0]?.type;
      const action = firstType === 'notify' ? 'notify' : firstType === 'switchScene' ? 'scene' : 'chime';
      return {
        id: r.id,
        event: r.when.event === '*' ? 'Stop' : r.when.event,
        matchTool: r.when.toolNamePattern,
        action,
        value: r.name,
        enabled: r.enabled,
      };
    }),
  );
}

export function saveStudioRules(
  packs: PackManager,
  rulesEngine: RulesEngine,
  rawRules: unknown,
): { ok: true; count: number } {
  const rulesPack = RulesPackSchema.parse({
    schemaVersion: 1,
    kind: 'rules',
    meta: { id: 'studio-rules', name: 'Studio Rules', version: '1.0.0' },
    rules: Array.isArray(rawRules)
      ? rawRules.map((item, idx) => {
          const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            id: String(r.id ?? `rule-${idx}`),
            name: String(r.value ?? `Rule ${idx + 1}`),
            enabled: r.enabled !== false,
            when: {
              event: typeof r.event === 'string' ? r.event : 'Stop',
              ...(typeof r.matchTool === 'string' && r.matchTool.trim()
                ? { toolNamePattern: r.matchTool.trim() }
                : {}),
            },
            then: [buildRuleAction(r)],
          };
        })
      : [],
  });
  packs.savePack(rulesPack);
  rulesEngine.setPacks(packs.getValidPacks<RulesPack>('rules'));
  return { ok: true, count: rulesPack.rules.length };
}
