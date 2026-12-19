import { THEME_PRESET_IDS, isThemePresetId } from './presets.js';

export const CUSTOM_CSS_MAX_BYTES = 256 * 1024;
export const CUSTOM_CSS_THEMES_MAX_COUNT = 50;
export const CUSTOM_CSS_THEME_NAME_MAX_CHARS = 40;
export const THEME_INDEX_MAX_BYTES = 64 * 1024;
export const DEFAULT_CSS_THEME_ID = 'default';
export const CUSTOM_CSS_THEME_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

const WINDOWS_RESERVED_DEVICE_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

export const BUILTIN_CSS_THEME_IDS: readonly string[] = Object.freeze([
  DEFAULT_CSS_THEME_ID,
  ...THEME_PRESET_IDS
]);

export function toWellFormedString(value: string): string {
  const withMethod = value as string & { toWellFormed?: () => string };
  if (typeof withMethod.toWellFormed === 'function') {
    return withMethod.toWellFormed();
  }
  return value.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    '\uFFFD'
  );
}

export function normalizeCustomCss(css: unknown): string {
  return typeof css === 'string' ? toWellFormedString(css.replaceAll('\r\n', '\n')) : '';
}

export function isBuiltinCssThemeId(id: unknown): id is string {
  return id === DEFAULT_CSS_THEME_ID || isThemePresetId(id);
}

export function isValidCustomCssThemeId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    CUSTOM_CSS_THEME_ID_RE.test(id) &&
    !WINDOWS_RESERVED_DEVICE_RE.test(id)
  );
}

export function isValidUserCustomCssThemeId(id: unknown): id is string {
  return isValidCustomCssThemeId(id) && !isBuiltinCssThemeId(id);
}

export function validateThemeName(rawName: unknown): string {
  if (typeof rawName !== 'string') {
    throw new TypeError('Theme name must be a string');
  }
  const trimmed = toWellFormedString(rawName.trim());
  if (!trimmed) {
    throw new Error('Theme name cannot be empty');
  }
  if (CONTROL_CHARS_RE.test(trimmed)) {
    throw new Error('Theme name contains invalid characters');
  }
  if (trimmed.length > CUSTOM_CSS_THEME_NAME_MAX_CHARS) {
    throw new Error(`Theme name must be ${CUSTOM_CSS_THEME_NAME_MAX_CHARS} characters or fewer`);
  }
  return trimmed;
}

export function defaultThemeDisplayName(themeId: string): string {
  const spaced = themeId.replace(/[-_]+/g, ' ').trim();
  const titled = spaced ? spaced.replace(/\b\w/g, (ch) => ch.toUpperCase()) : 'Custom';
  return titled.slice(0, CUSTOM_CSS_THEME_NAME_MAX_CHARS);
}

export function isValidStoredThemeName(rawName: unknown): rawName is string {
  if (typeof rawName !== 'string') return false;
  const trimmed = rawName.trim();
  return (
    Boolean(trimmed) &&
    trimmed.length <= CUSTOM_CSS_THEME_NAME_MAX_CHARS &&
    !CONTROL_CHARS_RE.test(trimmed)
  );
}
