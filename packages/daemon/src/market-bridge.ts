import { normalizeMarketSymbols, type MarketSnapshot, type TelemetryConfig } from '@agy-oasis/protocol';
import type { OasisDb, SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import { MarketTickerService, type MarketFetchFn } from '@agy-oasis/telemetry';

type MarketTelemetrySlice = Pick<TelemetryConfig, 'enabled' | 'marketTickerEnabled' | 'marketTickerSymbols'>;

export interface MarketBridge {
  getLatest: (telemetry?: MarketTelemetrySlice) => MarketSnapshot;
  refreshIfNeeded: (force?: boolean, telemetry?: MarketTelemetrySlice) => Promise<MarketSnapshot>;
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

  const activeSymbols = (telemetry?: MarketTelemetrySlice) => {
    const t = telemetry ?? deps.settings.getConfig().telemetry;
    if (!t.enabled || !t.marketTickerEnabled) return [];
    return normalizeMarketSymbols(t.marketTickerSymbols);
  };

  return {
    getLatest: (telemetry?: MarketTelemetrySlice) => {
      const syms = activeSymbols(telemetry);
      return syms.length ? service.getLatest(syms) : { updatedAt: 0, items: [] };
    },
    refreshIfNeeded: async (force = false, telemetry?: MarketTelemetrySlice) => {
      const syms = activeSymbols(telemetry);
      if (!syms.length) return { updatedAt: 0, items: [] };
      return service.refresh(syms, { force });
    },
  };
}
