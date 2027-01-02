import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { loadWorkspaceModule, makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';
import { collectReleaseBundle } from '../scripts/package-release.mjs';
import { detectArtifactMeta, parsePinnedSigningKeysFromSource, signReleaseArtifacts } from '../scripts/sign-release.mjs';

const [protocol, store, daemon, i18n] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('i18n'),
]);

describe('v3.0.0: Joi slimming, Windows pipe 3-layer isolation, Ed25519 Stage 1, Marketplace compliance & 3-view MCP Apps', () => {
  it('1. Joi videos preserve genuine Apple HEVC-with-Alpha (depth=32 + almo) while slimmed under 2.8 MiB and stripped from universal bundles', () => {
    const idlePath = path.join(ROOT, 'plugin/assets/pet/joi/joi-idle.mov');
    const talkPath = path.join(ROOT, 'plugin/assets/pet/joi/joi-talk.mov');
    const idleBuf = fs.readFileSync(idlePath);
    const talkBuf = fs.readFileSync(talkPath);
    assert.ok(idleBuf.length > 100_000 && idleBuf.length < 900_000, `joi-idle.mov unexpected size: ${idleBuf.length}`);
    assert.ok(talkBuf.length > 300_000 && talkBuf.length < 2_200_000, `joi-talk.mov unexpected size: ${talkBuf.length}`);
    assert.ok(idleBuf.length + talkBuf.length < 2.8 * 1024 * 1024, 'combined Joi HEVC-with-Alpha clips should stay under 2.8 MiB');
    for (const [label, buf] of [['joi-idle.mov', idleBuf], ['joi-talk.mov', talkBuf]]) {
      const hvc1Idx = buf.indexOf(Buffer.from('hvc1'));
      const depth = hvc1Idx >= 0 && hvc1Idx + 80 <= buf.length ? buf.readUInt16BE(hvc1Idx + 78) : 0;
      assert.equal(depth, 32, `${label} must retain 32-bit RGBA depth for macOS HEVC-with-Alpha`);
      assert.equal(buf.includes(Buffer.from('almo')), true, `${label} must carry QuickTime StraightAlpha almo atom`);
    }

    const universal = collectReleaseBundle(path.join(ROOT, 'dist/plugin'), { platform: 'universal' });
    assert.equal(
      universal.files.some((f) => f.path.endsWith('joi-idle.mov') || f.path.endsWith('joi-talk.mov')),
      false,
      'universal bundle must omit macOS-only joi-*.mov clips',
    );
  });

  it('2. Windows Named Pipe 3-layer zero-heap isolation: per-home SHA-256 scope, aligned TokenUser+TokenOwner SID check & Win32 zero-heap APIs', () => {
    const p1 = protocol.computeScopedNamedPipePath('C:/Users/Alice/.gemini/oasis/');
    const p2 = protocol.computeScopedNamedPipePath('c:\\users\\alice\\.gemini\\oasis');
    const p3 = protocol.computeScopedNamedPipePath('C:\\Users\\Bob\\.gemini\\oasis');
    assert.equal(p1, p2, 'canonicalization must match across slash/case differences');
    assert.notEqual(p1, p3, 'distinct users must receive distinct pipe prefixes');
    assert.match(p1, /^\\\\\.\\pipe\\agy-oasis-hooks-[0-9a-f]{16}$/);

    const oasisPaths = protocol.getOasisPaths({ HOME: '/tmp/oasis-pipe-test' }, 'app');
    assert.match(oasisPaths.namedPipePath, /^\\\\\.\\pipe\\agy-oasis-hooks-[0-9a-f]{16}$/);
    assert.equal(path.basename(oasisPaths.pipeEndpointPath), 'pipe.name');

    const cSrc = fs.readFileSync(path.join(ROOT, 'native/hook-probe/hook-transport.c'), 'utf8');
    assert.match(cSrc, /oasis_sha256_hex16/);
    assert.match(cSrc, /GetEnvironmentVariableW\(/);
    assert.match(cSrc, /wstr_join\(/);
    assert.match(cSrc, /SECURITY_SQOS_PRESENT \| SECURITY_ANONYMOUS/);
    assert.match(cSrc, /GetKernelObjectSecurity\(/);
    assert.match(cSrc, /GetTokenInformation\(tok, TokenUser/);
    assert.match(cSrc, /GetTokenInformation\(tok, TokenOwner/);
    assert.match(cSrc, /FILE_FLAG_OPEN_REPARSE_POINT/);
    assert.match(cSrc, /GetFileInformationByHandle\(/);
    assert.match(cSrc, /char utf8_buf\[4096\]/);
    assert.equal(cSrc.includes('_wgetenv('), false, 'must use Win32 GetEnvironmentVariableW instead of heap-initializing _wgetenv');
    assert.equal(cSrc.includes('swprintf('), false, 'must use stack-only wstr_join instead of MinGW-fragile swprintf');
    assert.equal(/\b(?:malloc|calloc|realloc|free)\s*\(/.test(cSrc), false, 'hook-transport.c must remain strictly zero-heap');
    assert.equal(cSrc.includes('GetSecurityInfo('), false, 'must use stack GetKernelObjectSecurity, not heap-allocating GetSecurityInfo');
  });

  it('3. Ed25519 Stage 1 supply-chain closure: versioned JSON .sig envelope, macOS ZIP version parse, platform/prototype/validity guards', async () => {
    assert.equal(protocol.hasActivePinnedSigningKeys('release-bundle'), false, 'Stage 1 ships empty pinned keys');

    // Verify macOS offline ZIP version parsing never captures -darwin-universal inside version
    assert.deepEqual(detectArtifactMeta('agy-oasis-3.0.0-darwin-universal.zip', '3.0.0'), {
      scope: 'macos-offline-zip',
      version: '3.0.0',
      platform: 'darwin',
    });
    assert.deepEqual(detectArtifactMeta('agy-oasis-v3.0.0-beta.1-darwin.bundle.gz', '3.0.0-beta.1'), {
      scope: 'release-bundle',
      version: '3.0.0-beta.1',
      platform: 'darwin',
    });

    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const pinnedKeys = {
      'oasis-test-2026': {
        keyId: 'oasis-test-2026',
        algorithm: 'ed25519',
        publicKeyPem: pubPem,
        status: 'active',
        scopes: ['release-bundle', 'macos-offline-zip'],
        validFrom: '2026-01-01T00:00:00Z',
        validUntil: '2030-01-01T00:00:00Z',
      },
      'oasis-expired': {
        keyId: 'oasis-expired',
        algorithm: 'ed25519',
        publicKeyPem: pubPem,
        status: 'active',
        scopes: ['release-bundle'],
        validFrom: '2020-01-01T00:00:00Z',
        validUntil: '2021-01-01T00:00:00Z',
      },
      'oasis-revoked': {
        keyId: 'oasis-revoked',
        algorithm: 'ed25519',
        publicKeyPem: pubPem,
        status: 'revoked',
        scopes: ['release-bundle'],
        validFrom: '2025-01-01T00:00:00Z',
      },
    };
    assert.equal(protocol.hasActivePinnedSigningKeys('release-bundle', pinnedKeys, Date.parse('2027-01-02T00:00:00Z')), true);
    // Stage 2 fail-closed: configured keys with expired/revoked status MUST still require signatures!
    assert.equal(protocol.hasConfiguredPinnedSigningKeys('release-bundle'), false);
    assert.equal(
      protocol.hasConfiguredPinnedSigningKeys('release-bundle', { 'oasis-expired': pinnedKeys['oasis-expired'], 'oasis-revoked': pinnedKeys['oasis-revoked'] }),
      true,
    );

    const tmp = makeTempDir('oasis-v300-sign-');
    try {
      const artifact = 'agy-oasis-v3.0.0-darwin.bundle.gz';
      const gzBytes = gzipSync(Buffer.from('{"format":1,"id":"agy-oasis","version":"3.0.0"}'));
      fs.writeFileSync(path.join(tmp, artifact), gzBytes);

      // Stage 1 without key skips cleanly
      const skipped = await signReleaseArtifacts({ dir: tmp, privateKeyPem: '' });
      assert.equal(skipped.ok, true);
      assert.equal(skipped.skipped, true);

      // Signing with key creates versioned JSON envelope and self-verifies against pinnedKeys
      const signed = await signReleaseArtifacts({ dir: tmp, version: '3.0.0', privateKeyPem: privPem, keyId: 'oasis-test-2026', pinnedKeys });
      assert.equal(signed.ok, true);
      assert.equal(signed.signed, 1);
      const sigRaw = fs.readFileSync(path.join(tmp, `${artifact}.sig`), 'utf8');
      const env = JSON.parse(sigRaw);
      assert.equal(env.format, 1);
      assert.equal(env.version, '3.0.0');
      assert.equal(env.platform, 'darwin');
      assert.equal(env.sha256, createHash('sha256').update(gzBytes).digest('hex'));

      const okRes = daemon.verifySignedArtifactEnvelope({
        payload: gzBytes,
        rawSignature: sigRaw,
        scope: 'release-bundle',
        artifactName: artifact,
        expectedVersion: '3.0.0',
        expectedPlatform: 'darwin',
        pinnedKeys,
        nowMs: Date.parse('2027-01-02T00:00:00Z'),
      });
      assert.equal(okRes.ok, true);
      assert.equal(okRes.mode, 'envelope-v1');

      // Security checks: version/platform/scope mismatch, omitted platform bypass, prototype keyId, expired, revoked, malformed JSON
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: sigRaw, scope: 'release-bundle', expectedVersion: '2.9.9', pinnedKeys }).ok, false);
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: sigRaw, scope: 'release-bundle', expectedPlatform: 'linux', pinnedKeys }).ok, false);
      const omittedPlat = JSON.stringify({ ...env, platform: undefined });
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: omittedPlat, scope: 'release-bundle', expectedPlatform: 'darwin', pinnedKeys }).ok, false);
      const protoKey = JSON.stringify({ ...env, keyId: 'constructor' });
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: protoKey, scope: 'release-bundle', pinnedKeys }).ok, false);
      const expiredEnv = JSON.stringify({ ...env, keyId: 'oasis-expired' });
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: expiredEnv, scope: 'release-bundle', pinnedKeys, nowMs: Date.parse('2027-01-02T00:00:00Z') }).ok, false);
      const revokedEnv = JSON.stringify({ ...env, keyId: 'oasis-revoked' });
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: revokedEnv, scope: 'release-bundle', pinnedKeys }).ok, false);
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: '{malformed', scope: 'release-bundle', publicKeyPem: pubPem }).ok, false);

      // Legacy raw base64 remains supported only when allowed
      const legacySig = cryptoSign(null, gzBytes, privateKey).toString('base64');
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: legacySig, scope: 'release-bundle', publicKeyPem: pubPem }).ok, true);
      assert.equal(daemon.verifySignedArtifactEnvelope({ payload: gzBytes, rawSignature: legacySig, scope: 'release-bundle', publicKeyPem: pubPem, allowLegacyRaw: false }).ok, false);
    } finally {
      rmTempDir(tmp);
    }

    const cliUpdateSrc = fs.readFileSync(path.join(ROOT, 'packages/cli/src/update.ts'), 'utf8');
    assert.match(cliUpdateSrc, /typeof data\.sigUrl === 'string' \? \{ sigUrl: data\.sigUrl \}/);

    // Stage 2 source-only parser works in publish-release without packages/protocol/dist/,
    // ignores comments with apostrophes & commented-out blocks, handles `}` in comment, and extracts validFrom/validUntil + array.join PEMs.
    const parsedSource = parsePinnedSigningKeysFromSource(`
      export const OASIS_RELEASE_SIGNING_KEYS = Object.freeze({
        // Don't revoke before 2028; commented-out block below must be ignored:
        /* 'fake-key': { keyId: 'fake-key', status: 'active', publicKeyPem: '-----BEGIN PUBLIC KEY-----' }, */
        'oasis-release-2027': {
          keyId: 'oasis-release-2027',
          algorithm: 'ed25519',
          status: 'active',
          scopes: ['release-bundle', 'macos-offline-zip'],
          validFrom: '2026-01-01T00:00:00Z',
          validUntil: '2030-01-01T00:00:00Z',
          comment: 'Primary key {rotated-2027}',
          publicKeyPem: ['-----BEGIN PUBLIC KEY-----', 'TEST', '-----END PUBLIC KEY-----'].join('\\n'),
        },
      });
    `);
    assert.equal(parsedSource['fake-key'], undefined);
    assert.equal(parsedSource['oasis-release-2027']?.status, 'active');
    assert.equal(parsedSource['oasis-release-2027']?.validFrom, '2026-01-01T00:00:00Z');
    assert.equal(parsedSource['oasis-release-2027']?.validUntil, '2030-01-01T00:00:00Z');
    assert.deepEqual(parsedSource['oasis-release-2027']?.scopes, ['release-bundle', 'macos-offline-zip']);
    assert.equal(parsedSource['oasis-release-2027']?.publicKeyPem, '-----BEGIN PUBLIC KEY-----\nTEST\n-----END PUBLIC KEY-----');

    // Stage 2 signReleaseArtifacts enforces per-artifact scope & validity window
    const tmpScope = makeTempDir('oasis-v302-scope-');
    try {
      fs.writeFileSync(path.join(tmpScope, 'agy-oasis-3.0.2-darwin-universal.zip'), Buffer.from('zip'));
      const bundleOnlyKeys = {
        'oasis-test-2026': { ...pinnedKeys['oasis-test-2026'], scopes: ['release-bundle'] },
      };
      await assert.rejects(
        () => signReleaseArtifacts({ dir: tmpScope, version: '3.0.2', privateKeyPem: privPem, keyId: 'oasis-test-2026', pinnedKeys: bundleOnlyKeys }),
        /not authorized for scope "macos-offline-zip"/,
      );
      await assert.rejects(
        () => signReleaseArtifacts({ dir: tmpScope, version: '3.0.2', privateKeyPem: privPem, keyId: 'oasis-expired', pinnedKeys, nowMs: Date.parse('2027-01-02T00:00:00Z') }),
        /outside its validFrom\/validUntil window/,
      );
    } finally {
      rmTempDir(tmpScope);
    }
  });

  it('4. Antigravity Marketplace compliance: ${PLUGIN_ROOT}, numeric catalog-id dir handling, PostInvocation race guard & dist/marketplace-core', () => {
    const mcpCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin/mcp_config.json'), 'utf8'));
    assert.deepEqual(mcpCfg.mcpServers.oasis.args, ['${PLUGIN_ROOT}/dist/mcp-server.mjs']);

    const tmp = makeTempDir('oasis-v300-mkt-');
    try {
      const pluginsRoot = path.join(tmp, '.gemini/config/plugins');
      // Non-numeric user backup folder must NEVER hijack resolvePluginDir() over a numeric Marketplace dir
      const backupDir = path.join(pluginsRoot, 'agy-oasis-backup');
      fs.mkdirSync(backupDir, { recursive: true });
      fs.writeFileSync(path.join(backupDir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '2.9.0' }));
      const numericDir = path.join(pluginsRoot, '-1870732469773246571');
      fs.mkdirSync(path.join(numericDir, 'dist'), { recursive: true });
      fs.writeFileSync(path.join(numericDir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '3.0.1' }));
      fs.writeFileSync(path.join(numericDir, 'dist/agy-oasis.mjs'), '// cli\n');

      assert.equal(daemon.resolvePluginDir({ HOME: tmp }), numericDir);
      assert.equal(daemon.isMarketplaceManagedInstall(numericDir), true);
      assert.equal(daemon.formatMarketplaceManageHint(numericDir), '[Oasis](customization://-1870732469773246571)');
      assert.equal(daemon.isOasisCliLauncherTarget(path.join(numericDir, 'dist/agy-oasis.mjs'), path.join(pluginsRoot, 'agy-oasis')), true);

      // Sibling numeric-dir collision hints the ACTUAL numeric Marketplace dir!
      const manualSibling = path.join(pluginsRoot, 'agy-oasis');
      assert.equal(daemon.isMarketplaceManagedInstall(manualSibling), true);
      assert.equal(daemon.formatMarketplaceManageHint(manualSibling), '[Oasis](customization://-1870732469773246571)');

      // Bare numeric dir OUTSIDE plugins/ without metadata is NOT falsely treated as Marketplace-managed
      const arbitraryNumeric = path.join(tmp, '12345678');
      fs.mkdirSync(arbitraryNumeric, { recursive: true });
      fs.writeFileSync(path.join(arbitraryNumeric, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '3.0.0' }));
      assert.equal(daemon.isMarketplaceManagedInstall(arbitraryNumeric), false);

      // PostInvocation race guard: delayed 40ms Turn-1 PostInvocation must NOT reopen Stop; Turn-2 invocationNum advance DOES reactivate
      const paths = protocol.getOasisPaths({ AGY_OASIS_HOME: path.join(tmp, 'oasis') }, 'cli');
      const db = new store.OasisDb({ dbPath: paths.dbPath });
      try {
        const settings = new store.SettingsStore({ db, configPath: paths.configPath });
        const receiver = new daemon.HookReceiver({ paths, db, settings, rulesEngine: new store.RulesEngine(), enableSocket: false });
        receiver.ingestObject({ v: 2, tsMs: 1000, hookEventName: 'SessionStart', conversationId: 'conv-slim', invocationNum: 1 }, { silent: true });
        receiver.ingestObject({ v: 2, tsMs: 2000, hookEventName: 'Stop', conversationId: 'conv-slim', invocationNum: 1, error: 'turn1-err', terminationReason: 'ERROR' }, { silent: true });
        const delayedSameTurn = receiver.ingestObject({ v: 2, tsMs: 2040, hookEventName: 'PostInvocation', conversationId: 'conv-slim', invocationNum: 1 }, { silent: true });
        assert.equal(delayedSameTurn?.session.orbMode, 'error', 'delayed same-turn PostInvocation must NOT reopen stopped session');
        assert.equal(delayedSameTurn?.session.lastError, 'turn1-err');

        const turn2 = receiver.ingestObject({ v: 2, tsMs: 2500, hookEventName: 'PostInvocation', conversationId: 'conv-slim', invocationNum: 2, modelName: 'gemini-3-pro' }, { silent: true });
        assert.equal(turn2?.session.orbMode, 'composing');
        assert.equal(turn2?.session.startedAt, 2500, 'turn 2 PostInvocation must reset startedAt');
        assert.equal(turn2?.session.lastError, null, 'turn 2 PostInvocation must clear stale turn 1 error');

        // Real Antigravity 0-based per-turn invocationNum reset + Stop(fullyIdle: false -> breathing) race guard
        receiver.ingestObject({ v: 2, tsMs: 10_000, hookEventName: 'PostInvocation', conversationId: 'conv-reset', invocationNum: 3 }, { silent: true });
        receiver.ingestObject({ v: 2, tsMs: 11_000, hookEventName: 'Stop', conversationId: 'conv-reset', fullyIdle: false }, { silent: true });
        const hooksBefore = db.listHookEvents(50, 'conv-reset').length;
        const lateBreathPost = receiver.ingestObject({ v: 2, tsMs: 11_040, hookEventName: 'PostInvocation', conversationId: 'conv-reset', invocationNum: 0 }, { silent: true });
        assert.equal(lateBreathPost?.session.orbMode, 'breathing', 'delayed 40ms same-turn PostInvocation must NOT flip breathing back to composing');
        assert.equal(db.listHookEvents(50, 'conv-reset').length, hooksBefore, 'rejected same-turn PostInvocation must NOT insert duplicate hook_events row');
        const nextTurnResetZero = receiver.ingestObject({ v: 2, tsMs: 14_000, hookEventName: 'PostInvocation', conversationId: 'conv-reset', invocationNum: 0, modelName: 'gemini-4-neon' }, { silent: true });
        assert.equal(nextTurnResetZero?.session.orbMode, 'composing', 'Turn-2 PostInvocation resetting invocationNum to 0 after >=1500ms MUST reactivate');
        assert.equal(nextTurnResetZero?.session.startedAt, 14_000);
      } finally {
        db.close();
      }
    } finally {
      rmTempDir(tmp);
    }

    // Verify dist/marketplace-core structure & clean Marketplace-Core AGENTS.md (zero broken sidecar:// links)
    const mktCore = path.join(ROOT, 'dist/marketplace-core');
    assert.equal(fs.existsSync(path.join(mktCore, 'bin')), false, 'marketplace-core must contain no native binaries');
    assert.equal(fs.existsSync(path.join(mktCore, 'sidecars')), false, 'marketplace-core must omit sidecar');
    const slimHooks = JSON.parse(fs.readFileSync(path.join(mktCore, 'hooks.json'), 'utf8'))['agy-oasis-telemetry'];
    assert.deepEqual(Object.keys(slimHooks).filter((k) => k !== 'enabled').sort(), ['PostInvocation', 'SessionStart', 'Stop']);
    const coreRules = fs.readFileSync(path.join(mktCore, 'rules/AGENTS.md'), 'utf8');
    assert.equal(coreRules.includes('sidecar://'), false, 'marketplace-core AGENTS.md must not emit broken sidecar:// links');
    assert.match(coreRules, /oasis_open_cockpit/);
    assert.match(coreRules, /oasis_open_atelier/);
    const coreBranchSkill = fs.readFileSync(path.join(mktCore, 'skills/branch-session/SKILL.md'), 'utf8');
    assert.equal(/sidecar|session\.fork/i.test(coreBranchSkill), false, 'marketplace-core branch-session skill must not reference unavailable sidecar RPCs');
    for (const view of ['card.html', 'cockpit.html', 'atelier.html']) {
      const sz = fs.statSync(path.join(mktCore, 'dist/ui', view)).size;
      assert.ok(sz > 5000 && sz < 200 * 1024, `marketplace-core dist/ui/${view} expected 5..200 KiB, got ${(sz / 1024).toFixed(1)} KiB`);
    }
  });

  it('5. v3.0 Multi-View Native ui:// MCP Apps: 3 resources, zero global duplication, strict Atelier validation & surfaceStyle fallback', async () => {
    const tmp = makeTempDir('oasis-v300-mcp-');
    const env = { ...process.env, AGY_OASIS_HOME: path.join(tmp, 'oasis'), PLUGIN_DATA: path.join(tmp, 'pdata'), AGY_OASIS_VAULT: 'memory' };
    const bridge = new daemon.ThinMcpBridge({ env });
    try {
      const toolsResp = await bridge.handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
      const tools = toolsResp.result.tools;
      assert.equal(tools.length, 15);
      for (const t of tools) {
        const eps = t._meta?.['com.google.antigravity/ui']?.entrypoints ?? [];
        assert.equal(eps.some((e) => e.type === 'global'), false, `${t.name} must not declare a duplicate global entrypoint`);
      }

      const resList = await bridge.handleMessage({ jsonrpc: '2.0', id: 2, method: 'resources/list' });
      assert.deepEqual(
        resList.result.resources.map((r) => r.uri),
        ['ui://oasis/card.html', 'ui://oasis/cockpit.html', 'ui://oasis/atelier.html'],
      );
      for (const uri of ['ui://oasis/card.html', 'ui://oasis/cockpit.html', 'ui://oasis/atelier.html']) {
        const read = await bridge.handleMessage({ jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri } });
        const doc = read.result.contents[0];
        assert.equal(doc.mimeType, 'text/html;profile=mcp-app');
        assert.ok(doc.text.startsWith('<!doctype html>'));
        assert.ok(doc.text.length < 1024 * 1024);
        assert.equal(/https?:\/\/cdn|unpkg\.com|cdnjs\.cloudflare/i.test(doc.text), false);
      }

      // Default surfaceStyle is always concrete ('flat' or 'layered'), never undefined
      const atelierOpen = await bridge.callTool('oasis_open_atelier', {});
      assert.ok(typeof atelierOpen.result.structuredContent.theme.surfaceStyle === 'string');
      assert.equal(atelierOpen.result.structuredContent.summary.includes('undefined'), false);

      // Cockpit snapshot includes non-empty summary & theme catalog exposes s1 canvas swatch
      const snapRes = await bridge.callTool('oasis_app_snapshot', {});
      assert.ok(typeof snapRes.result.structuredContent.summary === 'string' && snapRes.result.structuredContent.summary.length > 0);
      assert.equal(snapRes.result.structuredContent.owner, 'cli');
      const catRes = await bridge.callTool('oasis_app_theme_catalog', {});
      assert.equal(catRes.result.structuredContent.presets.length, 42);
      assert.ok(typeof catRes.result.structuredContent.presets[0].preview.s1 === 'string');
      assert.ok(typeof catRes.result.structuredContent.presets[0].previewDark.s1 === 'string');
      for (const p of catRes.result.structuredContent.presets) {
        assert.equal(p.zhTwName, i18n.toZhTw(p.zhName), `zhTwName parity mismatch for preset ${p.id}`);
      }
      assert.equal(i18n.toZhTw('薄暮紫岚'), '薄暮紫嵐');
      assert.equal(i18n.toZhTw('沧澜青灰'), '滄瀾青灰');

      // set_scene and focus_recap both preserve owner pill metadata
      const sceneRes = await bridge.callTool('oasis_set_scene', { scene: 'zen' });
      assert.equal(sceneRes.result.structuredContent.owner, 'cli');
      const recapRes = await bridge.callTool('oasis_focus_recap', { days: 7 });
      assert.equal(recapRes.result.structuredContent.owner, 'cli');

      // SQL LIMIT works on db.listExternalWorkers
      const dbLimit = new store.OasisDb({ dbPath: path.join(tmp, 'limit-check.db') });
      try {
        for (let i = 0; i < 5; i++) {
          dbLimit.upsertExternalWorker({
            workerId: `w-${i}`, backend: 'codex', status: 'done',
            createdAtMs: 1000 + i * 100, updatedAtMs: 1000 + i * 100,
          });
        }
        assert.equal(dbLimit.listExternalWorkers(undefined, undefined, 2).length, 2);
      } finally {
        dbLimit.close();
      }

      // Strict validation rejects unknown preset and unlisted properties
      const badPreset = await bridge.callTool('oasis_app_apply_atelier', { preset: 'nonexistent-theme' });
      assert.equal(badPreset.result.isError, true);
      const extraField = await bridge.callTool('oasis_app_apply_atelier', { resetToNative: true });
      assert.equal(extraField.result.isError, true);

      // Valid eager write-through persists to config.json
      const applyRes = await bridge.callTool('oasis_app_apply_atelier', {
        preset: 'celadon',
        mode: 'dark',
        surfaceStyle: 'flat',
        userBubbleStyle: 'rail',
        proseAccent: 'editorial',
        surfaceGrain: true,
      });
      assert.equal(applyRes.result.isError, undefined);
      assert.equal(applyRes.result.structuredContent.ok, true);
      assert.equal(applyRes.result.structuredContent.theme.preset, 'celadon');
      assert.equal(applyRes.result.structuredContent.theme.surfaceStyle, 'flat');

      const savedCfg = JSON.parse(fs.readFileSync(path.join(tmp, 'oasis/config.json'), 'utf8'));
      assert.equal(savedCfg.theme.preset, 'celadon');
      assert.equal(savedCfg.theme.params.userBubbleStyle, 'rail');

      // Dev env override works cleanly
      const customHtml = path.join(tmp, 'custom-card.html');
      fs.writeFileSync(customHtml, '<!doctype html><title>Dev Card Override</title>');
      assert.ok(daemon.readMcpAppHtml('card', { OASIS_APP_CARD_HTML: customHtml }).includes('Dev Card Override'));
    } finally {
      await bridge.close();
      rmTempDir(tmp);
    }
  });

  it('6. v3.0.2 craft & motion restoration: Pinned/Needs-Input sidebar beams, top-right orb, bottom comet + orbital ring, Waiting-for-subagent cursive & 300+ t/s Band', async () => {
    const [sidebarRowState, sensory, bandPhys, bandQuips, thoughtCursive] = await Promise.all([
      loadWorkspaceModule('stage-ui', 'modules/sidebar-row-state'),
      loadWorkspaceModule('sensory-engine'),
      loadWorkspaceModule('sensory-engine', 'band-physics'),
      loadWorkspaceModule('sensory-engine', 'band-quips'),
      loadWorkspaceModule('stage-ui', 'modules/thought-cursive'),
    ]);

    // 1. Pinned is neutral (never forced idle), Needs Input resolves waiting
    const mk = (tag, text = '', attrs = {}, children = []) => {
      const el = {
        tagName: tag, textContent: text, parentElement: null, previousElementSibling: null, children,
        getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
        matches(sel) {
          return sel.split(',').some((s) => {
            const p = s.trim();
            if (p === tag.toLowerCase()) return true;
            if (p.startsWith('.')) return String(el.getAttribute('class') || '').split(/\s+/).includes(p.slice(1));
            const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(p);
            return m ? (m[2] !== undefined ? el.getAttribute(m[1]) === m[2] : el.getAttribute(m[1]) !== null) : false;
          });
        },
        closest(sel) { for (let c = el; c; c = c.parentElement) if (c.matches(sel)) return c; return null; },
        querySelector(sel) { for (const ch of el.children) { if (ch.matches(sel)) return ch; const h = ch.querySelector(sel); if (h) return h; } return null; },
      };
      for (let i = 0; i < children.length; i++) { children[i].parentElement = el; children[i].previousElementSibling = i > 0 ? children[i - 1] : null; }
      return el;
    };
    const pinnedRunRow = mk('DIV', '', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'pinned-run' });
    const pinnedGroup = mk('DIV', '', {}, [mk('H3', 'Pinned'), pinnedRunRow]);
    const needsInputRow = mk('DIV', '', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'needs-in' });
    const needsInputGroup = mk('DIV', '', {}, [mk('H3', 'Needs Input'), needsInputRow]);
    // Flat sibling list & data-section="pinned" after Running heading must NEVER bleed 'running' into idle Pinned rows
    const flatRunRow = mk('DIV', '', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'flat-run' });
    const flatPinnedIdleRow = mk('DIV', '', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'flat-pinned-idle' });
    const flatList = mk('DIV', '', {}, [mk('H3', 'Running'), flatRunRow, mk('H3', 'Pinned'), flatPinnedIdleRow]);
    const attrPinnedRow = mk('DIV', '', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'attr-pinned' });
    const attrPinnedHost = mk('DIV', '', { 'data-section': 'pinned' }, [attrPinnedRow]);
    const attrList = mk('DIV', '', {}, [mk('H3', 'Running'), attrPinnedHost]);
    mk('ASIDE', '', {}, [pinnedGroup, needsInputGroup, flatList, attrList]);
    assert.equal(sidebarRowState.detectSidebarRowSection(pinnedRunRow), null, 'Pinned section must not force rows idle');
    assert.equal(sidebarRowState.detectSidebarRowSection(flatPinnedIdleRow), null, 'flat Pinned heading must stop walk and not inherit preceding Running');
    assert.equal(sidebarRowState.detectSidebarRowSection(attrPinnedRow), null, 'data-section="pinned" must stop walk and not inherit preceding Running');
    assert.equal(sidebarRowState.detectSidebarRowSection(needsInputRow), 'waiting', 'Needs Input section must resolve waiting');
    assert.equal(sidebarRowState.resolveSidebarRowState(pinnedRunRow, 'pinned-run', { sidebarStates: { 'pinned-run': { state: 'running', updatedAt: 100 } } }, sidebarRowState.createSidebarRowTracker(), 500), 'running');
    assert.equal(sidebarRowState.resolveSidebarRowState(flatPinnedIdleRow, 'flat-pinned-idle', { sidebarStates: {} }, sidebarRowState.createSidebarRowTracker(), 500), 'idle');
    assert.equal(sidebarRowState.resolveSidebarRowState(needsInputRow, 'needs-in', { sidebarStates: {} }, sidebarRowState.createSidebarRowTracker(), 500), 'waiting');

    // 2. Perimeter Ring bottom-edge comet + pulseBeat preserves working mood
    const g = { x: 1, y: 1, w: 600, h: 100, r: 12 };
    const topPt = sensory.pointOnRoundedRect(g, sensory.computeTopEdgeGlintPct(g, 0.5));
    const botPt = sensory.pointOnRoundedRect(g, sensory.computeBottomEdgeGlintPct(g, 0.5));
    assert.ok(Math.abs(topPt.y - 1) < 0.5 && Math.abs(botPt.y - 101) < 0.5, 'bottom comet must sit cleanly on bottom edge');

    // 3. Waiting for subagent / background task cursive vs prose upright
    const makeDom = (text) => {
      const span = {
        tagName: 'DIV', textContent: text, childElementCount: 0, children: [], attrs: new Map(),
        parentElement: null, childNodes: [{ nodeType: 3, textContent: text }],
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        hasAttribute(k) { return this.attrs.has(k); },
        setAttribute(k, v) { this.attrs.set(k, v); },
        removeAttribute(k) { this.attrs.delete(k); },
        matches(sel) { return sel.split(',').some((p) => p.trim() === 'div' || p.trim() === '.text-muted-foreground' || (p.trim() === '[data-oasis-cursive="1"]' && this.attrs.get('data-oasis-cursive') === '1')); },
        closest() { return null; },
      };
      const root = {
        matches: () => false,
        closest: () => null,
        hasAttribute: () => false,
        removeAttribute() {},
        querySelectorAll(sel) { return sel.includes('data-oasis-cursive') ? (span.attrs.get('data-oasis-cursive') === '1' ? [span] : []) : [span]; },
      };
      return { root, span };
    };
    for (const phrase of ['Waiting for subagent', 'Waiting for subagents', 'Waiting for background task', 'Waiting for input', '等待子代理']) {
      const { root, span } = makeDom(phrase);
      thoughtCursive.syncThoughtCursiveMarkers(root, true, root);
      assert.equal(span.getAttribute('data-oasis-cursive'), '1', `expected cursive on "${phrase}"`);
    }
    const prose = makeDom('Waiting for the user to review');
    thoughtCursive.syncThoughtCursiveMarkers(prose.root, true, prose.root);
    assert.equal(prose.span.getAttribute('data-oasis-cursive'), null, 'prose sentence must stay upright');

    // 4. Vibe Band lively 301 t/s tempo, per-beat glyph emission & companion groove
    assert.ok(bandQuips.bandTempoMul(301) >= 1.90 && bandQuips.bandTempoMul(301) <= 1.95, `301 t/s mul expected 1.90..1.95, got ${bandQuips.bandTempoMul(301)}`);
    const band = new bandPhys.BandPhysics();
    band.setLiveTelemetry(3, 301, true);
    band.setAiWorking(true, 'working');
    for (let t = 0; t < 1200; t += 40) band.step(40);
    assert.ok(band.notes.length >= 2, `301 t/s band should actively emit glyphs, got ${band.notes.length}`);

    // 5. sign-release.mjs fails closed when validFrom is missing
    const { signReleaseArtifacts } = await import('../scripts/sign-release.mjs');
    const tmpMissingFrom = makeTempDir('oasis-v302-nofrom-');
    try {
      const { generateKeyPairSync } = await import('node:crypto');
      const { publicKey, privateKey } = generateKeyPairSync('ed25519');
      const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
      const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
      fs.writeFileSync(path.join(tmpMissingFrom, 'agy-oasis-3.0.2.bundle.gz'), Buffer.from('gz'));
      await assert.rejects(
        () => signReleaseArtifacts({
          dir: tmpMissingFrom, version: '3.0.2', privateKeyPem: privPem, keyId: 'k-nofrom',
          pinnedKeys: { 'k-nofrom': { algorithm: 'ed25519', status: 'active', scopes: ['release-bundle'], publicKeyPem: pubPem, validUntil: '2028-01-01T00:00:00Z' } },
        }),
        /outside its validFrom\/validUntil window/,
      );
    } finally {
      rmTempDir(tmpMissingFrom);
    }
  });
});
