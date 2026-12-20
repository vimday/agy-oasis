import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { ClampedPopoverRect } from '../floating-layer.js';
import type { StageRuntimeContext, StageState } from '../types.js';
import { StageTabPanel, StudioTabPanel, ZenTabPanel } from './scene-popover-tabs.js';
import { ScenePopoverTelemetry } from './scene-popover-telemetry.js';
export { POPOVER_CSS } from './scene-popover-styles.js';

export type PopoverTabId = 'usage' | 'zen' | 'studio' | 'stage';

const TABS: ReadonlyArray<{
  id: PopoverTabId;
  labelKey: OasisMessageKey;
  destSection: 'stats' | 'live' | 'atelier' | 'stage';
  destLabelKey: OasisMessageKey;
}> = [
  { id: 'usage', labelKey: 'oasis.studio.usage', destSection: 'stats', destLabelKey: 'oasis.studio.usage' },
  { id: 'zen', labelKey: 'oasis.scene.zen', destSection: 'live', destLabelKey: 'oasis.studio.overview' },
  { id: 'studio', labelKey: 'oasis.scene.studio', destSection: 'atelier', destLabelKey: 'oasis.studio.appearance' },
  { id: 'stage', labelKey: 'oasis.scene.stage', destSection: 'stage', destLabelKey: 'oasis.tab.stage' },
];

export function ScenePopoverView({
  state, ctx, pos, nowMs, refreshing, activeTab, onSelectTab, onRefreshQuota, onClose,
}: {
  state: StageState;
  ctx: StageRuntimeContext;
  pos: ClampedPopoverRect;
  nowMs: number;
  refreshing: boolean;
  activeTab: PopoverTabId;
  onSelectTab: (tab: PopoverTabId) => void;
  onRefreshQuota: () => void;
  onClose: () => void;
}) {
  const { config } = state;
  const t = ctx.t;
  const muted = config.sensory.muted || config.sensory.acousticEngine === 'off';
  const soundAction = t(muted ? 'oasis.audio.unmute' : 'oasis.audio.mute');
  const current = TABS.find((item) => item.id === activeTab) ?? TABS[0];

  return (
    <div
      class="oasis-pop"
      style={{
        left: `${pos.left}px`,
        ...(pos.bottom !== undefined ? { bottom: `${pos.bottom}px` } : { top: `${pos.top ?? 12}px` }),
        maxHeight: `${Math.min(pos.maxHeight, 520)}px`,
      }}
      role="dialog"
      aria-label={t('oasis.stage.quickControls')}
      tabIndex={-1}
    >
      <div class="oasis-pop-head">
        <strong>{t('oasis.stage.quickControls')}</strong>
        <button
          type="button" class="oasis-btn" aria-label={soundAction}
          title={`${soundAction} · Alt+Shift+M`} aria-keyshortcuts="Alt+Shift+M"
          onClick={() => ctx.toggleMute()}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d={muted
              ? 'M8.5 3.5 5 6.5H2.5v3H5l3.5 3zM11.5 6l3 4M14.5 6l-3 4'
              : 'M8.5 3.5 5 6.5H2.5v3H5l3.5 3zM11.2 5.6a3.4 3.4 0 0 1 0 4.8M13.2 3.8a5.8 5.8 0 0 1 0 8.4'} />
          </svg>
          {t(muted ? 'oasis.stage.muted' : 'oasis.stage.soundOn')}
        </button>
        <button type="button" class="oasis-btn oasis-close" aria-label={t('oasis.action.close')} title={t('oasis.action.close')} onClick={onClose}>×</button>
      </div>

      <div class="oasis-seg" role="tablist" aria-label={t('oasis.stage.quickControls')}>
        {TABS.map((tab) => {
          const isSceneActive = tab.id !== 'usage' && config.scene === tab.id;
          return (
            <button
              key={tab.id} type="button" role="tab"
              aria-selected={activeTab === tab.id}
              aria-pressed={activeTab === tab.id}
              onClick={() => onSelectTab(tab.id)}
            >
              {isSceneActive && <span class="oasis-scene-dot" aria-hidden="true" />}
              {t(tab.labelKey)}
            </button>
          );
        })}
      </div>

      {activeTab === 'usage' && (
        config.telemetry.enabled
          ? <ScenePopoverTelemetry state={state} ctx={ctx} nowMs={nowMs} refreshing={refreshing} onRefreshQuota={onRefreshQuota} />
          : <div class="oasis-tel-meta">{t('oasis.studio.quotaEmpty')}</div>
      )}
      {activeTab === 'zen' && <ZenTabPanel state={state} ctx={ctx} />}
      {activeTab === 'studio' && <StudioTabPanel state={state} ctx={ctx} />}
      {activeTab === 'stage' && <StageTabPanel state={state} ctx={ctx} />}

      <div class="oasis-foot-row">
        <button
          type="button" class="oasis-foot"
          onClick={() => { onClose(); ctx.openNativePage(current.destSection); }}
        >
          <span>{t('oasis.stage.openStudio')} · {t(current.destLabelKey)}</span>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
        </button>
        <button
          type="button" class="oasis-foot oasis-foot-side"
          title={t('oasis.popover.openSidecar')}
          onClick={() => { onClose(); void ctx.openSidecarPane(); }}
        >
          {t('oasis.popover.openSidecar')}
        </button>
      </div>
    </div>
  );
}
