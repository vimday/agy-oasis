import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { loadWorkspaceModule, makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';
import { writeReleaseBundle } from '../scripts/package-release.mjs';

const [protocol, store, daemon, cli] = await Promise.all(
  ['protocol', 'store', 'daemon', 'cli'].map((name) => loadWorkspaceModule(name)),
);

function createSyntheticPluginDir(rootDir, version = '1.0.1') {
  const dir = path.join(rootDir, `plugin-src-${version}`);
  const write = (rel, content, mode = 0o644) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, { mode });
  };
  write('plugin.json', JSON.stringify({ name: 'agy-oasis', version }, null, 2));
  write(
    'hooks.json',
    JSON.stringify({
      hooks: {
        SessionStart: [{ matcher: '*', hooks: [{ type: 'command', command: 'node ${AGY_PLUGIN_ROOT}/hooks/hook-fallback.mjs' }] }],
      },
    }),
  );
  write('mcp_config.json', JSON.stringify({ mcpServers: { oasis: { command: 'node', args: ['dist/mcp-server.mjs'] } } }));
  write('sidecars/oasis/sidecar.json', JSON.stringify({ id: 'oasis', env: { AGY_OASIS_VERSION: version } }));
  write('sidecars/oasis/main.mjs', `// oasis sidecar ${version}\n`);
  write('dist/agy-oasis.mjs', `#!/usr/bin/env node\nconsole.log('${version}');\n`, 0o755);
  write('dist/mcp-server.mjs', '// mcp\n');
  write('dist/ui/card.html', '<!doctype html><title>card</title>\n');
  write('dist/ui/cockpit.html', '<!doctype html><title>cockpit</title>\n');
  write('dist/ui/atelier.html', '<!doctype html><title>atelier</title>\n');
  write('dist/stage-ui.js', '// stage\n');
  write('dist/studio-ui.js', '// studio\n');
  write('dist/studio-visualizers.js', '// viz\n');
  write('dist/ssh-remote-worker.mjs', '// ssh\n');
  write('hooks/hook-fallback.mjs', '// hook fallback\n');
  write('rules/AGENTS.md', '# Oasis\n');
  write('scripts/plugin-transaction.mjs', '// tx\n');
  return dir;
}

function makeMockResponse(body, { status = 200, headers = {} } = {}) {
  const hdrs = new Headers(headers);
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: hdrs,
    async text() { return buf.toString('utf8'); },
    async arrayBuffer() { return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); },
  };
}

test('SemVer parsing, normalization, and precedence follow SemVer 2.0', () => {
  assert.equal(protocol.normalizeVersionTag('v1.2.3'), '1.2.3');
  assert.equal(protocol.normalizeVersionTag('V1.2.3-beta.1'), '1.2.3-beta.1');
  assert.equal(protocol.normalizeVersionTag('not-a-version'), '');
  assert.equal(protocol.isValidPluginVersion('1.0.0'), true);
  assert.equal(protocol.isValidPluginVersion('1.0.1-rc.2'), true);
  assert.equal(protocol.isValidPluginVersion('1.0'), false);

  assert.equal(protocol.compareSemver('1.0.1', '1.0.0'), 1);
  assert.equal(protocol.compareSemver('1.0.0', '1.0.1'), -1);
  assert.equal(protocol.compareSemver('1.0.0', 'v1.0.0'), 0);
  assert.equal(protocol.compareSemver('1.0.1-beta.1', '1.0.1'), -1);
  assert.equal(protocol.compareSemver('1.0.1-beta.2', '1.0.1-beta.1'), 1);
  assert.equal(protocol.compareSemver('1.0.1-beta.10', '1.0.1-beta.2'), 1);
  assert.equal(protocol.compareSemver('1.0.1-rc.1', '1.0.1-beta.9'), 1);
  assert.equal(protocol.isNewerVersion('1.0.1', '1.0.0'), true);
  assert.equal(protocol.isNewerVersion('1.0.0-beta.1', '1.0.0'), false);
});

test('bump-version.mjs --check verifies cross-monorepo version sync', () => {
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'bump-version.mjs'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.mismatches, []);
});

test('package-release.mjs round-trips with validateAndDecodeReleaseBundle and rejects tampering', (t) => {
  const tmp = makeTempDir('oasis-rel-pkg-');
  t.after(() => rmTempDir(tmp));
  const pluginDir = createSyntheticPluginDir(tmp, '1.2.0');
  const outDir = path.join(tmp, 'out');
  const packaged = writeReleaseBundle({ pluginDir, outDir, platform: 'universal' });

  assert.equal(packaged.ok, true);
  assert.equal(packaged.version, '1.2.0');
  assert.equal(packaged.fileName, 'agy-oasis-v1.2.0.bundle.gz');

  const gzBytes = fs.readFileSync(packaged.output);
  const shaFile = fs.readFileSync(`${packaged.output}.sha256`, 'utf8');
  const parsedSha = daemon.parseSha256Checksum(shaFile, packaged.fileName);
  assert.equal(parsedSha, packaged.sha256);

  const decoded = daemon.validateAndDecodeReleaseBundle(gzBytes, parsedSha, '1.2.0');
  assert.equal(decoded.version, '1.2.0');
  assert.ok(decoded.files.some((f) => f.path === 'plugin.json'));

  // Reject archive SHA-256 mismatch
  assert.throws(
    () => daemon.validateAndDecodeReleaseBundle(gzBytes, '0'.repeat(64), '1.2.0'),
    /SHA-256 checksum mismatch/,
  );

  // Reject version mismatch
  assert.throws(
    () => daemon.validateAndDecodeReleaseBundle(gzBytes, parsedSha, '9.9.9'),
    /version mismatch/i,
  );

  // Reject per-file SHA-256 mismatch & path traversal
  const badPathPayload = gzipSync(
    Buffer.from(
      JSON.stringify({
        format: 1,
        id: 'agy-oasis',
        version: '1.2.0',
        platform: 'universal',
        files: [{ path: '../evil.js', sha256: createHash('sha256').update('x').digest('hex'), data: Buffer.from('x').toString('base64') }],
      }),
    ),
  );
  const badPathSha = createHash('sha256').update(badPathPayload).digest('hex');
  assert.throws(
    () => daemon.validateAndDecodeReleaseBundle(badPathPayload, badPathSha, '1.2.0'),
    /Invalid entry in release bundle/,
  );
});

test('OasisUpdateService handles channels, rate-limit redirect fallback, URL allowlist, and SQLite caching', async (t) => {
  const tmp = makeTempDir('oasis-upd-svc-');
  t.after(() => rmTempDir(tmp));
  const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
  t.after(() => db.close());

  const releasesPayload = [
    {
      tag_name: 'v1.2.0-beta.1',
      prerelease: true,
      draft: false,
      html_url: 'https://github.com/vimday/agy-oasis/releases/tag/v1.2.0-beta.1',
      body: '## English\nBeta features\n## 简体中文\n测试版功能',
      assets: [
        { name: 'agy-oasis-v1.2.0-beta.1.bundle.gz', browser_download_url: 'https://github.com/vimday/agy-oasis/releases/download/v1.2.0-beta.1/agy-oasis-v1.2.0-beta.1.bundle.gz' },
        { name: 'agy-oasis-v1.2.0-beta.1.bundle.gz.sha256', browser_download_url: 'https://github.com/vimday/agy-oasis/releases/download/v1.2.0-beta.1/agy-oasis-v1.2.0-beta.1.bundle.gz.sha256' },
      ],
    },
    {
      tag_name: 'v1.0.2',
      prerelease: false,
      draft: false,
      html_url: 'https://github.com/vimday/agy-oasis/releases/tag/v1.0.2',
      body: '## English\nStable fix\n## 简体中文\n稳定版修复',
      assets: [
        { name: 'agy-oasis-v1.0.2.bundle.gz', browser_download_url: 'https://github.com/vimday/agy-oasis/releases/download/v1.0.2/agy-oasis-v1.0.2.bundle.gz' },
        { name: 'agy-oasis-v1.0.2.bundle.gz.sha256', browser_download_url: 'https://github.com/vimday/agy-oasis/releases/download/v1.0.2/agy-oasis-v1.0.2.bundle.gz.sha256' },
      ],
    },
  ];

  let fetchCalls = 0;
  const svc = new daemon.OasisUpdateService({
    db,
    currentVersion: '1.0.0',
    fetchFn: async (url) => {
      fetchCalls++;
      if (url.includes('/releases/latest')) return makeMockResponse(releasesPayload[1]);
      if (url.includes('/releases?per_page=')) return makeMockResponse(releasesPayload);
      return makeMockResponse('', { status: 404 });
    },
  });

  // Stable ignores beta and returns 1.0.2 with localized notes
  const stable = await svc.check({ force: true, channel: 'stable', language: 'zh-CN' });
  assert.equal(stable.latestVersion, '1.0.2');
  assert.equal(stable.updateAvailable, true);
  assert.equal(stable.canAutoUpdate, true);
  assert.match(stable.releaseNotes ?? '', /稳定版修复/);
  assert.doesNotMatch(stable.releaseNotes ?? '', /Stable fix/);

  // Non-forced call reuses SQLite cache without hitting network
  const before = fetchCalls;
  const cached = await svc.check({ force: false, channel: 'stable' });
  assert.equal(fetchCalls, before);
  assert.equal(cached.latestVersion, '1.0.2');

  // Beta picks 1.2.0-beta.1
  const beta = await svc.check({ force: true, channel: 'beta', language: 'en' });
  assert.equal(beta.latestVersion, '1.2.0-beta.1');
  assert.equal(beta.updateAvailable, true);
  assert.match(beta.releaseNotes ?? '', /Beta features/);

  // URL allowlist blocks non-GitHub hosts
  assert.equal(daemon.isAllowedGitHubDownloadUrl('https://evil.example/a.gz', { owner: 'vimday', repo: 'agy-oasis' }), false);
  assert.equal(daemon.isAllowedGitHubDownloadUrl('http://github.com/vimday/agy-oasis/releases/download/v1.0.2/a.gz', { owner: 'vimday', repo: 'agy-oasis' }), false);
  assert.equal(daemon.isAllowedGitHubDownloadUrl('https://objects.githubusercontent.com/release/a.gz', { owner: 'vimday', repo: 'agy-oasis' }), true);

  // Rate-limit (403) falls back to web /releases/latest redirect header and verifies universal bundle + .sha256
  const rateLimitedSvc = new daemon.OasisUpdateService({
    db,
    currentVersion: '1.0.0',
    fetchFn: async (url) => {
      if (url.includes('api.github.com')) return makeMockResponse({ message: 'rate limit' }, { status: 403 });
      if (url === 'https://github.com/vimday/agy-oasis/releases/latest') {
        return makeMockResponse('', { status: 302, headers: { location: 'https://github.com/vimday/agy-oasis/releases/tag/v1.0.9' } });
      }
      if (url.endsWith('/agy-oasis-v1.0.9.bundle.gz') || url.endsWith('/agy-oasis-v1.0.9.bundle.gz.sha256')) {
        return makeMockResponse('', { status: 200 });
      }
      return makeMockResponse('', { status: 404 });
    },
  });
  const fallback = await rateLimitedSvc.check({ force: true, channel: 'stable' });
  assert.equal(fallback.latestVersion, '1.0.9');
  assert.equal(fallback.updateAvailable, true);
  assert.equal(fallback.canAutoUpdate, true);
  assert.match(fallback.bundleUrl ?? '', /agy-oasis-v1\.0\.9\.bundle\.gz$/);

  // Missing .sha256 on rate-limit fallback disables auto-update and omits bundleUrl
  const noShaSvc = new daemon.OasisUpdateService({
    db,
    currentVersion: '1.0.0',
    fetchFn: async (url) => {
      if (url.includes('api.github.com')) return makeMockResponse({ message: 'rate limit' }, { status: 403 });
      if (url === 'https://github.com/vimday/agy-oasis/releases/latest') {
        return makeMockResponse('', { status: 302, headers: { location: 'https://github.com/vimday/agy-oasis/releases/tag/v1.0.10' } });
      }
      return makeMockResponse('', { status: 404 });
    },
  });
  const noSha = await noShaSvc.check({ force: true, channel: 'stable' });
  assert.equal(noSha.latestVersion, '1.0.10');
  assert.equal(noSha.canAutoUpdate, false);
  assert.equal(noSha.bundleUrl, undefined);
});

test('applyPluginUpdate performs atomic swap, refreshes CLI launcher, and rolls back / preserves state on failure', async (t) => {
  const tmp = makeTempDir('oasis-upd-apply-');
  t.after(() => rmTempDir(tmp));
  const home = path.join(tmp, 'home');
  const pluginDir = path.join(home, '.gemini', 'config', 'plugins', 'agy-oasis');
  const binDir = path.join(home, '.local', 'bin');
  const oasisHome = path.join(home, '.gemini', 'oasis');
  fs.mkdirSync(oasisHome, { recursive: true });

  // Seed v1.0.0 installed plugin
  const seedV1 = createSyntheticPluginDir(tmp, '1.0.0');
  fs.mkdirSync(path.dirname(pluginDir), { recursive: true });
  fs.cpSync(seedV1, pluginDir, { recursive: true });

  // Package v1.0.3 bundle
  const srcV103 = createSyntheticPluginDir(tmp, '1.0.3');
  const outDir = path.join(tmp, 'release');
  const pkg = writeReleaseBundle({ pluginDir: srcV103, outDir, platform: 'universal' });
  const gzBytes = fs.readFileSync(pkg.output);
  const shaText = fs.readFileSync(`${pkg.output}.sha256`, 'utf8');

  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    AGY_OASIS_HOME: oasisHome,
    AGY_OASIS_PLUGIN_DIR: pluginDir,
    AGY_OASIS_BIN_DIR: binDir,
  };
  const paths = protocol.getOasisPaths(env, 'cli');
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  t.after(() => db.close());

  const bundleUrl = `https://github.com/vimday/agy-oasis/releases/download/v1.0.3/${pkg.fileName}`;
  const shaUrl = `${bundleUrl}.sha256`;
  let tampered = true;
  const mockFetch = async (url) => {
    if (url.includes('/releases/latest')) {
      return makeMockResponse({
        tag_name: 'v1.0.3',
        prerelease: false,
        html_url: 'https://github.com/vimday/agy-oasis/releases/tag/v1.0.3',
        assets: [
          { name: pkg.fileName, browser_download_url: bundleUrl },
          { name: `${pkg.fileName}.sha256`, browser_download_url: shaUrl },
        ],
      });
    }
    if (url === shaUrl) return makeMockResponse(tampered ? `${'f'.repeat(64)}  ${pkg.fileName}\n` : shaText);
    if (url === bundleUrl) return makeMockResponse(gzBytes);
    return makeMockResponse('', { status: 404 });
  };

  const svc = new daemon.OasisUpdateService({ db, env, currentVersion: '1.0.0', fetchFn: mockFetch });

  // 1. Tampered checksum must fail cleanly and leave v1.0.0 untouched
  const failed = await daemon.applyPluginUpdate({ paths, env, updateService: svc, fetchFn: mockFetch, swapSleepMs: 0 });
  assert.equal(failed.ok, false);
  assert.match(failed.error ?? '', /SHA-256/i);
  assert.equal(daemon.readInstalledPluginVersion(env), '1.0.0');

  // 2. Valid checksum atomically upgrades to v1.0.3, writes update-state.json, refreshes launcher, triggers restart
  tampered = false;
  let restartCalled = 0;
  const ok = await daemon.applyPluginUpdate({
    paths,
    env,
    updateService: svc,
    fetchFn: mockFetch,
    swapSleepMs: 0,
    scheduleRestart: () => { restartCalled++; },
  });
  assert.equal(ok.ok, true, ok.error);
  assert.equal(ok.status, 'restarting');
  assert.equal(ok.targetVersion, '1.0.3');
  assert.equal(restartCalled, 1);
  assert.equal(daemon.readInstalledPluginVersion(env), '1.0.3');
  const state = JSON.parse(fs.readFileSync(path.join(oasisHome, 'update-state.json'), 'utf8'));
  assert.equal(state.status, 'completed');
  assert.equal(state.version, '1.0.3');
  const wrapper = path.join(binDir, process.platform === 'win32' ? 'agy-oasis.cmd' : 'agy-oasis');
  assert.equal(fs.existsSync(wrapper), true);

  // 3. Refuses to overwrite a non-Oasis plugin directory
  const foreignDir = path.join(tmp, 'foreign-plugin');
  fs.mkdirSync(foreignDir, { recursive: true });
  fs.writeFileSync(path.join(foreignDir, 'plugin.json'), JSON.stringify({ name: 'other-plugin', version: '2.0.0' }));
  const refused = await daemon.applyPluginUpdate({
    paths,
    env: { ...env, AGY_OASIS_PLUGIN_DIR: foreignDir },
    updateService: svc,
    fetchFn: mockFetch,
    swapSleepMs: 0,
  });
  assert.equal(refused.ok, false);
  assert.match(refused.error ?? '', /Refusing to overwrite/i);
  assert.equal(JSON.parse(fs.readFileSync(path.join(foreignDir, 'plugin.json'), 'utf8')).name, 'other-plugin');
});

test('CLI update command checks, switches channels, and applies atomic self-update', async (t) => {
  const tmp = makeTempDir('oasis-cli-upd-');
  t.after(() => rmTempDir(tmp));
  const home = path.join(tmp, 'home');
  const pluginDir = path.join(home, '.gemini', 'config', 'plugins', 'agy-oasis');
  const binDir = path.join(home, '.local', 'bin');
  const oasisHome = path.join(home, '.gemini', 'oasis');
  fs.mkdirSync(path.dirname(pluginDir), { recursive: true });
  fs.cpSync(createSyntheticPluginDir(tmp, '1.0.0'), pluginDir, { recursive: true });

  const pkg = writeReleaseBundle({
    pluginDir: createSyntheticPluginDir(tmp, '9.9.9'),
    outDir: path.join(tmp, 'rel'),
    platform: 'universal',
  });
  const gzBytes = fs.readFileSync(pkg.output);
  const shaText = fs.readFileSync(`${pkg.output}.sha256`, 'utf8');
  const bundleUrl = `https://github.com/vimday/agy-oasis/releases/download/v9.9.9/${pkg.fileName}`;
  const shaUrl = `${bundleUrl}.sha256`;

  const env = {
    HOME: home,
    USERPROFILE: home,
    AGY_OASIS_HOME: oasisHome,
    AGY_OASIS_PLUGIN_DIR: pluginDir,
    AGY_OASIS_BIN_DIR: binDir,
    AGY_OASIS_SWAP_SLEEP_MS: '0',
    AGY_OASIS_SKIP_QUOTA_EXEC: '1',
  };

  t.mock.method(globalThis, 'fetch', async (url) => {
    const s = String(url);
    if (s.includes('/releases?per_page=') || s.includes('/releases/latest')) {
      const release = {
        tag_name: 'v9.9.9',
        prerelease: false,
        draft: false,
        html_url: 'https://github.com/vimday/agy-oasis/releases/tag/v9.9.9',
        body: 'CLI test release',
        assets: [
          { name: pkg.fileName, browser_download_url: bundleUrl },
          { name: `${pkg.fileName}.sha256`, browser_download_url: shaUrl },
        ],
      };
      return makeMockResponse(s.includes('/releases/latest') ? release : [release]);
    }
    if (s === shaUrl) return makeMockResponse(shaText);
    if (s === bundleUrl) return makeMockResponse(gzBytes);
    return makeMockResponse('', { status: 404 });
  });

  const run = async (...args) => {
    let out = '';
    let err = '';
    const code = await cli.runCli(args, { env, stdout: (s) => { out += s; }, stderr: (s) => { err += s; } });
    return { code, out, err };
  };

  // Help & invalid flag checks
  const help = await run('update', '--help');
  assert.equal(help.code, 0);
  assert.match(help.out, /--check/);
  assert.match(help.out, /--channel/);
  assert.equal((await run('update', '--channel', 'nightly')).code, 1);

  // Check with --channel beta persists channel and reports 9.9.9 available
  const chk = await run('update', '--check', '--channel', 'beta', '--json');
  assert.equal(chk.code, 0, chk.err);
  const chkJson = JSON.parse(chk.out);
  assert.equal(chkJson.ok, true);
  assert.equal(chkJson.channel, 'beta');
  assert.equal(chkJson.latestVersion, '9.9.9');
  assert.equal(chkJson.updateAvailable, true);
  assert.equal(chkJson.canAutoUpdate, true);

  // Doctor surfaces the cached update availability
  const doc = await run('doctor', '--json');
  assert.equal(doc.code, 0, doc.err);
  const docJson = JSON.parse(doc.out);
  assert.equal(docJson.updateAvailable, true);
  assert.equal(docJson.latestVersion, '9.9.9');

  // Apply update via CLI
  const applied = await run('update', '--json');
  assert.equal(applied.code, 0, applied.err);
  const appliedJson = JSON.parse(applied.out);
  assert.equal(appliedJson.ok, true);
  assert.equal(appliedJson.targetVersion, '9.9.9');
  assert.equal(daemon.readInstalledPluginVersion(env), '9.9.9');
});
