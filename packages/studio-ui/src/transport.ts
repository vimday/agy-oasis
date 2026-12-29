import type { DiagnosticCategory, DiagnosticsSnapshot } from '@agy-oasis/protocol/browser';
import type {
  AcousticVoice,
  AmbientSoundscape,
  EntityMode,
  FontDiscoverySnapshot,
  HarmonicScaleId,
  InstrumentArchetype,
  OrigamiForm,
  PianoMelodyLoopMode,
  PianoMelodyTrack,
  PianoMode,
  PianoTypingMode,
  ProxyCandidateItem,
  ProxyProbeOutcome,
  RuleEntry,
  ScenePreset,
  StudioCustomPetImportPayload,
  StudioCustomPetImportResult,
  StudioSectionId,
  StudioSnapshot,
  ThemeParams,
} from './types.js';

export const OASIS_FEATURE_IDS = [
  'live',
  'stats',
  'atelier',
  'stage',
  'more',
  'health',
  'quota-pace',
  'focus-recap',
  'theme-swatches',
  'piano-playground',
  'living-stage',
  'accounts-vault',
  'non-tun-proxy',
  'remote-sync',
  'ai-assist',
  'office-preview',
  'local-html-jail',
  'diagnostics',
] as const;

export type OasisFeatureId = (typeof OASIS_FEATURE_IDS)[number];

export interface StudioHostActions {
  openConversation?: (conversationId: string) => void | Promise<void>;
  exportConversationMd?: (conversationId: string) => void | Promise<void>;
  openCommandPalette?: () => void;
  previewMelodyTrack?: (track: PianoMelodyTrack) => void;
  openFullOasis?: (section?: StudioSectionId) => void | Promise<void>;
  openSidecarPane?: () => void | Promise<void>;
  closeFullOasis?: () => void;
}

export interface StudioSensoryPatch {
  volume?: number;
  ambientSoundscape?: AmbientSoundscape;
  ambientVolume?: number;
  harmonicScale?: HarmonicScaleId;
  pianoMode?: PianoMode;
  pianoTypingMode?: PianoTypingMode;
  pianoMelodyTrack?: PianoMelodyTrack;
  pianoMelodyLoop?: PianoMelodyLoopMode;
  entityMode?: EntityMode;
  instrumentArchetype?: InstrumentArchetype;
  origamiForm?: OrigamiForm;
  activeEntityPackId?: string | null;
  borderBeam?: boolean;
  perimeterRing?: boolean;
  desktopRelay?: boolean;
  nativeAudioBridge?: boolean;
}

export interface StudioVersionInfo {
  ok: boolean;
  currentVersion: string;
  protocolVersion?: string;
  nodeVersion?: string;
  uptimeSec?: number;
  diagnosticsErrors?: number;
  channel?: 'stable' | 'beta';
  latestVersion?: string | null;
  updateAvailable?: boolean;
  upToDate?: boolean;
  canAutoUpdate?: boolean;
  releaseUrl?: string;
  releaseNotes?: string;
  publishedAt?: string;
  checkedAt?: number;
  updateStatus?: string;
  updateError?: string;
}

export interface SpreadsheetPreviewOpts {
  query?: string;
  sheetIndex?: number;
  rowOffset?: number;
  rowLimit?: number;
}

export interface SpreadsheetPreviewResult {
  ok: boolean;
  sheets?: Array<{ name: string; totalRows: number }>;
  activeSheetIndex?: number;
  columns?: string[];
  rows?: unknown[][];
  totalRows?: number;
  matchedRows?: number;
  truncated?: boolean;
  error?: string;
}

export interface StudioPetEventPayload {
  kind: 'poke' | 'speech' | 'stroll' | 'chase' | 'trick' | 'spin' | 'treat' | 'dance' | 'chat';
  quip?: string;
  durationMs?: number;
  humorPct?: number;
}

export interface StudioHistorySearchHit {
  conversationId: string;
  kind: string;
  sourcePath?: string;
  snippet: string;
  matchCount: number;
  mtimeMs: number;
  stepIndex?: number;
}

export interface StudioTransport {
  /** True when routed over CDP-RPC inside Antigravity Host DOM (relative Sidecar HTTP paths unavailable). */
  readonly isRpcTransport?: boolean;
  /** A shared host queue projects pending stage edits and rollback into external snapshots. */
  readonly hostManagedStageWrites?: boolean;
  getSnapshot(): Promise<StudioSnapshot>;
  setScene(scene: ScenePreset): Promise<unknown>;
  setMuted(muted: boolean): Promise<unknown>;
  setVoice(voice: AcousticVoice): Promise<unknown>;
  setCurrency(currency: string): Promise<unknown>;
  setLanguage(language: string, translateHostUi?: boolean): Promise<unknown>;
  setHudShowCache(hudShowCache: boolean): Promise<unknown>;
  setHudShowExportMd(hudShowExportMd: boolean): Promise<unknown>;
  setHudShowCompactButton(hudShowCompactButton: boolean): Promise<unknown>;
  getDiagnostics(opts?: { limit?: number; category?: DiagnosticCategory }): Promise<DiagnosticsSnapshot>;
  setSensory(patch: StudioSensoryPatch): Promise<unknown>;
  updateSettings(patch: Record<string, unknown>): Promise<unknown>;
  pushWorkspaces(uris: string[]): Promise<unknown>;

  updateTheme(
    patch: Partial<ThemeParams> & {
      mode?: 'auto' | 'light' | 'dark';
      applyToHost?: boolean;
      applyTypographyToHost?: boolean;
      enabled?: boolean;
      borderBeamEnabled?: boolean;
      perimeterRingEnabled?: boolean;
      resetToNative?: boolean;
    },
  ): Promise<unknown>;
  discoverFonts?(): Promise<FontDiscoverySnapshot>;
  getCustomCss(id?: string): Promise<{ ok: boolean; themeId: string; css: string; themes: Array<{ id: string; name: string }> }>;
  saveCustomCss(themeId: string, css: string, name?: string): Promise<unknown>;
  resetCustomCss(themeId: string): Promise<{ ok: boolean; css?: string }>;
  deleteCustomCss(themeId: string): Promise<unknown>;

  togglePack(id: string, enabled: boolean): Promise<unknown>;
  importPrismPet(sourcePath?: string): Promise<{ ok: boolean; packId: string; speciesCount: number; propsImported: number; totalSpritesCopied: number }>;
  listRules(): Promise<{ ok?: boolean; rules: RuleEntry[] }>;
  saveRules(rules: RuleEntry[]): Promise<unknown>;

  captureAccount(label?: string, email?: string): Promise<{ ok?: boolean; error?: string }>;
  switchAccount(id: string): Promise<{ ok?: boolean; deferred?: boolean; message?: string; error?: string }>;
  deleteAccount(id: string): Promise<unknown>;
  updateAccountConfig(cfg: { autoSwitchEnabled?: boolean; autoSwitchThresholdPct?: number; cooldownSec?: number }): Promise<unknown>;

  saveProxy(proxy: {
    enabled: boolean;
    url: string;
    bypassList: string;
    username?: string;
    password?: string;
    clearPassword?: boolean;
    disableHttp2?: boolean;
    chromiumArgsEnabled?: boolean;
  }): Promise<unknown>;
  probeProxy(url: string, opts?: { username?: string; password?: string; targetUrl?: string }): Promise<ProxyProbeOutcome>;
  detectSystemProxy(): Promise<{
    ok: boolean;
    data?: {
      detected: { mode: string; host: string; port: number } | null;
      source: string;
      candidates?: ProxyCandidateItem[];
    };
  }>;

  runSync(target: 'webdav' | 'usage' | 'ssh'): Promise<{ ok: boolean; summary?: string }>;
  setWebdavPassword(password: string): Promise<{ ok: boolean; hasPassword?: boolean; error?: string }>;
  previewWebdavRestore(): Promise<{
    ok: boolean;
    previewToken?: string;
    fingerprint?: string;
    changedSettings?: string[];
    sections?: string[];
    error?: string;
  }>;
  applyWebdavRestore(token: string): Promise<{ ok: boolean; error?: string }>;
  importUsage(source?: string): Promise<{ ok: boolean; peers?: number; records?: number; error?: string }>;

  saveAiProvider(provider: { id: string; name: string; protocol: string; baseUrl: string; model: string; apiKey?: string }): Promise<unknown>;
  deleteAiProvider(id: string): Promise<unknown>;
  updateTranslators(translators: StudioSnapshot['translators']): Promise<unknown>;
  runExternalWorker(backend: string, prompt: string, cwd?: string): Promise<{ ok: boolean; worker?: { id: string; status: string } }>;
  cancelExternalWorker(workerId: string): Promise<unknown>;

  listOfficeFiles(): Promise<{ ok: boolean; files: Array<{ path: string; name: string; kind: string; sizeBytes: number }>; error?: string }>;
  previewSpreadsheet(filePath: string, opts?: string | SpreadsheetPreviewOpts): Promise<SpreadsheetPreviewResult>;
  previewDocx(filePath: string): Promise<{ ok: boolean; textPreview?: string; sizeBytes?: number; error?: string }>;
  registerLocalHtml(filePath: string): Promise<{ ok: boolean; url?: string; urlPath?: string; token?: string; error?: string }>;
  revokeHtmlPreview(token: string): Promise<{ ok: boolean }>;

  refreshQuota(): Promise<{ ok: boolean; quota?: unknown }>;
  getVersionInfo(): Promise<StudioVersionInfo>;
  checkUpdate(opts?: { channel?: 'stable' | 'beta'; force?: boolean }): Promise<StudioVersionInfo>;
  applyUpdate?(opts?: { version?: string }): Promise<{ ok: boolean; status?: string; targetVersion?: string; message?: string; error?: string }>;
  relaunch(): Promise<{ ok: boolean; scheduled?: boolean; reason?: string }>;
  sendPetEvent?(payload: StudioPetEventPayload): Promise<{ ok: boolean; handled?: boolean; kind?: string; quip?: string; error?: string }>;
  importCustomPet?(payload: StudioCustomPetImportPayload): Promise<StudioCustomPetImportResult>;
  deleteCustomPet?(id: string): Promise<{ ok: boolean; removed?: string; error?: string }>;
  callRpc<T = unknown>(method: string, params?: Record<string, unknown>): Promise<{ ok: boolean; data?: T; error?: { message?: string } }>;
  openFullOasis(section?: string): Promise<{ ok: boolean; data?: { ok?: boolean; opened?: boolean; targetId?: string | null; reason?: string } }>;
  compact(conversationId?: string): Promise<unknown>;
  searchHistory?(query: string, limit?: number): Promise<{ hits: StudioHistorySearchHit[] }>;
}

export function createStudioApiProxy(getTransport: () => StudioTransport): StudioTransport {
  return new Proxy({} as StudioTransport, {
    get(_target, prop) {
      if (prop === 'then' || typeof prop === 'symbol') return undefined;
      if (prop === 'isRpcTransport') return getTransport().isRpcTransport;
      if (prop === 'hostManagedStageWrites') return getTransport().hostManagedStageWrites;
      return (...args: unknown[]) => {
        const transport = getTransport();
        const fn = transport[prop as keyof StudioTransport] as (...a: unknown[]) => unknown;
        return fn.apply(transport, args);
      };
    },
  });
}
