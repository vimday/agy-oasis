import { LANGUAGE_LABELS, SUPPORTED_LOCALES } from '../types.js';
import type { LocaleId, MessageCatalog } from '../types.js';
import { DE_HOST, DE_OASIS } from './de.js';
import { EN_HOST, EN_OASIS } from './en.js';
import { ES_HOST, ES_OASIS } from './es.js';
import { FR_HOST, FR_OASIS } from './fr.js';
import { JA_HOST, JA_OASIS } from './ja.js';
import { KO_HOST, KO_OASIS } from './ko.js';
import { LOCALE_PATTERNS } from './patterns.js';
import { PT_BR_HOST, PT_BR_OASIS } from './pt-BR.js';
import { RU_HOST, RU_OASIS } from './ru.js';
import { TH_HOST, TH_OASIS } from './th.js';
import { TR_HOST, TR_OASIS } from './tr.js';
import { VI_HOST, VI_OASIS } from './vi.js';
import { ZH_CN_HOST, ZH_CN_OASIS } from './zh-CN.js';
import { ZH_TW_HOST, ZH_TW_OASIS } from './zh-TW.js';

export { EN_HOST_MESSAGES, EN_OASIS_MESSAGES } from './keys.js';
export type { HostMessageKey, OasisMessageKey } from './keys.js';

function makeCatalog(
  locale: LocaleId,
  oasis: MessageCatalog['oasis'],
  host: MessageCatalog['host']
): MessageCatalog {
  return Object.freeze({
    locale,
    label: LANGUAGE_LABELS[locale],
    oasis,
    host,
    patterns: LOCALE_PATTERNS[locale]
  });
}

export const MESSAGE_CATALOGS: Readonly<Record<LocaleId, MessageCatalog>> = Object.freeze({
  'zh-CN': makeCatalog('zh-CN', ZH_CN_OASIS, ZH_CN_HOST),
  'zh-TW': makeCatalog('zh-TW', ZH_TW_OASIS, ZH_TW_HOST),
  en: makeCatalog('en', EN_OASIS, EN_HOST),
  fr: makeCatalog('fr', FR_OASIS, FR_HOST),
  ja: makeCatalog('ja', JA_OASIS, JA_HOST),
  ko: makeCatalog('ko', KO_OASIS, KO_HOST),
  de: makeCatalog('de', DE_OASIS, DE_HOST),
  es: makeCatalog('es', ES_OASIS, ES_HOST),
  ru: makeCatalog('ru', RU_OASIS, RU_HOST),
  vi: makeCatalog('vi', VI_OASIS, VI_HOST),
  'pt-BR': makeCatalog('pt-BR', PT_BR_OASIS, PT_BR_HOST),
  tr: makeCatalog('tr', TR_OASIS, TR_HOST),
  th: makeCatalog('th', TH_OASIS, TH_HOST)
});

export function getMessageCatalog(locale: LocaleId): MessageCatalog {
  return Object.hasOwn(MESSAGE_CATALOGS, locale) ? MESSAGE_CATALOGS[locale] : MESSAGE_CATALOGS.en;
}

export function listSupportedLocales(): readonly { id: LocaleId; label: string }[] {
  return SUPPORTED_LOCALES.map((id) => ({ id, label: LANGUAGE_LABELS[id] }));
}
