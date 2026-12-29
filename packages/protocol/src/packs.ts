import { z } from 'zod';
import {
  AcousticEngineSchema,
  HarmonicScaleSchema,
  OklchThemeParamsSchema,
  OasisConfigPatchSchema,
  ScenePresetSchema,
  SpriteTierSchema,
} from './config.js';
import { HookEventNameSchema } from './hooks.js';
import { isSafePackId, isSafeRelativePath } from './path-guards.js';

export const PACK_MAX_JSON_BYTES = 262_144 as const; // 256 KiB
export const PACK_MAX_ASSET_BYTES = 4 * 1024 * 1024; // 4 MiB
export const CUSTOM_CSS_MAX_BYTES = 262_144 as const; // 256 KiB
export const CUSTOM_CSS_MAX_THEMES = 50 as const;

const utf8Encoder = new TextEncoder();

export function utf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).byteLength;
}

export const CustomCssContentSchema = z
  .string()
  .refine((s) => utf8ByteLength(s) <= CUSTOM_CSS_MAX_BYTES, {
    message: `Custom CSS exceeds ${CUSTOM_CSS_MAX_BYTES} UTF-8 byte limit`,
  });

export const PackKindSchema = z.enum([
  'entity',
  'sound',
  'theme',
  'scene',
  'rules',
]);
export type PackKind = z.infer<typeof PackKindSchema>;

export const PackIdSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isSafePackId, {
    message: 'Pack id must be lowercase alphanumeric with ._- and no path traversal',
  });

export const SafeRelativeAssetPathSchema = z
  .string()
  .min(1)
  .max(260)
  .refine(isSafeRelativePath, {
    message: 'Asset path must be a safe relative POSIX path without traversal',
  });

const IMAGE_ASSET_RE = /\.(png|webp|svg|gif|jpg|jpeg)$/i;
const AUDIO_ASSET_RE = /\.(wav|ogg|mp3|m4a|flac|webm)$/i;
const CSS_ASSET_RE = /\.css$/i;

export const SafeImageAssetPathSchema = SafeRelativeAssetPathSchema.refine(
  (p) => IMAGE_ASSET_RE.test(p),
  { message: 'Image asset must end in .png, .webp, .svg, .gif, .jpg, or .jpeg' },
);

export const SafeAudioAssetPathSchema = SafeRelativeAssetPathSchema.refine(
  (p) => AUDIO_ASSET_RE.test(p),
  { message: 'Audio asset must end in .wav, .ogg, .mp3, .m4a, .flac, or .webm' },
);

export const SafeCssAssetPathSchema = SafeRelativeAssetPathSchema.refine(
  (p) => CSS_ASSET_RE.test(p),
  { message: 'CSS asset must end in .css' },
);

export const PackMetaSchema = z.object({
  id: PackIdSchema,
  name: z.string().min(1).max(80),
  version: z.string().regex(/^\d+\.\d+\.\d+([-.][a-zA-Z0-9.]+)?$/).default('1.0.0'),
  author: z.string().max(80).optional(),
  description: z.string().max(400).optional(),
  license: z.string().max(40).optional(),
  tags: z.array(z.string().max(32)).max(12).optional(),
});
export type PackMeta = z.infer<typeof PackMetaSchema>;

export const EntityAnimationStateSchema = z.object({
  sprite: SafeImageAssetPathSchema,
  frames: z.number().int().min(1).max(128).default(1),
  loop: z.boolean().default(true),
  fps: z.number().min(1).max(30).optional(),
  anchorY: z.number().min(-64).max(64).default(0),
});
export type EntityAnimationState = z.infer<typeof EntityAnimationStateSchema>;

export const EntityPackSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    kind: z.literal('entity'),
    meta: PackMetaSchema,
    archetype: z.enum(['companion', 'instrument']).default('companion'),
    tier: SpriteTierSchema.default('pixel32'),
    frameWidth: z.number().int().min(8).max(512).default(32),
    frameHeight: z.number().int().min(8).max(512).default(32),
    fps: z.number().min(1).max(30).default(8),
    collisionRadius: z.number().min(6).max(128).default(20),
    states: z.record(z.string().min(1).max(32), EntityAnimationStateSchema).refine(
      (s) => Object.keys(s).length > 0 && Object.keys(s).length <= 32,
      { message: 'EntityPack must define between 1 and 32 animation states' },
    ),
    palette: z.record(z.string().max(32), z.string().max(32)).optional(),
    prismpetImported: z.boolean().optional(),
  })
  .strict();
export type EntityPack = z.infer<typeof EntityPackSchema>;

export const SoundSampleEntrySchema = z.object({
  file: SafeAudioAssetPathSchema,
  gain: z.number().min(0).max(2).default(1),
  pitchJitter: z.number().min(0).max(0.25).default(0),
});
export type SoundSampleEntry = z.infer<typeof SoundSampleEntrySchema>;

export const SoundPackSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    kind: z.literal('sound'),
    meta: PackMetaSchema,
    engine: AcousticEngineSchema.default('felt'),
    harmonicScale: HarmonicScaleSchema.default('Dmaj9'),
    samples: z.record(z.string().min(1).max(32), SoundSampleEntrySchema).optional(),
    synthParams: z
      .object({
        attackMs: z.number().min(1).max(500).default(8),
        decayMs: z.number().min(10).max(4000).default(420),
        brightness: z.number().min(0).max(1).default(0.45),
        reverbMix: z.number().min(0).max(1).default(0.25),
      })
      .optional(),
  })
  .strict();
export type SoundPack = z.infer<typeof SoundPackSchema>;

export const ThemePackSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    kind: z.literal('theme'),
    meta: PackMetaSchema,
    params: OklchThemeParamsSchema,
    customCssFile: SafeCssAssetPathSchema.optional(),
    customCssInline: CustomCssContentSchema.optional(),
  })
  .strict();
export type ThemePack = z.infer<typeof ThemePackSchema>;

export const ScenePackSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    kind: z.literal('scene'),
    meta: PackMetaSchema,
    basePreset: ScenePresetSchema.default('studio'),
    overrides: OasisConfigPatchSchema.default({}),
  })
  .strict();
export type ScenePack = z.infer<typeof ScenePackSchema>;

export const RuleConditionSchema = z
  .object({
    event: z.union([HookEventNameSchema, z.literal('*')]).default('*'),
    toolNamePattern: z.string().max(120).optional(),
    minDurationMs: z.number().int().nonnegative().optional(),
    minCtxPct: z.number().min(0).max(100).optional(),
    maxCtxPct: z.number().min(0).max(100).optional(),
    hasError: z.boolean().optional(),
    quietHours: z
      .object({
        startHour: z.number().int().min(0).max(23),
        endHour: z.number().int().min(0).max(23),
      })
      .optional(),
  })
  .strict();
export type RuleCondition = z.infer<typeof RuleConditionSchema>;

export const RuleActionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('pulse'),
      color: z.string().max(32).optional(),
      intensity: z.number().min(0.1).max(2).default(1),
    })
    .strict(),
  z
    .object({
      type: z.literal('chime'),
      slot: z.string().min(1).max(32).default('complete'),
      gain: z.number().min(0).max(1).default(0.5),
    })
    .strict(),
  z
    .object({
      type: z.literal('pianoArpeggio'),
      notes: z.array(z.number().int().min(21).max(108)).min(1).max(12),
    })
    .strict(),
  z
    .object({
      type: z.literal('notify'),
      title: z.string().min(1).max(80),
      body: z.string().max(240),
    })
    .strict(),
  z
    .object({
      type: z.literal('setMood'),
      mood: z.string().min(1).max(32),
      durationMs: z.number().int().min(200).max(30_000).default(2400),
    })
    .strict(),
  z
    .object({
      type: z.literal('switchScene'),
      scene: ScenePresetSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('webhook'),
      url: z.string().url().max(512).refine((u) => u.startsWith('https://'), {
        message: 'Webhook URL must use https://',
      }),
      label: z.string().max(80).optional(),
    })
    .strict(),
]);
export type RuleAction = z.infer<typeof RuleActionSchema>;

export const RuleBindingSchema = z
  .object({
    id: PackIdSchema,
    name: z.string().min(1).max(80),
    enabled: z.boolean().default(true),
    cooldownMs: z.number().int().min(0).max(3_600_000).default(3000),
    when: RuleConditionSchema,
    then: z.array(RuleActionSchema).min(1).max(8),
  })
  .strict();
export type RuleBinding = z.infer<typeof RuleBindingSchema>;

export const RulesPackSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    kind: z.literal('rules'),
    meta: PackMetaSchema,
    rules: z.array(RuleBindingSchema).max(64),
  })
  .strict();
export type RulesPack = z.infer<typeof RulesPackSchema>;

export const AnyPackSchema = z.discriminatedUnion('kind', [
  EntityPackSchema,
  SoundPackSchema,
  ThemePackSchema,
  ScenePackSchema,
  RulesPackSchema,
]);
export type AnyPack = z.infer<typeof AnyPackSchema>;

export const LoadedPackSummarySchema = z.object({
  id: PackIdSchema,
  kind: PackKindSchema,
  name: z.string(),
  version: z.string(),
  sourcePath: z.string(),
  mtimeMs: z.number().nonnegative(),
  valid: z.boolean(),
  errors: z.array(z.string()).optional(),
});
export type LoadedPackSummary = z.infer<typeof LoadedPackSummarySchema>;

export function assertPackJsonByteLimit(raw: string | Uint8Array): void {
  const bytes =
    typeof raw === 'string' ? utf8ByteLength(raw) : raw.byteLength;
  if (bytes > PACK_MAX_JSON_BYTES) {
    throw new Error(
      `Pack JSON exceeds ${PACK_MAX_JSON_BYTES} byte limit (${bytes} bytes)`,
    );
  }
}
