import type { ShadowMountHandle } from '../anchor-registry.js';
import type { StageRuntimeContext } from '../types.js';

export interface ToolbarFreeSlot {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
  readonly toolbarW: number;
}

/**
 * Pure read-only measurement of the free horizontal gap inside Antigravity's
 * composer bottom toolbar between its left controls and the right action group
 * (`permissions-selector-trigger` / send button). Keeps React's composer DOM
 * tree 100% untouched by letting `footer-hud` mount as an external overlay.
 */
export function measureToolbarFreeSlot(toolbar: HTMLElement): ToolbarFreeSlot | null {
  if (typeof toolbar.getBoundingClientRect !== 'function') return null;
  const tr = toolbar.getBoundingClientRect();
  if (!Number.isFinite(tr.width) || !Number.isFinite(tr.height) || tr.width <= 0 || tr.height <= 0) return null;

  let rightAnchor = typeof toolbar.querySelector === 'function'
    ? (toolbar.querySelector('[data-testid="permissions-selector-trigger"]') as Element | null)
    : null;
  while (rightAnchor?.parentElement && rightAnchor.parentElement !== toolbar) {
    rightAnchor = rightAnchor.parentElement;
  }

  const rawKids = toolbar.children ? Array.from(toolbar.children) : [];
  const children = rawKids.filter(
    (el): el is HTMLElement =>
      typeof el === 'object' && el !== null && typeof (el as HTMLElement).getBoundingClientRect === 'function' &&
      !(el as Element).hasAttribute?.('data-oasis-root'),
  );
  if (!rightAnchor && children.length > 0) rightAnchor = children[children.length - 1] ?? null;

  const anchorIdx = rightAnchor ? children.indexOf(rightAnchor as HTMLElement) : -1;
  let rightEdge = tr.right - 8;
  if (anchorIdx >= 0) {
    let minRightLeft = Infinity;
    for (let i = anchorIdx; i < children.length; i++) {
      const r = children[i]!.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.left < minRightLeft) minRightLeft = r.left;
    }
    if (Number.isFinite(minRightLeft)) rightEdge = Math.min(rightEdge, minRightLeft - 6);
  }

  let leftEdge = tr.left + 8;
  const leftLimit = anchorIdx >= 0 ? anchorIdx : children.length;
  for (let i = 0; i < leftLimit; i++) {
    const ch = children[i]!;
    const cr = ch.getBoundingClientRect();
    if (cr.width <= 0 || cr.height <= 0) continue;
    const hasKids = (ch.childElementCount ?? ch.children?.length ?? 0) > 0;
    if (!hasKids && !(ch.textContent || '').trim()) continue;
    if (cr.right >= rightEdge - 4 && hasKids && typeof ch.querySelectorAll === 'function') {
      const leaves = ch.querySelectorAll('button, [role="button"], a, input, select, [data-testid]');
      let maxLeafRight = tr.left + 8;
      for (let j = 0; j < leaves.length; j++) {
        const lr = leaves[j]!.getBoundingClientRect();
        if (lr.width > 0 && lr.height > 0 && lr.width < cr.width * 0.85 && lr.right < rightEdge - 2 && lr.right > maxLeafRight) {
          maxLeafRight = lr.right;
        }
      }
      if (maxLeafRight > leftEdge) leftEdge = maxLeafRight + 8;
    } else if (cr.right < rightEdge + 2 && cr.right + 8 > leftEdge) {
      leftEdge = cr.right + 8;
    }
  }

  const width = Math.max(0, Math.floor(rightEdge - leftEdge));
  return { top: tr.top, left: leftEdge, width, height: tr.height, toolbarW: Math.round(tr.width) };
}

export function alignFooterOverlayHost(
  host: HTMLElement,
  toolbar: HTMLElement,
  parent: HTMLElement,
  win: Window,
): ToolbarFreeSlot | null {
  const slot = measureToolbarFreeSlot(toolbar);
  if (!slot || slot.width < 36 || slot.toolbarW < 160) {
    if (host.style.display !== 'none') host.style.display = 'none';
    return slot;
  }
  // A hidden overlay has no offsetParent. Restore it before measuring the containing block.
  if (host.style.display !== '') host.style.display = '';
  const cb = (host.offsetParent as HTMLElement | null) ?? parent;
  const cbr = cb.getBoundingClientRect();
  const cs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(cb) : null;
  const top = `${Math.round(slot.top - cbr.top - (parseFloat(cs?.borderTopWidth || '0') || 0) + (cb.scrollTop || 0))}px`;
  const left = `${Math.round(slot.left - cbr.left - (parseFloat(cs?.borderLeftWidth || '0') || 0) + (cb.scrollLeft || 0))}px`;
  const width = `${slot.width}px`;
  const height = `${Math.round(slot.height)}px`;
  if (host.style.top !== top) host.style.top = top;
  if (host.style.left !== left) host.style.left = left;
  if (host.style.width !== width) host.style.width = width;
  if (host.style.height !== height) host.style.height = height;
  return slot;
}

export interface FooterHostDock {
  readonly handle: ShadowMountHandle | null;
  readonly toolbarW: number;
  readonly availW: number | undefined;
  readonly isOverlay: boolean;
  ensure: (ctx: StageRuntimeContext, toolbar: HTMLElement, css: string, remountOnly: boolean, onResize: () => void, unmount?: (container: HTMLDivElement) => void) => 'unchanged' | 'aligned' | 'mounted';
  align: (ctx: StageRuntimeContext, cardVisible?: boolean) => boolean;
  clear: (unmount: (container: HTMLDivElement) => void) => void;
}

export function createFooterHostDock(): FooterHostDock {
  let handle: ShadowMountHandle | null = null;
  let toolbarW = 960;
  let availW: number | undefined;
  let observedToolbar: HTMLElement | null = null;
  let isOverlay = false, cardVisible = true;
  let positionedHost: HTMLElement | null = null;
  let lastHasTakeover = false;
  let lastCard: HTMLElement | null = null;
  let ro: ResizeObserver | null = null;

  const releasePos = () => {
    if (!positionedHost) return;
    const prev = positionedHost.getAttribute?.('data-oasis-pos-prev');
    if (prev != null && !positionedHost.querySelector?.(':scope > [data-oasis-root="composer-stage"]')) {
      if (positionedHost.style.position === 'relative') positionedHost.style.position = prev;
      positionedHost.removeAttribute?.('data-oasis-pos-prev');
    }
    positionedHost = null;
  };

  const align = (ctx: StageRuntimeContext, visible = cardVisible): boolean => {
    if (!isOverlay || !handle || !observedToolbar || !handle.host.parentElement) return false;
    cardVisible = visible;
    if (!visible) {
      if (handle.host.style.display === 'none') return false;
      handle.host.style.display = 'none';
      return true;
    }
    const prevA = availW, { display, left, top } = handle.host.style;
    const slot = alignFooterOverlayHost(handle.host, observedToolbar, handle.host.parentElement, ctx.win);
    if (slot) { toolbarW = slot.toolbarW; availW = slot.width; }
    const style = handle.host.style;
    return display !== style.display || (style.display !== 'none' && (prevA !== availW || left !== style.left || top !== style.top));
  };

  return {
    get handle() { return handle; },
    get toolbarW() { return toolbarW; },
    get availW() { return availW; },
    get isOverlay() { return isOverlay; },
    align,
    ensure(ctx, toolbar, css, remountOnly, onResize, unmount) {
      // Anchor strictly to the real composer card (never transient queued-messages/takeover cards above it!)
      // so queueing messages never detaches or hides the composer bottom-toolbar HUD.
      const card =
        (typeof ctx.anchors.findOuterComposerCard === 'function' ? ctx.anchors.findOuterComposerCard() : null) ??
        (typeof ctx.anchors.findRawComposerCard === 'function' ? ctx.anchors.findRawComposerCard() : null) ??
        (typeof ctx.anchors.findComposerCard === 'function' ? ctx.anchors.findComposerCard() : null);
      let ovHost = typeof ctx.anchors.findUnclippedOverlayHost === 'function'
        ? ctx.anchors.findUnclippedOverlayHost(card ?? toolbar) : null;
      if (ovHost && typeof ovHost.contains === 'function' && !ovHost.contains(toolbar)) {
        ovHost = typeof ctx.anchors.findUnclippedOverlayHost === 'function'
          ? ctx.anchors.findUnclippedOverlayHost(toolbar) : null;
      }
      const hasTakeover = Boolean(ctx.doc?.querySelector?.('[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],[data-testid="side-question-panel"],[data-testid="review-changes-bar"],[data-testid="changes-summary-bar"],[data-testid="diff-summary-bar"],.agy-changes-bar'));
      if (remountOnly && handle && handle.host.isConnected && observedToolbar === toolbar) {
        const expectedParent = isOverlay ? ovHost : toolbar;
        if (expectedParent && handle.host.parentElement === expectedParent) {
          const needAlign = !cardVisible || hasTakeover || lastHasTakeover || lastCard !== card;
          lastHasTakeover = hasTakeover; lastCard = card;
          return isOverlay && needAlign && align(ctx, cardVisible || Boolean(card)) ? 'aligned' : 'unchanged';
        }
      }
      lastHasTakeover = hasTakeover; lastCard = card;
      const keepOverlay = Boolean(handle && handle.host.isConnected && isOverlay && observedToolbar === toolbar && ovHost && handle.host.parentElement === ovHost);
      const useOv = keepOverlay || Boolean(ovHost && ovHost !== toolbar && !toolbar.contains?.(ovHost) && (toolbar.getBoundingClientRect?.().width ?? 0) > 0);
      const parent = useOv ? ovHost! : toolbar;
      const needMount = !handle || !handle.host.isConnected || handle.host.parentElement !== parent || isOverlay !== useOv || observedToolbar !== toolbar;
      if (remountOnly && !needMount) return 'unchanged';
      if (needMount) {
        ro?.disconnect(); ro = null;
        if (handle) { unmount?.(handle.container); handle.dispose(); }
        observedToolbar = toolbar; isOverlay = useOv; availW = undefined; cardVisible = true;
        if (useOv) {
          if (positionedHost && positionedHost !== parent) releasePos();
          if (parent !== ctx.doc.body && ctx.win.getComputedStyle?.(parent).position === 'static') {
            if (!parent.hasAttribute?.('data-oasis-pos-prev')) parent.setAttribute?.('data-oasis-pos-prev', parent.style.position || '');
            parent.style.position = 'relative';
          }
          positionedHost = parent;
          handle = ctx.anchors.mountShadowHost('footer-hud', parent, { css });
          handle.host.setAttribute('data-overlay', '1');
        } else {
          releasePos();
          let rightAnchor = toolbar.querySelector('[data-testid="permissions-selector-trigger"]') as Element | null;
          while (rightAnchor?.parentElement && rightAnchor.parentElement !== toolbar) rightAnchor = rightAnchor.parentElement;
          handle = ctx.anchors.mountShadowHost('footer-hud', toolbar, { css, insertBefore: rightAnchor ?? toolbar.lastElementChild });
        }
        const RoCtor = (ctx.win as unknown as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
        if (typeof RoCtor === 'function') {
          const observer = new RoCtor(() => {
            if (ro !== observer || !handle?.host.isConnected || toolbar.isConnected === false) return;
            if (isOverlay) {
              if (align(ctx)) onResize();
              return;
            }
            const w = Math.round(toolbar.getBoundingClientRect().width);
            if (w > 0 && w !== toolbarW) { toolbarW = w; onResize(); }
          });
          ro = observer;
          ro.observe(toolbar);
          if (useOv) {
            if (card) ro.observe(card);
            if (parent !== card && parent !== toolbar) ro.observe(parent);
            for (let i = 0; i < (toolbar.children?.length ?? 0); i++) ro.observe(toolbar.children[i]!);
          }
        }
      }
      if (isOverlay) align(ctx, cardVisible || Boolean(card));
      else { const w = toolbar.getBoundingClientRect?.().width; if (w && w > 0) toolbarW = Math.round(w); }
      return 'mounted';
    },
    clear(unmount) {
      ro?.disconnect(); ro = null;
      observedToolbar = null; isOverlay = false; availW = undefined; lastHasTakeover = false; lastCard = null;
      releasePos();
      if (handle) { unmount(handle.container); handle.dispose(); handle = null; }
    },
  };
}
