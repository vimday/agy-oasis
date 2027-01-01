import { useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { usePendingAction, checkResult } from './settings-actions.js';
import { IconPlay, IconTrash } from './Icons.js';

interface PowerAiCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function PowerAiCard({ snapshot, onLocalPatch, onStatus, t }: PowerAiCardProps) {
  const studioApi = useStudioApi();
  const task = usePendingAction();
  const provider = usePendingAction();
  const options = usePendingAction();
  const PROTO_DEFAULTS: Record<'openai' | 'openai-responses' | 'anthropic' | 'gemini', { url: string; model: string }> = {
    openai: { url: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
    'openai-responses': { url: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
    anthropic: { url: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-5' },
    gemini: { url: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash' },
  };
  const [provName, setProvName] = useState('');
  const [provProto, setProvProto] = useState<'openai' | 'openai-responses' | 'anthropic' | 'gemini'>('openai');
  const [provUrl, setProvUrl] = useState(PROTO_DEFAULTS.openai.url);
  const [provModel, setProvModel] = useState(PROTO_DEFAULTS.openai.model);
  const handleProtoChange = (next: typeof provProto) => {
    const prevDef = PROTO_DEFAULTS[provProto];
    const nextDef = PROTO_DEFAULTS[next];
    setProvProto(next);
    if (!provUrl.trim() || provUrl.trim() === prevDef.url) setProvUrl(nextDef.url);
    if (!provModel.trim() || provModel.trim() === prevDef.model) setProvModel(nextDef.model);
  };
  const [provKey, setProvKey] = useState('');
  const [confirmDeleteProvId, setConfirmDeleteProvId] = useState<string | null>(null);

  const [workerBackend, setWorkerBackend] = useState('codex');
  const [workerPrompt, setWorkerPrompt] = useState('');
  const [expandedWorkerKey, setExpandedWorkerKey] = useState<string | null>(null);

  const aiCfg = snapshot.ai ?? { defaultProviderId: null, thinkingTranslatorMode: 'free' as const };
  const effectiveBackend = workerBackend.startsWith('api-') && !snapshot.aiProviders.some((p) => `api-${p.id}` === workerBackend)
    ? 'codex' : workerBackend;

  const saveProvider = async () => {
    const name = provName.trim();
    const baseUrl = provUrl.trim();
    const model = provModel.trim();
    if (!name || !baseUrl || !model) {
      onStatus(t('oasis.power.providerFieldsRequired', 'Provider Name, Base URL, and Model ID are required.'));
      return;
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const id = slug || `prov-${Date.now().toString(36)}`;
    const hasKey = Boolean(provKey.trim());
    try {
      const result = await studioApi.saveAiProvider({
        id,
        name,
        protocol: provProto,
        baseUrl,
        model,
        ...(hasKey ? { apiKey: provKey.trim() } : {}),
      });
      checkResult(result, t('oasis.power.providerSaveFailed'));
      // HTTP wraps the profile. Native RPC returns it directly.
      const profile = result && typeof result === 'object' && 'provider' in result ? result.provider : result;
      if (hasKey && profile && typeof profile === 'object' && 'hasApiKey' in profile && !profile.hasApiKey) {
        throw new Error(t('oasis.power.providerSaveFailed'));
      }
      setProvName('');
      setProvKey('');
      onStatus(hasKey
        ? t('oasis.power.providerSavedVault', 'Saved provider "{id}" (API key stored in OS vault)', { id })
        : t('oasis.power.providerSaved', 'Saved provider "{id}"', { id }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.providerSaveFailed', 'Provider save failed'));
    }
  };

  const handleDeleteProvider = async (id: string, name: string) => {
    if (confirmDeleteProvId !== id) { setConfirmDeleteProvId(id); return; }
    setConfirmDeleteProvId(null);
    try {
      checkResult(await studioApi.deleteAiProvider(id), t('oasis.power.deleteFailed'));
      onStatus(t('oasis.power.providerDeleted', 'Deleted {name}', { name }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.deleteFailed', 'Delete failed'));
    }
  };

  const toggleTranslator = async (key: keyof StudioSnapshot['translators']) => {
    const prev = snapshot.translators;
    const next = { ...prev, [key]: !prev[key] };
    onLocalPatch({ translators: next });
    try {
      checkResult(await studioApi.updateTranslators(next), t('oasis.power.translatorUpdateFailed'));
    } catch (err) {
      onLocalPatch({ translators: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.power.translatorUpdateFailed', 'Translator update failed'));
    }
  };

  const updateAiRouting = async (patch: { thinkingTranslatorMode?: 'free' | 'llm'; defaultProviderId?: string | null }) => {
    const prev = aiCfg;
    const next = { ...prev, ...patch };
    onLocalPatch({ ai: next });
    try {
      checkResult(await studioApi.updateSettings({ ai: patch }), t('oasis.power.aiRoutingFailed'));
    } catch (err) {
      onLocalPatch({ ai: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.power.aiRoutingFailed', 'AI routing update failed'));
    }
  };

  const runWorker = async () => {
    if (!workerPrompt.trim()) { onStatus(t('oasis.power.promptRequired', 'Enter a task prompt to delegate.')); return; }
    onStatus(t('oasis.power.spawningWorker', 'Spawning {backend} worker…', { backend: effectiveBackend }));
    try {
      const res = await studioApi.runExternalWorker(effectiveBackend, workerPrompt.trim());
      if (res.ok) setWorkerPrompt('');
      onStatus(res.ok
        ? t('oasis.power.workerStarted', 'Worker {id} started', { id: res.worker?.id ?? '' })
        : t('oasis.power.workerStartFailed', 'Failed to start worker'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.workerLaunchFailed', 'Worker launch failed'));
    }
  };

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.power.aiAssist', 'AI Providers, Translators & Subagents')}</h3>
      </div>

      <div class="oasis-switch-grid">
        {([
          ['intentPredictEnabled', t('oasis.power.intent', 'Intent')],
          ['promptEnhanceEnabled', t('oasis.power.enhance', 'Enhance')],
        ] as const).map(([key, label]) => (
          <label key={key} class="oasis-switch">
            <span>{label}</span>
            <input
              type="checkbox"
              role="switch"
              checked={Boolean(snapshot.translators[key])}
              disabled={options.busy}
              onChange={() => void options.run(() => toggleTranslator(key))}
            />
            <span class="oasis-switch-track" aria-hidden="true" />
          </label>
        ))}
      </div>

      <div class="oasis-subpanel">
        <label class="oasis-settings-field">
          <span>{t('oasis.power.defaultProvider', 'Default Provider')}</span>
          <select
            class="oasis-select"
            aria-label={t('oasis.power.defaultProvider', 'Default Provider')}
            value={aiCfg.defaultProviderId ?? ''}
            disabled={options.busy}
            onChange={(e) => {
              const defaultProviderId = e.currentTarget.value || null;
              void options.run(() => updateAiRouting({ defaultProviderId }));
            }}
          >
            <option value="">{t('oasis.power.auto', 'Auto')}</option>
            {snapshot.aiProviders.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>

      <div class="oasis-subpanel">
        <span class="oasis-section-eyebrow">{t('oasis.power.addProvider', 'Add AI Provider (OS Vault)')}</span>
        <fieldset class="oasis-settings-group oasis-grid-2x2" disabled={provider.busy} aria-busy={provider.busy}>
          <input class="oasis-input" aria-label={t('oasis.power.namePlaceholder')} placeholder={t('oasis.power.namePlaceholder', 'Name (e.g. DeepSeek)')} value={provName} onInput={(e) => setProvName((e.target as HTMLInputElement).value)} />
          <select class="oasis-select" aria-label={t('oasis.power.aiProtocolAria', 'AI protocol')} value={provProto} onChange={(e) => handleProtoChange((e.target as HTMLSelectElement).value as typeof provProto)}>
            <option value="openai">OpenAI Chat</option>
            <option value="openai-responses">OpenAI Responses</option>
            <option value="anthropic">Anthropic</option>
            <option value="gemini">Gemini</option>
          </select>
          <input class="oasis-input" aria-label={t('oasis.power.baseUrlPlaceholder')} placeholder={t('oasis.power.baseUrlPlaceholder', 'Base URL')} value={provUrl} onInput={(e) => setProvUrl((e.target as HTMLInputElement).value)} />
          <input class="oasis-input" aria-label={t('oasis.power.modelIdPlaceholder')} placeholder={t('oasis.power.modelIdPlaceholder', 'Model ID')} value={provModel} onInput={(e) => setProvModel((e.target as HTMLInputElement).value)} />
          <input class="oasis-input" type="password" aria-label={t('oasis.power.apiKeyPlaceholder')} placeholder={t('oasis.power.apiKeyPlaceholder', 'API Key (optional)')} value={provKey} onInput={(e) => setProvKey((e.target as HTMLInputElement).value)} />
          <button type="button" class="oasis-btn primary" onClick={() => void provider.run(saveProvider)}>{t('oasis.power.saveProvider', 'Save Provider')}</button>
        </fieldset>
        {snapshot.aiProviders.length > 0 && (
          <div class="oasis-list">
            {snapshot.aiProviders.map((p) => (
              <div key={p.id} class="oasis-item">
                <div class="oasis-between oasis-mono">
                  <span class="oasis-truncate">
                    {p.name} ({p.protocol} · {p.defaultModel}){p.hasApiKey ? ` · ${t('oasis.power.vaultSuffix', 'vault')}` : ''}
                  </span>
                  <div class="oasis-row">
                    {confirmDeleteProvId === p.id && (
                      <button type="button" class="oasis-btn sm ghost" disabled={provider.busy} onClick={() => setConfirmDeleteProvId(null)}>
                        {t('oasis.action.cancel', 'Cancel')}
                      </button>
                    )}
                    <button type="button" class="oasis-btn sm danger" aria-label={confirmDeleteProvId === p.id ? t('oasis.action.confirmDelete', 'Confirm Delete') : t('oasis.power.deleteProviderAria', 'Delete provider {name}', { name: p.name })} disabled={provider.busy} onClick={() => void provider.run(() => handleDeleteProvider(p.id, p.name))}>
                      {confirmDeleteProvId === p.id ? t('oasis.action.confirmDelete', 'Confirm Delete') : <IconTrash size={11} />}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div class="oasis-subpanel">
        <span class="oasis-section-eyebrow">{t('oasis.power.externalAgents', 'External Subagent Runner')}</span>
        <div class="oasis-row">
          <select class="oasis-select" disabled={task.busy} aria-label={t('oasis.power.workerBackendAria', 'Worker backend')} style={{ width: 'auto', minWidth: '136px' }} value={effectiveBackend} onChange={(e) => setWorkerBackend((e.target as HTMLSelectElement).value)}>
            <option value="codex">Codex CLI</option>
            <option value="claude">Claude CLI</option>
            {snapshot.aiProviders.map((p) => <option key={p.id} value={`api-${p.id}`}>API: {p.name}</option>)}
          </select>
          <input class="oasis-input" disabled={task.busy} aria-label={t('oasis.power.delegatePromptPlaceholder')} style={{ flex: '1 1 150px' }} placeholder={t('oasis.power.delegatePromptPlaceholder', 'Delegate task prompt…')} value={workerPrompt} onInput={(e) => setWorkerPrompt((e.target as HTMLInputElement).value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && workerPrompt.trim() && !task.busy) { e.preventDefault(); void task.run(runWorker); } }} />
          <button type="button" class="oasis-btn primary" disabled={task.busy || !workerPrompt.trim()} aria-busy={task.busy} onClick={() => void task.run(runWorker)}>
            <IconPlay size={11} />
            {t('oasis.power.run', 'Run')}
          </button>
        </div>
        {snapshot.externalWorkers.length === 0 ? (
          <div class="oasis-empty-box">{t('oasis.power.noWorkers', 'No active external workers.')}</div>
        ) : (
          <div class="oasis-list">
            {snapshot.externalWorkers.map((w, i) => {
              const key = w.id ?? `${w.target}-${i}`;
              const hasDetail = Boolean(w.summary || w.error);
              const isOpen = expandedWorkerKey === key;
              return (
                <div key={key} class="oasis-item">
                  <div class="oasis-between oasis-mono">
                    <span class="oasis-truncate">
                      {w.target} ({w.kind}) · {w.status === 'stale' ? t('oasis.power.stale', 'stale') : (w.status ?? t('oasis.power.ready', 'ready'))}
                    </span>
                    <div class="oasis-row">
                      {hasDetail && (
                        <button type="button" class="oasis-btn sm ghost" onClick={() => setExpandedWorkerKey(isOpen ? null : key)}>
                          {isOpen ? t('oasis.recap.hide', 'Hide') : w.error ? t('oasis.power.errorLabel', 'Error') : t('oasis.power.outputLabel', 'Output')}
                        </button>
                      )}
                      {w.id && w.status === 'running' && (
                        <button
                          type="button"
                          class="oasis-btn sm danger"
                          disabled={task.busy}
                          onClick={() => void task.run(async () => {
                            try {
                              checkResult(await studioApi.cancelExternalWorker(w.id!), t('oasis.power.cancelFailed', 'Cancel failed'));
                              onStatus(t('oasis.power.workerCanceled', 'Canceled {target}', { target: w.target }));
                            } catch (err) {
                              onStatus(err instanceof Error ? err.message : t('oasis.power.cancelFailed', 'Cancel failed'));
                            }
                          })}
                        >
                          {t('oasis.action.cancel', 'Cancel')}
                        </button>
                      )}
                    </div>
                  </div>
                  {isOpen && hasDetail && (
                    <pre class={`oasis-recap-pre${w.error ? ' oasis-error' : ''}`}>
                      {w.error || w.summary}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
