import fs from 'node:fs';
import path from 'node:path';
import { clamp, contrastRatio, generateThemeTokens, parseHexColor, rgbToHex, solveDualContrastOklch } from './oklch.js';
import { resolvePresetSyntax } from './preset-syntax.js';
import { getThemePreset, resolvePresetSeedForMode } from './presets.js';
import type { ThemeMode, ThemePresetId } from './types.js';

/**
 * Antigravity native Theme Plugin reserved labels (both modes, light-only, dark-only).
 * Any plugin theme declaring these labels is ignored by the host.
 */
export const RESERVED_ANTIGRAVITY_THEME_LABELS: ReadonlySet<string> = new Set([
  'Default', 'Catppuccin', 'Everforest', 'Gruvbox Material',
  'Default Light', 'Legacy Light', 'One Light', 'Solarized Light',
  'Default Dark', 'Legacy Dark', 'Dracula', 'Monokai', 'Nord',
  'One Dark Pro', 'Solarized Dark', 'Tokyo Night', 'Vesper',
]);

/**
 * All 14 dual-polarity Oasis flagships => 14 x 2 = 28 native themes (<= 32 official plugin cap).
 * Paired Dark + Light variants share one non-reserved display `label`.
 */
export const NATIVE_THEME_PRESET_IDS: readonly ThemePresetId[] = Object.freeze([
  'atelier', 'flexoki', 'nocturne', 'folio', 'inkslate', 'monolith', 'kanso',
  'ocean', 'kanagawa', 'rams', 'velvet', 'prism', 'celadon', 'aperture',
]);

export interface AntigravityNativeThemeJson {
  readonly id: string;
  readonly label: string;
  readonly mode: ThemeMode;
  readonly seeds: {
    readonly background: string;
    readonly foreground: string;
    readonly primary: string;
    readonly primaryForeground: string;
    readonly codeForeground: string;
    readonly sidebar: string;
    readonly card: string;
    readonly homeGlow: string;
    readonly border: string;
    readonly cardBorder: string;
    readonly link: string;
    readonly success: string;
    readonly warning: string;
    readonly error: string;
    readonly sidebarStrong: string;
    readonly cardStrong: string;
    readonly borderStrong: string;
    readonly cardBorderStrong: string;
  };
  readonly syntax: {
    readonly comment: string;
    readonly punctuation: string;
    readonly property: string;
    readonly deleted: string;
    readonly inserted: string;
    readonly tag: string;
    readonly constant: string;
    readonly number: string;
    readonly string: string;
    readonly attrName: string;
    readonly builtin: string;
    readonly operator: string;
    readonly variable: string;
    readonly attrValue: string;
    readonly keyword: string;
    readonly function: string;
    readonly className: string;
    readonly regex: string;
  };
}

export interface WriteNativeThemesResult {
  readonly dir: string;
  readonly count: number;
  readonly files: readonly string[];
}

function opaqueHex(hex: string): string {
  return rgbToHex(parseHexColor(hex));
}

function hexWithAlpha(hex: string, alpha01: number): string {
  const base = opaqueHex(hex);
  const a = clamp(Math.round(clamp(alpha01, 0, 1) * 255), 0, 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `${base}${a}`;
}

function ensureNativePrimaryFg(primaryHex: string, candidateHex: string): string {
  if (contrastRatio(candidateHex, primaryHex) >= 4.5) return opaqueHex(candidateHex);
  const whiteRatio = contrastRatio('#FFFFFF', primaryHex);
  const darkRatio = contrastRatio('#111214', primaryHex);
  return whiteRatio >= darkRatio ? '#FFFFFF' : '#111214';
}

function ensureAaAgainst(bgA: string, bgB: string, hex: string, isDark: boolean, minRatio = 4.5): string {
  const clean = opaqueHex(hex);
  if (contrastRatio(clean, bgA) >= minRatio && contrastRatio(clean, bgB) >= minRatio) return clean;
  const pref: 'lighter' | 'darker' = isDark ? 'lighter' : 'darker';
  const worstBg = contrastRatio(clean, bgA) <= contrastRatio(clean, bgB) ? bgA : bgB;
  const solved = solveDualContrastOklch(worstBg, { l: isDark ? 0.78 : 0.42, c: 0.08, h: 240 }, minRatio, isDark ? 55 : 60, pref);
  return opaqueHex(solved);
}

export function nativeThemeLabel(presetId: ThemePresetId): string {
  const preset = getThemePreset(presetId);
  const label = preset.name.startsWith('Oasis ') ? preset.name : `Oasis ${preset.name}`;
  if (RESERVED_ANTIGRAVITY_THEME_LABELS.has(label)) {
    return `Oasis ${preset.name} Edition`;
  }
  return label;
}

export function buildNativeAntigravityTheme(
  presetId: ThemePresetId,
  mode: ThemeMode,
): AntigravityNativeThemeJson {
  const isDark = mode === 'dark';
  const seed = resolvePresetSeedForMode(presetId, mode);
  const tokens = generateThemeTokens(seed);
  const syn = resolvePresetSyntax(presetId, isDark, tokens.syntax);

  const background = opaqueHex(tokens.surfaces.s1);
  const sidebar = opaqueHex(tokens.surfaces.s0);
  const card = opaqueHex(tokens.surfaces.s2);
  const cardStrong = opaqueHex(tokens.surfaces.s3);
  const foreground = opaqueHex(tokens.inks.foreground);
  const primary = opaqueHex(tokens.accent.primary);
  const primaryForeground = ensureNativePrimaryFg(primary, tokens.accent.primaryForeground);
  const codeForeground = ensureAaAgainst(background, card, tokens.inks.secondaryForeground, isDark, 4.5);
  const link = ensureAaAgainst(background, card, tokens.accent.link, isDark, 4.5);
  const success = ensureAaAgainst(background, card, tokens.status.success, isDark, 4.5);
  const warning = ensureAaAgainst(background, card, tokens.status.warning, isDark, 4.5);
  const error = ensureAaAgainst(background, card, tokens.status.error, isDark, 4.5);
  const borderBase = isDark ? '#EEF2FF' : '#151822';

  return {
    id: `oasis-${presetId}-${mode}`,
    label: nativeThemeLabel(presetId),
    mode,
    seeds: {
      background,
      foreground,
      primary,
      primaryForeground,
      codeForeground,
      sidebar,
      card,
      homeGlow: hexWithAlpha(primary, isDark ? 0.16 : 0.10),
      border: hexWithAlpha(borderBase, isDark ? 0.08 : 0.09),
      cardBorder: hexWithAlpha(borderBase, isDark ? 0.10 : 0.11),
      link,
      success,
      warning,
      error,
      sidebarStrong: sidebar,
      cardStrong,
      borderStrong: hexWithAlpha(borderBase, isDark ? 0.16 : 0.18),
      cardBorderStrong: hexWithAlpha(borderBase, isDark ? 0.20 : 0.22),
    },
    syntax: {
      comment: opaqueHex(syn.comment),
      punctuation: opaqueHex(syn.punct),
      property: opaqueHex(syn.property),
      deleted: error,
      inserted: success,
      tag: opaqueHex(syn.keyword),
      constant: opaqueHex(syn.number),
      number: opaqueHex(syn.number),
      string: opaqueHex(syn.string),
      attrName: opaqueHex(syn.property),
      builtin: opaqueHex(syn.type),
      operator: opaqueHex(syn.punct),
      variable: foreground,
      attrValue: opaqueHex(syn.string),
      keyword: opaqueHex(syn.keyword),
      function: opaqueHex(syn.fn),
      className: opaqueHex(syn.type),
      regex: opaqueHex(syn.string),
    },
  };
}

export function buildAllNativeAntigravityThemes(
  presetIds: readonly ThemePresetId[] = NATIVE_THEME_PRESET_IDS,
): AntigravityNativeThemeJson[] {
  const themes: AntigravityNativeThemeJson[] = [];
  for (const presetId of presetIds) {
    themes.push(buildNativeAntigravityTheme(presetId, 'dark'));
    themes.push(buildNativeAntigravityTheme(presetId, 'light'));
  }
  themes.sort((a, b) => a.id.localeCompare(b.id));
  if (themes.length > 32) {
    throw new Error(`Antigravity native theme plugins support at most 32 themes (got ${themes.length})`);
  }
  return themes;
}

export function writeNativeThemesDir(
  outDir: string,
  presetIds: readonly ThemePresetId[] = NATIVE_THEME_PRESET_IDS,
): WriteNativeThemesResult {
  fs.mkdirSync(outDir, { recursive: true });
  const themes = buildAllNativeAntigravityThemes(presetIds);
  const files: string[] = [];
  for (const theme of themes) {
    const fileName = `${theme.id}.json`;
    const filePath = path.join(outDir, fileName);
    const json = JSON.stringify(theme, null, 2) + '\n';
    if (Buffer.byteLength(json, 'utf8') > 64 * 1024) {
      throw new Error(`Native theme ${fileName} exceeds Antigravity 64 KiB limit`);
    }
    fs.writeFileSync(filePath, json, 'utf8');
    files.push(fileName);
  }
  return { dir: outDir, count: files.length, files };
}
