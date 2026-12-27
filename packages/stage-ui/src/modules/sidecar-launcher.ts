import { getReactFiber } from '../host-fiber.js';

const SIDECAR_URL = 'sidecar://agy-oasis/oasis/';
const AUX_TOGGLE = '[data-testid="toggle-aux-sidebar"]';
const DEFAULT_WAIT_MS = 220;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// The host can retain both old and new tab strips during a split transition.
function visible(el: HTMLElement): boolean {
  if (el.isConnected === false || el.closest?.('[hidden],[aria-hidden="true"]') ||
    el.checkVisibility?.({ visibilityProperty: true }) === false) return false;
  const rect = el.getClientRects?.()[0];
  return !el.getClientRects || Boolean(rect && rect.width !== 0 && rect.height !== 0);
}

function findVisible(doc: Document, selector: string): HTMLElement | null {
  const first = doc.querySelector<HTMLElement>(selector);
  if (!first || visible(first)) return first;
  return Array.from(doc.querySelectorAll<HTMLElement>(selector)).find(visible) ?? null;
}

function findOasisTabButton(doc: Document): HTMLElement | null {
  return findVisible(doc, 'button[data-tab-id][title="Oasis"]')
    ?? findVisible(doc, 'button[data-tab-id*="agy-oasis"]');
}

function findPluginsSubmenuOasis(doc: Document): HTMLElement | null {
  const items = doc.querySelectorAll('[data-testid="plugins-submenu-item"]');
  for (let i = 0; i < items.length; i++) {
    const el = items[i] as HTMLElement;
    if (!el || el.closest?.('[data-oasis-root]')) continue;
    if ((el.textContent || '').trim() === 'Oasis' && visible(el)) return el;
  }
  return null;
}

function findNewTabOasisItem(doc: Document): HTMLElement | null {
  const pluginItem = findPluginsSubmenuOasis(doc);
  if (pluginItem) return pluginItem;
  const items = doc.querySelectorAll('[role="menuitem"], [role="option"]');
  for (let i = 0; i < items.length; i++) {
    const el = items[i] as HTMLElement;
    if (!el || el.closest?.('[data-oasis-root]') || el.hasAttribute('data-tab-id')) continue;
    if (el.getAttribute('data-testid') === 'plugins-submenu-mcp-app-item') continue;
    if ((el.textContent || '').trim() === 'Oasis' && visible(el)) return el;
  }
  return null;
}

function findSidecarLinkHandler(doc: Document): ((url: string) => void) | null {
  try {
    const candidates = doc.querySelectorAll(
      '[data-sidecar-url*="agy-oasis"], a[href*="sidecar://agy-oasis"], [data-testid="conversation-view"] button',
    );
    const limit = Math.min(candidates.length, 40);
    for (let i = 0; i < limit; i++) {
      const el = candidates[i];
      if (!el || el.closest?.('[data-oasis-root]')) continue;
      let node = getReactFiber(el);
      for (let depth = 0; node && depth <= 6; depth++, node = node.return ?? null) {
        const fn = node.memoizedProps?.onSidecarLinkClick;
        if (typeof fn === 'function') return fn as (url: string) => void;
      }
    }
  } catch {}
  return null;
}

const pendingLaunches = new WeakMap<Document, Promise<{ ok: boolean; method: string }>>();

/**
 * Opens or focuses Antigravity's native right-side Aux Sidebar Oasis Sidecar pane
 * via pure non-invasive DOM interaction (coalesces concurrent clicks to avoid toggle races).
 */
export function openAntigravitySidecarPane(
  doc: Document = document,
  waitMs = DEFAULT_WAIT_MS,
): Promise<{ ok: boolean; method: string }> {
  const existing = pendingLaunches.get(doc);
  if (existing) return existing;
  const run = openAntigravitySidecarPaneImpl(doc, waitMs).finally(() => {
    if (pendingLaunches.get(doc) === run) pendingLaunches.delete(doc);
  });
  pendingLaunches.set(doc, run);
  return run;
}

async function openAntigravitySidecarPaneImpl(
  doc: Document,
  waitMs: number,
): Promise<{ ok: boolean; method: string }> {
  const toggleBtn = findVisible(doc, AUX_TOGGLE);
  const expanded = toggleBtn?.getAttribute('aria-expanded');
  const existingTab = findOasisTabButton(doc);
  // Some hosts omit aria-expanded. Blindly toggling an already visible pane closes it.
  const pane = () => findVisible(doc, '[data-testid="side-panel-body"]') ?? findVisible(doc, '[data-testid="aux-pane"]');
  const isExpanded = expanded === 'true' || (expanded == null && Boolean(existingTab || pane()));

  // 1. Existing Oasis tab while aux sidebar is already expanded
  if (existingTab && isExpanded) {
    existingTab.click();
    return { ok: true, method: 'tab-focus' };
  }

  // 2. Native aux-sidebar flow: toggle -> Oasis tab -> Plugins card submenu -> "+" new-tab menu
  if (toggleBtn) {
    if (!isExpanded) toggleBtn.click();
    let seenOpen = isExpanded;
    const step = Math.max(20, Math.min(60, Math.floor(waitMs * 3 / 4)));
    for (const [method, selector, find] of [
      ['aux-toggle-tab', '', findOasisTabButton],
      ['plugins-card-submenu', '[data-testid="new-tab-card-extensions"]', findPluginsSubmenuOasis],
      ['new-tab-menu', '[data-testid="side-panel-new-tab-button"]', findNewTabOasisItem],
    ] as const) {
      if (selector) {
        const button = findVisible(doc, selector);
        if (!button) continue;
        button.click();
      }
      const deadline = Date.now() + Math.max(step, waitMs * 3);
      for (;;) {
        // Respect a native close while waiting. Without ARIA, tolerate transient
        // zero-width frames until the current wait expires.
        const state = doc.querySelector(AUX_TOGGLE)?.getAttribute('aria-expanded');
        const expired = Date.now() >= deadline;
        if (state === 'true' || (state == null && pane())) seenOpen = true;
        else if (seenOpen && (state === 'false' || expired)) return { ok: false, method: 'cancelled' };
        const item = state !== 'false' && find(doc);
        if (item) {
          item.click();
          return { ok: true, method };
        }
        if (expired) break;
        await sleep(step);
      }
    }
  }

  // 3. Fallback when toggle-aux-sidebar is absent: direct rendered chat pill or fiber link handler
  const chatPill = findVisible(doc, 'button[title="Oasis"]:not([data-tab-id])');
  if (chatPill && !chatPill.closest?.('[data-oasis-root]')) {
    chatPill.click();
    return { ok: true, method: 'chat-pill' };
  }
  const linkHandler = findSidecarLinkHandler(doc);
  if (linkHandler) {
    try {
      linkHandler(SIDECAR_URL);
      return { ok: true, method: 'sidecar-link' };
    } catch {}
  }

  return { ok: false, method: 'unavailable' };
}
