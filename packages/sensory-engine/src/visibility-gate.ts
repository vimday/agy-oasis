export function clampFpsCap(fps: number): number {
  if (!Number.isFinite(fps) || fps <= 0) return 0;
  return Math.max(15, Math.min(60, Math.round(fps)));
}

export function isElementVisibleInViewport(
  el: Element | null | undefined,
  inViewport = true,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): boolean {
  if (doc?.hidden) return false;
  if (!el) return true;
  if ('isConnected' in el && el.isConnected === false) return false;
  if (!inViewport) return false;

  const checkVis = (el as Element & {
    checkVisibility?: (opts?: { checkOpacity?: boolean; checkVisibilityCSS?: boolean }) => boolean;
  }).checkVisibility;
  if (typeof checkVis === 'function') {
    try {
      if (!checkVis.call(el, { checkOpacity: true, checkVisibilityCSS: true })) return false;
    } catch {
      // Ignore host checkVisibility quirks.
    }
  }

  if (typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) return false;
    const vw = win?.innerWidth || doc?.documentElement?.clientWidth || 0;
    const vh = win?.innerHeight || doc?.documentElement?.clientHeight || 0;
    if (
      vw > 0 &&
      vh > 0 &&
      Number.isFinite(rect.top) &&
      Number.isFinite(rect.left) &&
      Number.isFinite(rect.bottom) &&
      Number.isFinite(rect.right) &&
      (rect.bottom <= 0 || rect.right <= 0 || rect.top >= vh || rect.left >= vw)
    ) {
      return false;
    }
  }
  return true;
}
