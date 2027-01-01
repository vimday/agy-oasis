import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const daemon = await loadWorkspaceModule('daemon');
const themeNode = await loadWorkspaceModule('theme-engine', 'node.js');
const cli = await loadWorkspaceModule('cli', 'entry.js');

const HEX_RE = /^#[0-9a-f]{6}$/i;

describe('agy CLI compatibility (MCP protocol + 25 OKLCH themes)', () => {
  it('ThinMcpBridge ignores all JSON-RPC notifications without emitting id:null errors and negotiates protocolVersion', async () => {
    const tmp = makeTempDir('oasis-mcp-cli-compat-');
    const env = {
      ...process.env,
      AGY_OASIS_HOME: path.join(tmp, 'oasis'),
      AGY_APP_HOME: path.join(tmp, 'app'),
      AGY_CLI_HOME: path.join(tmp, 'cli'),
    };
    const bridge = new daemon.ThinMcpBridge({ env });
    try {
      const init2024 = await bridge.handleMessage({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {} },
      });
      assert.equal(init2024.result.protocolVersion, '2024-11-05');

      const initDefault = await bridge.handleMessage({
        jsonrpc: '2.0',
        id: 2,
        method: 'initialize',
      });
      assert.equal(initDefault.result.protocolVersion, '2025-03-26');

      const init2025Nov = await bridge.handleMessage({
        jsonrpc: '2.0',
        id: 3,
        method: 'initialize',
        params: { protocolVersion: '2025-11-25' },
      });
      assert.equal(init2025Nov.result.protocolVersion, '2025-11-25');

      // Notifications (no id or notifications/*) MUST return null so strict Go MCP clients never abort with invalid request
      for (const notif of [
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 1 } },
        { jsonrpc: '2.0', method: 'notifications/roots/list_changed' },
        { jsonrpc: '2.0', method: 'notifications/progress', params: { progressToken: 'x', progress: 1 } },
        { jsonrpc: '2.0', method: 'custom/fire_and_forget' },
        { jsonrpc: '2.0', id: 99, result: {} },
      ]) {
        const resp = await bridge.handleMessage(notif);
        assert.equal(resp, null, `Expected null for notification/response ${JSON.stringify(notif)}`);
      }

      const templates = await bridge.handleMessage({ jsonrpc: '2.0', id: 4, method: 'resources/templates/list' });
      assert.deepEqual(templates.result, { resourceTemplates: [] });

      const prompts = await bridge.handleMessage({ jsonrpc: '2.0', id: 5, method: 'prompts/list' });
      assert.deepEqual(prompts.result, { prompts: [] });

      const logLevel = await bridge.handleMessage({
        jsonrpc: '2.0',
        id: 6,
        method: 'logging/setLevel',
        params: { level: 'info' },
      });
      assert.deepEqual(logLevel.result, {});

      // Desktop App capabilities remain 100% preserved (+ v3.0 multi-view MCP Apps tools)
      const tools = await bridge.handleMessage({ jsonrpc: '2.0', id: 7, method: 'tools/list' });
      assert.equal(tools.result.tools.length, 15);
      const statusTool = tools.result.tools.find((t) => t.name === 'oasis_status');
      assert.equal(statusTool?._meta?.ui?.resourceUri, 'ui://oasis/card.html');
    } finally {
      bridge.close();
      rmTempDir(tmp);
    }
  });

  it('exports all 25 OKLCH presets and live Oasis Current to agy CLI themes without touching user files', async () => {
    const tmp = makeTempDir('oasis-cli-themes-');
    const oasisHome = path.join(tmp, 'oasis');
    const cliHome = path.join(tmp, 'cli');
    const themesDir = path.join(cliHome, 'themes');
    fs.mkdirSync(themesDir, { recursive: true });
    const userThemePath = path.join(themesDir, 'my-personal.json');
    fs.writeFileSync(userThemePath, '{"name":"My Personal"}\n', 'utf8');

    const env = {
      ...process.env,
      AGY_OASIS_HOME: oasisHome,
      AGY_APP_HOME: path.join(tmp, 'app'),
      AGY_CLI_HOME: cliHome,
      HOME: tmp,
    };

    const runCli = async (...args) => {
      let stdout = '';
      let stderr = '';
      const code = await cli.runCli(args, {
        env,
        terminal: { isTTY: false, columns: 80 },
        stdout: (s) => { stdout += s; },
        stderr: (s) => { stderr += s; },
      });
      return { code, stdout, stderr };
    };

    try {
      // 1. Validate all 24 generated themes
      for (const preset of themeNode.THEME_PRESETS) {
        const doc = themeNode.buildAgyCliPresetTheme(preset.id);
        const expectedName = preset.name.startsWith('Oasis ') ? preset.name : `Oasis ${preset.name}`;
        assert.equal(doc.name, expectedName);
        assert.equal(doc.base, preset.mode);
        assert.equal(doc.polarity, preset.mode);
        assert.equal(doc.paintScreen, true);
        for (const [k, v] of Object.entries({ ...doc.colors, ...doc.code })) {
          assert.match(v, HEX_RE, `${preset.id}.${k} must be #RRGGBB hex, got ${v}`);
        }
      }

      // 2. `agy-oasis theme cli-sync --json` exports 42 presets + 14 adaptive dark flagships + oasis-current.json
      const sync1 = await runCli('theme', 'cli-sync', '--json');
      assert.equal(sync1.code, 0, sync1.stderr);
      const r1 = JSON.parse(sync1.stdout);
      assert.equal(r1.ok, true);
      assert.equal(r1.totalFiles, 57);
      assert.equal(r1.written.length, 57);
      assert.equal(r1.currentName, 'Oasis Current');
      assert.equal(fs.readFileSync(userThemePath, 'utf8'), '{"name":"My Personal"}\n', 'Must never modify user theme files');
      const prismDark = JSON.parse(fs.readFileSync(path.join(themesDir, 'oasis-prism-dark.json'), 'utf8'));
      assert.equal(prismDark.name, 'Oasis Prism Dark');
      assert.equal(prismDark.polarity, 'dark');
      const oceanDark = JSON.parse(fs.readFileSync(path.join(themesDir, 'oasis-ocean-dark.json'), 'utf8'));
      assert.equal(oceanDark.name, 'Oasis Ocean Dark');
      assert.equal(oceanDark.polarity, 'dark');

      // 3. Re-running cli-sync is idempotent (0 unnecessary rewrites)
      const sync2 = await runCli('theme', 'cli-sync', '--json');
      assert.equal(sync2.code, 0, sync2.stderr);
      const r2 = JSON.parse(sync2.stdout);
      assert.equal(r2.written.length, 0);
      assert.equal(r2.unchanged, 57);

      // 4. Selecting a preset updates oasis-current.json while preserving App's applyToHost=false
      const beforeCurrent = fs.readFileSync(path.join(themesDir, 'oasis-current.json'), 'utf8');
      const setLatte = await runCli('theme', 'latte', '--json');
      assert.equal(setLatte.code, 0, setLatte.stderr);
      assert.equal(JSON.parse(setLatte.stdout).applyToHost, false);
      const afterCurrent = JSON.parse(fs.readFileSync(path.join(themesDir, 'oasis-current.json'), 'utf8'));
      assert.equal(afterCurrent.name, 'Oasis Current');
      assert.equal(afterCurrent.polarity, 'light');
      assert.notEqual(JSON.stringify(afterCurrent), beforeCurrent);
    } finally {
      rmTempDir(tmp);
    }
  });
});
