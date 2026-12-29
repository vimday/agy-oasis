import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import type { CdpEvalSender } from './rpc-registry.js';
import type { CdpEvent, ScopeBridgeClient } from './scope-bridge.js';

export interface UserDataDirOptions {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  home?: string;
  wsl?: boolean;
  resolveWslAppData?: () => string | null;
  wslUsersRoot?: string;
}

const WSL_SYSTEM_DIRS = new Set(['Public', 'Default', 'Default User', 'All Users', 'desktop.ini']);
let cachedWslAppData: string | null | undefined;

export function detectDefaultWslAppDataDir(usersRoot = '/mnt/c/Users'): string | null {
  const useCache = usersRoot === '/mnt/c/Users';
  if (useCache && cachedWslAppData !== undefined) return cachedWslAppData;
  let fallback: string | null = null;
  try {
    if (existsSync(usersRoot)) {
      for (const entry of readdirSync(usersRoot)) {
        if (WSL_SYSTEM_DIRS.has(entry)) continue;
        const roaming = posix.join(usersRoot, entry, 'AppData', 'Roaming');
        const agyDir = posix.join(roaming, 'Antigravity');
        if (existsSync(posix.join(agyDir, 'DevToolsActivePort'))) {
          if (useCache) cachedWslAppData = roaming;
          return roaming;
        }
        if (!fallback && existsSync(agyDir)) fallback = roaming;
      }
    }
  } catch { /* ignore inaccessible Windows mount */ }
  if (useCache) cachedWslAppData = fallback;
  return fallback;
}

export function antigravityUserDataDir(opts: UserDataDirOptions = {}): string {
  const env = opts.env ?? process.env;
  if (env.ANTIGRAVITY_USER_DATA_DIR) return env.ANTIGRAVITY_USER_DATA_DIR;
  const platform = opts.platform ?? process.platform;
  const home = opts.home ?? homedir();
  const pathLib = platform === 'win32' ? win32 : posix;
  if (platform === 'win32') {
    return pathLib.join(env.APPDATA || pathLib.join(home, 'AppData', 'Roaming'), 'Antigravity');
  }
  if (platform === 'darwin') {
    return pathLib.join(home, 'Library', 'Application Support', 'Antigravity');
  }
  const inWsl = opts.wsl ?? Boolean(env.WSL_DISTRO_NAME || env.WSL_INTEROP);
  if (inWsl) {
    const winAppData = opts.resolveWslAppData
      ? opts.resolveWslAppData()
      : detectDefaultWslAppDataDir(opts.wslUsersRoot);
    if (winAppData) return posix.join(winAppData, 'Antigravity');
  }
  return pathLib.join(env.XDG_CONFIG_HOME || pathLib.join(home, '.config'), 'Antigravity');
}

export function resolveDevToolsPortFile(opts: UserDataDirOptions & { portFile?: string } = {}): string {
  const env = opts.env ?? process.env;
  if (opts.portFile) return opts.portFile;
  if (env.ANTIGRAVITY_CDP_PORT_FILE) return env.ANTIGRAVITY_CDP_PORT_FILE;
  if (env.AGY_BROWSER_ACTIVE_PORT_FILE) return env.AGY_BROWSER_ACTIVE_PORT_FILE;
  const platform = opts.platform ?? process.platform;
  const pathLib = platform === 'win32' ? win32 : posix;
  return pathLib.join(antigravityUserDataDir(opts), 'DevToolsActivePort');
}

export function readActiveDebugPort(portFilePath: string): number | null {
  try {
    const raw = readFileSync(portFilePath, 'utf8').split(/\r?\n/)[0]?.trim() ?? '';
    const port = Number(raw);
    return Number.isInteger(port) && port > 0 && port < 65536 ? port : null;
  } catch {
    return null;
  }
}

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Clean WebSocket-based Chrome DevTools Protocol session.
 */
export class CdpSession implements CdpEvalSender, ScopeBridgeClient {
  private readonly socket: WebSocket;
  private readonly pending = new Map<number, PendingCall>();
  private readonly listeners = new Set<(event: CdpEvent) => void>();
  private readonly closeListeners = new Set<() => void>();
  private nextId = 1;
  private closed = false;
  private closeNotified = false;
  readonly endpoint: string;

  private constructor(endpoint: string, socket: WebSocket) {
    this.endpoint = endpoint;
    this.socket = socket;

    socket.addEventListener('message', (msg) => {
      let parsed: { id?: number; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { message?: string } };
      try {
        parsed = JSON.parse(String(msg.data));
      } catch {
        return;
      }
      if (typeof parsed.id === 'number') {
        const entry = this.pending.get(parsed.id);
        if (!entry) return;
        this.pending.delete(parsed.id);
        clearTimeout(entry.timer);
        if (parsed.error) entry.reject(new Error(parsed.error.message ?? 'CDP error'));
        else entry.resolve(parsed.result);
        return;
      }
      if (typeof parsed.method === 'string') {
        const evt: CdpEvent = { method: parsed.method, params: parsed.params };
        for (const fn of this.listeners) {
          try {
            fn(evt);
          } catch {}
        }
      }
    });

    const handleClose = () => {
      this.closed = true;
      this.listeners.clear();
      for (const [id, entry] of this.pending) {
        clearTimeout(entry.timer);
        entry.reject(new Error('CDP socket closed'));
        this.pending.delete(id);
      }
      this.notifyClose();
    };
    socket.addEventListener('close', handleClose, { once: true });
    socket.addEventListener('error', handleClose, { once: true });
  }

  private notifyClose(): void {
    if (this.closeNotified) return;
    this.closeNotified = true;
    const handlers = [...this.closeListeners];
    this.closeListeners.clear();
    for (const fn of handlers) {
      try { fn(); } catch {}
    }
  }

  static connect(endpoint: string, timeoutMs = 6000): Promise<CdpSession> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(endpoint);
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          ws.close();
        } catch {}
        reject(new Error(`CDP connect timeout: ${endpoint}`));
      }, timeoutMs);
      timer.unref?.();

      ws.addEventListener(
        'open',
        () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(new CdpSession(endpoint, ws));
        },
        { once: true },
      );
      const failConnect = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error(`CDP connect failed: ${endpoint}`));
      };
      ws.addEventListener('error', failConnect, { once: true });
      ws.addEventListener('close', failConnect, { once: true });
    });
  }

  isOpen(): boolean {
    return !this.closed && this.socket.readyState === WebSocket.OPEN;
  }

  onEvent(handler: (event: CdpEvent) => void): () => void {
    this.listeners.add(handler);
    return () => {
      this.listeners.delete(handler);
    };
  }

  onClose(handler: () => void): () => void {
    if (this.closed) {
      try { handler(); } catch {}
      return () => {};
    }
    this.closeListeners.add(handler);
    return () => {
      this.closeListeners.delete(handler);
    };
  }

  send(method: string, params: Record<string, unknown> = {}, timeoutMs = 10_000): Promise<unknown> {
    if (!this.isOpen()) return Promise.reject(new Error('CDP session is closed'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP call timed out: ${method}`));
      }, timeoutMs);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.socket.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  close(): void {
    this.closed = true;
    this.listeners.clear();
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(new Error('CDP session closed'));
      this.pending.delete(id);
    }
    this.notifyClose();
    try {
      this.socket.close();
    } catch {}
  }
}
