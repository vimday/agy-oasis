import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BuiltinDesktopPetCharacter, OasisPetQuips } from '@agy-oasis/protocol';

export interface BundledCompanionManifest {
  readonly id: BuiltinDesktopPetCharacter;
  readonly name: string;
  readonly zhName: string;
  readonly subtitle: string;
  readonly zhSubtitle: string;
  readonly accentHex: string;
  readonly emote: string;
  readonly chime: readonly number[];
  readonly rigProfile: string;
  readonly playLabel: readonly [string, string];
  readonly quips: OasisPetQuips;
}

const manifestCache = new Map<string, BundledCompanionManifest | null>();
let defaultAssetRoot: string | null = null;

function resolvePetRoot(baseDir?: string): string | null {
  const candidates = [
    ...(baseDir ? [join(baseDir, '../../assets/pet'), join(baseDir, '../../../plugin/assets/pet'), join(baseDir, '../assets/pet')] : []),
    join(process.cwd(), 'plugin/assets/pet'),
    join(process.cwd(), 'dist/plugin/assets/pet'),
    ...(defaultAssetRoot ? [defaultAssetRoot] : []),
  ];
  for (const dir of candidates) {
    if (existsSync(dir)) {
      if (!defaultAssetRoot) defaultAssetRoot = dir;
      return dir;
    }
  }
  return null;
}

export function clearBundledCompanionCatalogCache(): void {
  manifestCache.clear();
}

export function registerBundledPetAssetRoot(baseDir: string): void {
  const root = resolvePetRoot(baseDir);
  if (root) defaultAssetRoot = root;
}

export function loadBundledCompanionManifest(
  id: string,
  baseDir?: string,
): BundledCompanionManifest | null {
  const root = resolvePetRoot(baseDir);
  if (!root) return null;
  const cacheKey = `${root}\0${id}`;
  if (manifestCache.has(cacheKey)) return manifestCache.get(cacheKey) ?? null;
  const filePath = join(root, id, 'companion.json');
  if (!existsSync(filePath)) {
    manifestCache.set(cacheKey, null);
    return null;
  }
  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf8')) as Partial<BundledCompanionManifest>;
    if (!raw || typeof raw.id !== 'string' || !raw.quips || typeof raw.quips !== 'object') {
      manifestCache.set(cacheKey, null);
      return null;
    }
    const manifest = raw as BundledCompanionManifest;
    manifestCache.set(cacheKey, manifest);
    return manifest;
  } catch {
    manifestCache.set(cacheKey, null);
    return null;
  }
}

export function loadBundledCompanionQuips(
  id: string,
  baseDir?: string,
): OasisPetQuips | undefined {
  return loadBundledCompanionManifest(id, baseDir)?.quips;
}

export function loadAllBundledCompanionQuips(
  ids: readonly string[],
  baseDir?: string,
): Readonly<Record<string, OasisPetQuips>> {
  const out: Record<string, OasisPetQuips> = {};
  for (const id of ids) {
    const quips = loadBundledCompanionQuips(id, baseDir);
    if (quips) out[id] = quips;
  }
  return out;
}
