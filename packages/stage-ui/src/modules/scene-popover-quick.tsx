import {
  DESKTOP_PET_TEMPERAMENTS, SURFACE_STYLES, type DesktopPetTemperament, type SurfaceStyle,
} from '@agy-oasis/protocol/browser';
import { resolveSurfaceStyle } from '@agy-oasis/theme-engine';
import { MELODY_TRACK_IDS, MELODY_TRACKS } from '@agy-oasis/sensory-engine';
import { PIANO_MODES } from '@agy-oasis/studio-ui/chrome';
import type { StageRuntimeContext, StageState } from '../types.js';

const QUICK_CHIP_COPY: Readonly<Record<string, readonly [string, string, string, string, string, string]>> = {
  en: ['Pet', 'Quiet', 'Calm', 'Playful', 'Proxy', 'Direct'],
  'zh-cn': ['伴侣', '安静', '温和', '灵动', '代理', '直连'],
  'zh-tw': ['伴侶', '安靜', '溫和', '靈動', '代理', '直連'],
  ja: ['相棒', '静か', '穏やか', '活発', 'プロキシ', '直接'],
  ko: ['동반자', '조용함', '차분함', '활발함', '프록시', '직접'],
  de: ['Begleiter', 'Ruhig', 'Sanft', 'Lebhaft', 'Proxy', 'Direkt'],
  es: ['Compañero', 'Tranquilo', 'Sereno', 'Juguetón', 'Proxy', 'Directo'],
  fr: ['Compagnon', 'Calme', 'Doux', 'Vif', 'Proxy', 'Direct'],
  'pt-br': ['Companheiro', 'Quieto', 'Calmo', 'Animado', 'Proxy', 'Direto'],
  ru: ['Спутник', 'Тихий', 'Спокойный', 'Игривый', 'Прокси', 'Напрямую'],
  th: ['คู่หู', 'เงียบ', 'สงบ', 'ร่าเริง', 'พร็อกซี', 'ตรง'],
  tr: ['Eşlikçi', 'Sessiz', 'Sakin', 'Neşeli', 'Proxy', 'Doğrudan'],
  vi: ['Bạn đồng hành', 'Yên tĩnh', 'Dịu dàng', 'Năng động', 'Proxy', 'Trực tiếp'],
};

function resolveChipCopy(state: StageState, ctx: StageRuntimeContext): readonly [string, string, string, string, string, string] {
  const raw = (ctx.getLocale?.() || state.config.locale.locale || 'en').toLowerCase();
  if (QUICK_CHIP_COPY[raw]) return QUICK_CHIP_COPY[raw]!;
  if (raw.startsWith('zh')) return raw.includes('tw') || raw.includes('hk') || raw.includes('hant') ? QUICK_CHIP_COPY['zh-tw']! : QUICK_CHIP_COPY['zh-cn']!;
  const base = raw.split('-')[0]!;
  return QUICK_CHIP_COPY[base] ?? QUICK_CHIP_COPY.en!;
}

function nextTemperament(cur: DesktopPetTemperament): DesktopPetTemperament {
  const idx = DESKTOP_PET_TEMPERAMENTS.indexOf(cur);
  return DESKTOP_PET_TEMPERAMENTS[(idx + 1) % DESKTOP_PET_TEMPERAMENTS.length] ?? 'calm';
}

function temperamentChipLabel(cur: DesktopPetTemperament, copy: readonly [string, string, string, string, string, string]): string {
  return `${copy[0]}: ${cur === 'quiet' ? copy[1] : cur === 'playful' ? copy[3] : copy[2]}`;
}

function proxyChipLabel(mode: string, copy: readonly [string, string, string, string, string, string], autoLabel: string): string {
  const manual = mode !== 'direct' && mode !== 'system';
  return `${copy[4]}: ${manual ? mode.toUpperCase() : mode === 'direct' ? copy[5] : autoLabel}`;
}

function UtilityStrip({ state, ctx, onOpenPage }: { state: StageState; ctx: StageRuntimeContext; onOpenPage?: (page: 'proxy') => void }) {
  const { theme, proxy, desktopPet } = state.config;
  const copy = resolveChipCopy(state, ctx);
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
        <div class="oasis-mode-seg" role="radiogroup" data-utility="themeMode" aria-label={t('oasis.theme')}>
          {modeOrder.map((m, i) => (
            <button key={m} type="button" role="radio" aria-checked={curMode === m} tabIndex={curMode === m ? 0 : -1}
              onClick={() => { if (ctx.getState().config.theme.params.mode !== m) ctx.patchConfig({ theme: { params: { mode: m } } }); }}
              onKeyDown={(e) => {
                const nextIdx = e.key === 'Home' ? 0 : e.key === 'End' ? modeOrder.length - 1
                  : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % modeOrder.length
                  : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + modeOrder.length) % modeOrder.length : -1;
                if (nextIdx < 0) return;
                e.preventDefault();
                const nextMode = modeOrder[nextIdx]!;
                if (ctx.getState().config.theme.params.mode !== nextMode) ctx.patchConfig({ theme: { params: { mode: nextMode } } });
                (e.currentTarget.parentElement?.querySelectorAll('[role="radio"]')[nextIdx] as HTMLElement | undefined)?.focus?.();
              }}>
              {t(m === 'auto' ? 'oasis.power.auto' : m === 'light' ? 'oasis.theme.filterLight' : 'oasis.theme.filterDark')}
            </button>
          ))}
        </div>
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
          <span>{temperamentChipLabel(curTemp, copy)}</span>
        </button>
      )}
      <button type="button" class="oasis-qchip" data-utility="proxy" data-active={proxyManual ? '1' : '0'}
        onClick={() => onOpenPage ? onOpenPage('proxy') : ctx.openNativePage('proxy')}>
        <i aria-hidden="true" />
        <span>{proxyChipLabel(proxy.mode, copy, t('oasis.power.auto'))}</span>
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
