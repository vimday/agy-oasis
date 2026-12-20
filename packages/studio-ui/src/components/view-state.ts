import type { RequestLogItem } from '../types.js';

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
  anomalies: boolean;
  sortBy: RequestSortKey;
  expandedId: string | null;
  page: number;
}

export const defaultSessions: SessionView = { filter: 'all', expandedId: null, reveal: false };
export const defaultRequests: RequestView = {
  source: 'all', session: null, model: '', exact: false, anomalies: false, sortBy: 'newest', expandedId: null, page: 0,
};
