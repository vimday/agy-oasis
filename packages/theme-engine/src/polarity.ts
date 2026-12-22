import { parseHexColor, relativeLuminance } from './oklch.js';

const DARK_CLASS_TOKENS = new Set([
  'dark',
  'dark-theme',
  'theme-dark',
  'vscode-dark',
  'vscode-high-contrast'
]);

const LIGHT_CLASS_TOKENS = new Set([
  'light',
  'light-theme',
  'theme-light',
  'vscode-light'
]);

const RGB_FUNC_RE =
  /^rgba?\(\s*([0-9.]+%?)\s*(?:,|\s)\s*([0-9.]+%?)\s*(?:,|\s)\s*([0-9.]+%?)(?:\s*(?:,|\/)\s*([0-9.]+%?))?\s*\)$/i;

const OKLCH_FUNC_RE =
  /^oklch\(\s*([0-9.]+%?)\s+([0-9.]+%?)\s+([0-9.a-z-]+)(?:\s*\/\s*([0-9.]+%?))?\s*\)$/i;

const HEX_8_RE = /^#([0-9a-f]{8})$/i;
const HEX_4_RE = /^#([0-9a-f]{4})$/i;

function parseAlpha(raw: string | undefined): number {
  if (!raw) return 1;
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const pct = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? pct / 100 : 1;
  }
  const n = Number.parseFloat(trimmed);
  return Number.isFinite(n) ? n : 1;
}

function parseRgbChannel(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const pct = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? (pct / 100) * 255 : null;
  }
  const n = Number.parseFloat(trimmed);
  return Number.isFinite(n) ? n : null;
}

/**
 * Determines whether a CSS color string represents a dark surface (`true`),
 * a light surface (`false`), or is unparseable / fully transparent (`null`).
 * Supports `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, and `oklch()`.
 */
export function parseColorIsDark(raw: string): boolean | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (
    lower === 'transparent' ||
    lower === 'none' ||
    lower === 'inherit' ||
    lower === 'initial' ||
    lower === 'unset'
  ) {
    return null;
  }

  // Hex 4-digit (#RGBA) or 8-digit (#RRGGBBAA)
  const hex4 = HEX_4_RE.exec(s);
  if (hex4) {
    const body = hex4[1]!;
    const alpha = Number.parseInt(body[3]! + body[3]!, 16) / 255;
    if (alpha <= 0.01) return null;
    const rgb = parseHexColor(`#${body.slice(0, 3)}`);
    return relativeLuminance(rgb) < 0.28;
  }
  const hex8 = HEX_8_RE.exec(s);
  if (hex8) {
    const body = hex8[1]!;
    const alpha = Number.parseInt(body.slice(6, 8), 16) / 255;
    if (alpha <= 0.01) return null;
    const rgb = parseHexColor(`#${body.slice(0, 6)}`);
    return relativeLuminance(rgb) < 0.28;
  }

  // Hex 3-digit (#RGB) or 6-digit (#RRGGBB)
  if (s.startsWith('#')) {
    try {
      return relativeLuminance(parseHexColor(s)) < 0.28;
    } catch {
      return null;
    }
  }

  // rgb() / rgba()
  const rgbMatch = RGB_FUNC_RE.exec(s);
  if (rgbMatch) {
    const alpha = parseAlpha(rgbMatch[4]);
    if (alpha <= 0.01) return null;
    const r = parseRgbChannel(rgbMatch[1]!);
    const g = parseRgbChannel(rgbMatch[2]!);
    const b = parseRgbChannel(rgbMatch[3]!);
    if (r === null || g === null || b === null) return null;
    return relativeLuminance({ r, g, b }) < 0.28;
  }

  // oklch(L C H [/ A])
  const oklchMatch = OKLCH_FUNC_RE.exec(s);
  if (oklchMatch) {
    const alpha = parseAlpha(oklchMatch[4]);
    if (alpha <= 0.01) return null;
    const rawL = oklchMatch[1]!;
    const l = rawL.endsWith('%')
      ? Number.parseFloat(rawL.slice(0, -1)) / 100
      : Number.parseFloat(rawL);
    if (!Number.isFinite(l)) return null;
    return l < 0.56;
  }

  return null;
}

function readClassTokens(el: Element | null | undefined): string[] {
  if (!el) return [];
  const tokens: string[] = [];
  if (el.classList && typeof el.classList[Symbol.iterator] === 'function') {
    for (const cls of el.classList) {
      if (cls) tokens.push(cls.toLowerCase());
    }
  }
  if (tokens.length === 0) {
    const raw =
      (typeof el.className === 'string' ? el.className : '') ||
      el.getAttribute?.('class') ||
      '';
    for (const part of raw.split(/\s+/)) {
      if (part) tokens.push(part.toLowerCase());
    }
  }
  return tokens;
}

function checkClassesPolarity(el: Element | null | undefined): boolean | null {
  let sawLight = false;
  for (const tok of readClassTokens(el)) {
    if (DARK_CLASS_TOKENS.has(tok)) return true;
    if (LIGHT_CLASS_TOKENS.has(tok)) sawLight = true;
  }
  return sawLight ? false : null;
}

function parseSchemeKeyword(raw: string | null | undefined): boolean | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'normal' || trimmed === 'auto') return null;
  const parts = trimmed.split(/\s+/);
  const hasDark = parts.includes('dark');
  const hasLight = parts.includes('light');
  if (hasDark && !hasLight) return true;
  if (hasLight && !hasDark) return false;
  return null;
}

function readDataThemePolarity(el: Element | null | undefined): boolean | null {
  if (!el || typeof el.getAttribute !== 'function') return null;
  for (const attr of ['data-color-scheme', 'data-theme']) {
    const raw = el.getAttribute(attr);
    if (!raw) continue;
    const lower = raw.trim().toLowerCase();
    if (!lower) continue;
    if (lower === 'dark' || lower.includes('dark')) return true;
    if (lower === 'light' || lower.includes('light')) return false;
  }
  return null;
}

function readInlineStyleProp(el: HTMLElement | Element | null | undefined, prop: string): string {
  if (!el) return '';
  const style = (el as HTMLElement).style;
  if (style) {
    if (typeof style.getPropertyValue === 'function') {
      const val = style.getPropertyValue(prop);
      if (val && val.trim()) return val.trim();
    }
    if (prop === 'color-scheme' && typeof style.colorScheme === 'string' && style.colorScheme.trim()) {
      return style.colorScheme.trim();
    }
  }
  const attrStyle = typeof el.getAttribute === 'function' ? el.getAttribute('style') : null;
  if (!attrStyle) return '';
  const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|;)\\s*${escaped}\\s*:\\s*([^;!]+)`, 'i').exec(attrStyle);
  return match ? match[1]!.trim() : '';
}

/**
 * Detects whether the Antigravity host UI is natively in Dark mode (`true`) or Light mode (`false`),
 * prioritizing Antigravity's direct DOM class/inline-style signals over OS `prefers-color-scheme`.
 */
export function detectNativeHostIsDark(
  doc?: Document | null,
  win?: Window | null
): boolean {
  const d = doc ?? (typeof document !== 'undefined' ? document : null);
  const w = win ?? d?.defaultView ?? (typeof window !== 'undefined' ? window : null);
  const html = d?.documentElement ?? null;
  const body = d?.body ?? null;

  // 1. Explicit dark/light classes on html or body
  const bodyCls = checkClassesPolarity(body);
  if (bodyCls !== null) return bodyCls;
  const htmlCls = checkClassesPolarity(html);
  if (htmlCls !== null) return htmlCls;

  // 2. Explicit inline html.style.colorScheme or data-theme / data-color-scheme on html/body
  const inlineScheme = parseSchemeKeyword(readInlineStyleProp(html, 'color-scheme'));
  if (inlineScheme !== null) return inlineScheme;
  const htmlDataTheme = readDataThemePolarity(html);
  if (htmlDataTheme !== null) return htmlDataTheme;
  const bodyDataTheme = readDataThemePolarity(body);
  if (bodyDataTheme !== null) return bodyDataTheme;

  // 3. Direct inline html.style --background luminance (survives temporary stylesheet overrides)
  const inlineBgDark = parseColorIsDark(readInlineStyleProp(html, '--background'));
  if (inlineBgDark !== null) return inlineBgDark;

  // 4. Computed html --background luminance, then computed body backgroundColor luminance
  // Skip computed fallback when Oasis itself styled <html> so auto mode tracks host/OS polarity cleanly.
  const oasisStyled = Boolean(html?.hasAttribute?.('data-oasis-theme'));
  if (!oasisStyled && w && typeof w.getComputedStyle === 'function') {
    if (html) {
      try {
        const htmlCs = w.getComputedStyle(html);
        const computedVarDark = parseColorIsDark(htmlCs.getPropertyValue?.('--background') ?? '');
        if (computedVarDark !== null) return computedVarDark;
      } catch {
        /* ignore mock/detached style error */
      }
    }
    if (body) {
      try {
        const bodyCs = w.getComputedStyle(body);
        const computedBodyDark = parseColorIsDark(bodyCs.backgroundColor ?? '');
        if (computedBodyDark !== null) return computedBodyDark;
      } catch {
        /* ignore mock/detached style error */
      }
    }

    // 5. Computed html color-scheme
    if (html) {
      try {
        const htmlCs = w.getComputedStyle(html);
        const computedScheme = parseSchemeKeyword(
          htmlCs.colorScheme || htmlCs.getPropertyValue?.('color-scheme')
        );
        if (computedScheme !== null) return computedScheme;
      } catch {
        /* ignore */
      }
    }
  }

  // 6. OS media query fallback
  try {
    return Boolean(w?.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
  } catch {
    return false;
  }
}
