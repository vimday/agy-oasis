import { useMemo } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { DesktopPetConfig } from '@agy-oasis/protocol/browser';
import {
  BUILTIN_COMPANION_IDS,
  BUILTIN_COMPANION_META,
  renderBuiltinCompanionDataUri,
} from '@agy-oasis/sensory-engine';
import { generateThemeTokens } from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { toggleStageSound, type useStageWrites } from './useStageWrites.js';
import { resolvePreviewSeed } from '../host-theme-detect.js';
import type {
  EntityMode,
  InstrumentArchetype,
  OrigamiForm,
  StudioSnapshot,
} from '../types.js';
import { IconMute, IconVolume } from './Icons.js';
import { ScenePicker, modeAdjusted } from './ScenePicker.js';
import { PianoPlayground } from './PianoPlayground.js';
import { DesktopPetCard } from './DesktopPetCard.js';

interface StageControlsTabProps {
  writes: ReturnType<typeof useStageWrites>;
  isDark: boolean;
  t: TranslatorFn;
}

const ENTITY_MODES: Array<{ id: EntityMode; key: OasisMessageKey }> = [
  { id: 'off', key: 'oasis.state.off' },
  { id: 'instrument', key: 'oasis.stage.instrument' },
  { id: 'companion', key: 'oasis.stage.companion' },
  { id: 'hybrid', key: 'oasis.stage.hybrid' },
];

const ARCHETYPES: Array<{ id: InstrumentArchetype; key: OasisMessageKey }> = [
  { id: 'orbital-core', key: 'oasis.stage.orbitalCore' },
  { id: 'kanso-origami', key: 'oasis.stage.kansoOrigami' },
  { id: 'dot-matrix', key: 'oasis.stage.dotMatrix' },
  { id: 'progress-orb', key: 'oasis.stage.progressOrb' },
];

const ORIGAMI_FORMS: Array<{ id: OrigamiForm; key: OasisMessageKey }> = [
  { id: 'cat', key: 'oasis.origami.cat' },
  { id: 'crane', key: 'oasis.origami.crane' },
  { id: 'fox', key: 'oasis.origami.fox' },
];

export { stageSnapshotPatch, toggleStageSound } from './useStageWrites.js';

export function stageCompanions(packs: StudioSnapshot['packs']) {
  return packs.filter((pack) => pack.kind === 'entity' && pack.enabled);
}

const EFFECTS = [
  ['borderBeam', 'oasis.stage.borderBeam'],
  ['perimeterRing', 'oasis.stage.perimeterRing'],
  ['desktopRelay', 'oasis.stage.desktopRelay'],
] as const;

export function StageControlsTab({ writes, isDark, t }: StageControlsTabProps) {
  const { snapshot, pianoSnapshot, save, busy, error, setError, resetMode } = writes;
  // A telemetry snapshot creates a new object, often with identical colors.
  const seed = resolvePreviewSeed(snapshot.theme, isDark);
  const tokens = useMemo(() => generateThemeTokens(seed), Object.values(seed));
  const sensory = snapshot.sensory;
  const entityMode = sensory?.entityMode ?? 'off';
  const archetype = sensory?.instrumentArchetype ?? 'progress-orb';
  const showInstruments = entityMode === 'instrument' || entityMode === 'hybrid';
  const showCompanions = entityMode === 'companion' || entityMode === 'hybrid';
  const builtins = useMemo(() => showCompanions ? BUILTIN_COMPANION_IDS.map((id) => ({
    id: `builtin:${id}`, name: BUILTIN_COMPANION_META[id].name, sprite: renderBuiltinCompanionDataUri(id, 'idle'),
  })) : [], [showCompanions]);
  const custom = showCompanions ? stageCompanions(snapshot.packs) : [];
  const current = sensory?.activeEntityPackId;
  const currentPack = custom.find((pack) => pack.id === current);
  const isVectorActive = typeof current === 'string' && current.startsWith('vector:');
  const builtinId = currentPack || isVectorActive ? null : builtins.find((entry) => entry.id === current)?.id ?? 'builtin:nyx';
  const savePet = (patch: Partial<DesktopPetConfig>) => save({ desktopPet: patch });
  const suppressed = Boolean(sensory?.screenMirrored);
  const adjusted = modeAdjusted(snapshot);
  const muted = suppressed || snapshot.muted || snapshot.voice === 'off';
  const pianoMuted = suppressed || pianoSnapshot.muted || pianoSnapshot.voice === 'off';

  const pianoFirst = snapshot.scene === 'stage';
  const piano = (
    <PianoPlayground key={snapshot.scene}
      defaultExpanded={pianoFirst || (sensory?.pianoMode === 'piano' && pianoSnapshot.sensory?.pianoMode === 'piano') || (!pianoMuted && (sensory?.volume ?? 0) !== 0)}
      snapshot={pianoSnapshot}
      isDark={isDark}
      tokens={tokens}
      onVoiceChange={(voice) => save((latest) => ({
        voice,
        ...(latest.voice === 'off' && !latest.muted && { muted: true }),
        ...(voice === 'grand' && { nativeAudioBridge: true }),
      }))}
      onSensoryChange={save}
      onError={setError}
      t={t}
    />
  );

  return (
    <div class="oasis-col oasis-stage-controls" aria-busy={busy} data-pending={String(busy)}>
      {error && (
        <div class="oasis-toast oasis-stage-error oasis-between" role="alert">
          <span>{error}</span>
          <button type="button" class="oasis-btn ghost" aria-label={t('oasis.action.close')} onClick={() => setError('')}>×</button>
        </div>
      )}

      <ScenePicker scene={snapshot.scene} onChange={(id) => void save(id)} t={t} isDark={isDark} suppressed={suppressed}
        artTheme={snapshot.theme.applyToHost ? { bg0: tokens.surfaces.s2, bg1: tokens.surfaces.s1, well: tokens.surfaces.s0, ink: tokens.inks.foreground, mut: tokens.inks.mutedForeground, ac: tokens.accent.primary } : undefined}
        actual={adjusted ? t(muted ? 'oasis.stage.muted' : 'oasis.stage.soundOn') : undefined} />
      <div class="oasis-between oasis-stage-scene">
        <h3>{t('oasis.mode.details')}</h3>
        <span class="oasis-mode-state" role="status">{busy ? t('oasis.mode.saving') : ''}</span>
        {adjusted && <button type="button" class="oasis-btn ghost sm" data-reset-mode={snapshot.scene}
          title={t(`oasis.mode.${snapshot.scene}Hint`)} disabled={busy || suppressed}
          onClick={() => void resetMode()}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"
            stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M2.5 7a5.5 5.5 0 1 1 .8 4M2 3v4h4"/></svg>
          {t('oasis.mode.reset')}
          {snapshot.scene === 'stage' && muted && !suppressed && ' · ' + t('oasis.stage.soundOn')}
        </button>}
        <button type="button" class="oasis-btn sm" disabled={suppressed} onClick={() => void save(toggleStageSound)}>
          {muted ? <IconMute /> : <IconVolume />}
          {t(suppressed ? 'oasis.pill.autoZen' : muted ? 'oasis.audio.unmute' : 'oasis.audio.mute')}
        </button>
      </div>

      {pianoFirst && piano}
      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.stage.livingStage')}</h3>
          <div class="oasis-seg oasis-entities" role="group" aria-label={t('oasis.atelier.entityMode')}>
            {ENTITY_MODES.map((mode) => (
              <button key={mode.id} type="button" aria-pressed={entityMode === mode.id}
                data-active={String(entityMode === mode.id)} onClick={() => save({ entityMode: mode.id })}>
                {t(mode.key)}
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
                {ARCHETYPES.map((item) => <option key={item.id} value={item.id}>{t(item.key)}</option>)}
              </select>
            </label>
            {archetype === 'kanso-origami' && (
              <label>
                <span class="oasis-field-label">{t('oasis.atelier.origamiForm')}</span>
                <select class="oasis-select" value={sensory?.origamiForm ?? 'cat'}
                  onChange={(e) => save({ origamiForm: e.currentTarget.value as OrigamiForm })}>
                  {ORIGAMI_FORMS.map((item) => <option key={item.id} value={item.id}>{t(item.key)}</option>)}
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

        <details class="oasis-stage-options">
          <summary>{t('oasis.stage.effects')}</summary>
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
        </details>
      </section>
      <DesktopPetCard snapshot={snapshot} isDark={isDark} onSensoryChange={save} onPetChange={savePet} t={t} />
      {!pianoFirst && piano}
    </div>
  );
}
