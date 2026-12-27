/**
 * Studio-only i18n entry (`@agy-oasis/i18n/studio`).
 * Bundles Oasis UI catalogs across all 13 locales without Antigravity Host DOM catalogs or patterns.
 */
import { DE_OASIS } from './catalogs/de.js';
import { EN_OASIS } from './catalogs/en.js';
import { ES_OASIS } from './catalogs/es.js';
import { FR_OASIS } from './catalogs/fr.js';
import { JA_OASIS } from './catalogs/ja.js';
import { KO_OASIS } from './catalogs/ko.js';
import { PT_BR_OASIS } from './catalogs/pt-BR.js';
import { RU_OASIS } from './catalogs/ru.js';
import { TH_OASIS } from './catalogs/th.js';
import { TR_OASIS } from './catalogs/tr.js';
import { VI_OASIS } from './catalogs/vi.js';
import { ZH_CN_OASIS } from './catalogs/zh-CN.js';
import { ZH_TW_OASIS } from './catalogs/zh-TW.js';
import type { OasisMessageKey } from './catalogs/keys.js';
import { resolveEffectiveLocale } from './plurals.js';
import { LANGUAGE_LABELS, SUPPORTED_LOCALES, type LocaleId, type TranslationParams } from './types.js';
import { toZhTw } from './zh-tw.js';

export { LANGUAGE_LABELS, SUPPORTED_LOCALES, resolveEffectiveLocale, toZhTw };
export type { LocaleId, OasisMessageKey, TranslationParams };

const OASIS_ONLY: Readonly<Record<LocaleId, Readonly<Record<OasisMessageKey, string>>>> = {
  'zh-CN': ZH_CN_OASIS, 'zh-TW': ZH_TW_OASIS, en: EN_OASIS, fr: FR_OASIS, ja: JA_OASIS,
  ko: KO_OASIS, de: DE_OASIS, es: ES_OASIS, ru: RU_OASIS, vi: VI_OASIS,
  'pt-BR': PT_BR_OASIS, tr: TR_OASIS, th: TH_OASIS,
};

export interface StudioI18n {
  readonly locale: LocaleId;
  tOasis(key: OasisMessageKey | string, params?: TranslationParams): string;
}

export function createStudioI18n(locale: LocaleId = 'en'): StudioI18n {
  const table = Object.hasOwn(OASIS_ONLY, locale) ? OASIS_ONLY[locale] : EN_OASIS;
  return {
    locale: Object.hasOwn(OASIS_ONLY, locale) ? locale : 'en',
    tOasis(key: OasisMessageKey | string, params?: TranslationParams): string {
      const k = key as OasisMessageKey;
      const raw = Object.hasOwn(table, k) ? table[k] : Object.hasOwn(EN_OASIS, k) ? EN_OASIS[k] : key;
      if (!params) return raw;
      return raw.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (m, name: string) =>
        Object.hasOwn(params, name) ? String(params[name]) : m,
      );
    },
  };
}
