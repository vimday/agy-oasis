import { useEffect, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { buildAuthedUrl } from '../sidecar-url.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { IconSync } from './Icons.js';
import { checkResult } from './settings-actions.js';

interface AtelierPacksCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function AtelierPacksCard({ snapshot, onLocalPatch, onStatus, t }: AtelierPacksCardProps) {
  const studioApi = useStudioApi();
  const [reloading, setReloading] = useState(false);

  const reloadPacks = async () => {
    if (reloading) return;
    setReloading(true);
    try {
      const res = await studioApi.callRpc<{ count: number }>('packs.reload', {});
      if (!mountedRef.current) return;
      if (!res.ok) throw new Error(res.error?.message ?? t('oasis.atelier.packReloadFailed'));
      const fresh = await studioApi.getSnapshot().catch(() => null);
      if (!mountedRef.current) return;
      if (fresh) onLocalPatch({ packs: fresh.packs });
      onStatus(t('oasis.atelier.packsReloaded', 'Reloaded {n} pack(s)', { n: res.data?.count ?? fresh?.packs.length ?? snapshot.packs.length }));
    } catch (err) {
      if (mountedRef.current) onStatus(err instanceof Error ? err.message : t('oasis.atelier.packReloadFailed', 'Pack reload failed'));
    } finally {
      if (mountedRef.current) setReloading(false);
    }
  };

  const [saving, setSaving] = useState(false);
  const packsRef = useRef(snapshot.packs);
  packsRef.current = snapshot.packs;
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);
  const togglePack = async (id: string, enabled: boolean) => {
    if (saving || reloading) return;
    setSaving(true);
    try {
      checkResult(await studioApi.togglePack(id, enabled), t('oasis.atelier.packToggleFailed'));
      if (mountedRef.current) onLocalPatch({ packs: packsRef.current.map((p) => (p.id === id ? { ...p, enabled } : p)) });
    } catch (err) {
      if (mountedRef.current) onStatus(err instanceof Error ? err.message : t('oasis.atelier.packToggleFailed'));
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.studio.packs')}</h3>
        <div class="oasis-row">
          <button type="button" class="oasis-btn sm" disabled={saving || reloading} onClick={() => void reloadPacks()}>
            <IconSync size={11} class={reloading ? 'oasis-spin' : undefined} />
            {t('oasis.action.refresh', 'Reload')}
          </button>
        </div>
      </div>

      {snapshot.packs.length === 0 ? (
        <div class="oasis-empty-box">
          {t('oasis.atelier.packsEmptyHint', 'Drop custom entity, sound, theme, or rules packs into {path} and click Refresh.', { path: '~/.gemini/oasis/packs' })}
        </div>
      ) : (
        <div class="oasis-pref-rows">
          {snapshot.packs.map((p) => (
            <label key={p.id} class="oasis-item oasis-pref-row">
              <div class="oasis-row" style={{ flex: 1, flexWrap: 'nowrap' }}>
                {p.previewAssetUrl && (p.previewAssetUrl.startsWith('data:') || !studioApi.isRpcTransport) && (
                  <span class="oasis-sprite-stage oasis-pack-thumb">
                    <img
                      src={p.previewAssetUrl.startsWith('data:') ? p.previewAssetUrl : buildAuthedUrl(p.previewAssetUrl)}
                      alt={p.name}
                      width={28}
                      height={28}
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement;
                        if (img.parentElement) img.parentElement.style.display = 'none';
                      }}
                    />
                  </span>
                )}
                <div class="oasis-pref-meta">
                  <span class="oasis-pref-title oasis-truncate" title={p.name}>{p.name}</span>
                  <span class="oasis-pref-desc oasis-mono oasis-truncate">{p.kind} · v{p.version}</span>
                </div>
              </div>
              <span class="oasis-switch">
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={p.name}
                  checked={p.enabled}
                  disabled={saving || reloading}
                  onChange={() => void togglePack(p.id, !p.enabled)}
                />
                <span class="oasis-switch-track" aria-hidden="true" />
              </span>
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
