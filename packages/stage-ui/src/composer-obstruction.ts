import { isOasisInternalNode, isVisibleHostElement } from './anchor-registry.js';

export const COMPOSER_OBSTRUCTION_SELECTOR = [
  '[data-testid="slash-command-menu"]',
  '[data-testid="fastpick"]',
  '[data-lexical-typeahead-menu]',
  '[role="listbox"]',
  '[role="menu"]',
  '[data-radix-popper-content-wrapper]',
  '[data-testid="model-selector-menu"]',
  '[data-testid="permissions-menu"]',
  '.agy-overlay',
  '.agy-fastpick',
  '[data-testid="command-palette"]',
].join(', ');

const COMPOSER_STACK_SELECTOR = '[data-testid="queued-messages-card"], [data-testid="interaction-takeover-card"], [data-testid="side-question-panel"], [data-testid="review-changes-bar"], [data-testid="changes-summary-bar"], [data-testid="diff-summary-bar"], .agy-changes-bar';
const MUTATION_WATCH_SELECTOR = `${COMPOSER_OBSTRUCTION_SELECTOR}, ${COMPOSER_STACK_SELECTOR}`;

function hasVisibleSurface(el: Element, win: Window): boolean {
  if (typeof win.getComputedStyle !== 'function') return true;
  const cs = win.getComputedStyle(el);
  const bg = (cs.backgroundColor || '').trim().toLowerCase();
  if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'rgba(0,0,0,0)') return true;
  if ((parseFloat(cs.borderTopWidth) || 0) >= 0.5 || (parseFloat(cs.borderBottomWidth) || 0) >= 0.5) return true;
  if (cs.boxShadow && cs.boxShadow !== 'none') return true;
  return false;
}

const POPUP_ROLES = new Set(['menu', 'listbox', 'dialog', 'alertdialog', 'tooltip']);

function isFloatingOverlayElement(el: Element, card: HTMLElement, doc: Document, win: Window): boolean {
  if (el.matches?.(COMPOSER_OBSTRUCTION_SELECTOR) || el.closest?.(COMPOSER_OBSTRUCTION_SELECTOR)) return true;
  let cur: Element | null = el;
  for (let depth = 0; cur && depth < 8; cur = cur.parentElement, depth++) {
    if (cur === card || cur === doc.body || cur === doc.documentElement || cur.contains(card)) break;
    if (cur.hasAttribute?.('popover') || cur.getAttribute?.('aria-modal') === 'true'
      || cur.hasAttribute?.('data-floating-ui-portal') || cur.hasAttribute?.('data-radix-popper-content-wrapper')) {
      return true;
    }
    const role = (cur.getAttribute?.('role') || '').trim().toLowerCase();
    if (role && POPUP_ROLES.has(role)) return true;
    if (typeof win.getComputedStyle === 'function') {
      const cs = win.getComputedStyle(cur);
      const pos = (cs.position || '').trim().toLowerCase();
      if (pos === 'fixed') return true;
      if (pos === 'absolute' && Number(cs.zIndex) > 0) return true;
    }
  }
  return false;
}

/**
 * Fast (<0.2ms) semantic + geometric probe checking whether Antigravity has rendered
 * a slash/mention/autocomplete popover or floating bar immediately above or overlapping
 * the composer card's top rim, so the Composer Stage can auto-yield without layout shift.
 */
export function detectComposerTopObstruction(
  card: HTMLElement | null | undefined,
  doc: Document,
  win: Window,
): boolean {
  if (!card || !doc) return false;
  const cr = card.getBoundingClientRect();
  if (cr.width <= 0 || cr.height <= 0) return false;

  // 1. Semantic menu / autocomplete / popper probe
  const menus = doc.querySelectorAll(COMPOSER_OBSTRUCTION_SELECTOR);
  for (let i = 0; i < menus.length; i++) {
    const el = menus[i];
    if (el === card || !isVisibleHostElement(el, win)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 40 || r.height <= 16) continue;
    const overlapX = Math.min(r.right, cr.right) - Math.max(r.left, cr.left);
    if (overlapX > 24 && r.bottom >= cr.top - 120 && r.top <= cr.bottom) {
      return true;
    }
  }

  // 2. Geometric sibling probe inside composer column (floating agent/context/review bars)
  const TRANSCRIPT_SEL = '[data-testid="conversation-view"],main,[data-testid="planner-response-text"],[data-testid="user-message-bubble"],[data-testid="agent-response"]';
  for (const anchor of [card, card.parentElement]) {
    let prev = anchor?.previousElementSibling ?? null;
    for (let steps = 0; prev && steps < 4; prev = prev.previousElementSibling, steps++) {
      if (!isVisibleHostElement(prev, win)) continue;
      const r = prev.getBoundingClientRect();
      if (r.height < 24 || r.height > 180 || r.bottom < cr.top - 16 || r.bottom > cr.top + 8) continue;
      const ov = typeof win.getComputedStyle === 'function' ? (win.getComputedStyle(prev).overflowY || '') : '';
      if (ov === 'auto' || ov === 'scroll' || ov === 'overlay') continue;
      if (prev.matches?.(TRANSCRIPT_SEL) || prev.querySelector?.(TRANSCRIPT_SEL)) continue;
      const overlapX = Math.min(r.right, cr.right) - Math.max(r.left, cr.left);
      if (overlapX >= cr.width * 0.35 && hasVisibleSurface(prev, win)) {
        return true;
      }
    }
  }

  // 3. Geometric hit-test along the 16px band directly above the composer card
  const probeY = Math.round(cr.top - 16);
  if (probeY >= 0 && typeof doc.elementsFromPoint === 'function') {
    for (const frac of [0.2, 0.5, 0.8]) {
      const probeX = Math.round(cr.left + cr.width * frac);
      let hits: Element[] = [];
      try {
        hits = doc.elementsFromPoint(probeX, probeY);
      } catch {
        hits = [];
      }
      for (const hit of hits) {
        if (
          !hit ||
          hit === card ||
          hit === doc.body ||
          hit === doc.documentElement ||
          isOasisInternalNode(hit) ||
          hit.contains(card) ||
          !isVisibleHostElement(hit, win)
        ) {
          continue;
        }
        const r = hit.getBoundingClientRect();
        if (
          r.width >= 40 &&
          r.width <= cr.width * 1.15 &&
          r.height >= 20 &&
          r.height <= 320 &&
          r.bottom >= cr.top - 64 &&
          r.top <= cr.top + 4 &&
          isFloatingOverlayElement(hit, card, doc, win) &&
          hasVisibleSurface(hit, win)
        ) {
          return true;
        }
      }
    }
  }

  return false;
}

function isObstructionElement(node: Node | null | undefined): boolean {
  if (!node || node.nodeType !== 1) return false;
  const el = node as Element;
  if (isOasisInternalNode(el)) return false;
  if (el.matches?.(MUTATION_WATCH_SELECTOR)) return true;
  return Boolean(el.querySelector?.(MUTATION_WATCH_SELECTOR));
}

/** Fast mutation filter so composer obstruction probes run only on menu/popper/overlay DOM changes. */
export function hasComposerObstructionMutation(records: readonly MutationRecord[]): boolean {
  for (let i = 0; i < records.length; i++) {
    const r = records[i]!;
    if (isOasisInternalNode(r.target)) continue;
    if (r.type === 'attributes') {
      const el = r.target.nodeType === 1 ? (r.target as Element) : r.target.parentElement;
      if (el?.matches?.(MUTATION_WATCH_SELECTOR) || el?.closest?.(MUTATION_WATCH_SELECTOR)) return true;
    } else if (r.type === 'childList') {
      for (let j = 0; j < r.addedNodes.length; j++) if (isObstructionElement(r.addedNodes[j])) return true;
      for (let j = 0; j < r.removedNodes.length; j++) if (isObstructionElement(r.removedNodes[j])) return true;
    }
  }
  return false;
}
