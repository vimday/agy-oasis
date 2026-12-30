const AUX_TRACK = '[data-testid="aux-pane-split"] > :last-child:not(:only-child),[data-testid="side-panel-sash"] + *';
const PANES = AUX_TRACK + ',[data-testid="sidebar-split"] > :first-child:not(:only-child),[role="navigation"][data-agy-original-aria-label="Sidebar"],[data-testid="side-panel-body"],[data-testid="aux-pane"],[data-testid="conversation-list-sidebar"],[role="navigation"][aria-label="Sidebar"]';
const SPLIT = '[data-testid="sidebar-split"],[data-testid="aux-pane-split"]';

// The panel and its tab strip can retain their full bounds while a split clips them.
export const auxiliaryTrack = (el: Element) => el.parentElement?.closest?.(AUX_TRACK) ?? null;
export function clippingBounds(win: Window | null, track: Element | null) {
  return track && /^(hidden|clip|auto|scroll)$/.test(win?.getComputedStyle?.(track)?.overflowX ?? '')
    ? track.getBoundingClientRect() : null;
}

// The composer and its max-width parent can translate without resizing. Observe
// the layout chain AND the two split panes (they can trade equal widths).
export function observeHostLayout(doc: Document, flush: () => void) {
  let observer: ResizeObserver | null = null;
  let card: HTMLElement | null = null;
  let targets = new Set<Element>();
  let frame: number | null = null;
  let disposed = false;
  const moving = new Map<Element, Set<string>>();

  const schedule = () => {
    if (disposed || frame !== null || typeof requestAnimationFrame !== 'function') return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (disposed) return;
      for (const [el, props] of moving) {
        // A looping decoration must not keep a cancelled panel transition alive.
        const animations = el.getAnimations?.();
        if (!el.isConnected || (animations && !animations.some((a) =>
          'transitionProperty' in a && props.has(String(a.transitionProperty)) && a.playState === 'running'))) moving.delete(el);
      }
      flush();
      if (moving.size) schedule();
    });
  };

  // A compositor-only slide produces no ResizeObserver entries. Track only
  // position transitions on our own layout chain, never arbitrary page motion.
  const transition = (event: TransitionEvent) => {
    const el = event.target as Element;
    const prop = event.propertyName;
    if (event.pseudoElement || !targets.has(el) || !/^(transform|translate|left|right|margin.*|inset.*)$/.test(prop)) return;
    const props = moving.get(el) ?? new Set<string>();
    if (event.type === 'transitionstart') moving.set(el, props.add(prop));
    else if (props.delete(prop) && !props.size) moving.delete(el);
    schedule();
  };
  const events = ['transitionstart', 'transitionend', 'transitioncancel'] as const;
  for (const name of events) doc.addEventListener(name, transition, true);

  function bind(live: HTMLElement | null) {
    if (disposed || typeof ResizeObserver === 'undefined') return;
    // Keep a collapsed card subscribed until it reappears or is detached.
    const next = live ?? (card?.isConnected ? card : null);
    const nodes = new Set<Element>();
    for (let el = next; el && el !== doc.body; el = el.parentElement) {
      nodes.add(el);
      if (el.matches?.(SPLIT)) for (const child of el.children) nodes.add(child);
    }
    for (const pane of doc.querySelectorAll(PANES)) nodes.add(pane);
    if (next === card && nodes.size === targets.size && [...nodes].every(el => targets.has(el))) return;
    observer?.disconnect();
    for (const el of moving.keys()) if (!nodes.has(el)) moving.delete(el);
    card = next;
    targets = nodes;
    if (!nodes.size) { observer = null; return; }
    const current = new ResizeObserver(() => { if (current === observer) flush(); });
    observer = current;
    for (const el of nodes) current.observe(el);
  }

  return {
    bind, schedule,
    check(live: HTMLElement | null) {
      const swapped = live ? live !== card : card && !card.isConnected;
      if (swapped || (live?.parentElement && !targets.has(live.parentElement))) bind(live);
    },
    dispose() {
      disposed = true;
      for (const name of events) doc.removeEventListener(name, transition, true);
      observer?.disconnect();
      observer = card = null;
      moving.clear();
      targets.clear();
      if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      frame = null;
    },
  };
}
