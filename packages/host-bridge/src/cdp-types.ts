import type { RpcRegistry } from './rpc-registry.js';
import type { ScopeBridgeResult } from './scope-bridge.js';
import type { CdpSession } from './cdp-session.js';

export interface DevToolsTarget {
  id: string;
  type: string;
  title: string;
  url: string;
  webSocketDebuggerUrl?: string;
}

export interface WslRelayEndpoint { host: string; port: number; }
export interface WslRelayAdapter {
  endpointFor(port: number): Promise<WslRelayEndpoint>;
  rewriteTargets(targets: DevToolsTarget[], port: number): DevToolsTarget[];
  close(): Promise<void> | void;
}

export interface AttachedTarget {
  target: DevToolsTarget;
  kind: 'hub' | 'swarm';
  origin: string;
  session: CdpSession;
  scriptId: string | null;
  scopeStatus: ScopeBridgeResult | null;
  unsubscribe: () => void;
}

export interface CdpDiagnosticEvent {
  level: 'info' | 'warn' | 'error';
  code: string;
  message: string;
  meta?: Record<string, unknown>;
}

export interface TargetManagerOptions {
  portFile?: string;
  rpcRegistry: RpcRegistry;
  bindingName?: string;
  buildHubInjectionSource: (ctx: { origin: string; target: DevToolsTarget }) => string;
  buildSwarmInjectionSource?: (ctx: { origin: string; target: DevToolsTarget }) => string;
  enableScopeBridge?: boolean;
  wslRelay?: WslRelayAdapter;
  pollIntervalMs?: number;
  reloadDebounceMs?: number;
  onStatus?: (message: string) => void;
  onDiagnostic?: (event: CdpDiagnosticEvent) => void;
  onTargetAttached?: (entry: AttachedTarget) => void;
  onTargetDetached?: (targetId: string) => void;
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function classifyTarget(target: DevToolsTarget): { kind: 'hub' | 'swarm'; origin: string } | null {
  if (target.type !== 'page' || !target.webSocketDebuggerUrl) return null;
  let parsed: URL;
  try { parsed = new URL(target.url); } catch { return null; }
  const title = (target.title || '').toLowerCase();
  if (parsed.pathname.startsWith('/local-html/') || parsed.pathname.startsWith('/studio')) return null;
  if (parsed.pathname === '/' && (title === 'oasis' || title.startsWith('oasis ') || title.startsWith('oasis ·')) && !title.includes('antigravity')) return null;
  const isLoopback = (parsed.protocol === 'http:' || parsed.protocol === 'https:') && LOOPBACK_HOSTS.has(parsed.hostname);
  const isTrustedOrigin = isLoopback || parsed.protocol === 'vscode-file:' || parsed.protocol === 'app:';
  if ((title.includes('swarm') || parsed.pathname.includes('/swarm')) && isTrustedOrigin) {
    return { kind: 'swarm', origin: parsed.origin };
  }
  // Antigravity code-editor / VS Code workbench windows: theme + Ghostty/Neovim typography & ligatures only.
  if (parsed.protocol === 'vscode-file:' && parsed.pathname.includes('workbench')) {
    return { kind: 'swarm', origin: parsed.origin };
  }
  const isHubPath =
    title.includes('antigravity') || parsed.pathname === '/' || parsed.pathname.startsWith('/c/') ||
    parsed.pathname.includes('/conversation') || parsed.pathname === '/customizations' ||
    parsed.pathname === '/automations' || parsed.pathname === '/oasis';
  if (isTrustedOrigin && isHubPath) {
    return { kind: 'hub', origin: parsed.origin };
  }
  return null;
}

export async function fetchDevToolsTargets(
  port: number,
  wslRelay?: WslRelayAdapter,
): Promise<{ targets: DevToolsTarget[] | null; usingWslRelay: boolean }> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
      signal: AbortSignal.timeout(wslRelay ? 1800 : 4500),
    });
    if (res.ok) {
      const data = (await res.json()) as unknown;
      if (Array.isArray(data)) return { targets: data as DevToolsTarget[], usingWslRelay: false };
    }
  } catch {
    if (!wslRelay) throw new Error(`CDP HTTP endpoint unreachable on 127.0.0.1:${port}`);
  }
  if (wslRelay) {
    const ep = await wslRelay.endpointFor(port);
    const res = await fetch(`http://${ep.host}:${ep.port}/json/list`, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) throw new Error(`WSL CDP relay returned ${res.status}`);
    return { targets: wslRelay.rewriteTargets((await res.json()) as DevToolsTarget[], port), usingWslRelay: true };
  }
  return { targets: null, usingWslRelay: false };
}
