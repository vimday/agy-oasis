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

export function formatDuration(raw: string, locale: LocaleId, compact = false): string {
  let out = String(raw || '').trim();
  if (!out) return '';

  if (locale === 'zh-CN' || locale === 'zh-TW') {
    const unitDay = '天';
    const unitHour = locale === 'zh-TW' ? '小時' : '小时';
    const unitMin = locale === 'zh-TW' ? '分鐘' : '分钟';
    const unitSec = '秒';
    out = out
      .replace(/(\d+)\s*(?:days?|d\b)/gi, `$1 ${unitDay}`)
      .replace(/(\d+)\s*(?:hours?|h\b)/gi, `$1 ${unitHour}`)
      .replace(/(\d+)\s*(?:minutes?|m\b)/gi, `$1 ${unitMin}`)
      .replace(/(\d+)\s*(?:seconds?|s\b)/gi, `$1 ${unitSec}`);
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, compact ? '' : ' ').trim();
  }
  if (locale === 'ja') {
    out = out
      .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1日')
      .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1時間')
      .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1分')
      .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1秒');
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, compact ? '' : ' ').trim();
  }
  if (locale === 'ko') {
    out = out
      .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1일')
      .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1시간')
      .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1분')
      .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1초');
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  if (locale === 'ru') {
    out = compact
      ? out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1д')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1ч')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1м')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1с')
      : out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, (_, n: string) => `${n} ${ruPlural(n, 'день', 'дня', 'дней')}`)
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, (_, n: string) => `${n} ${ruPlural(n, 'час', 'часа', 'часов')}`)
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, (_, n: string) => `${n} ${ruPlural(n, 'минута', 'минуты', 'минут')}`)
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, (_, n: string) => `${n} ${ruPlural(n, 'секунда', 'секунды', 'секунд')}`);
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  if (locale === 'de') {
    out = compact
      ? out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1 T')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1 Std.')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1 Min.')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1 Sek.')
      : out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'Tag' : 'Tage'}`)
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'Stunde' : 'Stunden'}`)
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'Minute' : 'Minuten'}`)
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'Sekunde' : 'Sekunden'}`);
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  if (locale === 'fr') {
    out = compact
      ? out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1j')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1h')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1m')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1s')
      : out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'jour' : 'jours'}`)
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'heure' : 'heures'}`)
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'minute' : 'minutes'}`)
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'seconde' : 'secondes'}`);
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  if (locale === 'es' || locale === 'pt-BR') {
    const daySing = locale === 'pt-BR' ? 'dia' : 'día';
    const dayPlur = locale === 'pt-BR' ? 'dias' : 'días';
    out = compact
      ? out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1d')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1h')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1m')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1s')
      : out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, (_, n: string) => `${n} ${n === '1' ? daySing : dayPlur}`)
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'hora' : 'horas'}`)
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'minuto' : 'minutos'}`)
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, (_, n: string) => `${n} ${n === '1' ? 'segundo' : 'segundos'}`);
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  if (locale === 'vi') {
    out = compact
      ? out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1ng')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1g')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1p')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1s')
      : out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1 ngày')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1 giờ')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1 phút')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1 giây');
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  if (locale === 'tr') {
    out = compact
      ? out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1g')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1sa')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1dk')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1sn')
      : out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1 gün')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1 saat')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1 dakika')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1 saniye');
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  if (locale === 'th') {
    out = compact
      ? out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1 วัน')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1 ชม.')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1 น.')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1 วิ')
      : out
          .replace(/(\d+)\s*(?:days?|d\b)/gi, '$1 วัน')
          .replace(/(\d+)\s*(?:hours?|h\b)/gi, '$1 ชั่วโมง')
          .replace(/(\d+)\s*(?:minutes?|m\b)/gi, '$1 นาที')
          .replace(/(\d+)\s*(?:seconds?|s\b)/gi, '$1 วินาที');
    return out.replace(/,\s*|\band\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  return out;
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
