import { z } from 'zod';

export const ScenePresetSchema = z.enum(['zen', 'studio', 'stage']);
export type ScenePreset = z.infer<typeof ScenePresetSchema>;

export const LocaleCodeSchema = z.enum([
  'zh-CN',
  'zh-TW',
  'en',
  'fr',
  'ja',
  'ko',
  'de',
  'es',
  'ru',
  'vi',
  'pt-BR',
  'tr',
  'th',
]);
export type LocaleCode = z.infer<typeof LocaleCodeSchema>;

export const LocalePreferenceSchema = z.union([z.literal('auto'), LocaleCodeSchema]);
export type LocalePreference = z.infer<typeof LocalePreferenceSchema>;

export const ThemePresetIdSchema = z.enum([
  'mist',
  'alabaster',
  'latte',
  'solarized',
  'sakura',
  'porcelain',
  'matcha',
  'moss',
  'obsidian',
  'vesper',
  'spacewalk',
  'cyberpunk',
  'dracula',
  'tokyonight',
  'nord',
  'catppuccin',
  'gruvbox',
  'rosepine',
  'carbon',
  'verdigris',
]);
export type ThemePresetId = z.infer<typeof ThemePresetIdSchema>;

export const CurrencyCodeSchema = z.enum([
  'USD',
  'CNY',
  'EUR',
  'GBP',
  'JPY',
  'KRW',
  'TWD',
  'HKD',
  'SGD',
  'AUD',
  'CAD',
  'CHF',
  'INR',
  'BRL',
  'VND',
  'TRY',
]);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const SidebarBeamStyleSchema = z.enum([
  'off',
  'sweep',
  'pulse-inner',
  'pulse-outside',
]);
export type SidebarBeamStyle = z.infer<typeof SidebarBeamStyleSchema>;

export const BorderBeamPaletteSchema = z.enum([
  'oasis',
  'aurora',
  'amber',
  'emerald',
  'prism',
  'monochrome',
]);
export type BorderBeamPalette = z.infer<typeof BorderBeamPaletteSchema>;

export const AcousticEngineSchema = z.enum([
  'off',
  'felt',
  'kalimba',
  'tactile',
  'rain',
  'native-grand',
]);
export type AcousticEngine = z.infer<typeof AcousticEngineSchema>;

export const HarmonicScaleSchema = z.enum([
  'chromatic',
  'Dmaj9',
  'F#m9',
  'Cmaj9',
  'Am9',
  'pentatonic',
]);
export type HarmonicScale = z.infer<typeof HarmonicScaleSchema>;

export const EntityModeSchema = z.enum([
  'off',
  'instrument',
  'companion',
  'hybrid',
]);
export type EntityMode = z.infer<typeof EntityModeSchema>;

export const InstrumentArchetypeSchema = z.enum([
  'orbital-core',
  'kanso-origami',
  'dot-matrix',
  'progress-orb',
]);
export type InstrumentArchetype = z.infer<typeof InstrumentArchetypeSchema>;

export const OrigamiFormSchema = z.enum(['cat', 'crane', 'fox']);
export type OrigamiForm = z.infer<typeof OrigamiFormSchema>;

export const SpriteTierSchema = z.enum(['pixel16', 'pixel32', 'hd']);
export type SpriteTier = z.infer<typeof SpriteTierSchema>;

export const PianoModeSchema = z.enum([
  'off',
  'melodyhop',
  'band',
  'caustic',
  'kintsugi',
  'murmur',
  'celestial',
  'koi',
  'arcade',
  'ferro',
  'duel',
  'cyberrun',
  'piano',
  'spectrum',
  'pulse',
  'spacewalk',
  'cyberpunk',
]);
export type PianoMode = z.infer<typeof PianoModeSchema>;

export const PianoTypingModeSchema = z.enum(['keymap', 'melody']);
export type PianoTypingMode = z.infer<typeof PianoTypingModeSchema>;

export const PianoMelodyTrackSchema = z.enum([
  'nocturne',
  'antigravity',
  'clair-de-lune',
  'gymnopedie',
  'canon',
  'fur-elise',
  'moonlight',
  'minuet',
  'prelude-c',
  'gnossienne',
]);
export type PianoMelodyTrack = z.infer<typeof PianoMelodyTrackSchema>;

export const PianoMelodyLoopModeSchema = z.enum(['repeat', 'queue']);
export type PianoMelodyLoopMode = z.infer<typeof PianoMelodyLoopModeSchema>;

export const AiProtocolSchema = z.enum([
  'openai',
  'openai-responses',
  'anthropic',
  'gemini',
]);
export type AiProtocol = z.infer<typeof AiProtocolSchema>;

export const ProxyModeSchema = z.enum([
  'direct',
  'system',
  'http',
  'https',
  'socks5',
  'socks5h',
]);
export type ProxyMode = z.infer<typeof ProxyModeSchema>;
