import type { QuotaSnapshot } from '@agy-oasis/protocol';
import type { QuotaTone } from '@agy-oasis/sensory-engine';
import type { StageState } from '../types.js';

export type SidebarRowVisualState = 'running' | 'waiting' | 'idle';

const CONVERSATION_HREF_RE = /^\/c\/([^/?#]+)/;
const SVG_NS = 'http://www.w3.org/2000/svg';

export function formatShortDate(tsMs: number): string {
  const d = new Date(tsMs);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function buildActionIconSvg(doc: Document, kind: 'edit' | 'fork' | 'busy'): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '15'); svg.setAttribute('height', '15'); svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.45');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', kind === 'edit'
    ? 'M11.2 2.4a1.6 1.6 0 0 1 2.3 2.3L6 12.2 3 13l.8-3 7.4-7.6z'
    : kind === 'fork'
      ? 'M5 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 6.5V10m6-3.5c0 2-6 1.2-6 3.5'
      : 'M8 2.5a5.5 5.5 0 1 1-4.8 2.8');
  svg.appendChild(path);
  return svg;
}

export function resolveQuotaTone(quota: QuotaSnapshot | null | undefined): QuotaTone {
  const fracs = [quota?.primary5h?.remainingFraction, quota?.primary7d?.remainingFraction].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v),
  );
  if (!fracs.length) return 'ok';
  const minFrac = Math.min(...fracs);
  if (minFrac <= 0.1) return 'critical';
  if (minFrac <= 0.25) return 'warning';
  return 'ok';
}

function parseConversationHref(href: string | null | undefined): string {
  const m = href ? CONVERSATION_HREF_RE.exec(href.trim()) : null;
  if (!m?.[1]) return '';
  try { return decodeURIComponent(m[1]).trim(); } catch { return m[1].trim(); }
}

/** Extracts conversation ID from data attributes or `<a href="/c/<id>">` links on/inside a sidebar row. */
export function extractSidebarConversationId(row: Element): string {
  const direct = (row.getAttribute('data-cascade-id') || row.getAttribute('data-conversation-id') || '').trim();
  if (direct) return direct;
  const ownHref = parseConversationHref(row.getAttribute('href'));
  if (ownHref) return ownHref;
  const childHref = parseConversationHref(row.querySelector('a[href^="/c/"]')?.getAttribute('href'));
  if (childHref) return childHref;
  return parseConversationHref(row.closest('a[href^="/c/"]')?.getAttribute('href'));
}

export function detectSidebarRowDomState(row: Element): SidebarRowVisualState {
  if (row.querySelector('[data-testid="waiting-indicator"]')) return 'waiting';
  if (row.matches?.('[data-running="true"]') || row.querySelector('.animate-spin, [data-running="true"]')) return 'running';
  return 'idle';
}

export interface SidebarRowTracker {
  domActiveCids: Set<string>;
  domStoppedAt: Map<string, number>;
}

export function createSidebarRowTracker(): SidebarRowTracker {
  return { domActiveCids: new Set(), domStoppedAt: new Map() };
}

/**
 * Resolves a sidebar row's visual state by combining live Antigravity DOM indicators
 * with daemon `sidebarStates` & `activeConversation`:
 * - Live DOM spinner/waiting cues light up immediately (<50ms).
 * - When a row's live DOM indicator disappears (Cancel/Stop clicked), stale daemon
 *   `'running'`/`'waiting'` state is suppressed immediately until a newer daemon update arrives.
 */
export function resolveSidebarRowState(
  row: Element,
  cid: string,
  state: StageState,
  tracker: SidebarRowTracker,
  nowMs = Date.now(),
): SidebarRowVisualState {
  const domState = detectSidebarRowDomState(row);
  if (domState !== 'idle') {
    if (cid) {
      tracker.domActiveCids.add(cid);
      tracker.domStoppedAt.delete(cid);
    }
    return domState;
  }

  if (cid && tracker.domActiveCids.has(cid)) {
    tracker.domActiveCids.delete(cid);
    tracker.domStoppedAt.set(cid, nowMs);
  }

  const info = cid ? state.sidebarStates?.[cid] : undefined;
  const activeConv = cid && state.activeConversation?.conversationId === cid ? state.activeConversation : null;
  const daemonState: SidebarRowVisualState = activeConv
    ? (activeConv.isWaitingUser ? 'waiting' : activeConv.isActive ? 'running' : 'idle')
    : (info?.state ?? 'idle');

  if (daemonState === 'idle') {
    if (cid) tracker.domStoppedAt.delete(cid);
    return 'idle';
  }

  const stoppedAt = cid ? tracker.domStoppedAt.get(cid) : undefined;
  if (stoppedAt !== undefined) {
    const daemonUpdatedAt = activeConv?.updatedAt ?? info?.updatedAt ?? 0;
    if (daemonUpdatedAt > stoppedAt + 250) {
      tracker.domStoppedAt.delete(cid);
      return daemonState;
    }
    return 'idle';
  }
  return daemonState;
}
