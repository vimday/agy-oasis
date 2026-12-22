import {
  EDITABLE_TEXT_EXCLUDED,
  HARD_CODE_AND_USER_EXCLUDED,
  LOCALIZED_ATTRIBUTES,
  NATIVE_MENU_POPUP_SELECTOR,
  ORIGINAL_ATTR_PREFIX,
  RESPONSE_BODY_SELECTOR,
  canTranslateResponseMenu,
  closestSelector,
  isInSkippedOasisRoot,
  isSidebarConversationTitle,
  matchesSelector
} from './dom-exclusions.js';
import { OasisI18n } from './translator.js';
import type { CustomI18nOverlay, DomTranslatorOptions, LocaleId } from './types.js';

export { isInSkippedOasisRoot, isSidebarConversationTitle } from './dom-exclusions.js';

interface TrackedEntry {
  original: string;
  last: string;
}

type TrackedAttrMap = Record<string, TrackedEntry>;

export class DomTranslator {
  private readonly doc: Document;
  private readonly root: ParentNode;
  private readonly i18n: OasisI18n;
  private readonly originals = new Map<Text, TrackedEntry>();
  private readonly attrs = new Map<Element, TrackedAttrMap>();
  private translatedSubtrees = new WeakSet<Node>();
  private observer: MutationObserver | null = null;
  private readonly ObserverCtor: typeof MutationObserver | undefined;
  private observing = false;
  private disposed = false;

  constructor(options: DomTranslatorOptions = {}) {
    const doc = options.document ?? (typeof document !== 'undefined' ? document : undefined);
    if (!doc) throw new Error('DomTranslator requires a Document instance');
    this.doc = doc;
    this.root = options.root ?? doc.body ?? doc.documentElement;
    this.i18n = new OasisI18n(options.locale ?? 'en', options.customOverlay ?? null);
    this.ObserverCtor =
      options.MutationObserverCtor ??
      (typeof MutationObserver !== 'undefined' ? MutationObserver : undefined);

    if (this.i18n.locale !== 'en') {
      this.scan(this.root);
      this.ensureObserving(true);
    }
  }

  get locale(): LocaleId { return this.i18n.locale; }
  get isObserving(): boolean { return this.observing; }
  get trackedTextCount(): number { return this.originals.size; }
  get trackedAttrCount(): number { return this.attrs.size; }

  apply(nextLocale: LocaleId): void {
    if (this.disposed) return;
    this.i18n.setLocale(nextLocale);
    this.rescan();
  }

  setCustomOverlay(overlay: CustomI18nOverlay | null): void {
    if (this.disposed) return;
    this.i18n.setCustomOverlay(overlay);
    this.rescan();
  }

  rescan(): void {
    if (this.disposed) return;
    if (this.i18n.locale === 'en') {
      this.ensureObserving(false);
      this.restoreAll();
      return;
    }
    this.scan(this.root);
    this.ensureObserving(true);
  }

  restoreAll(): void {
    for (const [node, entry] of this.originals) {
      if (node.nodeValue === entry.last) node.nodeValue = entry.original;
    }
    for (const [el, rec] of this.attrs) {
      for (const name of LOCALIZED_ATTRIBUTES) {
        const saved = rec[name];
        if (saved && el.getAttribute(name) === saved.last) el.setAttribute(name, saved.original);
        el.removeAttribute(ORIGINAL_ATTR_PREFIX + name);
      }
    }
    this.originals.clear();
    this.attrs.clear();
    this.translatedSubtrees = new WeakSet<Node>();
  }

  originalText(target: Node | null | undefined): string {
    if (!target || target.nodeType === 8) return '';
    if (target.nodeType === 3) {
      const textNode = target as Text;
      const entry = this.originals.get(textNode);
      return entry && textNode.nodeValue === entry.last ? entry.original : String(textNode.nodeValue ?? '');
    }
    let out = '';
    for (let i = 0; i < target.childNodes.length; i++) out += this.originalText(target.childNodes[i]);
    return out;
  }

  dispose(): void {
    this.disposed = true;
    this.ensureObserving(false);
    this.restoreAll();
  }

  private markTranslated(el: Element | null): void {
    for (let cur: Element | null = el; cur && !this.translatedSubtrees.has(cur); cur = cur.parentElement) {
      this.translatedSubtrees.add(cur);
    }
  }

  private restoreTextNode(node: Text): void {
    const saved = this.originals.get(node);
    if (saved && node.nodeValue === saved.last) node.nodeValue = saved.original;
    this.originals.delete(node);
  }

  private restoreExcludedTree(root: Node): void {
    if (!this.originals.size && !this.attrs.size) return;
    if (root.nodeType === 3) {
      if (this.originals.has(root as Text)) this.restoreTextNode(root as Text);
      return;
    }
    if (root.nodeType === 1 && !this.translatedSubtrees.has(root)) return;
    const stack: Node[] = [root];
    while (stack.length) {
      const cur = stack.pop()!;
      if (cur.nodeType === 3) {
        if (this.originals.has(cur as Text)) this.restoreTextNode(cur as Text);
        continue;
      }
      if (cur.nodeType === 1) {
        if (!this.translatedSubtrees.has(cur)) continue;
        const el = cur as Element;
        const rec = this.attrs.get(el);
        if (rec) {
          for (const [name, saved] of Object.entries(rec)) {
            if (el.getAttribute(name) === saved.last) el.setAttribute(name, saved.original);
            el.removeAttribute(ORIGINAL_ATTR_PREFIX + name);
          }
          this.attrs.delete(el);
        }
      }
      for (let i = cur.childNodes.length - 1; i >= 0; i--) stack.push(cur.childNodes[i]!);
    }
  }

  private translateTextNode(node: Text): void {
    const parent = node.parentElement;
    if (!parent || isInSkippedOasisRoot(parent)) return;
    const entry = this.originals.get(node);
    const current = node.nodeValue ?? '';
    const original = entry && current === entry.last ? entry.original : current;
    const trimmed = original.trim();

    if (
      isSidebarConversationTitle(parent) ||
      closestSelector(parent, HARD_CODE_AND_USER_EXCLUDED) ||
      closestSelector(parent, EDITABLE_TEXT_EXCLUDED) ||
      (closestSelector(parent, RESPONSE_BODY_SELECTOR) && !canTranslateResponseMenu(parent, trimmed))
    ) {
      this.restoreTextNode(node);
      return;
    }

    const hit = trimmed ? this.i18n.tHost(trimmed) : null;
    if (hit === null) {
      if (entry && current === entry.last && current !== original) node.nodeValue = original;
      this.originals.delete(node);
      return;
    }
    const translated = original.replace(trimmed, () => hit);
    if (current !== translated) node.nodeValue = translated;
    this.originals.set(node, { original, last: translated });
    this.markTranslated(parent);
  }

  private translateAttributes(el: Element): void {
    if (isInSkippedOasisRoot(el)) return;
    let rec = this.attrs.get(el);
    const titleExcluded = isSidebarConversationTitle(el);
    const hardExcluded = Boolean(closestSelector(el, HARD_CODE_AND_USER_EXCLUDED));
    const inResponseBody = Boolean(closestSelector(el, RESPONSE_BODY_SELECTOR));

    for (const name of LOCALIZED_ATTRIBUTES) {
      const current = el.getAttribute(name);
      const marker = ORIGINAL_ATTR_PREFIX + name;
      if (current === null) {
        if (el.hasAttribute(marker)) el.removeAttribute(marker);
        if (rec) delete rec[name];
        continue;
      }
      const saved = rec?.[name];
      const original = saved && current === saved.last
        ? saved.original
        : (!saved && el.hasAttribute(marker) ? (el.getAttribute(marker) ?? current) : current);
      const trimmed = original.trim();

      if (titleExcluded || hardExcluded || (inResponseBody && !canTranslateResponseMenu(el, trimmed))) {
        if (saved && current === saved.last) el.setAttribute(name, saved.original);
        el.removeAttribute(marker);
        if (rec) delete rec[name];
        continue;
      }

      const hit = trimmed ? this.i18n.tHost(trimmed) : null;
      if (hit === null) {
        if (saved && current === saved.last && current !== original) el.setAttribute(name, original);
        el.removeAttribute(marker);
        if (rec) delete rec[name];
        continue;
      }

      const translated = original.replace(trimmed, () => hit);
      if (el.getAttribute(marker) !== original) el.setAttribute(marker, original);
      if (current !== translated) el.setAttribute(name, translated);
      if (!rec) { rec = {}; this.attrs.set(el, rec); }
      rec[name] = { original, last: translated };
      this.markTranslated(el);
    }
    if (rec && Object.keys(rec).length === 0) this.attrs.delete(el);
  }

  private scanResponsePopups(container: Element): void {
    if (typeof container.querySelectorAll !== 'function') return;
    const popups = container.querySelectorAll(NATIVE_MENU_POPUP_SELECTOR);
    for (let i = 0; i < popups.length; i++) this.scan(popups[i]!);
  }

  scan(root: Node): void {
    if (this.disposed || !root || this.i18n.locale === 'en') return;
    if (root.nodeType === 3) { this.translateTextNode(root as Text); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) {
      const el = root as Element;
      if (isInSkippedOasisRoot(el)) return;
      this.translateAttributes(el);
      if (closestSelector(el, HARD_CODE_AND_USER_EXCLUDED)) { this.restoreExcludedTree(el); return; }
      if (closestSelector(el, RESPONSE_BODY_SELECTOR) && !closestSelector(el, NATIVE_MENU_POPUP_SELECTOR)) {
        this.restoreExcludedTree(el);
        this.scanResponsePopups(el);
        return;
      }
    }

    const excludedTargets: Element[] = [];
    const responseTargets: Element[] = [];
    const editableAttrTargets: Element[] = [];
    const SHOW_TEXT = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4;
    const SHOW_ELEMENT = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_ELEMENT : 1;
    const FILTER_ACCEPT = typeof NodeFilter !== 'undefined' ? NodeFilter.FILTER_ACCEPT : 1;
    const FILTER_REJECT = typeof NodeFilter !== 'undefined' ? NodeFilter.FILTER_REJECT : 2;

    const walker = this.doc.createTreeWalker(root, SHOW_TEXT | SHOW_ELEMENT, {
      acceptNode(node: Node): number {
        if (node.nodeType !== 1) return FILTER_ACCEPT;
        const el = node as Element;
        if (isInSkippedOasisRoot(el)) return FILTER_REJECT;
        if (matchesSelector(el, HARD_CODE_AND_USER_EXCLUDED)) { excludedTargets.push(el); return FILTER_REJECT; }
        if (matchesSelector(el, RESPONSE_BODY_SELECTOR)) { responseTargets.push(el); return FILTER_REJECT; }
        if (matchesSelector(el, EDITABLE_TEXT_EXCLUDED)) { editableAttrTargets.push(el); return FILTER_REJECT; }
        return FILTER_ACCEPT;
      }
    });

    let current: Node | null;
    while ((current = walker.nextNode())) {
      if (current.nodeType === 3) this.translateTextNode(current as Text);
      else if (current.nodeType === 1) this.translateAttributes(current as Element);
    }
    for (const el of excludedTargets) this.restoreExcludedTree(el);
    for (const body of responseTargets) { this.restoreExcludedTree(body); this.scanResponsePopups(body); }
    for (const el of editableAttrTargets) this.translateAttributes(el);
  }

  private ensureObserving(want: boolean): void {
    if (!want || this.disposed) {
      if (this.observing && this.observer) {
        this.observer.disconnect();
        this.observing = false;
      }
      return;
    }
    if (this.observing || !this.ObserverCtor) return;
    if (!this.observer) {
      this.observer = new this.ObserverCtor((records) => this.handleMutations(records));
    }
    this.observer.observe(this.root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...LOCALIZED_ATTRIBUTES, 'translate', 'data-testid', 'role']
    });
    this.observing = true;
  }

  private pruneDisconnected(): void {
    for (const node of this.originals.keys()) {
      if (!node.isConnected) this.originals.delete(node);
    }
    for (const el of this.attrs.keys()) {
      if (!el.isConnected) this.attrs.delete(el);
    }
  }

  private handleMutations(records: MutationRecord[]): void {
    if (this.disposed || this.i18n.locale === 'en') return;
    let sawRemoval = false;
    for (const record of records) {
      if (isInSkippedOasisRoot(record.target)) continue;
      if (record.type === 'childList') {
        if (record.removedNodes.length > 0) sawRemoval = true;
        for (let i = 0; i < record.addedNodes.length; i++) {
          const added = record.addedNodes[i]!;
          if (!isInSkippedOasisRoot(added)) this.scan(added);
        }
      } else if (record.type === 'characterData') {
        const textNode = record.target as Text;
        if (this.originals.get(textNode)?.last !== textNode.nodeValue) this.translateTextNode(textNode);
      } else if (record.type === 'attributes' && record.target.nodeType === 1) {
        const el = record.target as Element;
        if (record.attributeName === 'translate' || record.attributeName === 'data-testid' || record.attributeName === 'role') {
          this.scan(el);
        } else {
          this.translateAttributes(el);
        }
      }
    }
    if (sawRemoval) this.pruneDisconnected();
  }
}

export function createDomTranslator(options: DomTranslatorOptions = {}): DomTranslator {
  return new DomTranslator(options);
}
