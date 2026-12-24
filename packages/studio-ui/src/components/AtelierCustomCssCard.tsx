import { CUSTOM_CSS_MAX_BYTES, isBuiltinCssThemeId, isValidCustomCssThemeId } from '@agy-oasis/theme-engine';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { ThemeParams } from '../types.js';
import { useAppearanceSession } from './AppearanceSession.js';
import { IconTrash } from './Icons.js';

interface Props {
  theme: ThemeParams;
  onSelectTheme: (id: string) => void;
  onPersist: (theme: Partial<ThemeParams>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function AtelierCustomCssCard(props: Props) {
  const { editor } = useAppearanceSession();
  const id = editor.selected || props.theme.customCssTheme || 'default';
  // A fresh editor instance cannot briefly expose the previous item's CSS during a slow read.
  return <Editor key={id} {...props} id={id} />;
}

function Editor({ theme, id, onSelectTheme, onPersist, onStatus, t }: Props & { id: string }) {
  const api = useStudioApi();
  const { editor, setEditor, queue } = useAppearanceSession();
  const [saved, setSaved] = useState<string>();
  const [listed, setListed] = useState<string[]>([]);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const draft = editor.drafts.get(id);
  const css = draft?.css ?? saved ?? '';
  const newId = draft?.newId ?? '';
  const target = newId.trim();
  const known = [...new Set(['default', ...theme.customCssThemes, ...listed, ...editor.drafts.keys(), id])];
  const duplicate = target && (known.includes(target) || isBuiltinCssThemeId(target));
  const warning = duplicate ? t('oasis.studio.duplicateId')
    : newId && !isValidCustomCssThemeId(target) ? 'ID · a–z, 0–9, _, - · 1–48' : '';
  const bytes = useMemo(() => new TextEncoder().encode(css).byteLength, [css]);
  const tooLarge = bytes > CUSTOM_CSS_MAX_BYTES;
  const disabled = editor.busy || saved === undefined || Boolean(error);
  const builtin = isBuiltinCssThemeId(id);

  useEffect(() => {
    let alive = true;
    setError('');
    // Reopening the editor during a save must read the committed version.
    void queue.writes.then(() => alive ? api.getCustomCss(id) : null).then((res) => {
      if (!alive) return;
      if (!res?.ok || res.themeId !== id) throw new Error(t('oasis.studio.unavailable'));
      setSaved(res.css);
      setListed(res.themes.map((item) => item.id));
    }).catch((err) => {
      if (alive) setError(err instanceof Error ? err.message : t('oasis.studio.unavailable'));
    });
    return () => { alive = false; };
  }, [id, reload, api, queue]);

  const edit = (value: string, name: string) => {
    setConfirm(false);
    setEditor((prev) => {
      const drafts = new Map(prev.drafts);
      if (value === saved && !name) drafts.delete(id);
      else drafts.set(id, { css: value, newId: name });
      return { ...prev, drafts };
    });
  };

  const persist = (action: 'save' | 'reset' | 'delete') => {
    if (disabled) return;
    if (action === 'save' && (warning || tooLarge || !draft)) return;
    setConfirm(false);
    setEditor((prev) => ({ ...prev, busy: true }));
    const destination = action === 'delete' ? 'default' : target || id;
    queue.writes = queue.writes.then(async () => {
      const result = action === 'delete' ? await api.deleteCustomCss(id)
        : action === 'reset' ? await api.resetCustomCss(id) : await api.saveCustomCss(destination, css);
      if (result && typeof result === 'object' && 'ok' in result && !result.ok) {
        throw new Error(t(action === 'delete' ? 'oasis.power.deleteFailed' :
          action === 'reset' ? 'oasis.atelier.resetFailed' : 'oasis.atelier.cssSaveFailed'));
      }
      // Both HTTP and native RPC already apply saved CSS and clear deleted selections.
      const current = queue.latest ?? theme;
      const active = action === 'delete' && current.customCssTheme !== id ? current.customCssTheme : destination;
      const ids = new Set([...current.customCssThemes, ...listed, destination]);
      if (action === 'delete') ids.delete(id);
      onPersist({ customCssTheme: active, customCssThemes: [...ids] });
      if (destination === id) {
        if (result && typeof result === 'object' && 'css' in result && typeof result.css === 'string') setSaved(result.css);
        else if (action === 'save') setSaved(css);
        else { setSaved(undefined); setReload((n) => n + 1); }
      }
      setEditor((prev) => {
        const drafts = new Map(prev.drafts);
        drafts.delete(id);
        return { ...prev, drafts, selected: action === 'delete' ? active : destination };
      });
      onStatus(t(action === 'delete' ? 'oasis.atelier.deletedItem' :
        action === 'reset' ? 'oasis.atelier.cssReset' : 'oasis.atelier.cssSaved',
      undefined, { id: action === 'delete' ? id : destination }));
    }).catch((err) => {
      onStatus(err instanceof Error ? err.message : t('oasis.atelier.cssSaveFailed'));
    }).finally(() => setEditor((prev) => ({ ...prev, busy: false })));
  };

  return (
    <div class="oasis-css-editor" aria-busy={editor.busy || (saved === undefined && !error)}>
      <div class="oasis-css-fields">
        <select class="oasis-select" aria-label={t('oasis.atelier.customCssAria')}
          disabled={editor.busy} value={id} onChange={(e) => {
            const selected = e.currentTarget.value;
            setEditor((prev) => ({ ...prev, selected }));
          }}>
          {known.map((key) => <option key={key} value={key}>
            {key}{editor.drafts.has(key) ? ' •' : ''}{key === theme.customCssTheme ? ' ✓' : ''}
          </option>)}
        </select>
        <input class="oasis-input" value={newId} disabled={disabled} aria-invalid={Boolean(warning)}
          aria-label={t('oasis.atelier.newIdPlaceholder')} placeholder={t('oasis.atelier.newIdPlaceholder')}
          spellcheck={false} autoComplete="off" onInput={(e) => edit(css, e.currentTarget.value)} />
      </div>
      {warning && <span class="oasis-error" role="alert">{warning}</span>}
      {error && <div class="oasis-row" role="alert">{error}
        <button type="button" class="oasis-btn sm" onClick={() => setReload((n) => n + 1)}>{t('oasis.action.refresh')}</button>
      </div>}
      <textarea readOnly={disabled} aria-label={t('oasis.theme.customCss')} class="oasis-textarea"
        spellcheck={false} autoComplete="off" aria-invalid={tooLarge}
        placeholder={t('oasis.atelier.customCssPlaceholder')} value={css}
        onInput={(e) => edit(e.currentTarget.value, newId)}
        onKeyDown={(e) => {
          if (!e.isComposing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            if (draft) persist('save');
          }
        }} />
      <div class="oasis-between">
        <span class={`oasis-mono ${tooLarge ? 'oasis-error' : 'oasis-muted'}`}>
          {(bytes / 1024).toFixed(1)} / {CUSTOM_CSS_MAX_BYTES / 1024} KiB
        </span>
        <div class="oasis-row">
          {confirm ? (
            <>
              <button type="button" class="oasis-btn sm" onClick={() => setConfirm(false)}>{t('oasis.action.cancel')}</button>
              <button type="button" class="oasis-btn sm danger" disabled={disabled} onClick={() => persist(builtin ? 'reset' : 'delete')}>
                {builtin ? t('oasis.action.reset') : t('oasis.action.confirmDelete')} · {id}
              </button>
            </>
          ) : draft ? (
            <>
              <button type="button" class="oasis-btn sm ghost" disabled={disabled} onClick={() => { if (saved !== undefined) edit(saved, ''); }}>
                {t('oasis.studio.discard')}
              </button>
              <button type="button" class="oasis-btn sm primary" disabled={disabled || Boolean(warning) || tooLarge}
                onClick={() => persist('save')}>
                {t(theme.applyToHost ? 'oasis.studio.saveApply' : 'oasis.atelier.saveCustomCss')}
              </button>
            </>
          ) : (
            <>
              <button type="button" class={`oasis-btn sm ${builtin ? 'ghost' : 'danger'}`} disabled={disabled} onClick={() => setConfirm(true)}>
                {builtin ? t('oasis.action.reset') : <><IconTrash size={12} />{t('oasis.action.delete')}</>}
              </button>
              {theme.customCssTheme !== id && <button type="button" class="oasis-btn sm primary" disabled={disabled}
                onClick={() => onSelectTheme(id)}>{t(theme.applyToHost ? 'oasis.action.apply' : 'oasis.atelier.use')}</button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
