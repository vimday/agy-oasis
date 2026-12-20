import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { getStudioTransport } from './api-client.js';
import type { StudioTransport } from './transport.js';

// Delayed writes must go back to the same host, even if another Studio has mounted.
export const StudioTransportContext = createContext<StudioTransport | undefined>(undefined);

export function useStudioApi(): StudioTransport {
  return useContext(StudioTransportContext) ?? getStudioTransport();
}
