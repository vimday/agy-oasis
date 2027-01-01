import { useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { RuleEntry, StudioSnapshot } from '../types.js';
import { IconTrash } from './Icons.js';

interface AtelierRulesCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus?: (msg: string) => void;
  t: TranslatorFn;
}

const HOOK_EVENTS: RuleEntry['event'][] = [
  'SessionStart', 'PreInvocation', 'PreToolUse', 'PostToolUse', 'PostInvocation', 'Stop',
];
const RULE_ACTIONS: RuleEntry['action'][] = ['chime', 'notify', 'webhook', 'scene'];

const RULE_RECIPES: ReadonlyArray<{
  key: 'oasis.rules.recipeLongTask' | 'oasis.rules.recipeHighCtx' | 'oasis.rules.recipeError';
  build: () => Omit<RuleEntry, 'id'>;
}> = [
  { key: 'oasis.rules.recipeLongTask', build: () => ({ event: 'Stop', minDurationMs: 120_000, action: 'notify', value: 'Long task finished (> 2m)', enabled: true }) },
  { key: 'oasis.rules.recipeHighCtx', build: () => ({ event: 'PostInvocation', minCtxPct: 85, action: 'notify', value: 'Context ≥ 85% — consider /compact', enabled: true }) },
  { key: 'oasis.rules.recipeError', build: () => ({ event: 'PostToolUse', hasError: true, action: 'notify', value: 'Tool error detected', enabled: true }) },
];

export function AtelierRulesCard({ snapshot, onLocalPatch, onStatus, t }: AtelierRulesCardProps) {
  const studioApi = useStudioApi();
  const [event, setEvent] = useState<RuleEntry['event']>('Stop');
  const isToolEvent = event === 'PreToolUse' || event === 'PostToolUse';
  const [matchTool, setMatchTool] = useState('');
  const defaultChime = t('oasis.atelier.defaultRuleValue', 'Completion chime');
  const [action, setAction] = useState<RuleEntry['action']>('chime');
  const [value, setValue] = useState(() => defaultChime);
  const [scene, setScene] = useState(snapshot.scene);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  const handleActionChange = (next: RuleEntry['action']) => {
    setAction(next);
    if (next === 'webhook') {
      if (!/^https?:\/\//i.test(value.trim())) setValue('');
    } else if (next === 'chime' && !value.trim()) {
      setValue(defaultChime);
    } else if (next === 'notify' && value.trim() === defaultChime) {
      setValue('');
    }
  };

  const persistRules = async (next: RuleEntry[]) => {
    if (saving) return false;
    setSaving(true);
    try {
      const result = await studioApi.saveRules(next);
      if (result && typeof result === 'object' && 'ok' in result && !result.ok) {
        throw new Error(t('oasis.atelier.ruleSaveFailed'));
      }
      onLocalPatch({ rules: next });
      const msg = t('oasis.atelier.rulesSaved', 'Saved {n} rule(s)', { n: next.length });
      if (onStatus) onStatus(msg); else setStatus(msg);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('oasis.atelier.ruleSaveFailed', 'Rule save failed');
      if (onStatus) onStatus(msg); else setStatus(msg);
      return false;
    } finally { setSaving(false); }
  };

  const addRule = async () => {
    const trimmed = value.trim();
    if (action === 'webhook' && !/^https:\/\/[^\s]+$/i.test(trimmed)) {
      const msg = `${t('oasis.atelier.ruleSaveFailed', 'Rule save failed')}: https:// URL required`;
      if (onStatus) onStatus(msg); else setStatus(msg);
      return;
    }
    const entry: RuleEntry = {
      id: `rule-${Date.now().toString(36)}`,
      event,
      ...(isToolEvent && matchTool.trim() ? { matchTool: matchTool.trim() } : {}),
      action,
      value: action === 'scene' ? scene : trimmed || `${event} -> ${action}`,
      enabled: true,
    };
    if (await persistRules([...snapshot.rules, entry])) {
      setMatchTool('');
      if (action === 'webhook') setValue('');
    }
  };

  const toggleRule = (id: string) => {
    void persistRules(snapshot.rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  };

  const deleteRule = (id: string) => {
    void persistRules(snapshot.rules.filter((r) => r.id !== id));
  };

  const addRecipe = async (spec: Omit<RuleEntry, 'id'>) => {
    const entry: RuleEntry = { id: `rule-${Date.now().toString(36)}`, ...spec };
    await persistRules([...snapshot.rules, entry]);
  };

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.atelier.rulesTitle', 'Reactive Rules & Scene Exchange')}</h3>
      </div>

      <div class="oasis-row" style={{ gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <span class="oasis-muted" style={{ fontSize: '11px' }}>{t('oasis.rules.recipes')}</span>
        {RULE_RECIPES.map((rec) => (
          <button key={rec.key} type="button" class="oasis-btn sm" disabled={saving} onClick={() => void addRecipe(rec.build())}>
            + {t(rec.key)}
          </button>
        ))}
      </div>

      <div class="oasis-grid-2x2">
        <label class="oasis-settings-field">
          <span>{t('oasis.atelier.hookEventAria', 'Hook event')}</span>
          <select class="oasis-select" aria-label={t('oasis.atelier.hookEventAria', 'Hook event')} value={event} onChange={(e) => setEvent((e.target as HTMLSelectElement).value as RuleEntry['event'])}>
            {HOOK_EVENTS.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
          </select>
        </label>
        <label class="oasis-settings-field">
          <span>{t('oasis.atelier.ruleActionAria', 'Rule action')}</span>
          <select class="oasis-select" aria-label={t('oasis.atelier.ruleActionAria', 'Rule action')} value={action} onChange={(e) => handleActionChange((e.target as HTMLSelectElement).value as RuleEntry['action'])}>
            {RULE_ACTIONS.map((a) => <option key={a} value={a}>{a === 'webhook' ? t('oasis.rules.webhook') : a === 'scene' ? t('oasis.scene') : a}</option>)}
          </select>
        </label>
        {isToolEvent && (
          <label class="oasis-settings-field" style={{ gridColumn: '1 / -1' }}>
            <span>{t('oasis.atelier.toolRegexPlaceholder', 'Tool pattern (read_*|grep)')}</span>
            <input disabled={saving} maxLength={120}
              class="oasis-input"
              aria-label={t('oasis.atelier.toolRegexPlaceholder')}
              placeholder={t('oasis.atelier.toolRegexPlaceholder', 'Tool pattern (read_*|grep)')}
              value={matchTool}
              onInput={(e) => setMatchTool((e.target as HTMLInputElement).value)}
            />
          </label>
        )}
        <div class="oasis-row" style={{ gridColumn: '1 / -1', flexWrap: 'nowrap' }}>
          {action === 'scene' ? (
            <select class="oasis-select" aria-label={t('oasis.scene')} value={scene}
              onChange={(e) => setScene(e.currentTarget.value as StudioSnapshot['scene'])}>
              {(['zen', 'studio', 'stage'] as const).map((id) => <option value={id} key={id}>{t(`oasis.scene.${id}`)}</option>)}
            </select>
          ) : <input
            aria-label={t('oasis.atelier.ruleValuePlaceholder')}
            class="oasis-input"
            style={{ flex: 1, minWidth: 0 }}
            placeholder={action === 'webhook' ? 'https://hooks.slack.com/... or https://open.feishu.cn/...' : t('oasis.atelier.ruleValuePlaceholder', 'Label / notification / scene...')}
            value={value}
            onInput={(e) => setValue((e.target as HTMLInputElement).value)}
          />}
          <button disabled={saving} type="button" class="oasis-btn primary" style={{ flexShrink: 0 }} onClick={addRule}>
            {t('oasis.atelier.addRule', 'Add Rule')}
          </button>
        </div>
      </div>

      {snapshot.rules.length === 0 ? (
        <div class="oasis-empty-box">{t('oasis.atelier.noRules', 'No reactive rules configured yet.')}</div>
      ) : (
        <div class="oasis-list">
          {snapshot.rules.map((r) => (
            <div key={r.id} class="oasis-item">
              <div class="oasis-between" style={{ flexWrap: 'nowrap', gap: '10px', alignItems: 'center' }}>
                <div class="oasis-row" style={{ flex: 1, minWidth: 0 }}>
                  <span class="oasis-pill accent">{r.event}</span>
                  {r.matchTool && <span class="oasis-pill oasis-mono">{r.matchTool}</span>}
                  {r.minDurationMs != null && <span class="oasis-pill oasis-mono">≥{Math.round(r.minDurationMs / 1000)}s</span>}
                  {r.minCtxPct != null && <span class="oasis-pill oasis-mono">ctx≥{r.minCtxPct}%</span>}
                  {r.hasError && <span class="oasis-pill err">error</span>}
                  <span class="oasis-mono" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>→ {r.action}: {r.value}</span>
                </div>
                <div class="oasis-row" style={{ flexShrink: 0, flexWrap: 'nowrap' }}>
                  <label class="oasis-switch">
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={`${r.event} ${r.action}`}
                      checked={r.enabled}
                      disabled={saving}
                      onChange={() => toggleRule(r.id)}
                    />
                    <span class="oasis-switch-track" aria-hidden="true" />
                  </label>
                  <button disabled={saving} type="button" class="oasis-btn sm danger" aria-label={t('oasis.atelier.deleteRuleAria', 'Delete rule')} onClick={() => deleteRule(r.id)}>
                    <IconTrash size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!onStatus && status && <div class="oasis-toast oasis-mono" role="status">{status}</div>}
    </section>
  );
}
