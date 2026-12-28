import type { LinearRgbColor, OklchColor, RgbColor } from './types.js';
export { generateThemeTokens } from './token-generator.js';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

export function normalizeHue(hue: number): number {
  if (!Number.isFinite(hue)) return 0;
  return ((hue % 360) + 360) % 360;
}

export function srgbChannelToLinear(channel01: number): number {
  const c = clamp(channel01, 0, 1);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgbChannel(linear: number): number {
  const c = clamp(linear, 0, 1);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function parseHexColor(hex: string): RgbColor {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = Number.parseInt(cleaned[0]! + cleaned[0]!, 16);
    const g = Number.parseInt(cleaned[1]! + cleaned[1]!, 16);
    const b = Number.parseInt(cleaned[2]! + cleaned[2]!, 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
      throw new Error(`Invalid hex color: ${hex}`);
    }
    return { r, g, b };
  }
  if (cleaned.length === 6) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
      throw new Error(`Invalid hex color: ${hex}`);
    }
    return { r, g, b };
  }
  throw new Error(`Invalid hex color: ${hex}`);
}

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (v: number): string =>
    clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function oklchToLinearRgb(color: OklchColor): LinearRgbColor {
  const L = clamp(color.l, 0, 1);
  const C = Math.max(0, color.c);
  const hRad = normalizeHue(color.h) * DEG_TO_RAD;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return {
    r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  };
}

export function isInSrgbGamut(lin: LinearRgbColor, eps = 1e-6): boolean {
  return (
    lin.r >= -eps && lin.r <= 1 + eps &&
    lin.g >= -eps && lin.g <= 1 + eps &&
    lin.b >= -eps && lin.b <= 1 + eps
  );
}

export function oklchToRgb(color: OklchColor): RgbColor {
  const L = clamp(color.l, 0, 1);
  const H = normalizeHue(color.h);
  const C = Math.max(0, color.c);
  let lin = oklchToLinearRgb({ l: L, c: C, h: H });

  if (!isInSrgbGamut(lin)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) * 0.5;
      const probe = oklchToLinearRgb({ l: L, c: mid, h: H });
      if (isInSrgbGamut(probe)) {
        lo = mid;
        lin = probe;
      } else {
        hi = mid;
      }
    }
    if (!isInSrgbGamut(lin)) {
      lin = oklchToLinearRgb({ l: L, c: lo, h: H });
    }
  }

  return {
    r: Math.round(linearToSrgbChannel(lin.r) * 255),
    g: Math.round(linearToSrgbChannel(lin.g) * 255),
    b: Math.round(linearToSrgbChannel(lin.b) * 255)
  };
}

export function oklchToHex(color: OklchColor): string {
  return rgbToHex(oklchToRgb(color));
}

export function oklchToRgba(color: OklchColor, alpha = color.alpha ?? 1): string {
  const rgb = oklchToRgb(color);
  const a = Math.round(clamp(alpha, 0, 1) * 1000) / 1000;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
}

export function rgbToOklch(rgb: RgbColor): OklchColor {
  const r = srgbChannelToLinear(rgb.r / 255);
  const g = srgbChannelToLinear(rgb.g / 255);
  const b = srgbChannelToLinear(rgb.b / 255);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;

  const C = Math.hypot(a, bb);
  const H = C < 1e-7 ? 0 : normalizeHue(Math.atan2(bb, a) * RAD_TO_DEG);
  return { l: clamp(L, 0, 1), c: C, h: H };
}

export function hexToOklch(hex: string): OklchColor {
  return rgbToOklch(parseHexColor(hex));
}

export function relativeLuminance(rgb: RgbColor): number {
  const r = srgbChannelToLinear(rgb.r / 255);
  const g = srgbChannelToLinear(rgb.g / 255);
  const b = srgbChannelToLinear(rgb.b / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(colorA: string | RgbColor, colorB: string | RgbColor): number {
  const rgbA = typeof colorA === 'string' ? parseHexColor(colorA) : colorA;
  const rgbB = typeof colorB === 'string' ? parseHexColor(colorB) : colorB;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  const hi = Math.max(lumA, lumB);
  const lo = Math.min(lumA, lumB);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Adjusts OKLCH lightness (preserving hue) until WCAG contrast ratio against `bgHex`
 * is at least `minRatio`.
 */
export function solveContrastOklch(
  bgHex: string,
  candidate: OklchColor,
  minRatio: number,
  prefer?: 'lighter' | 'darker'
): string {
  const initialHex = oklchToHex(candidate);
  if (contrastRatio(initialHex, bgHex) >= minRatio) {
    return initialHex;
  }

  const whiteContrast = contrastRatio('#FFFFFF', bgHex);
  const blackContrast = contrastRatio('#000000', bgHex);
  let targetL: number;
  if (prefer === 'lighter' && whiteContrast >= minRatio) {
    targetL = 1;
  } else if (prefer === 'darker' && blackContrast >= minRatio) {
    targetL = 0;
  } else {
    targetL = whiteContrast >= blackContrast ? 1 : 0;
  }

  const startL = clamp(candidate.l, 0, 1);
  let nearL = startL;
  let farL = targetL;
  let bestHex = targetL === 1 ? '#FFFFFF' : '#000000';

  const makeAtL = (l: number): string => {
    const edge = Math.max(0, (Math.abs(l - 0.5) - 0.34) / 0.16);
    const chromaTaper = 1 - edge * edge * 0.65;
    return oklchToHex({ l, c: candidate.c * clamp(chromaTaper, 0.15, 1), h: candidate.h });
  };

  for (let i = 0; i < 20; i++) {
    const mid = (nearL + farL) * 0.5;
    const probe = makeAtL(mid);
    if (contrastRatio(probe, bgHex) >= minRatio) {
      bestHex = probe;
      farL = mid;
    } else {
      nearL = mid;
    }
  }
  return bestHex;
}

/**
 * Computes APCA-W3 (0.0.98G-4g) perceptual lightness contrast `Lc` in `[-108, +106]`.
 * Positive values indicate dark text on light background; negative values indicate light text on dark background.
 */
export function apcaContrast(textColor: string | RgbColor, bgColor: string | RgbColor): number {
  const txt = typeof textColor === 'string' ? parseHexColor(textColor) : textColor;
  const bg = typeof bgColor === 'string' ? parseHexColor(bgColor) : bgColor;
  const lin = (c: number): number => Math.pow(clamp(c, 0, 255) / 255, 2.4);
  let yTxt = 0.2126729 * lin(txt.r) + 0.7151522 * lin(txt.g) + 0.0721750 * lin(txt.b);
  let yBg = 0.2126729 * lin(bg.r) + 0.7151522 * lin(bg.g) + 0.0721750 * lin(bg.b);
  if (yTxt < 0.022) yTxt += Math.pow(0.022 - yTxt, 1.414);
  if (yBg < 0.022) yBg += Math.pow(0.022 - yBg, 1.414);
  if (Math.abs(yBg - yTxt) < 0.0005) return 0;
  if (yBg > yTxt) {
    const sapc = (Math.pow(yBg, 0.56) - Math.pow(yTxt, 0.57)) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  }
  const sapc = (Math.pow(yBg, 0.65) - Math.pow(yTxt, 0.62)) * 1.14;
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
}

/**
 * Adjusts OKLCH lightness (preserving hue) until both WCAG contrast >= `minWcag`
 * and APCA `|Lc|` >= `minAbsLc` against `bgHex`.
 */
export function solveDualContrastOklch(
  bgHex: string,
  candidate: OklchColor,
  minWcag: number,
  minAbsLc: number,
  prefer?: 'lighter' | 'darker',
): string {
  const passes = (hex: string): boolean =>
    (minWcag <= 0 || contrastRatio(hex, bgHex) >= minWcag) &&
    (minAbsLc <= 0 || Math.abs(apcaContrast(hex, bgHex)) >= minAbsLc);

  const initialHex = oklchToHex(candidate);
  if (passes(initialHex)) return initialHex;

  const whiteOk = passes('#FFFFFF');
  const blackOk = passes('#000000');
  if (!whiteOk && !blackOk && minWcag > 0 && minAbsLc > 0) {
    return solveContrastOklch(bgHex, candidate, minWcag, prefer);
  }
  const whiteScore = Math.abs(apcaContrast('#FFFFFF', bgHex));
  const blackScore = Math.abs(apcaContrast('#000000', bgHex));
  let targetL: number;
  if (prefer === 'lighter' && whiteOk) targetL = 1;
  else if (prefer === 'darker' && blackOk) targetL = 0;
  else if (whiteOk !== blackOk) targetL = whiteOk ? 1 : 0;
  else targetL = whiteScore >= blackScore ? 1 : 0;

  const makeAtL = (l: number): string => {
    const edge = Math.max(0, (Math.abs(l - 0.5) - 0.34) / 0.16);
    const chromaTaper = 1 - edge * edge * 0.65;
    return oklchToHex({ l, c: candidate.c * clamp(chromaTaper, 0.15, 1), h: candidate.h });
  };

  let nearL = clamp(candidate.l, 0, 1);
  let farL = targetL;
  let bestHex = targetL === 1 ? '#FFFFFF' : '#000000';
  for (let i = 0; i < 20; i++) {
    const mid = (nearL + farL) * 0.5;
    const probe = makeAtL(mid);
    if (passes(probe)) {
      bestHex = probe;
      farL = mid;
    } else {
      nearL = mid;
    }
  }
  return bestHex;
}

export function solveApcaOklch(
  bgHex: string,
  candidate: OklchColor,
  minAbsLc: number,
  prefer?: 'lighter' | 'darker',
): string {
  return solveDualContrastOklch(bgHex, candidate, 0, minAbsLc, prefer);
}
