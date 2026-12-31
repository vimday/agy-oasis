import { detectComposerTopObstruction } from './composer-obstruction.js';

export type AnchorSlot = 'composerCard' | 'composerEditor' | 'composerBottomToolbar' | 'sidebar' | 'overviewPanel' | 'conversationView';

const COMPOSER_STACK_SEL = '[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],[data-testid="side-question-panel"]';
const REVIEW_BAR_SEL = '[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],[data-testid="diff-summary-bar"],.agy-changes-bar';
const COMPOSER_CARD_SEL = '[data-testid="agent-input-box"], .surface-composer-card, [data-composer-card], .chat-input-v2-editor-part, .chat-input-v2-container';
const COMPOSER_EDITOR_SEL = '[contenteditable="true"], [data-lexical-editor="true"], textarea';

export interface ShadowMountHandle {
  readonly id: string;
  readonly host: HTMLDivElement;
  readonly shadow: ShadowRoot;
  readonly container: HTMLDivElement;
  readonly styleEl: HTMLStyleElement;
  setCss: (css: string) => void;
  dispose: () => void;
}

export interface AnchorRegistryOptions {
  doc?: Document;
  win?: Window;
  onParkToSidecar?: (slot: AnchorSlot, reason: string) => void;
}

export function isOasisInternalNode(node: Node | null | undefined): boolean {
  let cur: Node | null | undefined = node && node.nodeType === 1 ? node : node?.parentElement;
  while (cur && cur.nodeType === 1) {
    const el = cur as Element;
    if (el.hasAttribute('data-oasis-root')) return true;
    cur = el.parentElement;
  }
  return false;
}

export function isVisibleHostElement(el: Element | null | undefined, win: Window): el is HTMLElement {
  if (!el || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement) || isOasisInternalNode(el)) return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  const cs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
  if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function isVisibleCardBox(el: Element | null | undefined, win: Window): el is HTMLElement {
  if (!isVisibleHostElement(el, win)) return false;
  if (el.closest('aside, .bg-sidebar, [data-side-panel-body], [data-testid="side-panel-body"], [data-testid="aux-pane"]')) return false;
  const rect = el.getBoundingClientRect();
  return rect.width >= 160 && rect.height >= 28;
}

/**
 * Capability-probed resilient Antigravity DOM anchor locator (`data-testid` -> ARIA -> geometry fallback)
 * with Shadow DOM isolation (`data-oasis-root="<id>"`, `translate="no"`) and graceful park-to-Sidecar
 * tracking if any host slot disappears across Antigravity versions.
 */
export class AnchorRegistry {
  readonly doc: Document;
  readonly win: Window;
  private readonly parkedSlots = new Map<AnchorSlot, string>();
  private readonly onParkToSidecar?: (slot: AnchorSlot, reason: string) => void;

  constructor(opts: AnchorRegistryOptions = {}) { this.doc = opts.doc ?? document; this.win = opts.win ?? window; this.onParkToSidecar = opts.onParkToSidecar; }
  getParkedSlots(): ReadonlyMap<AnchorSlot, string> { return this.parkedSlots; }

  probeAll(): Record<AnchorSlot, boolean> {
    return {
      composerCard: Boolean(this.findComposerCard()), composerEditor: Boolean(this.findComposerEditor()),
      composerBottomToolbar: Boolean(this.findComposerBottomToolbar()), sidebar: Boolean(this.findSidebar()),
      overviewPanel: Boolean(this.findOverviewPanel()), conversationView: Boolean(this.findConversationView()),
    };
  }

  reportSlotStatus(slot: AnchorSlot, found: boolean, reason = 'anchor-unavailable'): void {
    if (found) { this.parkedSlots.delete(slot); return; }
    if (!this.parkedSlots.has(slot)) { this.parkedSlots.set(slot, reason); this.onParkToSidecar?.(slot, reason); }
  }

  private unwrapStackCard(card: HTMLElement): HTMLElement {
    const stacks = Array.from(card.querySelectorAll(COMPOSER_STACK_SEL)).filter((s): s is HTMLElement => s !== card && isVisibleCardBox(s, this.win));
    if (!stacks.length) return card;
    const isClean = (el: Element): el is HTMLElement => el !== card && isVisibleCardBox(el, this.win) && !stacks.some((s) => el === s || el.contains(s) || s.contains(el));
    const inner = Array.from(card.querySelectorAll(COMPOSER_CARD_SEL)).filter(isClean);
    const withEd = inner.find((el) => Boolean(el.querySelector(COMPOSER_EDITOR_SEL)));
    if (withEd) return withEd;
    if (inner.length) return inner[0]!;
    const ed = Array.from(card.querySelectorAll(COMPOSER_EDITOR_SEL)).find((el): el is HTMLElement => typeof HTMLElement !== 'undefined' && el instanceof HTMLElement && !stacks.some((s) => s.contains(el)));
    if (ed) {
      let cur: HTMLElement = ed;
      while (cur.parentElement && cur.parentElement !== card && !stacks.some((s) => cur.parentElement!.contains(s))) cur = cur.parentElement;
      if (cur !== card && isVisibleCardBox(cur, this.win)) return cur;
    }
    return card;
  }

  findRawComposerCard(): HTMLElement | null {
    // 1. data-testid -> 2. class -> 3. ARIA textbox container fallback
    const matches = this.doc.querySelectorAll(COMPOSER_CARD_SEL);
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      if (isVisibleCardBox(m, this.win)) {
        const base = this.unwrapStackCard(m);
        const outer = base.closest('.surface-composer-card, [data-composer-card]') as HTMLElement | null;
        const sc = outer && outer !== base ? outer.querySelector(COMPOSER_STACK_SEL) : null;
        return outer && isVisibleCardBox(outer, this.win) && !(sc && !base.contains(sc) && isVisibleCardBox(sc, this.win)) ? outer : base;
      }
    }
    const ariaBox = this.doc.querySelector('[aria-label="Message input"], [role="textbox"][contenteditable="true"]');
    if (ariaBox && typeof HTMLElement !== 'undefined' && ariaBox instanceof HTMLElement) {
      const card = ariaBox.closest('form, [data-testid*="input"], section, div') as HTMLElement | null;
      if (card && isVisibleCardBox(card, this.win)) return this.unwrapStackCard(card);
    }
    return null;
  }

  findOuterComposerCard(): HTMLElement | null {
    const raw = this.findRawComposerCard();
    return this.findComposerOuterShell(raw) ?? raw;
  }

  findComposerCard(): HTMLElement | null {
    const raw = this.findRawComposerCard();
    const resolved = this.findComposerOuterShell(raw) ?? raw ?? this.findActiveTakeoverCard(null);
    this.reportSlotStatus('composerCard', Boolean(resolved));
    return resolved;
  }

  findComposerTopStackCard(composerCard?: HTMLElement | null): HTMLElement | null {
    const base = composerCard ?? this.findOuterComposerCard();
    if (!base) return null;
    const stack = this.findActiveTakeoverCard(base);
    return stack && stack !== base && !base.contains(stack) && !stack.contains(base) ? stack : null;
  }

  detectComposerTopObstruction(card?: HTMLElement | null): boolean {
    const target = card ?? this.findComposerCard();
    return detectComposerTopObstruction(target, this.doc, this.win);
  }

  findComposerEditor(scope?: Element | null): HTMLElement | null {
    const root: ParentNode = scope ?? this.findRawComposerCard() ?? this.doc;
    const found = root.querySelector(
      '[data-testid="agent-input-box"] [contenteditable="true"], [data-lexical-editor="true"], [role="textbox"][contenteditable="true"], textarea',
    );
    const el = found && typeof HTMLElement !== 'undefined' && found instanceof HTMLElement ? found : null;
    if (!scope) this.reportSlotStatus('composerEditor', Boolean(el));
    return el;
  }

  findComposerBottomToolbar(): HTMLElement | null {
    const card = this.findRawComposerCard();
    const cr = card?.getBoundingClientRect() ?? null;
    const editor = this.findComposerEditor(card);
    const er = editor?.getBoundingClientRect() ?? null;

    const isBelowEditor = (el: HTMLElement): boolean => {
      const r = el.getBoundingClientRect();
      if (r.height <= 0) return true;
      if (er && er.height >= 12 && r.bottom <= er.top + 8) return false;
      if (cr && cr.height >= 50 && r.height < cr.height * 0.72 && r.top < cr.top + cr.height * 0.45) return false;
      return true;
    };

    const directs = this.doc.querySelectorAll('[data-testid="input-box-bottom-toolbar"], .agy-composer-footer');
    let best: HTMLElement | null = null;
    let bestBottom = -1;
    for (let i = 0; i < directs.length; i++) {
      const d = directs[i];
      if (!isVisibleCardBox(d, this.win) || d.closest?.('[data-testid="queued-messages-card"]') || !isBelowEditor(d)) continue;
      const b = d.getBoundingClientRect().bottom;
      if (b >= bestBottom) { bestBottom = b; best = d; }
    }
    if (best) { this.reportSlotStatus('composerBottomToolbar', true); return best; }

    if (card) {
      const perm = card.querySelector('[data-testid="permissions-selector-trigger"]');
      if (isVisibleHostElement(perm, this.win) && perm.parentElement && isBelowEditor(perm)) {
        this.reportSlotStatus('composerBottomToolbar', true);
        return perm.parentElement;
      }
      const btns = card.querySelectorAll('button[aria-haspopup="menu"], button[type="submit"], button[aria-label*="Send" i]');
      for (let i = btns.length - 1; i >= 0; i--) {
        const btn = btns[i];
        if (isVisibleHostElement(btn, this.win) && btn.parentElement && isBelowEditor(btn)) {
          this.reportSlotStatus('composerBottomToolbar', true);
          return btn.parentElement;
        }
      }
    }
    this.reportSlotStatus('composerBottomToolbar', false);
    return null;
  }

  findSidebar(): HTMLElement | null {
    const vw = this.win.innerWidth || 1280;
    const isNarrow = (el: Element | null | undefined): el is HTMLElement => {
      if (!isVisibleHostElement(el, this.win) || el.closest('[data-testid="side-panel-body"],[data-testid="aux-pane"],[data-testid="conversation-view"]')) return false;
      const rect = el.getBoundingClientRect();
      const nav = el.getAttribute('aria-label') === 'Sidebar' || el.getAttribute('data-agy-original-aria-label') === 'Sidebar' || el.getAttribute('data-testid') === 'conversation-list-sidebar';
      return rect.right > 0 && rect.left < vw / 2 && (nav ? rect.right < vw : rect.width > 40 && rect.right < vw / 2);
    };
    for (const sel of [
      '[role="navigation"][aria-label="Sidebar"], [role="navigation"][data-agy-original-aria-label="Sidebar"], [role="navigation"]',
      '[data-testid="conversation-list-sidebar"], aside, .bg-sidebar',
    ]) {
      const list = this.doc.querySelectorAll(sel);
      for (let i = 0; i < list.length; i++) if (isNarrow(list[i])) { this.reportSlotStatus('sidebar', true); return list[i] as HTMLElement; }
    }
    const split = this.doc.querySelector('[data-testid="sidebar-split"]');
    // A wide right pane can squeeze the remaining chat below half the viewport.
    const first = split && split.children.length > 1 ? split.children[0] : null;
    if (isNarrow(first) && !first.querySelector?.('[data-testid="conversation-view"],[data-testid="aux-pane-split"]')) {
      this.reportSlotStatus('sidebar', true); return first;
    }
    this.reportSlotStatus('sidebar', false);
    return null;
  }

  findOverviewPanel(): HTMLElement | null {
    const matches = this.doc.querySelectorAll('[data-testid="overview-panel"], [data-testid="overview-panel-host-overlay"], [data-testid="overview-panel-host-sibling"]');
    for (let i = 0; i < matches.length; i++) if (isVisibleHostElement(matches[i], this.win)) { this.reportSlotStatus('overviewPanel', true); return matches[i] as HTMLElement; }
    this.reportSlotStatus('overviewPanel', false);
    return null;
  }

  findConversationView(): HTMLElement | null {
    const raw = this.findRawComposerCard();
    const direct = raw?.closest('[data-testid="conversation-view"]') ?? this.doc.querySelector('[data-testid="conversation-view"]');
    const el = direct && typeof HTMLElement !== 'undefined' && direct instanceof HTMLElement ? direct : null;
    this.reportSlotStatus('conversationView', Boolean(el));
    return el;
  }

  detectActiveCascadeId(): string {
    const raw = this.findRawComposerCard();
    if (!raw) return '';
    for (const el of [raw.closest('[data-cascade-id]'), raw.closest('[data-testid="conversation-view"]')]) {
      const cid = el && !isOasisInternalNode(el) ? (el.getAttribute('data-cascade-id') || '').trim() : '';
      if (cid) return cid;
    }
    return '';
  }

  findUnclippedOverlayHost(card: HTMLElement): HTMLElement {
    let firstBox: HTMLElement | null = null;
    for (let p = card.parentElement, steps = 0; p && p !== this.doc.body && p !== this.doc.documentElement && steps < 8; p = p.parentElement, steps++) {
      const cs = this.win.getComputedStyle(p);
      if (cs.display === 'contents') continue;
      if (!firstBox) firstBox = p;
      const clips =
        cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.overflowX === 'auto' || cs.overflowX === 'scroll' ||
        cs.overflowY === 'hidden' || cs.overflowY === 'clip' || cs.overflowY === 'auto' || cs.overflowY === 'scroll';
      if (!clips) return p;
    }
    return firstBox ?? this.doc.body;
  }

  /**
   * Mounts an isolated Shadow DOM host (`data-oasis-root="<id>"`, `translate="no"`)
   * so host styles never bleed in and Oasis styles never pollute Antigravity.
   */
  mountShadowHost(id: string, parent: Element, opts?: { css?: string; insertBefore?: Node | null; hostStyle?: string }): ShadowMountHandle {
    parent.querySelector(`:scope > [data-oasis-root="${id}"]`)?.remove();
    const host = this.doc.createElement('div');
    host.setAttribute('data-oasis-root', id); host.setAttribute('translate', 'no');
    if (opts?.hostStyle) host.style.cssText = opts.hostStyle;
    const shadow = host.attachShadow({ mode: 'open' }), styleEl = this.doc.createElement('style'), container = this.doc.createElement('div');
    styleEl.textContent = opts?.css ?? ''; container.className = 'oasis-shadow-root';
    shadow.appendChild(styleEl); shadow.appendChild(container);
    if (opts?.insertBefore && opts.insertBefore.parentNode === parent) parent.insertBefore(host, opts.insertBefore);
    else parent.appendChild(host);

    return {
      id, host, shadow, container, styleEl,
      setCss: (css: string) => { if (styleEl.textContent !== css) styleEl.textContent = css; },
      dispose: () => { host.remove(); },
    };
  }

  private findActiveTakeoverCard(rawCard: HTMLElement | null): HTMLElement | null {
    const scope: ParentNode = rawCard?.closest?.('[data-testid="conversation-view"]') ?? this.doc;
    const explicit = scope.querySelectorAll(rawCard ? `${COMPOSER_STACK_SEL},${REVIEW_BAR_SEL}` : COMPOSER_STACK_SEL);
    const rawRect = rawCard?.getBoundingClientRect() ?? null;
    let best: HTMLElement | null = null;
    let bestTop = Infinity;
    for (let i = 0; i < explicit.length; i++) {
      const c = explicit[i];
      if (!isVisibleCardBox(c, this.win)) continue;
      const isReview = typeof c.matches === 'function' && c.matches(REVIEW_BAR_SEL);
      if (isReview) {
        // Only lift standalone/sticky review bars, never normal-flow scroll items (theme-independent anti-oscillation).
        let isSticky = this.win.getComputedStyle(c).position === 'sticky', insideScroll = false;
        for (let p = c.parentElement, d = 0; p && d < 24 && p !== this.doc.body; p = p.parentElement, d++) {
          const pcs = this.win.getComputedStyle(p);
          if (pcs.position === 'sticky') isSticky = true;
          if (pcs.overflowY === 'auto' || pcs.overflowY === 'scroll' || pcs.overflowY === 'overlay') { insideScroll = true; break; }
          if (p === scope) break;
        }
        if (insideScroll && !isSticky) continue;
      }
      const cr = c.getBoundingClientRect();
      if (rawRect && rawRect.width > 0) {
        const overlap = Math.min(cr.right, rawRect.right) - Math.max(cr.left, rawRect.left);
        const maxGap = isReview ? 28 : 96;
        if (overlap < rawRect.width * 0.45 || cr.top >= rawRect.top || cr.bottom < rawRect.top - maxGap) continue;
      }
      if (cr.top < bestTop) { bestTop = cr.top; best = c; }
    }
    return best;
  }

  private findComposerOuterShell(rawCard: HTMLElement | null): HTMLElement | null {
    if (!rawCard) return null;
    const rawRect = rawCard.getBoundingClientRect();
    if (rawRect.width < 120 || rawRect.height < 28) return null;
    const toolbar = this.doc.querySelector('[data-testid="input-box-bottom-toolbar"], .agy-composer-footer');
    const toolbarVis = isVisibleHostElement(toolbar, this.win) ? toolbar : null;
    let cur = rawCard.parentElement, best: HTMLElement | null = null;
    for (let depth = 0; depth < 3 && cur && cur !== this.doc.body && cur !== this.doc.documentElement; depth++) {
      const stackChild = cur.querySelector(COMPOSER_STACK_SEL);
      if (stackChild && !rawCard.contains(stackChild) && isVisibleCardBox(stackChild, this.win)) break;
      const pr = cur.getBoundingClientRect(), topExtra = rawRect.top - pr.top, botExtra = pr.bottom - rawRect.bottom, widthDiff = pr.width - rawRect.width;
      const wrapsToolbar = Boolean(toolbarVis && !rawCard.contains(toolbarVis) && cur.contains(toolbarVis));
      const geomOk = wrapsToolbar
        ? widthDiff >= -2 && widthDiff <= 40 && topExtra >= -2 && topExtra <= 72 && botExtra >= -2 && botExtra <= 72
        : depth < 2 && widthDiff >= -2 && widthDiff <= 28 && topExtra >= 18 && topExtra <= 68 && Math.abs(botExtra) <= 18;
      if (geomOk) {
        const cs = this.win.getComputedStyle(cur);
        const hasSkin =
          (parseFloat(cs.borderTopLeftRadius) || 0) >= 8 ||
          (parseFloat(cs.borderTopWidth) || 0) >= 0.5 ||
          (cs.backgroundColor !== '' && cs.backgroundColor !== 'transparent' && cs.backgroundColor !== 'rgba(0, 0, 0, 0)');
        if (hasSkin || wrapsToolbar) best = cur;
      }
      cur = cur.parentElement;
    }
    return best;
  }
}
