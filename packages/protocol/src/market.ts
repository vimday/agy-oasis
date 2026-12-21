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

export function normalizeMarketSymbol(raw: string): string | null {
  const sym = raw.trim().toUpperCase();
  if (!sym || !SAFE_MARKET_SYMBOL_RE.test(sym)) return null;
  return sym;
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
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  }).format(price);
  return `${prefix}${formatted}`;
}

export function formatMarketDeltaPct(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}
