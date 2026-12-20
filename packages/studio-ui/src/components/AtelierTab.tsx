import { useEffect, useRef, useState } from 'preact/hooks';
import { generateThemeTokens, PRESET_SEEDS, getPresetMeta, type ThemePresetId } from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import { resolvePreviewSeed } from '../host-theme-detect.js';
import type { StudioTransport } from '../transport.js';
import type { StudioSnapshot, ThemeParams } from '../types.js';
import { AtelierCustomCssCard } from './AtelierCustomCssCard.js';
import { OasisMark } from './Icons.js';

interface Props {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (message: string) => void;
  isDark: boolean;
  t: TranslatorFn;
}

type ThemePatch = Parameters<StudioTransport['updateTheme']>[0];
export function presetPatch(preset: ThemePresetId): Partial<ThemeParams> {
  const seed = PRESET_SEEDS[preset];
  return {
    preset, mode: seed.mode, hue: seed.accentHue, chroma: seed.accentChroma, lightness: seed.baseL, stepDeltaL: seed.stepDeltaL,
    contrast: seed.contrast, surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth,
  };
}

export function AtelierTab({ snapshot, onLocalPatch, isDark, onStatus, t }: Props) {
  const api = useStudioApi();
  const [draft, setDraft] = useState<Partial<ThemeParams>>({});
  const [cssOpen, setCssOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<ThemePatch>({});
  const latest = useRef(snapshot.theme);
  latest.current = snapshot.theme;
  const writes = useRef(Promise.resolve());
  const revision = useRef(0);
  const theme = { ...snapshot.theme, ...draft };
  const seed = resolvePreviewSeed(theme, isDark);
  const tokens = generateThemeTokens(seed);
  const dark = seed.mode === 'dark';
  const sliders = [
    ['hue', 'oasis.atelier.hue', 0, 360, 1, 0, '°'],
    ['chroma', 'oasis.atelier.chroma', 0.04, 0.24, 0.005, 3, ''],
    ['lightness', 'oasis.atelier.lightness', dark ? 0.13 : 0.88, dark ? 0.27 : 0.975, 0.001, 3, ''],
    ['contrast', 'oasis.theme.contrast', 0.8, 1.4, 0.01, 2, '×'],
  ] as const;
  const values = { ...theme, lightness: seed.baseL };
  const defaults = presetPatch(theme.preset);
  const modified = sliders.some(([field]) => theme[field] !== defaults[field]);
  const ratio = tokens.contrastReport.foregroundOnS1;
  const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'LOW';

  // A preset supersedes unsent slider values. Flushing on unmount preserves the final drag.
  const flush = () => {
    clearTimeout(timer.current);
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    const seq = revision.current;
    writes.current = writes.current.then(async () => {
      const result = await api.updateTheme(patch);
      if (result && typeof result === 'object' && 'ok' in result && !result.ok) {
        throw new Error(t('oasis.atelier.themeUpdateFailed'));
      }
      const applied = patch.resetToNative
        ? { applyToHost: false, enabled: false, mode: 'auto' as const, customCssTheme: 'default' }
        : patch;
      latest.current = { ...latest.current, ...applied };
      onLocalPatch({ theme: latest.current });
    }).catch((err) => {
      onStatus(err instanceof Error ? err.message : t('oasis.atelier.themeUpdateFailed'));
    }).finally(() => {
      if (seq === revision.current) setDraft({});
    });
  };
  useEffect(() => () => flush(), []);
  const change = (patch: ThemePatch, wait = false) => {
    if (patch.resetToNative) flush();
    revision.current++;
    pending.current = { ...pending.current, ...patch };
    setDraft((prev) => ({ ...prev, ...patch }));
    clearTimeout(timer.current);
    if (wait) timer.current = setTimeout(flush, 150);
    else flush();
  };

  return (
    <>
      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.theme')}</h3>
          <label class="oasis-switch" title={t('oasis.theme.applyToHostHint')}>
            <input type="checkbox" checked={Boolean(theme.applyToHost)}
              onChange={(e) => change(e.currentTarget.checked ? { applyToHost: true, enabled: true } : { resetToNative: true })} />
            <span class="oasis-switch-track" aria-hidden="true" />
            <span>{t('oasis.theme.applyToHost')}</span>
          </label>
        </div>
        <div class="oasis-sample" aria-label={t('oasis.theme.previewTitle')}
          style={{ '--oasis-accent': tokens.accent.primary, background: tokens.surfaces.s0, color: tokens.inks.foreground, borderColor: tokens.borders.b2 }}>
          <div style={{ background: tokens.surfaces.s1, borderColor: tokens.borders.b2 }}>
            <OasisMark size={26} />
            <strong>{t(`oasis.theme.${theme.preset}`)}</strong>
            <span class="oasis-sample-contrast" style={{ color: tokens.inks.mutedForeground }}>WCAG {grade} · {ratio.toFixed(1)}:1</span>
          </div>
          <div style={{ background: tokens.surfaces.s2, borderColor: tokens.borders.b2 }}>
            <span class="oasis-mono">agy-oasis theme {theme.preset}</span>
            <span class="oasis-sample-accent" style={{ background: tokens.accent.primary, color: tokens.accent.primaryForeground }}>
              {tokens.accent.primary}
            </span>
          </div>
        </div>
        <div class="oasis-preset-grid" role="group" aria-label={t('oasis.theme')}>
          {getPresetMeta().map(({ id, preview }) => (
            <button type="button" key={id} class="oasis-preset-card" aria-pressed={theme.preset === id}
              data-active={String(theme.preset === id)} onClick={() => change(presetPatch(id))}>
              <span class="oasis-swatch-strip" style={{ background: preview.s0, color: preview.foreground }}>
                <span style={{ background: preview.s2 }} />
                <span style={{ background: preview.s4 }} />
                <span style={{ background: preview.primary }} />
              </span>
              <span>{t(`oasis.theme.${id}`)}</span>
            </button>
          ))}
        </div>
      </section>
      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.studio.customize')} · OKLCH</h3>
          <button class="oasis-btn sm ghost" disabled={!modified} type="button" onClick={() => change(defaults)}>
            {t('oasis.theme.resetPreset')}
          </button>
        </div>
        <div class="oasis-grid-2x2 oasis-theme-sliders">
          {sliders.map(([field, label, min, max, step, digits, suffix]) => (
            <label class="oasis-slider" key={field}>
              <span>{t(label)}</span>
              <input type="range" class={field === 'hue' ? 'oasis-hue-range' : undefined}
                min={min} max={max} step={step} value={values[field]} onBlur={flush}
                onInput={(e) => change({ [field]: Number(e.currentTarget.value) }, true)} />
              <span class="oasis-mono">{values[field].toFixed(digits)}{suffix}</span>
            </label>
          ))}
        </div>
      </section>
      <details class="oasis-card oasis-custom-css" onToggle={(e) => { if (e.currentTarget.open) setCssOpen(true); }}>
        <summary>{t('oasis.theme.customCss')}</summary>
        {cssOpen && <AtelierCustomCssCard theme={theme} onSelectTheme={(id) => change({ customCssTheme: id })}
          onStatus={onStatus} t={t} />}
      </details>
    </>
  );
}
