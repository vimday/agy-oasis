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

  it('7. v3.0.3 serene bi-chromatic motion & 21-point robustness regressions', async () => {
    const [flatSeam, sidebarRowState, sensory, stateHelpers, livingDom] = await Promise.all([
      loadWorkspaceModule('stage-ui', 'modules/flat-shell-seam'),
      loadWorkspaceModule('stage-ui', 'modules/sidebar-row-state'),
      loadWorkspaceModule('sensory-engine'),
      loadWorkspaceModule('stage-ui', 'state-helpers'),
      loadWorkspaceModule('sensory-engine', 'living-stage-dom'),
    ]);

    // P0-1: non-flat syncFlatShellSeamMarkers(..., false) preserves scroll-feather attribute
    const mkAttrEl = (init = {}) => {
      const m = new Map(Object.entries(init));
      return {
        getAttribute: (k) => m.get(k) ?? null,
        setAttribute: (k, v) => { m.set(k, String(v)); },
        removeAttribute: (k) => { m.delete(k); },
        hasAttribute: (k) => m.has(k),
      };
    };
    const paneEl = mkAttrEl({ 'data-oasis-flat-shell': '1' });
    const featherEl = mkAttrEl({ 'data-oasis-scroll-feather': '1', 'data-oasis-feather-top': '1' });
    const fakeDoc = {
      body: {},
      querySelector: (sel) => (sel.includes('data-oasis-flat-shell') ? paneEl : null),
      querySelectorAll: (sel) => {
        const res = [];
        if (sel.includes('data-oasis-flat-shell') && paneEl.hasAttribute('data-oasis-flat-shell')) res.push(paneEl);
        if (sel.includes('data-oasis-scroll-feather') && featherEl.hasAttribute('data-oasis-scroll-feather')) res.push(featherEl);
        return res;
      },
    };
    flatSeam.syncFlatShellSeamMarkers(fakeDoc, {}, false);
    assert.equal(paneEl.getAttribute('data-oasis-flat-shell'), null, 'flat seam marker must clear');
    assert.equal(featherEl.getAttribute('data-oasis-scroll-feather'), '1', 'scroll-feather must survive non-flat sync');

    // P0-2: oasis_set_scene mute-only keeps custom pianoMode/acousticEngine & stage+muted:true writes atomically
    const tmpScene = makeTempDir('oasis-v303-scene-');
    const envScene = { ...process.env, AGY_OASIS_HOME: path.join(tmpScene, 'oasis'), PLUGIN_DATA: path.join(tmpScene, 'pdata'), AGY_OASIS_VAULT: 'memory' };
    fs.mkdirSync(envScene.AGY_OASIS_HOME, { recursive: true });
    fs.writeFileSync(path.join(envScene.AGY_OASIS_HOME, 'config.json'), JSON.stringify({
      version: 2, scene: 'studio',
      sensory: { muted: true, pianoMode: 'koi', acousticEngine: 'kalimba', entityMode: 'companion' },
    }));
    const sceneBridge = new daemon.ThinMcpBridge({ env: envScene });
    try {
      const unmute = await sceneBridge.callTool('oasis_set_scene', { scene: 'studio', muted: false });
      assert.equal(unmute.result.isError, undefined);
      const afterUnmute = JSON.parse(fs.readFileSync(path.join(envScene.AGY_OASIS_HOME, 'config.json'), 'utf8'));
      assert.equal(afterUnmute.sensory.muted, false);
      assert.equal(afterUnmute.sensory.pianoMode, 'koi', 'same-scene mute toggle must preserve custom visualizer');
      assert.equal(afterUnmute.sensory.acousticEngine, 'kalimba', 'same-scene mute toggle must preserve custom timbre');

      const mutedStage = await sceneBridge.callTool('oasis_set_scene', { scene: 'stage', muted: true });
      assert.equal(mutedStage.result.isError, undefined);
      const afterStage = JSON.parse(fs.readFileSync(path.join(envScene.AGY_OASIS_HOME, 'config.json'), 'utf8'));
      assert.equal(afterStage.scene, 'stage');
      assert.equal(afterStage.sensory.muted, true, 'stage + muted:true must persist muted:true atomically');
    } finally {
      await sceneBridge.close();
      rmTempDir(tmpScene);
    }

    // P0-3 + T4-P0-1: OasisDesktopPetPortrait.swift & LocalClip guard all AVPlayer resume paths when playbackSuspended is true
    const portraitSwift = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetPortrait.swift'), 'utf8');
    const localClipSwift = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetLocalClip.swift'), 'utf8');
    assert.match(portraitSwift, /private var playbackSuspended = false/);
    assert.match(portraitSwift, /if !speaking && !sleepFading && !playbackSuspended \{ idlePlayer\.play\(\) \}/);
    assert.match(portraitSwift, /if visible && !sleepFading && !playbackSuspended \{ loop\.play\(\) \}/);
    assert.match(portraitSwift, /available, visible, !sleepFading, !playbackSuspended, let talkPlayer/);
    assert.match(portraitSwift, /crossfadeT < 0\.995 && idleParked && visible && !sleepFading && !playbackSuspended/);
    assert.match(localClipSwift, /private var portraitPlaybackSuspended = false/);

    // P0-5: Needs Input row with pulsing dot stays waiting (not forced running)
    const pulseDot = { tagName: 'SPAN', textContent: '', parentElement: null, previousElementSibling: null, children: [], getAttribute: (k) => (k === 'class' ? 'animate-pulse' : null), matches: (s) => s.split(',').some((p) => p.trim() === '.animate-pulse'), closest: () => null, querySelector: () => null };
    const waitRow = { tagName: 'DIV', textContent: '', parentElement: null, previousElementSibling: null, children: [pulseDot], getAttribute: (k) => (k === 'data-testid' ? 'conversation-row-sidebar' : null), matches: (s) => s.includes('conversation-row-sidebar'), closest: () => null, querySelector: (s) => (pulseDot.matches(s) ? pulseDot : null) };
    const waitHeading = { tagName: 'H3', textContent: 'Needs Input', parentElement: null, previousElementSibling: null, children: [], getAttribute: () => null, matches: (s) => s.includes('h3'), closest: () => null, querySelector: () => null };
    const waitGroup = { tagName: 'DIV', textContent: '', parentElement: null, previousElementSibling: null, children: [waitHeading, waitRow], getAttribute: () => null, matches: () => false, closest: () => null, querySelector: () => null };
    pulseDot.parentElement = waitRow; waitRow.parentElement = waitGroup; waitHeading.parentElement = waitGroup; waitRow.previousElementSibling = waitHeading;
    assert.equal(sidebarRowState.resolveSidebarRowState(waitRow, 'wait-pulse', { sidebarStates: {} }, sidebarRowState.createSidebarRowTracker(), 1000), 'waiting');

    // P0-7 + P1-6 + Low-5: same-ms PostToolUse after Stop(breathing), SpoolTailer .retry priority, and limit=0
    const tmpHook = makeTempDir('oasis-v303-hook-');
    try {
      const hookPaths = protocol.getOasisPaths({ AGY_OASIS_HOME: path.join(tmpHook, 'oasis') }, 'cli');
      const db = new store.OasisDb({ dbPath: hookPaths.dbPath });
      try {
        const settings = new store.SettingsStore({ db, configPath: hookPaths.configPath });
        const receiver = new daemon.HookReceiver({ paths: hookPaths, db, settings, rulesEngine: new store.RulesEngine(), enableSocket: false });
        receiver.ingestObject({ v: 2, tsMs: 20_000, hookEventName: 'Stop', conversationId: 'conv-same-ms', fullyIdle: false }, { silent: true });
        const rowsBefore = db.listHookEvents(50, 'conv-same-ms').length;
        const sameMsPost = receiver.ingestObject({ v: 2, tsMs: 20_000, hookEventName: 'PostToolUse', conversationId: 'conv-same-ms', toolName: 'run_command' }, { silent: true });
        assert.equal(sameMsPost?.session.orbMode, 'breathing', 'same-ms PostToolUse after Stop(breathing) must preserve breathing');
        assert.equal(db.listHookEvents(50, 'conv-same-ms').length, rowsBefore, 'rejected same-ms PostToolUse must not insert duplicate hook row');
        db.upsertExternalWorker({ workerId: 'w0', backend: 'codex', status: 'running', createdAtMs: 1, updatedAtMs: 1 });
        assert.deepEqual(db.listExternalWorkers(undefined, undefined, 0), [], 'limit=0 must return empty array');
      } finally {
        db.close();
      }

      const spoolPath = path.join(tmpHook, 'spool.jsonl');
      let nowMs = 1000;
      let failFirst = true;
      const seen = [];
      const tailer = new daemon.SpoolTailer(spoolPath, (lines) => {
        if (failFirst) { failFirst = false; throw new Error('sqlite busy'); }
        seen.push(...lines);
        return lines.length;
      }, { baseBackoffMs: 100, now: () => nowMs });
      fs.writeFileSync(spoolPath, '{"seq":1}\n');
      assert.equal(tailer.drain(), 0);
      assert.equal(fs.existsSync(`${spoolPath}.retry`), true, 'failed batch must re-queue to .retry');
      fs.writeFileSync(spoolPath, '{"seq":2}\n');
      nowMs += 200;
      assert.equal(tailer.drain(), 1);
      assert.equal(tailer.drain(), 1);
      assert.deepEqual(seen, ['{"seq":1}', '{"seq":2}'], '.retry must replay strictly before newer spool.jsonl');
    } finally {
      rmTempDir(tmpHook);
    }

    // Aesthetic #1 + #2 + P1-1 + Low-1: pure hue-ordered OKLCH sidebar palette, waiting light exclusion, water-ripple ring & non-regressing pulse
    assert.ok(sensory.SIDEBAR_BEAM_PALETTES.oasis.some((c) => c.includes('--oasis-beam-2')) && sensory.SIDEBAR_BEAM_PALETTES.oasis.some((c) => c.includes('--oasis-beam-3')), 'oasis sidebar palette uses pure hue-ordered OKLCH beam stops');
    assert.ok(sensory.SIDEBAR_BEAM_PALETTES.oasis.every((c) => !c.includes('--oasis-syn-number')), 'oasis sidebar palette avoids muddy complementary sRGB mixing');
    let sbCss = '';
    const sbDoc = {
      documentElement: { style: { setProperty: () => {}, removeProperty: () => {} }, setAttribute: () => {}, removeAttribute: () => {} },
      head: { appendChild: (el) => { sbCss = el.textContent; } },
      getElementById: () => null,
      createElement: () => ({ id: '', textContent: '', remove: () => {} }),
    };
    const sbCtrl = new sensory.SidebarBeamController(sbDoc);
    sbCtrl.mount({ style: 'orbit', palette: 'monochrome', speedPct: 100, isDark: false });
    sbCtrl.dispose();
    assert.ok(sbCss.includes(':not([data-oasis-sb-state="waiting"])'), 'light monochrome override must preserve waiting amber cue');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('[data-mood="working"][data-speed-tier="3"] .oasis-pr-veil{opacity:.96}'), 'speed-tier liquid veil must scope to working mood');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('.oasis-pr-wrap.oasis-pr-wrap[data-spotlight="1"] .oasis-pr-veil{opacity:1}'), 'spotlight (0,4,0) specificity beats working speed-tier overrides');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('@keyframes oasis-pr-orbit{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}'), 'dual liquid ripple waves glide smoothly clockwise with zero hard dash cutoff');
    assert.ok(!/(?:^|[{;\s])filter:blur\(/.test(sensory.PERIMETER_RING_CSS), 'perimeter ring avoids per-frame CSS blur clipping');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('.oasis-pr-veil-wrap') && sensory.PERIMETER_RING_CSS.includes('.oasis-pr-squish') && sensory.PERIMETER_RING_CSS.includes('.oasis-pr-wave-a') && sensory.PERIMETER_RING_CSS.includes('.oasis-pr-wave-b') && sensory.PERIMETER_RING_CSS.includes('animation-duration:8.4s'), 'aspect-compensated dual-wave C1 smooth liquid ripple with wave-only crest bloom is present');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('.oasis-pr-veil{opacity:0!important}'), 'reduced-motion hides liquid ripple veil completely');
    // Perimeter ring optics & geometry hardening (v3.0.5): waiting amber glow, pure gray monochrome, Light crest >= 0.90 alpha, NaN-safe resize & square aspect
    const waitStops = sensory.resolvePerimeterStops('prism', true, 40, '#00B6E3', 'waiting', ['#D97706', '#F59E0B', '#D97706', '#7BB3FF'], 0);
    assert.ok(waitStops.glow.startsWith('rgba(217,119,6,'), 'waiting mood derives glow from amber beamStops[0] instead of cyan accentHex');
    const grayStops = sensory.resolvePerimeterStops('monolith', true, 40, '#808080', 'working', undefined, 200);
    assert.notEqual(grayStops.c2.toLowerCase(), '#00b6e3', 'pure achromatic gray stays monochrome instead of exploding into rainbow chroma');
    assert.ok(Number.parseInt(grayStops.c3.slice(1, 3), 16) - Number.parseInt(grayStops.c3.slice(3, 5), 16) < 40, 'pure neutral gray keeps near-neutral channel spread');
    const lightStops = sensory.resolvePerimeterStops('prism', false, 40, '#1B5DAF', 'working', undefined, 100);
    const lightSheenAlpha = Number(lightStops.sheen.match(/,([0-9.]+)\)$/)?.[1] ?? 0);
    assert.ok(lightSheenAlpha >= 0.90, `light mode crest pearl should stay rich >=0.90 alpha (got ${lightStops.sheen})`);
    const ringStyleMap = new Map();
    const mkNode = () => ({ className: '', style: { setProperty: (k, v) => ringStyleMap.set(k, v) }, setAttribute: () => {}, getAttribute: () => null, removeAttribute: () => {}, append: () => {}, appendChild: () => {}, remove: () => {} });
    const ringCtrl = new sensory.PerimeterRingController({ createElement: mkNode, createElementNS: mkNode }, 'v305');
    ringCtrl.resize(200, 200, 12, false);
    assert.equal(ringStyleMap.get('--oasis-pr-sy'), '1.000', 'square box uses 1.000 aspect ratio');
    ringCtrl.resize(Number.NaN, Number.NaN, Number.NaN, false);
    assert.ok(![...ringStyleMap.values()].some((v) => String(v).includes('NaN')), 'NaN resize inputs never leak NaN into CSS vars');
    ringCtrl.dispose();
    assert.ok(sbCss.includes('[data-oasis-sb-running="true"]::before{content:"";position:absolute;inset:0;z-index:-1;') && sbCss.includes('box-shadow:none;opacity:.62;'), 'sidebar running ::before paints behind row text without 4-sided box border');
    assert.ok(sbCss.includes('.oasis-sb-orbit{position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;overflow:hidden;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude;opacity:0}'), 'unselected running sidebar rows hide 4-sided orbit box border');
    assert.ok(sbCss.includes(') .oasis-sb-orbit{opacity:.28}') && sbCss.includes(') .oasis-sb-orbit-ring{animation:oasis-sb-rot') && sbCss.includes('.oasis-sb-slide{position:absolute;inset:0;pointer-events:none;transform:translate3d(22%,0,0);opacity:.78;will-change:auto;animation:none}'), 'hidden unselected sidebar beam layers stay animation:none and activate GPU animations only when selected');
    assert.ok(sbCss.includes('.oasis-sb-sheen-wrap{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;opacity:0}') && sbCss.includes('.oasis-sb-edge{bottom:0;width:60%;min-width:104px;max-width:176px;height:1.4px;filter:blur(.2px);opacity:0}'), 'unselected running sidebar rows hide top/bottom edge & sheen clutter, keeping only calm left rail + mist');
    assert.ok(sbCss.includes('[data-oasis-sb-running="true"]:is([data-selected="true"],[aria-selected="true"],[aria-current="page"],[data-active="true"])::before{opacity:0!important;animation:none!important}'), 'selected+running sidebar row hushes duplicate running wash');
    // Non-selected running sidebar rows: WAAPI getAnimations({subtree:true}) detects infinite dot spinners, skips Oasis ::before/beam-layer/idle/one-shot fade, and skips redundant getComputedStyle
    const dotChild = { getAttribute: () => '', closest: () => null };
    const oasisChild = { getAttribute: () => 'animate-pulse', closest: (s) => (s.includes('oasis-sb-beam-layer') ? {} : null) };
    const fadeChild = { getAttribute: (k) => (k === 'class' ? 'animate-fade-in' : 'animation: fadeIn 180ms ease-out'), closest: () => null };
    const dotRow = { matches: () => false, querySelector: () => null, querySelectorAll: (sel) => (sel === '*' ? [oasisChild, dotChild] : [oasisChild]) };
    const dotWin = { getComputedStyle: (el) => (el === dotChild ? { display: 'block', visibility: 'visible', opacity: '1', animationName: 'agy-dots', animationPlayState: 'running', animationIterationCount: 'infinite' } : { animationName: 'none', animationPlayState: 'running', animationIterationCount: '1' }) };
    assert.equal(sidebarRowState.detectSidebarRowDomState(dotRow, true, dotWin), 'running', 'detects non-Tailwind infinite CSS spinner in fallback mode');
    assert.equal(sidebarRowState.detectSidebarRowDomState(dotRow, false, dotWin), 'idle', 'suppresses pulse/dot spinner under Idle/Waiting sections');
    const hiddenWin = { getComputedStyle: () => ({ display: 'none', visibility: 'visible', opacity: '1', animationName: 'agy-dots', animationPlayState: 'running', animationIterationCount: 'infinite' }) };
    assert.equal(sidebarRowState.detectSidebarRowDomState(dotRow, true, hiddenWin), 'idle', 'ignores display:none spinners in fallback scan');
    const fadeRow = { matches: () => false, querySelector: () => null, querySelectorAll: () => [fadeChild] };
    assert.equal(sidebarRowState.detectSidebarRowDomState(fadeRow, true, null), 'idle', 'ignores finished one-shot animate-fade-in and non-infinite inline animation');
    let csCalls = 0;
    const waapiRow = {
      matches: () => false, querySelector: () => null, querySelectorAll: () => [], getAttribute: (k) => (k === 'data-oasis-sb-running' ? 'true' : null),
      getAnimations: () => [
        { playState: 'running', animationName: 'oasis-sb-breath', effect: { target: waapiRow, pseudoElement: '::before', getTiming: () => ({ iterations: Infinity }) } },
        { playState: 'idle', animationName: 'agy-dots', effect: { target: dotChild, getTiming: () => ({ iterations: Infinity }) } },
      ],
    };
    const spyWin = { getComputedStyle: () => { csCalls++; return { animationName: 'agy-dots', animationPlayState: 'running', animationIterationCount: 'infinite' }; } };
    assert.equal(sidebarRowState.detectSidebarRowDomState(waapiRow, true, spyWin), 'idle', 'WAAPI skips Oasis row::before and idle animations without falling through to getComputedStyle');
    assert.equal(csCalls, 0, 'WAAPI path skips redundant getComputedStyle scan on idle rows');
    waapiRow.getAnimations = () => [{ playState: 'running', animationName: 'agy-dots', effect: { target: dotChild, getComputedTiming: () => ({ iterations: Infinity }) } }];
    assert.equal(sidebarRowState.detectSidebarRowDomState(waapiRow, true, spyWin), 'running', 'WAAPI detects running infinite dot spinner');
    assert.equal(protocol.isSafePackId('constructor'), false, 'isSafePackId blocks prototype keys');
    assert.equal(protocol.isSafePackId('toString'), false, 'isSafePackId blocks toString');
    const [sidecarHttpMod, proxyRedirectMod, vaultPlatformMod] = await Promise.all([
      loadWorkspaceModule('daemon', 'sidecar-http'),
      loadWorkspaceModule('power-services', 'proxy/proxy-redirect'),
      loadWorkspaceModule('power-services', 'accounts/vault-platform'),
    ]);
    assert.equal(sidecarHttpMod.isAllowedLoopbackHost('localhost', 65337), false, 'implicit port 80 rejected when expectedPort differs');
    assert.equal(sidecarHttpMod.isAllowedLoopbackHost('127.0.0.1:65337', 65337), true);
    assert.equal(proxyRedirectMod.isLocalOrPrivateHost('fec0::1'), true, 'blocks deprecated IPv6 site-local fec0::/10');
    assert.equal(proxyRedirectMod.isLocalOrPrivateHost('::ffff:0:8.8.8.8'), true, 'blocks SIIT ::ffff:0:0:0/96');
    assert.equal(proxyRedirectMod.isLocalOrPrivateHost('::127.0.0.1'), true, 'blocks IPv4-compatible ::/96');
    const fakeRes = { statusCode: 200, statusMessage: 'OK', headers: { 'set-cookie': ['a=1; Expires=Wed, 21 Oct 2026 07:28:00 GMT', 'b=2; Path=/'] }, readableEnded: true, complete: true, on: () => {}, once: () => {}, resume: () => {} };
    const wrapped = proxyRedirectMod.wrapIncomingMessage(fakeRes, () => {}, 'https://example.com/', 1024, undefined, 'HEAD');
    assert.deepEqual(wrapped.headers.getSetCookie(), ['a=1; Expires=Wed, 21 Oct 2026 07:28:00 GMT', 'b=2; Path=/']);
    const innerTok = Buffer.from(JSON.stringify({ id_token_email: 'b@example.com' })).toString('base64');
    const meta = vaultPlatformMod.extractCredentialMeta(Buffer.from(JSON.stringify({ id_token_email: 'a@example.com', token: innerTok })));
    assert.equal(meta.emailConflict, true, 'cross-layer direct email conflict must be flagged');
    assert.equal(meta.email, '');

    const attrs = new Map();
    const mkSvgNode = () => {
      const m = new Map();
      return {
        style: {}, setAttribute: (k, v) => { m.set(k, String(v)); }, getAttribute: (k) => m.get(k) ?? null,
        setAttributeNS: (_ns, k, v) => { m.set(k, String(v)); }, append: () => {}, appendChild: () => {},
      };
    };
    const svgNodes = [];
    const fakeSvgDoc = {
      createElement: () => ({ className: '', style: { setProperty: () => {} }, setAttribute: (k, v) => { attrs.set(k, String(v)); }, getAttribute: (k) => attrs.get(k) ?? null, removeAttribute: (k) => { attrs.delete(k); }, append: () => {}, appendChild: () => {}, remove: () => {} }),
      createElementNS: () => { const n = mkSvgNode(); svgNodes.push(n); return n; },
    };
    const ring = new sensory.PerimeterRingController(fakeSvgDoc);
    ring.resize(600, 96, 16);
    assert.ok(svgNodes.some((n) => n.getAttribute('width') === '598' && n.getAttribute('height') === '94'), 'initial 600x96 resize must populate SVG rect geometry');
    ring.update({ pct: 40, themeSlug: 'prism', isDark: true, mood: 'working', tokensPerSec: 120 });
    ring.pulse(0.4);
    assert.equal(attrs.get('data-mood'), 'working', 'typing pulse while working must not reset mood to typing');
    ring.dispose();

    // P1-2: attachActorDragSession calls onCancel on click without drag and strips data-dragging
    const docListeners = new Map();
    const actorAttrs = new Map();
    const stageEl = {
      ownerDocument: {
        addEventListener: (t, fn) => { docListeners.set(t, fn); },
        removeEventListener: (t) => { docListeners.delete(t); },
      },
      getBoundingClientRect: () => ({ left: 0, width: 400 }),
    };
    const actorEl = {
      style: {},
      setAttribute: (k, v) => { actorAttrs.set(k, String(v)); },
      removeAttribute: (k) => { actorAttrs.delete(k); },
      getAttribute: (k) => actorAttrs.get(k) ?? null,
    };
    let cancelled = false;
    livingDom.attachActorDragSession(stageEl, actorEl, { button: 0, clientX: 100, preventDefault: () => {} }, {
      onStart: () => {}, onMoveXPct: () => {}, onDrop: () => {}, onCancel: () => { cancelled = true; },
    });
    docListeners.get('pointerup')?.({ clientX: 101 });
    assert.equal(cancelled, true, 'sub-threshold click must invoke onCancel');
    assert.equal(actorAttrs.get('data-dragging'), undefined, 'data-dragging must be cleared on cancel');

    // P1-3: data-oasis-preview="1" prevents daemon sync from clobbering live Command Palette preview
    const previewDoc = {
      documentElement: { getAttribute: (k) => (k === 'data-oasis-preview' ? '1' : null) },
      body: null,
    };
    const handles = { themeHandle: null, lastThemeHash: '', themeKey: '', customCss: null, compiled: { tokens: { mode: 'dark' }, hash: 'preview-hash' } };
    const stageState = { config: { theme: { applyToHost: true, preset: 'prism', params: { mode: 'dark' } }, locale: { locale: 'en', translateHostUi: false } }, customCss: null, compiledTheme: null };
    stateHelpers.syncHostThemeAndLocale(previewDoc, stageState, null, handles);
    assert.equal(handles.themeHandle, null, 'active preview must skip host theme overwrite');
    assert.equal(stageState.compiledTheme?.hash, 'preview-hash');

    // P1-7: applyPluginUpdate reports status='failed' with check error instead of 'Already up to date.'
    const tmpUpd = makeTempDir('oasis-v303-upd-');
    try {
      const fakePluginDir = path.join(tmpUpd, 'plugins', 'agy-oasis');
      fs.mkdirSync(fakePluginDir, { recursive: true });
      fs.writeFileSync(path.join(fakePluginDir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '3.0.2' }));
      const updRes = await daemon.applyPluginUpdate({
        paths: { oasisHome: path.join(tmpUpd, 'oasis') },
        env: { ...process.env, AGY_OASIS_PLUGIN_DIR: fakePluginDir },
        updateService: {
          repo: { owner: 'vimday', repo: 'agy-oasis' },
          getState: () => ({ channel: 'stable' }),
          setInstallPhase: () => {},
          check: async () => ({ updateAvailable: false, error: 'GitHub API 503 unavailable' }),
        },
      });
      assert.equal(updRes.ok, false);
      assert.equal(updRes.status, 'failed');
      assert.match(updRes.error ?? '', /GitHub API 503 unavailable/);
    } finally {
      rmTempDir(tmpUpd);
    }

    // 4-Track Self-Audit P0 Regressions (T1-P0-1, T2-P0-1, T2-P0-2, T3-P0-1, T3-P0-2)
    const [composerDom, studioTransport] = await Promise.all([
      loadWorkspaceModule('stage-ui', 'modules/composer-dom-running'),
      loadWorkspaceModule('studio-ui', 'transport'),
    ]);

    // T1-P0-1: Red-primary Send button (#E04F44) must NOT trigger idle working lockout
    class FakeEl {}
    const prevHtmlEl = globalThis.HTMLElement;
    globalThis.HTMLElement = FakeEl;
    try {
      const mkBtn = (attrs, bg) => Object.assign(new FakeEl(), {
        tagName: 'BUTTON', isConnected: true, ownerDocument: { documentElement: { _root: true } },
        hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
        getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
        getBoundingClientRect: () => ({ left: 500, top: 10, width: 32, height: 32 }),
        querySelectorAll: () => [], closest: () => null, _bg: bg,
      });
      const fakeWin = {
        getComputedStyle: (el) => (el?._root
          ? { getPropertyValue: (k) => (k === '--primary' ? '#E04F44' : '') }
          : { display: 'flex', visibility: 'visible', opacity: '1', backgroundColor: el._bg, color: '' }),
      };
      const sendPrimaryBtn = mkBtn({ 'aria-label': 'Send' }, 'rgb(224, 79, 68)');
      const unnamedPrimaryBtn = mkBtn({ class: 'rounded-full' }, 'rgb(224, 79, 68)');
      const realStopBtn = mkBtn({ class: 'rounded-full' }, 'rgb(239, 68, 68)');
      const mkToolbar = (btn) => ({ getBoundingClientRect: () => ({ left: 0, width: 600 }), querySelectorAll: () => [btn] });
      assert.equal(composerDom.detectComposerDomRunning({}, null, mkToolbar(sendPrimaryBtn), null, '', fakeWin, true), false, 'Send button must not trigger working');
      assert.equal(composerDom.detectComposerDomRunning({}, null, mkToolbar(unnamedPrimaryBtn), null, '', fakeWin, true), false, 'Unnamed --primary button matching Aperture red must not trigger working');
      assert.equal(composerDom.detectComposerDomRunning({}, null, mkToolbar(realStopBtn), null, '', fakeWin, true), true, 'Distinct red Stop button must still detect running');
    } finally {
      globalThis.HTMLElement = prevHtmlEl;
    }

    // T2-P0-1: sign-release.mjs handles Stage 1 release-keys.ts without matching TS interface algorithm field
    const { signReleaseArtifacts } = await import('../scripts/sign-release.mjs');
    const tmpStage1 = makeTempDir('oasis-v303-stage1-');
    try {
      const { generateKeyPairSync } = await import('node:crypto');
      const { privateKey } = generateKeyPairSync('ed25519');
      const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
      fs.writeFileSync(path.join(tmpStage1, 'agy-oasis-3.0.3.bundle.gz'), Buffer.from('gz'));
      const stage1Res = await signReleaseArtifacts({ dir: tmpStage1, version: '3.0.3', privateKeyPem: privPem, keyId: 'k-stage1' });
      assert.equal(stage1Res.ok, true);
      assert.equal(stage1Res.signed, 1);
    } finally {
      rmTempDir(tmpStage1);
    }

    // T2-P0-2: HookReceiver.ingestBatchLines propagates SQLite write errors (no silent swallow)
    const failingDb = {
      transaction: (fn) => fn(),
      insertHookEvent: () => { throw new Error('SQLITE_BUSY: database is locked'); },
      upsertActiveSession: () => {},
    };
    const errRecv = new daemon.HookReceiver({
      db: failingDb,
      paths: protocol.getOasisPaths({ AGY_OASIS_HOME: tmpUpd }, 'cli'),
      settings: { getConfig: () => ({ telemetry: { enabled: true } }) },
      rulesEngine: new store.RulesEngine(),
      enableSocket: false,
    });
    assert.throws(() => errRecv.ingestBatchLines([JSON.stringify({ v: 2, tsMs: 50_000, hookEventName: 'PreToolUse', conversationId: 'c1' })]), /SQLITE_BUSY/);

    // T3-P0-1: createStudioApiProxy preserves undefined for omitted optional methods
    const proxied = studioTransport.createStudioApiProxy(() => ({ isRpcTransport: true, getSnapshot: async () => ({}) }));
    assert.equal(typeof proxied.getSnapshot, 'function');
    assert.equal(proxied.discoverFonts, undefined, 'omitted optional transport method must stay undefined');
    assert.equal(proxied.importCustomPet, undefined, 'omitted optional transport method must stay undefined');

    // T3-P0-2: pet.importCustom accepts full 16 MiB base64 payload (22,369,624 chars)
    const importSchema = protocol.RpcSchemaMap['pet.importCustom'].params;
    assert.equal(importSchema.safeParse({ fileName: 'pack.zip', dataBase64: 'A'.repeat(22_369_624) }).success, true);
    assert.equal(importSchema.safeParse({ fileName: 'pack.zip', dataBase64: 'A'.repeat(22_369_625) }).success, false);

    // v3.0.4 Dual-Mode (Sidecar + Full Oasis) & Hot-Upgrade Reliability Regressions
    const [sidecarUrlMod, petAssetsMod, nativePageStateMod, cssEditorialMod] = await Promise.all([
      loadWorkspaceModule('studio-ui', 'sidecar-url'),
      loadWorkspaceModule('daemon', 'pet-assets'),
      loadWorkspaceModule('stage-ui', 'modules/native-page-state'),
      loadWorkspaceModule('theme-engine', 'css-editorial'),
    ]);
    assert.equal(
      sidecarUrlMod.resolveSidecarUrl('/api/snapshot', 'http://127.0.0.1:43210/oasis/index.html'),
      'http://127.0.0.1:43210/oasis/api/snapshot',
      'resolveSidecarUrl preserves non-root path prefix for proxy-mounted Sidecar panes',
    );
    assert.equal(
      sidecarUrlMod.resolveSidecarUrl('/pet-art/claude/idle.webp?v=1', 'http://127.0.0.1:43210/'),
      'http://127.0.0.1:43210/pet-art/claude/idle.webp?v=1',
    );
    const defaultCfg = protocol.OasisConfigSchema.parse({});
    const stageSrc = daemon.buildStageInjectionSource('/*stage*/', { config: defaultCfg }, 'tok-v304');
    assert.ok(stageSrc.includes('delete globalThis.OasisStudio') && stageSrc.includes('delete globalThis.__OasisStudioToken'), 'stage reinjection clears stale OasisStudio bundle cache');
    assert.ok(stageSrc.includes('globalThis.__OasisStageToken = "tok-v304"'), 'stage reinjection stamps stage token');
    const sidecarServerSrc = fs.readFileSync(path.join(ROOT, 'packages/daemon/src/sidecar-server.ts'), 'utf8');
    assert.ok(sidecarServerSrc.includes('process.exit(75)'), 'upgrade restart exits non-zero (75) so sidecar on-failure supervisor respawns');
    const openStudioSrc = fs.readFileSync(path.join(ROOT, 'packages/daemon/src/open-studio.ts'), 'utf8');
    assert.ok(openStudioSrc.includes('globalThis.__OasisStudioToken'), 'openNativeOasisPage stamps and verifies stage token against OasisStudio');
    const tmpPetBase = makeTempDir('oasis-v304-petdir-');
    try {
      const distDir = path.join(tmpPetBase, 'dist', 'nested');
      fs.mkdirSync(distDir, { recursive: true });
      petAssetsMod.clearDesktopPetArtCache();
      assert.deepEqual(petAssetsMod.loadDesktopPetArtUrls(distDir), {}, 'missing assets dir returns empty map without crashing');
      const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z2ioAAAAASUVORK5CYII=', 'base64');
      fs.mkdirSync(path.join(tmpPetBase, 'assets', 'pet', 'pup'), { recursive: true });
      fs.writeFileSync(path.join(tmpPetBase, 'assets', 'pet', 'pup', 'idle.png'), png1x1);
      const recovered = petAssetsMod.loadDesktopPetArtUrls(distDir);
      assert.ok(typeof recovered.pup === 'string' && recovered.pup.includes('/pet-art/pup/idle.png'), 'pet-assets recovers immediately once assets dir reappears after atomic swap');
    } finally {
      petAssetsMod.clearDesktopPetArtCache();
      rmTempDir(tmpPetBase);
    }
    const fbSnap = nativePageStateMod.buildFallbackSnapshot({
      getState: () => ({
        config: defaultCfg,
        quota: { accountPlan: 'Pro', fetchedAt: 1000, groups: [], primary5h: { remainingFraction: 0.72 }, primary7d: { remainingFraction: 0.85 } },
        focus: { activeMinutes: 48, goalMinutes: 120, turnsCompleted: 12, streakDays: 3, terrariumTier: 'sprout' },
        desktopPetArt: { claude: 'data:image/webp;base64,AA==' },
        desktopPetPoses: { claude: { idle: 'abc.w' } },
      }),
      isDark: () => true,
      doc: {},
    });
    assert.equal(fbSnap.quota?.fiveHourRemaining, 0.72);
    assert.equal(fbSnap.quota?.sevenDayRemaining, 0.85);
    assert.equal(fbSnap.chronometer.todayMinutes, 48);
    assert.equal(fbSnap.desktopPetArt?.claude, 'data:image/webp;base64,AA==');
    assert.ok(cssEditorialMod.buildUserBubbleCss('html', true, 'editorial').includes('var(--primary) 3.8%,var(--oasis-s2)'), 'editorial user bubble harmonizes tint with theme main palette');
  });
});
