import { Fragment } from 'preact';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  applySyntaxStyle, generateThemeTokens, getPresetMeta,
  resolvePresetSyntax, resolveSurfaceStyle, type ThemePresetId,
} from '@agy-oasis/theme-engine';
import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget, useStudioApi } from '../studio-context.js';
import { resolvePreviewSeed } from '../host-theme-detect.js';
import type { StudioTransport } from '../transport.js';
import type { StudioSnapshot, ThemeParams } from '../types.js';
import { AtelierCraftDrawer } from './AtelierCraftDrawer.js';
import { AtelierCustomCssCard } from './AtelierCustomCssCard.js';
import { AtelierQuickCombos } from './AtelierQuickCombos.js';
import { AtelierTypographyCard } from './AtelierTypographyCard.js';
import { resolveLocalizedThemeDescription } from './theme-descriptions.js';
import { ThemePreview, ThemeSwatch } from './ThemePreview.js';
import { useAppearanceSession, useRangeCommit } from './AppearanceSession.js';
import { differs, paletteOf, presetColorPatch, presetPatch, type Palette } from './theme-palette.js';
export { presetColorPatch, presetPatch } from './theme-palette.js';

interface Props {
  snapshot: StudioSnapshot; onLocalPatch: (patch: Partial<StudioSnapshot>) => void; onStatus: (message: string) => void;
  isDark: boolean; revealPreset?: { id: ThemePresetId } | null; onRevealed?: () => void; onLiveTheme?: (theme: ThemeParams | null) => void; t: TranslatorFn;
}

type ThemePatch = Parameters<StudioTransport['updateTheme']>[0];
type Edit = 'tune' | 'choose' | 'import';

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
  const pending = useRef<ThemePatch>({});
  const active = useMemo(() => ({ ...snapshot.theme, ...draft }), [snapshot.theme, draft]);
  useLayoutEffect(() => { onLiveTheme?.(busy ? active : null); }, [active, busy, onLiveTheme]);
  useLayoutEffect(() => () => onLiveTheme?.(null), [onLiveTheme]);
  const theme = useMemo(() => comparison ? { ...active, ...comparison.candidate } : active, [active, comparison]);
  const seed = resolvePreviewSeed(theme, isDark);
  const tokens = useMemo(() => generateThemeTokens(seed), Object.values(seed));
  const previewId = hoveredPreset ?? theme.preset;
  const previewPalette = previewId === theme.preset ? theme : previewId === comparison?.baseline.preset
    ? comparison.baseline : { ...theme, ...presetColorPatch(previewId) };
  const previewTokens = useMemo(
    () => previewId === theme.preset ? tokens : previewId === comparison?.baseline.preset ? comparison.tokens :
      generateThemeTokens(resolvePreviewSeed({ ...theme, ...previewPalette }, isDark)),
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
  }, [allPresets, filter, presetQuery, t]);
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
  // The sliders control the unshifted palette, even when the preview is warmed at night.
  const editSeed = theme.circadianWarmth ? resolvePreviewSeed({ ...theme, circadianWarmth: false }, isDark) : seed;
  const sliders = [
    ['hue', 'oasis.atelier.hue', 0, 360, 1, 0, '°'],
    ['chroma', 'oasis.atelier.chroma', 0.04, 0.24, 0.001, 3, ''],
    ['lightness', 'oasis.atelier.lightness', dark ? 0.13 : 0.88, dark ? 0.32 : 0.986, 0.001, 3, ''],
    ['contrast', 'oasis.theme.contrast', 0.8, 1.4, 0.01, 2, '×'],
  ] as const;
  const values = {
    hue: editSeed.accentHue, chroma: editSeed.accentChroma, lightness: editSeed.baseL, contrast: editSeed.contrast,
    warmth: editSeed.warmth, surfaceChroma: editSeed.surfaceChroma, surfaceHue: editSeed.surfaceHue,
    stepDeltaL: editSeed.stepDeltaL, inkWarmth: editSeed.inkWarmth ?? 0,
  };
  const defaults = presetPatch(theme.preset);
  const curSurface = resolveSurfaceStyle(theme.surfaceStyle, theme.flatBorderless, theme.preset), curFlat = curSurface === 'flat';
  const prevNonFlat = useRef<'layered' | 'hairline' | 'framed'>('layered');
  if (curSurface !== 'flat') prevNonFlat.current = curSurface;
  const modified = differs(paletteOf(theme), defaults);
  const publish = (patch: Partial<ThemeParams>) => {
    if (queue.disposed) return;
    const next = { ...queue.latest, ...patch };
    queue.latest = next;
    onLocalPatch({ theme: next });
  };

  const flush = (action?: Edit | 'undo', tuning?: ThemePatch) => {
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
      if (!queue.disposed) {
        if (action === 'import') onStatus(t('oasis.theme.importedCode'));
        if (action && action !== 'undo') { setUndo(paletteOf(before)); if (comparison) setComparison(null); }
        if (action === 'undo') setUndo(null);
      }
    }).catch((err) => { if (!queue.disposed) onStatus(err instanceof Error ? err.message : t('oasis.atelier.themeUpdateFailed')); })
      .finally(() => { queue.drafts.delete(patch); if (!queue.disposed) setDraft(Object.assign({}, ...queue.drafts)); });
  };
  const commit = () => flush('tune');
  const range = useRangeCommit(commit);
  const change = (patch: ThemePatch, action?: Edit | 'undo') => {
    const tuning = pending.current;
    queue.drafts.delete(tuning);
    pending.current = { ...tuning, ...patch };
    queue.drafts.add(pending.current);
    setDraft((prev) => ({ ...prev, ...patch }));
    if (action !== 'tune') flush(action, tuning);
  };
  const applying = comparing && busy;
  const updateColors = (patch: Partial<Palette>, action: Edit) => {
    const rebase = dark !== (theme.lightness < 0.5) && !patch.preset && Object.keys(patch).some(k => Object.hasOwn(values, k));
    const resolved = rebase ? { ...values, ...patch } : patch;
    if (!comparison) return change(resolved, action);
    if (!applying) {
      setComparison({ ...comparison, candidate: { ...comparison.candidate, ...resolved } });
    }
  };
  const canApply = comparison && !busy && differs(comparison.candidate, comparison.baseline);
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
  const previewFor = (palette: Palette | ThemeParams, colors: typeof tokens) => {
    const id = palette.preset, dark = colors.mode === 'dark';
    const raw = resolvePresetSyntax(id, dark, colors.syntax);
    const syntax = applySyntaxStyle(raw, palette.syntaxStyle, colors.surfaces.s1, colors.inks.foreground, colors.inks.mutedForeground, colors.accent.primary, dark);
    const effLoc = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang ?? null);
    return {
      ...palette, tokens: colors, syntax, command: id, name: t(`oasis.theme.${id}`),
      surfaceStyle: resolveSurfaceStyle(palette.surfaceStyle, palette.flatBorderless, id),
      bodyFontFamily: active.fontFamily, italicComments: active.italicComments, perimeterRing: snapshot.sensory?.perimeterRing,
      zh: effLoc.startsWith('zh'), zhTw: effLoc === 'zh-TW',
    };
  };
  const preview = previewFor(previewPalette, previewTokens);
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
        <AtelierQuickCombos theme={theme} language={snapshot.language} hostLang={snapshot.hostAppearance?.lang} disabled={applying}
          onSelect={(patch) => updateColors(patch, 'choose')} />
        <div class="oasis-theme-grid">
          <div class="oasis-theme-choices">
            {comparison ? (
              <div class="oasis-comparison" role="group" aria-label={t('oasis.theme.compare')} aria-busy={busy}>
                <ThemePreview compact {...previewFor(comparison.baseline, comparison.tokens)} title={t('oasis.theme.baseline')} />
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
              <ThemePreview {...preview} description={resolveLocalizedThemeDescription(previewId, snapshot.language, snapshot.hostAppearance?.lang)}
                title={t('oasis.theme.previewTitle')} controls={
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
                {visiblePresets.length === 0 ? (
                  <div class="oasis-empty-box oasis-col" style={{ gridColumn: '1 / -1' }}>
                    <span>{t('oasis.studio.noResults')}</span>
                    <button type="button" class="oasis-btn sm" onClick={() => { setPresetQuery(''); selectFilter('all'); }}>{t('oasis.studio.clearFilters')}</button>
                  </div>
                ) : visiblePresets.map(({ id, mode, adaptive, flat, school, preview, previewDark }, idx) => {
                  const name = t(`oasis.theme.${id}`);
                  const selected = theme.preset === id;
                  const grp = school ?? (mode === 'light' ? 'light' : 'classicDark');
                  const showDivider = filter === 'all' && !presetQuery.trim() && (idx === 0 || (visiblePresets[idx - 1]?.school ?? 'classicDark') !== grp);
                  return (
                    <Fragment key={id}>
                      {showDivider && (
                        <div class="oasis-preset-group-label" aria-hidden="true">
                          {t(schoolKeys[grp])} · {visiblePresets.filter((p) => (p.school ?? 'classicDark') === grp).length}
                        </div>
                      )}
                      <button type="button" class="oasis-preset-card" aria-pressed={selected} disabled={applying}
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
                    </Fragment>
                  );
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
                  <input type="range" {...range(index)}
                    aria-valuetext={values[field].toFixed(digits) + suffix}
                    class={field === 'hue' ? 'oasis-hue-range' : field === 'chroma' ? 'oasis-chroma-range' : field === 'lightness' ? 'oasis-lightness-range' : 'oasis-contrast-range'}
                    min={min} max={max} step={step} value={values[field]} disabled={applying}
                    onInput={(e) => updateColors({ [field]: Number(e.currentTarget.value) }, 'tune')} />
                  <span class="oasis-mono">{values[field].toFixed(digits)}{suffix}</span>
                </label>
              ))}
            </div>
            <AtelierCraftDrawer theme={theme} values={values} onCommit={commit} tokens={tokens} applying={applying} onUpdate={updateColors} onStatus={onStatus} t={t} />
          </div>
        </div>
      </section>
      <AtelierTypographyCard theme={theme} tokens={previewTokens} proseAccent={theme.proseAccent} isDark={previewTokens.mode === 'dark'} syntax={preview.syntax} specimenBg={previewTokens.surfaces.s1} specimenFg={previewTokens.inks.foreground} language={snapshot.language} hostLang={snapshot.hostAppearance?.lang}
        onChange={(patch) => {
          if (!comparison || patch.editorialHeadings === undefined) return change(patch);
          const { editorialHeadings, ...local } = patch;
          updateColors({ editorialHeadings }, 'choose');
          if (Object.keys(local).length) change(local);
        }} onStatus={onStatus} t={t} />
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
