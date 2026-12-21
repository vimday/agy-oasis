import type { AcousticEngine, EntityMode, OasisConfigPatch, PianoMode } from '@agy-oasis/protocol';
import { MELODY_TRACK_IDS, MELODY_TRACKS } from '@agy-oasis/sensory-engine';
import type { StageRuntimeContext, StageState } from '../types.js';

const STUDIO_VIS_CYCLE: readonly PianoMode[] = ['band', 'melodyhop', 'duel', 'cyberrun', 'pulse', 'spectrum', 'spacewalk', 'cyberpunk', 'piano', 'off'];
const STAGE_VIS_CYCLE: readonly PianoMode[] = ['piano', 'band', 'melodyhop', 'duel', 'cyberrun', 'spacewalk', 'cyberpunk', 'spectrum', 'pulse', 'off'];
const ENTITY_CYCLE: readonly EntityMode[] = ['instrument', 'companion', 'hybrid', 'off'];
const VOICE_CYCLE: readonly AcousticEngine[] = ['felt', 'kalimba', 'tactile', 'rain', 'native-grand'];

const VIS_LABEL_KEY: Readonly<Record<PianoMode, string>> = {
  melodyhop: 'oasis.stage.melodyhop', band: 'oasis.stage.band', duel: 'oasis.stage.duel', cyberrun: 'oasis.stage.cyberrun', pulse: 'oasis.stage.horizonPulse', spectrum: 'oasis.stage.spectrum',
  spacewalk: 'oasis.stage.spacewalk', cyberpunk: 'oasis.stage.cyberpunk', piano: 'oasis.stage.piano', off: 'oasis.state.off',
};
const ENTITY_LABEL_KEY: Readonly<Record<EntityMode, string>> = {
  instrument: 'oasis.stage.instrument', companion: 'oasis.stage.companion', hybrid: 'oasis.stage.hybrid', off: 'oasis.state.off',
};
const VOICE_LABEL_KEY: Readonly<Record<AcousticEngine, string>> = {
  off: 'oasis.stage.silent', felt: 'oasis.audio.feltPiano', kalimba: 'oasis.audio.kalimba',
  tactile: 'oasis.audio.tactile', rain: 'oasis.audio.softRain', 'native-grand': 'oasis.audio.coreAudio',
};

interface QuickTile {
  id: string;
  label: string;
  value: string;
  active: boolean;
  onClick: () => void;
}

function nextIn<T>(list: readonly T[], current: T): T {
  return list[(list.indexOf(current) + 1) % list.length];
}

function buildTiles(state: StageState, ctx: StageRuntimeContext): QuickTile[] {
  const { scene, sensory, theme, telemetry } = state.config;
  const t = ctx.t;
  const patch = (p: OasisConfigPatch) => ctx.patchConfig(p);
  const onOff = (on: boolean) => t(on ? 'oasis.state.on' : 'oasis.state.off');

  const hostTheme = (): QuickTile => ({
    id: 'hostTheme',
    label: t('oasis.quick.hostTheme'),
    value: theme.applyToHost ? t(`oasis.theme.${theme.preset}`) : t('oasis.quick.nativeTheme'),
    active: Boolean(theme.applyToHost),
    onClick: () => {
      const next = !ctx.getState().config.theme.applyToHost;
      patch({ theme: { applyToHost: next, enabled: next } });
    },
  });

  const perimeterRing = (): QuickTile => ({
    id: 'perimeterRing',
    label: t('oasis.stage.perimeterRing'),
    value: onOff(theme.perimeterRingEnabled),
    active: Boolean(theme.perimeterRingEnabled),
    onClick: () => patch({ theme: { perimeterRingEnabled: !ctx.getState().config.theme.perimeterRingEnabled } }),
  });

  const visualizer = (cycle: readonly PianoMode[]): QuickTile => ({
    id: 'visualizer',
    label: t('oasis.stage.visualizer'),
    value: t(VIS_LABEL_KEY[sensory.pianoMode] ?? 'oasis.state.off'),
    active: sensory.pianoMode !== 'off',
    onClick: () => patch({ sensory: { pianoMode: nextIn(cycle, ctx.getState().config.sensory.pianoMode) } }),
  });

  if (scene === 'zen') {
    return [
      hostTheme(),
      perimeterRing(),
      {
        id: 'autoZen', label: t('oasis.quick.autoZen'), value: onOff(sensory.autoMuteOnMirror),
        active: Boolean(sensory.autoMuteOnMirror),
        onClick: () => patch({ sensory: { autoMuteOnMirror: !ctx.getState().config.sensory.autoMuteOnMirror } }),
      },
      {
        id: 'focusTimer', label: t('oasis.quick.focusTimer'), value: onOff(telemetry.focusChronometer),
        active: Boolean(telemetry.focusChronometer),
        onClick: () => patch({ telemetry: { focusChronometer: !ctx.getState().config.telemetry.focusChronometer } }),
      },
    ];
  }

  if (scene === 'stage') {
    const typingMode = sensory.pianoTypingMode ?? 'melody';
    const trackDef = MELODY_TRACKS[sensory.pianoMelodyTrack ?? 'clair-de-lune'] ?? MELODY_TRACKS['clair-de-lune'];
    return [
      visualizer(STAGE_VIS_CYCLE),
      {
        id: 'voice', label: t('oasis.quick.voice'), value: t(VOICE_LABEL_KEY[sensory.acousticEngine] ?? 'oasis.stage.silent'),
        active: sensory.acousticEngine !== 'off' && !sensory.muted,
        onClick: () => {
          const next = nextIn(VOICE_CYCLE, ctx.getState().config.sensory.acousticEngine);
          patch({ sensory: { acousticEngine: next, ...(next === 'native-grand' ? { nativeAudioBridge: true } : {}) } });
        },
      },
      {
        id: 'playStyle', label: t('oasis.quick.playStyle'),
        value: t(typingMode === 'melody' ? 'oasis.piano.modeMelody' : 'oasis.piano.modeKeymap'),
        active: typingMode === 'melody',
        onClick: () => {
          const next = (ctx.getState().config.sensory.pianoTypingMode ?? 'melody') === 'melody' ? 'keymap' : 'melody';
          if (next !== 'melody') ctx.stopMelodyPreview?.();
          patch({ sensory: { pianoTypingMode: next } });
        },
      },
      {
        id: 'track', label: t('oasis.quick.track'), value: t(trackDef.i18nKey), active: typingMode === 'melody',
        onClick: () => {
          if (ctx.isMelodyPreviewing?.()) ctx.stopMelodyPreview?.();
          const next = nextIn(MELODY_TRACK_IDS, ctx.getState().config.sensory.pianoMelodyTrack ?? 'clair-de-lune');
          patch({ sensory: { pianoTypingMode: 'melody', pianoMelodyTrack: next } });
        },
      },
    ];
  }

  return [
    visualizer(STUDIO_VIS_CYCLE),
    hostTheme(),
    perimeterRing(),
    {
      id: 'livingStage', label: t('oasis.stage.livingStage'),
      value: t(ENTITY_LABEL_KEY[sensory.entityMode] ?? 'oasis.state.off'),
      active: sensory.entityMode !== 'off',
      onClick: () => patch({ sensory: { entityMode: nextIn(ENTITY_CYCLE, ctx.getState().config.sensory.entityMode) } }),
    },
  ];
}

export function ScenePopoverQuick({ state, ctx, adjusted }: { state: StageState; ctx: StageRuntimeContext; adjusted: boolean }) {
  const { scene } = state.config;
  const t = ctx.t;
  const tiles = buildTiles(state, ctx);
  return (
    <section class="oasis-quick" aria-label={t('oasis.quick.title')}>
      <div class="oasis-quick-head">
        <span class="oasis-quick-title">{t('oasis.quick.title')}</span>
        {adjusted && (
          <button type="button" class="oasis-quick-reset" data-quick-reset={scene} onClick={() => ctx.setScene(scene)}>
            {t('oasis.action.reset')}
          </button>
        )}
      </div>
      <div class="oasis-quick-grid">
        {tiles.map((tile) => (
          <button key={tile.id} type="button" class="oasis-qtile" data-quick={tile.id}
            data-active={tile.active ? '1' : '0'} title={`${tile.label}: ${tile.value}`} onClick={tile.onClick}>
            <span class="oasis-qtile-top">
              <span class="oasis-qtile-label">{tile.label}</span>
              <span class="oasis-qtile-dot" aria-hidden="true" />
            </span>
            <span class="oasis-qtile-val">{tile.value}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
