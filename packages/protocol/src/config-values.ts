export const SCENE_PRESETS = ['zen', 'studio', 'stage'] as const;
export type ScenePreset = (typeof SCENE_PRESETS)[number];

export const LOCALE_CODES = [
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
] as const;
export type LocaleCode = (typeof LOCALE_CODES)[number];

export type LocalePreference = 'auto' | LocaleCode;

export const THEME_PRESET_IDS = [
  'atelier',
  'folio',
  'inkslate',
  'nocturne',
  'monolith',
  'kanso',
  'ocean',
  'flexoki',
  'kanagawa',
  'rams',
  'velvet',
  'prism',
  'celadon',
  'aperture',
  'mist',
  'alabaster',
  'latte',
  'solarized',
  'sakura',
  'porcelain',
  'matcha',
  'washi',
  'travertine',
  'onyx',
  'palenight',
  'oceanic',
  'darker',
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
  'bordeaux',
  'titanium',
] as const;
export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];

export const SURFACE_STYLES = ['layered', 'hairline', 'framed', 'flat'] as const;
export type SurfaceStyle = (typeof SURFACE_STYLES)[number];

export const GLASS_MATERIALS = ['opaque', 'subtle', 'liquid'] as const;
export type GlassMaterial = (typeof GLASS_MATERIALS)[number];

export const AMBIENT_WASHES = ['off', 'subtle', 'luminous'] as const;
export type AmbientWash = (typeof AMBIENT_WASHES)[number];

export const SYNTAX_STYLES = ['preset', 'calm', 'mono'] as const;
export type SyntaxStyle = (typeof SYNTAX_STYLES)[number];

export const COMPOSER_FOCUS_STYLES = ['auto', 'ring', 'line', 'none'] as const;
export type ComposerFocusStyle = (typeof COMPOSER_FOCUS_STYLES)[number];

export const PROSE_ACCENTS = ['minimal', 'balanced', 'editorial'] as const;
export type ProseAccent = (typeof PROSE_ACCENTS)[number];

export const USER_BUBBLE_STYLES = ['editorial', 'rail', 'plinth', 'etched', 'plain'] as const;
export type UserBubbleStyle = (typeof USER_BUBBLE_STYLES)[number];

export function normalizeUserBubbleStyle(raw: unknown): UserBubbleStyle | undefined {
  if (raw === 'editorial' || raw === 'rail' || raw === 'plinth' || raw === 'etched' || raw === 'plain') return raw;
  if (raw === 'prism') return 'editorial';
  if (raw === 'spine') return 'rail';
  if (raw === 'matte') return 'plain';
  return undefined;
}

export const CURRENCY_CODES = [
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
] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

export const SIDEBAR_BEAM_STYLES = [
  'off',
  'sweep',
  'pulse-inner',
  'pulse-outside',
] as const;
export type SidebarBeamStyle = (typeof SIDEBAR_BEAM_STYLES)[number];

export const BORDER_BEAM_PALETTES = [
  'oasis',
  'aurora',
  'amber',
  'emerald',
  'prism',
  'monochrome',
] as const;
export type BorderBeamPalette = (typeof BORDER_BEAM_PALETTES)[number];

export const ACOUSTIC_ENGINES = [
  'off',
  'felt',
  'kalimba',
  'tactile',
  'rain',
  'native-grand',
] as const;
export type AcousticEngine = (typeof ACOUSTIC_ENGINES)[number];

export const AMBIENT_SOUNDSCAPES = [
  'off',
  'brown-noise',
  'rain-window',
  'lofi-warmth',
] as const;
export type AmbientSoundscape = (typeof AMBIENT_SOUNDSCAPES)[number];

export const HARMONIC_SCALES = [
  'chromatic',
  'Dmaj9',
  'F#m9',
  'Cmaj9',
  'Am9',
  'pentatonic',
] as const;
export type HarmonicScale = (typeof HARMONIC_SCALES)[number];

export const ENTITY_MODES = [
  'off',
  'instrument',
  'companion',
  'hybrid',
] as const;
export type EntityMode = (typeof ENTITY_MODES)[number];

export const INSTRUMENT_ARCHETYPES = [
  'orbital-core',
  'kanso-origami',
  'dot-matrix',
  'progress-orb',
] as const;
export type InstrumentArchetype = (typeof INSTRUMENT_ARCHETYPES)[number];

export const ORIGAMI_FORMS = ['cat', 'crane', 'fox'] as const;
export type OrigamiForm = (typeof ORIGAMI_FORMS)[number];

export const SPRITE_TIERS = ['pixel16', 'pixel32', 'hd'] as const;
export type SpriteTier = (typeof SPRITE_TIERS)[number];

export const PIANO_MODES = [
  'off',
  'melodyhop',
  'band',
  'caustic',
  'kintsugi',
  'murmur',
  'pendulum',
  'chladni',
  'origami',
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
] as const;
export type PianoMode = (typeof PIANO_MODES)[number];

export const PIANO_TYPING_MODES = ['keymap', 'melody'] as const;
export type PianoTypingMode = (typeof PIANO_TYPING_MODES)[number];

export const PIANO_MELODY_TRACKS = [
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
] as const;
export type PianoMelodyTrack = (typeof PIANO_MELODY_TRACKS)[number];

export const PIANO_MELODY_LOOP_MODES = ['repeat', 'queue'] as const;
export type PianoMelodyLoopMode = (typeof PIANO_MELODY_LOOP_MODES)[number];

export const AI_PROTOCOLS = [
  'openai',
  'openai-responses',
  'anthropic',
  'gemini',
] as const;
export type AiProtocol = (typeof AI_PROTOCOLS)[number];

export const PROXY_MODES = [
  'direct',
  'system',
  'http',
  'https',
  'socks5',
  'socks5h',
] as const;
export type ProxyMode = (typeof PROXY_MODES)[number];

export const UPDATE_CHANNELS = ['stable', 'beta'] as const;
export type UpdateChannel = (typeof UPDATE_CHANNELS)[number];

export const AI_PERSONA_PET_CHARACTERS = ['claude', 'gemini', 'chatgpt', 'grok'] as const;
export const DESKTOP_PET_CHARACTERS = ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars', ...AI_PERSONA_PET_CHARACTERS] as const;
export type BuiltinDesktopPetCharacter = (typeof DESKTOP_PET_CHARACTERS)[number];
export type CustomDesktopPetCharacter = `custom:${string}`;
export type DesktopPetCharacter = BuiltinDesktopPetCharacter | CustomDesktopPetCharacter;

export const CUSTOM_PET_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
export const CUSTOM_PET_CHARACTER_RE = /^custom:[a-z0-9][a-z0-9_-]{0,47}$/;
const WIN_RESERVED_PET_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const BUILTIN_PET_SET: ReadonlySet<string> = new Set(DESKTOP_PET_CHARACTERS);

export function isBuiltinDesktopPetCharacter(id: string): id is BuiltinDesktopPetCharacter {
  return BUILTIN_PET_SET.has(id);
}

export function isValidCustomPetSlug(slug: string): boolean {
  return CUSTOM_PET_SLUG_RE.test(slug) && !BUILTIN_PET_SET.has(slug) && !WIN_RESERVED_PET_RE.test(slug);
}

export function parseCustomPetSlug(id: string): string | null {
  if (!CUSTOM_PET_CHARACTER_RE.test(id)) return null;
  const slug = id.slice(7);
  return isValidCustomPetSlug(slug) ? slug : null;
}

export function isCustomDesktopPetCharacter(id: string): id is CustomDesktopPetCharacter {
  return parseCustomPetSlug(id) !== null;
}

export const DESKTOP_PET_STYLES = [
  'auto', 'billboard', 'cyber', 'rain', 'noir', 'coat', 'sync', 'glitch', 'hologram',
  'royal', 'knight', 'holiday', 'duo',
  'sailor', 'hoodie', 'r1', 'plush', 'chibi',
  'basalt', 'xenonite', 'eva',
  'tars', 'case', 'endurance',
] as const;
export type DesktopPetStyle = (typeof DESKTOP_PET_STYLES)[number];

export const DESKTOP_PET_SIZES = ['sm', 'md', 'lg', 'xl'] as const;
export type DesktopPetSize = (typeof DESKTOP_PET_SIZES)[number];

export const DESKTOP_PET_ANCHORS = ['bottomRight', 'bottomLeft', 'topRight', 'custom'] as const;
export type DesktopPetAnchor = (typeof DESKTOP_PET_ANCHORS)[number];

export const DESKTOP_PET_TEMPERAMENTS = ['quiet', 'calm', 'playful'] as const;
export type DesktopPetTemperament = (typeof DESKTOP_PET_TEMPERAMENTS)[number];

export const DESKTOP_PET_STYLES_BY_CHARACTER: Readonly<Record<BuiltinDesktopPetCharacter, readonly DesktopPetStyle[]>> = {
  pup: ['auto', 'royal', 'knight', 'holiday', 'duo'],
  golden: ['auto', 'royal', 'knight', 'holiday', 'duo'],
  whale: ['auto', 'sailor', 'hoodie', 'r1', 'plush', 'chibi'],
  rocky: ['auto', 'basalt', 'xenonite', 'eva'],
  joi: ['auto', 'billboard', 'cyber', 'rain', 'noir', 'coat', 'sync', 'glitch', 'hologram'],
  tars: ['auto', 'tars', 'case', 'endurance'],
  claude: ['auto'],
  gemini: ['auto'],
  chatgpt: ['auto'],
  grok: ['auto'],
};

export function isDesktopPetStyleValidForCharacter(
  character: DesktopPetCharacter,
  style: DesktopPetStyle,
): boolean {
  return isBuiltinDesktopPetCharacter(character)
    ? DESKTOP_PET_STYLES_BY_CHARACTER[character].includes(style)
    : style === 'auto';
}
