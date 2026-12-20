import {
  DomTranslator,
  parseCustomI18nOverlay,
  resolveEffectiveLocale,
  type CustomI18nOverlay,
  type LocaleId,
  type OasisI18n,
} from '@agy-oasis/i18n';
import { SCENE_PRESET_PATCHES, type OasisConfig, type OasisConfigPatch, type ScenePreset, type ThemePresetId } from '@agy-oasis/protocol';
import {
  PRESET_SEEDS,
  type AppliedThemeHandle,
  applyThemeToDocument,
  clearThemeFromDocument,
  compileFromThemeConfig,
  detectNativeHostIsDark,
} from '@agy-oasis/theme-engine';
import { detectNativeHostLang } from './shadow-theme.js';
import type { StageRuntimeContext, StageState } from './types.js';

export const SCENE_DEFAULTS: Record<ScenePreset, OasisConfigPatch> = SCENE_PRESET_PATCHES;

export function buildPresetThemePatch(preset: ThemePresetId): OasisConfigPatch {
  const seed = PRESET_SEEDS[preset];
  return {
    theme: {
      preset,
      params: {
        mode: seed.mode,
        baseL: seed.baseL,
        stepDeltaL: seed.stepDeltaL,
        accentHue: seed.accentHue,
        accentChroma: seed.accentChroma,
        surfaceHue: seed.surfaceHue,
        surfaceChroma: seed.surfaceChroma,
        warmth: seed.warmth,
        contrast: seed.contrast,
      },
    },
  };
}

export function normalizeI18nOverlay(raw: StageState['customI18nOverlay']): CustomI18nOverlay | null {
  if (!raw) return null;
  if ('global' in raw && 'locales' in raw && typeof raw.global === 'object' && typeof raw.locales === 'object') {
    return raw as CustomI18nOverlay;
  }
  return parseCustomI18nOverlay(raw);
}

export function applyConfigPatch(prev: OasisConfig, patch: OasisConfigPatch): OasisConfig {
  let nextTheme = prev.theme;
  if (patch.theme) {
    const { resetToNative, params, ...rest } = patch.theme;
    nextTheme = {
      ...prev.theme,
      ...rest,
      params: params ? { ...prev.theme.params, ...params } : prev.theme.params,
    };
    if (resetToNative) {
      nextTheme = {
        ...nextTheme,
        applyToHost: false,
        enabled: false,
        customCssThemeId: null,
        params: { ...nextTheme.params, mode: 'auto', customCssThemeId: null },
      };
    } else if (typeof rest.applyToHost === 'boolean') {
      nextTheme = { ...nextTheme, enabled: rest.enabled ?? rest.applyToHost };
    } else if (rest.enabled === false) {
      nextTheme = { ...nextTheme, applyToHost: false };
    }
  }
  return {
    version: prev.version,
    scene: patch.scene ?? prev.scene,
    locale: patch.locale ? { ...prev.locale, ...patch.locale } : prev.locale,
    theme: nextTheme,
    sensory: patch.sensory ? { ...prev.sensory, ...patch.sensory } : prev.sensory,
    telemetry: patch.telemetry ? { ...prev.telemetry, ...patch.telemetry } : prev.telemetry,
    composer: patch.composer ? { ...prev.composer, ...patch.composer } : prev.composer,
    accounts: patch.accounts ? { ...prev.accounts, ...patch.accounts } : prev.accounts,
    proxy: patch.proxy ? { ...prev.proxy, ...patch.proxy } : prev.proxy,
    sync: patch.sync ? { ...prev.sync, ...patch.sync } : prev.sync,
    ai: patch.ai ? { ...prev.ai, ...patch.ai } : prev.ai,
    externalAgents: patch.externalAgents ? { ...prev.externalAgents, ...patch.externalAgents } : prev.externalAgents,
    packs: patch.packs ? { ...prev.packs, ...patch.packs } : prev.packs,
    enabledPackIds: patch.enabledPackIds ? { ...prev.enabledPackIds, ...patch.enabledPackIds } : prev.enabledPackIds,
  };
}

export async function applyStageSettings(ctx: StageRuntimeContext, change: ScenePreset | OasisConfigPatch): Promise<void> {
  const previous = ctx.getState().config;
  const patch = typeof change === 'string' ? SCENE_DEFAULTS[change] : change;
  const next = applyConfigPatch(previous, patch);
  ctx.syncPartial({ config: next });
  if (!ctx.bridge.rpc) return;
  try {
    if (typeof change === 'string') await ctx.bridge.rpc('settings.setScene', { scene: change });
    else await ctx.bridge.rpc('settings.patch', patch);
  } catch {
    // A delayed failure must not discard a newer edit or a host broadcast.
    if (ctx.getState().config === next) ctx.syncPartial({ config: previous });
    ctx.toast(ctx.t('oasis.health.settingUpdateFailed'), 'error');
  }
}

export interface HostThemeLocaleHandles {
  themeHandle: AppliedThemeHandle | null;
  lastThemeHash: string;
  domTranslator: DomTranslator | null;
}

export function resolveStageEffectiveLocale(
  configured: string | undefined,
  doc?: Document | null,
  _win?: Window | null,
  translateHostActive = false,
): LocaleId {
  return resolveEffectiveLocale(configured, detectNativeHostLang(doc, { ignoreDomText: translateHostActive }));
}

export function syncHostThemeAndLocale(
  doc: Document,
  s: StageState,
  parsedOverlay: CustomI18nOverlay | null,
  handles: HostThemeLocaleHandles,
  win?: Window,
  i18n?: OasisI18n | null,
): void {
  const applyHostTheme = Boolean(s.config.theme.applyToHost);
  if (applyHostTheme) {
    const systemMode = detectNativeHostIsDark(doc, win) ? 'dark' : 'light';
    const compiled = compileFromThemeConfig(s.config.theme, {
      systemMode,
      customCss: s.customCss ?? undefined,
    });
    s.compiledTheme = { tokens: compiled.tokens, hash: compiled.hash };
    if (compiled.hash !== handles.lastThemeHash || !handles.themeHandle) {
      handles.lastThemeHash = compiled.hash;
      const mountOpts = {
        themeId: s.config.theme.preset,
        scheme: compiled.tokens.mode,
        compactLayout: s.config.theme.params.compactLayout,
      };
      if (handles.themeHandle) handles.themeHandle.update(compiled.css, mountOpts);
      else handles.themeHandle = applyThemeToDocument(doc, compiled.css, mountOpts);
    }
  } else {
    s.compiledTheme = null;
    if (handles.themeHandle) {
      handles.themeHandle.dispose();
      handles.themeHandle = null;
    }
    handles.lastThemeHash = '';
    clearThemeFromDocument(doc);
  }

  const effectiveLocale = resolveStageEffectiveLocale(s.config.locale.locale, doc, win, Boolean(handles.domTranslator));
  i18n?.setLocale(effectiveLocale);

  const wantHostTranslate = Boolean(s.config.locale.translateHostUi) && effectiveLocale !== 'en';
  if (wantHostTranslate) {
    if (!handles.domTranslator) {
      handles.domTranslator = new DomTranslator({
        document: doc,
        root: doc.body ?? doc.documentElement,
        locale: effectiveLocale,
        customOverlay: parsedOverlay,
      });
    } else {
      handles.domTranslator.apply(effectiveLocale);
    }
  } else if (handles.domTranslator) {
    handles.domTranslator.dispose();
    handles.domTranslator = null;
  }
}
