const PANES = '[data-testid="side-panel-body"],[data-testid="aux-pane"],[data-testid="conversation-list-sidebar"],[role="navigation"][aria-label="Sidebar"]';
const SPLIT = '[data-testid="sidebar-split"],[data-testid="aux-pane-split"]';

// The composer and its max-width parent can translate without resizing. Observe
// the layout chain AND the two split panes (they can trade equal widths).
export function observeHostLayout(doc: Document, flush: () => void) {
  let observer: ResizeObserver | null = null;
  let card: HTMLElement | null = null;
  let targets = new Set<Element>();
  let frame: number | null = null;
  const moving = new Map<Element, Set<string>>();

  const schedule = () => {
    if (frame !== null || typeof requestAnimationFrame !== 'function') return;
    frame = requestAnimationFrame(() => {
      frame = null;
      for (const el of moving.keys()) if (!el.isConnected || el.getAnimations?.().length === 0) moving.delete(el);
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
    if (typeof ResizeObserver === 'undefined') return;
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
