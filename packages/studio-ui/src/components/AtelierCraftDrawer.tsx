import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  AMBIENT_WASHES, COMPOSER_FOCUS_STYLES, GLASS_MATERIALS, PROSE_ACCENTS, SURFACE_STYLES, SYNTAX_STYLES, USER_BUBBLE_STYLES,
  normalizeUserBubbleStyle,
  type AmbientWash, type ComposerFocusStyle, type GlassMaterial, type ProseAccent, type SurfaceStyle, type SyntaxStyle, type UserBubbleStyle,
} from '@agy-oasis/protocol/browser';
import {
  exportThemeConfig, resolveSurfaceStyle,
  type GeneratedThemeTokens, type ThemeExportFormat,
} from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget } from '../studio-context.js';
import type { ThemeParams } from '../types.js';
import { useRangeCommit } from './AppearanceSession.js';
import { copyStudioText } from '../clipboard.js';
import { decodeThemeShareCode, encodeThemeShareCode, type Palette } from './theme-palette.js';
export { decodeThemeShareCode, encodeThemeShareCode } from './theme-palette.js';

interface Props {
  theme: ThemeParams;
  values: Pick<ThemeParams, 'warmth' | 'surfaceChroma'>;
  tokens?: GeneratedThemeTokens;
  applying: boolean;
  onCommit: () => void;
  onUpdate: (patch: Partial<Palette>, action: 'tune' | 'choose' | 'import') => void;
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
const BUBBLE_KEYS: Record<UserBubbleStyle, 'oasis.theme.bubbleEditorial' | 'oasis.theme.bubbleRail' | 'oasis.theme.bubblePlinth' | 'oasis.theme.bubbleEtched' | 'oasis.theme.bubblePlain'> = {
  editorial: 'oasis.theme.bubbleEditorial',
  rail: 'oasis.theme.bubbleRail',
  plinth: 'oasis.theme.bubblePlinth',
  etched: 'oasis.theme.bubbleEtched',
  plain: 'oasis.theme.bubblePlain',
};

export function AtelierCraftDrawer({ theme, values, tokens, applying, onCommit, onUpdate, onStatus, t }: Props) {
  const [open, setOpen] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [manualCopy, setManualCopy] = useState('');
  const bodyId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const pendingReveal = useRef<'drawer' | 'bubble' | null>(null);
  const [revealTick, setRevealTick] = useState(0);
  useSearchTarget('oasis.theme.craftDrawer', () => {
    pendingReveal.current = 'drawer';
    setOpen(true);
    setRevealTick((n) => n + 1);
  });
  useSearchTarget('oasis.theme.userBubbleStyle', () => {
    pendingReveal.current = 'bubble';
    setOpen(true);
    setRevealTick((n) => n + 1);
  });
  useLayoutEffect(() => {
    if (!open || !pendingReveal.current) return;
    const which = pendingReveal.current;
    pendingReveal.current = null;
    if (which === 'bubble') {
      bubbleRef.current?.scrollIntoView?.({ block: 'center' });
      (bubbleRef.current?.querySelector('button[aria-pressed="true"]') as HTMLElement | null)?.focus?.({ preventScroll: true });
    } else {
      drawerRef.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [open, revealTick]);
  const range = useRangeCommit(onCommit, open);
  const curSurface = resolveSurfaceStyle(theme.surfaceStyle, theme.flatBorderless, theme.preset);
  const curMode = theme.mode ?? 'auto';
  const curGlass: GlassMaterial = theme.glassMaterial ?? 'liquid';
  const curWash: AmbientWash = theme.ambientWash ?? 'subtle';
  const curSyn: SyntaxStyle = theme.syntaxStyle ?? 'preset';
  const curFocus: ComposerFocusStyle = theme.composerFocusStyle ?? 'auto';
  const curProse: ProseAccent = theme.proseAccent ?? 'balanced';
  const curBubble: UserBubbleStyle = normalizeUserBubbleStyle(theme.userBubbleStyle) ?? 'editorial';
  const warmth = values.warmth ?? 0;
  const surfChroma = values.surfaceChroma ?? 0.0045;
  const radius = theme.radiusScale ?? 1.0;

  const copy = async (text: string, success: string, exportFile = false) => {
    const copied = await copyStudioText(text);
    setManualCopy(!copied && exportFile ? text : '');
    onStatus(copied ? success : t('oasis.studio.copyFailed'));
  };
  const copyCode = () => {
    const code = encodeThemeShareCode(theme);
    setImportDraft(code);
    return copy(code, t('oasis.theme.copiedCode'));
  };
  const applyCode = () => {
    if (applying) return;
    const parsed = decodeThemeShareCode(importDraft);
    if (!parsed) { onStatus(t('oasis.theme.invalidCode')); return; }
    onUpdate(parsed, 'import');
  };
  const copyExport = (fmt: ThemeExportFormat, label: string) => {
    if (!tokens) return;
    const text = exportThemeConfig(tokens, {
      id: theme.preset, name: t(`oasis.theme.${theme.preset}`),
      monoFontFamily: theme.monoFontFamily, ligatures: theme.ligatures,
    }, fmt);
    return copy(text, t('oasis.theme.exportCopied', undefined, { format: label }), true);
  };

  type Label = Parameters<TranslatorFn>[0];
  const segment = <K extends string>(title: Label, options: readonly K[], selected: K, keys: Record<K, Label>,
    patch: (option: K) => Partial<Palette>, rowRef?: { current: HTMLDivElement | null }) => (
    <div class="oasis-craft-row" ref={rowRef}>
      <span>{t(title)}</span>
      <div class="oasis-seg" role="group" aria-label={t(title)}>
        {options.map(v => (
          <button key={v} type="button" disabled={applying} data-active={String(selected === v)} aria-pressed={selected === v}
            onClick={() => onUpdate(patch(v), 'choose')}>{t(keys[v])}</button>
        ))}
      </div>
    </div>
  );
  return (
    <div class="oasis-craft-drawer" ref={drawerRef} data-open={String(open)}>
      <button type="button" class="oasis-craft-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}>
        <span>{t('oasis.theme.craftDrawer')}</span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && <div id={bodyId} class="oasis-craft-body">
        {segment('oasis.theme.polarity', ['auto', 'light', 'dark'] as const, curMode,
          { auto: 'oasis.power.auto', light: 'oasis.theme.filterLight', dark: 'oasis.theme.filterDark' }, mode => ({ mode }))}
        {segment('oasis.theme.surfaceStyle', SURFACE_STYLES, curSurface, SURFACE_KEYS,
          surfaceStyle => ({ surfaceStyle, flatBorderless: surfaceStyle === 'flat' }))}
        {segment('oasis.theme.composerFocus', COMPOSER_FOCUS_STYLES, curFocus, FOCUS_KEYS, composerFocusStyle => ({ composerFocusStyle }))}
        {segment('oasis.theme.glassMaterial', GLASS_MATERIALS, curGlass, GLASS_KEYS, glassMaterial => ({ glassMaterial }))}
        <div style={{ borderTop: '1px solid var(--oasis-b1)', margin: '2px 0' }} aria-hidden="true" />
        {segment('oasis.theme.ambientWash', AMBIENT_WASHES, curWash, WASH_KEYS, ambientWash => ({ ambientWash }))}
        {segment('oasis.theme.syntaxStyle', SYNTAX_STYLES, curSyn, SYN_KEYS, syntaxStyle => ({ syntaxStyle }))}
        {segment('oasis.theme.proseAccent', PROSE_ACCENTS, curProse, PROSE_KEYS, proseAccent => ({ proseAccent }))}
        {segment('oasis.theme.userBubbleStyle', USER_BUBBLE_STYLES, curBubble, BUBBLE_KEYS, userBubbleStyle => ({ userBubbleStyle }), bubbleRef)}
        <div class="oasis-grid-2x2 oasis-theme-sliders">
          <label class="oasis-slider">
            <span>{t('oasis.theme.warmth')}</span>
            <input type="range" min={-1} max={1} step={0.05} value={warmth} disabled={applying}
              aria-valuetext={warmth >= 0 ? `+${warmth.toFixed(2)}` : warmth.toFixed(2)}
              onInput={(e) => onUpdate({ warmth: Number(e.currentTarget.value) }, 'tune')}
              {...range(0)} />
            <span class="oasis-mono">{warmth >= 0 ? `+${warmth.toFixed(2)}` : warmth.toFixed(2)}</span>
          </label>
          <label class="oasis-slider">
            <span>{t('oasis.theme.surfaceChroma')}</span>
            <input type="range" min={0} max={0.06} step={0.001} value={surfChroma} disabled={applying}
              aria-valuetext={surfChroma.toFixed(3)}
              onInput={(e) => onUpdate({ surfaceChroma: Number(e.currentTarget.value) }, 'tune')}
              {...range(1)} />
            <span class="oasis-mono">{surfChroma.toFixed(3)}</span>
          </label>
          <label class="oasis-slider">
            <span>{t('oasis.theme.radiusScale')}</span>
            <input type="range" min={0.5} max={1.5} step={0.05} value={radius} disabled={applying}
              aria-valuetext={`${radius.toFixed(2)}×`}
              onInput={(e) => onUpdate({ radiusScale: Number(e.currentTarget.value) }, 'tune')}
              {...range(2)} />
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
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) applyCode(); }} />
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
        {manualCopy && <textarea readOnly class="oasis-textarea oasis-mono" aria-label={t('oasis.theme.exportTitle')}
          value={manualCopy} onFocus={e => e.currentTarget.select()} />}
      </div>}
    </div>
  );
}
