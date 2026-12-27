import { isOasisInternalNode } from '../anchor-registry.js';
import type { StageState } from '../types.js';

const CURSIVE_ATTR = 'data-oasis-cursive';
const FORBIDDEN_ANCESTOR_SEL =
  '[data-testid="planner-response-text"],[data-testid="user-input-step"],[data-testid="user-message-bubble"],[data-testid="agent-input-box"],.surface-composer-card,[data-testid="queued-messages-card"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],aside,.bg-sidebar';
const TRIGGER_SEL =
  'button,summary,[role="button"],[aria-expanded],[class*="cursor-pointer"],[data-testid*="step"],[data-testid*="tool"],[data-testid*="thought"],[data-testid*="thinking"],[data-testid*="working"],[data-testid*="command"],[data-testid*="subagent"],[data-testid*="status"],[data-testid*="activity"],[data-testid*="progress"],[data-testid*="message"]:not([data-testid="user-message-bubble"])';
const THOUGHT_TRIGGER_RE =
  /^(?:Worked for\b|Working\b|Thought\b|Thinking\b|Reasoning\b|Explored\b|Messages?\b|Sent message\b|Received message\b|Started\b|Ran\b|Run\b|Edited\b|Analyzed\b|Checked\b|Searched\b|Created\b|Deleted\b|Read\b|Listed\b|Viewed\b|Updated\b|Wrote\b|Called\b|Invoked\b|Waiting\b|Subagent\b|Background task\b|\d+\s+(?:subagents?|tasks?)\s+running\b|思考中|正在思考|已思考|工作中|正在工作|已工作|运行中|正在运行|已运行|已编辑|已分析|已检查|已启动|消息来自|来自.{1,40}的消息)/i;
const EXPANDABLE_SUMMARY_RE =
  /^(?:Worked for\b|Working\b|Thought\b|Thinking\b|Reasoning\b|Explored\b|Messages?\b|思考中|正在思考|已思考|工作中|正在工作|已工作|消息来自|来自.{1,40}的消息)/i;
const WORK_DURATION_RE = /\b(?:\d+[hm]\s*\d*s?|\d+s)\s*(?:·\s*\d+\/\d+\s*steps?)?\s*$/i;
const STEP_TAIL_RE = /\b(?:finished|completed|failed|exited with code \d+)\s*$/i;
const ACTIVE_FOCUS_RE = /^[A-Z][a-z]{2,18}ing(?:\s+[^.!?。！？\n]{2,110}|(?:\.{2,3}|…))?$/;
const PROSE_SEL = '.markdown-body,.prose';
const STEP_CHROME_SEL = 'button,summary,[role="button"],[aria-expanded],svg,pre,[data-testid*="tool"],[data-testid*="step"],[data-testid*="command"],[data-testid*="thought"]';

export function wantsThoughtCursive(s: StageState): boolean {
  const th = s.config.theme;
  if (!th.applyToHost && !th.applyTypographyToHost) return false;
  return th.params.italicComments !== false;
}

function isSafePanel(el: Element | null, view?: Element | null): el is HTMLElement {
  if (!el || el === view || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) return false;
  if (isOasisInternalNode(el) || el.matches(FORBIDDEN_ANCESTOR_SEL)) return false;
  return !el.querySelector(FORBIDDEN_ANCESTOR_SEL);
}

function markEl(el: HTMLElement | null): void {
  if (el && el.getAttribute(CURSIVE_ATTR) !== '1') el.setAttribute(CURSIVE_ATTR, '1');
}

function cleanText(el: Element): string {
  return (el.textContent || '').replace(/\s+/g, ' ').trim();
}

function matchesThoughtText(text: string, allowFocus = false): boolean {
  if (!text || text.length > 260 || /^\d+\s+files?\s+changed\b/i.test(text)) return false;
  if (THOUGHT_TRIGGER_RE.test(text) || WORK_DURATION_RE.test(text) || STEP_TAIL_RE.test(text)) return true;
  return allowFocus && ACTIVE_FOCUS_RE.test(text);
}

function isOuterProseSibling(el: HTMLElement): boolean {
  if (el.tagName === 'P' || el.tagName === 'ARTICLE') return true;
  if (el.matches(FORBIDDEN_ANCESTOR_SEL) || el.querySelector?.(FORBIDDEN_ANCESTOR_SEL)) return true;
  if (el.matches(PROSE_SEL)) return true;
  const hasChrome = Boolean(el.querySelector?.(STEP_CHROME_SEL));
  if (el.querySelector?.(PROSE_SEL)) {
    const t = cleanText(el);
    if (!hasChrome || (!THOUGHT_TRIGGER_RE.test(t) && !STEP_TAIL_RE.test(t) && !el.querySelector?.('[data-testid*="tool"],[data-testid*="step"],[data-testid*="command"],[data-testid*="thought"]'))) return true;
  }
  return !hasChrome && !matchesThoughtText(cleanText(el));
}

function isStepChecklistCard(el: Element | null, view: Element): el is HTMLElement {
  if (!isSafePanel(el, view) || el.matches(PROSE_SEL) || el.querySelector?.(`p,${PROSE_SEL}`)) return false;
  const kids = Array.from(el.children);
  const rows = kids.length === 1 && kids[0] instanceof HTMLElement && kids[0].children.length >= 2 ? Array.from(kids[0].children) : kids;
  if (rows.length < 2 || rows.length > 14) return false;
  let iconRows = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r.querySelector?.('svg')) return false;
    const t = cleanText(r);
    if (!t || t.length > 120) return false;
    iconRows++;
  }
  return iconRows >= 2;
}

function markPrecedingChecklist(anchor: HTMLElement, view: Element): void {
  let cur: HTMLElement | null = anchor;
  for (let d = 0; d < 4 && cur && cur !== view; d++, cur = cur.parentElement) {
    if (isStepChecklistCard(cur.previousElementSibling, view)) { markEl(cur.previousElementSibling); return; }
  }
}

function markExpandedTree(trigger: HTMLElement, doc: Document, view: Element): void {
  markEl(trigger);
  if (trigger.getAttribute('aria-expanded') === 'false') return;
  const ctrlId = (trigger.getAttribute('aria-controls') || '').trim();
  if (ctrlId) {
    const controlled = doc.getElementById(ctrlId);
    if (isSafePanel(controlled, view)) { markEl(controlled); return; }
  }
  let anchor: HTMLElement = trigger;
  for (let d = 0; d < 4 && anchor.parentElement && anchor.parentElement !== view; d++) {
    const next = anchor.nextElementSibling;
    if (next && isSafePanel(next, view)) break;
    const p = anchor.parentElement;
    if (!isSafePanel(p, view)) break;
    anchor = p;
  }
  const firstSib = anchor.nextElementSibling;
  if (!isSafePanel(firstSib, view) || isOuterProseSibling(firstSib)) return;
  markEl(firstSib);
  for (let sib = firstSib.nextElementSibling, steps = 0; sib && steps < 24; sib = sib.nextElementSibling, steps++) {
    if (!isSafePanel(sib, view) || isOuterProseSibling(sib)) break;
    if (EXPANDABLE_SUMMARY_RE.test(cleanText(sib))) break;
    markEl(sib);
  }
}

function visitCandidate(el: HTMLElement, doc: Document, view: Element, seen: Set<HTMLElement>, allowFocus: boolean): void {
  if (seen.has(el) || isOasisInternalNode(el)) return;
  seen.add(el);
  if (el.closest(FORBIDDEN_ANCESTOR_SEL) || el.querySelector(FORBIDDEN_ANCESTOR_SEL)) return;
  if (el.closest(`p,${PROSE_SEL}`) && !el.closest(`[${CURSIVE_ATTR}="1"]`)) return;
  const text = cleanText(el);
  if (!matchesThoughtText(text, allowFocus)) return;
  const isFocusRow = WORK_DURATION_RE.test(text) || (allowFocus && ACTIVE_FOCUS_RE.test(text));
  if (isFocusRow) markPrecedingChecklist(el, view);
  const isExpandable =
    el.getAttribute('aria-expanded') === 'true' || el.tagName === 'SUMMARY' ||
    EXPANDABLE_SUMMARY_RE.test(text) || isFocusRow || STEP_TAIL_RE.test(text);
  if (isExpandable) markExpandedTree(el, doc, view);
  else markEl(el);
}

/**
 * Claude-Code-style selective calligraphic cursive tagger: marks `Worked for ...`, `Thinking...`,
 * `Working...`, `Message from ...`, expanded inner step/tool/subagent rows (`Explored ...`,
 * `Started ✓ ...`, `Ran ...`, `... finished`), live step checklist cards, and live focus bars
 * (`Probing ... 51s >`) while strictly keeping outer assistant prose, user bubbles, sidebar,
 * review bars, and composer in clean native sans-serif.
 */
export function syncThoughtCursiveMarkers(doc: Document, enabled: boolean): void {
  if (!enabled) { clearThoughtCursiveMarkers(doc); return; }
  const view = doc.querySelector('[data-testid="conversation-view"]');
  if (!view || typeof view.querySelectorAll !== 'function') return;
  const seen = new Set<HTMLElement>();
  const triggers = view.querySelectorAll(TRIGGER_SEL);
  for (let i = 0; i < triggers.length; i++) {
    const el = triggers[i];
    if (el instanceof HTMLElement) visitCandidate(el, doc, view, seen, true);
  }
  const svgs = view.querySelectorAll('svg');
  for (let i = 0; i < svgs.length; i++) {
    let p = svgs[i]?.parentElement ?? null;
    for (let d = 0; d < 3 && p && p !== view; d++, p = p.parentElement) {
      if (p instanceof HTMLElement) visitCandidate(p, doc, view, seen, true);
    }
  }
  // Catch iconless/plain status labels (`Thinking...`, `Working...`, `Message from ...`, `3 subagents running`).
  const leaves = view.querySelectorAll('div,span');
  for (let i = 0; i < leaves.length; i++) {
    const el = leaves[i];
    if (el instanceof HTMLElement && el.childElementCount <= 3 && !seen.has(el)) {
      visitCandidate(el, doc, view, seen, false);
    }
  }
}

export function clearThoughtCursiveMarkers(doc: Document): void {
  if (typeof doc.querySelectorAll !== 'function') return;
  const marked = doc.querySelectorAll(`[${CURSIVE_ATTR}="1"]`);
  for (let i = 0; i < marked.length; i++) marked[i]?.removeAttribute?.(CURSIVE_ATTR);
}
