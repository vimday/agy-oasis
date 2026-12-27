import type { ThemeMode } from './types.js';

const OASIS_STYLE_ATTR = 'data-oasis-theme-style';

export interface ThemeMountOptions {
  themeId?: string;
  scheme?: ThemeMode;
  deepCards?: boolean;
  compactLayout?: boolean;
}

export interface AppliedThemeHandle {
  update(css: string, opts?: ThemeMountOptions): void;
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
  'data-oasis-cards',
  'data-oasis-compact'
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

  const syncAttrs = (nextOpts: ThemeMountOptions): void => {
    html.setAttribute('data-oasis-theme', nextOpts.themeId || 'active');
    if (nextOpts.scheme) html.setAttribute('data-oasis-scheme', nextOpts.scheme);
    else html.removeAttribute('data-oasis-scheme');
    if (nextOpts.deepCards !== false) html.setAttribute('data-oasis-cards', '1');
    else html.removeAttribute('data-oasis-cards');
    if (nextOpts.compactLayout) html.setAttribute('data-oasis-compact', '1');
    else html.removeAttribute('data-oasis-compact');
  };

  syncAttrs(opts);
  styleEl.textContent = css;

  return {
    update(nextCss: string, nextOpts: ThemeMountOptions = opts): void {
      if (!styleEl) return;
      syncAttrs(nextOpts);
      styleEl.textContent = nextCss;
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
}

export interface AppliedTypographyHandle {
  update(next: string): void;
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
  html.setAttribute('data-oasis-typography', '1');
  styleEl.textContent = css;
  return {
    update(next: string): void {
      if (!styleEl) return;
      html.setAttribute('data-oasis-typography', '1');
      styleEl.textContent = next;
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
  if (prev.handle && prev.hash === h) return prev;
  if (prev.handle) {
    prev.handle.update(css);
    return { handle: prev.handle, hash: h };
  }
  return { handle: applyTypographyToDocument(doc, css), hash: h };
}
