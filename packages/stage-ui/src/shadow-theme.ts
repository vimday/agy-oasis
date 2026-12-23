import { matchLocale, type LocaleId } from '@agy-oasis/i18n';
import { detectNativeHostIsDark, PRESET_SEEDS } from '@agy-oasis/theme-engine';
import type { StageState } from './types.js';

/**
 * Shared light/dark Shadow DOM polarity tokens with native `color-scheme`,
 * frosted glass depth (`backdrop-filter`), crisp `--oasis-hi` specular top edge,
 * and WCAG AA-contrast semantic tokens. Prevents cross-polarity host variable bleed.
 */
export const SHADOW_POLARITY_CSS = `
:host{
  color-scheme:light;
  --oasis-glass-bg:color-mix(in srgb,var(--oasis-s4,var(--popover,var(--card,#faf8f3))) 90%,transparent);
  --oasis-glass-card:color-mix(in srgb,var(--oasis-s2,var(--card,var(--background,#f6f6f4))) 88%,transparent);
  --oasis-glass-raised:color-mix(in srgb,var(--oasis-s3,var(--secondary,var(--popover,#ffffff))) 94%,transparent);
  --oasis-opaque-surface:var(--oasis-s3,var(--popover,var(--card,#ffffff)));
  --oasis-fg:var(--foreground,#161716);
  --oasis-muted:var(--muted-foreground,#5e6260);
  --oasis-border:var(--border,rgba(22,23,22,.12));
  --oasis-border-soft:color-mix(in srgb,var(--border,rgba(22,23,22,.12)) 65%,transparent);
  --oasis-hi-edge:var(--oasis-hi,inset 0 1px 0 rgba(255,255,255,.78));
  --oasis-shadow:var(--oasis-shadow-float,0 0 0 .5px rgba(22,23,22,.05),0 12px 32px -12px rgba(22,23,22,.16),0 2px 6px rgba(22,23,22,.06));
  --oasis-ctrl-bg:color-mix(in srgb,var(--foreground,#1d1c1a) 7%,transparent);
  --oasis-ctrl-hover:color-mix(in srgb,var(--foreground,#161716) 11%,transparent);
  --oasis-accent:var(--primary,#0d6e5b);
  --oasis-accent-fg:var(--primary-foreground,#ffffff);
  --oasis-ok-fg:var(--success,#18794e);
  --oasis-warn-fg:var(--warning,#9a5b13);
  --oasis-err-fg:var(--error,#b91c1c);
  --oasis-ring-7d:#5b6fc2;
  --oasis-unread-bg:var(--warning,#9a5b13);
}
:host([data-oasis-scheme="dark"]){
  color-scheme:dark;
  --oasis-glass-bg:color-mix(in srgb,var(--oasis-s4,var(--popover,var(--card,#1a1b26))) 90%,transparent);
  --oasis-glass-card:color-mix(in srgb,var(--oasis-s2,var(--card,var(--background,#111214))) 88%,transparent);
  --oasis-glass-raised:color-mix(in srgb,var(--oasis-s3,var(--secondary,var(--popover,#1d2024))) 94%,transparent);
  --oasis-opaque-surface:var(--oasis-s3,var(--popover,var(--card,#1d2024)));
  --oasis-fg:var(--foreground,#eeeeef);
  --oasis-muted:var(--muted-foreground,#8d9299);
  --oasis-border:var(--border,rgba(255,255,255,.11));
  --oasis-border-soft:color-mix(in srgb,var(--border,rgba(255,255,255,.11)) 65%,transparent);
  --oasis-hi-edge:var(--oasis-hi,inset 0 1px 0 rgba(255,255,255,.07));
  --oasis-shadow:var(--oasis-shadow-float,0 0 0 .5px rgba(255,255,255,.04),0 14px 36px -12px rgba(0,0,0,.48),0 2px 6px rgba(0,0,0,.24));
  --oasis-ctrl-bg:color-mix(in srgb,var(--foreground,#eeeeef) 6%,transparent);
  --oasis-ctrl-hover:color-mix(in srgb,var(--foreground,#eeeeef) 11%,transparent);
  --oasis-accent:var(--primary,#6fd8b6);
  --oasis-accent-fg:var(--primary-foreground,#0b1412);
  --oasis-ok-fg:var(--success,#4cc38a);
  --oasis-warn-fg:var(--warning,#e0a33b);
  --oasis-err-fg:var(--error,#e56b6f);
  --oasis-ring-7d:#96a8eb;
  --oasis-unread-bg:var(--warning,#e0a33b);
}
`;

export function resolveStageIsDark(state: StageState, doc?: Document | null, win?: Window | null): boolean {
  if (Boolean(state.config.theme.applyToHost) && state.compiledTheme?.tokens?.mode) {
    return state.compiledTheme.tokens.mode === 'dark';
  }
  if (doc || win) {
    return detectNativeHostIsDark(doc ?? undefined, win ?? undefined);
  }
  if (typeof state.isDark === 'boolean') return state.isDark;
  if (state.config.theme.applyToHost) {
    if (state.config.theme.params.mode === 'dark') return true;
    if (state.config.theme.params.mode === 'light') return false;
    return PRESET_SEEDS[state.config.theme.preset]?.mode !== 'light';
  }
  return false;
}

export interface NativeHostAppearance {
  isDark: boolean;
  vars: Record<string, string>;
  lang?: LocaleId;
}

const HOST_CHROME_EN = new Set(['new conversation', 'automations', 'plugins', 'customizations', 'inbox', 'settings']);
const HOST_CHROME_ZH_CN = new Set(['新建会话', '自动化', '插件', '自定义', '收件箱', '设置']);
const HOST_CHROME_ZH_TW = new Set(['新增對話', '自動化', '外掛', '自訂', '收件匣', '設定']);

/**
 * Detects Antigravity's actual rendered UI language from real sidebar chrome labels first,
 * then `<html lang>`, defaulting cleanly to `'en'` (NEVER OS `navigator.language`).
 */
export function detectNativeHostLang(
  doc?: Document | null,
  opts?: { ignoreDomText?: boolean },
): LocaleId {
  if (!opts?.ignoreDomText && doc && typeof doc.querySelectorAll === 'function') {
    let enHits = 0;
    let zhCnHits = 0;
    let zhTwHits = 0;
    const els = doc.querySelectorAll(
      '[data-testid="sidebar-navigation-items"] a, [data-testid="sidebar-navigation-items"] button, [role="navigation"] a, [role="navigation"] button, nav a, nav button',
    );
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      if (!el || el.closest?.('[data-oasis-root]')) continue;
      const raw = (el.textContent || '').trim().replace(/\s+/g, ' ');
      if (!raw || raw.length > 40) continue;
      const lower = raw.toLowerCase();
      if (HOST_CHROME_EN.has(lower)) enHits += 1;
      else if (HOST_CHROME_ZH_TW.has(raw)) zhTwHits += 1;
      else if (HOST_CHROME_ZH_CN.has(raw)) zhCnHits += 1;
    }
    if (zhTwHits > 0 && zhTwHits >= zhCnHits && zhTwHits >= enHits) return 'zh-TW';
    if (zhCnHits > 0 && zhCnHits >= enHits) return 'zh-CN';
    if (enHits > 0) return 'en';
  }
  const htmlLang = typeof doc?.documentElement?.lang === 'string' ? doc.documentElement.lang.trim() : '';
  return htmlLang ? matchLocale(htmlLang) : 'en';
}

const NATIVE_HOST_VAR_KEYS = [
  '--background',
  '--foreground',
  '--card',
  '--popover',
  '--popover-foreground',
  '--sidebar',
  '--secondary',
  '--muted-foreground',
  '--border',
  '--primary',
  '--primary-foreground',
  '--accent',
  '--success',
  '--warning',
  '--error',
  '--font-sans',
  '--font-mono',
] as const;

export function readNativeHostAppearance(
  doc: Document | null | undefined,
  win: Window | null | undefined,
  applyToHost = false,
  translateHostActive = false,
): NativeHostAppearance {
  const isDark = detectNativeHostIsDark(doc ?? undefined, win ?? undefined);
  const lang = detectNativeHostLang(doc, { ignoreDomText: translateHostActive });
  const vars: Record<string, string> = {};
  const html = doc?.documentElement;
  const body = doc?.body;
  if (html) {
    const getCS = typeof win?.getComputedStyle === 'function' ? win.getComputedStyle.bind(win) : null;
    const cs = !applyToHost && getCS ? getCS(html) : null;
    const bodyCs = !applyToHost && getCS && body ? getCS(body) : null;
    for (const key of NATIVE_HOST_VAR_KEYS) {
      const inlineVal = html.style?.getPropertyValue?.(key)?.trim() || '';
      const raw = inlineVal || (cs ? cs.getPropertyValue(key).trim() : '') || (bodyCs ? bodyCs.getPropertyValue(key).trim() : '');
      if (raw && raw.length <= 120 && !/[;{}\r\n<>]/.test(raw)) vars[key] = raw;
    }
  }
  return { isDark, vars, lang };
}

export function resolveNativeAccentHex(doc: Document | null | undefined, win: Window | null | undefined, isDark: boolean): string {
  const fallback = isDark ? '#6fd8b6' : '#0d6e5b';
  if (!doc?.documentElement || typeof win?.getComputedStyle !== 'function') return fallback;
  const raw =
    doc.documentElement.style?.getPropertyValue?.('--primary')?.trim() ||
    win.getComputedStyle(doc.documentElement).getPropertyValue('--primary').trim();
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw)) return raw;
  const rgb = raw.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})/i);
  if (rgb) {
    const hex = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0'))
      .join('');
    return `#${hex}`;
  }
  return fallback;
}

/**
 * Observe live native Antigravity host theme switches (class / style / data-theme /
 * prefers-color-scheme) so Oasis Shadow DOM hosts & canvases mirror Light <-> Dark instantly.
 */
export function observeHostPolarity(doc: Document, win: Window, onChange: () => void): () => void {
  let rafId: number | null = null;
  let disposed = false;
  const trigger = () => {
    if (disposed || rafId !== null) return;
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (!disposed) onChange();
      });
    } else {
      onChange();
    }
  };

  let mo: MutationObserver | null = null;
  if (typeof MutationObserver === 'function') {
    mo = new MutationObserver(() => trigger());
    const attrFilter = ['class', 'style', 'data-theme', 'data-color-scheme', 'lang'];
    if (doc.documentElement) mo.observe(doc.documentElement, { attributes: true, attributeFilter: attrFilter });
    if (doc.body) mo.observe(doc.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  }

  let mql: MediaQueryList | null = null;
  try {
    mql = typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-color-scheme: dark)') : null;
    mql?.addEventListener?.('change', trigger);
  } catch {
    mql = null;
  }

  return () => {
    disposed = true;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    rafId = null;
    mo?.disconnect();
    mo = null;
    try { mql?.removeEventListener?.('change', trigger); } catch {}
    mql = null;
  };
}

export function applyShadowScheme(host: HTMLElement | null | undefined, isDark: boolean): void {
  if (!host) return;
  host.setAttribute('data-oasis-scheme', isDark ? 'dark' : 'light');
}

export function hexToRgb255(hex: string): [number, number, number] {
  const clean = (hex || '#3DB894').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [61, 184, 148];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hexToRgbUnit(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb255(hex);
  return [r / 255, g / 255, b / 255];
}
