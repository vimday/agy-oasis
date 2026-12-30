import { useId, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  applySyntaxStyle, generateThemeTokens, getPresetMeta, getThemePreset, PRESET_SEEDS,
  resolvePresetSyntax, resolveSurfaceStyle, type ThemePresetId,
} from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget, useStudioApi } from '../studio-context.js';
import { resolvePreviewSeed } from '../host-theme-detect.js';
import type { StudioTransport } from '../transport.js';
import type { StudioSnapshot, ThemeParams } from '../types.js';
import { AtelierCraftDrawer } from './AtelierCraftDrawer.js';
import { AtelierCustomCssCard } from './AtelierCustomCssCard.js';
import { AtelierTypographyCard } from './AtelierTypographyCard.js';
import { resolveLocalizedThemeDescription } from './theme-descriptions.js';
import { ThemePreview, ThemeSwatch } from './ThemePreview.js';
import { paletteOf, useAppearanceSession, type Palette } from './AppearanceSession.js';

interface Props {
  snapshot: StudioSnapshot; onLocalPatch: (patch: Partial<StudioSnapshot>) => void; onStatus: (message: string) => void;
  isDark: boolean; revealPreset?: { id: ThemePresetId } | null; onRevealed?: () => void; onLiveTheme?: (theme: ThemeParams | null) => void; t: TranslatorFn;
}

type ThemePatch = Parameters<StudioTransport['updateTheme']>[0];
export function presetColorPatch(preset: ThemePresetId): Partial<Palette> {
  const meta = getThemePreset(preset), seed = PRESET_SEEDS[preset] ?? meta.seed;
  return {
    preset, mode: meta.adaptive ? 'auto' : seed.mode, hue: seed.accentHue, chroma: seed.accentChroma, lightness: seed.baseL, stepDeltaL: seed.stepDeltaL,
    contrast: seed.contrast, surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth,
    inkWarmth: seed.inkWarmth ?? 0, flatBorderless: Boolean(meta.flat), surfaceStyle: meta.flat ? 'flat' : 'layered',
  };
}
export function presetPatch(preset: ThemePresetId): Palette {
  return { ...(presetColorPatch(preset) as Palette), radiusScale: 1.0, circadianWarmth: false, compactLayout: false, userBubbleTint: true, glassMaterial: 'liquid', ambientWash: 'subtle', syntaxStyle: 'preset', composerFocusStyle: 'auto', proseAccent: 'balanced', surfaceGrain: false };
}

export function AtelierTab({ snapshot, onLocalPatch, isDark, onStatus, revealPreset, onRevealed, onLiveTheme, t }: Props) {
  const api = useStudioApi();
  const groupId = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const cards = useRef<Partial<Record<ThemePresetId, HTMLButtonElement | null>>>({});
  const [hoveredPreset, setHoveredPreset] = useState<ThemePresetId | null>(null);
  const [presetQuery, setPresetQuery] = useState('');
  const { editor, setEditor, queue, undo, setUndo, draft, setDraft, filter, setFilter, comparison, setComparison } = useAppearanceSession();
  const compareButton = useRef<HTMLButtonElement>(null);
  const comparing = Boolean(comparison);
  const busy = Object.keys(draft).length > 0;
  const lastComparing = useRef(comparing);
  useLayoutEffect(() => {
    if (busy) return;
    if (lastComparing.current !== comparing) compareButton.current?.focus?.({ preventScroll: true });
    lastComparing.current = comparing;
  }, [comparing, busy]);
  const ranges = useRef<(HTMLInputElement | null)[]>([]);
  const pending = useRef<ThemePatch>({});
  const active = useMemo(() => ({ ...snapshot.theme, ...draft }), [snapshot.theme, draft]);
  useLayoutEffect(() => { onLiveTheme?.(busy ? active : null); }, [active, busy, onLiveTheme]);
  useLayoutEffect(() => () => onLiveTheme?.(null), [onLiveTheme]);
  const theme = useMemo(() => comparison ? { ...active, ...comparison.candidate } : active, [active, comparison]);
  const seed = resolvePreviewSeed(theme, isDark);
  const tokens = useMemo(() => generateThemeTokens(seed), Object.values(seed));
  const previewId = hoveredPreset ?? theme.preset;
  const previewTokens = useMemo(
    () => previewId === theme.preset ? tokens : previewId === comparison?.baseline.preset ? comparison.tokens :
      generateThemeTokens(resolvePreviewSeed({ ...theme, ...presetPatch(previewId) }, isDark)),
    [previewId, theme.preset, theme.radiusScale, theme.circadianWarmth, tokens, isDark, comparison],
  );
  const allPresets = useMemo(() => getPresetMeta(), []);
  const lightCount = useMemo(() => allPresets.filter((p) => p.mode === 'light' || p.adaptive).length, [allPresets]);
  const darkCount = useMemo(() => allPresets.filter((p) => p.mode === 'dark' || p.adaptive).length, [allPresets]);
  const filters = [['all', 'oasis.theme.filterAll', allPresets.length], ['light', 'oasis.theme.filterLight', lightCount], ['dark', 'oasis.theme.filterDark', darkCount]] as const;
  const selectFilter = (next: typeof filter) => { setHoveredPreset(null); setFilter(next); };
  const visiblePresets = useMemo(() => {
    const base = filter === 'all' ? allPresets : allPresets.filter((p) => p.mode === filter || p.adaptive);
    const q = presetQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) => `${p.id} ${p.name} ${p.zhName} ${t(`oasis.theme.${p.id}`)}`.toLowerCase().includes(q));
  }, [allPresets, filter, presetQuery]);
  useLayoutEffect(() => {
    if (!revealPreset) return;
    const { id } = revealPreset;
    const target = cards.current[id];
    if (!target && (filter !== 'all' || presetQuery)) { setFilter('all'); setPresetQuery(''); return; }
    if (target) {
      setHoveredPreset(id);
      target.focus?.({ preventScroll: true });
      queueMicrotask(() => target.scrollIntoView?.({ block: 'center' }));
    }
    onRevealed?.();
  }, [revealPreset, filter, presetQuery, onRevealed]);
  const dark = seed.mode === 'dark';
  const sliders = [
    ['hue', 'oasis.atelier.hue', 0, 360, 1, 0, '°'],
    ['chroma', 'oasis.atelier.chroma', 0.04, 0.24, 0.001, 3, ''],
    ['lightness', 'oasis.atelier.lightness', dark ? 0.13 : 0.88, dark ? 0.32 : 0.986, 0.001, 3, ''],
    ['contrast', 'oasis.theme.contrast', 0.8, 1.4, 0.01, 2, '×'],
  ] as const;
  const values = { ...theme, hue: seed.accentHue, chroma: seed.accentChroma, lightness: seed.baseL, contrast: seed.contrast, warmth: seed.warmth, surfaceChroma: seed.surfaceChroma };
  const defaults = presetPatch(theme.preset);
  const curSurface = resolveSurfaceStyle(theme.surfaceStyle, theme.flatBorderless, theme.preset), curFlat = curSurface === 'flat';
  const prevNonFlat = useRef<'layered' | 'hairline' | 'framed'>('layered');
  if (curSurface !== 'flat') prevNonFlat.current = curSurface;
  const modified = sliders.some(([field]) => theme[field] !== defaults[field]) ||
    (theme.mode ?? defaults.mode) !== defaults.mode || curSurface !== defaults.surfaceStyle ||
    (theme.warmth ?? defaults.warmth) !== defaults.warmth || (theme.surfaceChroma ?? defaults.surfaceChroma) !== defaults.surfaceChroma ||
    (theme.radiusScale ?? 1.0) !== 1.0 || Boolean(theme.circadianWarmth) || Boolean(theme.compactLayout) || theme.userBubbleTint === false ||
    (theme.glassMaterial ?? 'liquid') !== 'liquid' || (theme.ambientWash ?? 'subtle') !== 'subtle' ||
    (theme.syntaxStyle ?? 'preset') !== 'preset' || (theme.composerFocusStyle ?? 'auto') !== 'auto' ||
    (theme.proseAccent ?? 'balanced') !== 'balanced' || Boolean(theme.surfaceGrain);
  const publish = (patch: Partial<ThemeParams>) => {
    if (queue.disposed) return;
    const next = { ...queue.latest, ...patch };
    queue.latest = next;
    onLocalPatch({ theme: next });
  };

  const flush = (action?: 'tune' | 'choose' | 'undo', tuning?: ThemePatch) => {
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    queue.writes = queue.writes.then(async () => {
      const before = { ...queue.latest, ...tuning };
      const result = await api.updateTheme(patch);
      if (result && typeof result === 'object' && 'ok' in result && !result.ok) {
        throw new Error(t('oasis.atelier.themeUpdateFailed'));
      }
      publish(patch);
      if (action === 'choose' || action === 'tune') {
        setUndo(paletteOf(before));
        if (comparison) setComparison(null);
      }
      if (action === 'undo') setUndo(null);
    }).catch((err) => {
      if (!queue.disposed) onStatus(err instanceof Error ? err.message : t('oasis.atelier.themeUpdateFailed'));
    }).finally(() => {
      queue.drafts.delete(patch);
      setDraft(Object.assign({}, ...queue.drafts));
    });
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useLayoutEffect(() => {
    const controls = ranges.current.slice();
    const commit = () => flushRef.current('tune');
    controls.forEach((el) => el?.addEventListener('change', commit));
    return () => { controls.forEach((el) => el?.removeEventListener('change', commit)); commit(); };
  }, []);
  const change = (patch: ThemePatch, action?: 'tune' | 'choose' | 'undo') => {
    const tuning = pending.current;
    queue.drafts.delete(tuning);
    pending.current = { ...tuning, ...patch };
    queue.drafts.add(pending.current);
    setDraft((prev) => ({ ...prev, ...patch }));
    if (action !== 'tune') flush(action, tuning);
  };
  const applying = comparing && busy;
  const rebaseSeedIfFlipped = (patch: Partial<Palette> & { editorialHeadings?: boolean }): Partial<Palette> & { editorialHeadings?: boolean } => {
    if (!('lightness' in patch) || (seed.mode === 'dark') === (theme.lightness < 0.5)) return patch;
    return { hue: seed.accentHue, chroma: seed.accentChroma, lightness: seed.baseL, stepDeltaL: seed.stepDeltaL, surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth, inkWarmth: seed.inkWarmth ?? 0, contrast: seed.contrast, ...patch };
  };
  const updateColors = (patch: Partial<Palette> & { editorialHeadings?: boolean }, action: 'tune' | 'choose') => {
    const resolved = rebaseSeedIfFlipped(patch);
    if (!comparison) return change(resolved, action);
    if (!applying) {
      const { editorialHeadings: _eh, ...pal } = resolved;
      setComparison({ ...comparison, candidate: { ...comparison.candidate, ...pal } });
    }
  };
  const canApply = comparison && !busy && (Object.keys(comparison.candidate) as (keyof Palette)[])
    .some((key) => comparison.candidate[key] !== comparison.baseline[key]);
  const beginComparison = () => {
    if (busy || comparison) return;
    const baseline = paletteOf(active);
    setHoveredPreset(null);
    setComparison({ baseline, tokens, candidate: baseline });
  };
  useSearchTarget('oasis.theme.compare', () => {
    beginComparison();
    compareButton.current?.focus?.({ preventScroll: true });
    compareButton.current?.scrollIntoView?.({ block: 'nearest' });
  });
  const cancelComparison = () => { setHoveredPreset(null); setComparison(null); };
  const previewSurface = previewId === theme.preset ? curSurface : previewId === comparison?.baseline.preset ? resolveSurfaceStyle(comparison.baseline.surfaceStyle, comparison.baseline.flatBorderless, comparison.baseline.preset) : (getThemePreset(previewId).flat ? 'flat' : 'layered');
  const previewFlat = previewSurface === 'flat';
  const previewSyntax = useMemo(() => {
    const raw = resolvePresetSyntax(previewId, previewTokens.mode === 'dark', previewTokens.syntax);
    return applySyntaxStyle(raw, theme.syntaxStyle, previewTokens.surfaces.s1, previewTokens.inks.foreground, previewTokens.inks.mutedForeground, previewTokens.accent.primary, previewTokens.mode === 'dark');
  }, [previewId, previewTokens, theme.syntaxStyle]);
  const preview = {
    tokens: previewTokens, syntax: previewSyntax,
    description: resolveLocalizedThemeDescription(previewId, snapshot.language, snapshot.hostAppearance?.lang),
    glassMaterial: theme.glassMaterial, surfaceStyle: previewSurface, composerFocusStyle: theme.composerFocusStyle,
    ambientWash: theme.ambientWash, userBubbleTint: theme.userBubbleTint, italicComments: theme.italicComments,
    proseAccent: theme.proseAccent, surfaceGrain: theme.surfaceGrain, editorialHeadings: active.editorialHeadings, bodyFontFamily: active.fontFamily, workedLabel: (snapshot.language || snapshot.hostAppearance?.lang || '').toLowerCase().startsWith('zh') ? '已思考 18s ›' : 'Worked for 18s ›',
    perimeterRing: snapshot.sensory?.perimeterRing, command: previewId, name: t(`oasis.theme.${previewId}`), flat: previewFlat,
  };
  const schoolKeys = { flagship: 'oasis.theme.groupFlagship', light: 'oasis.theme.groupLight', flatDark: 'oasis.theme.groupFlatDark', classicDark: 'oasis.theme.groupClassicDark' } as const;

  return (
    <>
      <section class="oasis-card oasis-appearance" data-comparing={String(comparing)} onKeyDown={(e) => {
        if (e.key === 'Escape' && comparison && !busy && !e.isComposing && e.keyCode !== 229 && !e.defaultPrevented) {
          e.preventDefault();
          cancelComparison();
        }
      }}>
        <div class="oasis-card-head">
          <div class="oasis-row">
            <h3 aria-busy={busy}>{t('oasis.theme')} · {t(`oasis.theme.${active.preset}`)}</h3>
            {undo && !comparison && <button class="oasis-btn sm" type="button" onClick={() => { selectFilter('all'); change(undo, 'undo'); }}>
              {t('oasis.studio.undo')} · {t(`oasis.theme.${undo.preset}`)}
            </button>}
          </div>
          <label class="oasis-switch" title={t('oasis.theme.applyToHostHint')}>
            <input type="checkbox" role="switch" disabled={comparing} checked={Boolean(active.applyToHost)} aria-label={t('oasis.theme.applyToHost')}
              onChange={(e) => { const enabled = e.currentTarget.checked; change({ applyToHost: enabled, enabled }); }} />
            <span class="oasis-switch-track" aria-hidden="true" />
            <span>{t(active.applyToHost && snapshot.theme.applyToHost ? 'oasis.theme.hostActive' : 'oasis.theme.applyToHost')}</span>
          </label>
        </div>
        {!active.applyToHost && (
          <div class="oasis-preview-hint" role="note">
            <span class="oasis-led" aria-hidden="true" />
            <span>{t('oasis.recap.preview')} · {t('oasis.theme.applyToHostHint')}</span>
          </div>
        )}
        <div class="oasis-theme-grid">
          <div class="oasis-theme-choices">
            {comparison ? (
              <div class="oasis-comparison" role="group" aria-label={t('oasis.theme.compare')} aria-busy={busy}>
                <ThemePreview compact title={t('oasis.theme.baseline')} tokens={comparison.tokens} flat={Boolean(comparison.baseline.flatBorderless)} surfaceStyle={resolveSurfaceStyle(comparison.baseline.surfaceStyle, comparison.baseline.flatBorderless, comparison.baseline.preset)}
                  command={comparison.baseline.preset} name={t(`oasis.theme.${comparison.baseline.preset}`)} />
                <ThemePreview compact {...preview} title={t('oasis.recap.preview')} />
                <div class="oasis-compare-actions">
                  <button type="button" ref={compareButton} class="oasis-btn sm ghost" disabled={busy} onClick={cancelComparison}>{t('oasis.action.cancel')}</button>
                  <button type="button" class="oasis-btn sm primary" disabled={!canApply}
                    onClick={() => { if (canApply) change(comparison.candidate, 'choose'); }}>
                    {t('oasis.action.apply')} <span class="oasis-truncate">{t(`oasis.theme.${theme.preset}`)}</span>
                  </button>
                </div>
              </div>
            ) : (
              <ThemePreview {...preview} title={t('oasis.theme.previewTitle')} controls={
                <button type="button" ref={compareButton} class="oasis-compare-start" disabled={busy}
                  title={t('oasis.theme.compareHint')} aria-description={t('oasis.theme.compareHint')} onClick={beginComparison}>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
                    <rect x="1.5" y="3" width="13" height="10" rx="2" /><path d="M8 1v14" stroke-linecap="round" />
                    <path d="M3 4.5H6.5V11.5H3Z" fill="currentColor" stroke="none" opacity=".3" />
                  </svg>
                  {t('oasis.theme.compare')}
                </button>
              } />
            )}
            <div class="oasis-theme-browser">
              <div class="oasis-theme-browser-bar">
                <div class="oasis-seg" role="tablist" aria-label={t('oasis.theme')}>
                  {filters.map(([key, labelKey, count], index) => (
                    <button key={key} type="button" role="tab" id={groupId + key} aria-controls={groupId}
                      ref={(el) => { tabs.current[index] = el; }}
                      aria-selected={filter === key} data-active={String(filter === key)} tabIndex={filter === key ? 0 : -1}
                      onClick={() => selectFilter(key)}
                      onKeyDown={(e) => {
                        if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.isComposing || e.keyCode === 229) return;
                        const n = filters.length;
                        const moves: Record<string, number> = { ArrowLeft: (index + n - 1) % n, ArrowRight: (index + 1) % n, Home: 0, End: n - 1 };
                        if (!Object.hasOwn(moves, e.key)) return;
                        e.preventDefault();
                        const next = moves[e.key];
                        selectFilter(filters[next][0]);
                        tabs.current[next]?.focus?.();
                      }}>
                      <span>{t(labelKey)}</span><span class="oasis-seg-count">{count}</span>
                    </button>
                  ))}
                </div>
                <input type="search" class="oasis-input oasis-preset-search" value={presetQuery}
                  placeholder={t('oasis.theme.searchPresets')} aria-label={t('oasis.theme.searchPresets')}
                  onInput={(e) => setPresetQuery(e.currentTarget.value)} />
              </div>
              <div class="oasis-preset-grid oasis-color-choices" role="tabpanel" id={groupId} aria-labelledby={groupId + filter}>
                {visiblePresets.map(({ id, mode, adaptive, flat, school, preview, previewDark }, idx) => {
                  const name = t(`oasis.theme.${id}`);
                  const selected = theme.preset === id;
                  const grp = school ?? (mode === 'light' ? 'light' : 'classicDark');
                  const showDivider = filter === 'all' && !presetQuery.trim() && (idx === 0 || (visiblePresets[idx - 1]?.school ?? 'classicDark') !== grp);
                  return <>
                    {showDivider && (
                      <div key={'grp-' + grp} class="oasis-preset-group-label" aria-hidden="true">
                        {t(schoolKeys[grp])} · {visiblePresets.filter((p) => (p.school ?? 'classicDark') === grp).length}
                      </div>
                    )}
                    <button type="button" key={id} class="oasis-preset-card" aria-pressed={selected} disabled={applying}
                      title={name + ' · ' + t(adaptive ? 'oasis.power.auto' : mode === 'light' ? 'oasis.theme.filterLight' : 'oasis.theme.filterDark')}
                      data-active={String(selected)} data-mode={mode} data-adaptive={adaptive ? '1' : undefined} data-preset={id}
                      ref={(el) => { cards.current[id] = el; }}
                      onMouseEnter={() => setHoveredPreset(id)} onMouseLeave={() => setHoveredPreset((cur) => (cur === id ? null : cur))}
                      onFocus={() => setHoveredPreset(id)} onBlur={() => setHoveredPreset((cur) => (cur === id ? null : cur))}
                      onClick={() => {
                        setHoveredPreset(null);
                        if (!selected) updateColors(id === comparison?.baseline.preset ? comparison.baseline : presetColorPatch(id), 'choose');
                      }}>
                      <ThemeSwatch colors={preview} darkColors={previewDark} adaptive={adaptive} dark={mode === 'dark'} flat={selected ? curFlat : flat} selected={selected} tokens={selected ? tokens : undefined} />
                      <span class="oasis-preset-label">{name}</span>
                    </button>
                  </>;
                })}
              </div>
            </div>
          </div>
          <div class="oasis-tuning">
            <div class="oasis-card-head">
              <h3>{t('oasis.studio.customize')} · OKLCH</h3>
              <div class="oasis-row">
                <label class="oasis-switch"><input type="checkbox" role="switch" disabled={applying} checked={curFlat} aria-label={t('oasis.theme.flatBorderless')} onChange={(e) => { const f = e.currentTarget.checked; updateColors({ flatBorderless: f, surfaceStyle: f ? 'flat' : prevNonFlat.current }, 'choose'); }} /><span class="oasis-switch-track" aria-hidden="true" /><span>{t('oasis.theme.flatBorderless')}</span></label>
                <button class="oasis-btn sm ghost" disabled={!modified || applying} type="button" onClick={() => updateColors(presetPatch(theme.preset), 'choose')}>{t('oasis.theme.resetPreset')}</button>
              </div>
            </div>
            <div class="oasis-grid-2x2 oasis-theme-sliders" style={{ '--oasis-slider-accent': tokens.accent.primary, '--oasis-slider-s0': tokens.surfaces.s0, '--oasis-slider-s4': tokens.surfaces.s4 }}>
              {sliders.map(([field, label, min, max, step, digits, suffix], index) => (
                <label class="oasis-slider" key={field}>
                  <span>{t(label)}</span>
                  <input type="range" ref={(el) => { ranges.current[index] = el; }}
                    aria-valuetext={values[field].toFixed(digits) + suffix}
                    class={field === 'hue' ? 'oasis-hue-range' : field === 'chroma' ? 'oasis-chroma-range' : field === 'lightness' ? 'oasis-lightness-range' : 'oasis-contrast-range'}
                    min={min} max={max} step={step} value={values[field]} disabled={applying} onBlur={() => flush('tune')}
                    onInput={(e) => updateColors({ [field]: Number(e.currentTarget.value) }, 'tune')} />
                  <span class="oasis-mono">{values[field].toFixed(digits)}{suffix}</span>
                </label>
              ))}
            </div>
            <AtelierCraftDrawer theme={values} tokens={tokens} applying={applying} onUpdate={updateColors} onStatus={onStatus} t={t} />
          </div>
        </div>
      </section>
      <AtelierTypographyCard theme={active} tokens={previewTokens} proseAccent={theme.proseAccent} isDark={previewTokens.mode === 'dark'} syntax={previewSyntax} specimenBg={previewTokens.surfaces.s0} specimenFg={previewTokens.inks.foreground} language={snapshot.language} hostLang={snapshot.hostAppearance?.lang}
        onChange={(patch) => change(patch)} onStatus={onStatus} t={t} />
      <details class="oasis-card oasis-custom-css" open={editor.open} onToggle={(e) => {
        const open = e.currentTarget.open;
        setEditor((prev) => prev.open === open ? prev : { ...prev, open });
      }}>
        <summary>
          {t('oasis.theme.customCss')}
          {editor.drafts.size > 0 && <span class="oasis-pill warn">{t('oasis.studio.unsaved')} · {editor.drafts.size}</span>}
        </summary>
        {editor.open && <AtelierCustomCssCard theme={active} onSelectTheme={(id) => change({ customCssTheme: id })}
          onPersist={publish} onStatus={onStatus} t={t} />}
      </details>
    </>
  );
}
