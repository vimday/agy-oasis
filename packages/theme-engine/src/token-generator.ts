import {
  buildAnsiPalette,
  buildChromaticShadows,
  computeElevationLightness,
  hueDistance,
  repelHue,
  shiftHueToward,
} from './ansi-palette.js';
import {
  apcaContrast,
  clamp,
  contrastRatio,
  hexToOklch,
  normalizeHue,
  oklchToHex,
  oklchToRgba,
  solveContrastOklch,
  solveDualContrastOklch,
} from './oklch.js';
import type {
  BeamOrbPalette,
  ContrastReport,
  GeneratedThemeTokens,
  OklchColor,
  OklchThemeSeed,
  PianoChassisTokens,
  SyntaxTokens,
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
  accentC: number,
): PianoChassisTokens {
  const isDark = mode === 'dark';
  const coolDarkWood = isDark && surfH > 130 && surfH < 300;
  const woodH = coolDarkWood ? surfH : normalizeHue(surfH * 0.5 + 32);
  const bevelH = coolDarkWood ? surfH : normalizeHue(surfH * 0.5 + 36);
  const glowC = accentC < 0.055 ? clamp(accentC * 0.9, 0.012, 0.05) : clamp(accentC * 1.1, 0.08, 0.2);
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
    activeGlow: oklchToHex({ l: isDark ? 0.74 : 0.58, c: glowC, h: accentH }),
  };
}

function buildBeamOrbPalette(
  mode: 'light' | 'dark',
  accentH: number,
  accentC: number,
  primaryHex: string,
): BeamOrbPalette {
  const isDark = mode === 'dark';
  const lMid = isDark ? 0.72 : 0.54;
  if (accentC < 0.055) {
    const cMono = clamp(accentC * 0.85, 0.008, 0.044);
    const stop0 = primaryHex;
    const stop1 = oklchToHex({ l: isDark ? 0.86 : 0.34, c: cMono * 0.85, h: normalizeHue(accentH + 6) });
    const stop2 = oklchToHex({ l: isDark ? 0.64 : 0.52, c: cMono, h: normalizeHue(accentH - 6) });
    const stop3 = oklchToHex({ l: isDark ? 0.78 : 0.42, c: cMono * 0.7, h: accentH });
    return {
      id: `oklch-mono-${Math.round(accentH)}-${mode}`,
      stops: [stop0, stop1, stop2, stop3] as const,
      glow: oklchToRgba({ l: lMid, c: cMono, h: accentH }, isDark ? 0.34 : 0.26),
      orbCore: oklchToHex({ l: isDark ? 0.86 : 0.38, c: cMono * 0.9, h: accentH }),
      orbHalo: oklchToHex({ l: isDark ? 0.66 : 0.56, c: cMono * 0.75, h: accentH }),
      orbAccent: stop2,
      waitingAmber: oklchToHex({ l: isDark ? 0.78 : 0.60, c: 0.145, h: 75 }),
    };
  }
  const cMid = clamp(accentC * 1.05, 0.075, 0.19);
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
    waitingAmber: oklchToHex({ l: isDark ? 0.78 : 0.62, c: 0.155, h: 75 }),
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
  const C = clamp(accentC * 0.96, 0.08, 0.145);
  const used = [accentH];
  const pick = (h: number, cMul = 1, lOff = 0, minCr = 4.7) => {
    const safeH = repelHue(h, used, 28);
    used.push(safeH);
    return solveDualContrastOklch(
      refBg,
      { l: clamp(L + lOff, 0.34, 0.84), c: clamp(C * cMul, 0.055, 0.16), h: safeH },
      minCr,
      isDark ? 56 : 62,
      pref,
    );
  };
  return {
    comment: solveDualContrastOklch(refBg, { l: isDark ? 0.64 : 0.51, c: clamp(surfC * 1.1 + 0.012, 0.012, 0.032), h: surfH }, 4.0, isDark ? 44 : 56, pref),
    keyword: pick(accentH + 54, 1.04, 0.01),
    string: pick(156, 0.94, 0.02),
    number: pick(68, 0.98, 0.02),
    fn: primaryHex,
    type: pick(accentH - 34, 0.94, 0.03),
    property: pick(accentH + 128, 0.96, -0.01),
    punct: solveDualContrastOklch(refBg, { l: isDark ? 0.70 : 0.45, c: clamp(surfC * 0.95 + 0.008, 0.008, 0.024), h: surfH }, 4.6, isDark ? 52 : 62, pref),
  };
}

export function generateThemeTokens(seed: OklchThemeSeed): GeneratedThemeTokens {
  const isDark = seed.mode === 'dark';
  const contrast = clamp(seed.contrast, 0.7, 1.4);
  const warmth = clamp(seed.warmth, -1, 1);
  const inkWarmth = clamp(seed.inkWarmth ?? 0, -0.5, 1);
  const radiusScale = clamp(seed.radiusScale, 0.5, 1.5);
  const weightScale = clamp(seed.fontWeightScale, 0.85, 1.25);

  const surfH = shiftHueWarmth(normalizeHue(seed.surfaceHue), warmth);
  const surfC = clamp(seed.surfaceChroma * (1 + warmth * 0.12), 0, 0.06);
  const accentH = normalizeHue(seed.accentHue);
  const accentC = clamp(seed.accentChroma, 0.04, 0.24);
  const step = clamp(seed.stepDeltaL, 0.014, 0.065) * (0.82 + contrast * 0.18);
  const baseL = isDark ? clamp(seed.baseL, 0.13, 0.32) : clamp(seed.baseL, 0.88, 0.986);

  const { lS0, lS1, lS2, lS3, lS4, lHover } = computeElevationLightness(seed.mode, baseL, step);

  // Geodesic optical hue drift across elevation tiers: cooler recessed s0 toward 244 deg,
  // warmer lifted s2..s4 toward 74 deg; zero-cast neutral themes (surfC < 0.003) remain achromatic.
  const drift = surfC >= 0.003 ? 1 : 0;
  const s0 = oklchToHex({ l: lS0, c: surfC * 1.08, h: drift ? shiftHueToward(surfH, 244, 4) : surfH });
  const s1 = oklchToHex({ l: lS1, c: surfC, h: surfH });
  const s2 = oklchToHex({ l: lS2, c: surfC * (isDark ? 0.94 : 0.90), h: drift ? shiftHueToward(surfH, 74, 1.5) : surfH });
  const s3 = oklchToHex({ l: lS3, c: surfC * (isDark ? 0.88 : 0.76), h: drift ? shiftHueToward(surfH, 74, 2.5) : surfH });
  const s4 = oklchToHex({ l: lS4, c: surfC * (isDark ? 0.82 : 0.62), h: drift ? shiftHueToward(surfH, 74, 3.5) : surfH });

  const inkPref: 'lighter' | 'darker' = isDark ? 'lighter' : 'darker';
  const aaaTarget = clamp(7.2 * (0.94 + contrast * 0.06), 7.0, 10.5);
  const aaTarget = clamp(4.65 * (0.94 + contrast * 0.06), 4.55, 6.2);
  const inkH = inkWarmth > 0 ? 96 : inkWarmth < 0 ? 244 : surfH;
  const inkC = clamp(Math.min(surfC * 0.7, 0.012) + Math.abs(inkWarmth) * 0.024, 0, 0.032);

  const fgCandidate: OklchColor = { l: isDark ? 0.925 : 0.205, c: inkC, h: inkH };
  const fgLc = isDark ? clamp(90 * (0.95 + contrast * 0.05), 88, 96) : clamp(94 * (0.95 + contrast * 0.05), 90, 99);
  const fgOnS3 = solveDualContrastOklch(s3, { ...fgCandidate }, aaaTarget, fgLc, inkPref);
  const finalFg = contrastRatio(fgOnS3, s1) >= aaaTarget && Math.abs(apcaContrast(fgOnS3, s1)) >= fgLc
    ? fgOnS3
    : solveDualContrastOklch(s1, { ...fgCandidate }, aaaTarget, fgLc, inkPref);

  const secondaryForeground = solveDualContrastOklch(
    s1,
    { l: isDark ? 0.83 : 0.345, c: Math.min(inkC * 0.9 + surfC * 0.25, 0.028), h: inkH },
    Math.max(5.8, aaTarget),
    isDark ? 72 : 76,
    inkPref,
  );
  const mutedForeground = solveDualContrastOklch(
    s1,
    { l: isDark ? 0.678 : 0.51, c: Math.min(surfC * 0.85 + Math.abs(inkWarmth) * 0.012, 0.024), h: inkH },
    isDark ? aaTarget : Math.max(aaTarget, 5.55),
    isDark ? 49 : 64,
    inkPref,
  );
  const placeholder = solveDualContrastOklch(
    s3,
    { l: isDark ? 0.58 : 0.54, c: surfC * 0.8, h: inkH },
    3.2,
    isDark ? 36 : 50,
    inkPref,
  );
  const sidebarForeground = solveDualContrastOklch(
    s0,
    { l: isDark ? 0.92 : 0.235, c: Math.min(inkC * 0.95, 0.032), h: inkH },
    aaaTarget,
    fgLc - 2,
    inkPref,
  );

  const primaryL = typeof seed.accentL === 'number' && Number.isFinite(seed.accentL)
    ? clamp(seed.accentL, isDark ? 0.58 : 0.36, isDark ? 0.86 : 0.62)
    : (isDark ? 0.76 : 0.48);
  const primary = solveContrastOklch(s1, { l: primaryL, c: accentC, h: accentH }, aaTarget, inkPref);
  const primaryOklch = hexToOklch(primary);
  const solveOnFill = (fillHex: string, h: number, allowApcaLight = false): string => {
    const wWhite = contrastRatio('#FFFFFF', fillHex);
    const wBlack = contrastRatio('#000000', fillHex);
    const aWhite = Math.abs(apcaContrast('#FFFFFF', fillHex));
    const aBlack = Math.abs(apcaContrast('#111111', fillHex));
    const pref: 'lighter' | 'darker' =
      (wWhite >= 4.6 && wBlack >= 4.6) || (allowApcaLight && aBlack < 52 && aWhite >= 62 && wWhite >= 3.5)
        ? (aWhite >= aBlack ? 'lighter' : 'darker')
        : (wWhite >= wBlack ? 'lighter' : 'darker');
    return solveDualContrastOklch(fillHex, { l: pref === 'lighter' ? 0.985 : 0.13, c: 0.005, h }, pref === 'lighter' && wWhite < 4.6 ? 3.5 : 4.6, 60, pref);
  };
  const primaryForeground = solveOnFill(primary, accentH, true);
  const link = solveContrastOklch(s1, { l: isDark ? 0.79 : 0.43, c: accentC * 1.05, h: accentH }, aaTarget, inkPref);

  const hoverChroma = surfC < 0.003 ? surfC : Math.max(surfC * 1.25, 0.012);
  const accent = oklchToHex({ l: isDark ? Math.min(0.46, lS4 + 0.068) : Math.max(0.82, lS4 - 0.065), c: hoverChroma, h: surfH });
  const accentForeground = solveContrastOklch(accent, { l: isDark ? 0.97 : 0.18, c: surfC * 0.5, h: surfH }, aaaTarget, inkPref);
  const secondary = oklchToHex({ l: isDark ? lS2 + 0.02 : lS0 + 0.012, c: surfC * 1.05, h: surfH });
  const muted = oklchToHex({ l: isDark ? lS2 - 0.01 : lS0 + 0.018, c: surfC * 0.95, h: surfH });

  const errH = hueDistance(accentH, 22) < 22 ? (accentH >= 22 ? 12 : 28) : 22;
  const sucH = hueDistance(accentH, 154) < 22 ? (accentH >= 154 ? 140 : 166) : 154;
  const error = solveDualContrastOklch(s1, { l: isDark ? 0.754 : 0.47, c: isDark ? 0.128 : 0.136, h: errH }, aaTarget, isDark ? 56 : 60, inkPref);
  const warning = solveDualContrastOklch(s1, { l: isDark ? 0.77 : 0.50, c: isDark ? 0.116 : 0.112, h: 74 }, aaTarget, isDark ? 56 : 58, inkPref);
  const success = solveDualContrastOklch(s1, { l: isDark ? 0.74 : 0.47, c: isDark ? 0.108 : 0.098, h: sucH }, aaTarget, isDark ? 56 : 60, inkPref);
  const destructiveForeground = solveOnFill(error, errH);

  const borderInk: OklchColor = isDark
    ? { l: 0.94, c: Math.min(surfC * 0.9, 0.018), h: surfH }
    : { l: 0.24, c: Math.min(surfC * 1.1, 0.022), h: surfH };
  const alphaBoost = clamp(0.85 + (contrast - 1) * 0.45, 0.7, 1.3);
  const b1 = oklchToRgba(borderInk, (isDark ? 0.044 : 0.058) * alphaBoost);
  const b2 = oklchToRgba(borderInk, (isDark ? 0.076 : 0.098) * alphaBoost);
  const { hi, cardShadow, floatShadow } = buildChromaticShadows(seed.mode, surfH, surfC);

  const bubbleBg = oklchToHex({ l: isDark ? lS3 + 0.008 : lS0 + 0.016, c: surfC * 1.05, h: surfH });
  const roundPx = (px: number): string => `${Math.max(2, Math.round(px * radiusScale))}px`;
  const roundWeight = (w: number): number => clamp(Math.round((w * weightScale) / 50) * 50, 300, 800);

  const status = { error, warning, success };
  const contrastReport: ContrastReport = {
    foregroundOnS1: Number(contrastRatio(finalFg, s1).toFixed(2)),
    foregroundOnS2: Number(contrastRatio(finalFg, s2).toFixed(2)),
    foregroundOnS3: Number(contrastRatio(finalFg, s3).toFixed(2)),
    secondaryOnS1: Number(contrastRatio(secondaryForeground, s1).toFixed(2)),
    mutedOnS1: Number(contrastRatio(mutedForeground, s1).toFixed(2)),
    sidebarOnS0: Number(contrastRatio(sidebarForeground, s0).toFixed(2)),
    primaryOnS1: Number(contrastRatio(primary, s1).toFixed(2)),
    primaryForegroundOnPrimary: Number(contrastRatio(primaryForeground, primary).toFixed(2)),
    foregroundOnS1Lc: Number(apcaContrast(finalFg, s1).toFixed(1)),
    mutedOnS1Lc: Number(apcaContrast(mutedForeground, s1).toFixed(1)),
    primaryOnS1Lc: Number(apcaContrast(primary, s1).toFixed(1)),
    primaryForegroundOnPrimaryLc: Number(apcaContrast(primaryForeground, primary).toFixed(1)),
  };

  return {
    mode: seed.mode,
    surfaces: { s0, s1, s2, s3, s4 },
    borders: { b1, b2, hi },
    interactions: {
      hover: oklchToRgba(borderInk, isDark ? 0.058 : 0.054),
      hoverSolid: oklchToHex({ l: lHover, c: surfC * 1.05, h: surfH }),
      menuHover: oklchToHex({ l: isDark ? Math.min(0.48, lS4 + 0.072) : Math.max(0.82, lS4 - 0.068), c: hoverChroma, h: surfH }),
      pillBg: oklchToRgba(borderInk, isDark ? 0.072 : 0.06),
      bubbleBg,
      bubbleBorder: 'color-mix(in srgb, var(--primary) 16%, var(--oasis-b2))',
      cardShadow,
      floatShadow,
      scroll: oklchToRgba(borderInk, isDark ? 0.2 : 0.19),
      scrollHover: oklchToRgba(borderInk, isDark ? 0.36 : 0.34),
    },
    inks: { foreground: finalFg, secondaryForeground, mutedForeground, placeholder, sidebarForeground },
    accent: { primary, primaryForeground, destructiveForeground, link, accent, accentForeground, secondary, muted, ring: oklchToRgba(primaryOklch, 0.34) },
    status,
    syntax: buildSyntaxTokens(seed.mode, s1, surfH, surfC, accentH, accentC, primary),
    ansi: buildAnsiPalette(seed.mode, s0, surfH, surfC, accentH, accentC, finalFg, secondaryForeground, mutedForeground, primary, status),
    radii: { sm: roundPx(6), md: roundPx(10), lg: roundPx(14), xl: roundPx(16), xxl: roundPx(20) },
    typography: { baseWeight: roundWeight(400), mediumWeight: roundWeight(500), semiboldWeight: roundWeight(600) },
    piano: buildPianoTokens(seed.mode, surfH, surfC, accentH, accentC),
    beamOrb: buildBeamOrbPalette(seed.mode, accentH, accentC, primary),
    contrastReport,
  };
}
