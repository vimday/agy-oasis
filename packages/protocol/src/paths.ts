import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {
  OASIS_NAMED_PIPE_PREFIX,
  OASIS_PLUGIN_NAME,
  type OasisPathEnv,
  type OasisPaths,
} from './path-guards.js';

export * from './path-guards.js';

/** Canonicalizes an Oasis home path identically to native C11 `hook-transport.c` for pipe scoping. */
export function canonicalizeWindowsHomeForPipe(oasisHome: string): string {
  let s = oasisHome.trim().replaceAll('/', '\\');
  while (s.length > 1 && s.endsWith('\\') && !(s.length === 3 && s[1] === ':')) {
    s = s.slice(0, -1);
  }
  return s.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** Deterministic per-user / per-home Windows Named Pipe prefix (`\\.\pipe\agy-oasis-hooks-<16hex>`). */
export function computeScopedNamedPipePath(oasisHome: string): string {
  const hash = createHash('sha256')
    .update(canonicalizeWindowsHomeForPipe(oasisHome), 'utf8')
    .digest('hex')
    .slice(0, 16);
  return `${OASIS_NAMED_PIPE_PREFIX}${hash}`;
}

export function resolveUserHome(env: OasisPathEnv = process.env): string {
  const fromEnv = env.HOME?.trim() || env.USERPROFILE?.trim();
  if (fromEnv) {
    return path.resolve(fromEnv);
  }
  return os.homedir();
}

/**
 * Canonical shared Oasis home directory (`~/.gemini/oasis` by default).
 * Shared seamlessly between Antigravity Desktop App and `agy` CLI.
 * Never touches `~/.gemini/config/config.json`.
 */
export function getOasisHome(env: OasisPathEnv = process.env): string {
  if (env.AGY_OASIS_HOME && env.AGY_OASIS_HOME.trim().length > 0) {
    return path.resolve(env.AGY_OASIS_HOME);
  }
  return path.join(resolveUserHome(env), '.gemini', 'oasis');
}

export function getAntigravityAppDir(env: OasisPathEnv = process.env): string {
  if (env.AGY_APP_HOME && env.AGY_APP_HOME.trim().length > 0) {
    return path.resolve(env.AGY_APP_HOME);
  }
  return path.join(resolveUserHome(env), '.gemini', 'antigravity');
}

export function getAntigravityCliDir(env: OasisPathEnv = process.env): string {
  if (env.AGY_CLI_HOME && env.AGY_CLI_HOME.trim().length > 0) {
    return path.resolve(env.AGY_CLI_HOME);
  }
  return path.join(resolveUserHome(env), '.gemini', 'antigravity-cli');
}

/**
 * Product-local `$PLUGIN_DATA` directory (holds product-scoped `server_info.json`).
 */
export function getPluginDataDir(
  product: 'app' | 'cli' = 'app',
  env: OasisPathEnv = process.env,
): string {
  if (env.PLUGIN_DATA && env.PLUGIN_DATA.trim().length > 0) {
    return path.resolve(env.PLUGIN_DATA);
  }
  const base =
    product === 'cli' ? getAntigravityCliDir(env) : getAntigravityAppDir(env);
  return path.join(base, 'plugin_data', OASIS_PLUGIN_NAME);
}

export function getOasisPaths(
  env: OasisPathEnv = process.env,
  product: 'app' | 'cli' = 'app',
): OasisPaths {
  const oasisHome = getOasisHome(env);
  const packsDir = path.join(oasisHome, 'packs');
  const pluginDataDir = getPluginDataDir(product, env);
  return {
    oasisHome,
    dbPath: path.join(oasisHome, 'oasis.db'),
    configPath: path.join(oasisHome, 'config.json'),
    spoolPath: path.join(oasisHome, 'spool.jsonl'),
    hooksSockPath: path.join(oasisHome, 'hooks.sock'),
    namedPipePath: computeScopedNamedPipePath(oasisHome),
    pipeEndpointPath: path.join(oasisHome, 'pipe.name'),
    packsDir,
    entityPacksDir: path.join(packsDir, 'entities'),
    soundPacksDir: path.join(packsDir, 'sounds'),
    themePacksDir: path.join(packsDir, 'themes'),
    scenePacksDir: path.join(packsDir, 'scenes'),
    rulesPacksDir: path.join(packsDir, 'rules'),
    customI18nPath: path.join(oasisHome, 'custom-i18n.json'),
    logsDir: path.join(oasisHome, 'logs'),
    backupsDir: path.join(oasisHome, 'backups'),
    appDataDir: getAntigravityAppDir(env),
    cliDataDir: getAntigravityCliDir(env),
    pluginDataDir,
    serverInfoPath: path.join(pluginDataDir, 'server_info.json'),
  };
}
