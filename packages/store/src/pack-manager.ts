import { existsSync, lstatSync, readdirSync, rmSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import {
  AnyPackSchema, assertPackJsonByteLimit, EntityPackSchema, getOasisPaths, isSafePackId,
  PACK_MAX_ASSET_BYTES, PACK_MAX_JSON_BYTES, RulesPackSchema, ScenePackSchema, SoundPackSchema, ThemePackSchema,
  type AnyPack, type EntityPack, type LoadedPackSummary, type OasisPathEnv, type PackKind,
  type RulesPack, type ScenePack, type SoundPack, type ThemePack,
} from '@agy-oasis/protocol';
import {
  atomicWriteJson, ensureSecureDir, readFileNoFollow, resolveConfinedPath, SECURE_DIR_MODE, SECURE_FILE_MODE,
} from './atomic-fs.js';
import type { OasisDb } from './oasis-db.js';
import type { SettingsStore } from './settings-store.js';
import {
  detectDefaultPrismPetAssetsDir, importPrismPetSpritesIntoDir,
  type PrismPetImportOptions, type PrismPetImportResult,
} from './prismpet-importer.js';

export { detectDefaultPrismPetAssetsDir };
export type { EntityPack, SoundPack, ThemePack, ScenePack, RulesPack, PrismPetImportOptions, PrismPetImportResult };

const MAX_PACKS_PER_KIND = 50;
const PACK_TOGGLE_DB_KEY = 'pack_toggle_state_v1';
const IMAGE_MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const PACK_DIR_AND_FILENAME: Record<PackKind, { subDir: string; manifestName: string }> = {
  entity: { subDir: 'entities', manifestName: 'entity.pack.json' },
  sound: { subDir: 'sounds', manifestName: 'sound.pack.json' },
  theme: { subDir: 'themes', manifestName: 'theme.pack.json' },
  scene: { subDir: 'scenes', manifestName: 'scene.pack.json' },
  rules: { subDir: 'rules', manifestName: 'rules.pack.json' },
};
export interface LoadedPackEntry<T extends AnyPack = AnyPack> { summary: LoadedPackSummary; pack: T | null; rootDir: string; stamp: string; }
function fileStamp(filePath: string): string | null {
  try { const st = lstatSync(filePath); return st.isFile() && !st.isSymbolicLink() ? `${st.mtimeMs}:${st.size}` : null; } catch { return null; }
}

function validatePackAssetPaths(pack: AnyPack, packRootDir: string): string[] {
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

function parseByKind(kind: PackKind, raw: unknown) {
  switch (kind) {
    case 'entity': return EntityPackSchema.safeParse(raw);
    case 'sound': return SoundPackSchema.safeParse(raw);
    case 'theme': return ThemePackSchema.safeParse(raw);
    case 'scene': return ScenePackSchema.safeParse(raw);
    case 'rules': return RulesPackSchema.safeParse(raw);
  }
}

export interface PackManagerOptions { packsDir?: string; env?: OasisPathEnv; db?: OasisDb | null; settingsStore?: SettingsStore | null; }

export class PackManager {
  readonly packsDir: string;
  private readonly db: OasisDb | null;
  private readonly settingsStore: SettingsStore | null;
  private readonly cache = new Map<string, LoadedPackEntry>();
  private readonly enabledState = new Map<string, boolean>();

  constructor(options: PackManagerOptions = {}) {
    this.packsDir = options.packsDir ? resolve(options.packsDir) : getOasisPaths(options.env).packsDir;
    this.db = options.db ?? null;
    this.settingsStore = options.settingsStore ?? null;
    this.hydrateToggleState();
  }

  private hydrateToggleState(): void {
    const fromDb = this.db?.getSetting<Record<string, boolean>>(PACK_TOGGLE_DB_KEY);
    if (fromDb && typeof fromDb === 'object') {
      for (const [k, v] of Object.entries(fromDb)) this.enabledState.set(k, Boolean(v));
    }
    const fromCfg = this.settingsStore?.getConfig().enabledPackIds;
    if (fromCfg && typeof fromCfg === 'object') {
      for (const [k, v] of Object.entries(fromCfg)) this.enabledState.set(k, Boolean(v));
    }
  }

  ensurePackDirs(): void {
    ensureSecureDir(this.packsDir, SECURE_DIR_MODE);
    for (const { subDir } of Object.values(PACK_DIR_AND_FILENAME)) ensureSecureDir(join(this.packsDir, subDir), SECURE_DIR_MODE);
  }
  kindDir(kind: PackKind): string { return join(this.packsDir, PACK_DIR_AND_FILENAME[kind].subDir); }
  isPackEnabled(packId: string): boolean { return this.enabledState.get(packId) ?? true; }
  getEnabledPackMap(): Record<string, boolean> { return Object.fromEntries(this.enabledState.entries()); }
  togglePack(packId: string, enabled: boolean): { ok: boolean; id: string; enabled: boolean } {
    if (!isSafePackId(packId)) throw Object.assign(new Error(`Invalid pack id: ${packId}`), { code: 'INVALID_PACK_ID' });
    const next = Boolean(enabled);
    this.enabledState.set(packId, next);
    this.db?.setSetting(PACK_TOGGLE_DB_KEY, Object.fromEntries(this.enabledState.entries()));
    this.settingsStore?.updateConfig({ enabledPackIds: { [packId]: next } });
    return { ok: true, id: packId, enabled: next };
  }

  reloadIfChanged(kinds: readonly PackKind[] = ['entity', 'sound', 'theme', 'scene', 'rules']): LoadedPackSummary[] {
    this.hydrateToggleState();
    const activeKeys = new Set<string>();
    const results: LoadedPackSummary[] = [];

    for (const kind of kinds) {
      const dir = this.kindDir(kind);
      if (!existsSync(dir)) continue;
      let entries;
      try { entries = readdirSync(dir, { withFileTypes: true }); } catch { continue; }

      const manifestName = PACK_DIR_AND_FILENAME[kind].manifestName;
      let count = 0;
      for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        if (count >= MAX_PACKS_PER_KIND || entry.isSymbolicLink()) continue;
        let manifestPath: string;
        let rootDir: string;
        let fallbackId: string;

        if (entry.isDirectory()) {
          if (!isSafePackId(entry.name)) continue;
          rootDir = join(dir, entry.name);
          manifestPath = join(rootDir, manifestName);
          if (!existsSync(manifestPath)) continue;
          fallbackId = entry.name;
        } else if (entry.isFile() && entry.name.endsWith('.pack.json')) {
          rootDir = dir;
          manifestPath = join(dir, entry.name);
          fallbackId = entry.name.replace(/\.pack\.json$/i, '').replace(/[^a-z0-9._-]/gi, '-').toLowerCase();
          if (!isSafePackId(fallbackId)) continue;
        } else {
          continue;
        }

        const stamp = fileStamp(manifestPath);
        if (!stamp) continue;
        count++;
        const cacheKey = `${kind}:${manifestPath}`;
        activeKeys.add(cacheKey);
        const cached = this.cache.get(cacheKey);
        if (cached && cached.stamp === stamp) { results.push(cached.summary); continue; }
        const loaded = this.loadSinglePack(kind, manifestPath, rootDir, fallbackId, stamp);
        this.cache.set(cacheKey, loaded);
        results.push(loaded.summary);
      }
    }

    const prefixes = kinds.map((k) => `${k}:`);
    for (const key of this.cache.keys()) {
      if (prefixes.some((p) => key.startsWith(p)) && !activeKeys.has(key)) this.cache.delete(key);
    }
    return results;
  }

  private loadSinglePack(kind: PackKind, manifestPath: string, rootDir: string, fallbackId: string, stamp: string): LoadedPackEntry {
    const mtimeMs = (() => { try { return statSync(manifestPath).mtimeMs; } catch { return 0; } })();
    try {
      const rawBuf = readFileNoFollow(manifestPath, { maxBytes: PACK_MAX_JSON_BYTES, rootDir: this.packsDir });
      assertPackJsonByteLimit(rawBuf);
      const validated = parseByKind(kind, JSON.parse(rawBuf.toString('utf8')));
      if (!validated.success) {
        const errors = validated.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`);
        return { rootDir, stamp, pack: null, summary: { id: fallbackId, kind, name: fallbackId, version: '0.0.0', sourcePath: manifestPath, mtimeMs, valid: false, errors } };
      }
      const pack = validated.data as AnyPack;
      const assetErrors = validatePackAssetPaths(pack, rootDir);
      if (assetErrors.length > 0) {
        return { rootDir, stamp, pack: null, summary: { id: pack.meta.id, kind, name: pack.meta.name, version: pack.meta.version, sourcePath: manifestPath, mtimeMs, valid: false, errors: assetErrors } };
      }
      return { rootDir, stamp, pack, summary: { id: pack.meta.id, kind, name: pack.meta.name, version: pack.meta.version, sourcePath: manifestPath, mtimeMs, valid: true } };
    } catch (err) {
      return { rootDir, stamp, pack: null, summary: { id: fallbackId, kind, name: fallbackId, version: '0.0.0', sourcePath: manifestPath, mtimeMs, valid: false, errors: [(err as Error).message] } };
    }
  }

  listSummaries(kind?: PackKind): LoadedPackSummary[] {
    this.reloadIfChanged(kind ? [kind] : undefined);
    const out: LoadedPackSummary[] = [];
    for (const entry of this.cache.values()) {
      if (!kind || entry.summary.kind === kind) out.push(entry.summary);
    }
    return out;
  }

  listLoadedEntries(kind?: PackKind): LoadedPackEntry[] {
    this.reloadIfChanged(kind ? [kind] : undefined);
    const out: LoadedPackEntry[] = [];
    for (const entry of this.cache.values()) {
      if (!kind || entry.summary.kind === kind) out.push(entry);
    }
    return out;
  }

  getPack<T extends AnyPack = AnyPack>(kind: T['kind'], id: string, opts?: { skipReload?: boolean }): { pack: T; rootDir: string } | null {
    if (!opts?.skipReload) this.reloadIfChanged([kind]);
    for (const entry of this.cache.values()) {
      if (entry.summary.kind === kind && entry.summary.id === id && entry.pack) {
        return { pack: entry.pack as T, rootDir: entry.rootDir };
      }
    }
    return null;
  }

  getValidPacks<T extends AnyPack = AnyPack>(kind: T['kind']): T[] {
    this.reloadIfChanged([kind]);
    const out: T[] = [];
    for (const entry of this.cache.values()) {
      if (entry.summary.kind === kind && entry.pack && this.isPackEnabled(entry.summary.id)) out.push(entry.pack as T);
    }
    return out;
  }

  resolveAssetInRoot(rootDir: string, relPath: string): string | null {
    try {
      const resolved = resolveConfinedPath(rootDir, relPath, { mustExist: true, allowSymlink: false });
      const st = lstatSync(resolved);
      return st.isFile() && !st.isSymbolicLink() && st.size <= PACK_MAX_ASSET_BYTES ? resolved : null;
    } catch {
      return null;
    }
  }

  /** Safely resolves a pack asset path inside `~/.gemini/oasis/packs` with zero path traversal or symlink escape. */
  resolvePackAssetFile(packId: string, relPath: string, kind?: PackKind): string | null {
    if (!isSafePackId(packId)) return null;
    const kinds: readonly PackKind[] = kind ? [kind] : ['entity', 'sound', 'theme', 'scene', 'rules'];
    for (const k of kinds) {
      const found = this.getPack(k, packId);
      if (found) return this.resolveAssetInRoot(found.rootDir, relPath);
    }
    return null;
  }

  /** Reads validated `EntityPack` sprite assets as base64 Data URIs (`{ [state]: 'data:image/png;base64,...' }`). */
  readEntityPackDataUris(
    packId: string,
    speciesIdsOrOptions: readonly string[] | { states?: readonly string[]; maxTotalBytes?: number; skipReload?: boolean } = {},
  ): Record<string, string> {
    const listArg: readonly string[] | null = Array.isArray(speciesIdsOrOptions) ? speciesIdsOrOptions : null;
    const optsArg = Array.isArray(speciesIdsOrOptions)
      ? null
      : (speciesIdsOrOptions as { states?: readonly string[]; maxTotalBytes?: number; skipReload?: boolean });
    const maxTotal = optsArg?.maxTotalBytes ?? 8 * 1024 * 1024;
    const found = this.getPack<EntityPack>('entity', packId, { skipReload: optsArg?.skipReload });
    const out: Record<string, string> = {};
    let totalBytes = 0;

    const readPack = (entry: { pack: EntityPack; rootDir: string }, prefix: string, filter?: Set<string>): void => {
      for (const [stateName, anim] of Object.entries(entry.pack.states)) {
        if (filter && !filter.has(stateName)) continue;
        const mime = IMAGE_MIME_BY_EXT[extname(anim.sprite).toLowerCase()];
        if (!mime) continue;
        try {
          const fp = resolveConfinedPath(entry.rootDir, anim.sprite, { mustExist: true, allowSymlink: false });
          const buf = readFileNoFollow(fp, { maxBytes: PACK_MAX_ASSET_BYTES, rootDir: entry.rootDir });
          if (totalBytes + buf.length > maxTotal) return;
          totalBytes += buf.length;
          out[prefix ? `${prefix}:${stateName}` : stateName] = `data:${mime};base64,${buf.toString('base64')}`;
        } catch { /* skip unreadable sprite */ }
      }
    };

    if (found) {
      const stateFilter = listArg
        ? (listArg.some((s) => s in found.pack.states) ? new Set(listArg) : undefined)
        : optsArg?.states ? new Set(optsArg.states) : undefined;
      readPack(found, '', stateFilter);
      if (!listArg || stateFilter) return out;
    }
    if (listArg) {
      for (const sp of listArg) {
        const spFound = this.getPack<EntityPack>('entity', sp) ?? this.getPack<EntityPack>('entity', `prismpet-${sp}`);
        if (spFound) readPack(spFound, sp);
      }
    }
    return out;
  }

  savePack(rawPack: AnyPack): { manifestPath: string; pack: AnyPack } {
    const pack = AnyPackSchema.parse(rawPack);
    this.ensurePackDirs();
    const packDir = resolveConfinedPath(this.kindDir(pack.kind), pack.meta.id, { mustExist: false, allowSymlink: false });
    ensureSecureDir(packDir, SECURE_DIR_MODE);
    const manifestPath = join(packDir, PACK_DIR_AND_FILENAME[pack.kind].manifestName);
    assertPackJsonByteLimit(JSON.stringify(pack, null, 2));
    atomicWriteJson(manifestPath, pack, { mode: SECURE_FILE_MODE, dirMode: SECURE_DIR_MODE });
    this.reloadIfChanged([pack.kind]);
    return { manifestPath, pack };
  }

  deletePack(kind: PackKind, id: string): boolean {
    if (!isSafePackId(id)) throw Object.assign(new Error(`Invalid pack id: ${id}`), { code: 'INVALID_PACK_ID' });
    const dir = this.kindDir(kind);
    if (!existsSync(dir)) return false;
    try {
      const target = resolveConfinedPath(dir, id, { mustExist: true, allowSymlink: false });
      const st = lstatSync(target);
      if (st.isDirectory() || st.isFile()) {
        rmSync(target, { recursive: true, force: true });
        this.reloadIfChanged([kind]);
        return true;
      }
      return false;
    } catch {
      try {
        const flat = resolveConfinedPath(dir, `${id}.pack.json`, { mustExist: true, allowSymlink: false });
        if (lstatSync(flat).isFile()) { rmSync(flat, { force: true }); this.reloadIfChanged([kind]); return true; }
      } catch {}
      return false;
    }
  }

  importPrismPetSprites(options: PrismPetImportOptions = {}): PrismPetImportResult {
    this.ensurePackDirs();
    return importPrismPetSpritesIntoDir(this.kindDir('entity'), (p) => this.savePack(p), options);
  }
}
