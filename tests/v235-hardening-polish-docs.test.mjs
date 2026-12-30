import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [
  proxyRedirect,
  ruleWebhook,
  vaultPlatform,
  webdavSync,
  protobuf,
  store,
  snapshotSections,
  usageInsights,
  usageData,
  cssCompiler,
  craftDrawer,
  thoughtCursive,
] = await Promise.all([
  loadWorkspaceModule('power-services', 'proxy/proxy-redirect'),
  loadWorkspaceModule('daemon', 'rule-webhook'),
  loadWorkspaceModule('power-services', 'accounts/vault-platform'),
  loadWorkspaceModule('power-services', 'remote-sync/webdav-sync'),
  loadWorkspaceModule('telemetry', 'protobuf'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('daemon', 'snapshot-sections'),
  loadWorkspaceModule('studio-ui', 'components/UsageInsightsDeck'),
  loadWorkspaceModule('studio-ui', 'components/usage-data'),
  loadWorkspaceModule('theme-engine', 'css-compiler'),
  loadWorkspaceModule('studio-ui', 'components/AtelierCraftDrawer'),
  loadWorkspaceModule('stage-ui', 'modules/thought-cursive'),
]);

function encodeVarint(n) {
  const out = [];
  let v = BigInt(n);
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v > 0n) b |= 0x80;
    out.push(b);
  } while (v > 0n);
  return Buffer.from(out);
}
function pbVarint(field, val) { return Buffer.concat([encodeVarint((field << 3) | 0), encodeVarint(val)]); }
function pbBytes(field, payload) {
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  return Buffer.concat([encodeVarint((field << 3) | 2), encodeVarint(buf.length), buf]);
}

describe('v2.35.0 security hardening, polish & exact model ID telemetry', () => {
  it('blocks trailing-dot, NAT64/6to4/Teredo IPv6 SSRF and direct-mode loopback redirects', async (t) => {
    for (const host of ['localhost.', '127.0.0.1.', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:0001::1', '2001:0000:4136:e378::1']) {
      assert.equal(proxyRedirect.isLocalOrPrivateHost(host), true, `proxy-redirect must block ${host}`);
    }
    for (const ip of ['64:ff9b::7f00:1', '2002:7f00:1::1', '2001:0:4136:e378::1', '100::1', '::127.0.0.1']) {
      assert.equal(ruleWebhook.isPrivateIpAddress(ip), true, `rule-webhook must block ${ip}`);
    }
    assert.equal(ruleWebhook.isSafeWebhookUrl('https://localhost./hook').ok, false);
    assert.equal(ruleWebhook.isSafeWebhookUrl('https://127.0.0.1./hook').ok, false);
    assert.equal(ruleWebhook.isSafeWebhookUrl('https://evil-hooks.slack.com/services/a/b').ok, true);

    t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 302, headers: { location: 'http://127.0.0.1:8080/secret' } }));
    await assert.rejects(
      () => proxyRedirect.runProxyFetchWithRedirects({
        url: 'https://example.com/start',
        opts: {},
        defaultProxy: '',
        defaultBypass: '',
        sendProxiedHop: async () => { throw new Error('should not be called'); },
      }),
      /private|loopback|downgrade|redirect/i,
    );
  });

  it('hardens Windows credman stdin/atomic swap, macOS security-i escaping, and WebDAV non-loopback HTTPS', async () => {
    const script = vaultPlatform.buildWindowsCredmanScript('write');
    assert.match(script, /\[Console\]::In\.ReadLine\(\)/);
    assert.match(script, /Move-Item -Force -LiteralPath \$tmp -Destination \$file/);
    assert.throws(() => vaultPlatform.splitPosixTarget('svc\nbad:acct'), /control/i);
    const credVault = await loadWorkspaceModule('power-services', 'accounts/credential-vault');
    const calls = [];
    const macVault = new credVault.DarwinKeychainVault(async (cmd, args, opts) => {
      calls.push({ cmd, args, input: opts?.input });
      if (cmd === '/usr/bin/osascript') return { status: 1, stdout: Buffer.alloc(0), stderr: 'jxa disabled' };
      return { status: 0, stdout: Buffer.alloc(0), stderr: '' };
    });
    const wr = await macVault.write('svc:acct', 'tok\\with\\backslash');
    assert.equal(wr.ok, true);
    const secCall = calls.find((c) => c.cmd === '/usr/bin/security' && c.args.includes('-i'));
    assert.ok(secCall && String(secCall.input).includes('-X '), 'secrets containing backslashes must use hex -X in security -i');

    const svc = new webdavSync.WebdavSyncService({
      vault: { read: async () => Buffer.from('pw'), write: async () => ({ ok: true }), remove: async () => true, inspect: async () => ({ exists: true }), capability: () => ({ adapter: 'memory', supported: true, available: true }) },
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) }),
    });
    await assert.rejects(() => svc.discoverLatestFingerprint({ baseUrl: 'http://sync.example.com/dav', username: 'u' }), /WEBDAV_INSECURE_URL|HTTPS/i);
  });

  it('decodes exact model IDs (gen[3][28], chat[20].model_enum, enum 1562) and enforces 30-day DB retention', (t) => {
    const mapReqId = Buffer.concat([pbBytes(1, 'request_id'), pbBytes(2, 'req-exact-1')]);
    const mapEnum = Buffer.concat([pbBytes(1, 'model_enum'), pbBytes(2, 'MODEL_PLACEHOLDER_M535')]);
    const usage = Buffer.concat([pbVarint(2, 1200), pbVarint(3, 600), pbVarint(5, 18000), pbVarint(9, 420), pbVarint(10, 180)]);
    const chat = Buffer.concat([
      pbVarint(3, 1535),
      pbBytes(4, usage),
      pbBytes(19, 'gemini-4-neon-control'),
      pbBytes(20, mapReqId),
      pbBytes(20, mapEnum),
      pbBytes(21, 'Gemini Neon (XHigh)'),
      pbBytes(22, 'gemini-4-neon-control-20261230'),
    ]);
    const planner = pbBytes(28, 'gemini-4-neon-xhigh');
    const gen = Buffer.concat([pbBytes(1, chat), pbBytes(3, planner), pbBytes(4, 'exec-1')]);

    const decoded = protobuf.decodeGeneration(gen);
    assert.equal(decoded.modelName, 'Gemini Neon (XHigh)');
    assert.equal(decoded.responseModel, 'gemini-4-neon-control');
    assert.equal(decoded.responseModelFull, 'gemini-4-neon-control-20261230');
    assert.equal(decoded.requestedModel, 'gemini-4-neon-xhigh');
    assert.equal(decoded.modelEnum, 1535);
    assert.equal(decoded.modelEnumName, 'MODEL_PLACEHOLDER_M535');
    assert.equal(protobuf.KNOWN_MODEL_ENUMS.get(1562), 'Gemini Helium (XHigh)');

    const dir = makeTempDir('oasis-v235-db-');
    t.after(() => rmTempDir(dir));
    const db = new store.OasisDb({ dbPath: path.join(dir, 'oasis.db') });
    t.after(() => db.close());

    const now = Date.now();
    db.upsertRequestEvents([
      {
        id: 'old-req', conversationId: 'c1', source: 'app', model: 'Gemini Neon (XHigh)',
        responseModel: 'gemini-4-neon', requestedModel: 'gemini-4-neon-xhigh', modelEnum: 1535, modelEnumName: 'MODEL_PLACEHOLDER_M535',
        timestampMs: now - 45 * 86_400_000, inputTokens: 100, cacheReadTokens: 900, outputTokens: 200, thinkingTokens: 100, responseTokens: 100, status: 'success',
      },
      {
        id: 'fresh-req', conversationId: 'c1', source: 'app', model: 'Gemini Neon (XHigh)',
        responseModel: 'gemini-4-neon-control', responseModelFull: 'gemini-4-neon-control-v2',
        requestedModel: 'gemini-4-neon-xhigh', modelEnum: 1535, modelEnumName: 'MODEL_PLACEHOLDER_M535',
        timestampMs: now - 1000, inputTokens: 100, cacheReadTokens: 1900, outputTokens: 400, thinkingTokens: 250, responseTokens: 150,
        ttftMs: 1100, streamingMs: 1800, durationMs: 2900, tps: 222.2, wholeTps: 137.9, status: 'success',
      },
    ]);
    db.insertHookEvent({ tsMs: now, eventName: 'PostToolUse', conversationId: 'c1', raw: { huge: 'x'.repeat(6000) } });
    db.pruneRetention();

    const rows = db.queryRequestEvents({ limit: 10 });
    assert.equal(rows.length, 1, 'pruneRetention removes request_events older than 30 days');
    assert.equal(rows[0].id, 'fresh-req');
    assert.equal(rows[0].requestedModel, 'gemini-4-neon-xhigh');
    assert.equal(rows[0].modelEnumName, 'MODEL_PLACEHOLDER_M535');

    const [hook] = db.listHookEvents(5);
    assert.equal(hook.raw._truncated, true, 'oversized hook_events raw_json is bounded');

    const snapReqs = snapshotSections.buildSnapshotRequests(rows, new Map());
    assert.equal(snapReqs[0].responseModel, 'gemini-4-neon-control');
    assert.equal(snapReqs[0].responseModelFull, 'gemini-4-neon-control-v2');
    assert.equal(snapReqs[0].requestedModel, 'gemini-4-neon-xhigh');
    assert.equal(snapReqs[0].modelEnum, 1535);
    assert.equal(snapReqs[0].modelEnumName, 'MODEL_PLACEHOLDER_M535');
    assert.equal(snapReqs[0].thinkingTokens, 250);
    assert.equal(snapReqs[0].streamingMs, 1800);
  });

  it('detects silent backend canary routing shifts, computes P50/P90 TTFT, and exports exact model IDs', () => {
    const sample = [
      { id: 'r1', ts: 1700000001000, source: 'app', model: 'Gemini Neon (XHigh)', responseModel: 'gemini-4-neon', requestedModel: 'gemini-4-neon-xhigh', modelEnum: 1535, modelEnumName: 'MODEL_PLACEHOLDER_M535', inputTokens: 200, cacheReadTokens: 9800, outputTokens: 500, thinkingTokens: 300, tps: 240, ttftMs: 1000, costUsd: 0.05, anomalies: [] },
      { id: 'r2', ts: 1700000002000, source: 'app', model: 'Gemini Neon (XHigh)', responseModel: 'gemini-4-neon-control', requestedModel: 'gemini-4-neon-xhigh', modelEnum: 1535, modelEnumName: 'MODEL_PLACEHOLDER_M535', inputTokens: 300, cacheReadTokens: 9700, outputTokens: 600, thinkingTokens: 350, tps: 310, ttftMs: 2600, costUsd: 0.06, anomalies: [] },
    ];
    const canaryId = usageInsights.resolveExactModelId(sample[1]);
    assert.equal(canaryId.backendId, 'gemini-4-neon-control');
    assert.equal(canaryId.isVariant, true);
    assert.equal(canaryId.enumTag, 'M535');

    const { entries, swaps } = usageInsights.summarizeExactModels(sample);
    assert.equal(entries.length, 2);
    assert.equal(swaps.length, 1);
    assert.equal(swaps[0].displayName, 'Gemini Neon (XHigh)');
    assert.deepEqual(swaps[0].backends.sort(), ['gemini-4-neon', 'gemini-4-neon-control']);

    const totals = usageInsights.computeUsageTelemetry(sample);
    assert.equal(totals.peakTps, 310);
    assert.equal(totals.p50TtftMs, 1800);
    assert.equal(totals.p90TtftMs, 2440);
    assert.ok(totals.thinkingPct > 55);

    const exported = JSON.parse(usageData.serializeRequests(sample, 'json'));
    assert.equal(exported[1].responseModel, 'gemini-4-neon-control');
    assert.equal(exported[1].requestedModel, 'gemini-4-neon-xhigh');
    assert.equal(exported[1].modelEnum, 1535);
    assert.equal(exported[1].thinkingTokens, 350);
  });

  it('preserves Light+Flat inline code specificity, oasis1 share code parity, and scoped MCP cursive rules', () => {
    const css = cssCompiler.compileFromThemeConfig({
      preset: 'prism', mode: 'light', applyToHost: true, applyTypographyToHost: true,
      params: { surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'balanced', userBubbleTint: false },
    }).css;
    assert.match(css, /\[data-oasis-scheme\][^{]*\{color:var\(--oasis-code-ink\)!important\}/);
    assert.doesNotMatch(css, /user-message-bubble[^}]*border-left:\s*2px/);

    const encoded = craftDrawer.encodeThemeShareCode({
      preset: 'prism', mode: 'dark', applyToHost: true, applyTypographyToHost: true,
      hue: 205, chroma: 0.08, lightness: 0.65, surfaceChroma: 0.01, contrast: 1, radius: 10,
      surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'editorial', surfaceGrain: true,
      editorialHeadings: true, circadianWarmth: true, userBubbleTint: false, compactLayout: true,
    });
    const decoded = craftDrawer.decodeThemeShareCode(encoded);
    assert.equal(decoded?.circadianWarmth, true);
    assert.equal(decoded?.userBubbleTint, false);
    assert.equal(decoded?.compactLayout, true);

    const makeLeaf = (text) => {
      const attrs = new Map();
      return {
        tagName: 'BUTTON', childElementCount: 0, textContent: text, childNodes: [{ nodeType: 3, textContent: text }], children: [],
        getAttribute: (k) => attrs.get(k) ?? null, setAttribute: (k, v) => attrs.set(k, String(v)),
        removeAttribute: (k) => attrs.delete(k), hasAttribute: (k) => attrs.has(k), closest: () => null,
        matches: (sel) => sel === 'button,summary,[role="button"],[aria-expanded]' || sel.split(',').includes('button'),
        querySelector: () => null, querySelectorAll: () => [],
      };
    };
    const leaves = [
      makeLeaf('@agy-fast/server · fast_batch_search'),
      makeLeaf('agy_oasis:oasis_status'),
      makeLeaf('已分析 3 个文件，执行了命令'),
    ];
    const fakeView = { matches: () => false, hasAttribute: () => false, querySelectorAll: () => leaves };
    const fakeDoc = { querySelectorAll: () => [] };
    thoughtCursive.syncThoughtCursiveMarkers(fakeDoc, true, fakeView);
    for (const el of leaves) {
      assert.equal(el.getAttribute('data-oasis-cursive'), '1', `must mark activity row cursive: ${el.textContent}`);
    }

    const studioBundle = path.join(process.cwd(), 'dist/plugin/dist/studio-ui.js');
    if (fs.existsSync(studioBundle)) {
      const code = fs.readFileSync(studioBundle, 'utf8');
      assert.equal(code.includes('data-oasis-flat-shell'), false, 'studio-ui.js must tree-shake dead host-only flat CSS');
    }
  });
});
