export { PIANO_MODES } from './components/piano-playground-meta.js';
export { sceneArt } from './components/scene-art.js';
export { ScenePicker, modeAdjusted } from './components/ScenePicker.js';
export { SCENE_PICKER_STYLES } from './styles-scenes.js';
export { OasisMark, IconChart, IconPalette, IconSpark, IconPane, IconVolume, IconMute } from './components/Icons.js';
export { STUDIO_DESTINATIONS, normalizeStudioSection } from './navigation.js';
export { OasisApp, OasisStudioApp, type OasisAppProps, type TranslatorFn } from './App.js';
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
  type StudioSensoryPatch,
  type StudioTransport,
  type StudioVersionInfo,
} from './transport.js';
export type {
  AccountItem,
  AccountsAutoSwitchState,
  AcousticVoice,
  AiProviderState,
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
  if (${allowNavigatorFallback ? 'true' : 'false'}) {
    var raw = String((document.documentElement && document.documentElement.lang) || '');
    if (!raw || raw.toLowerCase() === 'en') raw = String((navigator && navigator.language) || 'en');
    var low = raw.toLowerCase();
    if (low.indexOf('zh') === 0) {
      copy = /tw|hk|mo|hant/.test(low) ? ${JSON.stringify(BOOT_COPY['zh-TW'])} : ${JSON.stringify(BOOT_COPY['zh-CN'])};
    } else if (low.indexOf('ja') === 0) copy = ${JSON.stringify(BOOT_COPY.ja)};
    else if (low.indexOf('ko') === 0) copy = ${JSON.stringify(BOOT_COPY.ko)};
    var msg0 = document.getElementById('oasis-boot-msg');
    if (msg0 && !window.__OASIS_STUDIO_MOUNTED__) msg0.textContent = copy.connecting;
    var btn0 = document.getElementById('oasis-boot-retry');
    if (btn0) btn0.textContent = copy.retry;
  }
  setTimeout(function(){
    if (window.__OASIS_STUDIO_MOUNTED__) return;
    var el = document.getElementById('oasis-boot-msg');
    if (!el) return;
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
    html,body{margin:0;padding:0;min-height:100%;background:var(--background,#141413);color:var(--foreground,#ecebe7);font:12.5px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;}
    @media (prefers-color-scheme:light){html:not([data-oasis-scheme="dark"]),html:not([data-oasis-scheme="dark"]) body{background:var(--background,#f8f8f6);color:var(--foreground,#181a19);}}
    .oasis-boot{display:flex;flex-direction:column;gap:8px;padding:18px 16px;opacity:.75;}
    .oasis-boot-bar{height:8px;border-radius:4px;max-width:220px;background:linear-gradient(90deg,var(--secondary,rgba(128,128,128,.1)) 25%,var(--tertiary,rgba(128,128,128,.26)) 50%,var(--secondary,rgba(128,128,128,.1)) 75%);background-size:220% 100%;animation:oasis-boot-shimmer 1.35s ease-in-out infinite;}
    @keyframes oasis-boot-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
    @media (prefers-reduced-motion:reduce){.oasis-boot-bar{animation:none;background:var(--secondary,rgba(128,128,128,.16));}}
    .oasis-boot-btn{display:none;align-self:flex-start;padding:5px 10px;border-radius:6px;border:1px solid var(--border,rgba(128,128,128,.3));background:transparent;color:inherit;cursor:pointer;font-size:12px;}
  </style>
</head>
<body>
  <div id="root">
    <div class="oasis-boot">
      <div style="font-weight:600;letter-spacing:-.01em">Oasis</div>
      <div class="oasis-boot-bar"></div>
      <div class="oasis-boot-bar" style="max-width:140px;opacity:.6"></div>
      <div id="oasis-boot-msg" style="font-size:11.5px;opacity:.65">${copy.connecting}</div>
      <button id="oasis-boot-retry" class="oasis-boot-btn" type="button">${copy.retry}</button>
    </div>
  </div>
  ${scriptTag}
  <script>${watchdogScript}</script>
</body>
</html>`;
}
export { icons as STUDIO_PAGE_ICONS } from './components/StudioNavigation.js';
