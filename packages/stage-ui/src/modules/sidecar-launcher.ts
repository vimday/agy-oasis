import { getReactFiber } from '../host-fiber.js';

const SIDECAR_URL = 'sidecar://agy-oasis/oasis/';
const DEFAULT_WAIT_MS = 220;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function waitForMatch<T>(find: () => T | null, maxWaitMs: number): Promise<T | null> {
  const first = find();
  if (first) return first;
  const step = Math.max(20, Math.min(60, Math.floor(maxWaitMs / 4)));
  const deadline = Date.now() + Math.max(step, maxWaitMs);
  while (Date.now() < deadline) {
    await sleep(step);
    const hit = find();
    if (hit) return hit;
  }
  return find();
}

function findOasisTabButton(doc: Document): HTMLElement | null {
  return (doc.querySelector('button[data-tab-id][title="Oasis"]')
    ?? doc.querySelector('button[data-tab-id*="agy-oasis"]')) as HTMLElement | null;
}

function findPluginsSubmenuOasis(doc: Document): HTMLElement | null {
  const items = doc.querySelectorAll('[data-testid="plugins-submenu-item"]');
  for (let i = 0; i < items.length; i++) {
    const el = items[i] as HTMLElement;
    if (!el || el.closest?.('[data-oasis-root]')) continue;
    if ((el.textContent || '').trim() === 'Oasis') return el;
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
    if ((el.textContent || '').trim() === 'Oasis') return el;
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
  const toggleBtn = doc.querySelector('[data-testid="toggle-aux-sidebar"]') as HTMLElement | null;
  const isExpanded = toggleBtn?.getAttribute('aria-expanded') === 'true';

  // 1. Existing Oasis tab while aux sidebar is already expanded
  const existingTab = findOasisTabButton(doc);
  if (existingTab && isExpanded) {
    existingTab.click();
    return { ok: true, method: 'tab-focus' };
  }

  // 2. Native aux-sidebar flow: toggle -> Oasis tab -> Plugins card submenu -> "+" new-tab menu
  if (toggleBtn) {
    if (!isExpanded) toggleBtn.click();
    const revealedTab = await waitForMatch(() => findOasisTabButton(doc), waitMs * 3);
    if (revealedTab) {
      revealedTab.click();
      return { ok: true, method: 'aux-toggle-tab' };
    }
    const pluginsCard = doc.querySelector('[data-testid="new-tab-card-extensions"]') as HTMLElement | null;
    if (pluginsCard) {
      pluginsCard.click();
      const pluginItem = await waitForMatch(() => findPluginsSubmenuOasis(doc), waitMs * 3);
      if (pluginItem) {
        pluginItem.click();
        return { ok: true, method: 'plugins-card-submenu' };
      }
    }
    const newTabBtn = doc.querySelector('[data-testid="side-panel-new-tab-button"]') as HTMLElement | null;
    if (newTabBtn) {
      newTabBtn.click();
      const menuItem = await waitForMatch(() => findNewTabOasisItem(doc), waitMs * 3);
      if (menuItem) {
        menuItem.click();
        return { ok: true, method: 'new-tab-menu' };
      }
    }
  }

  // 3. Fallback when toggle-aux-sidebar is absent: direct rendered chat pill or fiber link handler
  const chatPill = doc.querySelector('button[title="Oasis"]:not([data-tab-id])') as HTMLElement | null;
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
