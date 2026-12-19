import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  InstrumentArchetypeSchema,
  LocalePreferenceSchema,
  PianoMelodyLoopModeSchema,
  PianoMelodyTrackSchema,
  PianoModeSchema,
  PianoTypingModeSchema,
  ScenePresetSchema,
  ThemePresetIdSchema,
} from '@agy-oasis/protocol';
import {
  deleteCustomCssTheme,
  listCustomCssThemes,
  loadThemeCss,
  resetBuiltinThemeCss,
  upsertThemeCss,
} from '@agy-oasis/theme-engine/node.js';
import { saveStudioRules } from './rpc/rules-helper.js';
import { readJsonBody, sendJson, type SidecarRouteContext } from './sidecar-routes.js';

export async function handleConfigAndThemeRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  ctx: SidecarRouteContext,
): Promise<boolean> {
  if (req.method === 'POST' && url.pathname === '/api/scene') {
    const body = await readJsonBody(req);
    const parsed = ScenePresetSchema.safeParse(body.scene);
    if (!parsed.success) { sendJson(res, 400, { ok: false, error: 'invalid scene' }); return true; }
    ctx.settings.applyScenePreset(parsed.data);
    ctx.broadcastDiff(ctx.buildSnapshot());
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
    ctx.broadcastDiff(ctx.buildSnapshot());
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
    if (typeof body.volume === 'number') sensory.volume = Math.max(0, Math.min(1, body.volume));
    if (typeof body.harmonicScale === 'string') sensory.harmonicScale = body.harmonicScale;
    if (typeof body.pianoMode === 'string') {
      const parsedMode = PianoModeSchema.safeParse(body.pianoMode);
      if (parsedMode.success) sensory.pianoMode = parsedMode.data;
    }
    if (typeof body.pianoTypingMode === 'string') {
      const parsedTyping = PianoTypingModeSchema.safeParse(body.pianoTypingMode);
      if (parsedTyping.success) sensory.pianoTypingMode = parsedTyping.data;
    }
    if (typeof body.pianoMelodyTrack === 'string') {
      const parsedTrack = PianoMelodyTrackSchema.safeParse(body.pianoMelodyTrack);
      if (parsedTrack.success) sensory.pianoMelodyTrack = parsedTrack.data;
    }
    if (typeof body.pianoMelodyLoop === 'string') {
      const parsedLoop = PianoMelodyLoopModeSchema.safeParse(body.pianoMelodyLoop);
      if (parsedLoop.success) sensory.pianoMelodyLoop = parsedLoop.data;
    }
    if (typeof body.entityMode === 'string') sensory.entityMode = body.entityMode;
    if (typeof body.instrumentArchetype === 'string') {
      const parsedArch = InstrumentArchetypeSchema.safeParse(body.instrumentArchetype);
      if (parsedArch.success) sensory.instrumentArchetype = parsedArch.data;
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
    if (
      typeof body.currency === 'string' ||
      typeof body.hudShowExportMd === 'boolean' ||
      typeof body.hudShowCompactButton === 'boolean'
    ) {
      patch.telemetry = {
        ...(typeof body.currency === 'string' ? { currency: body.currency } : {}),
        ...(typeof body.hudShowExportMd === 'boolean' ? { hudShowExportMd: body.hudShowExportMd } : {}),
        ...(typeof body.hudShowCompactButton === 'boolean' ? { hudShowCompactButton: body.hudShowCompactButton } : {}),
      };
    }
    if (typeof body.language === 'string' || typeof body.translateHostUi === 'boolean') {
      patch.locale = {
        ...(typeof body.language === 'string' ? { locale: body.language } : {}),
        ...(typeof body.translateHostUi === 'boolean' ? { translateHostUi: body.translateHostUi } : {}),
      };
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
    if (body.configPatch && typeof body.configPatch === 'object') Object.assign(patch, body.configPatch);
    const aiP = patch.ai as Record<string, unknown> | undefined;
    const compP = patch.composer as Record<string, unknown> | undefined;
    if (typeof compP?.intentPredictor === 'boolean' && aiP?.intentPredictorEnabled === undefined) {
      patch.ai = { ...aiP, intentPredictorEnabled: compP.intentPredictor };
    } else if (typeof aiP?.intentPredictorEnabled === 'boolean' && compP?.intentPredictor === undefined) {
      patch.composer = { ...compP, intentPredictor: aiP.intentPredictorEnabled };
    }

    const updated = ctx.settings.updateConfig(patch);
    ctx.audioBridge.setEnabled(updated.sensory.nativeAudioBridge);
    ctx.broadcastDiff(ctx.buildSnapshot());
    ctx.broadcastStage();
    sendJson(res, 200, { ok: true, config: updated });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/theme') {
    const body = await readJsonBody(req);
    const parsedPreset = typeof body.preset === 'string' ? ThemePresetIdSchema.safeParse(body.preset) : null;
    const updated = body.resetToNative === true
      ? ctx.settings.updateConfig({ theme: { resetToNative: true } })
      : (() => {
          const p: Record<string, unknown> = {};
          if (typeof body.hue === 'number') p.accentHue = body.hue;
          if (typeof body.surfaceHue === 'number') p.surfaceHue = body.surfaceHue;
          if (typeof body.chroma === 'number') p.accentChroma = body.chroma;
          if (typeof body.lightness === 'number') p.baseL = body.lightness;
          if (typeof body.contrast === 'number') p.contrast = body.contrast;
          if (typeof body.surfaceChroma === 'number') p.surfaceChroma = body.surfaceChroma;
          if (typeof body.warmth === 'number') p.warmth = body.warmth;
          if (typeof body.radiusScale === 'number') p.radiusScale = body.radiusScale;
          if (typeof body.mode === 'string') p.mode = body.mode;
          return ctx.settings.updateConfig({
            theme: {
              ...(typeof body.applyToHost === 'boolean' ? { applyToHost: body.applyToHost } : {}),
              ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
              ...(typeof body.borderBeamEnabled === 'boolean' ? { borderBeamEnabled: body.borderBeamEnabled } : {}),
              ...(typeof body.perimeterRingEnabled === 'boolean' ? { perimeterRingEnabled: body.perimeterRingEnabled } : {}),
              ...(parsedPreset?.success ? { preset: parsedPreset.data } : {}),
              ...(typeof body.customCssTheme === 'string' ? { customCssThemeId: body.customCssTheme } : {}),
              ...(Object.keys(p).length ? { params: p } : {}),
            },
          });
        })();
    ctx.broadcastDiff(ctx.buildSnapshot());
    ctx.broadcastStage();
    sendJson(res, 200, { ok: true, theme: updated.theme });
    return true;
  }

  if (url.pathname === '/api/theme/css') {
    if (req.method === 'GET') {
      const themeId = url.searchParams.get('id') || ctx.settings.getConfig().theme.customCssThemeId || 'default';
      const loaded = loadThemeCss(ctx.paths.themePacksDir, themeId);
      const themes = listCustomCssThemes(ctx.paths.themePacksDir);
      sendJson(res, 200, { ok: true, themeId: loaded.themeId, css: loaded.css, themes });
      return true;
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const themeId = typeof body.themeId === 'string' && body.themeId.trim() ? body.themeId.trim() : 'custom';
      const css = typeof body.css === 'string' ? body.css : '';
      const name = typeof body.name === 'string' ? body.name : undefined;
      const saved = body.reset
        ? resetBuiltinThemeCss(ctx.paths.themePacksDir, themeId)
        : upsertThemeCss(ctx.paths.themePacksDir, themeId, css, name);
      if (saved.ok) ctx.settings.updateConfig({ theme: { customCssThemeId: themeId } });
      ctx.broadcastDiff(ctx.buildSnapshot());
      ctx.broadcastStage();
      sendJson(res, saved.ok ? 200 : 400, saved);
      return true;
    }
    if (req.method === 'DELETE') {
      const themeId = url.searchParams.get('id') || '';
      const removed = deleteCustomCssTheme(ctx.paths.themePacksDir, themeId);
      ctx.broadcastDiff(ctx.buildSnapshot());
      ctx.broadcastStage();
      sendJson(res, removed.ok ? 200 : 400, removed);
      return true;
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/rules') {
    const body = await readJsonBody(req);
    const resObj = saveStudioRules(ctx.packs, ctx.rulesEngine, body.rules);
    ctx.broadcastDiff(ctx.buildSnapshot());
    sendJson(res, 200, resObj);
    return true;
  }

  return false;
}
