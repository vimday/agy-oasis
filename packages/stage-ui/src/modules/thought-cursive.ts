import type { StageState } from '../types.js';

const ATTR = 'data-oasis-cursive';
const MARKED = `[${ATTR}="1"]`;
const CONTROL = 'button,summary,em,i,.italic,[style*="italic"],div:has(>svg):has(>span),div:has(>span>svg),.cursor-pointer,.text-muted-foreground,[aria-live="polite"],[role="button"],[role="status"],[aria-expanded],[data-testid="thinking"],[data-testid="working"],[data-testid="reasoning"],[aria-current="step"],[data-status="in_progress"],[data-status="done"],[data-status="completed"],[data-status="pending"],[data-status="skipped"],[data-status="failed"]';
const EXCLUDED = 'p,pre,code,kbd,samp,a,li,table,blockquote,h1,h2,h3,h4,h5,h6,aside,nav,[contenteditable],.markdown-body,.prose,.bg-sidebar,.surface-composer-card,[data-oasis-root],[data-testid="planner-response-text"],[data-testid="user-input-step"],[data-testid="user-message-bubble"],[data-testid="agent-input-box"],[data-testid="queued-messages-card"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"]';
const PLAN = '[data-testid="step-plan"]';
const CURRENT = '[aria-current="step"],[data-status="in_progress"],[data-status="done"],[data-status="completed"],[data-status="pending"],[data-status="skipped"],[data-status="failed"]';
const CLOCK = /^(?:\d{1,4}\s*[hms]\s*){1,3}$/i;
const DURATION = /^(?:(?:Worked|Thought) for (?:\d{1,4}[hms] ?){1,3}(?:·? ?\d+\/\d+ steps?)?|已(?:工作|思考)\s*(?:\d{1,4}\s*(?:小时|分钟?|秒)\s*){1,3})$/i;
const PHASE = /^(?:Thinking|Working|Reasoning|Planning|Waiting|Reviewing|Searching|Compacting|Analyzing|Exploring|Auditing|Verifying|Building|Running|Testing|Debugging|Diagnosing|Checking|(?:思考|工作|等待|规划|搜索|审查|分析|构建|验证|调试)中|正在(?:思考|工作|规划|搜索|审查|分析|构建|验证|调试))(?:\.{2,3}|…)?$/i;
const PROGRESS = /^(?:\d+\s*\/\s*\d+\s*(?:steps?|步)|\d+\s*(?:subagents?|tasks?) running|\d+\s*个(?:子代理|任务)运行中|Message from [^\n!?。！？]{2,86}[^\s.!?。！？]|Explored (?:(?:\d+ )?files?|\d+ search(?:es)?)(?:,\s*(?:ran commands?|edited files?|read files?|\d+ search(?:es)?)){0,3})$/i;
const isStatus = (text: string) => DURATION.test(text) || PHASE.test(text) || PROGRESS.test(text);
const ACTION = /^(?:Started|Ran|Read|Edited|Analyzed|Checked|Updated|Created|Deleted|Explored|Searched|Message from|已运行|已读取|已编辑|已搜索|已启动|已分析)$/i;
const SUMMARY_BTN = /^(?:(?:Ran|Checked|Started|Explored|Analyzed) [^\n!?。！？]{3,88}|[^\n!?。！？]{4,88} (?:finished|completed|已完成))$/i;
const FOCUS_TEXT = /^(?:[A-Z][a-z]{2,18}ing [^\n!?。！？]{2,80}|(?:正在|检查|核验|构建|修复|分析|调试)[^\n。！？]{2,44})$/;
const INLINE_FOCUS = /^(?:[A-Z][a-z]{2,18}ing [^\n!?。！？]{2,76}|(?:正在|检查|核验|构建|修复|分析|调试)[^\n。！？]{2,40})\s+(?:\d{1,4}[hms]\s*){1,3}$/;
const FILE_LIKE = /\.[a-z]{1,5}\b|[\\/]/i;

export function wantsThoughtCursive(s: StageState): boolean {
  const th = s.config.theme;
  return (th.applyToHost || Boolean(th.applyTypographyToHost)) && th.params.italicComments !== false;
}

const isIconWrap = (c: Element) => c.matches('svg')
  || (c.matches('span,div') && c.childElementCount === 1 && c.children[0]!.matches('svg') && !(c.textContent || '').trim());

// Keep each accent on the smallest label. A compound activity row can
// contain ordinary filenames, a command, numeric progress or a disclosure icon.
function reconcile(root: Element): void {
  const keep = new Set<Element>();
  const mark = (el: Element) => {
    keep.add(el);
    if (!el.hasAttribute(ATTR)) el.setAttribute(ATTR, '1');
  };
  const check = (el: Element) => {
    if (el.childElementCount > 6 || el.closest(EXCLUDED)) return;
    const text = el.textContent?.trim();
    if (!text || text.length > 110) return;
    const plan = el.closest(PLAN);
    const current = plan && el.closest(CURRENT);
    if (plan && (!current || current === plan || !plan.contains(current))) return;
    const children = Array.from(el.children);
    const parts = children.filter(c => c.matches('span,div') && !isIconWrap(c));
    const plain = parts.every(c => !c.childElementCount && !c.closest(EXCLUDED))
      && children.every(c => isIconWrap(c) || c.matches('span,div'));
    const norm = text.replace(/\s+/g, ' ');
    // React splits a phrase, its elapsed time and the step count into separate
    // nodes. Only mark leaves when the phrase is complete and has no code.
    if (plain && (isStatus(norm) || (parts.length <= 1 && INLINE_FOCUS.test(norm)) ||
      (parts.length > 1 && isStatus(parts.map(c => c.textContent?.trim()).join(' '))))) {
      if (parts.length) parts.forEach(mark);
      else mark(el);
      return;
    }
    if (plain && !parts.length && el.matches('button,summary,.cursor-pointer,[role="button"]') && SUMMARY_BTN.test(norm)) {
      mark(el);
      return;
    }
    if (current && plain) {
      if (parts.length === 2 && CLOCK.test(parts[1]?.textContent?.trim() || '')) { mark(parts[0]!); return; }
      if (norm.length <= 80 && !/[!?。！？\n]/.test(norm)) {
        if (parts.length) parts.forEach(mark);
        else mark(el);
        return;
      }
    }
    if (!parts.length) return;
    const first = parts[0]!;
    const firstText = first.textContent?.trim() || '';
    // An action may be followed by code. Even a filename like “Working”
    // must never be mistaken for a second status label.
    if (ACTION.test(firstText)) {
      if (text !== firstText && !first.childElementCount && !first.closest(EXCLUDED)) {
        mark(first);
        if (plain && /^(?:Started|已启动)$/i.test(firstText)) {
          for (const rest of parts.slice(1)) {
            const rt = rest.textContent?.trim() || '';
            if (rt && !FILE_LIKE.test(rt)) mark(rest);
          }
        }
      }
      return;
    }
    // A live focus caption must have a separate clock, never a prose prefix.
    if (plain && parts.length === 2 && FOCUS_TEXT.test(firstText) && CLOCK.test(parts[1]?.textContent?.trim() || '')) {
      mark(first);
      return;
    }
    for (const part of parts) {
      const label = part.textContent?.trim() || '';
      if (isStatus(label)) check(part);
      else if (!part.childElementCount && !part.closest(EXCLUDED) && /^(?:finished|completed|已完成)$/i.test(label)) mark(part);
    }
  };
  if (root.matches(CONTROL)) check(root);
  for (const el of root.querySelectorAll(CONTROL)) check(el);
  if (root.hasAttribute(ATTR) && !keep.has(root)) root.removeAttribute(ATTR);
  for (const el of root.querySelectorAll(MARKED)) if (!keep.has(el)) el.removeAttribute(ATTR);
}

const disabled = new WeakSet<Document>();
const active = new WeakMap<Document, { view: Element; observer: MutationObserver | null }>();

export function syncThoughtCursiveMarkers(doc: Document, enabled: boolean): void {
  if (!enabled) {
    if (!disabled.has(doc)) clearThoughtCursiveMarkers(doc);
    disabled.add(doc);
    return;
  }
  disabled.delete(doc);
  const previous = active.get(doc);
  const view = doc.querySelector('[data-testid="conversation-view"]');
  if (previous?.observer && previous.view === view) return;
  if (previous && previous.view !== view) clearThoughtCursiveMarkers(doc);
  if (!view?.querySelectorAll) return;
  reconcile(view);
  if (typeof MutationObserver === 'undefined') { active.set(doc, { view, observer: null }); return; }

  // Telemetry and sidebar updates must not rescan the entire transcript. A reused
  // control can change just its text node, without adding or removing any elements.
  const observer = new MutationObserver(records => {
    if (active.get(doc)?.observer !== observer) return;
    const roots = new Set<Element>();
    for (const r of records) {
      const target = r.target.nodeType === 1 ? r.target as Element : r.target.parentElement;
      if (!target || !view.contains(target)) continue;
      if (r.attributeName === 'class' && !/cursor-pointer|text-muted-foreground|italic|markdown-body|prose|bg-sidebar|surface-composer-card/.test(
        (r.oldValue || '') + ' ' + (target.getAttribute('class') || ''))) continue;
      if (r.attributeName === 'style' && !/italic/i.test(
        (r.oldValue || '') + ' ' + (target.getAttribute('style') || ''))) continue;
      const parent = target.parentElement;
      const control: Element | null = parent && parent !== view && parent.matches(CONTROL) ? parent : target.closest(CONTROL);
      if (control && control !== view && view.contains(control)) roots.add(control);
      else if (r.type === 'attributes' || target.hasAttribute(ATTR)) roots.add(target);
      else for (const node of r.addedNodes) if (node.nodeType === 1) roots.add(node as Element);
    }
    for (const root of roots) if (view.contains(root)) reconcile(root);
  });
  observer.observe(view, { subtree: true, childList: true, characterData: true, attributeOldValue: true, attributeFilter: ['class', 'style', 'aria-current', 'data-status', 'role', 'aria-live', 'aria-expanded', 'data-testid', 'contenteditable'] });
  active.set(doc, { view, observer });
}

export function clearThoughtCursiveMarkers(doc: Document): void {
  const previous = active.get(doc);
  previous?.observer?.disconnect();
  active.delete(doc);
  const root = previous?.view ?? doc;
  if (root.querySelectorAll) for (const el of root.querySelectorAll(MARKED)) el.removeAttribute(ATTR);
}
