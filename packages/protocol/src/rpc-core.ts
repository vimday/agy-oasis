import { z } from 'zod';
import {
  DesktopPetCharacterSchema,
  OasisConfigPatchSchema,
  OasisConfigSchema,
  OklchThemeParamsSchema,
  ScenePresetSchema,
} from './config.js';
import {
  DiagnosticCategorySchema,
  DiagnosticsSnapshotSchema,
} from './diagnostics.js';
import {
  AnyPackSchema,
  CustomCssContentSchema,
  LoadedPackSummarySchema,
  PackIdSchema,
  PackKindSchema,
} from './packs.js';
import { MarketSnapshotSchema } from './market.js';
import {
  FocusJournalStatsSchema,
  OverviewTaskStateSchema,
  QuotaSnapshotSchema,
  SafetyStatsSchema,
  TelemetrySnapshotSchema,
  TurnRecordSchema,
  UsageSummarySchema,
  UsageWindowSchema,
} from './telemetry.js';

export const EmptyParamsSchema = z.object({}).strict().default({});
export const OkResultSchema = z.object({ ok: z.boolean() });
export const GenericRecordSchema = z.record(z.unknown());

export const PianoNoteTupleSchema = z.tuple([
  z.number().int().min(21).max(108),
  z.number().min(0).max(127),
  z.number().min(0).max(30_000),
  z.number().min(10).max(10_000),
]);
export type PianoNoteTuple = z.infer<typeof PianoNoteTupleSchema>;

export const CoreRpcSchemaMap = {
  // 1. Telemetry
  'telemetry.getSnapshot': {
    params: z.object({ conversationId: z.string().optional() }).default({}),
    result: TelemetrySnapshotSchema,
  },
  'telemetry.getUsageSummary': {
    params: z.object({ window: UsageWindowSchema.default('7d') }).default({}),
    result: UsageSummarySchema,
  },
  'telemetry.getQuota': {
    params: z.object({ forceRefresh: z.boolean().optional() }).default({}),
    result: QuotaSnapshotSchema,
  },
  'telemetry.getMarket': {
    params: z.object({ forceRefresh: z.boolean().optional() }).default({}),
    result: MarketSnapshotSchema,
  },
  'telemetry.getRequests': {
    params: z
      .object({
        conversationId: z.string().optional(),
        limit: z.number().int().min(1).max(500).default(100),
        offset: z.number().int().nonnegative().default(0),
      })
      .default({}),
    result: z.object({ items: z.array(TurnRecordSchema), total: z.number().int().nonnegative() }),
  },
  'telemetry.getSafety': { params: EmptyParamsSchema, result: SafetyStatsSchema },
  'telemetry.getFocusJournal': {
    params: z.object({ date: z.string().optional() }).default({}),
    result: FocusJournalStatsSchema,
  },
  'telemetry.getOverview': {
    params: z.object({ conversationId: z.string().min(1) }),
    result: OverviewTaskStateSchema,
  },
  'telemetry.getDiagnostics': {
    params: z
      .object({
        limit: z.number().int().min(1).max(500).optional(),
        category: DiagnosticCategorySchema.optional(),
      })
      .default({}),
    result: DiagnosticsSnapshotSchema,
  },

  // 2. Settings
  'settings.get': { params: EmptyParamsSchema, result: OasisConfigSchema },
  'settings.patch': { params: OasisConfigPatchSchema, result: OasisConfigSchema },
  'settings.setScene': {
    params: z.object({ scene: ScenePresetSchema }),
    result: OasisConfigSchema,
  },
  'settings.reset': {
    params: z.object({ section: z.string().optional() }).default({}),
    result: OasisConfigSchema,
  },
  'settings.export': { params: EmptyParamsSchema, result: z.object({ json: z.string() }) },
  'settings.import': { params: z.object({ json: z.string() }), result: OasisConfigSchema },

  // 3. Theme
  'theme.getCompiledCss': {
    params: z
      .object({
        params: OklchThemeParamsSchema.partial().optional(),
        systemMode: z.enum(['light', 'dark']).optional(),
        applyToHost: z.boolean().optional(),
      })
      .default({}),
    result: z.object({ css: z.string(), hash: z.string() }),
  },
  'theme.listPresets': {
    params: EmptyParamsSchema,
    result: z.object({ presets: z.array(GenericRecordSchema) }),
  },
  'theme.discoverFonts': {
    params: EmptyParamsSchema,
    result: GenericRecordSchema,
  },
  'theme.listCustomCss': {
    params: z.object({ id: PackIdSchema.optional() }).default({}),
    result: z.object({
      themes: z.array(
        z.object({ id: z.string(), name: z.string(), mtimeMs: z.number(), bytes: z.number() }),
      ),
      css: z.string().optional(),
      builtin: z.boolean().optional(),
      builtinCss: z.string().optional(),
    }),
  },
  'theme.saveCustomCss': {
    params: z.object({ id: PackIdSchema, css: CustomCssContentSchema, name: z.string().max(80).optional(), reset: z.boolean().optional() }),
    result: OkResultSchema.extend({ css: z.string().optional() }),
  },
  'theme.deleteCustomCss': { params: z.object({ id: PackIdSchema }), result: OkResultSchema },

  // 4. Sensory
  'sensory.getState': {
    params: EmptyParamsSchema,
    result: z.object({
      muted: z.boolean(),
      mood: z.string(),
      nativeAudioAvailable: z.boolean(),
      screenMirrored: z.boolean(),
    }),
  },
  'sensory.playNote': {
    params: z.object({
      midi: z.number().int().min(21).max(108),
      velocity: z.number().min(0).max(1).default(0.7),
      durationMs: z.number().int().min(20).max(4000).default(280),
    }),
    result: OkResultSchema,
  },
  'sensory.pianoNotes': {
    params: z.object({
      notes: z.array(PianoNoteTupleSchema).min(1).max(64),
      volume: z.number().min(0).max(1).optional(),
    }),
    result: OkResultSchema,
  },
  'sensory.triggerChime': {
    params: z.object({ slot: z.string().min(1).max(32) }),
    result: OkResultSchema,
  },
  'sensory.setMood': {
    params: z.object({ mood: z.string().min(1).max(32), durationMs: z.number().int().optional() }),
    result: OkResultSchema,
  },
  'sensory.setMuted': { params: z.object({ muted: z.boolean() }), result: OkResultSchema },
  'stage.emit': {
    params: z.object({
      event: z.string().min(1).max(80),
      payload: GenericRecordSchema.optional(),
    }),
    result: z.object({
      ok: z.boolean(),
      opened: z.boolean().optional(),
      loaded: z.boolean().optional(),
      targetId: z.string().nullable().optional(),
      reason: z.string().optional(),
    }),
  },

  // 5. Packs
  'packs.list': {
    params: z.object({ kind: PackKindSchema.optional() }).default({}),
    result: z.object({ packs: z.array(LoadedPackSummarySchema) }),
  },
  'packs.reload': {
    params: EmptyParamsSchema,
    result: z.object({ count: z.number().int().nonnegative() }),
  },
  'packs.create': {
    params: z.object({ pack: AnyPackSchema, overwrite: z.boolean().default(false) }),
    result: LoadedPackSummarySchema,
  },
  'packs.toggle': {
    params: z.object({ id: PackIdSchema, enabled: z.boolean() }),
    result: z.object({
      ok: z.boolean(),
      id: PackIdSchema.optional(),
      enabled: z.boolean().optional(),
    }),
  },
  'packs.delete': {
    params: z.object({ kind: PackKindSchema, id: PackIdSchema }),
    result: OkResultSchema,
  },
  'packs.importPrismpet': {
    params: z.object({ sourceDir: z.string().optional(), packId: PackIdSchema.optional() }).default({}),
    result: LoadedPackSummarySchema.extend({
      speciesCount: z.number().int().nonnegative().optional(),
      propsImported: z.number().int().nonnegative().optional(),
      totalSpritesCopied: z.number().int().nonnegative().optional(),
    }),
  },

  // 5b. Studio Snapshot, Rules & System Parity (V7.0)
  'studio.getSnapshot': {
    params: EmptyParamsSchema,
    result: z.record(z.string(), z.unknown()),
  },
  'studio.getPetArt': {
    params: z.object({ char: DesktopPetCharacterSchema.optional(), includeAtlas: z.boolean().optional() }).default({}),
    result: z.object({
      ok: z.boolean(),
      char: z.string().optional(),
      uris: z.record(z.string(), z.string()).optional(),
      poses: z.record(z.string(), z.string()).optional(),
      atlas: z.string().optional(),
      preview: z.string().optional(),
    }),
  },
  'pet.importCustom': {
    params: z.object({
      fileName: z.string().min(1).max(200),
      dataBase64: z.string().min(8).max(22_369_624),
      id: z.string().max(48).optional(),
      name: z.string().max(64).optional(),
      zhName: z.string().max(64).optional(),
      format: z.enum(['auto', 'confirmo', 'codex8x9', 'codex8x11', 'custom']).optional(),
      chromakey: z.enum(['auto', 'magenta', 'none']).optional(),
      cols: z.number().int().min(1).max(32).optional(),
      rows: z.number().int().min(1).max(32).optional(),
      fps: z.number().min(1).max(30).optional(),
      physics: z.enum(['chibi', 'anime', 'realistic', 'rigid']).optional(),
      blendMode: z.enum(['crisp', 'crossfade']).optional(),
    }),
    result: z.object({
      ok: z.boolean(),
      characterId: z.string().optional(),
      manifest: z.unknown().optional(),
      chromakeyApplied: z.boolean().optional(),
      error: z.string().optional(),
    }),
  },
  'pet.deleteCustom': {
    params: z.object({ id: z.string().min(1).max(56) }),
    result: z.object({ ok: z.boolean(), removed: z.string().optional(), error: z.string().optional() }),
  },
  'pet.event': {
    params: z.object({
      kind: z.enum(['poke', 'speech', 'stroll', 'chase', 'trick', 'spin', 'treat', 'dance', 'chat']),
      quip: z.string().max(120).optional(),
      durationMs: z.number().int().min(400).max(8000).optional(),
      humorPct: z.number().int().min(0).max(100).optional(),
    }),
    result: z.object({
      ok: z.boolean(),
      handled: z.boolean().optional(),
      kind: z.string().optional(),
      requestedKind: z.string().optional(),
      convertedTo: z.string().optional(),
      note: z.string().optional(),
      quip: z.string().optional(),
      error: z.string().optional(),
    }),
  },
  'rules.list': {
    params: EmptyParamsSchema,
    result: z.object({ rules: z.array(z.unknown()) }),
  },
  'rules.save': {
    params: z.object({ rules: z.array(z.unknown()) }),
    result: z.object({ ok: z.boolean(), count: z.number().int().nonnegative() }),
  },
  'system.relaunch': {
    params: z.object({ withProxy: z.boolean().optional() }).default({}),
    result: z.object({
      ok: z.boolean(),
      pid: z.number().int().positive().optional(),
      message: z.string().optional(),
      error: z.string().optional(),
    }),
  },
  'system.getVersionInfo': {
    params: z.object({ force: z.boolean().optional(), channel: z.enum(['stable', 'beta']).optional() }).default({}),
    result: z.object({
      ok: z.boolean(),
      currentVersion: z.string(),
      protocolVersion: z.string(),
      nodeVersion: z.string(),
      uptimeSec: z.number().nonnegative(),
      diagnosticsErrors: z.number().int().nonnegative().optional(),
      channel: z.enum(['stable', 'beta']).optional(),
      latestVersion: z.string().nullable().optional(),
      updateAvailable: z.boolean().optional(),
      upToDate: z.boolean().optional(),
      canAutoUpdate: z.boolean().optional(),
      releaseUrl: z.string().optional(),
      releaseNotes: z.string().optional(),
      publishedAt: z.string().optional(),
      checkedAt: z.number().int().nonnegative().optional(),
      updateStatus: z.string().optional(),
      updateError: z.string().optional(),
    }),
  },
} as const;
