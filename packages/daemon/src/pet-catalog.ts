import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  isBuiltinDesktopPetCharacter, OasisPetQuipsSchema,
  type BuiltinDesktopPetCharacter, type OasisPetQuips,
} from '@agy-oasis/protocol';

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

const MAX_MANIFEST_BYTES = 128 * 1024;
const MAX_CACHE_ENTRIES = 32;
const SAFE_COMPANION_ID_RE = /^[a-z][a-z0-9_-]{0,31}$/;
const manifestCache = new Map<string, { mtimeMs: number; size: number; manifest: BundledCompanionManifest }>();
let defaultAssetRoot: string | null = null;

function resolvePetRoot(baseDir?: string): string | null {
  const candidates = [
    ...(baseDir ? [join(baseDir, '../../assets/pet'), join(baseDir, '../../../plugin/assets/pet'), join(baseDir, '../assets/pet')] : []),
    ...(defaultAssetRoot ? [defaultAssetRoot] : []),
    join(process.cwd(), 'plugin/assets/pet'),
    join(process.cwd(), 'dist/plugin/assets/pet'),
  ];
  for (const dir of candidates) {
    if (existsSync(dir)) {
      if (baseDir || !defaultAssetRoot) defaultAssetRoot = dir;
      return dir;
    }
  }
  return null;
}

export function clearBundledCompanionCatalogCache(): void {
  manifestCache.clear();
  defaultAssetRoot = null;
}

export function registerBundledPetAssetRoot(baseDir: string): void {
  const root = resolvePetRoot(baseDir);
  if (root) defaultAssetRoot = root;
}

export function loadBundledCompanionManifest(
  id: string,
  baseDir?: string,
): BundledCompanionManifest | null {
  if (!SAFE_COMPANION_ID_RE.test(id) || !isBuiltinDesktopPetCharacter(id)) return null;
  const root = resolvePetRoot(baseDir);
  if (!root) return null;
  const filePath = join(root, id, 'companion.json');
  try {
    const st = lstatSync(filePath);
    if (!st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > MAX_MANIFEST_BYTES) return null;
    const cacheKey = `${root}\0${id}`;
    const hit = manifestCache.get(cacheKey);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.manifest;
    const raw = JSON.parse(readFileSync(filePath, 'utf8')) as Partial<BundledCompanionManifest>;
    if (!raw || raw.id !== id || typeof raw.name !== 'string') return null;
    const quipsParsed = OasisPetQuipsSchema.safeParse(raw.quips);
    if (!quipsParsed.success) return null;
    const manifest: BundledCompanionManifest = { ...(raw as BundledCompanionManifest), quips: quipsParsed.data };
    if (manifestCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = manifestCache.keys().next().value;
      if (oldest !== undefined) manifestCache.delete(oldest);
    }
    manifestCache.set(cacheKey, { mtimeMs: st.mtimeMs, size: st.size, manifest });
    return manifest;
  } catch {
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
