import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DesktopPetCharacter, OasisPaths } from '@agy-oasis/protocol';

const MAX_PET_ART_BYTES = 1024 * 1024;
const MAX_FILE_CACHE_ENTRIES = 192;
const SNAPSHOT_ASSET_TTL_MS = 2_000;
const CHARACTERS: readonly DesktopPetCharacter[] = ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars'];
const POSE_NAME_RE = /^[a-z][a-z0-9_]{1,19}$/;
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export interface PetArtEntry {
  readonly buffer: Buffer;
  readonly dataUri: string;
  readonly hash: string;
  readonly ext: 'webp' | 'png';
  readonly mime: 'image/webp' | 'image/png';
}

interface FileCacheEntry {
  readonly mtimeMs: number;
  readonly size: number;
  readonly entry: PetArtEntry | null;
}

interface SnapshotAssetCacheEntry {
  readonly expiresAt: number;
  readonly urls: Readonly<Record<string, string>>;
  readonly manifest: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

const fileCache = new Map<string, FileCacheEntry>();
const resolvedDirCache = new Map<string, string | null>();
const snapshotAssetCache = new Map<string, SnapshotAssetCacheEntry>();

export function clearDesktopPetArtCache(): void {
  fileCache.clear();
  resolvedDirCache.clear();
  snapshotAssetCache.clear();
}

function resolveAssetsDir(baseDir: string): string | null {
  if (resolvedDirCache.has(baseDir)) return resolvedDirCache.get(baseDir) ?? null;
  const candidates = [
    join(baseDir, '../../assets/pet'),
    join(baseDir, '../../../plugin/assets/pet'),
    join(baseDir, '../assets/pet'),
  ];
  const found = candidates.find((p) => existsSync(p)) ?? null;
  if (resolvedDirCache.size >= 32) {
    const oldest = resolvedDirCache.keys().next().value;
    if (oldest !== undefined) resolvedDirCache.delete(oldest);
  }
  resolvedDirCache.set(baseDir, found);
  return found;
}

function detectImageFormat(buf: Buffer): { ext: 'webp' | 'png'; mime: 'image/webp' | 'image/png' } | null {
  if (buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
    && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (buf.length >= PNG_SIG.length) {
    let ok = true;
    for (let i = 0; i < PNG_SIG.length; i += 1) if (buf[i] !== PNG_SIG[i]) { ok = false; break; }
    if (ok) return { ext: 'png', mime: 'image/png' };
  }
  return null;
}

function readCachedImage(filePath: string): PetArtEntry | null {
  try {
    const st = lstatSync(filePath);
    if (!st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > MAX_PET_ART_BYTES) {
      fileCache.delete(filePath);
      return null;
    }
    const prev = fileCache.get(filePath);
    if (prev && prev.mtimeMs === st.mtimeMs && prev.size === st.size) return prev.entry;
    const buffer = readFileSync(filePath);
    const fmt = detectImageFormat(buffer);
    const entry: PetArtEntry | null = fmt
      ? {
          buffer,
          ext: fmt.ext,
          mime: fmt.mime,
          dataUri: `data:${fmt.mime};base64,${buffer.toString('base64')}`,
          hash: createHash('sha256').update(buffer).digest('hex').slice(0, 12),
        }
      : null;
    if (fileCache.size >= MAX_FILE_CACHE_ENTRIES) {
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

function readFirstImage(dir: string, stem: string): PetArtEntry | null {
  return readCachedImage(join(dir, `${stem}.webp`)) ?? readCachedImage(join(dir, `${stem}.png`));
}

export function isDesktopPetCharacterId(id: string): id is DesktopPetCharacter {
  return (CHARACTERS as readonly string[]).includes(id);
}

export function isDesktopPetPoseName(pose: string): boolean {
  return POSE_NAME_RE.test(pose);
}

function defaultPoseFor(id: DesktopPetCharacter): string {
  return id === 'joi' ? 'billboard' : 'idle';
}

export function loadDesktopPetArtAsset(
  id: DesktopPetCharacter,
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
  pose?: string,
): PetArtEntry | null {
  const safePose = pose && isDesktopPetPoseName(pose) ? pose : undefined;
  const defPose = defaultPoseFor(id);
  const rawUserDir = paths?.oasisHome ? join(paths.oasisHome, 'pet-art') : '';
  const userDir = rawUserDir && existsSync(rawUserDir) ? rawUserDir : '';
  if (userDir) {
    if (safePose) {
      const customPose = readFirstImage(join(userDir, id), safePose);
      if (customPose) return customPose;
    }
    const customFlat = readFirstImage(userDir, id);
    if (customFlat) return customFlat;
  }
  const bundledDir = resolveAssetsDir(baseDir);
  if (bundledDir && safePose) {
    const poseAsset = readFirstImage(join(bundledDir, id), safePose);
    if (poseAsset) return poseAsset;
  }
  if (userDir) {
    const customDef = readFirstImage(join(userDir, id), defPose);
    if (customDef) return customDef;
  }
  if (!bundledDir) return null;
  return readFirstImage(join(bundledDir, id), defPose) ?? readFirstImage(bundledDir, id);
}

function listAvailablePoses(id: DesktopPetCharacter, baseDir: string, paths?: Pick<OasisPaths, 'oasisHome'>): string[] {
  const names = new Set<string>();
  const scan = (dir: string) => {
    try {
      for (const file of readdirSync(dir)) {
        const m = /^([a-z][a-z0-9_]{1,19})\.(?:webp|png)$/.exec(file);
        if (m) names.add(m[1]!);
      }
    } catch {}
  };
  const bundledDir = resolveAssetsDir(baseDir);
  if (bundledDir) scan(join(bundledDir, id));
  if (paths?.oasisHome) scan(join(paths.oasisHome, 'pet-art', id));
  if (!names.size) names.add(defaultPoseFor(id));
  return [...names].sort();
}

/**
 * Loads default pose URIs (`data:image/webp|png;base64,...`) for all 6 companions.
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
 * Loads all pose data URIs for a single character (used by `/api/pet-art?char=<id>` and CDP Stage).
 */
export function loadDesktopPetCharPoseUris(
  id: DesktopPetCharacter,
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const pose of listAvailablePoses(id, baseDir, paths)) {
    const asset = loadDesktopPetArtAsset(id, baseDir, paths, pose);
    if (asset) out[pose] = asset.dataUri;
  }
  return out;
}

function getSnapshotAssetBundle(
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): SnapshotAssetCacheEntry {
  const key = `${baseDir}\0${paths?.oasisHome ?? ''}`;
  const now = Date.now();
  const hit = snapshotAssetCache.get(key);
  if (hit && hit.expiresAt > now) return hit;

  const urls: Record<string, string> = {};
  const manifest: Record<string, Record<string, string>> = {};
  for (const id of CHARACTERS) {
    const defPose = defaultPoseFor(id);
    const map: Record<string, string> = {};
    let defAsset: PetArtEntry | null = null;
    for (const pose of listAvailablePoses(id, baseDir, paths)) {
      const asset = loadDesktopPetArtAsset(id, baseDir, paths, pose);
      if (asset) {
        map[pose] = `${asset.hash}.${asset.ext === 'webp' ? 'w' : 'p'}`;
        if (pose === defPose) defAsset = asset;
      }
    }
    if (!defAsset) defAsset = loadDesktopPetArtAsset(id, baseDir, paths, defPose);
    if (defAsset) urls[id] = `/pet-art/${id}/${defPose}.${defAsset.ext}?v=${defAsset.hash}`;
    if (Object.keys(map).length) manifest[id] = map;
  }
  const entry: SnapshotAssetCacheEntry = { expiresAt: now + SNAPSHOT_ASSET_TTL_MS, urls, manifest };
  if (snapshotAssetCache.size >= 32) {
    const oldest = snapshotAssetCache.keys().next().value;
    if (oldest !== undefined) snapshotAssetCache.delete(oldest);
  }
  snapshotAssetCache.set(key, entry);
  return entry;
}

/**
 * Returns lightweight versioned HTTP URLs (`/pet-art/<id>/<pose>.<ext>?v=<hash>`) for default poses.
 */
export function loadDesktopPetArtUrls(
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): Readonly<Record<string, string>> {
  return getSnapshotAssetBundle(baseDir, paths).urls;
}

/**
 * Returns compact pose manifest (`{ [char]: { [pose]: "<hash>.w|p" } }`, <800 B total)
 * so SSE snapshots advertise every dynamic pose with zero binary payload bloat.
 */
export function loadDesktopPetPoseManifest(
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): Readonly<Record<string, Readonly<Record<string, string>>>> {
  return getSnapshotAssetBundle(baseDir, paths).manifest;
}
