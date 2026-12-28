import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateThemeTokens, hexToOklch, solveContrastOklch } from './oklch.js';
import { isFlatMaterialPreset, resolvePresetSyntax } from './preset-syntax.js';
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
  action?: 'export' | 'refresh' | 'stop';
  systemMode?: ThemeMode;
  paintScreen?: boolean;
}

export interface SyncAgyCliThemesResult {
  dir: string;
  enabled: boolean;
  conflicts: string[];
  written: string[];
  unchanged: number;
  totalFiles: number;
  currentName: string | null;
}

export function buildAgyCliThemeJson(
  seed: OklchThemeSeed,
  name: string,
  options: { paintScreen?: boolean; themeId?: string; flatBorderless?: boolean } = {},
): AgyCliThemeJson {
  const tokens = generateThemeTokens(seed);
  const bg = tokens.surfaces.s1;
  const inkPref: 'lighter' | 'darker' = seed.mode === 'dark' ? 'lighter' : 'darker';
  const fnColor = solveContrastOklch(bg, hexToOklch(tokens.beamOrb.stops[1]), 4.6, inkPref);
  const typeColor = solveContrastOklch(bg, hexToOklch(tokens.beamOrb.stops[2]), 4.6, inkPref);
  const syn = resolvePresetSyntax(options.themeId, seed.mode === 'dark', {
    comment: tokens.inks.mutedForeground,
    keyword: tokens.accent.primary,
    string: tokens.status.success,
    number: tokens.status.warning,
    fn: fnColor,
    type: typeColor,
    property: tokens.accent.link,
    punct: tokens.inks.mutedForeground,
  });
  const flat = options.flatBorderless ?? isFlatMaterialPreset(options.themeId);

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
      border: flat ? (seed.mode === 'dark' ? tokens.surfaces.s2 : tokens.surfaces.s0) : tokens.surfaces.s4,
      userFg: tokens.accent.link,
    },
    code: {
      keyword: syn.keyword,
      string: syn.string,
      comment: syn.comment,
      function: syn.fn,
      number: syn.number,
      type: syn.type,
    },
  };
}

export function buildAgyCliPresetTheme(
  presetId: ThemePresetId,
  options: { paintScreen?: boolean } = {},
): AgyCliThemeJson {
  const preset = getThemePreset(presetId);
  return buildAgyCliThemeJson(preset.seed, `Oasis ${preset.name}`, {
    ...options,
    themeId: presetId,
    flatBorderless: preset.flat,
  });
}

interface ThemeSyncState {
  format: 'agy-oasis/1';
  enabled: boolean;
  files: Record<string, string>;
}

const fingerprint = (text: string) => createHash('sha256').update(text).digest('hex');

// A file name alone cannot distinguish a user theme from an Oasis export.
function readState(path: string): ThemeSyncState | undefined {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info) return;
  if (info.isFile() && info.size < 8192) {
    const state = JSON.parse(readFileSync(path, 'utf8'));
    if (state?.format === 'agy-oasis/1' && typeof state.enabled === 'boolean' && state.files && typeof state.files === 'object'
      && !Array.isArray(state.files) && Object.values(state.files).every((item) => typeof item === 'string')) return state;
  }
  throw new Error('Invalid Oasis theme sync file: ' + path);
}

function writeFile(path: string, text: string, exists: boolean) {
  if (!exists) return writeFileSync(path, text, { mode: 0o600, flag: 'wx' });
  const tmp = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' });
    renameSync(tmp, path);
  } finally {
    rmSync(tmp, { force: true });
  }
}

/**
 * Only explicit export starts synchronization. Refresh never creates a directory,
 * restores a deleted file, changes agy settings or replaces a user's edits.
 */
export function syncAgyCliThemes(options: SyncAgyCliThemesOptions): SyncAgyCliThemesResult {
  const dir = join(options.cliDataDir, 'themes');
  const statePath = join(dir, '.oasis-sync');
  const action = options.action ?? 'export';
  const old = readState(statePath);
  const result: SyncAgyCliThemesResult = {
    dir, enabled: false, conflicts: [], written: [], unchanged: 0, totalFiles: 0, currentName: null,
  };
  if (action === 'stop') {
    if (old?.enabled) writeFile(statePath, JSON.stringify({ ...old, enabled: false }), true);
    return result;
  }
  if (action === 'refresh' && !old?.enabled) return result;
  if (action === 'export') mkdirSync(dir, { recursive: true, mode: 0o755 });
  const state: ThemeSyncState = { format: 'agy-oasis/1', enabled: true, files: { ...old?.files } };
  result.enabled = true;
  const save = (filename: string, payload: AgyCliThemeJson) => {
    result.totalFiles++;
    const target = join(dir, filename);
    const info = lstatSync(target, { throwIfNoEntry: false });
    const text = JSON.stringify(payload, null, 2) + '\n';
    const prior = state.files[filename];
    const conflict = () => { result.conflicts.push(filename); return false; };
    if (action === 'refresh' && (!info || !prior)) return conflict();
    if (info) {
      if (!info.isFile() || info.size > 64 * 1024) return conflict();
      const existing = readFileSync(target, 'utf8');
      if (existing === text) {
        result.unchanged++;
        state.files[filename] = fingerprint(text);
        return true;
      }
      if (!prior || prior !== fingerprint(existing)) return conflict();
    }
    writeFile(target, text, Boolean(info));
    state.files[filename] = fingerprint(text);
    result.written.push(filename);
    return true;
  };
  if (action === 'export' && options.includePresets !== false) {
    for (const { id } of THEME_PRESETS) save(`oasis-${id}.json`, buildAgyCliPresetTheme(id, options));
  }
  if (options.currentTheme) {
    const seed = seedFromOklchParams(options.currentTheme.params, {
      presetId: options.currentTheme.preset, systemMode: options.systemMode,
    });
    const payload = buildAgyCliThemeJson(seed, 'Oasis Current', {
      ...options,
      themeId: options.currentTheme.preset,
      flatBorderless: options.currentTheme.params.flatBorderless,
    });
    if (save('oasis-current.json', payload)) result.currentName = payload.name;
  }
  const next = JSON.stringify(state);
  if (next !== JSON.stringify(old)) writeFile(statePath, next, Boolean(old));
  return result;
}
