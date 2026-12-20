import { useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { buildAuthedUrl } from '../api-client.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { IconSync } from './Icons.js';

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
      if (!res.ok) throw new Error(res.error?.message ?? t('oasis.atelier.packReloadFailed'));
      const fresh = await studioApi.getSnapshot().catch(() => null);
      if (fresh) onLocalPatch({ packs: fresh.packs });
      onStatus(t('oasis.atelier.packsReloaded', 'Reloaded {n} pack(s)', { n: res.data?.count ?? fresh?.packs.length ?? snapshot.packs.length }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.atelier.packReloadFailed', 'Pack reload failed'));
    } finally {
      setReloading(false);
    }
  };

  const [saving, setSaving] = useState(false);
  const togglePack = async (id: string, enabled: boolean) => {
    if (saving || reloading) return;
    setSaving(true);
    try {
      await studioApi.togglePack(id, enabled);
      onLocalPatch({ packs: snapshot.packs.map((p) => (p.id === id ? { ...p, enabled } : p)) });
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.atelier.packToggleFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section class="oasis-card">
      <div class="oasis-card-head" style={{ flexWrap: 'wrap' }}>
        <h3>{t('oasis.studio.packs')}</h3>
        <div class="oasis-row">
          <span class="oasis-pill">{snapshot.packs.length}</span>
          <button type="button" class="oasis-btn sm" disabled={saving || reloading} onClick={() => void reloadPacks()}>
            <IconSync size={11} class={reloading ? 'oasis-spin' : undefined} />
            {t('oasis.action.refresh', 'Reload')}
          </button>
        </div>
      </div>

      {snapshot.packs.length === 0 ? (
        <div class="oasis-item box">
          <span class="oasis-muted">
            {t('oasis.atelier.packsEmptyHint', 'Drop custom entity, sound, theme, or rules packs into {path} and click Reload.', { path: '~/.gemini/oasis/packs' })}
          </span>
        </div>
      ) : (
        <div class="oasis-grid-2">
          {snapshot.packs.map((p) => {
            return (
              <div key={p.id} class="oasis-item" style={{ minWidth: 0 }}>
                <div class="oasis-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
                  <div class="oasis-row" style={{ minWidth: 0, flex: '1 1 130px', flexWrap: 'nowrap' }}>
                    {p.previewAssetUrl && (
                      <span class="oasis-sprite-stage" style={{ padding: '4px', flexShrink: 0 }}>
                        <img
                          src={p.previewAssetUrl.startsWith('data:') ? p.previewAssetUrl : buildAuthedUrl(p.previewAssetUrl)}
                          alt={p.name}
                          width={28}
                          height={28}
                          style={{ imageRendering: 'pixelated', borderRadius: '4px', display: 'block' }}
                          onError={(e) => {
                            const img = e.currentTarget as HTMLImageElement;
                            if (img.parentElement) img.parentElement.style.display = 'none';
                          }}
                        />
                      </span>
                    )}
                    <div class="oasis-col" style={{ gap: '1px', minWidth: 0, flex: 1 }}>
                      <strong class="oasis-truncate" style={{ fontSize: '12px' }} title={p.name}>{p.name}</strong>
                      <span class="oasis-muted oasis-mono oasis-truncate" style={{ fontSize: '10px' }}>{p.kind} · v{p.version}</span>
                    </div>
                  </div>
                  <div class="oasis-row" style={{ flexShrink: 0 }}>
                      <button
                        type="button"
                        class={`oasis-btn sm ${p.enabled ? 'primary' : ''}`}
                        aria-label={p.name}
                        disabled={saving || reloading}
                        aria-pressed={p.enabled}
                        onClick={() => void togglePack(p.id, !p.enabled)}
                      >
                        {p.enabled ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
                      </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
