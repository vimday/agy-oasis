import { existsSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import type { BuiltinDesktopPetCharacter } from '@agy-oasis/protocol';
import { detectImageHeader, resolveConfinedPath } from '@agy-oasis/store';
import { companionTake } from '@agy-oasis/sensory-engine';
import type { PetArtEntry } from './pet-assets.js';

type ReadImage = (path: string, maxBytes: number, rootDir: string) => PetArtEntry | null;
const MAX_SHEET_BYTES = 16 * 1024 * 1024;

// Only pair an authored wake animation with its actual sleep and idle
// portraits. Never use the normal missing-pose fallback for a filmstrip.
export function loadPetWakeSheet(id: BuiltinDesktopPetCharacter, home: string | undefined, bundled: string | null, readImage: ReadImage) {
  if (!bundled || (id !== 'pup' && id !== 'golden')) return null;
  if (home) {
    const dir = join(home, 'pet-art');
    const customized = [id, join(id, 'sleep'), join(id, 'idle'), join(id, 'oasis-pet')].some(stem =>
      ['webp', 'png', 'json'].some(ext => existsSync(join(dir, stem + '.' + ext))));
    if (customized) return null;
  }
  const asset = readImage(join(bundled, id, 'wake.webp'), 1024 * 1024, bundled);
  const header = asset && detectImageHeader(asset.buffer);
  return header?.width === 1920 && header.height === 1920 && header.hasAlpha ? asset : null;
}

function scanPngChunks(buf: Buffer): { hasTrns: boolean; animated: boolean } {
  let hasTrns = false, animated = false, off = 8;
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'tRNS') hasTrns = true;
    else if (type === 'acTL') animated = true;
    else if (type === 'IDAT' || type === 'IEND') break;
    const next = off + 12 + len;
    if (next <= off || next > buf.length) break;
    off = next;
  }
  return { hasTrns, animated };
}

// Walk sheets are optional. Never substitute a portrait or expose a generic
// user file if the requested character has no compatible walk animation.
export function loadPetWalkSheet(
  id: BuiltinDesktopPetCharacter,
  home: string | undefined,
  bundled: string | null,
  readImage: ReadImage,
): PetArtEntry | null {
  if (id !== 'pup' && id !== 'joi' && id !== 'rocky') return null;
  for (const [root, dir] of [[home, 'pet-art'], [bundled, '']] as const) {
    if (!root) continue;
    if (dir) {
      // A replacement actor needs its own walking take. A broken replacement
      // must never silently put the bundled character in its place.
      try { resolveConfinedPath(root, dir, { mustExist: true }); } catch { continue; }
      const has = (stem: string) => ['webp', 'png'].some(ext => existsSync(join(root, dir, stem + '.' + ext)));
      if (!has(join(id, 'walk'))) {
        if (has(id) || has(join(id, id === 'joi' ? 'coat' : 'idle')) || existsSync(join(root, dir, id, 'oasis-pet.json'))) return null;
        continue;
      }
    }
    for (const ext of ['webp', 'png'] as const) {
      try {
        const path = resolveConfinedPath(root, join(dir, id, 'walk.' + ext), { mustExist: true });
        if (dir && lstatSync(path).nlink !== 1) continue;
        const asset = readImage(path, MAX_SHEET_BYTES, root);
        if (!asset || asset.ext !== ext) continue;
        const info = detectImageHeader(asset.buffer);
        if (!info) continue;
        const { cols, rows } = companionTake(id, info.width, info.height)
          ?? (id === 'pup' ? { cols: 4, rows: 3 } : { cols: 6, rows: 6 });
        if (info.width % cols) continue;
        const cell = info.width / cols;
        if (cell < 16 || cell > 512 || cell !== info.height / rows) continue;
        if (ext === 'webp' && (!info.hasAlpha || (asset.buffer.toString('ascii', 12, 16) === 'VP8X' && (asset.buffer[20]! & 2)))) continue;
        if (ext === 'png') {
          if (asset.buffer[24]! > 8) continue;
          const png = scanPngChunks(asset.buffer);
          if (png.animated || (!info.hasAlpha && !png.hasTrns)) continue;
        }
        return asset;
      } catch { /* Optional sheet is absent, invalid or outside the asset tree. */ }
    }
    if (dir) return null;
  }
  return null;
}
