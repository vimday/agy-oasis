import { useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { RuleEntry, StudioSnapshot } from '../types.js';
import { IconDownload, IconTrash, IconUpload } from './Icons.js';

interface AtelierRulesCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  t: TranslatorFn;
}

const HOOK_EVENTS: RuleEntry['event'][] = [
  'SessionStart', 'PreInvocation', 'PreToolUse', 'PostToolUse', 'PostInvocation', 'Stop',
];
const RULE_ACTIONS: RuleEntry['action'][] = ['chime', 'notify', 'scene', 'compact-hint', 'log'];

export function AtelierRulesCard({ snapshot, onLocalPatch, t }: AtelierRulesCardProps) {
  const [event, setEvent] = useState<RuleEntry['event']>('Stop');
  const [matchTool, setMatchTool] = useState('');
  const [action, setAction] = useState<RuleEntry['action']>('chime');
  const [value, setValue] = useState(() => t('oasis.atelier.defaultRuleValue', 'Completion chime'));
  const [sceneJson, setSceneJson] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [status, setStatus] = useState('');

  const persistRules = async (next: RuleEntry[]) => {
    onLocalPatch({ rules: next });
    try {
      await studioApi.saveRules(next);
      setStatus(t('oasis.atelier.rulesSaved', 'Saved {n} rule(s)', { n: next.length }));
    } catch (err) {
      setStatus(err instanceof Error ? err.message : t('oasis.atelier.ruleSaveFailed', 'Rule save failed'));
    }
  };

  const addRule = () => {
    const entry: RuleEntry = {
      id: `rule-${Date.now().toString(36)}`,
      event,
      ...(matchTool.trim() ? { matchTool: matchTool.trim() } : {}),
      action,
      value: value.trim() || `${event} -> ${action}`,
      enabled: true,
    };
    void persistRules([...snapshot.rules, entry]);
    setMatchTool('');
  };

  const toggleRule = (id: string) => {
    void persistRules(snapshot.rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  };

  const deleteRule = (id: string) => {
    void persistRules(snapshot.rules.filter((r) => r.id !== id));
  };

  const exportScene = async () => {
    setStatus(t('oasis.atelier.exportingSettings', 'Exporting settings JSON…'));
    try {
      const res = await studioApi.callRpc<{ json: string }>('settings.export', {});
      const json = res.data?.json ?? JSON.stringify({ scene: snapshot.scene, theme: snapshot.theme, rules: snapshot.rules }, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `oasis-settings-${snapshot.scene}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus(t('oasis.atelier.exportedSettings', 'Exported settings JSON'));
    } catch {
      setStatus(t('oasis.atelier.exportFailed', 'Export failed'));
    }
  };

  const importScene = async () => {
    if (!sceneJson.trim()) return;
    try {
      const res = await studioApi.callRpc('settings.import', { json: sceneJson });
      setStatus(res.ok
        ? t('oasis.atelier.importedSettings', 'Imported settings configuration')
        : res.error?.message ?? t('oasis.atelier.invalidSettingsJson', 'Invalid settings JSON'));
      if (res.ok) {
        setShowImport(false);
        setSceneJson('');
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : t('oasis.atelier.importFailed', 'Import failed'));
    }
  };

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.atelier.rulesTitle', 'Reactive Rules & Scene Exchange')}</h3>
        <div class="oasis-row">
          <button type="button" class="oasis-btn sm" onClick={() => void exportScene()}>
            <IconDownload size={12} />
            {t('oasis.action.export', 'Export')} JSON
          </button>
          <button type="button" class="oasis-btn sm" onClick={() => setShowImport((v) => !v)}>
            <IconUpload size={12} />
            {t('oasis.action.import', 'Import')} JSON
          </button>
        </div>
      </div>

      {showImport && (
        <div class="oasis-item">
          <textarea
            class="oasis-textarea"
            placeholder={t('oasis.atelier.sceneJsonPlaceholder', 'Paste exported Oasis settings JSON here...')}
            value={sceneJson}
            onInput={(e) => setSceneJson((e.target as HTMLTextAreaElement).value)}
          />
          <div class="oasis-row">
            <button type="button" class="oasis-btn sm primary" onClick={() => void importScene()}>
              {t('oasis.action.apply', 'Apply')}
            </button>
            <button type="button" class="oasis-btn sm" onClick={() => setShowImport(false)}>
              {t('oasis.action.cancel', 'Cancel')}
            </button>
          </div>
        </div>
      )}

      <div class="oasis-grid-2x2">
        <select class="oasis-select" aria-label={t('oasis.atelier.hookEventAria', 'Hook event')} value={event} onChange={(e) => setEvent((e.target as HTMLSelectElement).value as RuleEntry['event'])}>
          {HOOK_EVENTS.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
        </select>
        <input
          class="oasis-input"
          placeholder={t('oasis.atelier.toolRegexPlaceholder', 'Tool regex (e.g. run_command)')}
          value={matchTool}
          onInput={(e) => setMatchTool((e.target as HTMLInputElement).value)}
        />
        <select class="oasis-select" aria-label={t('oasis.atelier.ruleActionAria', 'Rule action')} value={action} onChange={(e) => setAction((e.target as HTMLSelectElement).value as RuleEntry['action'])}>
          {RULE_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <div class="oasis-row" style={{ flexWrap: 'nowrap' }}>
          <input
            class="oasis-input"
            style={{ flex: 1, minWidth: 0 }}
            placeholder={t('oasis.atelier.ruleValuePlaceholder', 'Label / notification / scene...')}
            value={value}
            onInput={(e) => setValue((e.target as HTMLInputElement).value)}
          />
          <button type="button" class="oasis-btn primary" style={{ flexShrink: 0 }} onClick={addRule}>
            {t('oasis.atelier.addRule', 'Add Rule')}
          </button>
        </div>
      </div>

      {snapshot.rules.length === 0 ? (
        <div class="oasis-muted">{t('oasis.atelier.noRules', 'No reactive rules configured yet.')}</div>
      ) : (
        <div class="oasis-col" style={{ gap: '6px' }}>
          {snapshot.rules.map((r) => (
            <div key={r.id} class="oasis-item">
              <div class="oasis-between">
                <div class="oasis-row">
                  <span class="oasis-pill accent">{r.event}</span>
                  {r.matchTool && <span class="oasis-pill oasis-mono">/{r.matchTool}/</span>}
                  <span class="oasis-mono" style={{ fontSize: '11.5px' }}>→ {r.action}: {r.value}</span>
                </div>
                <div class="oasis-row">
                  <button type="button" class="oasis-btn sm" onClick={() => toggleRule(r.id)}>
                    {r.enabled ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
                  </button>
                  <button type="button" class="oasis-btn sm danger" aria-label={t('oasis.atelier.deleteRuleAria', 'Delete rule')} onClick={() => deleteRule(r.id)}>
                    <IconTrash size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {status && <div class="oasis-toast oasis-mono">{status}</div>}
    </section>
  );
}
