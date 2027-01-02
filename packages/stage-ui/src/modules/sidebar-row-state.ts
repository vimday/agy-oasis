import type { QuotaSnapshot } from '@agy-oasis/protocol';
import type { QuotaTone } from '@agy-oasis/sensory-engine';
import type { StageState } from '../types.js';

export type SidebarRowVisualState = 'running' | 'waiting' | 'idle';

const CONVERSATION_HREF_RE = /^\/(?:(?:app|remote\/[^/]+|w\/[^/]+|workspaces?\/[^/]+)\/)?c\/([^/?#]+)\/?$/;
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
  const childHref = parseConversationHref(row.querySelector('a[href*="/c/"]')?.getAttribute('href'));
  if (childHref) return childHref;
  return parseConversationHref(row.closest('a[href*="/c/"]')?.getAttribute('href'));
}

const RUNNING_SECTION_RE = /^(?:(?:running|active|in progress)\b|运行中|進行中|进行中)/i;
const WAITING_SECTION_RE = /^(?:(?:waiting|needs input|input needed|awaiting input|needs attention|pending)\b|等待|待处理|待處理|需要输入|需要輸入|待输入|待輸入)/i;
const IDLE_SECTION_RE = /^(?:(?:idle|unread|recent|history|completed|archived)\b|空闲|空閒|未读|未讀|最近|历史|歷史|已完成|已归档|已歸檔)/i;
const NEUTRAL_SECTION_RE = /^(?:(?:pinned|starred|favorites?|workspaces?)\b|置顶|置頂|已置顶|已置頂|星标|星標|收藏)/i;
const ATTR_RUNNING_RE = /(?:^|[\s_-])(?:running|active|in[\s_-]?progress)(?:$|[\s_-])|运行中|進行中|进行中/i;
const ATTR_WAITING_RE = /(?:^|[\s_-])(?:waiting|needs[\s_-]?input|input[\s_-]?needed|needs[\s_-]?attention|pending)(?:$|[\s_-])|等待|待处理|待處理|需要输入|需要輸入|待输入|待輸入/i;
const ATTR_IDLE_RE = /(?:^|[\s_-])(?:idle|unread|recent|history|completed|archived)(?:$|[\s_-])|空闲|空閒|未读|未讀|最近|历史|歷史|已完成|已归档|已歸檔/i;
const ATTR_NEUTRAL_RE = /(?:^|[\s_-])(?:pinned|starred|favorites?|workspaces?)(?:$|[\s_-])|置顶|置頂|已置顶|已置頂|星标|星標|收藏/i;
const SIDEBAR_ROW_SEL = '[data-testid="conversation-row-sidebar"],.agy-sidebar-row,[data-testid="conversation-row-history"]';
const HEADING_SEL = 'h1,h2,h3,h4,[role="heading"],[data-testid*="header"],[data-testid*="section-title"]';

function classifySectionText(raw: string | null | undefined, fromAttr = false): SidebarRowVisualState | 'neutral' | null {
  const txt = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!txt || txt.length > (fromAttr ? 64 : 32)) return null;
  if ((fromAttr ? ATTR_RUNNING_RE : RUNNING_SECTION_RE).test(txt)) return 'running';
  if ((fromAttr ? ATTR_WAITING_RE : WAITING_SECTION_RE).test(txt)) return 'waiting';
  if ((fromAttr ? ATTR_IDLE_RE : IDLE_SECTION_RE).test(txt)) return 'idle';
  if ((fromAttr ? ATTR_NEUTRAL_RE : NEUTRAL_SECTION_RE).test(txt)) return 'neutral';
  return null;
}

function isRowWrapper(el: Element): boolean {
  return Boolean(el.matches?.(SIDEBAR_ROW_SEL) || el.querySelector?.(SIDEBAR_ROW_SEL));
}

function isSingleRowWrapper(el: Element): boolean {
  if (el.matches?.(SIDEBAR_ROW_SEL)) return true;
  if (!el.querySelector?.(SIDEBAR_ROW_SEL) || el.querySelector?.(HEADING_SEL)) return false;
  return (el.children?.length ?? 0) === 1;
}

function readOwnSectionLabel(el: Element, allowPlainLabel: boolean): SidebarRowVisualState | 'neutral' | null {
  if (isRowWrapper(el)) return null;
  if (el.matches?.(HEADING_SEL)) return classifySectionText(el.textContent);
  if (!allowPlainLabel) return null;
  if (el.matches?.('button,a,input,textarea,select') || el.querySelector?.(HEADING_SEL)) return null;
  if (el.querySelector?.('button,a,input,textarea,select')) return null;
  return classifySectionText(el.textContent);
}

/** Detects whether Antigravity's sidebar explicitly groups a row under Running, Waiting, or Unread/Idle. */
export function detectSidebarRowSection(row: Element): SidebarRowVisualState | null {
  const attrHost = row.closest?.('[data-section], [data-sidebar-section], [data-group], [data-testid*="section"]');
  if (attrHost) {
    const attrVal = attrHost.getAttribute('data-section') || attrHost.getAttribute('data-sidebar-section')
      || attrHost.getAttribute('data-group') || attrHost.getAttribute('data-testid');
    const byAttr = classifySectionText(attrVal, true);
    if (byAttr === 'neutral') return null;
    if (byAttr) return byAttr;
  }
  let cur: Element | null = row;
  for (let depth = 0; cur && depth < 5; depth++) {
    let sib = cur.previousElementSibling;
    const listLevel = depth === 0 || isSingleRowWrapper(cur);
    for (let steps = 0; sib && steps < 40; steps++, sib = sib.previousElementSibling) {
      if (isRowWrapper(sib)) {
        if (listLevel && isSingleRowWrapper(sib)) continue;
        break;
      }
      // At container level above rows, only an explicit heading element (never another `<div>` section container) owns `cur`.
      const byHead = readOwnSectionLabel(sib, listLevel);
      if (byHead === 'neutral') return null;
      if (byHead) return byHead;
      if (sib.matches?.(HEADING_SEL)) return null;
      if (!listLevel && sib.querySelector?.(HEADING_SEL)) break;
    }
    const parent: Element | null = cur.parentElement;
    if (!parent || parent.matches?.('aside, .bg-sidebar, nav, body')) break;
    cur = parent;
  }
  return null;
}

function isOasisOwned(el: Element): boolean {
  return Boolean(el.closest?.('[data-oasis-root], .oasis-sb-beam-layer'));
}

function isElementHidden(el: Element, win?: Window | null, stopAt?: Element | null): boolean {
  const getCS = typeof win?.getComputedStyle === 'function' ? win.getComputedStyle.bind(win) : null;
  let cur: Element | null = /^animate/i.test(el.tagName || '') ? (el.closest?.('svg') ?? el) : el;
  for (let depth = 0; cur && cur !== stopAt && depth < 10; depth++) {
    if ((cur as HTMLElement).hidden === true) return true;
    const cls = cur.getAttribute?.('class') || '';
    if (/(?:^|\s)(?:hidden|invisible|opacity-0)(?:\s|$)/.test(cls)) return true;
    if (getCS) {
      const cs = getCS(cur);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) return true;
    }
    cur = cur.parentElement ?? null;
  }
  return false;
}

function hasVisibleHostMatch(row: Element, selector: string, win?: Window | null): boolean {
  const first = row.querySelector?.(selector);
  if (!first) return false;
  if (!isOasisOwned(first) && !isElementHidden(first, win, row)) return true;
  const list = row.querySelectorAll?.(selector);
  if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const el = list[i]!;
    if (!isOasisOwned(el) && !isElementHidden(el, win, row)) return true;
  }
  return false;
}

function hasAnimatedIndicator(row: Element, win?: Window | null): boolean {
  const rowGetAnims = (row as Element & {
    getAnimations?: (opts?: { subtree?: boolean }) => Array<{
      playState?: string; animationName?: string;
      effect?: { target?: Element | null; pseudoElement?: string | null; getTiming?: () => { iterations?: number }; getComputedTiming?: () => { iterations?: number } };
    }>;
  }).getAnimations;
  if (typeof rowGetAnims === 'function') {
    const anims = rowGetAnims.call(row, { subtree: true });
    for (let i = 0; i < anims.length; i++) {
      const a = anims[i];
      if (!a || a.playState !== 'running' || (a.animationName && a.animationName.startsWith('oasis-'))) continue;
      const iters = a.effect?.getTiming?.()?.iterations ?? a.effect?.getComputedTiming?.()?.iterations;
      if (iters !== Infinity) continue;
      const tgt = a.effect?.target;
      if (tgt === row && a.effect?.pseudoElement === '::before' && row.getAttribute?.('data-oasis-sb-running') === 'true') continue;
      if (tgt && (isOasisOwned(tgt) || isElementHidden(tgt, win, row))) continue;
      return true;
    }
    return false;
  }
  const candidates = row.querySelectorAll?.('[class*="animate-"], [style*="animation"]');
  if (candidates) {
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (isOasisOwned(el) || isElementHidden(el, win, row)) continue;
      const cls = el.getAttribute?.('class') || '';
      if (/(?:^|\s)animate-(?!none\b|in\b|out\b|fade|slide|zoom|collapse|expand)\S+/.test(cls)) return true;
      const st = el.getAttribute?.('style') || '';
      if (/(?:^|;)\s*animation(?:-name)?\s*:\s*(?!none\b)[^;]*\binfinite\b/i.test(st) && !/\bpaused\b/i.test(st)) return true;
    }
  }
  const getCS = typeof win?.getComputedStyle === 'function' ? win.getComputedStyle.bind(win) : null;
  if (!getCS) return false;
  const nodes = row.querySelectorAll?.('*');
  if (!nodes) return false;
  const limit = Math.min(nodes.length, 32);
  for (let i = 0; i < limit; i++) {
    const el = nodes[i];
    if (isOasisOwned(el)) continue;
    const cs = getCS(el);
    if (cs?.display === 'none' || cs?.visibility === 'hidden' || cs?.opacity === '0') continue;
    if (cs?.animationName && cs.animationName !== 'none' && !cs.animationName.startsWith('oasis-') && cs.animationPlayState !== 'paused' && cs.animationIterationCount === 'infinite') {
      return true;
    }
  }
  return false;
}

export function detectSidebarRowDomState(row: Element, allowPulse = true, win?: Window | null): SidebarRowVisualState {
  if (row.matches?.('[data-status="waiting"]') || hasVisibleHostMatch(row, '[data-testid="waiting-indicator"], [data-testid="needs-input-indicator"], [data-status="waiting"]', win)) return 'waiting';
  if (
    row.matches?.('[data-running="true"], [data-status="running"], [aria-busy="true"]') ||
    hasVisibleHostMatch(row, '.animate-spin, [data-running="true"], [data-status="running"], [data-testid="running-indicator"], [aria-busy="true"]', win)
  ) {
    return 'running';
  }
  if (allowPulse && (hasVisibleHostMatch(row, '.animate-pulse, .animate-bounce, [class*="animate-ping"], svg animate, svg animateTransform', win) || hasAnimatedIndicator(row, win))) return 'running';
  return 'idle';
}

export interface SidebarRowTracker {
  domActiveCids: Set<string>;
  domStoppedAt: Map<string, number>;
  rowDomState: WeakMap<Element, { key: string; state: 'running' | 'waiting' }>;
}

export function createSidebarRowTracker(): SidebarRowTracker {
  return { domActiveCids: new Set(), domStoppedAt: new Map(), rowDomState: new WeakMap() };
}

function isSidebarRowHovered(row: Element): boolean {
  try { return Boolean(row.matches?.(':hover') || row.querySelector?.('[aria-expanded="true"], [data-state="open"]')); } catch { return false; }
}

/**
 * Resolves a sidebar row's visual state by combining live Antigravity DOM indicators
 * with daemon `sidebarStates` & `activeConversation`:
 * - Live DOM spinner/waiting cues light up immediately (<50ms).
 * - Hovering a row hides Antigravity's right-side spinner in favor of action icons;
 *   preserve the row's active state while `:hover` is active instead of treating it as Stop.
 * - When a non-hovered row's live DOM indicator disappears (Cancel/Stop clicked), stale daemon
 *   `'running'`/`'waiting'` state is suppressed immediately until a newer daemon update arrives.
 */
export function resolveSidebarRowState(
  row: Element,
  cid: string,
  state: StageState,
  tracker: SidebarRowTracker,
  nowMs = Date.now(),
  win?: Window | null,
): SidebarRowVisualState {
  const section = detectSidebarRowSection(row);
  const rowKey = cid || (row.textContent?.trim().slice(0, 32) ?? '');
  const domState = detectSidebarRowDomState(row, section !== 'idle' && section !== 'waiting', win);
  if (domState !== 'idle') {
    tracker.rowDomState.set(row, { key: rowKey, state: domState });
    if (cid) {
      tracker.domActiveCids.add(cid);
      tracker.domStoppedAt.delete(cid);
    }
    return domState;
  }

  if (section === 'running' || section === 'waiting') {
    tracker.rowDomState.set(row, { key: rowKey, state: section });
    if (cid) {
      tracker.domActiveCids.add(cid);
      tracker.domStoppedAt.delete(cid);
    }
    return section;
  }
  if (section === 'idle') {
    tracker.rowDomState.delete(row);
    if (cid) {
      tracker.domActiveCids.delete(cid);
      tracker.domStoppedAt.set(cid, nowMs);
    }
    return 'idle';
  }

  const hovered = isSidebarRowHovered(row);
  if (!hovered) {
    tracker.rowDomState.delete(row);
    if (cid && tracker.domActiveCids.has(cid)) {
      tracker.domActiveCids.delete(cid);
      tracker.domStoppedAt.set(cid, nowMs);
    }
  }

  const info = cid ? state.sidebarStates?.[cid] : undefined;
  const activeConv = cid && state.activeConversation?.conversationId === cid ? state.activeConversation : null;
  const daemonState: SidebarRowVisualState = activeConv
    ? (activeConv.isWaitingUser ? 'waiting' : activeConv.isActive ? 'running' : 'idle')
    : (info?.state ?? 'idle');

  if (daemonState === 'idle') {
    if (hovered) {
      const prior = tracker.rowDomState.get(row);
      if (prior && prior.key === rowKey) return prior.state;
    }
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
