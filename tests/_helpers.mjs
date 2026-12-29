import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT = path.resolve(__dirname, '..');
export const PACKAGES_DIR = path.join(ROOT, 'packages');

const bundleCacheDir = path.join(ROOT, 'node_modules', '.cache', 'oasis-test-bundles');
fs.mkdirSync(bundleCacheDir, { recursive: true });
const loadedModules = new Map();

function computeWorkspaceSourceStamp() {
  const hash = crypto.createHash('sha1');
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) {
        const st = fs.statSync(full);
        hash.update(`${full}:${st.size}:${Math.trunc(st.mtimeMs)}\n`);
      }
    }
  };
  if (fs.existsSync(PACKAGES_DIR)) {
    for (const pkg of fs.readdirSync(PACKAGES_DIR).sort()) {
      walk(path.join(PACKAGES_DIR, pkg, 'src'));
    }
  }
  return hash.digest('hex').slice(0, 16);
}

const WORKSPACE_STAMP = computeWorkspaceSourceStamp();

function createWorkspaceAliasPlugin() {
  const pkgMap = new Map();
  if (fs.existsSync(PACKAGES_DIR)) {
    for (const entry of fs.readdirSync(PACKAGES_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const srcDir = path.join(PACKAGES_DIR, entry.name, 'src');
      const candidates = [
        path.join(srcDir, 'index.ts'),
        path.join(srcDir, 'index.tsx'),
        path.join(srcDir, 'index.mjs'),
        path.join(srcDir, 'index.js'),
      ];
      const found = candidates.find((p) => fs.existsSync(p));
      if (found) {
        pkgMap.set(`@agy-oasis/${entry.name}`, { entry: found, srcDir });
      }
    }
  }

  return {
    name: 'agy-oasis-test-workspace-alias',
    setup(build) {
      build.onResolve({ filter: /^@agy-oasis\/[^/]+$/ }, (args) => {
        const mapped = pkgMap.get(args.path);
        if (mapped) return { path: mapped.entry };
        return undefined;
      });
      build.onResolve({ filter: /^@agy-oasis\/[^/]+\/.+$/ }, (args) => {
        const parts = args.path.split('/');
        const pkgKey = `${parts[0]}/${parts[1]}`;
        const subPath = parts.slice(2).join('/');
        const mapped = pkgMap.get(pkgKey);
        if (!mapped) return undefined;
        const base = path.join(mapped.srcDir, subPath.replace(/\.js$/, ''));
        for (const ext of ['', '.ts', '.tsx', '.mjs', '.js']) {
          const candidate = `${base}${ext}`;
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return { path: candidate };
          }
        }
        return undefined;
      });
    },
  };
}

/**
 * Resolves a package entry or subpath under `packages/<pkg>/src/` and bundles it
 * with esbuild into a temporary ESM module so tests always run against live TS sources.
 */
export async function loadWorkspaceModule(pkgName, subPath = '') {
  const cacheKey = `${pkgName}::${subPath}`;
  if (loadedModules.has(cacheKey)) {
    return loadedModules.get(cacheKey);
  }

  const srcDir = path.join(PACKAGES_DIR, pkgName, 'src');
  let entryPath = null;
  if (!subPath) {
    for (const candidate of ['index.ts', 'index.tsx', 'index.mjs', 'index.js']) {
      const full = path.join(srcDir, candidate);
      if (fs.existsSync(full)) {
        entryPath = full;
        break;
      }
    }
  } else {
    const clean = subPath.replace(/\.js$/, '');
    for (const ext of ['', '.ts', '.tsx', '.mjs', '.js']) {
      const full = path.join(srcDir, `${clean}${ext}`);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        entryPath = full;
        break;
      }
    }
  }

  if (!entryPath) {
    throw new Error(`Workspace module not found: packages/${pkgName}/src/${subPath || 'index.*'}`);
  }

  const hash = crypto.createHash('sha1').update(`${entryPath}::${WORKSPACE_STAMP}`).digest('hex').slice(0, 16);
  const outfile = path.join(bundleCacheDir, `${pkgName}-${hash}.mjs`);

  if (!fs.existsSync(outfile)) {
    const tmpOut = `${outfile}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp.mjs`;
    try {
      await esbuild.build({
        entryPoints: [entryPath],
        outfile: tmpOut,
        bundle: true,
        platform: 'node',
        target: 'node22',
        format: 'esm',
        jsx: 'automatic',
        jsxImportSource: 'preact',
        external: ['node:*'],
        logLevel: 'silent',
        plugins: [createWorkspaceAliasPlugin()],
      });
      try {
        fs.renameSync(tmpOut, outfile);
      } catch {
        if (!fs.existsSync(outfile)) fs.copyFileSync(tmpOut, outfile);
      }
    } finally {
      try { fs.rmSync(tmpOut, { force: true }); } catch {}
    }
  }

  const mod = await import(pathToFileURL(outfile).href);
  loadedModules.set(cacheKey, mod);
  return mod;
}

export function makeTempDir(prefix = 'agy-oasis-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function rmTempDir(dirPath) {
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

/* ---------- Minimal Protobuf Wire Encoder for Independent Synthetic Fixtures ---------- */

export function pbVarint(value) {
  let n = BigInt.asUintN(64, BigInt(value));
  const out = [];
  do {
    let byte = Number(n & 0x7fn);
    n >>= 7n;
    if (n !== 0n) byte |= 0x80;
    out.push(byte);
  } while (n !== 0n);
  return Buffer.from(out);
}

export function pbFieldVarint(fieldNum, value) {
  return Buffer.concat([pbVarint((fieldNum << 3) | 0), pbVarint(value)]);
}

export function pbFieldBytes(fieldNum, bufOrStr) {
  const buf = typeof bufOrStr === 'string' ? Buffer.from(bufOrStr, 'utf8') : Buffer.from(bufOrStr);
  return Buffer.concat([pbVarint((fieldNum << 3) | 2), pbVarint(buf.length), buf]);
}

export function pbMessage(parts) {
  return Buffer.concat(parts);
}
