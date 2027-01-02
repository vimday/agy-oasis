import type { ThemeMode } from './types.js';

const OASIS_STYLE_ATTR = 'data-oasis-theme-style';
const OASIS_FONT_STYLE_ATTR = 'data-oasis-fonts';
const OASIS_FONT_STYLE_SELECTOR = `style[${OASIS_FONT_STYLE_ATTR}="1"]`;

function splitFontFaceCss(css: string): { fontCss: string; bodyCss: string } {
  if (!/@font-face\b/i.test(css)) return { fontCss: '', bodyCss: css };
  const fontBlocks: string[] = [];
  let bodyCss = '';
  let i = 0;
  const n = css.length;
  const skipQuotedOrComment = (pos: number): number => {
    const ch = css[pos];
    if (ch === '/' && css[pos + 1] === '*') {
      const end = css.indexOf('*/', pos + 2);
      return end < 0 ? n : end + 2;
    }
    if (ch === '"' || ch === "'") {
      let p = pos + 1;
      while (p < n) {
        if (css[p] === '\\') { p += 2; continue; }
        if (css[p] === ch) return p + 1;
        p++;
      }
      return n;
    }
    return pos + 1;
  };
  let outerDepth = 0;
  while (i < n) {
    if ((css[i] === '/' && css[i + 1] === '*') || css[i] === '"' || css[i] === "'") {
      const next = skipQuotedOrComment(i);
      bodyCss += css.slice(i, next);
      i = next;
      continue;
    }
    if (outerDepth === 0 && css[i] === '@' && css.slice(i, i + 10).toLowerCase() === '@font-face') {
      let p = i + 10;
      while (p < n) {
        if (/\s/.test(css[p]!)) { p++; continue; }
        if (css[p] === '/' && css[p + 1] === '*') { p = skipQuotedOrComment(p); continue; }
        break;
      }
      if (css[p] === '{') {
        p++;
        let depth = 1;
        while (p < n && depth > 0) {
          const ch = css[p];
          if ((ch === '/' && css[p + 1] === '*') || ch === '"' || ch === "'") { p = skipQuotedOrComment(p); continue; }
          if (ch === '{') depth++;
          else if (ch === '}') depth--;
          p++;
        }
        if (depth === 0) {
          fontBlocks.push(css.slice(i, p).trim());
          i = p;
          while (i < n && (css[i] === '\r' || css[i] === '\n')) i++;
          continue;
        }
        bodyCss += css.slice(i);
        break;
      }
    }
    if (css[i] === '{') outerDepth++;
    else if (css[i] === '}' && outerDepth > 0) outerDepth--;
    bodyCss += css[i++];
  }
  return { fontCss: fontBlocks.join('\n'), bodyCss };
}

function syncFontFaceStyle(doc: Document, fontCss: string, excludeEl: HTMLStyleElement | null): boolean {
  if (!fontCss || typeof doc.createElement !== 'function') return false;
  const head = doc.head ?? doc.documentElement;
  let fontEl = typeof doc.querySelector === 'function' ? (doc.querySelector(OASIS_FONT_STYLE_SELECTOR) as HTMLStyleElement | null) : null;
  if (fontEl === excludeEl) fontEl = null;
  if (!fontEl) {
    const created = doc.createElement('style');
    if (created === excludeEl) return false;
    fontEl = created;
    fontEl.setAttribute(OASIS_FONT_STYLE_ATTR, '1');
    head.appendChild(fontEl);
  } else if (fontEl.isConnected === false) {
    head.appendChild(fontEl);
  }
  if (fontEl.textContent !== fontCss) fontEl.textContent = fontCss;
  return true;
}

export interface ThemeMountOptions {
  themeId?: string;
  scheme?: ThemeMode;
  deepCards?: boolean;
  compactLayout?: boolean;
}

export interface AppliedThemeHandle {
  update(css: string, opts?: ThemeMountOptions): void;
  isAlive?(): boolean;
  dispose(): void;
}

export function hashCss(css: string): string {
  let h1 = 0xdeadbeef ^ css.length;
  let h2 = 0x41c6ce57 ^ css.length;
  for (let i = 0; i < css.length; i++) {
    const ch = css.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

const OASIS_STYLE_SELECTOR = `style[${OASIS_STYLE_ATTR}="1"]`;
const OASIS_ALWAYS_CLEAR_ATTRS = [
  'data-oasis-theme',
  'data-oasis-preview',
  'data-oasis-cards',
  'data-oasis-compact',
  'data-oasis-ring',
] as const;

/**
 * Unconditionally removes all Oasis theme `<style>` tags and host theme attributes
 * from the document root. Only removes `data-oasis-scheme` when `data-oasis-theme` was
 * actively present, preserving host polarity markers maintained in native-follow mode.
 */
export function clearThemeFromDocument(doc?: Document | null): void {
  const d = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!d) return;
  if (typeof d.querySelectorAll === 'function') {
    const styles = d.querySelectorAll(OASIS_STYLE_SELECTOR);
    for (let i = 0; i < styles.length; i++) {
      const el = styles[i];
      if (el?.parentNode) el.parentNode.removeChild(el);
    }
    const previewStyle = typeof d.getElementById === 'function' ? d.getElementById('oasis-cp-live-preview') : null;
    if (previewStyle?.parentNode) previewStyle.parentNode.removeChild(previewStyle);
    const flatTagged = d.querySelectorAll('[data-oasis-flat-shell],[data-oasis-flat-bg],[data-oasis-flat-rim],[data-oasis-scroll-feather],[data-oasis-at-top],[data-oasis-at-bottom]');
    for (let i = 0; i < flatTagged.length; i++) {
      const el = flatTagged[i];
      if (!el || typeof el.removeAttribute !== 'function') continue;
      el.removeAttribute('data-oasis-flat-shell');
      el.removeAttribute('data-oasis-flat-bg');
      el.removeAttribute('data-oasis-flat-rim');
      el.removeAttribute('data-oasis-scroll-feather');
      el.removeAttribute('data-oasis-at-top');
      el.removeAttribute('data-oasis-at-bottom');
    }
  } else if (typeof d.querySelector === 'function') {
    const el = d.querySelector(OASIS_STYLE_SELECTOR);
    if (el?.parentNode) el.parentNode.removeChild(el);
  }
  const html = d.documentElement;
  if (html && typeof html.removeAttribute === 'function') {
    const hadTheme =
      typeof html.hasAttribute === 'function'
        ? html.hasAttribute('data-oasis-theme')
        : typeof html.getAttribute === 'function'
          ? html.getAttribute('data-oasis-theme') !== null
          : false;
    for (const attr of OASIS_ALWAYS_CLEAR_ATTRS) {
      html.removeAttribute(attr);
    }
    if (hadTheme) {
      html.removeAttribute('data-oasis-scheme');
    }
  }
  if (typeof d.querySelector === 'function' && !d.querySelector(OASIS_TYPO_STYLE_SELECTOR)) {
    const fEl = d.querySelector(OASIS_FONT_STYLE_SELECTOR);
    if (fEl?.parentNode) fEl.parentNode.removeChild(fEl);
  }
}

export function applyThemeToDocument(
  doc: Document,
  css: string,
  opts: ThemeMountOptions = {}
): AppliedThemeHandle {
  const html = doc.documentElement;
  const head = doc.head ?? html;
  let styleEl = doc.querySelector(OASIS_STYLE_SELECTOR) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.setAttribute(OASIS_STYLE_ATTR, '1');
    head.appendChild(styleEl);
  }

  const setAttr = (k: string, v: string): void => {
    if (typeof html.getAttribute !== 'function' || html.getAttribute(k) !== v) html.setAttribute(k, v);
  };
  const delAttr = (k: string): void => {
    if (typeof html.getAttribute !== 'function' || html.getAttribute(k) !== null) html.removeAttribute(k);
  };
  const syncAttrs = (nextOpts: ThemeMountOptions): void => {
    setAttr('data-oasis-theme', nextOpts.themeId || 'active');
    if (nextOpts.scheme) setAttr('data-oasis-scheme', nextOpts.scheme);
    else delAttr('data-oasis-scheme');
    if (nextOpts.deepCards !== false) setAttr('data-oasis-cards', '1');
    else delAttr('data-oasis-cards');
    if (nextOpts.compactLayout) setAttr('data-oasis-compact', '1');
    else delAttr('data-oasis-compact');
  };

  let mountedThemeId = opts.themeId || 'active';
  const applySplit = (nextCss: string, nextOpts: ThemeMountOptions): void => {
    mountedThemeId = nextOpts.themeId || 'active';
    const { fontCss, bodyCss } = splitFontFaceCss(nextCss);
    const hoisted = fontCss ? syncFontFaceStyle(doc, fontCss, styleEl) : false;
    if (!fontCss && typeof doc.querySelector === 'function' && !doc.querySelector(OASIS_TYPO_STYLE_SELECTOR)) {
      const stale = doc.querySelector(OASIS_FONT_STYLE_SELECTOR);
      if (stale && stale !== styleEl && stale.parentNode) stale.parentNode.removeChild(stale);
    }
    const effectiveCss = hoisted ? bodyCss : nextCss;
    if (styleEl && styleEl.textContent !== effectiveCss) styleEl.textContent = effectiveCss;
    syncAttrs(nextOpts);
  };

  applySplit(css, opts);

  return {
    isAlive(): boolean {
      if (typeof html.getAttribute === 'function' && html.getAttribute('data-oasis-preview') === '1') {
        return Boolean(styleEl && styleEl.isConnected !== false);
      }
      const hasAttr = typeof html.getAttribute === 'function'
        ? html.getAttribute('data-oasis-theme') === mountedThemeId
        : (typeof html.hasAttribute !== 'function' || html.hasAttribute('data-oasis-theme'));
      return Boolean(styleEl && styleEl.isConnected !== false) && hasAttr;
    },
    update(nextCss: string, nextOpts: ThemeMountOptions = opts): void {
      if (!styleEl) return;
      if (styleEl.isConnected === false) (doc.head ?? html).appendChild(styleEl);
      applySplit(nextCss, nextOpts);
    },
    dispose(): void {
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
      styleEl = null;
      clearThemeFromDocument(doc);
    }
  };
}

const OASIS_TYPO_STYLE_ATTR = 'data-oasis-typography-style';
const OASIS_TYPO_STYLE_SELECTOR = `style[${OASIS_TYPO_STYLE_ATTR}="1"]`;

export function clearTypographyFromDocument(doc?: Document | null): void {
  const d = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!d) return;
  const styles = typeof d.querySelectorAll === 'function'
    ? d.querySelectorAll(OASIS_TYPO_STYLE_SELECTOR)
    : (typeof d.querySelector === 'function' ? [d.querySelector(OASIS_TYPO_STYLE_SELECTOR)].filter(Boolean) : []);
  for (let i = 0; i < styles.length; i++) {
    const el = styles[i];
    if (el?.parentNode) el.parentNode.removeChild(el);
  }
  d.documentElement?.removeAttribute?.('data-oasis-typography');
  if (typeof d.querySelector === 'function' && !d.querySelector(OASIS_STYLE_SELECTOR)) {
    const fEl = d.querySelector(OASIS_FONT_STYLE_SELECTOR);
    if (fEl?.parentNode) fEl.parentNode.removeChild(fEl);
  }
}

export interface AppliedTypographyHandle {
  update(next: string): void;
  isAlive?(): boolean;
  dispose(): void;
}

export function applyTypographyToDocument(doc: Document, css: string): AppliedTypographyHandle {
  const html = doc.documentElement;
  const head = doc.head ?? html;
  let styleEl = doc.querySelector(OASIS_TYPO_STYLE_SELECTOR) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.setAttribute(OASIS_TYPO_STYLE_ATTR, '1');
    head.appendChild(styleEl);
  }
  const writeTypo = (next: string): void => {
    const { fontCss, bodyCss } = splitFontFaceCss(next);
    const hoisted = fontCss ? syncFontFaceStyle(doc, fontCss, styleEl) : false;
    if (!fontCss && typeof doc.querySelector === 'function' && !doc.querySelector(OASIS_STYLE_SELECTOR)) {
      const stale = doc.querySelector(OASIS_FONT_STYLE_SELECTOR);
      if (stale && stale !== styleEl && stale.parentNode) stale.parentNode.removeChild(stale);
    }
    const effective = hoisted ? bodyCss : next;
    if (styleEl && styleEl.textContent !== effective) styleEl.textContent = effective;
  };
  writeTypo(css);
  if (typeof html.getAttribute !== 'function' || html.getAttribute('data-oasis-typography') !== '1') {
    html.setAttribute('data-oasis-typography', '1');
  }
  return {
    isAlive(): boolean {
      return Boolean(styleEl && styleEl.isConnected !== false)
        && (typeof html.hasAttribute !== 'function' || html.hasAttribute('data-oasis-typography'));
    },
    update(next: string): void {
      if (!styleEl) return;
      if (styleEl.isConnected === false) (doc.head ?? html).appendChild(styleEl);
      writeTypo(next);
      if (typeof html.getAttribute !== 'function' || html.getAttribute('data-oasis-typography') !== '1') {
        html.setAttribute('data-oasis-typography', '1');
      }
    },
    dispose(): void {
      if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      styleEl = null;
      clearTypographyFromDocument(doc);
    },
  };
}

export function syncStandaloneTypography(
  doc: Document,
  active: boolean,
  css: string,
  prev: { handle: AppliedTypographyHandle | null; hash: string },
): { handle: AppliedTypographyHandle | null; hash: string } {
  if (!active || !css) {
    if (prev.handle) prev.handle.dispose();
    else if (prev.hash) clearTypographyFromDocument(doc);
    return { handle: null, hash: '' };
  }
  const h = hashCss(css);
  const alive = !prev.handle?.isAlive || prev.handle.isAlive();
  if (prev.handle && prev.hash === h && alive) return prev;
  if (prev.handle) {
    prev.handle.update(css);
    return { handle: prev.handle, hash: h };
  }
  return { handle: applyTypographyToDocument(doc, css), hash: h };
}
