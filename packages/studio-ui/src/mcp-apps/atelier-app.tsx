import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  connectOasisMcpApp,
  detectAppLang,
  type McpAppLang,
  type OasisAppClient,
} from './sdk-bridge.js';

interface SwatchSet {
  s0: string;
  s2: string;
  fg: string;
  accent: string;
  border: string;
}

interface CatalogPreset {
  id: string;
  name: string;
  zhName: string;
  description: string;
  school: string;
  mode: 'light' | 'dark';
  adaptive: boolean;
  flat: boolean;
  preview: SwatchSet;
  previewDark?: SwatchSet;
}

interface ThemeState {
  preset: string;
  mode: 'auto' | 'light' | 'dark';
  applyToHost: boolean;
  surfaceStyle: 'layered' | 'hairline' | 'framed' | 'flat';
  flatBorderless: boolean;
  proseAccent: 'minimal' | 'balanced' | 'editorial';
  userBubbleStyle: 'editorial' | 'rail' | 'plinth' | 'etched' | 'plain';
  surfaceGrain: boolean;
  editorialHeadings: boolean;
  italicComments: boolean;
  fontThicken: boolean;
}

const I18N: Record<McpAppLang, Record<string, string>> = {
  en: {
    title: 'Oasis Atelier', search: 'Search 42 OKLCH theme families…', attach: 'Attach Theme Spec',
    attached: 'Attached Oasis Atelier theme config.', saved: 'Saved to Oasis immediately.',
    all: 'All', flagship: 'Flagship', light: 'Light', flatDark: 'Flat Dark', classicDark: 'Classic Dark',
    craft: 'Craft & Optics', polarity: 'Polarity', surface: 'Surface', bubble: 'Chat Bubble', prose: 'Prose Optics',
    applyToHost: 'Host Theme', grain: 'Surface Grain', headings: 'Display Headings', cursive: 'Cursive Comments', thicken: 'Optical Thicken',
    adaptive: 'Dual', loading: 'Loading 42 OKLCH theme families…', standalone: 'Standalone preview mode.',
    sampleUser: 'Refine typography optics & keep zero-seam dark canvas.',
    sampleAi: 'OKLCH surfaces calibrated with editorial contrast and calm syntax rhythm.',
  },
  'zh-CN': {
    title: 'Oasis 视觉工坊', search: '搜索 42 套 OKLCH 主题家族…', attach: '附加主题配置',
    attached: '已将当前主题配置附加到下一条消息。', saved: '已即时保存并同步。',
    all: '全部', flagship: '双极旗舰', light: '浅色人文', flatDark: '扁平暗色', classicDark: '经典暗色',
    craft: '材质与排版精调', polarity: '明暗极性', surface: '界面材质', bubble: '聊天气泡', prose: '正文微彩',
    applyToHost: '同步宿主主题', grain: '哑光微颗粒', headings: '展示体标题', cursive: '连体斜体注释', thicken: '光学增粗',
    adaptive: '双极', loading: '正在加载 42 套 OKLCH 主题家族…', standalone: '独立预览模式。',
    sampleUser: '精调正文光学与零边框暗色画布质感。',
    sampleAi: 'OKLCH 表面阶梯已完成校准，兼顾出版级对比度与柔和语法层次。',
  },
  'zh-TW': {
    title: 'Oasis 視覺工坊', search: '搜尋 42 套 OKLCH 主題家族…', attach: '附加主題設定',
    attached: '已將目前主題設定附加至下一則訊息。', saved: '已即時儲存並同步。',
    all: '全部', flagship: '雙極旗艦', light: '淺色人文', flatDark: '扁平暗色', classicDark: '經典暗色',
    craft: '材質與排版精調', polarity: '明暗極性', surface: '介面材質', bubble: '聊天氣泡', prose: '正文微彩',
    applyToHost: '同步宿主主題', grain: '霧面微顆粒', headings: '展示體標題', cursive: '連體斜體註解', thicken: '光學增粗',
    adaptive: '雙極', loading: '正在載入 42 套 OKLCH 主題家族…', standalone: '獨立預覽模式。',
    sampleUser: '精調正文光學與零邊框暗色畫布質感。',
    sampleAi: 'OKLCH 表面階梯已完成校準，兼顧出版級對比度與柔和語法層次。',
  },
};

function OasisAtelierApp() {
  const clientRef = useRef<OasisAppClient | null>(null);
  const [presets, setPresets] = useState<CatalogPreset[]>([]);
  const [theme, setTheme] = useState<ThemeState | null>(null);
  const [locale, setLocale] = useState('');
  const [hostLocale, setHostLocale] = useState('');
  const [hostTheme, setHostTheme] = useState<'dark' | 'light'>('dark');
  const [school, setSchool] = useState('all');
  const [query, setQuery] = useState('');
  const [noteKey, setNoteKey] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [caps, setCaps] = useState({ connected: false, serverTools: false, attach: false });

  const lang = detectAppLang(locale, hostLocale);
  const t = I18N[lang];
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const loadCatalog = async (client?: OasisAppClient | null) => {
    const c = client ?? clientRef.current;
    if (!c) return;
    const res = await c.callTool<{ locale?: string; theme?: ThemeState; presets?: CatalogPreset[] }>('oasis_app_theme_catalog');
    if (res.ok && res.data) {
      if (Array.isArray(res.data.presets)) setPresets(res.data.presets);
      if (res.data.theme) setTheme(res.data.theme);
      if (res.data.locale) setLocale(res.data.locale);
      setNoteKey('');
      setErrorNote('');
    } else if (res.error) {
      setNoteKey('');
      setErrorNote(res.error);
    }
  };

  useEffect(() => {
    const client = connectOasisMcpApp('Oasis Atelier', {
      onToolResult: (sc) => {
        if (sc.theme && typeof sc.theme === 'object') setTheme(sc.theme as ThemeState);
        if (typeof sc.locale === 'string') setLocale(sc.locale);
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
      },
      onStandalone: () => setNoteKey('standalone'),
    });
    clientRef.current = client;
  }, []);

  const applyPatch = async (patch: Record<string, unknown>) => {
    if (!clientRef.current || !caps.connected || !caps.serverTools || saving) return;
    setSaving(true);
    try {
      const res = await clientRef.current.callTool<{ theme?: ThemeState }>('oasis_app_apply_atelier', patch);
      if (res.ok && res.data?.theme) {
        setTheme(res.data.theme);
        setErrorNote('');
        setNoteKey('saved');
      } else if (res.error) {
        setNoteKey('');
        setErrorNote(res.error);
      }
    } finally {
      setSaving(false);
    }
  };

  const toolsDisabled = !caps.connected || !caps.serverTools || saving;

  const preferDark = theme ? (theme.mode === 'dark' || (theme.mode === 'auto' && hostTheme === 'dark')) : hostTheme === 'dark';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return presets.filter((p) => {
      if (school !== 'all' && p.school !== school) return false;
      if (!q) return true;
      return p.id.includes(q) || p.name.toLowerCase().includes(q) || p.zhName.includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [presets, school, query]);

  const activePreset = useMemo(() => presets.find((p) => p.id === theme?.preset) ?? presets[0], [presets, theme?.preset]);
  const activeSwatch = activePreset ? (preferDark && activePreset.previewDark ? activePreset.previewDark : activePreset.preview) : null;

  const attachThemeSpec = async () => {
    if (!clientRef.current || !theme) return;
    const ok = await clientRef.current.attachContextPill({
      label: `Oasis Atelier · ${theme.preset}`,
      description: `${theme.mode} · ${theme.surfaceStyle} · ${theme.userBubbleStyle}`,
      text: `Oasis Atelier Config:\n${JSON.stringify(theme, null, 2)}`,
    });
    if (ok) { setErrorNote(''); setNoteKey('attached'); }
  };

  const displayNote = errorNote || (noteKey ? t[noteKey] : '');

  return (
    <div class="pane-shell">
      <div class="row">
        <div class="title">
          <span class="dot" />
          <span>{t.title}</span>
          {theme && <span class="pill">{theme.preset}</span>}
          <span class="pill">{presets.length || 42}</span>
        </div>
        <div class="actions">
          {caps.attach && theme && <button type="button" onClick={() => void attachThemeSpec()}>{t.attach}</button>}
        </div>
      </div>

      {activeSwatch && theme && (
        <div class="specimen" style={{ background: activeSwatch.s0, color: activeSwatch.fg, borderColor: activeSwatch.border }}>
          <div class="row">
            <span style={{ fontWeight: 650, fontSize: '13px' }}>
              {activePreset!.name} · {activePreset!.zhName}
            </span>
            <span class="pill" style={{ color: activeSwatch.accent, borderColor: activeSwatch.border, background: activeSwatch.s2 }}>
              {theme.mode} · {theme.surfaceStyle} · {theme.userBubbleStyle}
            </span>
          </div>
          <div
            class="specimen-bubble"
            style={{
              background: activeSwatch.s2,
              color: activeSwatch.fg,
              borderLeft: theme.userBubbleStyle === 'rail' ? `2px solid ${activeSwatch.accent}` : undefined,
              border: theme.userBubbleStyle === 'etched' ? `1px solid ${activeSwatch.border}` : undefined,
            }}
          >
            {t.sampleUser}
          </div>
          <div style={{ fontSize: '12px', opacity: 0.88 }}>
            <span style={{ color: activeSwatch.accent, fontWeight: 600 }}>Oasis</span>{' · '}{t.sampleAi}
          </div>
        </div>
      )}

      {theme && (
        <div class="card">
          <div class="sec-title">{t.craft}</div>
          <div class="row">
            <span class="note">{t.polarity}</span>
            <div class="actions">
              {(['auto', 'dark', 'light'] as const).map((m) => (
                <button key={m} type="button" class={theme.mode === m ? 'active' : ''} disabled={toolsDisabled} onClick={() => void applyPatch({ mode: m })}>{m}</button>
              ))}
            </div>
          </div>
          <div class="row">
            <span class="note">{t.surface}</span>
            <div class="actions">
              {(['flat', 'layered', 'hairline', 'framed'] as const).map((s) => (
                <button key={s} type="button" class={theme.surfaceStyle === s ? 'active' : ''} disabled={toolsDisabled} onClick={() => void applyPatch({ surfaceStyle: s })}>{s}</button>
              ))}
            </div>
          </div>
          <div class="row">
            <span class="note">{t.bubble}</span>
            <div class="actions">
              {(['editorial', 'rail', 'plinth', 'etched', 'plain'] as const).map((b) => (
                <button key={b} type="button" class={theme.userBubbleStyle === b ? 'active' : ''} disabled={toolsDisabled} onClick={() => void applyPatch({ userBubbleStyle: b })}>{b}</button>
              ))}
            </div>
          </div>
          <div class="row">
            <span class="note">{t.prose}</span>
            <div class="actions">
              {(['minimal', 'balanced', 'editorial'] as const).map((p) => (
                <button key={p} type="button" class={theme.proseAccent === p ? 'active' : ''} disabled={toolsDisabled} onClick={() => void applyPatch({ proseAccent: p })}>{p}</button>
              ))}
            </div>
          </div>
          <div class="toggle-grid">
            {([
              ['applyToHost', t.applyToHost],
              ['surfaceGrain', t.grain],
              ['editorialHeadings', t.headings],
              ['italicComments', t.cursive],
              ['fontThicken', t.thicken],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                class={theme[key] ? 'active' : ''}
                disabled={toolsDisabled}
                onClick={() => void applyPatch({ [key]: !theme[key] })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div class="card">
        <div class="row">
          <div class="actions">
            {(['all', 'flagship', 'light', 'flatDark', 'classicDark'] as const).map((sc) => (
              <button key={sc} type="button" class={school === sc ? 'active' : ''} onClick={() => setSchool(sc)}>{t[sc]}</button>
            ))}
          </div>
        </div>
        <input type="search" value={query} placeholder={t.search} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
        {filtered.length === 0 ? (
          <div class="note">{presets.length === 0 ? t.loading : 'No matching themes.'}</div>
        ) : (
          <div class="swatch-grid">
            {filtered.map((p) => {
              const sw = preferDark && p.previewDark ? p.previewDark : p.preview;
              const selected = theme?.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  class={`swatch-card${selected ? ' selected' : ''}`}
                  disabled={toolsDisabled}
                  onClick={() => void applyPatch({ preset: p.id })}
                >
                  <div class="swatch-bar">
                    <span class="swatch-seg" style={{ background: sw.s0 }} />
                    <span class="swatch-seg" style={{ background: sw.s2 }} />
                    <span class="swatch-seg" style={{ background: sw.accent }} />
                    <span class="swatch-seg" style={{ background: sw.fg }} />
                  </div>
                  <div class="swatch-name">
                    <span>{p.name}</span>
                    {p.adaptive && <span class="pill">{t.adaptive}</span>}
                  </div>
                  <div class="swatch-sub">{p.zhName}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {displayNote && <div class="note">{displayNote}</div>}
    </div>
  );
}

const rootEl = document.getElementById('app');
if (rootEl) render(<OasisAtelierApp />, rootEl);
