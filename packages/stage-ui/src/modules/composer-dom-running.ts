import type { StageRuntimeContext, StageState } from '../types.js';
import { isOasisInternalNode, isVisibleHostElement } from '../anchor-registry.js';
import { detectSidebarRowDomState, detectSidebarRowSection, extractSidebarConversationId } from './sidebar-row-state.js';

const STOP_LABEL_RE = /\b(?:stop|cancel|abort|interrupt)\b|停止|取消|中断/i;
const NON_STOP_LABEL_RE = /\b(?:send|submit|attach|upload|mic|voice|record|enhance)\b|发送|發送|提交/i;
const IGNORE_LABEL_RE = /stop[-_\s]?preview|preview|mute|audio|voice|sound/i;
const RUNNING_TASKS_TEXT_RE = /^\s*(?:(\d+)\s+(?:tasks?\s+running|项任务执行中|項任務執行中|件のタスクが実行中|tâches?\s+en\s+cours|Aufgaben?\s+aktiv|tareas?\s+en\s+ejecución|tarefas?\s+em\s+execução|görev\s+çalışıyor|tác\s+vụ\s+đang\s+chạy)|(?:작업\s*(\d+)개\s*실행\s*중|Активно\s*(\d+)\s*задач[аи]?|กำลังทำงาน\s*(\d+)\s*งาน))(?:\s*[›>»])?\s*$/i;
const TASK_STRIP_EXCLUDED = '.prose, .markdown-body, pre, code, textarea, [contenteditable="true"], [data-testid="planner-response-text"], [data-testid="user-input-step"], [data-testid="user-message-bubble"]';
const RGB_RE = /rgba?\(\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?/i;

export function isActiveOrbMode(mode: string | null | undefined): boolean {
  if (!mode) return false;
  return mode !== 'idle' && mode !== 'done' && mode !== 'error' && mode !== 'breathing';
}

export function resolveComposerLiveActivity(
  ctx: StageRuntimeContext,
  s: StageState,
  card: HTMLElement | null,
): { domRunning: boolean; domTaskCount: number; isWorking: boolean; orbMode: NonNullable<StageState['overview']>['orbMode'] } {
  const activeCid = s.activeConversation?.conversationId || ctx.anchors.detectActiveCascadeId?.() || '';
  const domTaskCount = detectComposerRunningTaskCount(ctx.doc, card, ctx.win);
  const domRunning = domTaskCount > 0 || detectComposerDomRunning(
    ctx.doc, card, ctx.anchors.findComposerBottomToolbar?.() ?? null, ctx.anchors.findSidebar?.() ?? null, activeCid, ctx.win, true,
  );
  const orbFromDaemon = s.overview?.orbMode ?? s.activeConversation?.orbMode;
  const isWorking = Boolean(
    s.activeConversation?.isActive ||
    (activeCid && s.sidebarStates?.[activeCid]?.state === 'running') ||
    isActiveOrbMode(orbFromDaemon) ||
    domRunning,
  );
  const orbMode = (isWorking && (!orbFromDaemon || !isActiveOrbMode(orbFromDaemon)) ? 'working' : (orbFromDaemon ?? 'idle')) as NonNullable<StageState['overview']>['orbMode'];
  return { domRunning, domTaskCount, isWorking, orbMode };
}

function isShallowTaskStripNode(el: HTMLElement): boolean {
  const children = el.children;
  if (!children || children.length === 0) return true;
  if (children.length > 4) return false;
  for (let i = 0; i < children.length; i++) {
    const c = children[i]!;
    if (c.tagName === 'SVG' || c.tagName === 'svg') continue;
    if (c.childElementCount > 0) return false;
  }
  return true;
}

/**
 * Pure read-only check for Antigravity's live background-task strip above the composer
 * (e.g. `"1 task running"`, `"2 tasks running"`, `"1 项任务执行中"`, `"작업 2개 실행 중"`).
 * Strictly ignores message prose/code/user bubbles and deep transcript wrappers.
 */
export function detectComposerRunningTaskCount(
  doc: Document,
  card: HTMLElement | null,
  win: Window,
): number {
  if (!card || typeof card.getBoundingClientRect !== 'function') return 0;
  const cardRect = card.getBoundingClientRect();
  if (!cardRect || cardRect.width < 120) return 0;
  let root: Element | null = typeof card.closest === 'function' ? card.closest('[data-testid="conversation-view"]') : null;
  if (!root) {
    root = card.parentElement;
    for (let depth = 0; depth < 3 && root?.parentElement; depth++) {
      const parent: Element = root.parentElement;
      if (parent === doc.body || parent === doc.documentElement) break;
      root = parent;
    }
  }
  if (!root) return 0;
  const minTop = Math.max(0, cardRect.top - 320);
  const visited = new Set<Element>();
  let budget = 160;
  const scanSubtree = (el: Element, localBudget: { left: number }): number => {
    if (budget <= 0 || localBudget.left <= 0 || visited.has(el) || el === card || isOasisInternalNode(el)) return 0;
    if (typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) return 0;
    if (typeof card.contains === 'function' && card.contains(el)) return 0;
    visited.add(el);
    budget--;
    localBudget.left--;
    if (typeof el.matches === 'function' && el.matches(TASK_STRIP_EXCLUDED)) return 0;
    if (isShallowTaskStripNode(el)) {
      const raw = (el.textContent || '').trim();
      if (raw && raw.length <= 48) {
        const m = RUNNING_TASKS_TEXT_RE.exec(raw);
        if (m && !(typeof el.closest === 'function' && el.closest(TASK_STRIP_EXCLUDED)) && isVisibleHostElement(el, win)) {
          const r = el.getBoundingClientRect();
          if (r && r.width >= 20 && r.height >= 8 && r.height <= 44 && r.bottom > 0 && r.bottom <= cardRect.top + 12 && r.top >= minTop && r.right > cardRect.left && r.left < cardRect.right) {
            const n = Number(m[1] || m[2] || m[3] || m[4]);
            if (Number.isFinite(n) && n >= 1) return Math.min(10, Math.round(n));
          }
        }
      }
      if (!el.children || el.children.length === 0) return 0;
    }
    const kids = el.children;
    if (!kids || kids.length === 0) return 0;
    const br = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    if (br && br.height > 0 && (br.bottom <= minTop || br.top > cardRect.top + 12)) return 0;
    const startIdx = kids.length > 32 ? kids.length - 8 : 0;
    for (let i = kids.length - 1; i >= startIdx && budget > 0 && localBudget.left > 0; i--) {
      const found = scanSubtree(kids[i]!, localBudget);
      if (found > 0) return found;
    }
    return 0;
  };
  // Walk composer ancestor siblings upward to `root` in reverse order, capping each sibling subtree.
  for (let cur: Element | null = card; cur && cur !== root && budget > 0; cur = cur.parentElement) {
    const parent: Element | null = cur.parentElement;
    if (!parent) break;
    const kids: HTMLCollection = parent.children;
    if (!kids) continue;
    for (let i = kids.length - 1; i >= 0 && budget > 0; i--) {
      const sib: Element = kids[i]!;
      if (sib === cur) continue;
      const found = scanSubtree(sib, { left: Math.min(budget, 48) });
      if (found > 0) return found;
    }
  }
  return 0;
}

function parseRgbColor(raw: string | null | undefined): [number, number, number, number] | null {
  if (!raw || raw === 'transparent' || raw === 'none') return null;
  const s = raw.trim();
  if (s.startsWith('#')) {
    const h = s.length === 4 ? s[1]! + s[1]! + s[2]! + s[2]! + s[3]! + s[3]! : s.length >= 7 ? s.slice(1, 7) : '';
    if (h.length === 6 && /^[0-9a-f]{6}$/i.test(h)) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const m = RGB_RE.exec(s);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}

function isRedIndicatorColor(raw: string | null | undefined, primaryRgb?: [number, number, number, number] | null): boolean {
  const c = parseRgbColor(raw);
  if (!c) return false;
  const [r, g, b, a] = c;
  if (primaryRgb && Math.abs(r - primaryRgb[0]) <= 4 && Math.abs(g - primaryRgb[1]) <= 4 && Math.abs(b - primaryRgb[2]) <= 4) return false;
  return a >= 0.45 && r >= 175 && r - g >= 58 && r - b >= 48;
}

function isStopButton(btn: HTMLElement, toolbarRect: DOMRect | null, win: Window): boolean {
  if (btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') return false;
  if (!isVisibleHostElement(btn, win)) return false;

  const meta = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''} ${btn.getAttribute('data-testid') || ''}`.trim();
  if (meta && !IGNORE_LABEL_RE.test(meta) && STOP_LABEL_RE.test(meta)) return true;
  if (btn.getAttribute('type') === 'submit' || (meta && NON_STOP_LABEL_RE.test(meta))) return false;
  if (/\bbg-primary\b|\btext-primary\b/.test(btn.getAttribute('class') || '')) return false;

  if (btn.hasAttribute('aria-haspopup')) return false;
  const rect = btn.getBoundingClientRect();
  if (rect.width < 14 || rect.width > 48 || rect.height < 14 || rect.height > 48) return false;
  if (toolbarRect && toolbarRect.width > 0 && rect.left < toolbarRect.left + toolbarRect.width * 0.55) return false;

  const rootEl = btn.ownerDocument?.documentElement;
  const primaryRgb = rootEl && typeof win.getComputedStyle === 'function' ? parseRgbColor(win.getComputedStyle(rootEl)?.getPropertyValue?.('--primary')) : null;
  const cs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(btn) : null;
  if (isRedIndicatorColor(cs?.backgroundColor, primaryRgb) || isRedIndicatorColor(cs?.color, primaryRgb)) return true;

  const shapes = btn.querySelectorAll('svg, rect, span, div');
  for (let i = 0; i < shapes.length; i++) {
    const el = shapes[i]!;
    const scs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
    if (
      isRedIndicatorColor(scs?.backgroundColor, primaryRgb) ||
      isRedIndicatorColor(scs?.fill, primaryRgb) ||
      isRedIndicatorColor(el.getAttribute('fill'), primaryRgb)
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
  skipTaskStrip = false,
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
    const rows = sidebar.querySelectorAll('[data-testid="conversation-row-sidebar"], .agy-sidebar-row, [data-cascade-id], [data-conversation-id], a[href^="/c/"], [aria-current="page"], [aria-selected="true"], [data-selected="true"], [data-active="true"]');
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      if (isOasisInternalNode(row)) continue;
      const isMatch = activeCid
        ? extractSidebarConversationId(row) === activeCid
        : row.getAttribute('aria-current') === 'page' || row.getAttribute('aria-selected') === 'true' || row.getAttribute('data-selected') === 'true' || row.getAttribute('data-active') === 'true';
      const scopeRow = row.closest?.('[data-testid="conversation-row-sidebar"], .agy-sidebar-row') ?? row;
      const sec = isMatch ? detectSidebarRowSection(scopeRow) : null;
      if (isMatch && sec !== 'waiting' && (sec === 'running' || detectSidebarRowDomState(scopeRow, sec !== 'idle', win) === 'running')) return true;
    }
  }
  if (!skipTaskStrip && detectComposerRunningTaskCount(doc, card, win) > 0) return true;
  return false;
}
