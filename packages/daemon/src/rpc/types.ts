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
