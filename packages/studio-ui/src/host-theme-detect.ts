import {
  generateThemeTokens,
  getThemePreset,
  parseColorIsDark,
  type GeneratedThemeTokens,
  type ThemePresetId,
} from '@agy-oasis/theme-engine';
import type { ThemeParams } from './types.js';

const DARK_CLASSES = ['dark', 'dark-theme', 'theme-dark', 'vscode-dark', 'vscode-high-contrast'];
const LIGHT_CLASSES = ['light', 'light-theme', 'theme-light', 'vscode-light'];
const ALLOWED_HOST_CSS_VARS = new Set([
  '--background', '--foreground', '--card', '--sidebar', '--secondary',
  '--muted-foreground', '--border', '--primary', '--primary-foreground', '--popover', '--accent',
]);
const UNSAFE_CSS_VAL_RE = /[;{}<>]|url\s*\(|expression\s*\(/i;

export function isSafeHostCssVar(key: string, val: unknown): val is string {
  return (
    ALLOWED_HOST_CSS_VARS.has(key) &&
    typeof val === 'string' &&
    val.trim().length > 0 &&
    val.length <= 120 &&
    !UNSAFE_CSS_VAL_RE.test(val)
  );
}

/**
 * Non-self-poisoning host dark mode detector for the Studio Sidecar iframe.
 * NEVER reads Oasis's own `#f8f8f6` body fallback; prioritizes host-injected `--background`,
 * explicit dark/light classes & `data-theme`, inline `color-scheme`, Hub-reported `hostAppearance`,
 * and finally OS `matchMedia`.
 */
export function detectHostDarkMode(reportedDark?: boolean | null): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Boolean(reportedDark);
  try {
    const html = document.documentElement;
    const body = document.body;
    const inlineBg = html.style.getPropertyValue('--background').trim();
    const fromInlineBg = inlineBg ? parseColorIsDark(inlineBg) : null;
    if (fromInlineBg !== null) return fromInlineBg;

    for (const el of [html, body]) {
      if (!el) continue;
      if (DARK_CLASSES.some((c) => el.classList.contains(c))) return true;
      if (LIGHT_CLASSES.some((c) => el.classList.contains(c))) return false;
      const dt = (el.getAttribute('data-theme') || el.getAttribute('data-color-scheme') || '').toLowerCase();
      if (dt === 'dark') return true;
      if (dt === 'light') return false;
    }

    const inlineScheme = html.style.colorScheme?.trim().toLowerCase();
    if (inlineScheme === 'dark') return true;
    if (inlineScheme === 'light') return false;

    const compBg = getComputedStyle(html).getPropertyValue('--background').trim();
    const fromCompBg = compBg ? parseColorIsDark(compBg) : null;
    if (fromCompBg !== null) return fromCompBg;

    if (typeof reportedDark === 'boolean') return reportedDark;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  } catch {
    return Boolean(reportedDark);
  }
}

export function resolvePreviewTokens(theme: ThemeParams, isDark: boolean): GeneratedThemeTokens {
  const preset = getThemePreset((theme.preset as ThemePresetId) ?? 'mist');
  return generateThemeTokens({
    ...preset.seed,
    mode: theme.lightness < 0.5 ? 'dark' : theme.lightness > 0.65 ? 'light' : isDark ? 'dark' : preset.mode,
    baseL: theme.lightness,
    accentHue: theme.hue,
    accentChroma: theme.chroma,
    contrast: theme.contrast,
    ...(theme.surfaceHue !== undefined ? { surfaceHue: theme.surfaceHue } : {}),
    ...(theme.surfaceChroma !== undefined ? { surfaceChroma: theme.surfaceChroma } : {}),
    ...(theme.warmth !== undefined ? { warmth: theme.warmth } : {}),
    ...(theme.radiusScale !== undefined ? { radiusScale: theme.radiusScale } : {}),
  });
}

export function syncDocumentScheme(isDark: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-oasis-scheme', isDark ? 'dark' : 'light');
  }
}
