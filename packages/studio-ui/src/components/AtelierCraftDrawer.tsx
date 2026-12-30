import { useId, useState } from 'preact/hooks';
import {
  AMBIENT_WASHES, COMPOSER_FOCUS_STYLES, GLASS_MATERIALS, PROSE_ACCENTS, SURFACE_STYLES, SYNTAX_STYLES,
  type AmbientWash, type ComposerFocusStyle, type GlassMaterial, type ProseAccent, type SurfaceStyle, type SyntaxStyle, type ThemePresetId,
} from '@agy-oasis/protocol/browser';
import {
  clamp, exportThemeConfig, isThemePresetId, resolveSurfaceStyle,
  type GeneratedThemeTokens, type ThemeExportFormat,
} from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import type { ThemeParams } from '../types.js';
import type { Palette } from './AppearanceSession.js';

interface Props {
  theme: ThemeParams;
  tokens?: GeneratedThemeTokens;
  applying: boolean;
  onUpdate: (patch: Partial<Palette> & { editorialHeadings?: boolean }, action: 'tune' | 'choose') => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

const SURFACE_KEYS: Record<SurfaceStyle, 'oasis.theme.surfaceLayered' | 'oasis.theme.surfaceHairline' | 'oasis.theme.surfaceFramed' | 'oasis.theme.surfaceFlat'> = {
  layered: 'oasis.theme.surfaceLayered',
  hairline: 'oasis.theme.surfaceHairline',
  framed: 'oasis.theme.surfaceFramed',
  flat: 'oasis.theme.surfaceFlat',
};
const GLASS_KEYS: Record<GlassMaterial, 'oasis.theme.glassOpaque' | 'oasis.theme.glassSubtle' | 'oasis.theme.glassLiquid'> = {
  opaque: 'oasis.theme.glassOpaque',
  subtle: 'oasis.theme.glassSubtle',
  liquid: 'oasis.theme.glassLiquid',
};
const WASH_KEYS: Record<AmbientWash, 'oasis.theme.washOff' | 'oasis.theme.washSubtle' | 'oasis.theme.washLuminous'> = {
  off: 'oasis.theme.washOff',
  subtle: 'oasis.theme.washSubtle',
  luminous: 'oasis.theme.washLuminous',
};
const SYN_KEYS: Record<SyntaxStyle, 'oasis.theme.syntaxPreset' | 'oasis.theme.syntaxCalm' | 'oasis.theme.syntaxMono'> = {
  preset: 'oasis.theme.syntaxPreset',
  calm: 'oasis.theme.syntaxCalm',
  mono: 'oasis.theme.syntaxMono',
};
const FOCUS_KEYS: Record<ComposerFocusStyle, 'oasis.theme.focusAuto' | 'oasis.theme.focusRing' | 'oasis.theme.focusLine' | 'oasis.theme.focusNone'> = {
  auto: 'oasis.theme.focusAuto',
  ring: 'oasis.theme.focusRing',
  line: 'oasis.theme.focusLine',
  none: 'oasis.theme.focusNone',
};
const PROSE_KEYS: Record<ProseAccent, 'oasis.theme.proseMinimal' | 'oasis.theme.proseBalanced' | 'oasis.theme.proseEditorial'> = {
  minimal: 'oasis.theme.proseMinimal',
  balanced: 'oasis.theme.proseBalanced',
  editorial: 'oasis.theme.proseEditorial',
};

export function encodeThemeShareCode(theme: ThemeParams): string {
  const payload = {
    v: 1, p: theme.preset, m: theme.mode ?? 'auto', h: theme.hue, c: theme.chroma, l: theme.lightness,
    k: theme.contrast, w: theme.warmth ?? 0, sc: theme.surfaceChroma ?? 0.0045, r: theme.radiusScale ?? 1,
    s: resolveSurfaceStyle(theme.surfaceStyle, theme.flatBorderless, theme.preset),
    g: theme.glassMaterial ?? 'liquid', a: theme.ambientWash ?? 'subtle', y: theme.syntaxStyle ?? 'preset',
    f: theme.composerFocusStyle ?? 'auto', pa: theme.proseAccent ?? 'balanced',
    ...(theme.surfaceGrain ? { sg: 1 } : {}), ...(theme.editorialHeadings ? { eh: 1 } : {}),
    ...(theme.circadianWarmth ? { cw: 1 } : {}), ...(theme.userBubbleTint === false ? { bt: 0 } : {}),
    ...(theme.compactLayout ? { cl: 1 } : {}),
  };
  const b64 = typeof btoa === 'function' ? btoa(JSON.stringify(payload)) : Buffer.from(JSON.stringify(payload)).toString('base64');
  return 'oasis1:' + b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeThemeShareCode(raw: string): (Partial<Palette> & { editorialHeadings?: boolean }) | null {
  const s = raw.trim();
  if (!s.startsWith('oasis1:') || s.length > 512) return null;
  try {
    const b64 = s.slice(7).replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('utf8');
    const d = JSON.parse(json) as Record<string, unknown>;
    if (d.v !== 1 || typeof d.p !== 'string' || !isThemePresetId(d.p)) return null;
    const out: Partial<Palette> & { editorialHeadings?: boolean } = { preset: d.p as ThemePresetId };
    if (d.m === 'auto' || d.m === 'light' || d.m === 'dark') out.mode = d.m;
    if (typeof d.h === 'number' && Number.isFinite(d.h)) out.hue = Math.round(clamp(d.h, 0, 360));
    if (typeof d.c === 'number' && Number.isFinite(d.c)) out.chroma = Number(clamp(d.c, 0.04, 0.24).toFixed(3));
    if (typeof d.l === 'number' && Number.isFinite(d.l)) out.lightness = Number(clamp(d.l, 0.13, 0.986).toFixed(3));
    if (typeof d.k === 'number' && Number.isFinite(d.k)) out.contrast = Number(clamp(d.k, 0.8, 1.4).toFixed(2));
    if (typeof d.w === 'number' && Number.isFinite(d.w)) out.warmth = Number(clamp(d.w, -1, 1).toFixed(2));
    if (typeof d.sc === 'number' && Number.isFinite(d.sc)) out.surfaceChroma = Number(clamp(d.sc, 0, 0.06).toFixed(4));
    if (typeof d.r === 'number' && Number.isFinite(d.r)) out.radiusScale = Number(clamp(d.r, 0.5, 1.5).toFixed(2));
    if (typeof d.s === 'string' && (SURFACE_STYLES as readonly string[]).includes(d.s)) {
      out.surfaceStyle = d.s as SurfaceStyle;
      out.flatBorderless = d.s === 'flat';
    }
    if (typeof d.g === 'string' && (GLASS_MATERIALS as readonly string[]).includes(d.g)) out.glassMaterial = d.g as GlassMaterial;
    if (typeof d.a === 'string' && (AMBIENT_WASHES as readonly string[]).includes(d.a)) out.ambientWash = d.a as AmbientWash;
    if (typeof d.y === 'string' && (SYNTAX_STYLES as readonly string[]).includes(d.y)) out.syntaxStyle = d.y as SyntaxStyle;
    if (typeof d.f === 'string' && (COMPOSER_FOCUS_STYLES as readonly string[]).includes(d.f)) out.composerFocusStyle = d.f as ComposerFocusStyle;
    if (typeof d.pa === 'string' && (PROSE_ACCENTS as readonly string[]).includes(d.pa)) out.proseAccent = d.pa as ProseAccent;
    if (d.sg === 1 || d.sg === true) out.surfaceGrain = true;
    else if (d.sg === 0 || d.sg === false) out.surfaceGrain = false;
    if (d.eh === 1 || d.eh === true) out.editorialHeadings = true;
    else if (d.eh === 0 || d.eh === false) out.editorialHeadings = false;
    if (d.cw === 1 || d.cw === true) out.circadianWarmth = true;
    else if (d.cw === 0 || d.cw === false) out.circadianWarmth = false;
    if (d.bt === 1 || d.bt === true) out.userBubbleTint = true;
    else if (d.bt === 0 || d.bt === false) out.userBubbleTint = false;
    if (d.cl === 1 || d.cl === true) out.compactLayout = true;
    else if (d.cl === 0 || d.cl === false) out.compactLayout = false;
    return out;
  } catch {
    return null;
  }
}

export function AtelierCraftDrawer({ theme, tokens, applying, onUpdate, onStatus, t }: Props) {
  const [open, setOpen] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const bodyId = useId();
  const curSurface = resolveSurfaceStyle(theme.surfaceStyle, theme.flatBorderless, theme.preset);
  const curMode = theme.mode ?? 'auto';
  const curGlass: GlassMaterial = theme.glassMaterial ?? 'liquid';
  const curWash: AmbientWash = theme.ambientWash ?? 'subtle';
  const curSyn: SyntaxStyle = theme.syntaxStyle ?? 'preset';
  const curFocus: ComposerFocusStyle = theme.composerFocusStyle ?? 'auto';
  const curProse: ProseAccent = theme.proseAccent ?? 'balanced';
  const warmth = theme.warmth ?? 0;
  const surfChroma = theme.surfaceChroma ?? 0.0045;
  const radius = theme.radiusScale ?? 1.0;

  const copyCode = () => {
    const code = encodeThemeShareCode(theme);
    setImportDraft(code);
    try { void navigator.clipboard?.writeText?.(code); } catch {}
    onStatus(t('oasis.theme.copiedCode'));
  };
  const applyCode = () => {
    const parsed = decodeThemeShareCode(importDraft);
    if (!parsed) { onStatus(t('oasis.theme.invalidCode')); return; }
    onUpdate(parsed, 'choose');
    onStatus(t('oasis.theme.importedCode'));
  };
  const copyExport = (fmt: ThemeExportFormat, label: string) => {
    if (!tokens) return;
    const text = exportThemeConfig(tokens, {
      id: theme.preset, name: t(`oasis.theme.${theme.preset}`),
      monoFontFamily: theme.monoFontFamily, ligatures: theme.ligatures,
    }, fmt);
    try { void navigator.clipboard?.writeText?.(text); } catch {}
    onStatus(t('oasis.theme.exportCopied', undefined, { format: label }));
  };

  return (
    <div class="oasis-craft-drawer" data-open={String(open)}>
      <button type="button" class="oasis-craft-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}>
        <span>{t('oasis.theme.craftDrawer')}</span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && <div id={bodyId} class="oasis-craft-body">
        <div class="oasis-craft-row">
          <span>{t('oasis.theme.polarity')}</span>
          <div class="oasis-seg" role="group" aria-label={t('oasis.theme.polarity')}>
            {(['auto', 'light', 'dark'] as const).map((m) => (
              <button key={m} type="button" disabled={applying} data-active={String(curMode === m)} aria-pressed={curMode === m}
                onClick={() => onUpdate({ mode: m }, 'choose')}>
                {t(m === 'auto' ? 'oasis.power.auto' : m === 'light' ? 'oasis.theme.filterLight' : 'oasis.theme.filterDark')}
              </button>
            ))}
          </div>
        </div>
        <div class="oasis-craft-row">
          <span>{t('oasis.theme.surfaceStyle')}</span>
          <div class="oasis-seg" role="group" aria-label={t('oasis.theme.surfaceStyle')}>
            {SURFACE_STYLES.map((st) => (
              <button key={st} type="button" disabled={applying} data-active={String(curSurface === st)} aria-pressed={curSurface === st}
                onClick={() => onUpdate({ surfaceStyle: st, flatBorderless: st === 'flat' }, 'choose')}>
                {t(SURFACE_KEYS[st])}
              </button>
            ))}
          </div>
        </div>
        <div class="oasis-craft-row">
          <span>{t('oasis.theme.composerFocus')}</span>
          <div class="oasis-seg" role="group" aria-label={t('oasis.theme.composerFocus')}>
            {COMPOSER_FOCUS_STYLES.map((f) => (
              <button key={f} type="button" disabled={applying} data-active={String(curFocus === f)} aria-pressed={curFocus === f}
                onClick={() => onUpdate({ composerFocusStyle: f }, 'choose')}>
                {t(FOCUS_KEYS[f])}
              </button>
            ))}
          </div>
        </div>
        <div class="oasis-craft-row">
          <span>{t('oasis.theme.glassMaterial')}</span>
          <div class="oasis-seg" role="group" aria-label={t('oasis.theme.glassMaterial')}>
            {GLASS_MATERIALS.map((g) => (
              <button key={g} type="button" disabled={applying} data-active={String(curGlass === g)} aria-pressed={curGlass === g}
                onClick={() => onUpdate({ glassMaterial: g }, 'choose')}>
                {t(GLASS_KEYS[g])}
              </button>
            ))}
          </div>
        </div>
        <div class="oasis-craft-row">
          <span>{t('oasis.theme.ambientWash')}</span>
          <div class="oasis-seg" role="group" aria-label={t('oasis.theme.ambientWash')}>
            {AMBIENT_WASHES.map((w) => (
              <button key={w} type="button" disabled={applying} data-active={String(curWash === w)} aria-pressed={curWash === w}
                onClick={() => onUpdate({ ambientWash: w }, 'choose')}>
                {t(WASH_KEYS[w])}
              </button>
            ))}
          </div>
        </div>
        <div class="oasis-craft-row">
          <span>{t('oasis.theme.syntaxStyle')}</span>
          <div class="oasis-seg" role="group" aria-label={t('oasis.theme.syntaxStyle')}>
            {SYNTAX_STYLES.map((y) => (
              <button key={y} type="button" disabled={applying} data-active={String(curSyn === y)} aria-pressed={curSyn === y}
                onClick={() => onUpdate({ syntaxStyle: y }, 'choose')}>
                {t(SYN_KEYS[y])}
              </button>
            ))}
          </div>
        </div>
        <div class="oasis-craft-row">
          <span>{t('oasis.theme.proseAccent')}</span>
          <div class="oasis-seg" role="group" aria-label={t('oasis.theme.proseAccent')}>
            {PROSE_ACCENTS.map((pa) => (
              <button key={pa} type="button" disabled={applying} data-active={String(curProse === pa)} aria-pressed={curProse === pa}
                onClick={() => onUpdate({ proseAccent: pa }, 'choose')}>
                {t(PROSE_KEYS[pa])}
              </button>
            ))}
          </div>
        </div>
        <div class="oasis-grid-2x2 oasis-theme-sliders">
          <label class="oasis-slider">
            <span>{t('oasis.theme.warmth')}</span>
            <input type="range" min={-1} max={1} step={0.05} value={warmth} disabled={applying}
              aria-valuetext={warmth >= 0 ? `+${warmth.toFixed(2)}` : warmth.toFixed(2)}
              onInput={(e) => onUpdate({ warmth: Number(e.currentTarget.value) }, 'tune')}
              onChange={(e) => onUpdate({ warmth: Number(e.currentTarget.value) }, 'choose')} />
            <span class="oasis-mono">{warmth >= 0 ? `+${warmth.toFixed(2)}` : warmth.toFixed(2)}</span>
          </label>
          <label class="oasis-slider">
            <span>{t('oasis.theme.surfaceChroma')}</span>
            <input type="range" min={0} max={0.06} step={0.001} value={surfChroma} disabled={applying}
              aria-valuetext={surfChroma.toFixed(3)}
              onInput={(e) => onUpdate({ surfaceChroma: Number(e.currentTarget.value) }, 'tune')}
              onChange={(e) => onUpdate({ surfaceChroma: Number(e.currentTarget.value) }, 'choose')} />
            <span class="oasis-mono">{surfChroma.toFixed(3)}</span>
          </label>
          <label class="oasis-slider">
            <span>{t('oasis.theme.radiusScale')}</span>
            <input type="range" min={0.5} max={1.5} step={0.05} value={radius} disabled={applying}
              aria-valuetext={`${radius.toFixed(2)}×`}
              onInput={(e) => onUpdate({ radiusScale: Number(e.currentTarget.value) }, 'tune')}
              onChange={(e) => onUpdate({ radiusScale: Number(e.currentTarget.value) }, 'choose')} />
            <span class="oasis-mono">{radius.toFixed(2)}×</span>
          </label>
        </div>
        <div class="oasis-row" style={{ gap: '12px', flexWrap: 'wrap' }}>
          <label class="oasis-switch">
            <input type="checkbox" role="switch" disabled={applying} checked={Boolean(theme.surfaceGrain)}
              onChange={(e) => onUpdate({ surfaceGrain: e.currentTarget.checked }, 'choose')} />
            <span class="oasis-switch-track" aria-hidden="true" /><span>{t('oasis.theme.surfaceGrain')}</span>
          </label>
          <label class="oasis-switch">
            <input type="checkbox" role="switch" disabled={applying} checked={Boolean(theme.circadianWarmth)}
              onChange={(e) => onUpdate({ circadianWarmth: e.currentTarget.checked }, 'choose')} />
            <span class="oasis-switch-track" aria-hidden="true" /><span>{t('oasis.theme.circadian')}</span>
          </label>
          <label class="oasis-switch">
            <input type="checkbox" role="switch" disabled={applying} checked={theme.userBubbleTint !== false}
              onChange={(e) => onUpdate({ userBubbleTint: e.currentTarget.checked }, 'choose')} />
            <span class="oasis-switch-track" aria-hidden="true" /><span>{t('oasis.theme.userBubbleTint')}</span>
          </label>
          <label class="oasis-switch">
            <input type="checkbox" role="switch" disabled={applying} checked={Boolean(theme.compactLayout)}
              onChange={(e) => onUpdate({ compactLayout: e.currentTarget.checked }, 'choose')} />
            <span class="oasis-switch-track" aria-hidden="true" /><span>{t('oasis.theme.compact')}</span>
          </label>
        </div>
        <div class="oasis-craft-share">
          <input type="text" class="oasis-input oasis-mono" value={importDraft} placeholder="oasis1:…"
            aria-label={t('oasis.theme.importCode')} onInput={(e) => setImportDraft(e.currentTarget.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') applyCode(); }} />
          <button type="button" class="oasis-btn sm" disabled={applying} onClick={copyCode}>{t('oasis.theme.shareCode')}</button>
          <button type="button" class="oasis-btn sm primary" disabled={applying || !importDraft.trim()} onClick={applyCode}>{t('oasis.theme.importCode')}</button>
        </div>
        {tokens && (
          <div class="oasis-craft-row">
            <span>{t('oasis.theme.exportTitle')}</span>
            <div class="oasis-row" style={{ gap: '6px' }}>
              <button type="button" class="oasis-btn sm" onClick={() => copyExport('ghostty', 'Ghostty')}>Ghostty</button>
              <button type="button" class="oasis-btn sm" onClick={() => copyExport('vscode', 'VS Code')}>VS Code</button>
              <button type="button" class="oasis-btn sm" onClick={() => copyExport('css', 'CSS')}>CSS Vars</button>
            </div>
          </div>
        )}
      </div>}
    </div>
  );
}
