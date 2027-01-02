import type { CustomI18nOverlay, TranslationParams } from '@agy-oasis/i18n';
import type {
  ConversationMetrics,
  FocusJournalStats,
  GitWorkspaceState,
  MarketSnapshot,
  OasisConfig,
  OasisConfigPatch,
  OverviewTaskState,
  PianoMelodyTrack,
  QuotaSnapshot,
  ScenePreset,
  TelemetrySnapshot,
} from '@agy-oasis/protocol';
import type {
  EntityPackDescriptor,
  MelodyProgress,
  NativeAudioRelay,
  OasisMotionClock,
  SquadFormation,
  VisualizerPulseEvent,
} from '@agy-oasis/sensory-engine';
import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import type { AnchorRegistry, AnchorSlot } from './anchor-registry.js';
import type { FloatingLayerManager } from './floating-layer.js';
import type { OasisToastAction, OasisToastTone } from './toast.js';

export interface OfficePreviewSheetData {
  handleId: string;
  fileName: string;
  kind: 'spreadsheet' | 'docx';
  sheets?: string[];
  activeSheet?: string;
  columns?: string[];
  rows?: string[][];
  totalRows?: number;
  offset?: number;
  limit?: number;
  paragraphs?: string[];
}

export interface SessionLiveSpeed {
  totalTps: number;
  mainTps: number;
  subagentTps: number;
  activeSubagentStreams: number;
  runningSubagents: number;
  mainRunning: boolean;
}

export interface StageState {
  config: OasisConfig;
  telemetry?: TelemetrySnapshot | null;
  activeConversation?: ConversationMetrics | null;
  overview?: OverviewTaskState | null;
  quota?: QuotaSnapshot | null;
  market?: MarketSnapshot | null;
  focus?: FocusJournalStats | null;
  git?: GitWorkspaceState | null;
  entityPack?: EntityPackDescriptor | null;
  entitySpriteUris?: Readonly<Record<string, Record<string, string>>> | null;
  desktopPetArt?: Readonly<Record<string, string>> | null;
  desktopPetPoses?: Readonly<Record<string, Readonly<Record<string, string>>>> | null;
  customCss?: string | null;
  customI18nOverlay?: CustomI18nOverlay | Record<string, unknown> | null;
  compiledTheme?: { tokens: GeneratedThemeTokens; hash: string } | null;
  sendShortcut?: 'enter' | 'modEnter';
  isDark?: boolean;
  isScreenMirrored?: boolean;
  species?: string;
  companions?: readonly string[];
  petScale?: 2 | 3 | 4;
  formation?: SquadFormation;
  speedHistory?: readonly number[];
  cacheHistory?: readonly number[];
  liveSpeed?: SessionLiveSpeed | null;
  recentTurnIds?: readonly string[];
  sidebarStates?: Readonly<Record<string, { state: 'running' | 'waiting' | 'idle'; createdAt?: number; updatedAt?: number }>>;
  autoAllowScope?: 'once' | 'session';
  autoAllowTurboOnly?: boolean;
  officePreview?: OfficePreviewSheetData | null;
  externalWorkers?: ReadonlyArray<{ id: string; backend: string; status: string; label?: string; prompt?: string }>;
}

export interface StageBridge {
  rpc?: <TRes = unknown>(method: string, params?: unknown) => Promise<TRes>;
  emit?: (payload: Record<string, unknown>) => void;
  nativeAudioRelay?: NativeAudioRelay | null;
  openStudio?: () => void;
  onParkToSidecar?: (slot: AnchorSlot, reason: string) => void;
}

export interface StageRuntimeContext {
  readonly doc: Document;
  readonly win: Window;
  readonly clock: OasisMotionClock;
  readonly anchors: AnchorRegistry;
  readonly floating: FloatingLayerManager;
  readonly bridge: StageBridge;
  getState: () => StageState;
  t: (keyOrText: string, params?: TranslationParams) => string;
  getLocale?: () => string;
  isDark: () => boolean;
  toast: (message: string, tone?: OasisToastTone, durationMs?: number, action?: OasisToastAction) => void;
  syncPartial: (patch: Partial<StageState>) => void;
  refreshModule?: (moduleId: string) => void;
  patchConfig: (patch: OasisConfigPatch) => void;
  setScene: (scene: ScenePreset) => void;
  toggleMute: () => void;
  togglePopover: (anchorEl?: HTMLElement | null) => void;
  isPopoverOpen: () => boolean;
  openNativePage: (section?: string) => void;
  closeNativePage: (syncUrl?: boolean) => void;
  isNativePageOpen: () => boolean;
  triggerCompact: () => void;
  exportActiveMarkdown: () => Promise<void>;
  exportConversationMarkdown: (conversationId: string) => Promise<void>;
  setRingSpotlight: (active: boolean) => void;
  dispatchPulse: (evt: VisualizerPulseEvent) => void;
  previewMelodyTrack: (trackId?: PianoMelodyTrack) => void;
  stopMelodyPreview: () => void;
  isMelodyPreviewing: () => boolean;
  getMelodyProgress: () => MelodyProgress;
  toggleCommandPalette: (initialQuery?: string) => void;
  isCommandPaletteOpen: () => boolean;
  refreshQuota: (forceRefresh?: boolean) => Promise<QuotaSnapshot | null>;
  openSidecarPane: () => Promise<boolean>;
  dispatchTypingColumn: (xRatio: number) => void;
  dispatchHookMood: (mood: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle', caption?: string) => void;
  triggerPromptEnhance: () => Promise<void>;
  openOfficePreview: (filePath: string) => Promise<void>;
  closeOfficePreview: () => void;
}

/**
 * Strict Oasis Host Module lifecycle contract:
 * Turning off any module immediately calls `dispose()`, leaving `0 DOM / 0 Listener / 0 Timer`.
 */
export interface StageHostModule {
  readonly id: string;
  shouldEnable: (state: StageState) => boolean;
  mount: (ctx: StageRuntimeContext) => void;
  update: (ctx: StageRuntimeContext) => void;
  dispose: () => void;
  onRemountCheck?: (ctx: StageRuntimeContext, meta?: { obstructionChanged?: boolean }) => void;
  onCardResize?: (card: HTMLElement | null, ctx: StageRuntimeContext) => void;
  onPulse?: (evt: VisualizerPulseEvent, ctx: StageRuntimeContext) => void;
  onTypingColumn?: (xRatio: number, ctx: StageRuntimeContext) => void;
  onHookMood?: (
    mood: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle',
    caption: string | undefined,
    ctx: StageRuntimeContext,
  ) => void;
  onRingSpotlight?: (active: boolean) => void;
}
