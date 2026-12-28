import { isOasisInternalNode } from '../anchor-registry.js';

export type ShikiSyntaxRole = 'comment' | 'keyword' | 'string' | 'number' | 'fn' | 'type' | 'property' | 'punct';

const SYN_ATTR = 'data-oasis-syn';
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB_RE = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i;
const PUNCT_RE = /^[()[\]{}.,;:+\-*/=<>!&|?~^@#\\]+$/;
const NUM_RE = /^-?(?:0[xob][\da-f_]+|\d[\d._]*(?:e[+-]?\d+)?n?)$/i;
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
  if (COMMENT_RE.test(t)) return 'comment';
  if (QUOTE_RE.test(t)) return 'string';
  if (NUM_RE.test(t)) return 'number';
  const rgb = parseColorRgb(color);
  if (!rgb) return null;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  if (s < 0.14) {
    if (italic || (l >= 0.32 && l <= 0.68)) return 'comment';
    if (PUNCT_RE.test(t)) return 'punct';
    return null;
  }
  if (PUNCT_RE.test(t)) return 'punct';
  if (h >= 85 && h < 165) return 'string';
  if (h >= 165 && h < 198) return 'type';
  if (h >= 198 && h < 258) return PASCAL_RE.test(t) ? 'type' : 'fn';
  if (h >= 258 && h < 328) return 'keyword';
  if (h >= 22 && h < 85) return PASCAL_RE.test(t) ? 'type' : 'number';
  return PASCAL_RE.test(t) ? 'type' : 'property';
}

function scanContainer(root: ParentNode): void {
  const blocks = root.querySelectorAll('pre.shiki, pre[class*="shiki"], .shiki');
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block || isOasisInternalNode(block)) continue;
    const spans = block.querySelectorAll('span[style*="color"]');
    for (let j = 0; j < spans.length; j++) {
      const sp = spans[j] as HTMLElement;
      if (sp.hasAttribute(SYN_ATTR)) continue;
      const color = sp.style?.color || '';
      if (!color) continue;
      const role = classifyShikiSpan(color, sp.textContent || '', sp.style?.fontStyle === 'italic');
      if (role) sp.setAttribute(SYN_ATTR, role);
    }
  }
}

let shikiMO: MutationObserver | null = null;
let shikiRoot: Element | null = null;
let shikiTimer: ReturnType<typeof setTimeout> | null = null;

export function clearShikiHarmonizer(doc: Document): void {
  if (shikiTimer !== null) { clearTimeout(shikiTimer); shikiTimer = null; }
  shikiMO?.disconnect(); shikiMO = null; shikiRoot = null;
  const tagged = doc.querySelectorAll(`[${SYN_ATTR}]`);
  for (let i = 0; i < tagged.length; i++) tagged[i].removeAttribute(SYN_ATTR);
}

export function syncShikiHarmonizer(doc: Document, enabled: boolean, rootEl?: Element | null): void {
  if (!enabled) {
    if (shikiMO || shikiRoot) clearShikiHarmonizer(doc);
    return;
  }
  const target = rootEl ?? doc.querySelector('[data-testid="conversation-view"]') ?? doc.body;
  if (!target) return;
  scanContainer(target);
  if (typeof MutationObserver !== 'function' || shikiRoot === target) return;
  shikiMO?.disconnect();
  shikiRoot = target;
  shikiMO = new MutationObserver((records) => {
    if (shikiTimer !== null || !records.some((r) => !isOasisInternalNode(r.target))) return;
    shikiTimer = setTimeout(() => {
      shikiTimer = null;
      if (shikiRoot?.isConnected) scanContainer(shikiRoot);
    }, 48);
  });
  shikiMO.observe(target, { childList: true, subtree: true });
}
