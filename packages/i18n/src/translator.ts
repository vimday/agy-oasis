import { EN_OASIS_MESSAGES, MESSAGE_CATALOGS, getMessageCatalog } from './catalogs/index.js';
import type { HostMessageKey, OasisMessageKey } from './catalogs/keys.js';
import { formatPattern, resolveEffectiveLocale } from './plurals.js';
import { SUPPORTED_LOCALES } from './types.js';
import type { CustomI18nOverlay, LocaleId, PatternTemplate, TranslationParams } from './types.js';
import { toZhTw } from './zh-tw.js';

const MAX_CACHE_ENTRIES = 4096;

interface CompiledPattern {
  regex: RegExp;
  template: PatternTemplate;
}

const compiledPatternCache = new Map<LocaleId, CompiledPattern[]>();

function getCompiledPatterns(locale: LocaleId): CompiledPattern[] {
  const cached = compiledPatternCache.get(locale);
  if (cached) return cached;
  const catalog = getMessageCatalog(locale);
  const compiled = catalog.patterns.map(([source, template, flags = '']) => ({
    regex: new RegExp(source, flags),
    template
  }));
  compiledPatternCache.set(locale, compiled);
  return compiled;
}

export function parseCustomI18nOverlay(raw: unknown): CustomI18nOverlay {
  const globalEntries: Record<string, string> = {};
  const localesEntries: Partial<Record<LocaleId, Record<string, string>>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { global: Object.freeze(globalEntries), locales: Object.freeze(localesEntries) };
  }

  const localeSet = new Set<string>(SUPPORTED_LOCALES);
  const obj = raw as Record<string, unknown>;
  const rootEntries =
    obj.entries && typeof obj.entries === 'object' && !Array.isArray(obj.entries)
      ? (obj.entries as Record<string, unknown>)
      : obj;

  for (const [key, value] of Object.entries(rootEntries)) {
    if (typeof value === 'string' && key.trim()) {
      globalEntries[key] = value;
      continue;
    }
    if (localeSet.has(key) && value && typeof value === 'object' && !Array.isArray(value)) {
      const bucket: Record<string, string> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (typeof v === 'string' && k.trim()) bucket[k] = v;
      }
      localesEntries[key as LocaleId] = Object.freeze(bucket);
    }
  }

  if (obj.locales && typeof obj.locales === 'object' && !Array.isArray(obj.locales)) {
    for (const [lang, table] of Object.entries(obj.locales as Record<string, unknown>)) {
      if (!localeSet.has(lang) || !table || typeof table !== 'object' || Array.isArray(table)) continue;
      const bucket: Record<string, string> = { ...(localesEntries[lang as LocaleId] ?? {}) };
      for (const [k, v] of Object.entries(table as Record<string, unknown>)) {
        if (typeof v === 'string' && k.trim()) bucket[k] = v;
      }
      localesEntries[lang as LocaleId] = Object.freeze(bucket);
    }
  }

  return Object.freeze({
    global: Object.freeze(globalEntries),
    locales: Object.freeze(localesEntries)
  });
}

function resolveOverlayHit(
  source: string,
  locale: LocaleId,
  overlay: CustomI18nOverlay | null | undefined
): string | undefined {
  if (!overlay) return undefined;
  const scoped = overlay.locales[locale];
  if (scoped && Object.hasOwn(scoped, source)) return scoped[source];
  if (Object.hasOwn(overlay.global, source)) {
    const val = overlay.global[source]!;
    return locale === 'zh-TW' ? toZhTw(val) : val;
  }
  return undefined;
}

function interpolateParams(text: string, params?: TranslationParams): string {
  if (!params) return text;
  return text.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (full, key: string) =>
    Object.hasOwn(params, key) ? String(params[key]) : full
  );
}

export function translateHostText(
  source: string,
  locale: LocaleId,
  overlay?: CustomI18nOverlay | null
): string | null {
  if (!source) return null;
  const overlayHit = resolveOverlayHit(source, locale, overlay);
  if (overlayHit !== undefined) return overlayHit;
  if (locale === 'en') return null;

  const catalog = getMessageCatalog(locale);
  if (Object.hasOwn(catalog.host, source)) {
    return catalog.host[source as HostMessageKey];
  }
  for (const { regex, template } of getCompiledPatterns(locale)) {
    const match = source.match(regex);
    if (match) return formatPattern(template, match, locale);
  }
  return null;
}

export function translateOasisKey(
  key: OasisMessageKey,
  locale: LocaleId,
  params?: TranslationParams,
  overlay?: CustomI18nOverlay | null
): string {
  const overlayHit = resolveOverlayHit(key, locale, overlay);
  if (overlayHit !== undefined) return interpolateParams(overlayHit, params);
  const catalog = getMessageCatalog(locale);
  const raw = catalog.oasis[key] ?? EN_OASIS_MESSAGES[key] ?? key;
  return interpolateParams(raw, params);
}

export class OasisI18n {
  private currentLocale: LocaleId;
  private overlay: CustomI18nOverlay | null;
  private readonly hostCache = new Map<string, string | null>();

  constructor(locale: LocaleId | string = 'en', customOverlay: CustomI18nOverlay | null = null) {
    this.currentLocale = Object.hasOwn(MESSAGE_CATALOGS, locale)
      ? (locale as LocaleId)
      : resolveEffectiveLocale(locale);
    this.overlay = customOverlay;
  }

  get locale(): LocaleId {
    return this.currentLocale;
  }

  setLocale(locale: LocaleId | string): void {
    const resolved = Object.hasOwn(MESSAGE_CATALOGS, locale)
      ? (locale as LocaleId)
      : resolveEffectiveLocale(locale);
    if (resolved !== this.currentLocale) {
      this.currentLocale = resolved;
      this.hostCache.clear();
    }
  }

  setCustomOverlay(overlay: CustomI18nOverlay | null): void {
    this.overlay = overlay;
    this.hostCache.clear();
  }

  tOasis(key: OasisMessageKey, params?: TranslationParams): string {
    return translateOasisKey(key, this.currentLocale, params, this.overlay);
  }

  tHost(source: string): string | null {
    if (this.hostCache.has(source)) {
      return this.hostCache.get(source) ?? null;
    }
    const result = translateHostText(source, this.currentLocale, this.overlay);
    if (this.hostCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.hostCache.keys().next().value;
      if (oldest !== undefined) this.hostCache.delete(oldest);
    }
    this.hostCache.set(source, result);
    return result;
  }

  t(keyOrText: string, params?: TranslationParams): string {
    const overlayHit = resolveOverlayHit(keyOrText, this.currentLocale, this.overlay);
    if (overlayHit !== undefined) return interpolateParams(overlayHit, params);
    const catalog = getMessageCatalog(this.currentLocale);
    if (Object.hasOwn(catalog.oasis, keyOrText)) {
      return interpolateParams(catalog.oasis[keyOrText as OasisMessageKey], params);
    }
    const hostHit = this.tHost(keyOrText);
    if (hostHit !== null) return interpolateParams(hostHit, params);
    return interpolateParams(keyOrText, params);
  }
}

export function createTranslator(
  locale: LocaleId | string = 'en',
  customOverlay: CustomI18nOverlay | null = null
): OasisI18n {
  return new OasisI18n(locale, customOverlay);
}

function isParsedCustomOverlay(value: unknown): value is CustomI18nOverlay {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof (value as CustomI18nOverlay).global === 'object' &&
    typeof (value as CustomI18nOverlay).locales === 'object'
  );
}

/**
 * Lightweight browser-safe i18n instance factory for Studio UI and Stage UI.
 * Accepts either a pre-parsed `CustomI18nOverlay` or a raw JSON overlay map.
 */
export function createOasisI18n(
  locale: LocaleId | string = 'en',
  customOverlay?: CustomI18nOverlay | Record<string, unknown> | null
): OasisI18n {
  const normalized =
    customOverlay == null
      ? null
      : isParsedCustomOverlay(customOverlay)
        ? customOverlay
        : parseCustomI18nOverlay(customOverlay);
  return new OasisI18n(locale, normalized);
}
