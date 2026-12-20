import { isBuiltinCssThemeId } from '@agy-oasis/theme-engine';
import { useEffect, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { ThemeParams } from '../types.js';
import { IconTrash } from './Icons.js';

interface AtelierCustomCssCardProps {
  theme: ThemeParams;
  onSelectTheme: (id: string) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function AtelierCustomCssCard({ theme, onSelectTheme, onStatus, t }: AtelierCustomCssCardProps) {
  const studioApi = useStudioApi();
  const selectedCssId = theme.customCssTheme || 'default';
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [newCssId, setNewCssId] = useState('');
  const [customCss, setCustomCss] = useState('');
  const [confirmDeleteCss, setConfirmDeleteCss] = useState(false);

  useEffect(() => {
    let active = true;
    setConfirmDeleteCss(false);
    setCustomCss('');
    setLoadError('');
    setLoading(true);
    void studioApi.getCustomCss(selectedCssId).then((res) => {
      if (!res.ok) throw new Error(t('oasis.studio.unavailable'));
      if (active) setCustomCss(res.css);
    }).catch((err) => {
      if (active) setLoadError(err instanceof Error ? err.message : t('oasis.studio.unavailable'));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedCssId, reload]);

  const run = async (action: () => Promise<void>) => {
    if (busy || loading || loadError) return;
    setBusy(true);
    try { await action(); } finally { setBusy(false); }
  };

  const saveCustomCss = async () => {
    const targetId = newCssId.trim() || selectedCssId || 'custom';
    try {
      await studioApi.saveCustomCss(targetId, customCss);
      if (targetId !== selectedCssId) onSelectTheme(targetId);
      setNewCssId('');
      onStatus(t('oasis.atelier.cssSaved', 'Saved custom CSS "{id}"', { id: targetId }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.atelier.cssSaveFailed', 'CSS save failed'));
    }
  };

  const resetCss = async () => {
    try {
      const res = await studioApi.resetCustomCss(selectedCssId);
      if (typeof res.css === 'string') setCustomCss(res.css);
      else setReload((n) => n + 1);
      onStatus(t('oasis.atelier.cssReset', 'Reset CSS "{id}"', { id: selectedCssId }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.atelier.resetFailed', 'Reset failed'));
    }
  };

  const deleteCss = async () => {
    if (!selectedCssId || selectedCssId === 'default') return;
    if (!confirmDeleteCss) { setConfirmDeleteCss(true); return; }
    setConfirmDeleteCss(false);
    try {
      await studioApi.deleteCustomCss(selectedCssId);
      onSelectTheme('default');
      onStatus(t('oasis.atelier.deletedItem', 'Deleted "{id}"', { id: selectedCssId }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.deleteFailed', 'Delete failed'));
    }
  };

  return (
    <div class="oasis-item box">
      <div class="oasis-between">
        <span class="oasis-muted">{t('oasis.theme.customCss', 'Custom CSS Themes')}</span>
        <div class="oasis-row">
          <select
            class="oasis-select"
            aria-label={t('oasis.atelier.customCssAria', 'Custom CSS theme')}
            style={{ width: '128px' }}
            disabled={busy}
            value={selectedCssId}
            onChange={(e) => {
              const id = (e.target as HTMLSelectElement).value;
              onSelectTheme(id);
            }}
          >
            {[...new Set(['default', ...theme.customCssThemes, selectedCssId])].map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <input
            class="oasis-input"
            style={{ width: '120px' }}
            disabled={busy} aria-label={t('oasis.atelier.newIdPlaceholder')}
            placeholder={t('oasis.atelier.newIdPlaceholder', 'New id…')}
            value={newCssId}
            onInput={(e) => setNewCssId((e.target as HTMLInputElement).value)}
          />
        </div>
      </div>
      {loadError && <div class="oasis-row" role="alert">{loadError}
        <button class="oasis-btn sm" onClick={() => setReload((n) => n + 1)}>{t('oasis.action.refresh')}</button>
      </div>}
      <textarea disabled={loading || busy || Boolean(loadError)} aria-label={t('oasis.theme.customCss')}
        class="oasis-textarea"
        placeholder={t('oasis.atelier.customCssPlaceholder', 'Sandboxed Custom CSS overrides (max 256 KiB)...')}
        value={customCss}
        onInput={(e) => setCustomCss((e.target as HTMLTextAreaElement).value)}
      />
      <div class="oasis-row">
        <button type="button" class="oasis-btn sm primary" disabled={loading || busy || Boolean(loadError)} onClick={() => void run(saveCustomCss)}>
          {t('oasis.atelier.saveCustomCss', 'Save Custom CSS')}
        </button>
        {isBuiltinCssThemeId(selectedCssId) ? (
          <button type="button" disabled={loading || busy || Boolean(loadError)} class="oasis-btn sm" onClick={() => void run(resetCss)}>
            {t('oasis.action.reset', 'Reset')}
          </button>
        ) : (
          <button type="button" class="oasis-btn sm danger" disabled={loading || busy || Boolean(loadError)} onClick={() => void run(deleteCss)}>
            <IconTrash size={12} />
            {confirmDeleteCss ? t('oasis.action.confirmDelete', 'Confirm Delete') : t('oasis.action.delete', 'Delete')}
          </button>
        )}
      </div>
    </div>
  );
}
