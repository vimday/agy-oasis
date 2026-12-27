export { PIANO_MODES } from './components/piano-playground-meta.js';
export { analyzeWorkspaceEfficiency } from './components/CacheAdvisorCard.js';
export { buildMissionLanes } from './components/MissionLanesCard.js';
export { sceneArt } from './components/scene-art.js';
export { ScenePicker, modeAdjusted } from './components/ScenePicker.js';
export { SCENE_PICKER_STYLES } from './styles-scenes.js';
export { OasisMark, IconChart, IconPalette, IconSpark, IconPane, IconVolume, IconMute } from './components/Icons.js';
export { STUDIO_DESTINATIONS, normalizeStudioSection } from './navigation.js';
export { OasisApp, OasisStudioApp } from './sidecar-app.js';
export { OasisEmbeddedApp, type OasisAppProps, type TranslatorFn } from './App.js';
export { mountStudioUi } from './mount.js';
export { STUDIO_CSS, STUDIO_STYLES } from './styles.js';
export { resolveStudioThemeState, syncStudioThemeVars, type StudioThemeState } from './studio-theme.js';
export {
  CURRENCIES,
  buildAuthedUrl,
  createDefaultSnapshot,
  createHttpStudioTransport,
  extractSidecarToken,
  getStudioTransport,
  setStudioTransport,
  studioApi,
} from './api-client.js';
export {
  OASIS_FEATURE_IDS,
  type OasisFeatureId,
  type SpreadsheetPreviewOpts,
  type SpreadsheetPreviewResult,
  type StudioHostActions,
  type StudioPetEventPayload,
  type StudioSensoryPatch,
  type StudioTransport,
  type StudioVersionInfo,
} from './transport.js';
export type {
  AccountItem,
  AccountsAutoSwitchState,
  AcousticVoice,
  AiProviderState,
  DesktopPetBondEntry,
  DesktopPetBondState,
  DiagnosticHealth,
  EntityMode,
  ExternalWorkerState,
  FocusChronometer,
  HarmonicScaleId,
  HeatmapDay,
  HostAppearanceState,
  InstrumentArchetype,
  OrbState,
  OrigamiForm,
  PackSummary,
  PianoMelodyLoopMode,
  PianoMelodyTrack,
  PianoMode,
  PianoTypingMode,
  PowerSectionId,
  ProxyConfigState,
  QuotaBucketItem,
  QuotaSnapshot,
  RequestLogItem,
  RuleEntry,
  ScenePreset,
  SensoryState,
  SidecarGlobal,
  StudioSectionId,
  StudioSessionItem,
  StudioSnapshot,
  StudioTabId,
  SubagentNode,
  SyncConfigState,
  ThemeParams,
} from './types.js';

interface BootCopy {
  connecting: string;
  retry: string;
  failed: string;
}

const BOOT_COPY: Record<string, BootCopy> = {
  en: { connecting: 'Connecting to sidecar…', retry: 'Retry', failed: 'Oasis did not finish booting' },
  'zh-CN': { connecting: '正在连接 Sidecar…', retry: '重试', failed: 'Oasis 未能完成启动' },
  'zh-TW': { connecting: '正在連線 Sidecar…', retry: '重試', failed: 'Oasis 未能完成啟動' },
  ja: { connecting: 'サイドカーに接続中…', retry: '再試行', failed: 'Oasis の起動が完了しませんでした' },
  ko: { connecting: '사이드카에 연결 중…', retry: '다시 시도', failed: 'Oasis가 시작을 완료하지 못했습니다' },
  fr: { connecting: 'Connexion au sidecar…', retry: 'Réessayer', failed: 'Oasis n’a pas terminé son démarrage' },
  de: { connecting: 'Verbindung zum Sidecar…', retry: 'Wiederholen', failed: 'Oasis konnte nicht gestartet werden' },
  es: { connecting: 'Conectando con el sidecar…', retry: 'Reintentar', failed: 'Oasis no terminó de iniciarse' },
  ru: { connecting: 'Подключение к sidecar…', retry: 'Повторить', failed: 'Oasis не завершил запуск' },
  vi: { connecting: 'Đang kết nối sidecar…', retry: 'Thử lại', failed: 'Oasis chưa khởi động xong' },
  'pt-BR': { connecting: 'Conectando ao sidecar…', retry: 'Tentar novamente', failed: 'Oasis não concluiu a inicialização' },
  tr: { connecting: 'Sidecar’a bağlanılıyor…', retry: 'Tekrar Dene', failed: 'Oasis başlatılamadı' },
  th: { connecting: 'กำลังเชื่อมต่อ sidecar…', retry: 'ลองใหม่', failed: 'Oasis เริ่มทำงานไม่สำเร็จ' },
};

function resolveBootCopy(language?: string): BootCopy {
  const raw = (language ?? '').trim();
  if (BOOT_COPY[raw]) return BOOT_COPY[raw];
  const low = raw.toLowerCase();
  if (low.startsWith('zh')) return /tw|hk|mo|hant/.test(low) ? BOOT_COPY['zh-TW'] : BOOT_COPY['zh-CN'];
  if (low.startsWith('pt')) return BOOT_COPY['pt-BR'];
  return BOOT_COPY[low.split(/[-_]/)[0]] ?? BOOT_COPY.en;
}

function buildBootWatchdogScript(copy: BootCopy, allowNavigatorFallback: boolean): string {
  return `(function(){
  var copy = ${JSON.stringify(copy)};
  var dict = ${JSON.stringify(BOOT_COPY)};
  if (${allowNavigatorFallback ? 'true' : 'false'}) {
    var raw = String((document.documentElement && document.documentElement.lang) || '');
    if (!raw || raw.toLowerCase() === 'en') raw = String((navigator && navigator.language) || 'en');
    var low = raw.toLowerCase();
    if (low.indexOf('zh') === 0) copy = /tw|hk|mo|hant/.test(low) ? dict['zh-TW'] : dict['zh-CN'];
    else if (low.indexOf('pt') === 0) copy = dict['pt-BR'];
    else copy = dict[low.split(/[-_]/)[0]] || copy;
    var msg0 = document.getElementById('oasis-boot-msg');
    if (msg0 && !window.__OASIS_STUDIO_MOUNTED__) msg0.textContent = copy.connecting;
    var btn0 = document.getElementById('oasis-boot-retry');
    if (btn0) btn0.textContent = copy.retry;
  }
  setTimeout(function(){
    if (window.__OASIS_STUDIO_MOUNTED__) return;
    var el = document.getElementById('oasis-boot-msg');
    if (!el) return;
    el.setAttribute('data-error', 'true');
    el.textContent = copy.failed + ' (' + location.protocol + ').';
    var btn = document.getElementById('oasis-boot-retry');
    if (btn) { btn.textContent = copy.retry; btn.style.display = 'inline-block'; btn.onclick = function(){ location.reload(); }; }
  }, 4000);
})();`;
}

/**
 * Generates the single-document Sidecar HTML shell:
 * - Zero `<script type="module">` (eliminates CORS `Origin` 401 on `plugin://` proxy!)
 * - Inlines the IIFE `OasisStudio` bundle directly so `plugin://` and `blob:` SafeContentFrame
 *   render atomically in 1 request with instant host-themed skeleton + 4s boot watchdog.
 */
export function renderStudioShellHtml(options: {
  language?: string;
  scriptSrc?: string;
  inlineScript?: string;
  initialScheme?: 'dark' | 'light';
  initialBg?: string;
  initialFg?: string;
} = {}): string {
  const lang = /^[a-z]{2}(?:-[A-Z]{2})?$/.test(options.language ?? '') ? options.language! : 'en';
  const copy = resolveBootCopy(lang);
  const watchdogScript = buildBootWatchdogScript(copy, lang === 'en');
  const scriptTag = options.inlineScript
    ? `<script>${options.inlineScript.replace(/<\/script/gi, '<\\/script')}</script>`
    : `<script src="${options.scriptSrc ?? '/studio-ui.js'}"></script>`;
  const schemeAttr = options.initialScheme ? ` data-oasis-scheme="${options.initialScheme}"` : '';
  const safeColor = (raw?: string) => (raw && /^[#a-zA-Z0-9(),.%\s-]+$/.test(raw) && raw.length <= 64 ? raw : '');
  const bg = safeColor(options.initialBg);
  const fg = safeColor(options.initialFg);
  const rootStyleAttr = bg || fg ? ` style="${bg ? `--background:${bg};` : ''}${fg ? `--foreground:${fg};` : ''}"` : '';

  return `<!doctype html>
<html lang="${lang}"${schemeAttr}${rootStyleAttr}>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Oasis</title>
  <script src="/preload.js"></script>
  <style>
    html,body{margin:0;padding:0;min-height:100%;background:var(--background,#14161b);color:var(--foreground,#e5e8f0);font:12.5px/1.45 var(--font-sans,"Inter",-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC",system-ui,sans-serif);}
    html[data-oasis-scheme="light"],html[data-oasis-scheme="light"] body{background:var(--background,#f8f9fb);color:var(--foreground,#111827);}
    @media (prefers-color-scheme:light){html:not([data-oasis-scheme="dark"]),html:not([data-oasis-scheme="dark"]) body{background:var(--background,#f8f9fb);color:var(--foreground,#111827);}}
    .oasis-boot{display:flex;flex-direction:column;gap:14px;padding:14px 12px;max-width:680px;}
    .oasis-boot-head{display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid var(--border,rgba(128,128,128,.16));}
    .oasis-boot-brand{display:flex;align-items:center;gap:8px;font-weight:600;font-size:15px;letter-spacing:-.025em;}
    .oasis-boot-card{display:flex;flex-direction:column;gap:10px;padding:16px;border-radius:14px;border:1px solid var(--border,rgba(128,128,128,.16));background:var(--card,rgba(128,128,128,.05));}
    .oasis-boot-bar{height:9px;border-radius:5px;max-width:240px;background:linear-gradient(90deg,var(--secondary,rgba(128,128,128,.11)) 25%,var(--tertiary,rgba(128,128,128,.22)) 50%,var(--secondary,rgba(128,128,128,.11)) 75%);background-size:220% 100%;animation:oasis-boot-shimmer 1.35s ease-in-out infinite;}
    @keyframes oasis-boot-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
    @media (prefers-reduced-motion:reduce){.oasis-boot-bar{animation:none;background:var(--secondary,rgba(128,128,128,.16));}}
    .oasis-boot-msg{font-size:12px;opacity:.72;}
    .oasis-boot-msg[data-error="true"]{opacity:1;color:var(--error,#f07178);padding:8px 11px;border-radius:9px;border:1px solid rgba(240,113,120,.32);background:rgba(240,113,120,.08);}
    .oasis-boot-btn{display:none;align-self:flex-start;padding:6px 13px;border-radius:8px;border:1px solid var(--border,rgba(128,128,128,.3));background:transparent;color:inherit;cursor:pointer;font-size:12px;font-weight:500;}
    .oasis-boot-btn:hover{background:var(--secondary,rgba(128,128,128,.14));}
    .oasis-boot-btn:focus-visible{outline:2px solid var(--primary,#7aa2f7);outline-offset:2px;}
  </style>
</head>
<body>
  <div id="root">
    <div class="oasis-boot">
      <div class="oasis-boot-head">
        <div class="oasis-boot-brand"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.5" stroke="var(--primary,#7aa2f7)" stroke-width="1.8"/><path d="M7.5 13.5c2.2 1.6 6.8 1.6 9-1.5" stroke="var(--primary,#7aa2f7)" stroke-width="1.8" stroke-linecap="round"/></svg><span>Oasis</span></div>
      </div>
      <div class="oasis-boot-card">
        <div class="oasis-boot-bar"></div>
        <div class="oasis-boot-bar" style="max-width:150px;opacity:.6"></div>
        <div id="oasis-boot-msg" class="oasis-boot-msg">${copy.connecting}</div>
        <button id="oasis-boot-retry" class="oasis-boot-btn" type="button">${copy.retry}</button>
      </div>
    </div>
  </div>
  ${scriptTag}
  <script>${watchdogScript}</script>
</body>
</html>`;
}
export { icons as STUDIO_PAGE_ICONS } from './components/StudioNavigation.js';
