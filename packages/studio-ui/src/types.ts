import type { DesktopPetConfig, MarketSnapshot, OasisPetQuips, UsageSummary } from '@agy-oasis/protocol/browser';
import type {
  DesktopPetBondEntry, DesktopPetBondState, StudioCustomPetEntry, StudioCustomPetImportPayload,
  StudioCustomPetImportResult, StudioPetAtlasInfo, StudioPetSpriteSheet,
} from './pet-types.js';
import type { FontDiscoverySnapshot, ThemeParams } from './theme-types.js';

export type {
  DesktopPetBondEntry, DesktopPetBondState, FontDiscoverySnapshot, StudioCustomPetEntry, StudioCustomPetImportPayload,
  StudioCustomPetImportResult, StudioPetAtlasInfo, StudioPetSpriteSheet, ThemeParams,
};

export type ScenePreset = 'zen' | 'studio' | 'stage';
export type OrbState = 'idle' | 'solving' | 'searching' | 'working' | 'composing' | 'connecting' | 'waiting';
export type StudioTabId = 'companion' | 'dashboard' | 'atelier' | 'stage' | 'power';
export type AcousticVoice = 'off' | 'felt' | 'kalimba' | 'grand' | 'tactile' | 'rain';
export type AmbientSoundscape = 'off' | 'brown-noise' | 'rain-window' | 'lofi-warmth';
export type HarmonicScaleId = 'Dmaj9' | 'F#m9' | 'Cmaj9' | 'Am9' | 'pentatonic' | 'chromatic';
export type PianoMode = 'off' | 'melodyhop' | 'band' | 'caustic' | 'kintsugi' | 'murmur' | 'pendulum' | 'chladni' | 'origami' | 'celestial' | 'koi' | 'arcade' | 'ferro' | 'duel' | 'cyberrun' | 'piano' | 'spectrum' | 'pulse' | 'spacewalk' | 'cyberpunk';
export type PianoTypingMode = 'keymap' | 'melody';
export type PianoMelodyLoopMode = 'repeat' | 'queue';
export type PianoMelodyTrack =
  | 'nocturne' | 'antigravity' | 'clair-de-lune' | 'gymnopedie' | 'canon'
  | 'fur-elise' | 'moonlight' | 'minuet' | 'prelude-c' | 'gnossienne';
export type EntityMode = 'off' | 'instrument' | 'companion' | 'hybrid';
export type OrigamiForm = 'cat' | 'crane' | 'fox';
export type InstrumentArchetype = 'orbital-core' | 'kanso-origami' | 'dot-matrix' | 'progress-orb';
export type StudioSectionId = 'live' | 'stats' | 'atelier' | 'stage' | 'more' | PowerSectionId;
export type PowerSectionId = 'general' | 'packs' | 'rules' | 'accounts' | 'proxy' | 'sync' | 'ai' | 'preview' | 'health';

export interface SubagentNode {
  id: string;
  label: string;
  kind: 'internal' | 'codex' | 'claude' | 'api' | 'companion';
  status: 'running' | 'waiting' | 'done' | 'error';
  stepCount: number;
  model?: string;
}

export interface StudioSessionItem {
  conversationId: string;
  title: string;
  source: 'app' | 'cli' | 'acp';
  model: string;
  orbState: OrbState;
  stepCount: number;
  ctxPercent: number;
  contextKnown?: boolean;
  tokensTotal: number;
  costUsd: number;
  costStatus?: 'known' | 'partial' | 'unknown';
  updatedAt: number;
  subagents: SubagentNode[];
  doneSubagentCount?: number;
}

export interface QuotaBurnSummary { burnPctPerHour: number; etaMinutes: number | null; willLastUntilReset: boolean; }

export interface QuotaBucketItem {
  id: string;
  group?: string;
  window: '5h' | '7d' | 'team' | string;
  remainingFraction: number;
  resetTime?: string;
  burnPctPerHour?: number | null; etaMinutes?: number | null; willLastUntilReset?: boolean | null;
}

export interface QuotaSnapshot {
  accountLabel: string;
  planKind: 'consumer' | 'team' | 'payg' | 'unknown';
  fiveHourRemaining: number | null;
  sevenDayRemaining: number | null;
  sevenDayPaceExpected: number | null;
  fiveHourBurn?: QuotaBurnSummary | null; sevenDayBurn?: QuotaBurnSummary | null;
  buckets: QuotaBucketItem[];
  updatedAt: number;
}

export interface RequestLogItem {
  id: string; ts: number; source: 'app' | 'cli' | 'acp'; model: string;
  modelId?: string; conversationId?: string; costKnown?: boolean;
  responseModel?: string; responseModelFull?: string; requestedModel?: string;
  modelEnum?: number; modelEnumName?: string; serviceTier?: string; role?: string; projectName?: string;
  inputTokens: number; cacheReadTokens: number; outputTokens: number;
  thinkingTokens?: number; responseTokens?: number;
  tps: number; wholeTps?: number; ttftMs: number; streamingMs?: number; durationMs?: number;
  costUsd: number; retries?: number;
  anomalies: Array<'cache-drop' | 'model-switch' | 'compaction' | '429-retry'>;
}

export interface HeatmapDay { date: string; turns: number; focusMinutes: number; level: 0 | 1 | 2 | 3 | 4; }
export interface FocusChronometer { todayMinutes: number; dailyGoalMinutes: number; streakDays: number; terrariumStage: number; terrariumLabel: string; completedTasks: number; }

export interface SensoryState {
  volume: number;
  ambientSoundscape?: AmbientSoundscape;
  ambientVolume?: number;
  scale: HarmonicScaleId;
  pianoMode: PianoMode;
  pianoTypingMode?: PianoTypingMode;
  pianoMelodyTrack?: PianoMelodyTrack;
  pianoMelodyLoop?: PianoMelodyLoopMode;
  entityMode: EntityMode;
  instrumentArchetype?: InstrumentArchetype;
  origamiForm: OrigamiForm;
  activeEntityPackId: string | null;
  borderBeam?: boolean;
  perimeterRing?: boolean;
  desktopRelay: boolean;
  nativeAudioAvailable: boolean;
  soundPending?: boolean;
  screenMirrored: boolean;
}

export interface PackSummary {
  id: string;
  kind: 'entity' | 'sound' | 'theme' | 'scene' | 'rules';
  name: string;
  version: string;
  enabled: boolean;
  description?: string;
  previewAssetUrl?: string;
}

export interface RuleEntry {
  id: string;
  event: 'SessionStart' | 'PreInvocation' | 'PreToolUse' | 'PostToolUse' | 'PostInvocation' | 'Stop';
  matchTool?: string;
  minDurationMs?: number;
  minCtxPct?: number;
  hasError?: boolean;
  action: 'chime' | 'notify' | 'scene' | 'webhook' | 'compact-hint' | 'log';
  value: string;
  enabled: boolean;
}

export interface AccountItem {
  id: string;
  label: string;
  email?: string;
  scope: 'local' | 'ssh';
  active: boolean;
  quotaRemaining?: number;
}

export interface AccountsAutoSwitchState {
  enabled: boolean;
  thresholdPct: number;
  cooldownMinutes: number;
  pendingSwitchAccountId?: string | null;
  pendingSwitchLabel?: string | null;
}

export interface ProxyCandidateItem {
  url: string;
  mode: string;
  host: string;
  port: number;
  source: string;
  label?: string;
}

export interface ProxyProbeOutcome {
  ok: boolean;
  latencyMs?: number;
  status?: number;
  code?: string;
  stage?: string;
  proxyReachable?: boolean;
  targetUrl?: string;
  http2Supported?: boolean;
  warning?: string;
  error?: string;
}

export interface ProxyConfigState {
  enabled: boolean;
  mode?: 'direct' | 'system' | 'http' | 'https' | 'socks5' | 'socks5h';
  host?: string;
  port?: number;
  username?: string;
  hasPassword?: boolean;
  url: string;
  bypassList: string;
  disableHttp2?: boolean;
  chromiumArgsEnabled?: boolean;
  daemonProxyActive?: boolean;
  hostEnvApplied?: boolean;
  relaunchCommand?: string;
  runtimeStatus: 'active' | 'pending-relaunch' | 'direct' | 'not-applied' | 'disabled' | 'unreachable';
}

export interface SyncConfigState {
  sshHosts: string[];
  wslBridgeActive: boolean;
  webdavEnabled: boolean;
  webdavUrl: string;
  webdavUsername?: string;
  hasWebdavPassword?: boolean;
  usageSyncEnabled: boolean;
  usageSyncTarget?: string;
  lastSyncAt?: number;
}

export interface AiProviderState {
  id: string;
  name: string;
  protocol: 'openai' | 'openai-responses' | 'anthropic' | 'gemini';
  baseUrl: string;
  defaultModel: string;
  hasApiKey?: boolean;
  enabled: boolean;
}

export interface ExternalWorkerState {
  id?: string;
  target: string;
  kind: 'codex' | 'claude' | 'api' | 'companion';
  available: boolean;
  activeCount: number;
  status?: string;
  summary?: string;
  error?: string;
}

export interface DiagnosticHealth {
  version: string;
  daemonPid: number;
  uptimeSec: number;
  cdpConnected: boolean;
  cdpHubs: number;
  scopeMode: 'callframe' | 'scopes' | 'degraded-sidecar-only';
  nativeHookAvailable: boolean;
  dbSizeKb: number;
  spoolPending: number;
  autoRelaunchHost?: boolean;
  updateAvailable?: string;
  updateChannel?: 'stable' | 'beta';
  updateStatus?: string;
  updateError?: string;
  canAutoUpdate?: boolean;
  releaseUrl?: string;
  releaseNotes?: string;
  updateCheckedAt?: number;
}

export interface HostAppearanceState { isDark: boolean; vars: Record<string, string>; lang?: string; }

export interface StudioSnapshot {
  telemetryEnabled?: boolean;
  focusEnabled?: boolean;
  scene: ScenePreset;
  muted: boolean;
  voice: AcousticVoice;
  currency: string;
  fxRates: Record<string, number>;
  language: string;
  translateHostUi?: boolean;
  hudShowCache?: boolean;
  hudShowExportMd?: boolean;
  hudShowCompactButton?: boolean;
  autoAllowGuard?: boolean;
  marketTickerEnabled?: boolean;
  hudShowMarketTicker?: boolean;
  marketTickerSymbols?: string[];
  market?: MarketSnapshot;
  activeOrbState: OrbState;
  sensory?: SensoryState;
  desktopPet?: DesktopPetConfig;
  desktopPetMood?: 'idle' | 'working' | 'reading' | 'waiting' | 'happy' | 'error' | 'sleep';
  desktopPetAvailable?: boolean;
  desktopPetArt?: Readonly<Record<string, string>>;
  desktopPetPoses?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  desktopPetAtlases?: Readonly<Record<string, StudioPetAtlasInfo>>;
  desktopPetQuips?: Readonly<Record<string, OasisPetQuips>>;
  desktopPetCustom?: readonly StudioCustomPetEntry[];
  desktopPetBond?: DesktopPetBondState;
  prismpetDefaultDir?: string | null;
  sessions: StudioSessionItem[];
  quota: QuotaSnapshot;
  requests: RequestLogItem[];
  /** Local calendar day, independent of the bounded request explorer. */
  todayUsage?: Pick<UsageSummary, 'totalRequests' | 'totalInputTokens' | 'totalCacheReadTokens' |
    'totalOutputTokens' | 'totalCostUsd' | 'byModel'> & { unpricedRequests?: number };
  usageWindows?: {
    today: Pick<UsageSummary, 'totalRequests' | 'totalInputTokens' | 'totalCacheReadTokens' | 'totalOutputTokens' | 'totalCostUsd' | 'byModel'> & { unpricedRequests?: number };
    days7: Pick<UsageSummary, 'totalRequests' | 'totalInputTokens' | 'totalCacheReadTokens' | 'totalOutputTokens' | 'totalCostUsd' | 'byModel'> & { unpricedRequests?: number };
    days30: Pick<UsageSummary, 'totalRequests' | 'totalInputTokens' | 'totalCacheReadTokens' | 'totalOutputTokens' | 'totalCostUsd' | 'byModel'> & { unpricedRequests?: number };
  };
  heatmap: HeatmapDay[];
  chronometer: FocusChronometer;
  theme: ThemeParams;
  hostAppearance?: HostAppearanceState | null;
  packs: PackSummary[];
  rules: RuleEntry[];
  accounts: AccountItem[];
  accountsAutoSwitch?: AccountsAutoSwitchState;
  proxy: ProxyConfigState;
  sync: SyncConfigState;
  ai?: {
    defaultProviderId: string | null;
    thinkingTranslatorMode: 'free' | 'free-edge' | 'llm';
  };
  aiProviders: AiProviderState[];
  externalWorkers: ExternalWorkerState[];
  translators: {
    thinkingEnabled: boolean;
    titleEnabled: boolean;
    intentPredictEnabled: boolean;
    promptEnhanceEnabled: boolean;
  };
  preview: {
    officeEnabled: boolean;
    localHtmlEnabled: boolean;
    recentFiles: string[];
  };
  health: DiagnosticHealth;
}

export interface SidecarGlobal {
  conversationId?: string | null;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  getWorkspaceUris?: () => Promise<string[]>;
  onWorkspaceChange?: (cb: (uris: string[]) => void) => () => void;
  agent?: {
    sendMessage?: (message: string, conversationId?: string) => Promise<unknown>;
  };
  ui?: {
    setTabTitle?: (title: string | null) => void;
    openExternal?: (url: string) => void;
  };
}

declare global {
  interface Window {
    sidecar?: SidecarGlobal;
    __ANTIGRAVITY_SIDECAR_CONFIG__?: { token?: string; baseUrl?: string };
    __ANTIGRAVITY_SIDECAR_SEARCH__?: string;
  }
}
