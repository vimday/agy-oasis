import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DesktopPetCharacter, OasisPaths } from '@agy-oasis/protocol';

const MAX_PET_ART_BYTES = 1024 * 1024;
const CHARACTERS: readonly DesktopPetCharacter[] = ['pup', 'golden', 'rocky', 'joi'];
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export interface PetArtEntry {
  readonly buffer: Buffer;
  readonly dataUri: string;
  readonly hash: string;
}

interface FileCacheEntry {
  readonly mtimeMs: number;
  readonly size: number;
  readonly entry: PetArtEntry | null;
}

const fileCache = new Map<string, FileCacheEntry>();

function resolveAssetsDir(baseDir: string): string | null {
  const candidates = [
    join(baseDir, '../../assets/pet'),
    join(baseDir, '../../../plugin/assets/pet'),
    join(baseDir, '../assets/pet'),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

function isValidPngHeader(buf: Buffer): boolean {
  if (buf.length < PNG_SIG.length) return false;
  for (let i = 0; i < PNG_SIG.length; i += 1) {
    if (buf[i] !== PNG_SIG[i]) return false;
  }
  return true;
}

function readCachedPng(filePath: string): PetArtEntry | null {
  try {
    const st = lstatSync(filePath);
    if (!st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > MAX_PET_ART_BYTES) {
      fileCache.delete(filePath);
      return null;
    }
    const prev = fileCache.get(filePath);
    if (prev && prev.mtimeMs === st.mtimeMs && prev.size === st.size) return prev.entry;
    const buffer = readFileSync(filePath);
    const entry = isValidPngHeader(buffer)
      ? {
          buffer,
          dataUri: `data:image/png;base64,${buffer.toString('base64')}`,
          hash: createHash('sha256').update(buffer).digest('hex').slice(0, 12),
        }
      : null;
    if (fileCache.size >= 32) {
      const oldest = fileCache.keys().next().value;
      if (oldest !== undefined) fileCache.delete(oldest);
    }
    fileCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, entry });
    return entry;
  } catch {
    fileCache.delete(filePath);
    return null;
  }
}

export function isDesktopPetCharacterId(id: string): id is DesktopPetCharacter {
  return (CHARACTERS as readonly string[]).includes(id);
}

export function loadDesktopPetArtAsset(
  id: DesktopPetCharacter,
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): PetArtEntry | null {
  if (paths?.oasisHome) {
    const custom = readCachedPng(join(paths.oasisHome, 'pet-art', `${id}.png`));
    if (custom) return custom;
  }
  const bundledDir = resolveAssetsDir(baseDir);
  return bundledDir ? readCachedPng(join(bundledDir, `${id}.png`)) : null;
}

/**
 * Loads bundled `assets/pet/{pup,golden,rocky,joi}.png` (and optional user overrides in
 * `~/.gemini/oasis/pet-art/`) as CSP-safe `data:image/png;base64,...` URIs with mtime caching.
 */
export function loadDesktopPetArtUris(
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of CHARACTERS) {
    const asset = loadDesktopPetArtAsset(id, baseDir, paths);
    if (asset) out[id] = asset.dataUri;
  }
  return out;
}

/**
 * Returns lightweight versioned HTTP URLs (`/pet-art/<id>.png?v=<hash>`) for Studio snapshots
 * so SSE frames never carry hundreds of kilobytes of repeated base64 PNG payloads.
 */
export function loadDesktopPetArtUrls(
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of CHARACTERS) {
    const asset = loadDesktopPetArtAsset(id, baseDir, paths);
    if (asset) out[id] = `/pet-art/${id}.png?v=${asset.hash}`;
  }
  return out;
}
