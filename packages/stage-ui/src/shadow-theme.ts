import { matchLocale, type LocaleId } from '@agy-oasis/i18n';
import { detectNativeHostIsDark, oklchToHex, PRESET_SEEDS } from '@agy-oasis/theme-engine';
import type { StageState } from './types.js';

/**
 * Shared light/dark Shadow DOM polarity tokens with native `color-scheme`,
 * frosted glass depth (`backdrop-filter`), crisp `--oasis-hi` specular top edge,
 * and WCAG AA-contrast semantic tokens. Prevents cross-polarity host variable bleed.
 */
export const SHADOW_POLARITY_CSS = `
:host{
  color-scheme:light;
  --oasis-shadow-glass-bg:color-mix(in srgb,var(--oasis-s4,var(--popover,var(--card,#ffffff))) 84%,transparent);
  --oasis-glass-card:color-mix(in srgb,var(--oasis-s2,var(--card,var(--background,#f8f9fb))) 86%,transparent);
  --oasis-glass-raised:color-mix(in srgb,var(--oasis-s3,var(--secondary,var(--popover,#ffffff))) 90%,transparent);
  --oasis-opaque-surface:var(--oasis-s3,var(--popover,var(--card,#ffffff)));
  --oasis-glass-surface:color-mix(in srgb,var(--oasis-opaque-surface) 84%,transparent);
  --oasis-scrim:color-mix(in srgb,var(--oasis-s0,#0f172a) 22%,rgba(15,23,42,.20));
  --oasis-font:var(--font-sans,"Inter",-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC",system-ui,sans-serif);
  --oasis-mono:var(--font-mono,"JetBrains Mono","SF Mono",ui-monospace,Menlo,monospace);
  --oasis-fg:var(--foreground,#111827);
  --oasis-muted:var(--muted-foreground,#5f6672);
  --oasis-border:var(--oasis-b2,var(--border,rgba(15,23,42,.1)));
  --oasis-border-soft:var(--oasis-b1,color-mix(in srgb,var(--oasis-border) 70%,transparent));
  --oasis-hi-edge:var(--oasis-glass-hi,var(--oasis-hi,inset 0 1px 0 rgba(255,255,255,.72)));
  --oasis-shadow:var(--oasis-shadow-float,0 0 0 .5px rgba(15,23,42,.05),0 14px 36px -12px rgba(15,23,42,.18),0 2px 6px rgba(15,23,42,.06));
  --oasis-ctrl-bg:var(--secondary,color-mix(in srgb,var(--foreground,#111827) 6%,transparent));
  --oasis-ctrl-hover:color-mix(in srgb,var(--foreground,#111827) 10%,transparent);
  --oasis-accent:var(--primary,#2563eb);
  --oasis-accent-fg:var(--primary-foreground,#ffffff);
  --oasis-ok-fg:var(--success,#168052);
  --oasis-warn-fg:var(--warning,#a16207);
  --oasis-err-fg:var(--error,#dc2626);
  --oasis-ring-7d:var(--oasis-theme-week,color-mix(in srgb,var(--oasis-accent) 62%,#6366f1));
  --oasis-unread-bg:var(--warning,#a16207);--oasis-unread-fg:#ffffff;
  --oasis-pop-bg:var(--oasis-glass-bg,var(--oasis-shadow-glass-bg));
  --oasis-pop-filter:var(--oasis-glass-filter,blur(20px) saturate(145%));
  --oasis-motion-ease:var(--oasis-ease,cubic-bezier(.22,1,.36,1));
  --oasis-motion-press:var(--oasis-dur-press,120ms);
  --oasis-motion-panel:var(--oasis-dur-panel,210ms);
  --oasis-focus-ring:0 0 0 1px var(--oasis-accent),0 0 0 3.5px color-mix(in srgb,var(--oasis-accent) 20%,transparent);
}
:host([data-oasis-scheme="dark"]){
  color-scheme:dark;
  --oasis-shadow-glass-bg:color-mix(in srgb,var(--oasis-s4,var(--popover,color-mix(in srgb,var(--foreground,#e5e8f0) 8%,var(--background,#14161b)))) 82%,transparent);
  --oasis-glass-card:color-mix(in srgb,var(--oasis-s2,var(--card,var(--background,#14161b))) 84%,transparent);
  --oasis-glass-raised:color-mix(in srgb,var(--oasis-s3,var(--secondary,var(--popover,#1d2028))) 88%,transparent);
  --oasis-opaque-surface:var(--oasis-s3,var(--popover,color-mix(in srgb,var(--foreground,#e5e8f0) 8%,var(--background,#14161b))));
  --oasis-glass-surface:color-mix(in srgb,var(--oasis-opaque-surface) 82%,transparent);
  --oasis-scrim:color-mix(in srgb,var(--oasis-s0,#000000) 58%,rgba(0,0,0,.44));
  --oasis-fg:var(--foreground,#e5e8f0);
  --oasis-muted:var(--muted-foreground,#8c95a6);
  --oasis-border:var(--oasis-b2,var(--border,rgba(255,255,255,.09)));
  --oasis-border-soft:var(--oasis-b1,color-mix(in srgb,var(--oasis-border) 70%,transparent));
  --oasis-hi-edge:var(--oasis-glass-hi,var(--oasis-hi,inset 0 1px 0 rgba(255,255,255,.055)));
  --oasis-shadow:var(--oasis-shadow-float,0 0 0 .5px rgba(255,255,255,.04),0 16px 40px -12px rgba(0,0,0,.52),0 2px 8px rgba(0,0,0,.26));
  --oasis-ctrl-bg:var(--secondary,color-mix(in srgb,var(--foreground,#e5e8f0) 6.5%,transparent));
  --oasis-ctrl-hover:color-mix(in srgb,var(--foreground,#e5e8f0) 11%,transparent);
  --oasis-accent:var(--primary,#7aa2f7);
  --oasis-accent-fg:var(--primary-foreground,#111521);
  --oasis-ok-fg:var(--success,#4cc38a);
  --oasis-warn-fg:var(--warning,#e0a33b);
  --oasis-err-fg:var(--error,#f07178);
  --oasis-ring-7d:var(--oasis-theme-week,color-mix(in srgb,var(--oasis-accent) 62%,#b08df8));
  --oasis-unread-bg:var(--warning,#e0a33b);--oasis-unread-fg:#111521;
  --oasis-pop-bg:var(--oasis-glass-bg,var(--oasis-shadow-glass-bg));
  --oasis-pop-filter:var(--oasis-glass-filter,blur(20px) saturate(145%));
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
const cachedSidebarLang = new WeakMap<Document, LocaleId>();

export function detectNativeHostLang(
  doc?: Document | null,
  opts?: { ignoreDomText?: boolean },
): LocaleId {
  if (!opts?.ignoreDomText && doc && typeof doc.querySelectorAll === 'function') {
    let enHits = 0, zhCnHits = 0, zhTwHits = 0;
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
    const hit: LocaleId | null =
      zhTwHits > 0 && zhTwHits >= zhCnHits && zhTwHits >= enHits ? 'zh-TW'
        : zhCnHits > 0 && zhCnHits >= enHits ? 'zh-CN'
        : enHits > 0 ? 'en' : null;
    if (hit) { cachedSidebarLang.set(doc, hit); return hit; }
    const remembered = cachedSidebarLang.get(doc);
    if (remembered) return remembered;
  }
  const htmlLang = typeof doc?.documentElement?.lang === 'string' ? doc.documentElement.lang.trim() : '';
  return htmlLang ? matchLocale(htmlLang) : 'en';
}

const NATIVE_HOST_VAR_KEYS = [
  '--background', '--foreground', '--card', '--popover', '--popover-foreground', '--sidebar',
  '--secondary', '--muted-foreground', '--border', '--primary', '--primary-foreground', '--accent',
  '--success', '--warning', '--error', '--font-sans', '--font-mono',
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

function parseCssAlpha(raw: string | undefined): number {
  if (!raw) return 1;
  const s = raw.trim();
  const n = Number.parseFloat(s);
  if (!Number.isFinite(n)) return 1;
  return s.endsWith('%') ? n / 100 : n;
}

function parseCssAngleDeg(raw: string): number {
  const s = raw.trim().toLowerCase();
  if (s === 'none') return 0;
  const n = Number.parseFloat(s);
  if (!Number.isFinite(n)) return 0;
  if (s.endsWith('rad')) return (n * 180) / Math.PI;
  if (s.endsWith('turn')) return n * 360;
  if (s.endsWith('grad')) return n * 0.9;
  return n;
}

function hslToHexColor(hDeg: number, sPct: number, lPct: number): string {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, sPct / 100));
  const l = Math.max(0, Math.min(1, lPct / 100));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const seg: [number, number, number] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] :
    h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0');
  return `#${ch(seg[0])}${ch(seg[1])}${ch(seg[2])}`;
}

export function parseCssColorToHex(raw: string): string | null {
  const s = (raw || '').trim();
  if (!s) return null;
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{4}$/.test(s)) {
    const a = Number.parseInt(s[4]! + s[4]!, 16) / 255;
    return a > 0.01 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : null;
  }
  if (/^#[0-9a-fA-F]{8}$/.test(s)) {
    const a = Number.parseInt(s.slice(7, 9), 16) / 255;
    return a > 0.01 ? s.slice(0, 7) : null;
  }
  const rgb = s.match(/^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*(?:,|\/)\s*([0-9.]+%?))?\s*\)$/i);
  if (rgb) {
    if (parseCssAlpha(rgb[4]) <= 0.01) return null;
    const ch = (v: string) => {
      const n = Number.parseFloat(v);
      return Math.max(0, Math.min(255, Math.round(v.endsWith('%') ? (n / 100) * 255 : n))).toString(16).padStart(2, '0');
    };
    return `#${ch(rgb[1]!)}${ch(rgb[2]!)}${ch(rgb[3]!)}`;
  }
  const oklch = s.match(/^oklch\(\s*([0-9.]+%?)\s+([0-9.]+%?)\s+([0-9.a-z+-]+)(?:\s*\/\s*([0-9.]+%?))?\s*\)$/i);
  if (oklch) {
    if (parseCssAlpha(oklch[4]) <= 0.01) return null;
    const lRaw = oklch[1]!, cRaw = oklch[2]!;
    const l = lRaw.endsWith('%') ? Number.parseFloat(lRaw) / 100 : Number.parseFloat(lRaw);
    const c = cRaw.endsWith('%') ? (Number.parseFloat(cRaw) / 100) * 0.4 : Number.parseFloat(cRaw);
    const h = parseCssAngleDeg(oklch[3]!);
    if (!Number.isFinite(l) || !Number.isFinite(c)) return null;
    return oklchToHex({ l: Math.max(0, Math.min(1, l)), c: Math.max(0, c), h });
  }
  const hsl = s.match(/^hsla?\(\s*([0-9.a-z+-]+)\s*[,\s]\s*([0-9.]+)%\s*[,\s]\s*([0-9.]+)%(?:\s*(?:,|\/)\s*([0-9.]+%?))?\s*\)$/i);
  if (hsl) {
    if (parseCssAlpha(hsl[4]) <= 0.01) return null;
    return hslToHexColor(parseCssAngleDeg(hsl[1]!), Number.parseFloat(hsl[2]!), Number.parseFloat(hsl[3]!));
  }
  return null;
}

export function resolveNativeAccentHex(doc: Document | null | undefined, win: Window | null | undefined, isDark: boolean): string {
  const fallback = isDark ? '#64b0cd' : '#0f6781';
  if (!doc?.documentElement || typeof win?.getComputedStyle !== 'function') return fallback;
  const raw =
    doc.documentElement.style?.getPropertyValue?.('--primary')?.trim() ||
    win.getComputedStyle(doc.documentElement).getPropertyValue('--primary').trim();
  return parseCssColorToHex(raw) ?? fallback;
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
  const val = isDark ? 'dark' : 'light';
  if (typeof host.getAttribute !== 'function' || host.getAttribute('data-oasis-scheme') !== val) host.setAttribute('data-oasis-scheme', val);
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

export interface DebouncedHostObserverHandle {
  disconnect: () => void;
  consumeObstructionFlag: () => boolean;
}

/**
 * Shared debounced `MutationObserver` on `doc.body` that ignores internal Oasis shadow nodes
 * and tracks whether any menu/popper/overlay obstruction mutated within the debounce window.
 */
export function createDebouncedHostObserver(
  body: Element,
  opts: {
    delayMs?: number;
    isInternal: (node: Node | null | undefined) => boolean;
    hasObstruction: (records: readonly MutationRecord[]) => boolean;
    onFlush: () => void;
  },
): DebouncedHostObserverHandle {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingObstruction = false;
  const mo = new MutationObserver((records) => {
    if (!records.some((r) => !opts.isInternal(r.target))) return;
    if (!pendingObstruction && opts.hasObstruction(records)) pendingObstruction = true;
    if (timer !== null) return;
    timer = setTimeout(() => { timer = null; opts.onFlush(); }, opts.delayMs ?? 48);
  });
  mo.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-state', 'aria-hidden', 'aria-label', 'disabled', 'aria-disabled'] });
  return {
    consumeObstructionFlag: () => { const f = pendingObstruction; pendingObstruction = false; return f; },
    disconnect: () => {
      if (timer !== null) { clearTimeout(timer); timer = null; }
      pendingObstruction = false;
      mo.disconnect();
    },
  };
}
