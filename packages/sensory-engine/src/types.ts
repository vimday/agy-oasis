import type {
  AcousticEngine,
  BorderBeamPalette,
  EntityMode as ProtocolEntityMode,
  HarmonicScale,
  InstrumentArchetype as ProtocolInstrumentArchetype,
  PianoMelodyLoopMode,
  PianoMelodyTrack,
  PianoMode,
  PianoTypingMode,
  ProgressOrbMode as ProtocolProgressOrbMode,
  ScenePreset,
  SidebarBeamStyle as ProtocolSidebarBeamStyle,
  SpriteTier as ProtocolSpriteTier,
} from '@agy-oasis/protocol';

export type { PianoMelodyLoopMode, PianoMelodyTrack, PianoTypingMode };

export type OasisScenePreset = ScenePreset;

export type VisualizerMode = PianoMode;

export type AcousticTimbre = AcousticEngine | 'grand';

export type HarmonicScaleId = HarmonicScale | 'cPentatonic' | 'dmaj9' | 'fsharpMin9' | 'lydian';

export type BeamPaletteKey = BorderBeamPalette | 'gemini' | 'colorful' | 'neon' | 'accent' | 'quota';

export type QuotaTone = 'ok' | 'warning' | 'critical';

export type SidebarBeamStyle = Exclude<ProtocolSidebarBeamStyle, 'off'>;

export type ProgressOrbMode = ProtocolProgressOrbMode | 'complete' | 'stopped';

export type EntityMode = ProtocolEntityMode;

export type InstrumentArchetype = ProtocolInstrumentArchetype | 'orbital-glass';

export type OrigamiForm = 'cat' | 'crane' | 'fox';

export type SpriteTier = ProtocolSpriteTier;

export type SquadFormation = 'topPlayground' | 'aroundBox' | 'classicPlayhead' | 'subagentOrbit';

export type CompanionPose = 'idle' | 'walk' | 'working' | 'reading' | 'sleep' | 'dragged';

export type MilestoneTheme = 'terrarium' | 'botanical' | 'bookstack';

export type MilestoneAccessoryId = 'none' | 'clover' | 'ribbon' | 'note' | 'bloom' | 'crown' | 'moon';

export type PriorityLevel = 0 | 1 | 2 | 3;

export interface MelodyChordNote {
  midi: number;
  vel?: number;
  delayMs?: number;
  durationMs?: number;
}

export interface VisualizerPulseEvent {
  kind: 'key' | 'send' | 'token' | 'petPaw' | 'petStep' | 'previewChord' | 'melodyStep' | 'melodyPreview';
  xRatio?: number;
  isBlack?: boolean;
  midi?: number;
  special?: 'space' | 'backspace' | 'enter' | null;
  intensity?: number;
  notes?: readonly MelodyChordNote[];
  bypassQuantize?: boolean;
}

export type NativeMidiNoteTuple = readonly [midi: number, velocity: number, delayMs: number, durationMs: number];

export interface NativeAudioRelay {
  (payload: { type: 'pianoNotes'; notes: NativeMidiNoteTuple[]; volume?: number }): void;
}

export interface PianoPalette {
  chassis: string;
  cheekTop: string;
  cheekBot: string;
  rail: string;
  pinDot: string;
  felt: string;
  stringLine: string;
  restTop: string;
  restMid: string;
  restBot: string;
  restLip: string;
  pressTop: string;
  pressMid: string;
  pressBot: string;
  pressLip: string;
  sideShadow: string;
  blackRestTop: string;
  blackRestMid: string;
  blackRestBot: string;
  blackCrown: string;
  blackPressTop: string;
  blackPressMid: string;
  blackPressBot: string;
  blackPressCrown: string;
  hammerShank: string;
  hammerRim: string;
  hammerFelt: string;
  hammerCore: string;
  noteInk: string;
}

export interface CompanionSpriteSet {
  idle: string;
  walk?: string;
  working?: string;
  reading?: string;
  sleep?: string;
  dragged?: string;
}

export interface EntityPackDescriptor {
  id: string;
  name: string;
  tier: SpriteTier;
  species: Record<string, CompanionSpriteSet>;
  milestoneProps?: Partial<Record<MilestoneTheme, Partial<Record<MilestoneAccessoryId, string>>>>;
}

export interface SubagentOrbiter {
  id: string;
  label: string;
  status: 'running' | 'waiting' | 'done' | 'error';
  species?: string;
}

export interface PianoRenderConfig {
  mode: VisualizerMode;
  themeSlug: string;
  isDark: boolean;
  accentHex: string;
  contextPct: number;
  muted?: boolean;
  paletteOverride?: PianoPalette;
  aiWorking?: boolean;
  orbMode?: string;
  locale?: string;
  activeWorkers?: number;
  tokensPerSec?: number;
  ringActive?: boolean;
}
