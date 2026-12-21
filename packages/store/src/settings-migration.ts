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
    pianoMelodyTrack: rawSensory?.pianoMelodyTrack ?? 'clair-de-lune',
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
