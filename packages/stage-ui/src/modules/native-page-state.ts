import { createDefaultSnapshot, type StudioSnapshot } from '@agy-oasis/studio-ui/chrome';
import { auxiliaryTrack, clippingBounds } from '../host-layout.js';
import { detectNativeHostLang } from '../shadow-theme.js';
import { awaitingSound } from '../state-helpers.js';
import { normalizeUserBubbleStyle } from '@agy-oasis/protocol/browser';
import type { StageRuntimeContext } from '../types.js';

export function canDismissNativePage(event: KeyboardEvent): boolean {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return false;
  const origin = (event.composedPath?.()[0] ?? event.target) as HTMLElement | null;
  return !origin?.isContentEditable && !origin?.closest?.('input,textarea,select,[role="combobox"],[role="dialog"]');
}

// Stage settings are already available synchronously. The RPC supplies device
// capabilities, not another copy of the previous scene while a write is in flight.
function hostScene(
  ctx: StageRuntimeContext,
  base?: StudioSnapshot['sensory'],
  baseDesktopPetAvailable?: boolean,
): Required<Pick<StudioSnapshot, 'scene' | 'muted' | 'voice' | 'sensory'>> & Pick<StudioSnapshot, 'desktopPet' | 'desktopPetAvailable'> {
  const { config: cfg, isScreenMirrored } = ctx.getState();
  const { sensory } = cfg;
  return {
    scene: cfg.scene,
    muted: sensory.muted,
    voice: sensory.acousticEngine === 'native-grand' ? 'grand' : sensory.acousticEngine,
    desktopPet: cfg.desktopPet,
    desktopPetAvailable: baseDesktopPetAvailable ?? (typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent)),
    sensory: {
      ...base, nativeAudioAvailable: base?.nativeAudioAvailable ?? false,
      volume: sensory.volume, scale: sensory.harmonicScale, pianoMode: sensory.pianoMode,
      ambientSoundscape: sensory.ambientSoundscape, ambientVolume: sensory.ambientVolume,
      pianoTypingMode: sensory.pianoTypingMode, pianoMelodyLoop: sensory.pianoMelodyLoop,
      pianoMelodyTrack: sensory.pianoMelodyTrack, entityMode: sensory.entityMode,
      instrumentArchetype: sensory.instrumentArchetype, origamiForm: sensory.origamiForm,
      activeEntityPackId: sensory.activeEntityPackId, desktopRelay: sensory.desktopRelay,
      borderBeam: cfg.theme.borderBeamEnabled, perimeterRing: cfg.theme.perimeterRingEnabled,
      soundPending: awaitingSound(ctx),
      screenMirrored: Boolean(sensory.autoMuteOnMirror && (isScreenMirrored ?? base?.screenMirrored)),
    },
  };
}

function hostTheme(ctx: StageRuntimeContext, base?: StudioSnapshot['theme']): StudioSnapshot['theme'] {
  const { theme } = ctx.getState().config;
  const p = theme.params;
  return {
    customCssThemes: base?.customCssThemes ?? ['default'],
    customCssTheme: theme.customCssThemeId ?? p.customCssThemeId ?? base?.customCssTheme ?? 'default',
    applyToHost: theme.applyToHost,
    applyTypographyToHost: Boolean(theme.applyTypographyToHost),
    enabled: theme.enabled,
    mode: p.mode,
    preset: theme.preset,
    stepDeltaL: p.stepDeltaL,
    circadianWarmth: p.circadianWarmth,
    hue: p.accentHue,
    chroma: p.accentChroma,
    lightness: p.baseL,
    contrast: p.contrast,
    surfaceHue: p.surfaceHue,
    surfaceChroma: p.surfaceChroma,
    warmth: p.warmth,
    inkWarmth: p.inkWarmth ?? 0,
    radiusScale: p.radiusScale,
    fontWeightScale: p.fontWeightScale,
    flatBorderless: Boolean(p.flatBorderless),
    surfaceStyle: p.surfaceStyle,
    glassMaterial: p.glassMaterial,
    ambientWash: p.ambientWash,
    syntaxStyle: p.syntaxStyle,
    composerFocusStyle: p.composerFocusStyle ?? 'auto',
    proseAccent: p.proseAccent ?? 'balanced',
    surfaceGrain: Boolean(p.surfaceGrain),
    editorialHeadings: Boolean(p.editorialHeadings),
    userBubbleTint: p.userBubbleTint !== false,
    userBubbleStyle: normalizeUserBubbleStyle(p.userBubbleStyle) ?? 'editorial',
    compactLayout: Boolean(p.compactLayout),
    fontFamily: p.fontFamily ?? '',
    monoFontFamily: p.monoFontFamily ?? '',
    italicFontFamily: p.italicFontFamily ?? '',
    codeFontSizePx: p.codeFontSizePx ?? 0,
    ligatures: p.ligatures !== false,
    fontFeatures: p.fontFeatures ?? 'calt, liga',
    italicComments: p.italicComments !== false,
    italicKeywords: Boolean(p.italicKeywords),
    fontThicken: Boolean(p.fontThicken),
    applyMonoToUi: Boolean(p.applyMonoToUi),
  };
}

export function buildFallbackSnapshot(ctx: StageRuntimeContext): StudioSnapshot {
  const base = createDefaultSnapshot();
  const { config: cfg, market, quota, focus, overview, desktopPetArt, desktopPetPoses } = ctx.getState();
  const marketEnabled = cfg.telemetry.marketTickerEnabled !== false;
  const keepMarket = (cfg.telemetry.enabled && marketEnabled) || Boolean(cfg.desktopPet.showMarketTicker);
  const focusEnabled = cfg.telemetry.enabled && cfg.telemetry.focusChronometer;
  const tierIdx: Record<string, number> = { seed: 1, sprout: 2, grove: 3, canopy: 4, sanctuary: 5 };
  const orbRaw = overview?.orbMode;
  const mappedOrb: StudioSnapshot['activeOrbState'] | undefined = !orbRaw ? undefined
    : (orbRaw === 'breathing' || orbRaw === 'done' || orbRaw === 'error') ? 'idle' : orbRaw;
  const mappedQuota: StudioSnapshot['quota'] | undefined = cfg.telemetry.enabled && quota ? {
    ...base.quota,
    accountLabel: quota.accountPlan || base.quota.accountLabel,
    fiveHourRemaining: quota.primary5h?.remainingFraction ?? base.quota.fiveHourRemaining,
    sevenDayRemaining: quota.primary7d?.remainingFraction ?? base.quota.sevenDayRemaining,
    buckets: quota.groups?.length ? quota.groups.flatMap((g) => g.buckets.map((b) => ({
      id: b.id, group: g.label, window: b.window, remainingFraction: b.remainingFraction,
      ...(b.resetTime ? { resetTime: b.resetTime } : {}),
      ...(b.burnPctPerHour !== undefined ? { burnPctPerHour: b.burnPctPerHour } : {}),
      ...(b.etaMinutes !== undefined ? { etaMinutes: b.etaMinutes } : {}),
      ...(b.willLastUntilReset !== undefined ? { willLastUntilReset: b.willLastUntilReset } : {}),
    }))) : base.quota.buckets,
    updatedAt: quota.fetchedAt || Date.now(),
  } : undefined;
  return {
    ...base,
    ...hostScene(ctx, base.sensory, base.desktopPetAvailable),
    telemetryEnabled: cfg.telemetry.enabled,
    focusEnabled,
    currency: cfg.telemetry.currency,
    language: cfg.locale.locale,
    translateHostUi: cfg.locale.translateHostUi,
    hudShowCache: cfg.telemetry.hudShowCache !== false,
    hudShowExportMd: cfg.telemetry.hudShowExportMd,
    hudShowCompactButton: cfg.telemetry.hudShowCompactButton,
    marketTickerEnabled: marketEnabled,
    hudShowMarketTicker: cfg.telemetry.hudShowMarketTicker !== false,
    marketTickerSymbols: [...cfg.telemetry.marketTickerSymbols],
    market: keepMarket ? (market ?? base.market) : { updatedAt: 0, items: [] },
    ...(mappedQuota ? { quota: mappedQuota } : {}),
    ...(focusEnabled && focus ? { chronometer: { ...base.chronometer, todayMinutes: Math.round(focus.activeMinutes ?? 0), completedTasks: focus.turnsCompleted ?? 0, streakDays: focus.streakDays ?? 0, dailyGoalMinutes: focus.goalMinutes || base.chronometer.dailyGoalMinutes, terrariumStage: tierIdx[focus.terrariumTier] ?? base.chronometer.terrariumStage, terrariumLabel: focus.terrariumTier } } : {}),
    ...(mappedOrb ? { activeOrbState: mappedOrb } : {}),
    ...(desktopPetArt ? { desktopPetArt } : {}),
    ...(desktopPetPoses ? { desktopPetPoses } : {}),
    theme: hostTheme(ctx, base.theme),
    hostAppearance: { isDark: ctx.isDark(), vars: {}, lang: detectNativeHostLang(ctx.doc) },
  };
}

// A host privacy, scene, or theme change takes effect before the next successful RPC.
export function resolveNativeSnapshot(
  ctx: StageRuntimeContext, base: StudioSnapshot, isDark: boolean, previous: StudioSnapshot | null,
): StudioSnapshot {
  const { config: { telemetry, locale }, market: liveMarket } = ctx.getState();
  const telemetryEnabled = telemetry.enabled && base.telemetryEnabled !== false;
  const focusEnabled = telemetryEnabled && telemetry.focusChronometer && base.focusEnabled !== false;
  const currency = telemetry.currency;
  const language = locale.locale;
  const translateHostUi = locale.translateHostUi;
  const hudShowCache = telemetry.hudShowCache !== false;
  const hudShowExportMd = telemetry.hudShowExportMd;
  const hudShowCompactButton = telemetry.hudShowCompactButton;
  const marketTickerEnabled = telemetry.marketTickerEnabled !== false;
  const hudShowMarketTicker = telemetry.hudShowMarketTicker !== false;
  const marketTickerSymbols = telemetry.marketTickerSymbols;
  const market = (telemetryEnabled && marketTickerEnabled) || Boolean(ctx.getState().config.desktopPet.showMarketTicker)
    ? (liveMarket && liveMarket.updatedAt >= (base.market?.updatedAt ?? 0) ? liveMarket : (base.market ?? { updatedAt: 0, items: [] }))
    : { updatedAt: 0, items: [] };
  const hostLang = base.hostAppearance?.lang ?? detectNativeHostLang(ctx.doc);
  const live = hostScene(ctx, base.sensory, base.desktopPetAvailable);
  const liveTheme = hostTheme(ctx, base.theme);
  const sameTheme = previous
    ? (Object.keys(liveTheme) as Array<keyof typeof liveTheme>).every((k) =>
        k === 'customCssThemes' ? previous.theme.customCssThemes === liveTheme.customCssThemes : previous.theme[k] === liveTheme[k])
    : false;
  const sameDesktopPet = previous
    ? previous.desktopPetAvailable === live.desktopPetAvailable &&
      Boolean(previous.desktopPet) === Boolean(live.desktopPet) &&
      (!live.desktopPet || (Object.keys(live.desktopPet) as Array<keyof typeof live.desktopPet>).every(
        (k) => previous.desktopPet?.[k] === live.desktopPet?.[k],
      ))
    : false;
  const sameSymbols = previous
    ? (previous.marketTickerSymbols?.length ?? 0) === marketTickerSymbols.length &&
      marketTickerSymbols.every((s, i) => previous.marketTickerSymbols?.[i] === s)
    : false;
  const sameMarket = previous
    ? (previous.market?.updatedAt ?? 0) === market.updatedAt && (previous.market?.items?.length ?? 0) === market.items.length
    : false;
  if (previous && sameTheme && sameDesktopPet && sameSymbols && sameMarket && previous.hostAppearance?.isDark === isDark && previous.hostAppearance?.lang === hostLang &&
      previous.telemetryEnabled === telemetryEnabled && previous.focusEnabled === focusEnabled &&
      previous.currency === currency && previous.language === language && previous.translateHostUi === translateHostUi &&
      previous.hudShowCache === hudShowCache && previous.hudShowExportMd === hudShowExportMd &&
      previous.hudShowCompactButton === hudShowCompactButton &&
      previous.marketTickerEnabled === marketTickerEnabled && previous.hudShowMarketTicker === hudShowMarketTicker &&
      previous.scene === live.scene && previous.voice === live.voice && previous.muted === live.muted &&
      Object.entries(live.sensory).every(([k, value]) => previous.sensory?.[k as keyof typeof live.sensory] === value)) return previous;
  const blank = !focusEnabled ? createDefaultSnapshot() : null;
  return {
    ...base, telemetryEnabled, focusEnabled, currency, language, translateHostUi,
    hudShowCache, hudShowExportMd, hudShowCompactButton,
    marketTickerEnabled, hudShowMarketTicker, marketTickerSymbols: [...marketTickerSymbols], market,
    ...(!telemetryEnabled && blank && {
      sessions: [], requests: [], externalWorkers: [], quota: blank.quota, activeOrbState: blank.activeOrbState,
      todayUsage: undefined, usageWindows: undefined,
    }),
    ...(blank && { chronometer: blank.chronometer, heatmap: [] }),
    ...live,
    theme: liveTheme,
    hostAppearance: { ...base.hostAppearance, isDark, vars: base.hostAppearance?.vars ?? {}, ...(hostLang ? { lang: hostLang } : {}) },
  };
}

export const rightPanes = (doc: Document) =>
  Array.from(doc.querySelectorAll?.('[data-testid="side-panel-body"],[data-testid="aux-pane"]') ?? []);

// During Toggle Sidebar the navigation can stay full-width inside a collapsing track.
export const sidebarTrack = (doc: Document) =>
  doc.querySelector('[data-testid="sidebar-split"] > :first-child:not(:only-child)');

export function computeNativePageInsets(
  doc: Document, win: Window, sidebarEl: HTMLElement | null,
): { left: number; right: number } {
  const vw = win.innerWidth || 1280;
  let left = 0;
  if (sidebarEl) {
    const sr = sidebarEl.getBoundingClientRect();
    const track = sidebarTrack(doc);
    const clip = track !== sidebarEl && track?.contains?.(sidebarEl) ? clippingBounds(win, track) : null;
    const edge = clip ? Math.min(sr.right, clip.right) : sr.right;
    if (sr.width > 0 && edge < vw) left = Math.max(0, Math.round(edge));
  }
  const sash = doc.querySelector('[data-testid="side-panel-sash"]');
  const r = sash?.getBoundingClientRect();
  const handle = r && r.width > 0 && r.height > 0 && r.left > left && r.left < vw - 24 ? r : null;
  const panes = rightPanes(doc);
  for (const pane of panes) {
    const p = pane.getBoundingClientRect();
    if (p.width <= 0 || p.height <= 0 || p.left >= vw || p.right < vw - 40) continue;
    const clip = clippingBounds(win, auxiliaryTrack(pane));
    const start = clip ? Math.max(p.left, clip.left) : p.left;
    const end = Math.min(vw, p.right, clip?.right ?? vw);
    if (start < left || start >= end || end < vw - 40) continue;
    const cs = win.getComputedStyle?.(pane);
    if (cs?.display === 'none' || cs?.visibility === 'hidden' || cs?.opacity === '0' || pane.closest?.('[aria-hidden="true"]')) continue;
    const edge = handle && Math.abs(start - handle.left) <= handle.width + 1 ? Math.min(start, handle.left) : start;
    return { left, right: Math.round(vw - edge) };
  }
  if (panes.length) return { left, right: 0 };
  const cs = sash && handle ? win.getComputedStyle?.(sash) : null;
  const visible = cs?.display !== 'none' && cs?.visibility !== 'hidden' && cs?.opacity !== '0';
  return { left, right: handle && visible ? Math.round(vw - handle.left) : 0 };
}

export function computeNativePageTopPx(doc: Document, win: Window, fallbackTop = 0): number {
  const isVis = (el: HTMLElement | null): boolean => {
    if (!el) return false;
    const cs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
    return !cs || (cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0');
  };
  const nav = doc.querySelector('[data-testid="sidebar-navigation-items"]') as HTMLElement | null;
  if (nav && isVis(nav)) {
    const nr = nav.getBoundingClientRect();
    if (nr.top >= 20 && nr.top <= 96) return Math.max(32, Math.min(64, Math.round(nr.top)));
  }
  const titlebar = doc.querySelector('[data-testid="pane-titlebar-toolbar"]') as HTMLElement | null;
  const toggleBtn = doc.querySelector('[data-testid="toggle-overview-panel"]') as HTMLElement | null;
  const bar = (titlebar ?? toggleBtn?.closest('header, [data-testid*="titlebar"]') ?? toggleBtn?.parentElement ?? doc.querySelector('header')) as HTMLElement | null;
  if (bar && isVis(bar)) {
    const r = bar.getBoundingClientRect();
    if (r.height > 0 && r.top <= 24 && r.bottom >= 20) return Math.max(40, Math.min(64, Math.round(r.bottom)));
  }
  return fallbackTop >= 32 ? Math.max(40, Math.min(64, Math.round(fallbackTop))) : 0;
}
