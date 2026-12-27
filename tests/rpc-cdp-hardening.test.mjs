import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it } from 'node:test';
import { z } from 'zod';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const hostBridge = await loadWorkspaceModule('host-bridge');
const daemon = await loadWorkspaceModule('daemon');

describe('Suite 7: V6.0 RPC/CDP Hardening, openNativeOasisPage Bound Calls & DiagnosticsRing', () => {
  it('isolates RPC replies across reinjection and cancels pending requests on detach', async () => {
    const { disposeAttachedTarget } = await loadWorkspaceModule('host-bridge', 'cdp-reload');
    const timers = new Set(), sent = [];
    let nextTimer = 0;
    const ctx = vm.createContext({
      __agyOasisHost: (raw) => sent.push(JSON.parse(raw)),
      setTimeout() { timers.add(nextTimer); return nextTimer++; },
      clearTimeout(id) { timers.delete(id); },
    });
    const session = {
      async send(_method, { expression }) { return { result: { value: vm.runInContext(expression, ctx) } }; },
      close() {},
    };
    const src = daemon.buildStageInjectionSource(
      'var AgyOasisStage = { mountOasisStage(_, b) { globalThis.bridge = b; } };', { config: {} },
    );
    vm.runInContext(src, ctx);
    const old = ctx.bridge;
    const pending = assert.rejects(old.rpc('external.ask'), /disposed/);
    const firstId = sent[0].id;
    ctx.__agyOasisReceiveChunk(firstId, 0, 2, '{"data":');
    vm.runInContext(src, ctx);
    await pending;
    assert.equal(timers.size, 0);
    await assert.rejects(old.rpc('runtime.ping'), /disposed/);
    const fresh = ctx.bridge.rpc('runtime.ping');
    assert.equal(sent.length, 2);
    assert.notEqual(sent[1].id, firstId);
    ctx.__agyOasisReceive(firstId, { data: 'stale' });
    const late = await hostBridge.sendHostReply(session, 1, firstId, { data: 'late' }, { chunkChars: 5 });
    assert.ok(late.aborted && late.chunks === 1);
    await hostBridge.sendHostReply(session, 1, sent[1].id, { data: 'fresh' }, { chunkChars: 5 });
    assert.equal(await fresh, 'fresh');
    assert.equal(timers.size, 0);

    const detached = assert.rejects(ctx.bridge.rpc('settings.get'), /disposed/);
    await disposeAttachedTarget({ session, target: { id: 'hub' }, unsubscribe() {} });
    await detached;
    assert.equal(timers.size, 0);
    assert.equal(ctx.__agyOasisReceiveChunk, undefined);
  });

  it('RpcRegistry enforces timeoutMs with AbortSignal and reports metrics via onCall', async () => {
    const metrics = [];
    const registry = new hostBridge.RpcRegistry({
      timeoutMs: 50,
      onCall: (m) => metrics.push(m),
    });

    let signalAborted = false;
    registry.register('test.fast', {
      input: z.object({ n: z.number() }),
      handler: ({ n }) => ({ doubled: n * 2 }),
    });
    registry.register('test.slow', {
      input: z.object({}),
      handler: async (_params, ctx) => {
        ctx.signal?.addEventListener('abort', () => { signalAborted = true; }, { once: true });
        await new Promise((r) => setTimeout(r, 400));
        return { done: true };
      },
    });

    const okRes = await registry.dispatch('test.fast', { n: 21 }, { targetId: 'hub-1', origin: 'http://127.0.0.1' });
    assert.equal(okRes.ok, true);
    assert.deepEqual(okRes.data, { doubled: 42 });

    const timeoutRes = await registry.dispatch('test.slow', {}, { targetId: 'hub-1', origin: 'http://127.0.0.1' });
    assert.equal(timeoutRes.ok, false);
    assert.equal(timeoutRes.code, 'TIMEOUT');
    assert.equal(signalAborted, true, 'AbortController must abort ctx.signal on RPC timeout');

    const missRes = await registry.dispatch('test.missing', {}, { targetId: 'hub-1', origin: 'http://127.0.0.1' });
    assert.equal(missRes.ok, false);
    assert.equal(missRes.code, 'METHOD_NOT_FOUND');

    assert.equal(metrics.length, 3);
    assert.equal(metrics[0].ok, true);
    assert.equal(metrics[1].ok, false);
    assert.equal(metrics[1].code, 'TIMEOUT');
    assert.ok(metrics[1].durationMs >= 35);
    assert.equal(metrics[2].code, 'METHOD_NOT_FOUND');
  });

  it('openNativeOasisPage calls bound methods (never detached class method), forwards section, falls back across hubs, and calls bringToFront', async () => {
    const broughtToFront = [];
    const openedSections = [];

    // Strict-mode class where detached `const fn = runtime.openNativePage; fn()` throws TypeError!
    const hub2Sandbox = {
      globalThis: null,
      __openedSections: openedSections,
    };
    hub2Sandbox.globalThis = hub2Sandbox;
    vm.runInNewContext(
      `"use strict";
       class StrictRuntime {
         constructor() { this.log = __openedSections; }
         openNativePage(section) { this.log.push(section ?? 'default'); }
       }
       globalThis.__OasisStage = { runtime: new StrictRuntime() };`,
      hub2Sandbox,
    );

    const fakeTargetManager = {
      getAttachedHubIds: () => ['hub-1', 'hub-2'],
      evaluateTarget: async (id, expr) => {
        if (id === 'hub-1') return false;
        if (id === 'hub-2') return vm.runInNewContext(`"use strict"; ${expr}`, hub2Sandbox);
        return null;
      },
      bringToFront: async (id) => {
        broughtToFront.push(id);
        return true;
      },
    };

    const ring = new daemon.DiagnosticsRing(50);
    const res = await daemon.openNativeOasisPage(fakeTargetManager, 'hub-1', '/oasis', undefined, 'atelier', ring);
    assert.deepEqual(res, { ok: true, opened: true, targetId: 'hub-2' });
    assert.deepEqual(openedSections, ['atelier']);
    assert.deepEqual(broughtToFront, ['hub-2']);

    // When no hubs are attached, returns opened:false and records cdp diagnostic
    const emptyRes = await daemon.openNativeOasisPage(
      { getAttachedHubIds: () => [], evaluateTarget: async () => null, bringToFront: async () => false },
      undefined,
      '/oasis',
      undefined,
      'overview',
      ring,
    );
    assert.equal(emptyRes.ok, true);
    assert.equal(emptyRes.opened, false);
    assert.equal(emptyRes.reason, 'no_attached_hubs');
    const snap = ring.snapshot();
    assert.ok(snap.events.some((e) => e.category === 'cdp' && e.code === 'OPEN_STUDIO_NO_HUBS'));
  });

  it('DiagnosticsRing maintains fixed 50-slot O(1) wraparound, category filtering, and slow/error RPC tagging', () => {
    const ring = new daemon.DiagnosticsRing(50);
    for (let i = 0; i < 75; i += 1) {
      ring.record('info', i % 2 === 0 ? 'daemon' : 'hook', `EV_${i}`, `Event #${i}`);
    }
    const full = ring.snapshot({ cdpHubs: 1, sseClients: 2 });
    const validated = protocol.DiagnosticsSnapshotSchema.parse(full);
    assert.equal(validated.capacity, 50);
    assert.equal(validated.totalRecorded, 75);
    assert.equal(validated.events.length, 50);
    assert.equal(validated.events[0].seq, 25);
    assert.equal(validated.events[49].seq, 74);
    assert.equal(validated.gauges.cdpHubs, 1);

    // Fast OK RPC increments rpc.calls without polluting event ring; slow (>500ms) warns; error records error
    ring.recordRpcMetric({ method: 'runtime.ping', ok: true, durationMs: 3, targetId: 'hub-1' });
    assert.equal(ring.snapshot().totalRecorded, 75);

    ring.recordRpcMetric({ method: 'telemetry.getSnapshot', ok: true, durationMs: 640, targetId: 'hub-1' });
    ring.recordRpcMetric({ method: 'session.compact', ok: false, code: 'TIMEOUT', durationMs: 15000, targetId: 'hub-1' });

    const rpcOnly = ring.snapshot({}, { category: 'rpc', limit: 10 });
    assert.equal(rpcOnly.events.length, 2);
    assert.equal(rpcOnly.events[0].level, 'warn');
    assert.equal(rpcOnly.events[0].code, 'RPC_SLOW');
    assert.equal(rpcOnly.events[1].level, 'error');
    assert.equal(rpcOnly.events[1].code, 'TIMEOUT');
    assert.equal(rpcOnly.counters['rpc.calls'], 3);
    assert.equal(rpcOnly.counters['rpc.slow'], 1);
    assert.equal(rpcOnly.counters['rpc.errors'], 1);
  });

  it('TargetManager classifies /oasis as hub and detaches stale sessions + resets debugPortReached on port loss', async () => {
    const oasisHub = hostBridge.classifyTarget({
      id: 't-oasis',
      type: 'page',
      title: 'Oasis',
      url: 'http://127.0.0.1:42000/oasis',
      webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/oasis',
    });
    assert.equal(oasisHub?.kind, 'hub');

    const tmp = makeTempDir('oasis-cdp-port-loss-');
    const detached = [];
    const diags = [];
    let closed = false;
    let unsubbed = false;
    try {
      const tm = new hostBridge.TargetManager({
        portFile: path.join(tmp, 'nonexistent-DevToolsActivePort'),
        rpcRegistry: new hostBridge.RpcRegistry(),
        buildHubInjectionSource: () => '',
        onTargetDetached: (id) => detached.push(id),
        onDiagnostic: (ev) => diags.push(ev),
      });
      // Seed an attached target & debugPortReached=true to simulate live port disappearance
      tm.debugPortReached = true;
      tm.attached.set('hub-stale', {
        target: { id: 'hub-stale', type: 'page', title: 'Antigravity', url: 'http://127.0.0.1:42000/' },
        kind: 'hub',
        origin: 'http://127.0.0.1:42000',
        session: { isOpen: () => true, endpoint: 'ws://127.0.0.1:9222/1', close: () => { closed = true; } },
        scriptId: null,
        scopeStatus: null,
        unsubscribe: () => { unsubbed = true; },
      });

      await tm.pollOnce();
      assert.equal(tm.getHealth().debugPortReached, false, 'debugPortReached must reset to false when port disappears');
      assert.equal(tm.getHealth().connectedHubs, 0);
      assert.deepEqual(detached, ['hub-stale']);
      assert.equal(closed, true);
      assert.equal(unsubbed, true);
      assert.ok(diags.some((d) => d.code === 'CDP_PORT_LOST'));
    } finally {
      rmTempDir(tmp);
    }
  });
});
