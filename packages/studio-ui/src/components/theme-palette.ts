import {
  AMBIENT_WASHES, COMPOSER_FOCUS_STYLES, GLASS_MATERIALS, PROSE_ACCENTS, SURFACE_STYLES, SYNTAX_STYLES, USER_BUBBLE_STYLES,
  normalizeUserBubbleStyle,
  type ThemePresetId,
} from '@agy-oasis/protocol/browser';
import { clamp, presetColorPatch, isThemePresetId, resolveSurfaceStyle } from '@agy-oasis/theme-engine';
import type { ThemeParams } from '../types.js';

export { presetColorPatch };

// This allowlist also bounds sharing, comparison and undo. Host opt-ins, fonts
// and custom CSS always belong to the local workspace.
type ColorKey = keyof ReturnType<typeof presetColorPatch>;
type StyleKey = 'radiusScale' | 'circadianWarmth' | 'compactLayout' | 'userBubbleTint' | 'userBubbleStyle' | 'glassMaterial'
  | 'ambientWash' | 'syntaxStyle' | 'composerFocusStyle' | 'proseAccent' | 'surfaceGrain' | 'editorialHeadings';
export type Palette = Required<Pick<ThemeParams, ColorKey | StyleKey>>;

export function presetPatch(preset: ThemePresetId, dark = false): Palette {
  return {
    ...presetColorPatch(preset, dark), radiusScale: 1, circadianWarmth: false, compactLayout: false, userBubbleTint: true,
    userBubbleStyle: 'editorial', glassMaterial: 'liquid', ambientWash: 'subtle', syntaxStyle: 'preset', composerFocusStyle: 'auto',
    proseAccent: 'balanced', surfaceGrain: false, editorialHeadings: false,
  };
}

export function paletteOf(theme: ThemeParams): Palette {
  const out = presetPatch(theme.preset);
  for (const key of Object.keys(out) as (keyof Palette)[]) {
    if (theme[key] !== undefined) Object.assign(out, { [key]: theme[key] });
  }
  out.userBubbleStyle = normalizeUserBubbleStyle(out.userBubbleStyle) ?? 'editorial';
  out.surfaceStyle = resolveSurfaceStyle(theme.surfaceStyle, theme.flatBorderless, theme.preset);
  out.flatBorderless = out.surfaceStyle === 'flat';
  return out;
}

export function differs(from: Palette, to: Palette): boolean {
  return (Object.keys(from) as (keyof Palette)[]).some(k => from[k] !== to[k]);
}

const numbers = [
  ['h', 'hue', 0, 360], ['c', 'chroma', 0, 0.32], ['l', 'lightness', 0.08, 0.99],
  ['k', 'contrast', 0.8, 1.5], ['w', 'warmth', -1, 1], ['sc', 'surfaceChroma', 0, 0.08],
  ['r', 'radiusScale', 0.5, 1.8], ['sh', 'surfaceHue', 0, 360], ['dl', 'stepDeltaL', 0.005, 0.08],
  ['iw', 'inkWarmth', -0.5, 1],
] as const;
const flags = [
  ['sg', 'surfaceGrain'], ['eh', 'editorialHeadings'], ['cw', 'circadianWarmth'],
  ['bt', 'userBubbleTint'], ['cl', 'compactLayout'],
] as const;
const choices = [
  ['m', 'mode', ['auto', 'light', 'dark']], ['s', 'surfaceStyle', SURFACE_STYLES],
  ['g', 'glassMaterial', GLASS_MATERIALS], ['a', 'ambientWash', AMBIENT_WASHES],
  ['y', 'syntaxStyle', SYNTAX_STYLES], ['f', 'composerFocusStyle', COMPOSER_FOCUS_STYLES], ['pa', 'proseAccent', PROSE_ACCENTS],
  ['bs', 'userBubbleStyle', USER_BUBBLE_STYLES],
] as const;

// Share persisted parameters. A live preview may have already flipped polarity
// or applied a circadian tint, neither of which should be baked in twice.
export function encodeThemeShareCode(theme: ThemeParams): string {
  const palette = paletteOf(theme);
  const payload: Record<string, string | number> = { v: 1, p: palette.preset };
  for (const [key, field] of numbers) payload[key] = palette[field];
  for (const [key, field] of flags) payload[key] = Number(palette[field]);
  for (const [key, field] of choices) payload[key] = palette[field];
  return 'oasis1:' + btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeThemeShareCode(raw: string): Palette | null {
  const s = raw.trim();
  if (!s.startsWith('oasis1:') || s.length > 768) return null;
  try {
    const d: Record<string, unknown> = JSON.parse(atob(s.slice(7).replace(/-/g, '+').replace(/_/g, '/')));
    if (d.v !== 1 || typeof d.p !== 'string' || !isThemePresetId(d.p)) return null;
    // Older codes carried the visible lightness, but omitted the corresponding
    // surface hue, elevation step, ink warmth and switches at their defaults.
    const out = presetPatch(d.p, typeof d.l === 'number' ? d.l < 0.5 : d.m === 'dark');
    for (const [key, field, min, max] of numbers) {
      const value = d[key];
      if (value === undefined) continue;
      if (typeof value !== 'number' || !Number.isFinite(value)) return null;
      out[field] = clamp(value, min, max);
    }
    for (const [key, field] of flags) {
      const value = d[key];
      if (value === undefined) continue;
      if (value !== 0 && value !== 1 && typeof value !== 'boolean') return null;
      out[field] = Boolean(value);
    }
    for (const [key, field, options] of choices) {
      const value = d[key];
      if (value === undefined) continue;
      const norm = field === 'userBubbleStyle' ? normalizeUserBubbleStyle(value) : value;
      if (typeof norm !== 'string' || !(options as readonly string[]).includes(norm)) return null;
      Object.assign(out, { [field]: norm });
    }
    out.flatBorderless = out.surfaceStyle === 'flat';
    return out;
  } catch {
    return null;
  }
}
