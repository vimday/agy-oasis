import {
  clamp,
  hexToOklch,
  normalizeHue,
  oklchToHex,
  oklchToRgba,
  solveDualContrastOklch,
} from './oklch.js';
import type { AnsiPaletteTokens, StatusTokens, ThemeMode } from './types.js';

export function shiftHueToward(from: number, target: number, maxDeg: number): number {
  const delta = ((target - from + 540) % 360) - 180;
  return normalizeHue(from + clamp(delta, -maxDeg, maxDeg));
}

export function hueDistance(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

export function repelHue(hue: number, avoid: readonly number[], minDeg = 28): number {
  let h = normalizeHue(hue);
  for (let pass = 0; pass < 3; pass++) {
    for (const other of avoid) {
      const signed = ((h - other + 540) % 360) - 180;
      if (Math.abs(signed) < minDeg) {
        const dir = signed >= 0 ? 1 : -1;
        h = normalizeHue(other + dir * minDeg);
      }
    }
  }
  return h;
}

export interface ElevationLightness {
  lS0: number;
  lS1: number;
  lS2: number;
  lS3: number;
  lS4: number;
  lHover: number;
}

/**
 * Bidirectional elevation on high-key light surfaces (`baseL > 0.960`) keeps S2 softly
 * recessed (`s0 < s2 < s1 < s3 < s4`) so cards never collapse into `#FFFFFF` while
 * floating layers rise cleanly to crisp paper.
 */
export function computeElevationLightness(
  mode: ThemeMode,
  baseL: number,
  step: number,
): ElevationLightness {
  if (mode === 'dark') {
    const lS0 = clamp(baseL - step * 0.95, 0.10, 0.30);
    const lS1 = baseL;
    const lS2 = clamp(baseL + step * 1.0, 0.17, 0.37);
    const lS3 = clamp(baseL + step * 1.6, 0.19, 0.40);
    const lS4 = clamp(baseL + step * 2.35, 0.22, 0.44);
    const lHover = clamp(lS3 + step * 0.5, 0.21, 0.44);
    return { lS0, lS1, lS2, lS3, lS4, lHover };
  }
  if (baseL > 0.960) {
    const lS0 = clamp(baseL - step * 1.42, 0.82, 0.964);
    const lS2 = clamp(baseL - step * 0.62, 0.88, 0.975);
    const lS1 = baseL;
    const headroom = Math.max(0.004, 1.0 - baseL);
    const lS3 = clamp(baseL + Math.min(step * 0.58, headroom * 0.55), baseL + 0.004, 0.996);
    const lS4 = clamp(Math.max(lS3 + 0.004, baseL + Math.min(step * 1.05, headroom)), 0.968, 1.0);
    const lHover = clamp(lS2 - step * 0.85, 0.83, 0.964);
    return { lS0, lS1, lS2, lS3, lS4, lHover };
  }
  const lS0 = clamp(baseL - step * 1.15, 0.82, 0.966);
  const lS1 = baseL;
  const lS2 = clamp(baseL + step * 0.72, 0.92, 0.990);
  const lS3 = clamp(baseL + step * 1.28, 0.95, 0.996);
  const lS4 = clamp(baseL + step * 1.62, 0.965, 1.0);
  const lHover = clamp(lS1 - step * 0.85, 0.83, 0.955);
  return { lS0, lS1, lS2, lS3, lS4, lHover };
}

export function buildChromaticShadows(
  mode: ThemeMode,
  surfH: number,
  surfC: number,
): { hi: string; cardShadow: string; floatShadow: string } {
  const isDark = mode === 'dark';
  const dk = (a: number) => oklchToRgba({ l: 0.04, c: Math.min(surfC * 0.7, 0.012), h: surfH }, a);
  const lt = (a: number) => oklchToRgba({ l: 0.16, c: Math.min(surfC * 0.85, 0.014), h: surfH }, a);
  const hi = isDark
    ? `inset 0 1px 0 ${oklchToRgba({ l: 0.96, c: Math.min(surfC * 0.9, 0.015), h: surfH }, 0.068)}`
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.9)';
  const cardShadow = isDark
    ? `0 1px 2px ${dk(0.36)}, 0 4px 12px -4px ${dk(0.42)}`
    : `0 1px 2px ${lt(0.055)}, 0 3px 10px -4px ${lt(0.085)}`;
  const floatShadow = isDark
    ? `0 1px 2px ${dk(0.38)}, 0 8px 24px -6px ${dk(0.54)}, 0 22px 48px -14px ${dk(0.46)}`
    : `0 1px 2px ${lt(0.05)}, 0 8px 20px -6px ${lt(0.11)}, 0 20px 44px -14px ${lt(0.10)}`;
  return { hi, cardShadow, floatShadow };
}

export function buildAnsiPalette(
  mode: ThemeMode,
  termBg: string,
  surfH: number,
  surfC: number,
  accentH: number,
  accentC: number,
  foreground: string,
  secondaryFg: string,
  mutedFg: string,
  primary: string,
  status: StatusTokens,
): AnsiPaletteTokens {
  const isDark = mode === 'dark';
  const pref: 'lighter' | 'darker' = isDark ? 'lighter' : 'darker';
  const cBase = clamp(accentC * 0.95, 0.095, 0.155);
  const L = isDark ? 0.72 : 0.46;
  const Lb = isDark ? 0.80 : 0.39;
  const minLc = isDark ? 56 : 62;
  const solve = (l: number, c: number, h: number, minW = 4.6) =>
    solveDualContrastOklch(termBg, { l, c, h: normalizeHue(h) }, minW, minLc, pref);

  const blue = solve(L, cBase, 252);
  const magenta = solve(L, cBase * 1.02, 316);
  const cyan = solve(L, cBase * 0.92, 204);
  const brightRed = solve(Lb, cBase * 1.1, 24);
  const brightGreen = solve(Lb, cBase * 1.05, 152);
  const brightYellow = solve(Lb, cBase * 1.02, 82);
  const brightBlue = solve(Lb, cBase * 1.08, 252);
  const brightMagenta = solve(Lb, cBase * 1.1, 316);
  const brightCyan = solve(Lb, cBase * 1.0, 204);

  const termL = hexToOklch(termBg).l;
  const darkBlackL = termL <= 0.145 ? clamp(termL + 0.065, 0.16, 0.22) : clamp(termL - 0.07, 0.07, 0.20);
  const darkBlack = oklchToHex({ l: darkBlackL, c: Math.min(surfC, 0.012), h: surfH });
  const lightWhite = solveDualContrastOklch(termBg, { l: 0.44, c: Math.min(surfC * 1.1, 0.014), h: surfH }, 4.6, 62, 'darker');
  const lightBrightWhite = solveDualContrastOklch(termBg, { l: 0.28, c: Math.min(surfC * 0.9, 0.012), h: surfH }, 7.0, 78, 'darker');

  return {
    black: isDark ? darkBlack : foreground,
    red: status.error,
    green: status.success,
    yellow: status.warning,
    blue,
    magenta,
    cyan,
    white: isDark ? secondaryFg : lightWhite,
    brightBlack: mutedFg,
    brightRed,
    brightGreen,
    brightYellow,
    brightBlue,
    brightMagenta,
    brightCyan,
    brightWhite: isDark ? foreground : lightBrightWhite,
    cursor: primary,
    selectionBg: oklchToRgba({ l: isDark ? 0.72 : 0.52, c: clamp(accentC, 0.04, 0.18), h: accentH }, isDark ? 0.26 : 0.20),
  };
}
