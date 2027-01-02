import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const REPO = path.resolve(import.meta.dirname, '..');

describe('v3.0.6 full-codebase 4-track audit closure (21 P1 + 14 P2)', () => {
  it('Group A: /api/shutdown restart:true, stable CLI launcher, ps -ww, strict atlas & CDP teardown/diagnostics', async () => {
    const routesSrc = fs.readFileSync(path.join(REPO, 'packages/daemon/src/sidecar-routes.ts'), 'utf8');
    const cliUpdSrc = fs.readFileSync(path.join(REPO, 'packages/cli/src/update.ts'), 'utf8');
    const entrySrc = fs.readFileSync(path.join(REPO, 'packages/daemon/src/sidecar-entry.ts'), 'utf8');
    assert.ok(routesSrc.includes('body.restart === true && ctx.requestRestart'), '/api/shutdown routes restart:true to requestRestart');
    assert.ok(cliUpdSrc.includes('JSON.stringify({ restart: true })'), 'CLI shutdownSidecar requests restart:true for on-failure respawn');
    assert.ok(entrySrc.includes('onRestartRequested: () => process.exit(75)'), 'sidecar-entry exits 75 on restart request');

    const rollbackSrc = fs.readFileSync(path.join(REPO, 'packages/daemon/src/update-rollback.ts'), 'utf8');
    assert.ok(rollbackSrc.includes('resolveStableNodeRuntime('), 'refreshCliLauncher resolves stable Node runtime');

    const hostBoot = await loadWorkspaceModule('daemon', 'host-bootstrap');
    const seenArgs = [];
    hostBoot.detectHostProcessInfo('darwin', (_f, args) => {
      seenArgs.push([...args]);
      return args.includes('-axww') ? '123 01:00 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n' : '/Applications/Antigravity.app/Contents/MacOS/Antigravity --remote-debugging-port=0\n';
    });
    assert.ok(seenArgs.some((a) => a.includes('-axww')) && seenArgs.some((a) => a.includes('-ww') && a.includes('-p')), 'macOS ps uses -ww');
    const linSeen = [];
    hostBoot.detectHostProcessInfo('linux', (_f, args) => { linSeen.push([...args]); return ''; });
    assert.ok(linSeen.some((a) => a.includes('-eww')), 'Linux ps uses -eww');
    const launcherSrc = fs.readFileSync(path.join(REPO, 'packages/host-bridge/src/launcher-updater.ts'), 'utf8');
    assert.ok(launcherSrc.includes('/bin/ps -ww -U') && launcherSrc.includes('ps -ww -u'), 'relaunch scripts pass -ww to ps');

    // pet-assets: atlas returns null when absent instead of falling back to idle/coat, and honors oasis-pet.json atlas filename
    const petAssets = await loadWorkspaceModule('daemon', 'pet-assets');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v306-atlas-'));
    try {
      const noAtlas = petAssets.loadDesktopPetArtAsset('pup', path.join(REPO, 'dist/plugin/sidecars/oasis'), { oasisHome: tmp }, 'atlas');
      assert.equal(noAtlas, null, 'missing atlas returns null rather than idle portrait');
      const userPup = path.join(tmp, 'pet-art', 'pup');
      fs.mkdirSync(userPup, { recursive: true });
      const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
      fs.writeFileSync(path.join(userPup, 'sheet.png'), png1x1);
      fs.writeFileSync(path.join(userPup, 'oasis-pet.json'), JSON.stringify({
        schemaVersion: 1, id: 'pup', name: 'PupSheet', atlas: 'sheet.png', cols: 1, rows: 1, frameWidth: 16, frameHeight: 16,
        states: { idle: { row: 0, startCol: 0, frames: 1, fps: 1 } },
      }));
      const customAtlas = petAssets.loadDesktopPetArtAsset('pup', path.join(REPO, 'dist/plugin/sidecars/oasis'), { oasisHome: tmp }, 'atlas');
      assert.ok(customAtlas && customAtlas.buffer.equals(png1x1), 'loadDesktopPetArtAsset honors oasis-pet.json custom atlas filename');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }

    const cdpBridgeSrc = fs.readFileSync(path.join(REPO, 'packages/host-bridge/src/cdp-bridge.ts'), 'utf8');
    const scopeBridgeSrc = fs.readFileSync(path.join(REPO, 'packages/host-bridge/src/scope-bridge.ts'), 'utf8');
    assert.ok(cdpBridgeSrc.includes('if (this.attached.size === 0) this.debugPortReached = false;') && cdpBridgeSrc.includes('if (this.lastError !== prevErr) this.emitDiag'), 'CDP poll error resets debugPortReached & dedupes DiagnosticsRing');
    assert.ok(cdpBridgeSrc.includes('for (const entry of entries) entry.session.close();'), 'teardownAll force-closes timed-out CDP sessions');
    assert.ok(scopeBridgeSrc.includes('timeoutMs = 1200'), 'teardownScopeBridge uses bounded timeout');
  });

  it('Group B: HTML preview CORP, TIMEOUT preservation, vault read fail-closed + master-key guard, proxy username, ACP filter, WebDAV & aggregator key', async () => {
    const htmlPrevSrc = fs.readFileSync(path.join(REPO, 'packages/power-services/src/preview/local-html-preview.ts'), 'utf8');
    assert.ok(htmlPrevSrc.includes("'Cross-Origin-Resource-Policy': 'cross-origin'"), 'sandboxed local HTML preview allows opaque-origin subresources');

    const sec = await loadWorkspaceModule('power-services', 'shared/security');
    const toErr = sec.createCodedError('TIMEOUT', 'timed out');
    assert.equal(sec.createAbortError(toErr).code, 'TIMEOUT', 'createAbortError preserves TIMEOUT code');

    const credVault = await loadWorkspaceModule('power-services', 'accounts/credential-vault');
    const errMac = new credVault.DarwinKeychainVault(async () => ({ status: 36, stdout: Buffer.alloc(0), stderr: 'keychain locked' }));
    await assert.rejects(() => errMac.read('svc:acct'), /VAULT_READ_ERROR|keychain locked/i);
    const nfMac = new credVault.DarwinKeychainVault(async () => ({ status: 44, stdout: Buffer.alloc(0), stderr: '' }));
    assert.equal(await nfMac.read('svc:acct'), null, 'macOS exit 44 returns null');
    const hex7b = new credVault.DarwinKeychainVault(async () => ({ status: 0, stdout: Buffer.from('7b616263\n'), stderr: '' }));
    assert.equal((await hex7b.read('svc:acct'))?.toString('utf8'), '7b616263', 'hex token starting with 7b is not corrupted');

    const tmpEnv = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v306-env-'));
    try {
      fs.writeFileSync(path.join(tmpEnv, 'existing.env'), Buffer.from('OEV2fake'));
      const envVault = new credVault.SshRemoteEnvelopeVault(tmpEnv, new credVault.MemoryCredentialVault());
      await assert.rejects(() => envVault.write('target:1', 'secret'), /VAULT_MASTER_KEY_MISSING|Refusing to overwrite/i);
    } finally { fs.rmSync(tmpEnv, { recursive: true, force: true }); }

    const proxyUrl = await loadWorkspaceModule('power-services', 'proxy/proxy-url');
    assert.equal(
      proxyUrl.doesEnvMatchProxySpec(
        { AGY_OASIS_PROXY_SPEC: 'http://***@127.0.0.1:7890', HTTPS_PROXY: 'http://alice:pw@127.0.0.1:7890' },
        { mode: 'http', host: '127.0.0.1', port: 7890, username: 'bob' },
      ),
      false,
      'username change is detected even when masked AGY_OASIS_PROXY_SPEC matches host:port',
    );

    const webdav = await loadWorkspaceModule('power-services', 'remote-sync/webdav-sync');
    assert.throws(() => webdav.encodeWebdavSnapshot({ i18n: { en: null } }), { code: 'WEBDAV_INVALID_SNAPSHOT' });
    const vaultPlat = await loadWorkspaceModule('power-services', 'accounts/vault-platform');
    const jxaRead = vaultPlat.buildMacKeychainReadScript('svc', 'acct');
    assert.ok(jxaRead.includes("'void**'") && jxaRead.includes('toObj($.kCFBooleanTrue) || $(true)'), 'macOS JXA keychain read binds void** and unwraps kCFBooleanTrue');
    const dashSrc = fs.readFileSync(path.join(REPO, 'packages/studio-ui/src/components/DashboardTab.tsx'), 'utf8');
    assert.ok(dashSrc.includes("source === 'acp' ? (r.source === 'app' || r.source === 'cli')"), 'ACP filter includes t3/orca/acp');
    const rosterSrc = fs.readFileSync(path.join(REPO, 'packages/studio-ui/src/components/PetRosterStrip.tsx'), 'utf8');
    assert.ok(rosterSrc.includes('isDirectSidecarHttp(useStudioApi())'), 'PetRosterStrip respects RPC mode in Full Oasis');
    const hostSyncSrc = fs.readFileSync(path.join(REPO, 'packages/studio-ui/src/useSidecarHostSync.ts'), 'utf8');
    assert.ok(hostSyncSrc.includes('activeOasisThemeRef.current') && hostSyncSrc.includes('probeHostDark'), 'Sidecar host dark-mode detection skips self-written inline theme vars');
    const sshRemSrc = fs.readFileSync(path.join(REPO, 'packages/power-services/src/remote-sync/ssh-remote.ts'), 'utf8');
    assert.ok(sshRemSrc.includes('if (cached && cached.rev === resObj.rev)'), 'SSH revCache checks matching rev');
    const aggSrc = fs.readFileSync(path.join(REPO, 'packages/telemetry/src/aggregator.ts'), 'utf8');
    assert.ok(aggSrc.includes('canonicalPathIdentity(dir).canonPath') && aggSrc.includes('canonicalDirKey(src.canonPath || src.dataDir)'), 'aggregator conversationIndex keys by canonicalPathIdentity dataDir (Windows 8.3 safe)');
  });

  it('Group C: macOS lock/FUS separation, Joi hologram sleep/reveal, C stepIndex/initialNumSteps & plugin-transaction uninstall', () => {
    const petSwift = fs.readFileSync(path.join(REPO, 'native/audio-macos/OasisDesktopPet.swift'), 'utf8');
    const layoutSwift = fs.readFileSync(path.join(REPO, 'native/audio-macos/OasisDesktopPetLayout.swift'), 'utf8');
    const audioSwift = fs.readFileSync(path.join(REPO, 'native/audio-macos/OasisAudioCompanion.swift'), 'utf8');
    assert.ok(petSwift.includes('var screenAsleep: Bool { displayAsleep || screenLocked || sessionResigned }'));
    assert.ok(petSwift.includes('if displayAsleep && CGDisplayIsAsleep(CGMainDisplayID()) == 0 { displayAsleep = false }'));
    assert.ok(layoutSwift.includes('guard !self.screenAsleep else { return }'));
    assert.ok(audioSwift.includes('com.apple.screenIsLocked') && audioSwift.includes('sessionDidResignActiveNotification'));

    const presSwift = fs.readFileSync(path.join(REPO, 'native/audio-macos/OasisDesktopPetPresentation.swift'), 'utf8');
    const clipSwift = fs.readFileSync(path.join(REPO, 'native/audio-macos/OasisDesktopPetLocalClip.swift'), 'utf8');
    assert.ok(presSwift.includes('localClip.isPortraitSleepFading') && clipSwift.includes('initialReveal: snap.state.style == "hologram" ? 1.0 : 0.0'));

    const hookJsonC = fs.readFileSync(path.join(REPO, 'native/hook-probe/hook-json.c'), 'utf8');
    assert.ok(hookJsonC.includes('"stepIndex"') && hookJsonC.includes('"initialNumSteps"') && hookJsonC.includes('step_prio = 3'));
    const installPs1 = fs.readFileSync(path.join(REPO, 'scripts/install.ps1'), 'utf8');
    assert.ok(installPs1.includes('-std=c11 -O2 -static -Wall'));
    const uninstallSh = fs.readFileSync(path.join(REPO, 'scripts/uninstall.sh'), 'utf8');
    assert.ok(uninstallSh.includes('/opt/homebrew/bin/node') && uninstallSh.includes('fnm_multishells'));

    // Functional test: plugin-transaction uninstall succeeds even when a numeric Marketplace sibling exists
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v306-uninst-'));
    try {
      const pluginsRoot = path.join(tmp, '.gemini', 'config', 'plugins');
      const manualDir = path.join(pluginsRoot, 'agy-oasis');
      const mktDir = path.join(pluginsRoot, '123456789');
      fs.mkdirSync(manualDir, { recursive: true });
      fs.mkdirSync(mktDir, { recursive: true });
      fs.writeFileSync(path.join(manualDir, 'stale.txt'), 'broken-install-without-manifest');
      fs.writeFileSync(path.join(mktDir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '3.0.6' }));
      execFileSync(process.execPath, [path.join(REPO, 'scripts/plugin-transaction.mjs'), 'uninstall'], {
        env: { ...process.env, HOME: tmp, USERPROFILE: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis-state'), AGY_OASIS_BIN_DIR: path.join(tmp, 'bin') },
        stdio: 'pipe',
      });
      assert.equal(fs.existsSync(manualDir), false, 'manual broken install removed despite Marketplace sibling');
      assert.equal(fs.existsSync(mktDir), true, 'Marketplace sibling preserved untouched');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('Group D: hidden beam-ring GPU stop, reduced-motion piano, dom-applier isAlive, flat-bg wash, sidebar visibility & stage/account guards', async () => {
    const stageStyles = fs.readFileSync(path.join(REPO, 'packages/stage-ui/src/modules/composer-stage-styles.ts'), 'utf8');
    assert.ok(stageStyles.includes('[data-beam-active="1"] .oasis-ring-wrap:not(:has([data-spotlight="1"])) :is(.oasis-pr-wave-a,.oasis-pr-wave-b){animation:none}'));

    const domApplier = await loadWorkspaceModule('theme-engine', 'dom-applier');
    const attrs = new Map();
    const fakeDoc = {
      documentElement: { getAttribute: (k) => attrs.get(k) ?? null, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k) },
      head: { appendChild: (el) => { el.isConnected = true; el.parentNode = { removeChild: () => { el.isConnected = false; } }; } },
      createElement: () => ({ id: '', textContent: '', setAttribute: () => {}, isConnected: false }),
      querySelector: () => null,
    };
    const handle = domApplier.applyThemeToDocument(fakeDoc, ':root{}');
    assert.equal(handle.isAlive(), true, 'applyThemeToDocument with omitted themeId reports isAlive() === true');
    handle.dispose();

    const presetSyntax = fs.readFileSync(path.join(REPO, 'packages/theme-engine/src/preset-syntax.ts'), 'utf8');
    assert.ok(presetSyntax.includes('[data-oasis-flat-bg="1"]:not(.agy-sheet):not([data-testid="conversation-view"])'));

    const rowState = await loadWorkspaceModule('stage-ui', 'modules/sidebar-row-state');
    const hiddenSpin = { hidden: false, getAttribute: () => 'animate-spin', closest: () => null };
    const rowWithHidden = { matches: () => false, querySelector: () => hiddenSpin, querySelectorAll: () => [hiddenSpin], getAnimations: () => [{ playState: 'running', animationName: 'spin', effect: { target: hiddenSpin, getTiming: () => ({ iterations: Infinity }) } }] };
    const winHidden = { getComputedStyle: () => ({ display: 'block', visibility: 'hidden', opacity: '1' }) };
    assert.equal(rowState.detectSidebarRowDomState(rowWithHidden, true, winHidden), 'idle', 'visibility:hidden spinner does not trigger running state');

    const sbBeamSrc = fs.readFileSync(path.join(REPO, 'packages/sensory-engine/src/sidebar-beam.ts'), 'utf8');
    assert.ok(sbBeamSrc.includes('[data-oasis-sb-palette="monochrome"] [data-oasis-sb-running="true"] .oasis-sb-slide{animation:none;filter:none}'));
    assert.ok(!sbBeamSrc.includes("return row.querySelector('.oasis-sb-beam-layer')"));

    const livingSrc = fs.readFileSync(path.join(REPO, 'packages/sensory-engine/src/living-stage.ts'), 'utf8');
    assert.ok(livingSrc.includes('actorMoods') && livingSrc.includes('if (this.doc.hidden) return;'));
    const nativeStateSrc = fs.readFileSync(path.join(REPO, 'packages/stage-ui/src/modules/native-page-state.ts'), 'utf8');
    assert.ok(nativeStateSrc.includes('const telemetryEnabled = telemetry.enabled;'));
    const acctRepoSrc = fs.readFileSync(path.join(REPO, 'packages/power-services/src/accounts/account-repository.ts'), 'utf8');
    assert.ok(acctRepoSrc.includes('this.vault.inspect(target).catch(') && acctRepoSrc.includes('activeSecret = await this.vault.read(activeTarget)'));
    const inputSrc = fs.readFileSync(path.join(REPO, 'packages/stage-ui/src/modules/composer-stage-input.ts'), 'utf8');
    assert.ok(inputSrc.includes('yieldOnly = !wantKeys && !unlockOnly && !visSuppressed && s.config.sensory.entityMode !== \'off\''));
  });
});
