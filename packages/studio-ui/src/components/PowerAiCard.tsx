import { useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { StudioSnapshot } from '../types.js';
import { IconPlay, IconTrash } from './Icons.js';

interface PowerAiCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function PowerAiCard({ snapshot, onLocalPatch, onStatus, t }: PowerAiCardProps) {
  const [provName, setProvName] = useState('');
  const [provProto, setProvProto] = useState<'openai' | 'openai-responses' | 'anthropic' | 'gemini'>('openai');
  const [provUrl, setProvUrl] = useState('https://api.openai.com/v1');
  const [provModel, setProvModel] = useState('gpt-4.1-mini');
  const [provKey, setProvKey] = useState('');
  const [confirmDeleteProvId, setConfirmDeleteProvId] = useState<string | null>(null);

  const [workerBackend, setWorkerBackend] = useState('codex');
  const [workerPrompt, setWorkerPrompt] = useState('');
  const [expandedWorkerKey, setExpandedWorkerKey] = useState<string | null>(null);

  const aiCfg = snapshot.ai ?? { defaultProviderId: null, thinkingTranslatorMode: 'free' as const };

  const saveProvider = async () => {
    const name = provName.trim();
    const baseUrl = provUrl.trim();
    const model = provModel.trim();
    if (!name || !baseUrl || !model) {
      onStatus('Provider Name, Base URL, and Model ID are required.');
      return;
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const id = slug || `prov-${Date.now().toString(36)}`;
    const hasKey = Boolean(provKey.trim());
    try {
      await studioApi.saveAiProvider({
        id,
        name,
        protocol: provProto,
        baseUrl,
        model,
        ...(hasKey ? { apiKey: provKey.trim() } : {}),
      });
      setProvName('');
      setProvKey('');
      onStatus(hasKey ? `Saved provider "${id}" (API key stored in OS vault)` : `Saved provider "${id}"`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Provider save failed');
    }
  };

  const handleDeleteProvider = async (id: string, name: string) => {
    if (confirmDeleteProvId !== id) { setConfirmDeleteProvId(id); return; }
    setConfirmDeleteProvId(null);
    try {
      await studioApi.deleteAiProvider(id);
      onStatus(`Deleted ${name}`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const toggleTranslator = async (key: keyof StudioSnapshot['translators']) => {
    const prev = snapshot.translators;
    const next = { ...prev, [key]: !prev[key] };
    onLocalPatch({ translators: next });
    try {
      await studioApi.updateTranslators(next);
    } catch (err) {
      onLocalPatch({ translators: prev });
      onStatus(err instanceof Error ? err.message : 'Translator update failed');
    }
  };

  const updateAiRouting = async (patch: { thinkingTranslatorMode?: 'free' | 'llm'; defaultProviderId?: string | null }) => {
    const prev = aiCfg;
    const next = { ...prev, ...patch };
    onLocalPatch({ ai: next });
    try {
      await studioApi.updateSettings({ ai: patch });
    } catch (err) {
      onLocalPatch({ ai: prev });
      onStatus(err instanceof Error ? err.message : 'AI routing update failed');
    }
  };

  const runWorker = async () => {
    if (!workerPrompt.trim()) { onStatus('Enter a task prompt to delegate.'); return; }
    onStatus(`Spawning ${workerBackend} worker…`);
    try {
      const res = await studioApi.runExternalWorker(workerBackend, workerPrompt.trim());
      setWorkerPrompt('');
      onStatus(res.ok ? `Worker ${res.worker?.id ?? ''} started` : 'Failed to start worker');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Worker launch failed');
    }
  };

  return (
    <section class="oasis-card">
      <h3>{t('oasis.power.aiAssist', 'AI Providers, Translators & Subagents')}</h3>

      <div class="oasis-row">
        {([
          ['thinkingEnabled', 'Thinking'],
          ['titleEnabled', 'Title'],
          ['intentPredictEnabled', 'Intent'],
          ['promptEnhanceEnabled', 'Enhance'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            class={`oasis-btn sm ${snapshot.translators[key] ? 'primary' : ''}`}
            onClick={() => void toggleTranslator(key)}
          >
            {label}: {snapshot.translators[key] ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
          </button>
        ))}
      </div>

      <div class="oasis-grid-2">
        <div class="oasis-between oasis-item box">
          <span class="oasis-muted">{t('oasis.power.thinkingMode', 'Thinking Mode')}</span>
          <div class="oasis-seg" role="group" aria-label={t('oasis.power.thinkingMode', 'Thinking Mode')}>
            <button type="button" data-active={String(aiCfg.thinkingTranslatorMode !== 'llm')} onClick={() => void updateAiRouting({ thinkingTranslatorMode: 'free' })}>
              {t('oasis.power.thinkingModeFree', 'Free')}
            </button>
            <button type="button" data-active={String(aiCfg.thinkingTranslatorMode === 'llm')} onClick={() => void updateAiRouting({ thinkingTranslatorMode: 'llm' })}>
              {t('oasis.power.thinkingModeLlm', 'BYOK LLM')}
            </button>
          </div>
        </div>
        <div class="oasis-between oasis-item box">
          <span class="oasis-muted">{t('oasis.power.defaultProvider', 'Default Provider')}</span>
          <select
            class="oasis-select"
            aria-label={t('oasis.power.defaultProvider', 'Default Provider')}
            style={{ maxWidth: '170px' }}
            value={aiCfg.defaultProviderId ?? ''}
            onChange={(e) => void updateAiRouting({ defaultProviderId: (e.target as HTMLSelectElement).value || null })}
          >
            <option value="">Auto</option>
            {snapshot.aiProviders.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      </div>

      <div class="oasis-item box">
        <strong style={{ fontSize: '11.5px' }}>{t('oasis.power.addProvider', 'Add AI Provider (OS Vault)')}</strong>
        <div class="oasis-grid-2x2">
          <input class="oasis-input" placeholder="Name (e.g. DeepSeek)" value={provName} onInput={(e) => setProvName((e.target as HTMLInputElement).value)} />
          <select class="oasis-select" aria-label="AI protocol" value={provProto} onChange={(e) => setProvProto((e.target as HTMLSelectElement).value as typeof provProto)}>
            <option value="openai">OpenAI Chat</option>
            <option value="openai-responses">OpenAI Responses</option>
            <option value="anthropic">Anthropic</option>
            <option value="gemini">Gemini</option>
          </select>
          <input class="oasis-input" placeholder="Base URL" value={provUrl} onInput={(e) => setProvUrl((e.target as HTMLInputElement).value)} />
          <input class="oasis-input" placeholder="Model ID" value={provModel} onInput={(e) => setProvModel((e.target as HTMLInputElement).value)} />
          <input class="oasis-input" type="password" placeholder="API Key (optional)" value={provKey} onInput={(e) => setProvKey((e.target as HTMLInputElement).value)} />
          <button type="button" class="oasis-btn primary" onClick={() => void saveProvider()}>{t('oasis.power.saveProvider', 'Save Provider')}</button>
        </div>
        {snapshot.aiProviders.length > 0 && (
          <div class="oasis-col" style={{ marginTop: '6px' }}>
            {snapshot.aiProviders.map((p) => (
              <div key={p.id} class="oasis-between oasis-mono" style={{ fontSize: '11px' }}>
                <span class="oasis-truncate">{p.name} ({p.protocol} · {p.defaultModel}){p.hasApiKey ? ' · vault' : ''}</span>
                <button type="button" class="oasis-btn sm danger" aria-label={`Delete provider ${p.name}`} onClick={() => void handleDeleteProvider(p.id, p.name)}>
                  {confirmDeleteProvId === p.id ? t('oasis.action.confirmDelete', 'Confirm Delete') : <IconTrash size={11} />}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div class="oasis-item box">
        <strong style={{ fontSize: '11.5px' }}>{t('oasis.power.externalAgents', 'External Subagent Runner')}</strong>
        <div class="oasis-row">
          <select class="oasis-select" aria-label="Worker backend" style={{ width: '124px' }} value={workerBackend} onChange={(e) => setWorkerBackend((e.target as HTMLSelectElement).value)}>
            <option value="codex">Codex CLI</option>
            <option value="claude">Claude CLI</option>
            {snapshot.aiProviders.map((p) => <option key={p.id} value={`api:${p.id}`}>API: {p.name}</option>)}
          </select>
          <input class="oasis-input" style={{ flex: 1, minWidth: '150px' }} placeholder="Delegate task prompt…" value={workerPrompt} onInput={(e) => setWorkerPrompt((e.target as HTMLInputElement).value)} />
          <button type="button" class="oasis-btn sm primary" onClick={() => void runWorker()}>
            <IconPlay size={11} />
            {t('oasis.power.run', 'Run')}
          </button>
        </div>
        {snapshot.externalWorkers.length === 0 ? (
          <div class="oasis-muted">{t('oasis.power.noWorkers', 'No active external workers.')}</div>
        ) : (
          <div class="oasis-col" style={{ marginTop: '4px' }}>
            {snapshot.externalWorkers.map((w, i) => {
              const key = w.id ?? `${w.target}-${i}`;
              const hasDetail = Boolean(w.summary || w.error);
              const isOpen = expandedWorkerKey === key;
              return (
                <div key={key} class="oasis-col" style={{ gap: '4px' }}>
                  <div class="oasis-between oasis-mono" style={{ fontSize: '11px' }}>
                    <span class="oasis-truncate">
                      {w.target} ({w.kind}) · {w.status === 'stale' ? t('oasis.power.stale', 'stale') : (w.status ?? 'ready')}
                    </span>
                    <div class="oasis-row" style={{ gap: '4px' }}>
                      {hasDetail && (
                        <button type="button" class="oasis-btn sm ghost" onClick={() => setExpandedWorkerKey(isOpen ? null : key)}>
                          {isOpen ? 'Hide' : w.error ? 'Error' : 'Output'}
                        </button>
                      )}
                      {w.id && w.status === 'running' && (
                        <button
                          type="button"
                          class="oasis-btn sm danger"
                          onClick={() => void studioApi.cancelExternalWorker(w.id!).then(() => onStatus(`Canceled ${w.target}`)).catch((err) => onStatus(err instanceof Error ? err.message : 'Cancel failed'))}
                        >
                          {t('oasis.action.cancel', 'Cancel')}
                        </button>
                      )}
                    </div>
                  </div>
                  {isOpen && hasDetail && (
                    <pre class="oasis-recap-pre" style={{ color: w.error ? 'var(--oasis-err)' : undefined }}>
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
