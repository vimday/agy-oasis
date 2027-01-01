import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { RpcSchemaMap, type OasisPaths, type RpcMethodName, type RpcParams, type ServerInfo } from '@agy-oasis/protocol';
import type { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import type {
  ExchangeRateCache,
  FocusChronometer,
  OfficialQuotaService,
  SafetyMonitor,
  TelemetryAggregator,
} from '@agy-oasis/telemetry';
import type { PowerServices } from '@agy-oasis/power-services';
import type { RpcContext, RpcRegistry, TargetManager } from '@agy-oasis/host-bridge';
import type { NativeAudioCompanionBridge } from '../audio-bridge.js';
import type { DiagnosticsRing } from '../diagnostics-ring.js';
import type { HookReceiver } from '../hook-receiver.js';
import type { LocalHtmlPreviewJail } from '../local-html-jail.js';
import type { MarketBridge } from '../market-bridge.js';
import type { OasisUpdateService } from '../update-checker.js';
import type { ApplyUpdateResult } from '../update-installer.js';

export interface HostAppearanceReport {
  isDark: boolean;
  vars: Record<string, string>;
  lang?: string;
}

export interface OfficePreviewHandle {
  handleId: string;
  filePath: string;
  workspaceRoot: string;
  createdAtMs: number;
  sheetNames?: string[];
}

export interface DaemonRpcDeps {
  paths: OasisPaths;
  baseDir?: string;
  db: OasisDb;
  settings: SettingsStore;
  packs: PackManager;
  rulesEngine: RulesEngine;
  power: PowerServices;
  aggregator: TelemetryAggregator;
  quotaService: OfficialQuotaService;
  fxCache?: ExchangeRateCache;
  marketBridge?: MarketBridge;
  safetyMonitor: SafetyMonitor;
  focusChronometer: FocusChronometer;
  audioBridge: NativeAudioCompanionBridge;
  hookReceiver: HookReceiver;
  htmlJail: LocalHtmlPreviewJail;
  updateService?: OasisUpdateService;
  applyUpdate?: (opts?: { version?: string }) => Promise<ApplyUpdateResult>;
  diagnostics?: DiagnosticsRing;
  getDiagnosticsGauges?: () => Record<string, number>;
  officeHandles: Map<string, OfficePreviewHandle>;
  startedAtMs?: number;
  buildSnapshot?: () => Record<string, unknown>;
  onProxyUpdated?: () => void;
  setHasWebdavPassword?: (has: boolean) => void;
  setHasProxyPassword?: (has: boolean) => void;
  getTargetManager: () => TargetManager | null;
  getServerInfo: () => ServerInfo | null;
  getWorkspaceRoots: () => string[];
  getCurrentMood: () => string;
  setCurrentMood: (mood: string) => void;
  onStateChanged: () => void;
  onBroadcastStage: () => void;
  onDispatchMood: (mood: string, caption?: string) => void;
  onPetPlayEvent?: (kind: string, humorPct?: number) => void;
  onTypingCadence?: (keystrokes: number) => void;
  onCustomPetDeleted?: (character: string) => void;
  pickPetChatQuip?: () => string;
  getHostLang?: () => string | null;
  hubActiveCascades?: ReadonlyMap<string, string | null>;
  setHubActiveCascade?: (targetId: string, cascadeId: string | null) => void;
  setHostAppearance?: (appearance: HostAppearanceReport) => void;
  onStudioOpen?: (
    targetId?: string,
    route?: string,
    section?: string,
  ) =>
    | Promise<{ ok: boolean; opened: boolean; targetId: string | null; reason?: string }>
    | { ok: boolean; opened: boolean; targetId: string | null; reason?: string };
  onLoadNativeStudio?: (
    targetId?: string,
  ) =>
    | Promise<{ ok: boolean; loaded: boolean; targetId: string | null; reason?: string }>
    | { ok: boolean; loaded: boolean; targetId: string | null; reason?: string };
}

function canonicalPath(p: string): string {
  let cur = resolve(p);
  const tail: string[] = [];
  for (;;) {
    try { return resolve(realpathSync.native(cur), ...tail.reverse()); } catch {
      const parent = dirname(cur);
      if (parent === cur) return resolve(p);
      tail.push(basename(cur));
      cur = parent;
    }
  }
}

const CASE_INSENSITIVE_FS = process.platform === 'darwin' || process.platform === 'win32';
function normCmp(p: string): string { return CASE_INSENSITIVE_FS ? p.toLowerCase() : p; }

function isWithinDir(root: string, candidate: string): boolean {
  const rel = relative(normCmp(root), normCmp(candidate));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/** Confines a caller-supplied directory path to server-known workspace/allowlisted roots (fails closed to cwd when roots empty). */
export function resolveConfinedWorkspaceDir(
  requested: string | undefined,
  roots: readonly string[],
  extraAllowed: readonly string[] = [],
): string {
  const allowed = [...roots, ...extraAllowed].map((r) => r.trim()).filter(Boolean).map(canonicalPath);
  const raw = (requested ?? '').trim();
  if (!raw) return allowed[0] ?? canonicalPath(process.cwd());
  if (/[\x00-\x1f\x7f]/.test(raw)) throw new Error('Invalid workspace path');
  const candidate = canonicalPath(raw);
  const effective = allowed.length > 0 ? allowed : [canonicalPath(process.cwd())];
  if (!effective.some((root) => isWithinDir(root, candidate))) {
    throw new Error('Path is outside active workspace roots');
  }
  return candidate;
}

function sensitiveSyncPrefixes(): string[] {
  const home = homedir();
  const common = [resolve(home, '.ssh'), resolve(home, '.gnupg'), resolve(home, '.aws'), resolve(home, '.kube')];
  const osDirs = process.platform === 'win32'
    ? ['C:\\Windows', 'C:\\Program Files', 'C:\\Program Files (x86)']
    : ['/etc', '/private/etc', '/System', '/usr', '/bin', '/sbin', '/dev', '/proc', '/sys', '/var/root', '/private/var/root', '/private/var/db', '/root'];
  return [...osDirs, ...common].map(canonicalPath);
}

/** Validates a shared-folder usage sync directory, expanding ~/ and blocking control chars & sensitive OS/secret dirs. */
export function resolveSafeSyncDir(requested: string): string {
  const raw = requested.trim();
  if (!raw || /[\x00-\x1f\x7f]/.test(raw)) throw new Error('Invalid sync directory path');
  const expanded = raw === '~' ? homedir() : (raw.startsWith('~/') || raw.startsWith('~\\') ? resolve(homedir(), raw.slice(2)) : raw);
  const candidate = canonicalPath(expanded);
  const exactBlocked = [canonicalPath(homedir()), ...(process.platform === 'win32' ? [] : ['/'])];
  if (exactBlocked.some((d) => normCmp(d) === normCmp(candidate)) || sensitiveSyncPrefixes().some((dir) => isWithinDir(dir, candidate))) {
    throw new Error('Sync directory points to a restricted system or credential path');
  }
  return candidate;
}

export function registerTypedRpc<M extends RpcMethodName>(
  registry: RpcRegistry,
  method: M,
  handler: (params: RpcParams<M>, ctx: RpcContext) => Promise<unknown> | unknown,
  opts?: { timeoutMs?: number },
): void {
  registry.register(method, {
    input: RpcSchemaMap[method].params,
    handler: handler as (params: unknown, ctx: RpcContext) => Promise<unknown> | unknown,
    ...(opts?.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
  });
}
