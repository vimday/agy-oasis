import {
  DESKTOP_PET_TEMPERAMENTS, SURFACE_STYLES, type DesktopPetTemperament, type SurfaceStyle,
} from '@agy-oasis/protocol/browser';
import { resolveSurfaceStyle } from '@agy-oasis/theme-engine';
import { MELODY_TRACK_IDS, MELODY_TRACKS } from '@agy-oasis/sensory-engine';
import { PIANO_MODES } from '@agy-oasis/studio-ui/embedded';
import type { StageRuntimeContext, StageState } from '../types.js';

function isZhLocale(state: StageState, ctx: StageRuntimeContext): { zh: boolean; tw: boolean } {
  const raw = (ctx.getLocale?.() || state.config.locale.locale || '').toLowerCase();
  const zh = raw.startsWith('zh');
  return { zh, tw: zh && (raw.includes('tw') || raw.includes('hk') || raw.includes('hant')) };
}

function nextTemperament(cur: DesktopPetTemperament): DesktopPetTemperament {
  const idx = DESKTOP_PET_TEMPERAMENTS.indexOf(cur);
  return DESKTOP_PET_TEMPERAMENTS[(idx + 1) % DESKTOP_PET_TEMPERAMENTS.length] ?? 'calm';
}

function temperamentChipLabel(cur: DesktopPetTemperament, zh: boolean, tw: boolean): string {
  if (!zh) return cur === 'quiet' ? 'Pet: Quiet' : cur === 'playful' ? 'Pet: Playful' : 'Pet: Calm';
  if (tw) return cur === 'quiet' ? '伴侶: 安靜' : cur === 'playful' ? '伴侶: 靈動' : '伴侶: 溫和';
  return cur === 'quiet' ? '伴侣: 安静' : cur === 'playful' ? '伴侣: 灵动' : '伴侣: 温和';
}

function proxyChipLabel(mode: string, zh: boolean, tw: boolean): string {
  const manual = mode !== 'direct' && mode !== 'system';
  if (!zh) return manual ? `Proxy: ${mode.toUpperCase()}` : mode === 'direct' ? 'Proxy: Direct' : 'Proxy: Auto';
  if (tw) return manual ? `代理: ${mode.toUpperCase()}` : mode === 'direct' ? '代理: 直連' : '代理: 系統';
  return manual ? `代理: ${mode.toUpperCase()}` : mode === 'direct' ? '代理: 直连' : '代理: 系统';
}

function UtilityStrip({ state, ctx, onOpenPage }: { state: StageState; ctx: StageRuntimeContext; onOpenPage?: (page: 'proxy') => void }) {
  const { theme, proxy, desktopPet } = state.config;
  const { zh, tw } = isZhLocale(state, ctx);
  const t = ctx.t;
  const themeOn = Boolean(theme.enabled && theme.applyToHost);
  const proxyManual = proxy.mode !== 'direct' && proxy.mode !== 'system' && Boolean(proxy.host && proxy.port);
  const curTemp: DesktopPetTemperament = desktopPet.temperament ?? 'calm';
  const curMode = theme.params.mode ?? 'auto';
  const curSurface: SurfaceStyle = resolveSurfaceStyle(theme.params.surfaceStyle, theme.params.flatBorderless, theme.preset);
  const modeOrder = ['auto', 'light', 'dark'] as const;
  const surfaceKeys: Record<SurfaceStyle, string> = {
    layered: 'oasis.theme.surfaceLayered', hairline: 'oasis.theme.surfaceHairline',
    framed: 'oasis.theme.surfaceFramed', flat: 'oasis.theme.surfaceFlat',
  };
  return (
    <div class="oasis-quick-chips" role="group" aria-label={t('oasis.quick.title')}>
      <button type="button" class="oasis-qchip" data-utility="hostTheme" aria-pressed={themeOn}
        onClick={() => {
          const live = ctx.getState().config.theme;
          const next = !(live.enabled && live.applyToHost);
          ctx.patchConfig({ theme: { enabled: next, applyToHost: next } });
        }}>
        <i aria-hidden="true" />
        <span>{t('oasis.quick.hostTheme')}: {themeOn ? t(`oasis.theme.${theme.preset}`) : t('oasis.quick.nativeTheme')}</span>
      </button>
      {themeOn && (
        <button type="button" class="oasis-qchip" data-utility="themeMode" aria-pressed={curMode !== 'auto'}
          onClick={() => {
            const liveMode = ctx.getState().config.theme.params.mode ?? 'auto';
            const nextMode = modeOrder[(modeOrder.indexOf(liveMode) + 1) % modeOrder.length]!;
            ctx.patchConfig({ theme: { params: { mode: nextMode } } });
          }}>
          <i aria-hidden="true" />
          <span>{t(curMode === 'auto' ? 'oasis.power.auto' : curMode === 'light' ? 'oasis.theme.filterLight' : 'oasis.theme.filterDark')}</span>
        </button>
      )}
      {themeOn && (
        <button type="button" class="oasis-qchip" data-utility="surfaceStyle" aria-pressed={curSurface !== 'layered'}
          onClick={() => {
            const liveT = ctx.getState().config.theme;
            const liveS = resolveSurfaceStyle(liveT.params.surfaceStyle, liveT.params.flatBorderless, liveT.preset);
            const nextS = SURFACE_STYLES[(SURFACE_STYLES.indexOf(liveS) + 1) % SURFACE_STYLES.length]!;
            ctx.patchConfig({ theme: { params: { surfaceStyle: nextS, flatBorderless: nextS === 'flat' } } });
          }}>
          <i aria-hidden="true" />
          <span>{t(surfaceKeys[curSurface])}</span>
        </button>
      )}
      {desktopPet.enabled && (
        <button type="button" class="oasis-qchip" data-utility="temperament" aria-pressed={curTemp !== 'quiet'}
          onClick={() => {
            const liveTemp = ctx.getState().config.desktopPet.temperament ?? 'calm';
            ctx.patchConfig({ desktopPet: { temperament: nextTemperament(liveTemp) } });
          }}>
          <i aria-hidden="true" />
          <span>{temperamentChipLabel(curTemp, zh, tw)}</span>
        </button>
      )}
      <button type="button" class="oasis-qchip" data-utility="proxy" aria-pressed={proxyManual}
        onClick={() => onOpenPage ? onOpenPage('proxy') : ctx.openNativePage('proxy')}>
        <i aria-hidden="true" />
        <span>{proxyChipLabel(proxy.mode, zh, tw)}</span>
      </button>
    </div>
  );
}

// Keep the task-specific control in reach. The workspace owns detailed settings.
export function ScenePopoverQuick({ state, ctx, onOpenPage }: {
  state: StageState;
  ctx: StageRuntimeContext;
  onOpenPage?: (page: 'proxy') => void;
}) {
  const { scene, sensory, telemetry } = state.config;
  const t = ctx.t;
  let primary;
  if (scene === 'zen') {
    primary = (
      <div class="oasis-quiet-tools">
        {telemetry.enabled && (
          <button type="button" data-quick="focusTimer" aria-pressed={telemetry.focusChronometer}
            onClick={() => ctx.patchConfig({ telemetry: { focusChronometer: !ctx.getState().config.telemetry.focusChronometer } })}>
            <i aria-hidden="true" />{t('oasis.quick.focusTimer')}
          </button>
        )}
        <button type="button" data-quick="autoZen" aria-pressed={sensory.autoMuteOnMirror}
          disabled={state.isScreenMirrored && sensory.autoMuteOnMirror}
          onClick={() => {
            const live = ctx.getState();
            if (live.isScreenMirrored && live.config.sensory.autoMuteOnMirror) return;
            ctx.patchConfig({ sensory: { autoMuteOnMirror: !live.config.sensory.autoMuteOnMirror } });
          }}>
          <i aria-hidden="true" />{t('oasis.quick.autoZen')}
        </button>
      </div>
    );
  } else if (scene === 'studio') {
    primary = (
      <label class="oasis-quick-field">
        <span>{t('oasis.stage.visualizer')}</span>
        <select data-quick="visualizer" value={sensory.pianoMode} onChange={(e) => {
          const mode = PIANO_MODES.find(({ id }) => id === e.currentTarget.value);
          if (mode && ctx.getState().config.sensory.pianoMode !== mode.id) {
            ctx.patchConfig({ sensory: { pianoMode: mode.id } });
          }
        }}>
          {PIANO_MODES.map(({ id, key }) => <option key={id} value={id}>{t(key)}</option>)}
        </select>
      </label>
    );
  } else {
    const value = sensory.pianoTypingMode === 'keymap' ? 'keymap' : sensory.pianoMelodyTrack;
    primary = (
      <label class="oasis-quick-field">
        <span>{t('oasis.quick.track')}</span>
        <select data-quick="track" value={value} onChange={(e) => {
          const choice = e.currentTarget.value;
          if (choice === value) return;
          const track = MELODY_TRACK_IDS.find(id => id === choice);
          if (!track && choice !== 'keymap') return;
          if (ctx.isMelodyPreviewing?.()) ctx.stopMelodyPreview();
          ctx.patchConfig({ sensory: track
            ? { pianoTypingMode: 'melody', pianoMelodyTrack: track }
            : { pianoTypingMode: 'keymap' } });
        }}>
          <option value="keymap">{t('oasis.piano.modeKeymap')}</option>
          {MELODY_TRACK_IDS.map(id => <option key={id} value={id}>{t(MELODY_TRACKS[id].i18nKey)}</option>)}
        </select>
      </label>
    );
  }

  return (
    <>
      {primary}
      <UtilityStrip state={state} ctx={ctx} onOpenPage={onOpenPage} />
    </>
  );
}
