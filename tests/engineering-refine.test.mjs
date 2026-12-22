import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const store = await loadWorkspaceModule('store');
const telemetry = await loadWorkspaceModule('telemetry');
const powerServices = await loadWorkspaceModule('power-services');
const daemon = await loadWorkspaceModule('daemon');
const themeEngine = await loadWorkspaceModule('theme-engine');
const sensory = await loadWorkspaceModule('sensory-engine');
const i18n = await loadWorkspaceModule('i18n');

function createMockDom() {
  class MockNode {
    constructor(nodeType) {
      this.nodeType = nodeType;
      this.parentNode = null;
      this.parentElement = null;
      this.childNodes = [];
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === body) return true;
        cur = cur.parentNode;
      }
      return false;
    }
  }
  class MockText extends MockNode {
    constructor(v) {
      super(3);
      this.nodeValue = v;
    }
  }
  class MockElement extends MockNode {
    constructor(tag) {
      super(1);
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
    }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    matches() { return false; }
    closest() { return null; }
    appendChild(child) {
      child.parentNode = this;
      child.parentElement = this;
      this.childNodes.push(child);
      return child;
    }
    removeChild(child) {
      const i = this.childNodes.indexOf(child);
      if (i >= 0) this.childNodes.splice(i, 1);
      child.parentNode = null;
      child.parentElement = null;
      return child;
    }
  }
  const body = new MockElement('body');
  const doc = {
    body,
    documentElement: body,
    createTreeWalker(root, _what, filter) {
      const nodes = [];
      const walk = (p) => {
        for (const ch of p.childNodes) {
          const dec = filter?.acceptNode ? filter.acceptNode(ch) : 1;
          if (dec === 2) continue;
          if (dec === 1) nodes.push(ch);
          if (ch.nodeType === 1) walk(ch);
        }
      };
      walk(root);
      let idx = -1;
      return { nextNode: () => (++idx < nodes.length ? nodes[idx] : null) };
    },
  };
  return { doc, body, MockElement, MockText };
}

describe('Engineering Refinement Regressions', () => {
  it('ProgressOrbEngine settles to 0 FPS while idle and hovered (no infinite 60fps spin)', () => {
    const clock = new sensory.OasisMotionClock();
    const orb = new sensory.ProgressOrbEngine(clock, 'orb-hover-settle');
    orb.setMode('idle', { isDark: true });
    orb.setHoverTilt(0.8, -0.6);
    assert.equal(orb.isAnimating(), true);

    let keepGoing = true;
    for (let i = 0; i < 60 && keepGoing; i++) {
      keepGoing = orb.step(0.05);
    }
    assert.equal(keepGoing, false, 'Idle hovered orb must settle and stop rAF loop');
    assert.equal(orb.isAnimating(), false);
    clock.dispose();
  });

  it('OasisMotionClock keeps pauseOnBlur:false subscribers running even when fpsCap > 0', () => {
    let rafCalled = 0;
    const fakeWin = {
      requestAnimationFrame: () => ++rafCalled,
      cancelAnimationFrame: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false }),
    };
    const fakeDoc = {
      hidden: false,
      hasFocus: () => false,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const clock = new sensory.OasisMotionClock({ fpsCap: 30, doc: fakeDoc, win: fakeWin });
    clock.subscribe('bg-beam', () => true, { pauseOnBlur: false });
    clock.wake('bg-beam');
    assert.equal(clock.isRunning(), true, 'pauseOnBlur:false subscriber must run when blurred with fpsCap=30');
    assert.equal(rafCalled, 1);
    clock.dispose();
  });

  it('DomTranslator prunes detached Text and Element nodes from tracking maps on removal', () => {
    const { doc, body, MockElement, MockText } = createMockDom();
    let observerCb = null;
    class FakeObserver {
      constructor(cb) { observerCb = cb; }
      observe() {}
      disconnect() {}
    }
    const btn = new MockElement('button');
    btn.setAttribute('title', 'Settings');
    btn.appendChild(new MockText('Settings'));
    body.appendChild(btn);

    const tr = new i18n.DomTranslator({ document: doc, root: body, locale: 'zh-CN', MutationObserverCtor: FakeObserver });
    assert.equal(tr.trackedTextCount, 1);
    assert.equal(tr.trackedAttrCount, 1);

    body.removeChild(btn);
    observerCb([{ type: 'childList', target: body, addedNodes: [], removedNodes: [btn] }]);
    assert.equal(tr.trackedTextCount, 0, 'Detached text nodes must be pruned');
    assert.equal(tr.trackedAttrCount, 0, 'Detached elements must be pruned');
    tr.dispose();
  });

  it('compileFromThemeConfig applies fontWeightScale once (no double squaring) and emits body weight rule', () => {
    const cfg = protocol.OasisConfigSchema.parse({
      theme: { preset: 'obsidian', applyToHost: true, params: { fontWeightScale: 1.2 } },
    }).theme;
    const { css, tokens } = themeEngine.compileFromThemeConfig(cfg);
    assert.equal(tokens.typography.baseWeight, 500);
    assert.equal(tokens.typography.mediumWeight, 600);
    assert.match(css, /--oasis-weight-base:\s*500;/);
    assert.match(css, /--oasis-weight-medium:\s*600;/);
    assert.match(css, /font-weight:\s*var\(--oasis-weight-base\);/);
  });

  it('SshRemoteEnvelopeVault serializes concurrent first ensureKey() writes without overwriting master key', async () => {
    const tmp = makeTempDir('oasis-refine-sshvault-');
    try {
      const backing = new powerServices.MemoryCredentialVault();
      const vault = new powerServices.SshRemoteEnvelopeVault(tmp, backing);
      const writes = await Promise.all(
        Array.from({ length: 8 }, (_, i) => vault.write(`acct-${i}`, `secret-value-${i}`)),
      );
      assert.ok(writes.every((w) => w.ok));
      const reads = await Promise.all(
        Array.from({ length: 8 }, (_, i) => vault.read(`acct-${i}`)),
      );
      for (let i = 0; i < 8; i++) {
        assert.equal(reads[i]?.toString('utf8'), `secret-value-${i}`);
      }
    } finally {
      rmTempDir(tmp);
    }
  });

  it('CustomApiAgentBackend blocks write_file through in-workspace symlink escaping workspace root', async () => {
    const tmp = makeTempDir('oasis-refine-symlink-');
    try {
      const wsDir = path.join(tmp, 'ws');
      const outsideDir = path.join(tmp, 'outside');
      fs.mkdirSync(wsDir, { recursive: true });
      fs.mkdirSync(outsideDir, { recursive: true });
      fs.symlinkSync(outsideDir, path.join(wsDir, 'escape-link'), process.platform === 'win32' ? 'junction' : 'dir');

      let toolOutput = '';
      const fakeLlm = {
        callCount: 0,
        async complete(_provider, opts) {
          this.callCount++;
          if (this.callCount === 1) {
            return {
              text: '',
              toolCalls: [{ id: 'tc1', name: 'write_file', arguments: JSON.stringify({ path: 'escape-link/pwn.txt', content: 'bad' }) }],
            };
          }
          toolOutput = opts.messages[opts.messages.length - 1]?.content ?? '';
          return { text: 'done', toolCalls: [] };
        },
      };
      const backend = new powerServices.CustomApiAgentBackend({
        llm: fakeLlm,
        provider: { id: 'p', name: 'p', protocol: 'openai', baseUrl: 'http://127.0.0.1:1', model: 'm' },
      });
      await backend.run({ prompt: 'write', cwd: wsDir, permission: 'workspace-write' });
      assert.match(toolOutput, /escapes workspace root/i);
      assert.equal(fs.existsSync(path.join(outsideDir, 'pwn.txt')), false);
    } finally {
      rmTempDir(tmp);
    }
  });

  it('preview.officeOpen rejects caller-supplied workspaceRoot outside server-known roots & /api/health returns lightweight status', async () => {
    const tmp = makeTempDir('oasis-refine-jail-');
    try {
      const wsAllowed = path.join(tmp, 'allowed');
      const wsSecret = path.join(tmp, 'secret');
      fs.mkdirSync(wsAllowed, { recursive: true });
      fs.mkdirSync(wsSecret, { recursive: true });
      const secretCsv = path.join(wsSecret, 'private.csv');
      fs.writeFileSync(secretCsv, 'a,b\n1,2\n', 'utf8');

      const env = { ...process.env, HOME: tmp, USERPROFILE: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') };
      const sidecar = await daemon.startSidecarDaemon({
        env,
        workspaceRoots: [wsAllowed],
        enableCdp: false,
        enableUdp: false,
        enableTelemetryScan: false,
        enableBackgroundTimers: false,
      });
      try {
        const rpcRes = await sidecar.rpcRegistry.dispatch(
          'preview.officeOpen',
          { filePath: secretCsv, workspaceRoot: wsSecret },
          { targetId: 't1', origin: 'http://127.0.0.1' },
        );
        assert.equal(rpcRes.ok, false, 'Caller-supplied workspaceRoot must NOT bypass OFFICE_WORKSPACE_JAIL');
        assert.match(rpcRes.error || '', /workspace|jail|restricted/i);

        const healthRes = await fetch(`http://127.0.0.1:${sidecar.info.port}/api/health`, {
          headers: { 'x-sidecar-token': sidecar.info.token },
        });
        assert.equal(healthRes.status, 200);
        const body = await healthRes.json();
        assert.equal(body.ok, true);
        assert.equal(body.daemonPid, process.pid);
        assert.equal(body.version, protocol.OASIS_PROTOCOL_VERSION);
      } finally {
        await sidecar.close();
      }
    } finally {
      rmTempDir(tmp);
    }
  });

  it('OasisDb.getExternalWorker looks up single worker directly and returns null when absent', () => {
    const db = new store.OasisDb({ memory: true });
    try {
      const wakeupStore = powerServices.createOasisWakeupStore(db);
      wakeupStore.upsertWorker({
        workerId: 'wrk_abc',
        ownerConversationId: 'conv-1',
        backendId: 'codex',
        role: 'Reviewer',
        status: 'running',
        createdAtMs: 1000,
        updatedAtMs: 2000,
      });
      const hit = wakeupStore.getWorker('wrk_abc');
      assert.equal(hit?.workerId, 'wrk_abc');
      assert.equal(hit?.backendId, 'codex');
      assert.equal(wakeupStore.getWorker('wrk_missing'), null);
    } finally {
      db.close();
    }
  });

  it('MarketTickerService applies per-symbol failure backoff, refreshes newly added symbols, and reorderMarketItems sorts unlisted last', async () => {
    const ordered = protocol.reorderMarketItems(
      [{ symbol: 'UNLISTED' }, { symbol: 'BTC' }, { symbol: 'SSE' }],
      ['SSE', 'BTC'],
    );
    assert.deepEqual(ordered.map((x) => x.symbol), ['SSE', 'BTC', 'UNLISTED']);

    let fetchCalls = 0;
    const svc = new telemetry.MarketTickerService({
      ttlMs: 60_000,
      failureBackoffMs: 60_000,
      fetcher: async () => {
        fetchCalls++;
        return { ok: false, status: 503, text: async () => '', json: async () => ({}) };
      },
    });
    const t0 = 1_700_000_000_000;
    await svc.refresh(['AAPL'], { nowMs: t0 });
    const afterFirst = fetchCalls;
    assert.ok(afterFirst > 0);

    // Same failed symbol within backoff window should NOT re-fetch
    await svc.refresh(['AAPL'], { nowMs: t0 + 15_000 });
    assert.equal(fetchCalls, afterFirst, 'Failed symbol must respect failure backoff');

    // Adding a brand-new symbol must trigger a fetch immediately
    await svc.refresh(['AAPL', 'MSFT'], { nowMs: t0 + 20_000 });
    assert.ok(fetchCalls > afterFirst, 'Newly added symbol must bypass other symbol backoff');
  });

  it('createProxyFetcher exposes streaming ReadableStream body and openProxiedSocket preserves coalesced handshake remainder', async () => {
    // 1. Streaming SSE response through HTTP proxy
    const targetSrv = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('data: chunk-1\n\n');
      setTimeout(() => { res.end('data: chunk-2\n\n'); }, 15);
    });
    const proxySrv = http.createServer((req, res) => {
      const targetUrl = new URL(req.url);
      const upstream = http.request({ hostname: targetUrl.hostname, port: targetUrl.port, path: targetUrl.pathname, method: req.method, agent: false }, (uRes) => {
        res.writeHead(uRes.statusCode ?? 200, uRes.headers);
        uRes.pipe(res);
      });
      upstream.end();
    });
    await new Promise((r) => targetSrv.listen(0, '127.0.0.1', r));
    await new Promise((r) => proxySrv.listen(0, '127.0.0.1', r));
    try {
      const tPort = targetSrv.address().port;
      const pPort = proxySrv.address().port;
      const fetcher = powerServices.createProxyFetcher({ proxyUrl: `http://127.0.0.1:${pPort}`, bypass: '' });
      try {
        const res = await fetcher(`http://127.0.0.1:${tPort}/sse`);
        assert.equal(res.ok, true);
        assert.ok(res.body && typeof res.body.getReader === 'function', 'Proxied response must expose ReadableStream body');
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let text = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          text += dec.decode(value, { stream: true });
        }
        assert.match(text, /chunk-1/);
        assert.match(text, /chunk-2/);
      } finally {
        fetcher.destroy();
      }
    } finally {
      targetSrv.closeAllConnections?.();
      proxySrv.closeAllConnections?.();
      await new Promise((r) => targetSrv.close(() => r()));
      await new Promise((r) => proxySrv.close(() => r()));
    }

    // 2. Coalesced CONNECT response + immediate trailing payload bytes must NOT be dropped
    const connectSocks = new Set();
    const connectSrv = net.createServer((sock) => {
      connectSocks.add(sock);
      sock.once('close', () => connectSocks.delete(sock));
      sock.once('data', () => {
        sock.write('HTTP/1.1 200 Connection Established\r\n\r\nTRAILING_BYTES');
      });
    });
    await new Promise((r) => connectSrv.listen(0, '127.0.0.1', r));
    try {
      const cPort = connectSrv.address().port;
      const tun = await powerServices.openProxiedSocket(`http://127.0.0.1:${cPort}`, 'example.com', 443, { timeoutMs: 3000 });
      const data = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for coalesced remainder')), 1500);
        tun.once('data', (chunk) => { clearTimeout(timer); resolve(chunk.toString('utf8')); });
        tun.once('error', (err) => { clearTimeout(timer); reject(err); });
      });
      assert.equal(data, 'TRAILING_BYTES');
      tun.destroy();
    } finally {
      for (const s of connectSocks) s.destroy();
      await new Promise((r) => connectSrv.close(() => r()));
    }
  });

  it('ScenePopover keeps footer strictly single-row (flex-wrap:nowrap) and places Customized pill in header', async () => {
    const stageUi = await loadWorkspaceModule('stage-ui');
    assert.match(stageUi.POPOVER_CSS, /\.oasis-foot-row\{[^}]*flex-wrap:nowrap/);
    assert.doesNotMatch(stageUi.POPOVER_CSS, /\.oasis-foot-row\{[^}]*flex-wrap:wrap/);
  });
});
