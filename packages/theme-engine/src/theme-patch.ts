import type { OasisConfigPatch, ThemePresetId } from '@agy-oasis/protocol';
import { getThemePreset, isThemePresetId } from './presets-meta.js';

// A preset owns color and surface defaults. Other preferences such as type
// weight and corner radius persist unless the caller explicitly supplies them.
export function presetThemeParams(preset: ThemePresetId, dark = false) {
  const meta = getThemePreset(preset);
  const seed = dark && meta.seeds ? meta.seeds.dark : meta.seed;
  return {
    mode: meta.adaptive ? 'auto' as const : seed.mode,
    baseL: seed.baseL, stepDeltaL: seed.stepDeltaL, accentHue: seed.accentHue, accentChroma: seed.accentChroma,
    surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth,
    inkWarmth: seed.inkWarmth ?? 0, contrast: seed.contrast, flatBorderless: Boolean(meta.flat),
    surfaceStyle: meta.flat ? 'flat' as const : 'layered' as const,
  };
}

export function presetColorPatch(preset: ThemePresetId, dark = false) {
  const { baseL, accentHue, accentChroma, ...rest } = presetThemeParams(preset, dark);
  return { preset, lightness: baseL, hue: accentHue, chroma: accentChroma, ...rest };
}

// HTTP and embedded Studio both speak the same flat slider format. The
// settings schema validates the converted patch before committing it.
export function buildThemeConfigPatch(body: Record<string, unknown>, currentPreset?: ThemePresetId): OasisConfigPatch {
  if (body.resetToNative === true) return { theme: { resetToNative: true } };
  const preset = isThemePresetId(body.preset) ? body.preset : undefined;
  const p: Record<string, unknown> = preset && preset !== currentPreset ? presetThemeParams(preset) : {};
  const numMap: ReadonlyArray<readonly [string, string]> = [
    ['hue', 'accentHue'], ['surfaceHue', 'surfaceHue'], ['chroma', 'accentChroma'], ['lightness', 'baseL'],
    ['stepDeltaL', 'stepDeltaL'], ['contrast', 'contrast'], ['surfaceChroma', 'surfaceChroma'], ['warmth', 'warmth'],
    ['inkWarmth', 'inkWarmth'], ['radiusScale', 'radiusScale'], ['fontWeightScale', 'fontWeightScale'], ['codeFontSizePx', 'codeFontSizePx'],
  ];
  for (const [src, dst] of numMap) if (Number.isFinite(body[src])) p[dst] = body[src];
  for (const k of ['mode', 'glassMaterial', 'ambientWash', 'syntaxStyle', 'composerFocusStyle', 'proseAccent', 'userBubbleStyle', 'fontFamily', 'monoFontFamily', 'italicFontFamily', 'fontFeatures'] as const) {
    if (typeof body[k] === 'string') p[k] = body[k];
  }
  for (const k of ['circadianWarmth', 'compactLayout', 'userBubbleTint', 'surfaceGrain', 'editorialHeadings', 'ligatures', 'italicComments', 'italicKeywords', 'fontThicken', 'applyMonoToUi'] as const) {
    if (typeof body[k] === 'boolean') p[k] = body[k];
  }
  if (typeof body.surfaceStyle === 'string') { p.surfaceStyle = body.surfaceStyle; p.flatBorderless = body.surfaceStyle === 'flat'; }
  if (typeof body.flatBorderless === 'boolean' && typeof body.surfaceStyle !== 'string') { p.flatBorderless = body.flatBorderless; p.surfaceStyle = body.flatBorderless ? 'flat' : 'layered'; }
  return {
    theme: {
      ...(typeof body.applyToHost === 'boolean' ? { applyToHost: body.applyToHost } : {}),
      ...(typeof body.applyTypographyToHost === 'boolean' ? { applyTypographyToHost: body.applyTypographyToHost } : {}),
      ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
      ...(typeof body.borderBeamEnabled === 'boolean' ? { borderBeamEnabled: body.borderBeamEnabled } : {}),
      ...(typeof body.perimeterRingEnabled === 'boolean' ? { perimeterRingEnabled: body.perimeterRingEnabled } : {}),
      ...(preset ? { preset } : {}),
      ...(typeof body.customCssTheme === 'string' ? { customCssThemeId: body.customCssTheme } : {}),
      ...(Object.keys(p).length ? { params: p } : {}),
    },
  };
}
