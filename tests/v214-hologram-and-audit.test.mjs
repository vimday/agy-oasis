import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadWorkspaceModule } from './_helpers.mjs';

const { createStudioI18n, toZhTw } = await loadWorkspaceModule('i18n', 'studio');
const { ExternalBackendIdSchema } = await loadWorkspaceModule('protocol', 'rpc-power');
const { pickBandBanter, pickBandQuip } = await loadWorkspaceModule('sensory-engine', 'band-quips');
const { buildThemeConfigPatch } = await loadWorkspaceModule('stage-ui', 'modules/stage-rpc-patches');
const { runCli } = await loadWorkspaceModule('cli', 'entry');
const { buildSnapshotWorkers } = await loadWorkspaceModule('daemon', 'snapshot-sections');
const { runProxyFetchWithRedirects } = await loadWorkspaceModule('power-services', 'proxy/proxy-redirect');
const {
  BoundedLineReader,
  createAiAssistService,
  DarwinKeychainVault,
  doesEnvMatchProxySpec,
  ExternalWorkerOrchestrator,
  InMemoryWakeupStore,
  MemoryCredentialVault,
  UnifiedLlmClient,
  WakeupCoordinator,
  WebdavSyncService,
} = await loadWorkspaceModule('power-services');

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('v2.14: WakeupCoordinator reaps dead workers without ownerConversationId cleanly', async () => {
  const store = new InMemoryWakeupStore();
  const ts = Date.now();
  store.upsertWorker({
    workerId: 'wrk_orphan',
    ownerConversationId: '',
    backendId: 'codex',
    role: 'Studio Run',
    pid: 999991,
    status: 'running',
    createdAtMs: ts,
    updatedAtMs: ts,
  });
  store.upsertWorker({
    workerId: 'wrk_owned',
    ownerConversationId: 'conv-abc-123',
    backendId: 'claude',
    role: 'Owned Worker',
    pid: 999992,
    status: 'running',
    createdAtMs: ts,
    updatedAtMs: ts,
  });
  const woken = [];
  const coord = new WakeupCoordinator({
    store,
    env: { ANTIGRAVITY_AGENTAPI_EXE: '/usr/bin/true' },
    checkPidAlive: () => false,
    execFn: async (_exe, args) => { woken.push(args); return { stdout: '', stderr: '' }; },
  });
  const reaped = await coord.reconcileDeadWorkers();
  assert.equal(reaped.length, 2);
  assert.equal(store.getWorker('wrk_orphan')?.status, 'stale');
  assert.equal(store.getWorker('wrk_owned')?.status, 'stale');
  assert.equal(woken.length, 1);
  assert.equal(woken[0].includes('conv-abc-123'), true);
});

test('v2.14: WebdavSyncService publishes latest.json and enables zero-prior cross-machine restore', async () => {
  const remote = new Map();
  const mockFetch = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    if (method === 'PUT') {
      const body = Buffer.isBuffer(init.body) ? init.body : Buffer.from(init.body || '');
      if (init.headers?.['If-None-Match'] === '*' && remote.has(url)) {
        return { ok: false, status: 412, arrayBuffer: async () => new ArrayBuffer(0) };
      }
      remote.set(url, body);
      return { ok: true, status: 201, arrayBuffer: async () => new ArrayBuffer(0) };
    }
    if (method === 'GET') {
      const hit = remote.get(url);
      if (!hit) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
      return { ok: true, status: 200, arrayBuffer: async () => hit.buffer.slice(hit.byteOffset, hit.byteOffset + hit.byteLength) };
    }
    return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0) };
  };

  const vaultA = new MemoryCredentialVault();
  const machineA = new WebdavSyncService({ vault: vaultA, fetchFn: mockFetch });
  await machineA.setPassword('dav-secret');
  const cfg = { baseUrl: 'https://dav.example.com', username: 'alice', remoteDir: 'oasis' };
  const uploaded = await machineA.uploadSnapshot(cfg, { settings: { scene: 'stage', theme: 'solaris' } });
  assert.equal(remote.has('https://dav.example.com/oasis/latest.json'), true);

  const vaultB = new MemoryCredentialVault();
  const machineB = new WebdavSyncService({ vault: vaultB, fetchFn: mockFetch });
  await machineB.setPassword('dav-secret');
  const discoveredFp = await machineB.discoverLatestFingerprint(cfg);
  assert.equal(discoveredFp, uploaded.fingerprint);
  const { preview } = await machineB.previewRestore(cfg, discoveredFp, {
    readCurrent: async () => ({ settings: { scene: 'studio', theme: 'midnight' } }),
    applySnapshot: async () => {},
  });
  assert.deepEqual(preview.changedSettings.sort(), ['scene', 'theme']);
});

test('v2.14: DarwinKeychainVault decodes non-ASCII/multiline hex secrets while preserving ASCII hex API tokens', async () => {
  const mkVault = (stdoutStr) => new DarwinKeychainVault(async () => ({
    status: 0,
    stdout: Buffer.from(`${stdoutStr}\n`, 'utf8'),
    stderr: '',
  }));
  const cjkSecret = '密码🔑2049';
  const cjkOut = await mkVault(Buffer.from(cjkSecret, 'utf8').toString('hex')).read('svc:acct');
  assert.equal(cjkOut?.toString('utf8'), cjkSecret);

  const multiSecret = 'line1\nline2';
  const multiOut = await mkVault(Buffer.from(multiSecret, 'utf8').toString('hex')).read('svc:acct');
  assert.equal(multiOut?.toString('utf8'), multiSecret);

  const hexApiKey = 'deadbeef0123456789abcdef01234567';
  const hexOut = await mkVault(hexApiKey).read('svc:acct');
  assert.equal(hexOut?.toString('utf8'), hexApiKey);

  const asciiHex = '41424344';
  const asciiHexOut = await mkVault(asciiHex).read('svc:acct');
  assert.equal(asciiHexOut?.toString('utf8'), asciiHex);
});

test('v2.14: buildSnapshotWorkers reads summary/error from persisted meta fallback', () => {
  const workers = buildSnapshotWorkers([{
    workerId: 'wrk_1',
    backend: 'codex',
    ownerConversationId: 'c1',
    status: 'completed',
    label: 'Reviewer',
    pid: 123,
    createdAtMs: 1,
    updatedAtMs: 2,
    finishedAtMs: 2,
    result: null,
    meta: { summary: 'All checks green', error: undefined },
  }, {
    workerId: 'wrk_2',
    backend: 'claude',
    ownerConversationId: 'c1',
    status: 'failed',
    label: 'Auditor',
    pid: 124,
    createdAtMs: 1,
    updatedAtMs: 2,
    finishedAtMs: 2,
    result: null,
    meta: { error: 'Timed out' },
  }]);
  assert.equal(workers[0]?.summary, 'All checks green');
  assert.equal(workers[1]?.error, 'Timed out');
});

test('v2.14: AI thinking translator honors free-edge transport order', async () => {
  const seenUrls = [];
  const ai = createAiAssistService({
    llm: new UnifiedLlmClient({ vault: new MemoryCredentialVault() }),
    fetchFn: async (url) => {
      seenUrls.push(String(url));
      return new Response(JSON.stringify([{ translations: [{ text: '来自 Edge 翻译' }] }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  const res = await ai.translateThinking({ text: 'Hello world', targetLang: 'zh-CN', engine: 'free', transport: 'edge' });
  assert.equal(res.text, '来自 Edge 翻译');
  assert.match(seenUrls[0] || '', /edge\.microsoft\.com\/translate/i);
});

test('v2.14: ExternalWorkerOrchestrator enforces maxConcurrentWorkers & ExternalBackendIdSchema supports backend::model', async () => {
  assert.equal(ExternalBackendIdSchema.safeParse('codex::o3').success, true);
  assert.equal(ExternalBackendIdSchema.safeParse('claude::opus').success, true);
  assert.equal(ExternalBackendIdSchema.safeParse('custom-mod-id').success, true);
  assert.equal(ExternalBackendIdSchema.safeParse('../evil').success, false);

  const store = new InMemoryWakeupStore();
  let releaseFirst;
  const firstGate = new Promise((r) => { releaseFirst = r; });
  const backend = {
    id: 'codex',
    kind: 'codex',
    displayName: 'Codex',
    isAvailable: async () => true,
    run: async () => { await firstGate; return { ok: true, backendId: 'codex', kind: 'codex', text: 'ok', durationMs: 1 }; },
  };
  const orch = new ExternalWorkerOrchestrator({
    backends: new Map([['codex', backend]]),
    store,
    wakeup: new WakeupCoordinator({ store }),
  });
  orch.runWorker({ backend: 'codex', prompt: 'first', maxConcurrentWorkers: 1 });
  assert.throws(
    () => orch.runWorker({ backend: 'codex', prompt: 'second', maxConcurrentWorkers: 1 }),
    (err) => err?.code === 'MAX_CONCURRENT_WORKERS',
  );
  releaseFirst();
  await new Promise((r) => setTimeout(r, 20));
  const third = orch.runWorker({ backend: 'codex', prompt: 'third', maxConcurrentWorkers: 1 });
  assert.equal(third.status, 'running');
});

test('v2.14: Proxy redirect on hop-0 bypassed host routes external target via proxy & scheme change invalidates env match', async () => {
  assert.equal(doesEnvMatchProxySpec({ HTTPS_PROXY: 'http://127.0.0.1:7897' }, { mode: 'http', host: '127.0.0.1', port: 7897 }), true);
  assert.equal(doesEnvMatchProxySpec({ HTTPS_PROXY: 'http://127.0.0.1:7897' }, { mode: 'socks5', host: '127.0.0.1', port: 7897 }), false);

  const origFetch = globalThis.fetch;
  let proxiedTarget = '';
  globalThis.fetch = async (u) => {
    if (String(u).startsWith('http://127.0.0.1')) {
      return new Response(null, { status: 302, headers: { location: 'https://example.com/secret' } });
    }
    throw new Error('External redirect leaked past proxy');
  };
  try {
    const res = await runProxyFetchWithRedirects({
      url: 'http://127.0.0.1:8080/start',
      opts: { redirect: 'follow' },
      defaultProxy: 'http://127.0.0.1:7897',
      defaultBypass: '127.0.0.1,localhost',
      sendProxiedHop: async (target) => {
        proxiedTarget = target.href;
        const { Readable } = await import('node:stream');
        const stream = Readable.from([Buffer.from('proxied-ok')]);
        stream.statusCode = 200;
        stream.headers = { 'content-type': 'text/plain' };
        return stream;
      },
    });
    assert.equal(proxiedTarget, 'https://example.com/secret');
    assert.equal(await res.text(), 'proxied-ok');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('v2.14: BoundedLineReader.flush emits final non-newline-terminated line', () => {
  const lines = [];
  const r = new BoundedLineReader((l) => lines.push(l));
  r.push('{"a":1}\n{"b":2}');
  assert.deepEqual(lines, ['{"a":1}']);
  r.flush();
  assert.deepEqual(lines, ['{"a":1}', '{"b":2}']);
});

test('v2.14: CLI supports --temperament and multi-word pet chat', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'oasis-v214-cli-'));
  try {
    const env = { ...process.env, AGY_OASIS_HOME: dir };
    let out = '';
    let err = '';
    const io = { stdout: (s) => { out += s; }, stderr: (s) => { err += s; }, env, terminal: { isTTY: false, columns: 100 } };
    const code1 = await runCli(['pet', '--temperament', 'quiet'], io);
    assert.equal(code1, 0, err);
    out = ''; err = '';
    const code2 = await runCli(['pet', 'status'], io);
    assert.equal(code2, 0, err);
    assert.match(out, /temperament=quiet/);
    out = ''; err = '';
    const codeBad = await runCli(['pet', '--temperament', 'chaotic'], io);
    assert.equal(codeBad, 1);
    assert.match(err, /Choose --temperament/);
    out = ''; err = '';
    // Multi-word pet chat should not fail with "Unexpected argument"
    await runCli(['pet', 'chat', 'hello', 'from', 'three', 'words'], io);
    assert.doesNotMatch(err, /Unexpected argument/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('v2.14: zh-TW dictionary, Vibe Band zh-TW, Studio i18n dotted placeholders, and circadianWarmth', () => {
  assert.equal(toZhTw('蓝鲸娘 · 大肥鱼 · ♪ 欢庆舞'), '藍鯨娘 · 大肥魚 · ♪ 歡慶舞');
  assert.equal(toZhTw('你看起来很寂寞。我能治愈你。'), '你看起來很寂寞。我能治癒你。');
  const [callTw, replyTw] = pickBandBanter(2, true, true);
  assert.equal(callTw, '顯存又炸了');
  assert.equal(replyTw, '上 LoRA 吧');
  assert.equal(pickBandQuip(4, true, true), 'Merge 衝突!');
  const i18n = createStudioI18n('en');
  assert.equal(i18n.tOasis('Hello {user.name-1}!', { 'user.name-1': 'K' }), 'Hello K!');
  const patch = buildThemeConfigPatch({ circadianWarmth: true, hue: 210 });
  assert.equal(patch.theme.params.circadianWarmth, true);
  assert.equal(patch.theme.circadianWarmth, undefined);
});

test('v2.14: Hologram Joi interactive upgrades and frontend guards are wired cleanly', () => {
  const portraitSrc = readFileSync(join(ROOT, 'native/audio-macos/OasisDesktopPetPortrait.swift'), 'utf8');
  assert.match(portraitSrc, /func setHover\(/);
  assert.match(portraitSrc, /func pulseTap\(/);
  assert.match(portraitSrc, /func triggerPhaseGlitch\(/);
  assert.match(portraitSrc, /func triggerFlourish\(/);
  const interactionsSrc = readFileSync(join(ROOT, 'native/audio-macos/OasisDesktopPetInteractions.swift'), 'utf8');
  assert.match(interactionsSrc, /func handleHologramPortraitTap\(/);
  const opsSrc = readFileSync(join(ROOT, 'packages/stage-ui/src/modules/sidebar-session-ops.tsx'), 'utf8');
  assert.match(opsSrc, /onRemountCheck:.*autoAllow\?\.scan\(\)/);
  assert.match(opsSrc, /https\?\|mailto\|javascript\|data\|tel/);
  const microSrc = readFileSync(join(ROOT, 'packages/studio-ui/src/components/pet-micro-play.ts'), 'utf8');
  assert.match(microSrc, /addEventListener\('visibilitychange', onVis\)/);
  const joiProjSrc = readFileSync(join(ROOT, 'packages/studio-ui/src/components/JoiProjection.tsx'), 'utf8');
  assert.match(joiProjSrc, /--holo-ry/);
  assert.match(joiProjSrc, /const glitch =/);
});
