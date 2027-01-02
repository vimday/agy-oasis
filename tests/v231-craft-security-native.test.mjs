import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const daemon = await loadWorkspaceModule('daemon');
const power = await loadWorkspaceModule('power-services');
const themeEngine = await loadWorkspaceModule('theme-engine', 'node');
const studioUi = await loadWorkspaceModule('studio-ui');

describe('v2.31.0 Security Hardening, Native Antigravity Theme Plugins, Refined Flagships & Environment-Harmonized Pet', () => {
  it('1. Security hardening: DNS-pinned HTTPS webhook, zero-interpolation Windows CredMan script, proxy redirect SSRF/downgrade guard, strict sidecar Host, agentapi flag guard, SSH base64 guard & Marketplace/Ed25519 updater guards', async () => {
    // 1a. Webhook DNS Rebinding pin & private IP blocking
    const blockedLoop = await daemon.dispatchRuleWebhook(
      { url: 'https://127.0.0.1/test' },
      { eventName: 'task.done', ruleName: 'r1' },
    );
    assert.equal(blockedLoop.ok, false);
    assert.match(blockedLoop.error ?? '', /private|reserved|loopback/i);

    const blockedMeta = await daemon.dispatchRuleWebhook(
      { url: 'https://169.254.169.254/latest/meta-data/' },
      { eventName: 'task.done', ruleName: 'r1' },
    );
    assert.equal(blockedMeta.ok, false);
    assert.equal(daemon.isPrivateIpAddress('100.64.0.1'), true);
    assert.equal(daemon.isPrivateIpAddress('::ffff:127.0.0.1'), true);

    // Source verification: rule-webhook connects directly to pinned IP via node:https with SNI servername (no second DNS lookup)
    const webhookSrc = fs.readFileSync(path.join(ROOT, 'packages/daemon/src/rule-webhook.ts'), 'utf8');
    assert.ok(webhookSrc.includes('postPinnedHttps'), 'webhook pins validated resolved IP on TLS socket');
    assert.ok(webhookSrc.includes('servername: url.hostname'), 'webhook preserves TLS SNI hostname for certificate verification');
    assert.ok(webhookSrc.includes('rejectUnauthorized: true'), 'webhook enforces strict TLS cert verification');

    // 1b. Windows Credential Manager PowerShell script is static zero-interpolation & stdin-piped (WSL-safe, zero env secret exposure, atomic swap)
    const readScript = power.buildWindowsCredmanScript('read');
    const writeScript = power.buildWindowsCredmanScript('write');
    const deleteScript = power.buildWindowsCredmanScript('delete');
    assert.ok(readScript.includes('[Console]::In.ReadLine()'), 'read script reads target from stdin');
    assert.ok(writeScript.includes('$secretB64 = [Console]::In.ReadLine()'), 'write script reads secret from stdin');
    assert.ok(writeScript.includes('Move-Item -Force'), 'write script commits DPAPI blob atomically');
    assert.ok(deleteScript.includes('[Console]::In.ReadLine()'), 'delete script reads target from stdin');
    assert.ok(!writeScript.includes('FromBase64String(\''), 'no inline base64 string interpolation in PowerShell script');
    assert.ok(!writeScript.includes('$env:OASIS_VAULT_SECRET_B64'), 'no process-env secret exposure');
    const vaultSrc = fs.readFileSync(path.join(ROOT, 'packages/power-services/src/accounts/credential-vault.ts'), 'utf8');
    assert.ok(vaultSrc.includes("'-EncodedCommand'") && !vaultSrc.includes('OASIS_VAULT_SECRET_B64'), 'vault passes static EncodedCommand + stdin pipe');

    // 1c. Proxy redirect blocks public -> loopback/private SSRF AND https -> http protocol downgrade
    const pubBase = {
      currentUrl: new URL('https://api.example.com/v1/chat'),
      headers: { authorization: 'Bearer secret', host: 'api.example.com' },
      method: 'POST',
      body: Buffer.from('{}'),
      status: 302,
    };
    assert.throws(
      () => power.prepareRedirectRequest({ ...pubBase, location: 'https://127.0.0.1:8080/admin' }),
      { code: 'PROXY_REDIRECT_PRIVATE_TARGET' },
    );
    assert.throws(
      () => power.prepareRedirectRequest({ ...pubBase, location: 'https://169.254.169.254/latest/meta-data/' }),
      { code: 'PROXY_REDIRECT_PRIVATE_TARGET' },
    );
    assert.throws(
      () => power.prepareRedirectRequest({ ...pubBase, location: 'http://cdn.example.com/v1/chat' }),
      { code: 'PROXY_REDIRECT_DOWNGRADE' },
    );
    const rPublicOk = power.prepareRedirectRequest({ ...pubBase, location: 'https://cdn.example.com/v1/chat' });
    assert.equal(rPublicOk.nextUrl.href, 'https://cdn.example.com/v1/chat');
    assert.equal(rPublicOk.headers.authorization, undefined, 'cross-origin redirect strips Authorization');

    // 1d. Sidecar Host guard rejects arbitrary single-label hosts while allowing loopback proxy ports & Oasis plugin hosts
    assert.equal(daemon.isAllowedSidecarHost('127.0.0.1:47329'), true);
    assert.equal(daemon.isAllowedSidecarHost('localhost:9999'), true);
    assert.equal(daemon.isAllowedSidecarHost('agy-oasis'), true);
    assert.equal(daemon.isAllowedSidecarHost('agy-oasis_oasis'), true);
    assert.equal(daemon.isAllowedSidecarHost('oasis.sidecar'), true);
    assert.equal(daemon.isAllowedSidecarHost('evil'), false, 'must reject arbitrary single-label intranet host');
    assert.equal(daemon.isAllowedSidecarHost('corp-jenkins'), false, 'must reject arbitrary intranet host');
    assert.equal(daemon.isAllowedSidecarHost('attacker.example.com:47329'), false);

    const sidecarSrc = fs.readFileSync(path.join(ROOT, 'packages/daemon/src/sidecar-http.ts'), 'utf8');
    const hostCheckIdx = sidecarSrc.indexOf('isAllowedSidecarHost(hostHeader)');
    const jailCheckIdx = sidecarSrc.indexOf('deps.htmlJail.handleRequest');
    assert.ok(hostCheckIdx > 0 && jailCheckIdx > hostCheckIdx, 'Host check must execute BEFORE htmlJail serves static files');

    // 1e. SSH remote bootstrap validates base64 strictly & agentapi rejects leading-dash flags
    assert.throws(
      () => power.buildRemoteBootstrapShell('abc; rm -rf /'),
      { code: 'INVALID_REMOTE_BUNDLE' },
    );
    const sdkRoutesSrc = fs.readFileSync(path.join(ROOT, 'packages/daemon/src/sidecar-sdk-routes.ts'), 'utf8');
    assert.ok(sdkRoutesSrc.includes('isSafeCliToken'), 'agentapi routes reject leading-dash flag injection');

    // 1f. Updater blocks Marketplace-managed installs & verifies detached Ed25519 signatures
    const tmpDir = makeTempDir('oasis-v231-sec-');
    try {
      const mktDir = path.join(tmpDir, 'mkt-plugin');
      fs.mkdirSync(mktDir, { recursive: true });
      fs.writeFileSync(path.join(mktDir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '2.31.0' }));
      fs.writeFileSync(path.join(mktDir, '.marketplace-managed'), 'marketplace\n');
      assert.equal(daemon.isMarketplaceManagedInstall(mktDir), true);

      const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
      const payload = Buffer.from('agy-oasis-v2.31.0-release-tarball');
      const sig = crypto.sign(null, payload, privateKey).toString('base64');
      const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
      assert.equal(daemon.verifyDetachedEd25519Signature(payload, sig, pubPem), true);
      assert.equal(daemon.verifyDetachedEd25519Signature(Buffer.from('tampered'), sig, pubPem), false);
    } finally {
      rmTempDir(tmpDir);
    }
  });

  it('2. Native Antigravity Theme Plugins: 28 compliant themes (<=32 cap), strictly opaque core seeds, zero reserved labels & WCAG AA contrast', () => {
    const themes = themeEngine.buildAllNativeAntigravityThemes();
    assert.equal(themes.length, 28, '14 dual-polarity flagships x 2 modes = 28 native themes');
    assert.ok(themes.length <= 32, 'strictly within Antigravity 32-theme plugin cap');

    const seenIds = new Set();
    const coreSeedKeys = ['background', 'foreground', 'primary', 'primaryForeground', 'codeForeground'];
    const opaqueRe = /^#[0-9A-F]{6}$/;
    const alphaOrOpaqueRe = /^#[0-9A-F]{6}([0-9A-F]{2})?$/;

    for (const th of themes) {
      assert.ok(!seenIds.has(th.id), `duplicate theme id: ${th.id}`);
      seenIds.add(th.id);
      assert.ok(th.mode === 'dark' || th.mode === 'light');
      assert.ok(!themeEngine.RESERVED_ANTIGRAVITY_THEME_LABELS.has(th.label), `label "${th.label}" must not collide with reserved built-in`);

      for (const key of coreSeedKeys) {
        assert.match(th.seeds[key], opaqueRe, `${th.id}.seeds.${key} must be strictly opaque #RRGGBB (got ${th.seeds[key]})`);
      }
      for (const [k, v] of Object.entries(th.seeds)) {
        assert.match(v, alphaOrOpaqueRe, `${th.id}.seeds.${k} invalid hex ${v}`);
      }
      for (const [k, v] of Object.entries(th.syntax)) {
        assert.match(v, opaqueRe, `${th.id}.syntax.${k} must be opaque #RRGGBB`);
      }

      // WCAG AA guarantees required by Antigravity Theme Plugin spec
      assert.ok(themeEngine.contrastRatio(th.seeds.foreground, th.seeds.background) >= 7.0, `${th.id} fg/bg AAA`);
      assert.ok(themeEngine.contrastRatio(th.seeds.foreground, th.seeds.card) >= 7.0, `${th.id} fg/card AAA`);
      assert.ok(themeEngine.contrastRatio(th.seeds.primaryForeground, th.seeds.primary) >= 4.5, `${th.id} priFg/pri AA`);
      assert.ok(themeEngine.contrastRatio(th.seeds.codeForeground, th.seeds.background) >= 4.5, `${th.id} codeFg/bg AA`);
      assert.ok(themeEngine.contrastRatio(th.seeds.success, th.seeds.background) >= 4.5, `${th.id} success/bg AA`);
      assert.ok(themeEngine.contrastRatio(th.seeds.warning, th.seeds.background) >= 4.5, `${th.id} warning/bg AA`);
      assert.ok(themeEngine.contrastRatio(th.seeds.error, th.seeds.background) >= 4.5, `${th.id} error/bg AA`);
    }

    // Check staged dist/plugin/themes & dist/marketplace-themes if built
    const distThemesDir = path.join(ROOT, 'dist', 'plugin', 'themes');
    if (fs.existsSync(distThemesDir)) {
      const jsonFiles = fs.readdirSync(distThemesDir).filter((f) => f.endsWith('.json'));
      assert.equal(jsonFiles.length, 28, 'dist/plugin/themes contains 28 native JSON themes');
    }
    const mktDir = path.join(ROOT, 'dist', 'marketplace-themes');
    if (fs.existsSync(mktDir)) {
      const manifest = JSON.parse(fs.readFileSync(path.join(mktDir, 'plugin.json'), 'utf8'));
      assert.equal(manifest.name, 'agy-oasis-themes');
      assert.equal(fs.readdirSync(path.join(mktDir, 'themes')).filter((f) => f.endsWith('.json')).length, 32);
    }
    const editionsDir = path.join(ROOT, 'dist', 'marketplace-themes-editions');
    if (fs.existsSync(editionsDir)) {
      const manifest = JSON.parse(fs.readFileSync(path.join(editionsDir, 'plugin.json'), 'utf8'));
      assert.equal(manifest.name, 'agy-oasis-themes-editions');
      assert.equal(fs.readdirSync(path.join(editionsDir, 'themes')).filter((f) => f.endsWith('.json')).length, 24);
    }
  });

  it('3. Flagship trio precision (Atelier, Flexoki, Nocturne) & global design language (unified motion tokens, de-carded sidebar, recessed code wells, low-fatigue semantics across all 42 themes)', () => {
    // Flagship trio exact matte calibration
    const atelierDark = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('atelier', 'dark'));
    assert.equal(atelierDark.surfaces.s1, '#111318', 'Atelier Dark hits architectural matte graphite #111318');
    const atelierLight = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('atelier', 'light'));
    assert.ok(atelierLight.contrastReport.foregroundOnS1 >= 14.0, 'Atelier Light matte ceramic high legibility');
    assert.ok(themeEngine.parseHexColor(atelierLight.status.success).r > 0, 'Light semantic success avoids zero-red RGB neon clipping');

    const flexokiDark = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('flexoki', 'dark'));
    assert.ok(themeEngine.hexToOklch(flexokiDark.surfaces.s1).l >= 0.175, 'Flexoki Dark lifted for 8-hour anti-halation comfort');

    const nocturneDark = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('nocturne', 'dark'));
    assert.ok(themeEngine.hexToOklch(nocturneDark.surfaces.s1).l >= 0.180, 'Nocturne Dark midnight obsidian depth');

    // Oasis Prism crown-jewel flagship optical calibration (Dark & Light + 3-point caustic wash)
    const prismDark = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('prism', 'dark'), {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, glassMaterial: 'liquid', ambientWash: 'subtle',
    });
    const prismLight = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('prism', 'light'), {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, glassMaterial: 'liquid', ambientWash: 'subtle',
    });
    assert.equal(prismDark.tokens.surfaces.s1, '#111419', 'Oasis Prism Dark hits velvety optical sapphire-obsidian #111419');
    assert.ok(prismDark.css.includes('#b4a7fa') && prismDark.css.includes('#7fd4bc') && prismDark.css.includes('#e4be84'), 'Oasis Prism Dark emits refracted optical spectral syntax triad');
    assert.ok(prismDark.css.includes('radial-gradient(ellipse 46% 180px at 78% -18px'), 'Oasis Prism emits signature 3rd optical caustic refraction lobe');
    assert.ok(prismLight.tokens.contrastReport.foregroundOnS1 >= 15.0, 'Oasis Prism Light optical porcelain high legibility');
    assert.ok(themeEngine.hexToOklch(prismLight.tokens.accent.primary).c <= 0.16, 'Oasis Prism Light uses restrained Zeiss sapphire rather than harsh neon blue');

    // Unified motion cadence tokens & de-carded sidebar + recessed code well emitted across ALL 42 themes
    for (const preset of themeEngine.THEME_PRESETS) {
      const modes = preset.seeds ? ['light', 'dark'] : [preset.mode];
      for (const mode of modes) {
        const seed = themeEngine.resolvePresetSeedForMode(preset.id, mode);
        const compiled = themeEngine.compileSeedToCss(seed, { themeId: preset.id });
        assert.ok(compiled.css.includes('--oasis-dur-press:120ms;'), `${preset.id}:${mode} press motion token`);
        assert.ok(compiled.css.includes('--oasis-dur-panel:210ms;'), `${preset.id}:${mode} panel motion token`);
        assert.ok(compiled.css.includes('--oasis-dur-theme:360ms;'), `${preset.id}:${mode} theme motion token`);
        assert.ok(compiled.css.includes('inset 3px 0 0 var(--primary),inset 0 0 0 1px color-mix(in srgb,var(--primary) '), `${preset.id}:${mode} crisp 3px sidebar active indicator + rim`);
        assert.ok(compiled.css.includes('pre>div:first-child:not(:only-child)'), `${preset.id}:${mode} recessed code well header hairline`);
        assert.ok(compiled.tokens.contrastReport.foregroundOnS1 >= 7.0, `${preset.id}:${mode} AAA fg/s1`);
        assert.ok(themeEngine.contrastRatio(compiled.tokens.status.success, compiled.tokens.surfaces.s1) >= 4.5, `${preset.id}:${mode} semantic success AA`);
      }
    }

    // Studio CSS defines the same unified motion cadence tokens
    assert.ok(studioUi.STUDIO_CSS.includes('--oasis-dur-press: 120ms;'));
    assert.ok(studioUi.STUDIO_CSS.includes('--oasis-dur-panel: 210ms;'));
    assert.ok(studioUi.STUDIO_CSS.includes('--oasis-dur-theme: 360ms;'));
  });

  it('4. Environment-harmonized macOS Desktop Companion: theme-tinted contact shadow, accent-blended rim light & calm busy-state presence', () => {
    const canvasSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetCanvas.swift'), 'utf8');
    const metalSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetMetal.swift'), 'utf8');

    assert.ok(canvasSrc.includes('busyPresenceAlpha'), 'PetCanvasView tracks damped busy-state presence opacity');
    assert.ok(canvasSrc.includes('themeSurfaceRGB'), 'contact shadow harmonizes with active theme surface');
    assert.ok(canvasSrc.includes('themeAccentRGB'), 'ambient rim light harmonizes with active theme accent');
    assert.ok(canvasSrc.includes('shadowRGB: shadowRGB'), 'passes theme-harmonized shadowRGB to Metal');
    assert.ok(metalSrc.includes('var shadowRGB: SIMD3<Float>'), 'PetMetalDrawParams accepts theme-harmonized shadowRGB');
    assert.ok(metalSrc.includes('let shadowRGB = params.shadowRGB'), 'Metal shadow pipeline uses theme-harmonized shadowRGB');
  });
});
