import { useState } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  BUILTIN_COMPANION_IDS,
  BUILTIN_COMPANION_META,
  renderBuiltinCompanionDataUri,
} from '@agy-oasis/sensory-engine';
import { PRESET_SEEDS, type GeneratedThemeTokens, type ThemePresetId } from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { StudioHostActions, StudioSensoryPatch } from '../transport.js';
import type {
  AcousticVoice,
  EntityMode,
  InstrumentArchetype,
  OrigamiForm,
  StudioSnapshot,
} from '../types.js';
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

export function StageControlsTab({ snapshot, onLocalPatch, isDark, tokens, hostActions, t }: StageControlsTabProps) {
  const [status, setStatus] = useState('');
  const sensory = snapshot.sensory;
  const entityMode: EntityMode = sensory?.entityMode ?? 'instrument';
  const archetype: InstrumentArchetype = sensory?.instrumentArchetype ?? 'orbital-core';
  const origamiForm: OrigamiForm = sensory?.origamiForm ?? 'cat';
  const borderBeam = Boolean(sensory?.borderBeam);
  const perimeterRing = Boolean(sensory?.perimeterRing);
  const desktopRelay = Boolean(sensory?.desktopRelay);
  const entityPacks = snapshot.packs.filter((p) => p.kind === 'entity');

  const handleVoice = async (voice: AcousticVoice) => {
    onLocalPatch({ voice });
    try { await studioApi.setVoice(voice); }
    catch (err) { setStatus(err instanceof Error ? err.message : t('oasis.stage.voiceUpdateFailed', 'Voice update failed')); }
  };

  const handleSensory = async (patch: StudioSensoryPatch) => {
    const prevSensory = snapshot.sensory;
    if (prevSensory) {
      onLocalPatch({
        sensory: {
          ...prevSensory,
          ...(patch.volume !== undefined ? { volume: patch.volume } : {}),
          ...(patch.harmonicScale !== undefined ? { scale: patch.harmonicScale } : {}),
          ...(patch.pianoMode !== undefined ? { pianoMode: patch.pianoMode } : {}),
          ...(patch.pianoTypingMode !== undefined ? { pianoTypingMode: patch.pianoTypingMode } : {}),
          ...(patch.pianoMelodyTrack !== undefined ? { pianoMelodyTrack: patch.pianoMelodyTrack } : {}),
          ...(patch.pianoMelodyLoop !== undefined ? { pianoMelodyLoop: patch.pianoMelodyLoop } : {}),
          ...(patch.entityMode !== undefined ? { entityMode: patch.entityMode } : {}),
          ...(patch.instrumentArchetype !== undefined ? { instrumentArchetype: patch.instrumentArchetype } : {}),
          ...(patch.origamiForm !== undefined ? { origamiForm: patch.origamiForm } : {}),
          ...(patch.activeEntityPackId !== undefined ? { activeEntityPackId: patch.activeEntityPackId } : {}),
          ...(patch.borderBeam !== undefined ? { borderBeam: patch.borderBeam } : {}),
          ...(patch.perimeterRing !== undefined ? { perimeterRing: patch.perimeterRing } : {}),
          ...(patch.desktopRelay !== undefined ? { desktopRelay: patch.desktopRelay } : {}),
        },
      });
    }
    try {
      await studioApi.setSensory(patch);
    } catch (err) {
      if (prevSensory) onLocalPatch({ sensory: prevSensory });
      setStatus(err instanceof Error ? err.message : t('oasis.stage.stageUpdateFailed', 'Stage update failed'));
    }
  };

  const applyVibe = async (vibe: Extract<ThemePresetId, 'spacewalk' | 'cyberpunk'>) => {
    const seed = PRESET_SEEDS[vibe];
    const themePatch = {
      preset: vibe,
      hue: seed.accentHue,
      chroma: seed.accentChroma,
      lightness: seed.baseL,
      contrast: seed.contrast,
      surfaceHue: seed.surfaceHue,
      surfaceChroma: seed.surfaceChroma,
      warmth: seed.warmth,
    };
    onLocalPatch({ theme: { ...snapshot.theme, ...themePatch, applyToHost: true } });
    try {
      // Quick "Vibe" actions are explicit apply intents (matches Command Palette & Scene Popover).
      await studioApi.updateTheme({ ...themePatch, mode: seed.mode, applyToHost: true, enabled: true });
      await handleSensory(
        vibe === 'spacewalk'
          ? { pianoMode: 'spacewalk', pianoMelodyTrack: 'antigravity' }
          : { pianoMode: 'cyberpunk' },
      );
      setStatus(vibe === 'spacewalk' ? t('oasis.stage.vibeSpacewalk', 'Spacewalk Vibe') : t('oasis.stage.vibeCyberpunk', 'Cyberpunk Vibe'));
    } catch (err) {
      setStatus(err instanceof Error ? err.message : t('oasis.stage.vibeUpdateFailed', 'Vibe update failed'));
    }
  };

  return (
    <div class="oasis-col" style={{ gap: '10px' }}>
      <PianoPlayground
        snapshot={snapshot}
        isDark={isDark}
        tokens={tokens}
        onVoiceChange={(v) => void handleVoice(v)}
        onSensoryChange={(p) => void handleSensory(p)}
        t={t}
      />

      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.stage.livingStage', 'Living Stage & Companion')}</h3>
          <div class="oasis-row">
            <button
              type="button"
              class="oasis-btn sm"
              data-active={String(sensory?.pianoMode === 'spacewalk')}
              onClick={() => void applyVibe('spacewalk')}
            >
              ✦ {t('oasis.stage.vibeSpacewalk', 'Spacewalk Vibe')}
            </button>
            <button
              type="button"
              class="oasis-btn sm"
              data-active={String(sensory?.pianoMode === 'cyberpunk')}
              onClick={() => void applyVibe('cyberpunk')}
            >
              ⚡ {t('oasis.stage.vibeCyberpunk', 'Cyberpunk Vibe')}
            </button>
            {hostActions?.previewMelodyTrack && sensory?.pianoMelodyTrack && (
              <button
                type="button"
                class="oasis-btn sm"
                onClick={() => hostActions.previewMelodyTrack?.(sensory.pianoMelodyTrack!)}
              >
                ♪ {t('oasis.piano.preview', 'Preview')}
              </button>
            )}
          </div>
        </div>

        <div class="oasis-grid-2">
          <div class="oasis-col">
            <span class="oasis-field-label">{t('oasis.stage.livingStage', 'Living Stage Mode')}</span>
            <div class="oasis-seg" role="group" aria-label={t('oasis.stage.livingStage', 'Living Stage Mode')} style={{ flexWrap: 'wrap' }}>
              {ENTITY_MODES.map((m) => (
                <button key={m.id} type="button" data-active={String(entityMode === m.id)} onClick={() => void handleSensory({ entityMode: m.id })}>
                  {t(m.key, m.fallback)}
                </button>
              ))}
            </div>
          </div>

          <div class="oasis-col">
            <span class="oasis-field-label">{t('oasis.stage.archetype', 'Instrument Archetype')}</span>
            <div class="oasis-seg" role="group" aria-label={t('oasis.stage.archetype', 'Instrument Archetype')} style={{ flexWrap: 'wrap' }}>
              {ARCHETYPES.map((a) => (
                <button key={a.id} type="button" data-active={String(archetype === a.id)} onClick={() => void handleSensory({ instrumentArchetype: a.id })}>
                  {t(a.key, a.fallback)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div class="oasis-grid-2">
          <div class="oasis-col">
            <span class="oasis-field-label">{t('oasis.atelier.origamiForm', 'Origami Form')}</span>
            <div class="oasis-seg" role="group" aria-label={t('oasis.atelier.origamiForm', 'Origami Form')}>
              {ORIGAMI_FORMS.map((f) => (
                <button key={f.id} type="button" data-active={String(origamiForm === f.id)} onClick={() => void handleSensory({ origamiForm: f.id })}>
                  {t(f.key, f.fallback)}
                </button>
              ))}
            </div>
          </div>

          <div class="oasis-col">
            <span class="oasis-field-label">{t('oasis.stage.companion', 'Companion Pack')}</span>
            <select
              class="oasis-select"
              aria-label={t('oasis.stage.companion', 'Companion Pack')}
              value={sensory?.activeEntityPackId ?? ''}
              onChange={(e) => {
                const v = (e.target as HTMLSelectElement).value;
                void handleSensory({ activeEntityPackId: v || null });
              }}
            >
              <option value="">{t('oasis.stage.builtinCompanion', 'Built-in Companion')}</option>
              {entityPacks.map((p) => (
                <option key={p.id} value={p.id}>{p.name} (v{p.version})</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: '8px' }}>
          {BUILTIN_COMPANION_IDS.map((id) => {
            const meta = BUILTIN_COMPANION_META[id];
            const active = sensory?.activeEntityPackId === `builtin:${id}`;
            return (
              <button
                key={id}
                type="button"
                class="oasis-preset-card"
                data-active={String(active)}
                style={{ alignItems: 'center', textAlign: 'center' }}
                onClick={() => void handleSensory({ entityMode: 'companion', activeEntityPackId: `builtin:${id}` })}
              >
                <span class="oasis-sprite-stage">
                  <img
                    src={renderBuiltinCompanionDataUri(id, 'idle')}
                    alt={meta.name}
                    width={36}
                    height={36}
                    style={{ imageRendering: 'pixelated', display: 'block' }}
                  />
                </span>
                <strong style={{ fontSize: '11px' }}>{meta.name}</strong>
              </button>
            );
          })}
        </div>

        <div class="oasis-item box">
          <div class="oasis-row" style={{ gap: '14px' }}>
            <label class="oasis-switch">
              <input
                type="checkbox"
                checked={borderBeam}
                onChange={(e) => void handleSensory({ borderBeam: (e.target as HTMLInputElement).checked })}
              />
              <span class="oasis-switch-track" aria-hidden="true" />
              <span>{t('oasis.stage.borderBeam', 'Border Beam')}</span>
            </label>
            <label class="oasis-switch">
              <input
                type="checkbox"
                checked={perimeterRing}
                onChange={(e) => void handleSensory({ perimeterRing: (e.target as HTMLInputElement).checked })}
              />
              <span class="oasis-switch-track" aria-hidden="true" />
              <span>{t('oasis.stage.perimeterRing', 'Perimeter Ring')}</span>
            </label>
            <label class="oasis-switch">
              <input
                type="checkbox"
                checked={desktopRelay}
                onChange={(e) => void handleSensory({ desktopRelay: (e.target as HTMLInputElement).checked })}
              />
              <span class="oasis-switch-track" aria-hidden="true" />
              <span>{t('oasis.stage.desktopRelay', 'Desktop Relay')}</span>
            </label>
          </div>
        </div>
      </section>

      {status && <div class="oasis-toast oasis-mono">{status}</div>}
    </div>
  );
}
