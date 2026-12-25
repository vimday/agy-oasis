import type { ScopeBridgeClient } from './scope-bridge.js';

const DEFAULT_PAUSE_TIMEOUT_MS = 4500;

export interface CallFrame {
  callFrameId: string;
  location?: { scriptId?: string; lineNumber?: number; columnNumber?: number };
  scopeChain?: Array<{ type?: string }>;
}

const ANCHOR_EXPRESSION = `(() => {
  if (typeof globalThis.createFileRoute === 'function') return globalThis.createFileRoute;
  if (typeof globalThis.createLazyFileRoute === 'function') return globalThis.createLazyFileRoute;
  const router = globalThis.__TSR_ROUTER__;
  if (typeof router?.options?.routeTree?.options?.component === 'function') {
    return router.options.routeTree.options.component;
  }
  const root = typeof document !== 'undefined' ? document.getElementById('root') : null;
  if (root) {
    const key = Object.keys(root).find((k) => k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$'));
    let node = key ? root[key]?.current || root[key] : null;
    for (let i = 0; i < 64 && node; i += 1) {
      if (typeof node.elementType === 'function') return node.elementType;
      node = node.child || node.sibling;
    }
  }
  return null;
})()`;

export function buildEvalParams(
  expression: string,
  contextId: number | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    expression,
    ...(typeof contextId === 'number' && Number.isInteger(contextId) ? { contextId } : {}),
    ...extra,
  };
}

export async function withCreateFileRoutePause<T>(
  client: ScopeBridgeClient,
  opts: { contextId?: number; pauseTimeoutMs?: number; probePath: string },
  onPaused: (topFrame: CallFrame) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; reason: string }> {
  const objectGroup = `__oasis_scope_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let debuggerEnabled = false;
  let breakpointId = '';
  let unsubscribe: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const cfrRes = (await client.send(
      'Runtime.evaluate',
      buildEvalParams(
        'typeof globalThis.createFileRoute === "function" ? globalThis.createFileRoute : null',
        opts.contextId,
        { returnByValue: false, silent: true, objectGroup },
      ),
    )) as { result?: { objectId?: string } };

    const cfrId = cfrRes?.result?.objectId;
    if (!cfrId) return { ok: false, reason: 'createFileRoute_missing' };

    const props = (await client.send('Runtime.getProperties', {
      objectId: cfrId,
      ownProperties: false,
      generatePreview: false,
    })) as {
      internalProperties?: Array<{
        name: string;
        value?: { value?: { scriptId?: string; lineNumber?: number; columnNumber?: number } };
      }>;
    };

    const fnLoc = props?.internalProperties?.find((p) => p.name === '[[FunctionLocation]]')?.value?.value;
    if (!fnLoc || fnLoc.scriptId == null || !Number.isInteger(fnLoc.lineNumber)) {
      return { ok: false, reason: 'function_location_missing' };
    }

    debuggerEnabled = true;
    await client.send('Debugger.enable', { maxScriptsCacheSize: 1 });
    const reqLoc: Record<string, unknown> = {
      scriptId: String(fnLoc.scriptId),
      lineNumber: fnLoc.lineNumber,
      ...(Number.isInteger(fnLoc.columnNumber) ? { columnNumber: fnLoc.columnNumber } : {}),
    };
    const bpRes = (await client.send('Debugger.setBreakpoint', { location: reqLoc })) as { breakpointId?: string };
    breakpointId = bpRes?.breakpointId ?? '';
    if (!breakpointId) return { ok: false, reason: 'breakpoint_failed' };

    let probeStarted = false;
    let handled = false;
    let value!: T;
    let err: unknown = null;

    const outcome = await new Promise<'paused' | 'timeout'>((resolve) => {
      timer = setTimeout(() => {
        probeStarted = false;
        resolve('timeout');
      }, Math.max(200, opts.pauseTimeoutMs ?? DEFAULT_PAUSE_TIMEOUT_MS));
      timer.unref?.();

      unsubscribe = client.onEvent((event) => {
        if (event.method !== 'Debugger.paused' || !probeStarted || handled) return;
        const params = event.params ?? {};
        const hitIds = Array.isArray(params.hitBreakpoints) ? (params.hitBreakpoints as string[]) : [];
        const frames = Array.isArray(params.callFrames) ? (params.callFrames as CallFrame[]) : [];
        const topFrame = frames[0];
        if (!topFrame || (hitIds.length > 0 && !hitIds.includes(breakpointId))) return;

        handled = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        void (async () => {
          let evalTimer: ReturnType<typeof setTimeout> | null = null;
          try {
            value = await Promise.race([
              onPaused(topFrame),
              new Promise<never>((_, rej) => { evalTimer = setTimeout(() => rej(new Error('paused_handler_timeout')), 4000); evalTimer.unref?.(); }),
            ]);
          } catch (e) {
            err = e;
          } finally {
            if (evalTimer) clearTimeout(evalTimer);
            if (breakpointId) {
              const id = breakpointId;
              breakpointId = '';
              await client.send('Debugger.removeBreakpoint', { breakpointId: id }).catch(() => {});
            }
            await client.send('Debugger.resume').catch(() => {});
            resolve('paused');
          }
        })();
      });

      probeStarted = true;
      void client
        .send(
          'Runtime.evaluate',
          buildEvalParams(`globalThis.createFileRoute(${JSON.stringify(opts.probePath)})`, opts.contextId, {
            returnByValue: false,
            silent: true,
          }),
        )
        .catch(() => {});
    });

    if (outcome !== 'paused') return { ok: false, reason: 'pause_timeout' };
    if (err) return { ok: false, reason: err instanceof Error ? err.message : 'handler_failed' };
    return { ok: true, value };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : 'pause_error' };
  } finally {
    if (timer) clearTimeout(timer);
    const off = unsubscribe as (() => void) | null;
    if (off) {
      try {
        off();
      } catch {}
    }
    if (breakpointId) await client.send('Debugger.removeBreakpoint', { breakpointId }).catch(() => {});
    if (debuggerEnabled) {
      await client.send('Debugger.resume').catch(() => {});
      await client.send('Debugger.disable').catch(() => {});
    }
    await client.send('Runtime.releaseObjectGroup', { objectGroup }).catch(() => {});
  }
}

export async function exportViaScopesFallback(
  client: ScopeBridgeClient,
  contextId: number | undefined,
): Promise<{ ok: boolean; exported: number; reason?: string }> {
  const objectGroup = `__oasis_scopes_fb_${Date.now()}`;
  try {
    const anchor = (await client.send(
      'Runtime.evaluate',
      buildEvalParams(ANCHOR_EXPRESSION, contextId, { returnByValue: false, silent: true, objectGroup }),
    )) as { result?: { objectId?: string } };
    const anchorId = anchor?.result?.objectId;
    if (!anchorId) return { ok: false, exported: 0, reason: 'anchor_missing' };

    const props = (await client.send('Runtime.getProperties', {
      objectId: anchorId,
      ownProperties: false,
      generatePreview: false,
    })) as { internalProperties?: Array<{ name: string; value?: { objectId?: string } }> };
    const scopesId = props?.internalProperties?.find((p) => p.name === '[[Scopes]]')?.value?.objectId;
    if (!scopesId) return { ok: false, exported: 0, reason: 'scopes_missing' };

    const scopeEntries = (await client.send('Runtime.getProperties', {
      objectId: scopesId,
      ownProperties: true,
      generatePreview: false,
    })) as {
      result?: Array<{ value?: { objectId?: string; description?: string } }>;
    };
    const closures = (scopeEntries?.result ?? []).filter(
      (entry) =>
        entry.value?.objectId &&
        typeof entry.value.description === 'string' &&
        entry.value.description.startsWith('Closure'),
    );
    if (!closures.length) return { ok: false, exported: 0, reason: 'closure_scope_missing' };

    const copied = (await client.send('Runtime.callFunctionOn', {
      objectId: anchorId,
      functionDeclaration: `function(...scopes) {
        const bag = Object.create(null);
        for (const s of scopes) {
          const obj = s && typeof s === 'object' && 'object' in s && s.object ? s.object : s;
          if (!obj) continue;
          for (const k of Object.keys(obj)) {
            if (k.startsWith('__agy') || k.startsWith('__oasis') || Object.hasOwn(bag, k)) continue;
            const desc = Object.getOwnPropertyDescriptor(obj, k);
            const v = desc && desc.value;
            if (typeof v === 'function' || (v && typeof v === 'object' && !Array.isArray(v))) bag[k] = v;
          }
        }
        const n = Object.keys(bag).length;
        if (n > 0) globalThis.__oasisScopeExports = bag;
        return n;
      }`,
      arguments: closures.map((c) => ({ objectId: c.value!.objectId })),
      returnByValue: true,
      silent: true,
    })) as { result?: { value?: unknown } };

    const exported = typeof copied?.result?.value === 'number' ? copied.result.value : 0;
    return exported > 0 ? { ok: true, exported } : { ok: false, exported: 0, reason: 'scope_copy_empty' };
  } catch (err) {
    return { ok: false, exported: 0, reason: err instanceof Error ? err.message : 'scopes_error' };
  } finally {
    await client.send('Runtime.releaseObjectGroup', { objectGroup }).catch(() => {});
  }
}
