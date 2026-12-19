import type { LocaleCode } from '@agy-oasis/protocol';
import type { HostMessageKey, OasisMessageKey } from './catalogs/keys.js';

export type { LocaleCode };

export const SUPPORTED_LOCALES: readonly LocaleCode[] = Object.freeze([
  'zh-CN',
  'zh-TW',
  'en',
  'fr',
  'ja',
  'ko',
  'de',
  'es',
  'ru',
  'vi',
  'pt-BR',
  'tr',
  'th'
] as const);

export type LocaleId = LocaleCode;

export const LANGUAGE_LABELS: Readonly<Record<LocaleId, string>> = Object.freeze({
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
  fr: 'Français',
  ja: '日本語',
  ko: '한국어',
  de: 'Deutsch',
  es: 'Español',
  ru: 'Русский',
  vi: 'Tiếng Việt',
  'pt-BR': 'Português (Brasil)',
  tr: 'Türkçe',
  th: 'ไทย'
});

export type PatternTemplate =
  | string
  | { readonly group: number }
  | { readonly parts: readonly PatternTemplate[] }
  | { readonly equals: readonly [PatternTemplate, PatternTemplate] }
  | { readonly when: PatternTemplate; readonly yes: PatternTemplate; readonly no: PatternTemplate }
  | { readonly plural: PatternTemplate; readonly one: string; readonly few: string; readonly many: string }
  | { readonly duration: PatternTemplate; readonly compact?: boolean };

export type DynamicPattern = readonly [source: string, template: PatternTemplate, flags?: string];

export interface MessageCatalog {
  readonly locale: LocaleId;
  readonly label: string;
  readonly oasis: Readonly<Record<OasisMessageKey, string>>;
  readonly host: Readonly<Record<HostMessageKey, string>>;
  readonly patterns: readonly DynamicPattern[];
}

export interface CustomI18nOverlay {
  readonly global: Readonly<Record<string, string>>;
  readonly locales: Readonly<Partial<Record<LocaleId, Readonly<Record<string, string>>>>>;
}

export type TranslationParams = Readonly<Record<string, string | number>>;

export interface DomTranslatorOptions {
  /** Document instance to translate (defaults to global `document`). */
  document?: Document;
  /** Root element to observe and scan (defaults to `document.body ?? document.documentElement`). */
  root?: ParentNode;
  /** Initial locale; `'en'` keeps MutationObserver completely disconnected. */
  locale?: LocaleId;
  /** Optional hot-reloaded custom override overlay. */
  customOverlay?: CustomI18nOverlay | null;
  /** Optional custom MutationObserver constructor (useful for tests). */
  MutationObserverCtor?: typeof MutationObserver;
}
