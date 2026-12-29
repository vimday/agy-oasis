import { useEffect, useId, useMemo, useState } from 'preact/hooks';
import { resolveEffectiveLocale, toZhTw } from '@agy-oasis/i18n/studio';
import {
  parseOpenTypeFeatures, resolveTypographyVars, TYPOGRAPHY_PRESETS, type SyntaxTokens, type TypographyPreset,
} from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioTransport } from '../transport.js';
import type { FontDiscoverySnapshot, ThemeParams } from '../types.js';

type ThemePatch = Parameters<StudioTransport['updateTheme']>[0];
const FEATURE_CHIPS = ['calt', 'liga', 'zero', 'ss01', 'ss02', 'dlig'] as const;

interface Props {
  theme: ThemeParams;
  syntax?: SyntaxTokens;
  specimenBg?: string;
  specimenFg?: string;
  language?: string;
  hostLang?: string;
  onChange: (patch: ThemePatch) => void;
  onStatus: (message: string) => void;
  t: TranslatorFn;
}

export function AtelierTypographyCard({ theme, syntax, specimenBg, specimenFg, language, hostLang, onChange, onStatus, t }: Props) {
  const api = useStudioApi();
  const listId = useId();
  const [discovery, setDiscovery] = useState<FontDiscoverySnapshot | null>(null);
  const [uiFontDraft, setUiFontDraft] = useState(theme.fontFamily ?? '');
  const [monoDraft, setMonoDraft] = useState(theme.monoFontFamily ?? '');
  const [italicDraft, setItalicDraft] = useState(theme.italicFontFamily ?? '');
  const [codeSizeDraft, setCodeSizeDraft] = useState(theme.codeFontSizePx ?? 0);
  const locale = resolveEffectiveLocale(language, hostLang);
  const isZh = locale === 'zh-CN' || locale === 'zh-TW';
  const L = (en: string, zh: string) => (isZh ? (locale === 'zh-TW' ? toZhTw(zh) : zh) : en);

  useEffect(() => { setUiFontDraft(theme.fontFamily ?? ''); }, [theme.fontFamily]);
  useEffect(() => { setMonoDraft(theme.monoFontFamily ?? ''); }, [theme.monoFontFamily]);
  useEffect(() => { setItalicDraft(theme.italicFontFamily ?? ''); }, [theme.italicFontFamily]);
  useEffect(() => { setCodeSizeDraft(theme.codeFontSizePx ?? 0); }, [theme.codeFontSizePx]);
  useEffect(() => {
    let alive = true;
    if (typeof api.discoverFonts === 'function') {
      void api.discoverFonts().then((res) => { if (alive && res) setDiscovery(res); }).catch(() => {});
    }
    return () => { alive = false; };
  }, [api]);

  const ligatures = theme.ligatures !== false;
  const italicComments = theme.italicComments !== false;
  const italicKeywords = Boolean(theme.italicKeywords);
  const fontThicken = Boolean(theme.fontThicken);
  const applyMonoToUi = Boolean(theme.applyMonoToUi);
  const features = theme.fontFeatures ?? 'calt, liga';
  const parsedFeatures = useMemo(() => parseOpenTypeFeatures(features, ligatures), [features, ligatures]);
  const previewVars = useMemo(() => resolveTypographyVars({
    monoFontFamily: monoDraft,
    italicFontFamily: italicDraft,
    codeFontSizePx: theme.codeFontSizePx,
    ligatures,
    fontFeatures: features,
    italicComments,
    italicKeywords,
    fontThicken,
    applyMonoToUi,
  }), [monoDraft, italicDraft, theme.codeFontSizePx, ligatures, features, italicComments, italicKeywords, fontThicken, applyMonoToUi]);

  const hostApplied = Boolean(theme.applyToHost || theme.applyTypographyToHost);
  const rec = discovery?.recommended ?? null;
  const installed = discovery?.installedCodingFonts ?? [];

  const applyPreset = (p: TypographyPreset) => {
    setMonoDraft(p.monoFontFamily);
    setItalicDraft(p.italicFontFamily);
    if (p.id === 'native') { setUiFontDraft(''); setCodeSizeDraft(0); }
    onChange({
      monoFontFamily: p.monoFontFamily,
      italicFontFamily: p.italicFontFamily,
      fontFeatures: p.fontFeatures,
      ligatures: p.ligatures,
      italicComments: p.italicComments,
      italicKeywords: p.italicKeywords,
      fontThicken: p.fontThicken,
      ...(p.id !== 'native'
        ? { applyTypographyToHost: true }
        : { fontFamily: '', codeFontSizePx: 0, applyMonoToUi: false, applyTypographyToHost: false }),
    });
  };

  const importGhosttyNvim = () => {
    if (!rec) return;
    setMonoDraft(rec.monoFontFamily);
    setItalicDraft(rec.italicFontFamily);
    onChange({
      monoFontFamily: rec.monoFontFamily,
      italicFontFamily: rec.italicFontFamily,
      fontFeatures: rec.fontFeatures,
      ligatures: rec.ligatures,
      italicComments: rec.italicComments,
      italicKeywords: rec.italicKeywords,
      fontThicken: rec.fontThicken,
      applyTypographyToHost: true,
    });
    onStatus(L(
      `Imported ${rec.source.toUpperCase()} typography (${rec.monoFontFamily})`,
      `已导入 ${rec.source.toUpperCase()} 字体与连笔方案（${rec.monoFontFamily}）`,
    ));
  };

  const toggleFeatureChip = (tag: string) => {
    const next = new Set(parsedFeatures.tags);
    if (next.has(tag)) next.delete(tag);
    else next.add(tag);
    const nextStr = Array.from(next).join(', ');
    const nextLig = next.has('calt') || next.has('liga') || next.has('dlig');
    onChange({ fontFeatures: nextStr, ligatures: nextLig });
  };

  const commitFonts = () => {
    if (uiFontDraft !== (theme.fontFamily ?? '') || monoDraft !== (theme.monoFontFamily ?? '') || italicDraft !== (theme.italicFontFamily ?? '')) {
      onChange({ fontFamily: uiFontDraft.trim(), monoFontFamily: monoDraft.trim(), italicFontFamily: italicDraft.trim() });
    }
  };

  const activePresetId = TYPOGRAPHY_PRESETS.find(
    (p) => p.monoFontFamily === (theme.monoFontFamily ?? '') && p.italicFontFamily === (theme.italicFontFamily ?? ''),
  )?.id;

  return (
    <section class="oasis-card oasis-typo-card">
      <div class="oasis-card-head">
        <h3>{L('Typography & Ligatures · Ghostty / Neovim', '字体与连笔 · Ghostty / Neovim')}</h3>
        <label class="oasis-switch" title={L('Apply coding fonts & ligatures to Antigravity App even without replacing host colors', '将代码字体、连笔与斜体注释应用到 Antigravity App（可独立于配色开关）')}>
          <input type="checkbox" checked={hostApplied} disabled={Boolean(theme.applyToHost)}
            aria-label={L('Apply fonts to Antigravity', '将字体应用到 Antigravity')}
            onChange={(e) => onChange({ applyTypographyToHost: e.currentTarget.checked })} />
          <span class="oasis-switch-track" aria-hidden="true" />
          <span>{theme.applyToHost ? L('Active with Host Theme', '随宿主主题生效') : L('Apply to Antigravity', '应用到 Antigravity')}</span>
        </label>
      </div>

      {rec && (
        <div class="oasis-typo-banner">
          <div class="oasis-col" style={{ gap: '2px', flex: '1 1 200px' }}>
            <strong>{L(`Detected ${rec.source.toUpperCase()} setup`, `检测到本机 ${rec.source.toUpperCase()} 字体配置`)}</strong>
            <span class="oasis-muted oasis-mono" style={{ fontSize: '11px' }}>
              {rec.monoFontFamily}{rec.italicFontFamily && rec.italicFontFamily !== rec.monoFontFamily ? ` + ${rec.italicFontFamily} (italic)` : ''} · {rec.fontFeatures}
            </span>
          </div>
          <button type="button" class="oasis-btn sm primary" onClick={importGhosttyNvim}>
            {L('Import Ghostty / Nvim', '一键导入 Ghostty / Nvim')}
          </button>
        </div>
      )}

      <div class="oasis-typo-presets" role="group" aria-label={L('Typography presets', '字体预设')}>
        {TYPOGRAPHY_PRESETS.map((p) => (
          <button key={p.id} type="button" class="oasis-btn sm" data-active={String(activePresetId === p.id)}
            aria-pressed={activePresetId === p.id} title={p.description} onClick={() => applyPreset(p)}>
            {isZh ? (locale === 'zh-TW' ? toZhTw(p.zhName) : p.zhName) : p.name}
          </button>
        ))}
      </div>

      <div class="oasis-typo-fields">
        <label class="oasis-col">
          <span class="oasis-field-label">{L('UI Sans Font Stack', '界面正文字体栈')}</span>
          <input type="text" class="oasis-input" value={uiFontDraft}
            placeholder="Inter, SF Pro Text, PingFang SC"
            onInput={(e) => setUiFontDraft(e.currentTarget.value)} onBlur={commitFonts}
            onKeyDown={(e) => { if (e.key === 'Enter') commitFonts(); }} />
        </label>
        <label class="oasis-col">
          <span class="oasis-field-label">{L('Code Monospace Stack', '代码等宽字体栈')}</span>
          <input type="text" class="oasis-input oasis-mono" list={listId} value={monoDraft}
            placeholder="FiraCode Nerd Font Mono, Maple Mono NF CN"
            onInput={(e) => setMonoDraft(e.currentTarget.value)} onBlur={commitFonts}
            onKeyDown={(e) => { if (e.key === 'Enter') commitFonts(); }} />
        </label>
        <label class="oasis-col">
          <span class="oasis-field-label">{L('Cursive font (status / comments)', '连笔字体（状态 / 注释）')}</span>
          <input type="text" class="oasis-input oasis-mono" list={listId} value={italicDraft}
            placeholder="Maple Mono NF CN"
            onInput={(e) => setItalicDraft(e.currentTarget.value)} onBlur={commitFonts}
            onKeyDown={(e) => { if (e.key === 'Enter') commitFonts(); }} />
        </label>
        <label class="oasis-slider" style={{ alignSelf: 'end', minHeight: '32px' }}>
          <span class="oasis-field-label" style={{ margin: 0 }}>{L('Code Size', '代码字号')}</span>
          <input type="range" min={9} max={24} step={1} value={codeSizeDraft >= 10 ? codeSizeDraft : 9}
            onInput={(e) => { const v = Number(e.currentTarget.value); setCodeSizeDraft(v <= 9 ? 0 : v); }}
            onChange={(e) => { const v = Number(e.currentTarget.value); const px = v <= 9 ? 0 : v; setCodeSizeDraft(px); onChange({ codeFontSizePx: px }); }} />
          <span class="oasis-mono">{codeSizeDraft >= 10 ? `${codeSizeDraft}px` : L('Auto', '自动')}</span>
        </label>
        <datalist id={listId}>
          {installed.map((f) => <option key={f} value={f} />)}
        </datalist>
      </div>

      <div class="oasis-typo-toggles">
        <label class="oasis-switch"><input type="checkbox" checked={ligatures} onChange={(e) => onChange({ ligatures: e.currentTarget.checked })} /><span class="oasis-switch-track" aria-hidden="true" /><span>{L('Ligatures', '编程连笔')}</span></label>
        <label class="oasis-switch" title={L('Use the coding font throughout the interface. Off keeps the native text font.', '将等宽字体用于整个界面。关闭时保留正文原有字体。')}>
          <input type="checkbox" checked={applyMonoToUi} onChange={(e) => onChange({ applyMonoToUi: e.currentTarget.checked, ...(e.currentTarget.checked ? { applyTypographyToHost: true } : {}) })} />
          <span class="oasis-switch-track" aria-hidden="true" /><span>{L('Full UI Monospace', '全局等宽界面')}</span>
        </label>
        <label class="oasis-switch" title={L('Accent agent activity labels, tool verbs, active step, Overview status and code comments. Prose, filenames and code stay upright.', '点缀 Agent 工作轨迹、思考状态、工具动作、当前步骤、概览状态与代码注释；正文、文件名与代码保持直立。')}>
          <input type="checkbox" checked={italicComments} onChange={(e) => onChange({ italicComments: e.currentTarget.checked })} />
          <span class="oasis-switch-track" aria-hidden="true" /><span>{L('Cursive Status & Comments', '状态与注释连笔')}</span>
        </label>
        <label class="oasis-switch"><input type="checkbox" checked={italicKeywords} onChange={(e) => onChange({ italicKeywords: e.currentTarget.checked })} /><span class="oasis-switch-track" aria-hidden="true" /><span>{L('Italic Keywords', '斜体关键字')}</span></label>
        <label class="oasis-switch"><input type="checkbox" checked={fontThicken} onChange={(e) => onChange({ fontThicken: e.currentTarget.checked })} /><span class="oasis-switch-track" aria-hidden="true" /><span>{L('Optical Thicken', 'Retina 光学加粗')}</span></label>
      </div>

      <div class="oasis-typo-chips" role="group" aria-label="OpenType features">
        <span class="oasis-muted" style={{ fontSize: '11px' }}>OpenType</span>
        {FEATURE_CHIPS.map((tag) => {
          const on = parsedFeatures.tags.includes(tag);
          return (
            <button key={tag} type="button" class="oasis-pill" data-active={String(on)} aria-pressed={on} onClick={() => toggleFeatureChip(tag)}>
              {tag}
            </button>
          );
        })}
        <button type="button" class="oasis-btn sm ghost" style={{ marginLeft: 'auto' }} onClick={() => applyPreset(TYPOGRAPHY_PRESETS[0]!)}>
          {t('oasis.theme.resetPreset')}
        </button>
      </div>

      <pre class="oasis-typo-specimen" style={{
        fontFamily: previewVars['--oasis-mono'],
        fontFeatureSettings: previewVars['--oasis-code-features'],
        fontVariantLigatures: previewVars['--oasis-code-ligatures'],
        letterSpacing: '0px',
        ...(codeSizeDraft >= 10 ? { fontSize: `${codeSizeDraft}px` } : {}),
        ...(specimenBg ? { background: specimenBg } : {}),
        ...(specimenFg ? { color: specimenFg } : {}),
        ...(fontThicken ? { WebkitFontSmoothing: 'subpixel-antialiased' } : {}),
        ...(syntax ? {
          '--oasis-syn-comment': syntax.comment, '--oasis-syn-keyword': syntax.keyword,
          '--oasis-syn-fn': syntax.fn, '--oasis-syn-string': syntax.string, '--oasis-syn-number': syntax.number,
        } : {}),
      }}>
        <span class="oasis-typo-cm" style={italicComments ? { fontFamily: previewVars['--oasis-font-italic'], fontStyle: 'italic' } : undefined}>
          {'// Ghostty calt/liga + Neovim cursive italics — >= === => !== -> &&\n'}
        </span>
        <span class="oasis-typo-kw" style={italicKeywords ? { fontFamily: previewVars['--oasis-font-italic'], fontStyle: 'italic' } : undefined}>const </span>
        <span class="oasis-typo-fn">oasis</span>
        {' = (major >= '}
        <span class="oasis-typo-num">22</span>
        {' && mode !== '}
        <span class="oasis-typo-str">{"'zen'"}</span>
        {') => flow === '}
        <span class="oasis-typo-num">0x00</span>
        {' -> '}
        <span class="oasis-typo-str">{"'✦'"}</span>
        {';'}
      </pre>
    </section>
  );
}
