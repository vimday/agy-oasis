import { useEffect, useRef, useState } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  PRESET_SEEDS,
  getPresetMeta,
  type GeneratedThemeTokens,
  type ThemePresetId,
} from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { StudioSensoryPatch } from '../transport.js';
import type { StudioSnapshot, ThemeParams } from '../types.js';
import { AtelierCustomCssCard } from './AtelierCustomCssCard.js';
import { AtelierPacksCard } from './AtelierPacksCard.js';
import { AtelierRulesCard } from './AtelierRulesCard.js';

interface AtelierTabProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  isDark: boolean;
  tokens: GeneratedThemeTokens;
  t: TranslatorFn;
}

export function AtelierTab({ snapshot, onLocalPatch, tokens, t }: AtelierTabProps) {
  const [status, setStatus] = useState('');
  const sliderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingThemeRef = useRef<Partial<ThemeParams>>({});
  const presetMetas = getPresetMeta();

  useEffect(() => () => {
    if (sliderTimerRef.current) clearTimeout(sliderTimerRef.current);
  }, []);

  const applyPreset = async (presetId: ThemePresetId) => {
    const seed = PRESET_SEEDS[presetId];
    const patch = {
      preset: presetId, hue: seed.accentHue, chroma: seed.accentChroma, lightness: seed.baseL,
      contrast: seed.contrast, surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth,
    };
    onLocalPatch({ theme: { ...snapshot.theme, ...patch } });
    // Preserve user agency: selecting a preset never silently flips `applyToHost` to true.
    try { await studioApi.updateTheme({ ...patch, mode: seed.mode }); }
    catch (err) { setStatus(err instanceof Error ? err.message : t('oasis.atelier.themeUpdateFailed', 'Theme update failed')); }
  };

  const toggleApplyToHost = async (nextApply: boolean) => {
    const prev = snapshot.theme;
    onLocalPatch({
      theme: nextApply
        ? { ...prev, applyToHost: true, enabled: true }
        : { ...prev, applyToHost: false, enabled: false, mode: 'auto' },
    });
    try {
      await studioApi.updateTheme(nextApply ? { applyToHost: true, enabled: true } : { resetToNative: true });
      setStatus(nextApply ? t('oasis.theme.hostActive', 'Host Theme Active') : t('oasis.theme.followNative', 'Follow Antigravity (Native)'));
    } catch (err) {
      onLocalPatch({ theme: prev });
      setStatus(err instanceof Error ? err.message : t('oasis.atelier.themeToggleFailed', 'Theme toggle failed'));
    }
  };

  const activeSeed = PRESET_SEEDS[snapshot.theme.preset as ThemePresetId] ?? PRESET_SEEDS.mist;
  const slidersModified =
    Math.abs(snapshot.theme.hue - activeSeed.accentHue) > 0.5 ||
    Math.abs(snapshot.theme.chroma - activeSeed.accentChroma) > 0.002 ||
    Math.abs(snapshot.theme.lightness - activeSeed.baseL) > 0.005 ||
    Math.abs(snapshot.theme.contrast - activeSeed.contrast) > 0.02;

  const patchThemeDebounced = (patch: Partial<ThemeParams>) => {
    onLocalPatch({ theme: { ...snapshot.theme, ...patch } });
    pendingThemeRef.current = { ...pendingThemeRef.current, ...patch };
    if (sliderTimerRef.current) clearTimeout(sliderTimerRef.current);
    sliderTimerRef.current = setTimeout(() => {
      const toSend = pendingThemeRef.current;
      pendingThemeRef.current = {};
      sliderTimerRef.current = null;
      void studioApi.updateTheme(toSend).catch(() => {});
    }, 120);
  };

  const handleSensory = async (patch: StudioSensoryPatch) => {
    if (snapshot.sensory) {
      onLocalPatch({
        sensory: {
          ...snapshot.sensory,
          ...(patch.pianoMode !== undefined ? { pianoMode: patch.pianoMode } : {}),
          ...(patch.pianoMelodyTrack !== undefined ? { pianoMelodyTrack: patch.pianoMelodyTrack } : {}),
          ...(patch.entityMode !== undefined ? { entityMode: patch.entityMode } : {}),
          ...(patch.origamiForm !== undefined ? { origamiForm: patch.origamiForm } : {}),
          ...(patch.activeEntityPackId !== undefined ? { activeEntityPackId: patch.activeEntityPackId } : {}),
        },
      });
    }
    try { await studioApi.setSensory(patch); } catch {}
  };

  const applyVibe = async (vibe: 'spacewalk' | 'cyberpunk') => {
    await applyPreset(vibe);
    const sensoryPatch = vibe === 'spacewalk'
      ? { pianoMode: 'spacewalk' as const, pianoMelodyTrack: 'antigravity' as const }
      : { pianoMode: 'cyberpunk' as const };
    await handleSensory(sensoryPatch);
    setStatus(vibe === 'spacewalk' ? t('oasis.stage.vibeSpacewalk', 'Spacewalk Vibe') : t('oasis.stage.vibeCyberpunk', 'Cyberpunk Vibe'));
  };

  const fgRatio = tokens.contrastReport.foregroundOnS1;
  const wcagGrade = fgRatio >= 7 ? 'AAA' : fgRatio >= 4.5 ? 'AA' : 'LOW';
  const isHostThemeActive = Boolean(snapshot.theme.applyToHost);

  return (
    <div class="oasis-col" style={{ gap: '10px' }}>
      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.atelier.themeTitle', 'OKLCH 5-Tier Theme Atelier')}</h3>
          <div class="oasis-row">
            <span class={`oasis-pill ${isHostThemeActive ? 'accent' : 'ok'}`}>
              {isHostThemeActive
                ? t('oasis.theme.hostActive', 'Host Theme Active')
                : t('oasis.theme.followNative', 'Follow Antigravity (Native)')}
            </span>
            <span class={`oasis-pill ${wcagGrade === 'LOW' ? 'warn' : 'ok'}`}>
              WCAG {wcagGrade} ({fgRatio.toFixed(1)}:1)
            </span>
          </div>
        </div>

        <div class="oasis-item box">
          <div class="oasis-between">
            <label class="oasis-switch" style={{ fontWeight: 560 }}>
              <input
                type="checkbox"
                checked={isHostThemeActive}
                onChange={(e) => void toggleApplyToHost((e.target as HTMLInputElement).checked)}
              />
              <span class="oasis-switch-track" aria-hidden="true" />
              <span>{t('oasis.theme.applyToHost', 'Apply Oasis theme to Antigravity host')}</span>
            </label>
            {slidersModified && (
              <button type="button" class="oasis-btn sm" onClick={() => void applyPreset(snapshot.theme.preset as ThemePresetId)}>
                {t('oasis.action.reset', 'Reset Sliders')}
              </button>
            )}
          </div>
          <span class="oasis-muted">{t('oasis.theme.applyToHostHint', 'Off by default so Antigravity Appearance Dark/Light works natively.')}</span>
        </div>

        <div
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px',
            padding: '9px 11px', borderRadius: 'var(--oasis-r-md)',
            background: tokens.surfaces.s1, color: tokens.inks.foreground,
            border: `1px solid ${tokens.borders.b2}`,
          }}
        >
          <div class="oasis-row" style={{ gap: '7px' }}>
            <span
              style={{
                padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: 620,
                background: tokens.accent.primary, color: tokens.accent.primaryForeground,
              }}
            >
              {snapshot.theme.preset}
            </span>
            <span style={{ fontSize: '11.5px', fontWeight: 560 }}>
              {t('oasis.theme.previewTitle', 'Oasis Surface Preview')} · {tokens.mode}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            {([
              ['s0', tokens.surfaces.s0],
              ['s1', tokens.surfaces.s1],
              ['s2', tokens.surfaces.s2],
              ['s3', tokens.surfaces.s3],
            ] as const).map(([label, hex]) => (
              <span
                key={label}
                title={`${label}: ${hex}`}
                style={{
                  padding: '2px 5px', borderRadius: '4px', background: hex, color: tokens.inks.foreground,
                  fontSize: '9.5px', fontFamily: 'var(--oasis-mono)', border: '1px solid rgba(128,128,128,0.28)',
                }}
              >
                {label}
              </span>
            ))}
          </div>
        </div>

        <div class="oasis-row">
          <button
            type="button"
            class="oasis-btn sm"
            data-active={String(snapshot.sensory?.pianoMode === 'spacewalk')}
            onClick={() => void applyVibe('spacewalk')}
          >
            ✦ {t('oasis.stage.vibeSpacewalk', 'Spacewalk Vibe')}
          </button>
          <button
            type="button"
            class="oasis-btn sm"
            data-active={String(snapshot.sensory?.pianoMode === 'cyberpunk')}
            onClick={() => void applyVibe('cyberpunk')}
          >
            ⚡ {t('oasis.stage.vibeCyberpunk', 'Cyberpunk Vibe')}
          </button>
        </div>

        <div class="oasis-preset-grid">
          {presetMetas.map((meta) => (
            <button
              key={meta.id}
              type="button"
              class="oasis-preset-card"
              data-active={String(snapshot.theme.preset === meta.id)}
              onClick={() => void applyPreset(meta.id)}
            >
              <div class="oasis-swatch-strip">
                <span style={{ background: meta.preview.s0 }} />
                <span style={{ background: meta.preview.s1 }} />
                <span style={{ background: meta.preview.s3 }} />
                <span style={{ background: meta.preview.primary }} />
              </div>
              <div class="oasis-between">
                <strong style={{ fontSize: '11.5px' }}>{t(`oasis.theme.${meta.id}` as OasisMessageKey, meta.name)}</strong>
                <span class="oasis-muted oasis-mono" style={{ fontSize: '9.5px' }}>{meta.mode}</span>
              </div>
            </button>
          ))}
        </div>

        <div class="oasis-grid-2x2">
          <label class="oasis-slider">
            <span class="oasis-muted">{t('oasis.atelier.hue', 'Accent Hue')}</span>
            <input type="range" class="oasis-hue-range" min="0" max="360" value={snapshot.theme.hue} onInput={(e) => patchThemeDebounced({ hue: Number((e.target as HTMLInputElement).value) })} />
            <span class="oasis-mono">{Math.round(snapshot.theme.hue)}°</span>
          </label>
          <label class="oasis-slider">
            <span class="oasis-muted">{t('oasis.atelier.chroma', 'Chroma')}</span>
            <input type="range" min="0" max="0.24" step="0.005" value={snapshot.theme.chroma} onInput={(e) => patchThemeDebounced({ chroma: Number((e.target as HTMLInputElement).value) })} />
            <span class="oasis-mono">{snapshot.theme.chroma.toFixed(3)}</span>
          </label>
          <label class="oasis-slider">
            <span class="oasis-muted">{t('oasis.atelier.lightness', 'Surface L')}</span>
            <input type="range" min="0.12" max="0.98" step="0.01" value={snapshot.theme.lightness} onInput={(e) => patchThemeDebounced({ lightness: Number((e.target as HTMLInputElement).value) })} />
            <span class="oasis-mono">{snapshot.theme.lightness.toFixed(2)}</span>
          </label>
          <label class="oasis-slider">
            <span class="oasis-muted">{t('oasis.theme.contrast', 'Contrast')}</span>
            <input type="range" min="0.8" max="1.4" step="0.05" value={snapshot.theme.contrast} onInput={(e) => patchThemeDebounced({ contrast: Number((e.target as HTMLInputElement).value) })} />
            <span class="oasis-mono">{snapshot.theme.contrast.toFixed(2)}×</span>
          </label>
        </div>

        <AtelierCustomCssCard
          theme={snapshot.theme}
          onPatchThemeDebounced={patchThemeDebounced}
          onStatus={setStatus}
          t={t}
        />
      </section>

      <AtelierPacksCard
        snapshot={snapshot}
        onLocalPatch={onLocalPatch}
        onSensoryChange={(p) => void handleSensory(p)}
        onStatus={setStatus}
        t={t}
      />

      <AtelierRulesCard snapshot={snapshot} onLocalPatch={onLocalPatch} t={t} />
      {status && <div class="oasis-toast oasis-mono">{status}</div>}
    </div>
  );
}
