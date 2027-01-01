import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';
import { loadStudio } from './_studio-dom.mjs';
import { writeReleaseBundle } from '../scripts/package-release.mjs';

const [
  protocol,
  protocolBrowser,
  themeEngine,
  sensory,
  i18n,
  store,
  daemon,
  cli,
  stageActions,
  sceneArtMod,
  fullStylesMod,
] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('protocol', 'browser'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('cli'),
  loadWorkspaceModule('stage-ui', 'modules/command-palette-actions'),
  loadWorkspaceModule('studio-ui', 'components/scene-art'),
  loadWorkspaceModule('studio-ui', 'styles-full'),
]);

const studio = await loadStudio();

function createMockCanvas2d() {
  let roundRectCalls = 0;
  let clipCalls = 0;
  let drawCalls = 0;
  const grad = { addColorStop() {} };
  const ctx = {
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, setLineDash() {},
    arc() { drawCalls++; }, ellipse() { drawCalls++; }, stroke() { drawCalls++; }, fill() { drawCalls++; },
    fillRect() { drawCalls++; }, fillText() { drawCalls++; }, clearRect() {},
    createLinearGradient() { return grad; }, createRadialGradient() { return grad; },
    roundRect() { roundRectCalls++; }, clip() { clipCalls++; },
  };
  return { ctx, stats: () => ({ roundRectCalls, clipCalls, drawCalls }) };
}

function makeMockResponse(body, { status = 200, headers = {}, url } = {}) {
  const hdrs = new Headers(headers);
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
  return {
    ok: status >= 200 && status < 300,
    status,
    ...(url !== undefined ? { url } : {}),
    headers: hdrs,
    async text() { return buf.toString('utf8'); },
    async arrayBuffer() { return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); },
  };
}

function createSyntheticPluginDir(rootDir, version = '1.2.0') {
  const dir = path.join(rootDir, `plugin-v12-${version}`);
  const write = (rel, content, mode = 0o644) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, { mode });
  };
  write('plugin.json', JSON.stringify({ name: 'agy-oasis', version }, null, 2));
  write('hooks.json', JSON.stringify({ hooks: {} }));
  write('mcp_config.json', JSON.stringify({ mcpServers: {} }));
  write('sidecars/oasis/sidecar.json', JSON.stringify({ id: 'oasis', env: { AGY_OASIS_VERSION: version } }));
  write('sidecars/oasis/main.mjs', `// sidecar ${version}\n`);
  write('dist/agy-oasis.mjs', `#!/usr/bin/env node\nconsole.log('${version}');\n`, 0o755);
  write('dist/mcp-server.mjs', '// mcp\n');
  write('dist/ui/card.html', '<!doctype html><title>card</title>\n');
  write('dist/ui/cockpit.html', '<!doctype html><title>cockpit</title>\n');
  write('dist/ui/atelier.html', '<!doctype html><title>atelier</title>\n');
  write('dist/stage-ui.js', '// stage\n');
  write('dist/studio-ui.js', '// studio\n');
  write('dist/studio-visualizers.js', '// viz\n');
  write('dist/ssh-remote-worker.mjs', '// ssh\n');
  write('hooks/hook-fallback.mjs', '// hook\n');
  write('rules/AGENTS.md', '# Oasis\n');
  write('scripts/plugin-transaction.mjs', '// tx\n');
  return dir;
}

describe('Atelier Monolith v1.2.0 regression suite', () => {
  it('enforces Zero-Zod browser purity and exact defaults parity across zen/studio/stage and OKLCH params', () => {
    for (const scene of ['zen', 'studio', 'stage']) {
      const created = protocol.createDefaultOasisConfig(scene);
      const parsed = protocol.OasisConfigSchema.parse(created);
      assert.deepStrictEqual(created, parsed, `createDefaultOasisConfig('${scene}') must match OasisConfigSchema.parse`);
      assert.deepStrictEqual(protocolBrowser.createDefaultOasisConfig(scene), created);
    }

    assert.deepStrictEqual(protocol.createDefaultOklchThemeParams(), protocol.OklchThemeParamsSchema.parse({}));
    assert.deepStrictEqual(protocolBrowser.createDefaultOklchThemeParams(), protocol.OklchThemeParamsSchema.parse({}));
    assert.equal(protocolBrowser.OasisConfigSchema, undefined);
    assert.equal(protocolBrowser.OklchThemeParamsSchema, undefined);
    assert.equal(protocolBrowser.ScenePresetSchema, undefined);

    const zodMarkers = ['ZodError', 'invalid_type', 'ZodFirstPartyTypeKind'];
    for (const rel of ['dist/plugin/dist/stage-ui.js', 'dist/plugin/dist/studio-ui.js', 'dist/plugin/dist/studio-visualizers.js']) {
      const full = path.join(ROOT, rel);
      assert.equal(fs.existsSync(full), true, `Expected built bundle at ${rel}`);
      const bundle = fs.readFileSync(full, 'utf8');
      for (const marker of zodMarkers) {
        assert.equal(bundle.includes(marker), false, `${rel} must contain ZERO Zod marker "${marker}"`);
      }
    }
  });

  it('produces distinct dual-polarity sceneArt light/dark plates and removes global overflow-wrap: anywhere from styles-full.ts', () => {
    const allUris = [];
    for (const scene of ['zen', 'studio', 'stage']) {
      const darkUri = sceneArtMod.sceneArt(scene, 'dark');
      const lightUri = sceneArtMod.sceneArt(scene, 'light');
      assert.equal(sceneArtMod.sceneArt(scene), darkUri, `${scene} default scheme should be dark`);
      assert.notEqual(lightUri, darkUri, `${scene} light and dark artwork must be distinct`);
      allUris.push(darkUri, lightUri);

      for (const [scheme, uri] of [['dark', darkUri], ['light', lightUri]]) {
        assert.match(uri, /^data:image\/svg\+xml;charset=utf-8,/);
        const svg = decodeURIComponent(uri.slice('data:image/svg+xml;charset=utf-8,'.length));
        assert.match(svg, /^<svg\b[^>]*viewBox="0 0 320 150"[^>]*>/);
        assert.ok(svg.endsWith('</svg>'));
        assert.ok(Buffer.byteLength(svg, 'utf8') < 6144, `${scene}:${scheme} SVG must be < 6144 B`);
        assert.doesNotMatch(svg, /\bq\s*-?\d/i, `${scene}:${scheme} SVG must not use quadratic sparkle curves`);
        assert.doesNotMatch(svg, /<polygon\b/i, `${scene}:${scheme} SVG must not contain <polygon>`);

        if (scene === 'zen') assert.ok((svg.match(/<circle\b/g)?.length ?? 0) >= 4, `zen:${scheme} circles`);
        if (scene === 'studio') assert.match(svg, /<path\b[^>]*d="[^"]*C\d/, `studio:${scheme} cubic wave`);
        if (scene === 'stage') assert.ok((svg.match(/<rect\b/g)?.length ?? 0) >= 20, `stage:${scheme} keys`);
      }
    }
    assert.equal(new Set(allUris).size, 6, 'all 6 dual-polarity mode plates must be unique');

    const sceneArtSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/components/scene-art.ts'), 'utf8');
    assert.ok(Buffer.byteLength(sceneArtSrc, 'utf8') < 6500, 'scene-art.ts must remain < 6500 B');

    const stylesFullSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/styles-full.ts'), 'utf8');
    assert.doesNotMatch(stylesFullSrc, /\.oasis-shell\s*\*[^}]*overflow-wrap\s*:\s*anywhere/s);
    assert.equal(typeof fullStylesMod.STUDIO_FULL_LAYOUT_STYLES, 'string');
    assert.doesNotMatch(fullStylesMod.STUDIO_FULL_LAYOUT_STYLES, /\.oasis-shell\s*\*[^}]*overflow-wrap\s*:\s*anywhere/s);
  });

  it('all 4 new OKLCH themes (washi, travertine, bordeaux, titanium) pass WCAG AAA/AA, slider stops, Grand Piano polarity, and 13-locale parity', () => {
    const newThemes = [
      { id: 'washi', mode: 'light', beam: 'washi-cinnabar' },
      { id: 'travertine', mode: 'light', beam: 'travertine-ochre' },
      { id: 'bordeaux', mode: 'dark', beam: 'bordeaux-champagne' },
      { id: 'titanium', mode: 'dark', beam: 'titanium-platinum' },
    ];
    const sliderStops = [
      ['accentHue', 1],
      ['accentChroma', 0.001],
      ['baseL', 0.001],
      ['contrast', 0.01],
    ];

    for (const { id, mode, beam } of newThemes) {
      assert.equal(protocol.ThemePresetIdSchema.safeParse(id).success, true, `${id} in ThemePresetIdSchema`);
      const preset = themeEngine.getThemePreset(id);
      assert.equal(preset.id, id);
      assert.equal(preset.mode, mode);
      assert.equal(preset.beamPaletteId, beam);

      const tokens = themeEngine.generatePresetTokens(id);
      const fgOnS1 = themeEngine.contrastRatio(tokens.inks.foreground, tokens.surfaces.s1);
      const sideOnS0 = themeEngine.contrastRatio(tokens.inks.sidebarForeground, tokens.surfaces.s0);
      const mutedOnS1 = themeEngine.contrastRatio(tokens.inks.mutedForeground, tokens.surfaces.s1);
      const primaryOnS1 = themeEngine.contrastRatio(tokens.accent.primary, tokens.surfaces.s1);
      const primaryBtn = themeEngine.contrastRatio(tokens.accent.primaryForeground, tokens.accent.primary);
      assert.ok(fgOnS1 >= 7.0, `${id}: fg/s1 ${fgOnS1.toFixed(2)} < 7.0`);
      assert.ok(sideOnS0 >= 7.0, `${id}: sidebar/s0 ${sideOnS0.toFixed(2)} < 7.0`);
      assert.ok(mutedOnS1 >= 4.5, `${id}: muted/s1 ${mutedOnS1.toFixed(2)} < 4.5`);
      assert.ok(primaryOnS1 >= 4.5, `${id}: primary/s1 ${primaryOnS1.toFixed(2)} < 4.5`);
      assert.ok(primaryBtn >= 4.5, `${id}: primaryFg/primary ${primaryBtn.toFixed(2)} < 4.5`);

      for (const [field, step] of sliderStops) {
        const val = preset.seed[field];
        const ratio = val / step;
        assert.ok(Math.abs(ratio - Math.round(ratio)) < 1e-6, `${id}.${field}=${val} misaligned to step ${step}`);
      }

      assert.ok(sensory.PIANO_PALETTES[id], `${id} missing from PIANO_PALETTES`);
      assert.equal(sensory.resolvePianoPalette(id, mode === 'dark'), sensory.PIANO_PALETTES[id]);
    }

    const enCatalog = i18n.getMessageCatalog('en').oasis;
    for (const locale of i18n.SUPPORTED_LOCALES) {
      const catalog = i18n.getMessageCatalog(locale).oasis;
      for (const key of [
        'oasis.theme.washi', 'oasis.theme.travertine', 'oasis.theme.bordeaux', 'oasis.theme.titanium',
        'oasis.stage.pendulum', 'oasis.stage.chladni', 'oasis.stage.origami',
      ]) {
        assert.ok(catalog[key]?.trim().length > 0, `${locale} missing ${key}`);
        assert.notEqual(catalog[key], key);
      }
      if (locale !== 'en') {
        for (const stageKey of ['oasis.stage.pendulum', 'oasis.stage.chladni', 'oasis.stage.origami']) {
          assert.notEqual(catalog[stageKey], enCatalog[stageKey], `${locale}.${stageKey} leaked English fallback`);
        }
      }
    }
    const zhTw = i18n.getMessageCatalog('zh-TW').oasis;
    assert.equal(zhTw['oasis.theme.washi'], '朱印和紙');
    assert.equal(zhTw['oasis.theme.titanium'], '冷鈦銀幕');
    assert.equal(zhTw['oasis.stage.origami'], '摺紙波紋');
  });

  it('all 3 new visualizers (pendulum, chladni, origami) pass 56px borderless draw, zero roundRect/clip, pointer hits, hooks, <=700ms settle, and search wiring', () => {
    assert.ok(sensory.SETTLE_IDLE_MS <= 700, `SETTLE_IDLE_MS (${sensory.SETTLE_IDLE_MS}) must be <= 700ms`);
    const physics = new sensory.PianoPhysicsEngine();
    const expected = [
      { id: 'pendulum', action: 'pluck', bonusOffset: 12, terms: ['pendulum', '单摆', '共振'] },
      { id: 'chladni', action: 'resonate', bonusOffset: 7, terms: ['chladni', '克拉尼', '沙图', 'cymatics'] },
      { id: 'origami', action: 'fold', bonusOffset: 5, terms: ['origami', '折纸', 'miura'] },
    ];

    const enI18n = i18n.createOasisI18n('en');
    const enT = (k) => enI18n.tOasis(k);
    const config = protocol.createDefaultOasisConfig('studio');
    const paletteCtx = {
      getState: () => ({ config }),
      t: enT,
      doc: { documentElement: { lang: 'en' } },
      patchConfig() {},
    };
    const paletteItems = stageActions.buildCommandPaletteItems(paletteCtx, []);

    for (const { id, action, bonusOffset, terms } of expected) {
      assert.equal(protocol.PianoModeSchema.safeParse(id).success, true, `${id} in PianoModeSchema`);
      assert.ok(sensory.EXTRA_STAGE_IDS.includes(id), `${id} in EXTRA_STAGE_IDS`);
      assert.equal(sensory.isExtraStageMode(id), true);

      const stage = physics.extras[id];
      assert.equal(stage.height, 56);

      const mock = createMockCanvas2d();
      stage.reset();
      stage.draw(mock.ctx, 520, 56, 20, true, '#79DFBE');
      stage.draw(mock.ctx, 520, 56, 20, false, '#2864B4');
      assert.ok(mock.stats().drawCalls > 0, `${id} must draw cleanly at rest`);

      physics.applyPulse({ kind: 'key', xRatio: 0.25, midi: 64, intensity: 0.85 }, id, 1000, 0.25);
      physics.applyPulse({ kind: 'key', special: 'space', xRatio: 0.5, midi: 67, intensity: 0.8 }, id, 1020, 0.5);
      physics.applyPulse({ kind: 'key', special: 'backspace', xRatio: 0.4, midi: 60, intensity: 0.7 }, id, 1040, 0.4);
      physics.applyPulse({ kind: 'send', xRatio: 0.72, midi: 72, intensity: 1.0 }, id, 1060, 0.72);

      const hit = stage.triggerPointer(0.55, 1080);
      assert.equal(hit.action, action);
      assert.ok(typeof hit.midi === 'number' && hit.midi >= 48, `${id} pointer midi >= 48`);
      assert.equal(hit.bonusMidi, hit.midi + bonusOffset);

      stage.setAiWorking(true, 'working');
      stage.triggerHookEvent('reading', 'read_file', 1100);
      stage.triggerHookEvent('error', 'run_command', 1120);
      stage.triggerHookEvent('happy', 'done', 1140);
      const activeStep = physics.step(28, id, 1168);
      assert.equal(activeStep.settled, false, `${id} must stay active while AI is working`);

      stage.draw(mock.ctx, 520, 56, 20, true, '#F97316');
      stage.draw(mock.ctx, 520, 56, 20, false, '#2563EB');
      assert.equal(mock.stats().roundRectCalls, 0, `${id} must never call roundRect`);
      assert.equal(mock.stats().clipCalls, 0, `${id} must never call clip`);

      stage.setAiWorking(false);
      const settled = physics.step(28, id, 1168 + 700);
      assert.equal(settled.settled, true, `${id} must settle to 0fps within <= 700ms`);

      for (const term of terms) {
        assert.ok(studio.findPages(term, enT).some((p) => p.id === 'stage'), `Studio search finds stage for "${term}"`);
        const matches = stageActions.paletteResults(paletteItems, term, [], '');
        assert.ok(matches.some((m) => m.id === 'vis:' + id), `Command Palette finds vis:${id} for "${term}"`);
      }
    }
  });

  it('self-updater checker isolates concurrent stable vs beta checks and preserves active downloading status', async (t) => {
    const tmp = makeTempDir('oasis-upd-v12-chk-');
    t.after(() => rmTempDir(tmp));
    const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
    t.after(() => db.close());

    const stableDeferred = Promise.withResolvers();
    const betaDeferred = Promise.withResolvers();
    const seenUrls = [];

    const svc = new daemon.OasisUpdateService({
      db,
      currentVersion: '1.1.0',
      fetchFn: async (url) => {
        seenUrls.push(url);
        if (url.includes('/releases/latest')) return stableDeferred.promise;
        if (url.includes('/releases?per_page=')) return betaDeferred.promise;
        return makeMockResponse('', { status: 404 });
      },
    });

    const stablePromise = svc.check({ force: true, channel: 'stable' });
    const betaPromise = svc.check({ force: true, channel: 'beta' });
    assert.notEqual(stablePromise, betaPromise, 'concurrent stable vs beta check must not coalesce');
    assert.equal(seenUrls.length, 2, 'must issue separate network requests per channel');

    // Simulate an install starting while both checks are in flight
    svc.setInstallPhase('downloading', '1.2.0');

    stableDeferred.resolve(makeMockResponse({
      tag_name: 'v1.2.0',
      prerelease: false,
      draft: false,
      html_url: 'https://github.com/vimday/agy-oasis/releases/tag/v1.2.0',
      assets: [],
    }));
    betaDeferred.resolve(makeMockResponse([{
      tag_name: 'v1.3.0-beta.1',
      prerelease: true,
      draft: false,
      html_url: 'https://github.com/vimday/agy-oasis/releases/tag/v1.3.0-beta.1',
      assets: [],
    }]));

    const [stableRes, betaRes] = await Promise.all([stablePromise, betaPromise]);
    assert.equal(stableRes.channel, 'stable');
    assert.equal(stableRes.latestVersion, '1.2.0');
    assert.equal(betaRes.channel, 'beta');
    assert.equal(betaRes.latestVersion, '1.3.0-beta.1');
    assert.equal(svc.getState().updateStatus, 'downloading', 'resolving check must not overwrite active downloading status');

    // A failing check while downloading must also preserve downloading status
    const failSvc = new daemon.OasisUpdateService({
      db,
      currentVersion: '1.1.0',
      fetchFn: async () => {
        failSvc.setInstallPhase('downloading', '1.2.0');
        throw new Error('network down');
      },
    });
    await failSvc.check({ force: true, channel: 'stable' });
    assert.equal(failSvc.getState().updateStatus, 'downloading');
  });

  it('self-updater installer and CLI refuse non-Oasis dirs without plugin.json, block post-redirect untrusted URLs, and support --channel=beta without double fetch', async (t) => {
    const tmp = makeTempDir('oasis-upd-v12-inst-');
    t.after(() => rmTempDir(tmp));
    const home = path.join(tmp, 'home');
    const oasisHome = path.join(home, '.gemini', 'oasis');
    const pluginDir = path.join(home, '.gemini', 'config', 'plugins', 'agy-oasis');
    const binDir = path.join(home, '.local', 'bin');
    fs.mkdirSync(oasisHome, { recursive: true });
    fs.mkdirSync(path.dirname(pluginDir), { recursive: true });
    fs.cpSync(createSyntheticPluginDir(tmp, '1.1.0'), pluginDir, { recursive: true });

    const pkg = writeReleaseBundle({
      pluginDir: createSyntheticPluginDir(tmp, '1.2.0'),
      outDir: path.join(tmp, 'release'),
      platform: 'universal',
    });
    const gzBytes = fs.readFileSync(pkg.output);
    const shaText = fs.readFileSync(`${pkg.output}.sha256`, 'utf8');
    const bundleUrl = `https://github.com/vimday/agy-oasis/releases/download/v1.2.0/${pkg.fileName}`;
    const shaUrl = `${bundleUrl}.sha256`;

    const baseEnv = {
      HOME: home,
      USERPROFILE: home,
      AGY_OASIS_HOME: oasisHome,
      AGY_OASIS_PLUGIN_DIR: pluginDir,
      AGY_OASIS_BIN_DIR: binDir,
      AGY_OASIS_SWAP_SLEEP_MS: '0',
      AGY_OASIS_SKIP_QUOTA_EXEC: '1',
    };
    const paths = protocol.getOasisPaths(baseEnv, 'cli');
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());

    // 1. Non-Oasis directory WITHOUT plugin.json must fail with "Refusing to overwrite" (not raw ENOENT)
    const nonOasisDir = path.join(tmp, 'random-user-dir');
    fs.mkdirSync(nonOasisDir, { recursive: true });
    fs.writeFileSync(path.join(nonOasisDir, 'notes.txt'), 'keep me\n');
    const svc = new daemon.OasisUpdateService({ db, env: baseEnv, currentVersion: '1.1.0' });
    const refused = await daemon.applyPluginUpdate({
      paths,
      env: { ...baseEnv, AGY_OASIS_PLUGIN_DIR: nonOasisDir },
      updateService: svc,
      bundleUrl,
      sha256Url: shaUrl,
      swapSleepMs: 0,
    });
    assert.equal(refused.ok, false);
    assert.match(refused.error ?? '', /Refusing to overwrite/i);
    assert.doesNotMatch(refused.error ?? '', /ENOENT/i);
    assert.equal(fs.readFileSync(path.join(nonOasisDir, 'notes.txt'), 'utf8'), 'keep me\n');

    // 2. Post-redirect untrusted URL on checksum download is blocked
    const badShaRedirect = await daemon.applyPluginUpdate({
      paths,
      env: baseEnv,
      updateService: svc,
      bundleUrl,
      sha256Url: shaUrl,
      swapSleepMs: 0,
      fetchFn: async (url) => {
        if (url === shaUrl) return makeMockResponse(shaText, { url: 'https://evil.example/a.gz.sha256' });
        return makeMockResponse(gzBytes);
      },
    });
    assert.equal(badShaRedirect.ok, false);
    assert.match(badShaRedirect.error ?? '', /Blocked untrusted redirected checksum URL/i);

    // 3. Post-redirect untrusted URL on bundle download is blocked
    const badBinRedirect = await daemon.applyPluginUpdate({
      paths,
      env: baseEnv,
      updateService: svc,
      bundleUrl,
      sha256Url: shaUrl,
      swapSleepMs: 0,
      fetchFn: async (url) => {
        if (url === shaUrl) return makeMockResponse(shaText, { url: shaUrl });
        if (url === bundleUrl) return makeMockResponse(gzBytes, { url: 'https://evil.example/a.gz' });
        return makeMockResponse('', { status: 404 });
      },
    });
    assert.equal(badBinRedirect.ok, false);
    assert.match(badBinRedirect.error ?? '', /Blocked untrusted redirected download URL/i);

    // 4. CLI parses --channel=beta, rejects invalid --channel=nightly, and avoids duplicate release API check on apply
    let releaseApiCalls = 0;
    t.mock.method(globalThis, 'fetch', async (url) => {
      const s = String(url);
      if (s.includes('/releases?per_page=') || s.includes('/releases/latest')) {
        releaseApiCalls++;
        const rel = {
          tag_name: 'v1.2.0',
          prerelease: true,
          draft: false,
          html_url: 'https://github.com/vimday/agy-oasis/releases/tag/v1.2.0',
          assets: [
            { name: pkg.fileName, browser_download_url: bundleUrl },
            { name: `${pkg.fileName}.sha256`, browser_download_url: shaUrl },
          ],
        };
        return makeMockResponse(s.includes('/releases/latest') ? rel : [rel], { url: s });
      }
      if (s === shaUrl) return makeMockResponse(shaText, { url: shaUrl });
      if (s === bundleUrl) return makeMockResponse(gzBytes, { url: bundleUrl });
      return makeMockResponse('', { status: 404 });
    });

    const runCli = async (...args) => {
      let out = '';
      let err = '';
      const code = await cli.runCli(args, { env: baseEnv, stdout: (s) => { out += s; }, stderr: (s) => { err += s; } });
      return { code, out, err };
    };

    assert.equal((await runCli('update', '--channel=nightly')).code, 1);
    const chk = await runCli('update', '--check', '--channel=beta', '--json');
    assert.equal(chk.code, 0, chk.err);
    assert.equal(JSON.parse(chk.out).channel, 'beta');

    releaseApiCalls = 0;
    const applied = await runCli('update', '--channel=beta', '--json');
    assert.equal(applied.code, 0, applied.err);
    assert.equal(JSON.parse(applied.out).ok, true);
    assert.equal(releaseApiCalls, 1, 'CLI update apply must forward checked bundle metadata without duplicate GitHub API check');
  });

  it('resolveFooterHudLayout preserves all 5 metrics via compact spacing and formatting before shedding on extreme splits', async () => {
    const views = await loadWorkspaceModule('stage-ui', 'modules/footer-hud-views');
    const full = {
      hasCtx: true, hasCache: true, hasQuota5h: true, hasQuota7d: true,
      hasSpeed: true, hasMarket: true, hasMarketDelta: true,
      hasCompact: false, hasExport: false, hasSubagent: false,
    };

    // Normal desktop (>=745px): full precision display of all 5 modules
    const normal = views.resolveFooterHudLayout({ ...full, toolbarW: 760 });
    assert.equal(normal.density, 'normal');
    assert.equal(normal.shortWindows, false);
    assert.equal(normal.compactSpeed, false);
    assert.equal(normal.showMarket, true);
    assert.equal(normal.showMarketDelta, true);
    assert.equal(normal.showSpeed, true);
    assert.equal(normal.showCache, true);
    assert.equal(normal.showQuotaWindows, true);
    assert.equal(normal.showQuota7d, true);

    // Medium dialog (~700px): compact spacing + short `4h`/`2d` + `162t/s`, ZERO sacrificed metrics
    const compact = views.resolveFooterHudLayout({ ...full, toolbarW: 700 });
    assert.equal(compact.density, 'compact');
    assert.equal(compact.compact, true);
    assert.equal(compact.shortWindows, true);
    assert.equal(compact.compactSpeed, true);
    assert.equal(compact.showMarket, true);
    assert.equal(compact.showMarketDelta, true);
    assert.equal(compact.showSpeed, true);
    assert.equal(compact.showCache, true);
    assert.equal(compact.showQuotaWindows, true);
    assert.equal(compact.showQuota7d, true);

    // Snug split (~660px): trims market delta text first (price keeps directional tint), all 5 metrics still visible
    const snug = views.resolveFooterHudLayout({ ...full, toolbarW: 660 });
    assert.equal(snug.density, 'tight');
    assert.equal(snug.showMarket, true);
    assert.equal(snug.showMarketDelta, false);
    assert.equal(snug.showQuotaWindows, true);
    assert.equal(snug.showSpeed, true);
    assert.equal(snug.showCache, true);

    // Tighter split (~630px): trims quota reset labels next, still keeps all 5 core metrics visible
    const tightAllFive = views.resolveFooterHudLayout({ ...full, toolbarW: 630 });
    assert.equal(tightAllFive.showMarket, true);
    assert.equal(tightAllFive.showSpeed, true);
    assert.equal(tightAllFive.showCache, true);
    assert.equal(tightAllFive.showQuota7d, true);
    assert.equal(tightAllFive.showQuotaWindows, false);

    // Narrow split (~580px): only now sheds Market, keeping Ctx + Cache + Quota(5h/7d) + Speed
    const narrow = views.resolveFooterHudLayout({ ...full, toolbarW: 580 });
    assert.equal(narrow.showMarket, false);
    assert.equal(narrow.showSpeed, true);
    assert.equal(narrow.showCache, true);
    assert.equal(narrow.showQuota7d, true);

    // Ultra-narrow split (~470px): keeps core Ctx + Dual Ring 5h%
    const tiny = views.resolveFooterHudLayout({ ...full, toolbarW: 470 });
    assert.equal(tiny.showCache, false);
    assert.equal(tiny.showQuota7d, false);
    assert.equal(tiny.compact, true);

    // Integer short reset window formatting (`4.4h` -> `4h`, `1.6d` -> `2d`)
    const now = Date.parse('2026-12-23T00:00:00Z');
    assert.equal(views.formatCompactResetWindow(new Date(now + 4.4 * 3_600_000).toISOString(), '5h', now, false), '4.4h');
    assert.equal(views.formatCompactResetWindow(new Date(now + 4.4 * 3_600_000).toISOString(), '5h', now, true), '4h');
    assert.equal(views.formatCompactResetWindow(new Date(now + 1.6 * 86_400_000).toISOString(), '7d', now, false), '1.6d');
    assert.equal(views.formatCompactResetWindow(new Date(now + 1.6 * 86_400_000).toISOString(), '7d', now, true), '2d');
  });

  it('fixes market footer toggle state, CDP-RPC updateChannel/proxy patches, native snapshot projection, and 13-locale General labels', async () => {
    const [rpcPatches, nativeState, proxyHelper, powerAdapter, generalLabels] = await Promise.all([
      loadWorkspaceModule('stage-ui', 'modules/stage-rpc-patches'),
      loadWorkspaceModule('stage-ui', 'modules/native-page-state'),
      loadWorkspaceModule('daemon', 'rpc/proxy-helper'),
      loadWorkspaceModule('daemon', 'power-adapter'),
      loadWorkspaceModule('studio-ui', 'components/general-labels'),
    ]);

    // 1. CDP-RPC buildSettingsConfigPatch maps updateChannel + shallow-merges configPatch
    const chPatch = rpcPatches.buildSettingsConfigPatch({
      updateChannel: 'beta',
      hudShowMarketTicker: false,
      configPatch: { telemetry: { hudShowCache: false } },
    });
    assert.deepEqual(chPatch.updates, { channel: 'beta' });
    assert.deepEqual(chPatch.telemetry, { hudShowMarketTicker: false, hudShowCache: false });

    // 2. Proxy URL embedded credentials preserve username even when UI sends username: ""
    const parsedRpcProxy = rpcPatches.parseProxyPatch({
      enabled: true, url: 'http://alice:s3cr3t@127.0.0.1:8080', bypassList: 'localhost', username: '',
    });
    assert.equal(parsedRpcProxy.username, 'alice');
    assert.equal(parsedRpcProxy.password, 's3cr3t');
    const parsedHttpProxy = proxyHelper.parseProxyBodyInput(
      { enabled: true, url: 'http://alice:s3cr3t@127.0.0.1:8080', username: '' },
      { mode: 'direct', host: '', port: 0, username: '', bypassList: 'localhost', disableHttp2: false, chromiumArgsEnabled: true },
    );
    assert.equal(parsedHttpProxy.patch.username, 'alice');
    assert.equal(parsedHttpProxy.password, 's3cr3t');

    // 3. proxyConfigFingerprint detects username & password version changes
    const baseProxy = { mode: 'http', host: '127.0.0.1', port: 7890, username: '', bypassList: 'localhost', disableHttp2: false };
    assert.notEqual(
      powerAdapter.proxyConfigFingerprint(baseProxy, 0),
      powerAdapter.proxyConfigFingerprint({ ...baseProxy, username: 'alice' }, 0),
    );
    assert.notEqual(
      powerAdapter.proxyConfigFingerprint(baseProxy, 0),
      powerAdapter.proxyConfigFingerprint(baseProxy, 1),
    );

    // 4. Native snapshot projection reflects marketTickerEnabled, hudShowMarketTicker, and marketTickerSymbols
    const cfg = protocol.createDefaultOasisConfig('studio');
    cfg.telemetry.marketTickerEnabled = false;
    cfg.telemetry.hudShowMarketTicker = false;
    cfg.telemetry.marketTickerSymbols = ['NVDA', 'BTC'];
    const mockCtx = {
      getState: () => ({ config: cfg, market: { updatedAt: 100, items: [{ symbol: 'NVDA', label: 'NVDA', kind: 'equity', currency: 'USD', price: 140, change: 1, changePct: 0.7, source: 'test', updatedAt: 100 }] } }),
      isDark: () => true,
      doc: { documentElement: { lang: 'en' } },
    };
    const fb = nativeState.buildFallbackSnapshot(mockCtx);
    assert.equal(fb.marketTickerEnabled, false);
    assert.equal(fb.hudShowMarketTicker, false);
    assert.deepEqual(fb.marketTickerSymbols, ['NVDA', 'BTC']);
    assert.deepEqual(fb.market.items, []);

    const resolved = nativeState.resolveNativeSnapshot(mockCtx, studio.createDefaultSnapshot(), true, null);
    assert.equal(resolved.marketTickerEnabled, false);
    assert.equal(resolved.hudShowMarketTicker, false);
    assert.deepEqual(resolved.marketTickerSymbols, ['NVDA', 'BTC']);

    // 5. All 13 locales ship native General section labels & descriptions
    const enLabels = generalLabels.getGeneralUiLabels('en');
    for (const loc of i18n.SUPPORTED_LOCALES) {
      const labels = generalLabels.getGeneralUiLabels(loc);
      assert.ok(labels.languageRegion.length > 0 && labels.marketFooterDesc.length > 0, `Missing general labels for ${loc}`);
      if (loc !== 'en') assert.notEqual(labels.languageRegion, enLabels.languageRegion, `English fallback leak for ${loc}`);
    }
  });
});
