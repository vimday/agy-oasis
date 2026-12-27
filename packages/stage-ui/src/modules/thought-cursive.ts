import { isOasisInternalNode } from '../anchor-registry.js';
import type { StageState } from '../types.js';

const CURSIVE_ATTR = 'data-oasis-cursive';
const FORBIDDEN_ANCESTOR_SEL =
  '[data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="user-input-step"],[data-testid="user-message-bubble"],[data-testid="agent-input-box"],.surface-composer-card,[data-testid="queued-messages-card"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],[data-testid="step-plan"],aside,.bg-sidebar';
const TRIGGER_SEL = 'button,summary,[role="button"],[aria-expanded],[class*="cursor-pointer"]';
const THOUGHT_TRIGGER_RE =
  /^(?:Worked for\b|Thought for\b|Thinking\b|Explored\b|Message from\b|Started\b|Ran\b|Run\b|Edited\b|Analyzed\b|Checked\b|Searched\b|Created\b|Deleted\b|Read\b|Listed\b|Viewed\b|Updated\b|Wrote\b|Called\b|Invoked\b|Waiting on\b|已思考|已工作|已运行|已编辑|已分析|已检查)/i;
const EXPANDABLE_SUMMARY_RE = /^(?:Worked for\b|Thought for\b|Thinking\b|Explored\b|Message from\b|已思考|已工作)/i;
const WORK_DURATION_RE = /\b(?:\d+[hm]\s*\d*s?|\d+s)\s*(?:·\s*\d+\/\d+\s*steps?)?\s*$/i;

export function wantsThoughtCursive(s: StageState): boolean {
  const th = s.config.theme;
  if (!th.applyToHost && !th.applyTypographyToHost) return false;
  const p = th.params;
  return p.italicComments !== false && Boolean(p.italicFontFamily?.trim() || p.monoFontFamily?.trim());
}

function isSafePanel(el: Element | null): el is HTMLElement {
  if (!el || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) return false;
  if (isOasisInternalNode(el) || el.matches(FORBIDDEN_ANCESTOR_SEL)) return false;
  return !el.querySelector(FORBIDDEN_ANCESTOR_SEL);
}

function findExpandedBody(trigger: HTMLElement, doc: Document): HTMLElement | null {
  const ctrlId = (trigger.getAttribute('aria-controls') || '').trim();
  if (ctrlId) {
    const controlled = doc.getElementById(ctrlId);
    if (isSafePanel(controlled)) return controlled;
  }
  const next = trigger.nextElementSibling;
  if (isSafePanel(next)) return next;
  const parent = trigger.parentElement;
  if (parent && parent.children.length <= 2 && !parent.matches('[data-testid="conversation-view"]')) {
    const pNext = parent.nextElementSibling;
    if (isSafePanel(pNext)) return pNext;
  }
  return null;
}

/**
 * Claude-Code-style selective calligraphic cursive tagger: marks `Worked for 17s`,
 * thought/tool disclosure headers, and their expanded inner step/reasoning bodies
 * with `data-oasis-cursive="1"` while strictly leaving outer prose, user bubbles,
 * sidebar, review bars, and composer native & untouched. Zero reflow, idempotent.
 */
export function syncThoughtCursiveMarkers(doc: Document, enabled: boolean): void {
  if (!enabled) {
    clearThoughtCursiveMarkers(doc);
    return;
  }
  const view = doc.querySelector('[data-testid="conversation-view"]');
  if (!view || typeof view.querySelectorAll !== 'function') return;
  const triggers = view.querySelectorAll(TRIGGER_SEL);
  for (let i = 0; i < triggers.length; i++) {
    const el = triggers[i];
    if (!(el instanceof HTMLElement) || isOasisInternalNode(el)) continue;
    if (el.closest(FORBIDDEN_ANCESTOR_SEL) || el.querySelector(FORBIDDEN_ANCESTOR_SEL)) continue;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 220) continue;
    const isDurationHeader = WORK_DURATION_RE.test(text) && !/^\d+\s+files?\s+changed\b/i.test(text);
    const isThoughtTrigger = THOUGHT_TRIGGER_RE.test(text) || isDurationHeader;
    if (!isThoughtTrigger) continue;
    if (el.getAttribute(CURSIVE_ATTR) !== '1') el.setAttribute(CURSIVE_ATTR, '1');
    const expanded = el.getAttribute('aria-expanded') === 'true' || el.tagName === 'SUMMARY' || EXPANDABLE_SUMMARY_RE.test(text) || isDurationHeader;
    if (!expanded) continue;
    const body = findExpandedBody(el, doc);
    if (body && body.getAttribute(CURSIVE_ATTR) !== '1') body.setAttribute(CURSIVE_ATTR, '1');
  }
}

export function clearThoughtCursiveMarkers(doc: Document): void {
  if (typeof doc.querySelectorAll !== 'function') return;
  const marked = doc.querySelectorAll(`[${CURSIVE_ATTR}="1"]`);
  for (let i = 0; i < marked.length; i++) marked[i]?.removeAttribute?.(CURSIVE_ATTR);
}
