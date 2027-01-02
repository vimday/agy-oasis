import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { connectOasisMcpApp, detectAppLang, type OasisAppClient } from './sdk-bridge.js';
import { OasisMark, SURFACE_GRAIN_URI } from './mcp-app-ui.js';
import { ATELIER_I18N, bubbleStyleFor, type AtelierThemeState as ThemeState, type CatalogPreset } from './atelier-i18n.js';

function detectStandalonePolarity(): 'dark' | 'light' {
  try {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function OasisAtelierApp() {
  const clientRef = useRef<OasisAppClient | null>(null);
  const editSeqRef = useRef(0), confirmedThemeRef = useRef<ThemeState | null>(null);
  const pendingPatchRef = useRef<Record<string, unknown> | null>(null), inflightRef = useRef(false);
  const presetsCountRef = useRef(0), attachingRef = useRef(false);
  const [presets, setPresets] = useState<CatalogPreset[]>([]), [theme, setTheme] = useState<ThemeState | null>(null);
  const [locale, setLocale] = useState(''), [hostLocale, setHostLocale] = useState('');
  const [hostTheme, setHostTheme] = useState<'dark' | 'light'>(detectStandalonePolarity);
  const [school, setSchool] = useState('all'), [query, setQuery] = useState('');
  const [noteKey, setNoteKey] = useState(''), [errorNote, setErrorNote] = useState('');
  const [saving, setSaving] = useState(false), [attaching, setAttaching] = useState(false);
  const [caps, setCaps] = useState({ connected: false, serverTools: false, attach: false });

  const lang = detectAppLang(locale, hostLocale);
  const t = ATELIER_I18N[lang];
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const loadCatalog = async (client?: OasisAppClient | null) => {
    const c = client ?? clientRef.current;
    if (!c) return;
    const seqBefore = editSeqRef.current;
    const res = await c.callTool<{ locale?: string; theme?: ThemeState; presets?: CatalogPreset[] }>('oasis_app_theme_catalog');
    if (res.ok && Array.isArray(res.data?.presets) && res.data.presets.length > 0) {
      presetsCountRef.current = res.data.presets.length;
      setPresets(res.data.presets);
      if (editSeqRef.current === seqBefore) {
        if (res.data.theme) { confirmedThemeRef.current = res.data.theme; setTheme(res.data.theme); }
        if (res.data.locale) setLocale(res.data.locale);
        setNoteKey('');
        setErrorNote('');
      }
    } else if (editSeqRef.current === seqBefore || presetsCountRef.current === 0) {
      setNoteKey(res.error ? '' : 'loadFailed');
      setErrorNote(res.error || '');
    }
  };

  useEffect(() => {
    const client = connectOasisMcpApp('Oasis Atelier', {
      autoResize: false,
      onToolResult: (sc, text, isError) => {
        if (isError) { setNoteKey(text ? '' : 'loadFailed'); setErrorNote(text || ''); return; }
        if (sc.theme && typeof sc.theme === 'object' && editSeqRef.current === 0) {
          confirmedThemeRef.current = sc.theme as ThemeState;
          setTheme(sc.theme as ThemeState);
        }
        if (typeof sc.locale === 'string') setLocale(sc.locale);
      },
      onToolCancelled: () => {
        if (!inflightRef.current) setNoteKey((prev) => (prev === 'standalone' || prev === 'readOnly' ? prev : confirmedThemeRef.current ? '' : 'loadFailed'));
      },
      onHostContext: (ctx) => {
        if (ctx.locale) setHostLocale(ctx.locale);
        if (ctx.theme === 'dark' || ctx.theme === 'light') setHostTheme(ctx.theme);
      },
      onConnected: (hostCaps, ctx) => {
        if (ctx.locale) setHostLocale(ctx.locale);
        if (ctx.theme === 'dark' || ctx.theme === 'light') setHostTheme(ctx.theme);
        const canTools = Boolean(hostCaps.serverTools);
        setCaps({ connected: true, serverTools: canTools, attach: Boolean(hostCaps.updateModelContext) });
        if (canTools) void loadCatalog(client);
        else setNoteKey('readOnly');
      },
      onStandalone: () => setNoteKey('standalone'),
    });
    clientRef.current = client;
  }, []);

  // Single-flight coalescing patch queue: keeps at most 1 RPC in flight (immune to 24-cap bursts & out-of-order writes)
  // and always rolls back to the last server-confirmed snapshot on error.
  const drainPatchQueue = async () => {
    if (inflightRef.current || !clientRef.current) return;
    inflightRef.current = true;
    setSaving(true);
    try {
      while (pendingPatchRef.current) {
        const batch = pendingPatchRef.current;
        pendingPatchRef.current = null;
        const res = await clientRef.current.callTool<{ theme?: ThemeState }>('oasis_app_apply_atelier', batch);
        if (res.ok && res.data?.theme) {
          confirmedThemeRef.current = res.data.theme;
          if (!pendingPatchRef.current) {
            setTheme(res.data.theme);
            setErrorNote('');
            setNoteKey('saved');
          }
        } else {
          pendingPatchRef.current = null;
          if (confirmedThemeRef.current) setTheme(confirmedThemeRef.current);
          setNoteKey(res.error ? '' : 'saveFailed');
          setErrorNote(res.error || '');
          break;
        }
      }
    } finally {
      inflightRef.current = false;
      setSaving(false);
    }
  };

  const applyPatch = (patch: Record<string, unknown>) => {
    if (!clientRef.current || !caps.connected || !caps.serverTools) return;
    editSeqRef.current += 1;
    const picked = typeof patch.preset === 'string' ? presets.find((p) => p.id === patch.preset) : undefined;
    const presetDefaults: Partial<ThemeState> = picked
      ? { mode: picked.adaptive ? 'auto' : picked.mode, surfaceStyle: picked.flat ? 'flat' : 'layered', flatBorderless: picked.flat }
      : {};
    setTheme((prev) => (prev ? {
      ...prev,
      ...presetDefaults,
      ...(patch as Partial<ThemeState>),
      ...(patch.surfaceStyle ? { flatBorderless: patch.surfaceStyle === 'flat' } : {}),
    } : prev));
    const basePending = { ...(pendingPatchRef.current ?? {}) };
    if (typeof patch.preset === 'string') {
      delete basePending.mode;
      delete basePending.surfaceStyle;
      delete basePending.flatBorderless;
    }
    pendingPatchRef.current = { ...basePending, ...patch };
    setErrorNote('');
    void drainPatchQueue();
  };

  const canEdit = caps.connected && caps.serverTools;
  const preferDark = theme ? (theme.mode === 'dark' || (theme.mode === 'auto' && hostTheme === 'dark')) : hostTheme === 'dark';

  const presetZhLabel = (p: CatalogPreset) => (lang === 'zh-TW' ? (p.zhTwName ?? p.zhName) : p.zhName);

  const schoolCounts = useMemo(() => {
    const counts: Record<string, number> = { all: presets.length, flagship: 0, light: 0, flatDark: 0, classicDark: 0 };
    for (const p of presets) counts[p.school] = (counts[p.school] ?? 0) + 1;
    return counts;
  }, [presets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return presets.filter((p) => {
      if (school !== 'all' && p.school !== school) return false;
      if (!q) return true;
      const zhLabel = presetZhLabel(p);
      return p.id.includes(q) || p.name.toLowerCase().includes(q) || p.zhName.includes(q) || zhLabel.includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [presets, school, query, lang]);

  const activePreset = useMemo(() => presets.find((p) => p.id === theme?.preset) ?? presets[0], [presets, theme?.preset]);
  const swatchIsDark = activePreset ? (activePreset.previewDark ? preferDark : activePreset.mode === 'dark') : preferDark;
  const activeSwatch = activePreset ? (preferDark && activePreset.previewDark ? activePreset.previewDark : activePreset.preview) : null;

  const attachThemeSpec = async () => {
    if (!clientRef.current || !theme || attachingRef.current) return;
    attachingRef.current = true; setAttaching(true);
    try {
      const ok = await clientRef.current.attachContextPill({
        label: `${t.title} · ${activePreset ? (lang === 'en' ? activePreset.name : presetZhLabel(activePreset)) : theme.preset}`,
        description: `${t[`mode_${theme.mode}`]} · ${t[`surf_${theme.surfaceStyle}`]} · ${t[`bub_${theme.userBubbleStyle}`]}`,
        text: `Oasis Atelier Config:\n${JSON.stringify(theme, null, 2)}`,
      });
      if (ok) { setErrorNote(''); setNoteKey('attached'); }
      else { setNoteKey(''); setErrorNote(t.attachFailed); }
    } finally {
      attachingRef.current = false; setAttaching(false);
    }
  };

  const hasError = Boolean(errorNote) || noteKey === 'loadFailed' || noteKey === 'saveFailed';
  const showFooterNote = Boolean(errorNote || saving || (noteKey && (presets.length > 0 || (noteKey !== 'standalone' && noteKey !== 'readOnly'))));
  const displayNote = errorNote || (saving ? t.saving : (noteKey ? t[noteKey] : ''));
  const canvasBg = activeSwatch ? (theme?.surfaceStyle === 'flat' ? (activeSwatch.s1 ?? activeSwatch.s0) : activeSwatch.s0) : undefined;
  const specimenBorder = !activeSwatch || !theme ? undefined
    : theme.surfaceStyle === 'flat' ? `1px solid color-mix(in srgb, ${activeSwatch.border} 28%, transparent)`
      : theme.surfaceStyle === 'framed' ? `1.5px solid ${activeSwatch.border}`
        : `1px solid color-mix(in srgb, ${activeSwatch.border} ${theme.surfaceStyle === 'hairline' ? '48%' : '75%'}, transparent)`;

  return (
    <div class="pane-shell">
      <div class="row">
        <div class="title">
          <OasisMark />
          <span>{t.title}</span>
          {activePreset && <span class="pill pill-accent">{lang === 'en' ? activePreset.name : presetZhLabel(activePreset)}</span>}
          <span class="pill">{presets.length || 42}</span>
        </div>
        <div class="actions">
          {caps.attach && theme && <button type="button" disabled={attaching} onClick={() => void attachThemeSpec()}>{t.attach}</button>}
        </div>
      </div>

      {activeSwatch && theme && activePreset && (
        <div class="specimen" style={{ background: canvasBg, color: activeSwatch.fg, border: specimenBorder }}>
          {theme.surfaceGrain && (
            <div class="specimen-grain" style={{ backgroundImage: SURFACE_GRAIN_URI, opacity: swatchIsDark ? 0.032 : 0.024 }} />
          )}
          <div class="specimen-content" style={{ fontWeight: theme.fontThicken ? 460 : 400 }}>
            <div class="row">
              <span style={{
                fontWeight: 650,
                fontSize: theme.editorialHeadings ? '14px' : '13px',
                fontFamily: theme.editorialHeadings ? 'Georgia, "New York", "Songti SC", "Hiragino Mincho ProN", serif' : 'inherit',
                letterSpacing: theme.editorialHeadings ? '-0.01em' : '-0.015em',
              }}>
                {lang === 'en' ? `${activePreset.name} · ${activePreset.zhName}` : `${presetZhLabel(activePreset)} · ${activePreset.name}`}
              </span>
              <span class="pill" style={{ color: activeSwatch.accent, borderColor: activeSwatch.border, background: activeSwatch.s2 }}>
                {`${t[`mode_${theme.mode}`]} · ${t[`surf_${theme.surfaceStyle}`]} · ${t[`bub_${theme.userBubbleStyle}`]}`}
              </span>
            </div>
            <div class="specimen-bubble" style={{ color: activeSwatch.fg, ...bubbleStyleFor(theme.userBubbleStyle, activeSwatch, swatchIsDark) }}>
              {t.sampleUser}
            </div>
            <div style={{ fontSize: '11.5px', opacity: 0.72, fontStyle: theme.italicComments ? 'italic' : 'normal', color: theme.proseAccent === 'minimal' ? activeSwatch.fg : `color-mix(in srgb, ${activeSwatch.fg} 68%, ${activeSwatch.accent})` }}>
              {t.sampleThought}
            </div>
            <div style={{ fontSize: '12px', opacity: 0.92 }}>
              <span style={{ color: activeSwatch.accent, fontWeight: 600 }}>Oasis</span>{' · '}{t.sampleAiPre}
              <code class="specimen-code" style={{
                background: activeSwatch.s2,
                color: theme.proseAccent === 'minimal' ? activeSwatch.fg : activeSwatch.accent,
                border: theme.proseAccent === 'editorial' ? `1px solid color-mix(in srgb, ${activeSwatch.accent} 32%, transparent)` : 'none',
              }}>tokens.css</code>
              {t.sampleAiPost}
            </div>
            {lang === 'en' && activePreset.description && (
              <div class="trunc" style={{ fontSize: '10.5px', opacity: 0.65 }}>{activePreset.description}</div>
            )}
          </div>
        </div>
      )}

      {theme && (
        <div class="card">
          <div class="sec-title">{t.craft}</div>
          <div class="craft-row">
            <span class="craft-label">{t.polarity}</span>
            <div class="seg" role="group" aria-label={t.polarity}>
              {(['auto', 'dark', 'light'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={theme.mode === m} class={theme.mode === m ? 'active' : ''} disabled={!canEdit} onClick={() => applyPatch({ mode: m })}>{t[`mode_${m}`]}</button>
              ))}
            </div>
          </div>
          <div class="craft-row">
            <span class="craft-label">{t.surface}</span>
            <div class="seg" role="group" aria-label={t.surface}>
              {(['flat', 'layered', 'hairline', 'framed'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={theme.surfaceStyle === s} class={theme.surfaceStyle === s ? 'active' : ''} disabled={!canEdit} onClick={() => applyPatch({ surfaceStyle: s })}>{t[`surf_${s}`]}</button>
              ))}
            </div>
          </div>
          <div class="craft-row">
            <span class="craft-label">{t.bubble}</span>
            <div class="seg" role="group" aria-label={t.bubble}>
              {(['editorial', 'rail', 'plinth', 'etched', 'plain'] as const).map((b) => (
                <button key={b} type="button" aria-pressed={theme.userBubbleStyle === b} class={theme.userBubbleStyle === b ? 'active' : ''} disabled={!canEdit} onClick={() => applyPatch({ userBubbleStyle: b })}>{t[`bub_${b}`]}</button>
              ))}
            </div>
          </div>
          <div class="craft-row">
            <span class="craft-label">{t.prose}</span>
            <div class="seg" role="group" aria-label={t.prose}>
              {(['minimal', 'balanced', 'editorial'] as const).map((p) => (
                <button key={p} type="button" aria-pressed={theme.proseAccent === p} class={theme.proseAccent === p ? 'active' : ''} disabled={!canEdit} onClick={() => applyPatch({ proseAccent: p })}>{t[`prose_${p}`]}</button>
              ))}
            </div>
          </div>
          <div class="toggle-grid">
            {([
              ['applyToHost', t.applyToHost], ['surfaceGrain', t.grain], ['editorialHeadings', t.headings],
              ['italicComments', t.cursive], ['fontThicken', t.thicken],
            ] as const).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={theme[key]} class={theme[key] ? 'chip active' : 'chip'} disabled={!canEdit} onClick={() => applyPatch({ [key]: !theme[key] })}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div class="card">
        <div class="seg" role="group" aria-label={t.schoolGroup}>
          {(['all', 'flagship', 'light', 'flatDark', 'classicDark'] as const).map((sc) => (
            <button key={sc} type="button" aria-pressed={school === sc} class={school === sc ? 'active' : ''} onClick={() => setSchool(sc)}>
              {`${t[sc]}${presets.length > 0 ? ` ${schoolCounts[sc] ?? 0}` : ''}`}
            </button>
          ))}
        </div>
        <input type="search" value={query} placeholder={t.search} aria-label={t.search} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
        {filtered.length === 0 ? (
          <div class="row">
            <div class="note">{presets.length === 0 ? (hasError ? t.loadFailed : (noteKey && noteKey !== 'saved' ? t[noteKey] : t.loading)) : t.noMatch}</div>
            {presets.length > 0 && <button type="button" class="ghost" onClick={() => { setSchool('all'); setQuery(''); }}>{t.clearFilters}</button>}
          </div>
        ) : (
          <div class="swatch-grid">
            {filtered.map((p) => {
              const sw = preferDark && p.previewDark ? p.previewDark : p.preview;
              const selected = theme?.preset === p.id;
              const primaryLabel = lang === 'en' ? p.name : presetZhLabel(p);
              const secondaryLabel = lang === 'en' ? p.zhName : p.name;
              return (
                <button key={p.id} type="button" aria-pressed={selected} class={`swatch-card${selected ? ' selected' : ''}`} disabled={!canEdit} onClick={() => applyPatch({ preset: p.id })}>
                  <div class="swatch-bar">
                    <span style={{ flex: 2.3, background: sw.s0 }} />
                    <span style={{ flex: 1.5, background: sw.s1 ?? sw.s2 }} />
                    <span style={{ flex: 1.1, background: sw.s2 }} />
                    <span style={{ flex: 0.9, background: sw.accent }} />
                    <span style={{ flex: 0.45, background: sw.fg }} />
                  </div>
                  <div class="swatch-name">
                    <span class="trunc">{primaryLabel}</span>
                    {p.adaptive && p.previewDark && (
                      <span class="dual-dot" title={t.dualTip} style={{ background: `linear-gradient(135deg, ${p.preview.s0} 50%, ${p.previewDark.s0} 50%)` }} />
                    )}
                  </div>
                  <div class="swatch-sub trunc">{secondaryLabel}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {showFooterNote && displayNote && (
        <div class={hasError ? 'note error' : 'note'} role={hasError ? 'alert' : 'status'} aria-live={hasError ? 'assertive' : 'polite'}>
          {displayNote}
        </div>
      )}
    </div>
  );
}

const rootEl = document.getElementById('app');
if (rootEl) render(<OasisAtelierApp />, rootEl);
