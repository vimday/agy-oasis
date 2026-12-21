import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateThemeTokens, hexToOklch, solveContrastOklch } from './oklch.js';
import { THEME_PRESETS, getThemePreset, seedFromOklchParams } from './presets.js';
import type { OklchThemeSeed, ThemeConfig, ThemeMode, ThemePresetId } from './types.js';

export interface AgyCliThemeJson {
  name: string;
  base: ThemeMode;
  polarity: ThemeMode;
  paintScreen: boolean;
  colors: {
    bg: string;
    fg: string;
    accent: string;
    muted: string;
    dim: string;
    border: string;
    userFg: string;
  };
  code: {
    keyword: string;
    string: string;
    comment: string;
    function: string;
    number: string;
    type: string;
  };
}

export interface SyncAgyCliThemesOptions {
  cliDataDir: string;
  currentTheme?: ThemeConfig;
  includePresets?: boolean;
  systemMode?: ThemeMode;
  paintScreen?: boolean;
}

export interface SyncAgyCliThemesResult {
  dir: string;
  written: string[];
  unchanged: number;
  totalFiles: number;
  currentName: string | null;
}

export function buildAgyCliThemeJson(
  seed: OklchThemeSeed,
  name: string,
  options: { paintScreen?: boolean } = {},
): AgyCliThemeJson {
  const tokens = generateThemeTokens(seed);
  const bg = tokens.surfaces.s1;
  const inkPref: 'lighter' | 'darker' = seed.mode === 'dark' ? 'lighter' : 'darker';
  const fnColor = solveContrastOklch(bg, hexToOklch(tokens.beamOrb.stops[1]), 4.6, inkPref);
  const typeColor = solveContrastOklch(bg, hexToOklch(tokens.beamOrb.stops[2]), 4.6, inkPref);

  return {
    name,
    base: seed.mode,
    polarity: seed.mode,
    paintScreen: options.paintScreen !== false,
    colors: {
      bg,
      fg: tokens.inks.foreground,
      accent: tokens.accent.primary,
      muted: tokens.inks.mutedForeground,
      dim: tokens.inks.placeholder,
      border: tokens.surfaces.s4,
      userFg: tokens.accent.link,
    },
    code: {
      keyword: tokens.accent.primary,
      string: tokens.status.success,
      comment: tokens.inks.mutedForeground,
      function: fnColor,
      number: tokens.status.warning,
      type: typeColor,
    },
  };
}

export function buildAgyCliPresetTheme(
  presetId: ThemePresetId,
  options: { paintScreen?: boolean } = {},
): AgyCliThemeJson {
  const preset = getThemePreset(presetId);
  return buildAgyCliThemeJson(preset.seed, `Oasis ${preset.name}`, options);
}

function writeJsonIfChanged(filePath: string, payload: AgyCliThemeJson): boolean {
  const next = JSON.stringify(payload, null, 2) + '\n';
  try {
    if (existsSync(filePath) && readFileSync(filePath, 'utf8') === next) {
      return false;
    }
  } catch {
    // Re-write on unreadable target
  }
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, next, { encoding: 'utf8', mode: 0o644 });
  renameSync(tmpPath, filePath);
  return true;
}

/**
 * Exports Oasis's 14 OKLCH presets and optional live `Oasis Current` theme into
 * `agy` CLI's native themes directory (`~/.gemini/antigravity-cli/themes/`).
 * Only touches `oasis-*.json` files; leaves user themes and `settings.json` untouched.
 */
export function syncAgyCliThemes(options: SyncAgyCliThemesOptions): SyncAgyCliThemesResult {
  const dir = join(options.cliDataDir, 'themes');
  mkdirSync(dir, { recursive: true, mode: 0o755 });

  const written: string[] = [];
  let unchanged = 0;
  let totalFiles = 0;
  const paintScreen = options.paintScreen !== false;

  if (options.includePresets !== false) {
    for (const preset of THEME_PRESETS) {
      totalFiles += 1;
      const filename = `oasis-${preset.id}.json`;
      const payload = buildAgyCliThemeJson(preset.seed, `Oasis ${preset.name}`, { paintScreen });
      if (writeJsonIfChanged(join(dir, filename), payload)) written.push(filename);
      else unchanged += 1;
    }
  }

  let currentName: string | null = null;
  if (options.currentTheme) {
    totalFiles += 1;
    const seed = seedFromOklchParams(options.currentTheme.params, {
      presetId: options.currentTheme.preset,
      systemMode: options.systemMode,
    });
    currentName = 'Oasis Current';
    const filename = 'oasis-current.json';
    const payload = buildAgyCliThemeJson(seed, currentName, { paintScreen });
    if (writeJsonIfChanged(join(dir, filename), payload)) written.push(filename);
    else unchanged += 1;
  }

  return { dir, written, unchanged, totalFiles, currentName };
}
