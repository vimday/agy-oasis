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
  const direct = sp.style?.color;
  if (direct) return direct;
  const getProp = sp.style?.getPropertyValue?.bind(sp.style);
  if (!getProp) return '';
  return (isDark ? getProp('--shiki-dark') : getProp('--shiki-light')) || getProp('--shiki-dark') || getProp('--shiki-light') || '';
}

function scanContainer(root: ParentNode, isDark = true): void {
  const blocks = root.querySelectorAll('pre.shiki, pre[class*="shiki"], .shiki');
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block || isOasisInternalNode(block)) continue;
    const spans = block.querySelectorAll('span[style*="color"], span[style*="--shiki"]');
    for (let j = 0; j < spans.length; j++) {
      const sp = spans[j] as HTMLElement;
      const color = readSpanColor(sp, isDark);
      const txt = sp.textContent || '';
      const key = `${color}|${txt}`;
      if (sp.getAttribute(SYN_KEY_ATTR) === key) continue;
      sp.setAttribute(SYN_KEY_ATTR, key);
      if (!color) { sp.removeAttribute(SYN_ATTR); continue; }
      const role = classifyShikiSpan(color, txt, sp.style?.fontStyle === 'italic');
      if (role) sp.setAttribute(SYN_ATTR, role);
      else sp.removeAttribute(SYN_ATTR);
    }
  }
}

interface ShikiState {
  root: Element;
  mo: MutationObserver | null;
  timer: ReturnType<typeof setTimeout> | null;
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
  const scanAll = (main: Element) => {
    const isDark = doc.documentElement?.getAttribute?.('data-oasis-scheme') !== 'light';
    scanContainer(main, isDark);
    const art = doc.querySelector('[data-testid="artifact-view"]');
    if (art && art !== main && !main.contains(art)) scanContainer(art, isDark);
  };
  scanAll(target);
  const prev = shikiByDoc.get(doc);
  if (typeof MutationObserver !== 'function' || prev?.root === target) return;
  if (prev) {
    if (prev.timer !== null) clearTimeout(prev.timer);
    prev.mo?.disconnect();
  }
  const st: ShikiState = { root: target, mo: null, timer: null };
  st.mo = new MutationObserver((records) => {
    if (st.timer !== null || !records.some((r) => !isOasisInternalNode(r.target))) return;
    st.timer = setTimeout(() => {
      st.timer = null;
      if (st.root.isConnected) scanAll(st.root);
    }, 48);
  });
  st.mo.observe(target, { childList: true, subtree: true, characterData: true });
  shikiByDoc.set(doc, st);
}
