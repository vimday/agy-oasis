import { existsSync, readFileSync } from 'node:fs';
import {
  applyScenePreset,
  createDefaultOasisConfig,
  getOasisPaths,
  isDesktopPetStyleValidForCharacter,
  OasisConfigPatchSchema,
  OasisConfigSchema,
  ScenePresetSchema,
  type OasisConfig,
  type OasisConfigPatch,
  type OasisPathEnv,
  type ScenePreset,
} from '@agy-oasis/protocol';
import { migrateRawConfig } from './settings-migration.js';
import { writeSecureJson } from './atomic-fs.js';
import type { OasisDb } from './oasis-db.js';

export { migrateRawConfig, type MigratedConfigResult } from './settings-migration.js';

export type OasisConfigSection = Exclude<keyof OasisConfig, 'version' | 'scene'>;

const SETTINGS_DB_KEY = 'oasis_config_v1';
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const PUBLIC_SAFE_KEYS = new Set(['hasApiKey']);
const SECRET_KEY_RE = /(?:api[_-]?key|secret|password|passwd|token|credential|private[_-]?key|refresh[_-]?token|cookie)/i;

function sanitizePlainValue(value: unknown, stripSecrets: boolean, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizePlainValue(item, stripSecrets, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    if (stripSecrets && SECRET_KEY_RE.test(k) && !PUBLIC_SAFE_KEYS.has(k)) continue;
    out[k] = sanitizePlainValue(v, stripSecrets, depth + 1);
  }
  return out;
}

function mergeSection<T extends Record<string, unknown>>(
  base: T,
  patch: Partial<T> | undefined,
): T {
  if (!patch) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (FORBIDDEN_KEYS.has(k) || v === undefined) continue;
    const prev = out[k];
    if (
      prev &&
      v &&
      typeof prev === 'object' &&
      typeof v === 'object' &&
      !Array.isArray(prev) &&
      !Array.isArray(v)
    ) {
      out[k] = mergeSection(prev as Record<string, unknown>, v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

export interface SettingsStoreOptions {
  db?: OasisDb | null;
  configPath?: string;
  env?: OasisPathEnv;
  mirrorToFile?: boolean;
}

export class SettingsStore {
  private readonly db: OasisDb | null;
  readonly configPath: string;
  private readonly mirrorToFile: boolean;
  private cached: OasisConfig | null = null;
  private cachedSource: string | null = null;
  private readonly listeners = new Set<(config: OasisConfig) => void>();

  constructor(options: SettingsStoreOptions = {}) {
    this.db = options.db ?? null;
    this.configPath = options.configPath ?? getOasisPaths(options.env).configPath;
    this.mirrorToFile = options.mirrorToFile ?? true;
  }

  onChange(listener: (config: OasisConfig) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(config: OasisConfig): void {
    for (const listener of this.listeners) {
      try {
        listener(structuredClone(config));
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  private readConfig(source: string | null): { config: OasisConfig; migrated: boolean } {
    let raw: unknown;
    if (source) {
      try { raw = JSON.parse(source); } catch { /* Fall back to the file mirror. */ }
    }
    if (!raw && this.configPath && existsSync(this.configPath)) {
      try { raw = JSON.parse(readFileSync(this.configPath, 'utf8')); } catch { /* Fall back to defaults. */ }
    }
    const { value, migrated } = migrateRawConfig(sanitizePlainValue(raw, true));
    const parsed = OasisConfigSchema.safeParse(value);
    return parsed.success
      ? { config: parsed.data, migrated }
      : { config: createDefaultOasisConfig(), migrated: false };
  }

  /** Read and merge under the same SQLite writer lock, even for stale CLI/App instances. */
  private commit(change: (current: OasisConfig) => OasisConfig, notify = true): OasisConfig {
    const write = () => {
      const current = !this.db && !this.mirrorToFile && this.cached
        ? structuredClone(this.cached)
        : this.readConfig(this.db?.getSettingJson(SETTINGS_DB_KEY) ?? null).config;
      const next = change(current);
      this.db?.setSetting(SETTINGS_DB_KEY, next);
      if (this.mirrorToFile && this.configPath) {
        try {
          writeSecureJson(this.configPath, next, true);
        } catch (error) {
          // SQLite is authoritative. In file-only mode a failed write must reach the caller.
          if (!this.db) throw error;
        }
      }
      return next;
    };
    const config = this.db ? this.db.transaction(write) : write();
    this.cached = config;
    this.cachedSource = this.db ? JSON.stringify(config) : null;
    if (notify) this.emit(config);
    return structuredClone(config);
  }

  getConfig(forceReload = false): OasisConfig {
    // Compare the actual row, not millisecond timestamps that can collide between writers.
    const source = this.db?.getSettingJson(SETTINGS_DB_KEY) ?? null;
    if (this.cached && !forceReload && this.cachedSource === source) return structuredClone(this.cached);
    const { config, migrated } = this.readConfig(source);
    if (migrated) return this.commit((current) => current, false);
    this.cached = config;
    this.cachedSource = source;
    return structuredClone(config);
  }

  reloadConfig(): OasisConfig {
    const current = this.getConfig(true);
    this.emit(current);
    return current;
  }

  updateConfig(rawPatch: OasisConfigPatch): OasisConfig {
    const patch = OasisConfigPatchSchema.parse(sanitizePlainValue(rawPatch, true));
    return this.commit((current) => this.mergeConfig(current, patch));
  }

  private mergeConfig(current: OasisConfig, patch: OasisConfigPatch): OasisConfig {
    const rawThemePatch = patch.theme
      ? ({ ...patch.theme } as Partial<OasisConfig['theme']> & { resetToNative?: boolean })
      : undefined;
    const resetToNative = rawThemePatch?.resetToNative === true;
    if (rawThemePatch) delete rawThemePatch.resetToNative;

    let nextTheme = mergeSection(current.theme, rawThemePatch);
    if (resetToNative) {
      nextTheme = {
        ...nextTheme,
        applyToHost: false,
        enabled: false,
        customCssThemeId: null,
        params: { ...nextTheme.params, mode: 'auto', customCssThemeId: null },
      };
    } else if (rawThemePatch?.applyToHost !== undefined) {
      nextTheme.applyToHost = rawThemePatch.applyToHost;
      if (rawThemePatch.enabled === undefined) {
        nextTheme.enabled = rawThemePatch.applyToHost;
      }
    } else if (rawThemePatch?.enabled === false) {
      nextTheme.applyToHost = false;
    }

    const nextDesktopPet = mergeSection(current.desktopPet, patch.desktopPet);
    if (
      patch.desktopPet?.anchor
      && patch.desktopPet.anchor !== 'custom'
      && patch.desktopPet.x === undefined
      && patch.desktopPet.y === undefined
    ) {
      nextDesktopPet.x = null;
      nextDesktopPet.y = null;
    }
    if (
      patch.desktopPet?.character
      && patch.desktopPet.character !== current.desktopPet.character
      && patch.desktopPet.style === undefined
      && !isDesktopPetStyleValidForCharacter(nextDesktopPet.character, nextDesktopPet.style)
    ) {
      nextDesktopPet.style = 'auto';
    }

    const next: OasisConfig = {
      ...current,
      ...(patch.scene ? { scene: patch.scene } : {}),
      locale: mergeSection(current.locale, patch.locale),
      theme: nextTheme,
      sensory: mergeSection(current.sensory, patch.sensory),
      desktopPet: nextDesktopPet,
      telemetry: mergeSection(current.telemetry, patch.telemetry),
      composer: mergeSection(current.composer, patch.composer),
      accounts: mergeSection(current.accounts, patch.accounts),
      proxy: mergeSection(current.proxy, patch.proxy),
      sync: mergeSection(current.sync, patch.sync),
      ai: mergeSection(current.ai, patch.ai),
      externalAgents: mergeSection(current.externalAgents, patch.externalAgents),
      packs: mergeSection(current.packs, patch.packs),
      updates: mergeSection(current.updates, patch.updates),
      enabledPackIds: mergeSection(current.enabledPackIds, patch.enabledPackIds),
    };

    return OasisConfigSchema.parse(next);
  }

  applyScenePreset(scene: ScenePreset): OasisConfig {
    const validScene = ScenePresetSchema.parse(scene);
    return this.commit((current) => applyScenePreset(current, validScene));
  }

  resetSection(section: OasisConfigSection): OasisConfig {
    return this.commit((current) => {
      const defaults = createDefaultOasisConfig(current.scene);
      return OasisConfigSchema.parse({ ...current, [section]: defaults[section] });
    });
  }

  resetAll(scene: ScenePreset = 'studio'): OasisConfig {
    const next = createDefaultOasisConfig(ScenePresetSchema.parse(scene));
    return this.commit(() => next);
  }

  exportConfig(options: { stripSecrets?: boolean } = {}): {
    schema: 'agy-oasis-config/v1';
    exportedAt: string;
    config: OasisConfig;
  } {
    const { stripSecrets = true } = options;
    const current = this.getConfig();
    const sanitized = OasisConfigSchema.parse(sanitizePlainValue(current, stripSecrets));
    if (stripSecrets) {
      sanitized.proxy.username = '';
      sanitized.sync.webdavUsername = '';
      sanitized.ai.providers = sanitized.ai.providers.map((p) => ({ ...p, hasApiKey: false }));
    }
    return {
      schema: 'agy-oasis-config/v1',
      exportedAt: new Date().toISOString(),
      config: sanitized,
    };
  }

  importConfig(rawInput: unknown): OasisConfig {
    const envelope =
      rawInput && typeof rawInput === 'object' && 'config' in rawInput
        ? (rawInput as { config: unknown }).config
        : rawInput;
    const sanitized = sanitizePlainValue(envelope, true);
    const { value: candidate } = migrateRawConfig(sanitized);
    const parsed = OasisConfigSchema.parse(candidate);
    return this.commit(() => parsed);
  }
}
