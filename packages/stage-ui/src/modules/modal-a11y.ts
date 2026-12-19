const FOCUSABLE_SEL =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Resolves the focused element inside a ShadowRoot (falling back to `doc.activeElement`).
 * Inside Shadow DOM, `document.activeElement` stops at the shadow host, so checking
 * `root.getRootNode()` is required for accurate Tab focus-trapping.
 */
export function getActiveElementInRoot(root: HTMLElement, doc: Document): Element | null {
  const rn = typeof root.getRootNode === 'function' ? root.getRootNode() : null;
  if (rn && typeof ShadowRoot !== 'undefined' && rn instanceof ShadowRoot) {
    return rn.activeElement;
  }
  if (rn && rn !== doc && 'activeElement' in (rn as unknown as Record<string, unknown>)) {
    return (rn as unknown as { activeElement?: Element | null }).activeElement ?? null;
  }
  return doc.activeElement;
}

/** Traps Tab / Shift+Tab cycling within a modal container (Shadow-DOM aware). */
export function trapModalFocus(e: KeyboardEvent, root: HTMLElement | null, doc: Document): boolean {
  if (e.key !== 'Tab' || !root) return false;
  const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SEL));
  if (nodes.length === 0) return false;
  const first = nodes[0]!;
  const last = nodes[nodes.length - 1]!;
  const active = getActiveElementInRoot(root, doc);
  if (e.shiftKey && (active === first || !active || !root.contains(active))) {
    e.preventDefault();
    last.focus();
    return true;
  }
  if (!e.shiftKey && (active === last || !active || !root.contains(active))) {
    e.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

/** Captures the deepest focused element (piercing open ShadowRoots) prior to opening a modal. */
export function captureActiveFocus(doc: Document): HTMLElement | null {
  let active: Element | null = doc.activeElement;
  while (active && 'shadowRoot' in active && (active as HTMLElement).shadowRoot?.activeElement) {
    active = (active as HTMLElement).shadowRoot!.activeElement;
  }
  return active && typeof (active as HTMLElement).focus === 'function' ? (active as HTMLElement) : null;
}

/** Restores keyboard focus safely if the captured element is still connected. */
export function restoreFocus(el: HTMLElement | null): void {
  if (el && el.isConnected) {
    try { el.focus(); } catch {}
  }
}
