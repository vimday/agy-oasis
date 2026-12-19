import { existsSync, readFileSync } from 'node:fs';
import {
  applyScenePreset,
  createDefaultOasisConfig,
  getOasisPaths,
  OasisConfigPatchSchema,
  OasisConfigSchema,
  ScenePresetSchema,
  type OasisConfig,
  type OasisConfigPatch,
  type OasisPathEnv,
  type ScenePreset,
} from '@agy-oasis/protocol';
import { writeSecureJson } from './atomic-fs.js';
import type { OasisDb } from './oasis-db.js';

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

export interface MigratedConfigResult {
  value: unknown;
  migrated: boolean;
}

/**
 * Idempotently migrates legacy v1 / pre-V3.1 Oasis configs to v2:
 * - Stops legacy host theme hijacking (`applyToHost: false`, `enabled: false`, `mist+light -> auto`).
 * - Ensures `locale.translateHostUi` defaults to `false` and `telemetry.hudShowExportMd` defaults
 *   to `false` while preserving explicit user `locale` (or `'auto'`) and all other settings.
 */
export function migrateRawConfig(raw: unknown): MigratedConfigResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { value: raw, migrated: false };
  }
  const obj = raw as Record<string, unknown>;
  const asObj = (v: unknown): Record<string, unknown> | undefined =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

  const rawTheme = asObj(obj.theme);
  const rawLocale = asObj(obj.locale);
  const rawTelemetry = asObj(obj.telemetry);
  const rawSensory = asObj(obj.sensory);
  const hasFlatLocale = typeof obj.locale === 'string';
  const hasFlatTranslate = typeof obj.translateHostUi === 'boolean';

  const needsV2Theme = obj.version !== 2 || !rawTheme || rawTheme.applyToHost === undefined;
  const needsLocaleDefaults =
    hasFlatLocale || hasFlatTranslate || !rawLocale || rawLocale.translateHostUi === undefined;
  const needsTelemetryDefaults = !rawTelemetry || rawTelemetry.hudShowExportMd === undefined;
  const needsSensoryDefaults =
    !rawSensory ||
    rawSensory.pianoTypingMode === undefined ||
    rawSensory.pianoMelodyTrack === undefined ||
    rawSensory.pianoMelodyLoop === undefined;

  if (!needsV2Theme && !needsLocaleDefaults && !needsTelemetryDefaults && !needsSensoryDefaults) {
    return { value: raw, migrated: false };
  }

  let nextTheme: Record<string, unknown> | undefined = rawTheme;
  if (needsV2Theme) {
    nextTheme = { ...(rawTheme ?? {}), applyToHost: false, enabled: false };
    const rawParams = asObj(nextTheme.params);
    if (rawParams) {
      const nextParams = { ...rawParams };
      if (nextTheme.preset === 'mist' && nextParams.mode === 'light') {
        nextParams.mode = 'auto';
      }
      nextTheme.params = nextParams;
    }
  }

  const nextLocale: Record<string, unknown> = { ...(rawLocale ?? {}) };
  if (hasFlatLocale && nextLocale.locale === undefined) nextLocale.locale = obj.locale;
  if (nextLocale.locale === undefined) nextLocale.locale = 'auto';
  if (nextLocale.translateHostUi === undefined) {
    nextLocale.translateHostUi = hasFlatTranslate ? obj.translateHostUi : false;
  }

  const nextTelemetry: Record<string, unknown> = {
    ...(rawTelemetry ?? {}),
    hudShowExportMd:
      typeof rawTelemetry?.hudShowExportMd === 'boolean' ? rawTelemetry.hudShowExportMd : false,
  };

  const nextSensory: Record<string, unknown> = {
    ...(rawSensory ?? {}),
    pianoTypingMode: rawSensory?.pianoTypingMode ?? 'melody',
    pianoMelodyTrack: rawSensory?.pianoMelodyTrack ?? 'nocturne',
    pianoMelodyLoop: rawSensory?.pianoMelodyLoop ?? 'repeat',
  };

  const out: Record<string, unknown> = {
    ...obj,
    version: 2,
    theme: nextTheme,
    locale: nextLocale,
    telemetry: nextTelemetry,
    sensory: nextSensory,
  };
  if (hasFlatTranslate) delete out.translateHostUi;

  return { value: out, migrated: true };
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
        listener(config);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  private loadRaw(): unknown {
    if (this.db) {
      const fromDb = this.db.getSetting<unknown>(SETTINGS_DB_KEY);
      if (fromDb && typeof fromDb === 'object') return fromDb;
    }
    if (this.configPath && existsSync(this.configPath)) {
      try {
        return JSON.parse(readFileSync(this.configPath, 'utf8'));
      } catch {
        // Corrupt file falls back to safe defaults.
      }
    }
    return null;
  }

  private persist(config: OasisConfig, notify = true): void {
    this.cached = config;
    if (this.db) {
      this.db.setSetting(SETTINGS_DB_KEY, config);
    }
    if (this.mirrorToFile && this.configPath) {
      try {
        writeSecureJson(this.configPath, config, true);
      } catch {
        // Non-fatal if running in read-only test dir when DB is in-memory.
      }
    }
    if (notify) this.emit(config);
  }

  getConfig(forceReload = false): OasisConfig {
    if (this.cached && !forceReload) return structuredClone(this.cached);
    const raw = this.loadRaw();
    const cleaned = raw ? sanitizePlainValue(raw, true) : undefined;
    const { value: candidate, migrated } = migrateRawConfig(cleaned);
    const parsed = OasisConfigSchema.safeParse(candidate);
    const config = parsed.success ? parsed.data : createDefaultOasisConfig('zen');
    if (migrated && parsed.success) {
      this.persist(config, false);
    } else {
      this.cached = config;
    }
    return structuredClone(config);
  }

  updateConfig(rawPatch: OasisConfigPatch): OasisConfig {
    const cleaned = sanitizePlainValue(rawPatch, true);
    const patch = OasisConfigPatchSchema.parse(cleaned);
    const current = this.getConfig();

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

    let next: OasisConfig = {
      ...current,
      ...(patch.scene ? { scene: patch.scene } : {}),
      locale: mergeSection(current.locale, patch.locale),
      theme: nextTheme,
      sensory: mergeSection(current.sensory, patch.sensory),
      telemetry: mergeSection(current.telemetry, patch.telemetry),
      composer: mergeSection(current.composer, patch.composer),
      accounts: mergeSection(current.accounts, patch.accounts),
      proxy: mergeSection(current.proxy, patch.proxy),
      sync: mergeSection(current.sync, patch.sync),
      ai: mergeSection(current.ai, patch.ai),
      externalAgents: mergeSection(current.externalAgents, patch.externalAgents),
      packs: mergeSection(current.packs, patch.packs),
      enabledPackIds: mergeSection(current.enabledPackIds, patch.enabledPackIds),
    };

    next = OasisConfigSchema.parse(next);
    this.persist(next);
    return structuredClone(next);
  }

  applyScenePreset(scene: ScenePreset): OasisConfig {
    const validScene = ScenePresetSchema.parse(scene);
    const next = applyScenePreset(this.getConfig(), validScene);
    this.persist(next);
    return structuredClone(next);
  }

  resetSection(section: OasisConfigSection): OasisConfig {
    const current = this.getConfig();
    const defaults = createDefaultOasisConfig(current.scene);
    const next: OasisConfig = OasisConfigSchema.parse({
      ...current,
      [section]: defaults[section],
    });
    this.persist(next);
    return structuredClone(next);
  }

  resetAll(scene: ScenePreset = 'zen'): OasisConfig {
    const next = createDefaultOasisConfig(ScenePresetSchema.parse(scene));
    this.persist(next);
    return structuredClone(next);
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
    this.persist(parsed);
    return structuredClone(parsed);
  }
}
