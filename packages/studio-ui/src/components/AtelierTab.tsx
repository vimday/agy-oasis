import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { generateThemeTokens, PRESET_SEEDS, getPresetMeta, type ThemePresetId } from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import { resolvePreviewSeed } from '../host-theme-detect.js';
import type { StudioTransport } from '../transport.js';
import type { StudioSnapshot, ThemeParams } from '../types.js';
import { AtelierCustomCssCard } from './AtelierCustomCssCard.js';
import { ThemePreview } from './ThemePreview.js';
import { useAppearanceSession } from './AppearanceSession.js';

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
  const [filter, setFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [hoveredPreset, setHoveredPreset] = useState<ThemePresetId | null>(null);
  const { editor, setEditor, queue, undo, setUndo } = useAppearanceSession();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<ThemePatch>({});
  queue.latest = snapshot.theme;
  const revision = useRef(0);
  const theme = useMemo(() => ({ ...snapshot.theme, ...draft }), [snapshot.theme, draft]);
  const seed = useMemo(() => resolvePreviewSeed(theme, isDark), [theme, isDark]);
  const tokens = useMemo(() => generateThemeTokens(seed), [seed]);
  const previewTheme = useMemo(
    () => (hoveredPreset ? { ...theme, ...presetPatch(hoveredPreset) } : theme),
    [theme, hoveredPreset],
  );
  const previewSeed = useMemo(() => resolvePreviewSeed(previewTheme, isDark), [previewTheme, isDark]);
  const previewTokens = useMemo(() => generateThemeTokens(previewSeed), [previewSeed]);
  const previewId = hoveredPreset ?? theme.preset;
  const allPresets = useMemo(() => getPresetMeta(), []);
  const lightCount = useMemo(() => allPresets.filter((p) => p.mode === 'light').length, [allPresets]);
  const darkCount = allPresets.length - lightCount;
  const visiblePresets = useMemo(
    () => (filter === 'all' ? allPresets : allPresets.filter((p) => p.mode === filter)),
    [allPresets, filter],
  );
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
  const publish = (patch: Partial<ThemeParams>) => {
    const next = { ...(queue.latest ?? snapshot.theme), ...patch };
    queue.latest = next;
    onLocalPatch({ theme: next });
  };

  // A preset supersedes unsent slider values. Flushing on unmount preserves the final drag.
  const flush = () => {
    clearTimeout(timer.current);
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    const seq = revision.current;
    queue.writes = queue.writes.then(async () => {
      const result = await api.updateTheme(patch);
      if (result && typeof result === 'object' && 'ok' in result && !result.ok) {
        throw new Error(t('oasis.atelier.themeUpdateFailed'));
      }
      const applied = patch.resetToNative
        ? { applyToHost: false, enabled: false, mode: 'auto' as const, customCssTheme: 'default' }
        : patch;
      publish(applied);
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
    setDraft((prev) => patch.resetToNative
      ? { ...prev, applyToHost: false, enabled: false, mode: 'auto', customCssTheme: 'default' }
      : { ...prev, ...patch });
    clearTimeout(timer.current);
    if (wait) timer.current = setTimeout(flush, 150);
    else flush();
  };

  const choosePreset = (preset: ThemePresetId) => {
    const { preset: previous, mode, hue, chroma, lightness, contrast, surfaceHue, surfaceChroma, warmth, stepDeltaL } = theme;
    setUndo({ preset: previous, mode, hue, chroma, lightness, contrast, surfaceHue, surfaceChroma, warmth, stepDeltaL });
    change(presetPatch(preset));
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
        <ThemePreview tokens={previewTokens} command={previewId} name={t(`oasis.theme.${previewId}`)} title={t('oasis.theme.previewTitle')} />
        <div class="oasis-preset-toolbar">
          <div class="oasis-seg" role="tablist" aria-label={t('oasis.theme')}>
            {([
              ['all', 'oasis.theme.filterAll', allPresets.length],
              ['light', 'oasis.theme.filterLight', lightCount],
              ['dark', 'oasis.theme.filterDark', darkCount],
            ] as const).map(([key, labelKey, count]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                data-active={String(filter === key)}
                onClick={() => setFilter(key)}
              >
                <span>{t(labelKey)}</span>
                <span class="oasis-seg-count">{count}</span>
              </button>
            ))}
          </div>
        </div>
        <div class="oasis-preset-grid oasis-color-choices" role="group" aria-label={t('oasis.theme')}>
          {visiblePresets.map(({ id, mode, preview }) => (
            <button type="button" key={id} class="oasis-preset-card" aria-pressed={theme.preset === id}
              data-active={String(theme.preset === id)} data-mode={mode}
              onMouseEnter={() => setHoveredPreset(id)}
              onMouseLeave={() => setHoveredPreset((cur) => (cur === id ? null : cur))}
              onFocus={() => setHoveredPreset(id)}
              onBlur={() => setHoveredPreset((cur) => (cur === id ? null : cur))}
              onClick={() => { if (theme.preset !== id) choosePreset(id); }}>
              <svg class="oasis-palette-chip" viewBox="0 0 120 56" preserveAspectRatio="xMidYMid slice"
                style={{ background: preview.s0 }} aria-hidden="true">
                <rect x="0" y="0" width="32" height="56" fill={preview.s0} />
                <rect x="32" y="0" width="88" height="56" fill={preview.s1} />
                <line x1="32" y1="0" x2="32" y2="56" stroke={preview.s4} stroke-opacity=".55" stroke-width="1" />
                <rect x="6" y="9" width="18" height="4" rx="2" fill={preview.primary} opacity=".9" />
                <rect x="6" y="18" width="20" height="3" rx="1.5" fill={preview.s4} opacity=".7" />
                <rect x="6" y="25" width="15" height="3" rx="1.5" fill={preview.s4} opacity=".45" />
                <rect x="40" y="9" width="70" height="17" rx="4" fill={preview.s2} stroke={preview.s4} stroke-opacity=".45" stroke-width=".8" />
                <rect x="46" y="15" width="34" height="3.5" rx="1.75" fill={preview.foreground} opacity=".78" />
                <rect x="86" y="13.5" width="18" height="7" rx="3.5" fill={preview.primary} />
                <rect x="40" y="32" width="70" height="16" rx="4" fill={preview.s3} stroke={preview.s4} stroke-opacity=".4" stroke-width=".8" />
                <rect x="46" y="38.5" width="24" height="3" rx="1.5" fill={preview.foreground} opacity=".42" />
                <circle cx="101" cy="40" r="4" fill={preview.primary} />
              </svg>
              <span class="oasis-preset-label">
                <span class="oasis-truncate">{t(`oasis.theme.${id}`)}</span>
                <span class="oasis-preset-meta">
                  <span class="oasis-preset-mode" aria-hidden="true">{mode === 'light' ? 'L' : 'D'}</span>
                  <i class="oasis-preset-dot" style={{ background: preview.primary }} aria-hidden="true" />
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.studio.customize')} · OKLCH</h3>
          <div class="oasis-row">
            {undo && <button class="oasis-btn sm" type="button" onClick={() => { change(undo); setUndo(null); }}>
              {t('oasis.studio.undo')} · {t(`oasis.theme.${undo.preset}`)}
            </button>}
            <button class="oasis-btn sm ghost" disabled={!modified} type="button" onClick={() => choosePreset(theme.preset)}>
              {t('oasis.theme.resetPreset')}
            </button>
          </div>
        </div>
        <div class="oasis-grid-2x2 oasis-theme-sliders" style={{
          '--oasis-slider-accent': tokens.accent.primary,
          '--oasis-slider-s0': tokens.surfaces.s0,
          '--oasis-slider-s4': tokens.surfaces.s4,
        }}>
          {sliders.map(([field, label, min, max, step, digits, suffix]) => (
            <label class="oasis-slider" key={field}>
              <span>{t(label)}</span>
              <input type="range"
                class={field === 'hue' ? 'oasis-hue-range' : field === 'chroma' ? 'oasis-chroma-range' : field === 'lightness' ? 'oasis-lightness-range' : undefined}
                min={min} max={max} step={step} value={values[field]} onBlur={flush}
                onInput={(e) => change({ [field]: Number(e.currentTarget.value) }, true)} />
              <span class="oasis-mono">{values[field].toFixed(digits)}{suffix}</span>
            </label>
          ))}
        </div>
      </section>
      <details class="oasis-card oasis-custom-css" open={editor.open} onToggle={(e) => {
        const open = e.currentTarget.open;
        setEditor((prev) => prev.open === open ? prev : { ...prev, open });
      }}>
        <summary>
          {t('oasis.theme.customCss')}
          {editor.drafts.size > 0 && <span class="oasis-pill warn">{t('oasis.studio.unsaved')} · {editor.drafts.size}</span>}
        </summary>
        {editor.open && <AtelierCustomCssCard theme={theme} onSelectTheme={(id) => change({ customCssTheme: id })}
          onPersist={publish} onStatus={onStatus} t={t} />}
      </details>
    </>
  );
}
