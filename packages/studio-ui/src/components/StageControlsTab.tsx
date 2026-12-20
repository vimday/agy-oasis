import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import { SCENE_PRESET_PATCHES, ScenePresetSchema } from '@agy-oasis/protocol/browser';
import {
  BUILTIN_COMPANION_IDS,
  BUILTIN_COMPANION_META,
  renderBuiltinCompanionDataUri,
} from '@agy-oasis/sensory-engine';
import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioHostActions, StudioSensoryPatch } from '../transport.js';
import type {
  AcousticVoice,
  EntityMode,
  InstrumentArchetype,
  OrigamiForm,
  ScenePreset,
  StudioSnapshot,
} from '../types.js';
import { IconMute, IconVolume } from './Icons.js';
import { PianoPlayground } from './PianoPlayground.js';

interface StageControlsTabProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  isDark: boolean;
  tokens: GeneratedThemeTokens;
  hostActions?: StudioHostActions;
  t: TranslatorFn;
}

const ENTITY_MODES: Array<{ id: EntityMode; key: OasisMessageKey; fallback: string }> = [
  { id: 'off', key: 'oasis.state.off', fallback: 'Off' },
  { id: 'instrument', key: 'oasis.stage.instrument', fallback: 'Instrument' },
  { id: 'companion', key: 'oasis.stage.companion', fallback: 'Companion' },
  { id: 'hybrid', key: 'oasis.stage.hybrid', fallback: 'Hybrid' },
];

const ARCHETYPES: Array<{ id: InstrumentArchetype; key: OasisMessageKey; fallback: string }> = [
  { id: 'orbital-core', key: 'oasis.stage.orbitalCore', fallback: 'Orbital Core' },
  { id: 'kanso-origami', key: 'oasis.stage.kansoOrigami', fallback: 'Kanso Origami' },
  { id: 'dot-matrix', key: 'oasis.stage.dotMatrix', fallback: 'Dot Matrix' },
  { id: 'progress-orb', key: 'oasis.stage.progressOrb', fallback: 'Progress Orb' },
];

const ORIGAMI_FORMS: Array<{ id: OrigamiForm; key: OasisMessageKey; fallback: string }> = [
  { id: 'cat', key: 'oasis.origami.cat', fallback: 'Cat' },
  { id: 'crane', key: 'oasis.origami.crane', fallback: 'Crane' },
  { id: 'fox', key: 'oasis.origami.fox', fallback: 'Fox' },
];

type StageSettings = StudioSensoryPatch & { voice?: AcousticVoice; muted?: boolean };

// Optimistic toggles can leave Studio displaying an enabled sound after a rejected write.
// Publish only acknowledged fields, preserving live device and track state.
export function stageSnapshotPatch(snapshot: StudioSnapshot, action: StageSettings | ScenePreset): Partial<StudioSnapshot> {
  const next: Partial<StudioSnapshot> = {};
  if (typeof action === 'string') {
    const { sensory, theme } = SCENE_PRESET_PATCHES[action];
    next.scene = action;
    if (sensory?.acousticEngine) next.voice = sensory.acousticEngine === 'native-grand' ? 'grand' : sensory.acousticEngine;
    if (sensory?.muted !== undefined) next.muted = sensory.muted;
    if (snapshot.sensory) {
      next.sensory = {
        ...snapshot.sensory,
        entityMode: sensory?.entityMode ?? snapshot.sensory.entityMode,
        instrumentArchetype: sensory?.instrumentArchetype ?? snapshot.sensory.instrumentArchetype,
        pianoMode: sensory?.pianoMode ?? snapshot.sensory.pianoMode,
        borderBeam: theme?.borderBeamEnabled ?? snapshot.sensory.borderBeam,
        perimeterRing: theme?.perimeterRingEnabled ?? snapshot.sensory.perimeterRing,
      };
    }
    return next;
  }
  const { voice, muted, harmonicScale, nativeAudioBridge: _bridge, ...fields } = action;
  if (voice !== undefined) next.voice = voice;
  if (muted !== undefined) next.muted = muted;
  if (snapshot.sensory && (harmonicScale || Object.keys(fields).length)) {
    next.sensory = { ...snapshot.sensory, ...fields, ...(harmonicScale ? { scale: harmonicScale } : {}) };
  }
  return next;
}

export function toggleStageSound({ muted, voice }: Pick<StudioSnapshot, 'muted' | 'voice'>): StageSettings {
  // Zen and Studio can both ship with the acoustic engine off. Unmuting alone is then silent.
  return voice === 'off' ? { muted: false, voice: 'felt' } : { muted: !muted };
}

export function stageCompanions(packs: StudioSnapshot['packs']) {
  return packs.filter((pack) => pack.kind === 'entity' && pack.enabled);
}

const EFFECTS = [
  ['borderBeam', 'oasis.stage.borderBeam'],
  ['perimeterRing', 'oasis.stage.perimeterRing'],
  ['desktopRelay', 'oasis.stage.desktopRelay'],
] as const;

export function StageControlsTab({ snapshot, onLocalPatch, isDark, tokens, t }: StageControlsTabProps) {
  const api = useStudioApi();
  const [error, setError] = useState('');
  const pending = useRef(Promise.resolve());
  const mounted = useRef(true);
  const latest = useRef(snapshot);
  latest.current = snapshot;
  useEffect(() => () => { mounted.current = false; }, []);

  const save = (action: StageSettings | ScenePreset) => {
    setError('');
    // Both transports update a shared config. Preserve click order across slow writes.
    pending.current = pending.current.then(async () => {
      if (typeof action === 'string' && action === latest.current.scene) return;
      const result = typeof action === 'string' ? await api.setScene(action) : await api.updateSettings({ ...action });
      if (!mounted.current) return;
      if (result && typeof result === 'object' && 'ok' in result && result.ok === false) {
        throw new Error(t('oasis.stage.stageUpdateFailed'));
      }
      const patch = stageSnapshotPatch(latest.current, action);
      latest.current = { ...latest.current, ...patch };
      onLocalPatch(patch);
      setError('');
    }).catch((err) => {
      if (mounted.current) setError(err instanceof Error ? err.message : t('oasis.stage.stageUpdateFailed'));
    });
    return pending.current;
  };

  const sensory = snapshot.sensory;
  const entityMode = sensory?.entityMode ?? 'off';
  const archetype = sensory?.instrumentArchetype ?? 'orbital-core';
  const showInstruments = entityMode === 'instrument' || entityMode === 'hybrid';
  const showCompanions = entityMode === 'companion' || entityMode === 'hybrid';
  const builtins = useMemo(() => showCompanions ? BUILTIN_COMPANION_IDS.map((id) => ({
    id: `builtin:${id}`, name: BUILTIN_COMPANION_META[id].name, sprite: renderBuiltinCompanionDataUri(id, 'idle'),
  })) : [], [showCompanions]);
  const custom = stageCompanions(snapshot.packs);
  const current = sensory?.activeEntityPackId;
  const currentPack = custom.find((pack) => pack.id === current);
  const builtinId = currentPack ? null : builtins.find((entry) => entry.id === current)?.id ?? 'builtin:nyx';
  const suppressed = Boolean(sensory?.screenMirrored);
  const muted = suppressed || snapshot.muted || snapshot.voice === 'off';

  return (
    <div class="oasis-col oasis-stage-controls">
      {error && (
        <div class="oasis-toast oasis-stage-error oasis-between" role="alert">
          <span>{error}</span>
          <button type="button" class="oasis-btn ghost" aria-label={t('oasis.action.close')} onClick={() => setError('')}>×</button>
        </div>
      )}

      <div class="oasis-between oasis-stage-scene">
        <strong>{t('oasis.scene')}</strong>
        <div class="oasis-seg" role="group" aria-label={t('oasis.scene')}>
          {ScenePresetSchema.options.map((id) => (
            <button type="button" key={id} data-active={String(snapshot.scene === id)}
              aria-pressed={snapshot.scene === id} onClick={() => save(id)}>
              {t(`oasis.scene.${id}`)}
            </button>
          ))}
        </div>
        <button type="button" class="oasis-btn" disabled={suppressed} onClick={() => save(toggleStageSound(snapshot))}>
          {muted ? <IconMute /> : <IconVolume />}
          {t(suppressed ? 'oasis.pill.autoZen' : muted ? 'oasis.audio.unmute' : 'oasis.audio.mute')}
        </button>
      </div>

      <PianoPlayground
        snapshot={snapshot}
        isDark={isDark}
        tokens={tokens}
        onVoiceChange={(voice) => save({
          voice,
          ...(snapshot.voice === 'off' && !snapshot.muted && { muted: true }),
          ...(voice === 'grand' && { nativeAudioBridge: true }),
        })}
        onSensoryChange={save}
        onError={setError}
        t={t}
      />

      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.stage.livingStage')}</h3>
          <div class="oasis-seg" role="group" aria-label={t('oasis.atelier.entityMode')} style={{ flexWrap: 'nowrap', maxWidth: '100%', overflowX: 'auto' }}>
            {ENTITY_MODES.map((mode) => (
              <button key={mode.id} type="button" aria-pressed={entityMode === mode.id}
                data-active={String(entityMode === mode.id)} style={{ padding: '4px 7px', whiteSpace: 'nowrap' }} onClick={() => save({ entityMode: mode.id })}>
                {t(mode.key, mode.fallback)}
              </button>
            ))}
          </div>
        </div>

        {showInstruments && (
          <div class="oasis-stage-strip">
            <label>
              <span class="oasis-field-label">{t('oasis.stage.archetype')}</span>
              <select class="oasis-select" value={archetype}
                onChange={(e) => save({ instrumentArchetype: e.currentTarget.value as InstrumentArchetype })}>
                {ARCHETYPES.map((item) => <option key={item.id} value={item.id}>{t(item.key, item.fallback)}</option>)}
              </select>
            </label>
            {archetype === 'kanso-origami' && (
              <label>
                <span class="oasis-field-label">{t('oasis.atelier.origamiForm')}</span>
                <select class="oasis-select" value={sensory?.origamiForm ?? 'cat'}
                  onChange={(e) => save({ origamiForm: e.currentTarget.value as OrigamiForm })}>
                  {ORIGAMI_FORMS.map((item) => <option key={item.id} value={item.id}>{t(item.key, item.fallback)}</option>)}
                </select>
              </label>
            )}
          </div>
        )}

        {showCompanions && (
          <>
            <div class="oasis-stage-companions" role="group" aria-label={t('oasis.stage.builtinCompanion')}>
              {builtins.map(({ id, name, sprite }) => (
                <button key={id} type="button" class="oasis-preset-card" data-active={String(id === builtinId)}
                  aria-pressed={id === builtinId} onClick={() => save({ activeEntityPackId: id })}>
                  <img src={sprite} alt="" width={40} height={40} draggable={false} />
                  {name}
                </button>
              ))}
            </div>
            {custom.length > 0 && (
              <label>
                <span class="oasis-field-label">{t('oasis.packs.title')}</span>
                <select class="oasis-select" value={currentPack?.id ?? ''}
                  onChange={(e) => save({ activeEntityPackId: e.currentTarget.value })}>
                  <option value="" disabled>{t('oasis.stage.builtinCompanion')}</option>
                  {custom.map((pack) => <option key={pack.id} value={pack.id}>{pack.name}</option>)}
                </select>
              </label>
            )}
          </>
        )}

        <div class="oasis-row oasis-stage-switches">
          {EFFECTS.map(([field, label]) => (
            <label key={field} class="oasis-switch">
              <input type="checkbox" checked={Boolean(sensory?.[field])}
                onChange={(e) => save({ [field]: e.currentTarget.checked })} />
              <span class="oasis-switch-track" aria-hidden="true" />
              <span>{t(label)}</span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}
