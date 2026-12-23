import { lstatSync, unlinkSync } from 'node:fs';
import { compileSeedToCss } from './css-compiler.js';
import {
  customCssFileStamp, customCssThemePath, customCssThemesIndexPath, defaultOasisThemesDir, ensureSafeThemesDir,
  generateUniqueThemeId, inspectDir, readFileSafe, readUserThemeEntries, statThemeFileMeta, writeCssFileSafe, writeUserThemeEntries,
} from './custom-css-fs.js';
import {
  BUILTIN_CSS_THEME_IDS, CUSTOM_CSS_MAX_BYTES, CUSTOM_CSS_THEMES_MAX_COUNT, DEFAULT_CSS_THEME_ID,
  defaultThemeDisplayName, isBuiltinCssThemeId, isValidCustomCssThemeId, isValidUserCustomCssThemeId,
  normalizeCustomCss, validateThemeName,
} from './custom-css-validation.js';
import { getThemePreset, isThemePresetId } from './presets.js';
import type { CustomCssThemeMeta, CustomCssThemeResult } from './types.js';

export { customCssFileStamp, customCssThemePath, customCssThemesIndexPath, defaultOasisThemesDir } from './custom-css-fs.js';

const builtinCssCache = new Map<string, string>();
const themeIdCache = new Map<string, { dirStamp: string; indexStamp: string; ids: string[] }>();

function dirMetaStamp(themesDir: string): string {
  const st = lstatSync(themesDir, { throwIfNoEntry: false });
  if (!st) return 'missing';
  if (st.isSymbolicLink() || !st.isDirectory()) return 'invalid';
  return `${st.dev}:${st.ino}:${st.mtimeMs}:${st.ctimeMs}:${st.size}`;
}

function invalidateCustomCssCache(themesDir: string): void {
  themeIdCache.delete(themesDir);
}

function getBuiltinPresetCss(themeId: string): string {
  if (themeId === DEFAULT_CSS_THEME_ID) return '';
  const cached = builtinCssCache.get(themeId);
  if (cached !== undefined) return cached;
  if (isThemePresetId(themeId)) {
    const preset = getThemePreset(themeId);
    const css = compileSeedToCss(preset.seed, { themeId: preset.id, deepCards: true }).css;
    builtinCssCache.set(themeId, css);
    return css;
  }
  return '';
}

export function listCustomCssThemeIds(themesDir = defaultOasisThemesDir()): string[] {
  const dirStamp = dirMetaStamp(themesDir);
  if (dirStamp === 'missing' || dirStamp === 'invalid') {
    themeIdCache.delete(themesDir);
    return [...BUILTIN_CSS_THEME_IDS];
  }
  const indexStamp = customCssFileStamp(customCssThemesIndexPath(themesDir));
  const cached = themeIdCache.get(themesDir);
  if (cached && cached.dirStamp === dirStamp && cached.indexStamp === indexStamp) {
    return [...cached.ids];
  }
  const ids = [...BUILTIN_CSS_THEME_IDS, ...readUserThemeEntries(themesDir).map((entry) => entry.id)];
  if (themeIdCache.size >= 64) {
    const oldest = themeIdCache.keys().next().value;
    if (oldest !== undefined) themeIdCache.delete(oldest);
  }
  themeIdCache.set(themesDir, { dirStamp, indexStamp, ids });
  return [...ids];
}

function isBuiltinPresetModified(themesDir: string, themeId: string): boolean {
  if (!isThemePresetId(themeId) || inspectDir(themesDir).status !== 'ok') return false;
  const res = readFileSafe(customCssThemePath(themesDir, themeId), CUSTOM_CSS_MAX_BYTES);
  return res.status === 'ok' && normalizeCustomCss(res.content) !== normalizeCustomCss(getBuiltinPresetCss(themeId));
}

export function listCustomCssThemes(themesDir = defaultOasisThemesDir()): CustomCssThemeMeta[] {
  const builtins: CustomCssThemeMeta[] = BUILTIN_CSS_THEME_IDS.map((id) => {
    const filePath = customCssThemePath(themesDir, id);
    const st = statThemeFileMeta(filePath);
    return {
      id, name: isThemePresetId(id) ? getThemePreset(id).name : 'Default',
      builtin: true, isDefault: id === DEFAULT_CSS_THEME_ID, path: filePath,
      modified: isBuiltinPresetModified(themesDir, id), mtimeMs: st.mtimeMs, bytes: st.bytes,
    };
  });
  const users: CustomCssThemeMeta[] = readUserThemeEntries(themesDir).map(({ id, name }) => {
    const filePath = customCssThemePath(themesDir, id);
    const st = statThemeFileMeta(filePath);
    return { id, name, builtin: false, isDefault: false, path: filePath, modified: false, mtimeMs: st.mtimeMs, bytes: st.bytes };
  });
  return [...builtins, ...users];
}

export function loadThemeCss(
  themesDir = defaultOasisThemesDir(),
  themeId = DEFAULT_CSS_THEME_ID,
  options: { materialize?: boolean } = {},
): CustomCssThemeResult {
  const themes = listCustomCssThemes(themesDir);
  const requested = typeof themeId === 'string' && themeId ? themeId : DEFAULT_CSS_THEME_ID;
  const found = themes.find((item) => item.id === requested);
  const active = found ?? themes[0]!;
  const builtinCss = active.builtin ? getBuiltinPresetCss(active.id) : '';
  let css = '';
  let modified = false;

  const dirState = inspectDir(themesDir);
  if (active.id === DEFAULT_CSS_THEME_ID) {
    if (dirState.status === 'ok') {
      const res = readFileSafe(active.path, CUSTOM_CSS_MAX_BYTES);
      css = res.status === 'ok' ? res.content : '';
    }
  } else if (active.builtin) {
    if (dirState.status === 'ok') {
      const res = readFileSafe(active.path, CUSTOM_CSS_MAX_BYTES);
      if (res.status === 'ok') {
        css = res.content;
        modified = normalizeCustomCss(css) !== normalizeCustomCss(builtinCss);
      } else if (res.status === 'missing') {
        css = builtinCss;
        if (options.materialize) writeCssFileSafe(themesDir, active.id, builtinCss);
      }
    } else if (dirState.status === 'missing') {
      css = builtinCss;
      if (options.materialize) writeCssFileSafe(themesDir, active.id, builtinCss);
    }
  } else if (dirState.status === 'ok') {
    const res = readFileSafe(active.path, CUSTOM_CSS_MAX_BYTES);
    css = res.status === 'ok' ? res.content : '';
  }

  return {
    ok: true, themeId: active.id, theme: { ...active, modified }, css, path: active.path,
    bytes: Buffer.byteLength(css, 'utf8'), maxBytes: CUSTOM_CSS_MAX_BYTES, modified,
    builtin: active.builtin, builtinCss, fallback: !found && requested !== DEFAULT_CSS_THEME_ID,
    themes: themes.map((item) => (item.id === active.id ? { ...item, modified } : item)),
  };
}

export function saveThemeCss(
  themesDir = defaultOasisThemesDir(),
  themeId = DEFAULT_CSS_THEME_ID,
  css = '',
): CustomCssThemeResult {
  if (!isValidCustomCssThemeId(themeId)) throw new Error('Invalid custom CSS theme ID');
  const existing = listCustomCssThemes(themesDir).find((item) => item.id === themeId);
  if (!existing) throw new Error('Custom CSS theme not found');
  const written = writeCssFileSafe(themesDir, themeId, css);
  invalidateCustomCssCache(themesDir);
  const builtinCss = existing.builtin ? getBuiltinPresetCss(themeId) : '';
  const modified = isThemePresetId(themeId)
    ? normalizeCustomCss(written.css) !== normalizeCustomCss(builtinCss)
    : false;
  return {
    ok: true, themeId, theme: { ...existing, modified }, css: written.css, path: written.path,
    bytes: written.bytes, maxBytes: CUSTOM_CSS_MAX_BYTES, modified, builtin: existing.builtin,
    builtinCss, themes: listCustomCssThemes(themesDir),
  };
}

export function resetBuiltinThemeCss(themesDir = defaultOasisThemesDir(), themeId: string): CustomCssThemeResult {
  if (!isBuiltinCssThemeId(themeId)) throw new Error('Only built-in themes can be reset');
  const builtinCss = getBuiltinPresetCss(themeId);
  const written = writeCssFileSafe(themesDir, themeId, builtinCss);
  invalidateCustomCssCache(themesDir);
  const themes = listCustomCssThemes(themesDir);
  const meta = themes.find((t) => t.id === themeId)!;
  return {
    ok: true, themeId, theme: { ...meta, modified: false }, css: written.css, path: written.path,
    bytes: written.bytes, maxBytes: CUSTOM_CSS_MAX_BYTES, modified: false, builtin: true, builtinCss, themes,
  };
}

/**
 * Creates a user theme if missing or updates an existing built-in/user theme in place,
 * enforcing 256 KiB size cap, 50-theme count cap, safe ID, and symlink/O_NOFOLLOW guards.
 */
export function upsertThemeCss(
  themesDir = defaultOasisThemesDir(),
  themeId = DEFAULT_CSS_THEME_ID,
  css = '',
  name?: string,
): CustomCssThemeResult {
  if (!isValidCustomCssThemeId(themeId)) throw new Error('Invalid custom CSS theme ID');
  const existing = listCustomCssThemes(themesDir).find((item) => item.id === themeId);
  if (!existing) {
    const resolvedName = typeof name === 'string' && name.trim() ? name : defaultThemeDisplayName(themeId);
    return createCustomCssTheme(themesDir, { id: themeId, name: resolvedName, css });
  }
  const saved = saveThemeCss(themesDir, themeId, css);
  if (!existing.builtin && typeof name === 'string' && name.trim()) {
    const validated = validateThemeName(name);
    if (validated !== existing.name) {
      const entries = readUserThemeEntries(themesDir).map((entry) =>
        entry.id === themeId ? { ...entry, name: validated } : entry,
      );
      writeUserThemeEntries(themesDir, entries);
      invalidateCustomCssCache(themesDir);
      return { ...saved, theme: { ...saved.theme, name: validated }, themes: listCustomCssThemes(themesDir) };
    }
  }
  return saved;
}

export function createCustomCssTheme(
  themesDir = defaultOasisThemesDir(),
  input: string | { id?: string; name: string; css?: string },
): CustomCssThemeResult {
  const opts = typeof input === 'string' ? { name: input } : input;
  const name = validateThemeName(opts.name);
  ensureSafeThemesDir(themesDir);
  if (lstatSync(customCssThemesIndexPath(themesDir), { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error('Custom CSS theme index must not be a symbolic link');
  }
  const existingEntries = readUserThemeEntries(themesDir);
  if (existingEntries.length >= CUSTOM_CSS_THEMES_MAX_COUNT) {
    throw new Error(`Custom theme limit reached (max ${CUSTOM_CSS_THEMES_MAX_COUNT})`);
  }
  const existingIds = new Set(existingEntries.map((e) => e.id));
  let id: string;
  if (opts.id !== undefined) {
    if (isBuiltinCssThemeId(opts.id)) throw new Error('Theme ID is reserved for built-in themes');
    if (!isValidUserCustomCssThemeId(opts.id)) throw new Error('Invalid custom CSS theme ID');
    if (existingIds.has(opts.id)) throw new Error('Custom CSS theme ID already exists');
    id = opts.id;
  } else {
    id = generateUniqueThemeId(themesDir, name, existingIds);
  }
  const initialCss = typeof opts.css === 'string' ? opts.css : `/* ${name.replaceAll('*/', '* /')} */\n`;
  const written = writeCssFileSafe(themesDir, id, initialCss);
  try {
    writeUserThemeEntries(themesDir, [...existingEntries, { id, name }]);
    invalidateCustomCssCache(themesDir);
  } catch (err) {
    try {
      const st = lstatSync(written.path, { throwIfNoEntry: false });
      if (st && !st.isSymbolicLink() && st.isFile()) unlinkSync(written.path);
    } catch { /* ignore rollback error */ }
    throw err;
  }
  const st = statThemeFileMeta(written.path);
  return {
    ok: true, themeId: id,
    theme: { id, name, builtin: false, isDefault: false, path: written.path, modified: false, mtimeMs: st.mtimeMs, bytes: written.bytes },
    css: written.css, path: written.path, bytes: written.bytes, maxBytes: CUSTOM_CSS_MAX_BYTES,
    modified: false, builtin: false, builtinCss: '', themes: listCustomCssThemes(themesDir),
  };
}

export function deleteCustomCssTheme(
  themesDir = defaultOasisThemesDir(),
  themeId: string,
): { ok: true; deletedId: string; themes: CustomCssThemeMeta[] } {
  if (isBuiltinCssThemeId(themeId)) throw new Error('Built-in themes cannot be deleted');
  if (!isValidUserCustomCssThemeId(themeId)) throw new Error('Invalid custom CSS theme ID');
  const dirState = inspectDir(themesDir);
  if (dirState.status === 'symlink') throw new Error('Custom CSS themes directory must not be a symbolic link');
  if (dirState.status !== 'ok') throw new Error('Custom CSS theme not found');

  const existingEntries = readUserThemeEntries(themesDir);
  if (!existingEntries.some((entry) => entry.id === themeId)) throw new Error('Custom CSS theme not found');
  const cssPath = customCssThemePath(themesDir, themeId);
  const cssStat = lstatSync(cssPath, { throwIfNoEntry: false });
  if (cssStat?.isSymbolicLink()) throw new Error('Custom CSS path must not be a symbolic link');
  if (cssStat && !cssStat.isFile()) throw new Error('Custom CSS path must be a regular file');

  writeUserThemeEntries(themesDir, existingEntries.filter((entry) => entry.id !== themeId));
  invalidateCustomCssCache(themesDir);
  if (cssStat?.isFile()) {
    const afterStat = lstatSync(cssPath, { throwIfNoEntry: false });
    if (afterStat && !afterStat.isSymbolicLink() && afterStat.isFile()) unlinkSync(cssPath);
  }
  return { ok: true, deletedId: themeId, themes: listCustomCssThemes(themesDir) };
}

export function themeCssFileStamp(themesDir = defaultOasisThemesDir(), themeId = DEFAULT_CSS_THEME_ID): string {
  const ids = listCustomCssThemeIds(themesDir);
  const activeId = ids.includes(themeId) ? themeId : DEFAULT_CSS_THEME_ID;
  if (inspectDir(themesDir).status !== 'ok') return `${activeId}|`;
  return `${activeId}|${customCssFileStamp(customCssThemePath(themesDir, activeId))}`;
}

export class CustomCssThemeStore {
  readonly themesDir: string;
  constructor(themesDir = defaultOasisThemesDir()) { this.themesDir = themesDir; }
  list(): CustomCssThemeMeta[] { return listCustomCssThemes(this.themesDir); }
  listIds(): string[] { return listCustomCssThemeIds(this.themesDir); }
  load(themeId = DEFAULT_CSS_THEME_ID, options?: { materialize?: boolean }): CustomCssThemeResult { return loadThemeCss(this.themesDir, themeId, options); }
  save(themeId: string, css: string): CustomCssThemeResult { return saveThemeCss(this.themesDir, themeId, css); }
  upsert(themeId: string, css: string, name?: string): CustomCssThemeResult { return upsertThemeCss(this.themesDir, themeId, css, name); }
  upsertThemeCss(themeId: string, css: string, name?: string): CustomCssThemeResult { return upsertThemeCss(this.themesDir, themeId, css, name); }
  create(input: string | { id?: string; name: string; css?: string }): CustomCssThemeResult { return createCustomCssTheme(this.themesDir, input); }
  delete(themeId: string): { ok: true; deletedId: string; themes: CustomCssThemeMeta[] } { return deleteCustomCssTheme(this.themesDir, themeId); }
  resetBuiltin(themeId: string): CustomCssThemeResult { return resetBuiltinThemeCss(this.themesDir, themeId); }
  stamp(themeId = DEFAULT_CSS_THEME_ID): string { return themeCssFileStamp(this.themesDir, themeId); }
}
