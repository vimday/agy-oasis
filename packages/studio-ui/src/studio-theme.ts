import { resolvePreviewTokens } from './host-theme-detect.js';
import type { ThemeParams } from './types.js';

export interface StudioThemeState {
  readonly isDark: boolean;
  readonly applyToHost: boolean;
  readonly preset: string;
  readonly vars: Record<string, string>;
}

/**
 * Computes the single source of truth theme variables shared identically by
 * Oasis Dashboard (`/oasis`) and the Right Sidecar panel so both surfaces stay
 * visually unified with the Antigravity Host Main Page in both native-follow and
 * active Oasis OKLCH theme modes.
 */
export function resolveStudioThemeState(
  theme: ThemeParams | undefined,
  nativeHostDark: boolean,
): StudioThemeState {
  if (!theme?.applyToHost) {
    return {
      isDark: nativeHostDark,
      applyToHost: false,
      preset: theme?.preset ?? 'mist',
      vars: {},
    };
  }
  const tokens = resolvePreviewTokens(theme, nativeHostDark);
  const { surfaces: s, borders: b, interactions: i, inks, accent, status, radii } = tokens;
  const isDark = tokens.mode === 'dark';
  const vars: Record<string, string> = {
    'color-scheme': tokens.mode,
    /* Exact 5-tier OKLCH parity with Host Main Page (`css-compiler.ts`):
       Host sidebar=s0 -> Dashboard rail; Host canvas=s1 -> Shell canvas;
       Host cards=s2 -> Studio cards; Host composer=s3 -> Controls; Host popovers=s4 -> Floating */
    '--oasis-rail-bg': s.s0,
    '--oasis-s0': s.s1,
    '--oasis-s1': s.s2,
    '--oasis-s2': s.s3,
    '--oasis-s3': s.s4,
    '--oasis-s4': i.hoverSolid,
    '--oasis-b1': b.b1,
    '--oasis-b2': b.b2,
    '--oasis-hi': b.hi,
    '--oasis-fg': inks.foreground,
    '--oasis-fg2': inks.secondaryForeground,
    '--oasis-fg3': inks.mutedForeground,
    '--oasis-accent': accent.primary,
    '--oasis-accent-fg': accent.primaryForeground,
    '--oasis-accent-soft': `color-mix(in srgb, ${accent.primary} ${isDark ? 16 : 13}%, transparent)`,
    '--oasis-ok': status.success,
    '--oasis-warn': status.warning,
    '--oasis-err': status.error,
    '--oasis-card-shadow': i.cardShadow,
    '--oasis-theme-card-shadow': i.cardShadow,
    '--oasis-theme-r-sm': radii.sm,
    '--oasis-theme-r-md': radii.md,
    '--oasis-theme-r-lg': radii.lg,
    '--oasis-theme-r-xl': radii.xl,
    '--oasis-seg-thumb-bg': s.s3,
    /* Host/shadcn semantic aliases for shared subcomponents & scrollbars */
    '--sidebar': s.s0,
    '--background': s.s1,
    '--card': s.s2,
    '--popover': s.s4,
    '--foreground': inks.foreground,
    '--muted-foreground': inks.mutedForeground,
    '--border': b.b1,
    '--primary': accent.primary,
    '--primary-foreground': accent.primaryForeground,
    '--accent': accent.accent,
    '--success': status.success,
    '--warning': status.warning,
    '--error': status.error,
  };
  return { isDark, applyToHost: true, preset: theme.preset, vars };
}

export function syncStudioThemeVars(
  style: CSSStyleDeclaration,
  previous: ReadonlySet<string>,
  vars: Record<string, string>,
): Set<string> {
  const next = new Set<string>();
  for (const [key, value] of Object.entries(vars)) {
    if (style.getPropertyValue(key).trim() !== value) style.setProperty(key, value);
    next.add(key);
  }
  for (const key of previous) {
    if (!next.has(key)) style.removeProperty(key);
  }
  return next;
}
