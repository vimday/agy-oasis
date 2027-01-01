export type FloatingLayerId =
  | 'gitBranchMenu'
  | 'contextBreakdown'
  | 'marketTicker'
  | 'scenePopover'
  | 'officePreviewModal'
  | 'editResendModal'
  | 'commandPalette';

export const FLOATING_Z_INDEX = Object.freeze({
  gitBranchMenu: 2147482800,
  contextBreakdown: 2147482900,
  marketTicker: 2147482950,
  scenePopover: 2147483000,
  officePreviewModal: 2147483100,
  editResendModal: 2147483150,
  commandPalette: 2147483175,
  toast: 2147483200,
});

export interface FloatingLayerEntry {
  readonly id: FloatingLayerId;
  readonly isModal?: boolean;
  getHost: () => HTMLElement | null;
  getAnchor?: () => HTMLElement | null;
  getAnchors?: () => readonly (HTMLElement | null)[];
  canClose?: () => boolean;
  onClose: () => void;
}

export interface ClampedPopoverRect {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: 'above' | 'below';
}

export function clampPopoverPosition(opts: {
  anchorRect?: { left: number; right: number; top: number; bottom: number } | null;
  width: number;
  estimatedHeight?: number;
  preferAbove?: boolean;
  align?: 'left' | 'right';
  gap?: number;
  win: Window;
}): ClampedPopoverRect {
  const margin = 12;
  const gap = opts.gap ?? 8;
  const vw = opts.win.innerWidth || 1280;
  const vh = opts.win.innerHeight || 800;
  const maxHeight = Math.max(1, vh - margin * 2);
  const estH = Math.min(maxHeight, opts.estimatedHeight ?? 320);

  if (!opts.anchorRect) {
    const bottom = Math.min(68, Math.max(margin, vh - margin - estH));
    return {
      left: Math.max(margin, Math.round(vw - opts.width - 20)),
      bottom,
      maxHeight: Math.max(1, vh - bottom - margin),
      placement: 'above',
    };
  }

  const ar = opts.anchorRect;
  const rawLeft = opts.align === 'left' ? ar.left : ar.right - opts.width;
  const left = Math.max(margin, Math.min(vw - opts.width - margin, Math.round(rawLeft)));

  const spaceAbove = ar.top - margin - gap;
  const spaceBelow = vh - ar.bottom - margin - gap;
  const preferAbove = opts.preferAbove ?? true;
  const placeAbove = preferAbove ? spaceAbove >= Math.min(estH, 180) || spaceAbove >= spaceBelow : spaceBelow < Math.min(estH, 180) && spaceAbove > spaceBelow;

  if (placeAbove) {
    const availH = Math.max(1, Math.min(maxHeight, Math.round(spaceAbove)));
    const bottom = Math.max(margin, Math.round(vh - ar.top + gap));
    return { left, bottom, maxHeight: availH, placement: 'above' };
  }
  const availH = Math.max(1, Math.min(maxHeight, Math.round(spaceBelow)));
  const top = Math.max(margin, Math.min(vh - margin - availH, Math.round(ar.bottom + gap)));
  return { left, top, maxHeight: availH, placement: 'below' };
}

/**
 * Single coordination bus for all Stage UI popovers, dropdowns, and modals:
 * - Mutual exclusion (opening any popover automatically closes sibling popovers)
 * - Capture `pointerdown` using `composedPath()` checking BOTH `host` AND `anchor`
 *   (fixes outside-click dismiss AND eliminates toggle-reopen race!)
 * - Global capture `Escape` + `window.blur` + `window.resize` dismissal
 * - Zero active listeners when no floating layer is open.
 */
export class FloatingLayerManager {
  private readonly doc: Document;
  private readonly win: Window;
  private readonly entries = new Map<FloatingLayerId, FloatingLayerEntry>();
  private readonly openOrder: FloatingLayerId[] = [];
  private readonly closing = new Set<FloatingLayerId>();
  private bound = false;

  constructor(doc: Document = document, win: Window = window) {
    this.doc = doc;
    this.win = win;
  }

  register(entry: FloatingLayerEntry): () => void {
    this.entries.set(entry.id, entry);
    return () => {
      this.close(entry.id, true);
      this.entries.delete(entry.id);
    };
  }

  isOpen(id: FloatingLayerId): boolean {
    return this.openOrder.includes(id);
  }

  hasAnyOpen(): boolean {
    return this.openOrder.length > 0;
  }

  hasOpenModal(): boolean {
    return this.openOrder.some((id) => Boolean(this.entries.get(id)?.isModal));
  }

  open(id: FloatingLayerId): void {
    const target = this.entries.get(id);
    if (!target) return;

    // Mutual exclusion: close all other non-modal popovers (and sibling modals if opening a modal).
    // Refuse stacking a second modal if an active modal blocks closing (e.g. submitting EditResendModal).
    for (const existing of [...this.openOrder]) {
      if (existing === id) continue;
      const e = this.entries.get(existing);
      if (!e?.isModal || target.isModal) {
        this.close(existing);
        if (target.isModal && e?.isModal && this.openOrder.includes(existing)) return;
      }
    }

    const idx = this.openOrder.indexOf(id);
    if (idx >= 0) this.openOrder.splice(idx, 1);
    this.openOrder.push(id);
    this.syncListeners();
  }

  close(id: FloatingLayerId, force = false): void {
    const idx = this.openOrder.indexOf(id);
    if (idx < 0 || this.closing.has(id)) return;
    const entry = this.entries.get(id);
    if (!force && entry?.canClose && !entry.canClose()) return;
    this.openOrder.splice(idx, 1);
    this.closing.add(id);
    try {
      entry?.onClose();
    } finally {
      this.closing.delete(id);
      this.syncListeners();
    }
  }

  closeAll(includeModals = true): void {
    for (const id of [...this.openOrder].reverse()) {
      const e = this.entries.get(id);
      if (!includeModals && e?.isModal) continue;
      this.close(id);
    }
  }

  dispose(): void {
    this.closeAll(true);
    this.entries.clear();
    this.unbindListeners();
  }

  private syncListeners(): void {
    if (this.openOrder.length > 0 && !this.bound) {
      this.bound = true;
      this.doc.addEventListener('pointerdown', this.onPointerDown, true);
      this.doc.addEventListener('keydown', this.onKeyDown, true);
      this.win.addEventListener('blur', this.onWindowDismiss);
      this.win.addEventListener('resize', this.onWindowDismiss);
    } else if (this.openOrder.length === 0 && this.bound) {
      this.unbindListeners();
    }
  }

  private unbindListeners(): void {
    if (!this.bound) return;
    this.bound = false;
    this.doc.removeEventListener('pointerdown', this.onPointerDown, true);
    this.doc.removeEventListener('keydown', this.onKeyDown, true);
    this.win.removeEventListener('blur', this.onWindowDismiss);
    this.win.removeEventListener('resize', this.onWindowDismiss);
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    const path: EventTarget[] = typeof e.composedPath === 'function' ? e.composedPath() : e.target ? [e.target] : [];
    for (const id of [...this.openOrder]) {
      const entry = this.entries.get(id);
      if (!entry || entry.isModal) continue;
      const host = entry.getHost();
      const anchors = entry.getAnchors ? entry.getAnchors() : [entry.getAnchor?.() ?? null];
      const isNode = typeof Node !== 'undefined' && e.target instanceof Node;
      const insideHost = Boolean(host && (path.includes(host) || (isNode && host.contains(e.target as Node))));
      const insideAnchor = anchors.some((a) => Boolean(a && (path.includes(a) || (isNode && a.contains(e.target as Node)))));
      if (!insideHost && !insideAnchor) {
        this.close(id);
      }
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229 || this.openOrder.length === 0) return;
    const origin = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
    if (typeof HTMLSelectElement !== 'undefined' && origin instanceof HTMLSelectElement) return;
    const topId = this.openOrder[this.openOrder.length - 1];
    const entry = this.entries.get(topId);
    if (entry?.canClose && !entry.canClose()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.close(topId);
  };

  private readonly onWindowDismiss = (): void => {
    this.closeAll(false);
  };
}
