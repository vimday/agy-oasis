import type { CurrencyCode } from './config-enums.js';

export interface CurrencyMeta {
  code: string;
  symbol: string;
  decimals: number;
  fallback: number;
  min: number;
  max: number;
  label: string;
}

/** 16 canonical protocol currencies + THB/RUB aliases for full backward compatibility. */
export const CURRENCY_META: Readonly<Record<string, CurrencyMeta>> = Object.freeze({
  USD: { code: 'USD', symbol: '$', decimals: 2, fallback: 1, min: 1, max: 1, label: 'USD ($)' },
  CNY: { code: 'CNY', symbol: '¥', decimals: 2, fallback: 6.7, min: 3, max: 15, label: 'CNY (¥)' },
  EUR: { code: 'EUR', symbol: '€', decimals: 2, fallback: 0.92, min: 0.4, max: 2.5, label: 'EUR (€)' },
  GBP: { code: 'GBP', symbol: '£', decimals: 2, fallback: 0.79, min: 0.35, max: 2.0, label: 'GBP (£)' },
  JPY: { code: 'JPY', symbol: '¥', decimals: 0, fallback: 150, min: 50, max: 400, label: 'JPY (¥)' },
  KRW: { code: 'KRW', symbol: '₩', decimals: 0, fallback: 1380, min: 600, max: 3500, label: 'KRW (₩)' },
  TWD: { code: 'TWD', symbol: 'NT$', decimals: 2, fallback: 32.5, min: 15, max: 65, label: 'TWD (NT$)' },
  HKD: { code: 'HKD', symbol: 'HK$', decimals: 2, fallback: 7.8, min: 4, max: 16, label: 'HKD (HK$)' },
  SGD: { code: 'SGD', symbol: 'S$', decimals: 2, fallback: 1.34, min: 0.6, max: 3.0, label: 'SGD (S$)' },
  AUD: { code: 'AUD', symbol: 'A$', decimals: 2, fallback: 1.54, min: 0.7, max: 3.5, label: 'AUD (A$)' },
  CAD: { code: 'CAD', symbol: 'C$', decimals: 2, fallback: 1.38, min: 0.6, max: 3.0, label: 'CAD (C$)' },
  CHF: { code: 'CHF', symbol: 'CHF ', decimals: 2, fallback: 0.88, min: 0.4, max: 2.0, label: 'CHF' },
  INR: { code: 'INR', symbol: '₹', decimals: 2, fallback: 84, min: 40, max: 200, label: 'INR (₹)' },
  BRL: { code: 'BRL', symbol: 'R$', decimals: 2, fallback: 5.8, min: 2, max: 15, label: 'BRL (R$)' },
  VND: { code: 'VND', symbol: '₫', decimals: 0, fallback: 25400, min: 10000, max: 60000, label: 'VND (₫)' },
  TRY: { code: 'TRY', symbol: '₺', decimals: 2, fallback: 34.5, min: 5, max: 200, label: 'TRY (₺)' },
  THB: { code: 'THB', symbol: '฿', decimals: 2, fallback: 34.5, min: 15, max: 70, label: 'THB (฿)' },
  RUB: { code: 'RUB', symbol: '₽', decimals: 2, fallback: 96, min: 20, max: 400, label: 'RUB (₽)' },
});

export const FX_CURRENCIES: readonly string[] = Object.freeze(
  Object.keys(CURRENCY_META).filter((c) => c !== 'USD'),
);

export function isValidFxRate(val: unknown, currency = 'CNY'): val is number {
  const meta = CURRENCY_META[currency];
  return Boolean(
    meta &&
      typeof val === 'number' &&
      Number.isFinite(val) &&
      val > 0 &&
      val >= meta.min &&
      val <= meta.max,
  );
}

// A partial price is a lower bound. A measured zero remains a real price.
export function formatUsageCost(amount: string, requests: number, unpricedRequests = 0): string {
  if (unpricedRequests <= 0) return amount;
  return unpricedRequests >= requests ? '—' : '≥ ' + amount;
}

export function formatCurrency(
  usdValue: number | null | undefined,
  currency: CurrencyCode | string = 'USD',
  fxRates?: Record<string, number> | null,
  compact = false,
): string {
  if (usdValue == null || !Number.isFinite(Number(usdValue))) return '-';
  const code = CURRENCY_META[currency] ? currency : 'USD';
  const meta = CURRENCY_META[code];
  const candidate = code === 'USD' ? 1 : fxRates?.[code];
  const rate = code === 'USD' ? 1 : isValidFxRate(candidate, code) ? candidate : meta.fallback;
  const amt = Number(usdValue) * rate;
  const abs = Math.abs(amt);
  const sign = amt < 0 ? '-' : '';
  if (compact && abs >= 1000) {
    // Truncate so a partially priced lower bound can never round up.
    const unit = Math.min(4, Math.floor(Math.log10(abs) / 3));
    const short = Math.floor(abs / 10 ** (3 * unit - 2)) / 100;
    return sign + meta.symbol + short + ' KMBT'[unit];
  }
  if (meta.decimals === 0) {
    if (abs === 0) return `${meta.symbol}0`;
    if (abs >= 1) return `${sign}${meta.symbol}${Math.round(abs).toLocaleString('en-US')}`;
    if (abs >= 0.01) {
      return `${sign}${meta.symbol}${abs.toFixed(2).replace(/\.0+$|(\.\d*[1-9])0+$/, '$1')}`;
    }
    return `${sign}< ${meta.symbol}0.01`;
  }
  return `${sign}${meta.symbol}${abs.toFixed(abs !== 0 && abs < 0.01 ? 4 : 2)}`;
}

/**
 * Formats token counts compactly:
 * `<=0`/NaN -> '0', <1K -> '420', <10K -> '1.2K', <1M -> '84K', <1B -> '83.9M', >=1B -> '1.25B'.
 */
export function formatCompactTokens(
  tokens: number,
  opts?: { case?: 'upper' | 'lower' },
): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '0';
  const v = Math.round(tokens);
  if (v < 1_000) return String(v);
  const lower = opts?.case === 'lower';
  const K = lower ? 'k' : 'K';
  const M = lower ? 'm' : 'M';
  const B = lower ? 'b' : 'B';
  if (v >= 999_950_000) return `${(v / 1_000_000_000).toFixed(2)}${B}`;
  if (v >= 999_500) return `${(v / 1_000_000).toFixed(1)}${M}`;
  if (v >= 10_000) return `${Math.round(v / 1_000)}${K}`;
  return `${(v / 1_000).toFixed(1)}${K}`;
}

export interface DurationUnits {
  d?: string;
  h?: string;
  m?: string;
}

/** Formats durations in minutes: `0` -> '0m', `45` -> '45m', `482` -> '8h 2m', `1500` -> '1d 1h'. */
export function formatDurationMinutes(minutes: number, units?: DurationUnits): string {
  const d = units?.d ?? 'd';
  const h = units?.h ?? 'h';
  const m = units?.m ?? 'm';
  if (!Number.isFinite(minutes) || minutes <= 0) return `0${m}`;
  const total = Math.round(minutes);
  if (total < 60) return `${total}${m}`;
  if (total < 1440) {
    const hrs = Math.floor(total / 60);
    const rem = total % 60;
    return rem > 0 ? `${hrs}${h} ${rem}${m}` : `${hrs}${h}`;
  }
  const days = Math.floor(total / 1440);
  const remHrs = Math.floor((total % 1440) / 60);
  return `${days}${d} ${remHrs}${h}`;
}

/** Formats uptime seconds: `42` -> '42s', `725` -> '12m 5s', `11640` -> '3h 14m', `86420` -> '1d 0h'. */
export function formatUptimeSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const total = Math.floor(seconds);
  if (total < 60) return `${total}s`;
  if (total < 3600) return `${Math.floor(total / 60)}m ${total % 60}s`;
  if (total < 86_400) return `${Math.floor(total / 3600)}h ${Math.floor((total % 3600) / 60)}m`;
  return `${Math.floor(total / 86_400)}d ${Math.floor((total % 86_400) / 3600)}h`;
}

/** Formats latencies in ms: null/neg -> '—', `180` -> '180ms', `1400` -> '1.4s', `72000` -> '1m 12s'. */
export function formatLatencyMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1_000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1_000).toFixed(1)}s`;
  const totalSec = Math.round(ms / 1_000);
  return `${Math.floor(totalSec / 60)}m ${totalSec % 60}s`;
}

/** Formats percentages from either 0..100 values or 0..1 ratios (`opts.isRatio: true`). */
export function formatPercent(
  value: number,
  opts?: { isRatio?: boolean; decimals?: number },
): string {
  if (!Number.isFinite(value)) return '0%';
  const pct = opts?.isRatio ? value * 100 : value;
  const decimals = opts?.decimals ?? 0;
  return decimals > 0 ? `${pct.toFixed(decimals)}%` : `${Math.round(pct)}%`;
}

/**
 * Formats an ISO reset timestamp into a spaced countdown (`'5d 5h'`, `'4h 55m'`, `'42m'`, `'<1m'`).
 * Returns `null` when the timestamp is missing, invalid, or already in the past.
 */
export function formatResetCountdown(
  resetTimeIso: string | null | undefined,
  nowMs = Date.now(),
  units?: DurationUnits,
): string | null {
  if (!resetTimeIso || !Number.isFinite(nowMs)) return null;
  const targetMs = Date.parse(resetTimeIso);
  if (!Number.isFinite(targetMs)) return null;
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return null;
  const d = units?.d ?? 'd';
  const h = units?.h ?? 'h';
  const m = units?.m ?? 'm';
  if (diffMs < 60_000) return `<1${m}`;
  const totalMin = Math.floor(diffMs / 60_000);
  if (totalMin < 60) return `${totalMin}${m}`;
  if (totalMin < 1440) {
    const hrs = Math.floor(totalMin / 60);
    const rem = totalMin % 60;
    return rem > 0 ? `${hrs}${h} ${rem}${m}` : `${hrs}${h}`;
  }
  const days = Math.floor(totalMin / 1440);
  const remHrs = Math.floor((totalMin % 1440) / 60);
  return remHrs > 0 ? `${days}${d} ${remHrs}${h}` : `${days}${d}`;
}

/** Formats elapsed time since a timestamp (`'just now'`, `'12s ago'`, `'3m ago'`, `'2h ago'`, `'2d ago'`). */
export function formatRelativeAge(
  timestampMs: number | null | undefined,
  nowMs = Date.now(),
): string {
  if (timestampMs == null || !Number.isFinite(timestampMs) || !Number.isFinite(nowMs)) {
    return 'just now';
  }
  const diffSec = Math.floor(Math.max(0, nowMs - timestampMs) / 1000);
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86_400)}d ago`;
}
