import fs from 'node:fs';
import path from 'node:path';
import { clamp, contrastRatio, generateThemeTokens, hexToOklch, oklchToHex, parseHexColor, rgbToHex, solveDualContrastOklch } from './oklch.js';
import { applySyntaxStyle, isFlatMaterialPreset, resolvePresetSyntax } from './preset-syntax.js';
import { getThemePreset, resolvePresetSeedForMode, resolveSeedFromPreset } from './presets.js';
import type { OklchThemeSeed, ThemeMode, ThemePresetId } from './types.js';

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

export interface NativeThemeSpec {
  readonly presetId: ThemePresetId;
  readonly mode: ThemeMode;
}

/**
 * Primary Marketplace pack (`agy-oasis-themes`): 32 themes (exact official Antigravity plugin cap).
 * 14 dual-polarity Oasis flagships (28) + 4 curated single-polarity signatures (`onyx`, `washi`, `travertine`, `verdigris`).
 */
export const MARKETPLACE_PRIMARY_ENTRIES: readonly NativeThemeSpec[] = Object.freeze([
  ...NATIVE_THEME_PRESET_IDS.flatMap((presetId): NativeThemeSpec[] => [
    { presetId, mode: 'dark' },
    { presetId, mode: 'light' },
  ]),
  { presetId: 'onyx', mode: 'dark' },
  { presetId: 'washi', mode: 'light' },
  { presetId: 'travertine', mode: 'light' },
  { presetId: 'verdigris', mode: 'dark' },
]);

/**
 * Editions Marketplace pack (`agy-oasis-themes-editions`): remaining 24 single-polarity themes
 * completing 100% native zero-CDP parity across all 42 Oasis theme families (32 + 24 = 56 themes).
 */
export const MARKETPLACE_EDITIONS_ENTRIES: readonly NativeThemeSpec[] = Object.freeze([
  { presetId: 'mist', mode: 'light' },
  { presetId: 'alabaster', mode: 'light' },
  { presetId: 'latte', mode: 'light' },
  { presetId: 'solarized', mode: 'light' },
  { presetId: 'sakura', mode: 'light' },
  { presetId: 'porcelain', mode: 'light' },
  { presetId: 'matcha', mode: 'light' },
  { presetId: 'palenight', mode: 'dark' },
  { presetId: 'oceanic', mode: 'dark' },
  { presetId: 'darker', mode: 'dark' },
  { presetId: 'moss', mode: 'dark' },
  { presetId: 'obsidian', mode: 'dark' },
  { presetId: 'vesper', mode: 'dark' },
  { presetId: 'spacewalk', mode: 'dark' },
  { presetId: 'cyberpunk', mode: 'dark' },
  { presetId: 'dracula', mode: 'dark' },
  { presetId: 'tokyonight', mode: 'dark' },
  { presetId: 'nord', mode: 'dark' },
  { presetId: 'catppuccin', mode: 'dark' },
  { presetId: 'gruvbox', mode: 'dark' },
  { presetId: 'rosepine', mode: 'dark' },
  { presetId: 'carbon', mode: 'dark' },
  { presetId: 'bordeaux', mode: 'dark' },
  { presetId: 'titanium', mode: 'dark' },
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

function ensureAaAgainst(bgs: readonly string[], hex: string, isDark: boolean, minRatio = 4.5): string {
  let solved = opaqueHex(hex);
  const pref: 'lighter' | 'darker' = isDark ? 'lighter' : 'darker';
  for (let pass = 0; pass < 2; pass++) {
    let worstBg = bgs[0]!, worstR = contrastRatio(solved, worstBg);
    for (let i = 1; i < bgs.length; i++) { const r = contrastRatio(solved, bgs[i]!); if (r < worstR) { worstR = r; worstBg = bgs[i]!; } }
    if (worstR >= minRatio) break;
    const orig = hexToOklch(solved);
    solved = opaqueHex(solveDualContrastOklch(worstBg, { l: orig.l, c: clamp(orig.c, 0.02, 0.16), h: orig.h }, minRatio, isDark ? 55 : 60, pref));
  }
  return solved;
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
  seedOverrides?: Partial<OklchThemeSeed>,
  customLabel?: string,
  customId?: string,
): AntigravityNativeThemeJson {
  const isDark = mode === 'dark';
  const baseSeed = resolvePresetSeedForMode(presetId, mode);
  const seed = seedOverrides ? { ...resolveSeedFromPreset(presetId, { ...baseSeed, ...seedOverrides }), mode } : { ...baseSeed, mode };
  const tokens = generateThemeTokens(seed);
  const isFlat = isFlatMaterialPreset(presetId);
  const lightHighKey = !isDark && hexToOklch(tokens.surfaces.s2).l < hexToOklch(tokens.surfaces.s1).l;
  const background = opaqueHex(lightHighKey && !isFlat ? tokens.surfaces.s2 : tokens.surfaces.s1);
  const sidebar = isFlat ? background : opaqueHex(tokens.surfaces.s0);
  const sbOk = hexToOklch(sidebar);
  const sidebarStrong = opaqueHex(oklchToHex({
    l: isDark ? (sbOk.l < 0.16 ? sbOk.l + 0.026 : Math.max(0.08, sbOk.l - 0.024)) : (sbOk.l <= 0.85 ? sbOk.l + 0.024 : sbOk.l - 0.022),
    c: sbOk.c, h: sbOk.h,
  }));
  const card = opaqueHex(lightHighKey ? tokens.surfaces.s3 : tokens.surfaces.s2);
  const cardOk = hexToOklch(card);
  const rawCardStrong = opaqueHex(tokens.surfaces.s3);
  let cardStrong = rawCardStrong.toLowerCase() !== card.toLowerCase() && rawCardStrong.toLowerCase() !== background.toLowerCase()
    ? rawCardStrong
    : opaqueHex(oklchToHex({
      l: isDark ? Math.min(0.42, cardOk.l + 0.030) : (cardOk.l <= 0.976 ? Math.min(1, cardOk.l + 0.024) : cardOk.l - 0.022),
      c: cardOk.c, h: cardOk.h,
    }));
  if (cardStrong.toLowerCase() === background.toLowerCase() || cardStrong.toLowerCase() === card.toLowerCase()) {
    cardStrong = opaqueHex(oklchToHex({ l: isDark ? Math.min(0.44, cardOk.l + 0.045) : Math.max(0.84, cardOk.l - 0.036), c: cardOk.c, h: cardOk.h }));
  }
  const aaBgs = [background, card, sidebarStrong, cardStrong];
  const foreground = opaqueHex(tokens.inks.foreground);
  const primary = ensureAaAgainst(aaBgs, tokens.accent.primary, isDark, 4.5);
  const rawSyn = resolvePresetSyntax(presetId, isDark, tokens.syntax);
  const syn = applySyntaxStyle(rawSyn, 'preset', background, foreground, tokens.inks.mutedForeground, primary, isDark);
  const primaryForeground = ensureNativePrimaryFg(primary, tokens.accent.primaryForeground);
  const codeForeground = ensureAaAgainst(aaBgs, tokens.inks.secondaryForeground, isDark, 4.5);
  const link = ensureAaAgainst(aaBgs, tokens.accent.link, isDark, 4.5);
  const success = ensureAaAgainst(aaBgs, tokens.status.success, isDark, 4.5);
  const warning = ensureAaAgainst(aaBgs, tokens.status.warning, isDark, 4.5);
  const error = ensureAaAgainst(aaBgs, tokens.status.error, isDark, 4.5);
  const surfOk = hexToOklch(background);
  const borderBase = oklchToHex(isDark
    ? { l: 0.94, c: Math.min(surfOk.c * 0.9, 0.018), h: surfOk.h }
    : { l: 0.24, c: Math.min(surfOk.c * 1.1, 0.022), h: surfOk.h });
  const borderAlpha = isFlat ? (isDark ? 0.03 : 0.035) : (isDark ? 0.08 : 0.09);
  const cardBorderAlpha = isFlat ? (isDark ? 0.03 : 0.04) : (isDark ? 0.10 : 0.11);
  const rawLabel = customLabel?.trim() || nativeThemeLabel(presetId);
  const safeLabel = RESERVED_ANTIGRAVITY_THEME_LABELS.has(rawLabel) ? `Oasis ${rawLabel}` : rawLabel;

  return {
    id: customId?.trim() || `oasis-${presetId}-${mode}`,
    label: safeLabel,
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
      border: hexWithAlpha(borderBase, borderAlpha),
      cardBorder: hexWithAlpha(borderBase, cardBorderAlpha),
      link,
      success,
      warning,
      error,
      sidebarStrong,
      cardStrong,
      borderStrong: hexWithAlpha(borderBase, isFlat ? (isDark ? 0.07 : 0.08) : (isDark ? 0.16 : 0.18)),
      cardBorderStrong: hexWithAlpha(borderBase, isFlat ? (isDark ? 0.09 : 0.10) : (isDark ? 0.20 : 0.22)),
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

export function buildNativeThemeEntries(entries: readonly NativeThemeSpec[]): AntigravityNativeThemeJson[] {
  const themes = entries.map((e) => buildNativeAntigravityTheme(e.presetId, e.mode));
  themes.sort((a, b) => a.id.localeCompare(b.id));
  if (themes.length > 32) {
    throw new Error(`Antigravity native theme plugins support at most 32 themes (got ${themes.length})`);
  }
  return themes;
}

export function buildAllNativeAntigravityThemes(
  presetIds: readonly ThemePresetId[] = NATIVE_THEME_PRESET_IDS,
): AntigravityNativeThemeJson[] {
  return buildNativeThemeEntries(
    presetIds.flatMap((presetId): NativeThemeSpec[] => [
      { presetId, mode: 'dark' },
      { presetId, mode: 'light' },
    ]),
  );
}

function writeThemeJsonFiles(outDir: string, themes: readonly AntigravityNativeThemeJson[]): WriteNativeThemesResult {
  fs.mkdirSync(outDir, { recursive: true });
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

export function writeNativeThemePack(outDir: string, entries: readonly NativeThemeSpec[]): WriteNativeThemesResult {
  return writeThemeJsonFiles(outDir, buildNativeThemeEntries(entries));
}

export function writeNativeThemesDir(
  outDir: string,
  presetIds: readonly ThemePresetId[] = NATIVE_THEME_PRESET_IDS,
): WriteNativeThemesResult {
  return writeThemeJsonFiles(outDir, buildAllNativeAntigravityThemes(presetIds));
}

export interface ExportCustomNativeThemeOptions {
  outDir: string;
  presetId: ThemePresetId;
  mode: ThemeMode | 'both';
  seedOverrides?: Partial<OklchThemeSeed>;
  pluginName?: string;
  version?: string;
}

export function exportCustomNativeThemePlugin(opts: ExportCustomNativeThemeOptions): WriteNativeThemesResult & { manifestPath: string } {
  const pluginName = opts.pluginName?.trim() || 'agy-oasis-custom-themes';
  const modes: ThemeMode[] = opts.mode === 'both' ? ['dark', 'light'] : [opts.mode];
  const themes = modes.map((mode) =>
    buildNativeAntigravityTheme(opts.presetId, mode, opts.seedOverrides, `${nativeThemeLabel(opts.presetId)} Custom`, `oasis-custom-${opts.presetId}-${mode}`),
  );
  fs.mkdirSync(opts.outDir, { recursive: true });
  const written = writeThemeJsonFiles(path.join(opts.outDir, 'themes'), themes);
  const manifestPath = path.join(opts.outDir, 'plugin.json');
  const manifest = {
    name: pluginName,
    displayName: 'Oasis Custom Theme',
    version: opts.version || '1.0.0',
    description: `Zero-CDP Antigravity native theme exported from Oasis (${opts.presetId}, ${opts.mode}).`,
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { ...written, dir: opts.outDir, manifestPath };
}
