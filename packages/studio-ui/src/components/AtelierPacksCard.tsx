import { useEffect, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { buildAuthedUrl, studioApi } from '../api-client.js';
import type { EntityMode, StudioSnapshot } from '../types.js';
import { IconSpark } from './Icons.js';

interface AtelierPacksCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onSensoryChange: (patch: { entityMode?: EntityMode; activeEntityPackId?: string | null }) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function AtelierPacksCard({ snapshot, onLocalPatch, onSensoryChange, onStatus, t }: AtelierPacksCardProps) {
  const [prismPath, setPrismPath] = useState(snapshot.prismpetDefaultDir ?? '');
  const sensory = snapshot.sensory;

  useEffect(() => {
    if (!prismPath && snapshot.prismpetDefaultDir) setPrismPath(snapshot.prismpetDefaultDir);
  }, [snapshot.prismpetDefaultDir]);

  const importPrismPet = async () => {
    onStatus('Importing PrismPet sprites...');
    try {
      const res = await studioApi.importPrismPet(prismPath);
      onStatus(`Imported ${res.speciesCount} species (${res.totalSpritesCopied} sprites, ${res.propsImported} props)`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Import failed');
    }
  };

  const togglePack = async (id: string, enabled: boolean) => {
    onLocalPatch({ packs: snapshot.packs.map((p) => (p.id === id ? { ...p, enabled } : p)) });
    try { await studioApi.togglePack(id, enabled); } catch {}
  };

  return (
    <section class="oasis-card">
      <div class="oasis-card-head" style={{ flexWrap: 'wrap' }}>
        <h3>{t('oasis.packs.title', 'Open Packs & PrismPet Importer')}</h3>
        <div class="oasis-row">
          {snapshot.prismpetDefaultDir && <span class="oasis-pill ok">{t('oasis.atelier.autoDetected', 'Auto-Detected')}</span>}
          <span class="oasis-pill">{snapshot.packs.length}</span>
        </div>
      </div>

      <div class="oasis-item">
        <span class="oasis-muted">{t('oasis.packs.importPrismPet', 'PrismPet Batch Sprite Importer')}</span>
        <div class="oasis-row" style={{ flexWrap: 'wrap', minWidth: 0 }}>
          <input
            class="oasis-input"
            style={{ flex: '1 1 160px', minWidth: 0 }}
            placeholder="/path/to/antigravity-prismpet/assets"
            value={prismPath}
            onInput={(e) => setPrismPath((e.target as HTMLInputElement).value)}
          />
          <button type="button" class="oasis-btn primary" style={{ flexShrink: 0 }} onClick={() => void importPrismPet()}>
            <IconSpark size={12} />
            {t('oasis.atelier.autoDetectPrismPet', 'Import PrismPet')}
          </button>
        </div>
      </div>

      {snapshot.packs.length > 0 && (
        <div class="oasis-grid-2">
          {snapshot.packs.map((p) => (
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
                <div class="oasis-row" style={{ flexShrink: 0, flexWrap: 'wrap' }}>
                  {p.kind === 'entity' && (() => {
                    const isActivePack = sensory?.activeEntityPackId === p.id;
                    return (
                      <button
                        type="button"
                        class={`oasis-btn sm ${isActivePack ? 'primary' : ''}`}
                        aria-pressed={isActivePack}
                        onClick={() => onSensoryChange({ entityMode: 'companion', activeEntityPackId: p.id })}
                      >
                        {isActivePack ? t('oasis.status.active', 'Active') : t('oasis.atelier.use', 'Use')}
                      </button>
                    );
                  })()}
                  <button type="button" class={`oasis-btn sm ${p.enabled ? 'primary' : ''}`} onClick={() => void togglePack(p.id, !p.enabled)}>
                    {p.enabled ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
