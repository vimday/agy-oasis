import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import { ROOT, loadWorkspaceModule } from './_helpers.mjs';

const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function httpRequest(port, reqPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: reqPath, method: 'GET', headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('v2.6 Sidecar stream: plugin: protocol uses ETag polling without EventSource, and http: defers SSE past window load', async (t) => {
  const { subscribeStudioStream } = await loadWorkspaceModule('studio-ui', 'studio-stream');
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });

  const origWin = globalThis.window;
  const origDoc = globalThis.document;
  const origFetch = globalThis.fetch;
  const origES = globalThis.EventSource;
  let esOpened = 0;
  let fetchCount = 0;
  let sawIfNoneMatch = false;

  try {
    globalThis.EventSource = class FakeES {
      constructor() { esOpened += 1; }
      close() {}
    };
    globalThis.document = { readyState: 'complete', hidden: false, addEventListener() {}, removeEventListener() {} };
    globalThis.window = {
      location: { protocol: 'plugin:', href: 'plugin://agy-oasis/oasis/' },
      addEventListener() {},
      removeEventListener() {},
    };
    globalThis.fetch = async (_url, init) => {
      fetchCount += 1;
      const inm = init?.headers ? new Headers(init.headers).get('if-none-match') : null;
      if (inm) sawIfNoneMatch = true;
      return {
        ok: true,
        status: fetchCount === 1 ? 200 : 304,
        headers: { get: (k) => (k.toLowerCase() === 'etag' ? '"snap-v26"' : null) },
        json: async () => ({ version: '2.6.0', scene: 'studio', sessions: [] }),
      };
    };

    const snaps = [];
    const states = [];
    const unsub = subscribeStudioStream(
      (s) => snaps.push(s),
      (st) => states.push(st),
    );
    for (let i = 0; i < 12; i++) await Promise.resolve();
    t.mock.timers.tick(2600);
    for (let i = 0; i < 12; i++) await Promise.resolve();
    unsub();

    assert.equal(esOpened, 0, 'plugin: origin must never open EventSource');
    assert.ok(fetchCount >= 2, `expected repeated conditional polls, got ${fetchCount}`);
    assert.equal(sawIfNoneMatch, true, 'conditional poll should send If-None-Match header');
    assert.equal(snaps.length, 1, '304 Not Modified must not emit duplicate snapshots');
    assert.ok(states.includes(true));

    // http: with readyState === 'interactive' defers EventSource until window 'load' fires
    esOpened = 0;
    const loadHandlers = [];
    globalThis.document = { readyState: 'interactive', hidden: false, addEventListener() {}, removeEventListener() {} };
    globalThis.window = {
      location: { protocol: 'http:', href: 'http://127.0.0.1:41234/' },
      addEventListener(ev, fn) { if (ev === 'load') loadHandlers.push(fn); },
      removeEventListener() {},
    };
    const unsub2 = subscribeStudioStream(() => {}, () => {});
    assert.equal(esOpened, 0, 'EventSource must wait until window load when document is still interactive');
    assert.equal(loadHandlers.length, 1, 'should register one-shot window load listener');
    loadHandlers[0]();
    t.mock.timers.tick(5);
    assert.equal(esOpened, 1, 'EventSource must open right after window load');
    unsub2();
  } finally {
    globalThis.window = origWin;
    globalThis.document = origDoc;
    globalThis.fetch = origFetch;
    globalThis.EventSource = origES;
  }
});

test('v2.6 Sidecar HTTP: gzip HTML shell, ETag 304 on /api/snapshot, /preload.js, and ?token= auth', async () => {
  const { startSidecarDaemon } = await loadWorkspaceModule('daemon', 'sidecar-server');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-oasis-v26-sidecar-'));
  const fakeBundle = path.join(tmpDir, 'studio-ui.js');
  fs.writeFileSync(fakeBundle, `window.__OASIS_TEST__ = "${'oasis'.repeat(300)}";`, 'utf8');
  const authToken = 'v26-secret-token';
  let running;
  try {
    running = await startSidecarDaemon({
      port: 0,
      token: authToken,
      env: { ...process.env, AGY_OASIS_HOME: tmpDir, ANTIGRAVITY_SIDECAR_WEB_PORT: '' },
      studioBundlePath: fakeBundle,
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
      enableAutoBootstrap: false,
      enforceSingleton: false,
    });
    const port = running.info.port;

    // 1. Gzip HTML shell
    const htmlRes = await httpRequest(port, '/', { 'Accept-Encoding': 'gzip' });
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers['content-encoding'], 'gzip');
    assert.match(String(htmlRes.headers.vary ?? ''), /Accept-Encoding/i);
    const plainHtml = zlib.gunzipSync(htmlRes.body).toString('utf8');
    assert.match(plainHtml, /__OASIS_TEST__/);
    assert.ok(htmlRes.body.length < plainHtml.length / 2, 'gzipped shell should compress substantially');

    // 2. /preload.js served publicly
    const preRes = await httpRequest(port, '/preload.js');
    assert.equal(preRes.status, 200);
    assert.match(String(preRes.headers['content-type'] ?? ''), /javascript/);

    // 3. ETag + 304 Not Modified on /api/snapshot (header auth required; ?token= rejected on JSON APIs)
    const qRejected = await httpRequest(port, `/api/snapshot?token=${authToken}`);
    assert.equal(qRejected.status, 401);
    const s1 = await httpRequest(port, '/api/snapshot', { 'X-Sidecar-Token': authToken });
    assert.equal(s1.status, 200);
    const etag = String(s1.headers.etag ?? '');
    assert.ok(etag.startsWith('"') && etag.endsWith('"'), `expected quoted ETag, got ${etag}`);

    const s2 = await httpRequest(port, '/api/snapshot', { 'X-Sidecar-Token': authToken, 'If-None-Match': etag });
    assert.equal(s2.status, 304);
    assert.equal(s2.body.length, 0);

    // Unauthorized request without token rejected
    const unauth = await httpRequest(port, '/api/snapshot');
    assert.equal(unauth.status, 401);
  } finally {
    await running?.close().catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.6 Resilience: done subagents capped to <=16 with accurate doneSubagentCount + sidecar.json & pet-assets guards', async () => {
  const { buildStudioSessions } = await loadWorkspaceModule('daemon', 'snapshot-sessions');
  const { getOasisPaths } = await loadWorkspaceModule('protocol');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-oasis-v26-sess-'));
  try {
    const now = Date.now();
    const allWorkers = [
      { workerId: 'run-1', ownerConversationId: 'conv-1', backend: 'codex', label: 'Active worker', status: 'running', updatedAtMs: now },
      { workerId: 'wait-1', ownerConversationId: 'conv-1', backend: 'claude', label: 'Needs review', status: 'queued', updatedAtMs: now - 10 },
      ...Array.from({ length: 40 }, (_, i) => ({
        workerId: `done-${i}`,
        ownerConversationId: 'conv-1',
        backend: 'codex',
        label: `Done ${i}`,
        status: 'completed',
        updatedAtMs: now - (i + 2) * 1000,
      })),
    ];
    const { sessions } = buildStudioSessions({
      paths: getOasisPaths({ ...process.env, AGY_OASIS_HOME: tmpDir }, 'app'),
      liveSessions: [],
      metricsList: [{
        conversationId: 'conv-1', title: 'Main', source: 'app', model: 'gemini',
        context: { usagePct: 40, totalTokens: 4000, maxTokens: 100000 },
        avgDecodeTps: 60, turnCount: 3, totalInputTokens: 3000, totalCacheReadTokens: 500, totalOutputTokens: 500,
        estimatedCostUsd: 0.02, unpricedRequests: 0, updatedAt: now,
      }],
      allWorkers,
    });
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].doneSubagentCount, 40);
    const doneRendered = sessions[0].subagents.filter((s) => s.status === 'done');
    assert.equal(doneRendered.length, 16, 'done subagents in snapshot payload must be capped to 16');
    assert.ok(sessions[0].subagents.some((s) => s.id === 'run-1'));
    assert.ok(sessions[0].subagents.some((s) => s.id === 'wait-1'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const sidecarJson = JSON.parse(readText('plugin/sidecars/oasis/sidecar.json'));
  assert.equal(sidecarJson.restart_policy, 'on-failure');
  assert.ok(sidecarJson.args.includes('--max-old-space-size=256'));
  assert.match(readText('packages/daemon/src/sidecar-server.ts'), /\[sidecar\] listening on 127\.0\.0\.1:/);
  assert.match(readText('packages/daemon/src/pet-assets.ts'), /MAX_FILE_CACHE_BYTES/);
  assert.match(readText('packages/studio-ui/src/sidecar-url.ts'), /__ANTIGRAVITY_SIDECAR_CONFIG__/);
  assert.match(readText('packages/studio-ui/src/sidecar-url.ts'), /AbortSignal\.timeout/);
  assert.match(readText('packages/studio-ui/src/api-client.ts'), /from '\.\/sidecar-url\.js'/);
});

test('v2.6 Daemon Chimes, Micro-Quips & Protocol Schema support all anatomical zones, streak pitch ascent, and motifs', async () => {
  const { buildPetChimeNotes, PetActionEventSchema } = await loadWorkspaceModule('daemon', 'desktop-pet-helpers');
  const { getPetQuipPool } = await loadWorkspaceModule('daemon', 'pet-quip-bank');
  const { PetMind } = await loadWorkspaceModule('daemon', 'pet-mind');

  const s1 = buildPetChimeNotes('pup', 'poke', false, 0.7, { streak: 1 });
  const s3 = buildPetChimeNotes('pup', 'poke', false, 0.7, { streak: 3 });
  const s5 = buildPetChimeNotes('pup', 'poke', false, 0.7, { streak: 5 });
  assert.ok(s1[0][0] < s3[0][0] && s3[0][0] < s5[0][0], 'poke chime should gently ascend with streak');

  const up = buildPetChimeNotes('whale', 'scrollUp', false, 0.7);
  const dn = buildPetChimeNotes('whale', 'scrollDown', false, 0.7);
  assert.ok(up[1][0] > up[0][0], 'scrollUp must ascend');
  assert.ok(dn[1][0] < dn[0][0], 'scrollDown must descend');
  assert.equal(buildPetChimeNotes('joi', 'squeeze', false, 0.7).length, 3);
  assert.equal(buildPetChimeNotes('rocky', 'recover', false, 0.7).length, 3);

  const zones = ['noseBoop', 'earFlick', 'tailTug', 'ahoge', 'plushSqueeze', 'clawTap', 'carapaceChime', 'oledTap', 'slabTap', 'hemSwish', 'squeeze'];
  for (const zone of zones) {
    const ok = PetActionEventSchema.safeParse({ event: 'pet.action', action: 'poke', zone, streak: 1 });
    assert.equal(ok.success, true, `PetActionEventSchema should accept zone=${zone}`);
    const enPool = getPetQuipPool('pup', zone, false);
    const zhPool = getPetQuipPool('pup', zone, true);
    assert.ok(enPool.length >= 2 && zhPool.length >= 2, `micro zone ${zone} should have bilingual pools`);
  }
  for (const motif of ['scrollUp', 'scrollDown', 'squeeze', 'recover']) {
    assert.equal(PetActionEventSchema.safeParse({ event: 'pet.action', action: 'poke', motif }).success, true);
  }

  const mind = new PetMind({ nowMs: () => 1_000_000, rng: () => 0.1 });
  const ev = mind.onPoke('whale', true, 1, 'plushSqueeze');
  assert.equal(ev.category, 'plushSqueeze');
  assert.match(ev.quip, /肥鱼|蓝鲸|抱枕/);
});

test('v2.6 Aesthetics & Studio/Swift Silky Micro-Interactions parity guards', async () => {
  const { classifyStudioPetZone, studioRubMaxNy } = await loadWorkspaceModule('studio-ui', 'components/pet-quips-micro-studio');

  assert.equal(classifyStudioPetZone('pup', 0.28, 0.18), 'earL');
  assert.equal(classifyStudioPetZone('pup', 0.72, 0.22), 'earR');
  assert.equal(classifyStudioPetZone('pup', 0.50, 0.38), 'noseBoop');
  assert.equal(classifyStudioPetZone('golden', 0.16, 0.76), 'tail');
  assert.equal(classifyStudioPetZone('whale', 0.42, 0.08), 'ahoge');
  assert.equal(classifyStudioPetZone('whale', 0.45, 0.40), 'plushie');
  assert.equal(classifyStudioPetZone('whale', 0.68, 0.60), 'tail');
  assert.equal(classifyStudioPetZone('rocky', 0.74, 0.58), 'claw');
  assert.equal(classifyStudioPetZone('rocky', 0.50, 0.44), 'carapace');
  assert.equal(classifyStudioPetZone('joi', 0.50, 0.12), 'head');
  assert.equal(classifyStudioPetZone('joi', 0.50, 0.62), 'hem');
  assert.equal(classifyStudioPetZone('tars', 0.50, 0.22), 'oled');
  assert.equal(classifyStudioPetZone('tars', 0.20, 0.50), 'slabL');
  assert.equal(classifyStudioPetZone('tars', 0.80, 0.50), 'slabR');
  assert.ok(studioRubMaxNy('joi') < studioRubMaxNy('pup'), 'Joi hair rub window must sit higher than Pup');

  assert.match(readText('packages/studio-ui/src/styles.ts'), /--oasis-hi-edge/);
  assert.match(readText('packages/studio-ui/src/styles.ts'), /--oasis-glass/);
  assert.match(readText('packages/studio-ui/src/styles-pet-stage.ts'), /\.oasis-pet-actions/);
  assert.match(readText('packages/studio-ui/src/styles-pet-stage.ts'), /\.oasis-pet-medallion/);
  const stylesPet = readText('packages/studio-ui/src/styles-pet.ts');
  assert.match(stylesPet, /@keyframes oasis-pet-boop/);
  assert.match(stylesPet, /@keyframes oasis-pet-squeeze/);
  assert.match(stylesPet, /@keyframes oasis-pet-dizzy-recover/);
  assert.match(readText('packages/studio-ui/src/components/DesktopPetCard.tsx'), /class="oasis-pet-actions"/);
  assert.match(readText('packages/studio-ui/src/components/DesktopPetCard.tsx'), /blinkArtUri=\{poseBlink\}/);
  assert.match(readText('packages/studio-ui/src/components/PetSpecimenVisual.tsx'), /oasis-pet-layer photo blink/);
  assert.match(readText('packages/stage-ui/src/modules/overview-panel-views.tsx'), /function OvChevron/);

  assert.match(readText('native/audio-macos/build.sh'), /OasisDesktopPetZones\.swift/);
  assert.match(readText('native/audio-macos/OasisDesktopPetZones.swift'), /enum PetAnatomicalZones/);
  assert.match(readText('native/audio-macos/OasisDesktopPetPhysics.swift'), /mutating func setLongSqueeze/);
  assert.match(readText('native/audio-macos/OasisDesktopPetPhysics.swift'), /var dizzyRecovered = false/);
  assert.match(readText('native/audio-macos/OasisDesktopPetMetal.swift'), /let tarsReaction: PetTarsReactionState/);
  assert.match(readText('native/audio-macos/OasisDesktopPetMetalRig.swift'), /params\.tarsReaction/);
  assert.match(readText('native/audio-macos/OasisDesktopPetRoam.swift'), /wantShyHalf \? 0\.42 : 0\.0/);
  assert.match(readText('native/audio-macos/OasisDesktopPetInteractions.swift'), /func handleAnatomicalSingleClick/);
  assert.match(readText('native/audio-macos/OasisDesktopPetInteractions.swift'), /func consumeLongPressRelease/);

  // Pixel-exact visual silhouette hit-testing & dynamic WindowServer click-through invariants
  assert.match(readText('native/audio-macos/build.sh'), /OasisDesktopPetHitMask\.swift/);
  assert.match(readText('native/audio-macos/build.sh'), /probe\["hitMaskSelfTest"\] is True/);
  const hitMaskSrc = readText('native/audio-macos/OasisDesktopPetHitMask.swift');
  assert.match(hitMaskSrc, /enum PetAlphaHitMaskCache/);
  assert.match(hitMaskSrc, /final class PetMousePassthroughController/);
  assert.match(hitMaskSrc, /static func roundedRectContains/);
  assert.match(hitMaskSrc, /static func runSelfTest\(\) -> Bool/);
  const canvasSrc = readText('native/audio-macos/OasisDesktopPetCanvas.swift');
  assert.match(canvasSrc, /func hitTarget\(at local: CGPoint\) -> PetHitTarget/);
  assert.match(canvasSrc, /guard hitTarget\(at: local\)\.isInteractive else \{ return \}/);
  assert.match(canvasSrc, /guard hitTarget\(at: local\)\.isInteractive else \{ return nil \}/);
  const petSrc = readText('native/audio-macos/OasisDesktopPet.swift');
  assert.match(petSrc, /let passthrough = PetMousePassthroughController\(\)/);
  assert.match(hitMaskSrc, /func syncCursorPassthrough\(screenPoint: CGPoint\)/);
  assert.match(hitMaskSrc, /NSEvent\.pressedMouseButtons/);
});
