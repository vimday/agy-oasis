import type { StageRuntimeContext, StageState } from '../types.js';
import { isOasisInternalNode, isVisibleHostElement } from '../anchor-registry.js';
import { detectSidebarRowDomState, extractSidebarConversationId } from './sidebar-row-state.js';

const STOP_LABEL_RE = /\b(?:stop|cancel|abort|interrupt)\b|停止|取消|中断/i;
const IGNORE_LABEL_RE = /stop[-_\s]?preview|preview|mute|audio|voice|sound/i;
const RGB_RE = /rgba?\(\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?/i;

export function isActiveOrbMode(mode: string | null | undefined): boolean {
  if (!mode) return false;
  return mode !== 'idle' && mode !== 'done' && mode !== 'error' && mode !== 'breathing';
}

export function resolveComposerLiveActivity(
  ctx: StageRuntimeContext,
  s: StageState,
  card: HTMLElement | null,
): { domRunning: boolean; isWorking: boolean; orbMode: NonNullable<StageState['overview']>['orbMode'] } {
  const activeCid = s.activeConversation?.conversationId || ctx.anchors.detectActiveCascadeId?.() || '';
  const domRunning = detectComposerDomRunning(
    ctx.doc, card, ctx.anchors.findComposerBottomToolbar?.() ?? null, ctx.anchors.findSidebar?.() ?? null, activeCid, ctx.win,
  );
  const orbFromDaemon = s.overview?.orbMode ?? s.activeConversation?.orbMode;
  const isWorking = Boolean(
    s.activeConversation?.isActive ||
    (activeCid && s.sidebarStates?.[activeCid]?.state === 'running') ||
    isActiveOrbMode(orbFromDaemon) ||
    domRunning,
  );
  const orbMode = (isWorking && (!orbFromDaemon || !isActiveOrbMode(orbFromDaemon)) ? 'working' : (orbFromDaemon ?? 'idle')) as NonNullable<StageState['overview']>['orbMode'];
  return { domRunning, isWorking, orbMode };
}

function isRedIndicatorColor(raw: string | null | undefined): boolean {
  if (!raw || raw === 'transparent' || raw === 'none') return false;
  const m = RGB_RE.exec(raw);
  if (!m) return false;
  const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
  const a = m[4] === undefined ? 1 : Number(m[4]);
  return a >= 0.45 && r >= 175 && r - g >= 58 && r - b >= 48;
}

function isStopButton(btn: HTMLElement, toolbarRect: DOMRect | null, win: Window): boolean {
  if (btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') return false;
  if (!isVisibleHostElement(btn, win)) return false;

  const meta = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''} ${btn.getAttribute('data-testid') || ''}`.trim();
  if (meta && !IGNORE_LABEL_RE.test(meta) && STOP_LABEL_RE.test(meta)) return true;

  if (btn.hasAttribute('aria-haspopup')) return false;
  const rect = btn.getBoundingClientRect();
  if (rect.width < 14 || rect.width > 48 || rect.height < 14 || rect.height > 48) return false;
  if (toolbarRect && toolbarRect.width > 0 && rect.left < toolbarRect.left + toolbarRect.width * 0.55) return false;

  const cs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(btn) : null;
  if (isRedIndicatorColor(cs?.backgroundColor) || isRedIndicatorColor(cs?.color)) return true;

  const shapes = btn.querySelectorAll('svg, rect, span, div');
  for (let i = 0; i < shapes.length; i++) {
    const el = shapes[i]!;
    const scs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
    if (
      isRedIndicatorColor(scs?.backgroundColor) ||
      isRedIndicatorColor(scs?.fill) ||
      isRedIndicatorColor(el.getAttribute('fill'))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Pure read-only live DOM check for an actively running Antigravity turn:
 * 1) Active Stop/Cancel button in the composer card / bottom toolbar (e.g. red square Stop button).
 * 2) Active sidebar row spinner (`animate-spin` / `data-running="true"`) for the current conversation.
 * Bridges long silent turns (>5 min) where daemon hook recency ages out while Antigravity is still running.
 */
export function detectComposerDomRunning(
  doc: Document,
  card: HTMLElement | null,
  toolbar: HTMLElement | null,
  sidebar: HTMLElement | null,
  activeCid: string,
  win: Window,
): boolean {
  const scope = toolbar ?? card;
  const toolbarRect = toolbar?.getBoundingClientRect?.() ?? card?.getBoundingClientRect?.() ?? null;
  if (scope && typeof scope.querySelectorAll === 'function') {
    const buttons = scope.querySelectorAll('button, [role="button"]');
    for (let i = 0; i < buttons.length; i++) {
      const el = buttons[i];
      if (!el || isOasisInternalNode(el) || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) continue;
      if (isStopButton(el, toolbarRect, win)) return true;
    }
  }
  if (card && scope !== card && typeof card.querySelectorAll === 'function') {
    const stopDirect = card.querySelectorAll('button[aria-label], button[title], button[data-testid]');
    for (let i = 0; i < stopDirect.length; i++) {
      const el = stopDirect[i];
      if (!el || isOasisInternalNode(el) || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) continue;
      const meta = `${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''} ${el.getAttribute('data-testid') || ''}`;
      if (!IGNORE_LABEL_RE.test(meta) && STOP_LABEL_RE.test(meta) && !el.hasAttribute('disabled') && el.getAttribute('aria-disabled') !== 'true' && isVisibleHostElement(el, win)) {
        return true;
      }
    }
  }
  if (sidebar && typeof sidebar.querySelectorAll === 'function') {
    const rows = sidebar.querySelectorAll('[data-cascade-id], [data-conversation-id], a[href^="/c/"], [aria-current="page"], [aria-selected="true"], [data-active="true"]');
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      if (isOasisInternalNode(row)) continue;
      const isMatch = activeCid
        ? extractSidebarConversationId(row) === activeCid
        : row.getAttribute('aria-current') === 'page' || row.getAttribute('aria-selected') === 'true' || row.getAttribute('data-active') === 'true';
      if (isMatch && detectSidebarRowDomState(row) === 'running') return true;
    }
  }
  return false;
}
