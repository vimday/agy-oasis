import { isOasisInternalNode } from '../anchor-registry.js';

export type ShikiSyntaxRole = 'comment' | 'keyword' | 'string' | 'number' | 'fn' | 'type' | 'property' | 'punct';

const SYN_ATTR = 'data-oasis-syn';
const SYN_KEY_ATTR = 'data-oasis-syn-k';
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB_RE = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i;
const PUNCT_RE = /^[()[\]{}.,;:+\-*/=<>!&|?~^@#\\]+$/;
const NUM_RE = /^-?(?:0[xob][\da-f_]+|\d[\d._]*(?:e[+-]?\d+)?n?)$/i;
const LIT_RE = /^(?:true|false|null|undefined|NaN|Infinity|None|True|False)$/;
const COMMENT_RE = /^(?:\/\/|\/\*|\*\/|\*\s|--\s|#\s|<!--)/;
const QUOTE_RE = /^["'`]/;
const PASCAL_RE = /^[A-Z][A-Za-z0-9_$]*$/;

function parseColorRgb(raw: string): [number, number, number] | null {
  const s = raw.trim();
  const hm = HEX_RE.exec(s);
  if (hm) {
    const h = hm[1]!;
    if (h.length === 3) return [parseInt(h[0]! + h[0]!, 16), parseInt(h[1]! + h[1]!, 16), parseInt(h[2]! + h[2]!, 16)];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rm = RGB_RE.exec(s);
  if (rm) return [Number(rm[1]), Number(rm[2]), Number(rm[3])];
  return null;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), d = max - min;
  const l = (max + min) * 0.5;
  if (d < 1e-5) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === rn ? ((gn - bn) / d + (gn < bn ? 6 : 0)) : max === gn ? ((bn - rn) / d + 2) : ((rn - gn) / d + 4);
  return [h * 60, s, l];
}

export function classifyShikiSpan(color: string, text: string, italic = false): ShikiSyntaxRole | null {
  const t = text.trim();
  if (!t) return null;
  if (QUOTE_RE.test(t)) return 'string';
  if (NUM_RE.test(t)) return 'number';
  const rgb = parseColorRgb(color);
  if (!rgb) return !PUNCT_RE.test(t) && COMMENT_RE.test(t) ? 'comment' : null;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  if (!PUNCT_RE.test(t) && COMMENT_RE.test(t) && (s < 0.35 || italic)) return 'comment';
  if (s < 0.14) {
    if (italic || (l >= 0.32 && l <= 0.68 && !PUNCT_RE.test(t))) return 'comment';
    if (PUNCT_RE.test(t)) return 'punct';
    return null;
  }
  if (PUNCT_RE.test(t)) return 'punct';
  if (h >= 85 && h < 165) return 'string';
  if (h >= 165 && h < 198) return 'type';
  if (h >= 198 && h < 258) return PASCAL_RE.test(t) ? 'type' : 'fn';
  if (h >= 258 && h < 328) return 'keyword';
  if (h >= 22 && h < 85) return LIT_RE.test(t) ? 'number' : PASCAL_RE.test(t) ? 'type' : 'fn';
  return PASCAL_RE.test(t) ? 'type' : 'property';
}

function readSpanColor(sp: HTMLElement, isDark: boolean): string {
  const getProp = sp.style?.getPropertyValue?.bind(sp.style);
  const themed = (getProp ? ((isDark ? getProp('--shiki-dark') : getProp('--shiki-light')) || '') : '').trim();
  if (themed) return themed;
  const direct = sp.style?.color;
  if (direct) return direct;
  return (getProp ? (getProp('--shiki-dark') || getProp('--shiki-light') || '') : '').trim();
}

function readSpanItalic(sp: HTMLElement, isDark: boolean): boolean {
  const getProp = sp.style?.getPropertyValue?.bind(sp.style);
  const themed = (getProp ? ((isDark ? getProp('--shiki-dark-font-style') : getProp('--shiki-light-font-style')) || '') : '').trim();
  return (themed || sp.style?.fontStyle || '') === 'italic';
}

const SHIKI_BLOCK_SEL = 'pre.shiki, pre[class*="shiki"], .shiki';

function scanBlock(block: Element, isDark: boolean): void {
  if (isOasisInternalNode(block)) return;
  const spans = block.querySelectorAll('span[style*="color"], span[style*="--shiki"]');
  for (let j = 0; j < spans.length; j++) {
    const sp = spans[j] as HTMLElement;
    const color = readSpanColor(sp, isDark);
    const italic = readSpanItalic(sp, isDark);
    const txt = sp.textContent || '';
    const key = `${color}|${italic ? 'i' : ''}|${txt}`;
    if (sp.getAttribute(SYN_KEY_ATTR) === key) continue;
    sp.setAttribute(SYN_KEY_ATTR, key);
    if (!color) { sp.removeAttribute(SYN_ATTR); continue; }
    const role = classifyShikiSpan(color, txt, italic);
    if (role) sp.setAttribute(SYN_ATTR, role);
    else sp.removeAttribute(SYN_ATTR);
  }
}

function scanContainer(root: ParentNode, isDark = true): void {
  if (typeof (root as Element).matches === 'function' && (root as Element).matches(SHIKI_BLOCK_SEL)) {
    scanBlock(root as Element, isDark);
    return;
  }
  const blocks = root.querySelectorAll(SHIKI_BLOCK_SEL);
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block) scanBlock(block, isDark);
  }
}

interface ShikiState {
  root: Element;
  artRoot: Element | null;
  isDark: boolean;
  mo: MutationObserver | null;
  timer: ReturnType<typeof setTimeout> | null;
  dirtyBlocks: Set<Element>;
  dirtyContainers: Set<Element>;
}

const shikiByDoc = new WeakMap<Document, ShikiState>();

export function clearShikiHarmonizer(doc: Document): void {
  const st = shikiByDoc.get(doc);
  if (st) {
    if (st.timer !== null) clearTimeout(st.timer);
    st.mo?.disconnect();
    shikiByDoc.delete(doc);
  }
  const tagged = doc.querySelectorAll(`[${SYN_ATTR}],[${SYN_KEY_ATTR}]`);
  for (let i = 0; i < tagged.length; i++) {
    tagged[i]!.removeAttribute(SYN_ATTR);
    tagged[i]!.removeAttribute(SYN_KEY_ATTR);
  }
}

export function syncShikiHarmonizer(doc: Document, enabled: boolean, rootEl?: Element | null): void {
  if (!enabled) {
    if (shikiByDoc.has(doc)) clearShikiHarmonizer(doc);
    return;
  }
  const target = rootEl ?? doc.querySelector('[data-testid="conversation-view"]') ?? doc.body;
  if (!target) return;
  const artRaw = doc.querySelector('[data-testid="artifact-view"]');
  const artRoot = artRaw && artRaw !== target && !target.contains(artRaw) ? artRaw : null;
  const schemeIsDark = doc.documentElement?.getAttribute?.('data-oasis-scheme') !== 'light';
  const prev = shikiByDoc.get(doc);
  if (prev && prev.root === target && prev.artRoot === artRoot && prev.isDark === schemeIsDark) return;
  const scanAll = (main: Element) => {
    const isDark = doc.documentElement?.getAttribute?.('data-oasis-scheme') !== 'light';
    scanContainer(main, isDark);
    if (artRoot) scanContainer(artRoot, isDark);
  };
  scanAll(target);
  if (prev && prev.root === target && prev.artRoot === artRoot) { prev.isDark = schemeIsDark; return; }
  if (typeof MutationObserver !== 'function') return;
  if (prev) {
    if (prev.timer !== null) clearTimeout(prev.timer);
    prev.mo?.disconnect();
  }
  const st: ShikiState = { root: target, artRoot, isDark: schemeIsDark, mo: null, timer: null, dirtyBlocks: new Set(), dirtyContainers: new Set() };
  const collectShikiTarget = (node: Node | null, allowDescendantScan: boolean): boolean => {
    if (!node || isOasisInternalNode(node)) return false;
    const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
    if (!el || isOasisInternalNode(el)) return false;
    const hit = typeof el.closest === 'function' ? el.closest(SHIKI_BLOCK_SEL) : null;
    if (hit) { st.dirtyBlocks.add(hit); return true; }
    if (allowDescendantScan && node.nodeType === 1 && typeof el.querySelector === 'function' && el.querySelector(SHIKI_BLOCK_SEL)) {
      st.dirtyContainers.add(el);
      return true;
    }
    return false;
  };
  st.mo = new MutationObserver((records) => {
    let found = false;
    for (let i = 0; i < records.length; i++) {
      const r = records[i]!;
      if (collectShikiTarget(r.target, false)) found = true;
      for (let j = 0; j < r.addedNodes.length; j++) if (collectShikiTarget(r.addedNodes[j]!, true)) found = true;
    }
    if (!found || st.timer !== null) return;
    st.timer = setTimeout(() => {
      st.timer = null;
      const isDark = doc.documentElement?.getAttribute?.('data-oasis-scheme') !== 'light';
      st.isDark = isDark;
      if (st.root.isConnected || st.artRoot?.isConnected) {
        for (const b of st.dirtyBlocks) if (b.isConnected) scanBlock(b, isDark);
        for (const c of st.dirtyContainers) if (c.isConnected) scanContainer(c, isDark);
      }
      st.dirtyBlocks.clear();
      st.dirtyContainers.clear();
    }, 48);
  });
  const baseOpts: MutationObserverInit = { childList: true, subtree: true, characterData: true };
  const richOpts: MutationObserverInit = { ...baseOpts, attributes: true, attributeFilter: ['class', 'style'] };
  st.mo.observe(target, target === doc.body ? baseOpts : richOpts);
  if (artRoot) st.mo.observe(artRoot, richOpts);
  shikiByDoc.set(doc, st);
}
