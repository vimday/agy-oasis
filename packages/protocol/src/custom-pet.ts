import { z } from 'zod';
import { CUSTOM_PET_SLUG_RE, isValidCustomPetSlug } from './config-values.js';
import { isSafeRelativePath } from './path-guards.js';

export const CUSTOM_PET_MAX_COUNT = 50 as const;
export const CUSTOM_PET_MAX_MANIFEST_BYTES = 262_144 as const; // 256 KiB
export const CUSTOM_PET_MAX_ATLAS_BYTES = 8 * 1024 * 1024;     // 8 MiB
export const CUSTOM_PET_MAX_ZIP_BYTES = 16 * 1024 * 1024;      // 16 MiB
export const CUSTOM_PET_MAX_ZIP_ENTRIES = 32 as const;
export const CUSTOM_PET_MAX_DIMENSION = 4096 as const;
export const CUSTOM_PET_MAX_PIXELS = 16_777_216 as const;      // 4096 * 4096

const WIN_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export const OasisPetIdSchema = z.string().refine(
  (s) => CUSTOM_PET_SLUG_RE.test(s) && !WIN_RESERVED_RE.test(s),
  { message: 'Pet manifest id must match ^[a-z0-9][a-z0-9_-]{0,47}$ and not be reserved' },
);

export const CustomPetSlugSchema = z.string().refine(isValidCustomPetSlug, {
  message: 'Custom pet id must match ^[a-z0-9][a-z0-9_-]{0,47}$ and not collide with built-in or reserved names',
});

export const OasisPetBlendModeSchema = z.enum(['crisp', 'crossfade']);
export type OasisPetBlendMode = z.infer<typeof OasisPetBlendModeSchema>;

export const OasisPetPhysicsSchema = z.enum(['chibi', 'anime', 'realistic', 'rigid']);
export type OasisPetPhysics = z.infer<typeof OasisPetPhysicsSchema>;

export const OasisPetSourceFormatSchema = z.enum([
  'oasis-8x8', 'confirmo-8x7', 'codex-8x9', 'codex-8x11', 'custom-grid',
]);
export type OasisPetSourceFormat = z.infer<typeof OasisPetSourceFormatSchema>;

export const OasisPetLoopModeSchema = z.enum(['loop', 'pingpong', 'oneshot']);
export type OasisPetLoopMode = z.infer<typeof OasisPetLoopModeSchema>;

export const OasisPetStateAnimSchema = z.object({
  row: z.number().int().min(0).max(31),
  frames: z.number().int().min(1).max(32),
  startCol: z.number().int().min(0).max(31).default(0),
  fps: z.number().min(1).max(30).default(8),
  loop: z.boolean().default(true),
  mode: OasisPetLoopModeSchema.optional(),
  flipX: z.boolean().optional(),
  stridePx: z.number().min(4).max(256).optional(),
}).transform((s) => ({ ...s, mode: s.mode ?? (s.loop ? 'loop' : 'oneshot') }));
export type OasisPetStateAnim = z.infer<typeof OasisPetStateAnimSchema>;

const QuipListSchema = z.array(z.string().trim().min(1).max(120)).max(24);
export const OasisPetQuipsSchema = z.object({
  idle: QuipListSchema.optional(),
  working: QuipListSchema.optional(),
  reading: QuipListSchema.optional(),
  waiting: QuipListSchema.optional(),
  happy: QuipListSchema.optional(),
  excited: QuipListSchema.optional(),
  sleep: QuipListSchema.optional(),
  sleepy: QuipListSchema.optional(),
  error: QuipListSchema.optional(),
  angry: QuipListSchema.optional(),
  drag: QuipListSchema.optional(),
  dragging: QuipListSchema.optional(),
  click: QuipListSchema.optional(),
  trick: QuipListSchema.optional(),
  dance: QuipListSchema.optional(),
  squeeze: QuipListSchema.optional(),
  dizzy: QuipListSchema.optional(),
  scroll: QuipListSchema.optional(),
  spontaneous: QuipListSchema.optional(),
  zh: z.record(z.string().max(24), QuipListSchema).optional(),
}).strict();
export type OasisPetQuips = z.infer<typeof OasisPetQuipsSchema>;

const SafeAtlasRelPathSchema = z.string().min(1).max(128).refine(
  (p) => isSafeRelativePath(p) && /\.(?:png|webp)$/i.test(p),
  { message: 'Atlas path must be a safe relative .png or .webp path' },
);

export const OasisPetManifestSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: OasisPetIdSchema,
  name: z.string().trim().min(1).max(64),
  zhName: z.string().trim().min(1).max(64).optional(),
  description: z.string().trim().max(240).optional(),
  sourceFormat: OasisPetSourceFormatSchema.default('custom-grid'),
  atlas: SafeAtlasRelPathSchema,
  preview: SafeAtlasRelPathSchema.optional(),
  cols: z.number().int().min(1).max(32),
  rows: z.number().int().min(1).max(32),
  frameWidth: z.number().int().min(8).max(1024),
  frameHeight: z.number().int().min(8).max(1024),
  facing: z.enum(['left', 'right']).default('right'),
  stridePx: z.number().min(4).max(256).default(44),
  states: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,23}$/), OasisPetStateAnimSchema)
    .refine((s) => Boolean(s.idle), { message: 'states.idle is required' }),
  blendMode: OasisPetBlendModeSchema.default('crisp'),
  physics: OasisPetPhysicsSchema.default('chibi'),
  chromakeyApplied: z.enum(['none', 'magenta']).default('none'),
  quips: OasisPetQuipsSchema.optional(),
  createdAt: z.string().max(64).optional(),
}).superRefine((m, ctx) => {
  for (const [k, st] of Object.entries(m.states)) {
    if (st.row >= m.rows) ctx.addIssue({ code: 'custom', path: ['states', k, 'row'], message: 'row >= rows' });
    if (st.startCol + st.frames > m.cols) ctx.addIssue({ code: 'custom', path: ['states', k, 'frames'], message: 'startCol + frames > cols' });
  }
});
export type OasisPetManifest = z.infer<typeof OasisPetManifestSchema>;

export interface CustomDesktopPetSummary {
  readonly id: string; // slug without `custom:` prefix
  readonly characterId: `custom:${string}`;
  readonly name: string;
  readonly zhName?: string;
  readonly description?: string;
  readonly sourceFormat: OasisPetSourceFormat;
  readonly cols: number;
  readonly rows: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly facing?: 'left' | 'right';
  readonly blendMode: OasisPetBlendMode;
  readonly physics: OasisPetPhysics;
  readonly atlasUrl: string;
  readonly previewUrl: string;
  readonly states: Readonly<Record<string, OasisPetStateAnim>>;
  readonly quips?: OasisPetQuips;
}
