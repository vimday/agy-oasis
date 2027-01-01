import {
  CURRENCY_META,
  FX_CURRENCIES,
  formatCurrency,
  isValidFxRate,
  type CurrencyCode,
  type CurrencyMeta,
} from '@agy-oasis/protocol';
import type { OasisDb } from '@agy-oasis/store';

export {
  CURRENCY_META,
  FX_CURRENCIES,
  formatCurrency,
  isValidFxRate,
  type CurrencyMeta,
};

const FX_SOURCES = ['https://open.er-api.com/v6/latest/USD', 'https://api.frankfurter.app/latest?from=USD'];

export function parseExchangeRates(json: unknown): Record<string, number> | null {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  const obj = json as Record<string, unknown>;
  if (obj.result != null && obj.result !== 'success') return null;
  const rawRates = obj.rates;
  if (!rawRates || typeof rawRates !== 'object' || Array.isArray(rawRates)) return null;
  const parsed: Record<string, number> = {};
  let count = 0;
  for (const cur of FX_CURRENCIES) {
    const v = (rawRates as Record<string, unknown>)[cur];
    if (isValidFxRate(v, cur)) {
      parsed[cur] = v;
      count++;
    }
  }
  return count > 0 ? parsed : null;
}

export interface FxRateCacheRecord {
  rates: Record<string, number>;
  source: string;
  updatedAt: number;
}

export class ExchangeRateCache {
  private readonly db: OasisDb | null;
  private readonly ttlMs: number;
  private readonly fetcher: typeof fetch;
  private memory: FxRateCacheRecord | null = null;
  private inFlight: Promise<Record<string, number>> | null = null;
  private lastAttemptAt = 0;

  constructor(options: { db?: OasisDb | null; ttlMs?: number; fetcher?: typeof fetch } = {}) {
    this.db = options.db ?? null;
    this.ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
    this.fetcher = options.fetcher ?? fetch;
  }

  private readRecord(): FxRateCacheRecord | null {
    if (this.memory) return this.memory;
    const fromDb = this.db?.getSetting<FxRateCacheRecord>('fx_rates_v1') ?? null;
    if (fromDb?.rates) {
      this.memory = fromDb;
      return fromDb;
    }
    return null;
  }

  getRates(): Record<string, number> {
    const rec = this.readRecord();
    const out: Record<string, number> = { USD: 1 };
    for (const cur of FX_CURRENCIES) {
      out[cur] = rec && isValidFxRate(rec.rates[cur], cur) ? rec.rates[cur] : CURRENCY_META[cur].fallback;
    }
    return out;
  }

  getRate(currency: CurrencyCode | string): number {
    if (currency === 'USD') return 1;
    return this.getRates()[currency] ?? CURRENCY_META[currency]?.fallback ?? 1;
  }

  isStale(nowMs = Date.now()): boolean {
    const rec = this.readRecord();
    return !rec || !Number.isFinite(rec.updatedAt) || nowMs - rec.updatedAt >= this.ttlMs;
  }

  async refresh(force = false): Promise<Record<string, number>> {
    if (!force && !this.isStale()) return this.getRates();
    if (!force && this.lastAttemptAt && Date.now() - this.lastAttemptAt < 5 * 60_000) return this.getRates();
    if (this.inFlight) return this.inFlight;
    this.lastAttemptAt = Date.now();
    const run = async (): Promise<Record<string, number>> => {
      for (const url of FX_SOURCES) {
        try {
          const res = await this.fetcher(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
          if (!res.ok) {
            void (res as { body?: { cancel?: () => Promise<unknown> } | null }).body?.cancel?.().catch(() => {});
            continue;
          }
          const parsed = parseExchangeRates(await res.json());
          if (!parsed) continue;
          const prev = this.readRecord();
          const merged: Record<string, number> = {};
          for (const cur of FX_CURRENCIES) merged[cur] = parsed[cur] ?? prev?.rates?.[cur] ?? CURRENCY_META[cur].fallback;
          const rec: FxRateCacheRecord = { rates: merged, source: url, updatedAt: Date.now() };
          this.memory = rec;
          this.db?.setSetting('fx_rates_v1', rec);
          return this.getRates();
        } catch { /* try next FX provider */ }
      }
      return this.getRates();
    };
    const job = run().finally(() => {
      if (this.inFlight === job) this.inFlight = null;
    });
    this.inFlight = job;
    return job;
  }
}
