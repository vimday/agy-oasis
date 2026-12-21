import { normalizeMarketSymbols, type MarketSnapshot } from '@agy-oasis/protocol';
import type { OasisDb, SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import { MarketTickerService, type MarketFetchFn } from '@agy-oasis/telemetry';

export interface MarketBridge {
  getLatest: () => MarketSnapshot;
  refreshIfNeeded: (force?: boolean) => Promise<MarketSnapshot>;
}

export function createMarketBridge(deps: {
  db: OasisDb;
  settings: SettingsStore;
  power?: PowerServices;
  fetcher?: MarketFetchFn;
}): MarketBridge {
  const fetcher: MarketFetchFn = deps.fetcher ?? (deps.power
    ? (url, init) => deps.power!.proxy.fetch(url, { headers: init?.headers, signal: init?.signal, timeoutMs: 4500 })
    : (url, init) => fetch(url, init));

  const service = new MarketTickerService({ db: deps.db, ttlMs: 60_000, timeoutMs: 4500, fetcher });

  const activeSymbols = () => {
    const t = deps.settings.getConfig().telemetry;
    if (!t.enabled || !t.marketTickerEnabled) return [];
    return normalizeMarketSymbols(t.marketTickerSymbols);
  };

  return {
    getLatest: () => {
      const syms = activeSymbols();
      return syms.length ? service.getLatest(syms) : { updatedAt: 0, items: [] };
    },
    refreshIfNeeded: async (force = false) => {
      const syms = activeSymbols();
      if (!syms.length) return { updatedAt: 0, items: [] };
      return service.refresh(syms, { force });
    },
  };
}
