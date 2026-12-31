import {
  applySyntaxStyle, clamp, hasCustomTypography, hexToOklch, normalizeHue, resolvePresetSyntax,
  resolveSurfaceStyle, resolveTypographyVars, solveContrastOklch, type SurfaceStyle,
} from '@agy-oasis/theme-engine';
import { resolvePreviewTokens } from './host-theme-detect.js';
import type { ThemeParams } from './types.js';

export interface StudioThemeState {
  readonly isDark: boolean;
  readonly applyToHost: boolean;
  readonly flat?: boolean;
  readonly surfaceStyle?: SurfaceStyle;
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
  const typoOpts = theme ? {
    fontFamily: theme.fontFamily,
    monoFontFamily: theme.monoFontFamily,
    italicFontFamily: theme.italicFontFamily,
    codeFontSizePx: theme.codeFontSizePx,
    ligatures: theme.ligatures,
    fontFeatures: theme.fontFeatures,
    italicComments: theme.italicComments,
    italicKeywords: theme.italicKeywords,
    fontThicken: theme.fontThicken,
    applyMonoToUi: theme.applyMonoToUi,
  } : {};
  const typoVars = theme && (theme.applyToHost || theme.applyTypographyToHost || hasCustomTypography(typoOpts))
    ? resolveTypographyVars(typoOpts)
    : {};
  if (!theme?.applyToHost) {
    return {
      isDark: nativeHostDark,
      applyToHost: false,
      preset: theme?.preset ?? 'atelier',
      vars: typoVars,
    };
  }
  const tokens = resolvePreviewTokens(theme, nativeHostDark);
  const { surfaces: s, borders: b, interactions: i, inks, accent, status } = tokens;
  const isDark = tokens.mode === 'dark';
  const radiusScale = clamp(theme.radiusScale ?? 1, 0.5, 1.5);
  const studioRadius = (px: number): string => `${Math.max(2, Math.round(px * radiusScale))}px`;
  const primaryOklch = hexToOklch(accent.primary);
  const weekColor = solveContrastOklch(
    isDark ? s.s2 : s.s1,
    {
      l: isDark ? 0.74 : 0.48,
      c: clamp(primaryOklch.c * 0.92, 0.06, 0.17),
      h: normalizeHue(primaryOklch.h - 36),
    },
    4.65,
    isDark ? 'lighter' : 'darker',
  );
  const surfaceStyle = resolveSurfaceStyle(theme.surfaceStyle, theme.flatBorderless, theme.preset);
  const flat = surfaceStyle === 'flat';
  const hairline = surfaceStyle === 'hairline';
  const framed = surfaceStyle === 'framed';
  const lightHighKey = !isDark && hexToOklch(s.s2).l < hexToOklch(s.s1).l;
  const ultraBrightLight = !isDark && hexToOklch(s.s1).l > 0.970;
  const pageBg = flat ? s.s1 : lightHighKey ? s.s2 : s.s1;
  const rawSyn = resolvePresetSyntax(theme.preset, isDark, tokens.syntax);
  const syn = applySyntaxStyle(rawSyn, theme.syntaxStyle, pageBg, inks.foreground, inks.mutedForeground, accent.primary, isDark);
  const cardShadow = (flat || hairline) ? 'none' : `${b.hi}, ${i.cardShadow}`;
  const flatZeroShadow = '0 0 0 0 transparent';
  const flatCard = isDark
    ? `color-mix(in srgb, ${inks.foreground} 3.2%, ${s.s1})`
    : `color-mix(in srgb, #fff ${ultraBrightLight ? 76 : 54}%, ${s.s1})`;
  const flatCtrl = `color-mix(in srgb, ${inks.foreground} ${isDark ? 6.2 : 5.8}%, ${s.s1})`;
  const flatHover = `color-mix(in srgb, ${inks.foreground} ${isDark ? 10 : 8.5}%, ${s.s1})`;
  const layeredCard = lightHighKey ? s.s3 : s.s2;
  const layeredCtrl = isDark ? s.s3 : lightHighKey ? s.s1 : `color-mix(in srgb, ${inks.foreground} 4.5%, ${s.s2})`;
  const glassOp = theme.glassMaterial === 'opaque' ? 100 : theme.glassMaterial === 'subtle' ? (isDark ? 92 : 95) : (isDark ? 84 : 88);
  const vars: Record<string, string> = {
    'color-scheme': tokens.mode,
    /* Positive light-mode elevation polarity: on high-key light themes where s2 < s1,
       Studio seats cards (s3) cleanly ABOVE a softly recessed canvas (s2) instead of sinking them. */
    '--oasis-rail-bg': flat ? s.s1 : s.s0,
    '--oasis-s0': pageBg,
    '--oasis-s1': flat ? flatCard : layeredCard,
    '--oasis-s2': flat ? flatCtrl : layeredCtrl,
    '--oasis-s3': s.s4,
    '--oasis-s4': flat ? flatHover : `color-mix(in srgb, ${inks.foreground} ${isDark ? 11 : 9}%, ${layeredCard})`,
    '--oasis-b1': b.b1,
    '--oasis-b2': b.b2,
    '--oasis-card-border': flat ? 'transparent' : framed ? b.b2 : b.b1,
    '--oasis-hi': (flat || hairline) ? flatZeroShadow : b.hi,
    '--oasis-fg': inks.foreground,
    '--oasis-fg2': inks.secondaryForeground,
    '--oasis-fg3': inks.mutedForeground,
    '--oasis-accent': accent.primary,
    '--oasis-accent-fg': accent.primaryForeground,
    '--oasis-accent-soft': `color-mix(in srgb, ${accent.primary} ${isDark ? 11 : 9}%, transparent)`,
    '--oasis-theme-week': weekColor,
    '--oasis-ok': status.success,
    '--oasis-warn': status.warning,
    '--oasis-err': status.error,
    '--oasis-card-shadow': cardShadow,
    '--oasis-theme-card-shadow': cardShadow,
    '--oasis-shadow-float': i.floatShadow,
    '--oasis-theme-r-sm': studioRadius(7),
    '--oasis-theme-r-md': studioRadius(9),
    '--oasis-theme-r-lg': studioRadius(12),
    '--oasis-theme-r-xl': studioRadius(14),
    '--oasis-seg-thumb-bg': flat ? `color-mix(in srgb, ${accent.primary} ${isDark ? 14 : 11}%, ${s.s1})` : (isDark ? s.s3 : s.s4),
    '--oasis-hi-edge': (flat || hairline) ? flatZeroShadow : b.hi,
    '--oasis-glass': glassOp === 100 ? s.s4 : `color-mix(in srgb, ${s.s4} ${glassOp}%, transparent)`,
    /* Host/shadcn semantic aliases for shared subcomponents & scrollbars */
    '--sidebar': flat ? s.s1 : s.s0,
    '--background': pageBg,
    '--card': flat ? flatCard : layeredCard,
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
    '--oasis-syn-comment': syn.comment,
    '--oasis-syn-keyword': syn.keyword,
    '--oasis-syn-string': syn.string,
    '--oasis-syn-number': syn.number,
    '--oasis-syn-fn': syn.fn,
    '--oasis-syn-type': syn.type,
    '--oasis-syn-property': syn.property,
    '--oasis-syn-punct': syn.punct,
    ...typoVars,
  };
  return { isDark, applyToHost: true, flat, surfaceStyle, preset: theme.preset, vars };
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
