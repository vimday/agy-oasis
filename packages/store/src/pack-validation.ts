import { lstatSync } from 'node:fs';
import {
  EntityPackSchema,
  PACK_MAX_ASSET_BYTES,
  RulesPackSchema,
  ScenePackSchema,
  SoundPackSchema,
  ThemePackSchema,
  type AnyPack,
  type LoadedPackSummary,
  type PackKind,
} from '@agy-oasis/protocol';
import { resolveConfinedPath } from './atomic-fs.js';

export const MAX_PACKS_PER_KIND = 50;
export const PACK_RELOAD_THROTTLE_MS = 1000;
export const ALL_PACK_KINDS: readonly PackKind[] = ['entity', 'sound', 'theme', 'scene', 'rules'];
export const PACK_TOGGLE_DB_KEY = 'pack_toggle_state_v1';

export const IMAGE_MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

export const PACK_DIR_AND_FILENAME: Record<PackKind, { subDir: string; manifestName: string }> = {
  entity: { subDir: 'entities', manifestName: 'entity.pack.json' },
  sound: { subDir: 'sounds', manifestName: 'sound.pack.json' },
  theme: { subDir: 'themes', manifestName: 'theme.pack.json' },
  scene: { subDir: 'scenes', manifestName: 'scene.pack.json' },
  rules: { subDir: 'rules', manifestName: 'rules.pack.json' },
};

export interface LoadedPackEntry<T extends AnyPack = AnyPack> {
  summary: LoadedPackSummary;
  pack: T | null;
  rootDir: string;
  stamp: string;
}

export function fileStamp(filePath: string): string | null {
  try {
    const st = lstatSync(filePath);
    return st.isFile() && !st.isSymbolicLink() ? `${st.mtimeMs}:${st.size}` : null;
  } catch {
    return null;
  }
}

export function dirStamp(dirPath: string): string {
  try {
    const st = lstatSync(dirPath);
    return st.isDirectory() && !st.isSymbolicLink()
      ? `${st.dev}:${st.ino}:${st.mtimeMs}:${st.ctimeMs}:${st.size}`
      : 'invalid';
  } catch {
    return 'missing';
  }
}

export function validatePackAssetPaths(pack: AnyPack, packRootDir: string): string[] {
  const errors: string[] = [];
  const checkAsset = (relPath: string, label: string): void => {
    try {
      const resolved = resolveConfinedPath(packRootDir, relPath, { mustExist: true, allowSymlink: false });
      const st = lstatSync(resolved);
      if (!st.isFile() || st.isSymbolicLink()) errors.push(`${label}: not a regular file (${relPath})`);
      else if (st.size > PACK_MAX_ASSET_BYTES) errors.push(`${label}: exceeds ${PACK_MAX_ASSET_BYTES} bytes (${relPath})`);
    } catch (err) {
      errors.push(`${label}: ${(err as Error).message}`);
    }
  };
  if (pack.kind === 'entity') {
    for (const [stateName, anim] of Object.entries(pack.states)) checkAsset(anim.sprite, `states.${stateName}.sprite`);
  } else if (pack.kind === 'sound' && pack.samples) {
    for (const [slot, entry] of Object.entries(pack.samples)) checkAsset(entry.file, `samples.${slot}.file`);
  } else if (pack.kind === 'theme' && pack.customCssFile) {
    checkAsset(pack.customCssFile, 'customCssFile');
  }
  return errors;
}

export function parsePackByKind(kind: PackKind, raw: unknown) {
  switch (kind) {
    case 'entity': return EntityPackSchema.safeParse(raw);
    case 'sound': return SoundPackSchema.safeParse(raw);
    case 'theme': return ThemePackSchema.safeParse(raw);
    case 'scene': return ScenePackSchema.safeParse(raw);
    case 'rules': return RulesPackSchema.safeParse(raw);
  }
}
