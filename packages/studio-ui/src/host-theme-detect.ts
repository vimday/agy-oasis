import {
  generateThemeTokens,
  getThemePreset,
  parseColorIsDark,
  seedFromOklchParams,
  type GeneratedThemeTokens,
} from '@agy-oasis/theme-engine';
import { OklchThemeParamsSchema } from '@agy-oasis/protocol/browser';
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

const defaultParams = OklchThemeParamsSchema.parse({});

// Use the same polarity, luminance adaptation and circadian curve as the host compiler.
export function resolvePreviewSeed(theme: ThemeParams, isDark: boolean) {
  const seed = getThemePreset(theme.preset ?? 'mist').seed;
  return seedFromOklchParams({
    ...defaultParams, ...seed,
    mode: theme.mode ?? seed.mode,
    baseL: theme.lightness,
    stepDeltaL: theme.stepDeltaL ?? seed.stepDeltaL,
    accentHue: theme.hue,
    accentChroma: theme.chroma,
    contrast: theme.contrast,
    surfaceHue: theme.surfaceHue ?? seed.surfaceHue,
    surfaceChroma: theme.surfaceChroma ?? seed.surfaceChroma,
    warmth: theme.warmth ?? seed.warmth,
    radiusScale: theme.radiusScale ?? seed.radiusScale,
    circadianWarmth: Boolean(theme.circadianWarmth),
  }, { presetId: theme.preset, systemMode: isDark ? 'dark' : 'light' });
}

export function resolvePreviewTokens(theme: ThemeParams, isDark: boolean): GeneratedThemeTokens {
  return generateThemeTokens(resolvePreviewSeed(theme, isDark));
}

export function syncDocumentScheme(isDark: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-oasis-scheme', isDark ? 'dark' : 'light');
  }
}
