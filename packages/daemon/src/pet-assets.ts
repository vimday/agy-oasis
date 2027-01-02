import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CUSTOM_PET_MAX_ATLAS_BYTES, CUSTOM_PET_MAX_MANIFEST_BYTES, DESKTOP_PET_CHARACTERS,
  OasisPetManifestSchema, isBuiltinDesktopPetCharacter, isValidCustomPetSlug,
  type BuiltinDesktopPetCharacter, type CustomDesktopPetSummary, type OasisPaths, type OasisPetManifest, type OasisPetQuips,
} from '@agy-oasis/protocol';
import { listCustomPetManifests, readFileNoFollow, resolveConfinedPath } from '@agy-oasis/store';
import { isBundledPetMotion, isPetWalkPose, loadBundledPetMotion, loadPetWalkSheet } from './pet-walk-art.js';

const MAX_PET_ART_BYTES = 1024 * 1024;
const MAX_FILE_CACHE_ENTRIES = 180; // Covers all 10 companions' poses, walks, greets & AI blink/talk expressions.
const MAX_FILE_CACHE_BYTES = 48 * 1024 * 1024;
const SNAPSHOT_ASSET_TTL_MS = 15_000;
const CHARACTERS: readonly BuiltinDesktopPetCharacter[] = DESKTOP_PET_CHARACTERS;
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
let fileCacheBytes = 0;
const resolvedDirCache = new Map<string, string | null>();
const snapshotAssetCache = new Map<string, SnapshotAssetCacheEntry>();
const builtinAtlasCache = new Map<string, { expiresAt: number; data: Readonly<Record<string, { atlasUrl: string; manifest: OasisPetManifest }>> }>();
const customSummaryCache = new Map<string, { expiresAt: number; data: CustomDesktopPetSummary[] }>();

export function clearDesktopPetArtCache(): void {
  fileCache.clear(); fileCacheBytes = 0; resolvedDirCache.clear(); snapshotAssetCache.clear(); builtinAtlasCache.clear(); customSummaryCache.clear();
}

function resolveAssetsDir(baseDir: string): string | null {
  const cached = resolvedDirCache.get(baseDir);
  if (cached && existsSync(cached)) return cached;
  const found = [join(baseDir, '../../assets/pet'), join(baseDir, '../../../plugin/assets/pet'), join(baseDir, '../assets/pet')].find((p) => existsSync(p)) ?? null;
  if (!found) { resolvedDirCache.delete(baseDir); return null; }
  if (resolvedDirCache.size >= 32) { const k = resolvedDirCache.keys().next().value; if (k !== undefined) resolvedDirCache.delete(k); }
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

function dropFileCache(filePath: string): void {
  const old = fileCache.get(filePath);
  if (old) { fileCacheBytes = Math.max(0, fileCacheBytes - old.size); fileCache.delete(filePath); }
}

function readCachedImage(filePath: string, maxBytes = MAX_PET_ART_BYTES, rootDir?: string): PetArtEntry | null {
  try {
    const st = lstatSync(filePath);
    if (!st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > maxBytes) { dropFileCache(filePath); return null; }
    const prev = fileCache.get(filePath);
    if (prev && prev.mtimeMs === st.mtimeMs && prev.size === st.size) return prev.entry;
    dropFileCache(filePath);
    const buffer = rootDir ? readFileNoFollow(filePath, { maxBytes, rootDir }) : readFileSync(filePath);
    const fmt = detectImageFormat(buffer);
    let cachedUri: string | undefined;
    const entry: PetArtEntry | null = fmt ? {
      buffer, ext: fmt.ext, mime: fmt.mime,
      get dataUri() { return cachedUri ??= `data:${fmt.mime};base64,${buffer.toString('base64')}`; },
      hash: createHash('sha256').update(buffer).digest('hex').slice(0, 12),
    } : null;
    while ((fileCache.size >= MAX_FILE_CACHE_ENTRIES || fileCacheBytes + st.size > MAX_FILE_CACHE_BYTES) && fileCache.size > 0) {
      const oldestKey = fileCache.keys().next().value;
      if (oldestKey === undefined) break;
      dropFileCache(oldestKey);
    }
    fileCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, entry });
    fileCacheBytes += st.size;
    return entry;
  } catch {
    dropFileCache(filePath);
    return null;
  }
}

function readFirstImage(dir: string, stem: string, maxBytes = MAX_PET_ART_BYTES): PetArtEntry | null {
  return readCachedImage(join(dir, `${stem}.webp`), maxBytes) ?? readCachedImage(join(dir, `${stem}.png`), maxBytes);
}

export function isDesktopPetCharacterId(id: string): id is BuiltinDesktopPetCharacter { return isBuiltinDesktopPetCharacter(id); }
export function isDesktopPetPoseName(pose: string): boolean { return POSE_NAME_RE.test(pose); }
function defaultPoseFor(id: BuiltinDesktopPetCharacter): string { return id === 'joi' ? 'coat' : 'idle'; }

export function loadDesktopPetArtAsset(
  id: BuiltinDesktopPetCharacter,
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
  pose?: string,
): PetArtEntry | null {
  const safePose = pose && isDesktopPetPoseName(pose) ? pose : undefined;
  if (isBundledPetMotion(safePose)) return loadBundledPetMotion(id, safePose!, paths?.oasisHome, resolveAssetsDir(baseDir), readCachedImage);
  if (isPetWalkPose(safePose)) return loadPetWalkSheet(id, paths?.oasisHome, resolveAssetsDir(baseDir), readCachedImage, safePose);
  const bundledDir = resolveAssetsDir(baseDir);
  if (safePose === 'atlas') {
    for (const dir of [paths?.oasisHome ? join(paths.oasisHome, 'pet-art', id) : '', bundledDir ? join(bundledDir, id) : ''].filter(Boolean)) {
      const m = readCustomManifest(dir);
      if (m) { try { const a = readCachedImage(resolveConfinedPath(dir, m.atlas, { mustExist: true, allowSymlink: false }), CUSTOM_PET_MAX_ATLAS_BYTES); if (a) return a; } catch {} }
      const direct = readFirstImage(dir, 'atlas', CUSTOM_PET_MAX_ATLAS_BYTES);
      if (direct) return direct;
    }
    return null;
  }
  const cap = MAX_PET_ART_BYTES;
  const defPose = defaultPoseFor(id);
  const rawUserDir = paths?.oasisHome ? join(paths.oasisHome, 'pet-art') : '';
  const userDir = rawUserDir && existsSync(rawUserDir) ? rawUserDir : '';
  if (userDir) {
    const custom = safePose ? readFirstImage(join(userDir, id), safePose, cap) : readFirstImage(userDir, id);
    if (custom) return custom;
  }
  if (bundledDir && safePose) {
    const poseAsset = readFirstImage(join(bundledDir, id), safePose, cap);
    if (poseAsset) return poseAsset;
  }
  if (userDir) { const customDef = readFirstImage(join(userDir, id), defPose); if (customDef) return customDef; }
  return bundledDir ? (readFirstImage(join(bundledDir, id), defPose) ?? readFirstImage(bundledDir, id)) : null;
}

const NON_POSE_STEMS = new Set(['atlas', 'rig', 'body_main', 'tail_back']);

function listAvailablePoses(id: BuiltinDesktopPetCharacter, baseDir: string, paths?: Pick<OasisPaths, 'oasisHome'>): string[] {
  const names = new Set<string>();
  const scan = (dir: string) => {
    try {
      for (const file of readdirSync(dir)) {
        const m = /^([a-z][a-z0-9_]{1,19})\.(?:webp|png)$/.exec(file);
        if (m && !NON_POSE_STEMS.has(m[1]!) && !m[1]!.startsWith('rig_')) names.add(m[1]!);
      }
    } catch {}
  };
  const bundledDir = resolveAssetsDir(baseDir);
  if (bundledDir) scan(join(bundledDir, id));
  if (paths?.oasisHome) scan(join(paths.oasisHome, 'pet-art', id));
  if (!names.size) names.add(defaultPoseFor(id));
  return [...names].sort();
}

export function loadDesktopPetCharPoseUris(
  id: BuiltinDesktopPetCharacter,
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
  includeMotion = true,
): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const pose of listAvailablePoses(id, baseDir, paths)) {
    if (!includeMotion && (isPetWalkPose(pose) || isBundledPetMotion(pose))) continue;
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
  if (Object.keys(urls).length > 0) {
    if (snapshotAssetCache.size >= 32) { const oldest = snapshotAssetCache.keys().next().value; if (oldest !== undefined) snapshotAssetCache.delete(oldest); }
    snapshotAssetCache.set(key, entry);
  }
  return entry;
}

export function loadDesktopPetArtUrls(
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): Readonly<Record<string, string>> {
  return getSnapshotAssetBundle(baseDir, paths).urls;
}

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

export function loadDesktopPetPoseManifest(
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): Readonly<Record<string, Readonly<Record<string, string>>>> {
  return getSnapshotAssetBundle(baseDir, paths).manifest;
}

export function loadBuiltinPetAtlases(
  baseDir: string,
  paths?: Pick<OasisPaths, 'oasisHome'>,
): Readonly<Record<string, { atlasUrl: string; manifest: OasisPetManifest }>> {
  const cacheKey = `${baseDir}\0${paths?.oasisHome ?? ''}`;
  const now = Date.now(), hit = builtinAtlasCache.get(cacheKey);
  if (hit && hit.expiresAt > now) return hit.data;
  const out: Record<string, { atlasUrl: string; manifest: OasisPetManifest }> = {};
  const bundledDir = resolveAssetsDir(baseDir);
  for (const id of CHARACTERS) {
    const dirs = [paths?.oasisHome ? join(paths.oasisHome, 'pet-art', id) : '', bundledDir ? join(bundledDir, id) : ''].filter(Boolean);
    for (const dir of dirs) {
      const mPath = join(dir, 'oasis-pet.json');
      if (!existsSync(mPath)) continue;
      try {
        const buf = readFileNoFollow(mPath, { maxBytes: CUSTOM_PET_MAX_MANIFEST_BYTES, rootDir: dir });
        const parsed = OasisPetManifestSchema.safeParse(JSON.parse(buf.toString('utf8')));
        if (!parsed.success) continue;
        const imgPath = resolveConfinedPath(dir, parsed.data.atlas, { mustExist: true, allowSymlink: false });
        const img = readCachedImage(imgPath, CUSTOM_PET_MAX_ATLAS_BYTES);
        if (!img) continue;
        out[id] = { atlasUrl: `/pet-art/${id}/atlas.${img.ext}?v=${img.hash}`, manifest: parsed.data };
        break;
      } catch { /* ignore invalid atlas */ }
    }
  }
  if (builtinAtlasCache.size >= 32) { const k = builtinAtlasCache.keys().next().value; if (k !== undefined) builtinAtlasCache.delete(k); } builtinAtlasCache.set(cacheKey, { expiresAt: now + SNAPSHOT_ASSET_TTL_MS, data: out });
  return out;
}

function readCustomManifest(dir: string): OasisPetManifest | null {
  try {
    const buf = readFileNoFollow(join(dir, 'oasis-pet.json'), { maxBytes: CUSTOM_PET_MAX_MANIFEST_BYTES, rootDir: dir });
    const parsed = OasisPetManifestSchema.safeParse(JSON.parse(buf.toString('utf8')));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export function loadCustomDesktopPetFile(
  slug: string,
  kind: 'atlas' | 'preview',
  paths?: Pick<OasisPaths, 'oasisHome'>,
): PetArtEntry | null {
  if (!paths?.oasisHome || !isValidCustomPetSlug(slug)) return null;
  const root = join(paths.oasisHome, 'pet-art');
  try {
    const dir = resolveConfinedPath(root, slug, { mustExist: true, allowSymlink: false });
    const manifest = readCustomManifest(dir);
    if (kind === 'preview') {
      if (manifest?.preview) {
        const pPath = resolveConfinedPath(dir, manifest.preview, { mustExist: true, allowSymlink: false });
        const prev = readCachedImage(pPath, MAX_PET_ART_BYTES);
        if (prev) return prev;
      }
      const prev = readFirstImage(dir, 'preview', MAX_PET_ART_BYTES);
      if (prev) return prev;
    }
    if (manifest?.atlas) {
      const aPath = resolveConfinedPath(dir, manifest.atlas, { mustExist: true, allowSymlink: false });
      const img = readCachedImage(aPath, CUSTOM_PET_MAX_ATLAS_BYTES);
      if (img) return img;
    }
    return readFirstImage(dir, 'atlas', CUSTOM_PET_MAX_ATLAS_BYTES);
  } catch { return null; }
}

export function loadCustomDesktopPetSummaries(paths?: Pick<OasisPaths, 'oasisHome'>): CustomDesktopPetSummary[] {
  if (!paths?.oasisHome) return [];
  const root = join(paths.oasisHome, 'pet-art'), now = Date.now(), hit = customSummaryCache.get(root);
  if (hit && hit.expiresAt > now) return hit.data;
  const out: CustomDesktopPetSummary[] = [];
  for (const m of listCustomPetManifests(root)) {
    const atlas = loadCustomDesktopPetFile(m.id, 'atlas', paths);
    if (!atlas) continue;
    const atlasUrl = `/pet-art/custom/${m.id}/atlas.${atlas.ext}?v=${atlas.hash}`;
    const hasDedicatedPreview = Boolean(m.preview);
    const preview = hasDedicatedPreview ? loadCustomDesktopPetFile(m.id, 'preview', paths) : null;
    const previewUrl = preview && preview.hash !== atlas.hash
      ? `/pet-art/custom/${m.id}/preview.${preview.ext}?v=${preview.hash}` : atlasUrl;
    out.push({
      id: m.id, characterId: `custom:${m.id}`, name: m.name,
      ...(m.zhName ? { zhName: m.zhName } : {}), ...(m.description ? { description: m.description } : {}),
      sourceFormat: m.sourceFormat, cols: m.cols, rows: m.rows, frameWidth: m.frameWidth, frameHeight: m.frameHeight,
      facing: m.facing, blendMode: m.blendMode, physics: m.physics, atlasUrl, previewUrl, states: m.states,
      ...(m.quips ? { quips: m.quips } : {}),
    });
  }
  if (customSummaryCache.size >= 32) { const k = customSummaryCache.keys().next().value; if (k !== undefined) customSummaryCache.delete(k); } customSummaryCache.set(root, { expiresAt: now + SNAPSHOT_ASSET_TTL_MS, data: out });
  return out;
}

export function loadCustomPetQuips(slug: string, paths?: Pick<OasisPaths, 'oasisHome'>): OasisPetQuips | undefined {
  if (!paths?.oasisHome || !isValidCustomPetSlug(slug)) return undefined;
  try {
    const dir = resolveConfinedPath(join(paths.oasisHome, 'pet-art'), slug, { mustExist: true, allowSymlink: false });
    return readCustomManifest(dir)?.quips;
  } catch { return undefined; }
}
