import { existsSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import type { BuiltinDesktopPetCharacter } from '@agy-oasis/protocol';
import { detectImageHeader, resolveConfinedPath } from '@agy-oasis/store';
import { companionTake, isAiCompanionId } from '@agy-oasis/sensory-engine';
import type { PetArtEntry } from './pet-assets.js';

type ReadImage = (path: string, maxBytes: number, rootDir: string) => PetArtEntry | null;
const MAX_SHEET_BYTES = 16 * 1024 * 1024;

const JOI_VARIANT_POSES = new Set(['rain', 'noir', 'sync', 'billboard', 'cyber']);

export function isBundledPetMotion(pose?: string): boolean {
  if (!pose) return false;
  if (pose === 'wake' || pose === 'greet' || pose === 'greet_chibi') return true;
  return pose.startsWith('greet_') && JOI_VARIANT_POSES.has(pose.slice(6));
}

export function isPetWalkPose(pose?: string): boolean {
  if (!pose) return false;
  if (pose === 'walk' || pose === 'walk_chibi') return true;
  return pose.startsWith('walk_') && JOI_VARIANT_POSES.has(pose.slice(5));
}

// Matched takes start and end on the original portrait. Never substitute
// the default pose for a missing sheet or play it over a replacement actor.
export function loadBundledPetMotion(
  id: BuiltinDesktopPetCharacter, action: string, home: string | undefined, bundled: string | null, readImage: ReadImage,
) {
  if (!bundled || (action === 'wake' && id !== 'pup' && id !== 'golden')) return null;
  if (action === 'greet_chibi' && id !== 'whale') return null;
  const joiVariant = action.startsWith('greet_') && action !== 'greet_chibi' ? action.slice(6) : '';
  if (joiVariant && (id !== 'joi' || !JOI_VARIANT_POSES.has(joiVariant))) return null;
  const base = id === 'joi' ? 'coat' : 'idle';
  const portraits = action === 'wake' ? [base, 'sleep'] : action === 'greet_chibi' ? [base, 'chibi'] : joiVariant ? [base, joiVariant] : [base];
  if (home) {
    const dir = join(home, 'pet-art');
    const replaced = [id, ...portraits.map(pose => join(id, pose))].some(stem =>
      ['webp', 'png'].some(ext => existsSync(join(dir, stem + '.' + ext))));
    if (replaced || existsSync(join(dir, id, 'oasis-pet.json'))) return null;
  }
  if (portraits.some(pose => !readImage(join(bundled, id, pose + '.webp'), 1024 * 1024, bundled))) return null;
  const wake = action === 'wake';
  const asset = readImage(join(bundled, id, action + '.webp'), (wake ? 1024 : 1536) * 1024, bundled);
  if (!asset || asset.ext !== 'webp' || isAnimatedWebp(asset.buffer)) return null;
  const header = detectImageHeader(asset.buffer);
  return header?.hasAlpha && header.width === (wake ? 1920 : 2304) && header.height === (wake ? 1920 : 2048) ? asset : null;
}

function isAnimatedWebp(buf: Buffer): boolean {
  return buf.length >= 21 && buf.toString('ascii', 12, 16) === 'VP8X' && Boolean(buf[20]! & 2);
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
  pose = 'walk',
): PetArtEntry | null {
  if (id === 'tars') return null;
  if (pose === 'walk_chibi' && id !== 'whale') return null;
  const variant = pose.startsWith('walk_') ? pose.slice(5) : '';
  if (variant && variant !== 'chibi' && (id !== 'joi' || !JOI_VARIANT_POSES.has(variant))) return null;
  const basePose = variant || (id === 'joi' ? 'coat' : 'idle');
  for (const [root, dir] of [[home, 'pet-art'], [bundled, '']] as const) {
    if (!root) continue;
    if (dir) {
      // A replacement actor needs its own walking take. A broken replacement
      // must never silently put the bundled character in its place.
      try { resolveConfinedPath(root, dir, { mustExist: true }); } catch { continue; }
      const has = (stem: string) => ['webp', 'png'].some(ext => existsSync(join(root, dir, stem + '.' + ext)));
      if (!has(join(id, pose))) {
        if (has(id) || has(join(id, basePose)) || has(join(id, id === 'joi' ? 'coat' : 'idle')) || existsSync(join(root, dir, id, 'oasis-pet.json'))) return null;
        continue;
      }
    }
    for (const ext of ['webp', 'png'] as const) {
      try {
        const path = resolveConfinedPath(root, join(dir, id, pose + '.' + ext), { mustExist: true });
        if (dir && lstatSync(path).nlink !== 1) continue;
        const asset = readImage(path, MAX_SHEET_BYTES, root);
        if (!asset || asset.ext !== ext) continue;
        const info = detectImageHeader(asset.buffer);
        if (!info) continue;
        const fit = companionTake(id, info.width, info.height, variant || undefined);
        if (!fit && isAiCompanionId(id)) continue;
        const { cols, rows } = fit
          ?? (id === 'pup' ? { cols: 4, rows: 3 } : id === 'golden' || id === 'whale' ? { cols: 9, rows: 8 } : { cols: 6, rows: 6 });
        if (info.width % cols) continue;
        const cell = info.width / cols;
        if (cell < 16 || cell > 512 || cell !== info.height / rows) continue;
        if (ext === 'webp' && (!info.hasAlpha || isAnimatedWebp(asset.buffer))) continue;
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
