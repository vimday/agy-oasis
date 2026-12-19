export {
  LANGUAGE_LABELS,
  SUPPORTED_LOCALES
} from './types.js';
export type {
  CustomI18nOverlay,
  DomTranslatorOptions,
  DynamicPattern,
  LocaleCode,
  LocaleId,
  MessageCatalog,
  PatternTemplate,
  TranslationParams
} from './types.js';

export {
  EN_HOST_MESSAGES,
  EN_OASIS_MESSAGES,
  MESSAGE_CATALOGS,
  getMessageCatalog,
  listSupportedLocales
} from './catalogs/index.js';
export type { HostMessageKey, OasisMessageKey } from './catalogs/keys.js';

export { convertRecordToZhTw, toZhTw } from './zh-tw.js';
export { formatDuration, formatPattern, matchLocale, resolveEffectiveLocale, ruPlural } from './plurals.js';
export {
  OasisI18n,
  createOasisI18n,
  createTranslator,
  parseCustomI18nOverlay,
  translateHostText,
  translateOasisKey
} from './translator.js';
export {
  DomTranslator,
  createDomTranslator,
  isInSkippedOasisRoot,
  isSidebarConversationTitle
} from './dom-translator.js';
