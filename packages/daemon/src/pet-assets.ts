import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DesktopPetCharacter, OasisPaths } from '@agy-oasis/protocol';

const MAX_PET_ART_BYTES = 256 * 1024;
const CHARACTERS: readonly DesktopPetCharacter[] = ['pup', 'golden', 'rocky', 'joi'];

interface CachedArt {
  readonly dir: string;
  readonly uris: Readonly<Record<string, string>>;
}

let cached: CachedArt | null = null;

function resolveAssetsDir(baseDir: string): string | null {
  const candidates = [
    join(baseDir, '../../assets/pet'),
    join(baseDir, '../../../plugin/assets/pet'),
    join(baseDir, '../assets/pet'),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

function readSafePngDataUri(filePath: string): string | null {
  try {
    if (!existsSync(filePath)) return null;
    const st = lstatSync(filePath);
    if (!st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > MAX_PET_ART_BYTES) return null;
    const buf = readFileSync(filePath);
    if (buf.length < 8 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Loads bundled `assets/pet/{pup,rocky,joi}.png` (and optional user overrides in
 * `~/.gemini/oasis/pet-art/`) as CSP-safe `data:image/png;base64,...` URIs with
 * zero browser-bundle bloat.
 */
export function loadDesktopPetArtUris(baseDir: string, paths?: Pick<OasisPaths, 'oasisHome'>): Readonly<Record<string, string>> {
  const bundledDir = resolveAssetsDir(baseDir) ?? '';
  if (!cached || cached.dir !== bundledDir) {
    const out: Record<string, string> = {};
    if (bundledDir) {
      for (const id of CHARACTERS) {
        const uri = readSafePngDataUri(join(bundledDir, `${id}.png`));
        if (uri) out[id] = uri;
      }
    }
    cached = { dir: bundledDir, uris: out };
  }
  const userDir = paths?.oasisHome ? join(paths.oasisHome, 'pet-art') : '';
  if (!userDir || !existsSync(userDir)) return cached.uris;
  const merged: Record<string, string> = { ...cached.uris };
  for (const id of CHARACTERS) {
    const custom = readSafePngDataUri(join(userDir, `${id}.png`));
    if (custom) merged[id] = custom;
  }
  return merged;
}
