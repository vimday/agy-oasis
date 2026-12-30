import { normalizeMarketSymbols } from '@agy-oasis/protocol';
import type { SpreadsheetPreviewResult, StudioSensoryPatch, ThemeParams } from '@agy-oasis/studio-ui/chrome';

const VALID_PROXY_SCHEMES = new Set(['http', 'https', 'socks5', 'socks5h']);
const SENSORY_PASS_KEYS = [
  'harmonicScale', 'pianoMode', 'pianoTypingMode', 'pianoMelodyTrack', 'pianoMelodyLoop', 'ambientSoundscape',
  'entityMode', 'instrumentArchetype', 'origamiForm', 'activeEntityPackId',
  'desktopRelay', 'nativeAudioBridge',
] as const;

export function parseProxyPatch(proxy: {
  enabled: boolean; url: string; bypassList: string; username?: string; password?: string; clearPassword?: boolean;
  disableHttp2?: boolean; chromiumArgsEnabled?: boolean;
}): Record<string, unknown> {
  const base: Record<string, unknown> = {
    bypassList: proxy.bypassList ?? 'localhost,127.0.0.1,::1',
    ...(proxy.disableHttp2 !== undefined ? { disableHttp2: proxy.disableHttp2 } : {}),
    ...(proxy.chromiumArgsEnabled !== undefined ? { chromiumArgsEnabled: proxy.chromiumArgsEnabled } : {}),
  };
  if (!proxy.enabled || !proxy.url.trim()) {
    return { ...base, mode: 'direct', host: '', port: 0, username: '', clearPassword: true };
  }
  const raw = proxy.url.trim().replace(/^socks:\/\//i, 'socks5://');
  let parsed: URL;
  try { parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`); }
  catch { throw new Error(`Invalid proxy URL: ${raw}`); }
  const proto = parsed.protocol.replace(/:$/, '').toLowerCase();
  const mode = VALID_PROXY_SCHEMES.has(proto) ? proto : 'http';
  const defPort = mode === 'https' ? 443 : mode === 'socks5' || mode === 'socks5h' ? 1080 : 80;
  const port = parsed.port ? Number(parsed.port) : defPort;
  if (!parsed.hostname || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Proxy requires a valid host and port (1-65535)');
  }
  const urlUser = parsed.username ? decodeURIComponent(parsed.username) : '';
  const urlPass = parsed.password ? decodeURIComponent(parsed.password) : '';
  const bodyUser = proxy.username !== undefined ? proxy.username.trim() : undefined;
  const username = bodyUser || urlUser || '';
  const password = proxy.password || urlPass || undefined;
  const clearPassword = Boolean(proxy.clearPassword || (bodyUser === '' && !urlUser && !password));
  return {
    ...base,
    mode,
    host: parsed.hostname.replace(/^\[|\]$/g, ''),
    port,
    username,
    ...(password ? { password } : {}),
    ...(clearPassword ? { clearPassword: true } : {}),
  };
}

export function buildSensoryConfigPatch(patch: StudioSensoryPatch): Record<string, unknown> {
  const sensory: Record<string, unknown> = {};
  const theme: Record<string, unknown> = {};
  if (typeof patch.volume === 'number') sensory.volume = Math.max(0, Math.min(1, patch.volume));
  if (typeof patch.ambientVolume === 'number') sensory.ambientVolume = Math.max(0, Math.min(1, patch.ambientVolume));
  for (const k of SENSORY_PASS_KEYS) {
    if (patch[k] !== undefined) sensory[k] = patch[k];
  }
  if (typeof patch.borderBeam === 'boolean') theme.borderBeamEnabled = patch.borderBeam;
  if (typeof patch.perimeterRing === 'boolean') theme.perimeterRingEnabled = patch.perimeterRing;
  return { ...(Object.keys(sensory).length ? { sensory } : {}), ...(Object.keys(theme).length ? { theme } : {}) };
}

export function buildSettingsConfigPatch(body: Record<string, unknown>): Record<string, unknown> {
  const out = buildSensoryConfigPatch(body as StudioSensoryPatch);
  const sensory = { ...(out.sensory as Record<string, unknown> | undefined) };
  if (typeof body.muted === 'boolean') sensory.muted = body.muted;
  if (typeof body.voice === 'string') sensory.acousticEngine = body.voice === 'grand' ? 'native-grand' : body.voice;
  if (Object.keys(sensory).length) out.sensory = sensory;
  if (
    typeof body.currency === 'string' || typeof body.hudShowCache === 'boolean' || typeof body.hudShowExportMd === 'boolean' ||
    typeof body.hudShowCompactButton === 'boolean' || typeof body.marketTickerEnabled === 'boolean' ||
    typeof body.hudShowMarketTicker === 'boolean' || Array.isArray(body.marketTickerSymbols)
  ) {
    out.telemetry = {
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
    out.locale = {
      ...(typeof body.language === 'string' ? { locale: body.language } : {}),
      ...(typeof body.translateHostUi === 'boolean' ? { translateHostUi: body.translateHostUi } : {}),
    };
  }
  if (typeof body.autoAllowGuard === 'boolean') {
    out.composer = { ...(out.composer as Record<string, unknown> | undefined), autoAllowGuard: body.autoAllowGuard };
  }
  if (body.translators && typeof body.translators === 'object') {
    const tr = body.translators as Record<string, unknown>;
    out.ai = {
      ...(typeof tr.thinkingEnabled === 'boolean' ? { thinkingTranslatorEnabled: tr.thinkingEnabled } : {}),
      ...(typeof tr.titleEnabled === 'boolean' ? { titleTranslatorEnabled: tr.titleEnabled } : {}),
      ...(typeof tr.intentPredictEnabled === 'boolean' ? { intentPredictorEnabled: tr.intentPredictEnabled } : {}),
      ...(typeof tr.promptEnhanceEnabled === 'boolean' ? { promptEnhancerEnabled: tr.promptEnhanceEnabled } : {}),
    };
    if (typeof tr.intentPredictEnabled === 'boolean') out.composer = { intentPredictor: tr.intentPredictEnabled };
  }
  if (body.ai && typeof body.ai === 'object') {
    const a = body.ai as Record<string, unknown>;
    const m = a.thinkingTranslatorMode;
    const mode = m === 'llm' ? 'llm' : m === 'free-edge' ? 'free-edge' : m === 'free' || m === 'free-gtx' ? 'free-gtx' : undefined;
    out.ai = {
      ...(out.ai as Record<string, unknown> | undefined),
      ...(mode ? { thinkingTranslatorMode: mode } : {}),
      ...(typeof a.defaultProviderId === 'string' || a.defaultProviderId === null ? { defaultProviderId: a.defaultProviderId } : {}),
    };
  }
  if (body.sync && typeof body.sync === 'object') out.sync = body.sync;
  if (body.desktopPet && typeof body.desktopPet === 'object' && !Array.isArray(body.desktopPet)) {
    const dp = { ...(body.desktopPet as Record<string, unknown>) };
    if (typeof dp.anchor === 'string' && dp.anchor !== 'custom') { dp.x = null; dp.y = null; }
    out.desktopPet = dp;
  }
  if (
    body.updateChannel === 'stable' ||
    body.updateChannel === 'beta' ||
    typeof body.autoCheckUpdates === 'boolean' ||
    typeof body.autoRelaunchHost === 'boolean'
  ) {
    out.updates = {
      ...(body.updateChannel === 'stable' || body.updateChannel === 'beta' ? { channel: body.updateChannel } : {}),
      ...(typeof body.autoCheckUpdates === 'boolean' ? { autoCheck: body.autoCheckUpdates } : {}),
      ...(typeof body.autoRelaunchHost === 'boolean' ? { autoRelaunchHost: body.autoRelaunchHost } : {}),
    };
  }
  if (body.configPatch && typeof body.configPatch === 'object') {
    for (const [k, v] of Object.entries(body.configPatch as Record<string, unknown>)) {
      const prev = out[k];
      if (prev && typeof prev === 'object' && !Array.isArray(prev) && v && typeof v === 'object' && !Array.isArray(v)) {
        out[k] = { ...(prev as Record<string, unknown>), ...(v as Record<string, unknown>) };
      } else {
        out[k] = v;
      }
    }
  }
  return out;
}

export function buildThemeConfigPatch(
  patch: Partial<ThemeParams> & {
    mode?: 'auto' | 'light' | 'dark'; applyToHost?: boolean; enabled?: boolean;
    borderBeamEnabled?: boolean; perimeterRingEnabled?: boolean; circadianWarmth?: boolean; resetToNative?: boolean;
  },
): Record<string, unknown> {
  if (patch.resetToNative === true) return { theme: { resetToNative: true } };
  const params: Record<string, unknown> = {};
  if (typeof patch.hue === 'number') params.accentHue = patch.hue;
  if (typeof patch.surfaceHue === 'number') params.surfaceHue = patch.surfaceHue;
  if (typeof patch.chroma === 'number') params.accentChroma = patch.chroma;
  if (typeof patch.lightness === 'number') params.baseL = patch.lightness;
  if (typeof patch.stepDeltaL === 'number') params.stepDeltaL = patch.stepDeltaL;
  if (typeof patch.contrast === 'number') params.contrast = patch.contrast;
  if (typeof patch.surfaceChroma === 'number') params.surfaceChroma = patch.surfaceChroma;
  if (typeof patch.warmth === 'number') params.warmth = patch.warmth;
  if (typeof patch.inkWarmth === 'number') params.inkWarmth = patch.inkWarmth;
  if (typeof patch.radiusScale === 'number') params.radiusScale = patch.radiusScale;
  if (typeof patch.fontWeightScale === 'number') params.fontWeightScale = patch.fontWeightScale;
  if (typeof patch.mode === 'string') params.mode = patch.mode;
  if (typeof patch.circadianWarmth === 'boolean') params.circadianWarmth = patch.circadianWarmth;
  if (typeof patch.compactLayout === 'boolean') params.compactLayout = patch.compactLayout;
  if (typeof patch.userBubbleTint === 'boolean') params.userBubbleTint = patch.userBubbleTint;
  if (typeof patch.surfaceStyle === 'string') { params.surfaceStyle = patch.surfaceStyle; params.flatBorderless = patch.surfaceStyle === 'flat'; }
  if (typeof patch.glassMaterial === 'string') params.glassMaterial = patch.glassMaterial;
  if (typeof patch.ambientWash === 'string') params.ambientWash = patch.ambientWash;
  if (typeof patch.syntaxStyle === 'string') params.syntaxStyle = patch.syntaxStyle;
  if (typeof patch.composerFocusStyle === 'string') params.composerFocusStyle = patch.composerFocusStyle;
  if (typeof patch.proseAccent === 'string') params.proseAccent = patch.proseAccent;
  if (typeof patch.surfaceGrain === 'boolean') params.surfaceGrain = patch.surfaceGrain;
  if (typeof patch.editorialHeadings === 'boolean') params.editorialHeadings = patch.editorialHeadings;
  if (typeof patch.fontFamily === 'string') params.fontFamily = patch.fontFamily;
  if (typeof patch.monoFontFamily === 'string') params.monoFontFamily = patch.monoFontFamily;
  if (typeof patch.italicFontFamily === 'string') params.italicFontFamily = patch.italicFontFamily;
  if (typeof patch.codeFontSizePx === 'number') params.codeFontSizePx = patch.codeFontSizePx;
  if (typeof patch.ligatures === 'boolean') params.ligatures = patch.ligatures;
  if (typeof patch.fontFeatures === 'string') params.fontFeatures = patch.fontFeatures;
  if (typeof patch.italicComments === 'boolean') params.italicComments = patch.italicComments;
  if (typeof patch.italicKeywords === 'boolean') params.italicKeywords = patch.italicKeywords;
  if (typeof patch.fontThicken === 'boolean') params.fontThicken = patch.fontThicken;
  if (typeof patch.applyMonoToUi === 'boolean') params.applyMonoToUi = patch.applyMonoToUi;
  if (typeof patch.flatBorderless === 'boolean' && typeof patch.surfaceStyle !== 'string') { params.flatBorderless = patch.flatBorderless; params.surfaceStyle = patch.flatBorderless ? 'flat' : 'layered'; }
  return {
    theme: {
      ...(typeof patch.applyToHost === 'boolean' ? { applyToHost: patch.applyToHost } : {}),
      ...(typeof patch.applyTypographyToHost === 'boolean' ? { applyTypographyToHost: patch.applyTypographyToHost } : {}),
      ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
      ...(typeof patch.borderBeamEnabled === 'boolean' ? { borderBeamEnabled: patch.borderBeamEnabled } : {}),
      ...(typeof patch.perimeterRingEnabled === 'boolean' ? { perimeterRingEnabled: patch.perimeterRingEnabled } : {}),
      ...(typeof patch.preset === 'string' ? { preset: patch.preset } : {}),
      ...(typeof patch.customCssTheme === 'string' ? { customCssThemeId: patch.customCssTheme } : {}),
      ...(Object.keys(params).length ? { params } : {}),
    },
  };
}

export function normalizeOfficeSpreadsheet(raw: Record<string, unknown>, sheetIndex: number): SpreadsheetPreviewResult {
  const totalRows = Number(raw.totalRows ?? 0) || 0;
  const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[][]) : [];
  const columns = Array.isArray(raw.columns) ? raw.columns.map(String) : [];
  const sheets = (Array.isArray(raw.sheets) ? raw.sheets : []).map((s) =>
    typeof s === 'string'
      ? { name: s, totalRows }
      : { name: String((s as { name?: unknown }).name ?? ''), totalRows: Number((s as { totalRows?: unknown }).totalRows ?? totalRows) },
  );
  return { ok: true, sheets, activeSheetIndex: sheetIndex, columns, rows, totalRows, matchedRows: totalRows };
}
