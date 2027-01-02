import type { CdpEvalSender } from './rpc-registry.js';
import { buildEvalParams, exportViaScopesFallback, withCreateFileRoutePause } from './scope-pause.js';

const VALID_IDENT_RE = /^[A-Za-z_$][\w$]*$/;
const DECL_SCAN_RE = /(?:^|[;{}\n])\s*(?:var|let|const|function|class)\s+([A-Za-z_$][\w$]*)/g;
const MAX_MAIN_BUNDLE_BYTES = 18 * 1024 * 1024;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

const RESERVED_IDENTIFIERS = new Set([
  'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete',
  'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if',
  'implements', 'import', 'in', 'instanceof', 'interface', 'let', 'new', 'null', 'package',
  'private', 'protected', 'public', 'return', 'static', 'super', 'switch', 'this', 'throw',
  'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'arguments',
]);

const DEFAULT_BATCH_SIZE = 4000;
const mainDeclCache = new Map<string, string[]>();

export interface CdpEvent {
  method: string;
  params?: Record<string, unknown>;
}

export interface ScopeBridgeClient extends CdpEvalSender {
  onEvent(handler: (event: CdpEvent) => void): () => void;
}

export interface ScopeFingerprint {
  anchorKind: 'createFileRoute' | 'router' | 'reactFiber' | 'none';
  hasCreateFileRoute: boolean;
  clientVersion: string;
}

export interface ScopeBridgeResult {
  ok: boolean;
  mode: 'callframe' | 'scopes' | 'degraded-sidecar-only';
  exported: number;
  fingerprint: ScopeFingerprint;
  reason?: string;
}

export interface HookInstallResult {
  ok: boolean;
  hooked: string[];
  reused: string[];
  failed: string[];
  degraded: boolean;
  reason?: string;
}

export interface ScopeProbeOptions {
  origin?: string;
  contextId?: number;
  declaredNames?: string[];
  pauseTimeoutMs?: number;
  batchSize?: number;
  forceRescan?: boolean;
  /** Permit V8 Debugger pause + `createFileRoute` probe (off on passive Hub attach/reload). */
  allowDebuggerPause?: boolean;
}

const FINGERPRINT_EXPRESSION = `(() => {
  const hasCfr = typeof globalThis.createFileRoute === 'function';
  let anchorKind = 'none';
  if (hasCfr || typeof globalThis.createLazyFileRoute === 'function') anchorKind = 'createFileRoute';
  else if (typeof globalThis.__TSR_ROUTER__?.options?.routeTree?.options?.component === 'function') anchorKind = 'router';
  else if (typeof document !== 'undefined' && document.getElementById('root')) anchorKind = 'reactFiber';
  const ua = typeof navigator === 'object' ? String(navigator?.userAgent || '') : '';
  const clientVersion = ua.match(/Antigravity\\/([0-9.]+)/)?.[1] || '';
  return { anchorKind, hasCreateFileRoute: hasCfr, clientVersion };
})()`;

export function sanitizeDeclaredNames(declaredNames: readonly string[] = []): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of declaredNames) {
    if (typeof raw !== 'string' || seen.has(raw)) continue;
    if (!VALID_IDENT_RE.test(raw) || RESERVED_IDENTIFIERS.has(raw)) continue;
    if (raw.startsWith('__agy') || raw.startsWith('__oasis')) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

/**
 * Safely scans top-level JS declarations from a loopback renderer's `/main.js` bundle
 * and caches the identifier list per origin for zero-overhead `callframe` scope bridging.
 */
export async function scanMainBundleDeclarations(origin: string, force = false): Promise<string[]> {
  if (!origin) return [];
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return [];
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !LOOPBACK_HOSTS.has(parsed.hostname)) {
    return [];
  }
  const key = parsed.origin;
  if (!force && mainDeclCache.has(key)) return mainDeclCache.get(key)!;

  try {
    const res = await fetch(`${key}/main.js`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return [];
    const contentLen = Number(res.headers.get('content-length') || 0);
    if (contentLen > MAX_MAIN_BUNDLE_BYTES) return [];
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_MAIN_BUNDLE_BYTES) return [];

    const found: string[] = [];
    DECL_SCAN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = DECL_SCAN_RE.exec(text)) !== null) {
      if (m[1]) found.push(m[1]);
      if (found.length >= 24_000) break;
    }
    const clean = sanitizeDeclaredNames(found);
    mainDeclCache.set(key, clean);
    return clean;
  } catch {
    return [];
  }
}

/**
 * Probes the host renderer for Antigravity's Closure scope and exports symbols
 * onto `globalThis.__oasisScopeExports`. Automatically degrades to
 * `degraded-sidecar-only` without throwing if the host bundle layout shifts.
 */
export async function probeClosureScope(
  client: ScopeBridgeClient,
  options: ScopeProbeOptions = {},
): Promise<ScopeBridgeResult> {
  let fingerprint: ScopeFingerprint = {
    anchorKind: 'none',
    hasCreateFileRoute: false,
    clientVersion: '',
  };

  try {
    const fpRes = (await client.send(
      'Runtime.evaluate',
      buildEvalParams(FINGERPRINT_EXPRESSION, options.contextId, { returnByValue: true, silent: true }),
    )) as { result?: { value?: ScopeFingerprint } };
    if (fpRes?.result?.value) fingerprint = fpRes.result.value;
  } catch {
    return {
      ok: false,
      mode: 'degraded-sidecar-only',
      exported: 0,
      fingerprint,
      reason: 'fingerprint_eval_failed',
    };
  }

  const allowPause = options.allowDebuggerPause !== false;
  let names = allowPause ? sanitizeDeclaredNames(options.declaredNames) : [];
  if (allowPause && fingerprint.hasCreateFileRoute && names.length === 0 && options.origin) {
    names = await scanMainBundleDeclarations(options.origin, Boolean(options.forceRescan));
  }

  if (allowPause && fingerprint.hasCreateFileRoute && names.length > 0) {
    const step = Math.max(250, options.batchSize ?? DEFAULT_BATCH_SIZE);
    const paused = await withCreateFileRoutePause(
      client,
      { contextId: options.contextId, pauseTimeoutMs: options.pauseTimeoutMs, probePath: '/__oasis_scope_probe' },
      async (topFrame) => {
        let count = 0;
        for (let i = 0; i < names.length; i += step) {
          const slice = names.slice(i, i + step);
          const init =
            i === 0
              ? 'const __o=globalThis.__oasisScopeExports=Object.create(null);'
              : 'const __o=globalThis.__oasisScopeExports||(globalThis.__oasisScopeExports=Object.create(null));';
          const body = slice.map((n) => `try{__s(${JSON.stringify(n)},${n})}catch{}`).join('');
          const expr = `(()=>{${init}const __s=(k,v)=>{if(v&&v!==globalThis&&v!==globalThis[k]&&(typeof v==='function'||(typeof v==='object'&&!Array.isArray(v))))__o[k]=v;};${body}return Object.keys(__o).length;})()`;
          const res = (await client.send('Debugger.evaluateOnCallFrame', {
            callFrameId: topFrame.callFrameId,
            expression: expr,
            returnByValue: true,
            silent: true,
          })) as { result?: { value?: number } };
          if (typeof res?.result?.value === 'number') count = res.result.value;
        }
        return count;
      },
    );
    if (paused.ok && paused.value > 0) {
      return { ok: true, mode: 'callframe', exported: paused.value, fingerprint };
    }
  }

  const fallback = await exportViaScopesFallback(client, options.contextId);
  if (fallback.ok) {
    return { ok: true, mode: 'scopes', exported: fallback.exported, fingerprint };
  }

  return {
    ok: false,
    mode: 'degraded-sidecar-only',
    exported: 0,
    fingerprint,
    reason: fallback.reason ?? 'scope_unavailable',
  };
}

/**
 * Removes all Oasis scope bridge globals from a renderer context cleanly.
 */
export async function teardownScopeBridge(client: CdpEvalSender, contextId?: number, stageToken?: string, timeoutMs = 1200): Promise<void> {
  const guard = stageToken ? `if (globalThis.__OasisStageToken && globalThis.__OasisStageToken !== ${JSON.stringify(stageToken)}) return;\n    ` : '';
  const expr = `(() => {
    ${guard}try { delete globalThis.__oasisScopeExports; } catch {}
    try { delete globalThis.__oasisScopeHooks; } catch {}
    try { delete globalThis.__oasisScopeOriginals; } catch {}
    try { delete globalThis.__oasisScopeTrampolines; } catch {}
  })()`;
  await client
    .send('Runtime.evaluate', buildEvalParams(expr, contextId, { returnByValue: true, silent: true }), timeoutMs)
    .catch(() => {});
}
