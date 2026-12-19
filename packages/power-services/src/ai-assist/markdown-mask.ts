import { createCodedError, createScopedSignal } from '../shared/security.js';

const GOOGLE_GTX_URL = 'https://translate.googleapis.com/translate_a/single';
const EDGE_TRANSLATE_URL = 'https://edge.microsoft.com/translate/translatetext';

const FENCE_BLOCK_RE = /(^|\n)([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t]*\3[ \t]*(?=\n|$)|$)/g;
const INLINE_CODE_RE = /(`+)([^\n]*?)\1/g;
const URL_RE = /https?:\/\/[^\s<>"'`\])]+/g;
const PATH_RE = /(?<![A-Za-z0-9_.:])(?:(?:\.\.?|~)\/[^\s"'`<>),;:!?]+|\/(?:Users|home|etc|var|tmp|opt|usr|bin|lib|src|app|mnt|proc|dev|Applications|Library)(?:\/[^\s"'`<>),;:!?]+)+|(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+\.[A-Za-z][A-Za-z0-9]{0,7})(?![A-Za-z0-9_/-])/g;
const TECH_TOKEN_RE = /(?<![\w.$@%/\\-])(?:--[A-Za-z0-9][\w-]*|\$[A-Z][A-Z0-9_]+|@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+|[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*)(?![\w$@%/\\-])/g;

export interface MaskedMarkdown {
  masked: string;
  placeholders: string[];
}

export interface TargetLanguageSpec {
  lang: string;
  google: string;
  edge: string;
  label: string;
}

const LANG_TABLE: Record<string, TargetLanguageSpec> = {
  'zh-CN': { lang: 'zh-CN', google: 'zh-CN', edge: 'zh-Hans', label: 'Simplified Chinese' },
  'zh-TW': { lang: 'zh-TW', google: 'zh-TW', edge: 'zh-Hant', label: 'Traditional Chinese' },
  en: { lang: 'en', google: 'en', edge: 'en', label: 'English' },
  fr: { lang: 'fr', google: 'fr', edge: 'fr', label: 'French' },
  ja: { lang: 'ja', google: 'ja', edge: 'ja', label: 'Japanese' },
  ko: { lang: 'ko', google: 'ko', edge: 'ko', label: 'Korean' },
  de: { lang: 'de', google: 'de', edge: 'de', label: 'German' },
  es: { lang: 'es', google: 'es', edge: 'es', label: 'Spanish' },
  ru: { lang: 'ru', google: 'ru', edge: 'ru', label: 'Russian' },
  vi: { lang: 'vi', google: 'vi', edge: 'vi', label: 'Vietnamese' },
  'pt-BR': { lang: 'pt-BR', google: 'pt', edge: 'pt', label: 'Brazilian Portuguese' },
  tr: { lang: 'tr', google: 'tr', edge: 'tr', label: 'Turkish' },
  th: { lang: 'th', google: 'th', edge: 'th', label: 'Thai' },
};

export function resolveTargetLanguage(lang = 'zh-CN'): TargetLanguageSpec {
  const clean = lang.trim();
  if (LANG_TABLE[clean]) return LANG_TABLE[clean]!;
  const lower = clean.replaceAll('_', '-').toLowerCase();
  for (const spec of Object.values(LANG_TABLE)) {
    if (spec.lang.toLowerCase() === lower || lower.startsWith(`${spec.lang.toLowerCase()}-`)) return spec;
  }
  return LANG_TABLE.en!;
}

export function maskTechnicalMarkdown(text: string): MaskedMarkdown {
  const placeholders: string[] = [];
  const stash = (token: string): string => {
    const idx = placeholders.length;
    placeholders.push(token);
    return `{{${idx}}}`;
  };
  let masked = text.replace(FENCE_BLOCK_RE, (m, lead: string) => `${lead}${stash(m.slice(lead.length))}`);
  masked = masked.replace(INLINE_CODE_RE, (m) => stash(m));
  masked = masked.replace(URL_RE, (m) => stash(m));
  masked = masked.replace(PATH_RE, (m) => stash(m));
  masked = masked.replace(TECH_TOKEN_RE, (m) => (m.startsWith('{{') ? m : stash(m)));
  return { masked, placeholders };
}

export function restoreTechnicalMarkdown(translated: string, placeholders: ReadonlyArray<string>): string {
  return translated.replace(/\{\{\s*(\d+)\s*\}\}/g, (full, idxStr: string) => {
    const idx = Number(idxStr);
    return Number.isInteger(idx) && idx >= 0 && idx < placeholders.length ? placeholders[idx]! : full;
  });
}

export async function translateViaFreeEngine(
  text: string,
  targetLang: string,
  options: { transport?: 'google-gtx' | 'edge' | 'auto'; fetchFn?: typeof fetch; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<{ text: string; transport: 'google-gtx' | 'edge' }> {
  const fetchFn = options.fetchFn ?? fetch;
  const spec = resolveTargetLanguage(targetLang);
  const order: Array<'google-gtx' | 'edge'> = options.transport === 'edge'
    ? ['edge', 'google-gtx']
    : ['google-gtx', 'edge'];

  let lastErr: unknown = null;
  for (const transport of order) {
    const scoped = createScopedSignal(options.signal, options.timeoutMs ?? 6000, `${transport} translation timed out`);
    try {
      if (transport === 'google-gtx') {
        const url = `${GOOGLE_GTX_URL}?client=gtx&sl=auto&tl=${encodeURIComponent(spec.google)}&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetchFn(url, { signal: scoped.signal });
        if (!res.ok) throw new Error(`GTX HTTP ${res.status}`);
        const data = (await res.json()) as unknown[];
        const segs = Array.isArray(data[0]) ? (data[0] as unknown[][]) : [];
        const joined = segs.map((s) => (typeof s[0] === 'string' ? s[0] : '')).join('');
        if (joined) return { text: joined, transport };
      } else {
        const url = `${EDGE_TRANSLATE_URL}?to=${encodeURIComponent(spec.edge)}`;
        const res = await fetchFn(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([{ Text: text }]),
          signal: scoped.signal,
        });
        if (!res.ok) throw new Error(`Edge HTTP ${res.status}`);
        const data = (await res.json()) as Array<{ translations?: Array<{ text?: string }> }>;
        const out = data?.[0]?.translations?.[0]?.text ?? '';
        if (out) return { text: out, transport };
      }
    } catch (err) {
      lastErr = err;
    } finally {
      scoped.cleanup();
    }
  }
  throw createCodedError('TRANSLATE_FAILED', `Free translation failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
}
