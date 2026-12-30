import type { RequestLogItem, StudioSessionItem } from '../types.js';

export function requiresAttention(session: StudioSessionItem): boolean {
  return session.orbState === 'waiting' ||
    session.subagents.some((agent) => agent.status === 'waiting' || agent.status === 'error');
}

export interface SessionView {
  filter: 'all' | 'active' | 'attention';
  expandedId: string | null;
  reveal: boolean;
}

export type RequestSortKey = 'newest' | 'cost' | 'tokens' | 'ttft' | 'tps';

export interface RequestView {
  source: RequestLogItem['source'] | 'all';
  session: string | null;
  model: string;
  exact: boolean;
  backendKey: string;
  anomalies: boolean;
  sortBy: RequestSortKey;
  expandedId: string | null;
  page: number;
}

export const defaultSessions: SessionView = { filter: 'all', expandedId: null, reveal: false };
export const defaultRequests: RequestView = {
  source: 'all', session: null, model: '', exact: false, backendKey: '', anomalies: false, sortBy: 'newest', expandedId: null, page: 0,
};
