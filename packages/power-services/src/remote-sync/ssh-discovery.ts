import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createCodedError, resolveEffectiveHome } from '../shared/security.js';

const UNSAFE_SSH_HOST_RE = /[\x00-\x20\x7f`'"\\;$|&<>]/;

export interface SshConnectionSpec {
  host: string;
  configFile: string;
}

export function validateSshDestination(host: string): string {
  const trimmed = host.trim();
  if (!trimmed || trimmed.length > 255 || trimmed.startsWith('-') || UNSAFE_SSH_HOST_RE.test(trimmed)) {
    throw createCodedError('INVALID_SSH_HOST', 'Invalid SSH destination host');
  }
  return trimmed;
}

export function parseSshWindowTitle(title = ''): string {
  const clean = title.replace(/^\(\d+\)\s+/, '').trim();
  const match = clean.match(/\((?:SSH|ssh):\s*([^)]+)\)\s*$/) || clean.match(/\[(?:SSH|ssh):\s*([^\]]+)\]\s*$/);
  if (!match) return '';
  try {
    return validateSshDestination(match[1]!);
  } catch {
    return '';
  }
}

const DANGEROUS_SSH_DIRECTIVE_RE = /^\s*(?:match|include|proxycommand|localcommand|knownhostscommand|pkcs11provider|securitykeyprovider)\b/im;

function isValidConfigFile(filePath: unknown): string {
  if (typeof filePath !== 'string') return '';
  const trimmed = filePath.trim();
  if (!trimmed || trimmed.startsWith('-') || /[\x00-\x1f\x7f]/.test(trimmed) || !isAbsolute(trimmed)) return '';
  try {
    const st = statSync(trimmed);
    if (!st.isFile() || st.size > 256 * 1024) return '';
    if (DANGEROUS_SSH_DIRECTIVE_RE.test(readFileSync(trimmed, 'utf8'))) return '';
    return trimmed;
  } catch {
    return '';
  }
}

export function resolveSshWindowConfig(
  hostInput: string | { host: string; configFile?: string },
  options: { userDataDir?: string; liveWindow?: boolean } = {},
): SshConnectionSpec {
  const validHost = validateSshDestination(typeof hostInput === 'string' ? hostInput : hostInput.host);
  const toSpec = (file: unknown): SshConnectionSpec => {
    if (file == null || file === '') return { host: validHost, configFile: '' };
    const configFile = isValidConfigFile(file);
    if (!configFile) throw createCodedError('INVALID_SSH_CONFIG', 'SSH config file is invalid or missing');
    return { host: validHost, configFile };
  };
  if (typeof hostInput === 'object') return toSpec(hostInput.configFile);

  const configs = new Set<string>();
  const collect = (entries: unknown): void => {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (entry && typeof entry === 'object' && (entry as Record<string, unknown>).host === validHost) {
        configs.add(String((entry as Record<string, unknown>).configFile ?? ''));
      }
    }
  };
  const userDataDir = options.userDataDir || '';
  if (userDataDir) {
    try {
      const winState = JSON.parse(readFileSync(join(userDataDir, 'ssh_windows.json'), 'utf8')) as { windows?: unknown };
      collect(winState.windows);
    } catch {
      // Optional file
    }
    if (options.liveWindow && configs.size === 0) {
      throw createCodedError('SSH_WINDOW_UNRESOLVED', 'Unable to resolve active SSH window config');
    }
    if (!options.liveWindow || configs.size === 0) {
      try {
        const storage = JSON.parse(readFileSync(join(userDataDir, 'app_storage.json'), 'utf8')) as Record<string, unknown>;
        const rawRecent = storage['ssh.recentConnections'];
        const recent = typeof rawRecent === 'string' ? JSON.parse(rawRecent) : rawRecent;
        collect(recent);
      } catch {
        // Optional file
      }
    }
  }
  if (configs.size > 1) {
    throw createCodedError('AMBIGUOUS_SSH_HOST', 'Multiple SSH configs share this host alias');
  }
  return toSpec([...configs][0]);
}

export function discoverKnownSshHosts(options: { userDataDir?: string; home?: string; env?: NodeJS.ProcessEnv; maxHosts?: number } = {}): string[] {
  const maxHosts = options.maxHosts ?? 12;
  const home = options.home ?? resolveEffectiveHome(options.env ?? process.env);
  const seen = new Set<string>();
  const hosts: string[] = [];
  const add = (raw: unknown): void => {
    if (hosts.length >= maxHosts || typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed || /[*?!]/.test(trimmed)) return;
    try {
      const valid = validateSshDestination(trimmed);
      if (!seen.has(valid)) {
        seen.add(valid);
        hosts.push(valid);
      }
    } catch {
      // Ignore invalid host tokens
    }
  };

  if (options.userDataDir) {
    try {
      const winState = JSON.parse(readFileSync(join(options.userDataDir, 'ssh_windows.json'), 'utf8')) as { windows?: Array<{ host?: string }> };
      for (const entry of winState.windows ?? []) add(entry?.host);
    } catch {
      // Optional
    }
    try {
      const storage = JSON.parse(readFileSync(join(options.userDataDir, 'app_storage.json'), 'utf8')) as Record<string, unknown>;
      const rawRecent = storage['ssh.recentConnections'];
      const recent = typeof rawRecent === 'string' ? JSON.parse(rawRecent) : rawRecent;
      if (Array.isArray(recent)) {
        for (const entry of recent) add((entry as { host?: string })?.host);
      }
    } catch {
      // Optional
    }
  }

  try {
    const sshCfgPath = join(home, '.ssh', 'config');
    const st = statSync(sshCfgPath);
    if (st.isFile() && st.size > 0 && st.size <= 256 * 1024) {
      for (const line of readFileSync(sshCfgPath, 'utf8').split(/\r?\n/)) {
        const stripped = line.replace(/#.*$/, '');
        const match = stripped.match(/^\s*Host\s+(.+)$/i);
        if (!match) continue;
        for (const token of match[1]!.trim().split(/\s+/)) add(token);
      }
    }
  } catch {
    // Optional ~/.ssh/config
  }
  return hosts;
}

export function buildSshSpawnArgs(spec: SshConnectionSpec): string[] {
  const host = validateSshDestination(spec.host);
  if (spec.configFile && !isValidConfigFile(spec.configFile)) {
    throw createCodedError('SSH_CONFIG_UNSAFE', 'SSH config file is invalid or contains disallowed directives');
  }
  return [
    '-T',
    '-o', 'Compression=yes',
    '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=8',
    '-o', 'ServerAliveInterval=15',
    '-o', 'ServerAliveCountMax=3',
    '-o', 'ForwardAgent=no',
    '-o', 'ForwardX11=no',
    '-o', 'ForwardX11Trusted=no',
    '-o', 'RemoteCommand=none',
    '-o', 'ControlMaster=no',
    '-o', 'ControlPath=none',
    '-o', 'LogLevel=ERROR',
    ...(spec.configFile
      ? [
          '-o', 'ProxyCommand=none', '-o', 'PermitLocalCommand=no', '-o', 'LocalCommand=none',
          '-o', 'PKCS11Provider=none', '-o', 'ProxyJump=none',
          '-F', spec.configFile,
        ]
      : []),
    '--',
    host,
    'sh',
    '-s',
  ];
}

export function buildRemoteBootstrapShell(bundleBase64Gzip: string): string {
  const cleanB64 = bundleBase64Gzip.trim();
  if (!cleanB64 || !/^[A-Za-z0-9+/=]+$/.test(cleanB64)) {
    throw createCodedError('INVALID_REMOTE_BUNDLE', 'Remote worker bundle must be strict base64');
  }
  // Decodes the esbuild-bundled remote worker into a 0700 temp dir as ssh-remote-worker.mjs so argv[1] triggers stdio startup.
  return [
    'set -eu',
    'PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.fnm/current/bin"',
    'for _d in "$HOME"/.nvm/versions/node/*/bin; do if [ -d "$_d" ]; then PATH="$_d:$PATH"; fi; done',
    'NODE_BIN=$(command -v node || command -v agy-node || true)',
    'if [ -z "$NODE_BIN" ]; then echo "__AGY_OASIS__:{\\"type\\":\\"error\\",\\"error\\":\\"node_not_found\\"}"; exit 1; fi',
    'TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/agy-oasis-worker.XXXXXX")',
    'chmod 700 "$TMP_DIR"',
    'TMP_WORKER="$TMP_DIR/ssh-remote-worker.mjs"',
    'trap \'rm -rf "$TMP_DIR"\' EXIT INT TERM',
    `printf '%s' '${cleanB64}' | "$NODE_BIN" -e 'const fs=require("node:fs"),z=require("node:zlib");const raw=fs.readFileSync(0,"utf8");fs.writeFileSync(process.argv[1],z.gunzipSync(Buffer.from(raw,"base64")),{mode:0o600});' "$TMP_WORKER"`,
    '"$NODE_BIN" "$TMP_WORKER"',
  ].join('\n') + '\n';
}
