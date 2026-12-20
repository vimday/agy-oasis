import type { ScenePreset } from '@agy-oasis/protocol';
import type { ClampedPopoverRect } from '../floating-layer.js';
import type { StageRuntimeContext, StageState } from '../types.js';
import { ScenePopoverTelemetry } from './scene-popover-telemetry.js';
export { POPOVER_CSS } from './scene-popover-styles.js';

const SCENES: readonly ScenePreset[] = ['zen', 'studio', 'stage'];

export function ScenePopoverView({
  state, ctx, pos, nowMs, refreshing, onRefreshQuota, onClose,
}: {
  state: StageState;
  ctx: StageRuntimeContext;
  pos: ClampedPopoverRect;
  nowMs: number;
  refreshing: boolean;
  onRefreshQuota: () => void;
  onClose: () => void;
}) {
  const { config } = state;
  const t = ctx.t;
  const muted = config.sensory.muted || config.sensory.acousticEngine === 'off';
  const soundAction = t(muted ? 'oasis.audio.unmute' : 'oasis.audio.mute');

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

      <div class="oasis-seg" role="group" aria-label={t('oasis.scene')}>
        {SCENES.map((scene) => (
          <button
            key={scene} type="button" aria-pressed={config.scene === scene}
            onClick={() => { if (config.scene !== scene) ctx.setScene(scene); }}
          >
            {t(`oasis.scene.${scene}`)}
          </button>
        ))}
      </div>

      {config.telemetry.enabled && (
        <ScenePopoverTelemetry state={state} ctx={ctx} nowMs={nowMs} refreshing={refreshing} onRefreshQuota={onRefreshQuota} />
      )}

      <div class="oasis-foot-row">
        <button
          type="button" class="oasis-foot"
          onClick={() => { onClose(); ctx.openNativePage('stage'); }}
        >
          <span>{t('oasis.stage.openStudio')} · {t('oasis.tab.stage')}</span>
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
