import type { CdpSession } from './cdp-session.js';
import type { AttachedTarget } from './cdp-types.js';
import { teardownScopeBridge } from './scope-bridge.js';

export interface CdpEvalResult {
  result?: { value?: unknown };
  exceptionDetails?: { text?: string; exception?: { description?: string } };
}

export interface CoalescedReloaderOptions {
  debounceMs?: number;
  onReload: () => Promise<void>;
  onError?: (err: unknown) => void;
}

export interface CoalescedReloader {
  trigger(): void;
  dispose(): void;
  isRunning(): boolean;
  hasPending(): boolean;
}

/**
 * Coalesces bursts of hub navigation/context events into a single debounced reload.
 * Events arriving while a reload is in flight mark `pending = true` instead of being
 * dropped, guaranteeing one trailing reload once the in-flight pass settles.
 */
export function createCoalescedReloader(opts: CoalescedReloaderOptions): CoalescedReloader {
  const debounceMs = Math.max(0, opts.debounceMs ?? 280);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  let pending = false;
  let disposed = false;

  const schedule = () => {
    if (disposed || timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      void run();
    }, debounceMs);
    timer.unref?.();
  };

  const run = async () => {
    if (disposed || running) return;
    running = true;
    pending = false;
    try {
      await opts.onReload();
    } catch (err) {
      opts.onError?.(err);
    } finally {
      running = false;
      if (!disposed && pending) {
        pending = false;
        schedule();
      }
    }
  };

  return {
    trigger(): void {
      if (disposed) return;
      if (running) {
        pending = true;
        return;
      }
      schedule();
    },
    dispose(): void {
      disposed = true;
      pending = false;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    isRunning: () => running,
    hasPending: () => pending,
  };
}

export interface BindTargetSessionOptions {
  session: CdpSession;
  targetId: string;
  kind: 'hub' | 'swarm';
  origin: string;
  bindingName: string;
  debounceMs?: number;
  getMainFrameId?: () => string | null;
  onMainFrameId?: (frameId: string) => void;
  isStale: () => boolean;
  isCurrentAttached: () => boolean;
  onBindingCall: (contextId: number | undefined, payload: string) => void;
  onBindingDropped?: (reason: string) => void;
  onReload: () => Promise<void>;
  onSessionClosed: () => void;
}

export function bindTargetSessionEvents(opts: BindTargetSessionOptions): () => void {
  const reloader = opts.kind === 'hub'
    ? createCoalescedReloader({ debounceMs: opts.debounceMs ?? 280, onReload: opts.onReload })
    : null;
  const defaultCtxByFrame = new Map<string, number>();
  const nonMainContexts = new Set<number>();
  const rawUnsub = opts.session.onEvent((evt) => {
    if (opts.isStale()) return;
    if (evt.method === 'Runtime.executionContextsCleared') {
      defaultCtxByFrame.clear();
      nonMainContexts.clear();
      return;
    }
    if (evt.method === 'Runtime.executionContextDestroyed') {
      const deadId = typeof evt.params?.executionContextId === 'number' ? evt.params.executionContextId : -1;
      nonMainContexts.delete(deadId);
      for (const [fid, cid] of defaultCtxByFrame) {
        if (cid === deadId) defaultCtxByFrame.delete(fid);
      }
      return;
    }
    if (evt.method === 'Runtime.bindingCalled') {
      const name = evt.params?.name;
      const payloadStr = evt.params?.payload;
      const contextId = typeof evt.params?.executionContextId === 'number' ? evt.params.executionContextId : undefined;
      if (opts.kind === 'hub' && name === opts.bindingName && typeof payloadStr === 'string') {
        const mainId = opts.getMainFrameId?.() ?? null;
        const mainCtx = mainId ? defaultCtxByFrame.get(mainId) : undefined;
        // Strictly fail-closed: only accept calls from the verified main-frame default execution context.
        if (contextId === undefined || mainCtx === undefined || contextId !== mainCtx || nonMainContexts.has(contextId)) {
          opts.onBindingDropped?.(`ctx=${String(contextId)} mainId=${String(mainId)} mainCtx=${String(mainCtx)}`);
          return;
        }
        opts.onBindingCall(contextId, payloadStr);
      }
      return;
    }
    if (evt.method === 'Runtime.executionContextCreated') {
      const ctx = evt.params?.context as { id?: number; auxData?: { isDefault?: boolean; type?: string; frameId?: string } } | undefined;
      const ctxId = typeof ctx?.id === 'number' ? ctx.id : undefined;
      const mainId = opts.getMainFrameId?.() ?? null;
      const frameId = ctx?.auxData?.frameId;
      const isDefault = Boolean(ctx?.auxData?.isDefault && (!ctx.auxData.type || ctx.auxData.type === 'default'));
      if (ctxId !== undefined) {
        if (isDefault && frameId) {
          defaultCtxByFrame.set(frameId, ctxId);
          if (mainId && frameId !== mainId) nonMainContexts.add(ctxId);
          else nonMainContexts.delete(ctxId);
        } else {
          nonMainContexts.add(ctxId);
        }
      }
      // Sidecar iframes also get default contexts. If getFrameTree timed out,
      // wait for a top-level navigation to establish the main frame ID.
      if (reloader && opts.isCurrentAttached() && isDefault && mainId && frameId === mainId) {
        reloader.trigger();
      }
      return;
    }
    if (evt.method === 'Page.frameNavigated') {
      const frame = evt.params?.frame as { id?: string; parentId?: string } | undefined;
      if (frame?.id && !frame.parentId) {
        const prevMain = opts.getMainFrameId?.() ?? null;
        if (prevMain && prevMain !== frame.id) defaultCtxByFrame.delete(prevMain);
        opts.onMainFrameId?.(frame.id);
        for (const [fid, cid] of defaultCtxByFrame) {
          if (fid !== frame.id) nonMainContexts.add(cid);
          else nonMainContexts.delete(cid);
        }
        if (reloader && opts.isCurrentAttached()) reloader.trigger();
      }
    }
  });
  const unsubClose = opts.session.onClose(() => opts.onSessionClosed());
  return () => { reloader?.dispose(); unsubClose(); rawUnsub(); };
}

export async function injectTargetSource(
  session: CdpSession,
  kind: 'hub' | 'swarm',
  source: string,
): Promise<{ scriptId: string | null; exception?: string }> {
  if (!source) return { scriptId: null };
  let scriptId: string | null = null;
  let evalRes: CdpEvalResult | undefined;
  if (kind === 'swarm') {
    const [addOutcome, evalOutcome] = await Promise.allSettled([
      session.send('Page.addScriptToEvaluateOnNewDocument', { source }),
      session.send('Runtime.evaluate', { expression: source }),
    ]);
    if (addOutcome.status === 'fulfilled') {
      const id = (addOutcome.value as { identifier?: string } | undefined)?.identifier;
      scriptId = typeof id === 'string' ? id : null;
    }
    if (evalOutcome.status === 'rejected') {
      if (scriptId) {
        await session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId }, 1200).catch(() => {});
      }
      throw evalOutcome.reason;
    }
    if (addOutcome.status === 'rejected') throw addOutcome.reason;
    evalRes = evalOutcome.value as CdpEvalResult | undefined;
  } else {
    evalRes = (await session.send('Runtime.evaluate', { expression: source, returnByValue: true })) as CdpEvalResult | undefined;
  }
  const returnedErr = typeof evalRes?.result?.value === 'string' && evalRes.result.value.trim() ? evalRes.result.value : undefined;
  const exception = evalRes?.exceptionDetails
    ? evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text || 'Injection exception'
    : returnedErr;
  return { scriptId, exception };
}

export async function disposeAttachedTarget(
  entry: AttachedTarget,
  options: { purge?: boolean; stageToken?: string; timeoutMs?: number } = {},
  onDetached?: (targetId: string) => void,
): Promise<void> {
  entry.unsubscribe();
  onDetached?.(entry.target.id);
  const tMs = Math.min(1200, Math.max(100, options.timeoutMs ?? 1200));
  const tasks: Promise<unknown>[] = [];
  if (entry.scriptId) {
    tasks.push(entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId }, tMs).catch(() => {}));
  }
  const disposeArg = options.purge ? '{ purge: true }' : '';
  const tokGuard = options.stageToken ? `if (globalThis.__OasisStageToken && globalThis.__OasisStageToken !== ${JSON.stringify(options.stageToken)}) return;` : '';
  const disposeExpr = `(() => { ${tokGuard} try { globalThis.__agyOasisDisposeRpc?.(); } catch {} try { globalThis.__OasisStage?.teardownAll?.(); } catch {} try { delete globalThis.__OasisStage; delete globalThis.OasisStudio; delete globalThis.__OasisStudioToken; } catch {} try { globalThis.__agyOasisStage?.dispose?.(${disposeArg}); } catch {} try { globalThis.__agyOasisI18n?.dispose?.(); } catch {} try { globalThis.__agyOasisTheme?.dispose?.(); } catch {} })()`;
  tasks.push(entry.session.send('Runtime.evaluate', { expression: disposeExpr }, tMs).catch(() => {}));
  tasks.push(teardownScopeBridge(entry.session, undefined, options.stageToken, tMs));
  try { await Promise.allSettled(tasks); } finally { entry.session.close(); }
}
