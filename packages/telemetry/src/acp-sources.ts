import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, posix, resolve, win32 } from 'node:path';
import type { DataSourceKind, OasisPathEnv } from '@agy-oasis/protocol';
import { getAntigravityAppDir, getAntigravityCliDir, resolveUserHome } from '@agy-oasis/protocol';

export * from './request-events.js';

const MAX_EXTRA_ACP_DIRS = 16;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const WIN_DEV_NS_RE = /^[\\/]{2}[.?](?:[\\/]|$)/;
const WIN_ABS_PATH_RE = /^(?:[a-zA-Z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/;

export interface PathIdentity {
  canonPath: string;
  devIno: string;
  isFile: boolean;
  isDirectory: boolean;
}

export function usageDirKey(dataDir: string, platform: NodeJS.Platform = process.platform): string {
  const clean = typeof dataDir === 'string' ? dataDir : '';
  return platform === 'win32' ? clean.toLowerCase() : clean;
}

export function canonicalPathIdentity(targetPath: string): PathIdentity {
  let canonPath = '';
  try {
    const resolvedReal =
      typeof realpathSync.native === 'function' ? realpathSync.native(targetPath) : realpathSync(targetPath);
    canonPath = usageDirKey(resolvedReal);
  } catch {
    canonPath = usageDirKey(resolve(targetPath));
  }
  let devIno = '';
  let isFile = false;
  let isDirectory = false;
  try {
    const st = statSync(targetPath, { bigint: true });
    isFile = st.isFile();
    isDirectory = st.isDirectory();
    if (st.ino !== 0n) devIno = `${st.dev}:${st.ino}`;
  } catch { /* fallback to canonical string */ }
  return { canonPath, devIno, isFile, isDirectory };
}

function expandTilde(rawPath: string, home = homedir()): string {
  if (!rawPath) return '';
  if (rawPath === '~') return home;
  if (rawPath.startsWith('~/') || rawPath.startsWith('~\\')) return join(home, rawPath.slice(2));
  return rawPath;
}

function stableAcpId(canonPath: string): string {
  return `acp-${createHash('sha256').update(canonPath).digest('hex').slice(0, 12)}`;
}

export function classifyAcpClient(dataDir: string): { source: DataSourceKind; label: string } {
  const raw = String(dataDir || '').trim();
  if (!raw) return { source: 'acp', label: 'Antigravity ACP' };
  const parts = raw.split(/[\\/]+/).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const lower = parts[i].toLowerCase();
    if (lower === '.t3' || lower === 't3code' || lower === '.t3code') return { source: 't3', label: 'T3 Code' };
    if (lower === 'orca' || lower === '.orca') return { source: 'orca', label: 'Orca' };
  }
  return { source: 'acp', label: basename(raw) || 'Antigravity ACP' };
}

export interface DiscoveredUsageSource {
  id: string;
  source: DataSourceKind;
  label: string;
  dataDir: string;
  canonPath: string;
  devIno: string;
  readOnly: boolean;
}

export interface DiscoverSourcesOptions {
  appDataDir?: string;
  cliDataDir?: string;
  includeCli?: boolean;
  includeT3?: boolean;
  includeOrca?: boolean;
  includeAcp?: boolean;
  extraAcpDirs?: readonly string[];
  scanProcesses?: boolean;
  platform?: NodeJS.Platform;
  home?: string;
  env?: OasisPathEnv & NodeJS.ProcessEnv;
}

const hasConversationsDir = (dir: string): boolean => canonicalPathIdentity(join(dir, 'conversations')).isDirectory;

function discoverT3Dirs(appDataDir: string, home: string, env: NodeJS.ProcessEnv): string[] {
  const t3Home = env.T3CODE_HOME?.trim() || join(home, '.t3');
  const profilesDir = join(resolve(expandTilde(t3Home, home)), 'userdata', 'providers', 'antigravity');
  const out: string[] = [];
  try {
    for (const entry of readdirSync(profilesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const acpDir = resolve(join(profilesDir, entry.name, 'antigravity-acp'));
      if (acpDir !== appDataDir && hasConversationsDir(acpDir)) out.push(acpDir);
    }
  } catch { /* T3 absent */ }
  return out;
}

function discoverOrcaDirs(home: string, platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string[] {
  const candidates: string[] = [];
  const explicit = env.ORCA_ANTIGRAVITY_DATA_DIR?.trim();
  if (explicit) {
    candidates.push(resolve(expandTilde(explicit, home)));
  } else {
    const base =
      platform === 'win32'
        ? env.APPDATA || join(home, 'AppData', 'Roaming')
        : platform === 'darwin'
          ? join(home, 'Library', 'Application Support')
          : env.XDG_CONFIG_HOME || join(home, '.config');
    const orcaBase = join(base, 'orca');
    candidates.push(resolve(join(orcaBase, 'antigravity-chat', 'antigravity-acp')));
    const sessionsRoot = resolve(join(orcaBase, 'agy-sessions'));
    try {
      if (lstatSync(sessionsRoot).isDirectory()) {
        for (const entry of readdirSync(sessionsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          if (entry.isDirectory() && /^[a-f0-9]{32}$/i.test(entry.name)) candidates.push(join(sessionsRoot, entry.name));
        }
      }
    } catch { /* Orca sessions absent */ }
  }
  return candidates.filter(hasConversationsDir);
}

export function scanRunningAcpDirs(platform: NodeJS.Platform = process.platform, home = homedir()): string[] {
  const dirs: string[] = [];
  try {
    const raw =
      platform === 'win32'
        ? ''
        : execFileSync('/bin/ps', ['-axww', '-o', 'args='], { encoding: 'utf8', timeout: 2500, maxBuffer: 2 * 1024 * 1024 });
    const pathMod = platform === 'win32' ? win32 : posix;
    for (const line of raw.split(/\r?\n/)) {
      if (!/(?:agy|antigravity|language_server)/i.test(line) || !/--app[-_]data[-_]dir/i.test(line)) continue;
      const m = line.match(/--app[-_]data[-_]dir(?:=|\s+)(?:"([^"]+)"|'([^']+)'|(\S+))/i);
      const rawDir = (m?.[1] || m?.[2] || m?.[3] || '').trim();
      if (!rawDir || CONTROL_CHARS_RE.test(rawDir) || WIN_DEV_NS_RE.test(rawDir)) continue;
      const expanded = expandTilde(rawDir, home);
      const abs = platform === 'win32' ? WIN_ABS_PATH_RE.test(expanded) : posix.isAbsolute(expanded);
      if (!abs) continue;
      const resolved = pathMod.resolve(expanded);
      if (hasConversationsDir(resolved)) dirs.push(resolved);
    }
  } catch { /* process scan unavailable */ }
  return dirs;
}

/**
 * Discovers Antigravity Desktop App, `agy` CLI, T3, Orca, and custom `extraAcpDirs` sources,
 * deduplicated strictly by `realpath` + `dev:ino`.
 */
export function discoverAllUsageSources(options: DiscoverSourcesOptions = {}): DiscoveredUsageSource[] {
  const env = (options.env ?? process.env) as OasisPathEnv & NodeJS.ProcessEnv;
  const platform = options.platform ?? process.platform;
  const home = options.home ?? resolveUserHome(env);
  const appDir = resolve(options.appDataDir ?? getAntigravityAppDir(env));
  const cliDir = resolve(options.cliDataDir ?? getAntigravityCliDir(env));

  const includeCli = options.includeCli !== false;
  const includeAcp = options.includeAcp !== false;
  const includeT3 = options.includeT3 ?? includeAcp;
  const includeOrca = options.includeOrca ?? includeAcp;

  const seenCanon = new Set<string>();
  const seenDevIno = new Set<string>();
  const sources: DiscoveredUsageSource[] = [];

  const register = (dataDir: string, source: DataSourceKind, label: string, id: string, readOnly: boolean): void => {
    const ident = canonicalPathIdentity(dataDir);
    if (!ident.isDirectory) return;
    if (seenCanon.has(ident.canonPath) || (ident.devIno && seenDevIno.has(ident.devIno))) return;
    seenCanon.add(ident.canonPath);
    if (ident.devIno) seenDevIno.add(ident.devIno);
    sources.push({ id, source, label, dataDir: resolve(dataDir), canonPath: ident.canonPath, devIno: ident.devIno, readOnly });
  };

  register(appDir, 'app', 'Antigravity App', 'app', true);
  if (includeCli) register(cliDir, 'cli', 'agy CLI', 'cli', true);
  if (includeT3) {
    for (const dir of discoverT3Dirs(appDir, home, env)) register(dir, 't3', 'T3 Code', stableAcpId(canonicalPathIdentity(dir).canonPath), true);
  }
  if (includeOrca) {
    for (const dir of discoverOrcaDirs(home, platform, env)) register(dir, 'orca', 'Orca', stableAcpId(canonicalPathIdentity(dir).canonPath), true);
  }
  if (options.scanProcesses) {
    for (const dir of scanRunningAcpDirs(platform, home)) {
      const cls = classifyAcpClient(dir);
      register(dir, cls.source, cls.label, stableAcpId(canonicalPathIdentity(dir).canonPath), true);
    }
  }
  if (Array.isArray(options.extraAcpDirs)) {
    for (const rawDir of options.extraAcpDirs.slice(0, MAX_EXTRA_ACP_DIRS)) {
      const trimmed = String(rawDir || '').trim();
      if (!trimmed || trimmed.length > 512 || CONTROL_CHARS_RE.test(trimmed) || WIN_DEV_NS_RE.test(trimmed)) continue;
      if (trimmed.split(/[\\/]+/).includes('..')) continue;
      const expanded = expandTilde(trimmed, home);
      if (!isAbsolute(expanded)) continue;
      const resolved = resolve(expanded);
      if (!hasConversationsDir(resolved)) continue;
      const cls = classifyAcpClient(resolved);
      register(resolved, cls.source, cls.label, stableAcpId(canonicalPathIdentity(resolved).canonPath), true);
    }
  }
  return sources;
}
