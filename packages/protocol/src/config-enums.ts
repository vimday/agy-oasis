import { z } from 'zod';
import {
  ACOUSTIC_ENGINES,
  AI_PROTOCOLS,
  AMBIENT_SOUNDSCAPES,
  AMBIENT_WASHES,
  BORDER_BEAM_PALETTES,
  COMPOSER_FOCUS_STYLES,
  CURRENCY_CODES,
  DESKTOP_PET_ANCHORS,
  DESKTOP_PET_CHARACTERS,
  DESKTOP_PET_SIZES,
  DESKTOP_PET_STYLES,
  DESKTOP_PET_TEMPERAMENTS,
  isCustomDesktopPetCharacter,
  type CustomDesktopPetCharacter,
  ENTITY_MODES,
  GLASS_MATERIALS,
  HARMONIC_SCALES,
  INSTRUMENT_ARCHETYPES,
  LOCALE_CODES,
  ORIGAMI_FORMS,
  PIANO_MELODY_LOOP_MODES,
  PIANO_MELODY_TRACKS,
  PIANO_MODES,
  PIANO_TYPING_MODES,
  PROSE_ACCENTS,
  PROXY_MODES,
  SCENE_PRESETS,
  SIDEBAR_BEAM_STYLES,
  SPRITE_TIERS,
  SURFACE_STYLES,
  SYNTAX_STYLES,
  THEME_PRESET_IDS,
  UPDATE_CHANNELS,
  USER_BUBBLE_STYLES,
  normalizeUserBubbleStyle,
} from './config-values.js';

export * from './config-values.js';

export const ScenePresetSchema = z.enum(SCENE_PRESETS);
export const LocaleCodeSchema = z.enum(LOCALE_CODES);
export const LocalePreferenceSchema = z.union([z.literal('auto'), LocaleCodeSchema]);
export const ThemePresetIdSchema = z.enum(THEME_PRESET_IDS);
export const SurfaceStyleSchema = z.enum(SURFACE_STYLES);
export const GlassMaterialSchema = z.enum(GLASS_MATERIALS);
export const AmbientWashSchema = z.enum(AMBIENT_WASHES);
export const SyntaxStyleSchema = z.enum(SYNTAX_STYLES);
export const ComposerFocusStyleSchema = z.enum(COMPOSER_FOCUS_STYLES);
export const ProseAccentSchema = z.enum(PROSE_ACCENTS);
export const UserBubbleStyleSchema = z.preprocess(
  (v) => normalizeUserBubbleStyle(v) ?? v,
  z.enum(USER_BUBBLE_STYLES),
);
export const CurrencyCodeSchema = z.enum(CURRENCY_CODES);
export const SidebarBeamStyleSchema = z.enum(SIDEBAR_BEAM_STYLES);
export const BorderBeamPaletteSchema = z.enum(BORDER_BEAM_PALETTES);
export const AcousticEngineSchema = z.enum(ACOUSTIC_ENGINES);
export const AmbientSoundscapeSchema = z.enum(AMBIENT_SOUNDSCAPES);
export const HarmonicScaleSchema = z.enum(HARMONIC_SCALES);
export const EntityModeSchema = z.enum(ENTITY_MODES);
export const InstrumentArchetypeSchema = z.enum(INSTRUMENT_ARCHETYPES);
export const OrigamiFormSchema = z.enum(ORIGAMI_FORMS);
export const SpriteTierSchema = z.enum(SPRITE_TIERS);
export const PianoModeSchema = z.enum(PIANO_MODES);
export const PianoTypingModeSchema = z.enum(PIANO_TYPING_MODES);
export const PianoMelodyTrackSchema = z.enum(PIANO_MELODY_TRACKS);
export const PianoMelodyLoopModeSchema = z.enum(PIANO_MELODY_LOOP_MODES);
export const AiProtocolSchema = z.enum(AI_PROTOCOLS);
export const ProxyModeSchema = z.enum(PROXY_MODES);
export const UpdateChannelSchema = z.enum(UPDATE_CHANNELS);
export const BuiltinDesktopPetCharacterSchema = z.enum(DESKTOP_PET_CHARACTERS);
export const CustomDesktopPetCharacterSchema = z
  .string()
  .refine(isCustomDesktopPetCharacter, {
    message: 'Invalid custom desktop pet character (expected custom:<id>)',
  }) as z.ZodType<CustomDesktopPetCharacter>;
export const DesktopPetCharacterSchema = z.union([
  BuiltinDesktopPetCharacterSchema,
  CustomDesktopPetCharacterSchema,
]);
export const DesktopPetStyleSchema = z.enum(DESKTOP_PET_STYLES);
export const DesktopPetSizeSchema = z.enum(DESKTOP_PET_SIZES);
export const DesktopPetAnchorSchema = z.enum(DESKTOP_PET_ANCHORS);
export const DesktopPetTemperamentSchema = z.enum(DESKTOP_PET_TEMPERAMENTS);
