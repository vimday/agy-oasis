import { existsSync, lstatSync, readdirSync, rmSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import {
  CUSTOM_PET_MAX_ATLAS_BYTES, CUSTOM_PET_MAX_COUNT, CUSTOM_PET_MAX_MANIFEST_BYTES, CUSTOM_PET_MAX_ZIP_BYTES,
  OasisPetManifestSchema, isBuiltinDesktopPetCharacter, isSafeRelativePath, isValidCustomPetSlug,
  type OasisPetBlendMode, type OasisPetManifest, type OasisPetPhysics, type OasisPetSourceFormat, type OasisPetStateAnim,
} from '@agy-oasis/protocol';
import {
  SECURE_DIR_MODE, SECURE_FILE_MODE, atomicWriteFile, atomicWriteJson,
  ensureSecureDir, readFileNoFollow, resolveConfinedPath,
} from './atomic-fs.js';
import {
  applyMagentaChromakey, cropCellPng, decodePngRgba, detectImageHeader,
  detectRowActiveFrames, encodePngRgba, extractSafeZipFiles,
} from './pet-image-codec.js';

export interface CustomPetImportOptions {
  readonly id?: string;
  readonly name?: string;
  readonly zhName?: string;
  readonly format?: 'auto' | 'confirmo' | 'codex8x9' | 'codex8x11' | 'custom';
  readonly chromakey?: 'auto' | 'magenta' | 'none';
  readonly blendMode?: OasisPetBlendMode;
  readonly physics?: OasisPetPhysics;
  readonly cols?: number;
  readonly rows?: number;
  readonly fps?: number;
}

export interface CustomPetImportResult {
  readonly ok: true;
  readonly id: string;
  readonly characterId: `custom:${string}`;
  readonly manifest: OasisPetManifest;
  readonly dir: string;
}

function sanitizeSlug(raw: string, strictExplicit = false): string {
  const base = raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 44);
  if (strictExplicit && isBuiltinDesktopPetCharacter(base)) {
    throw new Error(`Reserved built-in companion ID: ${base}`);
  }
  if (isValidCustomPetSlug(base)) return base;
  const prefixed = `pet-${base || 'custom'}`.slice(0, 48);
  if (isValidCustomPetSlug(prefixed)) return prefixed;
  throw new Error(`Invalid custom pet slug: ${raw}`);
}

function buildConfirmoStates(rowFrames: readonly number[], fps = 10): Record<string, OasisPetStateAnim> {
  const f = (row: number) => Math.max(1, Math.min(8, rowFrames[row] ?? 8));
  return {
    idle:    { row: 0, frames: f(0), startCol: 0, fps: Math.max(4, fps - 2), loop: true, mode: 'loop' },
    walk:    { row: 1, frames: f(1), startCol: 0, fps: Math.max(6, fps), loop: true, mode: 'loop' },
    happy:   { row: 1, frames: f(1), startCol: 0, fps: Math.max(6, fps), loop: true, mode: 'loop' },
    excited: { row: 2, frames: f(2), startCol: 0, fps: Math.max(8, fps + 2), loop: true, mode: 'loop' },
    sleep:   { row: 3, frames: f(3), startCol: 0, fps: 4, loop: true, mode: 'loop' },
    working: { row: 4, frames: f(4), startCol: 0, fps: Math.max(6, fps), loop: true, mode: 'loop' },
    waiting: { row: 0, frames: f(0), startCol: 0, fps: Math.max(4, fps - 2), loop: true, mode: 'loop' },
    error:   { row: 5, frames: f(5), startCol: 0, fps: Math.max(6, fps), loop: true, mode: 'loop' },
    drag:    { row: 6, frames: f(6), startCol: 0, fps: Math.max(8, fps), loop: true, mode: 'loop' },
  };
}

function buildCodexStates(rows: number, rowFrames: readonly number[], fps = 10): Record<string, OasisPetStateAnim> {
  const f = (row: number, def: number) => Math.max(1, Math.min(8, rowFrames[row] ?? def));
  const states: Record<string, OasisPetStateAnim> = {
    idle:     { row: 0, frames: f(0, 6), startCol: 0, fps, loop: true, mode: 'loop' },
    walk:     { row: 1, frames: f(1, 8), startCol: 0, fps: Math.max(8, fps), loop: true, mode: 'loop' },
    walkLeft: { row: 2, frames: f(2, 8), startCol: 0, fps: Math.max(8, fps), loop: true, mode: 'loop' },
    happy:    { row: 3, frames: f(3, 4), startCol: 0, fps, loop: true, mode: 'loop' },
    excited:  { row: 4, frames: f(4, 5), startCol: 0, fps: Math.max(8, fps), loop: true, mode: 'loop' },
    error:    { row: 5, frames: f(5, 8), startCol: 0, fps: Math.max(8, fps), loop: true, mode: 'loop' },
    waiting:  { row: 6, frames: f(6, 6), startCol: 0, fps: Math.min(fps, 6), loop: true, mode: 'loop' },
    sleep:    { row: 6, frames: f(6, 6), startCol: 0, fps: Math.min(fps, 4), loop: true, mode: 'loop' },
    working:  { row: 7, frames: f(7, 6), startCol: 0, fps: Math.max(8, fps), loop: true, mode: 'loop' },
    drag:     { row: 4, frames: f(4, 5), startCol: 0, fps: Math.max(8, fps), loop: true, mode: 'loop' },
  };
  if (rows >= 9) states.review = { row: 8, frames: f(8, 6), startCol: 0, fps: 8, loop: true, mode: 'loop' };
  if (rows >= 11) {
    states.look1 = { row: 9, frames: f(9, 8), startCol: 0, fps: 8, loop: true, mode: 'loop' };
    states.look2 = { row: 10, frames: f(10, 8), startCol: 0, fps: 8, loop: true, mode: 'loop' };
  }
  return states;
}

function detectGridSpec(
  width: number, height: number, opts: CustomPetImportOptions, hasCodexMeta: boolean,
): { sourceFormat: OasisPetSourceFormat; cols: number; rows: number } {
  const fmt = opts.format ?? 'auto';
  if (fmt === 'confirmo') return { sourceFormat: 'confirmo-8x7', cols: 8, rows: 7 };
  if (fmt === 'codex8x9') return { sourceFormat: 'codex-8x9', cols: 8, rows: 9 };
  if (fmt === 'codex8x11') return { sourceFormat: 'codex-8x11', cols: 8, rows: 11 };
  if (fmt === 'custom' && opts.cols && opts.rows) return { sourceFormat: 'custom-grid', cols: opts.cols, rows: opts.rows };

  if (hasCodexMeta) {
    const ratio = height / Math.max(1, width);
    if (height === 2288 || (height % 11 === 0 && ratio > 1.35)) return { sourceFormat: 'codex-8x11', cols: 8, rows: 11 };
    return { sourceFormat: 'codex-8x9', cols: 8, rows: 9 };
  }
  if (opts.cols && opts.rows) return { sourceFormat: 'custom-grid', cols: opts.cols, rows: opts.rows };
  if (width % 8 === 0 && height % 7 === 0) {
    const cellAspect = (width / 8) / (height / 7);
    if (cellAspect >= 0.85 && cellAspect <= 1.15) return { sourceFormat: 'confirmo-8x7', cols: 8, rows: 7 };
  }
  if (width % 8 === 0 && height % 11 === 0) {
    const cellAspect = (width / 8) / (height / 11);
    if (cellAspect >= 0.82 && cellAspect <= 1.12) return { sourceFormat: 'codex-8x11', cols: 8, rows: 11 };
  }
  if (width % 8 === 0 && height % 9 === 0) {
    const cellAspect = (width / 8) / (height / 9);
    if (cellAspect >= 0.82 && cellAspect <= 1.12) return { sourceFormat: 'codex-8x9', cols: 8, rows: 9 };
  }
  return { sourceFormat: 'custom-grid', cols: Math.max(1, opts.cols ?? 8), rows: Math.max(1, opts.rows ?? 7) };
}

export function listCustomPetManifests(petArtRoot: string): OasisPetManifest[] {
  if (!existsSync(petArtRoot)) return [];
  const out: OasisPetManifest[] = [];
  let entries;
  try { entries = readdirSync(petArtRoot, { withFileTypes: true }); } catch { return []; }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory() || entry.isSymbolicLink() || !isValidCustomPetSlug(entry.name)) continue;
    const manifestPath = join(petArtRoot, entry.name, 'oasis-pet.json');
    if (!existsSync(manifestPath)) continue;
    try {
      const buf = readFileNoFollow(manifestPath, { maxBytes: CUSTOM_PET_MAX_MANIFEST_BYTES, rootDir: petArtRoot });
      const parsed = OasisPetManifestSchema.safeParse(JSON.parse(buf.toString('utf8')));
      if (!parsed.success || parsed.data.id !== entry.name) continue;
      const atlasPath = resolveConfinedPath(join(petArtRoot, entry.name), parsed.data.atlas, { mustExist: true, allowSymlink: false });
      const st = lstatSync(atlasPath);
      if (st.isFile() && !st.isSymbolicLink() && st.size > 0 && st.size <= CUSTOM_PET_MAX_ATLAS_BYTES) {
        out.push(parsed.data);
      }
    } catch { /* skip malformed custom pet */ }
    if (out.length >= CUSTOM_PET_MAX_COUNT) break;
  }
  return out;
}

export function importCustomPetFromBuffers(
  petArtRoot: string,
  input: {
    readonly filename: string;
    readonly atlasBuffer: Buffer;
    readonly manifestJson?: string;
    readonly codexPetJson?: string;
  },
  opts: CustomPetImportOptions = {},
): CustomPetImportResult {
  if (input.atlasBuffer.length <= 0 || input.atlasBuffer.length > CUSTOM_PET_MAX_ATLAS_BYTES) {
    throw new Error('Atlas file exceeds 8 MiB limit or is empty');
  }
  const hdr = detectImageHeader(input.atlasBuffer);
  if (!hdr) throw new Error('Invalid or oversized sprite sheet (expected PNG or WebP <= 4096px)');

  ensureSecureDir(petArtRoot, SECURE_DIR_MODE);
  const existing = listCustomPetManifests(petArtRoot);

  // Parse optional Codex pet.json or Oasis oasis-pet.json
  type CodexMeta = { id?: string; displayName?: string; name?: string; description?: string; cols?: number; rows?: number; fps?: number };
  let codexMeta: CodexMeta | null = null;
  if (input.codexPetJson) {
    if (Buffer.byteLength(input.codexPetJson, 'utf8') > CUSTOM_PET_MAX_MANIFEST_BYTES) throw new Error('pet.json exceeds 256 KiB');
    const raw = JSON.parse(input.codexPetJson) as Record<string, unknown>;
    if (raw && typeof raw === 'object') codexMeta = raw as CodexMeta;
  }
  let explicitManifest: Record<string, unknown> | null = null;
  if (input.manifestJson) {
    if (Buffer.byteLength(input.manifestJson, 'utf8') > CUSTOM_PET_MAX_MANIFEST_BYTES) throw new Error('oasis-pet.json exceeds 256 KiB');
    const raw = JSON.parse(input.manifestJson) as Record<string, unknown>;
    if (raw && typeof raw === 'object') explicitManifest = raw;
  }

  const stem = basename(input.filename, extname(input.filename));
  const slug = sanitizeSlug(opts.id ?? String(explicitManifest?.id ?? codexMeta?.id ?? stem), Boolean(opts.id));
  if (!existing.some((m) => m.id === slug) && existing.length >= CUSTOM_PET_MAX_COUNT) {
    throw new Error(`Custom pet limit reached (${CUSTOM_PET_MAX_COUNT})`);
  }

  const rawGrid = explicitManifest && typeof explicitManifest.cols === 'number' && typeof explicitManifest.rows === 'number'
    ? { sourceFormat: (explicitManifest.sourceFormat as OasisPetSourceFormat | undefined) ?? 'custom-grid', cols: explicitManifest.cols, rows: explicitManifest.rows }
    : detectGridSpec(hdr.width, hdr.height, { ...opts, cols: opts.cols ?? codexMeta?.cols, rows: opts.rows ?? codexMeta?.rows }, Boolean(codexMeta));
  if (!Number.isInteger(rawGrid.cols) || rawGrid.cols < 1 || rawGrid.cols > 32 || !Number.isInteger(rawGrid.rows) || rawGrid.rows < 1 || rawGrid.rows > 32) {
    throw new Error(`Invalid sprite grid (${rawGrid.cols}x${rawGrid.rows}); cols and rows must be integers in 1..32`);
  }
  const grid = rawGrid;
  const frameWidth = Math.floor(hdr.width / grid.cols);
  const frameHeight = Math.floor(hdr.height / grid.rows);
  if (frameWidth < 8 || frameHeight < 8 || frameWidth > 1024 || frameHeight > 1024) {
    throw new Error(`Sprite frame size out of bounds (${frameWidth}x${frameHeight}; expected 8..1024px)`);
  }

  let outAtlasBuf = input.atlasBuffer;
  let outExt: 'png' | 'webp' = hdr.format;
  let previewBuf: Buffer | null = null;
  let chromakeyApplied: 'none' | 'magenta' = 'none';
  let rowFrames: number[] = Array.from({ length: grid.rows }, () => grid.cols);

  if (hdr.format === 'png') {
    const decoded = decodePngRgba(input.atlasBuffer);
    chromakeyApplied = applyMagentaChromakey(decoded.width, decoded.height, decoded.rgba, grid.cols, grid.rows, opts.chromakey ?? 'auto');
    rowFrames = detectRowActiveFrames(decoded, grid.cols, grid.rows);
    if (chromakeyApplied === 'magenta') outAtlasBuf = encodePngRgba(decoded.width, decoded.height, decoded.rgba);
    previewBuf = cropCellPng(decoded, 0, 0, frameWidth, frameHeight);
  }

  const fps = Math.max(1, Math.min(30, opts.fps ?? codexMeta?.fps ?? 10));
  const defaultStates = grid.sourceFormat === 'confirmo-8x7'
    ? buildConfirmoStates(rowFrames, fps)
    : (grid.sourceFormat === 'codex-8x9' || grid.sourceFormat === 'codex-8x11')
      ? buildCodexStates(grid.rows, rowFrames, fps)
      : {
          idle: { row: 0, frames: Math.max(1, rowFrames[0] ?? grid.cols), startCol: 0, fps, loop: true, mode: 'loop' as const },
          ...(grid.rows >= 2 ? { walk: { row: 1, frames: Math.max(1, rowFrames[1] ?? grid.cols), startCol: 0, fps, loop: true, mode: 'loop' as const } } : {}),
          ...(grid.rows >= 3 ? { working: { row: 2, frames: Math.max(1, rowFrames[2] ?? grid.cols), startCol: 0, fps, loop: true, mode: 'loop' as const } } : {}),
        };

  const displayName = (opts.name ?? String(explicitManifest?.name ?? codexMeta?.displayName ?? codexMeta?.name ?? stem)).trim().slice(0, 64) || slug;
  const { preview: _dropPreview, ...baseManifest } = (explicitManifest ?? {}) as Record<string, unknown>;
  void _dropPreview;
  const manifest = OasisPetManifestSchema.parse({
    ...baseManifest,
    schemaVersion: 1,
    id: slug,
    name: displayName,
    ...(opts.zhName ? { zhName: opts.zhName } : {}),
    ...(codexMeta?.description ? { description: String(codexMeta.description).slice(0, 240) } : {}),
    sourceFormat: grid.sourceFormat,
    atlas: `atlas.${outExt}`,
    ...(previewBuf ? { preview: 'preview.png' } : {}),
    cols: grid.cols,
    rows: grid.rows,
    frameWidth,
    frameHeight,
    states: explicitManifest?.states ?? defaultStates,
    blendMode: opts.blendMode ?? (explicitManifest?.blendMode as OasisPetBlendMode | undefined) ?? 'crisp',
    physics: opts.physics ?? (explicitManifest?.physics as OasisPetPhysics | undefined) ?? 'chibi',
    chromakeyApplied,
    createdAt: new Date().toISOString(),
  });

  const targetDir = resolveConfinedPath(petArtRoot, slug, { mustExist: false, allowSymlink: false });
  ensureSecureDir(targetDir, SECURE_DIR_MODE);
  const staleAtlas = join(targetDir, `atlas.${outExt === 'png' ? 'webp' : 'png'}`);
  if (existsSync(staleAtlas)) rmSync(staleAtlas, { force: true });
  if (!previewBuf && existsSync(join(targetDir, 'preview.png'))) rmSync(join(targetDir, 'preview.png'), { force: true });
  atomicWriteFile(join(targetDir, `atlas.${outExt}`), outAtlasBuf, { mode: SECURE_FILE_MODE, dirMode: SECURE_DIR_MODE });
  if (previewBuf) atomicWriteFile(join(targetDir, 'preview.png'), previewBuf, { mode: SECURE_FILE_MODE, dirMode: SECURE_DIR_MODE });
  atomicWriteJson(join(targetDir, 'oasis-pet.json'), manifest, { mode: SECURE_FILE_MODE, dirMode: SECURE_DIR_MODE });
  return { ok: true, id: slug, characterId: `custom:${slug}`, manifest, dir: targetDir };
}

export function importCustomPetFromZipBuffer(
  petArtRoot: string,
  filename: string,
  zipBuf: Buffer,
  opts: CustomPetImportOptions = {},
): CustomPetImportResult {
  if (zipBuf.length <= 0 || zipBuf.length > CUSTOM_PET_MAX_ZIP_BYTES) {
    throw new Error('ZIP archive exceeds 16 MiB limit or is empty');
  }
  const files = extractSafeZipFiles(zipBuf);
  const manifestJson = files.get('oasis-pet.json')?.toString('utf8');
  const codexPetJson = files.get('pet.json')?.toString('utf8');
  let sheetName = '';
  if (manifestJson) {
    const parsed = JSON.parse(manifestJson) as { atlas?: string };
    if (parsed.atlas && isSafeRelativePath(parsed.atlas) && files.has(parsed.atlas)) sheetName = parsed.atlas;
  }
  if (!sheetName && codexPetJson) {
    const parsed = JSON.parse(codexPetJson) as { spritesheetPath?: string; spritesheet?: string };
    const cand = parsed.spritesheetPath ?? parsed.spritesheet ?? '';
    if (cand && isSafeRelativePath(cand) && files.has(cand)) sheetName = cand;
  }
  if (!sheetName) {
    sheetName = [...files.keys()].find((k) => /\.(?:png|webp)$/i.test(k) && !k.endsWith('preview.png')) ?? '';
  }
  if (!sheetName || !files.has(sheetName)) throw new Error('No PNG/WebP sprite sheet found in ZIP');
  return importCustomPetFromBuffers(petArtRoot, {
    filename, atlasBuffer: files.get(sheetName)!, manifestJson, codexPetJson,
  }, opts);
}

export function importCustomPetFromPath(
  petArtRoot: string,
  sourcePath: string,
  opts: CustomPetImportOptions = {},
): CustomPetImportResult {
  const abs = resolve(sourcePath);
  const st = lstatSync(abs);
  if (st.isSymbolicLink()) throw new Error('Symlink source rejected');
  if (st.isFile()) {
    const ext = extname(abs).toLowerCase();
    if (ext === '.zip') {
      const zipBuf = readFileNoFollow(abs, { maxBytes: CUSTOM_PET_MAX_ZIP_BYTES });
      return importCustomPetFromZipBuffer(petArtRoot, basename(abs), zipBuf, opts);
    }
    const buf = readFileNoFollow(abs, { maxBytes: CUSTOM_PET_MAX_ATLAS_BYTES });
    return importCustomPetFromBuffers(petArtRoot, { filename: basename(abs), atlasBuffer: buf }, opts);
  }
  if (st.isDirectory()) {
    const manifestPath = join(abs, 'oasis-pet.json');
    const codexPath = join(abs, 'pet.json');
    const manifestJson = existsSync(manifestPath)
      ? readFileNoFollow(manifestPath, { maxBytes: CUSTOM_PET_MAX_MANIFEST_BYTES, rootDir: abs }).toString('utf8') : undefined;
    const codexPetJson = existsSync(codexPath)
      ? readFileNoFollow(codexPath, { maxBytes: CUSTOM_PET_MAX_MANIFEST_BYTES, rootDir: abs }).toString('utf8') : undefined;
    let relSheet = '';
    if (manifestJson) {
      const m = JSON.parse(manifestJson) as { atlas?: string };
      if (m.atlas && isSafeRelativePath(m.atlas)) relSheet = m.atlas;
    } else if (codexPetJson) {
      const c = JSON.parse(codexPetJson) as { spritesheetPath?: string; spritesheet?: string };
      const cand = c.spritesheetPath ?? c.spritesheet ?? '';
      if (cand && isSafeRelativePath(cand)) relSheet = cand;
    }
    if (!relSheet) {
      const found = readdirSync(abs, { withFileTypes: true }).find((e) => e.isFile() && !e.isSymbolicLink() && /\.(?:png|webp)$/i.test(e.name) && e.name !== 'preview.png');
      if (found) relSheet = found.name;
    }
    if (!relSheet) throw new Error('No PNG/WebP sprite sheet found in directory');
    const sheetAbs = resolveConfinedPath(abs, relSheet, { mustExist: true, allowSymlink: false });
    const atlasBuffer = readFileNoFollow(sheetAbs, { maxBytes: CUSTOM_PET_MAX_ATLAS_BYTES, rootDir: abs });
    return importCustomPetFromBuffers(petArtRoot, {
      filename: basename(abs), atlasBuffer, manifestJson, codexPetJson,
    }, opts);
  }
  throw new Error('Unsupported import source');
}

export function removeCustomPet(petArtRoot: string, rawId: string): boolean {
  const slug = rawId.startsWith('custom:') ? rawId.slice(7) : rawId;
  if (!isValidCustomPetSlug(slug)) return false;
  try {
    const target = resolveConfinedPath(petArtRoot, slug, { mustExist: true, allowSymlink: false });
    if (!lstatSync(target).isDirectory()) return false;
    rmSync(target, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}
