#!/usr/bin/env node
/**
 * Unified esbuild + native probe + plugin staging pipeline for `agy-oasis`.
 * Zero-external-dep bundles for Node >=22.14.0 / `agy-node` + browser UIs -> `dist/plugin/`.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { browserCatalogs, flushPackCache, packLosslessString } from './browser-catalogs.mjs';
import { buildMcpAppViews, stageMarketplaceCore } from './build-mcp-apps.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 14)) {
  throw new Error(`Oasis requires Node.js >=22.14.0 or a compatible agy-node. Found ${process.version}.`);
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES_DIR = path.join(ROOT, 'packages');
const PLUGIN_SRC_DIR = path.join(ROOT, 'plugin');
const DIST_PLUGIN_DIR = path.join(ROOT, 'dist', 'plugin');
const DIST_MARKETPLACE_CORE_DIR = path.join(ROOT, 'dist', 'marketplace-core');
const DIST_MARKETPLACE_THEMES_DIR = path.join(ROOT, 'dist', 'marketplace-themes');
const DIST_MARKETPLACE_EDITIONS_DIR = path.join(ROOT, 'dist', 'marketplace-themes-editions');
const DIST_CLI_DIR = path.join(ROOT, 'dist', 'cli');

const args = new Set(process.argv.slice(2));
const STRICT = args.has('--strict');
const WITH_NATIVE = args.has('--with-native');
const NATIVE_ONLY = args.has('--native-only');
const WATCH = args.has('--watch');
const ANALYZE = args.has('--analyze');

const ensureDir = (d) => fs.mkdirSync(d, { recursive: true });
const firstExisting = (rels) => rels.map((r) => path.join(ROOT, r)).find((p) => fs.existsSync(p)) ?? null;
const hasCmd = (cmd) => process.platform !== 'win32' && spawnSync('which', [cmd], { stdio: 'ignore' }).status === 0;

function chmodExecSafe(filePath) {
  if (process.platform === 'win32') return;
  try { fs.chmodSync(filePath, 0o755); } catch {}
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db' || entry.name.startsWith('._')) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

function buildNativeTargets() {
  const result = { hookProbe: 'skipped', audioMacos: 'skipped' };
  if (process.platform === 'win32') return result;
  const hookScript = path.join(ROOT, 'native', 'hook-probe', 'build.sh');
  if (fs.existsSync(hookScript) && (hasCmd('cc') || hasCmd('clang') || hasCmd('gcc'))) {
    execFileSync('bash', [hookScript], { cwd: ROOT, stdio: 'inherit' });
    result.hookProbe = 'built';
  }
  const audioScript = path.join(ROOT, 'native', 'audio-macos', 'build.sh');
  if (process.platform === 'darwin' && fs.existsSync(audioScript) && hasCmd('swiftc')) {
    execFileSync('bash', [audioScript], { cwd: ROOT, stdio: 'inherit' });
    result.audioMacos = 'built';
  }
  return result;
}

/** Resolves `@agy-oasis/<pkg>` to TS/TSX source; prefers `src/browser.ts` on browser builds. */
function createWorkspaceAliasPlugin(platform, entryOverrides = {}) {
  const pkgMap = new Map();
  const names = platform === 'browser'
    ? ['browser.ts', 'browser.tsx', 'index.ts', 'index.tsx', 'index.mjs', 'index.js']
    : ['index.ts', 'index.tsx', 'index.mjs', 'index.js'];
  if (fs.existsSync(PACKAGES_DIR)) {
    for (const e of fs.readdirSync(PACKAGES_DIR, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const srcDir = path.join(PACKAGES_DIR, e.name, 'src');
      const pkgName = `@agy-oasis/${e.name}`;
      const entry = entryOverrides[pkgName] ?? names.map((n) => path.join(srcDir, n)).find((p) => fs.existsSync(p));
      if (entry) pkgMap.set(pkgName, { entry, srcDir });
    }
  }
  return {
    name: `agy-oasis-workspace-alias-${platform}`,
    setup(build) {
      build.onResolve({ filter: /^@agy-oasis\/[^/]+$/ }, (a) => {
        const m = pkgMap.get(a.path);
        return m ? { path: m.entry } : undefined;
      });
      build.onResolve({ filter: /^@agy-oasis\/[^/]+\/.+$/ }, (a) => {
        const parts = a.path.split('/');
        const m = pkgMap.get(`${parts[0]}/${parts[1]}`);
        if (!m) return undefined;
        const base = path.join(m.srcDir, parts.slice(2).join('/').replace(/\.js$/, ''));
        for (const ext of ['', '.ts', '.tsx', '.mjs', '.js']) {
          const p = `${base}${ext}`;
          if (fs.existsSync(p) && fs.statSync(p).isFile()) return { path: p };
        }
        return undefined;
      });
    },
  };
}

const NODE_COMMON = {
  charset: 'utf8',
  bundle: true, platform: 'node', target: 'node22', format: 'esm',
  sourcemap: false, minify: false, minifyWhitespace: true, minifySyntax: true, keepNames: true,
  metafile: true, external: ['node:*'], logLevel: 'warning',
};
const BROWSER_COMMON = {
  // Localized Studio assets are served as UTF-8. Avoid doubling the size of CJK text.
  charset: 'utf8',
  bundle: true, platform: 'browser', target: ['chrome126', 'es2023'],
  jsx: 'automatic', jsxImportSource: 'preact', sourcemap: false, minify: true,
  metafile: true, logLevel: 'warning',
};

const BUILD_TARGETS = [
  {
    name: 'sidecar-daemon',
    candidates: ['packages/daemon/src/sidecar-entry.ts', 'packages/daemon/src/sidecar-server.ts', 'packages/daemon/src/index.ts'],
    outfile: path.join(DIST_PLUGIN_DIR, 'sidecars', 'oasis', 'main.mjs'),
    config: NODE_COMMON,
  },
  {
    name: 'mcp-bridge',
    candidates: ['packages/daemon/src/mcp-entry.ts', 'packages/daemon/src/mcp-server.ts'],
    outfile: path.join(DIST_PLUGIN_DIR, 'dist', 'mcp-server.mjs'),
    config: NODE_COMMON,
  },
  {
    name: 'stage-ui',
    candidates: ['packages/stage-ui/src/entry.ts', 'packages/stage-ui/src/entry.tsx', 'packages/stage-ui/src/index.tsx', 'packages/stage-ui/src/index.ts'],
    outfile: path.join(DIST_PLUGIN_DIR, 'dist', 'stage-ui.js'),
    config: { ...BROWSER_COMMON, format: 'iife', globalName: 'AgyOasisStage' },
  },
  {
    name: 'studio-ui',
    candidates: ['packages/studio-ui/src/entry.tsx', 'packages/studio-ui/src/main.tsx', 'packages/studio-ui/src/index.tsx', 'packages/studio-ui/src/index.ts'],
    outfile: path.join(DIST_PLUGIN_DIR, 'dist', 'studio-ui.js'),
    useStudioAlias: true,
    config: { ...BROWSER_COMMON, format: 'iife', globalName: 'OasisStudio' },
  },
  {
    name: 'studio-visualizers',
    candidates: ['packages/sensory-engine/src/register-extra-visualizers.ts'],
    outfile: path.join(DIST_PLUGIN_DIR, 'dist', 'studio-visualizers.js'),
    config: { ...BROWSER_COMMON, format: 'iife' },
  },
  {
    name: 'cli',
    candidates: ['packages/cli/src/entry.ts', 'packages/cli/src/cli.ts', 'packages/cli/src/index.ts'],
    outfile: path.join(DIST_CLI_DIR, 'agy-oasis.mjs'),
    extraCopies: [path.join(DIST_PLUGIN_DIR, 'dist', 'agy-oasis.mjs')],
    executable: true,
    config: { ...NODE_COMMON, banner: { js: '#!/usr/bin/env node' } },
  },
  {
    name: 'ssh-remote-worker',
    candidates: [
      'packages/power-services/src/remote-sync/ssh-worker-entry.ts',
      'packages/power-services/src/remote-sync/ssh-remote-worker.ts',
      'packages/power-services/src/remote-sync/ssh-worker.ts',
    ],
    outfile: path.join(DIST_PLUGIN_DIR, 'dist', 'ssh-remote-worker.mjs'),
    config: NODE_COMMON,
  },
];

function buildProtocolDeclarations() {
  const tsconfig = path.join(PACKAGES_DIR, 'protocol', 'tsconfig.json');
  if (!fs.existsSync(tsconfig)) return;
  const tscJs = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  if (!fs.existsSync(tscJs)) {
    throw new Error(`TypeScript compiler missing at ${tscJs} — run "npm install" first.`);
  }
  execFileSync(process.execPath, [tscJs, '-p', tsconfig], { cwd: ROOT, stdio: 'inherit' });
}

async function stageHookFallback(nodeAlias) {
  const dest = path.join(DIST_PLUGIN_DIR, 'hooks', 'hook-fallback.mjs');
  ensureDir(path.dirname(dest));
  const rawMjs = firstExisting(['packages/cli/src/hook-fallback.mjs']);
  if (rawMjs) {
    fs.copyFileSync(rawMjs, dest);
    chmodExecSafe(dest);
    return { status: 'copied', from: path.relative(ROOT, rawMjs) };
  }
  const tsEntry = firstExisting(['packages/cli/src/hook-fallback.ts']);
  if (tsEntry) {
    await esbuild.build({ ...NODE_COMMON, entryPoints: [tsEntry], outfile: dest, plugins: [nodeAlias] });
    chmodExecSafe(dest);
    return { status: 'bundled', from: path.relative(ROOT, tsEntry) };
  }
  return { status: 'missing', from: null };
}

const installFiles = ['install.sh', 'uninstall.sh', 'install.ps1', 'uninstall.ps1', 'plugin-transaction.mjs'];
function stageInstallScripts() {
  const dest = path.join(DIST_PLUGIN_DIR, 'scripts');
  ensureDir(dest);
  const copied = [];
  for (const name of installFiles) {
    const src = path.join(ROOT, 'scripts', name);
    if (!fs.existsSync(src)) continue;
    const out = path.join(dest, name);
    fs.copyFileSync(src, out);
    if (name.endsWith('.sh')) chmodExecSafe(out);
    copied.push(name);
  }
  return copied;
}

function stageNativeBinaries() {
  const copied = [];
  const binDir = path.join(DIST_PLUGIN_DIR, 'bin');
  const artifacts = [
    ['native/hook-probe/dist/agy-oasis-hook', 'agy-oasis-hook'],
    ['native/hook-probe/dist/agy-oasis-hook.exe', 'agy-oasis-hook.exe'],
    ['native/audio-macos/dist/OasisAudioCompanion', 'OasisAudioCompanion'],
  ];
  for (const [relSrc, name] of artifacts) {
    const src = path.join(ROOT, relSrc);
    if (!fs.existsSync(src)) continue;
    ensureDir(binDir);
    const dest = path.join(binDir, name);
    fs.copyFileSync(src, dest);
    chmodExecSafe(dest);
    copied.push(name);
  }
  return copied;
}

async function stageNativeThemes(nodeAlias) {
  const entry = path.join(PACKAGES_DIR, 'theme-engine', 'src', 'native-theme-plugin.ts');
  if (!fs.existsSync(entry)) return { count: 0, marketplaceCount: 0, editionsCount: 0, marketplaceDir: null, editionsDir: null };
  const built = await esbuild.build({
    ...NODE_COMMON,
    entryPoints: [entry],
    write: false,
    metafile: false,
    plugins: [nodeAlias],
  });
  const code = built.outputFiles[0]?.text;
  if (!code) throw new Error('Failed to bundle native-theme-plugin.ts');
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
  const pluginThemes = mod.writeNativeThemesDir(path.join(DIST_PLUGIN_DIR, 'themes'));

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const logoSrc = path.join(PLUGIN_SRC_DIR, 'assets', 'logo.svg');
  const stagePack = (outDir, name, displayName, description, entries, readmeLines, suggestedPrompts) => {
    fs.rmSync(outDir, { recursive: true, force: true });
    ensureDir(outDir);
    if (fs.existsSync(logoSrc)) {
      ensureDir(path.join(outDir, 'assets'));
      fs.copyFileSync(logoSrc, path.join(outDir, 'assets', 'logo.svg'));
    }
    const manifest = {
      name, displayName, version: pkg.version, description,
      author: pkg.author, homepage: pkg.homepage, repository: pkg.repository, logo: 'assets/logo.svg',
      ...(Array.isArray(suggestedPrompts) && suggestedPrompts.length ? { suggestedPrompts } : {}),
    };
    fs.writeFileSync(path.join(outDir, 'plugin.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    const written = mod.writeNativeThemePack(path.join(outDir, 'themes'), entries);
    fs.writeFileSync(path.join(outDir, 'README.md'), readmeLines.join('\n') + '\n', 'utf8');
    return written;
  };

  // Emit primary (32 themes) + editions (24 themes) standalone zero-CDP Marketplace packs = 56 themes (100% of 42 families).
  const primaryPack = stagePack(
    DIST_MARKETPLACE_THEMES_DIR,
    'agy-oasis-themes',
    'Oasis Themes',
    '32 curated OKLCH dark & light UI themes for Antigravity — 14 dual-polarity flagships (Oasis Prism, Celadon, Aperture, Atelier, Flexoki, Nocturne, Kanagawa & more) plus Onyx, Washi, Travertine & Verdigris.',
    mod.MARKETPLACE_PRIMARY_ENTRIES,
    [
      '# Oasis Themes for Antigravity',
      '',
      'Zero-code, pure native Antigravity UI Theme Plugin featuring **32 OKLCH-calibrated Dark & Light themes** (14 adaptive dual-polarity flagships + 4 signature editions):',
      '',
      '- **Signature Collection:** Oasis Prism, Celadon, Aperture, Velvet, Onyx, Washi, Travertine, Verdigris',
      '- **Editorial & Architectural Flagships:** Oasis Atelier, Flexoki, Nocturne, Kanagawa, Monolith, Kanso, Rams, Ocean, Folio, Inkslate',
      '',
      'Pair with **Oasis Themes — Editions** (`agy-oasis-themes-editions`, 24 themes) for all **56 native themes** across every Oasis family.',
      'Open **Settings > Appearance > Preset** (or the **Themes** tab on this plugin card) and click **Apply** on any theme.',
    ],
    [
      'Switch Antigravity to the Oasis Prism dark theme',
      'Compare Oasis Celadon, Atelier, and Flexoki light themes',
      'Recommend a low-fatigue dark theme for long coding sessions',
    ],
  );
  const editionsPack = stagePack(
    DIST_MARKETPLACE_EDITIONS_DIR,
    'agy-oasis-themes-editions',
    'Oasis Themes — Editions',
    '24 additional OKLCH editorial light, flat dark & classic dark UI themes for Antigravity — completing 100% native parity (56 total) across all 42 Oasis theme families.',
    mod.MARKETPLACE_EDITIONS_ENTRIES,
    [
      '# Oasis Themes — Editions for Antigravity',
      '',
      'Companion zero-CDP native Theme Plugin adding the remaining **24 OKLCH single-polarity Oasis themes** (7 Light Editorial + 3 Flat Dark + 14 Classic Dark):',
      '',
      '- **Light Editorial (7):** Mist, Alabaster, Catppuccin Latte, Solarized Light, Sakura, Porcelain, Matcha',
      '- **Flat Dark (3):** Palenight, Oceanic, Darker',
      '- **Classic Dark (14):** Moss, Obsidian, Vesper, Spacewalk, Cyberpunk, Dracula, Tokyo Night, Nord, Catppuccin, Gruvbox, Rosé Pine, Carbon, Bordeaux, Titanium',
      '',
      'Open **Settings > Appearance > Preset** (or the **Themes** tab on this plugin card) and click **Apply** on any theme.',
    ],
    [
      'Apply Oasis Matcha or Alabaster for bright daylight reading',
      'Compare Oasis Vesper, Obsidian, and Tokyo Night dark themes',
      'Recommend a classic high-contrast dark theme from Editions',
    ],
  );
  return {
    count: pluginThemes.count,
    marketplaceCount: primaryPack.count,
    editionsCount: editionsPack.count,
    marketplaceDir: path.relative(ROOT, DIST_MARKETPLACE_THEMES_DIR),
    editionsDir: path.relative(ROOT, DIST_MARKETPLACE_EDITIONS_DIR),
  };
}

/** Minifies static (no `${`) CSS and GLSL shader template literals across browser UI modules. */
export function createStaticCssMinifyPlugin() {
  const STATIC_CSS_TPL_RE = /((?:export\s+)?const\s+[A-Z0-9_]*(?:CSS|STYLES?)\b\s*=\s*)`([^`\\]*)`/g;
  const STATIC_GLSL_TPL_RE = /((?:export\s+)?const\s+[A-Z0-9_]*FRAG_SRC\s*=\s*)`([^`\\$]*)`/g;
  return {
    name: 'agy-oasis-minify-static-css',
    setup(build) {
      build.onLoad({ filter: /[\\/]packages[\\/](?:studio-ui|stage-ui|sensory-engine|theme-engine)[\\/]src[\\/].*\.(?:ts|tsx)$/ }, async (a) => {
        const src = fs.readFileSync(a.path, 'utf8');
        if (!src.includes('`')) return undefined;
        let changed = false;
        let usedUnpack = false;
        let out = '';
        let lastIndex = 0;
        for (const m of src.matchAll(STATIC_CSS_TPL_RE)) {
          if (m[2].includes('${')) {
            // Safe two-tier minifier for interpolated CSS templates: mask balanced ${...}, run esbuild CSS minify, fallback on masked only.
            let body = m[2];
            const exprs = [];
            let masked = '', safeInterp = true;
            for (let i = 0; i < body.length; i++) {
              if (body[i] === '$' && body[i + 1] === '{') {
                let depth = 1, j = i + 2;
                while (j < body.length && depth > 0) {
                  const ch = body[j];
                  if (ch === "'" || ch === '"' || ch === '/' || ch === '\\') { safeInterp = false; break; }
                  if (ch === '{') depth++;
                  else if (ch === '}') depth--;
                  j++;
                }
                if (!safeInterp || depth !== 0) { safeInterp = false; break; }
                const idx = exprs.length;
                exprs.push(body.slice(i, j));
                masked += `__OASIS_E${idx}__`;
                i = j - 1;
              } else {
                masked += body[i];
              }
            }
            if (!safeInterp) continue;
            let compacted = null;
            try {
              const { code } = await esbuild.transform(masked, { loader: 'css', minify: true, target: ['chrome126'] });
              const trimmed = code.trim();
              if (!trimmed.includes('`') && !trimmed.includes('\\')) compacted = trimmed;
            } catch {}
            if (!compacted) {
              compacted = masked
                .replace(/\/\*[\s\S]*?\*\//g, '')
                .replace(/[ \t]*\r?\n[ \t]*/g, ' ')
                .replace(/\s*([{}:;,])\s*/g, '$1')
                .replace(/;}/g, '}')
                .replace(/:\s*/g, ':')
                .trim();
              compacted = compacted.replace(/(\b(?:and|or|not))\(/g, '$1 (').replace(/\)(\b(?:and|or)\b)/g, ') $1');
            }
            // Verify every placeholder survived exactly once before restoring/packing.
            let tokensOk = true;
            for (let k = 0; k < exprs.length; k++) {
              const tok = `__OASIS_E${k}__`;
              const first = compacted.indexOf(tok);
              if (first < 0 || compacted.indexOf(tok, first + 1) >= 0) { tokensOk = false; break; }
            }
            if (!tokensOk) continue;
            const restored = exprs.reduce((acc, ex, k) => acc.replace(`__OASIS_E${k}__`, () => ex), compacted);
            if (restored.length < m[2].length || restored.length >= 1200) {
              const parts = [];
              let packedAny = false;
              const emitStatic = (chunk) => {
                if (!chunk) return;
                if (chunk.length >= 400) {
                  const packed = packLosslessString(chunk, { maxEntries: 220, maxLen: 26, minCount: 2, minGain: 6, splitSep: '' });
                  if (packed.dict && Buffer.byteLength(packed.data, 'utf8') + Buffer.byteLength(packed.dict, 'utf8') + 32 < Buffer.byteLength(chunk, 'utf8')) {
                    parts.push(`/* @__PURE__ */ __oasisCssU(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)})`);
                    usedUnpack = true; packedAny = true;
                    return;
                  }
                }
                parts.push(JSON.stringify(chunk));
              };
              const chunks = compacted.split(/__OASIS_E(\d+)__/);
              for (let c = 0; c < chunks.length; c++) {
                if (c % 2 === 0) emitStatic(chunks[c]);
                else parts.push(`(${exprs[Number(chunks[c])].slice(2, -1)})`);
              }
              if (packedAny && parts.length > 0 && parts[0].startsWith('(')) parts.unshift('""');
              const replacement = packedAny ? parts.join('+') : '`' + restored + '`';
              out += src.slice(lastIndex, m.index) + m[1] + replacement;
              lastIndex = m.index + m[0].length;
              changed = true;
            }
            continue;
          }
          const { code } = await esbuild.transform(m[2], { loader: 'css', minify: true, target: ['chrome126'] });
          const minCss = code.trim();
          let expr = JSON.stringify(minCss);
          if (minCss.length >= 400) {
            const packed = packLosslessString(minCss, { maxEntries: 220, maxLen: 26, minCount: 2, minGain: 6, splitSep: '' });
            if (packed.dict && Buffer.byteLength(packed.data, 'utf8') + Buffer.byteLength(packed.dict, 'utf8') + 32 < Buffer.byteLength(minCss, 'utf8')) {
              expr = `/* @__PURE__ */ __oasisCssU(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)})`;
              usedUnpack = true;
            }
          }
          out += src.slice(lastIndex, m.index) + m[1] + expr;
          lastIndex = m.index + m[0].length;
          changed = true;
        }
        let nextSrc = changed ? out + src.slice(lastIndex) : src;
        if (STATIC_GLSL_TPL_RE.test(nextSrc)) {
          STATIC_GLSL_TPL_RE.lastIndex = 0;
          let gOut = '';
          let gLast = 0;
          for (const m of nextSrc.matchAll(STATIC_GLSL_TPL_RE)) {
            const compacted = m[2]
              .split(/\r?\n/)
              .map((line) => line.replace(/\/\/.*$/, '').trim())
              .filter(Boolean)
              .join('\n')
              .replace(/\s*([=,;{}()])\s*/g, '$1')
              .replace(/\n+/g, ' ');
            let gExpr = JSON.stringify(compacted);
            if (compacted.length >= 400) {
              const packed = packLosslessString(compacted, { maxEntries: 220, maxLen: 26, minCount: 2, minGain: 6, splitSep: '' });
              if (packed.dict && Buffer.byteLength(packed.data, 'utf8') + Buffer.byteLength(packed.dict, 'utf8') + 32 < Buffer.byteLength(compacted, 'utf8')) {
                gExpr = `/* @__PURE__ */ __oasisCssU(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)})`;
                usedUnpack = true;
              }
            }
            gOut += nextSrc.slice(gLast, m.index) + m[1] + gExpr;
            gLast = m.index + m[0].length;
            changed = true;
          }
          nextSrc = gOut + nextSrc.slice(gLast);
        }
        if (usedUnpack) nextSrc = `import { __u as __oasisCssU } from 'oasis:unpack';\n${nextSrc}`;
        if (!changed) return undefined;
        return { contents: nextSrc, loader: a.path.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
      });
    },
  };
}

function assertBrowserPurity(filePath, targetName, metafile) {
  const text = fs.readFileSync(filePath, 'utf8');
  if (/\bfrom\s*["']node:|\brequire\s*\(\s*["']node:/.test(text)) {
    throw new Error(`Browser bundle ${targetName} leaked a node:* import`);
  }
  if (!metafile) {
    throw new Error(`Browser bundle ${targetName} is missing esbuild metafile for purity check`);
  }
  const violations = new Set();
  const checkPath = (rawPath) => {
    const p = String(rawPath || '').replaceAll('\\', '/');
    if (/(?:^|\/)node_modules\/zod(?:\/|$)/.test(p) || p === 'zod' || p.startsWith('zod/')) {
      violations.add(`zod (${p})`);
    }
    if (/(?:^|\/)packages\/protocol\/src\/paths\.ts$/.test(p)) {
      violations.add(`protocol/paths.ts (${p})`);
    }
    if (p.startsWith('node:')) {
      violations.add(`node builtin (${p})`);
    }
  };
  for (const [inputPath, meta] of Object.entries(metafile.inputs ?? {})) {
    checkPath(inputPath);
    for (const imp of meta.imports ?? []) checkPath(imp.path);
  }
  if (violations.size > 0) {
    throw new Error(`Browser bundle ${targetName} purity check failed: ${[...violations].join(', ')}`);
  }
}

async function buildTarget(target, nodeAlias, browserAlias, studioAlias, translations, cssMinify) {
  const entry = firstExisting(target.candidates);
  if (!entry) return { status: 'missing', name: target.name };
  ensureDir(path.dirname(target.outfile));
  const aliasPlugin = target.config.platform === 'browser' ? (target.useStudioAlias ? studioAlias : browserAlias) : nodeAlias;
  const plugins = target.config.platform === 'browser' ? [aliasPlugin, translations, cssMinify] : [aliasPlugin];
  const result = await esbuild.build({
    ...target.config,
    entryPoints: [entry],
    outfile: target.outfile,
    plugins,
  });
  if (target.config.platform === 'browser') assertBrowserPurity(target.outfile, target.name, result.metafile);
  if (target.executable) chmodExecSafe(target.outfile);
  for (const extra of target.extraCopies ?? []) {
    ensureDir(path.dirname(extra));
    fs.copyFileSync(target.outfile, extra);
    if (target.executable) chmodExecSafe(extra);
  }
  const bytes = fs.statSync(target.outfile).size;
  const kb = Number((bytes / 1024).toFixed(1));
  return {
    status: 'built',
    info: { name: target.name, out: path.relative(ROOT, target.outfile), bytes, kb },
    metafile: result.metafile,
  };
}

async function runBuild({ isWatch = false } = {}) {
  const startedAt = Date.now();
  if (NATIVE_ONLY) {
    const native = buildNativeTargets();
    console.log(JSON.stringify({ ok: true, elapsedMs: Date.now() - startedAt, native }, null, 2));
    return;
  }

  const native = WITH_NATIVE ? buildNativeTargets() : undefined;
  if (!WATCH && !isWatch) {
    fs.rmSync(DIST_PLUGIN_DIR, { recursive: true, force: true });
  }
  ensureDir(DIST_PLUGIN_DIR);
  ensureDir(DIST_CLI_DIR);

  buildProtocolDeclarations();
  copyDirRecursive(PLUGIN_SRC_DIR, DIST_PLUGIN_DIR);

  const nodeAlias = createWorkspaceAliasPlugin('node');
  const browserAlias = createWorkspaceAliasPlugin('browser');
  const studioAlias = createWorkspaceAliasPlugin('browser', {
    '@agy-oasis/sensory-engine': path.join(PACKAGES_DIR, 'sensory-engine', 'src', 'studio-entry.ts'),
  });
  const translations = await browserCatalogs();
  const cssMinify = createStaticCssMinifyPlugin();

  const results = await Promise.all(
    BUILD_TARGETS.map((target) => buildTarget(target, nodeAlias, browserAlias, studioAlias, translations, cssMinify)),
  );
  flushPackCache();
  const built = [];
  const missing = [];
  const metafiles = [];
  for (const res of results) {
    if (res.status === 'missing') {
      missing.push(res.name);
    } else {
      built.push(res.info);
      if (res.metafile) metafiles.push({ name: res.info.name, metafile: res.metafile });
    }
  }

  const hookFallback = await stageHookFallback(nodeAlias);
  const installScripts = stageInstallScripts();
  const nativeBins = stageNativeBinaries();
  const nativeThemes = await stageNativeThemes(nodeAlias);
  const mcpApps = await buildMcpAppViews({ root: ROOT, distPluginDir: DIST_PLUGIN_DIR, browserAlias });
  const marketplaceCore = stageMarketplaceCore({
    root: ROOT,
    pluginSrcDir: PLUGIN_SRC_DIR,
    distPluginDir: DIST_PLUGIN_DIR,
    outDir: DIST_MARKETPLACE_CORE_DIR,
  });
  const strictFailures = [];
  if (STRICT) {
    for (const file of installFiles) if (!installScripts.includes(file)) strictFailures.push('Missing scripts/' + file);
    if (missing.length > 0) strictFailures.push(`missing targets: ${missing.join(', ')}`);
    if (hookFallback.status === 'missing') strictFailures.push('hooks/hook-fallback.mjs missing');
    if (mcpApps.length !== 3) strictFailures.push(`expected 3 MCP App HTML views, got ${mcpApps.length}`);
    if (nativeThemes.count < 28) strictFailures.push(`expected >=28 native themes, got ${nativeThemes.count}`);
    if ((nativeThemes.marketplaceCount ?? 0) !== 32 || (nativeThemes.editionsCount ?? 0) !== 24) {
      strictFailures.push(`expected 32+24 marketplace native themes, got ${nativeThemes.marketplaceCount}+${nativeThemes.editionsCount}`);
    }
  }

  console.log(JSON.stringify({
    ok: strictFailures.length === 0,
    elapsedMs: Date.now() - startedAt,
    ...(native ? { native } : {}),
    built,
    mcpApps,
    missing,
    hookFallback,
    installScripts,
    nativeBins,
    nativeThemes,
    marketplaceCore,
    pluginDist: path.relative(ROOT, DIST_PLUGIN_DIR),
  }, null, 2));

  if (ANALYZE) {
    for (const item of metafiles) {
      const report = await esbuild.analyzeMetafile(item.metafile, { verbose: false });
      console.error(`\n=== Bundle Analysis: ${item.name} ===${report}`);
    }
  }

  if (strictFailures.length > 0) {
    console.error(`Strict build failed: ${strictFailures.join('; ')}`);
    process.exit(1);
  }
}

function startWatchLoop() {
  let timer = null;
  let running = false;
  let dirty = false;
  const trigger = () => {
    if (running) { dirty = true; return; }
    running = true;
    runBuild({ isWatch: true })
      .catch((err) => console.error('[watch] build failed:', err))
      .finally(() => { running = false; if (dirty) { dirty = false; trigger(); } });
  };
  for (const dir of [PACKAGES_DIR, PLUGIN_SRC_DIR]) {
    if (!fs.existsSync(dir)) continue;
    fs.watch(dir, { recursive: true }, (_e, file) => {
      if (
        !file ||
        file.endsWith('.tsbuildinfo') ||
        file.includes(`${path.sep}dist${path.sep}`) ||
        file.startsWith('dist/') ||
        file.startsWith('dist\\')
      ) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(trigger, 150);
    });
  }
  console.log('[watch] Watching packages/ and plugin/ for changes...');
}

const isMainEntry = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
  }
})();
if (isMainEntry) {
  runBuild()
    .then(() => { if (WATCH) startWatchLoop(); })
    .catch((err) => { console.error(err); process.exit(1); });
}
