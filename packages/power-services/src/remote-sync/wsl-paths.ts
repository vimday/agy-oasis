import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

const WSL_SYSTEM_EXE_REL: Record<string, string> = {
  'cmd.exe': 'Windows/System32/cmd.exe',
  'where.exe': 'Windows/System32/where.exe',
  'powershell.exe': 'Windows/System32/WindowsPowerShell/v1.0/powershell.exe',
};

function unescapeMountToken(value: string): string {
  return value.replace(/\\([0-7]{3})/g, (_, oct: string) => String.fromCharCode(Number.parseInt(oct, 8)));
}

export function isWslEnvironment(options: {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  readProcVersion?: () => string;
} = {}): boolean {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  if (platform !== 'linux') return false;
  if (env.WSL_DISTRO_NAME || env.WSL_INTEROP) return true;
  if (options.readProcVersion) {
    try {
      return /microsoft|wsl/i.test(options.readProcVersion());
    } catch {
      return false;
    }
  }
  if (process.platform !== 'linux' || env !== process.env) return false;
  try {
    return /microsoft|wsl/i.test(readFileSync('/proc/version', 'utf8'));
  } catch {
    return false;
  }
}

export function wslDistroName(env: NodeJS.ProcessEnv = process.env): string {
  const raw = String(env.WSL_DISTRO_NAME || 'default').trim();
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 48) || 'default';
}

export function appendWslEnv(env: NodeJS.ProcessEnv, names: string[]): NodeJS.ProcessEnv {
  const existing = String(env.WSLENV || '').split(':').map((s) => s.trim()).filter(Boolean);
  const seen = new Set(existing.map((e) => e.split('/')[0]));
  for (const name of names) {
    const key = name.split('/')[0];
    if (key && !seen.has(key)) {
      seen.add(key);
      existing.push(name);
    }
  }
  return { ...env, WSLENV: existing.join(':') };
}

export function parseWslDriveMounts(mountsText = ''): Map<string, string> {
  const drives = new Map<string, string>();
  for (const line of mountsText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 4) continue;
    const source = unescapeMountToken(parts[0]!);
    const mountPoint = unescapeMountToken(parts[1]!).replace(/\/+$/, '') || '/';
    const fsType = parts[2]!;
    const options = unescapeMountToken(parts[3]!);
    if (fsType !== '9p' && fsType !== 'drvfs' && !/\bdrvfs\b/i.test(options)) continue;
    let letter = '';
    const srcMatch = source.match(/^([a-zA-Z]):[\\/]?$/);
    if (srcMatch) {
      letter = srcMatch[1]!.toLowerCase();
    } else {
      const optMatch = options.match(/(?:^|[;,])path=([a-zA-Z]):[\\/]?(?:[;,]|$)/);
      if (optMatch) letter = optMatch[1]!.toLowerCase();
    }
    if (letter && !drives.has(letter)) drives.set(letter, mountPoint);
  }
  return drives;
}

function readMounts(readProcMounts?: () => string): string {
  if (readProcMounts) return readProcMounts();
  if (process.platform !== 'linux') return '';
  try {
    return readFileSync('/proc/mounts', 'utf8');
  } catch {
    return '';
  }
}

export function windowsPathToWsl(
  winPath: string,
  options: { runSpawn?: typeof spawnSync; env?: NodeJS.ProcessEnv; readProcMounts?: () => string } = {},
): string {
  const raw = winPath.trim();
  if (!raw) return '';
  const runSpawn = options.runSpawn ?? spawnSync;
  try {
    const res = runSpawn('wslpath', ['-u', raw], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000, env: options.env ?? process.env });
    if (!res.error && res.status === 0 && res.stdout?.trim()) return res.stdout.trim();
  } catch {
    // Fallback to /proc/mounts parsing
  }
  const drive = raw.match(/^([A-Za-z]):[\\/](.*)$/);
  if (drive) {
    const letter = drive[1]!.toLowerCase();
    const mountRoot = parseWslDriveMounts(readMounts(options.readProcMounts)).get(letter) ?? `/mnt/${letter}`;
    const rest = drive[2]!.replaceAll('\\', '/').replace(/^\/+/, '');
    return rest ? posix.join(mountRoot, rest) : mountRoot;
  }
  return '';
}

export function wslPathToWindows(
  posixPath: string,
  options: { runSpawn?: typeof spawnSync; env?: NodeJS.ProcessEnv; readProcMounts?: () => string } = {},
): string {
  const raw = posixPath.trim();
  if (!raw) return '';
  const runSpawn = options.runSpawn ?? spawnSync;
  try {
    const res = runSpawn('wslpath', ['-w', raw], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000, env: options.env ?? process.env });
    if (!res.error && res.status === 0 && res.stdout?.trim()) return res.stdout.trim();
  } catch {
    // Fallback to /proc/mounts parsing
  }
  for (const [letter, mountRoot] of parseWslDriveMounts(readMounts(options.readProcMounts))) {
    if (raw === mountRoot) return `${letter.toUpperCase()}:\\`;
    if (raw.startsWith(`${mountRoot}/`)) {
      return `${letter.toUpperCase()}:\\${raw.slice(mountRoot.length + 1).replaceAll('/', '\\')}`;
    }
  }
  const mnt = raw.match(/^\/mnt\/([a-zA-Z])(?:\/(.*))?$/);
  if (mnt) return `${mnt[1]!.toUpperCase()}:\\${(mnt[2] || '').replaceAll('/', '\\')}`;
  return '';
}

export function resolveWslWindowsSystemExe(
  exeName: string,
  options: { env?: NodeJS.ProcessEnv; exists?: (p: string) => boolean; readProcMounts?: () => string } = {},
): string {
  const clean = exeName.trim();
  if (!clean) return '';
  const exists = options.exists ?? existsSync;
  const rel = WSL_SYSTEM_EXE_REL[clean.toLowerCase()];
  if (rel) {
    const mounts = parseWslDriveMounts(readMounts(options.readProcMounts));
    const roots = [mounts.get('c'), ...mounts.values(), '/mnt/c'].filter((r): r is string => Boolean(r));
    for (const root of new Set(roots)) {
      const candidate = posix.join(root, rel);
      if (exists(candidate)) return candidate;
    }
  }
  return clean;
}
