import {
  clamp,
  contrastRatio,
  hexToOklch,
  normalizeHue,
  oklchToHex,
  oklchToRgba,
  solveContrastOklch
} from './oklch.js';
import type {
  BeamOrbPalette,
  ContrastReport,
  GeneratedThemeTokens,
  OklchColor,
  OklchThemeSeed,
  PianoChassisTokens,
  SyntaxTokens
} from './types.js';

function shiftHueWarmth(baseHue: number, warmth: number): number {
  const w = clamp(warmth, -1, 1);
  const targetHue = w >= 0 ? 74 : 244;
  const delta = ((targetHue - baseHue + 540) % 360) - 180;
  return normalizeHue(baseHue + delta * Math.abs(w) * 0.28);
}

function buildPianoTokens(
  mode: 'light' | 'dark',
  surfH: number,
  surfC: number,
  accentH: number,
  accentC: number
): PianoChassisTokens {
  const isDark = mode === 'dark';
  const coolDarkWood = isDark && surfH > 130 && surfH < 300;
  const woodH = coolDarkWood ? surfH : normalizeHue(surfH * 0.5 + 32);
  const bevelH = coolDarkWood ? surfH : normalizeHue(surfH * 0.5 + 36);
  return {
    woodFrame: oklchToHex({ l: isDark ? 0.155 : 0.23, c: Math.max(0.012, surfC * 0.9), h: woodH }),
    woodBevel: oklchToHex({ l: isDark ? 0.24 : 0.34, c: Math.max(0.014, surfC), h: bevelH }),
    feltCrimson: oklchToHex({ l: isDark ? 0.41 : 0.44, c: 0.155, h: 20 }),
    whiteKeyTop: oklchToHex({ l: isDark ? 0.945 : 0.985, c: 0.008, h: 82 }),
    whiteKeyFace: oklchToHex({ l: isDark ? 0.875 : 0.935, c: 0.011, h: 80 }),
    whiteKeyEdge: oklchToHex({ l: isDark ? 0.72 : 0.81, c: 0.012, h: 76 }),
    blackKeyTop: oklchToHex({ l: isDark ? 0.21 : 0.23, c: 0.008, h: surfH }),
    blackKeySide: oklchToHex({ l: isDark ? 0.13 : 0.15, c: 0.006, h: surfH }),
    blackKeyShadow: isDark ? 'rgba(0, 0, 0, 0.58)' : 'rgba(24, 18, 12, 0.34)',
    brassPin: oklchToHex({ l: 0.76, c: 0.115, h: 84 }),
    activeGlow: oklchToHex({ l: isDark ? 0.74 : 0.58, c: clamp(accentC * 1.1, 0.08, 0.2), h: accentH })
  };
}

function buildBeamOrbPalette(
  mode: 'light' | 'dark',
  accentH: number,
  accentC: number,
  primaryHex: string
): BeamOrbPalette {
  const isDark = mode === 'dark';
  const lMid = isDark ? 0.72 : 0.54;
  const cMid = clamp(accentC * 1.05, 0.08, 0.19);
  const stop0 = primaryHex;
  const stop1 = oklchToHex({ l: lMid + (isDark ? 0.05 : -0.02), c: cMid, h: normalizeHue(accentH + 28) });
  const stop2 = oklchToHex({ l: lMid, c: cMid * 0.95, h: normalizeHue(accentH - 32) });
  const stop3 = oklchToHex({ l: lMid + (isDark ? 0.08 : 0.04), c: cMid * 0.85, h: normalizeHue(accentH + 62) });
  return {
    id: `oklch-${Math.round(accentH)}-${mode}`,
    stops: [stop0, stop1, stop2, stop3] as const,
    glow: oklchToRgba({ l: lMid, c: cMid, h: accentH }, isDark ? 0.42 : 0.32),
    orbCore: oklchToHex({ l: isDark ? 0.84 : 0.48, c: cMid * 0.95, h: accentH }),
    orbHalo: oklchToHex({ l: isDark ? 0.68 : 0.62, c: cMid * 0.8, h: normalizeHue(accentH + 34) }),
    orbAccent: stop2,
    waitingAmber: oklchToHex({ l: isDark ? 0.78 : 0.62, c: 0.155, h: 75 })
  };
}

function buildSyntaxTokens(
  mode: 'light' | 'dark',
  refBg: string,
  surfH: number,
  surfC: number,
  accentH: number,
  accentC: number,
  primaryHex: string,
): SyntaxTokens {
  const isDark = mode === 'dark';
  const pref: 'lighter' | 'darker' = isDark ? 'lighter' : 'darker';
  const L = isDark ? 0.76 : 0.45;
  const C = clamp(accentC * 0.96, 0.085, 0.145);
  const pick = (h: number, cMul = 1, lOff = 0, minCr = 4.7) =>
    solveContrastOklch(refBg, { l: clamp(L + lOff, 0.34, 0.84), c: clamp(C * cMul, 0.055, 0.16), h: normalizeHue(h) }, minCr, pref);
  return {
    comment: solveContrastOklch(refBg, { l: isDark ? 0.59 : 0.51, c: clamp(surfC * 1.1 + 0.012, 0.012, 0.032), h: surfH }, 3.8, pref),
    keyword: pick(accentH + 54, 1.04, 0.01),
    string: pick(156, 0.94, 0.02),
    number: pick(68, 0.98, 0.02),
    fn: primaryHex,
    type: pick(accentH - 28, 0.94, 0.03),
    property: pick(accentH + 128, 0.96, -0.01),
    punct: solveContrastOklch(refBg, { l: isDark ? 0.67 : 0.44, c: clamp(surfC * 0.95 + 0.008, 0.008, 0.024), h: surfH }, 4.5, pref),
  };
}

export function generateThemeTokens(seed: OklchThemeSeed): GeneratedThemeTokens {
  const isDark = seed.mode === 'dark';
  const contrast = clamp(seed.contrast, 0.7, 1.4);
  const warmth = clamp(seed.warmth, -1, 1);
  const radiusScale = clamp(seed.radiusScale, 0.5, 1.5);
  const weightScale = clamp(seed.fontWeightScale, 0.85, 1.25);

  const surfH = shiftHueWarmth(normalizeHue(seed.surfaceHue), warmth);
  const surfC = clamp(seed.surfaceChroma * (1 + warmth * 0.12), 0, 0.06);
  const accentH = normalizeHue(seed.accentHue);
  const accentC = clamp(seed.accentChroma, 0.04, 0.24);
  const step = clamp(seed.stepDeltaL, 0.014, 0.065) * (0.82 + contrast * 0.18);
  const baseL = isDark ? clamp(seed.baseL, 0.13, 0.32) : clamp(seed.baseL, 0.88, 0.986);

  const lS0 = isDark ? clamp(baseL - step * 0.95, 0.1, 0.30) : clamp(baseL - step * 1.15, 0.82, 0.972);
  const lS1 = baseL;
  const lS2 = isDark ? clamp(baseL + step * 1.0, 0.17, 0.37) : clamp(baseL + step * 0.8, 0.92, 0.996);
  const lS3 = isDark ? clamp(baseL + step * 1.6, 0.19, 0.40) : clamp(baseL + step * 1.35, 0.95, 0.999);
  const lS4 = isDark ? clamp(baseL + step * 2.35, 0.22, 0.44) : clamp(baseL + step * 1.55, 0.965, 1.0);

  // Subtle physical optical hue drift across elevation tiers (cooler recessed s0, warmer lifted s2..s4);
  // s1 stays at exact 0 deg and zero-cast neutral themes (surfC < 0.003) remain strictly achromatic.
  const drift = surfC >= 0.003 ? 1 : 0;
  const s0 = oklchToHex({ l: lS0, c: surfC * 1.08, h: normalizeHue(surfH - 4 * drift) });
  const s1 = oklchToHex({ l: lS1, c: surfC, h: surfH });
  const s2 = oklchToHex({ l: lS2, c: surfC * (isDark ? 0.94 : 0.86), h: normalizeHue(surfH + 1.5 * drift) });
  const s3 = oklchToHex({ l: lS3, c: surfC * (isDark ? 0.88 : 0.72), h: normalizeHue(surfH + 2.5 * drift) });
  const s4 = oklchToHex({ l: lS4, c: surfC * (isDark ? 0.82 : 0.6), h: normalizeHue(surfH + 3.5 * drift) });

  const inkPref: 'lighter' | 'darker' = isDark ? 'lighter' : 'darker';
  const aaaTarget = clamp(7.2 * (0.94 + contrast * 0.06), 7.0, 10.5);
  const aaTarget = clamp(4.65 * (0.94 + contrast * 0.06), 4.55, 6.2);

  const fgCandidate: OklchColor = { l: isDark ? 0.925 : 0.21, c: Math.min(surfC * 0.7, 0.012), h: surfH };
  const foreground = solveContrastOklch(s3, { ...fgCandidate }, aaaTarget, inkPref);
  const finalFg = contrastRatio(foreground, s1) >= aaaTarget
    ? foreground
    : solveContrastOklch(s1, { ...fgCandidate }, aaaTarget, inkPref);

  const secondaryForeground = solveContrastOklch(
    s1,
    { l: isDark ? 0.825 : 0.35, c: surfC * 0.8, h: surfH },
    Math.max(5.5, aaTarget),
    inkPref
  );
  const mutedForeground = solveContrastOklch(
    s1,
    { l: isDark ? 0.645 : 0.48, c: surfC * 0.85, h: surfH },
    aaTarget,
    inkPref
  );
  const placeholder = solveContrastOklch(
    s3,
    { l: isDark ? 0.56 : 0.54, c: surfC * 0.8, h: surfH },
    3.2,
    inkPref
  );
  const sidebarForeground = solveContrastOklch(
    s0,
    { l: isDark ? 0.92 : 0.24, c: surfC * 0.75, h: surfH },
    aaaTarget,
    inkPref
  );

  const primaryL = typeof seed.accentL === 'number' && Number.isFinite(seed.accentL)
    ? clamp(seed.accentL, isDark ? 0.58 : 0.36, isDark ? 0.86 : 0.62)
    : (isDark ? 0.72 : 0.48);
  const primary = solveContrastOklch(s1, { l: primaryL, c: accentC, h: accentH }, aaTarget, inkPref);
  const primaryOklch = hexToOklch(primary);
  const primaryFgPref = contrastRatio('#FFFFFF', primary) >= contrastRatio('#111111', primary) ? 'lighter' : 'darker';
  const primaryForeground = solveContrastOklch(
    primary,
    { l: primaryFgPref === 'lighter' ? 0.985 : 0.16, c: 0.006, h: accentH },
    4.6,
    primaryFgPref
  );
  const link = solveContrastOklch(s1, { l: isDark ? 0.79 : 0.43, c: accentC * 1.05, h: accentH }, aaTarget, inkPref);

  const accent = oklchToHex({ l: isDark ? lS3 + 0.035 : lS0 - 0.015, c: surfC * 1.15, h: surfH });
  const accentForeground = solveContrastOklch(accent, { l: isDark ? 0.97 : 0.18, c: surfC * 0.5, h: surfH }, aaaTarget, inkPref);
  const secondary = oklchToHex({ l: isDark ? lS2 + 0.02 : lS0 + 0.012, c: surfC * 1.05, h: surfH });
  const muted = oklchToHex({ l: isDark ? lS2 - 0.01 : lS0 + 0.018, c: surfC * 0.95, h: surfH });

  const error = solveContrastOklch(s1, { l: isDark ? 0.68 : 0.49, c: 0.148, h: 24 }, aaTarget, inkPref);
  const warning = solveContrastOklch(s1, { l: isDark ? 0.76 : 0.51, c: 0.125, h: 74 }, aaTarget, inkPref);
  const success = solveContrastOklch(s1, { l: isDark ? 0.73 : 0.46, c: 0.118, h: 154 }, aaTarget, inkPref);

  const borderInk: OklchColor = isDark
    ? { l: 0.94, c: Math.min(surfC * 0.9, 0.018), h: surfH }
    : { l: 0.24, c: Math.min(surfC * 1.1, 0.022), h: surfH };
  const alphaBoost = clamp(0.85 + (contrast - 1) * 0.45, 0.7, 1.3);

  const b1 = oklchToRgba(borderInk, (isDark ? 0.068 : 0.095) * alphaBoost);
  const b2 = oklchToRgba(borderInk, (isDark ? 0.125 : 0.155) * alphaBoost);
  const hi = isDark
    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.058)'
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.88)';

  const bubbleBg = oklchToHex({ l: isDark ? lS3 + 0.008 : lS0 + 0.016, c: surfC * 1.05, h: surfH });
  const roundPx = (px: number): string => `${Math.max(2, Math.round(px * radiusScale))}px`;
  const roundWeight = (w: number): number => clamp(Math.round((w * weightScale) / 50) * 50, 300, 800);

  const contrastReport: ContrastReport = {
    foregroundOnS1: Number(contrastRatio(finalFg, s1).toFixed(2)),
    foregroundOnS2: Number(contrastRatio(finalFg, s2).toFixed(2)),
    foregroundOnS3: Number(contrastRatio(finalFg, s3).toFixed(2)),
    secondaryOnS1: Number(contrastRatio(secondaryForeground, s1).toFixed(2)),
    mutedOnS1: Number(contrastRatio(mutedForeground, s1).toFixed(2)),
    sidebarOnS0: Number(contrastRatio(sidebarForeground, s0).toFixed(2)),
    primaryOnS1: Number(contrastRatio(primary, s1).toFixed(2)),
    primaryForegroundOnPrimary: Number(contrastRatio(primaryForeground, primary).toFixed(2))
  };

  return {
    mode: seed.mode,
    surfaces: { s0, s1, s2, s3, s4 },
    borders: { b1, b2, hi },
    interactions: {
      hover: oklchToRgba(borderInk, isDark ? 0.058 : 0.054),
      hoverSolid: oklchToHex({
        l: isDark ? clamp(lS3 + step * 0.5, 0.21, 0.44) : clamp(lS1 - step * 0.85, 0.83, 0.955),
        c: surfC * 1.05,
        h: surfH
      }),
      menuHover: oklchToHex({ l: isDark ? Math.min(0.48, lS4 + 0.035) : lS0 + 0.01, c: surfC * 1.15, h: surfH }),
      pillBg: oklchToRgba(borderInk, isDark ? 0.072 : 0.06),
      bubbleBg,
      bubbleBorder: 'color-mix(in srgb, var(--primary) 16%, var(--oasis-b2))',
      cardShadow: isDark
        ? '0 2px 10px -4px rgba(0, 0, 0, 0.5)'
        : `0 2px 8px -4px ${oklchToRgba({ l: 0.18, c: Math.min(surfC * 0.85, 0.014), h: surfH }, 0.09)}`,
      floatShadow: isDark
        ? '0 12px 30px -8px rgba(0, 0, 0, 0.66), 0 2px 8px -2px rgba(0, 0, 0, 0.42)'
        : `0 12px 28px -8px ${oklchToRgba({ l: 0.18, c: Math.min(surfC * 0.85, 0.014), h: surfH }, 0.17)}, 0 2px 6px -1px ${oklchToRgba({ l: 0.18, c: Math.min(surfC * 0.85, 0.014), h: surfH }, 0.07)}`,
      scroll: oklchToRgba(borderInk, isDark ? 0.2 : 0.19),
      scrollHover: oklchToRgba(borderInk, isDark ? 0.36 : 0.34)
    },
    inks: {
      foreground: finalFg,
      secondaryForeground,
      mutedForeground,
      placeholder,
      sidebarForeground
    },
    accent: {
      primary,
      primaryForeground,
      link,
      accent,
      accentForeground,
      secondary,
      muted,
      ring: oklchToRgba(primaryOklch, 0.34)
    },
    status: { error, warning, success },
    syntax: buildSyntaxTokens(seed.mode, s1, surfH, surfC, accentH, accentC, primary),
    radii: { sm: roundPx(6), md: roundPx(10), lg: roundPx(14), xl: roundPx(16), xxl: roundPx(20) },
    typography: {
      baseWeight: roundWeight(400),
      mediumWeight: roundWeight(500),
      semiboldWeight: roundWeight(600)
    },
    piano: buildPianoTokens(seed.mode, surfH, surfC, accentH, accentC),
    beamOrb: buildBeamOrbPalette(seed.mode, accentH, accentC, primary),
    contrastReport
  };
}
