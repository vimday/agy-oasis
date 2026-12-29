import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateThemeTokens } from './oklch.js';
import { applySyntaxStyle, resolvePresetSyntax, resolveSurfaceStyle } from './preset-syntax.js';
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
  options: {
    paintScreen?: boolean;
    themeId?: string;
    flatBorderless?: boolean;
    surfaceStyle?: Parameters<typeof resolveSurfaceStyle>[0];
    syntaxStyle?: Parameters<typeof applySyntaxStyle>[1];
  } = {},
): AgyCliThemeJson {
  const tokens = generateThemeTokens(seed);
  const bg = tokens.surfaces.s1;
  const rawSyn = resolvePresetSyntax(options.themeId, seed.mode === 'dark', tokens.syntax);
  const syn = applySyntaxStyle(
    rawSyn, options.syntaxStyle, bg,
    tokens.inks.foreground, tokens.inks.mutedForeground, tokens.accent.primary, seed.mode === 'dark',
  );
  const flat = resolveSurfaceStyle(options.surfaceStyle, options.flatBorderless, options.themeId) === 'flat';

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
  options: { paintScreen?: boolean; mode?: ThemeMode } = {},
): AgyCliThemeJson {
  const preset = getThemePreset(presetId);
  const targetMode = options.mode && preset.seeds?.[options.mode] ? options.mode : preset.seed.mode;
  const seed = preset.seeds?.[targetMode] ?? preset.seed;
  const suffix = preset.adaptive && targetMode !== preset.seed.mode
    ? (targetMode === 'dark' ? ' Dark' : ' Light')
    : '';
  const baseLabel = preset.name.startsWith('Oasis ') ? preset.name : `Oasis ${preset.name}`;
  return buildAgyCliThemeJson(seed, `${baseLabel}${suffix}`, {
    ...options,
    themeId: presetId,
    flatBorderless: preset.flat,
  });
}

let osModeCache: { mode: ThemeMode | undefined; at: number } | null = null;
function detectOsThemeMode(): ThemeMode | undefined {
  const envOverride = process.env.AGY_OASIS_SYSTEM_MODE;
  if (envOverride === 'dark' || envOverride === 'light') return envOverride;
  const now = Date.now();
  if (osModeCache && now - osModeCache.at < 10_000) return osModeCache.mode;
  let mode: ThemeMode | undefined;
  try {
    if (process.platform === 'darwin') {
      const out = execFileSync('defaults', ['read', '-g', 'AppleInterfaceStyle'], {
        encoding: 'utf8', timeout: 300, stdio: ['ignore', 'pipe', 'ignore'],
      });
      mode = /dark/i.test(out) ? 'dark' : 'light';
    } else if (process.platform === 'win32') {
      const out = execFileSync('reg', [
        'query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', '/v', 'AppsUseLightTheme',
      ], { encoding: 'utf8', timeout: 300, stdio: ['ignore', 'pipe', 'ignore'] });
      mode = /0x0\b/.test(out) ? 'dark' : /0x1\b/.test(out) ? 'light' : undefined;
    }
  } catch {
    if (process.platform === 'darwin') mode = 'light';
  }
  osModeCache = { mode, at: now };
  return mode;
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
  if (info.isFile() && info.size < 65536) {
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
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        renameSync(tmp, path);
        return;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if ((code === 'EPERM' || code === 'EBUSY') && attempt < 2) continue;
        if (code === 'EPERM' || code === 'EBUSY') {
          writeFileSync(path, text, { mode: 0o600 });
          return;
        }
        throw err;
      }
    }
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
    for (const preset of THEME_PRESETS) {
      save(`oasis-${preset.id}.json`, buildAgyCliPresetTheme(preset.id, options));
      if (preset.adaptive && preset.seeds?.dark && preset.seed.mode !== 'dark') {
        save(`oasis-${preset.id}-dark.json`, buildAgyCliPresetTheme(preset.id, { ...options, mode: 'dark' }));
      }
    }
  }
  if (options.currentTheme) {
    const resolvedSystemMode = options.systemMode
      ?? (options.currentTheme.params.mode === 'auto' ? detectOsThemeMode() : undefined);
    const seed = seedFromOklchParams(options.currentTheme.params, {
      presetId: options.currentTheme.preset, systemMode: resolvedSystemMode,
    });
    const payload = buildAgyCliThemeJson(seed, 'Oasis Current', {
      ...options,
      themeId: options.currentTheme.preset,
      flatBorderless: options.currentTheme.params.flatBorderless,
      surfaceStyle: options.currentTheme.params.surfaceStyle,
      syntaxStyle: options.currentTheme.params.syntaxStyle,
    });
    if (save('oasis-current.json', payload)) result.currentName = payload.name;
  }
  const next = JSON.stringify(state);
  if (next !== JSON.stringify(old)) writeFile(statePath, next, Boolean(old));
  return result;
}
