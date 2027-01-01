import {
  DEFAULT_MARKET_SYMBOLS,
  MARKET_PRESET_MAP,
  normalizeMarketSymbols,
  parseCnEquitySymbol,
  type MarketAssetKind,
  type MarketQuote,
  type MarketSnapshot,
} from '@agy-oasis/protocol';
import type { OasisDb } from '@agy-oasis/store';

export interface MarketFetchResponse {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
}

export type MarketFetchFn = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<MarketFetchResponse>;

interface MarketProviderMapping {
  eastmoneySecid?: string;
  eastmoneyCode?: string;
  binanceSymbol?: string;
  tencentCode?: string;
  yahooSymbol: string;
  currency?: string;
}

const PROVIDER_MAP: Readonly<Record<string, MarketProviderMapping>> = Object.freeze({
  SSE: { eastmoneySecid: '1.000001', eastmoneyCode: '000001', tencentCode: 'sh000001', yahooSymbol: '000001.SS', currency: '' },
  SZSE: { eastmoneySecid: '0.399001', eastmoneyCode: '399001', tencentCode: 'sz399001', yahooSymbol: '399001.SZ', currency: '' },
  HSI: { eastmoneySecid: '100.HSI', eastmoneyCode: 'HSI', yahooSymbol: '^HSI', currency: '' },
  NDX: { eastmoneySecid: '100.NDX', eastmoneyCode: 'NDX', yahooSymbol: '^NDX', currency: '' },
  SPX: { eastmoneySecid: '100.SPX', eastmoneyCode: 'SPX', yahooSymbol: '^GSPC', currency: '' },
  GOLD: { eastmoneySecid: '101.GC00Y', eastmoneyCode: 'GC00Y', yahooSymbol: 'GC=F', currency: 'USD' },
  NVDA: { eastmoneySecid: '105.NVDA', eastmoneyCode: 'NVDA', yahooSymbol: 'NVDA', currency: 'USD' },
  AAPL: { eastmoneySecid: '105.AAPL', eastmoneyCode: 'AAPL', yahooSymbol: 'AAPL', currency: 'USD' },
  BTC: { binanceSymbol: 'BTCUSDT', yahooSymbol: 'BTC-USD', currency: 'USD' },
  ETH: { binanceSymbol: 'ETHUSDT', yahooSymbol: 'ETH-USD', currency: 'USD' },
  SOL: { binanceSymbol: 'SOLUSDT', yahooSymbol: 'SOL-USD', currency: 'USD' },
});

function resolveProviderMapping(symbol: string): MarketProviderMapping {
  const preset = PROVIDER_MAP[symbol];
  if (preset) return preset;
  const cn = parseCnEquitySymbol(symbol);
  if (cn) {
    return {
      eastmoneySecid: cn.eastmoneySecid,
      eastmoneyCode: cn.code,
      tencentCode: cn.tencentCode,
      yahooSymbol: cn.yahooSymbol,
      currency: 'CNY',
    };
  }
  const hk = symbol.match(/^(\d{4,5})\.HK$/);
  if (hk) {
    const code5 = hk[1]!.padStart(5, '0');
    return {
      eastmoneySecid: `116.${code5}`,
      eastmoneyCode: code5,
      yahooSymbol: symbol,
      currency: 'HKD',
    };
  }
  return { yahooSymbol: symbol };
}

function cleanQuoteName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Eastmoney pads 3-char CN stock names like "五 粮 液"; collapse spaces between CJK glyphs only.
  return trimmed.replace(/(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '');
}

const MARKET_DB_KEY = 'market_quotes_v1';
const USER_AGENT = 'Mozilla/5.0 (compatible; agy-oasis/1.0)';

interface MarketCacheRecord {
  updatedAt: number;
  bySymbol: Record<string, MarketQuote>;
}

function makeQuote(
  symbol: string,
  price: number,
  change: number | null,
  changePct: number | null,
  source: string,
  nowMs: number,
  currencyFallback = '',
  nameFallback = '',
): MarketQuote {
  const preset = MARKET_PRESET_MAP[symbol];
  const kind: MarketAssetKind = preset?.kind ?? (symbol.endsWith('-USD') || symbol.endsWith('USDT') ? 'crypto' : 'equity');
  return {
    symbol,
    label: preset?.label || nameFallback || symbol,
    zhLabel: preset?.zhLabel || preset?.label || nameFallback || symbol,
    kind,
    currency: preset ? preset.currency : currencyFallback,
    price,
    change: change !== null && Number.isFinite(change) ? change : null,
    changePct: changePct !== null && Number.isFinite(changePct) ? changePct : null,
    source,
    updatedAt: nowMs,
  };
}

export function parseEastmoneyBatch(json: unknown, codeToSymbol: ReadonlyMap<string, string>, nowMs = Date.now()): MarketQuote[] {
  if (!json || typeof json !== 'object') return [];
  const diff = (json as { data?: { diff?: unknown } }).data?.diff;
  if (!Array.isArray(diff)) return [];
  const out: MarketQuote[] = [];
  for (const row of diff) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const code = typeof r.f12 === 'string' ? r.f12.toUpperCase() : '';
    const mkt = r.f13 !== undefined && r.f13 !== null ? String(r.f13) : '';
    const sym = (mkt ? codeToSymbol.get(`${mkt}.${code}`) : undefined) ?? codeToSymbol.get(code);
    const price = typeof r.f2 === 'number' ? r.f2 : Number(r.f2);
    if (!sym || !Number.isFinite(price) || price <= 0) continue;
    const pct = typeof r.f3 === 'number' ? r.f3 : Number(r.f3);
    const chg = typeof r.f4 === 'number' ? r.f4 : Number(r.f4);
    const name = typeof r.f14 === 'string' ? cleanQuoteName(r.f14) : '';
    const currency = resolveProviderMapping(sym).currency ?? '';
    out.push(makeQuote(sym, price, Number.isFinite(chg) ? chg : null, Number.isFinite(pct) ? pct : null, 'eastmoney', nowMs, currency, name));
  }
  return out;
}

export function parseBinanceBatch(json: unknown, bnToSymbol: ReadonlyMap<string, string>, nowMs = Date.now()): MarketQuote[] {
  const rows = Array.isArray(json) ? json : json && typeof json === 'object' ? [json] : [];
  const out: MarketQuote[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const bnSym = typeof r.symbol === 'string' ? r.symbol.toUpperCase() : '';
    const sym = bnToSymbol.get(bnSym);
    const price = Number(r.lastPrice);
    if (!sym || !Number.isFinite(price) || price <= 0) continue;
    const chg = Number(r.priceChange);
    const pct = Number(r.priceChangePercent);
    out.push(makeQuote(sym, price, Number.isFinite(chg) ? chg : null, Number.isFinite(pct) ? pct : null, 'binance', nowMs, 'USD'));
  }
  return out;
}

export function parseTencentQuote(text: string, symbol: string, nowMs = Date.now()): MarketQuote | null {
  const m = text.match(/="([^"]+)"/);
  if (!m) return null;
  const parts = m[1]!.split('~');
  const price = Number(parts[3]);
  if (!Number.isFinite(price) || price <= 0) return null;
  const chg = Number(parts[31]);
  const pct = Number(parts[32]);
  const currency = resolveProviderMapping(symbol).currency ?? '';
  return makeQuote(symbol, price, Number.isFinite(chg) ? chg : null, Number.isFinite(pct) ? pct : null, 'tencent', nowMs, currency);
}

export function parseYahooChartQuote(json: unknown, symbol: string, nowMs = Date.now()): MarketQuote | null {
  if (!json || typeof json !== 'object') return null;
  const res = (json as { chart?: { result?: Array<{ meta?: Record<string, unknown> }> } }).chart?.result?.[0];
  const meta = res?.meta;
  if (!meta) return null;
  const price = Number(meta.regularMarketPrice);
  if (!Number.isFinite(price) || price <= 0) return null;
  const prev = Number(meta.chartPreviousClose ?? meta.previousClose);
  const chg = Number.isFinite(prev) && prev > 0 ? price - prev : null;
  const pct = chg !== null && prev > 0 ? (chg / prev) * 100 : null;
  const currency = typeof meta.currency === 'string' ? meta.currency : '';
  return makeQuote(symbol, price, chg, pct, 'yahoo', nowMs, currency);
}

export class MarketTickerService {
  private readonly db: OasisDb | null;
  private readonly ttlMs: number;
  private readonly failureBackoffMs: number;
  private readonly timeoutMs: number;
  private readonly fetcher: MarketFetchFn;
  private memory: MarketCacheRecord | null = null;
  private inFlight: Promise<MarketSnapshot> | null = null;
  private inFlightKey = '';
  private readonly failedAtBySymbol = new Map<string, number>();

  constructor(opts: { db?: OasisDb | null; ttlMs?: number; failureBackoffMs?: number; timeoutMs?: number; fetcher?: MarketFetchFn } = {}) {
    this.db = opts.db ?? null;
    this.ttlMs = Math.max(10_000, opts.ttlMs ?? 60_000);
    this.failureBackoffMs = Math.max(1_000, opts.failureBackoffMs ?? 60_000);
    this.timeoutMs = Math.max(1_000, opts.timeoutMs ?? 4_500);
    this.fetcher = opts.fetcher ?? ((url, init) => fetch(url, init));
  }

  private readCache(): MarketCacheRecord {
    if (this.memory) return this.memory;
    const saved = this.db?.getSetting<MarketCacheRecord>(MARKET_DB_KEY);
    if (saved && saved.bySymbol && typeof saved.bySymbol === 'object') {
      this.memory = saved;
      return saved;
    }
    this.memory = { updatedAt: 0, bySymbol: {} };
    return this.memory;
  }

  getLatest(symbols?: readonly string[]): MarketSnapshot {
    const syms = normalizeMarketSymbols(symbols?.length ? symbols : DEFAULT_MARKET_SYMBOLS);
    const cache = this.readCache();
    const items: MarketQuote[] = [];
    for (const s of syms) {
      const q = cache.bySymbol[s];
      if (q && Number.isFinite(q.price)) items.push(q);
    }
    return { updatedAt: cache.updatedAt, items };
  }

  isStale(symbols: readonly string[], nowMs = Date.now()): boolean {
    const syms = normalizeMarketSymbols(symbols);
    if (!syms.length) return false;
    const cache = this.readCache();
    if (!cache.updatedAt || nowMs - cache.updatedAt >= this.ttlMs) return true;
    return syms.some((s) => !cache.bySymbol[s] || nowMs - cache.bySymbol[s]!.updatedAt >= this.ttlMs);
  }

  async refresh(symbols: readonly string[], opts: { force?: boolean; nowMs?: number } = {}): Promise<MarketSnapshot> {
    const syms = normalizeMarketSymbols(symbols.length ? symbols : DEFAULT_MARKET_SYMBOLS);
    if (!syms.length) return { updatedAt: 0, items: [] };
    const nowMs = opts.nowMs ?? Date.now();
    if (!opts.force) {
      const cache = this.readCache();
      const needsFetch = syms.some((s) => {
        const q = cache.bySymbol[s];
        if (q && nowMs - q.updatedAt < this.ttlMs) return false;
        const failedAt = this.failedAtBySymbol.get(s) ?? 0;
        return !failedAt || nowMs - failedAt >= this.failureBackoffMs;
      });
      if (!needsFetch) return this.getLatest(syms);
    }
    const key = syms.join(',');
    if (this.inFlight && this.inFlightKey === key) return this.inFlight;

    const job = this.fetchAll(syms, nowMs).finally(() => {
      if (this.inFlight === job) { this.inFlight = null; this.inFlightKey = ''; }
    });
    this.inFlight = job;
    this.inFlightKey = key;
    return job;
  }

  private async safeFetch(url: string): Promise<MarketFetchResponse | null> {
    try {
      const res = await this.fetcher(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json,text/plain,*/*' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) {
        void (res as { body?: { cancel?: () => Promise<unknown> } | null }).body?.cancel?.().catch(() => {});
        return null;
      }
      return res;
    } catch {
      return null;
    }
  }

  private async fetchAll(syms: string[], nowMs = Date.now()): Promise<MarketSnapshot> {
    const found = new Map<string, MarketQuote>();
    const emSecids: string[] = [];
    const emCodeMap = new Map<string, string>();
    const bnSyms: string[] = [];
    const bnMap = new Map<string, string>();

    for (const s of syms) {
      const m = resolveProviderMapping(s);
      if (m.eastmoneySecid && m.eastmoneyCode) {
        emSecids.push(m.eastmoneySecid);
        emCodeMap.set(m.eastmoneySecid.toUpperCase(), s);
        if (!emCodeMap.has(m.eastmoneyCode.toUpperCase())) emCodeMap.set(m.eastmoneyCode.toUpperCase(), s);
      } else if (m.binanceSymbol) {
        bnSyms.push(m.binanceSymbol);
        bnMap.set(m.binanceSymbol.toUpperCase(), s);
      }
    }

    const tasks: Array<Promise<void>> = [];
    if (emSecids.length) {
      const url = `https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&secids=${encodeURIComponent(emSecids.join(','))}&fields=f2,f3,f4,f12,f13,f14`;
      tasks.push(this.safeFetch(url).then(async (res) => {
        if (!res) return;
        for (const q of parseEastmoneyBatch(await res.json().catch(() => null), emCodeMap, nowMs)) found.set(q.symbol, q);
      }));
    }
    if (bnSyms.length) {
      const url = `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(bnSyms))}`;
      tasks.push(this.safeFetch(url).then(async (res) => {
        if (!res) return;
        for (const q of parseBinanceBatch(await res.json().catch(() => null), bnMap, nowMs)) found.set(q.symbol, q);
      }));
    }
    await Promise.allSettled(tasks);

    // Resilient fallback for any missed preset OR user-added custom symbols (Tencent CN + Yahoo v8)
    const missing = syms.filter((s) => !found.has(s));
    if (missing.length) {
      await Promise.allSettled(missing.map(async (s) => {
        const m = resolveProviderMapping(s);
        if (m.tencentCode) {
          const r = await this.safeFetch(`https://qt.gtimg.cn/q=${encodeURIComponent(m.tencentCode)}`);
          const q = r ? parseTencentQuote(await r.text().catch(() => ''), s, nowMs) : null;
          if (q) { found.set(s, q); return; }
        }
        const ySym = m.yahooSymbol;
        const r = await this.safeFetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?range=1d&interval=5m`);
        const q = r ? parseYahooChartQuote(await r.json().catch(() => null), s, nowMs) : null;
        if (q) found.set(s, q);
      }));
    }

    for (const s of syms) {
      if (found.has(s)) this.failedAtBySymbol.delete(s);
      else this.failedAtBySymbol.set(s, nowMs);
    }
    const prev = this.readCache();
    if (found.size > 0) {
      const merged: Record<string, MarketQuote> = { ...prev.bySymbol };
      for (const [sym, quote] of found) merged[sym] = quote;
      const next: MarketCacheRecord = { updatedAt: nowMs, bySymbol: merged };
      this.memory = next;
      try { this.db?.setSetting(MARKET_DB_KEY, next); } catch {}
    }
    return this.getLatest(syms);
  }
}
