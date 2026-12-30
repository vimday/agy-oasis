import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, ROOT } from './_helpers.mjs';

const [daemon, syncRpc, i18n, powerServices, protocol, store, studioUi, stageUi] = await Promise.all([
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('daemon', 'rpc/accounts-proxy-sync-rpc'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('power-services'),
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('studio-ui'),
  loadWorkspaceModule('stage-ui'),
]);

describe('Aesthetic & Engineering Gap Audit Hardening', () => {
  it('activates Swarm window theme attributes and cleans them up on disable/dispose', () => {
    const cfg = protocol.OasisConfigSchema.parse({});
    cfg.theme.applyToHost = true;
    cfg.theme.preset = 'obsidian';
    cfg.theme.params.compactLayout = true;

    const activeSrc = daemon.buildSwarmInjectionSource(cfg, '', 'dark');
    assert.match(activeSrc, /setAttribute\('data-oasis-theme'/);
    assert.match(activeSrc, /setAttribute\('data-oasis-scheme'/);
    assert.match(activeSrc, /setAttribute\('data-oasis-cards', '1'\)/);
    assert.match(activeSrc, /setAttribute\('data-oasis-compact', '1'\)/);
    assert.match(activeSrc, /removeAttribute\('data-oasis-theme'\)/);

    cfg.theme.applyToHost = false;
    const cleanupSrc = daemon.buildSwarmInjectionSource(cfg);
    assert.match(cleanupSrc, /removeAttribute\('data-oasis-theme'\)/);
    assert.match(cleanupSrc, /removeAttribute\('data-oasis-scheme'\)/);
    assert.match(cleanupSrc, /removeAttribute\('data-oasis-cards'\)/);
  });

  it('prevents exponential sync:sync: duplication in Usage Folder Sync', async (t) => {
    const tmpA = makeTempDir('oasis-sync-a-');
    const tmpB = makeTempDir('oasis-sync-b-');
    const sharedDir = makeTempDir('oasis-sync-shared-');
    const pathsA = protocol.getOasisPaths({ ...process.env, AGY_OASIS_HOME: tmpA });
    const pathsB = protocol.getOasisPaths({ ...process.env, AGY_OASIS_HOME: tmpB });
    const dbA = new store.OasisDb({ dbPath: pathsA.dbPath });
    const dbB = new store.OasisDb({ dbPath: pathsB.dbPath });
    t.after(() => { dbA.close(); dbB.close(); });
    const settingsA = new store.SettingsStore({ db: dbA, configPath: pathsA.configPath });
    const settingsB = new store.SettingsStore({ db: dbB, configPath: pathsB.configPath });
    const powerA = powerServices.createPowerServices({ dataDir: pathsA.pluginDataDir, env: { ...process.env, AGY_OASIS_HOME: tmpA } });
    const powerB = powerServices.createPowerServices({ dataDir: pathsB.pluginDataDir, env: { ...process.env, AGY_OASIS_HOME: tmpB } });
    t.after(async () => { await powerA.dispose(); await powerB.dispose(); });

    const now = Date.now();
    dbA.upsertRequestEvents([{
      id: 'local-req-1', conversationId: 'conv-a', source: 'app', model: 'gemini-3-pro',
      timestampMs: now, inputTokens: 1000, cacheReadTokens: 200, outputTokens: 300,
      thinkingTokens: 0, responseTokens: 300, costUsd: 0.02, status: 'ok',
    }]);

    // Round 1: A exports -> B imports
    const r1A = syncRpc.runUsageFolderSync({ db: dbA, paths: pathsA, power: powerA, settings: settingsA }, { target: sharedDir, source: sharedDir });
    assert.equal(r1A.exportedCount, 1);
    const r1B = syncRpc.runUsageFolderSync({ db: dbB, paths: pathsB, power: powerB, settings: settingsB }, { target: sharedDir, source: sharedDir });
    assert.equal(r1B.exportedCount, 0, 'B must not re-export records imported from A');
    assert.equal(r1B.records, 1);

    // Round 2: B syncs again -> A syncs again -> zero sync:sync: rows
    const r2B = syncRpc.runUsageFolderSync({ db: dbB, paths: pathsB, power: powerB, settings: settingsB }, { target: sharedDir, source: sharedDir });
    assert.equal(r2B.exportedCount, 0);
    const r2A = syncRpc.runUsageFolderSync({ db: dbA, paths: pathsA, power: powerA, settings: settingsA }, { target: sharedDir, source: sharedDir });
    assert.equal(r2A.exportedCount, 1);

    const rowsA = dbA.queryRequestEvents({ limit: 50, order: 'desc', endMs: now + 60_000, includeCli: true, includeAcp: true });
    const rowsB = dbB.queryRequestEvents({ limit: 50, order: 'desc', endMs: now + 60_000, includeCli: true, includeAcp: true });
    assert.equal(rowsA.length, 1);
    assert.equal(rowsB.length, 1);
    assert.equal(rowsB[0].id, 'sync:local-req-1');
    assert.ok(!rowsA.some((r) => r.id.startsWith('sync:sync:')));
    assert.ok(!rowsB.some((r) => r.id.startsWith('sync:sync:')));
  });

  it('returns clean HTTP 413 on oversized JSON body and refuses silent /compact on non-compact /_sidecar/send-message', async (t) => {
    const tmp = makeTempDir('oasis-http-hardening-');
    const srv = await daemon.startSidecarDaemon({
      env: { ...process.env, AGY_OASIS_HOME: tmp, ANTIGRAVITY_AGENTAPI_EXE: '' },
      desiredPort: 0,
      enableCdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
      enforceSingleton: false,
    });
    t.after(async () => { await srv.close(); });

    // Oversized payload receives clean 413 JSON (not ECONNRESET)
    const bigPayload = JSON.stringify({ data: 'x'.repeat(600 * 1024) });
    const res413 = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1',
        port: srv.info.port,
        path: '/api/settings',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sidecar-Token': srv.info.token,
          'Content-Length': Buffer.byteLength(bigPayload),
        },
      }, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve({ status: res.statusCode, body }));
      });
      req.once('error', reject);
      req.end(bigPayload);
    });
    assert.equal(res413.status, 413);
    assert.equal(JSON.parse(res413.body).ok, false);

    // Non-/compact message returns 503 instead of dispatching session.compact
    const sendRes = await fetch(`http://127.0.0.1:${srv.info.port}/_sidecar/send-message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': srv.info.token },
      body: JSON.stringify({ conversationId: 'conv-1', message: 'hello world' }),
    });
    assert.equal(sendRes.status, 503);
    const sendJson = await sendRes.json();
    assert.equal(sendJson.ok, false);
    assert.equal(sendJson.via, 'agentapi');
  });

  it('rejects non-hex WebDAV snapshot fingerprints and converts all 13 previously leaking zh-TW characters', async () => {
    const sync = new powerServices.WebdavSyncService({
      fetchFn: async () => new Response('', { status: 200 }),
      readPassword: async () => 'pw',
    });
    await assert.rejects(
      () => sync.previewRestore({ baseUrl: 'https://dav.example.com', username: 'u' }, '../etc/passwd', { readCurrent: async () => ({}), applySnapshot: async () => {} }),
      /hexadecimal/i,
    );

    const zhTw = i18n.createOasisI18n('zh-TW');
    const checks = [
      ['oasis.audio.feltPiano', '毡'],
      ['oasis.telemetry.paceMarker', '摊'],
      ['oasis.power.aliasPlaceholder', '别'],
      ['oasis.theme.tokyonight', '东'],
      ['oasis.theme.nord', '欧'],
      ['oasis.theme.latte', '铁'],
      ['oasis.theme.rosepine', '樱'],
      ['oasis.theme.sakura', '樱'],
      ['oasis.stage.band', '乐'],
      ['oasis.stage.duel', '侠'],
      ['oasis.stage.koi', '锦'],
      ['oasis.stage.koi', '鲤'],
      ['oasis.stage.arcade', '几'],
      ['oasis.power.enhance', '润'],
    ];
    for (const [key, forbidden] of checks) {
      const val = zhTw.tOasis(key);
      assert.ok(!val.includes(forbidden), `zh-TW ${key} ("${val}") must not contain Simplified "${forbidden}"`);
    }
  });

  it('enforces Studio/Stage visual & manifest polish fixes (CompactKeyboard dark polarity, Packs flex-row, unified shadow tokens, 24 themes manifest)', () => {
    const css = studioUi.STUDIO_STYLES;
    assert.match(css, /\.oasis-pref-row\s*\{[^}]*flex-direction:\s*row;/s);
    assert.match(css, /\[data-oasis-scheme="dark"\]\s+\.oasis-stage-keys\s+\.oasis-sharp/);
    assert.match(css, /\.oasis-connection\[data-state="connecting"\]/);
    assert.match(css, /\.oasis-kpi-grid\s+\.oasis-kpi-bay\s*\{[^}]*overflow-wrap:\s*anywhere/s);
    assert.match(css, /top:\s*var\(--oasis-head-inset\);/);
    // A solid shadow extending above the pinned preview masks the opt-in hint.
    assert.match(css, /\.oasis-comparison\s*\{[^}]*position:\s*sticky;[^}]*box-shadow:\s*0\s+\d+px/);
    assert.doesNotMatch(css, /\.oasis-(?:workbench|comparison)\s*\{[^}]*box-shadow:\s*0\s+-\d+px\s+0\s+0\b/);
    assert.match(css, /background:\s*color-mix\(in srgb,\s*var\(--oasis-s2\)\s*96%,\s*var\(--oasis-s0\)\);/);

    assert.match(stageUi.SHADOW_POLARITY_CSS, /--oasis-glass-surface:/);
    assert.match(stageUi.SHADOW_POLARITY_CSS, /--oasis-scrim:/);
    assert.match(stageUi.SHADOW_POLARITY_CSS, /--oasis-unread-fg:/);
    assert.match(stageUi.COMMAND_PALETTE_CSS, /background:var\(--oasis-scrim\)/);
    assert.match(stageUi.NATIVE_PAGE_CSS, /var\(--oasis-s0,var\(--background,var\(--oasis-opaque-surface\)\)\)/);

    const bootHtml = studioUi.renderStudioShellHtml({ language: 'en', initialScheme: 'light' });
    assert.match(bootHtml, /html\[data-oasis-scheme="light"\]/);
    assert.match(bootHtml, /class="oasis-boot-brand"/);

    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin/plugin.json'), 'utf8'));
    assert.match(manifest.description, /42 OKLCH themes/);
    const pluginReadme = fs.readFileSync(path.join(ROOT, 'plugin/README.md'), 'utf8');
    assert.match(pluginReadme, /42 OKLCH palettes/);
  });
});
