import {
  CURRENCY_CODES, CURRENCY_META, OASIS_PROTOCOL_VERSION, SCENE_PRESET_PATCHES,
} from '@agy-oasis/protocol/browser';
import type { StudioSnapshot } from './types.js';

export const CURRENCIES = CURRENCY_CODES;

export function createDefaultSnapshot(): StudioSnapshot {
  return {
    scene: 'studio',
    muted: SCENE_PRESET_PATCHES.studio.sensory?.muted ?? true,
    voice: 'felt',
    currency: 'USD',
    fxRates: Object.fromEntries(CURRENCIES.map((code) => [code, CURRENCY_META[code].fallback])),
    language: 'auto',
    translateHostUi: false,
    hudShowCache: true,
    hudShowExportMd: false,
    hudShowCompactButton: false,
    autoAllowGuard: true,
    marketTickerEnabled: true,
    hudShowMarketTicker: true,
    marketTickerSymbols: ['SSE', 'BTC'],
    market: { updatedAt: 0, items: [] },
    activeOrbState: 'idle',
    sensory: {
      volume: 0.45, scale: 'Dmaj9', pianoMode: 'band', pianoTypingMode: 'melody',
      pianoMelodyTrack: 'clair-de-lune', pianoMelodyLoop: 'repeat',
      entityMode: 'instrument', instrumentArchetype: 'progress-orb', origamiForm: 'cat',
      activeEntityPackId: null, borderBeam: false, perimeterRing: true,
      desktopRelay: false, nativeAudioAvailable: false, screenMirrored: false,
    },
    desktopPet: {
      enabled: false, character: 'pup', style: 'auto', size: 'md', anchor: 'bottomRight',
      x: null, y: null, alwaysOnTop: true, autoHideOnMirror: true,
      showSpeechBubble: true, clickSound: true, showMarketTicker: false, marketPriceOnly: false,
      autonomousRoam: false, smartPresence: false, temperament: 'calm',
    },
    desktopPetAvailable: typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent),
    prismpetDefaultDir: null,
    sessions: [],
    quota: {
      accountLabel: 'unknown', planKind: 'unknown', fiveHourRemaining: null,
      sevenDayRemaining: null, sevenDayPaceExpected: null, buckets: [], updatedAt: 0,
    },
    requests: [],
    heatmap: [],
    chronometer: {
      todayMinutes: 0, dailyGoalMinutes: 120, streakDays: 0,
      terrariumStage: 1, terrariumLabel: 'Sprouting Moss', completedTasks: 0,
    },
    theme: {
      applyToHost: false, applyTypographyToHost: false, enabled: false, mode: 'auto',
      preset: 'atelier', hue: 266, chroma: 0.105, lightness: 0.964, contrast: 1.03,
      surfaceHue: 80, surfaceChroma: 0.0045, warmth: 0.03, inkWarmth: 0, radiusScale: 1.0, flatBorderless: false,
      glassMaterial: 'liquid', ambientWash: 'subtle', syntaxStyle: 'preset', composerFocusStyle: 'auto', proseAccent: 'balanced', surfaceGrain: false, editorialHeadings: false, userBubbleTint: true, userBubbleStyle: 'editorial', compactLayout: false,
      fontFamily: '', monoFontFamily: '', italicFontFamily: '', codeFontSizePx: 0,
      ligatures: true, fontFeatures: 'calt, liga', italicComments: true, italicKeywords: false, fontThicken: false, applyMonoToUi: false,
      customCssTheme: 'default', customCssThemes: ['default'],
    },
    hostAppearance: null,
    packs: [],
    rules: [],
    accounts: [],
    accountsAutoSwitch: { enabled: false, thresholdPct: 10, cooldownMinutes: 2 },
    proxy: { enabled: false, mode: 'system', host: '', port: 0, url: '', bypassList: 'localhost,127.0.0.1', runtimeStatus: 'direct' },
    sync: {
      sshHosts: [], wslBridgeActive: false, webdavEnabled: false, webdavUrl: '',
      webdavUsername: '', hasWebdavPassword: false, usageSyncEnabled: false, usageSyncTarget: '',
    },
    ai: { defaultProviderId: null, thinkingTranslatorMode: 'free' },
    aiProviders: [],
    externalWorkers: [],
    translators: { thinkingEnabled: false, titleEnabled: false, intentPredictEnabled: false, promptEnhanceEnabled: false },
    preview: { officeEnabled: true, localHtmlEnabled: true, recentFiles: [] },
    health: {
      version: OASIS_PROTOCOL_VERSION, daemonPid: 0, uptimeSec: 0, cdpConnected: false, cdpHubs: 0,
      scopeMode: 'degraded-sidecar-only', nativeHookAvailable: false, dbSizeKb: 0, spoolPending: 0,
    },
  };
}
