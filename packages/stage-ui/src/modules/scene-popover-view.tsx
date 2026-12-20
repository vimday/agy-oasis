import { useState } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import { IconMute, IconPane, IconVolume, OasisMark } from '@agy-oasis/studio-ui';
import type { ClampedPopoverRect } from '../floating-layer.js';
import type { StageRuntimeContext, StageState } from '../types.js';
import { isStageVisualSuppressed } from './composer-stage.js';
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

export interface ScenePopoverViewProps {
  state: StageState;
  ctx: StageRuntimeContext;
  pos: ClampedPopoverRect;
  nowMs: number;
  refreshing: boolean;
  activeTab?: PopoverTabId;
  onSelectTab?: (tab: PopoverTabId) => void;
  onRefreshQuota: () => void;
  onClose: () => void;
}

function ScenePopoverContent({
  state, ctx, pos, nowMs, refreshing, activeTab, onSelectTab, onRefreshQuota, onClose,
}: Omit<ScenePopoverViewProps, 'activeTab' | 'onSelectTab'> & {
  activeTab: PopoverTabId;
  onSelectTab: (tab: PopoverTabId) => void;
}) {
  const { config } = state;
  const t = ctx.t;
  const suppressed = isStageVisualSuppressed(state);
  const muted = suppressed || config.sensory.muted || config.sensory.acousticEngine === 'off';
  const soundAction = t(suppressed ? 'oasis.pill.autoZen' : muted ? 'oasis.audio.unmute' : 'oasis.audio.mute');
  const current = TABS.find((item) => item.id === activeTab) ?? TABS[0];

  const move = (event: KeyboardEvent, index: number) => {
    if (event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + TABS.length - 1) % TABS.length; break;
      case 'ArrowRight': next = (index + 1) % TABS.length; break;
      case 'Home': next = 0; break;
      case 'End': next = TABS.length - 1; break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    const list = (event.currentTarget as HTMLElement).parentElement;
    onSelectTab(TABS[next].id);
    list?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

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
      <header class="oasis-pop-head">
        <OasisMark size={22} />
        <strong>{t('oasis.brand')}</strong>
        <button
          type="button" class="oasis-btn oasis-pop-sound" aria-label={soundAction} disabled={suppressed}
          title={`${soundAction} · Alt+Shift+M`} aria-keyshortcuts="Alt+Shift+M"
          onClick={() => ctx.toggleMute()}
        >
          {muted ? <IconMute size={15} /> : <IconVolume size={15} />}
          <span>{suppressed ? soundAction : t(muted ? 'oasis.stage.muted' : 'oasis.stage.soundOn')}</span>
        </button>
        <button
          type="button" class="oasis-btn oasis-close" aria-label={t('oasis.action.close')}
          title={t('oasis.action.close')} onClick={onClose}
        >×</button>
      </header>

      <div class="oasis-seg" role="tablist" aria-label={t('oasis.stage.quickControls')}>
        {TABS.map((tab, index) => {
          const isSceneActive = tab.id !== 'usage' && config.scene === tab.id;
          return (
            <button
              key={tab.id} type="button" role="tab"
              id={`oasis-tab-${tab.id}`} aria-controls="oasis-active-panel"
              aria-selected={current.id === tab.id} tabIndex={current.id === tab.id ? 0 : -1}
              aria-current={isSceneActive ? 'true' : undefined}
              title={t(tab.labelKey)}
              onKeyDown={(e) => move(e, index)}
              onClick={() => onSelectTab(tab.id)}
            >
              {isSceneActive && <span class="oasis-scene-dot" aria-hidden="true" />}
              <span>{t(tab.labelKey)}</span>
            </button>
          );
        })}
      </div>

      <div
        key={current.id} class="oasis-pane" role="tabpanel" tabIndex={0}
        id="oasis-active-panel" aria-labelledby={`oasis-tab-${current.id}`}
      >
        {current.id === 'usage' && (
          config.telemetry.enabled
            ? <ScenePopoverTelemetry state={state} ctx={ctx} nowMs={nowMs} refreshing={refreshing} onRefreshQuota={onRefreshQuota} />
            : <div class="oasis-tel-meta">{t('oasis.studio.telemetryOff')}</div>
        )}
        {current.id === 'zen' && <ZenTabPanel state={state} ctx={ctx} />}
        {current.id === 'studio' && <StudioTabPanel state={state} ctx={ctx} />}
        {current.id === 'stage' && <StageTabPanel state={state} ctx={ctx} />}
      </div>

      <footer class="oasis-foot-row">
        <button
          type="button" class="oasis-foot" data-open-page={current.destSection}
          onClick={() => { onClose(); ctx.openNativePage(current.destSection); }}
        >
          <span>{t('oasis.stage.openStudio')} · {t(current.destLabelKey)}</span>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
        </button>
        <button
          type="button" class="oasis-foot oasis-foot-side"
          aria-label={t('oasis.popover.openSidecar')} title={t('oasis.popover.openSidecar')}
          onClick={() => { onClose(); void ctx.openSidecarPane(); }}
        >
          <IconPane size={16} />
          <span class="oasis-sr-only">{t('oasis.popover.openSidecar')}</span>
        </button>
      </footer>
    </div>
  );
}

function StatefulScenePopoverView(props: ScenePopoverViewProps) {
  const [tab, setTab] = useState<PopoverTabId>('usage');
  return ScenePopoverContent({
    ...props,
    activeTab: tab,
    onSelectTab: (next) => { setTab(next); props.onSelectTab?.(next); },
  });
}

export function ScenePopoverView(props: ScenePopoverViewProps) {
  if (props.activeTab === undefined) return <StatefulScenePopoverView {...props} />;
  return ScenePopoverContent({ ...props, activeTab: props.activeTab, onSelectTab: props.onSelectTab ?? (() => {}) });
}
