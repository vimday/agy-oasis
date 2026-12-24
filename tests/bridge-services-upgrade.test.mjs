import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const hostBridge = await loadWorkspaceModule('host-bridge');
const powerServices = await loadWorkspaceModule('power-services');
const aiAssist = await loadWorkspaceModule('power-services', 'ai-assist/index');
const store = await loadWorkspaceModule('store');

/* ---------- Minimal RFC 6455 WebSocket + HTTP /json/list Fake CDP Server ---------- */

function createWsFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }
  const head = Buffer.alloc(4);
  head[0] = 0x81;
  head[1] = 126;
  head.writeUInt16BE(payload.length, 2);
  return Buffer.concat([head, payload]);
}

function createFakeCdpServer({ onCommand }) {
  const sockets = new Set();
  const server = http.createServer((req, res) => {
    if (req.url === '/json/list') {
      const addr = server.address();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{
        id: 'hub-1',
        type: 'page',
        title: 'Antigravity',
        url: 'http://127.0.0.1:42000/',
        webSocketDebuggerUrl: `ws://127.0.0.1:${addr.port}/devtools/page/hub-1`,
      }]));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
      + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    sockets.add(socket);
    let rx = Buffer.alloc(0);
    const sendJson = (obj) => {
      if (!socket.destroyed && !socket.writableEnded) socket.write(createWsFrame(JSON.stringify(obj)));
    };
    socket.on('data', (chunk) => {
      rx = Buffer.concat([rx, chunk]);
      while (rx.length >= 2) {
        const opcode = rx[0] & 0x0f;
        const masked = (rx[1] & 0x80) !== 0;
        let len = rx[1] & 0x7f;
        let offset = 2;
        if (len === 126) {
          if (rx.length < 4) break;
          len = rx.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (rx.length < 10) break;
          len = Number(rx.readBigUInt64BE(2));
          offset = 10;
        }
        const need = offset + (masked ? 4 : 0) + len;
        if (rx.length < need) break;
        let payload = rx.subarray(offset + (masked ? 4 : 0), need);
        if (masked) {
          const mask = rx.subarray(offset, offset + 4);
          payload = Buffer.from(payload);
          for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];
        }
        rx = rx.subarray(need);
        if (opcode === 0x8) { socket.end(); break; }
        if (opcode === 0x1) {
          const msg = JSON.parse(payload.toString('utf8'));
          Promise.resolve(onCommand(msg, { sendJson, socket })).then((result) => {
            if (result !== undefined) sendJson({ id: msg.id, result });
          }).catch((err) => {
            sendJson({ id: msg.id, error: { message: err instanceof Error ? err.message : String(err) } });
          });
        }
      }
    });
    socket.on('close', () => sockets.delete(socket));
  });

  return {
    server,
    async listen() {
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      return server.address().port;
    },
    emitEvent(method, params = {}) {
      for (const s of sockets) {
        if (!s.destroyed) s.write(createWsFrame(JSON.stringify({ method, params })));
      }
    },
    dropAllSockets() {
      for (const s of [...sockets]) {
        s.destroy();
        sockets.delete(s);
      }
    },
    async close() {
      this.dropAllSockets();
      await new Promise((r) => server.close(r));
    },
  };
}

describe('Track 4: Host-Bridge & Power-Services Hardening', () => {
  it('[P0-1] exports aiKeyVaultTarget and falls back once to legacy agy-oasis-ai:<id> in UnifiedLlmClient', async () => {
    assert.equal(typeof powerServices.aiKeyVaultTarget, 'function');
    assert.equal(typeof aiAssist.aiKeyVaultTarget, 'function');
    assert.equal(powerServices.aiKeyVaultTarget('my-prov'), 'agy-oasis-secret:ai-provider-my-prov');

    const vault = new powerServices.MemoryCredentialVault();
    const seenAuth = [];
    const client = new powerServices.UnifiedLlmClient({
      vault,
      fetchFn: async (_url, init) => {
        seenAuth.push(init?.headers?.Authorization ?? '');
        return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });

    // Legacy key only -> fallback resolves it cleanly
    await vault.write('agy-oasis-ai:prov-1', 'sk-legacy-secret');
    const res1 = await client.complete(
      { id: 'prov-1', protocol: 'openai', baseUrl: 'http://stub.invalid/v1', model: 'gpt-4o-mini' },
      { messages: [{ role: 'user', content: 'hi' }] },
    );
    assert.equal(res1.text, 'ok');
    assert.equal(seenAuth[0], 'Bearer sk-legacy-secret');

    // Canonical key takes precedence when present
    await vault.write(powerServices.aiKeyVaultTarget('prov-1'), 'sk-canonical-secret');
    await client.complete(
      { id: 'prov-1', protocol: 'openai', baseUrl: 'http://stub.invalid/v1', model: 'gpt-4o-mini' },
      { messages: [{ role: 'user', content: 'hi' }] },
    );
    assert.equal(seenAuth[1], 'Bearer sk-canonical-secret');

    // Explicit unrelated vaultTarget does NOT fall back to legacy key
    await assert.rejects(
      client.complete(
        { id: 'prov-1', protocol: 'openai', baseUrl: 'http://stub.invalid/v1', model: 'gpt-4o-mini', vaultTarget: 'custom:missing' },
        { messages: [{ role: 'user', content: 'hi' }] },
      ),
      (err) => err?.code === 'AI_NO_API_KEY',
    );
  });

  it('[P0-2] proxyFetch follows bounded 301/302/303/307/308 redirects, strips cross-origin auth, populates res.url, and supports 64 MiB cap', async (t) => {
    const requests = [];
    const proxySrv = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        requests.push({ url: req.url, method: req.method, headers: { ...req.headers }, body });

        if (req.url === 'http://origin-a.invalid/release') {
          res.writeHead(302, { Location: 'http://cdn-b.invalid/assets/bundle.tgz' });
          res.end('redirecting');
          return;
        }
        if (req.url === 'http://cdn-b.invalid/assets/bundle.tgz') {
          res.writeHead(200, { 'Content-Type': 'text/plain' });
          res.end('BUNDLE_BYTES_OK');
          return;
        }
        if (req.url === 'http://origin-a.invalid/same-1') {
          res.writeHead(302, { Location: '/same-2' });
          res.end();
          return;
        }
        if (req.url === 'http://origin-a.invalid/same-2') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ auth: req.headers.authorization ?? null, cookie: req.headers.cookie ?? null }));
          return;
        }
        if (req.url === 'http://origin-a.invalid/post-303') {
          res.writeHead(303, { Location: 'http://origin-a.invalid/after-303' });
          res.end();
          return;
        }
        if (req.url === 'http://origin-a.invalid/after-303') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ method: req.method, body, contentType: req.headers['content-type'] ?? null }));
          return;
        }
        if (req.url === 'http://origin-a.invalid/post-307') {
          res.writeHead(307, { Location: 'http://origin-a.invalid/after-307' });
          res.end();
          return;
        }
        if (req.url === 'http://origin-a.invalid/after-307') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ method: req.method, body }));
          return;
        }
        const hopMatch = req.url?.match(/^http:\/\/origin-a\.invalid\/hop\/(\d+)$/);
        if (hopMatch) {
          const n = Number(hopMatch[1]);
          if (n > 0) {
            res.writeHead(302, { Location: `/hop/${n - 1}` });
            res.end();
            return;
          }
          res.writeHead(200);
          res.end('DONE');
          return;
        }
        if (req.url === 'http://origin-a.invalid/sized-2k') {
          res.writeHead(200);
          res.end(Buffer.alloc(2048, 0x41));
          return;
        }
        if (req.url === 'http://origin-a.invalid/large-33m') {
          res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
          const chunk = Buffer.alloc(1024 * 1024, 0x42);
          for (let i = 0; i < 33; i += 1) res.write(chunk);
          res.end();
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });

    await new Promise((r) => proxySrv.listen(0, '127.0.0.1', r));
    const port = proxySrv.address().port;
    const fetcher = powerServices.createProxyFetcher({ proxyUrl: `http://127.0.0.1:${port}` });
    t.after(async () => {
      fetcher.destroy();
      await new Promise((r) => proxySrv.close(r));
    });

    // 1. Cross-origin 302 strips Authorization & Cookie and populates final res.url
    const cross = await fetcher('http://origin-a.invalid/release', {
      headers: { Authorization: 'Bearer secret-tok', Cookie: 'sid=abc', 'Proxy-Authorization': 'Basic caller', 'X-Keep': 'yes' },
    });
    assert.equal(cross.status, 200);
    assert.equal(cross.url, 'http://cdn-b.invalid/assets/bundle.tgz');
    assert.equal(await cross.text(), 'BUNDLE_BYTES_OK');
    const hop2 = requests.find((r) => r.url === 'http://cdn-b.invalid/assets/bundle.tgz');
    assert.equal(hop2.headers.authorization, undefined);
    assert.equal(hop2.headers.cookie, undefined);
    assert.equal(hop2.headers['proxy-authorization'], undefined);
    assert.equal(hop2.headers['x-keep'], 'yes');

    // 2. Same-origin relative 302 preserves Authorization & Cookie
    const same = await fetcher('http://origin-a.invalid/same-1', {
      headers: { Authorization: 'Bearer same-tok', Cookie: 'sid=1' },
    });
    assert.equal(same.url, 'http://origin-a.invalid/same-2');
    assert.deepEqual(await same.json(), { auth: 'Bearer same-tok', cookie: 'sid=1' });

    // 3. 303 converts POST -> GET and drops body/Content-Type
    const r303 = await fetcher('http://origin-a.invalid/post-303', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"hello":"world"}',
    });
    assert.equal(r303.url, 'http://origin-a.invalid/after-303');
    assert.deepEqual(await r303.json(), { method: 'GET', body: '', contentType: null });

    // 4. 307 preserves POST method & body
    const r307 = await fetcher('http://origin-a.invalid/post-307', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'payload-307',
    });
    assert.deepEqual(await r307.json(), { method: 'POST', body: 'payload-307' });

    // 5. Hop cap: 5 hops succeed, 6 hops reject with PROXY_TOO_MANY_REDIRECTS
    const ok5 = await fetcher('http://origin-a.invalid/hop/5');
    assert.equal(await ok5.text(), 'DONE');
    assert.equal(ok5.url, 'http://origin-a.invalid/hop/0');
    await assert.rejects(
      fetcher('http://origin-a.invalid/hop/6'),
      (err) => err?.code === 'PROXY_TOO_MANY_REDIRECTS',
    );

    // 6. Custom maxResponseBytes enforced & 64 MiB cap allows 33 MiB updater payload while 32 MiB default rejects it
    assert.equal(powerServices.resolveMaxResponseBytes(undefined), 32 * 1024 * 1024);
    assert.equal(powerServices.resolveMaxResponseBytes(64 * 1024 * 1024), 64 * 1024 * 1024);
    assert.equal(powerServices.resolveMaxResponseBytes(128 * 1024 * 1024), 64 * 1024 * 1024);

    const smallReject = await fetcher('http://origin-a.invalid/sized-2k', { maxResponseBytes: 1024 });
    await assert.rejects(smallReject.arrayBuffer(), (err) => err?.code === 'PROXY_BODY_TOO_LARGE');

    const defaultReject = await fetcher('http://origin-a.invalid/large-33m');
    await assert.rejects(defaultReject.arrayBuffer(), (err) => err?.code === 'PROXY_BODY_TOO_LARGE');

    const updaterOk = await fetcher('http://origin-a.invalid/large-33m', { maxResponseBytes: 64 * 1024 * 1024 });
    const buf33 = await updaterOk.arrayBuffer();
    assert.equal(buf33.byteLength, 33 * 1024 * 1024);
  });

  it('[P0-3] macOS relaunch inherits proxy env without secrets in argv, never wipes active proxy vars via bare --env, and masks AGY_OASIS_PROXY_SPEC in both packages', (t) => {
    const dir = makeTempDir('oasis-relaunch-sec-');
    t.after(() => rmTempDir(dir));
    const secretUrl = 'http://alice:Sup3rS3cr3t%27Pass@127.0.0.1:7890';
    const parsed = powerServices.parseProxyEndpoint(secretUrl);
    assert.equal(parsed.password, "Sup3rS3cr3t'Pass");
    const activeProxyKeys = new Set(['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'GRPC_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'grpc_proxy', 'NO_PROXY', 'no_proxy', 'NODE_USE_ENV_PROXY', 'AGY_OASIS_PROXY_SPEC', 'GODEBUG']);

    // 1. host-bridge scheduleRelaunch (darwin, both restartExisting=true and false)
    for (const restartExisting of [false, true]) {
      const spawns = [];
      const res = hostBridge.scheduleRelaunch({
        dataDir: dir,
        platform: 'darwin',
        proxyUrl: secretUrl,
        proxyBypassList: 'localhost,*.corp',
        disableHttp2: true,
        restartExisting,
        bypassBreaker: true,
        spawnFn: (cmd, args, opts) => {
          spawns.push({ cmd, args, opts });
          return { pid: 999, on() {}, unref() {} };
        },
      });
      assert.equal(res.scheduled, true);
      assert.ok(!res.command.includes('Sup3rS3cr3t'));
      assert.equal(spawns.length, 1);
      const { args, opts } = spawns[0];
      assert.equal(args.join(' ').includes('Sup3rS3cr3t'), false, 'argv must never contain proxy password');
      assert.equal(args.join(' ').includes('alice'), false, 'argv must never contain proxy username');
      for (let i = 0; i < args.length; i += 1) {
        if (args[i] === '--env') {
          assert.equal(args[i + 1].includes('='), false, `open --env clear flags must have no =VALUE (got ${args[i + 1]})`);
          assert.equal(activeProxyKeys.has(args[i + 1]), false, `open --env must NOT bare-wipe active proxy key ${args[i + 1]}`);
        }
      }
      assert.equal(opts.env.HTTPS_PROXY, secretUrl);
      assert.equal(opts.env.NODE_USE_ENV_PROXY, '1');
      assert.equal(opts.env.AGY_OASIS_PROXY_SPEC, 'http://***@127.0.0.1:7890|localhost,*.corp|h1');
      assert.ok(!String(opts.env.AGY_OASIS_PROXY_SPEC).includes('Sup3rS3cr3t'));
      assert.ok(String(opts.env.GODEBUG).includes('http2client=0'));
    }

    // 1b. Disabled proxy + clearProxyEnv DOES emit bare --env HTTPS_PROXY to clear launchctl env
    const clearSpawns = [];
    hostBridge.scheduleRelaunch({
      dataDir: dir, platform: 'darwin', clearProxyEnv: true, restartExisting: false, bypassBreaker: true,
      spawnFn: (cmd, args, opts) => { clearSpawns.push({ cmd, args, opts }); return { pid: 1001, on() {}, unref() {} }; },
    });
    assert.ok(clearSpawns[0].args.includes('HTTPS_PROXY'), 'Disabled proxy with clearProxyEnv clears launchctl HTTPS_PROXY');

    // 2. power-services scheduleProxyRelaunch (darwin)
    const pSpawns = [];
    const pRes = powerServices.scheduleProxyRelaunch({
      platform: 'darwin',
      proxyUrl: secretUrl,
      proxyBypassList: 'localhost,*.corp',
      disableHttp2: true,
      restartExisting: true,
      spawnFn: (cmd, args, opts) => {
        pSpawns.push({ cmd, args, opts });
        return { pid: 1000, on() {}, unref() {} };
      },
    });
    assert.equal(pRes.scheduled, true);
    assert.equal(pSpawns.length, 1);
    assert.equal(pSpawns[0].args.join(' ').includes('Sup3rS3cr3t'), false);
    for (let i = 0; i < pSpawns[0].args.length; i += 1) {
      if (pSpawns[0].args[i] === '--env') {
        assert.equal(activeProxyKeys.has(pSpawns[0].args[i + 1]), false, `relaunch --env must NOT bare-wipe active proxy key ${pSpawns[0].args[i + 1]}`);
      }
    }
    assert.equal(pSpawns[0].opts.env.HTTPS_PROXY, secretUrl);
    assert.ok(String(pSpawns[0].opts.env.AGY_OASIS_PROXY_SPEC).startsWith('http://***@127.0.0.1:7890|'));
  });

  it('[P1-7a] TargetManager guards teardown mid-attach, coalesces concurrent reloads, detaches immediately on WS close, and dedupes start()', async (t) => {
    const tmp = makeTempDir('oasis-cdp-races-');
    const portFile = path.join(tmp, 'DevToolsActivePort');

    // Scenario A: Teardown mid-attach prevents post-teardown injection
    let releaseEnable;
    const enableEntered = new Promise((r) => { releaseEnable = r; });
    let resumeEnable;
    const enableGate = new Promise((r) => { resumeEnable = r; });
    let injectCalls = 0;
    const srvA = createFakeCdpServer({
      onCommand: async (msg) => {
        if (msg.method === 'Runtime.enable') {
          releaseEnable();
          await enableGate;
          return {};
        }
        return {};
      },
    });
    const portA = await srvA.listen();
    t.after(async () => { await srvA.close(); rmTempDir(tmp); });
    fs.writeFileSync(portFile, `${portA}\n/devtools/browser/fake\n`);

    const tmA = new hostBridge.TargetManager({
      portFile,
      rpcRegistry: new hostBridge.RpcRegistry(),
      enableScopeBridge: false,
      buildHubInjectionSource: () => { injectCalls += 1; return 'globalThis.__x = 1;'; },
    });
    const pollPromise = tmA.pollOnce();
    await enableEntered;
    const teardownPromise = tmA.teardownAll({ timeoutMs: 500 });
    resumeEnable();
    await Promise.all([pollPromise, teardownPromise]);
    assert.equal(injectCalls, 0, 'teardownAll mid-attach must abort before hub injection');
    assert.equal(tmA.getHealth().connectedHubs, 0);

    // Scenario B: Concurrent navigation coalescing + immediate WS close detach + double start() dedupe
    let reloadCount = 0;
    let evalCount = 0;
    const srvB = createFakeCdpServer({
      onCommand: async (msg) => {
        if (msg.method === 'Runtime.evaluate') {
          evalCount += 1;
          if (evalCount === 2) {
            // First reload pauses while 3 rapid navigation events arrive!
            srvB.emitEvent('Page.frameNavigated', { frame: { id: 'main' } });
            srvB.emitEvent('Page.frameNavigated', { frame: { id: 'main' } });
            srvB.emitEvent('Runtime.executionContextCreated', { context: { auxData: { isDefault: true, type: 'default' } } });
            await delay(50);
          }
          return { result: { value: true } };
        }
        return {};
      },
    });
    const portB = await srvB.listen();
    t.after(async () => { await srvB.close(); });
    fs.writeFileSync(portFile, `${portB}\n/devtools/browser/fake\n`);

    const detached = [];
    const tmB = new hostBridge.TargetManager({
      portFile,
      rpcRegistry: new hostBridge.RpcRegistry(),
      enableScopeBridge: false,
      reloadDebounceMs: 20,
      pollIntervalMs: 60_000,
      buildHubInjectionSource: () => { reloadCount += 1; return '1+1'; },
      onTargetDetached: (id) => detached.push(id),
    });

    const waitUntil = async (pred, timeoutMs = 2500) => {
      const deadline = Date.now() + timeoutMs;
      while (!pred() && Date.now() < deadline) await delay(15);
    };

    // Double start() must not leak duplicate interval handles
    tmB.start();
    const firstTimer = tmB.timer;
    tmB.start();
    assert.notEqual(tmB.timer, firstTimer);
    await waitUntil(() => tmB.getHealth().connectedHubs === 1 && reloadCount === 1);
    assert.equal(tmB.getHealth().connectedHubs, 1);
    assert.equal(reloadCount, 1);

    // Trigger first reload -> mid-flight navigation events must coalesce into 1 trailing reload (total 3 = initial + 2 reloads)
    srvB.emitEvent('Page.frameNavigated', { frame: { id: 'main' } });
    await waitUntil(() => reloadCount >= 3);
    await delay(80);
    assert.equal(reloadCount, 3, 'concurrent navigations during reload must coalesce into exactly 1 trailing reload');

    // Dropping WS must immediately detach without waiting for pollOnce()
    srvB.dropAllSockets();
    await waitUntil(() => tmB.getHealth().connectedHubs === 0 && detached.length === 1);
    assert.equal(tmB.getHealth().connectedHubs, 0, 'getHealth() must reflect immediate WS close detach');
    assert.deepEqual(detached, ['hub-1']);

    // getHealth() must ignore closed sessions even if still present in map
    tmB.attached.set('ghost-hub', {
      target: { id: 'ghost-hub', type: 'page', title: 'Antigravity', url: 'http://127.0.0.1:42000/' },
      kind: 'hub',
      origin: 'http://127.0.0.1:42000',
      session: { isOpen: () => false, endpoint: 'ws://127.0.0.1:1', close() {} },
      scriptId: null,
      scopeStatus: null,
      unsubscribe() {},
    });
    assert.equal(tmB.getHealth().connectedHubs, 0, 'getHealth() must check session.isOpen()');
    await tmB.teardownAll();
  });

  it('[P1-7b] worker backends cap stdout/stderr at 4 MiB and escalate SIGTERM -> SIGKILL on stubborn processes', async (t) => {
    const { spawn } = await import('node:child_process');
    const dir = makeTempDir('oasis-worker-limits-');
    t.after(() => rmTempDir(dir));

    // 1. Real child emitting >4.5 MiB of Claude stream_event deltas + giant unterminated line + >80 KiB stderr
    const verboseScript = path.join(dir, 'verbose-claude.mjs');
    fs.writeFileSync(verboseScript, `
      process.stdin.resume();
      const chunk = 'A'.repeat(16 * 1024);
      for (let i = 0; i < 300; i += 1) {
        process.stdout.write(JSON.stringify({ type: 'stream_event', event: { delta: { type: 'text_delta', text: chunk } } }) + '\\n');
      }
      process.stdout.write('X'.repeat(4.5 * 1024 * 1024) + '\\n');
      process.stderr.write('E'.repeat(100 * 1024));
    `);
    const claudeCap = new powerServices.ClaudeCliBackend({
      binPath: process.execPath,
      spawnFn: (bin, _args, opts) => spawn(bin, [verboseScript], opts),
    });
    const res = await claudeCap.run({ prompt: 'test', cwd: dir });
    assert.equal(res.ok, true);
    const bytes = Buffer.byteLength(res.text, 'utf8');
    assert.equal(bytes, 4 * 1024 * 1024, `stdout text must be capped cleanly at 4 MiB (got ${bytes})`);

    // 2. Companion adapter backend caps NDJSON delta stream at 4 MiB
    const modDir = path.join(dir, 'cap-mod');
    fs.mkdirSync(modDir, { recursive: true });
    const modEntry = path.join(modDir, 'adapter.mjs');
    fs.writeFileSync(modEntry, `
      process.stdin.resume();
      const chunk = 'B'.repeat(16 * 1024);
      for (let i = 0; i < 300; i += 1) {
        process.stdout.write(JSON.stringify({ type: 'delta', text: chunk }) + '\\n');
      }
    `);
    fs.writeFileSync(path.join(modDir, 'subagent-adapter.json'), JSON.stringify({
      schemaVersion: 1, id: 'cap-mod', displayName: 'Cap Mod', runtime: 'node', entry: 'adapter.mjs',
    }));
    const companion = new powerServices.CompanionModAdapterBackend(powerServices.loadCompanionAdapterManifest(modDir));
    const compRes = await companion.run({ prompt: 'test', cwd: dir });
    assert.equal(compRes.ok, true);
    assert.equal(Buffer.byteLength(compRes.text, 'utf8'), 4 * 1024 * 1024);

    // 3. Stubborn child ignoring SIGTERM gets killed via SIGKILL after killGraceMs
    const stubbornScript = path.join(dir, 'stubborn.mjs');
    fs.writeFileSync(stubbornScript, `
      process.on('SIGTERM', () => {});
      setInterval(() => {}, 1000);
    `);
    let spawnedPid = 0;
    const codexStubborn = new powerServices.CodexCliBackend({
      binPath: process.execPath,
      killGraceMs: 120,
      spawnFn: (bin, _args, opts) => spawn(bin, [stubbornScript], opts),
    });
    await assert.rejects(
      codexStubborn.run({
        prompt: 'hang',
        cwd: dir,
        timeoutMs: 80,
        onSpawn: (pid) => { spawnedPid = pid; },
      }),
      (err) => err?.code === 'ABORT_ERR' || err?.code === 'TIMEOUT',
    );
    assert.ok(spawnedPid > 0);
    await delay(280);
    let alive = true;
    try { process.kill(spawnedPid, 0); } catch { alive = false; }
    assert.equal(alive, false, 'process ignoring SIGTERM must be terminated via SIGKILL escalation');
  });

  it('[P1-7c] SSH worker error frames include id (immediate rejection), closeAll clears timers, and WSL decode caps at 16 MiB', async (t) => {
    const { spawn } = await import('node:child_process');
    const esbuild = await import('esbuild');
    const dir = makeTempDir('oasis-ssh-wsl-');
    t.after(() => rmTempDir(dir));

    // 1. Bundle REAL ssh-remote-worker.ts (ESM, matching production bootstrap) and run it under SshRemoteManager.
    // On POSIX, exercise the full `/bin/sh -s` bootstrap; on Windows (where `/bin/sh` does not exist),
    // write the bundle to `ssh-remote-worker.mjs` and spawn Node directly (it auto-starts on filename match
    // and emits un-ID'd error frames for the non-JSON bootstrap lines, which SshRemoteManager ignores).
    const built = await esbuild.build({
      entryPoints: [path.resolve('packages/power-services/src/remote-sync/ssh-remote-worker.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      external: ['node:*'],
      write: false,
    });
    const bundleCode = built.outputFiles[0].text;
    const isWin = process.platform === 'win32';
    const workerScript = path.join(dir, 'ssh-remote-worker.mjs');
    if (isWin) fs.writeFileSync(workerScript, bundleCode);
    const realSsh = new powerServices.SshRemoteManager({
      workerBundleCode: bundleCode,
      requestTimeoutMs: 5000,
      spawnFn: isWin
        ? () => spawn(process.execPath, [workerScript], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
        : () => spawn('/bin/sh', ['-s'], { stdio: ['pipe', 'pipe', 'pipe'] }),
    });
    t.after(() => realSsh.closeAll());

    const pong = await realSsh.call('devbox', 'ping');
    assert.equal(pong.ok, true);

    const t0 = Date.now();
    await assert.rejects(
      realSsh.call('devbox', 'unsupported_method'),
      (err) => err?.code === 'SSH_RPC_ERROR' && /Unsupported SSH worker method/.test(err.message),
    );
    assert.ok(Date.now() - t0 < 1500, 'real ssh-remote-worker error frame with id must reject immediately');

    // 2. closeAll() rejects pending RPC immediately and clears timers
    const hangScript = path.join(dir, 'hang-worker.mjs');
    const prefix = powerServices.SSH_RPC_PREFIX;
    fs.writeFileSync(hangScript, `
      process.stdout.write('\\n${prefix}' + JSON.stringify({ type: 'ready', ok: true }) + '\\n');
      process.stdin.resume();
    `);
    const hangSsh = new powerServices.SshRemoteManager({
      workerBundleCode: '/* test */',
      requestTimeoutMs: 15_000,
      spawnFn: () => spawn(process.execPath, [hangScript], { stdio: ['pipe', 'pipe', 'pipe'] }),
    });
    t.after(() => hangSsh.closeAll());
    const hangPromise = hangSsh.call('devbox2', 'ping');
    await delay(80);
    const tClose = Date.now();
    hangSsh.closeAll();
    await assert.rejects(hangPromise, (err) => err?.code === 'SSH_CLOSED');
    assert.ok(Date.now() - tClose < 500, 'closeAll() must immediately fail pending RPCs');

    // 3. WSL decodeWslFrames caps frame length & buffer size at 16 MiB
    const overLenHead = Buffer.alloc(9);
    overLenHead[0] = powerServices.WSL_FRAME_DATA;
    overLenHead.writeUInt32BE(1, 1);
    overLenHead.writeUInt32BE(16 * 1024 * 1024 + 1, 5);
    assert.throws(
      () => powerServices.decodeWslFrames(overLenHead),
      (err) => err?.code === 'WSL_FRAME_TOO_LARGE',
    );
    const overBuf = Buffer.alloc(16 * 1024 * 1024 + 10);
    assert.throws(
      () => powerServices.decodeWslFrames(overBuf),
      (err) => err?.code === 'WSL_BUFFER_TOO_LARGE',
    );
  });

  it('[P1-9] AccountRepository persists deferredSwitch across restarts and commits activeAccountId only on executeDeferredSwitch()', async (t) => {
    const dir = makeTempDir('oasis-acct-durable-');
    const dbPath = path.join(dir, 'oasis.db');
    const vault = new powerServices.MemoryCredentialVault();
    const dbs = [];
    t.after(() => {
      for (const db of dbs) db.close();
      rmTempDir(dir);
    });

    const openRepo = () => {
      const db = new store.OasisDb({ dbPath });
      dbs.push(db);
      const persistence = powerServices.createOasisAccountPersistence(db);
      return { db, repo: new powerServices.AccountRepository({ scope: 'local', vault, persistence }) };
    };

    const { db: db1, repo: repo1 } = openRepo();
    const accA = repo1.upsertAccount({ email: 'alpha@example.com', alias: 'Alpha' });
    const accB = repo1.upsertAccount({ email: 'beta@example.com', alias: 'Beta' });
    await repo1.storeCredential(accA.id, JSON.stringify({ email: 'alpha@example.com', refresh_token: 'tok-a' }));
    await repo1.storeCredential(accB.id, JSON.stringify({ email: 'beta@example.com', refresh_token: 'tok-b' }));
    // Seed active slot to Alpha via capture
    await vault.write(powerServices.activeTargetForScope('local'), JSON.stringify({ email: 'alpha@example.com', refresh_token: 'tok-a' }));
    await repo1.captureCurrentAccount({ email: 'alpha@example.com' });
    assert.equal(repo1.getActive()?.id, accA.id);
    assert.equal(repo1.getPendingSwitchAccountId(), null);

    // Queue deferred switch -> active stays Alpha, pending becomes Beta, auto-switch skips while pending
    const queued = repo1.requestDeferredSwitch(accB.id, 'auto-quota');
    assert.equal(queued.pending, true);
    assert.equal(repo1.getActive()?.id, accA.id, 'requestDeferredSwitch must not prematurely overwrite active account');
    assert.equal(repo1.getPendingSwitchAccountId(), accB.id);
    assert.equal(repo1.chooseAutoSwitchCandidate(), null, 'auto-switch must skip when a deferred switch is already pending');
    db1.close();

    // Simulate daemon restart: reopen fresh OasisDb + AccountRepository
    const { db: db2, repo: repo2 } = openRepo();
    assert.equal(repo2.getActive()?.id, accA.id);
    assert.equal(repo2.getPendingSwitchAccountId(), accB.id, 'pending deferredSwitch must survive daemon restart');
    assert.equal(repo2.getDeferredSwitch()?.reason, 'auto-quota');

    // Commit deferred switch -> updates activeAccountId & clears pending state durably
    const committedIds = [];
    const execRes = await repo2.executeDeferredSwitch({
      onCommitActiveAccountId: (id) => { committedIds.push(id); },
    });
    assert.equal(execRes.switched, true);
    assert.equal(execRes.active?.id, accB.id);
    assert.equal(execRes.activeAccountId, accB.id);
    assert.deepEqual(committedIds, [accB.id]);
    assert.equal(repo2.getActive()?.id, accB.id);
    assert.equal(repo2.getPendingSwitchAccountId(), null);
    db2.close();

    // Restart again -> Beta is active and no pending switch remains
    const { repo: repo3 } = openRepo();
    assert.equal(repo3.getActive()?.id, accB.id);
    assert.equal(repo3.getPendingSwitchAccountId(), null);

    // Cancel persists across restart too
    repo3.requestDeferredSwitch(accA.id, 'manual');
    assert.equal(repo3.getPendingSwitchAccountId(), accA.id);
    assert.equal(repo3.cancelDeferredSwitch(), true);
    assert.equal(repo3.getPendingSwitchAccountId(), null);
    const { repo: repo4 } = openRepo();
    assert.equal(repo4.getPendingSwitchAccountId(), null);
  });
});
