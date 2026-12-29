import { SUPPORTED_LOCALES } from './types.js';
import type { LocaleId, PatternTemplate } from './types.js';

/**
 * 3-form East Slavic pluralizer (Russian):
 * - one: 1, 21, 31, ... (except 11)
 * - few: 2-4, 22-24, ... (except 12-14)
 * - many: 0, 5-20, 25-30, 111-114, ...
 */
export function ruPlural(n: number | string, one: string, few: string, many: string): string {
  const parsed = Number(n);
  const abs = Number.isFinite(parsed) ? Math.abs(Math.trunc(parsed)) : 0;
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function matchLocale(raw: string | null | undefined): LocaleId {
  const tag = String(raw || '').split(/[.@]/)[0]!.trim().replaceAll('_', '-').toLowerCase();
  if (!tag) return 'en';
  if (/^zh(?:-|$)/.test(tag)) {
    return /^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(tag) ? 'zh-TW' : 'zh-CN';
  }
  const base = tag.split('-')[0]!;
  if (base === 'pt') return 'pt-BR';
  for (const supported of SUPPORTED_LOCALES) {
    if (supported.toLowerCase() === tag || supported.toLowerCase() === base) {
      return supported;
    }
  }
  return 'en';
}

/**
 * Resolves an effective `LocaleId` (`LocaleCode`) from a configured value (`'auto'` or explicit locale)
 * and an optional host/app language tag. When `configured` is `'auto'` or empty:
 * 1. If `hostLang` is a non-empty string, matches `hostLang`.
 * 2. Else if `document.documentElement.lang` is a non-empty string, matches it.
 * 3. Else defaults cleanly to `'en'` (never silently falls back to OS `navigator.language`).
 */
export function resolveEffectiveLocale(
  configured: string | undefined,
  hostLang?: string | null
): LocaleId {
  const cfg = typeof configured === 'string' ? configured.trim() : '';
  if (cfg && cfg.toLowerCase() !== 'auto') {
    return matchLocale(cfg);
  }
  if (typeof hostLang === 'string' && hostLang.trim()) {
    return matchLocale(hostLang);
  }
  const docLang =
    typeof document !== 'undefined' && typeof document.documentElement?.lang === 'string'
      ? document.documentElement.lang.trim()
      : '';
  if (docLang) {
    return matchLocale(docLang);
  }
  return 'en';
}

const DUR_UNITS: readonly RegExp[] = [
  /(\d+)\s*(?:days?|d\b)/gi,
  /(\d+)\s*(?:hours?|h\b)/gi,
  /(\d+)\s*(?:minutes?|m\b)/gi,
  /(\d+)\s*(?:seconds?|s\b)/gi,
];

type DurSpec = { c: readonly string[]; f?: readonly string[]; p?: readonly (readonly string[])[]; ru?: boolean; tight?: boolean };
const DUR_TABLE: Partial<Record<LocaleId, DurSpec>> = {
  'zh-CN': { c: [' 天', ' 小时', ' 分钟', ' 秒'], tight: true },
  'zh-TW': { c: [' 天', ' 小時', ' 分鐘', ' 秒'], tight: true },
  ja: { c: ['日', '時間', '分', '秒'], tight: true },
  ko: { c: ['일', '시간', '분', '초'] },
  ru: { c: ['д', 'ч', 'м', 'с'], ru: true, p: [['день', 'дня', 'дней'], ['час', 'часа', 'часов'], ['минута', 'минуты', 'минут'], ['секунда', 'секунды', 'секунд']] },
  de: { c: [' T', ' Std.', ' Min.', ' Sek.'], p: [['Tag', 'Tage'], ['Stunde', 'Stunden'], ['Minute', 'Minuten'], ['Sekunde', 'Sekunden']] },
  fr: { c: ['j', 'h', 'm', 's'], p: [['jour', 'jours'], ['heure', 'heures'], ['minute', 'minutes'], ['seconde', 'secondes']] },
  es: { c: ['d', 'h', 'm', 's'], p: [['día', 'días'], ['hora', 'horas'], ['minuto', 'minutos'], ['segundo', 'segundos']] },
  'pt-BR': { c: ['d', 'h', 'm', 's'], p: [['dia', 'dias'], ['hora', 'horas'], ['minuto', 'minutos'], ['segundo', 'segundos']] },
  vi: { c: ['ng', 'g', 'p', 's'], f: [' ngày', ' giờ', ' phút', ' giây'] },
  tr: { c: ['g', 'sa', 'dk', 'sn'], f: [' gün', ' saat', ' dakika', ' saniye'] },
  th: { c: [' วัน', ' ชม.', ' น.', ' วิ'], f: [' วัน', ' ชั่วโมง', ' นาที', ' วินาที'] },
};

export function formatDuration(raw: string, locale: LocaleId, compact = false): string {
  let out = String(raw || '').trim();
  const spec = out ? DUR_TABLE[locale] : undefined;
  if (!spec) return out;
  for (let i = 0; i < 4; i++) {
    const re = DUR_UNITS[i]!;
    if (compact || (!spec.f && !spec.p)) {
      out = out.replace(re, `$1${spec.c[i]!}`);
    } else if (spec.f) {
      out = out.replace(re, `$1${spec.f[i]!}`);
    } else {
      const forms = spec.p![i]!;
      out = out.replace(re, (_, n: string) => `${n} ${spec.ru ? ruPlural(n, forms[0]!, forms[1]!, forms[2]!) : (n === '1' ? forms[0]! : forms[1]!)}`);
    }
  }
  return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, compact && spec.tight ? '' : ' ').trim();
}

function evalPatternNode(template: PatternTemplate, match: RegExpMatchArray, locale: LocaleId): string | boolean {
  if (typeof template === 'string') {
    return template.replace(/\$(\d+)/g, (_, idx: string) => match[Number(idx)] ?? '');
  }
  if ('group' in template) {
    return match[template.group] ?? '';
  }
  if ('parts' in template) {
    return template.parts.map((part) => String(evalPatternNode(part, match, locale))).join('');
  }
  if ('equals' in template) {
    return evalPatternNode(template.equals[0], match, locale) === evalPatternNode(template.equals[1], match, locale);
  }
  if ('when' in template) {
    const cond = Boolean(evalPatternNode(template.when, match, locale));
    return evalPatternNode(cond ? template.yes : template.no, match, locale);
  }
  if ('plural' in template) {
    const count = String(evalPatternNode(template.plural, match, locale));
    return ruPlural(count, template.one, template.few, template.many);
  }
  const rawDur = String(evalPatternNode(template.duration, match, locale));
  return formatDuration(rawDur, locale, Boolean(template.compact));
}

export function formatPattern(template: PatternTemplate, match: RegExpMatchArray, locale: LocaleId): string {
  return String(evalPatternNode(template, match, locale));
}
