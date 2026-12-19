import { existsSync, lstatSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import {
  EntityPackSchema,
  isSafePackId,
  PACK_MAX_ASSET_BYTES,
  type EntityAnimationState,
  type EntityPack,
} from '@agy-oasis/protocol';
import {
  atomicWriteFile,
  readFileNoFollow,
  resolveConfinedPath,
  SECURE_DIR_MODE,
  SECURE_FILE_MODE,
} from './atomic-fs.js';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const PRISMPET_STATE_MAP: readonly { file: string; oasisState: string; fps: number; loop: boolean }[] = [
  { file: 'idle.png', oasisState: 'idle', fps: 6, loop: true },
  { file: 'walk.png', oasisState: 'walk', fps: 8, loop: true },
  { file: 'working.png', oasisState: 'working', fps: 10, loop: true },
  { file: 'reading.png', oasisState: 'reading', fps: 7, loop: true },
  { file: 'sleep.png', oasisState: 'sleep', fps: 4, loop: true },
  { file: 'dragged.png', oasisState: 'dragged', fps: 8, loop: true },
];

export interface PrismPetImportOptions {
  sourceDir?: string;
  species?: string;
  packId?: string;
  displayName?: string;
  tier?: 'pixel16' | 'pixel32' | 'hd';
}

export interface PrismPetImportResult {
  pack: EntityPack;
  packDir: string;
  manifestPath: string;
  importedStates: string[];
  batch: boolean;
  importedPacks: EntityPack[];
  speciesIds: string[];
  propsPack: EntityPack | null;
  propsImported: string[];
  totalSpritesCopied: number;
}

function isValidPngBuffer(buf: Buffer): boolean {
  return buf.length >= PNG_MAGIC.length && buf.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC);
}

function hasDirectSpriteFiles(dir: string): boolean {
  return PRISMPET_STATE_MAP.some((m) => existsSync(join(dir, m.file)));
}

function listSpeciesSubdirs(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.') && hasDirectSpriteFiles(join(dir, e.name)))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

/**
 * Auto-detects the default local PrismPet assets directory (`~/Downloads/antigravity-prismpet/assets`).
 */
export function detectDefaultPrismPetAssetsDir(home = homedir(), env: NodeJS.ProcessEnv = process.env): string | null {
  const candidates = [
    env.PRISMPET_ASSETS_DIR?.trim(),
    join(home, 'Downloads', 'antigravity-prismpet', 'assets'),
    join(home, 'Downloads', 'antigravity-prismpet', 'assets', 'sprites'),
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    const resolved = resolve(dir);
    if (!existsSync(resolved)) continue;
    try {
      if (!lstatSync(resolved).isDirectory()) continue;
    } catch { continue; }
    if (
      existsSync(join(resolved, 'sprites')) && listSpeciesSubdirs(join(resolved, 'sprites')).length > 0 ||
      listSpeciesSubdirs(resolved).length > 0 ||
      hasDirectSpriteFiles(resolved)
    ) {
      return resolved;
    }
  }
  return null;
}

function importSingleSpecies(
  entitiesDir: string,
  savePackFn: (pack: EntityPack) => { manifestPath: string },
  speciesDir: string,
  rawSpeciesName: string,
  options: { packId?: string; displayName?: string; tier?: 'pixel16' | 'pixel32' | 'hd' },
): { pack: EntityPack; packDir: string; manifestPath: string; importedStates: string[] } {
  const cleanSpecies = rawSpeciesName.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  const packId = options.packId || `prismpet-${cleanSpecies}`;
  if (!isSafePackId(packId)) throw new Error(`Invalid target packId: ${packId}`);

  const packDir = resolveConfinedPath(entitiesDir, packId, { mustExist: false, allowSymlink: false });
  mkdirSync(join(packDir, 'sprites'), { recursive: true, mode: SECURE_DIR_MODE });

  const states: Record<string, EntityAnimationState> = {};
  const importedStates: string[] = [];

  for (const mapping of PRISMPET_STATE_MAP) {
    const srcPath = join(speciesDir, mapping.file);
    if (!existsSync(srcPath)) continue;
    const bytes = readFileNoFollow(srcPath, { maxBytes: PACK_MAX_ASSET_BYTES, rootDir: speciesDir });
    if (!isValidPngBuffer(bytes)) throw new Error(`Invalid PNG header in PrismPet sprite: ${mapping.file}`);
    const destRel = `sprites/${mapping.file}`;
    const destPath = resolveConfinedPath(packDir, destRel, { mustExist: false, allowSymlink: false });
    atomicWriteFile(destPath, bytes, { mode: SECURE_FILE_MODE, dirMode: SECURE_DIR_MODE });
    states[mapping.oasisState] = { sprite: destRel, frames: 1, loop: mapping.loop, fps: mapping.fps, anchorY: 0 };
    importedStates.push(mapping.oasisState);
  }

  if (importedStates.length === 0) throw new Error(`No PrismPet sprite PNGs found in ${speciesDir}`);

  const tier = options.tier ?? 'hd';
  const frameDim = tier === 'pixel16' ? 16 : tier === 'pixel32' ? 32 : 128;
  const display = options.displayName || `PrismPet ${cleanSpecies.charAt(0).toUpperCase()}${cleanSpecies.slice(1)}`;
  const entityPack: EntityPack = EntityPackSchema.parse({
    schemaVersion: 1,
    kind: 'entity',
    meta: {
      id: packId,
      name: display,
      version: '1.0.0',
      author: 'PrismPet Import',
      description: `Imported from PrismPet sprites (${importedStates.join(', ')})`,
      tags: ['prismpet', 'imported', 'companion'],
    },
    archetype: 'companion',
    tier,
    frameWidth: frameDim,
    frameHeight: frameDim,
    fps: 8,
    collisionRadius: 20,
    states,
    prismpetImported: true,
  });

  const { manifestPath } = savePackFn(entityPack);
  return { pack: entityPack, packDir, manifestPath, importedStates };
}

function importPropsDirectory(
  entitiesDir: string,
  savePackFn: (pack: EntityPack) => { manifestPath: string },
  propsDir: string,
): { propsPack: EntityPack; propsImported: string[] } | null {
  if (!existsSync(propsDir)) return null;
  let pngFiles: string[];
  try {
    pngFiles = readdirSync(propsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.isSymbolicLink() && /\.png$/i.test(e.name))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 32);
  } catch {
    return null;
  }
  if (!pngFiles.length) return null;

  const packId = 'prismpet-props';
  const packDir = resolveConfinedPath(entitiesDir, packId, { mustExist: false, allowSymlink: false });
  mkdirSync(join(packDir, 'props'), { recursive: true, mode: SECURE_DIR_MODE });

  const states: Record<string, EntityAnimationState> = {};
  const propsImported: string[] = [];

  for (const file of pngFiles) {
    const srcPath = join(propsDir, file);
    const bytes = readFileNoFollow(srcPath, { maxBytes: PACK_MAX_ASSET_BYTES, rootDir: propsDir });
    if (!isValidPngBuffer(bytes)) continue;
    const stateKey = file.replace(/\.png$/i, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 32);
    if (!stateKey) continue;
    const destRel = `props/${file}`;
    const destPath = resolveConfinedPath(packDir, destRel, { mustExist: false, allowSymlink: false });
    atomicWriteFile(destPath, bytes, { mode: SECURE_FILE_MODE, dirMode: SECURE_DIR_MODE });
    states[stateKey] = { sprite: destRel, frames: 1, loop: false, fps: 1, anchorY: 0 };
    propsImported.push(stateKey);
  }
  if (!propsImported.length) return null;

  const propsPack = EntityPackSchema.parse({
    schemaVersion: 1,
    kind: 'entity',
    meta: {
      id: packId,
      name: 'PrismPet Terrarium Props',
      version: '1.0.0',
      author: 'PrismPet Import',
      description: `Imported ${propsImported.length} PrismPet HD props (${propsImported.join(', ')})`,
      tags: ['prismpet', 'imported', 'props', 'terrarium'],
    },
    archetype: 'companion',
    tier: 'hd',
    frameWidth: 128,
    frameHeight: 128,
    fps: 1,
    collisionRadius: 16,
    states,
    prismpetImported: true,
  });
  savePackFn(propsPack);
  return { propsPack, propsImported };
}

/**
 * Supports BOTH single-species PrismPet folder import AND automatic 20-species + 12-props
 * batch import when pointed at `.../assets` or `.../assets/sprites`.
 */
export function importPrismPetSpritesIntoDir(
  entitiesDir: string,
  savePackFn: (pack: EntityPack) => { manifestPath: string },
  options: PrismPetImportOptions,
): PrismPetImportResult {
  const rawSource = options.sourceDir?.trim() || detectDefaultPrismPetAssetsDir();
  if (!rawSource) throw new Error('PrismPet assets directory not found');
  const baseDir = resolve(rawSource);

  // Explicit single species requested
  if (options.species) {
    const spritesBase = existsSync(join(baseDir, 'sprites', options.species)) ? join(baseDir, 'sprites') : baseDir;
    const speciesDir = resolveConfinedPath(spritesBase, options.species, { mustExist: true, allowSymlink: false });
    const single = importSingleSpecies(entitiesDir, savePackFn, speciesDir, options.species, options);
    return {
      ...single,
      batch: false,
      importedPacks: [single.pack],
      speciesIds: [options.species],
      propsPack: null,
      propsImported: [],
      totalSpritesCopied: single.importedStates.length,
    };
  }

  // Direct single-species directory (contains idle.png / walk.png / etc.)
  if (hasDirectSpriteFiles(baseDir)) {
    const speciesName = basename(baseDir);
    const single = importSingleSpecies(entitiesDir, savePackFn, baseDir, speciesName, options);
    return {
      ...single,
      batch: false,
      importedPacks: [single.pack],
      speciesIds: [speciesName],
      propsPack: null,
      propsImported: [],
      totalSpritesCopied: single.importedStates.length,
    };
  }

  // Batch mode: `.../assets` (has `sprites/` + optional `props/`) OR `.../assets/sprites` (has sibling `../props/`)
  const nestedSprites = join(baseDir, 'sprites');
  const spritesRoot = existsSync(nestedSprites) && listSpeciesSubdirs(nestedSprites).length > 0 ? nestedSprites : baseDir;
  const speciesNames = listSpeciesSubdirs(spritesRoot);
  if (speciesNames.length === 0) {
    throw new Error(`No PrismPet sprite PNGs or species folders found in ${baseDir}`);
  }

  const importedPacks: EntityPack[] = [];
  let firstResult: { pack: EntityPack; packDir: string; manifestPath: string; importedStates: string[] } | null = null;
  let totalSpritesCopied = 0;

  for (const sp of speciesNames) {
    const spDir = resolveConfinedPath(spritesRoot, sp, { mustExist: true, allowSymlink: false });
    const res = importSingleSpecies(entitiesDir, savePackFn, spDir, sp, { tier: options.tier ?? 'hd' });
    if (!firstResult || sp === 'mochi' || sp === 'shiba') {
      if (!firstResult || sp === 'mochi') firstResult = res;
    }
    importedPacks.push(res.pack);
    totalSpritesCopied += res.importedStates.length;
  }

  const propsCandidates = [join(baseDir, 'props'), join(dirname(spritesRoot), 'props')];
  let propsPack: EntityPack | null = null;
  let propsImported: string[] = [];
  for (const pDir of propsCandidates) {
    if (!existsSync(pDir)) continue;
    const imported = importPropsDirectory(entitiesDir, savePackFn, pDir);
    if (imported) {
      propsPack = imported.propsPack;
      propsImported = imported.propsImported;
      importedPacks.push(imported.propsPack);
      totalSpritesCopied += imported.propsImported.length;
      break;
    }
  }

  const primary = firstResult!;
  return {
    pack: primary.pack,
    packDir: primary.packDir,
    manifestPath: primary.manifestPath,
    importedStates: primary.importedStates,
    batch: true,
    importedPacks,
    speciesIds: speciesNames,
    propsPack,
    propsImported,
    totalSpritesCopied,
  };
}
