import { z } from 'zod';

export type MarketAssetKind = 'index' | 'crypto' | 'equity' | 'commodity';

export interface MarketPresetMeta {
  readonly id: string;
  readonly label: string;
  readonly zhLabel: string;
  readonly kind: MarketAssetKind;
  readonly currency: string;
  readonly decimals: number;
}

export const MARKET_PRESETS: readonly MarketPresetMeta[] = Object.freeze([
  { id: 'SSE', label: 'SSE', zhLabel: '上证', kind: 'index', currency: '', decimals: 2 },
  { id: 'BTC', label: 'BTC', zhLabel: 'BTC', kind: 'crypto', currency: 'USD', decimals: 0 },
  { id: 'ETH', label: 'ETH', zhLabel: 'ETH', kind: 'crypto', currency: 'USD', decimals: 2 },
  { id: 'SOL', label: 'SOL', zhLabel: 'SOL', kind: 'crypto', currency: 'USD', decimals: 2 },
  { id: 'SZSE', label: 'SZSE', zhLabel: '深成', kind: 'index', currency: '', decimals: 2 },
  { id: 'HSI', label: 'HSI', zhLabel: '恒指', kind: 'index', currency: '', decimals: 1 },
  { id: 'NDX', label: 'NDX', zhLabel: '纳指', kind: 'index', currency: '', decimals: 1 },
  { id: 'SPX', label: 'SPX', zhLabel: '标普', kind: 'index', currency: '', decimals: 1 },
  { id: 'GOLD', label: 'GOLD', zhLabel: '黄金', kind: 'commodity', currency: 'USD', decimals: 1 },
  { id: 'NVDA', label: 'NVDA', zhLabel: 'NVDA', kind: 'equity', currency: 'USD', decimals: 2 },
  { id: 'AAPL', label: 'AAPL', zhLabel: 'AAPL', kind: 'equity', currency: 'USD', decimals: 2 },
]);

export const MARKET_PRESET_MAP: Readonly<Record<string, MarketPresetMeta>> = Object.freeze(
  Object.fromEntries(MARKET_PRESETS.map((p) => [p.id, p])),
);

export const DEFAULT_MARKET_SYMBOLS: readonly string[] = Object.freeze(['SSE', 'BTC']);

const SAFE_MARKET_SYMBOL_RE = /^[A-Z0-9.^=-]{1,18}$/;
const CN_SH_CODE_RE = /^(?:60\d|688|689|50\d|51\d|52\d|56\d|58\d)\d{3}$/;
const CN_SZ_CODE_RE = /^(?:00[0-3]|30[01]|15\d|16\d|18\d)\d{3}$/;
const CN_BJ_CODE_RE = /^(?:43|83|87|88|92)\d{4}$/;

export interface ParsedCnEquity {
  readonly symbol: string;
  readonly code: string;
  readonly exchange: 'SH' | 'SZ' | 'BJ';
  readonly eastmoneySecid: string;
  readonly tencentCode: string;
  readonly yahooSymbol: string;
}

export function parseCnEquitySymbol(raw: string): ParsedCnEquity | null {
  const s = raw.trim().toUpperCase().replace(/\.+$/, '');
  if (!s) return null;
  let code = '';
  let ex: 'SH' | 'SZ' | 'BJ' | null = null;
  const suffix = s.match(/^(\d{6})\.(SH|SS|SZ|BJ)$/);
  const prefix = s.match(/^(SH|SZ|BJ)(\d{6})$/);
  if (suffix) {
    code = suffix[1]!;
    ex = suffix[2] === 'SS' ? 'SH' : (suffix[2] as 'SH' | 'SZ' | 'BJ');
  } else if (prefix) {
    ex = prefix[1] as 'SH' | 'SZ' | 'BJ';
    code = prefix[2]!;
  } else if (/^\d{6}$/.test(s)) {
    code = s;
    if (CN_SH_CODE_RE.test(s)) ex = 'SH';
    else if (CN_SZ_CODE_RE.test(s)) ex = 'SZ';
    else if (CN_BJ_CODE_RE.test(s)) ex = 'BJ';
  }
  if (!code || !ex) return null;
  const emMarket = ex === 'SH' ? '1' : '0';
  const tcPrefix = ex.toLowerCase();
  const yahooSuffix = ex === 'SH' ? 'SS' : ex === 'SZ' ? 'SZ' : 'BJ';
  return {
    symbol: `${code}.${ex}`,
    code,
    exchange: ex,
    eastmoneySecid: `${emMarket}.${code}`,
    tencentCode: `${tcPrefix}${code}`,
    yahooSymbol: `${code}.${yahooSuffix}`,
  };
}

export function normalizeMarketSymbol(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\.+$/, '');
  if (!cleaned) return null;
  if (cleaned === '000001.SS' || cleaned === 'SH000001' || cleaned === '000001.SH') return 'SSE';
  if (cleaned === '399001.SZ' || cleaned === 'SZ399001') return 'SZSE';
  const cn = parseCnEquitySymbol(cleaned);
  if (cn) return cn.symbol;
  const hk = cleaned.match(/^(?:HK)?(\d{1,5})(?:\.HK)?$/);
  if (hk && (cleaned.startsWith('HK') || cleaned.endsWith('.HK'))) {
    const num = hk[1]!.replace(/^0+/, '') || '0';
    return `${num.padStart(4, '0')}.HK`;
  }
  if (!SAFE_MARKET_SYMBOL_RE.test(cleaned)) return null;
  return cleaned;
}

export function normalizeMarketSymbols(list: readonly string[], max = 12): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    const sym = normalizeMarketSymbol(raw);
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
    if (out.length >= max) break;
  }
  return out;
}

export const MarketQuoteSchema = z.object({
  symbol: z.string().min(1).max(18),
  label: z.string().default(''),
  zhLabel: z.string().default(''),
  kind: z.enum(['index', 'crypto', 'equity', 'commodity']).default('equity'),
  currency: z.string().default(''),
  price: z.number().finite(),
  change: z.number().finite().nullable().default(null),
  changePct: z.number().finite().nullable().default(null),
  source: z.string().default(''),
  updatedAt: z.number().int().nonnegative(),
});
export type MarketQuote = z.infer<typeof MarketQuoteSchema>;

export const MarketSnapshotSchema = z.object({
  updatedAt: z.number().int().nonnegative().default(0),
  items: z.array(MarketQuoteSchema).default([]),
});
export type MarketSnapshot = z.infer<typeof MarketSnapshotSchema>;

const CURRENCY_PREFIX: Readonly<Record<string, string>> = {
  USD: '$',
  CNY: '¥',
  HKD: 'HK$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
};

export function marketDisplayLabel(
  q: Pick<MarketQuote, 'symbol' | 'label' | 'zhLabel'>,
  locale?: string,
): string {
  const isZh = Boolean(locale && locale.toLowerCase().startsWith('zh'));
  if (isZh && q.zhLabel) return q.zhLabel;
  return q.label || q.symbol;
}

const PRICE_FMT_CACHE = new Map<string, Intl.NumberFormat>();

function getPriceFormatter(minFrac: number, maxFrac: number): Intl.NumberFormat {
  const key = `${minFrac}:${maxFrac}`;
  let fmt = PRICE_FMT_CACHE.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: minFrac,
      maximumFractionDigits: maxFrac,
    });
    PRICE_FMT_CACHE.set(key, fmt);
  }
  return fmt;
}

export function formatMarketPrice(price: number, currency = '', compact = false): string {
  if (!Number.isFinite(price)) return '—';
  const prefix = CURRENCY_PREFIX[currency.toUpperCase()] ?? '';
  const abs = Math.abs(price);
  if (compact && abs >= 10_000) {
    const k = price / 1000;
    const dec = abs >= 100_000 ? 1 : 2;
    return `${prefix}${k.toFixed(dec)}k`;
  }
  const maxFrac = abs >= 10_000 ? 0 : abs >= 1000 ? (compact ? 0 : 2) : abs >= 10 ? 2 : abs >= 1 ? 3 : 4;
  const minFrac = abs >= 1000 && compact ? 0 : abs >= 100 ? (maxFrac === 0 ? 0 : Math.min(2, maxFrac)) : Math.min(2, maxFrac);
  return `${prefix}${getPriceFormatter(minFrac, maxFrac).format(price)}`;
}

export function formatMarketDeltaPct(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function quoteDirection(pct: number | null | undefined): 'up' | 'down' | 'flat' {
  if (pct === null || pct === undefined || !Number.isFinite(pct) || Math.abs(pct) < 0.005) return 'flat';
  return pct > 0 ? 'up' : 'down';
}

export function toggleMarketSymbol(current: readonly string[], sym: string, max = 12): string[] {
  const exists = current.includes(sym);
  if (exists) {
    if (current.length <= 1) return [...current];
    return current.filter((s) => s !== sym);
  }
  return normalizeMarketSymbols([...current, sym], max);
}

export function pinMarketSymbol(current: readonly string[], sym: string): string[] {
  return [sym, ...current.filter((s) => s !== sym)];
}

export function reorderMarketItems<T extends { symbol: string }>(
  items: readonly T[],
  order: readonly string[],
): T[] {
  if (items.length <= 1 || !order.length) return [...items];
  const rank = new Map<string, number>();
  order.forEach((s, i) => rank.set(s, i));
  return [...items].sort((a, b) => (rank.get(a.symbol) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.symbol) ?? Number.MAX_SAFE_INTEGER));
}
