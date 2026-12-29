import type {
  CustomDesktopPetSummary,
  DesktopPetConfig,
  OasisPetBlendMode,
  OasisPetManifest,
  OasisPetPhysics,
} from '@agy-oasis/protocol/browser';

export interface DesktopPetBondEntry {
  readonly xp: number;
  readonly level: number;
  readonly nextLevelXp: number | null;
  readonly interactions: number;
}

export interface DesktopPetBondState {
  readonly activeCharacter: DesktopPetConfig['character'];
  readonly level: number;
  readonly xp: number;
  readonly nextLevelXp: number | null;
  readonly interactions: number;
  readonly humorPct: number;
  readonly firstSeenDate?: string;
  readonly activeDays?: number;
  readonly byCharacter: Readonly<Record<string, DesktopPetBondEntry>>;
}

export type StudioCustomPetEntry = CustomDesktopPetSummary;

export interface StudioPetAtlasInfo {
  readonly atlasUrl: string;
  readonly manifest: OasisPetManifest;
}

export interface StudioPetSpriteSheet {
  readonly url: string;
  readonly cols: number;
  readonly rows: number;
  readonly row: number;
  readonly startCol?: number;
  readonly frames: number;
  readonly fps: number;
  readonly frameWidth?: number;
  readonly frameHeight?: number;
  readonly flipX?: boolean;
  readonly loop: 'loop' | 'pingpong' | 'oneshot';
  readonly blendMode: OasisPetBlendMode;
}

export interface StudioCustomPetImportPayload {
  readonly fileName: string;
  readonly dataBase64: string;
  readonly id?: string;
  readonly name?: string;
  readonly zhName?: string;
  readonly physics?: OasisPetPhysics;
  readonly blendMode?: OasisPetBlendMode;
  readonly fps?: number;
}

export interface StudioCustomPetImportResult {
  readonly ok: boolean;
  readonly characterId?: string;
  readonly manifest?: OasisPetManifest;
  readonly chromakeyApplied?: boolean;
  readonly error?: string;
}
