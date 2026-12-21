import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ROOT, makeTempDir, rmTempDir } from './_helpers.mjs';

const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.c', '.h', '.swift', '.sh', '.ps1']);
const IGNORED_DIRS = new Set(['node_modules', 'dist', '.git', 'tests']);
const MAX_TS_SOURCE_LOC = 350; // Strict <=350 LOC target across all modular packages
const MAX_NATIVE_SINGLEFILE_LOC = 1200; // Single-file portable C11 / Swift helpers

function walkFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.isFile() && CODE_EXTENSIONS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function stripCommentsAndStringsForSecurityCheck(src) {
  // Remove block comments and single-line // comments (preserving URLs like http://)
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('Suite 6: Full Build, Typecheck, Plugin Validation & Static Security Audit', () => {
  it('runs npm run build cleanly (strict targets when all packages exist)', (t) => {
    // A strict build clears dist/plugin while other test files are reading it.
    const work = makeTempDir('oasis-strict-build-');
    t.after(() => rmTempDir(work));
    for (const name of ['package.json', 'tsconfig.json', 'tsconfig.base.json', 'packages', 'native', 'plugin', 'scripts']) {
      fs.cpSync(path.join(ROOT, name), path.join(work, name), {
        recursive: true,
        filter: (file) => name !== 'packages' || (!IGNORED_DIRS.has(path.basename(file)) && !file.endsWith('.tsbuildinfo')),
      });
    }
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(work, 'node_modules'), 'junction');
    const out = execFileSync(process.execPath, [path.join(work, 'scripts', 'build.mjs'), '--strict'], {
      cwd: work,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const jsonStart = out.indexOf('{');
    assert.ok(jsonStart >= 0, `Expected build JSON summary, got: ${out}`);
    const summary = JSON.parse(out.slice(jsonStart));
    assert.equal(summary.ok, true, `Build failed: ${out}`);
    assert.equal(
      summary.missing.length,
      0,
      `Missing required build targets: ${summary.missing.join(', ')}`,
    );
    assert.ok(fs.existsSync(path.join(work, 'dist', 'plugin', 'plugin.json')));
    assert.ok(fs.existsSync(path.join(work, 'dist', 'plugin', 'sidecars', 'oasis', 'main.mjs')));
    assert.ok(fs.existsSync(path.join(work, 'dist', 'plugin', 'dist', 'mcp-server.mjs')));
    assert.ok(fs.existsSync(path.join(work, 'dist', 'plugin', 'dist', 'stage-ui.js')));
    assert.ok(fs.existsSync(path.join(work, 'dist', 'plugin', 'dist', 'studio-ui.js')));
    assert.ok(fs.existsSync(path.join(work, 'dist', 'cli', 'agy-oasis.mjs')));
  });

  it('passes tsc --noEmit across all workspaces with zero errors', () => {
    const tscJs = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
    execFileSync(process.execPath, [tscJs, '--noEmit'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  });

  it('passes agy plugin validate ./dist/plugin --strict --json with zero warnings/errors', (t) => {
    let raw;
    try {
      raw = execFileSync(
        'agy',
        ['plugin', 'validate', './dist/plugin', '--strict', '--json'],
        {
          cwd: ROOT,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'EACCES')) {
        t.skip('agy CLI not installed in this environment');
        return;
      }
      throw err;
    }
    const report = JSON.parse(raw);
    assert.equal(report.name, 'agy-oasis');
    assert.deepEqual(report.findings, [], `Unexpected plugin validation findings: ${JSON.stringify(report.findings)}`);
    assert.equal(report.components.hooks, 1);
    assert.equal(report.components.mcpServers, 1);
    assert.equal(report.components.sidecars, 1);
    assert.ok(report.components.rules >= 1);
    assert.ok(report.components.skills >= 2);
  });

  it('static security scan: zero app.asar writes, zero ~/.gemini/config/config.json access, zero eval/new Function/innerHTML', () => {
    const dirsToScan = ['packages', 'native', 'plugin', 'scripts'].map((d) => path.join(ROOT, d));
    const files = dirsToScan.flatMap((d) => walkFiles(d));
    assert.ok(files.length > 0, 'Expected source files to scan');

    const violations = [];
    for (const file of files) {
      const rel = path.relative(ROOT, file);
      const raw = fs.readFileSync(file, 'utf8');
      const code = stripCommentsAndStringsForSecurityCheck(raw);
      const lines = code.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNo = i + 1;

        if (/\beval\s*\(/.test(line)) {
          violations.push(`${rel}:${lineNo}: forbidden eval()`);
        }
        if (/\bnew\s+Function\s*\(/.test(line)) {
          violations.push(`${rel}:${lineNo}: forbidden new Function()`);
        }
        if (/\.innerHTML\s*=|\.outerHTML\s*=|dangerouslySetInnerHTML/.test(line)) {
          violations.push(`${rel}:${lineNo}: forbidden innerHTML/outerHTML/dangerouslySetInnerHTML`);
        }
        if (/app\.asar/i.test(line)) {
          violations.push(`${rel}:${lineNo}: forbidden app.asar reference in executable code`);
        }
        if (/\.gemini[/\\]+config[/\\]+config\.json/.test(line)) {
          violations.push(`${rel}:${lineNo}: forbidden ~/.gemini/config/config.json access`);
        }
        if (/JetboxWriteState|DeletePlugin|InstallCustomization/.test(line)) {
          violations.push(`${rel}:${lineNo}: forbidden restricted Language Server RPC`);
        }
      }
    }

    assert.deepEqual(violations, [], `Security violations detected:\n${violations.join('\n')}`);
  });

  it('verifies timingSafeEqual on token verification and 0o600 permissions on server_info.json', () => {
    const daemonFiles = walkFiles(path.join(ROOT, 'packages', 'daemon'));
    const storeFiles = walkFiles(path.join(ROOT, 'packages', 'store'));
    assert.ok(daemonFiles.length > 0, 'Expected packages/daemon source files');

    const daemonContent = daemonFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    const storeContent = storeFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

    assert.match(
      daemonContent,
      /timingSafeEqual/,
      'packages/daemon must use crypto.timingSafeEqual for X-Sidecar-Token verification',
    );
    assert.match(
      daemonContent + '\n' + storeContent,
      /0o600/,
      'server_info.json / secure files must enforce 0o600 permissions',
    );
    assert.match(
      daemonContent,
      /127\.0\.0\.1/,
      'Sidecar HTTP server must bind exclusively to 127.0.0.1',
    );
  });

  it('verifies file-size hygiene (no giant monoliths across packages/ & native/)', () => {
    const dirs = ['packages', 'native'].map((d) => path.join(ROOT, d));
    const files = dirs.flatMap((d) => walkFiles(d));
    const oversized = [];
    for (const file of files) {
      const rel = path.relative(ROOT, file);
      const raw = fs.readFileSync(file, 'utf8');
      const loc = raw.length === 0 ? 0 : raw.replace(/\r?\n$/, '').split('\n').length;
      const ext = path.extname(file);
      const limit = ext === '.c' || ext === '.swift' || ext === '.sh' || ext === '.ps1'
        ? MAX_NATIVE_SINGLEFILE_LOC
        : MAX_TS_SOURCE_LOC;
      if (loc > limit) {
        oversized.push(`${rel}: ${loc} LOC (limit ${limit})`);
      }
    }
    assert.deepEqual(oversized, [], `Oversized monolith source files:\n${oversized.join('\n')}`);
  });

  it('verifies Studio UI & Stage UI browser bundles are IIFEs with zero node:* imports', () => {
    for (const [rel, globalIdent] of [
      ['dist/plugin/dist/studio-ui.js', 'OasisStudio'],
      ['dist/plugin/dist/stage-ui.js', 'AgyOasisStage'],
    ]) {
      const full = path.join(ROOT, rel);
      assert.ok(fs.existsSync(full), `Missing browser bundle: ${rel}`);
      const content = fs.readFileSync(full, 'utf8');
      assert.doesNotMatch(
        content,
        /from\s*["']node:|require\(\s*["']node:/,
        `Browser bundle ${rel} must contain ZERO node:* imports`,
      );
      assert.ok(
        content.includes(globalIdent),
        `Browser bundle ${rel} must expose IIFE global ${globalIdent}`,
      );
    }
  });

  it('verifies scripts/install.{sh,ps1} stage strictly outside ~/.gemini/config/plugins/', () => {
    const sh = fs.readFileSync(path.join(ROOT, 'scripts', 'install.sh'), 'utf8');
    const ps1 = fs.readFileSync(path.join(ROOT, 'scripts', 'install.ps1'), 'utf8');
    assert.ok(sh.includes('${OASIS_HOME}/staging/'), 'install.sh must stage under ${OASIS_HOME}/staging/');
    assert.doesNotMatch(sh, /plugins\/\.agy-oasis-stage/, 'install.sh must NEVER stage inside plugins/');
    assert.match(ps1, /staging/i, 'install.ps1 must stage outside plugins/');
  });

  it('verifies plugin/rules/AGENTS.md stays under 2 KB budget', () => {
    const agentsMd = path.join(ROOT, 'dist', 'plugin', 'rules', 'AGENTS.md');
    const bytes = fs.statSync(agentsMd).size;
    assert.ok(bytes > 0 && bytes <= 2048, `AGENTS.md must be <=2048 bytes (got ${bytes})`);
  });
});
