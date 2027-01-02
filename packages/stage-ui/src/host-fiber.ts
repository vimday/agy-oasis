import type { AnchorRegistry } from './anchor-registry.js';

export interface HostFiberNode {
  tag?: number;
  type?: unknown;
  return?: HostFiberNode | null;
  child?: HostFiberNode | null;
  sibling?: HostFiberNode | null;
  stateNode?: { current?: HostFiberNode } | null;
  memoizedProps?: Record<string, unknown> | null;
}

export interface HostProviderEntry {
  type: unknown;
  value: Record<string, unknown>;
}

export interface UserStepFiberInfo {
  cascadeId: string;
  stepIndex: number;
  step: {
    items?: Array<Record<string, unknown>>;
    media?: unknown[];
    artifactComments?: unknown[];
    fileDiffComments?: unknown[];
    fileComments?: unknown[];
  };
  metadata: Record<string, unknown>;
  rawText: string;
}

export interface HostRouterHandle {
  navigate: (opts: Record<string, unknown>) => Promise<unknown> | void;
  routesById?: Record<string, HostRouteNode>;
  routeTree?: unknown;
  options?: Record<string, unknown>;
  update?: (opts: Record<string, unknown>) => void;
  load?: () => Promise<unknown> | void;
}

export interface HostRouteNode {
  options?: { path?: string; component?: unknown };
  children?: HostRouteNode[];
  update?: (opts: Record<string, unknown>) => void;
  addChildren?: (children: HostRouteNode[]) => void;
  constructor?: new (opts: Record<string, unknown>) => HostRouteNode;
}

export function getReactFiber(el: Element | null | undefined): HostFiberNode | null {
  if (!el) return null;
  const obj = el as unknown as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key.startsWith('__reactFiber$')) return (obj[key] as HostFiberNode) ?? null;
  }
  return null;
}

export function getMetadataStepIndex(metadata: Record<string, unknown> | null | undefined): number {
  if (!metadata) return -1;
  const src = metadata.sourceTrajectoryStepInfo as { stepIndex?: unknown } | undefined;
  if (typeof src?.stepIndex === 'number' && Number.isInteger(src.stepIndex)) return src.stepIndex;
  if (typeof metadata.stepIndex === 'number' && Number.isInteger(metadata.stepIndex)) return metadata.stepIndex;
  return -1;
}

function getSeedElements(doc: Document, source?: Element | null): Element[] {
  const seeds: Element[] = [];
  const push = (el: Element | null | undefined) => {
    if (el && !seeds.includes(el)) seeds.push(el);
  };
  push(source);
  push(doc.querySelector('[aria-label="Message input"], [data-testid="agent-input-box"]'));
  push(doc.querySelector('a[href="/customizations"]'));
  push(doc.querySelector('[data-testid="conversation-view"]'));
  push(doc.querySelector('#root')?.firstElementChild);
  push(doc.body?.firstElementChild);
  return seeds;
}

/** Unbounded React Fiber provider collector with `#root[__reactContainer$]` DFS fallback. */
export function collectReactProviders(doc: Document, source?: Element | null): HostProviderEntry[] {
  const out: HostProviderEntry[] = [];
  const seen = new Set<unknown>();
  const visitedNodes = new Set<HostFiberNode>();
  const add = (node: HostFiberNode) => {
    const val = node.memoizedProps?.value;
    if (node.tag === 10 && val && typeof val === 'object' && !seen.has(val)) {
      seen.add(val);
      out.push({ type: node.type, value: val as Record<string, unknown> });
    }
  };

  for (const seed of getSeedElements(doc, source)) {
    for (let node = getReactFiber(seed); node && !visitedNodes.has(node); node = node.return ?? null) {
      visitedNodes.add(node);
      add(node);
    }
  }
  if (out.length > 0) return out;

  const rootEl = doc.querySelector('#root') as unknown as Record<string, unknown> | null;
  if (!rootEl) return out;
  const cKey = Object.keys(rootEl).find((k) => k.startsWith('__reactContainer$'));
  const rootFiber = (cKey ? (rootEl[cKey] as HostFiberNode) : null) ?? getReactFiber(doc.querySelector('#root')?.firstElementChild);
  if (!rootFiber) return out;
  let top: HostFiberNode = rootFiber;
  while (top.return) top = top.return;
  const stack: HostFiberNode[] = [top.stateNode?.current ?? top];
  const dfsSeen = new Set<HostFiberNode>();
  while (stack.length > 0) {
    const n = stack.pop()!;
    if (dfsSeen.has(n)) continue;
    dfsSeen.add(n);
    add(n);
    if (n.sibling) stack.push(n.sibling);
    if (n.child) stack.push(n.child);
  }
  return out;
}

export function readUserStepFiber(stepEl: Element | null | undefined): UserStepFiberInfo | null {
  const visited = new Set<HostFiberNode>();
  for (let node = getReactFiber(stepEl); node && !visited.has(node); node = node.return ?? null) {
    visited.add(node);
    const props = node.memoizedProps;
    const step = props?.step as UserStepFiberInfo['step'] | undefined;
    const metadata = props?.metadata as Record<string, unknown> | undefined;
    const cascadeId = typeof props?.cascadeId === 'string' ? props.cascadeId : '';
    if (cascadeId && metadata && Array.isArray(step?.items)) {
      const rawText = step.items
        .filter((it) => (it?.chunk as { case?: string } | undefined)?.case === 'text')
        .map((it) => String((it.chunk as { value?: unknown }).value ?? ''))
        .join('\n')
        .trim();
      return { cascadeId, stepIndex: getMetadataStepIndex(metadata), step, metadata, rawText };
    }
  }
  return null;
}

export function resolveActiveConversationId(
  doc: Document,
  win: Window,
  anchors: AnchorRegistry,
  stepEl?: Element | null,
): string {
  const fromStep = readUserStepFiber(stepEl)?.cascadeId;
  if (fromStep) return fromStep;
  const exactPath = win.location?.pathname?.match(/^\/c\/([^/?#]+)\/?$/);
  if (exactPath?.[1]) { try { return decodeURIComponent(exactPath[1]); } catch { return exactPath[1]; } }
  const fromOverview = findHostOverviewProvider(doc)?.cascadeId;
  if (typeof fromOverview === 'string' && fromOverview.trim()) return fromOverview.trim();
  const userStep = doc.querySelector?.('[data-testid="user-input-step"]');
  const fromUserStep = userStep ? readUserStepFiber(userStep)?.cascadeId : '';
  if (fromUserStep) return fromUserStep;
  const anchored = anchors.detectActiveCascadeId();
  if (anchored) return anchored;
  const prefixedPath = win.location?.pathname?.match(/^\/(?:app|remote\/[^/]+|w\/[^/]+|workspaces?\/[^/]+)\/c\/([^/?#]+)\/?$/);
  if (prefixedPath?.[1]) { try { return decodeURIComponent(prefixedPath[1]); } catch { return prefixedPath[1]; } }
  return '';
}

export function findHostRouter(doc: Document): HostRouterHandle | null {
  const g = globalThis as { __TSR_ROUTER__?: Record<string, unknown> };
  if (typeof g.__TSR_ROUTER__?.navigate === 'function') {
    return g.__TSR_ROUTER__ as unknown as HostRouterHandle;
  }
  const found = collectReactProviders(doc).find(
    (p) => typeof p.value.navigate === 'function' && typeof p.value.buildRouteTree === 'function',
  );
  return (found?.value as unknown as HostRouterHandle) ?? null;
}

export function findHostOverviewProvider(doc: Document): {
  cascadeId?: string;
  togglePanel?: () => void;
  setOverlayOpen?: (open: boolean) => void;
} | null {
  const found = collectReactProviders(doc).find(
    (p) => typeof p.value.togglePanel === 'function' && typeof p.value.setOverlayOpen === 'function',
  );
  return (found?.value as ReturnType<typeof findHostOverviewProvider>) ?? null;
}

export function navigateToConversation(newId: string, doc: Document, win: Window): void {
  if (!newId) return;
  const router = findHostRouter(doc);
  if (router) {
    try {
      void Promise.resolve(router.navigate({ to: '/c/$cascadeId', params: { cascadeId: newId } })).catch(() => {
        win.location?.assign?.(`/c/${encodeURIComponent(newId)}`);
      });
      return;
    } catch {}
  }
  try { win.location?.assign?.(`/c/${encodeURIComponent(newId)}`); } catch {}
}

/** Finds `[data-testid="overview-panel"]`'s real scrollable body (`contentHost`), never above the customize toolbar. */
export function resolveOverviewContentHost(panel: HTMLElement, win: Window): {
  contentHost: HTMLElement;
  customizeTrigger: HTMLElement | null;
} {
  const trigger = panel.querySelector('[data-testid="overview-panel-customize-trigger"]') as HTMLElement | null;
  const handleSel = '[role="separator"], [data-testid*="sash"], [data-testid*="resize-handle"], [data-testid*="drag-handle"]';
  const rowSel = '[data-testid^="overview-panel-row-"], [data-testid="subagent-group-collapsible"]';
  const rows = Array.from(panel.querySelectorAll(rowSel));

  const isScrollBody = (node: Element): node is HTMLElement => {
    if (typeof HTMLElement === 'undefined' || !(node instanceof HTMLElement)) return false;
    if (trigger && node.contains(trigger)) return false;
    if (node.querySelector(handleSel)) return false;
    const cs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(node) : null;
    if (cs && /^(auto|scroll|overlay)$/.test(cs.overflowY || '')) return true;
    return /(?:^|\s)overflow(?:-y)?-(?:auto|scroll)(?:\s|$)/.test(node.className || '');
  };

  if (rows.length > 0) {
    for (let node = rows[0].parentElement; node && node !== panel; node = node.parentElement) {
      if (rows.every((r) => node!.contains(r)) && isScrollBody(node)) {
        return { contentHost: node, customizeTrigger: trigger };
      }
    }
  }

  const walk = (node: Element): HTMLElement | null => {
    if (node.matches?.(handleSel) || node.hasAttribute('data-oasis-root') || node === trigger) return null;
    if (isScrollBody(node)) return node;
    for (let i = 0; i < node.children.length; i++) {
      const found = walk(node.children[i]);
      if (found) return found;
    }
    return null;
  };

  for (let i = 0; i < panel.children.length; i++) {
    const body = walk(panel.children[i]);
    if (body) return { contentHost: body, customizeTrigger: trigger };
  }
  return { contentHost: panel, customizeTrigger: trigger };
}
