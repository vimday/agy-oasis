import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  LocalePreferenceSchema,
  normalizeMarketSymbols,
  ScenePresetSchema,
  ThemePresetIdSchema,
} from '@agy-oasis/protocol';
import { getThemePreset, PRESET_SEEDS } from '@agy-oasis/theme-engine';
import { discoverLocalTypography, loadThemeCss } from '@agy-oasis/theme-engine/node.js';
import { refreshExportedTheme } from './cli-theme.js';
import { petWalkIssue } from './desktop-pet-helpers.js';
import { clearDesktopPetArtCache } from './pet-assets.js';
import { deleteStudioCss, saveStudioCss } from './rpc/custom-css.js';
import { syncPowerProxyWithPassword } from './rpc/proxy-helper.js';
import { saveStudioRules } from './rpc/rules-helper.js';
import { readJsonBody, sendJson, type SidecarRouteContext } from './sidecar-routes.js';

const FORBIDDEN_PATCH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export async function handleConfigAndThemeRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  ctx: SidecarRouteContext,
): Promise<boolean> {
  if (req.method === 'POST' && url.pathname === '/api/settings/reload') {
    // CLI has already committed its change. Never replay a stale preset over newer edits.
    clearDesktopPetArtCache();
    const reloaded = ctx.settings.reloadConfig();
    refreshExportedTheme(ctx.paths.cliDataDir, reloaded.theme);
    ctx.power?.externalAgents.orchestrator.syncApiProviders(reloaded.ai.providers);
    if (ctx.power) syncPowerProxyWithPassword(ctx.power, ctx.settings);
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/scene') {
    const body = await readJsonBody(req);
    const parsed = ScenePresetSchema.safeParse(body.scene);
    if (!parsed.success) { sendJson(res, 400, { ok: false, error: 'invalid scene' }); return true; }
    ctx.settings.applyScenePreset(parsed.data);
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, 200, { ok: true, scene: parsed.data });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/language') {
    const body = await readJsonBody(req);
    const parsedLang = typeof body.language === 'string' ? LocalePreferenceSchema.safeParse(body.language) : null;
    if (parsedLang && !parsedLang.success) { sendJson(res, 400, { ok: false, error: 'invalid language' }); return true; }
    const updated = ctx.settings.updateConfig({
      locale: { ...(parsedLang?.success ? { locale: parsedLang.data } : {}), ...(typeof body.translateHostUi === 'boolean' ? { translateHostUi: body.translateHostUi } : {}) },
    });
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, 200, { ok: true, locale: updated.locale });
    return true;
  }

  if (req.method === 'POST' && (url.pathname === '/api/settings' || url.pathname === '/api/sensory')) {
    const body = await readJsonBody(req);
    const patch: Record<string, unknown> = {};
    const sensory: Record<string, unknown> = {};
    if (typeof body.muted === 'boolean') sensory.muted = body.muted;
    if (typeof body.voice === 'string') sensory.acousticEngine = body.voice === 'grand' ? 'native-grand' : body.voice;
    if (isFiniteNum(body.volume)) sensory.volume = Math.max(0, Math.min(1, body.volume));
    if (isFiniteNum(body.ambientVolume)) sensory.ambientVolume = Math.max(0, Math.min(1, body.ambientVolume));
    if (typeof body.harmonicScale === 'string') sensory.harmonicScale = body.harmonicScale;
    // Keep enum validation atomic. A single invalid field fails the whole edit.
    for (const field of ['pianoMode', 'pianoTypingMode', 'pianoMelodyTrack', 'pianoMelodyLoop', 'ambientSoundscape', 'entityMode', 'instrumentArchetype']) {
      if (body[field] !== undefined) sensory[field] = body[field];
    }
    if (typeof body.origamiForm === 'string') sensory.origamiForm = body.origamiForm;
    if (typeof body.activeEntityPackId === 'string' || body.activeEntityPackId === null) {
      sensory.activeEntityPackId = body.activeEntityPackId;
    }
    if (typeof body.desktopRelay === 'boolean') sensory.desktopRelay = body.desktopRelay;
    if (typeof body.nativeAudioBridge === 'boolean') sensory.nativeAudioBridge = body.nativeAudioBridge;
    if (Object.keys(sensory).length) patch.sensory = sensory;
    if (typeof body.borderBeam === 'boolean' || typeof body.perimeterRing === 'boolean') {
      patch.theme = {
        ...(typeof body.borderBeam === 'boolean' ? { borderBeamEnabled: body.borderBeam } : {}),
        ...(typeof body.perimeterRing === 'boolean' ? { perimeterRingEnabled: body.perimeterRing } : {}),
      };
    }
    const hasMarketChange =
      typeof body.marketTickerEnabled === 'boolean' ||
      typeof body.hudShowMarketTicker === 'boolean' ||
      Array.isArray(body.marketTickerSymbols);
    if (
      typeof body.currency === 'string' ||
      typeof body.hudShowCache === 'boolean' ||
      typeof body.hudShowExportMd === 'boolean' ||
      typeof body.hudShowCompactButton === 'boolean' ||
      hasMarketChange
    ) {
      patch.telemetry = {
        ...(typeof body.currency === 'string' ? { currency: body.currency } : {}),
        ...(typeof body.hudShowCache === 'boolean' ? { hudShowCache: body.hudShowCache } : {}),
        ...(typeof body.hudShowExportMd === 'boolean' ? { hudShowExportMd: body.hudShowExportMd } : {}),
        ...(typeof body.hudShowCompactButton === 'boolean' ? { hudShowCompactButton: body.hudShowCompactButton } : {}),
        ...(typeof body.marketTickerEnabled === 'boolean' ? { marketTickerEnabled: body.marketTickerEnabled } : {}),
        ...(typeof body.hudShowMarketTicker === 'boolean' ? { hudShowMarketTicker: body.hudShowMarketTicker } : {}),
        ...(Array.isArray(body.marketTickerSymbols) ? { marketTickerSymbols: normalizeMarketSymbols(body.marketTickerSymbols.map(String)) } : {}),
      };
    }
    if (typeof body.language === 'string' || typeof body.translateHostUi === 'boolean') {
      patch.locale = {
        ...(typeof body.language === 'string' ? { locale: body.language } : {}),
        ...(typeof body.translateHostUi === 'boolean' ? { translateHostUi: body.translateHostUi } : {}),
      };
    }
    if (typeof body.autoAllowGuard === 'boolean') {
      patch.composer = { ...(patch.composer as Record<string, unknown> | undefined), autoAllowGuard: body.autoAllowGuard };
    }
    if (body.translators && typeof body.translators === 'object') {
      const tr = body.translators as Record<string, unknown>;
      patch.ai = {
        ...(typeof tr.thinkingEnabled === 'boolean' ? { thinkingTranslatorEnabled: tr.thinkingEnabled } : {}),
        ...(typeof tr.titleEnabled === 'boolean' ? { titleTranslatorEnabled: tr.titleEnabled } : {}),
        ...(typeof tr.intentPredictEnabled === 'boolean' ? { intentPredictorEnabled: tr.intentPredictEnabled } : {}),
        ...(typeof tr.promptEnhanceEnabled === 'boolean' ? { promptEnhancerEnabled: tr.promptEnhanceEnabled } : {}),
      };
      if (typeof tr.intentPredictEnabled === 'boolean') {
        patch.composer = { ...(patch.composer as Record<string, unknown> | undefined), intentPredictor: tr.intentPredictEnabled };
      }
    }
    if (body.ai && typeof body.ai === 'object') {
      const a = body.ai as Record<string, unknown>;
      const rawMode = a.thinkingTranslatorMode;
      const mappedMode =
        rawMode === 'llm' ? 'llm' : rawMode === 'free-edge' ? 'free-edge' : rawMode === 'free' || rawMode === 'free-gtx' ? 'free-gtx' : undefined;
      patch.ai = {
        ...(patch.ai as Record<string, unknown> | undefined),
        ...(mappedMode ? { thinkingTranslatorMode: mappedMode } : {}),
        ...(typeof a.defaultProviderId === 'string' || a.defaultProviderId === null
          ? { defaultProviderId: a.defaultProviderId }
          : {}),
      };
    }
    if (body.sync && typeof body.sync === 'object') patch.sync = body.sync;
    if (body.desktopPet && typeof body.desktopPet === 'object' && !Array.isArray(body.desktopPet)) {
      const dp = { ...(body.desktopPet as Record<string, unknown>) };
      if (typeof dp.anchor === 'string' && dp.anchor !== 'custom' && dp.x === undefined && dp.y === undefined) {
        dp.x = null;
        dp.y = null;
      }
      patch.desktopPet = dp;
    }
    if (
      body.updateChannel === 'stable' ||
      body.updateChannel === 'beta' ||
      typeof body.autoCheckUpdates === 'boolean' ||
      typeof body.autoRelaunchHost === 'boolean'
    ) {
      patch.updates = {
        ...(body.updateChannel === 'stable' || body.updateChannel === 'beta' ? { channel: body.updateChannel } : {}),
        ...(typeof body.autoCheckUpdates === 'boolean' ? { autoCheck: body.autoCheckUpdates } : {}),
        ...(typeof body.autoRelaunchHost === 'boolean' ? { autoRelaunchHost: body.autoRelaunchHost } : {}),
      };
    }
    if (body.configPatch && typeof body.configPatch === 'object' && !Array.isArray(body.configPatch)) {
      for (const [k, v] of Object.entries(body.configPatch as Record<string, unknown>)) {
        if (FORBIDDEN_PATCH_KEYS.has(k)) continue;
        const prev = Object.prototype.hasOwnProperty.call(patch, k) ? patch[k] : undefined;
        if (prev && typeof prev === 'object' && !Array.isArray(prev) && v && typeof v === 'object' && !Array.isArray(v)) {
          const safeV: Record<string, unknown> = {};
          for (const [ck, cv] of Object.entries(v as Record<string, unknown>)) {
            if (!FORBIDDEN_PATCH_KEYS.has(ck)) safeV[ck] = cv;
          }
          patch[k] = { ...(prev as Record<string, unknown>), ...safeV };
        } else {
          patch[k] = v;
        }
      }
    }
    const aiP = patch.ai as Record<string, unknown> | undefined;
    const compP = patch.composer as Record<string, unknown> | undefined;
    if (typeof compP?.intentPredictor === 'boolean' && aiP?.intentPredictorEnabled === undefined) {
      patch.ai = { ...aiP, intentPredictorEnabled: compP.intentPredictor };
    } else if (typeof aiP?.intentPredictorEnabled === 'boolean' && compP?.intentPredictor === undefined) {
      patch.composer = { ...compP, intentPredictor: aiP.intentPredictorEnabled };
    }

    const updated = ctx.settings.updateConfig(patch);
    if (body.configPatch && patch.theme) refreshExportedTheme(ctx.paths.cliDataDir, updated.theme);
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, 200, { ok: true, config: updated });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/fonts') {
    sendJson(res, 200, { ok: true, ...discoverLocalTypography() });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/theme') {
    const body = await readJsonBody(req);
    const preset = body.preset === undefined ? undefined : ThemePresetIdSchema.parse(body.preset);
    const updated = body.resetToNative === true
      ? ctx.settings.updateConfig({ theme: { resetToNative: true } })
      : (() => {
          const p: Record<string, unknown> = {};
          const curPreset = ctx.settings.getConfig().theme.preset;
          if (preset && preset !== curPreset && preset in PRESET_SEEDS) {
            const meta = getThemePreset(preset), seed = PRESET_SEEDS[preset as keyof typeof PRESET_SEEDS];
            Object.assign(p, seed);
            if (meta.adaptive) p.mode = 'auto';
            p.inkWarmth = (seed as { inkWarmth?: number }).inkWarmth ?? 0;
            p.flatBorderless = Boolean(meta.flat);
            p.surfaceStyle = meta.flat ? 'flat' : 'layered';
          }
          if (isFiniteNum(body.hue)) p.accentHue = body.hue;
          if (isFiniteNum(body.surfaceHue)) p.surfaceHue = body.surfaceHue;
          if (isFiniteNum(body.chroma)) p.accentChroma = body.chroma;
          if (isFiniteNum(body.lightness)) p.baseL = body.lightness;
          if (isFiniteNum(body.stepDeltaL)) p.stepDeltaL = body.stepDeltaL;
          if (isFiniteNum(body.contrast)) p.contrast = body.contrast;
          if (isFiniteNum(body.surfaceChroma)) p.surfaceChroma = body.surfaceChroma;
          if (isFiniteNum(body.warmth)) p.warmth = body.warmth;
          if (isFiniteNum(body.inkWarmth)) p.inkWarmth = body.inkWarmth;
          if (isFiniteNum(body.radiusScale)) p.radiusScale = body.radiusScale;
          if (isFiniteNum(body.fontWeightScale)) p.fontWeightScale = body.fontWeightScale;
          if (typeof body.mode === 'string') p.mode = body.mode;
          if (typeof body.circadianWarmth === 'boolean') p.circadianWarmth = body.circadianWarmth;
          if (typeof body.compactLayout === 'boolean') p.compactLayout = body.compactLayout;
          if (typeof body.userBubbleTint === 'boolean') p.userBubbleTint = body.userBubbleTint;
          if (typeof body.surfaceStyle === 'string') { p.surfaceStyle = body.surfaceStyle; p.flatBorderless = body.surfaceStyle === 'flat'; }
          if (typeof body.glassMaterial === 'string') p.glassMaterial = body.glassMaterial;
          if (typeof body.ambientWash === 'string') p.ambientWash = body.ambientWash;
          if (typeof body.syntaxStyle === 'string') p.syntaxStyle = body.syntaxStyle;
          if (typeof body.composerFocusStyle === 'string') p.composerFocusStyle = body.composerFocusStyle;
          if (typeof body.fontFamily === 'string') p.fontFamily = body.fontFamily;
          if (typeof body.monoFontFamily === 'string') p.monoFontFamily = body.monoFontFamily;
          if (typeof body.italicFontFamily === 'string') p.italicFontFamily = body.italicFontFamily;
          if (isFiniteNum(body.codeFontSizePx)) p.codeFontSizePx = body.codeFontSizePx;
          if (typeof body.ligatures === 'boolean') p.ligatures = body.ligatures;
          if (typeof body.fontFeatures === 'string') p.fontFeatures = body.fontFeatures;
          if (typeof body.italicComments === 'boolean') p.italicComments = body.italicComments;
          if (typeof body.italicKeywords === 'boolean') p.italicKeywords = body.italicKeywords;
          if (typeof body.fontThicken === 'boolean') p.fontThicken = body.fontThicken;
          if (typeof body.applyMonoToUi === 'boolean') p.applyMonoToUi = body.applyMonoToUi;
          if (typeof body.flatBorderless === 'boolean' && typeof body.surfaceStyle !== 'string') { p.flatBorderless = body.flatBorderless; p.surfaceStyle = body.flatBorderless ? 'flat' : 'layered'; }
          return ctx.settings.updateConfig({
            theme: {
              ...(typeof body.applyToHost === 'boolean' ? { applyToHost: body.applyToHost } : {}),
              ...(typeof body.applyTypographyToHost === 'boolean' ? { applyTypographyToHost: body.applyTypographyToHost } : {}),
              ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
              ...(typeof body.borderBeamEnabled === 'boolean' ? { borderBeamEnabled: body.borderBeamEnabled } : {}),
              ...(typeof body.perimeterRingEnabled === 'boolean' ? { perimeterRingEnabled: body.perimeterRingEnabled } : {}),
              ...(preset ? { preset } : {}),
              ...(typeof body.customCssTheme === 'string' ? { customCssThemeId: body.customCssTheme } : {}),
              ...(Object.keys(p).length ? { params: p } : {}),
            },
          });
        })();
    refreshExportedTheme(ctx.paths.cliDataDir, updated.theme);
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, 200, { ok: true, theme: updated.theme });
    return true;
  }

  if (url.pathname === '/api/theme/css') {
    if (req.method === 'GET') {
      const theme = ctx.settings.getConfig().theme;
      const themeId = url.searchParams.get('id') || theme.customCssThemeId || theme.params.customCssThemeId || 'default';
      const loaded = loadThemeCss(ctx.paths.themePacksDir, themeId);
      sendJson(res, 200, { ok: true, themeId: loaded.themeId, css: loaded.css, themes: loaded.themes });
      return true;
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const themeId = typeof body.themeId === 'string' && body.themeId.trim() ? body.themeId.trim() : 'custom';
      const css = typeof body.css === 'string' ? body.css : '';
      const name = typeof body.name === 'string' ? body.name : undefined;
      const saved = saveStudioCss(ctx, { id: themeId, css, name, reset: body.reset === true });
      ctx.scheduleBroadcastDiff();
      ctx.broadcastStage();
      sendJson(res, saved.ok ? 200 : 400, saved);
      return true;
    }
    if (req.method === 'DELETE') {
      const themeId = url.searchParams.get('id') || '';
      const removed = deleteStudioCss(ctx, themeId);
      ctx.scheduleBroadcastDiff();
      ctx.broadcastStage();
      sendJson(res, removed.ok ? 200 : 400, removed);
      return true;
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/pet/event') {
    const body = await readJsonBody(req);
    const allowedKinds = new Set(['poke', 'speech', 'stroll', 'chase', 'trick', 'spin', 'treat', 'dance', 'chat']);
    if (body.kind !== undefined && (typeof body.kind !== 'string' || !allowedKinds.has(body.kind))) {
      sendJson(res, 400, { ok: false, error: `invalid pet event kind "${String(body.kind)}"` });
      return true;
    }
    const kind = typeof body.kind === 'string' ? body.kind : 'speech';
    const rawQuip = typeof body.quip === 'string' ? body.quip.replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 64) : '';
    const finalQuip = rawQuip || (kind === 'chat' ? (ctx.pickPetChatQuip?.() ?? '') : '');
    if (kind === 'speech' && !finalQuip) {
      sendJson(res, 400, { ok: false, error: 'quip text is required' });
      return true;
    }
    const cfg = ctx.settings.getConfig();
    if (!ctx.audioBridge.isAvailable() || !cfg.desktopPet.enabled) {
      sendJson(res, 409, { ok: false, error: !ctx.audioBridge.isAvailable() ? 'floating desktop pet requires macOS companion' : 'desktop pet is disabled' });
      return true;
    }
    const issue = petWalkIssue(kind, cfg.desktopPet.character, ctx.baseDir, ctx.paths);
    if (issue) {
      sendJson(res, 409, { ok: false, handled: false, error: issue });
      return true;
    }
    const rawDur = typeof body.durationMs === 'number' && Number.isFinite(body.durationMs) ? body.durationMs : (kind === 'chat' ? 4800 : 2800);
    const durationMs = Math.max(600, Math.min(6000, Math.round(rawDur)));
    const humorPct = typeof body.humorPct === 'number' && Number.isFinite(body.humorPct)
      ? Math.max(0, Math.min(100, Math.round(body.humorPct)))
      : undefined;
    ctx.onPetPlayEvent?.(kind, humorPct);
    const handled = await ctx.audioBridge.sendPetEvent({
      kind,
      ...(finalQuip ? { quip: finalQuip } : {}),
      ...(humorPct !== undefined ? { humorPct } : {}),
      durationMs,
    });
    sendJson(res, 200, { ok: true, handled, kind, ...(finalQuip ? { quip: finalQuip } : {}) });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/rules') {
    const body = await readJsonBody(req);
    const resObj = saveStudioRules(ctx.packs, ctx.rulesEngine, body.rules);
    ctx.scheduleBroadcastDiff();
    sendJson(res, 200, resObj);
    return true;
  }

  return false;
}
