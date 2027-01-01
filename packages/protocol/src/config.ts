import { z } from 'zod';
import {
  AcousticEngineSchema,
  AiProtocolSchema,
  AmbientSoundscapeSchema,
  AmbientWashSchema,
  BorderBeamPaletteSchema,
  ComposerFocusStyleSchema,
  CurrencyCodeSchema,
  DesktopPetAnchorSchema,
  DesktopPetCharacterSchema,
  DesktopPetSizeSchema,
  DesktopPetStyleSchema,
  DesktopPetTemperamentSchema,
  EntityModeSchema,
  GlassMaterialSchema,
  HarmonicScaleSchema,
  InstrumentArchetypeSchema,
  LocaleCodeSchema,
  LocalePreferenceSchema,
  OrigamiFormSchema,
  PianoMelodyLoopModeSchema,
  PianoMelodyTrackSchema,
  PianoModeSchema,
  PianoTypingModeSchema,
  ProseAccentSchema,
  ProxyModeSchema,
  ScenePresetSchema,
  SidebarBeamStyleSchema,
  SpriteTierSchema,
  SurfaceStyleSchema,
  SyntaxStyleSchema,
  ThemePresetIdSchema,
  UpdateChannelSchema,
  UserBubbleStyleSchema,
} from './config-enums.js';

export * from './config-enums.js';
export * from './config-defaults.js';

export const OklchThemeParamsSchema = z.object({
  mode: z.enum(['auto', 'light', 'dark']).default('auto'),
  surfaceHue: z.number().min(0).max(360).default(80),
  surfaceChroma: z.number().min(0).max(0.08).default(0.0045),
  baseL: z.number().min(0.08).max(0.99).default(0.964),
  stepDeltaL: z.number().min(0.005).max(0.08).default(0.022),
  accentHue: z.number().min(0).max(360).default(266),
  accentChroma: z.number().min(0).max(0.32).default(0.105),
  warmth: z.number().min(-1).max(1).default(0.03),
  contrast: z.number().min(0.8).max(1.5).default(1.03),
  radiusScale: z.number().min(0.5).max(1.8).default(1.0),
  fontWeightScale: z.number().min(0.85).max(1.25).default(1.0),
  circadianWarmth: z.boolean().default(false),
  compactLayout: z.boolean().default(false),
  flatBorderless: z.boolean().default(false),
  surfaceStyle: SurfaceStyleSchema.optional(),
  glassMaterial: GlassMaterialSchema.default('liquid'),
  ambientWash: AmbientWashSchema.default('subtle'),
  syntaxStyle: SyntaxStyleSchema.default('preset'),
  composerFocusStyle: ComposerFocusStyleSchema.default('auto'),
  proseAccent: ProseAccentSchema.default('balanced'),
  surfaceGrain: z.boolean().default(false),
  editorialHeadings: z.boolean().default(false),
  inkWarmth: z.number().min(-0.5).max(1).default(0),
  userBubbleTint: z.boolean().default(true),
  userBubbleStyle: UserBubbleStyleSchema.default('editorial'),
  fontFamily: z.string().max(160).default(''),
  monoFontFamily: z.string().max(180).default(''),
  italicFontFamily: z.string().max(180).default(''),
  codeFontSizePx: z.number().min(0).max(24).default(0),
  ligatures: z.boolean().default(true),
  fontFeatures: z.string().max(120).default('calt, liga'),
  italicComments: z.boolean().default(true),
  italicKeywords: z.boolean().default(false),
  fontThicken: z.boolean().default(false),
  applyMonoToUi: z.boolean().default(false),
  customCssThemeId: z.string().max(80).nullable().default(null),
});
export type OklchThemeParams = z.infer<typeof OklchThemeParamsSchema>;

export const ThemeConfigSchema = z.object({
  enabled: z.boolean().default(false),
  applyToHost: z.boolean().default(false),
  applyTypographyToHost: z.boolean().default(false),
  preset: ThemePresetIdSchema.default('atelier'),
  params: OklchThemeParamsSchema.default({}),
  borderBeamEnabled: z.boolean().default(false),
  borderBeamPalette: BorderBeamPaletteSchema.default('oasis'),
  borderBeamSpeed: z.number().min(0.2).max(3.0).default(1.0),
  sidebarBeamStyle: SidebarBeamStyleSchema.default('sweep'),
  perimeterRingEnabled: z.boolean().default(true),
  customCssThemeId: z.string().max(80).nullable().default(null),
});
export type ThemeConfig = z.infer<typeof ThemeConfigSchema>;

export const SensoryConfigSchema = z.object({
  entityMode: EntityModeSchema.default('instrument'),
  instrumentArchetype: InstrumentArchetypeSchema.default('progress-orb'),
  origamiForm: OrigamiFormSchema.default('cat'),
  activeEntityPackId: z.string().max(80).nullable().default(null),
  spriteTier: SpriteTierSchema.default('pixel32'),
  pianoMode: PianoModeSchema.default('band'),
  pianoTypingMode: PianoTypingModeSchema.default('melody'),
  pianoMelodyTrack: PianoMelodyTrackSchema.default('clair-de-lune'),
  pianoMelodyLoop: PianoMelodyLoopModeSchema.default('repeat'),
  acousticEngine: AcousticEngineSchema.default('felt'),
  ambientSoundscape: AmbientSoundscapeSchema.default('off'),
  ambientVolume: z.number().min(0).max(1).default(0.28),
  harmonicScale: HarmonicScaleSchema.default('Dmaj9'),
  volume: z.number().min(0).max(1).default(0.45),
  muted: z.boolean().default(true),
  fpsCap: z.number().int().min(0).max(60).default(0),
  nativeAudioBridge: z.boolean().default(false),
  desktopRelay: z.boolean().default(false),
  autoMuteOnMirror: z.boolean().default(true),
  socialTheater: z.boolean().default(false),
  terrariumProps: z.boolean().default(false),
  crowns: z.boolean().default(false),
  activeSoundPackId: z.string().max(80).nullable().default(null),
});
export type SensoryConfig = z.infer<typeof SensoryConfigSchema>;

export const TelemetryConfigSchema = z.object({
  enabled: z.boolean().default(true),
  currency: CurrencyCodeSchema.default('USD'),
  includeCli: z.boolean().default(true),
  includeAcp: z.boolean().default(true),
  extraAcpDirs: z.array(z.string().max(300)).max(16).default([]),
  quotaRefreshIntervalSec: z.number().int().min(15).max(3600).default(120),
  trackSafetyLogs: z.boolean().default(true),
  focusChronometer: z.boolean().default(true),
  dailyGoalMinutes: z.number().int().min(15).max(720).default(120),
  hudShowCtx: z.boolean().default(true),
  hudShowCache: z.boolean().default(true),
  hudShowQuota: z.boolean().default(true),
  hudShowSpeed: z.boolean().default(true),
  hudShowGitBar: z.boolean().default(false),
  hudShowCompactButton: z.boolean().default(false),
  hudShowExportMd: z.boolean().default(false),
  marketTickerEnabled: z.boolean().default(true),
  hudShowMarketTicker: z.boolean().default(true),
  marketTickerSymbols: z.array(z.string().min(1).max(18)).max(12).default(['SSE', 'BTC']),
  sidebarShowCreationDate: z.boolean().default(false),
  overviewEnhancement: z.boolean().default(true),
});
export type TelemetryConfig = z.infer<typeof TelemetryConfigSchema>;

export const ComposerConfigSchema = z.object({
  largeFileDropEnabled: z.boolean().default(true),
  maxDropBytes: z.number().int().min(1024).max(50 * 1024 * 1024).default(20 * 1024 * 1024),
  sidebarFolderDrop: z.boolean().default(true),
  autoAllowGuard: z.boolean().default(true),
  intentPredictor: z.boolean().default(false),
  promptEnhancerHotkey: z.string().max(40).default('Alt+Shift+E'),
  sessionForkButtons: z.boolean().default(true),
  officePreviewModal: z.boolean().default(true),
  showSidebarNavEntry: z.boolean().default(true),
  pinOverviewPanel: z.boolean().default(false),
  showOverviewQuota: z.boolean().default(true),
});
export type ComposerConfig = z.infer<typeof ComposerConfigSchema>;

export const AccountsConfigSchema = z.object({
  autoSwitchEnabled: z.boolean().default(false),
  autoSwitchThresholdPct: z.number().min(1).max(50).default(10),
  cooldownSec: z.number().int().min(30).max(3600).default(120),
  activeAccountId: z.string().max(120).nullable().default(null),
});
export type AccountsConfig = z.infer<typeof AccountsConfigSchema>;

export const ProxyConfigSchema = z.object({
  mode: ProxyModeSchema.default('system'),
  host: z.string().max(255).default(''),
  port: z.number().int().min(0).max(65535).default(0),
  username: z.string().max(128).default(''),
  bypassList: z.string().max(1024).default('localhost,127.0.0.1,::1'),
  disableHttp2: z.boolean().default(false),
  chromiumArgsEnabled: z.boolean().default(false),
});
export type ProxyConfig = z.infer<typeof ProxyConfigSchema>;

export const SyncConfigSchema = z.object({
  webdavEnabled: z.boolean().default(false),
  webdavUrl: z.string().max(512).default(''),
  webdavUsername: z.string().max(128).default(''),
  webdavRemotePath: z.string().max(256).default('/agy-oasis/sync.json.gz'),
  usageSyncEnabled: z.boolean().default(false),
  usageSyncMode: z.enum(['folder', 'ssh']).default('folder'),
  usageSyncTarget: z.string().max(512).default(''),
  sshHosts: z.array(z.string().max(128)).max(32).default([]),
});
export type SyncConfig = z.infer<typeof SyncConfigSchema>;

export const AiProviderProfileSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  protocol: AiProtocolSchema,
  baseUrl: z.string().url(),
  model: z.string().min(1).max(128),
  reasoningEffort: z.enum(['none', 'low', 'medium', 'high']).optional(),
  hasApiKey: z.boolean().default(false),
});
export type AiProviderProfile = z.infer<typeof AiProviderProfileSchema>;

export const AiAssistConfigSchema = z.object({
  providers: z.array(AiProviderProfileSchema).max(24).default([]),
  defaultProviderId: z.string().max(64).nullable().default(null),
  thinkingTranslatorEnabled: z.boolean().default(false),
  thinkingTranslatorMode: z.enum(['free-gtx', 'free-edge', 'llm']).default('free-gtx'),
  titleTranslatorEnabled: z.boolean().default(false),
  intentPredictorEnabled: z.boolean().default(false),
  promptEnhancerEnabled: z.boolean().default(false),
  targetLocale: LocaleCodeSchema.default('en'),
});
export type AiAssistConfig = z.infer<typeof AiAssistConfigSchema>;

export const ExternalAgentsConfigSchema = z.object({
  enabled: z.boolean().default(true),
  codexEnabled: z.boolean().default(true),
  claudeEnabled: z.boolean().default(true),
  customApiEnabled: z.boolean().default(false),
  companionAdaptersEnabled: z.boolean().default(true),
  wakeupEnabled: z.boolean().default(true),
  maxConcurrentWorkers: z.number().int().min(1).max(16).default(4),
});
export type ExternalAgentsConfig = z.infer<typeof ExternalAgentsConfigSchema>;

export const LocaleConfigSchema = z.object({
  locale: LocalePreferenceSchema.default('auto'),
  translateHostUi: z.boolean().default(false),
  customI18nEnabled: z.boolean().default(true),
});
export type LocaleConfig = z.infer<typeof LocaleConfigSchema>;

export const PacksConfigSchema = z.object({
  activeScenePackId: z.string().max(80).nullable().default(null),
  enabledRulePackIds: z.array(z.string().max(80)).max(32).default([]),
  hotReload: z.boolean().default(true),
});
export type PacksConfig = z.infer<typeof PacksConfigSchema>;

export const UpdatesConfigSchema = z.object({
  channel: UpdateChannelSchema.default('stable'),
  autoCheck: z.boolean().default(true),
  autoRelaunchHost: z.boolean().default(false),
});
export type UpdatesConfig = z.infer<typeof UpdatesConfigSchema>;

export const DesktopPetConfigSchema = z.object({
  enabled: z.boolean().default(false),
  character: DesktopPetCharacterSchema.default('pup'),
  style: z.preprocess((v) => (v === 'domestic' ? 'sync' : v), DesktopPetStyleSchema).default('auto'),
  size: DesktopPetSizeSchema.default('md'),
  anchor: DesktopPetAnchorSchema.default('bottomRight'),
  x: z.number().finite().min(-32768).max(32768).nullable().default(null),
  y: z.number().finite().min(-32768).max(32768).nullable().default(null),
  alwaysOnTop: z.boolean().default(true),
  autoHideOnMirror: z.boolean().default(true),
  showSpeechBubble: z.boolean().default(true),
  clickSound: z.boolean().default(true),
  showMarketTicker: z.boolean().default(false),
  marketPriceOnly: z.boolean().default(false),
  autonomousRoam: z.boolean().default(false),
  smartPresence: z.boolean().default(false),
  temperament: DesktopPetTemperamentSchema.default('calm'),
});
export type DesktopPetConfig = z.infer<typeof DesktopPetConfigSchema>;

export const OasisConfigSchema = z.object({
  version: z.literal(2).default(2),
  scene: ScenePresetSchema.default('studio'),
  locale: LocaleConfigSchema.default({}),
  theme: ThemeConfigSchema.default({}),
  sensory: SensoryConfigSchema.default({}),
  desktopPet: DesktopPetConfigSchema.default({}),
  telemetry: TelemetryConfigSchema.default({}),
  composer: ComposerConfigSchema.default({}),
  accounts: AccountsConfigSchema.default({}),
  proxy: ProxyConfigSchema.default({}),
  sync: SyncConfigSchema.default({}),
  ai: AiAssistConfigSchema.default({}),
  externalAgents: ExternalAgentsConfigSchema.default({}),
  packs: PacksConfigSchema.default({}),
  updates: UpdatesConfigSchema.default({}),
  enabledPackIds: z.record(z.string(), z.boolean()).default({}),
});
export type OasisConfig = z.infer<typeof OasisConfigSchema>;

export const OasisConfigPatchSchema = z.object({
  scene: ScenePresetSchema.optional(),
  locale: LocaleConfigSchema.partial().optional(),
  theme: ThemeConfigSchema.partial()
    .extend({
      params: OklchThemeParamsSchema.partial().optional(),
      resetToNative: z.boolean().optional(),
    })
    .optional(),
  sensory: SensoryConfigSchema.partial().optional(),
  desktopPet: DesktopPetConfigSchema.partial().optional(),
  telemetry: TelemetryConfigSchema.partial().optional(),
  composer: ComposerConfigSchema.partial().optional(),
  accounts: AccountsConfigSchema.partial().optional(),
  proxy: ProxyConfigSchema.partial().optional(),
  sync: SyncConfigSchema.partial().optional(),
  ai: AiAssistConfigSchema.partial().optional(),
  externalAgents: ExternalAgentsConfigSchema.partial().optional(),
  packs: PacksConfigSchema.partial().optional(),
  updates: UpdatesConfigSchema.partial().optional(),
  enabledPackIds: z.record(z.string(), z.boolean()).optional(),
});
export type OasisConfigPatch = z.infer<typeof OasisConfigPatchSchema>;
