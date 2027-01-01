import { getReactFiber } from '../host-fiber.js';
import { auxiliaryTrack, clippingBounds } from '../host-layout.js';

const DEFAULT_SIDECAR_URL = 'sidecar://agy-oasis/oasis/';
const AUX_TOGGLE = '[data-testid="toggle-aux-sidebar"]';
const DEFAULT_WAIT_MS = 220;

function resolveOasisSidecarUrl(doc: Document): string {
  const fromGlobal = (globalThis as { __OasisPluginDirName?: unknown }).__OasisPluginDirName;
  if (typeof fromGlobal === 'string' && /^[A-Za-z0-9._-]+$/.test(fromGlobal)) {
    return `sidecar://${fromGlobal}/oasis/`;
  }
  const el = doc.querySelector<HTMLElement>('[data-sidecar-url*="/oasis/"], a[href^="sidecar://"][href*="/oasis/"]');
  const raw = el?.getAttribute('data-sidecar-url') || el?.getAttribute('href') || '';
  const m = /^sidecar:\/\/([A-Za-z0-9._-]+)\/oasis\/?/.exec(raw.trim());
  return m ? `sidecar://${m[1]}/oasis/` : DEFAULT_SIDECAR_URL;
}
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

// The host can retain both old and new tab strips during a split transition.
function visible(el: HTMLElement): boolean {
  if (el.isConnected === false || el.closest?.('[hidden],[aria-hidden="true"]') ||
    el.checkVisibility?.({ visibilityProperty: true }) === false) return false;
  if (!el.getClientRects) return true;
  const rect = el.getClientRects()[0];
  if (!rect || rect.width === 0 || rect.height === 0) return false;
  const clip = clippingBounds(el.ownerDocument?.defaultView, auxiliaryTrack(el));
  return !clip || Math.max(rect.left, clip.left) < Math.min(rect.right, clip.right);
}

function findVisible(doc: Document, selector: string): HTMLElement | null {
  const first = doc.querySelector<HTMLElement>(selector);
  if (!first || visible(first)) return first;
  return Array.from(doc.querySelectorAll<HTMLElement>(selector)).find(visible) ?? null;
}

function findOasisTabButton(doc: Document): HTMLElement | null {
  return findVisible(doc, 'button[data-tab-id][title="Oasis"]')
    ?? findVisible(doc, 'button[data-tab-id*="agy-oasis"]')
    ?? findVisible(doc, 'button[data-tab-id*="/oasis"]');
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
      '[data-sidecar-url*="/oasis/"], [data-sidecar-url*="agy-oasis"], a[href^="sidecar://"][href*="/oasis/"], [data-testid="conversation-view"] button',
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

type LaunchResult = { ok: boolean; method: string };
const pendingLaunches = new WeakMap<Document, { run: Promise<LaunchResult>; signal?: AbortSignal }>();

/**
 * Opens or focuses Antigravity's native right-side Aux Sidebar Oasis Sidecar pane
 * via pure non-invasive DOM interaction (coalesces concurrent clicks to avoid toggle races).
 */
export function openAntigravitySidecarPane(
  doc: Document = document,
  waitMs = DEFAULT_WAIT_MS,
  signal?: AbortSignal,
): Promise<LaunchResult> {
  if (signal?.aborted) return Promise.resolve({ ok: false, method: 'cancelled' });
  const existing = pendingLaunches.get(doc);
  if (existing && !existing.signal?.aborted) return existing.run;
  const run = openAntigravitySidecarPaneImpl(doc, waitMs, signal).finally(() => {
    if (pendingLaunches.get(doc)?.run === run) pendingLaunches.delete(doc);
  });
  pendingLaunches.set(doc, { run, signal });
  return run;
}

async function openAntigravitySidecarPaneImpl(
  doc: Document,
  waitMs: number,
  signal?: AbortSignal,
): Promise<LaunchResult> {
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
        if (signal?.aborted) return { ok: false, method: 'cancelled' };
        const state = findVisible(doc, AUX_TOGGLE)?.getAttribute('aria-expanded');
        const expired = Date.now() >= deadline;
        if (state === 'false') {
          if (seenOpen || expired) return { ok: false, method: 'cancelled' };
        } else if (state === 'true' || pane()) seenOpen = true;
        else if (seenOpen && expired) return { ok: false, method: 'cancelled' };
        const item = state !== 'false' && find(doc);
        if (item) {
          item.click();
          return { ok: true, method };
        }
        if (expired) break;
        await sleep(step, signal);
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
      linkHandler(resolveOasisSidecarUrl(doc));
      return { ok: true, method: 'sidecar-link' };
    } catch {}
  }

  return { ok: false, method: 'unavailable' };
}
