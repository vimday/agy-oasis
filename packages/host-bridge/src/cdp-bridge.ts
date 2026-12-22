import { sendHostReply } from './rpc-registry.js';
import { probeClosureScope, teardownScopeBridge, type ScopeBridgeResult } from './scope-bridge.js';
import { CdpSession, antigravityUserDataDir, readActiveDebugPort, resolveDevToolsPortFile, type UserDataDirOptions } from './cdp-session.js';
import {
  classifyTarget, fetchDevToolsTargets, type AttachedTarget, type CdpDiagnosticEvent,
  type DevToolsTarget, type TargetManagerOptions, type WslRelayAdapter, type WslRelayEndpoint,
} from './cdp-types.js';

export {
  CdpSession, antigravityUserDataDir, classifyTarget, readActiveDebugPort, resolveDevToolsPortFile,
  type AttachedTarget, type CdpDiagnosticEvent, type DevToolsTarget, type TargetManagerOptions,
  type UserDataDirOptions, type WslRelayAdapter, type WslRelayEndpoint,
};

interface CdpEvalResult {
  result?: { value?: unknown };
  exceptionDetails?: { text?: string; exception?: { description?: string } };
}

/**
 * Manages CDP discovery (`DevToolsActivePort`), Hub + Swarm target attachment,
 * hard-reload re-probing, RPC binding dispatch, WSL2 relay fallback, and clean teardown.
 */
export class TargetManager {
  private readonly opts: TargetManagerOptions;
  private readonly attached = new Map<string, AttachedTarget>();
  private readonly connectingIds = new Set<string>();
  private readonly reloadingIds = new Set<string>();
  private readonly bindingName: string;
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling = false;
  private stopped = false;
  private debugPortReached = false;
  private lastError = '';
  private usingWslRelay = false;

  constructor(opts: TargetManagerOptions) {
    this.opts = opts;
    this.bindingName = opts.bindingName ?? '__agyOasisHost';
  }

  private emitDiag(level: CdpDiagnosticEvent['level'], code: string, message: string, meta?: Record<string, unknown>): void {
    try { this.opts.onDiagnostic?.({ level, code, message, meta }); } catch {}
  }

  start(): void {
    this.stopped = false;
    void this.pollOnce();
    const interval = Math.max(1000, this.opts.pollIntervalMs ?? 4000);
    this.timer = setInterval(() => void this.pollOnce(), interval);
    this.timer.unref?.();
  }

  getHealth() {
    let hubs = 0, swarms = 0, degraded = 0;
    let scopeMode: 'callframe' | 'scopes' | 'degraded-sidecar-only' = 'degraded-sidecar-only';
    for (const entry of this.attached.values()) {
      if (entry.kind === 'hub') {
        hubs += 1;
        if (entry.scopeStatus?.mode === 'callframe') scopeMode = 'callframe';
        else if (entry.scopeStatus?.mode === 'scopes' && scopeMode !== 'callframe') scopeMode = 'scopes';
      } else swarms += 1;
      if (entry.scopeStatus && !entry.scopeStatus.ok) degraded += 1;
    }
    return {
      debugPortReached: this.debugPortReached, connectedHubs: hubs, connectedSwarms: swarms,
      degradedTargets: degraded, scopeMode, usingWslRelay: this.usingWslRelay, lastError: this.lastError,
    };
  }

  getAttachedHubIds(): string[] {
    return [...this.attached.values()].filter((e) => e.kind === 'hub' && e.session.isOpen()).map((e) => e.target.id);
  }

  async bringToFront(targetId: string): Promise<boolean> {
    const entry = this.attached.get(targetId);
    if (!entry || !entry.session.isOpen()) return false;
    try { await entry.session.send('Page.bringToFront', {}, 2500); return true; } catch { return false; }
  }

  private async evaluateEntry(
    entry: AttachedTarget,
    expression: string,
    opts: { awaitPromise?: boolean; timeoutMs?: number } = {},
  ): Promise<unknown> {
    try {
      const res = (await entry.session.send(
        'Runtime.evaluate',
        { expression, returnByValue: true, awaitPromise: Boolean(opts.awaitPromise), silent: true },
        opts.timeoutMs ?? 8000,
      )) as CdpEvalResult | undefined;
      if (res?.exceptionDetails) {
        const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Runtime.evaluate exception';
        this.emitDiag('error', 'CDP_EVAL_EXCEPTION', desc, { targetId: entry.target.id });
        return null;
      }
      return res?.result?.value ?? null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emitDiag('error', 'CDP_EVAL_ERROR', msg, { targetId: entry.target.id });
      return null;
    }
  }

  async evaluateTarget(
    targetId: string,
    expression: string,
    opts: { awaitPromise?: boolean; timeoutMs?: number } = {},
  ): Promise<unknown> {
    const entry = this.attached.get(targetId);
    if (!entry || !entry.session.isOpen()) return null;
    return this.evaluateEntry(entry, expression, opts);
  }

  async bridgeScope(targetId?: string, force = false): Promise<ScopeBridgeResult | null> {
    const entry = (targetId ? this.attached.get(targetId) : undefined) ?? [...this.attached.values()].find((e) => e.kind === 'hub');
    if (!entry) return null;
    if (!force && entry.scopeStatus?.ok) return entry.scopeStatus;
    const status = await probeClosureScope(entry.session, { origin: entry.origin, forceRescan: force });
    entry.scopeStatus = status;
    return status;
  }

  async evaluateFirstHub(
    expression: string,
    optsOrAwait: boolean | { awaitPromise?: boolean; timeoutMs?: number } = false,
  ): Promise<unknown> {
    const opts = typeof optsOrAwait === 'boolean' ? { awaitPromise: optsOrAwait } : optsOrAwait;
    for (const entry of this.attached.values()) {
      if (entry.kind !== 'hub' || !entry.session.isOpen()) continue;
      return this.evaluateEntry(entry, expression, opts);
    }
    return null;
  }

  async broadcastEvaluate(expression: string, kind: 'hub' | 'swarm' | 'all' = 'all'): Promise<void> {
    const tasks: Promise<unknown>[] = [];
    for (const entry of this.attached.values()) {
      if (kind !== 'all' && entry.kind !== kind) continue;
      if (!entry.session.isOpen()) continue;
      tasks.push(entry.session.send('Runtime.evaluate', { expression }).catch(() => {}));
    }
    await Promise.allSettled(tasks);
  }

  async pollOnce(): Promise<void> {
    if (this.stopped || this.polling) return;
    this.polling = true;
    try {
      const port = readActiveDebugPort(resolveDevToolsPortFile({ portFile: this.opts.portFile }));
      if (!port) {
        const hadPortOrTargets = this.debugPortReached || this.attached.size > 0;
        this.debugPortReached = false;
        this.lastError = 'DevToolsActivePort unavailable (sidecar-only mode)';
        if (this.attached.size > 0) { for (const [id, entry] of [...this.attached]) this.detachEntry(id, entry); }
        if (hadPortOrTargets) this.emitDiag('warn', 'CDP_PORT_LOST', this.lastError);
        return;
      }

      const fetched = await fetchDevToolsTargets(port, this.opts.wslRelay);
      this.usingWslRelay = fetched.usingWslRelay;
      const targets = fetched.targets;
      if (this.stopped || !targets) return;
      this.debugPortReached = true;
      this.lastError = '';

      const activeIds = new Set<string>();
      const toAttach: Array<{ target: DevToolsTarget; kind: 'hub' | 'swarm'; origin: string }> = [];
      for (const target of targets) {
        const classified = classifyTarget(target);
        if (!classified) continue;
        activeIds.add(target.id);
        const existing = this.attached.get(target.id);
        if (existing && existing.session.isOpen() && existing.session.endpoint === target.webSocketDebuggerUrl) continue;
        if (this.connectingIds.has(target.id)) continue;
        if (existing) this.detachEntry(target.id, existing);
        toAttach.push({ target, kind: classified.kind, origin: classified.origin });
      }

      if (toAttach.length > 0) {
        await Promise.allSettled(toAttach.map((t) => this.attachTarget(t.target, t.kind, t.origin)));
      }

      for (const [id, entry] of [...this.attached]) {
        if (!activeIds.has(id) || !entry.session.isOpen()) this.detachEntry(id, entry);
      }
    } catch (err) {
      for (const [id, entry] of [...this.attached]) {
        if (!entry.session.isOpen()) this.detachEntry(id, entry);
      }
      this.lastError = err instanceof Error ? err.message : String(err);
      this.emitDiag('warn', 'CDP_POLL_ERROR', this.lastError);
    } finally {
      this.polling = false;
    }
  }

  private detachEntry(id: string, entry: AttachedTarget): void {
    this.reloadingIds.delete(id);
    entry.unsubscribe();
    entry.session.close();
    this.attached.delete(id);
    this.opts.onTargetDetached?.(id);
  }

  private async attachTarget(target: DevToolsTarget, kind: 'hub' | 'swarm', origin: string): Promise<void> {
    if (!target.webSocketDebuggerUrl || this.stopped || this.connectingIds.has(target.id)) return;
    this.connectingIds.add(target.id);
    let session: CdpSession | null = null;
    let unsubscribe: (() => void) | null = null;
    try {
      session = await CdpSession.connect(target.webSocketDebuggerUrl);
      if (this.stopped) { session.close(); return; }

      let reloadTimer: ReturnType<typeof setTimeout> | null = null;
      const scheduleHubReload = () => {
        if (this.stopped || kind !== 'hub' || reloadTimer !== null || this.reloadingIds.has(target.id)) return;
        reloadTimer = setTimeout(() => {
          reloadTimer = null;
          const cur = this.attached.get(target.id);
          if (this.stopped || !cur || !cur.session.isOpen() || this.reloadingIds.has(target.id)) return;
          this.reloadingIds.add(target.id);
          void (async () => {
            try {
              if (this.opts.enableScopeBridge !== false) {
                cur.scopeStatus = await probeClosureScope(cur.session, { origin: cur.origin }).catch(() => cur.scopeStatus);
              }
              const fresh = this.opts.buildHubInjectionSource({ origin: cur.origin, target: cur.target });
              if (fresh) await this.evaluateEntry(cur, fresh, { timeoutMs: 8000 });
              this.opts.onTargetAttached?.(cur);
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              this.emitDiag('error', 'CDP_RELOAD_ERROR', msg, { targetId: target.id });
            } finally {
              this.reloadingIds.delete(target.id);
            }
          })();
        }, 280);
        reloadTimer.unref?.();
      };

      const activeSession = session;
      const rawUnsub = activeSession.onEvent((evt) => {
        if (evt.method === 'Runtime.bindingCalled') {
          const name = evt.params?.name;
          const payloadStr = evt.params?.payload;
          const contextId = typeof evt.params?.executionContextId === 'number' ? evt.params.executionContextId : undefined;
          if (kind === 'hub' && name === this.bindingName && typeof payloadStr === 'string') {
            void this.handleBindingCall(activeSession, target.id, origin, contextId, payloadStr);
          }
          return;
        }
        if (kind !== 'hub') return;
        if (evt.method === 'Page.frameNavigated') {
          const frame = evt.params?.frame as { parentId?: string } | undefined;
          if (!frame?.parentId) scheduleHubReload();
        } else if (evt.method === 'Runtime.executionContextCreated') {
          const ctx = evt.params?.context as { auxData?: { isDefault?: boolean; type?: string } } | undefined;
          if (ctx?.auxData?.isDefault && ctx.auxData.type === 'default' && this.attached.has(target.id)) {
            scheduleHubReload();
          }
        }
      });
      unsubscribe = () => {
        if (reloadTimer !== null) { clearTimeout(reloadTimer); reloadTimer = null; }
        rawUnsub();
      };

      // Only the trusted Antigravity hub receives the RPC binding; swarm renderers are theme-only.
      await Promise.all([
        activeSession.send('Runtime.enable'), activeSession.send('Page.enable'),
        ...(kind === 'hub' ? [activeSession.send('Runtime.addBinding', { name: this.bindingName })] : []),
      ]);
      let scopeStatus: ScopeBridgeResult | null = null;
      if (kind === 'hub' && this.opts.enableScopeBridge !== false) scopeStatus = await probeClosureScope(activeSession, { origin });
      const source = kind === 'hub' ? this.opts.buildHubInjectionSource({ origin, target }) : this.opts.buildSwarmInjectionSource?.({ origin, target }) ?? '';
      let scriptId: string | null = null;
      if (source) {
        const evalRes = (
          kind === 'swarm'
            ? (await Promise.all([
                activeSession.send('Page.addScriptToEvaluateOnNewDocument', { source }).then((r) => {
                  const id = (r as { identifier?: string } | undefined)?.identifier;
                  scriptId = typeof id === 'string' ? id : null;
                }),
                activeSession.send('Runtime.evaluate', { expression: source }),
              ]))[1]
            : await activeSession.send('Runtime.evaluate', { expression: source })
        ) as CdpEvalResult | undefined;
        if (evalRes?.exceptionDetails) {
          const desc = evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text || 'Injection exception';
          this.emitDiag('error', 'CDP_INJECT_EXCEPTION', desc, { targetId: target.id, kind });
        }
      }
      if (this.stopped) { unsubscribe?.(); activeSession.close(); return; }
      const entry: AttachedTarget = { target, kind, origin, session: activeSession, scriptId, scopeStatus, unsubscribe };
      this.attached.set(target.id, entry);
      this.opts.onStatus?.(`Attached ${kind} target ${target.id}`);
      this.emitDiag('info', 'CDP_ATTACHED', `Attached ${kind} target ${target.id}`, { targetId: target.id, kind });
      this.opts.onTargetAttached?.(entry);
    } catch (err) {
      unsubscribe?.();
      session?.close();
      this.lastError = err instanceof Error ? err.message : String(err);
      this.emitDiag('error', 'CDP_ATTACH_ERROR', this.lastError, { targetId: target.id, kind });
    } finally {
      this.connectingIds.delete(target.id);
    }
  }

  private async handleBindingCall(
    session: CdpSession, targetId: string, origin: string, contextId: number | undefined, payloadStr: string,
  ): Promise<void> {
    let req: { id?: string | number; method?: string; params?: unknown };
    try { req = JSON.parse(payloadStr) as { id?: string | number; method?: string; params?: unknown }; } catch { return; }
    if (req.id === undefined || typeof req.method !== 'string') return;
    const reply = await this.opts.rpcRegistry.dispatch(req.method, req.params, { targetId, origin, executionContextId: contextId });
    await sendHostReply(session, contextId, req.id, reply).catch(() => {});
  }

  async teardownAll(options: { purge?: boolean; timeoutMs?: number } = {}): Promise<void> {
    this.stopped = true;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const entries = [...this.attached.values()];
    this.attached.clear();
    this.reloadingIds.clear();

    const cleanupTasks = entries.map(async (entry) => {
      entry.unsubscribe();
      this.opts.onTargetDetached?.(entry.target.id);
      const tasks: Promise<unknown>[] = [];
      if (entry.scriptId) {
        tasks.push(entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId }, 1200).catch(() => {}));
      }
      const disposeArg = options.purge ? '{ purge: true }' : '';
      const disposeExpr = `(() => { try { globalThis.__OasisStage?.teardownAll?.(); } catch {} try { delete globalThis.__OasisStage; } catch {} try { globalThis.__agyOasisStage?.dispose?.(${disposeArg}); } catch {} try { globalThis.__agyOasisI18n?.dispose?.(); } catch {} try { globalThis.__agyOasisTheme?.dispose?.(); } catch {} })()`;
      tasks.push(entry.session.send('Runtime.evaluate', { expression: disposeExpr }, 1200).catch(() => {}));
      tasks.push(teardownScopeBridge(entry.session));
      try { await Promise.allSettled(tasks); } finally { entry.session.close(); }
    });

    await Promise.race([
      Promise.allSettled(cleanupTasks),
      new Promise<void>((resolve) => { setTimeout(resolve, options.timeoutMs ?? 2000).unref?.(); }),
    ]);
    if (this.opts.wslRelay) { try { await this.opts.wslRelay.close(); } catch {} }
  }
}
