export * from './fx-rates.js';
import { normalizeModelName } from './protobuf.js';

export const OFFICIAL_PRICING_SOURCE = 'https://aistudio.google.com/docs/pricing';
export const PARTNER_PRICING_SOURCE = 'https://cloud.google.com/model-garden/partner-models/pricing';
export const PRICING_VERIFIED_AT = '2026-11-19';

export interface ModelRateTier {
  input: number;
  cache: number;
  output: number;
  cacheWrite?: number;
  cacheWriteTtl?: string;
}

export interface ModelRate extends ModelRateTier {
  model: string;
  until?: string;
  next?: ModelRateTier;
  source: string;
  verifiedAt: string;
}

export const DEFAULT_GEMINI_RATES: readonly ModelRate[] = [
  { model: 'gemini-4-carbon', input: 2, cache: 0.1, output: 10, until: '2026-12-01', next: { input: 4, cache: 0.2, output: 20 }, source: OFFICIAL_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
  { model: 'gemini-4-argon', input: 2, cache: 0.1, output: 10, until: '2026-12-01', next: { input: 4, cache: 0.2, output: 20 }, source: OFFICIAL_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
  { model: 'gemini-4-neon', input: 3, cache: 0.15, output: 15, source: OFFICIAL_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
  { model: 'gemini-4-hydrogen', input: 1.5, cache: 0.075, output: 7.5, source: OFFICIAL_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
  { model: 'gemini-3.1-pro', input: 2, cache: 0.2, output: 12, source: OFFICIAL_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
  { model: 'gemini-3.5-flash', input: 0.3, cache: 0.03, output: 2.5, source: OFFICIAL_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
];

export const DEFAULT_PARTNER_RATES: readonly ModelRate[] = [
  { model: 'claude-opus-5-5', input: 4, output: 20, cache: 0.2, cacheWrite: 5, cacheWriteTtl: '5m', source: PARTNER_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
  { model: 'claude-sonnet-5-5', input: 2, output: 10, cache: 0.1, cacheWrite: 2.5, cacheWriteTtl: '5m', source: PARTNER_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
  { model: 'claude-opus-4-6', input: 5, output: 25, cache: 0.5, cacheWrite: 6.25, cacheWriteTtl: '5m', source: PARTNER_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
  { model: 'claude-sonnet-4-6', input: 3, output: 15, cache: 0.3, cacheWrite: 3.75, cacheWriteTtl: '5m', source: PARTNER_PRICING_SOURCE, verifiedAt: PRICING_VERIFIED_AT },
];

export const DEFAULT_MODEL_RATES: readonly ModelRate[] = [...DEFAULT_GEMINI_RATES, ...DEFAULT_PARTNER_RATES];

export function modelKey(label = ''): string {
  return String(label || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/, '$1-$2');
}

export function pricingKeyForRequest(request: { model?: string; role?: string } | null | undefined): string {
  const raw = normalizeModelName(request?.model);
  if (/orchestrator/i.test(raw)) {
    if (request?.role === 'execution' && /^orchestrator\b/i.test(raw)) return 'gemini-4-hydrogen';
    const claude = raw.match(/claude[\s-]*(opus|sonnet|haiku)[\s-]*(\d+)[.-](\d+)/i);
    if (claude) return `claude-${claude[1].toLowerCase()}-${claude[2]}-${claude[3]}`;
    const gFlash = raw.match(/gemini[\s-]*(\d+(?:\.\d+)?)[\s-]*flash/i);
    if (gFlash) return `gemini-${gFlash[1]}-flash`;
    if (/hydrogen/i.test(raw)) return 'gemini-4-hydrogen';
    if (/neon/i.test(raw)) return 'gemini-4-neon';
    if (/argon/i.test(raw)) return 'gemini-4-argon';
    if (/carbon/i.test(raw)) return 'gemini-4-carbon';
    return request?.role === 'execution' ? 'gemini-4-hydrogen' : 'gemini-4-carbon';
  }
  return modelKey(raw);
}

export function resolveRate(
  rate: ModelRate | null | undefined,
  options: { pricingMode?: 'promo' | 'standard'; date?: string } = {},
): {
  active: ModelRateTier;
  standard: ModelRateTier;
  promo: ModelRateTier | null;
  hasScheduled: boolean;
  promoActive: boolean;
  until: string | null;
} | null {
  if (!rate) return null;
  const pricingMode = options.pricingMode ?? 'promo';
  const day = options.date || new Date().toISOString().slice(0, 10);
  const hasScheduled = Boolean(rate.until && rate.next);
  const standard: ModelRateTier = hasScheduled && rate.next ? rate.next : rate;
  const promoActive = Boolean(hasScheduled && rate.until && day < rate.until);
  const active: ModelRateTier =
    pricingMode === 'standard' ? standard : hasScheduled && rate.until && day >= rate.until && rate.next ? rate.next : rate;
  return { active, standard, promo: hasScheduled ? rate : null, hasScheduled, promoActive, until: rate.until ?? null };
}

export function resolveActiveRate(
  request: { model?: string; role?: string; timestampMs?: number } | null | undefined,
  rates: readonly ModelRate[] = DEFAULT_MODEL_RATES,
  options: { pricingMode?: 'promo' | 'standard'; date?: string } = {},
): ModelRateTier | null {
  if (!request || !rates.length) return null;
  const key = pricingKeyForRequest(request);
  let rate = rates.find((c) => key === c.model);
  if (!rate) {
    for (const candidate of rates) {
      if (key.startsWith(`${candidate.model}-`) && (!rate || candidate.model.length > rate.model.length)) rate = candidate;
    }
  }
  if (!rate) return null;
  const date = request.timestampMs ? new Date(request.timestampMs).toISOString().slice(0, 10) : options.date;
  return resolveRate(rate, { pricingMode: options.pricingMode, date })?.active ?? null;
}

export function estimateCost(
  request: { model?: string; role?: string; timestampMs?: number; inputTokens?: number; cacheReadTokens?: number; outputTokens?: number },
  rates: readonly ModelRate[] = DEFAULT_MODEL_RATES,
  options: { pricingMode?: 'promo' | 'standard'; date?: string } = {},
): number | null {
  const active = resolveActiveRate(request, rates, options);
  if (!active) return null;
  const fin = (v: number | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const cost = (fin(request.inputTokens) * active.input + fin(request.cacheReadTokens) * active.cache + fin(request.outputTokens) * active.output) / 1e6;
  return Number.isFinite(cost) ? cost : null;
}

export function estimateCacheSavingsUsd(
  requests: readonly { model?: string; role?: string; timestampMs?: number; cacheReadTokens?: number }[],
  rates: readonly ModelRate[] = DEFAULT_MODEL_RATES,
  options: { pricingMode?: 'promo' | 'standard'; date?: string } = {},
): number {
  let savings = 0;
  for (const r of requests) {
    const cacheRead = Number(r?.cacheReadTokens);
    if (!(Number.isFinite(cacheRead) && cacheRead > 0)) continue;
    const active = resolveActiveRate(r, rates, options);
    if (!active) continue;
    const delta = Math.max(0, active.input - active.cache);
    if (delta > 0) savings += (cacheRead * delta) / 1e6;
  }
  return Number.isFinite(savings) && savings > 0 ? savings : 0;
}

export function parseOfficialPricing(markdown: string, date = new Date().toISOString().slice(0, 10)): ModelRate[] {
  const rates: ModelRate[] = [];
  for (const section of markdown.split(/^## /m).slice(1)) {
    const id = section.match(/id="(gemini-[^"]+)"/i)?.[1];
    if (!id || /image|live|tts|embedding|robotics/i.test(id)) continue;
    const standard = section.split(/tab title="Standard"/)[1]?.split(/\{% \/tab %\}/)[0];
    if (!standard) continue;
    const price = (label: string): number[] => {
      const chunk = standard.split(new RegExp(`\\* ${label}[^\\n]*\\n`, 'i'))[1]?.split(/\n\s*---/)[0];
      return chunk?.match(/\$([\d.]+)/g)?.map((s) => Number(s.slice(1))) ?? [];
    };
    const input = price('Input price');
    const output = price('Output price');
    const cache = price('Context caching price');
    if (!input.length || !output.length || !cache.length) continue;
    const r: ModelRate = { model: id, input: input[0], output: output[0], cache: cache[0], source: OFFICIAL_PRICING_SOURCE, verifiedAt: date };
    const future = standard.match(/starting ([A-Z][a-z]+ \d{1,2}, \d{4})/i);
    if (future && input[1] != null && output[1] != null && cache[1] != null) {
      const parsedUntil = new Date(`${future[1]} 00:00:00 UTC`);
      if (Number.isFinite(parsedUntil.getTime())) {
        r.until = parsedUntil.toISOString().slice(0, 10);
        r.next = { input: input[1], output: output[1], cache: cache[1] };
      }
    }
    if (!r.until && [input, output, cache].some((v) => v.length > 1)) continue;
    rates.push(r);
  }
  return rates;
}

export function parsePartnerPricing(html: string, date = new Date().toISOString().slice(0, 10)): ModelRate[] {
  if (!html) return [];
  const matches: { family: string; version: string; index: number }[] = [];
  const re = />\s*(?:Claude\s+)?(Opus|Sonnet|Haiku)\s+(\d+(?:\.\d+)?)\s*</gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) matches.push({ family: m[1].toLowerCase(), version: m[2].replace(/\./g, '-'), index: m.index });
  const seen = new Set<string>();
  const rates: ModelRate[] = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const id = `claude-${cur.family}-${cur.version}`;
    if (seen.has(id)) continue;
    const end = Math.min(i + 1 < matches.length ? matches[i + 1].index : html.length, cur.index + 6500);
    const text = html.slice(cur.index, end).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const input = Number(text.match(/\bInput\s*\$([\d.]+)/i)?.[1]);
    const output = Number(text.match(/\bOutput\s*\$([\d.]+)/i)?.[1]);
    const cache = Number(text.match(/\bCache\s+(?:Hit|Read)\s*\$([\d.]+)/i)?.[1]);
    const cacheWrite = Number(text.match(/\b5m\s+Cache\s+Write\s*\$([\d.]+)/i)?.[1]);
    if ([input, output, cache].every(Number.isFinite)) {
      seen.add(id);
      rates.push({ model: id, input, output, cache, ...(Number.isFinite(cacheWrite) ? { cacheWrite, cacheWriteTtl: '5m' } : {}), source: PARTNER_PRICING_SOURCE, verifiedAt: date });
    }
  }
  return rates;
}
