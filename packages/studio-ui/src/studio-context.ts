import { createContext } from 'preact';
import { useContext, useLayoutEffect } from 'preact/hooks';
import type { SearchFeature } from './navigation.js';
import type { StudioTransport } from './transport.js';

let defaultTransportGetter: (() => StudioTransport) | null = null;
export function registerDefaultStudioTransport(getter: () => StudioTransport): void {
  defaultTransportGetter = getter;
}

// Delayed writes must go back to the same host, even if another Studio has mounted.
export const StudioTransportContext = createContext<StudioTransport | undefined>(undefined);

export function useStudioApi(): StudioTransport {
  const ctx = useContext(StudioTransportContext);
  if (ctx) return ctx;
  if (defaultTransportGetter) return defaultTransportGetter();
  throw new Error('StudioTransportContext missing');
}

// Delivered once per explicit search. No persistent state or global listeners.
export const SearchTarget = createContext<SearchFeature | null>(null);

export function useSearchTarget(key: SearchFeature['key'], reveal: () => void) {
  const target = useContext(SearchTarget);
  useLayoutEffect(() => { if (target?.key === key) reveal(); }, [target]);
}
