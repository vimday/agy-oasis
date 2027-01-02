import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { OASIS_PLUGIN_NAME } from '@agy-oasis/protocol';

const NUMERIC_MARKETPLACE_DIR_RE = /^-?\d{6,}$/;

function isDirectoryEntry(parent: string, entry: fs.Dirent): boolean {
  if (entry.isDirectory()) return true;
  if (entry.isSymbolicLink()) {
    try { return fs.statSync(path.join(parent, entry.name)).isDirectory(); } catch { return false; }
  }
  return false;
}

export function isOasisManifestDir(dir: string): boolean {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, 'plugin.json'), 'utf8')) as { name?: unknown };
    return parsed?.name === OASIS_PLUGIN_NAME;
  } catch {
    return false;
  }
}

/**
 * Resolves the active `agy-oasis` plugin installation directory, supporting both
 * standard `~/.gemini/config/plugins/agy-oasis` and Marketplace numeric `<catalog-id>` dirs.
 */
export function resolvePluginDir(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.AGY_OASIS_PLUGIN_DIR?.trim();
  if (explicit) return path.resolve(explicit);
  const pluginRoot = env.PLUGIN_ROOT?.trim();
  if (pluginRoot && isOasisManifestDir(path.resolve(pluginRoot))) return path.resolve(pluginRoot);

  const userHome = path.resolve(env.HOME?.trim() || env.USERPROFILE?.trim() || homedir());
  const pluginsRoot = path.join(userHome, '.gemini', 'config', 'plugins');
  const defaultDir = path.join(pluginsRoot, OASIS_PLUGIN_NAME);
  if (isOasisManifestDir(defaultDir)) return defaultDir;

  try {
    if (fs.existsSync(pluginsRoot)) {
      for (const entry of fs.readdirSync(pluginsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!NUMERIC_MARKETPLACE_DIR_RE.test(entry.name) || !isDirectoryEntry(pluginsRoot, entry)) continue;
        const candidate = path.join(pluginsRoot, entry.name);
        if (isOasisManifestDir(candidate)) return candidate;
      }
    }
  } catch {}
  return defaultDir;
}

/**
 * Returns the Marketplace-managed directory associated with `pluginDir` (either `pluginDir` itself
 * or a sibling numeric `<catalog-id>` Marketplace Oasis install), or `null` for manual installs.
 */
export function findMarketplaceManagedDir(pluginDir: string): string | null {
  const resolved = path.resolve(pluginDir);
  const dirName = path.basename(resolved);
  const parent = path.dirname(resolved);
  if (NUMERIC_MARKETPLACE_DIR_RE.test(dirName) && path.basename(parent).toLowerCase() === 'plugins') {
    return resolved;
  }
  try {
    if (
      fs.existsSync(path.join(resolved, '.marketplace-managed')) ||
      fs.existsSync(path.join(resolved, 'ANTIGRAVITY_SOURCE_METADATA'))
    ) {
      return resolved;
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(resolved, 'plugin.json'), 'utf8')) as { managedBy?: unknown };
    if (manifest?.managedBy === 'marketplace') return resolved;
  } catch {}

  if (dirName === OASIS_PLUGIN_NAME) {
    try {
      if (fs.existsSync(parent)) {
        for (const entry of fs.readdirSync(parent, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          if (!NUMERIC_MARKETPLACE_DIR_RE.test(entry.name) || !isDirectoryEntry(parent, entry)) continue;
          const sibling = path.join(parent, entry.name);
          if (isOasisManifestDir(sibling)) return sibling;
        }
      }
    } catch {}
  }
  return null;
}

/** Clickable Antigravity plugin management link keyed on actual Marketplace/install directory basename. */
export function formatMarketplaceManageHint(pluginDir: string): string {
  const target = findMarketplaceManagedDir(pluginDir) ?? path.resolve(pluginDir);
  const dirName = path.basename(target) || OASIS_PLUGIN_NAME;
  return `[Oasis](customization://${dirName})`;
}

/**
 * Detects Marketplace-managed installations so out-of-band update/rollback never clobbers
 * or creates a duplicate copy alongside an Antigravity Marketplace install.
 */
export function isMarketplaceManagedInstall(pluginDir: string): boolean {
  return findMarketplaceManagedDir(pluginDir) !== null;
}

/** Verifies whether an existing CLI symlink target belongs to an `agy-oasis` installation (including numeric catalog dirs). */
export function isOasisCliLauncherTarget(targetPath: string, pluginDir: string): boolean {
  const norm = (p: string) => {
    const s = path.resolve(p).replaceAll('\\', '/');
    return process.platform === 'win32' ? s.toLowerCase() : s;
  };
  const normTarget = norm(targetPath);
  const normPlugin = norm(pluginDir);
  const cliPath = norm(path.resolve(pluginDir, 'dist', 'agy-oasis.mjs'));
  if (normTarget === cliPath || normTarget.startsWith(`${normPlugin}/`)) return true;
  if (new RegExp(`/${OASIS_PLUGIN_NAME}/dist/agy-oasis\\.mjs$`, process.platform === 'win32' ? 'i' : '').test(normTarget)) return true;
  if (normTarget.endsWith('/dist/agy-oasis.mjs')) {
    const candidatePlugin = path.dirname(path.dirname(path.resolve(targetPath)));
    if (isOasisManifestDir(candidatePlugin)) return true;
  }
  return false;
}

function isNode2214(bin: string): boolean {
  try {
    fs.accessSync(bin, fs.constants.X_OK);
    const [maj = 0, min = 0] = execFileSync(bin, ['-p', 'process.versions.node'], { timeout: 2000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('.').map(Number);
    return maj > 22 || (maj === 22 && min >= 14);
  } catch { return false; }
}

/** Resolves a stable Node >= 22.14 binary, avoiding ephemeral `fnm_multishells` and Electron `Antigravity Helper` paths. */
export function resolveStableNodeRuntime(raw = process.execPath): string {
  if (process.platform === 'win32' || !/(?:fnm_multishells|Antigravity Helper)/i.test(raw)) return raw;
  if (/fnm_multishells/i.test(raw)) { try { const real = fs.realpathSync(raw); if (real && !/fnm_multishells/i.test(real)) return real; } catch {} }
  for (const c of ['/Applications/Antigravity.app/Contents/Resources/app/bin/agy-node', '/Applications/Antigravity.app/Contents/Resources/bin/agy-node', '/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node']) {
    if (isNode2214(c)) return c;
  }
  return raw;
}
