import { sendHostReply } from './rpc-registry.js';
import { probeClosureScope, type ScopeBridgeResult } from './scope-bridge.js';
import { bindTargetSessionEvents, disposeAttachedTarget, injectTargetSource, type CdpEvalResult } from './cdp-reload.js';
import { CdpSession, antigravityUserDataDir, readActiveDebugPort, resolveDevToolsPortFile, type UserDataDirOptions } from './cdp-session.js';
import { classifyTarget, fetchDevToolsTargets, type AttachedTarget, type CdpDiagnosticEvent, type DevToolsTarget, type TargetManagerOptions, type WslRelayAdapter, type WslRelayEndpoint } from './cdp-types.js';
export { CdpSession, antigravityUserDataDir, classifyTarget, readActiveDebugPort, resolveDevToolsPortFile, type AttachedTarget, type CdpDiagnosticEvent, type DevToolsTarget, type TargetManagerOptions, type UserDataDirOptions, type WslRelayAdapter, type WslRelayEndpoint };

/**
 * Manages CDP discovery (`DevToolsActivePort`), Hub + Swarm target attachment,
 * hard-reload re-probing, RPC binding dispatch, WSL2 relay fallback, and clean teardown.
 */
export class TargetManager {
  private readonly opts: TargetManagerOptions;
  private readonly attached = new Map<string, AttachedTarget>();
  private readonly connectingIds = new Set<string>();
  private readonly targetBackoff = new Map<string, { fails: number; retryAt: number }>();
  private readonly inflightSessions = new Set<CdpSession>();
  private readonly inflightAttaches = new Set<Promise<void>>();
  private readonly bindingName: string;
  private readonly stageToken = `${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  private timer: ReturnType<typeof setInterval> | null = null;
  private generation = 0;
  private polling = false;
  private stopped = false;
  private debugPortReached = false;
  private lastError = '';
  private usingWslRelay = false;

  constructor(opts: TargetManagerOptions) {
    this.opts = opts;
    this.bindingName = opts.bindingName ?? '__agyOasisHost';
  }

  private isStale(gen: number): boolean { return this.stopped || gen !== this.generation; }
  private emitDiag(level: CdpDiagnosticEvent['level'], code: string, message: string, meta?: Record<string, unknown>): void {
    try { this.opts.onDiagnostic?.({ level, code, message, meta }); } catch {}
  }

  start(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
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
      if (!entry.session.isOpen()) continue;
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

  getStageToken(): string { return this.stageToken; }
  getAttachedHubIds(): string[] { return [...this.attached.values()].filter((e) => e.kind === 'hub' && e.session.isOpen()).map((e) => e.target.id); }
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
    const entry = (targetId ? this.attached.get(targetId) : undefined)
      ?? [...this.attached.values()].find((e) => e.kind === 'hub' && e.session.isOpen());
    if (!entry || !entry.session.isOpen()) return null;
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

  async broadcastEvaluate(expression: string, kind: 'hub' | 'swarm' | 'all' = 'all'): Promise<string[]> {
    const entries: [string, AttachedTarget][] = [];
    for (const [id, entry] of this.attached.entries()) {
      if (kind !== 'all' && entry.kind !== kind) continue;
      if (!entry.session.isOpen()) continue;
      entries.push([id, entry]);
    }
    const results = await Promise.allSettled(
      entries.map(([, entry]) => entry.session.send('Runtime.evaluate', { expression, returnByValue: true })),
    );
    const okIds: string[] = [];
    for (let i = 0; i < entries.length; i++) {
      const r = results[i];
      if (r?.status !== 'fulfilled') continue;
      const val = r.value as { exceptionDetails?: unknown; result?: { value?: unknown } } | undefined;
      if (!val?.exceptionDetails && val?.result?.value !== false && val?.result?.value !== null) okIds.push(entries[i]![0]);
    }
    return okIds;
  }

  async pollOnce(): Promise<void> {
    if (this.stopped || this.polling) return;
    this.polling = true;
    try {
      const port = readActiveDebugPort(resolveDevToolsPortFile({ portFile: this.opts.portFile }));
      if (!port) {
        const hadPortOrTargets = this.debugPortReached || this.attached.size > 0;
        this.debugPortReached = false; this.targetBackoff.clear();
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

      const activeIds = new Set<string>(), nowMs = Date.now();
      const toAttach: Array<{ target: DevToolsTarget; kind: 'hub' | 'swarm'; origin: string }> = [];
      for (const target of targets) {
        const classified = classifyTarget(target);
        if (!classified) continue;
        activeIds.add(target.id);
        const existing = this.attached.get(target.id);
        if (existing && existing.session.isOpen() && existing.session.endpoint === target.webSocketDebuggerUrl) continue;
        if (this.connectingIds.has(target.id) || (this.targetBackoff.get(target.id)?.retryAt ?? 0) > nowMs) continue;
        if (existing) this.detachEntry(target.id, existing);
        toAttach.push({ target, kind: classified.kind, origin: classified.origin });
      }
      for (const id of this.targetBackoff.keys()) if (!activeIds.has(id)) this.targetBackoff.delete(id);

      if (toAttach.length > 0) {
        await Promise.allSettled(toAttach.map((t) => {
          const task = this.attachTarget(t.target, t.kind, t.origin);
          this.inflightAttaches.add(task);
          void task.finally(() => this.inflightAttaches.delete(task));
          return task;
        }));
      }

      for (const [id, entry] of [...this.attached]) {
        if (!activeIds.has(id) || !entry.session.isOpen()) this.detachEntry(id, entry);
      }
    } catch (err) {
      for (const [id, entry] of [...this.attached]) { if (!entry.session.isOpen()) this.detachEntry(id, entry); }
      if (this.attached.size === 0) this.debugPortReached = false;
      const prevErr = this.lastError;
      this.lastError = err instanceof Error ? err.message : String(err);
      if (this.lastError !== prevErr) this.emitDiag('warn', 'CDP_POLL_ERROR', this.lastError);
    } finally {
      this.polling = false;
    }
  }

  private detachEntry(id: string, entry: AttachedTarget): void {
    if (this.attached.get(id) !== entry) return;
    this.attached.delete(id);
    entry.unsubscribe();
    entry.session.close();
    this.opts.onTargetDetached?.(id);
  }

  private async attachTarget(target: DevToolsTarget, kind: 'hub' | 'swarm', origin: string): Promise<void> {
    if (!target.webSocketDebuggerUrl || this.stopped || this.connectingIds.has(target.id)) return;
    const gen = this.generation;
    this.connectingIds.add(target.id);
    let session: CdpSession | null = null;
    let unsubscribe: (() => void) | null = null;
    try {
      session = await CdpSession.connect(target.webSocketDebuggerUrl);
      if (this.isStale(gen)) { session.close(); return; }
      this.inflightSessions.add(session);

      const activeSession = session;
      let mainFrameId: string | null = null;
      unsubscribe = bindTargetSessionEvents({
        session: activeSession,
        targetId: target.id,
        kind,
        origin,
        bindingName: this.bindingName,
        debounceMs: this.opts.reloadDebounceMs,
        getMainFrameId: () => mainFrameId,
        onMainFrameId: (id) => { mainFrameId = id; },
        isStale: () => this.isStale(gen),
        isCurrentAttached: () => this.attached.get(target.id)?.session === activeSession,
        onBindingCall: (contextId, payloadStr) => { void this.handleBindingCall(activeSession, target.id, origin, contextId, payloadStr); },
        onBindingDropped: (reason) => { this.emitDiag('warn', 'CDP_BINDING_DROPPED', `Dropped hub RPC binding (${reason})`, { targetId: target.id }); },
        onReload: async () => {
          const cur = this.attached.get(target.id);
          if (this.isStale(gen) || !cur || cur.session !== activeSession || !cur.session.isOpen()) return;
          try {
            if (this.opts.enableScopeBridge !== false) {
              cur.scopeStatus = await probeClosureScope(cur.session, { origin: cur.origin, allowDebuggerPause: false }).catch(() => cur.scopeStatus);
            }
            if (this.isStale(gen) || this.attached.get(target.id) !== cur || !cur.session.isOpen()) return;
            const fresh = this.opts.buildHubInjectionSource({ origin: cur.origin, target: cur.target });
            if (fresh) await this.evaluateEntry(cur, fresh, { timeoutMs: 8000 });
            if (!this.isStale(gen) && this.attached.get(target.id) === cur && cur.session.isOpen()) {
              this.opts.onTargetAttached?.(cur);
            }
          } catch (err) {
            this.emitDiag('error', 'CDP_RELOAD_ERROR', err instanceof Error ? err.message : String(err), { targetId: target.id });
          }
        },
        onSessionClosed: () => {
          const cur = this.attached.get(target.id);
          if (cur && cur.session === activeSession) this.detachEntry(target.id, cur);
        },
      });

      // Resolve main frame ID BEFORE Runtime.enable / Runtime.addBinding so iframe contexts are never misclassified and hub RPCs never black-hole.
      await activeSession.send('Page.enable');
      if (kind === 'hub') {
        let frameErr: unknown = null;
        for (let attempt = 0; attempt < 2 && !mainFrameId; attempt++) {
          try {
            const res = await activeSession.send('Page.getFrameTree', {}, 4500);
            const rootId = (res as { frameTree?: { frame?: { id?: string } } } | null)?.frameTree?.frame?.id;
            if (typeof rootId === 'string' && rootId) mainFrameId = rootId;
            frameErr = null;
            break;
          } catch (err) { frameErr = err; }
        }
        if (frameErr && !mainFrameId) throw frameErr;
      }
      await activeSession.send('Runtime.enable');
      if (kind === 'hub') await activeSession.send('Runtime.addBinding', { name: this.bindingName });
      if (this.isStale(gen) || !activeSession.isOpen()) { unsubscribe(); activeSession.close(); return; }

      let scopeStatus: ScopeBridgeResult | null = null;
      if (kind === 'hub' && this.opts.enableScopeBridge !== false) {
        scopeStatus = await probeClosureScope(activeSession, { origin, allowDebuggerPause: false });
      }
      if (this.isStale(gen) || !activeSession.isOpen()) { unsubscribe(); activeSession.close(); return; }

      const source = kind === 'hub' ? this.opts.buildHubInjectionSource({ origin, target }) : this.opts.buildSwarmInjectionSource?.({ origin, target }) ?? '';
      const injected = await injectTargetSource(activeSession, kind, source);
      if (injected.exception) {
        this.emitDiag('error', 'CDP_INJECT_EXCEPTION', injected.exception, { targetId: target.id, kind });
      }
      if (this.isStale(gen) || !activeSession.isOpen()) { unsubscribe(); activeSession.close(); return; }

      this.inflightSessions.delete(activeSession);
      this.targetBackoff.delete(target.id);
      const entry: AttachedTarget = { target, kind, origin, session: activeSession, scriptId: injected.scriptId, scopeStatus, unsubscribe };
      this.attached.set(target.id, entry);
      this.opts.onStatus?.(`Attached ${kind} target ${target.id}`);
      this.emitDiag('info', 'CDP_ATTACHED', `Attached ${kind} target ${target.id}`, { targetId: target.id, kind });
      this.opts.onTargetAttached?.(entry);
    } catch (err) {
      unsubscribe?.();
      session?.close();
      if (!this.isStale(gen)) {
        const fails = (this.targetBackoff.get(target.id)?.fails ?? 0) + 1;
        this.targetBackoff.set(target.id, { fails, retryAt: Date.now() + Math.min(30_000, 4000 * (1 << Math.min(3, fails - 1))) });
        this.lastError = err instanceof Error ? err.message : String(err);
        this.emitDiag('error', 'CDP_ATTACH_ERROR', this.lastError, { targetId: target.id, kind });
      }
    } finally {
      if (session) this.inflightSessions.delete(session);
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
    await sendHostReply(session, contextId, req.id, reply).catch((err) => {
      this.emitDiag('warn', 'CDP_REPLY_ERROR', err instanceof Error ? err.message : String(err), { targetId, method: req.method });
    });
  }

  async teardownAll(options: { purge?: boolean; timeoutMs?: number } = {}): Promise<void> {
    this.generation += 1;
    this.stopped = true;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    for (const s of [...this.inflightSessions]) { this.inflightSessions.delete(s); s.close(); }
    const entries = [...this.attached.values()];
    this.attached.clear(); this.targetBackoff.clear();

    const cleanupTasks = entries.map((entry) => disposeAttachedTarget(entry, { ...options, stageToken: this.stageToken }, this.opts.onTargetDetached));

    await Promise.race([
      Promise.allSettled([...cleanupTasks, ...this.inflightAttaches]),
      new Promise<void>((resolve) => { setTimeout(resolve, options.timeoutMs ?? 2000).unref?.(); }),
    ]);
    for (const entry of entries) entry.session.close();
    if (this.opts.wslRelay) { try { await this.opts.wslRelay.close(); } catch {} }
  }
}
