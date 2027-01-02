const A_SHELL = 'data-oasis-flat-shell', A_BG = 'data-oasis-flat-bg', A_RIM = 'data-oasis-flat-rim';
const A_FEATHER = 'data-oasis-scroll-feather', A_AT_TOP = 'data-oasis-at-top', A_AT_BOT = 'data-oasis-at-bottom';
const A_STAGE_VP = 'data-oasis-stage-vp', A_STAGE_SPACER = 'data-oasis-stage-spacer', STAGE_RESERVE_STYLE = 'style[data-oasis-stage-reserve="1"]';
interface FeatherHandle { cleanup: () => void; ro: ResizeObserver | null; child: Element | null; }
const featherCleanupByEl = new WeakMap<Element, FeatherHandle>();
const stageReserveByDoc = new WeakMap<Document, { vp: Element | null; spacer: Element | null; styleEl: Element | null; px: number; scrollPad: number; rev: boolean; vpBottom: number; rowBlocked: boolean }>();
const ATTRS = [A_SHELL, A_BG, A_RIM] as const;
const TAGGED = `[${A_SHELL}],[${A_BG}],[${A_RIM}]`;
const MSG_SEL = '[data-testid="planner-response-text"],[data-testid="user-message-bubble"],[data-testid="agent-response"]';
const BLOCK_RESERVE_SEL = '[data-testid="agent-input-box"],[data-testid="conversation-header"],[data-oasis-root]:not([data-oasis-turn-bar])', BLOCK_FEATHER_SEL = `${BLOCK_RESERVE_SEL},[data-has-browser-hole="true"],.browser-hole-ancestor,iframe,webview`;
const tid = (names: readonly string[]) => names.map((n) => `[data-testid="${n}"]`).join(',');
const PANE_SEL = `${tid(['conversation-view', 'side-panel-body', 'aux-pane', 'overview-panel'])},.agy-sheet,.agy-inset-shell,main`;
const SKIP_SEL = [
  '[data-oasis-root]', 'dialog', '[data-radix-popper-content-wrapper]', '[data-floating-ui-portal]', '[popover]', '[data-lexical-typeahead-menu]',
  '.agy-toast', '.agy-overlay', '.agy-fastpick', '.surface-composer-card', '.agy-user-bubble',
  ...['menu', 'listbox', 'dialog', 'alertdialog', 'tooltip'].map((r) => `[role="${r}"]`),
  tid(['fastpick', 'slash-command-menu', 'model-selector-menu', 'permissions-menu', 'context-menu-popup', 'side-question-panel', 'agent-input-box', 'user-message-bubble', 'step-plan', 'artifact-card', 'queued-messages-card', 'interaction-takeover-card']),
].join(',');
const CTRL_SEL = 'input,textarea,button,a,[contenteditable],iframe,webview,[data-has-browser-hole="true"]';
const SEMANTIC_SKIP = new Set(['HEADER', 'ASIDE', 'NAV', 'MAIN', 'FOOTER', 'FORM']);
const CORNERS = ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'] as const;
const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;

const SEAM_CONTENT_SKIP_SEL = `${tid(['planner-response-text', 'agent-response'])},.markdown-body,.prose,blockquote,pre,table`;
const isSkipped = (el: Element | null, doc: Document): boolean =>
  !el || el === doc.documentElement || el === doc.body || (typeof el.closest === 'function' && Boolean(el.closest(SKIP_SEL)));
const isSeamSkipped = (el: Element | null, doc: Document): boolean =>
  isSkipped(el, doc)
  || (typeof el?.closest === 'function' && Boolean(el.closest(SEAM_CONTENT_SKIP_SEL)))
  || (typeof el?.parentElement?.closest === 'function' && Boolean(el.parentElement.closest('[data-testid="artifact-view"]')));

function isTransparent(c: string | undefined): boolean {
  if (!c) return true;
  const s = c.trim().toLowerCase();
  return s === 'transparent' || s === 'rgba(0, 0, 0, 0)' || /[,/]\s*0(?:\.0+)?%?\s*\)$/.test(s);
}

function hasBoxRim(cs: CSSStyleDeclaration): boolean {
  const m = cs as unknown as Record<string, string | undefined>;
  if (CORNERS.some((k) => (Number.parseFloat(m[`border${k}Radius`] || '') || 0) > 0)) return true;
  for (const s of SIDES) {
    const st = m[`border${s}Style`];
    if ((Number.parseFloat(m[`border${s}Width`] || '') || 0) > 0 && st && st !== 'none' && st !== 'hidden' && !isTransparent(m[`border${s}Color`])) return true;
  }
  if (cs.borderImageSource && cs.borderImageSource !== 'none') return true;
  if (cs.boxShadow && cs.boxShadow !== 'none') return true;
  if (cs.outlineStyle && cs.outlineStyle !== 'none' && (Number.parseFloat(cs.outlineWidth) || 0) > 0 && !isTransparent(cs.outlineColor)) return true;
  return Boolean(cs.filter && cs.filter.includes('drop-shadow'));
}

const OASIS_GRAIN_LEAD_RE = /^url\(["']?data:image\/svg\+xml,[^)"']*oasis-grain[^)"']*["']?\)(?:\s*,\s*)?/i;
const OASIS_WASH_LEAD_RE = /^radial-gradient\((?:ellipse\s+)?(?:75%\s+180px\s+at\s+50%\s+-40px|68%\s+220px\s+at\s+26%\s+-30px)/i;
const NON_OASIS_BG_RE = /\b(?:linear|conic|repeating-linear|repeating-conic)-gradient\(|url\((?!["']?data:image\/svg\+xml,[^)"']*oasis-grain)/i;

const hasNonWashBg = (cs: CSSStyleDeclaration | null | undefined): boolean => {
  const bg = cs?.backgroundImage?.trim();
  if (!bg || bg === 'none') return false;
  if (NON_OASIS_BG_RE.test(bg)) return true;
  const hadGrain = OASIS_GRAIN_LEAD_RE.test(bg);
  const rest = hadGrain ? bg.replace(OASIS_GRAIN_LEAD_RE, '') : bg;
  if (!rest) return !hadGrain;
  return !OASIS_WASH_LEAD_RE.test(rest);
};

function hasPseudoRim(el: Element, getCS: (e: Element, p?: string | null) => CSSStyleDeclaration): boolean {
  for (const p of ['::before', '::after']) {
    let ps: CSSStyleDeclaration | null = null;
    try { ps = getCS(el, p); } catch { ps = null; }
    if (!ps || !ps.content || ps.content === 'none' || ps.content === 'normal') continue;
    if (hasBoxRim(ps) || hasNonWashBg(ps) || !isTransparent(ps.backgroundColor)) return true;
  }
  return false;
}

function isDecorOverlay(el: Element, cs: CSSStyleDeclaration): boolean {
  if (SEMANTIC_SKIP.has((el.tagName || '').toUpperCase())) return false;
  if ((el.textContent || '').trim().length > 0) return false;
  if (typeof el.querySelector === 'function' && el.querySelector(CTRL_SEL)) return false;
  return cs.pointerEvents === 'none' || cs.position === 'absolute' || cs.position === 'fixed';
}

const seamGeoByDoc = new WeakMap<Document, { sig: string; anchors: Set<Element> }>();
const featherElsByDoc = new WeakMap<Document, Set<Element>>();

function clearFeatherEl(el: Element | null | undefined, doc?: Document | null): void {
  if (!el) return;
  featherCleanupByEl.get(el)?.cleanup();
  featherCleanupByEl.delete(el);
  if (doc) featherElsByDoc.get(doc)?.delete(el);
  el.removeAttribute(A_FEATHER);
  el.removeAttribute(A_AT_TOP);
  el.removeAttribute(A_AT_BOT);
}

function bindFeatherEdges(el: Element, doc: Document): void {
  const syncEdges = () => {
    if (el.isConnected === false) { clearFeatherEl(el, doc); return; }
    const h = el as HTMLElement;
    const sh = Number(h.scrollHeight) || 0, ch = Number(h.clientHeight) || 0, st = Number(h.scrollTop) || 0;
    const isRev = el.ownerDocument?.defaultView?.getComputedStyle?.(el)?.flexDirection === 'column-reverse';
    const maxS = Math.max(0, sh - ch);
    const atTop = sh <= ch || (isRev ? maxS + st <= 4 : st <= 4), atBot = sh <= ch || (isRev ? st >= -4 : maxS - st <= 4);
    if (atTop) { if (el.getAttribute(A_AT_TOP) !== '1') el.setAttribute(A_AT_TOP, '1'); } else if (el.hasAttribute(A_AT_TOP)) el.removeAttribute(A_AT_TOP);
    if (atBot) { if (el.getAttribute(A_AT_BOT) !== '1') el.setAttribute(A_AT_BOT, '1'); } else if (el.hasAttribute(A_AT_BOT)) el.removeAttribute(A_AT_BOT);
  };
  syncEdges();
  let tracked = featherElsByDoc.get(doc);
  if (!tracked) { tracked = new Set(); featherElsByDoc.set(doc, tracked); }
  tracked.add(el);
  const existing = featherCleanupByEl.get(el);
  if (existing) {
    if (existing.ro && el.firstElementChild !== existing.child) {
      if (existing.child) try { existing.ro.unobserve(existing.child); } catch {}
      existing.child = el.firstElementChild;
      if (existing.child) existing.ro.observe(existing.child);
    }
    return;
  }
  if (typeof el.addEventListener !== 'function') return;
  let rafId = 0;
  const scheduleSync = () => {
    if (typeof requestAnimationFrame !== 'function') { syncEdges(); return; }
    if (rafId) return;
    rafId = requestAnimationFrame(() => { rafId = 0; syncEdges(); });
  };
  el.addEventListener('scroll', scheduleSync, { passive: true });
  let ro: ResizeObserver | null = null;
  let child: Element | null = el.firstElementChild;
  if (typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(scheduleSync);
    ro.observe(el);
    if (child) ro.observe(child);
  }
  const handle: FeatherHandle = {
    ro, child,
    cleanup: () => {
      if (rafId && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(rafId); rafId = 0; }
      el.removeEventListener('scroll', scheduleSync);
      ro?.disconnect();
    },
  };
  featherCleanupByEl.set(el, handle);
}

export function findConversationScrollViewports(doc: Document | null | undefined, win: Window | null | undefined, scope?: Element | null, allowEmbeddedFrames = false): Element[] {
  if (!doc?.body || typeof doc.querySelectorAll !== 'function') return [];
  const getCS = typeof win?.getComputedStyle === 'function' ? win.getComputedStyle.bind(win) : null, found = new Set<Element>();
  const blockSel = allowEmbeddedFrames ? BLOCK_RESERVE_SEL : BLOCK_FEATHER_SEL;
  for (const v of scope ? [scope] : Array.from(doc.querySelectorAll('[data-testid="conversation-view"],.agy-sheet'))) {
    if (isSkipped(v, doc)) continue;
    const msgs = typeof v.querySelectorAll === 'function' ? v.querySelectorAll(MSG_SEL) : null;
    const seed = (msgs && msgs.length > 0 ? msgs[msgs.length - 1] : null) ?? v.querySelector(MSG_SEL);
    let best: Element | null = null;
    for (let cur = seed?.parentElement ?? null, h = 0; cur && h < 20 && cur !== doc.body; h++, cur = cur.parentElement) {
      if (cur.querySelector(blockSel)) break;
      if (isSkipped(cur, doc)) { if (cur === v) break; continue; }
      const cr = typeof cur.getBoundingClientRect === 'function' ? cur.getBoundingClientRect() : null;
      if (cr && cr.width <= 0 && cr.height <= 0 && !((cur as HTMLElement).clientHeight > 0)) { if (cur === v) break; continue; }
      const ov = getCS?.(cur)?.overflowY || '';
      if (ov === 'auto' || ov === 'scroll' || ov === 'overlay') best = cur;
      if (cur === v) break;
    }
    if (best) found.add(best);
  }
  return Array.from(found);
}

export function clearStageBottomReserve(doc?: Document | null): void {
  if (!doc) return;
  const prev = stageReserveByDoc.get(doc);
  prev?.vp?.removeAttribute(A_STAGE_VP); prev?.spacer?.removeAttribute(A_STAGE_SPACER);
  stageReserveByDoc.delete(doc);
  if (typeof doc.querySelectorAll !== 'function') return;
  for (const n of Array.from(doc.querySelectorAll(`[${A_STAGE_VP}],[${A_STAGE_SPACER}]`))) { n.removeAttribute(A_STAGE_VP); n.removeAttribute(A_STAGE_SPACER); }
  for (const s of Array.from(doc.querySelectorAll(STAGE_RESERVE_STYLE))) s.parentNode?.removeChild(s);
}

export function hasActiveStageBottomReserve(doc?: Document | null): boolean {
  const prev = doc ? stageReserveByDoc.get(doc) : undefined;
  if (!prev?.vp || (prev.vp as { isConnected?: boolean }).isConnected === false || (prev.styleEl && (prev.styleEl as { isConnected?: boolean }).isConnected === false)) return false;
  if (prev.scrollPad <= 0) {
    if (prev.rowBlocked && prev.vp.children?.length === 1) return false;
    return Math.round(prev.vp.getBoundingClientRect?.().bottom ?? prev.vpBottom) === prev.vpBottom;
  }
  const vpAttr = prev.spacer !== prev.vp ? 'pad' : (prev.rev ? 'rev' : '1');
  return prev.vp.getAttribute(A_STAGE_VP) === vpAttr && (!prev.spacer || prev.spacer === prev.vp || prev.spacer.getAttribute(A_STAGE_SPACER) === (prev.rev ? 'rev' : '1'));
}
/** Reserves bottom scroll space via a flow spacer + scroll-padding-bottom so the floating stage never overlaps chat text. */
export function syncStageBottomReserve(
  doc: Document | null | undefined, win: Window | null | undefined, rawPx: number,
  topAnchorRect?: DOMRect | null, anchorEl?: Element | null,
): boolean {
  if (!doc?.body) return false;
  if (!Number.isFinite(rawPx) || rawPx <= 0) { if (stageReserveByDoc.has(doc)) clearStageBottomReserve(doc); return false; }
  if (topAnchorRect && (topAnchorRect.width <= 0 || topAnchorRect.height <= 0)) return false;
  const scope = anchorEl && typeof anchorEl.closest === 'function' ? anchorEl.closest('[data-testid="conversation-view"],.agy-sheet') : null;
  const vp = scope ? (findConversationScrollViewports(doc, win, scope, true)[0] ?? null) : (findConversationScrollViewports(doc, win, null, true)[0] ?? null);
  if (!vp) { if (stageReserveByDoc.has(doc)) clearStageBottomReserve(doc); return false; }
  const vpRect = typeof vp.getBoundingClientRect === 'function' ? vp.getBoundingClientRect() : null;
  const rawGap = topAnchorRect && vpRect && vpRect.height > 0 ? Math.round(topAnchorRect.top - vpRect.bottom) : 0;
  const signedGap = vpRect && vpRect.height > 0 ? Math.max(-Math.round(vpRect.height * 0.5), rawGap) : Math.max(0, rawGap);
  const cs = typeof win?.getComputedStyle === 'function' ? win.getComputedStyle(vp) : null;
  const singleKid = vp.children?.length === 1 ? vp.firstElementChild : null;
  const grandKid = singleKid && singleKid.children?.length === 1 ? singleKid.firstElementChild : null;
  const readPad = (el: Element | null) => (el && typeof win?.getComputedStyle === 'function' ? parseFloat(win.getComputedStyle(el)?.paddingBottom || '') || 0 : 0);
  const existingPad = Math.max(parseFloat(cs?.paddingBottom || '') || 0, readPad(singleKid), readPad(grandKid));
  const scrollPad = Math.max(0, Math.round(rawPx - signedGap)), pad = Math.max(0, Math.round(scrollPad - existingPad));
  const rowOrGrid = Boolean(cs && ((cs.display?.includes('flex') && (!cs.flexDirection || cs.flexDirection === 'row' || cs.flexDirection === 'row-reverse')) || cs.display?.includes('grid')));
  const vpBottom = Math.round(vpRect?.bottom ?? 0), rowBlocked = pad > 0 && rowOrGrid && !singleKid;
  if (scrollPad <= 0 || rowBlocked) {
    if (stageReserveByDoc.get(doc)?.scrollPad) clearStageBottomReserve(doc);
    stageReserveByDoc.set(doc, { vp, spacer: null, styleEl: null, px: 0, scrollPad: 0, rev: false, vpBottom, rowBlocked });
    return true;
  }
  const spacer = pad <= 0 ? null : (rowOrGrid && singleKid ? singleKid : vp);
  const rev = Boolean(spacer) && (spacer === vp ? cs?.flexDirection : win?.getComputedStyle?.(spacer!)?.flexDirection) === 'column-reverse';
  const vpAttr = spacer !== vp ? 'pad' : (rev ? 'rev' : '1'), spacerAttr = rev ? 'rev' : '1';
  const prev = stageReserveByDoc.get(doc), styleAlive = !prev?.styleEl || (prev.styleEl as { isConnected?: boolean }).isConnected !== false;
  if (prev && styleAlive && prev.vp === vp && prev.spacer === spacer && prev.px === pad && prev.scrollPad === scrollPad && prev.rev === rev && vp.getAttribute(A_STAGE_VP) === vpAttr && (!spacer || spacer === vp || spacer.getAttribute(A_STAGE_SPACER) === spacerAttr)) return true;
  if (prev?.vp && prev.vp !== vp) prev.vp.removeAttribute(A_STAGE_VP);
  if (prev?.spacer && prev.spacer !== spacer) prev.spacer.removeAttribute(A_STAGE_SPACER);
  const h = vp as HTMLElement, sh = Number(h.scrollHeight) || 0, ch = Number(h.clientHeight) || 0, st = Number(h.scrollTop) || 0;
  const wasPinnedBottom = !rev && sh > ch + 2 && sh - ch - st <= 6, prevPx = prev && prev.vp === vp ? prev.px : 0;
  vp.setAttribute(A_STAGE_VP, vpAttr);
  if (spacer && spacer !== vp) spacer.setAttribute(A_STAGE_SPACER, spacerAttr); else vp.removeAttribute(A_STAGE_SPACER);
  let styleEl = typeof doc.querySelector === 'function' ? doc.querySelector(STAGE_RESERVE_STYLE) : null;
  const css = `:root{--oasis-stage-pad:${pad}px;--oasis-stage-scroll-pad:${scrollPad}px}[${A_STAGE_VP}="1"]::after,[${A_STAGE_SPACER}="1"]::after{content:"";display:block;flex:0 0 auto;width:100%;height:var(--oasis-stage-pad,0px);pointer-events:none}[${A_STAGE_VP}="rev"]::before,[${A_STAGE_SPACER}="rev"]::before{content:"";display:block;flex:0 0 auto;width:100%;height:var(--oasis-stage-pad,0px);pointer-events:none}[${A_STAGE_VP}]{scroll-padding-bottom:var(--oasis-stage-scroll-pad,var(--oasis-stage-pad,0px))}`;
  if (!styleEl && typeof doc.createElement === 'function') {
    styleEl = doc.createElement('style'); styleEl.setAttribute('data-oasis-stage-reserve', '1');
    (doc.head ?? doc.documentElement ?? doc.body).appendChild(styleEl);
  }
  if (styleEl && styleEl.textContent !== css) styleEl.textContent = css;
  stageReserveByDoc.set(doc, { vp, spacer, styleEl, px: pad, scrollPad, rev, vpBottom, rowBlocked: false });
  if (wasPinnedBottom && pad > prevPx && typeof h.scrollTop === 'number') h.scrollTop += pad - prevPx;
  return true;
}

export function clearFlatShellSeamMarkers(doc?: Document | null): void {
  if (!doc || typeof doc.querySelectorAll !== 'function') return;
  seamGeoByDoc.delete(doc);
  const tracked = featherElsByDoc.get(doc);
  if (tracked) { for (const el of Array.from(tracked)) clearFeatherEl(el, doc); tracked.clear(); }
  for (const n of Array.from(doc.querySelectorAll(`${TAGGED},[${A_FEATHER}],[${A_AT_TOP}],[${A_AT_BOT}]`))) {
    for (const a of ATTRS) n.removeAttribute(a);
    clearFeatherEl(n, doc);
  }
}
function clearFlatSeamAttrsOnly(doc: Document): void {
  const hadGeo = seamGeoByDoc.delete(doc);
  if (!hadGeo && !doc.querySelector?.(TAGGED)) return;
  for (const node of Array.from(doc.querySelectorAll(TAGGED))) for (const a of ATTRS) node.removeAttribute(a);
}
/** Tags the conversation scroll viewport with `data-oasis-scroll-feather="1"` for native CSS edge feathering. */
export function syncScrollFeatherMarker(doc: Document | null | undefined, win: Window | null | undefined, enabled: boolean): void {
  if (!doc?.body || typeof doc.querySelectorAll !== 'function') return;
  const prev = new Set<Element>(doc.querySelectorAll(`[${A_FEATHER}]`)), tracked = featherElsByDoc.get(doc);
  if (tracked) for (const el of tracked) prev.add(el);
  if (!enabled) { for (const el of prev) clearFeatherEl(el, doc); return; }
  const next = new Set<Element>(findConversationScrollViewports(doc, win));
  for (const el of prev) if (!next.has(el)) clearFeatherEl(el, doc);
  for (const el of next) { if (el.getAttribute(A_FEATHER) !== '1') el.setAttribute(A_FEATHER, '1'); bindFeatherEdges(el, doc); }
}
export function syncFlatShellSeamMarkers(doc: Document | null | undefined, win: Window | null | undefined, enabled: boolean, force = false): void {
  if (!doc?.body || typeof doc.querySelectorAll !== 'function') return;
  if (!enabled) { clearFlatSeamAttrsOnly(doc); return; }
  const getCS = typeof win?.getComputedStyle === 'function' ? win.getComputedStyle.bind(win) : null, anchors = new Set<Element>();
  for (const a of Array.from(doc.querySelectorAll(PANE_SEL))) if (!isSeamSkipped(a, doc)) anchors.add(a);
  const comp = typeof doc.querySelector === 'function' ? doc.querySelector('[data-testid="agent-input-box"]') : null;
  for (let cur = comp?.parentElement ?? null, h = 0; cur && h < 10 && cur !== doc.body; h++, cur = cur.parentElement) {
    if (isSeamSkipped(cur, doc)) continue;
    const r = cur.getBoundingClientRect?.();
    if (r && r.width >= 320 && r.height >= 260) { anchors.add(cur); break; }
  }
  const rects: DOMRect[] = [];
  for (const a of anchors) { const r = a.getBoundingClientRect?.(); if (r && r.width >= 200 && r.height >= 160) rects.push(r); }
  const geoSig = `${rects.length}|${rects.map((r) => `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`).join(';')}`, prevGeo = seamGeoByDoc.get(doc);
  if (!force && prevGeo && prevGeo.sig === geoSig && prevGeo.anchors.size === anchors.size && Array.from(anchors).every((a) => prevGeo.anchors.has(a) && a.getAttribute(A_SHELL) === '1')) return;
  seamGeoByDoc.set(doc, { sig: geoSig, anchors });
  const fitsPane = (cr: DOMRect | undefined | null): boolean => Boolean(cr && rects.some((r) => cr.width >= Math.max(200, r.width - 28) && cr.height >= Math.max(160, r.height - 96)));
  const shells = new Set<Element>(), bgs = new Set<Element>(), rims = new Set<Element>();

  for (const anchor of anchors) {
    for (let cur: Element | null = anchor, h = 0; cur && h < 14 && cur !== doc.body; h++, cur = cur.parentElement) {
      if (isSeamSkipped(cur, doc)) continue;
      shells.add(cur);
      if (cur.getAttribute(A_BG) === '1' || (getCS && hasNonWashBg(getCS(cur)))) bgs.add(cur);
    }
  }

  if (getCS && typeof doc.elementsFromPoint === 'function' && rects.length > 0) {
    const maxW = Math.max(1, (win?.innerWidth || 1920) - 1);
    const maxH = Math.max(1, (win?.innerHeight || 1080) - 1);
    const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, Math.round(v)));
    const seen = new Set<Element>();
    for (const r of rects) {
      const mx = r.left + r.width * 0.5;
      const my = r.top + r.height * 0.5;
      for (const [px, py] of [[r.left + 2, my], [r.left - 2, my], [r.right - 2, my], [r.right + 2, my], [mx, r.top + 2], [mx, r.top - 2], [mx, r.bottom - 2], [mx, r.bottom + 2], [r.left + 4, r.top + 4]] as const) {
        let hits: Element[] = [];
        try { hits = doc.elementsFromPoint(clamp(px, maxW), clamp(py, maxH)); } catch { continue; }
        for (const c of hits) {
          if (seen.has(c) || isSeamSkipped(c, doc)) continue;
          seen.add(c);
          if (!fitsPane(c.getBoundingClientRect?.())) continue;
          const cs = getCS(c);
          const s0 = c.getAttribute(A_SHELL) === '1', r0 = c.getAttribute(A_RIM) === '1', bg = c.getAttribute(A_BG) === '1' || hasNonWashBg(cs);
          if (!s0 && !r0 && !bg && !hasBoxRim(cs) && !hasPseudoRim(c, getCS)) continue;
          if (r0 || (!s0 && isDecorOverlay(c, cs))) rims.add(c);
          else { shells.add(c); if (bg) bgs.add(c); }
        }
      }
    }
  }

  if (getCS && rects.length > 0) {
    const scan = (ch: Element, depth: number): void => {
      if (shells.has(ch) || rims.has(ch) || isSeamSkipped(ch, doc)) return;
      const cs = getCS(ch);
      if (!isDecorOverlay(ch, cs) || !fitsPane(ch.getBoundingClientRect?.())) return;
      const isSvg = (ch.tagName || '').toLowerCase() === 'svg' || Boolean(ch.querySelector?.('svg'));
      if (ch.getAttribute(A_RIM) === '1' || isSvg || hasBoxRim(cs) || hasPseudoRim(ch, getCS) || hasNonWashBg(cs) || !isTransparent(cs.backgroundColor)) {
        rims.add(ch);
        return;
      }
      if (depth < 1 && ch.children && ch.children.length > 0 && ch.children.length <= 6) {
        for (let j = 0; j < ch.children.length; j++) scan(ch.children[j]!, depth + 1);
      }
    };
    for (const sh of shells) {
      if (!sh.children || sh.children.length === 0 || sh.children.length > 24) continue;
      for (let i = 0; i < sh.children.length; i++) scan(sh.children[i]!, 0);
    }
  }

  const sets = [shells, bgs, rims] as const;
  for (const el of Array.from(doc.querySelectorAll(TAGGED))) {
    for (let i = 0; i < 3; i++) if (!sets[i]!.has(el) && el.getAttribute(ATTRS[i]!) !== null) el.removeAttribute(ATTRS[i]!);
  }
  for (let i = 0; i < 3; i++) for (const el of sets[i]!) if (el.getAttribute(ATTRS[i]!) !== '1') el.setAttribute(ATTRS[i]!, '1');
}
