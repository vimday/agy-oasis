import { useEffect, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { ThemeParams } from '../types.js';
import { IconTrash } from './Icons.js';

interface AtelierCustomCssCardProps {
  theme: ThemeParams;
  onPatchThemeDebounced: (patch: Partial<ThemeParams>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function AtelierCustomCssCard({ theme, onPatchThemeDebounced, onStatus, t }: AtelierCustomCssCardProps) {
  const [selectedCssId, setSelectedCssId] = useState(theme.customCssTheme || 'default');
  const [newCssId, setNewCssId] = useState('');
  const [customCss, setCustomCss] = useState('');
  const [confirmDeleteCss, setConfirmDeleteCss] = useState(false);

  const loadCss = async (themeId: string) => {
    try {
      const res = await studioApi.getCustomCss(themeId);
      if (res.ok) setCustomCss(res.css || '');
    } catch {}
  };

  useEffect(() => {
    setConfirmDeleteCss(false);
    void loadCss(selectedCssId);
  }, [selectedCssId]);

  const saveCustomCss = async () => {
    const targetId = newCssId.trim() || selectedCssId || 'custom';
    try {
      await studioApi.saveCustomCss(targetId, customCss);
      setSelectedCssId(targetId);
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
      else await loadCss(selectedCssId);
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
      setSelectedCssId('default');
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
            value={selectedCssId}
            onChange={(e) => {
              const id = (e.target as HTMLSelectElement).value;
              setSelectedCssId(id);
              onPatchThemeDebounced({ customCssTheme: id });
            }}
          >
            {(theme.customCssThemes.length > 0 ? theme.customCssThemes : ['default']).map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <input
            class="oasis-input"
            style={{ width: '120px' }}
            placeholder={t('oasis.atelier.newIdPlaceholder', 'New id…')}
            value={newCssId}
            onInput={(e) => setNewCssId((e.target as HTMLInputElement).value)}
          />
        </div>
      </div>
      <textarea
        class="oasis-textarea"
        placeholder={t('oasis.atelier.customCssPlaceholder', 'Sandboxed Custom CSS overrides (max 256 KiB)...')}
        value={customCss}
        onInput={(e) => setCustomCss((e.target as HTMLTextAreaElement).value)}
      />
      <div class="oasis-row">
        <button type="button" class="oasis-btn sm primary" onClick={() => void saveCustomCss()}>
          {t('oasis.atelier.saveCustomCss', 'Save Custom CSS')}
        </button>
        <button type="button" class="oasis-btn sm" onClick={() => void resetCss()}>
          {t('oasis.action.reset', 'Reset')}
        </button>
        {selectedCssId !== 'default' && (
          <button type="button" class="oasis-btn sm danger" onClick={() => void deleteCss()}>
            <IconTrash size={12} />
            {confirmDeleteCss ? t('oasis.action.confirmDelete', 'Confirm Delete') : t('oasis.action.delete', 'Delete')}
          </button>
        )}
      </div>
    </div>
  );
}
