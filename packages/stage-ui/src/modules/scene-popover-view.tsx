import { IconMute, IconPane, IconVolume, OasisMark, ScenePicker, modeAdjusted } from '@agy-oasis/studio-ui/chrome';
import type { ClampedPopoverRect } from '../floating-layer.js';
import type { StageRuntimeContext, StageState } from '../types.js';
import { isStageVisualSuppressed } from './composer-stage.js';
import { ScenePopoverQuick } from './scene-popover-quick.js';
import { ScenePopoverTelemetry } from './scene-popover-telemetry.js';
export { POPOVER_CSS } from './scene-popover-styles.js';

export interface ScenePopoverViewProps {
  state: StageState;
  ctx: StageRuntimeContext;
  pos: ClampedPopoverRect;
  nowMs: number;
  refreshing: boolean;
  onRefreshQuota: () => void;
  onClose: () => void;
}

export function ScenePopoverView({ state, ctx, pos, nowMs, refreshing, onRefreshQuota, onClose }: ScenePopoverViewProps) {
  const { scene, sensory, theme, telemetry } = state.config;
  const t = ctx.t;
  const suppressed = isStageVisualSuppressed(state);
  const muted = suppressed || sensory.muted || sensory.acousticEngine === 'off';
  const sound = t(muted ? 'oasis.stage.muted' : 'oasis.stage.soundOn');
  const soundAction = t(suppressed ? 'oasis.pill.autoZen' : muted ? 'oasis.audio.unmute' : 'oasis.audio.mute');
  const adjusted = modeAdjusted({
    scene, muted: sensory.muted, voice: sensory.acousticEngine === 'native-grand' ? 'grand' : sensory.acousticEngine,
    sensory: { entityMode: sensory.entityMode, instrumentArchetype: sensory.instrumentArchetype,
      pianoMode: sensory.pianoMode, borderBeam: theme.borderBeamEnabled, perimeterRing: theme.perimeterRingEnabled },
  });
  const muteShortcut = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
    ? '⌥⇧M'
    : 'Alt+Shift+M';
  const isDark = typeof ctx.isDark === 'function' ? ctx.isDark() : Boolean(state.isDark);
  const open = (page: 'live' | 'stats' | 'atelier' | 'stage' | 'proxy') => {
    onClose();
    ctx.openNativePage(page);
  };
  return (
    <div class="oasis-pop" data-native={String(!theme.applyToHost)} data-oasis-scheme={isDark ? 'dark' : 'light'} style={{
      left: `${pos.left}px`,
      ...(pos.bottom !== undefined ? { bottom: `${pos.bottom}px` } : { top: `${pos.top ?? 12}px` }),
      maxHeight: `${Math.min(pos.maxHeight, 556)}px`,
    }} role="dialog" aria-modal="false" aria-label={t('oasis.stage.quickControls')} tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== 'Tab') return;
        const focusable = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"]),[href]:not([tabindex="-1"]),input:not([disabled]):not([tabindex="-1"]),select:not([disabled]):not([tabindex="-1"]),textarea:not([disabled]):not([tabindex="-1"]),[tabindex]:not([tabindex="-1"])'));
        if (!focusable.length) return;
        const root = e.currentTarget.getRootNode?.() as { activeElement?: Element | null } | undefined;
        const cur = root?.activeElement ?? document.activeElement;
        const first = focusable[0]!, last = focusable[focusable.length - 1]!;
        if (e.shiftKey && (cur === first || cur === e.currentTarget)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
      }}>
      <header class="oasis-pop-head">
        <span class="oasis-pop-brand">
          <OasisMark size={18} />
          <strong>Oasis</strong>
          {adjusted && (
            <button type="button" class="oasis-custom-mark" disabled={suppressed}
              title={t('oasis.mode.reset')} aria-label={`${t('oasis.mode.custom')} — ${t('oasis.mode.reset')}`}
              onClick={() => { if (!isStageVisualSuppressed(ctx.getState())) ctx.setScene(scene); }}>
              {t('oasis.mode.custom')}
            </button>
          )}
        </span>
        <button type="button" class="oasis-btn oasis-pop-sound" data-sound={muted || suppressed ? 'off' : 'on'} aria-label={soundAction} disabled={suppressed}
          title={`${soundAction} · ${muteShortcut}`} aria-keyshortcuts="Alt+Shift+M"
          onClick={() => { if (!isStageVisualSuppressed(ctx.getState())) ctx.toggleMute(); }}>
          {muted ? <IconMute size={14} /> : <IconVolume size={14} />}
          <span>{suppressed ? soundAction : sound}</span>
        </button>
        <button type="button" class="oasis-btn oasis-close" aria-label={t('oasis.action.close')}
          title={t('oasis.action.close')} onClick={onClose}>×</button>
      </header>

      <div class="oasis-pop-body">
        <ScenePicker scene={scene} t={t} isDark={isDark} actual={adjusted ? sound : undefined} suppressed={suppressed}
          artTheme={theme.applyToHost && state.compiledTheme?.tokens ? { bg0: state.compiledTheme.tokens.surfaces.s2, bg1: state.compiledTheme.tokens.surfaces.s1, well: state.compiledTheme.tokens.surfaces.s0, ink: state.compiledTheme.tokens.inks.foreground, mut: state.compiledTheme.tokens.inks.mutedForeground, ac: state.compiledTheme.tokens.accent.primary } : undefined}
          onChange={(id) => { if (ctx.getState().config.scene !== id) ctx.setScene(id); }} />
        <ScenePopoverQuick state={state} ctx={ctx} onOpenPage={open} />
        {telemetry.enabled
          ? <ScenePopoverTelemetry state={state} ctx={ctx} nowMs={nowMs} refreshing={refreshing} onRefreshQuota={onRefreshQuota} />
          : <div class="oasis-tel-meta">{t('oasis.studio.telemetryOff')}</div>}
      </div>

      <footer class="oasis-foot-row">
        <button type="button" class="oasis-foot" data-open-page="live" onClick={() => open('live')}>
          {t('oasis.stage.openStudio')} <span aria-hidden="true">↗</span>
        </button>
        <nav class="oasis-foot-nav" aria-label={t('oasis.brand')}>
          <button type="button" class="oasis-btn" data-open-page="stats" onClick={() => open('stats')}>{t('oasis.studio.usage')}</button>
          <button type="button" class="oasis-btn" data-open-page="atelier" onClick={() => open('atelier')}>{t('oasis.studio.appearance')}</button>
          <button type="button" class="oasis-btn" data-open-page="stage" onClick={() => open('stage')}>{t('oasis.tab.stage')}</button>
        </nav>
        <span class="oasis-foot-sep" aria-hidden="true" />
        <button type="button" class="oasis-btn oasis-foot-side"
          aria-label={t('oasis.popover.openSidecar')} title={t('oasis.popover.openSidecar')}
          onClick={() => { onClose(); void ctx.openSidecarPane(); }}>
          <IconPane size={14} /><span class="oasis-sr-only">{t('oasis.popover.openSidecar')}</span>
        </button>
      </footer>
    </div>
  );
}
