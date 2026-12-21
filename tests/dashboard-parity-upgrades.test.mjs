import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';

const telemetry = await loadWorkspaceModule('telemetry');
const store = await loadWorkspaceModule('store');
const daemon = await loadWorkspaceModule('daemon');
const cli = await loadWorkspaceModule('cli');

describe('Dashboard Parity Upgrades & Hardening Audit Fixes', () => {
  it('parses Language Server RetrieveUserQuotaSummary (grouped & flat), masks email PII, and computes 7d pace', () => {
    const nowMs = Date.parse('2026-12-21T12:00:00Z');
    const grouped = telemetry.parseLanguageServerQuota(
      {
        response: {
          groups: [
            {
              displayName: 'Gemini',
              buckets: [
                { bucketId: 'gemini-5h', remainingFraction: 0.78, resetTime: '2026-12-21T15:00:00Z' },
                { bucketId: 'gemini-weekly', remaining: { remainingFraction: '0.64' }, resetTime: '2026-12-25T00:00:00Z' },
              ],
            },
            {
              displayName: 'Claude',
              buckets: [{ bucketId: 'claude-5h', remainingFraction: 0.5, resetTime: '2026-12-21T16:00:00Z' }],
            },
          ],
        },
      },
      {
        userStatus: {
          email: 'secret.person@example.com',
          userTier: { name: 'Google AI Ultra' },
        },
      },
      nowMs,
    );

    assert.ok(grouped);
    assert.equal(grouped.source, 'language-server');
    assert.equal(grouped.accountPlan, 'Ultra · s***@example.com');
    assert.equal(grouped.accountPlan.includes('secret.person'), false, 'raw email must never appear');
    assert.equal(grouped.primary5h?.remainingFraction, 0.78);
    assert.equal(grouped.primary7d?.remainingFraction, 0.64);
    assert.ok(typeof grouped.primary7d?.paceExpectedFraction === 'number' && grouped.primary7d.paceExpectedFraction > 0);
    assert.equal(grouped.groups.length, 2);

    const flat = telemetry.parseLanguageServerQuota(
      {
        response: {
          buckets: [
            { bucketId: 'gemini-5h', displayName: 'Gemini', remainingFraction: 0.9, resetTime: '2026-12-21T14:00:00Z' },
            { bucketId: 'gemini-weekly', displayName: 'Gemini', remainingFraction: 0.85, resetTime: '2026-12-26T00:00:00Z' },
          ],
        },
      },
      null,
      nowMs,
    );
    assert.ok(flat);
    assert.equal(flat.primary5h?.remainingFraction, 0.9);
    assert.equal(flat.primary7d?.remainingFraction, 0.85);
  });

  it('enforces loopback-only Language Server endpoint resolution and feeds OfficialQuotaService without agy CLI', async () => {
    assert.equal(
      telemetry.resolveLanguageServerEndpoint({ ANTIGRAVITY_LS_ADDRESS: 'evil.example.com:65256', ANTIGRAVITY_CSRF_TOKEN: 'tok' }),
      null,
    );
    assert.deepEqual(
      telemetry.resolveLanguageServerEndpoint({ ANTIGRAVITY_LS_ADDRESS: 'localhost:65256', ANTIGRAVITY_CSRF_TOKEN: 'tok' }),
      { baseUrl: 'http://localhost:65256', csrfToken: 'tok' },
    );

    const tmp = makeTempDir('oasis-ls-quota-');
    const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
    try {
      const future5h = new Date(Date.now() + 2 * 3_600_000).toISOString();
      const future7d = new Date(Date.now() + 96 * 3_600_000).toISOString();
      const service = new telemetry.OfficialQuotaService({
        db,
        env: { ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:65256', ANTIGRAVITY_CSRF_TOKEN: 'csrf-1' },
        binaryPath: null,
        lsQuotaFetcher: async () =>
          telemetry.parseLanguageServerQuota(
            {
              response: {
                groups: [
                  {
                    displayName: 'Gemini',
                    buckets: [
                      { bucketId: 'gemini-5h', remainingFraction: 0.82, resetTime: future5h },
                      { bucketId: 'gemini-weekly', remainingFraction: 0.71, resetTime: future7d },
                    ],
                  },
                ],
              },
            },
            { userStatus: { email: 'oasis@example.org', userTier: { name: 'Google AI Pro' } } },
          ),
      });

      const snap = await service.refreshIfNeeded({ force: true });
      assert.ok(snap);
      assert.equal(snap.source, 'language-server');
      assert.equal(snap.primary5h?.remainingFraction, 0.82);
      assert.equal(snap.primary7d?.remainingFraction, 0.71);
      assert.equal(snap.accountPlan, 'Pro · o***@example.org');

      // Persisted snapshot is immediately hydrated by a CLI reader with no LS env and no agy binary
      const cliReader = new telemetry.OfficialQuotaService({ db, env: {}, binaryPath: null, lsQuotaFetcher: null });
      const hydrated = cliReader.getLatest();
      assert.ok(hydrated);
      assert.equal(hydrated.source, 'language-server');
      assert.equal(hydrated.primary5h?.remainingFraction, 0.82);
    } finally {
      db.close();
      rmTempDir(tmp);
    }
  });

  it('builds cross-platform agy CLI candidate paths for Windows and macOS/Linux', () => {
    const winList = telemetry.resolveAgyBinaryCandidates(
      { PATH: 'C:\\Tools;C:\\Bin', LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local', USERPROFILE: 'C:\\Users\\dev' },
      'win32',
    );
    assert.ok(winList.some((p) => p.endsWith('agy.exe')));
    assert.ok(winList.some((p) => p.endsWith('agy.cmd')));
    assert.ok(winList.some((p) => p.includes('Antigravity')));

    const macList = telemetry.resolveAgyBinaryCandidates({ PATH: '/custom/bin', HOME: '/Users/dev' }, 'darwin');
    assert.ok(macList.includes('/custom/bin/agy'));
    assert.ok(macList.includes('/Applications/Antigravity.app/Contents/Resources/bin/agy'));
  });

  it('normalizes 2026 Antigravity model enums, placeholders, and pricing keys', () => {
    assert.equal(telemetry.KNOWN_MODEL_ENUMS.get(1405), 'Claude Sonnet 5.5 (High)');
    assert.equal(telemetry.KNOWN_MODEL_ENUMS.get(1438), 'Gemini 4 Carbon (Low)');
    assert.equal(telemetry.KNOWN_MODEL_ENUMS.get(1534), 'Gemini 4 Neon (Low)');
    assert.equal(telemetry.KNOWN_MODEL_ENUMS.get(1681), 'Orchestrator (Argon)');

    assert.equal(telemetry.normalizeModelName('MODEL_PLACEHOLDER_M535'), 'Gemini 4 Neon (XHigh)');
    assert.equal(telemetry.normalizeModelName('word/model_placeholder_m405'), 'Claude Sonnet 5.5 (High)');
    assert.equal(telemetry.normalizeModelName('gemini-pro-orchestrator-neon'), 'Orchestrator (Neon)');
    assert.equal(telemetry.pricingKeyForRequest({ model: 'MODEL_PLACEHOLDER_M535' }), 'gemini-4-neon');
    assert.equal(telemetry.pricingKeyForRequest({ model: 'model_placeholder_m405' }), 'claude-sonnet-5-5');
  });

  it('quarantines single-chunk buffered reply bursts and short-window TPS spikes', () => {
    // 180 tokens flushed in 120ms after a 3200ms TTFT is a buffered flush, not 1500 t/s decode
    assert.equal(telemetry.isBufferedTailFlush(180, 120, 3320, 3200), true);
    const burst = telemetry.resolveRequestSpeed({ outputTokens: 180, ttftMs: 3200, streamingMs: 120, durationMs: 3320 });
    assert.equal(burst.isStreamed, false);
    assert.equal(burst.tpsMode, 'whole');
    assert.ok((burst.tps ?? 0) < 100);

    // summarizeRequestSpeed excludes tiny <1s / <30 tok bursts when reliable >=1s samples exist
    const rows = [
      { id: '1', conversationId: 'c', source: 'app', model: 'gemini-4-neon', timestampMs: 1, inputTokens: 100, cacheReadTokens: 0, outputTokens: 120, ttftMs: 500, streamingMs: 2000, durationMs: 2500, tpsDurationMs: 2000, tpsMode: 'stream', status: 'success' },
      { id: '2', conversationId: 'c', source: 'app', model: 'gemini-4-neon', timestampMs: 2, inputTokens: 100, cacheReadTokens: 0, outputTokens: 15, ttftMs: 200, streamingMs: 50, durationMs: 250, tpsDurationMs: 50, tpsMode: 'stream', status: 'success' },
    ];
    const summary = telemetry.summarizeRequestSpeed(rows);
    assert.equal(summary.avgTps, 60);
    assert.equal(summary.peakTps, 60);
  });

  it('resolves agy-oasis install script from cwd source repo rather than staged plugin copy', () => {
    const tmp = makeTempDir('oasis-install-res-');
    try {
      const installedDist = path.join(tmp, 'installed', 'dist');
      const installedScripts = path.join(tmp, 'installed', 'scripts');
      fs.mkdirSync(installedDist, { recursive: true });
      fs.mkdirSync(installedScripts, { recursive: true });
      fs.writeFileSync(path.join(installedScripts, 'install.sh'), '#!/bin/sh\n');
      fs.writeFileSync(path.join(installedScripts, 'uninstall.sh'), '#!/bin/sh\n');

      const repoRoot = path.join(tmp, 'repo');
      fs.mkdirSync(path.join(repoRoot, 'scripts'), { recursive: true });
      fs.writeFileSync(path.join(repoRoot, 'package.json'), '{}');
      fs.writeFileSync(path.join(repoRoot, 'scripts', 'build.mjs'), '');
      fs.writeFileSync(path.join(repoRoot, 'scripts', 'install.sh'), '#!/bin/sh\n');

      const resolvedInstall = cli.resolveInstallScriptPath('install', {
        here: installedDist,
        cwd: repoRoot,
        platform: 'darwin',
      });
      assert.equal(resolvedInstall, path.join(repoRoot, 'scripts', 'install.sh'));

      // Outside a source repo, install refuses the staged plugin copy instead of failing mid-script
      const outsideInstall = cli.resolveInstallScriptPath('install', {
        here: installedDist,
        cwd: tmp,
        platform: 'darwin',
      });
      assert.equal(outsideInstall, null);

      // Uninstall can still run from the installed copy outside the repo
      const resolvedUninstall = cli.resolveInstallScriptPath('uninstall', {
        here: installedDist,
        cwd: tmp,
        platform: 'darwin',
      });
      assert.equal(resolvedUninstall, path.join(installedScripts, 'uninstall.sh'));
    } finally {
      rmTempDir(tmp);
    }
  });

  it('hook-fallback.mjs infers cli/ide/app source from transcriptPath and forwards executionNum', () => {
    const tmp = makeTempDir('oasis-hook-fb-');
    try {
      const fallbackScript = path.join(ROOT, 'packages', 'cli', 'src', 'hook-fallback.mjs');
      const out = execFileSync(process.execPath, [fallbackScript], {
        input: JSON.stringify({
          hookEventName: 'Stop',
          conversationId: 'conv-fb-1',
          transcriptPath: '/Users/dev/.gemini/antigravity-cli/brain/conv-fb-1/transcript.jsonl',
          executionNum: 4,
          fullyIdle: true,
        }),
        env: { ...process.env, AGY_OASIS_HOME: tmp, PLUGIN_DATA: path.join(tmp, 'pdata'), AGY_CLI_SESSION: '' },
        encoding: 'utf8',
      });
      assert.equal(out, '{}\n');
      const line = fs.readFileSync(path.join(tmp, 'spool.jsonl'), 'utf8').trim();
      const ev = JSON.parse(line);
      assert.equal(ev.source, 'cli');
      assert.equal(ev.executionNum, 4);
      assert.equal(ev.fullyIdle, true);
    } finally {
      rmTempDir(tmp);
    }
  });

  it('mcp-app-card handles host ping and defaults to studio; install.ps1 validates before deleting backup', () => {
    const html = daemon.renderOasisMcpAppHtml();
    assert.ok(html.includes("msg.method === 'ping'"), 'MCP App card must respond to JSON-RPC ping');
    assert.ok(html.includes('id="scene-badge">studio<'), 'MCP App card default scene badge should be studio');

    const ps1 = fs.readFileSync(path.join(ROOT, 'scripts', 'install.ps1'), 'utf8');
    const validateIdx = ps1.indexOf('plugin validate');
    const removeBackupIdx = ps1.indexOf('Remove-Item -Recurse -Force $BackupDir');
    assert.ok(validateIdx > 0 && removeBackupIdx > validateIdx, 'install.ps1 must validate before deleting $BackupDir');

    const sidecarCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin', 'sidecars', 'oasis', 'sidecar.json'), 'utf8'));
    assert.ok(sidecarCfg.args.includes('--max-old-space-size=256'), 'sidecar.json should enforce V8 heap ceiling');

    const pluginManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin', 'plugin.json'), 'utf8'));
    assert.ok(pluginManifest.author && pluginManifest.homepage && pluginManifest.repository?.url);
  });

  it('ContextBreakdownPopover renders TTFT alongside TPS and protocol config defaults hudShowCache cleanly', async () => {
    const protocol = await loadWorkspaceModule('protocol');
    const studioCfg = protocol.createDefaultOasisConfig('studio');
    const zenCfg = protocol.createDefaultOasisConfig('zen');
    assert.equal(studioCfg.telemetry.hudShowCache, true);
    assert.equal(zenCfg.telemetry.hudShowCache, false);

    const views = await loadWorkspaceModule('stage-ui', 'modules/footer-hud-views');
    const vnode = views.ContextBreakdownPopover({
      ctxData: {
        systemTokens: 4000, rulesTokens: 1000, skillsTokens: 2000, historyTokens: 12000,
        toolsTokens: 1500, attachmentsTokens: 500, totalTokens: 21000, maxTokens: 100000,
        usagePct: 21, compactionCount: 2, lastCompactionAt: null, reconciled: true,
      },
      tps: 74.5,
      ttftMs: 1350,
      cacheRate: 0.91,
      speedHistory: [60, 74.5],
      cacheHistory: [88, 91],
      pos: { left: 12, bottom: 48, maxHeight: 320 },
      t: (k) => k,
    });
    const serialized = JSON.stringify(vnode);
    assert.ok(serialized.includes('oasis.dashboard.ttftPrefix'), 'popover must include TTFT label');
    assert.ok(serialized.includes(protocol.formatLatencyMs(1350)), 'popover must display formatted TTFT latency');
    assert.ok(serialized.includes('91'), 'popover must display cache hit percentage');
  });
});
